import hashlib
import logging
import re
from dataclasses import dataclass
from typing import Any, cast

import pymupdf

logger = logging.getLogger("fastapi_logger")

# Độ phân giải khi render vùng ảnh thành PNG.
RENDER_DPI = 200
# Ảnh nhỏ hơn ngưỡng này (pt) thường là icon/gạch trang trí.
MIN_IMAGE_SIDE_PT = 12
# Ảnh giống hệt nhau xuất hiện trên >= N trang được coi là logo/watermark.
REPEATED_IMAGE_MIN_PAGES = 2
# Mốc bắt đầu nội dung đề; ảnh nằm trước mốc này là logo/header của đề.
CONTENT_START_RE = re.compile(r"(PH[ẦA]N\s+(I|1)\b|C[âa]u\s*1\s*[:.])", re.IGNORECASE)

PLACEHOLDER_RE = re.compile(r"\[IMAGE_\d+\]")


@dataclass
class _ImageItem:
    page_no: int
    digest: str
    png: bytes


def _render_image_block(page: pymupdf.Page, bbox: tuple[float, ...]) -> bytes | None:
    """
    Render đúng vùng ảnh trên trang thành PNG thay vì lấy bytes gốc:
    - Xử lý được mọi định dạng gốc (jpx, jb2, CMYK, ảnh có mask trong suốt).
    - Ảnh giống hệt những gì hiển thị trong PDF (đã áp crop/xoay).
    """
    try:
        pix = page.get_pixmap(clip=pymupdf.Rect(bbox), dpi=RENDER_DPI, alpha=False)
        return pix.tobytes("png")
    except Exception:
        logger.exception("Không render được ảnh tại trang %d, bbox=%s", page.number + 1, bbox)
        return None


def extract_text_with_image_placeholders(
    file_bytes: bytes,
) -> tuple[str, dict[str, dict[str, Any]]]:
    """
    Quét PDF theo thứ tự đọc (trên xuống, trái sang phải), lấy text và thay
    ảnh bằng placeholder [IMAGE_x] đặt đúng vị trí ảnh trong đề.

    Trả về (full_text, images_dict) với images_dict[placeholder] = {"bytes", "ext"}.
    """
    doc = pymupdf.open(stream=file_bytes, filetype="pdf")

    # Mỗi phần tử là str (text) hoặc _ImageItem (ảnh), theo đúng thứ tự đọc.
    segments: list[str | _ImageItem] = []
    pages_by_digest: dict[str, set[int]] = {}

    try:
        for page in doc:
            # sort=True: sắp block theo toạ độ. Mặc định PyMuPDF trả theo thứ tự
            # vẽ trong PDF, khiến ảnh hay bị dồn xuống cuối trang (sai câu hỏi).
            page_data = cast(dict[str, Any], page.get_text("dict", sort=True))
            for b in cast(list[dict[str, Any]], page_data.get("blocks", [])):
                b_type = b.get("type")
                if b_type == 0:  # TEXT
                    parts: list[str] = []
                    for line in cast(list[dict[str, Any]], b.get("lines", [])):
                        for span in cast(list[dict[str, Any]], line.get("spans", [])):
                            parts.append(str(span.get("text", "")) + " ")
                    segments.append("".join(parts) + "\n")
                elif b_type == 1:  # IMAGE
                    bbox = cast(tuple[float, ...], b.get("bbox"))
                    x0, y0, x1, y1 = bbox
                    if (x1 - x0) < MIN_IMAGE_SIDE_PT or (y1 - y0) < MIN_IMAGE_SIDE_PT:
                        continue
                    raw = b.get("image") or b""
                    digest = hashlib.md5(raw).hexdigest() if raw else f"p{page.number}-{bbox}"
                    png = _render_image_block(page, bbox)
                    if png is None:
                        continue
                    pages_by_digest.setdefault(digest, set()).add(page.number)
                    segments.append(_ImageItem(page.number, digest, png))
    finally:
        doc.close()

    # Vị trí bắt đầu nội dung đề (bỏ logo/header phía trên tiêu đề phần/câu 1).
    content_start = 0
    for idx, seg in enumerate(segments):
        if isinstance(seg, str) and CONTENT_START_RE.search(seg):
            content_start = idx
            break

    full_text_parts: list[str] = []
    images_dict: dict[str, dict[str, Any]] = {}
    skipped_header = skipped_repeated = 0
    img_counter = 0

    for idx, seg in enumerate(segments):
        if isinstance(seg, str):
            full_text_parts.append(seg)
            continue
        if idx < content_start:
            skipped_header += 1
            continue
        if len(pages_by_digest.get(seg.digest, ())) >= REPEATED_IMAGE_MIN_PAGES:
            skipped_repeated += 1
            continue
        img_id = f"[IMAGE_{img_counter}]"
        full_text_parts.append(f"\n{img_id}\n")
        images_dict[img_id] = {"bytes": seg.png, "ext": "png"}
        img_counter += 1

    logger.info(
        "PDF parser: %d ảnh dùng được, bỏ %d ảnh header/logo, %d ảnh lặp lại nhiều trang",
        img_counter,
        skipped_header,
        skipped_repeated,
    )
    return "".join(full_text_parts), images_dict


def strip_image_placeholders(text: str) -> str:
    """Xoá các placeholder [IMAGE_x] còn sót trong nội dung hiển thị."""
    cleaned = PLACEHOLDER_RE.sub("", text)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    cleaned = re.sub(r"[ \t]+\n", "\n", cleaned)
    return cleaned.strip()


def find_image_placeholders(text: str) -> list[str]:
    return PLACEHOLDER_RE.findall(text or "")
