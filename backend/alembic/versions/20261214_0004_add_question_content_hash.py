"""add content_hash to questions (chống lưu trùng câu hỏi)

Revision ID: 20261214_0004
Revises: 20261201_0003
Create Date: 2026-12-14

- Thêm cột content_hash và tính lại cho toàn bộ câu hỏi đang có.
- Dữ liệu cũ đã trùng: câu tạo sớm nhất giữ content_hash, các bản trùng sau
  để NULL (không xoá vì có thể đang nằm trong đề thi). Câu mới trùng nội dung
  sẽ khớp với câu giữ hash.
- Unique index trên (content_hash, parent_id) chặn trùng ở mức DB.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op
from src.app.utils.question_fingerprint import fingerprint_of_question

revision: str = "20261214_0004"
down_revision: str | None = "20261201_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDEX_NAME = "uq_questions_content_hash_parent"
NIL_UUID = "00000000-0000-0000-0000-000000000000"


def upgrade() -> None:
    op.add_column("questions", sa.Column("content_hash", sa.String(64), nullable=True))

    bind = op.get_bind()
    rows = bind.execute(
        sa.text(
            "SELECT id, subject, content, is_passage, options, image_url, parent_id "
            "FROM questions ORDER BY created_at NULLS LAST, id"
        )
    ).mappings()

    seen: set[tuple[str, str]] = set()
    updates: list[dict[str, str]] = []
    for row in rows:
        digest = fingerprint_of_question(dict(row))
        if digest is None:
            continue
        key = (digest, str(row["parent_id"] or NIL_UUID))
        if key in seen:
            continue  # bản trùng tạo sau: để NULL
        seen.add(key)
        updates.append({"id": row["id"], "h": digest})

    if updates:
        bind.execute(
            sa.text("UPDATE questions SET content_hash = :h WHERE id = :id"), updates
        )

    op.create_index(
        INDEX_NAME,
        "questions",
        ["content_hash", sa.text(f"COALESCE(parent_id, '{NIL_UUID}'::uuid)")],
        unique=True,
        postgresql_where=sa.text("content_hash IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index(INDEX_NAME, table_name="questions")
    op.drop_column("questions", "content_hash")
