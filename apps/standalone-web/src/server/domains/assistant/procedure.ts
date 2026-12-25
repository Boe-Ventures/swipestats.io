import { eq } from "drizzle-orm";
import { publicProcedure } from "../procedure";
import { DomainError } from "../error";
import { userTable } from "@/server/db/schema";
import { canAccessFeature } from "@/server/services/gating.service";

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

// The public oRPC context never takes this permission from headers or input.
// Only /api/assistant sets it, after checking that the free reply is unused.
export const assistantToolProcedure = assistantAccountProcedure.use(
  ({ context, next }) => {
    if (context.assistantFreeReply || canAccessFeature(context.user, "aiRoast"))
      return next();
    throw new DomainError({
      code: "FORBIDDEN",
      message:
        "Continue with Plus or Elite to keep exploring your data with AI.",
    });
  },
);
