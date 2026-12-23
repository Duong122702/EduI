"""
Tự động chọn câu từ ngân hàng để ráp đề theo cấu hình của giáo viên:
số câu mỗi phần (dạng câu), tỉ lệ % các mức độ và các chủ đề được phép.

Kết quả chỉ là gợi ý: frontend đổ vào màn hình tạo đề để giáo viên xem, đổi
câu rồi mới lưu (lưu vẫn đi qua kiểm tra cấu trúc đề như chọn tay).
"""

import math
import random
from dataclasses import dataclass, field
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.constant.levels import QUESTION_LEVELS, resolve_level
from src.app.constant.subject_rules import (
    SUBJECT_RULES,
    QuestionType,
    Subject,
    resolve_question_type,
    resolve_subject,
)
from src.app.core.exceptions import CustomAPIException
from src.app.crud.crud_questions import QuestionCRUD
from src.app.model.questions import Questions
from src.app.schemas.exam.auto_pick_schema import (
    AutoPickLevelResult,
    AutoPickPartResult,
    AutoPickRequest,
    AutoPickResponse,
)
from src.app.schemas.question.response.QuestionResponse import QuestionResponse
from src.app.utils.topics import split_topics


def _bad_request(message: str) -> CustomAPIException:
    return CustomAPIException(
        status_code=status.HTTP_400_BAD_REQUEST, code="BAD_REQUEST", message=message
    )


def allocate_levels(
    part_counts: list[int], fractions: dict[str, float]
) -> list[dict[str, int]]:
    """
    Chia số câu của từng phần cho các mức độ theo tỉ lệ `fractions` (tổng = 1).

    Mỗi phần phải đủ đúng số câu nên phải làm tròn; phần lệch do làm tròn được
    dồn sang phần sau (error diffusion) để tổng cả đề bám sát tỉ lệ. VD đề Toán
    12 + 4 + 6 câu với 40/30/20/10% cho 9/7/4/2 câu, thay vì làm tròn riêng
    từng phần rồi cộng lại bị lệch.
    """
    levels = [lvl for lvl in QUESTION_LEVELS if fractions.get(lvl, 0) > 0]
    carry = dict.fromkeys(levels, 0.0)
    result: list[dict[str, int]] = []
    for n in part_counts:
        exact = {lvl: n * fractions[lvl] + carry[lvl] for lvl in levels}
        alloc = {lvl: math.floor(max(q, 0.0)) for lvl, q in exact.items()}
        # Làm tròn xuống có thể thiếu (hoặc, khi có phần lệch âm bị chặn ở 0, thừa)
        # vài câu: thêm cho mức có phần lẻ lớn nhất / bớt ở mức có phần lẻ nhỏ nhất.
        while sum(alloc.values()) < n:
            lvl = max(levels, key=lambda lv: exact[lv] - alloc[lv])
            alloc[lvl] += 1
        while sum(alloc.values()) > n:
            lvl = min(
                (lv for lv in levels if alloc[lv] > 0),
                key=lambda lv: exact[lv] - alloc[lv],
            )
            alloc[lvl] -= 1
        for lvl in levels:
            carry[lvl] = exact[lvl] - alloc[lvl]
        result.append({lvl: alloc.get(lvl, 0) for lvl in QUESTION_LEVELS})
    return result


def _fallback_order(level: str) -> list[str]:
    """Các mức thay thế khi thiếu câu ở `level`: mức gần nhất trước, cùng khoảng cách thì mức dễ hơn trước."""
    i = QUESTION_LEVELS.index(level)
    others = [lvl for lvl in QUESTION_LEVELS if lvl != level]
    return sorted(
        others,
        key=lambda lv: (abs(QUESTION_LEVELS.index(lv) - i), QUESTION_LEVELS.index(lv)),
    )


@dataclass
class _Candidate:
    id: UUID
    level: str | None


@dataclass
class _PartPick:
    ids: list[UUID] = field(default_factory=list)
    picked_by_level: dict[str, int] = field(default_factory=dict)


def _pick_part(
    wanted: dict[str, int], buckets: dict[str | None, list[_Candidate]], total: int
) -> _PartPick:
    """
    Lấy câu cho một phần: đúng số câu mỗi mức nếu đủ; thiếu thì lấy bù từ mức
    gần nhất, rồi đến câu chưa gắn mức độ. Kết quả xếp từ dễ đến khó.
    """
    pools = {key: list(items) for key, items in buckets.items()}
    taken: dict[str | None, list[_Candidate]] = {key: [] for key in pools}

    def take(key: str | None, n: int) -> int:
        pool = pools.get(key, [])
        got = pool[:n]
        del pool[:n]
        taken.setdefault(key, []).extend(got)
        return len(got)

    deficits: dict[str, int] = {}
    for lvl in QUESTION_LEVELS:
        need = wanted.get(lvl, 0)
        if need:
            missing = need - take(lvl, need)
            if missing:
                deficits[lvl] = missing

    for lvl, missing in deficits.items():
        for alt in _fallback_order(lvl):
            if not missing:
                break
            missing -= take(alt, missing)
        if missing:
            missing -= take(None, missing)

    # Phòng khi tổng tỉ lệ < số câu (không xảy ra với đầu vào hợp lệ): lấy thêm bất kỳ.
    picked_count = sum(len(v) for v in taken.values())
    for key in [*QUESTION_LEVELS, None]:
        if picked_count >= total:
            break
        picked_count += take(key, total - picked_count)

    result = _PartPick()
    for key in [*QUESTION_LEVELS, None]:
        result.ids.extend(c.id for c in taken.get(key, []))
        if key is not None:
            result.picked_by_level[key] = len(taken.get(key, []))
    return result


class AutoPickService:
    async def auto_pick(
        self, db: AsyncSession, data: AutoPickRequest
    ) -> AutoPickResponse:
        subject = resolve_subject(data.subject)
        if subject is None:
            raise _bad_request(f"Môn học '{data.subject}' không được hỗ trợ")
        rules = SUBJECT_RULES[subject]

        part_counts = self._resolve_part_counts(subject, rules, data.part_counts)
        if sum(part_counts.values()) == 0:
            raise _bad_request("Cần ít nhất một câu hỏi trong đề")
        fractions = self._resolve_fractions(data.level_ratios)
        allowed_topics = {
            t.casefold() for raw in data.topics for t in split_topics(raw)
        }

        candidates = await self._load_candidates(db, subject, allowed_topics)

        types = [t for t in rules if part_counts.get(t, 0) > 0]
        allocations = allocate_levels([part_counts[t] for t in types], fractions)

        ordered_ids: list[UUID] = []
        parts: list[AutoPickPartResult] = []
        for q_type, wanted in zip(types, allocations, strict=True):
            buckets: dict[str | None, list[_Candidate]] = {}
            for c in candidates.get(q_type, []):
                buckets.setdefault(c.level, []).append(c)
            for pool in buckets.values():
                random.shuffle(pool)

            requested = part_counts[q_type]
            pick = _pick_part(wanted, buckets, requested)
            ordered_ids.extend(pick.ids)
            parts.append(
                AutoPickPartResult(
                    question_type=q_type.value,
                    requested=requested,
                    picked=len(pick.ids),
                    levels=[
                        AutoPickLevelResult(
                            level=lvl,
                            wanted=wanted[lvl],
                            picked=pick.picked_by_level.get(lvl, 0),
                            available=len(buckets.get(lvl, [])),
                        )
                        for lvl in QUESTION_LEVELS
                    ],
                )
            )

        questions = await QuestionCRUD().get_questions_by_questions_ids(
            db, [str(i) for i in ordered_ids]
        )
        by_id = {q.id: q for q in questions}
        return AutoPickResponse(
            questions=[
                QuestionResponse.model_validate(by_id[i])
                for i in ordered_ids
                if i in by_id
            ],
            parts=parts,
        )

    @staticmethod
    def _resolve_part_counts(
        subject: Subject, rules: dict[QuestionType, int], raw: dict[str, int] | None
    ) -> dict[QuestionType, int]:
        if raw is None:
            return dict(rules)
        counts: dict[QuestionType, int] = dict.fromkeys(rules, 0)
        for raw_type, n in raw.items():
            q_type = resolve_question_type(raw_type)
            if q_type is None or q_type not in rules:
                raise _bad_request(f"Đề môn {subject.value} không có phần '{raw_type}'")
            if n < 0 or n > rules[q_type]:
                raise _bad_request(
                    f"Số câu phần {q_type.value} phải từ 0 đến {rules[q_type]} (đang là {n})"
                )
            counts[q_type] = n
        return counts

    @staticmethod
    def _resolve_fractions(ratios: dict[str, float]) -> dict[str, float]:
        fractions: dict[str, float] = {}
        for raw_level, pct in ratios.items():
            level = resolve_level(raw_level)
            if level is None:
                raise _bad_request(f"Mức độ '{raw_level}' không hợp lệ")
            if pct < 0:
                raise _bad_request("Tỉ lệ mức độ không được âm")
            fractions[level] = fractions.get(level, 0) + pct
        total = sum(fractions.values())
        if abs(total - 100) > 0.01:
            raise _bad_request(
                f"Tổng tỉ lệ các mức độ phải bằng 100% (đang là {total:g}%)"
            )
        return {lvl: pct / 100 for lvl, pct in fractions.items()}

    @staticmethod
    async def _load_candidates(
        db: AsyncSession, subject: Subject, allowed_topics: set[str]
    ) -> dict[QuestionType, list[_Candidate]]:
        """
        Câu đủ điều kiện, nhóm theo dạng câu. Bỏ đoạn văn chung và câu con của
        đoạn văn: chọn lẻ một câu con sẽ làm vỡ phần đọc hiểu.
        """
        rows = await db.execute(
            select(
                Questions.id,
                Questions.subject,
                Questions.question_type,
                Questions.level,
                Questions.topic,
            ).where(Questions.is_passage.is_(False), Questions.parent_id.is_(None))
        )
        result: dict[QuestionType, list[_Candidate]] = {}
        for row in rows:
            if resolve_subject(row.subject) != subject:
                continue
            q_type = resolve_question_type(row.question_type)
            if q_type is None:
                continue
            if allowed_topics and not any(
                t.casefold() in allowed_topics for t in split_topics(row.topic)
            ):
                continue
            result.setdefault(q_type, []).append(
                _Candidate(id=row.id, level=resolve_level(row.level))
            )
        return result


auto_pick_service = AutoPickService()
