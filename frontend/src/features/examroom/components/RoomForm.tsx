import { useMemo, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { AlertCircle, Dices, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Checkbox } from '@/components/ui/checkbox';
import { Segmented } from '@/components/ui/Segmented';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  fieldHintClass,
  fieldInputClass,
  fieldLabelClass,
} from '@/features/questionbank/components/AddQuestioSheet/formStyles';
import type { ResultVisibility } from '@/Models/examRoom.model';
import { cn } from '@/lib/utils';
import {
  addMinutes,
  formatDateTime,
  formatMinutes,
  fromLocalInputValue,
  minutesBetween,
  toLocalInputValue,
} from '@/utils/dateTime';
import {
  MAX_PAPERS,
  PASSWORD_MAX_LENGTH,
  roomFormSchema,
  type RoomFormValues,
} from '../schemas/RoomForm.schema';
import type { RoomLocks } from '../roomDisplay';

/** Phòng mở dư ra so với thời gian làm bài, để học sinh vào muộn vẫn kịp. */
const EXTRA_WINDOW_PRESETS = [0, 15, 30, 60];
/** Gia hạn phòng đang thi, tính từ giờ kết thúc hiện tại. */
const EXTEND_PRESETS = [10, 15, 30];
const PAPER_PRESETS = [1, 2, 4, 6, 8];

const VISIBILITY_OPTIONS: { value: ResultVisibility; label: string }[] = [
  { value: 'never', label: 'Không' },
  { value: 'after_submit', label: 'Khi nộp bài' },
  { value: 'after_end', label: 'Khi hết giờ' },
];

const sectionHeadingClass =
  'font-display text-graphite text-base font-semibold';
const chipClass =
  'border-ink/12 text-graphite/80 hover:border-ink/30 focus-visible:ring-ink/40 aria-pressed:border-ink aria-pressed:bg-ink/5 aria-pressed:text-ink h-8 rounded-full border px-3 text-sm tabular-nums outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50';

/** Mật khẩu 6 chữ số: dễ đọc cho cả lớp. */
function randomPassword(): string {
  const digits = crypto.getRandomValues(new Uint32Array(6));
  return Array.from(digits, (n) => n % 10).join('');
}

export type RoomFormField = keyof RoomFormValues;

interface RoomFormProps {
  /** Thời lượng làm bài của đề (phút). */
  duration: number;
  defaultValues: RoomFormValues;
  /** Nhóm trường không sửa được (sửa phòng đã bắt đầu / đã xong). */
  locks?: RoomLocks;
  /** Lý do khoá, hiện cạnh các trường bị khoá. */
  lockReason?: string;
  /** Phòng đang thi: giờ kết thúc không được sớm hơn mốc này. */
  minEnd?: Date | null;
  submitLabel: string;
  pendingLabel: string;
  isPending: boolean;
  errorMessage: string | null;
  /** Dòng chú thích bên trái các nút ở chân form. */
  footerNote?: ReactNode;
  /** Chưa đổi gì thì khoá nút lưu (form sửa). */
  requireChanges?: boolean;
  onSubmit: (values: RoomFormValues, changed: Set<RoomFormField>) => void;
  onCancel: () => void;
}

/** Form cấu hình phòng thi, dùng chung cho tạo phòng và sửa phòng. */
export function RoomForm({
  duration,
  defaultValues,
  locks = {},
  lockReason,
  minEnd = null,
  submitLabel,
  pendingLabel,
  isPending,
  errorMessage,
  footerNote,
  requireChanges = false,
  onSubmit,
  onCancel,
}: RoomFormProps) {
  const schema = useMemo(
    () =>
      roomFormSchema({
        duration,
        checkStart: !locks.start,
        checkWindow: !locks.end,
        minEnd,
      }),
    [duration, locks.start, locks.end, minEnd]
  );
  const form = useForm<RoomFormValues>({
    resolver: yupResolver(schema),
    defaultValues,
  });

  const [start, end, shuffleQuestions, shuffleOptions, detectTabSwitch] =
    useWatch({
      control: form.control,
      name: [
        'start',
        'end',
        'shuffleQuestions',
        'shuffleOptions',
        'detectTabSwitch',
      ],
    });
  const startDate = fromLocalInputValue(start);
  const endDate = fromLocalInputValue(end);
  const windowMinutes =
    startDate && endDate ? minutesBetween(startDate, endDate) : null;
  const noShuffle = !shuffleQuestions && !shuffleOptions;
  const isDirty = form.formState.isDirty;

  const setEnd = (date: Date) =>
    form.setValue('end', toLocalInputValue(date), {
      shouldValidate: true,
      shouldDirty: true,
    });

  /** Đổi giờ bắt đầu thì dời giờ kết thúc theo, giữ nguyên độ dài phòng mở. */
  const changeStart = (value: string, onChange: (v: string) => void) => {
    onChange(value);
    const next = fromLocalInputValue(value);
    if (next && windowMinutes && windowMinutes > 0 && !locks.end) {
      setEnd(addMinutes(next, windowMinutes));
    }
  };

  const submit = (values: RoomFormValues) => {
    const changed = new Set(
      Object.keys(form.formState.dirtyFields) as RoomFormField[]
    );
    onSubmit(values, changed);
  };

  const fullTimeUntil =
    endDate && windowMinutes !== null && windowMinutes > duration
      ? addMinutes(endDate, -duration)
      : null;
  const lockHint = lockReason ? <LockHint>{lockReason}</LockHint> : null;
  const extendBase = minEnd ?? null;

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(submit)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex-1 space-y-7 overflow-y-auto px-5 py-5 md:px-6">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem className="gap-1.5">
                <FormLabel className={fieldLabelClass}>Tên phòng</FormLabel>
                <FormControl>
                  <Input
                    placeholder="VD: Kiểm tra giữa kỳ, lớp 12A1"
                    className={fieldInputClass}
                    {...field}
                  />
                </FormControl>
                <FormMessage className="text-pen text-xs" />
              </FormItem>
            )}
          />

          {/* Thời gian */}
          <section aria-labelledby="room-time-heading" className="space-y-4">
            <h3 id="room-time-heading" className={sectionHeadingClass}>
              Thời gian mở phòng
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="start"
                render={({ field }) => (
                  <FormItem className="gap-1.5">
                    <FormLabel className={fieldLabelClass}>Bắt đầu</FormLabel>
                    <FormControl>
                      <Input
                        type="datetime-local"
                        className={fieldInputClass}
                        {...field}
                        disabled={locks.start}
                        onChange={(e) =>
                          changeStart(e.target.value, field.onChange)
                        }
                      />
                    </FormControl>
                    <FormMessage className="text-pen text-xs" />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="end"
                render={({ field }) => (
                  <FormItem className="gap-1.5">
                    <FormLabel className={fieldLabelClass}>Kết thúc</FormLabel>
                    <FormControl>
                      <Input
                        type="datetime-local"
                        min={
                          extendBase
                            ? toLocalInputValue(extendBase)
                            : start || undefined
                        }
                        className={fieldInputClass}
                        {...field}
                        disabled={locks.end}
                      />
                    </FormControl>
                    <FormMessage className="text-pen text-xs" />
                  </FormItem>
                )}
              />
            </div>

            {locks.end ? (
              lockHint
            ) : extendBase ? (
              <div>
                <p className={fieldLabelClass}>Gia hạn thêm</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {EXTEND_PRESETS.map((extra) => (
                    <button
                      key={extra}
                      type="button"
                      aria-pressed={
                        endDate !== null &&
                        Math.round(minutesBetween(extendBase, endDate)) ===
                          extra
                      }
                      onClick={() => setEnd(addMinutes(extendBase, extra))}
                      className={chipClass}
                    >
                      +{formatMinutes(extra)}
                    </button>
                  ))}
                </div>
                <p className={cn(fieldHintClass, 'mt-2')}>
                  Phòng đang thi nên giờ bắt đầu giữ nguyên, giờ kết thúc chỉ
                  được kéo dài. Muốn dừng sớm thì đóng phòng.
                </p>
              </div>
            ) : (
              <div>
                <p className={fieldLabelClass}>Phòng mở trong</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {EXTRA_WINDOW_PRESETS.map((extra) => {
                    const minutes = duration + extra;
                    return (
                      <button
                        key={extra}
                        type="button"
                        disabled={!startDate}
                        aria-pressed={windowMinutes === minutes}
                        onClick={() =>
                          startDate && setEnd(addMinutes(startDate, minutes))
                        }
                        className={chipClass}
                      >
                        {formatMinutes(minutes)}
                      </button>
                    );
                  })}
                </div>
                <p className={cn(fieldHintClass, 'mt-2')}>
                  Học sinh có {duration} phút làm bài và phải nộp trước giờ kết
                  thúc.{' '}
                  {fullTimeUntil
                    ? `Vào trước ${formatDateTime(fullTimeUntil)} thì được làm đủ thời gian; vào muộn hơn sẽ có ít thời gian hơn.`
                    : windowMinutes !== null && windowMinutes >= duration
                      ? 'Phòng mở vừa đủ thời gian làm bài, nên học sinh vào muộn sẽ có ít thời gian hơn.'
                      : null}
                </p>
              </div>
            )}
          </section>

          {/* Mật khẩu */}
          <section
            aria-labelledby="room-password-heading"
            className="space-y-3"
          >
            <h3 id="room-password-heading" className={sectionHeadingClass}>
              Mật khẩu phòng
            </h3>
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel className="sr-only">Mật khẩu phòng</FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={PASSWORD_MAX_LENGTH}
                        placeholder="Không bắt buộc"
                        className={cn(fieldInputClass, 'tracking-wide')}
                        {...field}
                        disabled={locks.password}
                        value={field.value ?? ''}
                      />
                    </FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={locks.password}
                      className="border-ink/20 text-ink hover:bg-ink/5 h-10 shrink-0 rounded-lg"
                      onClick={() =>
                        form.setValue('password', randomPassword(), {
                          shouldValidate: true,
                          shouldDirty: true,
                        })
                      }
                    >
                      <Dices />
                      Tạo ngẫu nhiên
                    </Button>
                  </div>
                  {locks.password ? (
                    lockHint
                  ) : (
                    <p className={fieldHintClass}>
                      Học sinh phải nhập đúng mật khẩu mới vào được phòng. Bạn
                      xem lại được mật khẩu trong thông tin phòng.
                    </p>
                  )}
                  <FormMessage className="text-pen text-xs" />
                </FormItem>
              )}
            />
          </section>

          {/* Mã đề */}
          <section aria-labelledby="room-paper-heading" className="space-y-4">
            <h3 id="room-paper-heading" className={sectionHeadingClass}>
              Trộn đề
            </h3>
            <div className="space-y-3">
              <CheckboxField
                name="shuffleQuestions"
                control={form.control}
                disabled={locks.papers}
                label="Trộn thứ tự câu"
                hint="Câu chỉ đổi chỗ trong cùng một phần. Đoạn văn chung luôn đi cùng các câu của nó."
              />
              <CheckboxField
                name="shuffleOptions"
                control={form.control}
                disabled={locks.papers}
                label="Trộn thứ tự đáp án"
                hint="Áp dụng cho trắc nghiệm và đúng/sai. Câu có đáp án kiểu “Cả A và B” được giữ nguyên."
              />
            </div>
            <FormField
              control={form.control}
              name="numPapers"
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel className={fieldLabelClass}>Số mã đề</FormLabel>
                  <div className="flex flex-wrap items-center gap-2">
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={MAX_PAPERS}
                        className={cn(fieldInputClass, 'w-20')}
                        {...field}
                        disabled={noShuffle || locks.papers}
                        value={noShuffle ? 1 : field.value}
                      />
                    </FormControl>
                    {PAPER_PRESETS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={noShuffle || locks.papers}
                        aria-pressed={!noShuffle && Number(field.value) === n}
                        onClick={() => field.onChange(n)}
                        className={chipClass}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  {locks.papers ? (
                    lockHint
                  ) : (
                    <p className={fieldHintClass}>
                      {noShuffle
                        ? 'Không trộn thì mọi học sinh làm cùng một đề.'
                        : 'Mỗi học sinh nhận một mã đề khi vào phòng, chia đều giữa các mã.'}
                    </p>
                  )}
                  <FormMessage className="text-pen text-xs" />
                </FormItem>
              )}
            />
          </section>

          {/* Kết quả */}
          <section aria-labelledby="room-result-heading" className="space-y-4">
            <h3 id="room-result-heading" className={sectionHeadingClass}>
              Học sinh xem kết quả
            </h3>
            <VisibilityField
              name="showScore"
              control={form.control}
              label="Xem điểm"
            />
            <VisibilityField
              name="showAnswers"
              control={form.control}
              label="Xem đáp án"
            />
          </section>

          {/* Nâng cao */}
          <details className="group border-ink/10 rounded-xl border">
            <summary className="text-graphite hover:bg-sheet focus-visible:ring-ink/40 cursor-pointer list-none rounded-xl px-4 py-3 text-sm font-medium outline-none select-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
              <span className="text-graphite/50 mr-2 inline-block transition-transform group-open:rotate-90">
                ›
              </span>
              Tùy chọn khác: vào muộn, chống gian lận
            </summary>
            <div className="space-y-5 px-4 pt-1 pb-4">
              <FormField
                control={form.control}
                name="lateJoinMinutes"
                render={({ field }) => (
                  <FormItem className="gap-1.5">
                    <FormLabel className={fieldLabelClass}>
                      Không cho vào phòng sau
                    </FormLabel>
                    <div className="relative w-fit">
                      <FormControl>
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          placeholder="Không giới hạn"
                          className={cn(fieldInputClass, 'w-44 pr-12')}
                          {...field}
                          disabled={locks.lateJoin}
                          value={field.value ?? ''}
                        />
                      </FormControl>
                      <span
                        aria-hidden="true"
                        className="text-graphite/60 pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm"
                      >
                        phút
                      </span>
                    </div>
                    {locks.lateJoin ? (
                      lockHint
                    ) : (
                      <p className={fieldHintClass}>
                        Tính từ giờ bắt đầu. Bỏ trống thì học sinh vào được tới
                        khi phòng kết thúc.
                      </p>
                    )}
                    <FormMessage className="text-pen text-xs" />
                  </FormItem>
                )}
              />
              <CheckboxField
                name="detectTabSwitch"
                control={form.control}
                disabled={locks.rules}
                label="Ghi nhận khi học sinh rời khỏi trang làm bài"
                hint="Chuyển tab hoặc thu nhỏ cửa sổ được tính là một lần vi phạm."
              />
              {detectTabSwitch && (
                <div className="border-ink/10 ml-7 space-y-4 border-l pl-4">
                  <FormField
                    control={form.control}
                    name="maxViolations"
                    render={({ field }) => (
                      <FormItem className="gap-1.5">
                        <FormLabel className={fieldLabelClass}>
                          Số lần vi phạm tối đa
                        </FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={50}
                            className={cn(fieldInputClass, 'w-20')}
                            {...field}
                            disabled={locks.rules}
                          />
                        </FormControl>
                        <FormMessage className="text-pen text-xs" />
                      </FormItem>
                    )}
                  />
                  <CheckboxField
                    name="autoSubmitOnExceed"
                    control={form.control}
                    disabled={locks.rules}
                    label="Tự nộp bài khi vượt quá số lần"
                  />
                </div>
              )}
              {locks.rules && lockHint}
            </div>
          </details>
        </div>

        <div className="border-ink/10 space-y-3 border-t px-5 py-4 md:px-6">
          {errorMessage && (
            <div
              role="alert"
              className="border-pen/25 bg-pen/5 text-graphite flex items-start gap-3 rounded-xl border px-4 py-3 text-sm"
            >
              <AlertCircle className="text-pen mt-0.5 size-4 shrink-0" />
              <p className="flex-1">{errorMessage}</p>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {footerNote && (
              <p className="text-graphite/60 flex basis-full items-center gap-1.5 text-xs sm:flex-1 sm:basis-auto">
                {footerNote}
              </p>
            )}
            <div className="ml-auto flex shrink-0 gap-2">
              <Button
                type="button"
                variant="outline"
                className="border-ink/20 h-10 px-4"
                onClick={onCancel}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={isPending || (requireChanges && !isDirty)}
                className="bg-ink hover:bg-ink/90 h-10 px-4 text-white"
              >
                {isPending ? pendingLabel : submitLabel}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </Form>
  );
}

function LockHint({ children }: { children: ReactNode }) {
  return (
    <p className="text-graphite/60 flex items-start gap-1.5 text-xs">
      <Lock className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

type FormControlProp = ReturnType<typeof useForm<RoomFormValues>>['control'];

function CheckboxField({
  name,
  control,
  label,
  hint,
  disabled = false,
}: {
  name:
    | 'shuffleQuestions'
    | 'shuffleOptions'
    | 'detectTabSwitch'
    | 'autoSubmitOnExceed';
  control: FormControlProp;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="flex items-start gap-3">
          <FormControl>
            <Checkbox
              checked={field.value}
              disabled={disabled}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              className="mt-0.5"
            />
          </FormControl>
          <div className="space-y-0.5">
            <FormLabel
              className={cn(
                'text-graphite text-sm font-normal',
                disabled && 'text-graphite/60'
              )}
            >
              {label}
            </FormLabel>
            {hint && <p className={fieldHintClass}>{hint}</p>}
          </div>
        </FormItem>
      )}
    />
  );
}

function VisibilityField({
  name,
  control,
  label,
}: {
  name: 'showScore' | 'showAnswers';
  control: FormControlProp;
  label: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-1.5">
          <FormLabel className={fieldLabelClass}>{label}</FormLabel>
          <FormControl>
            <Segmented
              options={VISIBILITY_OPTIONS}
              value={field.value}
              onChange={field.onChange}
              aria-label={label}
            />
          </FormControl>
        </FormItem>
      )}
    />
  );
}
