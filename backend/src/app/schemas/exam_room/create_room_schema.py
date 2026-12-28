import uuid

from pydantic import AwareDatetime, Field, field_validator, model_validator

from src.app.schemas.base import AppBaseModel
from src.app.schemas.exam_room.room_settings import RoomSettings

PASSWORD_MIN_LENGTH = 4
PASSWORD_MAX_LENGTH = 32


def normalize_password(value: object) -> object:
    """Cắt khoảng trắng; chuỗi rỗng = không đặt mật khẩu; kiểm tra độ dài."""
    if isinstance(value, str):
        value = value.strip()
        if not value:
            return None
        if not PASSWORD_MIN_LENGTH <= len(value) <= PASSWORD_MAX_LENGTH:
            raise ValueError(
                f"Mật khẩu phòng phải từ {PASSWORD_MIN_LENGTH} đến {PASSWORD_MAX_LENGTH} ký tự"
            )
    return value


class CreateRoomSchema(AppBaseModel):
    exam_id: uuid.UUID
    name: str = Field(..., min_length=1, max_length=255, description="Tên phòng thi")
    # Bắt buộc có múi giờ (vd "2026-12-30T08:00:00+07:00") để không lệch giờ.
    start_time: AwareDatetime
    end_time: AwareDatetime
    password: str | None = Field(
        None,
        description=f"Mật khẩu phòng ({PASSWORD_MIN_LENGTH}-{PASSWORD_MAX_LENGTH} ký tự), bỏ trống nếu không cần",
    )
    settings: RoomSettings = Field(default_factory=RoomSettings)

    @field_validator("name", mode="before")
    @classmethod
    def _strip_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("password", mode="before")
    @classmethod
    def _normalize_password(cls, value: object) -> object:
        return normalize_password(value)

    @model_validator(mode="after")
    def _check_time_range(self) -> "CreateRoomSchema":
        if self.end_time <= self.start_time:
            raise ValueError("Giờ kết thúc phải sau giờ bắt đầu")
        return self
