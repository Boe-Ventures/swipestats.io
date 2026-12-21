import type { RouterOutputs } from "@/domain/react";

type ContentItem =
  RouterOutputs["profileCompare"]["get"]["columns"][number]["content"][number];

/**
 * The part of a comparison column that the stack and flow views read. Authed
 * columns, public share columns and the share-builder preview all fit it.
 */
export type ViewColumn = {
  bio: string | null;
  content: (Pick<
    ContentItem,
    "id" | "type" | "caption" | "crop" | "prompt" | "answer"
  > & {
    attachment: Pick<NonNullable<ContentItem["attachment"]>, "url"> | null;
  })[];
};
