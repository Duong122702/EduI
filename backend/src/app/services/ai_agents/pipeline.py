import logging
from typing import Any

from src.app.services.ai_agents.chains import (
    run_chain_1_router,
    run_chain_2_parser,
)

logger = logging.getLogger("fastapi_logger")


def _split_text_by_markers(raw_text: str, sections: list[dict[str, Any]]) -> list[dict[str, Any]]:
    markers = []
    for sec in sections:
        marker = sec.get("start_marker")
        if marker and isinstance(marker, str):
            pos = raw_text.find(marker)
            if pos == -1:
                normalized = " ".join(marker.split())
                for i in range(len(raw_text) - 10):
                    chunk = " ".join(raw_text[i:i+len(marker)+20].split())
                    if normalized.lower() in chunk.lower():
                        pos = i
                        break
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
    for sec in sections:
        content_preview = sec.get("raw_content", "")[:100]
        logger.info(f"    Section '{sec.get('section_name')}' ({sec.get('question_type')}): {len(sec.get('raw_content', ''))} chars")
        sec_questions = await run_chain_2_parser(sec, exam_meta)
        if isinstance(sec_questions, list):
            logger.info(f"    -> Trích xuất được {len(sec_questions)} câu hỏi")
            all_questions.extend(sec_questions)

    logger.info(f">>> Trích xuất xong: {len(all_questions)} câu hỏi.")
    return exam_meta, all_questions
