import * as yup from 'yup';
import type { ResultVisibility, RoomSettings } from '@/Models/examRoom.model';
import { fromLocalInputValue, minutesBetween } from '@/utils/dateTime';

// Khớp giới hạn của backend (schemas/exam_room).
export const MAX_PAPERS = 24;
export const PASSWORD_MIN_LENGTH = 4;
export const PASSWORD_MAX_LENGTH = 32;
/** Backend cho giờ bắt đầu lùi tối đa 5 phút; form chặn sớm hơn một chút. */
const START_TOLERANCE_MINUTES = 4;

const VISIBILITIES: ResultVisibility[] = ['never', 'after_submit', 'after_end'];

const emptyToNull = (value: unknown, original: unknown) =>
  original === '' || original === null || original === undefined ? null : value;

interface RoomFormSchemaOptions {
  /** Thời lượng làm bài của đề: phòng phải mở ít nhất chừng này phút. */
  duration: number;
  /** Giờ bắt đầu còn sửa được: kiểm tra không ở quá khứ. */
  checkStart?: boolean;
  /** Giờ kết thúc còn sửa được: kiểm tra độ dài phòng mở. */
  checkWindow?: boolean;
  /** Phòng đang thi chỉ được kéo dài: giờ kết thúc không sớm hơn mốc này. */
  minEnd?: Date | null;
}

export const roomFormSchema = ({
  duration,
  checkStart = true,
  checkWindow = true,
  minEnd = null,
}: RoomFormSchemaOptions) =>
  yup.object({
    name: yup
      .string()
      .trim()
      .required('Đặt tên cho phòng thi.')
      .max(255, 'Tên phòng tối đa 255 ký tự.'),
    start: yup
      .string()
      .required('Chọn giờ bắt đầu.')
      .test('not-past', 'Giờ bắt đầu đã qua. Chọn giờ muộn hơn.', (value) => {
        if (!checkStart) return true;
        const start = fromLocalInputValue(value ?? '');
        return (
          !start || minutesBetween(start, new Date()) <= START_TOLERANCE_MINUTES
        );
      }),
    end: yup
      .string()
      .required('Chọn giờ kết thúc.')
      .test(
        'not-shortened',
        'Phòng đang thi chỉ được kéo dài giờ kết thúc. Muốn dừng sớm thì đóng phòng.',
        (value) => {
          const end = fromLocalInputValue(value ?? '');
          return !minEnd || !end || end >= minEnd;
        }
      )
      .test(
        'fits-duration',
        `Phòng phải mở ít nhất ${duration} phút, bằng thời gian làm bài của đề.`,
        function (value) {
          if (!checkWindow) return true;
          const start = fromLocalInputValue(this.parent.start);
          const end = fromLocalInputValue(value ?? '');
          return !start || !end || minutesBetween(start, end) >= duration;
        }
      ),
    password: yup
      .string()
      .trim()
      .test(
        'length',
        `Mật khẩu từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự.`,
        (value) =>
          !value ||
          (value.length >= PASSWORD_MIN_LENGTH &&
            value.length <= PASSWORD_MAX_LENGTH)
      ),
    numPapers: yup
      .number()
      .typeError('Nhập số mã đề.')
      .required('Nhập số mã đề.')
      .integer('Số mã đề là số nguyên.')
      .min(1, 'Ít nhất 1 mã đề.')
      .max(MAX_PAPERS, `Tối đa ${MAX_PAPERS} mã đề.`),
    shuffleQuestions: yup.boolean().required(),
    shuffleOptions: yup.boolean().required(),
    showScore: yup.mixed<ResultVisibility>().oneOf(VISIBILITIES).required(),
    showAnswers: yup.mixed<ResultVisibility>().oneOf(VISIBILITIES).required(),
    lateJoinMinutes: yup
      .number()
      .transform(emptyToNull)
      .nullable()
      .typeError('Nhập số phút.')
      .integer('Số phút là số nguyên.')
      .min(0, 'Số phút không âm.'),
    detectTabSwitch: yup.boolean().required(),
    maxViolations: yup
      .number()
      .typeError('Nhập số lần.')
      .required('Nhập số lần.')
      .integer('Số lần là số nguyên.')
      .min(1, 'Ít nhất 1 lần.')
      .max(50, 'Tối đa 50 lần.'),
    autoSubmitOnExceed: yup.boolean().required(),
  });

export type RoomFormValues = yup.InferType<ReturnType<typeof roomFormSchema>>;

/** Các trường của form thuộc phần cấu hình (settings) của phòng. */
export const SETTINGS_FIELDS = [
  'numPapers',
  'shuffleQuestions',
  'shuffleOptions',
  'showScore',
  'showAnswers',
  'lateJoinMinutes',
  'detectTabSwitch',
  'maxViolations',
  'autoSubmitOnExceed',
] as const satisfies readonly (keyof RoomFormValues)[];

/** Giá trị form -> settings gửi backend. */
export function settingsFromForm(
  values: RoomFormValues,
  maxAttempts: number
): RoomSettings {
  const noShuffle = !values.shuffleQuestions && !values.shuffleOptions;
  return {
    numPapers: noShuffle ? 1 : values.numPapers,
    shuffleQuestions: values.shuffleQuestions,
    shuffleOptions: values.shuffleOptions,
    maxAttempts,
    lateJoinMinutes: values.lateJoinMinutes ?? null,
    showScore: values.showScore,
    showAnswers: values.showAnswers,
    antiCheat: {
      detectTabSwitch: values.detectTabSwitch,
      maxViolations: values.maxViolations,
      autoSubmitOnExceed: values.autoSubmitOnExceed,
    },
  };
}

/** Settings của phòng -> giá trị khởi tạo của form. */
export function settingsToForm(
  settings: RoomSettings
): Pick<RoomFormValues, (typeof SETTINGS_FIELDS)[number]> {
  return {
    numPapers: settings.numPapers,
    shuffleQuestions: settings.shuffleQuestions,
    shuffleOptions: settings.shuffleOptions,
    showScore: settings.showScore,
    showAnswers: settings.showAnswers,
    lateJoinMinutes: settings.lateJoinMinutes,
    detectTabSwitch: settings.antiCheat.detectTabSwitch,
    maxViolations: settings.antiCheat.maxViolations,
    autoSubmitOnExceed: settings.antiCheat.autoSubmitOnExceed,
  };
}
