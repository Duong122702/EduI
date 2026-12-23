import json
from typing import Annotated
from uuid import UUID

from fastapi import Depends, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.core.exceptions import CustomAPIException
from src.app.crud.crud_questions import QuestionCRUD, option_image_urls
from src.app.schemas.question.QuestionSchema import QuestionFilterParams
from src.app.schemas.question.QuestionUpdateSchema import QuestionUpdateSchema
from src.app.schemas.question.response.MostSubjectResponse import (
    MostSubjectResponse,
)
from src.app.schemas.question.response.QuestionForm import QuestionCreateSchema
from src.app.schemas.question.response.QuestionResponse import QuestionResponse
from src.app.services.ai_agents.pipeline import extract_exam_from_text
from src.app.utils.pdf_parser import extract_text_with_image_placeholders
from src.app.utils.storage import delete_file_from_supabase, upload_bytes_to_supabase


class QuestionService:
    async def get_all_questions(
        self,
        db: AsyncSession,
        page: int = 1,
        page_size: int = 10,
        filters: QuestionFilterParams | None = None,
    ) -> tuple[list[QuestionResponse], int]:
        question_crud = QuestionCRUD()
        questions, total = await question_crud.get_all_questions(
            db, page, page_size, filters
        )
        question_responses = [
            QuestionResponse.model_validate(question) for question in questions
        ]
        return question_responses, total

    async def create_question(
        self,
        db: AsyncSession,
        data: QuestionCreateSchema,
        question_image: UploadFile | None = None,
        option_images: dict[str, UploadFile | None] | None = None,
    ):
        return await QuestionCRUD().add_question_crud(
            db=db,
            data=data,
            question_image=question_image,
            option_images=option_images,
        )

    async def get_most_subject(
        self,
        db: AsyncSession,
    ) -> MostSubjectResponse | None:
        return await QuestionCRUD().get_most_subject_crud(db=db)

    async def get_topics(
        self, db: AsyncSession, subject: str | None = None
    ) -> list[str]:
        return await QuestionCRUD().get_topics_crud(db, subject=subject)

    async def import_questions_from_pdf(
        self,
        db: Annotated[AsyncSession, Depends()],
        file_bytes: bytes,
    ) -> tuple[int, int]:
        raw_text, images_dict = extract_text_with_image_placeholders(file_bytes)
        if not raw_text.strip():
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="BAD_REQUEST",
                message="Không tìm thấy câu hỏi nào hoặc sai format.",
            )
        # 2. Xử lý upload ảnh và chuẩn bị dữ liệu
        exam_meta, parsed_questions = await extract_exam_from_text(raw_text)
        if not parsed_questions:
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="BAD_REQUEST",
                message="Không thể bóc tách câu hỏi từ tài liệu",
            )
        questions_to_insert = []
        detected_subject = exam_meta.get("subject")
        if not detected_subject:
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="BAD_REQUEST",
                message="Không xác định được môn học từ tài liệu",
            )

        for q_data in parsed_questions:
            try:
                is_passage = q_data.get("is_passage") is True

                # Upload ảnh câu hỏi
                q_img_url = None
                q_placeholder = q_data.get("question_image_placeholder")
                if q_placeholder and q_placeholder in images_dict:
                    img_info = images_dict[q_placeholder]
                    q_img_url = await upload_bytes_to_supabase(
                        img_info["bytes"], img_info["ext"]
                    )

                # Upload ảnh đáp án
                options_data = {}
                if not is_passage:
                    raw_options = q_data.get("options") or {}
                    for key in ["A", "B", "C", "D"]:
                        opt = raw_options.get(key) or raw_options.get(key.lower(), {})
                        opt_content = (
                            opt.get("content", "")
                            if isinstance(opt, dict)
                            else str(opt)
                        )
                        opt_placeholder = (
                            opt.get("image_placeholder")
                            if isinstance(opt, dict)
                            else None
                        )

                        opt_img_url = None
                        if opt_placeholder and opt_placeholder in images_dict:
                            opt_img_info = images_dict[opt_placeholder]
                            opt_img_url = await upload_bytes_to_supabase(
                                opt_img_info["bytes"], opt_img_info["ext"]
                            )
                        options_data[key] = {
                            "content": opt_content,
                            "image_url": opt_img_url,
                        }
                correct_ans = q_data.get("correct_answer")
                if isinstance(correct_ans, dict):
                    correct_ans = json.dumps(correct_ans, ensure_ascii=False)
                # Chuẩn bị Dictionary dữ liệu
                questions_to_insert.append(
                    {
                        "subject": detected_subject,
                        "content": q_data.get("content", ""),
                        "level": q_data.get("level"),
                        "question_type": q_data.get("question_type", "Trắc nghiệm"),
                        "correct_answer": str(correct_ans or ""),
                        "options": options_data or None,
                        "image_url": q_img_url,
                        "source_label": q_data.get("source_label", ""),
                        "score_weight": q_data.get("score_weight")
                        or q_data.get("score")
                        or 0,
                        "explanation": q_data.get("explanation", ""),
                        "topic": q_data.get("topic", None),
                        "is_passage": is_passage,
                        "temp_id": q_data.get("temp_id"),
                        "temp_parent_id": q_data.get("temp_parent_id"),
                        "parent_id": q_data.get("parent_id"),
                    }
                )
            except Exception as e:
                print(f"Lỗi khi xử lý câu hỏi/ảnh: {e}")
                continue  # Nếu lỗi câu này thì bỏ qua, đi tới câu tiếp theo

        if not questions_to_insert:
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="BAD_REQUEST",
                message="Đã xảy ra lỗi trong quá trình trích xuất và upload ảnh.",
            )

        inserted_ids = await QuestionCRUD().add_multiple_questions_crud(
            db, questions_to_insert
        )

        return len(inserted_ids), len(parsed_questions)

    async def delete_question(self, db: AsyncSession, id: str) -> int:
        """Xoá câu hỏi (kèm câu con nếu là đoạn văn). Trả về số câu con đã xoá."""
        question_id = UUID(id)
        isExist = await QuestionCRUD().check_exist_question_by_id_crud(
            id=question_id, db=db
        )
        if not isExist:
            raise CustomAPIException(
                status_code=status.HTTP_404_NOT_FOUND,
                code="ID_NOT_FOUND",
                message="Id không tồn tại",
            )
        crud = QuestionCRUD()
        removed = await crud.get_question_with_children(db, question_id)

        # Chặn xoá nếu câu hỏi (hoặc câu con của đoạn văn) đang nằm trong đề thi.
        usages = await crud.get_exams_using_questions(db, [q.id for q in removed])
        if usages:
            exam_titles = list(dict.fromkeys(title for title, _ in usages))
            shown = ", ".join(f"“{t}”" for t in exam_titles[:3])
            more = f" và {len(exam_titles) - 3} đề khác" if len(exam_titles) > 3 else ""
            is_passage = any(q.id == question_id and q.is_passage for q in removed)
            subject = (
                "Đoạn văn chung này có câu hỏi con đang được dùng"
                if is_passage
                else "Câu hỏi này đang được dùng"
            )
            raise CustomAPIException(
                status_code=status.HTTP_409_CONFLICT,
                code="QUESTION_IN_USE",
                message=f"Không thể xóa. {subject} trong đề thi {shown}{more}. "
                "Hãy gỡ câu hỏi khỏi đề thi trước khi xóa.",
                details={"exams": exam_titles},
            )

        await crud.delete_question_by_id(id=question_id, db=db)

        # Dọn ảnh của câu hỏi, các câu con và các phương án trên Supabase Storage.
        image_urls = {
            url
            for q in removed
            for url in [q.image_url, *option_image_urls(q.options)]
            if url
        }
        for url in image_urls:
            await delete_file_from_supabase(url)

        return sum(1 for q in removed if q.id != question_id)

    async def update_question(
        self,
        db: AsyncSession,
        id: str,
        data: QuestionUpdateSchema,
        question_image: UploadFile | None = None,
        option_images: dict[str, UploadFile | None] | None = None,
    ):
        question_id = UUID(id)
        return await QuestionCRUD().update_question_crud(
            db, question_id, data, question_image, option_images
        )


question_service = QuestionService()
