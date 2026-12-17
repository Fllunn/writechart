import { useCallback, useSyncExternalStore } from "react";

const matches = (query: string) =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(query).matches
    : false;

/** Совпадает ли медиазапрос сейчас; обновляется при его изменении. Без `matchMedia` — `false`. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => matches(query),
    () => false,
  );
}

/** Ширина телефона: области кода и схемы на вкладках. */
export const phoneQuery = "(max-width: 760px)";
export const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
