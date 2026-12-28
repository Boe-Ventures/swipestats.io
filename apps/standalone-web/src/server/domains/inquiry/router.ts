import { inquiryInput, platformRequestInput } from "@/lib/inquiries";
import { isAnonymousEmail } from "@/lib/utils/auth";
import { insertedRow } from "@/server/db/returning";
import { inquiryTable } from "@/server/db/schema";

import { publicFormProcedure } from "../procedure";

export const inquiryRouter = {
  submit: publicFormProcedure("inquiry")
    .input(inquiryInput)
    .handler(async ({ context: ctx, input }) => {
      const inquiry = insertedRow(
        await ctx.db
          .insert(inquiryTable)
          .values({
            kind: input.kind,
            name: input.name,
            contactEmail: input.email.toLowerCase(),
            data: {
              message: input.message,
              company: input.company,
              website: input.website,
              budget: input.kind === "SPONSORSHIP" ? input.budget : undefined,
              sourcePath: input.sourcePath,
              placement:
                input.kind === "SPONSORSHIP" ? input.placement : undefined,
            },
          })
          .returning({ id: inquiryTable.id }),
      );

      return { id: inquiry.id };
    }),

  /** Stored with the other inquiries, so requests land where contact mail does. */
  requestPlatform: publicFormProcedure("platform_request")
    .input(platformRequestInput)
    .handler(async ({ context: ctx, input }) => {
      const user = ctx.session?.user;
      const accountEmail =
        user?.email && !isAnonymousEmail(user.email) ? user.email : undefined;
      const email = input.email ?? accountEmail ?? "";
      const inquiry = insertedRow(
        await ctx.db
          .insert(inquiryTable)
          .values({
            kind: "PLATFORM_REQUEST",
            name: user?.name || "Platform request",
            contactEmail: email.toLowerCase(),
            data: {
              message: `Please support ${input.platform}.`,
              platform: input.platform,
              sourcePath: input.sourcePath,
            },
          })
          .returning({ id: inquiryTable.id }),
      );

      return { id: inquiry.id };
    }),
};
