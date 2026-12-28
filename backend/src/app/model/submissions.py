import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.app.core.database import Base


class Submission(Base):
    """Một lượt làm bài của học sinh (đã đăng nhập) trong một phòng thi."""

    __tablename__ = "submissions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('doing', 'submitted', 'graded')",
            name="submissions_status_check",
        ),
        Index("idx_submissions_room_student", "room_id", "student_id"),
        # Mỗi học sinh chỉ có tối đa một bài đang làm trong một phòng
        # (bấm "vào phòng" hai lần không tạo hai bài).
        Index(
            "uq_submissions_room_student_doing",
            "room_id",
            "student_id",
            unique=True,
            postgresql_where=text("status = 'doing'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    # RESTRICT: phòng đã có bài làm thì không xoá được.
    room_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("exam_rooms.id", ondelete="RESTRICT"),
        nullable=False,
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    paper_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("exam_papers.id", ondelete="RESTRICT"),
        nullable=False,
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Xem SubmissionStatus.
    status: Mapped[str] = mapped_column(
        String, nullable=False, server_default=text("'doing'")
    )
    total_score: Mapped[Decimal | None] = mapped_column(Numeric, nullable=True)
    cheat_logs: Mapped[list | None] = mapped_column(
        JSONB, nullable=True, server_default=text("'[]'::jsonb")
    )
    teacher_comment: Mapped[str | None] = mapped_column(Text, nullable=True)

    answers = relationship(
        "StudentAnswer",
        back_populates="submission",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
