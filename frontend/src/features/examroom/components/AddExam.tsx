import { useId, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import {
  AlertCircle,
  ChevronLeft,
  FileText,
  FileUp,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { ExtractedQuestionList } from '@/components/shared/ExtractedQuestionList';
import {
  fieldHintClass,
  fieldInputClass,
  fieldLabelClass,
} from '@/features/questionbank/components/AddQuestioSheet/formStyles';
import { SUBJECT_LIST } from '@/constants/subjectList';
import { MAX_PDF_MB } from '@/constants/upload';
import { useAddExam } from '@/hooks/Exam/useAddExam';
import { useExtractPdf } from '@/hooks/Exam/useExtractPdf';
import type { ExtractedQuestion } from '@/api/exam/extractExamPdf.api';
import type { Question } from '@/Models/questions.model';
import { cn } from '@/lib/utils';
import { apiErrorMessage } from '@/utils/apiErrorMessage';
import {
  examParts,
  normalizeQuestionType,
  type ExamPart,
} from '@/utils/examStructure';
import {
  addExamFormSchema,
  type addExamFormSchemaType,
} from '../schemas/AddExamForm.schema';
import { ExamPartSection } from './ExamPartSection';
import { PartMeter, StructureMeter } from './StructureMeter';
import { QuestionPickerDialog } from './QuestionPickerDialog';
import { AutoPickDialog } from './AutoPickDialog';
import { AutoPickReport } from './AutoPickReport';
import type { AutoPickResult } from '@/api/exam/autoPick.api';
import { SubjectPicker } from './SubjectPicker';

interface AddExamProps {
  isOpen: boolean;
  setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const DURATION_PRESETS = [45, 50, 90];

const defaultFormValues: addExamFormSchemaType = {
  title: '',
  description: '',
  duration: 50,
  subject: '',
  status: 'Uncompleted',
  question_ids: [],
  extraction_id: null,
  extracted_questions: null,
};

type Extraction = {
  id: string;
  fileName: string;
  questions: ExtractedQuestion[];
};

/** Khớp tên môn AI đọc được từ PDF (VD "Toán", "Hoá học") với danh sách môn. */
const matchSubject = (raw: string | null | undefined) => {
  const norm = (s: string) =>
    s
      .normalize('NFC')
      .trim()
      .toLowerCase()
      .replace('hoá', 'hóa')
      .replace('lí', 'lý');
  const value = norm(raw ?? '');
  if (!value) return '';
  return (
    SUBJECT_LIST.find(
      (s) => norm(s) === value || norm(s).startsWith(value + ' ')
    ) ?? ''
  );
};

/** Thông báo lỗi backend trả về ({ error: { message } }), nếu có. */
export const AddExam = ({ isOpen, setIsOpen }: AddExamProps) => {
  const form = useForm<addExamFormSchemaType>({
    resolver: yupResolver(addExamFormSchema),
    defaultValues: defaultFormValues,
  });
  const {
    mutate: addExam,
    isPending: isSaving,
    error: saveError,
    reset: resetSave,
  } = useAddExam();
  const {
    mutate: extractPdf,
    isPending: isExtracting,
    error: extractError,
    reset: resetExtract,
  } = useExtractPdf();

  const infoHeadingId = useId();
  const questionsHeadingId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [picked, setPicked] = useState<Question[]>([]);
  const [pickerPart, setPickerPart] = useState<ExamPart | null>(null);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [pdfName, setPdfName] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [unknownSubject, setUnknownSubject] = useState('');
  const [autoPickOpen, setAutoPickOpen] = useState(false);
  const [autoPickReport, setAutoPickReport] = useState<
    AutoPickResult['parts'] | null
  >(null);

  const subject = form.watch('subject');
  const parts = useMemo(() => examParts(subject), [subject]);

  const pickedByType = (type: string) =>
    picked.filter((q) => normalizeQuestionType(q.questionType) === type);

  const extractedCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of extraction?.questions ?? []) {
      if (q.isPassage) continue;
      const type = normalizeQuestionType(q.questionType) ?? q.questionType;
      counts[type] = (counts[type] ?? 0) + 1;
    }
    return counts;
  }, [extraction]);

  const totalCount = extraction
    ? Object.values(extractedCounts).reduce((a, b) => a + b, 0)
    : picked.length;

  const handleSubjectChange = (value: string) => {
    if (value !== subject) {
      setPicked([]);
      setAutoPickReport(null);
    }
    setUnknownSubject('');
    form.setValue('subject', value, { shouldValidate: true });
  };

  const togglePicked = (question: Question) =>
    setPicked((prev) =>
      prev.some((q) => q.id === question.id)
        ? prev.filter((q) => q.id !== question.id)
        : [...prev, question]
    );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;

    resetExtract();
    if (file.size > MAX_PDF_MB * 1024 * 1024) {
      setPdfError(
        `Tệp “${file.name}” lớn hơn ${MAX_PDF_MB} MB. Chọn tệp nhỏ hơn hoặc tách đề thành nhiều tệp.`
      );
      return;
    }
    setPdfError('');
    setPdfName(file.name);

    extractPdf(file, {
      onSuccess: (res) => {
        const data = res.data.data;
        if (!data) return;
        if (data.questions.length === 0) {
          setPdfError(
            `Không tìm thấy câu hỏi nào trong “${file.name}”. Kiểm tra tệp có phải đề thi dạng văn bản (không phải ảnh chụp) rồi thử lại.`
          );
          return;
        }
        if (!form.getValues('title').trim()) {
          form.setValue('title', data.examMetadata.examName ?? '');
        }
        const matched = matchSubject(data.examMetadata.subject);
        if (matched) {
          handleSubjectChange(matched);
        } else if (!form.getValues('subject')) {
          setUnknownSubject(data.examMetadata.subject ?? '');
        }
        setExtraction({
          id: data.extractionId,
          fileName: file.name,
          questions: data.questions,
        });
      },
    });
  };

  const resetAll = () => {
    form.reset(defaultFormValues);
    setPicked([]);
    setAutoPickReport(null);
    setExtraction(null);
    setPdfError('');
    setUnknownSubject('');
    resetExtract();
    resetSave();
  };

  const onSubmit = (values: addExamFormSchemaType) => {
    // Câu chọn từ ngân hàng được xếp theo thứ tự Phần I, II, III như đề thật.
    const questionIds = parts.flatMap((part) =>
      pickedByType(part.type).map((q) => q.id)
    );
    addExam(
      {
        ...values,
        question_ids: extraction ? [] : questionIds,
        extraction_id: extraction?.id ?? null,
        extracted_questions: extraction?.questions ?? null,
      },
      {
        onSuccess: () => {
          resetAll();
          setIsOpen(false);
        },
      }
    );
  };

  const extractFailed = Boolean(extractError) && !isExtracting;
  const saveMessage = saveError
    ? (apiErrorMessage(saveError) ??
      'Không lưu được đề. Kiểm tra kết nối mạng rồi thử lại.')
    : '';

  return (
    <div className={isOpen ? 'space-y-6 py-2 md:py-4' : 'hidden'}>
      <header className="space-y-3">
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="text-graphite/70 hover:text-ink focus-visible:ring-ink/40 -ml-1 inline-flex items-center gap-1 rounded px-1 text-sm outline-none focus-visible:ring-2"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          Đề thi &amp; phòng thi
        </button>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h1 className="font-display text-graphite text-3xl font-bold tracking-tight">
              Tạo đề thi
            </h1>
            <p className="text-graphite/70 mt-1.5 text-sm leading-relaxed">
              Điền thông tin đề, rồi chọn câu cho từng phần từ ngân hàng câu hỏi
              hoặc nhập nguyên một đề từ tệp PDF.
            </p>
          </div>
          <Button
            type="submit"
            form="add-exam-form"
            className="bg-ink hover:bg-ink/90 h-10 px-5 text-white"
            disabled={isSaving || isExtracting}
          >
            {isSaving && <Loader2 className="animate-spin" />}
            {isSaving ? 'Đang lưu…' : 'Lưu đề thi'}
          </Button>
        </div>
      </header>

      {saveMessage && (
        <Alert onClose={resetSave}>
          <span className="font-semibold">Chưa lưu được đề.</span> {saveMessage}
        </Alert>
      )}

      <Form {...form}>
        <form
          id="add-exam-form"
          noValidate
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]"
        >
          {/* Thông tin đề */}
          <section
            aria-labelledby={infoHeadingId}
            className="border-ink/10 space-y-5 rounded-2xl border bg-white p-5 lg:sticky lg:top-4"
          >
            <h2
              id={infoHeadingId}
              className="font-display text-graphite text-base font-semibold"
            >
              Thông tin đề
            </h2>

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel className={fieldLabelClass}>Tên đề</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="VD: Kiểm tra giữa học kỳ I, lớp 12"
                      className={fieldInputClass}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-pen text-xs" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel className={fieldLabelClass}>
                    Mô tả{' '}
                    <span className="text-graphite/50 font-normal">
                      (không bắt buộc)
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder="VD: Dùng cho các lớp 12A1 đến 12A5"
                      className="border-ink/15 focus-visible:border-ink/40 focus-visible:ring-ink/15 min-h-16 rounded-lg bg-white text-sm"
                      {...field}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="subject"
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel className={fieldLabelClass}>Môn học</FormLabel>
                  <FormControl>
                    <SubjectPicker
                      value={field.value}
                      onChange={handleSubjectChange}
                      aria-label="Môn học"
                    />
                  </FormControl>
                  {unknownSubject && !field.value && (
                    <p className={fieldHintClass}>
                      Tệp ghi môn “{unknownSubject}”, không khớp môn nào ở trên.
                      Chọn môn của đề.
                    </p>
                  )}
                  {picked.length > 0 && !extraction && (
                    <p className={fieldHintClass}>
                      Đổi môn sẽ bỏ {picked.length} câu đã chọn.
                    </p>
                  )}
                  <FormMessage className="text-pen text-xs" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="duration"
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel className={fieldLabelClass}>
                    Thời gian làm bài
                  </FormLabel>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <FormControl>
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          className={cn(fieldInputClass, 'w-28 pr-12')}
                          {...field}
                        />
                      </FormControl>
                      <span
                        aria-hidden="true"
                        className="text-graphite/60 pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm"
                      >
                        phút
                      </span>
                    </div>
                    {DURATION_PRESETS.map((minutes) => (
                      <button
                        key={minutes}
                        type="button"
                        aria-pressed={Number(field.value) === minutes}
                        onClick={() => field.onChange(minutes)}
                        className="border-ink/12 text-graphite/80 hover:border-ink/30 focus-visible:ring-ink/40 aria-pressed:border-ink aria-pressed:bg-ink/5 aria-pressed:text-ink h-8 rounded-full border px-3 text-sm tabular-nums outline-none focus-visible:ring-2"
                      >
                        {minutes}
                      </button>
                    ))}
                  </div>
                  <FormMessage className="text-pen text-xs" />
                </FormItem>
              )}
            />

            <div className="border-ink/10 border-t pt-4">
              <p className={fieldLabelClass}>Số câu trong đề</p>
              {subject ? (
                <StructureMeter
                  subject={subject}
                  count={totalCount}
                  className="mt-1.5 w-full"
                />
              ) : (
                <p className={cn(fieldHintClass, 'mt-1')}>
                  Chọn môn học để xem cấu trúc đề.
                </p>
              )}
            </div>
          </section>

          {/* Câu hỏi trong đề */}
          <section
            aria-labelledby={questionsHeadingId}
            className="min-w-0 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                id={questionsHeadingId}
                className="font-display text-graphite text-base font-semibold"
              >
                Câu hỏi trong đề
              </h2>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={handleFileUpload}
                aria-hidden="true"
                tabIndex={-1}
              />
              {!extraction && (
                <div className="flex flex-wrap gap-2">
                  {parts.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      className="border-ink/20 text-ink hover:bg-ink/5 h-9 bg-white"
                      disabled={isExtracting}
                      onClick={() => setAutoPickOpen(true)}
                    >
                      <Sparkles />
                      Tự động chọn câu
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className="border-ink/20 text-ink hover:bg-ink/5 h-9 bg-white"
                    disabled={isExtracting}
                    title={`Tệp PDF tối đa ${MAX_PDF_MB} MB`}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {isExtracting ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <FileUp />
                    )}
                    {isExtracting ? 'Đang đọc PDF…' : 'Nhập cả đề từ PDF'}
                  </Button>
                </div>
              )}
            </div>

            {isExtracting && (
              <div
                role="status"
                className="border-ink/20 bg-sheet flex items-start gap-3 rounded-2xl border border-dashed px-5 py-4"
              >
                <Loader2 className="text-ink mt-0.5 size-5 shrink-0 animate-spin" />
                <div>
                  <p className="text-graphite text-sm font-semibold">
                    Đang đọc đề “{pdfName}”
                  </p>
                  <p className="text-graphite/70 mt-0.5 text-sm">
                    Câu hỏi tìm được sẽ hiện ra để bạn kiểm tra trước khi lưu.
                  </p>
                </div>
              </div>
            )}

            {(pdfError || extractFailed) && (
              <Alert
                onClose={() => {
                  setPdfError('');
                  resetExtract();
                }}
              >
                {pdfError ||
                  `Không đọc được “${pdfName}”. Thử lại, hoặc chọn một tệp PDF khác.`}
              </Alert>
            )}

            {extraction ? (
              <div className="space-y-4">
                <div className="border-ink/15 bg-sheet flex flex-wrap items-start gap-3 rounded-2xl border px-5 py-4">
                  <FileText className="text-ink mt-0.5 size-5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-graphite text-sm font-semibold wrap-break-word">
                      Câu hỏi lấy từ “{extraction.fileName}”
                    </p>
                    <p className="text-graphite/70 mt-0.5 text-sm">
                      Kiểm tra và sửa trước khi lưu. Khi lưu đề, các câu này
                      cũng được thêm vào ngân hàng câu hỏi.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-graphite/70 h-9"
                    onClick={() => setExtraction(null)}
                  >
                    Bỏ tệp, chọn từ ngân hàng
                  </Button>
                </div>

                {parts.length > 0 && (
                  <div className="border-ink/10 space-y-4 rounded-2xl border bg-white p-4 md:px-5">
                    {parts.map((part) => (
                      <PartMeter
                        key={part.type}
                        part={part}
                        count={extractedCounts[part.type] ?? 0}
                      />
                    ))}
                  </div>
                )}

                <div className="border-ink/10 max-h-160 overflow-y-auto rounded-2xl border bg-white p-3">
                  <ExtractedQuestionList
                    questions={extraction.questions}
                    onChange={(questions) =>
                      setExtraction((prev) => prev && { ...prev, questions })
                    }
                  />
                </div>
              </div>
            ) : parts.length === 0 ? (
              <div className="border-ink/20 flex flex-col items-center rounded-2xl border border-dashed bg-white px-6 py-14 text-center">
                <p className="text-graphite font-semibold">
                  Chọn môn học để bắt đầu ráp đề
                </p>
                <p className="text-graphite/70 mt-1 max-w-sm text-sm">
                  Mỗi môn có cấu trúc đề riêng. Sau khi chọn môn, đề được chia
                  thành các phần để bạn chọn câu cho từng phần.
                </p>
              </div>
            ) : (
              <>
                {autoPickReport && (
                  <AutoPickReport
                    parts={autoPickReport}
                    examParts={parts}
                    onClose={() => setAutoPickReport(null)}
                  />
                )}
                {parts.map((part) => (
                  <ExamPartSection
                    key={part.type}
                    part={part}
                    questions={pickedByType(part.type)}
                    onPick={() => setPickerPart(part)}
                    onRemove={togglePicked}
                  />
                ))}
              </>
            )}
          </section>
        </form>
      </Form>

      <QuestionPickerDialog
        open={pickerPart !== null}
        onOpenChange={(open) => !open && setPickerPart(null)}
        subject={subject}
        part={pickerPart}
        selected={pickerPart ? pickedByType(pickerPart.type) : []}
        onToggle={togglePicked}
      />

      <AutoPickDialog
        open={autoPickOpen}
        onOpenChange={setAutoPickOpen}
        subject={subject}
        parts={parts}
        pickedCount={picked.length}
        onPicked={(result) => {
          setPicked(result.questions);
          setAutoPickReport(result.parts);
        }}
      />
    </div>
  );
};

function Alert({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      role="alert"
      className="border-pen/25 bg-pen/5 text-graphite flex items-start gap-3 rounded-2xl border px-5 py-4 text-sm"
    >
      <AlertCircle className="text-pen mt-0.5 size-5 shrink-0" />
      <p className="flex-1">{children}</p>
      <button
        type="button"
        onClick={onClose}
        className="text-graphite/70 hover:text-graphite focus-visible:ring-ink/40 shrink-0 rounded font-medium underline-offset-2 outline-none hover:underline focus-visible:ring-2"
      >
        Đóng
      </button>
    </div>
  );
}
