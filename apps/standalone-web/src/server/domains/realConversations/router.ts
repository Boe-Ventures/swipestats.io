import { eq } from "drizzle-orm";
import { z } from "zod";

import { hingeProfileTable, tinderProfileTable } from "@/server/db/schema";
import { DomainError } from "@/server/domains/error";
import {
  readRealConversationsState,
  realConversationsAvailable,
  requestRealConversationEstimate,
} from "@/server/services/real-conversations/real-conversations.service";
import { protectedProcedure } from "../procedure";
import type { DomainContext } from "../context";

const profileInput = z.object({
  provider: z.enum(["TINDER", "HINGE"]),
  profileId: z.string().min(1),
});

/** Only the profile owner may read or start an estimate of their messages. */
async function assertOwner(
  ctx: { db: DomainContext["db"]; session: { user: { id: string } } },
  input: z.infer<typeof profileInput>,
) {
  const owner =
    input.provider === "TINDER"
      ? await ctx.db.query.tinderProfileTable.findFirst({
          where: eq(tinderProfileTable.tinderId, input.profileId),
          columns: { userId: true },
        })
      : await ctx.db.query.hingeProfileTable.findFirst({
          where: eq(hingeProfileTable.hingeId, input.profileId),
          columns: { userId: true },
        });
  if (!owner) {
    throw new DomainError({ code: "NOT_FOUND", message: "Profile not found" });
  }
  if (owner.userId !== ctx.session.user.id) {
    throw new DomainError({
      code: "FORBIDDEN",
      message: "You don't have access to this profile",
    });
  }
}

/**
 * On-demand "real conversations" estimate. Free for the owner and never run
 * for profiles nobody asked about.
 */
export const realConversationsRouter = {
  status: protectedProcedure
    .input(profileInput)
    .handler(async ({ context: ctx, input }) => {
      await assertOwner(ctx, input);
      return readRealConversationsState(input.provider, input.profileId);
    }),

  request: protectedProcedure
    .input(profileInput)
    .handler(async ({ context: ctx, input }) => {
      await assertOwner(ctx, input);
      if (!realConversationsAvailable()) {
        throw new DomainError({
          code: "PRECONDITION_FAILED",
          message: "Real conversation estimates are not available right now.",
        });
      }
      const state = await requestRealConversationEstimate(
        input.provider,
        input.profileId,
      );
      if (!state) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "This profile has no computed stats yet.",
        });
      }
      return state;
    }),
};
