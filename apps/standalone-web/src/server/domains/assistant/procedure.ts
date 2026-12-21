import { and, eq } from "drizzle-orm";
import { publicProcedure } from "../procedure";
import { DomainError } from "../error";
import { assistantThreadTable, userTable } from "@/server/db/schema";
import { canAccessFeature } from "@/server/services/gating.service";
import { ASSISTANT_LEASE_MS } from "@/lib/assistant";

export const assistantAccountProcedure = publicProcedure.use(
  async ({ context, next }) => {
    if (!context.session?.user) throw new DomainError({ code: "UNAUTHORIZED" });
    const user = await context.db.query.userTable.findFirst({
      where: eq(userTable.id, context.session.user.id),
    });
    if (!user) throw new DomainError({ code: "UNAUTHORIZED" });
    if (user.isAnonymous)
      throw new DomainError({
        code: "FORBIDDEN",
        message: "Create a free account to try Ask SwipeStats.",
      });
    return next({
      context: {
        session: { ...context.session, user: context.session.user },
        user,
      },
    });
  },
);

// The public oRPC context never accepts this capability from headers or input.
// Only /api/assistant creates it after reserving the single free turn.
export const assistantToolProcedure = assistantAccountProcedure.use(
  async ({ context, next }) => {
    if (canAccessFeature(context.user, "aiRoast"))
      return next({ context: { assistantTrialAuthorized: false } });
    const turnId = context.assistantTrialTurnId;
    if (turnId) {
      const thread = await context.db.query.assistantThreadTable.findFirst({
        where: and(
          eq(assistantThreadTable.userId, context.user.id),
          eq(assistantThreadTable.activeTurnId, turnId),
        ),
        columns: { activeAt: true },
      });
      if (
        thread?.activeAt &&
        context.user.assistantFreeReplyUsedAt?.getTime() ===
          thread.activeAt.getTime() &&
        Date.now() - thread.activeAt.getTime() < ASSISTANT_LEASE_MS
      )
        return next({ context: { assistantTrialAuthorized: true } });
    }
    throw new DomainError({
      code: "FORBIDDEN",
      message:
        "Continue with Plus or Elite to keep exploring your data with AI.",
    });
  },
);
