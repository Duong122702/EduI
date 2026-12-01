"""add is_passage to questions

Revision ID: 20261201_0001
Revises:
Create Date: 2026-12-01

Migration đầu tiên của project (DB trước đó được tạo thủ công, chưa có
bảng alembic_version). Chỉ thêm cột, không đụng tới các bảng khác.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261201_0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "questions",
        sa.Column(
            "is_passage",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    # Dữ liệu cũ: câu nào đang là cha của câu khác thì là đoạn văn chung.
    op.execute(
        """
        UPDATE questions q
        SET is_passage = TRUE
        WHERE EXISTS (SELECT 1 FROM questions c WHERE c.parent_id = q.id)
        """
    )


def downgrade() -> None:
    op.drop_column("questions", "is_passage")
