import { DomainError } from "@/server/domains/error";
import { z } from "zod";

import { eq, desc, and } from "drizzle-orm";
import { eventTable, eventTypeEnum } from "@/server/db/schema";
import { protectedProcedure } from "../procedure";

import { createId } from "@/server/db/utils";
import { trackServerEvent } from "@/server/services/analytics.service";

export const eventRouter = {
  // Life events and locations are private to the authenticated owner.
  list: protectedProcedure.handler(async ({ context: ctx }) => {
    const events = await ctx.db.query.eventTable.findMany({
      where: eq(eventTable.userId, ctx.session.user.id),
      orderBy: [desc(eventTable.startDate)],
      with: {
        location: true,
      },
    });

    return events;
  }),

  // Create new event
  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(255),
        type: z.enum(eventTypeEnum.enumValues),
        startDate: z.date(),
        endDate: z.date().optional(),
        locationId: z.string().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      // Validate that endDate is after startDate if provided
      if (input.endDate && input.endDate < input.startDate) {
        throw new DomainError({
          code: "BAD_REQUEST",
          message: "End date must be after start date",
        });
      }

      const [newEvent] = await ctx.db
        .insert(eventTable)
        .values({
          id: createId("evt"),
          name: input.name,
          type: input.type,
          startDate: input.startDate,
          endDate: input.endDate ?? null,
          locationId: input.locationId ?? null,
          userId: ctx.session.user.id,
        })
        .returning();

      if (!newEvent) {
        throw new DomainError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create event",
        });
      }

      // Track analytics event
      trackServerEvent(
        ctx.session.user.id,
        "life_event_created",
        {
          eventType: input.type,
          hasEndDate: !!input.endDate,
          hasLocation: !!input.locationId,
        },
        { consent: ctx.analyticsConsent },
      );

      return newEvent;
    }),

  // Update existing event
  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(255).optional(),
        type: z.enum(eventTypeEnum.enumValues).optional(),
        startDate: z.date().optional(),
        endDate: z.date().optional().nullable(),
        locationId: z.string().optional().nullable(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const { id, ...updates } = input;

      // Check if event exists and belongs to user
      const existingEvent = await ctx.db.query.eventTable.findFirst({
        where: and(
          eq(eventTable.id, id),
          eq(eventTable.userId, ctx.session.user.id),
        ),
      });

      if (!existingEvent) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Event not found",
        });
      }

      // Validate dates if both are being updated or one is being updated
      const finalStartDate = updates.startDate ?? existingEvent.startDate;
      const finalEndDate =
        updates.endDate !== undefined ? updates.endDate : existingEvent.endDate;

      if (finalEndDate && finalEndDate < finalStartDate) {
        throw new DomainError({
          code: "BAD_REQUEST",
          message: "End date must be after start date",
        });
      }

      const [updatedEvent] = await ctx.db
        .update(eventTable)
        .set({ ...updates, updatedAt: new Date() })
        .where(
          and(
            eq(eventTable.id, id),
            eq(eventTable.userId, ctx.session.user.id),
          ),
        )
        .returning();

      if (!updatedEvent) {
        throw new DomainError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update event",
        });
      }

      // Track analytics event
      trackServerEvent(
        ctx.session.user.id,
        "life_event_updated",
        {
          eventType: updatedEvent.type,
          previousEventType:
            updates.type && existingEvent.type !== updatedEvent.type
              ? existingEvent.type
              : undefined,
          changedEndDate:
            updates.endDate !== undefined &&
            existingEvent.endDate !== finalEndDate,
          changedLocation: updates.locationId !== undefined,
        },
        { consent: ctx.analyticsConsent },
      );

      return updatedEvent;
    }),

  // Delete event
  delete: protectedProcedure
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      // Check if event exists and belongs to user
      const existingEvent = await ctx.db.query.eventTable.findFirst({
        where: and(
          eq(eventTable.id, input.id),
          eq(eventTable.userId, ctx.session.user.id),
        ),
      });

      if (!existingEvent) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Event not found",
        });
      }

      // Track analytics event before deletion
      trackServerEvent(
        ctx.session.user.id,
        "life_event_deleted",
        {
          eventType: existingEvent.type,
          hadEndDate: !!existingEvent.endDate,
          hadLocation: !!existingEvent.locationId,
        },
        { consent: ctx.analyticsConsent },
      );

      await ctx.db.delete(eventTable).where(eq(eventTable.id, input.id));

      return { success: true, deletedEventId: input.id };
    }),
};
