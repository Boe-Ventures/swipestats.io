import { RESEARCH_PROVIDERS } from "../record-id";
import { z } from "zod";
import type { ReviewHints } from "./hints";

export const textProfileSchema = z.object({
  profileId: z.string().min(1),
  provider: z.enum(RESEARCH_PROVIDERS),
  conversations: z.array(
    z.object({
      id: z.string().min(1),
      messages: z.array(
        z.object({
          id: z.string().min(1),
          content: z.string(),
          order: z.number().int(),
          sentDate: z.string(),
          messageType: z.string(),
        }),
      ),
    }),
  ),
});
export type TextProfile = z.infer<typeof textProfileSchema>;
export type Conversation = TextProfile["conversations"][number];
export const COMPACT_JEV_SCREEN_CHAR_THRESHOLD = 60_000;
export const RESEARCH_CONVERSATION_CHAR_LIMIT = 120_000;

export function modelInput(conversations: Conversation[], hints?: ReviewHints) {
  return conversations.map((conversation) => ({
    id: conversation.id,
    messages: conversation.messages.map(({ id, content, messageType }) => ({
      id,
      content,
      messageType,
      ...(hints?.has(id) ? { reviewHint: hints.get(id) } : {}),
    })),
  }));
}
