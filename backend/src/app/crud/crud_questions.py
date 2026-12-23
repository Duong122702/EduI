import asyncio
from uuid import UUID, uuid4

from fastapi import UploadFile, status
from sqlalchemy import delete, desc, exists, func, select, update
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
from src.app.utils.storage import delete_file_from_supabase, upload_file_to_supabase
from src.app.utils.topics import normalize_topic, split_topics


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
            )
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
            parent_id=UUID(data.parent_id) if data.parent_id else None,
        )
        db.add(db_question)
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

    async def add_multiple_questions_crud(
        self, db: AsyncSession, question_data: list[dict]
    ) -> list[str]:
        """
        Lưu danh sách câu hỏi trích xuất (gồm cả đoạn văn chung) trong 1 transaction.
        Trả về id theo ĐÚNG thứ tự đầu vào để dùng làm thứ tự câu trong đề.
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
            return []

        # Đoạn văn cha phải được insert trước câu con (ràng buộc FK parent_id).
        db.add_all([r for r in rows if r.is_passage])
        await db.flush()
        db.add_all([r for r in rows if not r.is_passage])
        await db.commit()

        return [str(r.id) for r in rows]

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

        # 5. Lưu vào DB
        await db.commit()
        await db.refresh(db_question)

        return db_question

    async def get_questions_by_questions_ids(
        self, db: AsyncSession, question_ids: list[str]
    ):
        stmt = select(Questions).where(Questions.id.in_(question_ids))
        result = await db.execute(stmt)
        return result.scalars().all()
