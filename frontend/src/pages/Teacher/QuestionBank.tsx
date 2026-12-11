import { Button } from '@/components/ui/Button';
import AddQuestionSheet from '@/features/questionbank/components/AddQuestioSheet/AddQuestionSheet';
import QuestionTable from '@/features/questionbank/components/QuestionTable';
import { LevelMatrix } from '@/features/questionbank/components/LevelMatrix';
import { ImportReview } from '@/features/questionbank/components/ImportReview';
import {
  useExtractQuestionsPdf,
  useConfirmImport,
} from '@/hooks/Question/useImportPdf';
import { useQuestions } from '@/hooks/Question/useQuestion';
import { useLevelDistribution } from '@/hooks/Question/useLevelDistribution';
import type { Question } from '@/Models/questions.model';
import type { ExtractedQuestion } from '@/api/exam/extractExamPdf.api';
import type { GetQuestionsParams } from '@/schemas/payload/questionParamPayload.type';
import { AlertCircle, FileUp, Loader2, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MAX_PDF_MB } from '@/constants/upload';

function QuestionBank() {
  const [isOpen, setIsOpen] = useState(false);
  const [editQuestion, setEditQuestion] = useState<Question | null>(null);
  const [params, setParams] = useState<GetQuestionsParams>({
    page: 1,
    page_size: 10,
    subject: '',
    level: '',
    question_type: '',
    content: '',
  });
  const [searchTerm, setSearchTerm] = useState('');

  const {
    mutate: extractPdf,
    isPending: isExtracting,
    error: extractError,
    reset: resetExtract,
  } = useExtractQuestionsPdf();
  const {
    mutate: confirmImport,
    isPending: isConfirming,
    error: confirmError,
  } = useConfirmImport();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pdfName, setPdfName] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [extractionId, setExtractionId] = useState<string | null>(null);
  const [extractedQuestions, setExtractedQuestions] = useState<
    ExtractedQuestion[]
  >([]);
  const [extractedSubject, setExtractedSubject] = useState('');

  // Debounce tìm kiếm
  useEffect(() => {
    const timer = setTimeout(() => {
      setParams((prev) => ({
        ...prev,
        content: searchTerm,
        page: 1,
      }));
    }, 400);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  const { isPending, data, most_subject_data } = useQuestions(params);
  const distribution = useLevelDistribution(params);
  const isFiltered = Boolean(
    params.subject || params.question_type || params.content
  );

  const openAddSheet = () => {
    setEditQuestion(null);
    setIsOpen(true);
  };

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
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
        const result = res.data.data;
        if (!result) return;
        setExtractionId(result.extractionId);
        setExtractedQuestions(result.questions);
        setExtractedSubject(result.examMetadata.subject);
      },
    });
  };

  const clearImport = () => {
    setExtractionId(null);
    setExtractedQuestions([]);
    setExtractedSubject('');
    setPdfName('');
  };

  const handleConfirmImport = () => {
    if (!extractionId) return;
    confirmImport(
      { extractionId, questions: extractedQuestions },
      { onSuccess: clearImport }
    );
  };

  const isReviewing = Boolean(extractionId) && extractedQuestions.length > 0;
  const extractFailed = Boolean(extractError) && !isExtracting;
  const foundNothing =
    Boolean(extractionId) && extractedQuestions.length === 0 && !isExtracting;

  return (
    <div className="space-y-6 py-2 md:py-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="font-display text-graphite text-3xl font-bold tracking-tight">
            Ngân hàng câu hỏi
          </h1>
          <p className="text-graphite/70 mt-1.5 text-sm leading-relaxed">
            Câu hỏi bạn soạn hoặc nhập từ đề PDF được lưu ở đây để dùng lại khi
            ráp đề thi.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="file"
            accept="application/pdf"
            className="hidden"
            ref={fileInputRef}
            onChange={handlePdfUpload}
            aria-hidden="true"
            tabIndex={-1}
          />
          <Button
            variant="outline"
            className="border-ink/20 text-ink hover:bg-ink/5 h-10 bg-white px-4"
            onClick={() => fileInputRef.current?.click()}
            disabled={isExtracting || isReviewing}
            title={`Tệp PDF tối đa ${MAX_PDF_MB} MB`}
          >
            {isExtracting ? <Loader2 className="animate-spin" /> : <FileUp />}
            {isExtracting ? 'Đang đọc PDF…' : 'Nhập từ PDF'}
          </Button>
          <Button
            className="bg-ink hover:bg-ink/90 h-10 px-4 text-white"
            onClick={openAddSheet}
          >
            <Plus />
            Thêm câu hỏi
          </Button>
        </div>
      </header>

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
              Câu hỏi tìm được sẽ hiện ra để bạn kiểm tra trước khi lưu vào kho.
            </p>
          </div>
        </div>
      )}

      {(pdfError || extractFailed || foundNothing) && (
        <div
          role="alert"
          className="border-pen/25 bg-pen/5 text-graphite flex items-start gap-3 rounded-2xl border px-5 py-4 text-sm"
        >
          <AlertCircle className="text-pen mt-0.5 size-5 shrink-0" />
          <p className="flex-1">
            {pdfError ||
              (foundNothing
                ? `Không tìm thấy câu hỏi nào trong “${pdfName}”. Kiểm tra tệp có phải đề thi dạng văn bản (không phải ảnh chụp) rồi thử lại.`
                : `Không đọc được “${pdfName}”. Thử lại, hoặc chọn một tệp PDF khác.`)}
          </p>
          <button
            type="button"
            onClick={() => {
              setPdfError('');
              resetExtract();
              if (foundNothing) clearImport();
            }}
            className="text-graphite/70 hover:text-graphite focus-visible:ring-ink/40 shrink-0 rounded font-medium underline-offset-2 outline-none hover:underline focus-visible:ring-2"
          >
            Đóng
          </button>
        </div>
      )}

      {isReviewing ? (
        <ImportReview
          fileName={pdfName}
          subject={extractedSubject}
          questions={extractedQuestions}
          onChange={setExtractedQuestions}
          onCancel={clearImport}
          onConfirm={handleConfirmImport}
          isConfirming={isConfirming}
          hasError={Boolean(confirmError)}
        />
      ) : (
        <LevelMatrix
          isPending={distribution.isPending}
          total={distribution.total}
          byLevel={distribution.byLevel}
          unleveled={distribution.unleveled}
          activeLevel={params.level ?? ''}
          onSelectLevel={(level) =>
            setParams((prev) => ({ ...prev, level, page: 1 }))
          }
          isFiltered={isFiltered}
          topSubject={most_subject_data?.data.data}
        />
      )}

      <QuestionTable
        onClick={openAddSheet}
        data={data}
        isPending={isPending}
        params={params}
        setParams={setParams}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        onEdit={(question) => {
          setEditQuestion(question);
          setIsOpen(true);
        }}
      />
      <AddQuestionSheet
        open={isOpen}
        onOpenChange={(value) => {
          setIsOpen(value);
          if (!value) setEditQuestion(null);
        }}
        questions={data?.data.data.questions}
        editData={editQuestion}
      ></AddQuestionSheet>
    </div>
  );
}

export default QuestionBank;
