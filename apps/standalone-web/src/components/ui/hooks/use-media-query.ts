import * as React from "react";

/**
 * SSR/hydration-safe media query hook.
 *
 * Returns a stable `false` during server rendering and the initial client
 * (hydration) render, then re-renders with the real match value once the
 * component is mounted. Consumers therefore see a deterministic value on the
 * first paint instead of a `useState(false)` → `useEffect` flip, which used to
 * make responsive layouts (e.g. the Dialog picking its mobile Drawer branch)
 * render a transient branch before the query resolved.
 */
export function useMediaQuery(query: string) {
  const subscribe = React.useCallback(
    (onStoreChange: () => void) => {
      if (typeof window === "undefined") {
        return () => {
          // no-op
        };
      }

      const result = window.matchMedia(query);
      result.addEventListener("change", onStoreChange);
      return () => result.removeEventListener("change", onStoreChange);
    },
    [query],
  );

  const getSnapshot = React.useCallback(() => {
    if (typeof window === "undefined") {
      return false;
    }

    return window.matchMedia(query).matches;
  }, [query]);

  const getServerSnapshot = () => false;

  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
