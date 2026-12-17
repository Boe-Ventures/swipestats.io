import { createHash } from "node:crypto";
import { call } from "@orpc/server";
import { z } from "zod";
import { eventTypeEnum, type Event } from "@/server/db/schema";
import { eventRouter } from "../event/router";
import { assistantToolProcedure } from "./procedure";

// Keep tool inputs JSON-stable so saved conversations can be validated again.
const date = z.iso.date();
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
const present = (event: Event) => ({
  id: event.id,
  name: event.name,
  type: event.type,
  startDate: event.startDate.toISOString().slice(0, 10),
  endDate: event.endDate?.toISOString().slice(0, 10) ?? null,
});

export const assistantEventProcedures = {
  events: assistantToolProcedure
    .input(z.object({}).strict())
    .handler(async ({ context }) => {
      const events = await call(eventRouter.list, undefined, { context });
      return {
        events: events.map(present),
        scope:
          "Private account timeline, shared across your Tinder and Hinge charts. Events outside a chart's selected dates appear when that date range is shown.",
      };
    }),
  addEvent: assistantToolProcedure
    .input(
      z
        .object({
          name: z.string().trim().min(1).max(255),
          type: z.enum(eventTypeEnum.enumValues),
          startDate: date,
          endDate: date.optional(),
        })
        .strict(),
    )
    .handler(async ({ context, input }) => {
      // Regenerating a reply must not duplicate an already-completed write.
      const idempotencyKey = createHash("sha256")
        .update(
          JSON.stringify({ ...input, name: input.name.toLocaleLowerCase() }),
        )
        .digest("hex");
      const event = await call(
        eventRouter.create,
        {
          ...input,
          startDate: toDate(input.startDate),
          endDate: input.endDate ? toDate(input.endDate) : undefined,
          idempotencyKey,
        },
        { context },
      );
      return { event: present(event), action: "saved" as const };
    }),
  updateEvent: assistantToolProcedure
    .input(
      z
        .object({
          id: z.string().min(1).max(128),
          name: z.string().trim().min(1).max(255).optional(),
          type: z.enum(eventTypeEnum.enumValues).optional(),
          startDate: date.optional(),
          endDate: date.nullable().optional(),
        })
        .strict()
        .refine(
          (input) => Object.keys(input).some((key) => key !== "id"),
          "Provide at least one change.",
        ),
    )
    .handler(async ({ context, input }) => {
      const event = await call(
        eventRouter.update,
        {
          ...input,
          startDate: input.startDate ? toDate(input.startDate) : undefined,
          endDate:
            input.endDate == null ? input.endDate : toDate(input.endDate),
        },
        { context },
      );
      return { event: present(event), action: "updated" as const };
    }),
};
