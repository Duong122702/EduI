import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from src.app.services.ai_agents import prompts
from src.app.services.ai_agents.chains import (
    run_chain_1_router,
    run_chain_2_parser,
)
from src.app.services.ai_agents.normalize import normalize_section_questions

logger = logging.getLogger("fastapi_logger")

DATASET_DIR = Path(__file__).resolve().parents[4] / "data" / "finetune_raw"


def _get_prompt_template(routing_group: str) -> str:
    if routing_group == "KHXH":
        return prompts.PROMPT_CHAIN_2_KHXH
    if routing_group == "Ngoại ngữ":
        return prompts.PROMPT_CHAIN_2_ENGLISH
    return prompts.PROMPT_CHAIN_2_KHTN


def _log_training_sample(
    section: dict[str, Any],
    exam_meta: dict[str, Any],
    output: list[dict[str, Any]],
) -> None:
    try:
        DATASET_DIR.mkdir(parents=True, exist_ok=True)
        ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        subject = exam_meta.get("subject", "unknown")
        section_name = section.get("section_name", "unknown")
        slug = f"{ts}_{subject}_{section_name}".replace(" ", "_")

        group = exam_meta.get("routing_group", "KHTN")
        system_prompt = (
            _get_prompt_template(group)
            .replace("{subject}", exam_meta.get("subject", "Chung"))
            .replace("{exam_name}", exam_meta.get("exam_name", "Đề thi"))
            .replace("{question_type}", section.get("question_type", "Trắc nghiệm"))
        )

        sample = {
            "id": slug,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "metadata": {
                "exam_name": exam_meta.get("exam_name"),
                "subject": subject,
                "routing_group": group,
                "section_name": section_name,
                "question_type": section.get("question_type"),
                "num_questions": len(output),
            },
            "input": {
                "system_prompt": system_prompt,
                "raw_content": section.get("raw_content", ""),
            },
            "output": output,
            "human_reviewed": False,
        }

        filepath = DATASET_DIR / f"{slug}.json"
        filepath.write_text(
            json.dumps(sample, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        logger.info(f"    [Dataset] Saved training sample: {filepath.name}")
    except Exception as e:
        logger.warning(f"    [Dataset] Failed to save sample: {e}")


def _find_marker_pos(raw_text: str, marker: str) -> int:
    import re
    pos = raw_text.find(marker)
    if pos >= 0:
        return pos
    normalized = r"\s+".join(re.escape(w) for w in marker.split())
    m = re.search(normalized, raw_text, re.IGNORECASE)
    return m.start() if m else -1


def _split_text_by_markers(raw_text: str, sections: list[dict[str, Any]]) -> list[dict[str, Any]]:
    markers = []
    for sec in sections:
        marker = sec.get("start_marker")
        if marker and isinstance(marker, str):
            pos = _find_marker_pos(raw_text, marker)
            markers.append((pos if pos >= 0 else 0, sec))
        else:
            markers.append((0, sec))

    markers.sort(key=lambda x: x[0])

    result = []
    for i, (pos, sec) in enumerate(markers):
        if i + 1 < len(markers):
            end_pos = markers[i + 1][0]
        else:
            end_pos = len(raw_text)
        sec_with_content = {**sec, "raw_content": raw_text[pos:end_pos]}
        result.append(sec_with_content)

    return result


async def extract_exam_from_text(raw_text: str) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    logger.info(">>> Chain 1: Routing & Phân tách phần thi...")
    macro_data = await run_chain_1_router(raw_text)
    exam_meta = macro_data.get("exam_metadata", {})
    sections_meta = macro_data.get("sections", [])

    sections = _split_text_by_markers(raw_text, sections_meta)
    logger.info(f">>> Đã tách {len(sections)} phần từ văn bản.")

    logger.info(f">>> Chain 2: Parser cho môn {exam_meta.get('subject')}...")
    all_questions: list[dict[str, Any]] = []
    for sec_idx, sec in enumerate(sections, start=1):
        logger.info(f"    Section '{sec.get('section_name')}' ({sec.get('question_type')}): {len(sec.get('raw_content', ''))} chars")
        raw_questions = await run_chain_2_parser(sec, exam_meta)
        sec_questions = normalize_section_questions(raw_questions, sec, sec_idx)
        n_passages = sum(1 for q in sec_questions if q.get("is_passage"))
        logger.info(
            f"    -> Trích xuất được {len(sec_questions) - n_passages} câu hỏi, {n_passages} đoạn văn chung"
        )
        _log_training_sample(sec, exam_meta, sec_questions)
        all_questions.extend(sec_questions)

    logger.info(f">>> Trích xuất xong: {len(all_questions)} câu hỏi.")
    return exam_meta, all_questions
