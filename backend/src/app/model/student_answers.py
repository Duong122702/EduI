import uuid
from decimal import Decimal

from sqlalchemy import Boolean, ForeignKey, Numeric, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.app.core.database import Base


class StudentAnswer(Base):
    """Câu trả lời của học sinh cho một câu trong một lượt làm bài."""

    __tablename__ = "student_answers"
    __table_args__ = (
        # Mỗi câu chỉ có một câu trả lời trong một bài làm (lưu đè khi đổi đáp án).
        UniqueConstraint(
            "submission_id", "question_id", name="uq_student_answers_submission_question"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    submission_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("submissions.id", ondelete="CASCADE"),
        nullable=False,
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("questions.id", ondelete="CASCADE"),
        nullable=False,
    )
    # Lưu theo nhãn GỐC của câu hỏi (đã đổi ngược qua paper_questions.option_order),
    # để chấm điểm và thống kê không phụ thuộc mã đề.
    selected_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    score_earned: Mapped[Decimal | None] = mapped_column(
        Numeric, nullable=True, server_default=text("0.00")
    )

    submission = relationship("Submission", back_populates="answers")
