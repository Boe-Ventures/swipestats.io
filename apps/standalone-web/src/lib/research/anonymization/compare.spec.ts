import { expect, test } from "bun:test";
import { compareRedaction, removedText } from "./compare";
import { withUsernameHints } from "./upload";

// A comparison that misses a leak would approve a worse redactor.
test("comparison reports leaks, extra edits and rewritten text", () => {
  const source = "my insta is sample_user and snap other_user ok";
  const accepted =
    "my insta is [INSTAGRAM_HANDLE] and snap [SNAPCHAT_HANDLE] ok";
  expect(removedText(source, accepted)).toEqual(["sample_user", "other_user"]);
  expect(compareRedaction(source, accepted, accepted).missed).toBe(false);
  expect(compareRedaction(source, accepted, source).missed).toBe(true);
  expect(
    compareRedaction(
      source,
      accepted,
      "my insta is [SOCIAL_HANDLE] and snap other_user ok",
    ),
  ).toMatchObject({ missed: true, rewritten: false });
  expect(compareRedaction(source, source, accepted).extra).toBe(true);
  expect(
    compareRedaction(source, accepted, "insta [SOCIAL_HANDLE]").rewritten,
  ).toBe(true);
});

// The first comparison leaked exactly this: a username sent alone, once.
test("a username sent on its own must be decided, ordinary words need not", () => {
  const message = (id: string, content: string) => ({
    id,
    content,
    order: 0,
    sentDate: "2026-12-01",
    messageType: "TEXT",
  });
  const hints = withUsernameHints(
    [
      {
        id: "chat",
        messages: [
          message("handle", "sample_films"),
          message("word", "hello"),
          message("shared", "@sample_one"),
        ],
      },
    ],
    new Map([["shared", "Existing clue"]]),
  );
  expect([...hints.keys()].sort()).toEqual(["handle", "shared"]);
  expect(hints.get("shared")).toBe("Existing clue");
});
