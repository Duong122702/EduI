import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  StudentAntiCheat,
  ViolationResult,
  ViolationType,
} from '@/Models/studentExam.model';

/**
 * Cửa sổ mất focus nhưng trang vẫn hiện (bấm thanh địa chỉ, hộp thoại của
 * trình duyệt, chuyển sang cửa sổ khác đặt cạnh): chỉ tính khi kéo dài quá
 * khoảng này, tránh ghi nhầm những lần bấm ra ngoài trong chốc lát.
 */
const BLUR_GRACE_MS = 3_000;
/** Tải lại / đóng trang cũng làm trang bị ẩn: không tính trong khoảng này. */
const UNLOAD_GRACE_MS = 2_000;

/**
 * Server đã trả lời lỗi (body { success: false, error }), khác với mất mạng
 * (AxiosError, có `code` như ERR_NETWORK nhưng không có body).
 */
const rejectedByServer = (error: unknown) =>
  typeof (error as { error?: unknown } | null)?.error === 'object';

type Report = (
  type: ViolationType,
  options: { final: boolean }
) => Promise<ViolationResult | null>;

interface Options {
  rules: StudentAntiCheat | null;
  /** Số lần đã ghi nhận trước đó (server trả về khi mở bài). */
  initialCount: number;
  /** Tạm ngừng theo dõi (hết giờ, đang nộp bài). */
  paused: boolean;
  report: Report;
}

/**
 * Theo dõi học sinh rời khỏi trang làm bài: chuyển tab / thu nhỏ / chuyển ứng
 * dụng (trang bị ẩn) hoặc cửa sổ khác được focus quá BLUR_GRACE_MS. Mỗi lần
 * rời đi tính một lần, báo server ngay; quay lại thì hiện cảnh báo.
 * Báo không được (mất mạng) thì gửi lại khi có mạng / khi quay lại trang.
 */
export function useLeaveGuard({
  rules,
  initialCount,
  paused,
  report,
}: Options) {
  const [count, setCount] = useState(initialCount);
  // Cảnh báo hiện khi học sinh quay lại: số lần tính tới lúc đó.
  const [warning, setWarning] = useState<number | null>(null);
  const countRef = useRef(initialCount);
  const awaitingReturn = useRef<number | null>(null);
  const queue = useRef<ViolationType[]>([]);
  const sending = useRef(false);
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  }, [report]);

  const sendQueue = useCallback(async () => {
    if (sending.current || !rules) return;
    sending.current = true;
    try {
      while (queue.current.length) {
        const type = queue.current[0];
        // Lần này có thể làm bài bị nộp: gửi kèm câu trả lời chưa lưu.
        const final =
          rules.autoSubmitOnExceed && countRef.current > rules.maxViolations;
        const result = await reportRef.current(type, { final });
        queue.current.shift();
        if (!result || result.autoSubmitted) {
          queue.current = [];
          return;
        }
        if (!queue.current.length) {
          countRef.current = result.violationCount;
          setCount(result.violationCount);
        }
      }
    } catch (error) {
      // Server từ chối (dữ liệu sai...): gửi lại cũng vô ích, bỏ lần này.
      // Mất mạng: giữ trong hàng chờ, gửi tiếp khi có mạng / khi quay lại.
      if (rejectedByServer(error)) queue.current.shift();
    } finally {
      sending.current = false;
    }
  }, [rules]);

  useEffect(() => {
    if (!rules || paused) return;
    let away = false;
    let unloading = false;
    let blurTimer: ReturnType<typeof setTimeout> | null = null;
    let unloadTimer: ReturnType<typeof setTimeout> | null = null;

    const clearBlur = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = null;
    };
    const leave = (type: ViolationType) => {
      if (away || unloading) return;
      away = true;
      countRef.current += 1;
      setCount(countRef.current);
      awaitingReturn.current = countRef.current;
      queue.current.push(type);
      void sendQueue();
    };
    const back = () => {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) {
        return;
      }
      clearBlur();
      if (!away) return;
      away = false;
      if (awaitingReturn.current !== null) {
        setWarning(awaitingReturn.current);
        awaitingReturn.current = null;
      }
      if (queue.current.length) void sendQueue();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        clearBlur();
        leave('tab_hidden');
      } else {
        back();
      }
    };
    const onBlur = () => {
      if (document.visibilityState === 'hidden') return;
      clearBlur();
      blurTimer = setTimeout(() => {
        if (!document.hasFocus()) leave('window_blur');
      }, BLUR_GRACE_MS);
    };
    const onBeforeUnload = () => {
      unloading = true;
      // Học sinh huỷ việc rời trang: theo dõi lại như thường.
      if (unloadTimer) clearTimeout(unloadTimer);
      unloadTimer = setTimeout(() => {
        unloading = false;
      }, UNLOAD_GRACE_MS);
    };
    const onOnline = () => void sendQueue();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', back);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('online', onOnline);
    return () => {
      clearBlur();
      if (unloadTimer) clearTimeout(unloadTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', back);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('online', onOnline);
    };
  }, [rules, paused, sendQueue]);

  return {
    count,
    warning,
    dismissWarning: useCallback(() => setWarning(null), []),
  };
}
