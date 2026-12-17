import { describe, test } from "bun:test";
import assert from "node:assert/strict";
import { call } from "@orpc/server";
import type { DomainContext } from "../context";
import { realConversationsRouter } from "./router";

// The estimate reads the owner's message text and sends it to the model, so a
// signed-out visitor or another user must be refused by the ownership check,
// before the service touches any message.
function context(viewerId: string | null): DomainContext {
  const owned = { findFirst: async () => ({ userId: "fixture-owner" }) };
  return {
    headers: new Headers(),
    analyticsConsent: null,
    session: viewerId
      ? { user: { id: viewerId }, session: { id: "fixture-session" } }
      : null,
    db: { query: { tinderProfileTable: owned, hingeProfileTable: owned } },
  } as unknown as DomainContext;
}

describe("real conversation estimates", () => {
  test("only the profile owner can start or read an estimate", async () => {
    for (const provider of ["TINDER", "HINGE"] as const) {
      const input = { provider, profileId: `fixture-${provider}` };
      for (const procedure of [
        realConversationsRouter.request,
        realConversationsRouter.status,
      ]) {
        await assert.rejects(
          call(procedure, input, { context: context(null) }),
          { code: "UNAUTHORIZED" },
        );
        await assert.rejects(
          call(procedure, input, { context: context("someone-else") }),
          {
            code: "FORBIDDEN",
            message: "You don't have access to this profile",
          },
        );
      }
    }
  });
});
