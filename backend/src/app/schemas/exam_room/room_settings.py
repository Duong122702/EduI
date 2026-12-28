from pydantic import Field, model_validator

from src.app.constant.statuses import ResultVisibility
from src.app.schemas.base import AppBaseModel
from src.app.services.paper_shuffle_service import MAX_PAPERS


class AntiCheatSettings(AppBaseModel):
    detect_tab_switch: bool = True
    max_violations: int = Field(3, ge=1, le=50, description="Số lần vi phạm tối đa")
    auto_submit_on_exceed: bool = True


class RoomSettings(AppBaseModel):
    """
    Cấu hình phòng thi, lưu trong exam_rooms.settings (jsonb, snake_case).
    Field thiếu trong dữ liệu cũ lấy giá trị mặc định, nên thêm field mới
    không cần migration.
    """

    num_papers: int = Field(1, ge=1, le=MAX_PAPERS, description="Số mã đề")
    shuffle_questions: bool = True
    shuffle_options: bool = True
    max_attempts: int = Field(1, ge=1, le=10, description="Số lượt làm bài tối đa")
    late_join_minutes: int | None = Field(
        None,
        ge=0,
        description="Sau giờ bắt đầu bao nhiêu phút thì không cho vào; null = tới hết giờ",
    )
    show_score: ResultVisibility = ResultVisibility.AFTER_SUBMIT
    show_answers: ResultVisibility = ResultVisibility.AFTER_END
    anti_cheat: AntiCheatSettings = Field(default_factory=AntiCheatSettings)

    @model_validator(mode="after")
    def _single_paper_without_shuffle(self) -> "RoomSettings":
        # Không trộn gì thì các mã đề giống hệt nhau: chỉ cần một mã đề.
        if not self.shuffle_questions and not self.shuffle_options:
            self.num_papers = 1
        return self

    def to_db(self) -> dict:
        return self.model_dump(mode="json")

    @classmethod
    def from_db(cls, value: dict | None) -> "RoomSettings":
        return cls.model_validate(value or {})
