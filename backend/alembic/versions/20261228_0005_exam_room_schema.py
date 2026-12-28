"""exam room schema: mã đề thuộc phòng, trạng thái đề, ràng buộc bài làm

Revision ID: 20261228_0005
Revises: 20261214_0004
Create Date: 2026-12-28

Chuẩn bị DB cho chức năng phòng thi (lúc viết, các bảng exam_rooms,
exam_papers, paper_questions, submissions, student_answers đều đang trống).

- exams.status: chỉ còn draft / published / archived (giá trị cũ -> draft),
  NOT NULL, mặc định 'draft'.
- exam_rooms: exam_id NOT NULL và RESTRICT (đề đã có phòng thì không xoá được),
  room_code UNIQUE (trước đây chỉ có index thường), end_time > start_time,
  thêm closed_at để giáo viên đóng phòng sớm.
- exam_papers: mã đề thuộc phòng -> thêm room_id, bỏ exam_id;
  paper_code không trùng trong một phòng.
- paper_questions: mỗi vị trí / mỗi câu xuất hiện đúng một lần trong một mã đề;
  câu đã nằm trong mã đề thì không gỡ khỏi đề được (RESTRICT).
- submissions: các cột khoá NOT NULL; phòng đã có bài làm thì không xoá được
  (RESTRICT); mỗi học sinh chỉ có một bài 'doing' trong một phòng.
- student_answers: NOT NULL; mỗi câu một câu trả lời trong một bài làm.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261228_0005"
down_revision: str | None = "20261214_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

EXAM_STATUSES = "('draft', 'published', 'archived')"


def _replace_fk(
    table: str, name: str, column: str, ref_table: str, ondelete: str | None
) -> None:
    op.drop_constraint(name, table, type_="foreignkey")
    op.create_foreign_key(name, table, ref_table, [column], ["id"], ondelete=ondelete)


def _set_nullable(table: str, columns: dict[str, sa.types.TypeEngine], nullable: bool) -> None:
    for column, type_ in columns.items():
        op.alter_column(table, column, existing_type=type_, nullable=nullable)


def _require_empty(*tables: str) -> None:
    """Migration đổi khoá / NOT NULL không chuyển dữ liệu: dừng nếu bảng đã có dữ liệu."""
    bind = op.get_bind()
    for table in tables:
        if bind.execute(sa.text(f"SELECT EXISTS (SELECT 1 FROM {table})")).scalar():
            raise RuntimeError(
                f"Bảng {table} đã có dữ liệu; migration 20261228_0005 viết cho bảng trống. "
                "Cần bổ sung bước chuyển dữ liệu trước khi chạy."
            )


def upgrade() -> None:
    _require_empty("exam_rooms", "exam_papers", "paper_questions", "submissions", "student_answers")
    uuid = postgresql.UUID(as_uuid=True)

    # --- exams.status ----------------------------------------------------
    op.execute(
        f"UPDATE exams SET status = 'draft' "
        f"WHERE status IS NULL OR status NOT IN {EXAM_STATUSES}"
    )
    op.alter_column(
        "exams", "status", existing_type=sa.String(), nullable=False, server_default="draft"
    )
    op.create_check_constraint("ck_exams_status", "exams", f"status IN {EXAM_STATUSES}")

    # --- exam_rooms ------------------------------------------------------
    _set_nullable("exam_rooms", {"exam_id": uuid}, nullable=False)
    _replace_fk("exam_rooms", "exam_rooms_exam_id_fkey", "exam_id", "exams", "RESTRICT")
    op.create_index("ix_exam_rooms_exam_id", "exam_rooms", ["exam_id"])
    op.drop_index("idx_exam_rooms_code", table_name="exam_rooms")
    op.create_unique_constraint("uq_exam_rooms_room_code", "exam_rooms", ["room_code"])
    op.create_check_constraint("ck_exam_rooms_time_range", "exam_rooms", "end_time > start_time")
    op.add_column("exam_rooms", sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True))

    # --- exam_papers: thuộc phòng thay vì thuộc đề ------------------------
    op.drop_constraint("exam_papers_exam_id_fkey", "exam_papers", type_="foreignkey")
    op.drop_column("exam_papers", "exam_id")
    op.add_column("exam_papers", sa.Column("room_id", uuid, nullable=False))
    op.create_foreign_key(
        "exam_papers_room_id_fkey", "exam_papers", "exam_rooms",
        ["room_id"], ["id"], ondelete="CASCADE",
    )
    op.create_unique_constraint(
        "uq_exam_papers_room_code", "exam_papers", ["room_id", "paper_code"]
    )

    # --- paper_questions -------------------------------------------------
    _replace_fk(
        "paper_questions", "paper_questions_exam_question_id_fkey",
        "exam_question_id", "exam_questions", "RESTRICT",
    )
    op.create_unique_constraint(
        "uq_paper_questions_order", "paper_questions", ["paper_id", "question_order"]
    )
    op.create_unique_constraint(
        "uq_paper_questions_question", "paper_questions", ["paper_id", "exam_question_id"]
    )

    # --- submissions -----------------------------------------------------
    _set_nullable(
        "submissions",
        {
            "room_id": uuid,
            "student_id": uuid,
            "paper_id": uuid,
            "status": sa.String(),
            "started_at": sa.DateTime(timezone=True),
        },
        nullable=False,
    )
    _replace_fk("submissions", "submissions_room_id_fkey", "room_id", "exam_rooms", "RESTRICT")
    op.create_index(
        "uq_submissions_room_student_doing",
        "submissions",
        ["room_id", "student_id"],
        unique=True,
        postgresql_where=sa.text("status = 'doing'"),
    )

    # --- student_answers -------------------------------------------------
    _set_nullable("student_answers", {"submission_id": uuid, "question_id": uuid}, nullable=False)
    # Unique (submission_id, question_id) đã phủ việc tìm theo submission_id.
    op.drop_index("idx_student_answers_submission", table_name="student_answers")
    op.create_unique_constraint(
        "uq_student_answers_submission_question",
        "student_answers",
        ["submission_id", "question_id"],
    )


def downgrade() -> None:
    uuid = postgresql.UUID(as_uuid=True)

    # --- student_answers -------------------------------------------------
    op.drop_constraint(
        "uq_student_answers_submission_question", "student_answers", type_="unique"
    )
    op.create_index("idx_student_answers_submission", "student_answers", ["submission_id"])
    _set_nullable("student_answers", {"submission_id": uuid, "question_id": uuid}, nullable=True)

    # --- submissions -----------------------------------------------------
    op.drop_index("uq_submissions_room_student_doing", table_name="submissions")
    _replace_fk("submissions", "submissions_room_id_fkey", "room_id", "exam_rooms", "CASCADE")
    _set_nullable(
        "submissions",
        {
            "room_id": uuid,
            "student_id": uuid,
            "paper_id": uuid,
            "status": sa.String(),
            "started_at": sa.DateTime(timezone=True),
        },
        nullable=True,
    )

    # --- paper_questions -------------------------------------------------
    op.drop_constraint("uq_paper_questions_question", "paper_questions", type_="unique")
    op.drop_constraint("uq_paper_questions_order", "paper_questions", type_="unique")
    _replace_fk(
        "paper_questions", "paper_questions_exam_question_id_fkey",
        "exam_question_id", "exam_questions", "CASCADE",
    )

    # --- exam_papers: trả exam_id lại, lấy theo đề của phòng -------------
    op.drop_constraint("uq_exam_papers_room_code", "exam_papers", type_="unique")
    op.add_column("exam_papers", sa.Column("exam_id", uuid, nullable=True))
    op.execute(
        "UPDATE exam_papers p SET exam_id = r.exam_id FROM exam_rooms r WHERE r.id = p.room_id"
    )
    op.create_foreign_key(
        "exam_papers_exam_id_fkey", "exam_papers", "exams",
        ["exam_id"], ["id"], ondelete="RESTRICT",
    )
    op.drop_constraint("exam_papers_room_id_fkey", "exam_papers", type_="foreignkey")
    op.drop_column("exam_papers", "room_id")

    # --- exam_rooms ------------------------------------------------------
    op.drop_column("exam_rooms", "closed_at")
    op.drop_constraint("ck_exam_rooms_time_range", "exam_rooms", type_="check")
    op.drop_constraint("uq_exam_rooms_room_code", "exam_rooms", type_="unique")
    op.create_index("idx_exam_rooms_code", "exam_rooms", ["room_code"])
    op.drop_index("ix_exam_rooms_exam_id", table_name="exam_rooms")
    _replace_fk("exam_rooms", "exam_rooms_exam_id_fkey", "exam_id", "exams", "CASCADE")
    _set_nullable("exam_rooms", {"exam_id": uuid}, nullable=True)

    # --- exams.status ----------------------------------------------------
    op.drop_constraint("ck_exams_status", "exams", type_="check")
    op.alter_column(
        "exams", "status", existing_type=sa.String(), nullable=True, server_default=None
    )
