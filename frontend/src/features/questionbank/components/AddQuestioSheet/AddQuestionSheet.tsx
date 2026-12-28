import { Button } from '@/components/ui/Button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useForm } from 'react-hook-form';
import {
  addFormSchema,
  type QuestionFormAddValue,
} from '../../Schemas/AddFormSchema';
import { yupResolver } from '@hookform/resolvers/yup';
import FormDataAdd from './FormDataAdd';
import type { Question } from '@/Models/questions.model';
import { useAddQuestion } from '@/hooks/Question/useAddQuestion';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useUpdateQuestion } from '@/hooks/Question/useUpdateQuestion';
import { useEffect } from 'react';
import { apiErrorMessage } from '@/utils/apiErrorMessage';

interface OpenProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  questions?: Question[];
  editData?: Question | null;
}

const defaultFormValues: QuestionFormAddValue = {
  subject: '',
  topic: '',
  level: 'Nhận biết',
  questionType: 'Trắc nghiệm',
  content: '',
  question_image_file: null,
  correct_answer: '',
  explanation: '',
  sourceLabel: '',
  scoreWeight: 0.25,
  options: {
    A: { content: '', image_file: null },
    B: { content: '', image_file: null },
    C: { content: '', image_file: null },
    D: { content: '', image_file: null },
  },
  isPassage: false,
  child_ids: [],
};

function AddQuestionSheet({
  open,
  onOpenChange,
  questions,
  editData,
}: OpenProps) {
  const form = useForm<QuestionFormAddValue>({
    resolver: yupResolver(addFormSchema),
    defaultValues: defaultFormValues,
  });

  const {
    mutate: addQuestion,
    isPending: isAdding,
    error: addError,
    reset: resetAdd,
  } = useAddQuestion();
  const {
    mutate: updateQuestion,
    isPending: isUpdating,
    error: updateError,
    reset: resetUpdate,
  } = useUpdateQuestion();

  const isPending = isAdding || isUpdating;

  useEffect(() => {
    if (open) {
      resetAdd();
      resetUpdate();
      if (editData) {
        form.reset({
          subject: editData.subject || '',
          topic: editData.topic || '',
          level: editData.level || 'Nhận biết',
          questionType: editData.questionType || 'Trắc nghiệm',
          content: editData.content || '',
          correct_answer: editData.correctAnswer || '',
          explanation: editData.explanation || '',
          sourceLabel: editData.sourceLabel || '',
          scoreWeight: editData.scoreWeight ?? 0.25,
          isPassage: !!editData.isPassage,
          child_ids: [],
          question_image_file: null, // Ảnh cũ giữ nguyên trên backend nếu không chọn file mới
          options: {
            A: {
              content: editData.options?.A?.content || '',
              image_file: null,
            },
            B: {
              content: editData.options?.B?.content || '',
              image_file: null,
            },
            C: {
              content: editData.options?.C?.content || '',
              image_file: null,
            },
            D: {
              content: editData.options?.D?.content || '',
              image_file: null,
            },
          },
        });
      } else {
        form.reset(defaultFormValues);
      }
    }
  }, [open, editData, form, resetAdd, resetUpdate]);

  const onSubmit = (data: QuestionFormAddValue) => {
    if (editData) {
      updateQuestion(
        { id: editData.id, data },
        {
          onSuccess: () => {
            onOpenChange(false);
          },
        }
      );
    } else {
      addQuestion(data, {
        onSuccess: () => {
          form.reset();
          onOpenChange(false);
        },
      });
    }
  };
  // Không đóng khung khi người dùng bấm vào bàn phím ảo của MathLive.
  const handleKeepSheetOpen = (e: Event) => {
    // Radix UI bọc event thật vào trong thuộc tính e.detail.originalEvent
    const originalEvent = (e as any).detail?.originalEvent;
    if (!originalEvent) return;

    // Phải dùng composedPath() để nhìn xuyên qua Shadow DOM của MathLive
    const path =
      typeof originalEvent.composedPath === 'function'
        ? originalEvent.composedPath()
        : [];

    // Kiểm tra xem cú click/focus có rơi vào virtual keyboard không
    const isMathKeyboard = path.some(
      (el: any) => el?.tagName?.toLowerCase() === 'math-virtual-keyboard'
    );

    if (isMathKeyboard) {
      // e.preventDefault() ở đây không chặn event của trình duyệt,
      // mà nó nói với Radix UI rằng: "Tôi đã xử lý vụ này rồi, anh đừng đóng form nữa!"
      e.preventDefault();
    }
  };
  const options = form.watch('options');
  const isEdit = !!editData;
  // VD câu hỏi đã có trong kho (DUPLICATE_QUESTION): hiện đúng lý do từ server.
  const saveError = isEdit ? updateError : addError;
  const saveMessage = saveError
    ? (apiErrorMessage(saveError) ?? 'Không lưu được câu hỏi. Hãy thử lại.')
    : '';
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        onPointerDownOutside={handleKeepSheetOpen}
        onInteractOutside={handleKeepSheetOpen}
        onFocusOutside={handleKeepSheetOpen}
        side="right"
        className="bg-sheet w-full gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-ink/10 gap-1 border-b bg-white px-6 py-5 pr-14 text-left">
          <SheetTitle className="font-display text-graphite text-xl font-bold">
            {isEdit ? 'Sửa câu hỏi' : 'Thêm câu hỏi'}
          </SheetTitle>
          <SheetDescription className="text-graphite/70 text-sm">
            {isEdit
              ? 'Chỉnh nội dung, đáp án hoặc phân loại rồi lưu lại.'
              : 'Câu hỏi được lưu vào kho để chọn khi ráp đề thi.'}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <FormDataAdd
            form={form}
            onSubmit={onSubmit}
            options={options}
            questions={questions}
            isEdit={isEdit}
            open={open}
          />
        </div>

        {saveMessage && (
          <div
            role="alert"
            className="border-pen/25 bg-pen/5 text-graphite mx-6 mb-4 flex items-start gap-3 rounded-2xl border px-5 py-4 text-sm"
          >
            <AlertCircle className="text-pen mt-0.5 size-5 shrink-0" />
            <p className="flex-1">
              <span className="font-semibold">Chưa lưu được.</span>{' '}
              {saveMessage}
            </p>
          </div>
        )}

        <SheetFooter className="border-ink/10 flex-row justify-end gap-2 border-t bg-white px-6 py-4">
          <SheetClose asChild>
            <Button variant="ghost" className="text-graphite/80 h-10 px-4">
              Hủy
            </Button>
          </SheetClose>
          <Button
            type="submit"
            className="bg-ink hover:bg-ink/90 h-10 px-5 text-white"
            form="add-question-form"
            disabled={isPending}
          >
            {isPending && <Loader2 className="animate-spin" />}
            {isPending ? 'Đang lưu…' : isEdit ? 'Lưu thay đổi' : 'Lưu vào kho'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export default AddQuestionSheet;
