import * as yup from 'yup';

export const MIN_DURATION = 5;
export const MAX_DURATION = 300;

export const addExamFormSchema = yup.object().shape({
  title: yup.string().trim().required('Đặt tên cho đề thi.'),
  description: yup.string().optional(),
  duration: yup
    .number()
    .typeError('Nhập thời gian làm bài bằng số phút.')
    .required('Nhập thời gian làm bài.')
    .integer('Thời gian làm bài tính theo phút chẵn.')
    .min(MIN_DURATION, `Thời gian làm bài ít nhất ${MIN_DURATION} phút.`)
    .max(MAX_DURATION, `Thời gian làm bài tối đa ${MAX_DURATION} phút.`),
  subject: yup.string().required('Chọn môn học của đề.'),
  status: yup.string().required(),
  question_ids: yup.array().of(yup.string().optional()),
  extraction_id: yup.string().optional().nullable(),
  extracted_questions: yup.array().optional().nullable(),
});

export type addExamFormSchemaType = yup.InferType<typeof addExamFormSchema>;
