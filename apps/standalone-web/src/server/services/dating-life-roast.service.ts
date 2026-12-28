import { z } from "zod";
import {
  generateStructured,
  type OnAiUsage,
} from "@/lib/ai/generate-structured";
import {
  DEFAULT_PROFILE_ROAST_LENS,
  type ProfileRoastLensKey,
} from "@/lib/ai/profile-roast-lenses";
import { ROAST_MODEL } from "./profile-roast.service";
import { profileRoastLensPrompt } from "./profile-roast-lenses";
import { getProviderMeta } from "./providers";
import { TONE_PERSONA, type RoastTone } from "./roast-tone";

/**
 * One roast across every profile in a comparison: a verdict on the person,
 * which photos carry them, which app has their best version, and where the
 * profiles tell different stories. The per-profile roast lives in
 * `profile-roast.service.ts`; this one never judges a single app on its own.
 */

export interface DatingLifeProfile {
  /** DataProvider enum value, e.g. "HINGE". */
  providerKey: string;
  /** What the user calls this profile, e.g. "Hinge" or "Tinder v2". */
  name: string;
  photoUrls: string[];
  prompts: { prompt: string; answer: string }[];
  bio: string | null;
}

const datingLifeRoastSchema = z.object({
  you: z.object({
    tagline: z
      .string()
      .describe(
        "A verdict badge on the PERSON, 2-5 words, e.g. 'Adventurer, hiding it well'",
      ),
    headline: z
      .string()
      .describe(
        "One shareable line about who they come across as, under 100 chars",
      ),
    verdict: z
      .string()
      .describe(
        "2 sentences MAX (~240 chars): who these profiles say they are, and the gap to who they could be",
      ),
  }),
  strongestPhotos: z
    .array(
      z.object({
        photo: z
          .string()
          .describe("The photo label exactly as given, e.g. 'P7'"),
        why: z.string().describe("Why it works, one short line (<80 chars)"),
      }),
    )
    .describe(
      "The 3-5 strongest photos across ALL profiles, best first. Each label at most once.",
    ),
  bestProfile: z
    .object({
      profile: z
        .number()
        .describe("1-based number of the profile that is their best version"),
      why: z.string().describe("Why, one short line (<100 chars)"),
    })
    .nullable()
    .describe(
      "The profile that shows them best, or null with only one profile",
    ),
  fixFirst: z
    .object({
      profile: z
        .number()
        .describe(
          "1-based number of the profile that most needs work (never the best profile)",
        ),
      why: z
        .string()
        .describe(
          "What is wrong with it, one short line (<100 chars), without naming it",
        ),
    })
    .nullable()
    .describe("The profile to fix first, or null with only one profile"),
  differences: z
    .array(z.string())
    .describe(
      "0-3 places where the profiles tell different stories about them (one short sentence each). Empty when they agree.",
    ),
  fixes: z
    .array(
      z.object({
        title: z.string().describe("A concrete fix, short imperative"),
        detail: z.string().optional().describe("One sentence of detail"),
      }),
    )
    .describe("2-3 fixes that help across every app, most impactful first"),
});

export type DatingLifeRoast = z.infer<typeof datingLifeRoastSchema>;

export async function roastDatingLife(input: {
  onUsage: OnAiUsage;
  profiles: DatingLifeProfile[];
  tone: RoastTone;
  lens?: ProfileRoastLensKey;
}): Promise<{
  roast: DatingLifeRoast;
  labels: { profile: number; photo: number }[];
}> {
  const { profiles, tone, lens = DEFAULT_PROFILE_ROAST_LENS } = input;
  const lensPrompt = profileRoastLensPrompt(lens);

  // Photos are labeled P1..PN across all profiles, one label per distinct
  // photo (profiles often share photos); `labels` maps each to where it
  // first appears.
  const labels: { profile: number; photo: number }[] = [];
  const images: URL[] = [];
  const labelOfUrl = new Map<string, number>();
  const sections = profiles.map((p, pi) => {
    const { name: provider } = getProviderMeta(p.providerKey);
    const photos = p.photoUrls;
    const ownLabels = photos.map((url, i) => {
      let label = labelOfUrl.get(url);
      if (label === undefined) {
        labels.push({ profile: pi, photo: i });
        images.push(new URL(url));
        label = labels.length;
        labelOfUrl.set(url, label);
      }
      return `P${label}`;
    });
    const promptLines = p.prompts.length
      ? p.prompts.map((q) => `- "${q.prompt}": "${q.answer}"`).join("\n")
      : "- (no prompts)";
    return `Profile ${pi + 1}: ${p.name} (${provider})
Photos, in profile order: ${ownLabels.length ? ownLabels.join(", ") : "none"}
Bio: ${p.bio?.trim() ? p.bio : "(none)"}
Prompts:
${promptLines}`;
  });

  const instructions = `You are ${TONE_PERSONA[tone]}

This person has ${profiles.length} dating profile(s). Read them together and roast the PERSON, not the apps: who do these profiles say they are, and what is the one thing holding them back everywhere?
${lensPrompt ? `\n${lensPrompt}\n` : ""}
${sections.join("\n\n")}

All ${images.length} distinct photos are attached in label order (P1 first). A label listed on several profiles is the same photo used in each.

BE CONCISE. Every field is short. Reference what is genuinely visible or written; never invent details. Only use photo labels that exist (P1 to P${images.length}).

The labels (P1, P2, Profile 1, Profile 2) are for the "photo" and "profile" fields ONLY. Never write them in any text the user reads (tagline, headline, verdict, why, differences, fixes): name a profile by its name (e.g. "Hinge"), and describe a photo by what is in it (e.g. "the dog-on-your-back photo"). A "why" never repeats the profile's name.`;

  const roast = await generateStructured({
    normalizeCopy: true,
    schema: datingLifeRoastSchema,
    name: "DatingLifeRoast",
    description:
      "A roast of someone's whole dating presence across several profiles: a verdict on the person, their strongest photos, their best profile, where the profiles disagree, and fixes.",
    model: ROAST_MODEL,
    temperature: 0.9,
    onUsage: input.onUsage,
    logTag: "[roast] dating life roast",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: instructions },
          ...images.map((image) => ({ type: "image" as const, image })),
        ],
      },
    ],
  });

  return { roast, labels };
}
