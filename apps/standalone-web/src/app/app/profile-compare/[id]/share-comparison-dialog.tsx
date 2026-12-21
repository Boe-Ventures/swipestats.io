"use client";

import Image from "next/image";
import { Check, Copy, Flame, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SimpleDialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { RouterOutputs } from "@/domain/react";
import { cropStyle } from "@/lib/photo-crop";

type Comparison = RouterOutputs["profileCompare"]["get"];

const FRIENDS_CAN = [
  {
    title: "Comment on photos and bios",
    body: "Comments arrive in Feedback, next to the photo they are about.",
  },
  {
    title: "Build their own version",
    body: "They pick and order up to 6 of your photos and send it back.",
  },
];

/**
 * One link for everything friends can do: the public page has comments and
 * leads to the builder, so there is no second link to hand out.
 */
export function ShareComparisonDialog({
  comparison,
  open,
  onOpenChange,
  busy,
  onPublicChange,
}: {
  comparison: Comparison;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  onPublicChange: (isPublic: boolean) => void;
}) {
  const shared = comparison.isPublic && Boolean(comparison.shareKey);
  const url =
    shared && typeof window !== "undefined"
      ? `${window.location.origin}/share/profile-compare/${comparison.shareKey}`
      : "";
  const profiles = comparison.columns.filter((c) => c.content.length > 0);
  const covers = profiles.slice(0, 6).map((column) => {
    const first = column.content.find((c) => c.attachment?.url);
    return { id: column.id, url: first?.attachment?.url, crop: first?.crop };
  });
  const count = `${profiles.length} ${profiles.length === 1 ? "profile" : "profiles"}`;

  const copy = () => {
    void navigator.clipboard.writeText(url);
    toast.success("Link copied");
  };

  return (
    <SimpleDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Share ${comparison.name || "this comparison"}`}
      description={`Friends see your ${count} side by side. They don't need an account.`}
    >
      <div className="flex flex-col gap-5">
        {covers.length > 0 ? (
          <div className="flex h-24 gap-1.5">
            {covers.map((cover) => (
              <span
                key={cover.id}
                className="bg-muted relative min-w-0 flex-1 overflow-hidden rounded-lg"
              >
                {cover.url ? (
                  <Image
                    src={cover.url}
                    alt=""
                    fill
                    sizes="90px"
                    className="object-cover object-[center_30%]"
                    style={cropStyle(cover.crop)}
                  />
                ) : null}
              </span>
            ))}
          </div>
        ) : null}

        <div>
          <p className="text-muted-foreground mb-2.5 font-mono text-[10.5px] font-medium tracking-[0.07em] uppercase">
            Friends can
          </p>
          <ul className="flex flex-col gap-2">
            {FRIENDS_CAN.map((item) => (
              <li
                key={item.title}
                className="border-border flex gap-3 rounded-xl border px-4 py-3"
              >
                <span className="bg-primary text-primary-foreground mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-[5px]">
                  <Check className="size-3" strokeWidth={3} />
                </span>
                <span>
                  <span className="text-foreground block text-sm font-semibold">
                    {item.title}
                  </span>
                  <span className="text-muted-foreground mt-0.5 block text-[13px]">
                    {item.body}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {shared ? (
          <div className="flex gap-2">
            <input
              readOnly
              value={url}
              className="border-input bg-background text-foreground min-w-0 flex-1 rounded-md border px-3 font-mono text-[13px]"
              aria-label="Share link"
            />
            <Button onClick={copy}>
              <Copy className="size-4" />
              Copy link
            </Button>
          </div>
        ) : (
          <Button disabled={busy} onClick={() => onPublicChange(true)}>
            <Link2 className="size-4" />
            {busy ? "Creating link…" : "Create link"}
          </Button>
        )}

        <div className="border-border flex items-center justify-between gap-4 border-t pt-4 text-[13px]">
          <span className="text-muted-foreground flex items-center gap-2">
            <Flame className="size-3.5 shrink-0" />
            Roasts stay private until you share one
          </span>
          {shared ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPublicChange(false)}
              className="text-muted-foreground hover:text-foreground shrink-0 underline-offset-4 hover:underline"
            >
              Stop sharing
            </button>
          ) : null}
        </div>
      </div>
    </SimpleDialog>
  );
}
