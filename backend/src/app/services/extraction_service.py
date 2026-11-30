import json
import logging
import re
import uuid

from fastapi import status

from src.app.constant.subject_rules import resolve_subject
from src.app.core.exceptions import CustomAPIException
from src.app.core.redis import redis_client
from src.app.schemas.exam.response.extraction_response import (
    ExamMetadataResponse,
    ExtractedQuestionResponse,
    ExtractionResponse,
    OptionDetail,
)
from src.app.services.ai_agents.pipeline import extract_exam_from_text
from src.app.utils.pdf_parser import (
    extract_text_with_image_placeholders,
    find_image_placeholders,
    strip_image_placeholders,
)
from src.app.utils.storage import upload_bytes_to_supabase

logger = logging.getLogger("fastapi_logger")

EXTRACTION_TTL = 60 * 30
REDIS_PREFIX = "extraction:"

_TRUE_WORDS = {"true", "đúng", "dung", "đ", "t", "1"}
_FALSE_WORDS = {"false", "sai", "s", "f", "0"}


def _to_bool(value: object) -> bool | None:
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text in _TRUE_WORDS:
        return True
    if text in _FALSE_WORDS:
        return False
    return None


def normalize_correct_answer(raw: object, question_type: str) -> str:
    """
    Chuẩn hoá đáp án về chuỗi lưu DB.
    Đúng/Sai dùng cùng định dạng với form thêm câu hỏi: "A_TRUE,B_FALSE,C_TRUE,D_FALSE".
    """
    if raw is None or raw == "":
        return ""

    if question_type == "Đúng/Sai":
        items: dict[str, object] = {}
        if isinstance(raw, dict):
            items = {str(k).upper(): v for k, v in raw.items()}
        elif isinstance(raw, str):
            compact = raw.replace(" ", "").upper()
            if re.fullmatch(r"[ĐS]{4}", compact):  # dạng "ĐĐSS"
                items = dict(zip("ABCD", compact, strict=True))
            elif re.search(r"[A-D]_(TRUE|FALSE)", compact):
                return compact
        tokens = []
        for key in ("A", "B", "C", "D"):
            if key in items and (val := _to_bool(items[key])) is not None:
                tokens.append(f"{key}_{'TRUE' if val else 'FALSE'}")
        if tokens:
            return ",".join(tokens)

    if isinstance(raw, (dict, list)):
        return json.dumps(raw, ensure_ascii=False)
    return str(raw).strip()


class ExtractionService:
    async def extract_pdf(self, file_bytes: bytes) -> ExtractionResponse:
        raw_text, images_dict = extract_text_with_image_placeholders(file_bytes)
        if not raw_text.strip():
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="BAD_REQUEST",
                message="Không tìm thấy nội dung trong file PDF.",
            )

        exam_meta, raw_questions = await extract_exam_from_text(raw_text)
        if not raw_questions:
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="BAD_REQUEST",
                message="Không thể bóc tách câu hỏi từ tài liệu.",
            )

        raw_subject = exam_meta.get("subject")
        resolved_subject = resolve_subject(raw_subject)
        # Dùng đúng tên môn chuẩn của hệ thống (VD "Hoá học" -> "Hóa học") để
        # khớp danh sách môn ở frontend và luật cấu trúc đề.
        subject = resolved_subject.value if resolved_subject else raw_subject
        if not subject:
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="BAD_REQUEST",
                message="Không xác định được môn học từ tài liệu.",
            )

        questions = await self._process_questions(raw_questions, images_dict, subject)

        extraction_id = str(uuid.uuid4())
        metadata = ExamMetadataResponse(
            exam_name=exam_meta.get("exam_name", ""),
            subject=subject,
            routing_group=exam_meta.get("routing_group", ""),
        )

        result = ExtractionResponse(
            extraction_id=extraction_id,
            exam_metadata=metadata,
            questions=questions,
        )

        cache_data = result.model_dump(mode="json")
        await redis_client.set(
            f"{REDIS_PREFIX}{extraction_id}",
            json.dumps(cache_data, ensure_ascii=False),
            ex=EXTRACTION_TTL,
        )

        return result

    async def get_extraction(self, extraction_id: str) -> ExtractionResponse:
        data = await redis_client.get(f"{REDIS_PREFIX}{extraction_id}")
        if not data:
            raise CustomAPIException(
                status_code=status.HTTP_404_NOT_FOUND,
                code="EXTRACTION_EXPIRED",
                message="Dữ liệu trích xuất đã hết hạn hoặc không tồn tại.",
            )
        return ExtractionResponse.model_validate_json(data)

    async def delete_extraction(self, extraction_id: str) -> None:
        await redis_client.delete(f"{REDIS_PREFIX}{extraction_id}")

    async def _resolve_image(
        self,
        placeholder: object,
        text: str,
        images_dict: dict[str, dict[str, object]],
        uploaded: dict[str, str | None],
    ) -> tuple[str | None, str]:
        """
        Tìm ảnh của một câu/đáp án và trả về (image_url, text đã xoá placeholder).
        Ưu tiên field placeholder AI trả về; nếu trống thì lấy placeholder AI
        để sót trong nội dung. Mỗi ảnh chỉ upload một lần (cache theo placeholder).
        """
        candidates: list[str] = []
        if isinstance(placeholder, str) and placeholder.strip():
            candidates.extend(find_image_placeholders(placeholder) or [placeholder.strip()])
        for ph in find_image_placeholders(text):
            if ph not in candidates:
                candidates.append(ph)

        valid = [ph for ph in candidates if ph in images_dict]
        if len(valid) > 1:
            logger.warning(
                "Câu hỏi có %d ảnh %s nhưng chỉ lưu được 1 ảnh, dùng %s",
                len(valid), valid, valid[0],
            )

        url: str | None = None
        if valid:
            ph = valid[0]
            if ph not in uploaded:
                info = images_dict[ph]
                img_bytes, img_ext = info.get("bytes"), info.get("ext")
                uploaded[ph] = (
                    await upload_bytes_to_supabase(img_bytes, img_ext)
                    if isinstance(img_bytes, bytes) and isinstance(img_ext, str)
                    else None
                )
            url = uploaded[ph]

        return url, strip_image_placeholders(text)

    async def _process_questions(
        self,
        raw_questions: list[dict[str, object]],
        images_dict: dict[str, dict[str, object]],
        subject: str,
    ) -> list[ExtractedQuestionResponse]:
        processed: list[ExtractedQuestionResponse] = []
        uploaded: dict[str, str | None] = {}
        for q in raw_questions:
            try:
                is_passage = q.get("is_passage") is True

                q_img_url, content = await self._resolve_image(
                    q.get("question_image_placeholder"),
                    str(q.get("content") or ""),
                    images_dict,
                    uploaded,
                )

                options_data: dict[str, OptionDetail] | None = None
                if not is_passage:
                    raw_options = q.get("options")
                    if isinstance(raw_options, dict):
                        opts: dict[str, OptionDetail] = {}
                        for key in ["A", "B", "C", "D"]:
                            opt = raw_options.get(key) or raw_options.get(key.lower(), {})
                            opt_content = (
                                str(opt.get("content") or "") if isinstance(opt, dict) else str(opt)
                            )
                            opt_placeholder = (
                                opt.get("image_placeholder") if isinstance(opt, dict) else None
                            )
                            opt_img_url, opt_content = await self._resolve_image(
                                opt_placeholder, opt_content, images_dict, uploaded
                            )
                            opts[key] = OptionDetail(content=opt_content, image_url=opt_img_url)
                        options_data = opts

                question_type = str(q.get("question_type") or "Trắc nghiệm")
                raw_score = q.get("score_weight") or q.get("score") or 0
                score = 0.0 if is_passage else float(str(raw_score))
                correct_answer = (
                    "" if is_passage
                    else normalize_correct_answer(q.get("correct_answer"), question_type)
                )

                processed.append(ExtractedQuestionResponse(
                    subject=subject,
                    content=content,
                    question_type=question_type,
                    options=options_data,
                    image_url=q_img_url,
                    source_label=str(q.get("source_label") or ""),
                    score_weight=score,
                    is_passage=is_passage,
                    temp_id=str(q["temp_id"]) if q.get("temp_id") else None,
                    temp_parent_id=str(q["temp_parent_id"]) if q.get("temp_parent_id") else None,
                    correct_answer=correct_answer,
                    explanation=str(q["explanation"]) if q.get("explanation") else None,
                ))
            except Exception as e:
                logger.warning(f"Skipped question due to error: {e} | raw data: {q}")
                continue

        return processed


extraction_service = ExtractionService()
