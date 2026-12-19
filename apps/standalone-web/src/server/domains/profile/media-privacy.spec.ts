import { describe, expect, test } from "bun:test";
import { call } from "@orpc/server";
import type { DomainContext } from "../context";
import { profileRouter } from "./router";

const media = [
  {
    id: "photo-approved",
    type: "photo",
    url: "https://cdn.example.test/original-1.jpg",
    prompt: null,
    caption: null,
    swipeRankAnonymizedUrl: "https://blob.example.test/blurred-1.jpg",
    swipeRankImageReviewStatus: "APPROVED",
  },
  {
    id: "photo-in-review",
    type: "photo",
    url: "https://cdn.example.test/original-2.jpg",
    prompt: null,
    caption: null,
    swipeRankAnonymizedUrl: "https://blob.example.test/blurred-2.jpg",
    swipeRankImageReviewStatus: "NEEDS_REVIEW",
  },
];

function context(sessionUserId: string | null): DomainContext {
  return {
    headers: new Headers(),
    analyticsConsent: null,
    session: sessionUserId
      ? { user: { id: sessionUserId }, session: { id: "fixture-session" } }
      : null,
    db: {
      query: {
        tinderProfileTable: {
          findFirst: async () => ({ userId: "fixture-owner" }),
        },
        mediaTable: { findMany: async () => media },
      },
    },
  } as unknown as DomainContext;
}

describe("profile.getMedia photo privacy", () => {
  test("visitors get only approved face-blurred copies, never originals", async () => {
    for (const viewer of [null, "fixture-visitor"]) {
      const result = await call(
        profileRouter.getMedia,
        { tinderId: "fixture-profile" },
        { context: context(viewer) },
      );
      expect(
        result.map(({ id, url, blurredUrl }) => ({ id, url, blurredUrl })),
      ).toEqual([
        {
          id: "photo-approved",
          url: null,
          blurredUrl: "https://blob.example.test/blurred-1.jpg",
        },
      ]);
      expect(JSON.stringify(result)).not.toContain("original-");
      expect(JSON.stringify(result)).not.toContain("blurred-2");
    }
  });

  test("the owner also gets the originals", async () => {
    const result = await call(
      profileRouter.getMedia,
      { tinderId: "fixture-profile" },
      { context: context("fixture-owner") },
    );
    expect(result.map((m) => m.url)).toEqual([
      "https://cdn.example.test/original-1.jpg",
      "https://cdn.example.test/original-2.jpg",
    ]);
  });
});
