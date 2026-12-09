import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { RadioGroup } from '@/components/ui/radio-group';
import type { UseFormReturn } from 'react-hook-form';
import { Input } from '@/components/ui/Input';
import type { QuestionFormAddValue } from '@/features/questionbank/Schemas/AddFormSchema';
import { RenderOptionItem } from './RederOptionItem';
import {
  OPTION_KEYS,
  QUESTION_TYPE,
  QUESTION_TYPE_LIST,
} from '@/utils/questionAnswer';
import { Segmented } from '@/components/ui/Segmented';
import {
  fieldHintClass,
  fieldInputClass,
  fieldLabelClass,
} from '../formStyles';

interface TypeFormFieldProps {
  form: UseFormReturn<QuestionFormAddValue>;
  /** Đoạn văn chung: chỉ chọn loại câu (của các câu con), không nhập đáp án. */
  hideAnswers?: boolean;
}

const DEFAULT_SCORE: Record<string, number> = {
  [QUESTION_TYPE.MULTIPLE_CHOICE]: 0.25,
  [QUESTION_TYPE.TRUE_FALSE]: 1,
  [QUESTION_TYPE.SHORT_ANSWER]: 0.25,
};

const TYPE_OPTIONS = QUESTION_TYPE_LIST.map((t) => ({ value: t, label: t }));

export const TypeFormField = ({
  form,
  hideAnswers = false,
}: TypeFormFieldProps) => {
  const questionType = form.watch('questionType');

  return (
    <>
      <FormField
        control={form.control}
        name="questionType"
        render={({ field }) => (
          <FormItem className="gap-2">
            <FormLabel className={fieldLabelClass}>
              {hideAnswers ? 'Dạng của các câu hỏi con' : 'Dạng câu hỏi'}
            </FormLabel>
            <FormControl>
              <Segmented
                options={TYPE_OPTIONS}
                value={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  // Đáp án của dạng cũ không còn ý nghĩa với dạng mới.
                  form.setValue('correct_answer', '');
                  form.setValue('scoreWeight', DEFAULT_SCORE[value] ?? 0.25);
                }}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {!hideAnswers && questionType === QUESTION_TYPE.MULTIPLE_CHOICE && (
        <FormField
          control={form.control}
          name="correct_answer"
          render={({ field }) => (
            <FormItem className="gap-2">
              <FormLabel className={fieldLabelClass}>Các phương án</FormLabel>
              <p className={fieldHintClass}>
                Tô vào chữ cái của phương án đúng.
              </p>
              <FormControl>
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  aria-label="Phương án đúng"
                  className="gap-2"
                >
                  {OPTION_KEYS.map((key) => (
                    <RenderOptionItem
                      key={key}
                      optionKey={key}
                      isTrueFalse={false}
                      isCorrect={field.value === key}
                      form={form}
                    />
                  ))}
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {!hideAnswers && questionType === QUESTION_TYPE.TRUE_FALSE && (
        <FormField
          control={form.control}
          name="correct_answer"
          render={() => (
            <FormItem className="gap-2">
              <FormLabel className={fieldLabelClass}>Bốn ý cần xét</FormLabel>
              <p className={fieldHintClass}>
                Nhập nội dung từng ý và chọn Đúng hoặc Sai cho cả bốn ý.
              </p>
              <div className="space-y-2">
                {OPTION_KEYS.map((key) => (
                  <RenderOptionItem
                    key={key}
                    optionKey={key}
                    isTrueFalse={true}
                    form={form}
                  />
                ))}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {!hideAnswers && questionType === QUESTION_TYPE.SHORT_ANSWER && (
        <FormField
          control={form.control}
          name="correct_answer"
          render={({ field }) => (
            <FormItem className="gap-2">
              <FormLabel className={fieldLabelClass}>Đáp án đúng</FormLabel>
              <FormControl>
                <Input
                  placeholder="Đáp án học sinh cần điền"
                  value={field.value}
                  onChange={field.onChange}
                  className={fieldInputClass}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </>
  );
};
