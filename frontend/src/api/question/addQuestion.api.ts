import type { QuestionFormAddValue } from '@/features/questionbank/Schemas/AddFormSchema';
import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';
import { QUESTION_TYPE } from '@/utils/questionAnswer';

export const addQuestionApi = async (questionData: QuestionFormAddValue) => {
  const formData = new FormData();
  const isPassage = !!questionData.isPassage;
  // 1. Thêm các trường thông tin cơ bản
  formData.append('subject', questionData.subject);
  formData.append('level', questionData.level || 'Nhận biết');
  formData.append('question_type', questionData.questionType);
  formData.append('content', questionData.content);
  formData.append('is_passage', String(isPassage));
  if (!isPassage) {
    formData.append('correct_answer', questionData.correct_answer ?? '');
  }
  // Đoạn văn chung: gắn các câu con đã chọn vào đoạn văn này.
  if (isPassage) {
    (questionData.child_ids ?? []).forEach((id) =>
      formData.append('child_ids', id)
    );
  }

  // 👉 Append ảnh câu hỏi (nếu có)
  if (questionData.question_image_file instanceof File) {
    formData.append('question_image', questionData.question_image_file);
  }
  if (questionData.topic) {
    formData.append('topic', questionData.topic);
  }
  if (questionData.explanation) {
    formData.append('explanation', questionData.explanation);
  }
  if (questionData.sourceLabel !== undefined) {
    formData.append('source_label', String(questionData.sourceLabel));
  }
  if (questionData.scoreWeight !== undefined && !isPassage) {
    formData.append('score_weight', String(questionData.scoreWeight));
  }

  // 2. Đóng gói các lựa chọn (A, B, C, D) — trả lời ngắn và đoạn văn không có phương án
  if (
    questionData.options &&
    !isPassage &&
    questionData.questionType !== QUESTION_TYPE.SHORT_ANSWER
  ) {
    (['A', 'B', 'C', 'D'] as const).forEach((key) => {
      const option = questionData.options?.[key];
      if (option) {
        // Gửi nội dung text của đáp án
        if (option.content) {
          formData.append(`option_${key}_content`, option.content);
        }

        // Gửi file ảnh trực tiếp (nếu có)
        if (option.image_file instanceof File) {
          formData.append(`option_${key}_image`, option.image_file);
        }
      }
    });
  }
  return await axiosClient.post<ApiResponse<string>>(
    '/questions/add',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
};
