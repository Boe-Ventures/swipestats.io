"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { toast } from "@/components/ui/toast";

/** Copies a whole ID on click. Shows only its start, or nothing but the icon. */
export function CopyId({
  id,
  iconOnly = false,
}: {
  id: string;
  iconOnly?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      title={id}
      aria-label={`Copy ID ${id}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(id);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error("Couldn't copy the ID");
        }
      }}
      className="bg-muted hover:text-foreground text-muted-foreground inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-2 py-1 font-mono text-xs"
    >
      {!iconOnly && `${id.slice(0, 12)}...`}
      <Icon className="size-3" />
    </button>
  );
}
