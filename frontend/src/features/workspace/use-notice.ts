// Одно уведомление внизу страницы: новое заменяет прежнее, 4 с, пауза при наведении и фокусе.
import { useCallback, useEffect, useRef, useState } from "react";

export const noticeDurationMs = 4000;

export interface NoticeAction {
  readonly label: string;
  readonly run: () => void;
}

export interface NoticeOptions {
  /** Ошибка объявляется как `alert`, остальное — как `status`. */
  readonly tone?: "info" | "error";
  readonly action?: NoticeAction;
}

export interface Notice extends NoticeOptions {
  readonly id: number;
  readonly message: string;
}

export type Notify = (message: string, options?: NoticeOptions) => void;

export function useNotice() {
  const [notice, setNotice] = useState<Notice>();
  const [paused, setPaused] = useState(false);
  const counter = useRef(0);

  const notify = useCallback<Notify>((message, options = {}) => {
    counter.current += 1;
    setNotice({ id: counter.current, message, ...options });
  }, []);
  const dismiss = useCallback(() => setNotice(undefined), []);

  useEffect(() => {
    if (!notice || paused) return;
    const timer = setTimeout(() => setNotice(undefined), noticeDurationMs);
    return () => clearTimeout(timer);
  }, [notice, paused]);

  return { notice, notify, dismiss, pause: () => setPaused(true), resume: () => setPaused(false) };
}
