import uuid

from sqlalchemy import ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.app.core.database import Base


class QuestionExam(Base):
    # Tên bảng thật trong DB (trước đây model trỏ nhầm tới "question_exam" không tồn tại).
    __tablename__ = "exam_questions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        # Câu hỏi đang nằm trong đề thì không được xoá (DB chặn bằng RESTRICT).
        ForeignKey("questions.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    exam_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("exams.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    order_index: Mapped[int] = mapped_column(nullable=False, default=0)

    # Relationship ngược lại
    question = relationship("Questions", back_populates="question_exams")
    exam = relationship("Exam", back_populates="question_exams")
