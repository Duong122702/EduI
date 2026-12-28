from pydantic import AwareDatetime, Field, field_validator, model_validator

from src.app.schemas.base import AppBaseModel
from src.app.schemas.exam_room.create_room_schema import normalize_password
from src.app.schemas.exam_room.room_settings import RoomSettings

# Các trường không được gửi null (null chỉ có nghĩa với password = bỏ mật khẩu).
_NOT_NULLABLE = ("name", "start_time", "end_time", "settings")


class UpdateRoomSchema(AppBaseModel):
    """
    Sửa phòng thi. Chỉ trường nào được gửi mới được xét (model_fields_set);
    trường gửi lên mà giá trị không đổi thì bỏ qua, kể cả khi đang bị khoá.
    `settings` là bộ cấu hình đầy đủ mới, không phải một phần.
    """

    name: str | None = Field(None, min_length=1, max_length=255)
    start_time: AwareDatetime | None = None
    end_time: AwareDatetime | None = None
    password: str | None = Field(
        None, description="Gửi null hoặc chuỗi rỗng để bỏ mật khẩu"
    )
    settings: RoomSettings | None = None

    @field_validator("name", mode="before")
    @classmethod
    def _strip_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("password", mode="before")
    @classmethod
    def _normalize_password(cls, value: object) -> object:
        return normalize_password(value)

    @model_validator(mode="after")
    def _check(self) -> "UpdateRoomSchema":
        for field in _NOT_NULLABLE:
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"Trường {field} không được để trống")
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValueError("Giờ kết thúc phải sau giờ bắt đầu")
        return self
