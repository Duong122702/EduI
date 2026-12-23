import { Form } from '@/components/ui/form';
import type { QuestionFormAddValue } from '@/features/questionbank/Schemas/AddFormSchema';
import { useQuestionOptions } from '@/hooks/Question/useQuestionOptions';
import { useObjectUrl } from '@/hooks/useObjectUrl';
import type { Question } from '@/Models/questions.model';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { SubjectFormField } from './FormDataAdd/SubjectFormField';
import { TopicFormField } from './FormDataAdd/TopicFormField';
import { LevelFormField } from './FormDataAdd/LevelFormField';
import { TypeFormField } from './FormDataAdd/TypeFormField';
import { ExplanationFormField } from './FormDataAdd/ExplanationFormField';
import { SourceFormField } from './FormDataAdd/SourceFormField';
import { ContentFormField } from './FormDataAdd/ContentFormField';
import { ScoreFormField } from './FormDataAdd/ScoreFormField';
import { IsPassageField } from './FormDataAdd/IsPassageField';
import { SubQuestionField } from './FormDataAdd/SubQuestionField';
import { ListQuestion } from '@/features/examroom/components/ListQuestion';
import { sectionLegendClass } from './formStyles';

interface FormDataAddProps {
  form: UseFormReturn<QuestionFormAddValue>;
  onSubmit: (data: QuestionFormAddValue) => void;
  options?: QuestionFormAddValue['options'];
  questions?: Question[];
  isEdit?: boolean;
  open?: boolean;
}

export type OptionKey = 'A' | 'B' | 'C' | 'D';

function FormSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="border-ink/10 rounded-2xl border bg-white p-5"
    >
      <h3 id={id} className={sectionLegendClass}>
        {title}
      </h3>
      {children}
    </section>
  );
}

export const FormDataAdd = ({
  form,
  onSubmit,
  questions,
  isEdit = false,
  open,
}: FormDataAddProps) => {
  const { uniqueSubjects } = useQuestionOptions(questions);
  const [openListQuestion, setOpenListQuestion] = useState(false);
  const [selectedQuestions, setSelectedQuestions] = useState<Question[] | null>(
    null
  );
  const isPassage = form.watch('isPassage');

  // Mở lại form thì bỏ các câu con đã chọn lần trước.
  useEffect(() => {
    if (open) setSelectedQuestions(null);
  }, [open]);

  // Đồng bộ các câu con đã chọn trong hộp thoại vào field child_ids của form.
  useEffect(() => {
    form.setValue(
      'child_ids',
      (selectedQuestions ?? []).map((q) => q.id),
      { shouldDirty: true }
    );
  }, [selectedQuestions, form]);

  const questionImageRef = useRef<HTMLInputElement>(null);
  const questionImageFile = form.watch('question_image_file') as
    | File
    | null
    | undefined;
  const questionImagePreview = useObjectUrl(questionImageFile);

  const handleFileContentChange = (
    e: ChangeEvent<HTMLInputElement, HTMLInputElement>
  ) => {
    const file = e.target.files?.[0] || null;
    form.setValue('question_image_file', file, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const handleDelete = () => {
    form.setValue('question_image_file', null, {
      shouldValidate: true,
      shouldDirty: true,
    });
    if (questionImageRef.current) {
      questionImageRef.current.value = '';
    }
  };

  return (
    <>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          id="add-question-form"
          noValidate
        >
          <FormSection title={'Phân loại'}>
            <div className="space-y-5">
              <IsPassageField control={form.control} name="isPassage" />
              <div className="grid gap-5 sm:grid-cols-2">
                <SubjectFormField
                  control={form.control}
                  name="subject"
                  uniqueSubjects={uniqueSubjects}
                />
                <TopicFormField
                  control={form.control}
                  name="topic"
                  subject={form.watch('subject')}
                />
              </div>
              <LevelFormField control={form.control} name="level" />
            </div>
          </FormSection>

          <FormSection
            title={isPassage ? 'Nội dung đoạn văn' : 'Đề bài và đáp án'}
          >
            <div className="space-y-5">
              <ContentFormField
                control={form.control}
                name="content"
                isPassage={!!isPassage}
                handleDelete={handleDelete}
                handleFileContentChange={handleFileContentChange}
                questionImageFile={questionImageFile}
                questionImagePreview={questionImagePreview}
                questionImageRef={questionImageRef}
              />
              <TypeFormField form={form} hideAnswers={!!isPassage} />
            </div>
          </FormSection>

          {isPassage && !isEdit && (
            <FormSection title={'Câu hỏi con'}>
              <SubQuestionField
                control={form.control}
                name="child_ids"
                questions={selectedQuestions || []}
                setSelectedQuestions={setSelectedQuestions}
                onAddQuestion={() => setOpenListQuestion(true)}
              />
            </FormSection>
          )}

          <FormSection title={isPassage ? 'Nguồn' : 'Lời giải, nguồn và điểm'}>
            <div className="space-y-5">
              {!isPassage && (
                <ExplanationFormField
                  control={form.control}
                  name="explanation"
                />
              )}
              <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_9rem]">
                <SourceFormField control={form.control} name="sourceLabel" />
                {!isPassage && (
                  <ScoreFormField control={form.control} name="scoreWeight" />
                )}
              </div>
            </div>
          </FormSection>
        </form>
      </Form>
      <ListQuestion
        open={openListQuestion}
        onOpenChange={() => {
          setOpenListQuestion(!openListQuestion);
        }}
        subject={form.getValues('subject')}
        questionType={form.getValues('questionType')}
        selectedQuestions={selectedQuestions}
        setSelectedQuestions={setSelectedQuestions}
      />
    </>
  );
};

export default FormDataAdd;
