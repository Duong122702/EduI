// Một câu hỏi có thể có nhiều chủ đề; DB lưu chúng thành một chuỗi nối bằng " - "
// (vd: "Tích phân - Đạo hàm"). Khớp với backend/src/app/utils/topics.py.

export const TOPIC_SEPARATOR = ' - ';

/** Tách chuỗi chủ đề thành danh sách: bỏ khoảng trắng thừa, mục rỗng, mục trùng. */
export const splitTopics = (raw?: string | null): string[] => {
  if (!raw) return [];
  const seen = new Set<string>();
  const topics: string[] = [];
  for (const part of raw.split('-')) {
    const topic = part.trim().replace(/\s+/g, ' ');
    const key = topic.toLowerCase();
    if (topic && !seen.has(key)) {
      seen.add(key);
      topics.push(topic);
    }
  }
  return topics;
};

export const joinTopics = (topics: string[]): string =>
  topics.join(TOPIC_SEPARATOR);
