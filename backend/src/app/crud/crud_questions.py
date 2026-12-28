import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from uuid import UUID, uuid4

from fastapi import UploadFile, status
from sqlalchemy import delete, desc, exists, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.constant.subject_rules import resolve_question_type
from src.app.core.exceptions import CustomAPIException
from src.app.model.exams import Exam
from src.app.model.question_exams import QuestionExam
from src.app.model.questions import Questions
from src.app.schemas.question.QuestionSchema import QuestionFilterParams
from src.app.schemas.question.QuestionUpdateSchema import QuestionUpdateSchema
from src.app.schemas.question.response.MostSubjectResponse import (
    MostSubjectResponse,
)
from src.app.schemas.question.response.QuestionForm import QuestionCreateSchema
from src.app.utils.question_fingerprint import (
    fingerprint_of_question,
    question_fingerprint,
)
from src.app.utils.storage import delete_file_from_supabase, upload_file_to_supabase
from src.app.utils.topics import normalize_topic, split_topics

# Khoá phạm vi chống trùng: (content_hash, parent_id); câu độc lập/đoạn văn
# dùng NIL_UUID, khớp với COALESCE trong unique index của bảng questions.
NIL_UUID = UUID(int=0)
DUP_INDEX_NAME = "uq_questions_content_hash_parent"
DupKey = tuple[str, UUID]


@dataclass
class BulkSaveResult:
    # id theo ĐÚNG thứ tự đầu vào; câu trùng mang id của câu đã có trong ngân hàng
    ids: list[str]
    created: int
    reused: int


def _dup_key(content_hash: str, parent_id: UUID | None) -> DupKey:
    return content_hash, parent_id or NIL_UUID


def _duplicate_error(existing_id: UUID, is_passage: bool) -> CustomAPIException:
    what = "Đoạn văn chung" if is_passage else "Câu hỏi"
    return CustomAPIException(
        status_code=status.HTTP_409_CONFLICT,
        code="DUPLICATE_QUESTION",
        message=f"{what} này đã có trong ngân hàng câu hỏi.",
        details={"question_id": str(existing_id)},
    )


@asynccontextmanager
async def _duplicate_guard(db: AsyncSession) -> AsyncIterator[None]:
    """
    Đã kiểm tra trùng trước khi ghi, nhưng hai request lưu cùng lúc vẫn có thể
    lọt qua: khi đó unique index chặn -> đổi lỗi DB thành 409 dễ hiểu.
    """
    try:
        yield
    except IntegrityError as e:
        await db.rollback()
        if DUP_INDEX_NAME in str(e.orig):
            raise CustomAPIException(
                status_code=status.HTTP_409_CONFLICT,
                code="DUPLICATE_QUESTION",
                message="Câu hỏi trùng với câu vừa được lưu bởi thao tác khác. "
                "Vui lòng thử lại.",
            ) from e
        raise


def normalize_options(options: dict | None) -> dict | None:
    """
    Chuẩn hoá phương án về {"A": {"content", "image_url"}, ...}.
    Frontend gửi lại câu hỏi trích xuất dạng camelCase ("imageUrl"), còn form
    thêm thủ công lưu "image_url" -> thống nhất một định dạng khi lưu DB.
    """
    if not options:
        return None
    result = {}
    for key, opt in options.items():
        if isinstance(opt, dict):
            result[key] = {
                "content": opt.get("content") or "",
                "image_url": opt.get("image_url") or opt.get("imageUrl"),
            }
        elif opt is not None:
            result[key] = {"content": str(opt), "image_url": None}
    return result or None


def option_image_urls(options: dict | None) -> list[str]:
    """Ảnh của các phương án (chấp nhận cả dữ liệu cũ lưu "imageUrl")."""
    return [
        url
        for opt in (options or {}).values()
        if isinstance(opt, dict)
        for url in [opt.get("image_url") or opt.get("imageUrl")]
        if url
    ]


class QuestionCRUD:
    async def get_all_questions(
        self,
        db: AsyncSession,
        page: int = 1,
        page_size: int = 10,
        filters: QuestionFilterParams | None = None,
    ) -> tuple[list[Questions], int]:
        query = select(Questions)
        skip = (page - 1) * page_size

        if filters:
            if filters.subject is not None:
                query = query.where(Questions.subject.ilike(f"%{filters.subject}%"))
            if filters.topic is not None:
                query = query.where(Questions.topic.ilike(f"%{filters.topic}%"))
            if filters.level is not None:
                query = query.where(Questions.level == filters.level)
            if filters.question_type:
                if filters.question_type == "passage":
                    query = query.where(Questions.is_passage.is_(True))
                else:
                    q_type = resolve_question_type(filters.question_type)
                    query = query.where(
                        Questions.question_type == (q_type or filters.question_type)
                    )
            if filters.is_passage is not None:
                query = query.where(Questions.is_passage.is_(filters.is_passage))
            if filters.content is not None:
                query = query.where(Questions.content.ilike(f"%{filters.content}%"))
            if filters.source_label is not None:
                query = query.where(Questions.source_label == filters.source_label)
            if filters.score_weight is not None:
                query = query.where(Questions.score_weight == filters.score_weight)

        count_stmt = select(func.count()).select_from(query.subquery())
        total_count_result = await db.execute(count_stmt)
        total: int = total_count_result.scalar_one()

        data_stmt = (
            query.order_by(Questions.created_at.desc()).offset(skip).limit(page_size)
        )
        data_result = await db.execute(data_stmt)
        questions = data_result.scalars().all()

        return list(questions), total

    async def add_question_crud(
        self,
        db: AsyncSession,
        data: QuestionCreateSchema,
        question_image: UploadFile | None = None,
        option_images: dict[str, UploadFile | None] | None = None,
    ):
        # 0. Chặn trùng TRƯỚC khi upload ảnh (câu có ảnh không chống trùng nên
        # nếu bị chặn thì chắc chắn chưa upload gì).
        has_image = bool(question_image and question_image.filename) or any(
            f and f.filename for f in (option_images or {}).values()
        )
        parent_id = None if data.is_passage or not data.parent_id else UUID(data.parent_id)
        content_hash = question_fingerprint(
            subject=data.subject,
            content=data.content,
            is_passage=bool(data.is_passage),
            options=None
            if data.is_passage
            else {
                "A": data.option_A_content,
                "B": data.option_B_content,
                "C": data.option_C_content,
                "D": data.option_D_content,
            },
            has_image=has_image,
        )
        if content_hash:
            key = _dup_key(content_hash, parent_id)
            existing = (await self.find_existing_by_keys(db, {key})).get(key)
            if existing:
                raise _duplicate_error(existing, bool(data.is_passage))

        # 1. Upload ảnh câu hỏi chính (nếu có)
        question_image_url: str | None = None
        if question_image and question_image.filename:
            question_image_url = await upload_file_to_supabase(question_image)
            # 2. Xử lý đóng gói & upload ảnh cho các Option (A, B, C, D)

        if data.is_passage:
            # Đoạn văn chung: không đáp án, không điểm, không phương án.
            db_question = Questions(
                subject=data.subject,
                content=data.content,
                question_type=resolve_question_type(data.question_type)
                or data.question_type,
                source_label=data.source_label,
                topic=normalize_topic(data.topic),
                level=data.level,
                image_url=question_image_url,
                is_passage=True,
                options=None,
                correct_answer="",
                score_weight=0,
                content_hash=content_hash,
            )
            async with _duplicate_guard(db):
                db.add(db_question)
                await db.flush()
                child_ids = [UUID(cid) for cid in (data.child_ids or []) if cid]
                if child_ids:
                    await db.execute(
                        update(Questions)
                        .where(Questions.id.in_(child_ids), Questions.is_passage.is_(False))
                        .values(parent_id=db_question.id)
                    )
                await db.commit()
            await db.refresh(db_question)
            return db_question

        # Map nội dung text từ schema
        option_contents = {
            "A": data.option_A_content,
            "B": data.option_B_content,
            "C": data.option_C_content,
            "D": data.option_D_content,
        }

        async def process_option(key: str):
            content = option_contents.get(key)
            img_file = option_images.get(key) if option_images else None

            img_url = None
            if img_file and img_file.filename:
                img_url = await upload_file_to_supabase(img_file)

            # Chỉ lưu option nếu có text hoặc có ảnh đính kèm
            if content or img_url:
                return key, {
                    "content": content or "",
                    "image_url": img_url,
                }
            return key, None

        # Chạy upload song song các ảnh của option
        keys = ["A", "B", "C", "D"]
        results = await asyncio.gather(*(process_option(k) for k in keys))
        options_data = {key: val for key, val in results if val is not None}
        db_question = Questions(
            subject=data.subject,
            content=data.content,
            source_label=data.source_label,
            score_weight=data.score_weight,
            level=data.level,
            question_type=resolve_question_type(data.question_type)
            or data.question_type,
            correct_answer=data.correct_answer or "",
            topic=normalize_topic(data.topic),
            explanation=data.explanation,
            image_url=question_image_url,
            options=options_data,
            parent_id=parent_id,
            content_hash=content_hash,
        )
        db.add(db_question)
        async with _duplicate_guard(db):
            await db.commit()
        await db.refresh(db_question)

        return db_question

    async def get_most_subject_crud(
        self,
        db: AsyncSession,
    ) -> MostSubjectResponse | None:
        stmt = (
            select(Questions.subject, func.count().label("total_subjects"))
            .group_by(Questions.subject)
            .order_by(desc("total_subjects"), Questions.subject.asc())
            .limit(1)
        )
        result = await db.execute(stmt)
        row = result.first()
        if not row:
            return None  # Hợp lệ vì return type cho phép None

        # Khởi tạo đối tượng MostSubjectResponse thay vì trả về dict
        return MostSubjectResponse(
            subject=row.subject,
            count=row.total_subjects,  # Tên field khớp với schema của bạn
        )

    async def find_existing_by_keys(
        self, db: AsyncSession, keys: set[DupKey]
    ) -> dict[DupKey, UUID]:
        """Câu đã có trong ngân hàng theo khoá chống trùng (content_hash, parent_id)."""
        if not keys:
            return {}
        result = await db.execute(
            select(Questions.id, Questions.content_hash, Questions.parent_id).where(
                Questions.content_hash.in_({h for h, _ in keys})
            )
        )
        found: dict[DupKey, UUID] = {}
        for qid, content_hash, parent_id in result.all():
            key = _dup_key(content_hash, parent_id)
            if key in keys:
                found[key] = qid
        return found

    async def _resolve_duplicates(
        self, db: AsyncSession, rows: list[Questions]
    ) -> dict[UUID, UUID]:
        """
        Với mỗi row trùng (với ngân hàng hoặc với row đứng trước trong cùng lô),
        trả về {id row mới: id câu dùng thay}. Row không trùng không có trong map.
        """
        keyed = [(r, _dup_key(r.content_hash, r.parent_id)) for r in rows if r.content_hash]
        existing = await self.find_existing_by_keys(db, {k for _, k in keyed})
        replaced: dict[UUID, UUID] = {}
        first_in_batch: dict[DupKey, UUID] = {}
        for row, key in keyed:
            target = existing.get(key) or first_in_batch.get(key)
            if target:
                replaced[row.id] = target
            else:
                first_in_batch[key] = row.id
        return replaced

    async def add_multiple_questions_crud(
        self, db: AsyncSession, question_data: list[dict]
    ) -> BulkSaveResult:
        """
        Lưu danh sách câu hỏi trích xuất (gồm cả đoạn văn chung) trong 1 transaction.
        Trả về id theo ĐÚNG thứ tự đầu vào để dùng làm thứ tự câu trong đề.

        Câu đã có trong ngân hàng (hoặc lặp lại trong chính lô này) không được
        tạo mới mà dùng lại id câu đã có. Đoạn văn chung trùng -> câu con được
        gắn vào đoạn văn đã có, rồi mới xét trùng câu con trong đoạn văn đó.
        """
        rows: list[Questions] = []
        temp_id_to_row: dict[str, Questions] = {}

        # Tạo object cho tất cả trước, gán id ngay (không cần flush) để câu con
        # tham chiếu được đoạn văn cha.
        for q_data in question_data:
            is_passage = bool(q_data.get("is_passage"))
            q_type = q_data.get("question_type") or "Trắc nghiệm"
            row = Questions(
                id=uuid4(),
                subject=q_data["subject"],
                content=q_data["content"],
                level=q_data.get("level"),
                question_type=resolve_question_type(q_type) or q_type,
                is_passage=is_passage,
                correct_answer="" if is_passage else (q_data.get("correct_answer") or ""),
                options=None if is_passage else normalize_options(q_data.get("options")),
                image_url=q_data.get("image_url"),
                score_weight=0 if is_passage else q_data.get("score_weight", 0.25),
                explanation=q_data.get("explanation") or None,
                source_label=q_data.get("source_label"),
                topic=normalize_topic(q_data.get("topic")),
            )
            row.content_hash = fingerprint_of_question(row)
            rows.append(row)
            if is_passage and q_data.get("temp_id"):
                temp_id_to_row[str(q_data["temp_id"])] = row

        for q_data, row in zip(question_data, rows, strict=True):
            if row.is_passage:
                continue
            temp_parent_id = q_data.get("temp_parent_id")
            if temp_parent_id:
                parent = temp_id_to_row.get(str(temp_parent_id))
                if parent is None:
                    raise CustomAPIException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        code="BAD_REQUEST",
                        message=f"Không tìm thấy đoạn văn cha của câu {q_data.get('source_label') or ''}",
                    )
                row.parent_id = parent.id
            elif q_data.get("parent_id"):
                row.parent_id = UUID(str(q_data["parent_id"]))

        if not rows:
            return BulkSaveResult(ids=[], created=0, reused=0)

        passages = [r for r in rows if r.is_passage]
        others = [r for r in rows if not r.is_passage]

        # Xét đoạn văn trước: câu con của đoạn văn trùng chuyển sang đoạn văn
        # đã có, nhờ vậy câu con trùng cũng được nhận ra ở bước sau.
        replaced = await self._resolve_duplicates(db, passages)
        for row in others:
            if row.parent_id in replaced:
                row.parent_id = replaced[row.parent_id]
        replaced |= await self._resolve_duplicates(db, others)

        async with _duplicate_guard(db):
            # Đoạn văn cha phải được insert trước câu con (ràng buộc FK parent_id).
            db.add_all([r for r in passages if r.id not in replaced])
            await db.flush()
            db.add_all([r for r in others if r.id not in replaced])
            await db.commit()

        return BulkSaveResult(
            ids=[str(replaced.get(r.id, r.id)) for r in rows],
            created=len(rows) - len(replaced),
            reused=len(replaced),
        )

    async def get_topics_crud(
        self, db: AsyncSession, subject: str | None = None
    ) -> list[str]:
        """Các chủ đề khác nhau đã có trong ngân hàng (lọc theo môn nếu có)."""
        # Một câu có thể lưu nhiều chủ đề trong một chuỗi -> tách ra rồi gộp lại.
        stmt = select(Questions.topic).where(Questions.topic.is_not(None)).distinct()
        if subject:
            stmt = stmt.where(Questions.subject == subject)
        result = await db.execute(stmt)
        topics: dict[str, str] = {}
        for raw in result.scalars().all():
            for topic in split_topics(raw):
                topics.setdefault(topic.casefold(), topic)
        return sorted(topics.values(), key=str.casefold)

    async def check_exist_question_by_id_crud(self, db: AsyncSession, id: UUID):
        stmt = select(exists().where(Questions.id == id))
        result = await db.scalar(stmt)
        return result

    async def get_question_with_children(self, db: AsyncSession, id: UUID) -> list[Questions]:
        """Câu hỏi + các câu con (nếu là đoạn văn chung)."""
        result = await db.execute(
            select(Questions).where((Questions.id == id) | (Questions.parent_id == id))
        )
        return list(result.scalars().all())

    async def get_exams_using_questions(
        self, db: AsyncSession, question_ids: list[UUID]
    ) -> list[tuple[str, str | None]]:
        """Các đề thi (title, source_label câu hỏi) đang dùng ít nhất 1 câu trong danh sách."""
        if not question_ids:
            return []
        result = await db.execute(
            select(Exam.title, Questions.source_label)
            .join(QuestionExam, QuestionExam.exam_id == Exam.id)
            .join(Questions, Questions.id == QuestionExam.question_id)
            .where(QuestionExam.question_id.in_(question_ids))
            .order_by(Exam.title)
        )
        return [(row[0], row[1]) for row in result.all()]

    async def delete_question_by_id(self, db: AsyncSession, id: UUID) -> None:
        """
        Xoá câu hỏi. Nếu là đoạn văn chung thì DB xoá luôn các câu con
        (ON DELETE CASCADE). Câu đang nằm trong đề thi phải được kiểm tra ở
        tầng service trước; DB cũng chặn bằng ON DELETE RESTRICT.
        """
        await db.execute(delete(Questions).where(Questions.id == id))
        await db.commit()

    async def update_question_crud(
        self,
        db: AsyncSession,
        question_id: UUID,
        data: QuestionUpdateSchema,
        question_image: UploadFile | None = None,
        option_images: dict[str, UploadFile | None] | None = None,
    ):
        result = await db.execute(select(Questions).where(Questions.id == question_id))
        db_question = result.scalar_one_or_none()

        if not db_question:
            raise CustomAPIException(
                status_code=status.HTTP_404_NOT_FOUND,
                code="NOT_FOUND",
                message="Không tìm thấy câu hỏi",
            )
        if question_image and question_image.filename:
            old_image_url = db_question.image_url
            new_image_url = await upload_file_to_supabase(question_image)
            db_question.image_url = new_image_url
            if old_image_url:
                await delete_file_from_supabase(
                    old_image_url, bucket_name="question_images"
                )

        # Lấy dữ liệu update dạng dict, loại bỏ những trường chưa được set
        update_data = data.model_dump(exclude_unset=True)
        is_passage_update = update_data.pop("is_passage", None)

        if is_passage_update is True:
            db_question.is_passage = True
            db_question.options = None
            db_question.parent_id = None
            db_question.correct_answer = ""
            db_question.score_weight = 0
            for field in ("parent_id", "correct_answer", "score_weight"):
                update_data.pop(field, None)
        elif is_passage_update is False:
            db_question.is_passage = False
            existing_options = db_question.options or {}
            option_contents = {
                "A": data.option_A_content,
                "B": data.option_B_content,
                "C": data.option_C_content,
                "D": data.option_D_content,
            }

            async def process_update_option(key: str):
                new_content = option_contents.get(key)
                new_img_file = option_images.get(key) if option_images else None
                current_opt = existing_options.get(
                    key, {"content": "", "image_url": None}
                )

                updated_content = current_opt.get("content", "")
                updated_image_url = current_opt.get("image_url")

                if new_content is not None:
                    updated_content = new_content
                if new_img_file and new_img_file.filename:
                    updated_image_url = await upload_file_to_supabase(new_img_file)

                if updated_content or updated_image_url:
                    return key, {
                        "content": updated_content,
                        "image_url": updated_image_url,
                    }
                return key, None

            keys = ["A", "B", "C", "D"]
            results = await asyncio.gather(*(process_update_option(k) for k in keys))
            db_question.options = {
                key: value for key, value in results if value is not None
            }

        # Bỏ qua các trường option text vì đã xử lý ở trên
        for opt_key in [
            "option_A_content",
            "option_B_content",
            "option_C_content",
            "option_D_content",
        ]:
            update_data.pop(opt_key, None)

        if "parent_id" in update_data:
            parent_id = update_data["parent_id"]
            update_data["parent_id"] = UUID(parent_id) if parent_id else None

        if update_data.get("question_type"):
            q_type = update_data["question_type"]
            update_data["question_type"] = resolve_question_type(q_type) or q_type

        for field, value in update_data.items():
            setattr(db_question, field, value)

        # Sửa xong mà trùng với câu khác trong ngân hàng thì không cho lưu.
        # (Câu có ảnh không chống trùng nên tới đây chưa upload ảnh mới nào.)
        # Xoá hash cũ trước: truy vấn bên dưới sẽ autoflush row đang sửa, hash cũ
        # với parent_id mới có thể đụng unique index.
        new_hash = fingerprint_of_question(db_question)
        db_question.content_hash = None
        if new_hash:
            key = _dup_key(new_hash, db_question.parent_id)
            existing = (await self.find_existing_by_keys(db, {key})).get(key)
            if existing and existing != db_question.id:
                is_passage = bool(db_question.is_passage)
                await db.rollback()
                raise _duplicate_error(existing, is_passage)
        db_question.content_hash = new_hash

        # 5. Lưu vào DB
        async with _duplicate_guard(db):
            await db.commit()
        await db.refresh(db_question)

        return db_question

    async def get_questions_by_questions_ids(
        self, db: AsyncSession, question_ids: list[str]
    ):
        stmt = select(Questions).where(Questions.id.in_(question_ids))
        result = await db.execute(stmt)
        return result.scalars().all()
