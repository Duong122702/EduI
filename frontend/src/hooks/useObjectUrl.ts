import { useEffect, useState } from 'react';

/** Tạo URL xem trước cho một File và tự thu hồi khi File đổi hoặc component gỡ. */
export function useObjectUrl(file: unknown) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!(file instanceof File)) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  return url;
}
