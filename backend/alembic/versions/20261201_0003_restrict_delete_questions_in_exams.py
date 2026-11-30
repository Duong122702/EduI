"""restrict deleting questions that are used in exams

Revision ID: 20261201_0003
Revises: 20261201_0002
Create Date: 2026-12-01

Không cho xoá câu hỏi đang nằm trong đề thi: exam_questions.question_id
chuyển từ ON DELETE CASCADE sang ON DELETE RESTRICT. API đã chặn và báo lỗi
rõ ràng trước, ràng buộc này là lớp bảo vệ cuối ở DB.
(Xoá đề thi vẫn xoá liên kết theo exam_id như cũ.)
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261201_0003"
down_revision: str | None = "20261201_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

FK = "exam_questions_question_id_fkey"


def _set_ondelete(ondelete: str) -> None:
    op.drop_constraint(FK, "exam_questions", type_="foreignkey")
    op.create_foreign_key(
        FK, "exam_questions", "questions", ["question_id"], ["id"], ondelete=ondelete
    )


def upgrade() -> None:
    _set_ondelete("RESTRICT")


def downgrade() -> None:
    _set_ondelete("CASCADE")
