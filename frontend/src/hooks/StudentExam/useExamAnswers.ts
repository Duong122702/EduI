import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  reportViolationApi,
  saveAnswersApi,
  submitExamApi,
} from '@/api/studentExam/studentExam.api';
import type {
  AnswerItem,
  Submission,
  ViolationResult,
  ViolationType,
} from '@/Models/studentExam.model';
import { apiErrorMessage } from '@/utils/apiErrorMessage';
import { apiErrorCode, submissionKey } from './useStudentRoom';

/** Chờ học sinh ngừng thao tác bao lâu rồi mới lưu. */
const SAVE_DELAY_MS = 800;
/** Lưu lỗi (mất mạng...) thì thử lại sau. */
const RETRY_DELAY_MS = 5_000;

export type SaveState = 'saved' | 'pending' | 'saving' | 'error';

type Pending = Map<string, string | null>;

/**
 * Câu trả lời chưa được server xác nhận cũng được giữ ở trình duyệt: tải lại
 * trang hay mất mạng giữa chừng thì gửi lại, không mất bài.
 */
const backupKey = (submissionId: string) => `exam-answers:${submissionId}`;

function readBackup(submissionId: string): Pending {
  try {
    const raw = localStorage.getItem(backupKey(submissionId));
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as Record<string, string | null>;
    return new Map(Object.entries(parsed));
  } catch {
    return new Map();
  }
}

function writeBackup(submissionId: string, pending: Pending) {
  try {
    if (pending.size === 0) {
      localStorage.removeItem(backupKey(submissionId));
    } else {
      localStorage.setItem(
        backupKey(submissionId),
        JSON.stringify(Object.fromEntries(pending))
      );
    }
  } catch {
    // Bộ nhớ trình duyệt đầy / bị chặn: vẫn lưu lên server bình thường.
  }
}

/** Bài đã nộp: bỏ bản sao lưu (câu chưa kịp lưu lúc hết giờ không còn tác dụng). */
export function clearAnswerBackup(submissionId: string) {
  writeBackup(submissionId, new Map());
}

const toItems = (pending: Pending): AnswerItem[] =>
  [...pending].map(([questionId, answer]) => ({ questionId, answer }));

function applyPending(
  answers: Record<string, string>,
  pending: Pending
): Record<string, string> {
  const next = { ...answers };
  for (const [questionId, answer] of pending) {
    if (answer) next[questionId] = answer;
    else delete next[questionId];
  }
  return next;
}

interface Options {
  /** Server báo bài đã nộp (hết giờ, giáo viên đóng phòng...). */
  onFinished: () => void;
}

/**
 * Câu trả lời của một bài đang làm: sửa tại chỗ, tự lưu lên server sau mỗi
 * lần thay đổi (gom nhiều thay đổi liền nhau thành một request), và nộp bài.
 */
export function useExamAnswers(
  submission: Submission,
  { onFinished }: Options
) {
  const submissionId = submission.id;
  const queryClient = useQueryClient();

  // Bản sao lưu từ lần mở trước (chỉ đọc một lần).
  const [initial] = useState(() => {
    const backup = readBackup(submissionId);
    return { backup, answers: applyPending(submission.answers, backup) };
  });
  // Câu chưa lưu (kể cả bản sao lưu) và câu đang gửi.
  const pending = useRef<Pending>(initial.backup);
  const inFlight = useRef<Pending>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finished = useRef(false);
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  const [answers, setAnswers] = useState(initial.answers);
  const [saveState, setSaveState] = useState<SaveState>(
    initial.backup.size ? 'pending' : 'saved'
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const markFinished = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    clearTimer();
    onFinishedRef.current();
  }, []);

  // flush tự gọi lại chính nó (còn câu chờ / thử lại) qua ref này.
  const flushRef = useRef<() => Promise<void>>(async () => undefined);

  const flush = useCallback(async () => {
    clearTimer();
    if (finished.current || inFlight.current.size || !pending.current.size) {
      return;
    }
    inFlight.current = pending.current;
    pending.current = new Map();
    setSaveState('saving');
    try {
      await saveAnswersApi(submissionId, toItems(inFlight.current));
      inFlight.current = new Map();
      writeBackup(submissionId, pending.current);
      setLastSavedAt(new Date());
      setSaveError(null);
      if (pending.current.size) {
        setSaveState('pending');
        timer.current = setTimeout(() => void flushRef.current(), 0);
      } else {
        setSaveState('saved');
      }
    } catch (error) {
      const sent = inFlight.current;
      inFlight.current = new Map();
      const code = apiErrorCode(error);
      if (code === 'SUBMISSION_FINISHED') {
        markFinished();
        return;
      }
      // Đưa lại vào hàng chờ, trừ câu học sinh đã sửa tiếp trong lúc gửi.
      for (const [questionId, answer] of sent) {
        if (!pending.current.has(questionId)) {
          pending.current.set(questionId, answer);
        }
      }
      if (code === 'INVALID_ANSWER') {
        const bad = (error as { error?: { details?: { questionId?: string } } })
          .error?.details?.questionId;
        if (bad) pending.current.delete(bad);
      }
      writeBackup(submissionId, pending.current);
      setSaveState('error');
      setSaveError(
        apiErrorMessage(error) ??
          'Mất kết nối. Câu trả lời vẫn được giữ trên máy và sẽ tự lưu lại.'
      );
      timer.current = setTimeout(() => void flushRef.current(), RETRY_DELAY_MS);
    }
  }, [submissionId, markFinished]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const setAnswer = useCallback(
    (questionId: string, answer: string | null) => {
      if (finished.current) return;
      const value = answer?.trim() ? answer : null;
      setAnswers((prev) => {
        const next = { ...prev };
        if (value) next[questionId] = value;
        else delete next[questionId];
        return next;
      });
      pending.current.set(questionId, value);
      writeBackup(submissionId, pending.current);
      setSaveState((state) => (state === 'saving' ? state : 'pending'));
      clearTimer();
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [submissionId, flush]
  );

  const submit = useCallback(async () => {
    if (finished.current) return;
    clearTimer();
    setIsSubmitting(true);
    setSubmitError(null);
    // Gửi kèm mọi câu chưa được xác nhận (kể cả câu đang trên đường đi).
    const unsaved = new Map([...inFlight.current, ...pending.current]);
    try {
      const res = await submitExamApi(submissionId, toItems(unsaved));
      finished.current = true;
      pending.current = new Map();
      writeBackup(submissionId, pending.current);
      queryClient.setQueryData(submissionKey(submissionId), res.data.data);
    } catch (error) {
      setSubmitError(
        apiErrorMessage(error) ??
          'Chưa nộp được bài vì mất kết nối. Hãy kiểm tra mạng rồi thử lại.'
      );
      throw error;
    } finally {
      setIsSubmitting(false);
    }
  }, [submissionId, queryClient]);

  /**
   * Báo server học sinh vừa rời trang. final: lần này có thể làm bài bị nộp,
   * nên gửi kèm mọi câu chưa lưu và ngừng tự lưu (tránh request lưu đến sau
   * ghi đè). Server nộp bài thì chuyển sang màn hình kết quả.
   */
  const reportViolation = useCallback(
    async (
      type: ViolationType,
      { final }: { final: boolean }
    ): Promise<ViolationResult | null> => {
      if (finished.current) return null;
      let unsaved: Pending = new Map();
      if (final) {
        clearTimer();
        unsaved = new Map([...inFlight.current, ...pending.current]);
      }
      try {
        const res = await reportViolationApi(
          submissionId,
          type,
          toItems(unsaved)
        );
        const result = res.data.data;
        if (result.autoSubmitted) {
          pending.current = new Map();
          writeBackup(submissionId, pending.current);
          markFinished();
        } else if (final && pending.current.size) {
          void flush();
        }
        return result;
      } catch (error) {
        if (apiErrorCode(error) === 'SUBMISSION_FINISHED') {
          markFinished();
          return null;
        }
        if (final && pending.current.size) void flush();
        throw error;
      }
    },
    [submissionId, markFinished, flush]
  );

  // Có mạng trở lại: lưu ngay những câu còn chờ.
  useEffect(() => {
    const onOnline = () => void flush();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flush]);

  // Bản sao lưu từ lần mở trước: gửi lên luôn.
  useEffect(() => {
    if (pending.current.size) void flush();
    return clearTimer;
  }, [flush]);

  // Đóng tab khi còn câu chưa lưu: hỏi lại.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (finished.current) return;
      if (pending.current.size || inFlight.current.size) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  return {
    answers,
    setAnswer,
    saveState,
    saveError,
    lastSavedAt,
    submit,
    isSubmitting,
    submitError,
    reportViolation,
  };
}
