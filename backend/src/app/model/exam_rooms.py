import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.app.core.database import Base


class ExamRoom(Base):
    """
    Phòng thi: một lần tổ chức thi cho đúng một đề.
    Trạng thái không lưu mà suy ra từ start_time / end_time / closed_at.
    Phòng đã kết thúc hoặc đã đóng thì không mở lại; muốn thi lại thì tạo phòng mới.
    """

    __tablename__ = "exam_rooms"
    __table_args__ = (
        UniqueConstraint("room_code", name="uq_exam_rooms_room_code"),
        CheckConstraint("end_time > start_time", name="ck_exam_rooms_time_range"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    # RESTRICT: đề đã có phòng thì không xoá được (phòng giữ bài làm, điểm).
    exam_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("exams.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String, nullable=False)
    room_code: Mapped[str] = mapped_column(String, nullable=False)
    start_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # Lưu dạng đọc được vì giáo viên cần xem lại để đọc cho lớp.
    # Chỉ trả về cho chủ phòng, không bao giờ trả cho học sinh hay ghi log.
    password: Mapped[str | None] = mapped_column(String, nullable=True)
    settings: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    # Giáo viên đóng phòng sớm. Có giá trị = phòng đã đóng vĩnh viễn.
    closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    papers = relationship(
        "ExamPaper",
        back_populates="room",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="ExamPaper.paper_code",
    )
