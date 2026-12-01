import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { RadioGroup } from '@/components/ui/radio-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { UseFormReturn } from 'react-hook-form';
import { Input } from '@/components/ui/Input';
import type { QuestionFormAddValue } from '@/features/questionbank/Schemas/AddFormSchema';
import { RenderOptionItem } from './RederOptionItem';
import {
  OPTION_KEYS,
  QUESTION_TYPE,
  QUESTION_TYPE_LIST,
} from '@/utils/questionAnswer';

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

export const TypeFormField = ({ form, hideAnswers = false }: TypeFormFieldProps) => {
  return (
    <FormField
      control={form.control}
      name="questionType"
      render={({ field }) => (
        <FormItem>
          <FormLabel className="text-xs font-bold tracking-wider text-gray-600 uppercase">
            {hideAnswers ? 'Loại câu hỏi của các câu con' : 'Thể loại câu hỏi'}
          </FormLabel>
          <FormControl>
            <Tabs
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value);
                // Đáp án của loại cũ không còn ý nghĩa với loại mới.
                form.setValue('correct_answer', '');
                form.setValue('scoreWeight', DEFAULT_SCORE[value] ?? 0.25);
              }}
            >
              <TabsList className="bg-transparent">
                {QUESTION_TYPE_LIST.map((item) => (
                  <TabsTrigger
                    key={item}
                    value={item}
                    className="w-1/3 text-xs font-bold data-[state=active]:border data-[state=active]:border-teal-400 data-[state=active]:bg-teal-200/30 data-[state=active]:text-teal-800"
                  >
                    {item}
                  </TabsTrigger>
                ))}
              </TabsList>

              {!hideAnswers && (
                <>
                  {/* TAB: TRẮC NGHIỆM — chọn 1 đáp án đúng trong 4 */}
                  <TabsContent value={QUESTION_TYPE.MULTIPLE_CHOICE}>
                    <FormField
                      control={form.control}
                      name="correct_answer"
                      render={({ field: answerField }) => (
                        <FormItem className="space-y-3">
                          <FormLabel className="text-xs font-bold tracking-wider text-gray-400 uppercase">
                            Danh sách các lựa chọn và đáp án đúng
                          </FormLabel>
                          <FormControl>
                            <RadioGroup
                              value={answerField.value}
                              onValueChange={answerField.onChange}
                              className="space-y-3"
                            >
                              {OPTION_KEYS.map((key) => (
                                <RenderOptionItem
                                  key={key}
                                  optionKey={key}
                                  isTrueFalse={false}
                                  form={form}
                                />
                              ))}
                            </RadioGroup>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </TabsContent>

                  {/* TAB: ĐÚNG / SAI — 4 ý, mỗi ý chọn Đúng hoặc Sai riêng */}
                  <TabsContent value={QUESTION_TYPE.TRUE_FALSE}>
                    <FormField
                      control={form.control}
                      name="correct_answer"
                      render={() => (
                        <FormItem className="space-y-3">
                          <FormLabel className="text-xs font-bold tracking-wider text-gray-400 uppercase">
                            4 ý a, b, c, d và đáp án Đúng/Sai của từng ý
                          </FormLabel>
                          <div className="space-y-3">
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
                  </TabsContent>

                  {/* TAB: TRẢ LỜI NGẮN */}
                  <TabsContent value={QUESTION_TYPE.SHORT_ANSWER}>
                    <FormField
                      control={form.control}
                      name="correct_answer"
                      render={({ field: shortField }) => (
                        <FormItem className="space-y-3">
                          <FormLabel className="text-xs font-bold tracking-wider text-gray-400 uppercase">
                            Đáp án chính xác
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Nhập đáp án chuẩn..."
                              value={shortField.value}
                              onChange={shortField.onChange}
                              className="bg-gray-50 text-sm"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </TabsContent>
                </>
              )}
            </Tabs>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
