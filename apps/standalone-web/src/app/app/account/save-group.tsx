"use client";

import {
  createContext,
  use,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { SettingsFooter } from "./settings-ui";

type Entry = { dirty: boolean; pending: boolean; save: () => void };

const SaveGroupContext = createContext<{
  set: (id: string, entry: Entry | null) => void;
} | null>(null);

/**
 * Several forms in one card behind one Save button. Each form keeps its own
 * submit logic; Save runs it only for the forms with unsaved changes.
 */
export function SaveGroup({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const api = useMemo(
    () => ({
      set: (id: string, entry: Entry | null) =>
        setEntries((prev) => {
          const next = { ...prev };
          if (entry) next[id] = entry;
          else delete next[id];
          return next;
        }),
    }),
    [],
  );
  const list = Object.values(entries);
  const dirty = list.filter((entry) => entry.dirty);
  const pending = list.some((entry) => entry.pending);

  return (
    <SaveGroupContext value={api}>
      {children}
      <SettingsFooter
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={pending}
            disabled={dirty.length === 0 || pending}
            onClick={() => dirty.forEach((entry) => entry.save())}
          >
            Save
          </Button>
        }
      />
    </SaveGroupContext>
  );
}

/** Registers a form with the surrounding SaveGroup, if there is one. */
export function useSaveGroupEntry({ dirty, pending, save }: Entry) {
  const group = use(SaveGroupContext);
  const id = useId();
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    group?.set(id, { dirty, pending, save: () => saveRef.current() });
  }, [group, id, dirty, pending]);
  useEffect(() => () => group?.set(id, null), [group, id]);
}
