"""cascade delete for passage children and exam questions

Revision ID: 20261201_0002
Revises: 20261201_0001
Create Date: 2026-12-01

- Xoá đoạn văn chung thì xoá luôn các câu con (questions.parent_id).
- Xoá câu hỏi / đề thi thì xoá luôn liên kết trong exam_questions
  (khớp với ondelete="CASCADE" đã khai báo ở model QuestionExam).
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261201_0002"
down_revision: str | None = "20261201_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _replace_fk(
    table: str, name: str, column: str, ref_table: str, ondelete: str | None, onupdate: str | None
) -> None:
    op.drop_constraint(name, table, type_="foreignkey")
    op.create_foreign_key(
        name, table, ref_table, [column], ["id"], ondelete=ondelete, onupdate=onupdate
    )


def upgrade() -> None:
    _replace_fk("questions", "questions_parent_id_fkey", "parent_id", "questions", "CASCADE", "CASCADE")
    _replace_fk("exam_questions", "exam_questions_question_id_fkey", "question_id", "questions", "CASCADE", None)
    _replace_fk("exam_questions", "exam_questions_exam_id_fkey", "exam_id", "exams", "CASCADE", None)


def downgrade() -> None:
    _replace_fk("exam_questions", "exam_questions_exam_id_fkey", "exam_id", "exams", None, None)
    _replace_fk("exam_questions", "exam_questions_question_id_fkey", "question_id", "questions", None, None)
    _replace_fk("questions", "questions_parent_id_fkey", "parent_id", "questions", None, "CASCADE")
