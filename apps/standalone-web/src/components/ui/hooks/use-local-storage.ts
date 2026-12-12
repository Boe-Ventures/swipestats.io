// useLocalStorage.ts
// Minimal, Next.js-safe localStorage hook with:
// - SSR/hydration safety (read in effect)
// - cross-tab ('storage') + same-tab (CustomEvent) sync
// - optional namespacing (defaults to "")
// - simple JSON storage (no migrations/versions)
// - zod schema validates what is read back (storage is untrusted input)

"use client";

import * as React from "react";
import type { z } from "zod";

export type UseStorageOptions<T> = {
  /** Key without namespace; final key is `${namespace}${key}` */
  key: string;
  /** Value used if nothing in storage or storage unavailable */
  defaultValue?: T;
  /** Sync across tabs & same tab (multiple hooks) - default: true */
  sync?: boolean;
  /** Optional namespace prefix; default "" */
  namespace?: string;
  /**
   * Validates stored JSON; a value that fails is treated as missing. Pass a
   * module-level constant: it is an effect dependency.
   */
  schema: z.ZodType<T>;
};

/** A new value, or an updater from the previous one (stored values are JSON, never functions). */
type SetStateArg<Prev, T> = T | ((prev: Prev) => T);

type UseStorageReturn<Value, T> = [
  Value, // value
  (next: SetStateArg<Value, T>) => void, // set
  () => void, // remove
];

declare global {
  interface WindowEventMap {
    "ls-sync": CustomEvent<{ key: string }>;
  }
}

// ---------- internals ----------

const DEFAULT_NAMESPACE = "";
const LOCAL_EVENT = "ls-sync"; // same-tab sync event name (typed in WindowEventMap)

function isStorageAvailable(): boolean {
  try {
    if (typeof window === "undefined") return false;
    const k = "__ls_test__";
    window.localStorage.setItem(k, "1");
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

function buildKey(key: string, ns?: string) {
  return `${ns ?? DEFAULT_NAMESPACE}${key}`;
}

function getItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function setItem(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* ignore (quota/private mode/etc.) */
  }
}

function removeItem(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function parseStored<T>(
  raw: string | null,
  schema: z.ZodType<T>,
): T | undefined {
  if (raw == null) return undefined;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return undefined;
  }
  const result = schema.safeParse(json);
  return result.success ? result.data : undefined;
}

function isUpdater<Prev, T>(
  next: SetStateArg<Prev, T>,
): next is (prev: Prev) => T {
  return typeof next === "function";
}

// ---------- hook ----------

export function useLocalStorage<T>(
  opts: UseStorageOptions<T> & { defaultValue: T },
): UseStorageReturn<T, T>;
export function useLocalStorage<T>(
  opts: UseStorageOptions<T>,
): UseStorageReturn<T | undefined, T>;
export function useLocalStorage<T>({
  key,
  defaultValue,
  sync = true,
  namespace,
  schema,
}: UseStorageOptions<T>): UseStorageReturn<T | undefined, T> {
  const storageKey = React.useMemo(
    () => buildKey(key, namespace),
    [key, namespace],
  );
  const storageAvailable = React.useMemo(() => isStorageAvailable(), []);
  // Only `undefined` without a defaultValue; the overloads expose `T` otherwise.
  const [value, setValue] = React.useState<T | undefined>(defaultValue);

  const setFrom = React.useCallback(
    (next: T | undefined) => {
      const resolved = next ?? defaultValue;
      setValue((prev) => (Object.is(prev, resolved) ? prev : resolved));
    },
    [defaultValue],
  );

  const read = React.useCallback((): T | undefined => {
    if (!storageAvailable) return defaultValue;
    const parsed = parseStored(getItem(storageKey), schema);
    return parsed === undefined ? defaultValue : parsed;
  }, [storageAvailable, storageKey, defaultValue, schema]);

  // Read after mount (SSR-safe) and whenever key/namespace changes
  React.useEffect(() => {
    setFrom(read());
  }, [read, setFrom]);

  // Sync: cross-tab via 'storage' + same-tab via custom event
  React.useEffect(() => {
    if (!sync) return;

    const onStorage = (e: StorageEvent) => {
      if (e.storageArea !== window.localStorage) return;
      if (e.key !== storageKey) return;
      setFrom(parseStored(e.newValue, schema));
    };

    const onLocal = (e: WindowEventMap[typeof LOCAL_EVENT]) => {
      if (e.detail.key !== storageKey) return;
      setFrom(read());
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener(LOCAL_EVENT, onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(LOCAL_EVENT, onLocal);
    };
  }, [sync, storageKey, setFrom, read, schema]);

  const write = React.useCallback(
    (next: SetStateArg<T | undefined, T>) => {
      setValue((current) => {
        const resolved = isUpdater(next) ? next(current) : next;

        if (storageAvailable) {
          setItem(storageKey, JSON.stringify(resolved));
          // same-tab sync: tell other hook instances for the same key
          queueMicrotask(() => {
            window.dispatchEvent(
              new CustomEvent(LOCAL_EVENT, { detail: { key: storageKey } }),
            );
          });
        }

        return resolved;
      });
    },
    [storageAvailable, storageKey],
  );

  const remove = React.useCallback(() => {
    if (storageAvailable) {
      removeItem(storageKey);
      queueMicrotask(() => {
        window.dispatchEvent(
          new CustomEvent(LOCAL_EVENT, { detail: { key: storageKey } }),
        );
      });
    }
    setFrom(undefined);
  }, [storageAvailable, storageKey, setFrom]);

  return [value, write, remove];
}

// ---------- utilities ----------

/** Read a value outside of React (e.g., event handler). Returns default if unavailable/missing. */
export function readLocalStorage<T>(
  key: string,
  opts: { defaultValue?: T; namespace?: string; schema: z.ZodType<T> },
): T | undefined {
  if (!isStorageAvailable()) return opts.defaultValue;
  const storageKey = buildKey(key, opts.namespace);
  const parsed = parseStored(getItem(storageKey), opts.schema);
  return parsed === undefined ? opts.defaultValue : parsed;
}

/** Build a namespaced key if you need it elsewhere */
export const storageKey = (key: string, namespace = DEFAULT_NAMESPACE) =>
  buildKey(key, namespace);
