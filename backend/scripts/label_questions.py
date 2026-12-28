"""Gắn nhãn level/topic cho câu hỏi bằng Claude Message Batches API.

Chạy từ thư mục backend/:
    python -m scripts.label_questions submit --limit 3000
    python -m scripts.label_questions status <batch_id>
    python -m scripts.label_questions collect <batch_id>
"""

import argparse
import asyncio
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import anthropic
from anthropic.types.message_create_params import MessageCreateParamsNonStreaming
from anthropic.types.messages.batch_create_params import Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import aliased

from src.app.core.config import settings
from src.app.model.questions import Questions

OUTPUT_DIR = Path(__file__).resolve().parents[1] / "data" / "labeling"

LEVELS = ["Nhận biết", "Thông hiểu", "Vận dụng", "Vận dụng cao"]

# Sửa danh sách này cho khớp chương trình bạn muốn phân loại.
TOPICS: dict[str, list[str]] = {
    "Hóa học": [
        "Cấu tạo nguyên tử, bảng tuần hoàn, liên kết hóa học",
        "Phản ứng oxi hóa - khử, năng lượng và tốc độ phản ứng",
        "Cân bằng hóa học, pH, nitrogen và sulfur",
        "Đại cương hóa hữu cơ và hydrocarbon",
        "Dẫn xuất halogen, alcohol, phenol, carbonyl, carboxylic acid",
        "Ester, lipid, xà phòng và chất giặt rửa",
        "Carbohydrate",
        "Amine, amino acid, peptide, protein",
        "Polymer và vật liệu polymer",
        "Pin điện và điện phân",
        "Đại cương kim loại, kim loại nhóm IA và IIA",
        "Kim loại chuyển tiếp dãy thứ nhất và phức chất",
        "Khác",
    ],
}

SYSTEM_PROMPT = """Bạn là giáo viên THPT giàu kinh nghiệm ra đề thi môn {subject} theo chương trình GDPT 2018.
Nhiệm vụ: phân loại MỘT câu hỏi theo mức độ nhận thức và chủ đề.

MỨC ĐỘ (level):
- Nhận biết: nhắc lại hoặc nhận ra khái niệm, công thức, tính chất, hiện tượng; không cần suy luận hay tính toán.
- Thông hiểu: giải thích hoặc áp dụng trực tiếp một kiến thức, viết phương trình, tính toán 1-2 bước.
- Vận dụng: phối hợp nhiều kiến thức, bài toán nhiều bước, phân tích thí nghiệm quen thuộc.
- Vận dụng cao: tình huống mới hoặc thực tiễn phức tạp, bài toán hỗn hợp nhiều quá trình, cần suy luận sâu.

CHỦ ĐỀ (topic): chọn đúng MỘT chủ đề trong danh sách sau; nếu không khớp chủ đề nào, chọn "Khác".
{topics}

Chỉ phân loại dựa trên nội dung câu hỏi, không giải bài."""


def build_schema(topics: list[str]) -> dict:
    return {
        "type": "object",
        "properties": {
            "level": {"type": "string", "enum": LEVELS},
            "topic": {"type": "string", "enum": topics},
        },
        "required": ["level", "topic"],
        "additionalProperties": False,
    }


def format_question(q: Questions, passage: str | None) -> str:
    parts = []
    if passage:
        parts.append(f"ĐOẠN VĂN/NGỮ CẢNH CHUNG:\n{passage}")
    parts.append(f"LOẠI CÂU: {q.question_type}")
    parts.append(f"CÂU HỎI:\n{q.content}")
    if isinstance(q.options, dict):
        lines = []
        for key in ("A", "B", "C", "D"):
            opt = q.options.get(key)
            text = opt.get("content", "") if isinstance(opt, dict) else (opt or "")
            if text:
                lines.append(f"{key}. {text}")
        if lines:
            parts.append("PHƯƠNG ÁN:\n" + "\n".join(lines))
    if q.image_url:
        parts.append("(Câu hỏi có hình minh họa, không hiển thị ở đây.)")
    return "\n\n".join(parts)


async def fetch_questions(subject: str, limit: int, only_unlabeled: bool) -> list[dict]:
    engine = create_async_engine(
        settings.DATABASE_URL, echo=False, connect_args={"statement_cache_size": 0}
    )
    session_factory = async_sessionmaker(bind=engine, expire_on_commit=False)
    parent = aliased(Questions)
    stmt = (
        select(Questions, parent.content)
        .outerjoin(parent, Questions.parent_id == parent.id)
        .where(Questions.is_passage.is_(False))
        .where(Questions.subject.ilike(f"%{subject}%"))
        .order_by(Questions.created_at)
        .limit(limit)
    )
    if only_unlabeled:
        stmt = stmt.where(Questions.level.is_(None))
    try:
        async with session_factory() as session:
            rows = (await session.execute(stmt)).all()
    finally:
        await engine.dispose()

    return [
        {
            "id": str(q.id),
            "subject": q.subject,
            "question_type": q.question_type,
            "content": q.content,
            "options": q.options,
            "passage": passage,
            "prompt": format_question(q, passage),
        }
        for q, passage in rows
    ]


def cmd_submit(args: argparse.Namespace) -> None:
    topics = TOPICS.get(args.subject)
    if not topics:
        sys.exit(f"Chưa có danh sách chủ đề cho môn '{args.subject}'. Thêm vào TOPICS.")

    questions = asyncio.run(fetch_questions(args.subject, args.limit, args.only_unlabeled))
    if not questions:
        sys.exit("Không tìm thấy câu hỏi nào phù hợp.")
    print(f"Lấy được {len(questions)} câu hỏi môn {args.subject}.")

    system = [
        {
            "type": "text",
            "text": SYSTEM_PROMPT.format(
                subject=args.subject, topics="\n".join(f"- {t}" for t in topics)
            ),
            "cache_control": {"type": "ephemeral"},
        }
    ]
    schema = build_schema(topics)
    requests = [
        Request(
            custom_id=q["id"],
            params=MessageCreateParamsNonStreaming(
                model=args.model,
                max_tokens=2048,
                system=system,
                output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}},
                messages=[{"role": "user", "content": q["prompt"]}],
            ),
        )
        for q in questions
    ]

    if args.dry_run:
        print("Dry run - request đầu tiên:")
        print(json.dumps(requests[0], ensure_ascii=False, indent=2, default=str))
        return

    client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY or None)
    batch = client.messages.batches.create(requests=requests)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    snapshot = OUTPUT_DIR / f"{batch.id}_questions.jsonl"
    with snapshot.open("w", encoding="utf-8") as f:
        for q in questions:
            f.write(json.dumps(q, ensure_ascii=False) + "\n")
    meta = {
        "batch_id": batch.id,
        "subject": args.subject,
        "model": args.model,
        "topics": topics,
        "levels": LEVELS,
        "num_requests": len(requests),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    (OUTPUT_DIR / f"{batch.id}_meta.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Đã tạo batch: {batch.id} ({batch.processing_status})")
    print(f"Kiểm tra: python -m scripts.label_questions status {batch.id}")


def cmd_status(args: argparse.Namespace) -> None:
    client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY or None)
    batch = client.messages.batches.retrieve(args.batch_id)
    c = batch.request_counts
    print(f"Trạng thái: {batch.processing_status}")
    print(
        f"processing={c.processing} succeeded={c.succeeded} errored={c.errored} "
        f"canceled={c.canceled} expired={c.expired}"
    )


def cmd_collect(args: argparse.Namespace) -> None:
    client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY or None)
    batch = client.messages.batches.retrieve(args.batch_id)
    if batch.processing_status != "ended":
        sys.exit(f"Batch chưa xong (đang {batch.processing_status}).")

    snapshot = OUTPUT_DIR / f"{args.batch_id}_questions.jsonl"
    questions = {}
    with snapshot.open(encoding="utf-8") as f:
        for line in f:
            q = json.loads(line)
            questions[q["id"]] = q

    labeled, failed = [], []
    usage = {"input": 0, "output": 0, "cache_read": 0}
    for result in client.messages.batches.results(args.batch_id):
        q = questions.get(result.custom_id)
        if q is None:
            continue
        if result.result.type != "succeeded":
            failed.append({"id": result.custom_id, "reason": result.result.type})
            continue
        msg = result.result.message
        usage["input"] += msg.usage.input_tokens
        usage["output"] += msg.usage.output_tokens
        usage["cache_read"] += msg.usage.cache_read_input_tokens or 0
        if msg.stop_reason != "end_turn":
            failed.append({"id": result.custom_id, "reason": msg.stop_reason})
            continue
        text = next((b.text for b in msg.content if b.type == "text"), "")
        try:
            label = json.loads(text)
        except json.JSONDecodeError:
            failed.append({"id": result.custom_id, "reason": "invalid_json"})
            continue
        labeled.append(
            {
                "id": q["id"],
                "subject": q["subject"],
                "text": q["prompt"],
                "level": label["level"],
                "topic": label["topic"],
                "human_reviewed": False,
            }
        )

    out = OUTPUT_DIR / f"{args.batch_id}_labels.jsonl"
    with out.open("w", encoding="utf-8") as f:
        for row in labeled:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    if failed:
        (OUTPUT_DIR / f"{args.batch_id}_failed.json").write_text(
            json.dumps(failed, ensure_ascii=False, indent=2), encoding="utf-8"
        )

    print(f"Gắn nhãn thành công: {len(labeled)} | lỗi: {len(failed)}")
    print(f"Token: input={usage['input']} cache_read={usage['cache_read']} output={usage['output']}")
    print(f"Kết quả: {out}")
    for field in ("level", "topic"):
        counts: dict[str, int] = {}
        for row in labeled:
            counts[row[field]] = counts.get(row[field], 0) + 1
        print(f"\nPhân bố {field}:")
        for k, v in sorted(counts.items(), key=lambda x: -x[1]):
            print(f"  {v:5d}  {k}")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    p_submit = sub.add_parser("submit", help="Lấy câu hỏi từ DB và tạo batch")
    p_submit.add_argument("--subject", default="Hóa học")
    p_submit.add_argument("--limit", type=int, default=3000)
    p_submit.add_argument("--model", default="claude-opus-5-5")
    p_submit.add_argument("--only-unlabeled", action="store_true", help="Chỉ lấy câu chưa có level")
    p_submit.add_argument("--dry-run", action="store_true", help="In request mẫu, không gửi")
    p_submit.set_defaults(func=cmd_submit)

    p_status = sub.add_parser("status", help="Xem tiến độ batch")
    p_status.add_argument("batch_id")
    p_status.set_defaults(func=cmd_status)

    p_collect = sub.add_parser("collect", help="Tải kết quả về file JSONL")
    p_collect.add_argument("batch_id")
    p_collect.set_defaults(func=cmd_collect)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
