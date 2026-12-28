import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, SmallInteger, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.app.core.database import Base


class PaperQuestion(Base):
    """
    Vị trí của một câu trong một mã đề, kèm cách trộn đáp án.
    Gồm cả dòng của đoạn văn chung để giữ đúng thứ tự hiển thị.
    """

    __tablename__ = "paper_questions"
    __table_args__ = (
        UniqueConstraint("paper_id", "question_order", name="uq_paper_questions_order"),
        UniqueConstraint(
            "paper_id", "exam_question_id", name="uq_paper_questions_question"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    paper_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("exam_papers.id", ondelete="CASCADE"),
        nullable=False,
    )
    # RESTRICT: câu đã nằm trong mã đề thì không gỡ khỏi đề được (lớp chặn cuối,
    # service đã chặn trước bằng EXAM_IN_USE).
    exam_question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("exam_questions.id", ondelete="RESTRICT"),
        nullable=False,
    )
    # Thứ tự trong mã đề, bắt đầu từ 1.
    question_order: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    # Nhãn hiển thị -> nhãn gốc, vd {"A": "C", "B": "A", "C": "D", "D": "B"}.
    # {} khi câu không trộn đáp án (trả lời ngắn, đoạn văn chung, hoặc tắt trộn).
    option_order: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    paper = relationship("ExamPaper", back_populates="paper_questions")
    exam_question = relationship("QuestionExam")
