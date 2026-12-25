import { ORPCError } from "@orpc/client";

/** The message to show when this month's AI is used up, else the fallback. */
export function aiErrorMessage(error: unknown, fallback: string) {
  return error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS"
    ? error.message
    : fallback;
}
