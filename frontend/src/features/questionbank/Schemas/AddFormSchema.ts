// src/features/questionbank/Schemas/AddFormSchema.ts
import * as Yup from 'yup';
import {
  isShortAnswer,
  isTrueFalse,
  isTrueFalseAnswerComplete,
} from '@/utils/questionAnswer';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const SUPPORTED_FORMATS = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

const fileSchema = Yup.mixed<File>()
  .nullable()
  .optional()
  .test('fileSize', 'Dung lượng ảnh không quá 5MB', (file) => {
    if (!file || !(file instanceof File)) return true;
    return file.size <= MAX_FILE_SIZE;
  })
  .test(
    'fileType',
    'Định dạng ảnh không hợp lệ (hỗ trợ jpg, png, webp)',
    (file) => {
      if (!file || !(file instanceof File)) return true;
      return SUPPORTED_FORMATS.includes(file.type);
    }
  );

const singleOptionSchema = Yup.object().shape({
  content: Yup.string().optional(),
  image_file: fileSchema,
});

export const addFormSchema = Yup.object().shape({
  subject: Yup.string().required('Chọn môn học cho câu hỏi.'),
  topic: Yup.string().optional(),
  level: Yup.string().required('Chọn mức độ cho câu hỏi.'),
  questionType: Yup.string().required('Chọn dạng câu hỏi.'),
  content: Yup.string().required('Nhập nội dung đề bài.'),

  // 👉 Thêm trường ảnh cho đề bài
  question_image_file: fileSchema,

  correct_answer: Yup.string()
    .default('')
    .test('answer-by-type', function (value) {
      const { isPassage, questionType } = this.parent as {
        isPassage?: boolean;
        questionType?: string;
      };
      if (isPassage) return true; // Đoạn văn chung không có đáp án
      if (isTrueFalse(questionType)) {
        return (
          isTrueFalseAnswerComplete(value) ||
          this.createError({
            message: 'Chọn Đúng hoặc Sai cho cả bốn ý a, b, c, d.',
          })
        );
      }
      return (
        !!value?.trim() ||
        this.createError({
          message: isShortAnswer(questionType)
            ? 'Nhập đáp án đúng.'
            : 'Tô chữ cái của phương án đúng.',
        })
      );
    }),
  options: Yup.object({
    A: singleOptionSchema,
    B: singleOptionSchema,
    C: singleOptionSchema,
    D: singleOptionSchema,
  }).optional(),
  explanation: Yup.string().optional(),
  sourceLabel: Yup.string().optional(),
  scoreWeight: Yup.number().required('Nhập số điểm của câu.'),
  isPassage: Yup.boolean().optional().default(false),
  // Id các câu con được gắn vào đoạn văn chung (chỉ dùng khi tạo đoạn văn).
  child_ids: Yup.array().of(Yup.string().required()).default([]).optional(),
});

export type QuestionFormAddValue = Yup.InferType<typeof addFormSchema>;
