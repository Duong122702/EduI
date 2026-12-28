import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.app.core.database import Base


class ExamPaper(Base):
    """
    Một mã đề (bản đã trộn) của phòng thi. Mã đề thuộc phòng, không thuộc đề:
    đề của mã đề lấy qua room.exam_id.
    """

    __tablename__ = "exam_papers"
    __table_args__ = (
        UniqueConstraint("room_id", "paper_code", name="uq_exam_papers_room_code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    room_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("exam_rooms.id", ondelete="CASCADE"),
        nullable=False,
    )
    paper_code: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    room = relationship("ExamRoom", back_populates="papers")
    paper_questions = relationship(
        "PaperQuestion",
        back_populates="paper",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="PaperQuestion.question_order",
    )
