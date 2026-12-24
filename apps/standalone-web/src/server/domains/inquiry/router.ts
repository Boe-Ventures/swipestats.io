import { inquiryInput } from "@/lib/inquiries";
import { insertedRow } from "@/server/db/returning";
import { inquiryTable } from "@/server/db/schema";

import { publicProcedure } from "../procedure";

export const inquiryRouter = {
  submit: publicProcedure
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
};
