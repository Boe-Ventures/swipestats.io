import { isErrnoException } from "@/lib/utils/guards";
import { readFile, rename, writeFile } from "node:fs/promises";
import { z } from "zod";

export const cursorSchema = z.object({
  binding: z.string(),
  reviewVersion: z.string().optional(),
  memberIndex: z.number().int().nonnegative(),
  after: z.string(),
  visited: z.number().int().nonnegative(),
  totalLimit: z.number().int().positive().nullable().default(null),
  jevChargedOrReservedUsd: z.number().nonnegative().default(0),
  cap: z.number().positive().max(30).default(30),
  updatedAt: z.string().optional(),
  run: z
    .object({
      resumed: z.number(),
      completed: z.number(),
      alreadyCurrent: z.number(),
      screened: z.number(),
      inlineOversized: z.number(),
      processedProfiles: z.number(),
    })
    .optional(),
});
export type TextCursor = z.infer<typeof cursorSchema>;

export async function loadCursor(
  filename: string,
  binding: string,
): Promise<TextCursor> {
  try {
    const cursor = cursorSchema.parse(
      JSON.parse(await readFile(filename, "utf8")),
    );
    if (cursor.binding !== binding)
      throw new Error("Resume cursor belongs to another cohort or pipeline");
    return cursor;
  } catch (error) {
    if (!isErrnoException(error) || error.code !== "ENOENT") throw error;
    return cursorSchema.parse({
      binding,
      memberIndex: 0,
      after: "",
      visited: 0,
    });
  }
}

export async function commitAndCheckpoint(
  commit: () => Promise<void>,
  filename: string,
  cursor: z.input<typeof cursorSchema>,
) {
  // Never move the cursor past a failed database transaction. If saving this
  // file fails after commit, replaying the page is safe through existing receipts.
  await commit();
  await saveCursor(filename, cursor);
}

export async function saveCursor(
  filename: string,
  cursor: z.input<typeof cursorSchema>,
) {
  await writeFile(
    `${filename}.partial`,
    JSON.stringify({
      ...cursorSchema.parse(cursor),
      updatedAt: new Date().toISOString(),
    }),
    {
      mode: 0o600,
    },
  );
  await rename(`${filename}.partial`, filename);
}
