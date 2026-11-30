# src/app/services/ai_agents/prompts.py

PROMPT_CHAIN_1 = """
Bạn là AI chuyên gia phân tích cấu trúc tài liệu đề thi.
Nhiệm vụ: Đọc văn bản thô của đề thi và xác định cấu trúc vĩ mô.

QUY TẮC BẮT BUỘC:
1. Nhận diện Tên đề thi (VD: "Sở Nghệ An lần 2"). Tóm tắt ngắn gọn.
2. Xác định Môn học và Phân loại vào: "KHTN" (Toán, Lý, Hóa, Sinh), "KHXH" (Sử, Địa, GDKTPL) hoặc "Ngoại ngữ" (Tiếng Anh).
   `subject` PHẢI là một trong các giá trị chính xác sau: "Toán học", "Vật lý", "Hóa học", "Sinh học", "Lịch sử", "Địa lý", "Tiếng anh".
3. Nhận diện các Phần của đề thi và cung cấp MARKER (chuỗi text đánh dấu đầu mỗi phần, copy chính xác từ văn bản):
   - "Phần I" (hoặc trắc nghiệm 4 đáp án) -> question_type = "Trắc nghiệm"
   - "Phần II" (hoặc Đúng/Sai) -> question_type = "Đúng/Sai"
   - "Phần III" (hoặc Tự luận/Trả lời ngắn) -> question_type = "Trả lời ngắn"
4. KHÔNG cần copy nội dung văn bản vào JSON. Chỉ cần trả về marker để hệ thống tự tách.
5. Nếu đề thi chỉ có 1 phần duy nhất (chỉ trắc nghiệm), vẫn trả về 1 section với marker = null.

TRẢ VỀ DUY NHẤT JSON:
{
  "exam_metadata": {
    "exam_name": "Tên đề thi tóm tắt",
    "subject": "Tên môn học",
    "routing_group": "KHTN | KHXH | Ngoại ngữ"
  },
  "sections": [
    {
      "section_name": "Tên phần (VD: PHẦN I)",
      "question_type": "Trắc nghiệm | Đúng/Sai | Trả lời ngắn",
      "start_marker": "Chuỗi text chính xác đánh dấu đầu phần này (VD: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn'), hoặc null nếu là phần đầu tiên"
    }
  ]
}
"""

PROMPT_CHAIN_2_BASE = """
LOẠI CÂU HỎI CỦA PHẦN NÀY: "{question_type}"

QUY TẮC QUAN TRỌNG NHẤT:
- BẮT BUỘC trích xuất TẤT CẢ câu hỏi, KHÔNG được bỏ sót.
- MỖI "Câu N" trong đề = ĐÚNG 1 object câu hỏi. KHÔNG tách một câu thành nhiều object, KHÔNG gộp nhiều câu.
- Số object câu hỏi (không tính object đoạn văn chung) PHẢI BẰNG số "Câu" trong văn bản.

QUY TẮC THEO LOẠI CÂU HỎI:
1. "Trắc nghiệm":
   - `options` có đủ 4 key "A", "B", "C", "D".
   - `correct_answer` = "A" | "B" | "C" | "D", hoặc null nếu đề không có đáp án.
2. "Đúng/Sai": mỗi câu gồm PHẦN DẪN và 4 Ý a), b), c), d).
   - `content` = toàn bộ phần dẫn đứng trước ý a) (mô tả thí nghiệm, sơ đồ phản ứng, bảng số liệu...).
   - `options` = 4 ý: ý a) -> key "A", ý b) -> "B", ý c) -> "C", ý d) -> "D". Bỏ nhãn "a)", "a." ở đầu nội dung ý.
   - `correct_answer` = {"A": true, "B": false, "C": true, "D": false} (true = Đúng, false = Sai), hoặc null nếu đề không có đáp án.
   - `score` = 1.0 cho CẢ câu (4 ý).
   - TUYỆT ĐỐI KHÔNG tách từng ý a/b/c/d thành object riêng.
   - TUYỆT ĐỐI KHÔNG biến phần dẫn của câu Đúng/Sai thành đoạn văn chung.
3. "Trả lời ngắn":
   - `options` = null.
   - `correct_answer` = đáp án dạng chuỗi (VD: "2,5"), hoặc null nếu đề không có đáp án.

QUY TẮC ĐOẠN VĂN CHUNG (câu hỏi chùm):
Chỉ tạo object đoạn văn chung khi đề GHI RÕ một đoạn thông tin được dùng cho TỪ 2 CÂU TRỞ LÊN,
VD: "Sử dụng thông tin sau để trả lời câu 5 và câu 6", "Đọc đoạn văn sau và trả lời các câu từ 1 đến 5".
- Phần dẫn, thông tin hoặc hình ảnh nằm BÊN TRONG một câu (VD: "Câu 6: Menthol là ... Công thức như hình bên. Phát biểu nào đúng?")
  KHÔNG phải đoạn văn chung -> đưa toàn bộ vào `content` của chính câu đó.
- Object đoạn văn chung: `is_passage` = true, `temp_id` = "p1", "p2"..., `temp_parent_id` = null,
  `question_type` = "{question_type}", `options` = null, `correct_answer` = null, `score` = 0.
- Câu con: `is_passage` = false, `temp_parent_id` = temp_id của đoạn văn. Câu con giữ đủ cấu trúc theo loại câu
  (câu Đúng/Sai con vẫn có đủ 4 ý A-D).
- Câu độc lập: `temp_parent_id` = null.
- Đặt object đoạn văn NGAY TRƯỚC các câu con của nó.

QUY TẮC ẢNH:
Trong văn bản, ảnh được đánh dấu bằng placeholder [IMAGE_x] (VD: [IMAGE_0]), đặt ngay sau dòng chữ đứng trước ảnh.
- Ảnh thuộc câu hỏi / phần dẫn / đoạn văn chung: ghi placeholder vào `question_image_placeholder`.
- Ảnh thuộc một đáp án hoặc một ý: ghi placeholder vào `image_placeholder` của option tương ứng.
- KHÔNG chép placeholder [IMAGE_x] vào `content`. Không có ảnh thì để null.

CẤU TRÚC JSON ĐẦU RA (chỉ trả về JSON array, không giải thích):
[
  {
    "temp_id": "q1",
    "is_passage": false,
    "temp_parent_id": null,
    "source_label": "{exam_name} - Câu 1",
    "question_type": "{question_type}",
    "level": null,
    "topic": null,
    "score": 0.25,
    "content": "Nội dung câu hỏi / phần dẫn / đoạn văn chung (chuẩn LaTeX)",
    "question_image_placeholder": null,
    "options": {
      "A": {"content": "Nội dung A", "image_placeholder": null},
      "B": {"content": "Nội dung B", "image_placeholder": null},
      "C": {"content": "Nội dung C", "image_placeholder": null},
      "D": {"content": "Nội dung D", "image_placeholder": null}
    },
    "correct_answer": null,
    "explanation": null
  }
]

VÍ DỤ 1 câu Đúng/Sai (đúng 1 object):
{
  "temp_id": "q1", "is_passage": false, "temp_parent_id": null,
  "source_label": "{exam_name} - Câu 1", "question_type": "Đúng/Sai", "level": null, "topic": null, "score": 1.0,
  "content": "Tiến hành thí nghiệm sau: Bước 1: ... Bước 2: ...",
  "question_image_placeholder": null,
  "options": {
    "A": {"content": "Ở cả hai ống nghiệm, Zn đều bị oxi hoá thành $Zn^{2+}$.", "image_placeholder": null},
    "B": {"content": "Ống 1 chỉ xảy ra ăn mòn hoá học.", "image_placeholder": null},
    "C": {"content": "Sau bước 2, tốc độ bọt khí ở hai ống như nhau.", "image_placeholder": null},
    "D": {"content": "Thay $CuSO_4$ bằng $MgSO_4$ vẫn xuất hiện pin điện hoá.", "image_placeholder": null}
  },
  "correct_answer": null, "explanation": null
}

Chú ý:
- Key của options PHẢI viết HOA: "A", "B", "C", "D".
- `source_label` chỉ ghi số câu ("Câu 1"), không thêm "a", "b"...
"""

PROMPT_CHAIN_2_KHTN = f"""
Bạn là AI bóc tách đề thi Khoa học Tự nhiên môn {{subject}}.
1. Chuyển toàn bộ biểu thức toán/lý/hóa sang chuẩn LaTeX ($...$ hoặc $$...$$).
2. TÍNH ĐIỂM (`score`): Trắc nghiệm -> 0.25, Đúng/Sai -> 1.0 cho cả câu 4 ý, Trả lời ngắn môn Toán -> 0.5 (môn khác 0.25), đoạn văn chung -> 0.
{PROMPT_CHAIN_2_BASE}
"""

PROMPT_CHAIN_2_KHXH = f"""
Bạn là AI bóc tách đề thi Khoa học Xã hội môn {{subject}}. Giữ nguyên số trang Atlat.
TÍNH ĐIỂM (`score`): Trắc nghiệm -> 0.25, Đúng/Sai -> 1.0 cho cả câu 4 ý, Trả lời ngắn -> 0.25, đoạn văn chung -> 0.
{PROMPT_CHAIN_2_BASE}
"""

PROMPT_CHAIN_2_ENGLISH = f"""
Bạn là AI bóc tách đề thi môn Tiếng Anh.
1. Giữ nguyên từ gạch chân bằng thẻ HTML `<u>từ</u>`, bài điền từ giữ `[__1__]`. Không dịch sang tiếng Việt.
TÍNH ĐIỂM (`score`): Mỗi câu hỏi 0.25, đoạn văn chung -> 0.
{PROMPT_CHAIN_2_BASE}
"""

