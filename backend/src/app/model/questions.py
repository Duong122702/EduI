import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    String,
    false,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.app.core.database import Base


class Questions(Base):
    __tablename__ = "questions"
    # Chống lưu trùng: cùng content_hash trong cùng một đoạn văn cha (hoặc cùng
    # là câu độc lập) thì chỉ được có một câu. NULL = câu không chống trùng
    # (câu có ảnh) nên không bị ràng buộc. Xem utils/question_fingerprint.py.
    __table_args__ = (
        Index(
            "uq_questions_content_hash_parent",
            "content_hash",
            text("COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)"),
            unique=True,
            postgresql_where=text("content_hash IS NOT NULL"),
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True
    )
    source_label: Mapped[str] = mapped_column(String, nullable=True)
    content: Mapped[str] = mapped_column(String, nullable=False)
    question_type: Mapped[str] = mapped_column(String, nullable=False)
    options: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    correct_answer: Mapped[str] = mapped_column(String, nullable=False)
    explanation: Mapped[str | None] = mapped_column(String, nullable=True)
    score_weight: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    topic: Mapped[str | None] = mapped_column(String, nullable=True)
    level: Mapped[str | None] = mapped_column(String, nullable=True)
    subject: Mapped[str] = mapped_column(String, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String, nullable=True)
    content_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # Xoá đoạn văn chung -> DB tự xoá các câu con (ON DELETE CASCADE).
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("questions.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    # Đoạn văn chung cho nhiều câu (câu chùm): chỉ có nội dung/ảnh,
    # không có đáp án, không tính điểm. question_type = loại của các câu con.
    is_passage: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )
    # Không cascade xoá: câu hỏi đang nằm trong đề thì không được xoá
    # (passive_deletes="all" để ORM không tự gỡ liên kết, nhường DB chặn).
    question_exams = relationship(
        "QuestionExam",
        back_populates="question",
        cascade="save-update, merge",
        passive_deletes="all",
    )
