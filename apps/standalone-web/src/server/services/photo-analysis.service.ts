import { z } from "zod";

import { PHOTO_TAGS } from "@/lib/photo-analysis";
import { AI_MODELS } from "@/lib/ai/models";
import {
  generateStructured,
  type OnAiUsage,
} from "@/lib/ai/generate-structured";

/**
 * Vision-based analysis of a SINGLE gallery photo: a friendly name, a factual
 * description, and category tags. Each photo is analyzed in isolation (callers
 * fan these out in parallel), which keeps regeneration cheap and lets the user
 * steer a single photo's re-read the same way the roast dialog's "look again"
 * does.
 *
 * Uses Sonnet (Haiku mis-tags too often) and the `generateText` + `Output.object`
 * structured-output pattern, matching `profile-roast.service.ts`.
 */

export const PHOTO_ANALYSIS_MODEL = AI_MODELS.sonnet;

// No min/max on the tags array on purpose: range constraints make the model's
// structured output unreliable, and "every tag that applies" already implies a
// sensible count (an empty list is valid when nothing fits).
const photoAnalysisSchema = z.object({
  name: z
    .string()
    .describe(
      "A short, friendly 2-5 word name for the photo, e.g. 'Sunset beach selfie', 'Gym mirror pic', 'Hiking with the dog'",
    ),
  description: z
    .string()
    .describe(
      "ONE factual sentence describing what's actually visible - setting, subject, pose, activity, lighting. Neutral, not a judgement.",
    ),
  tags: z
    .array(z.enum(PHOTO_TAGS))
    .describe(
      "Every tag from the fixed set that clearly applies to this photo. Only include a tag if it is genuinely visible; an empty list is fine when none fit.",
    ),
  // Required here so the model always produces it - but optional on the
  // persisted `PhotoAnalysis` type, since older stored analyses predate it.
  // Research-only: never shown in the UI (see PHOTO_ANALYSIS_VERSION).
  score: z
    .number()
    .int()
    .min(1)
    .max(10)
    .describe(
      "How strong this is AS A DATING-APP PHOTO, integer 1-10. Anchors: 2 = clearly weak (blurry, unflattering, awkward crop), 5 = a typical median dating-app photo, 7 = clearly strong (sharp, flattering light, engaging subject), 9-10 = exceptional, scroll-stopping. Use the full range - do not cluster around 6-7.",
    ),
});

export type PhotoAnalysisResult = z.infer<typeof photoAnalysisSchema>;

export interface AnalyzePhotoInput {
  onUsage: OnAiUsage;
  /** Publicly fetchable blob URL passed to the vision model. */
  url: string;
  /**
   * Optional correction, e.g. "that's a kayak, not a car" or "this is my
   * brother, not me". Authoritative - trusted over the model's first read.
   */
  steer?: string;
}

export async function analyzePhoto(
  input: AnalyzePhotoInput,
): Promise<PhotoAnalysisResult> {
  const { url, steer } = input;

  const tagList = PHOTO_TAGS.join(", ");
  const instructions = `You are tagging a single photo from someone's dating-app photo library so they can organise their gallery and plan which shots to use.

Look ONLY at what is genuinely visible - never invent props, people, or details that aren't there.

Return:
- "name": a short, friendly 2-5 word name for the photo (e.g. "Sunset beach selfie", "Gym mirror pic").
- "description": ONE factual sentence describing what's visible (setting, subject, pose, activity, lighting). Neutral.
- "tags": every tag from this fixed set that clearly applies - ${tagList}. A few are easy to confuse, so judge them precisely:
  • "selfie" = arm's-length self-portrait; "mirror-selfie" = shot into a mirror (often phone visible).
  • "duo" = exactly one other person alongside the subject; "group" = three or more people total (the subject plus two or more others). Never use both on one photo.
  • "thirst-trap" = deliberately revealing / shirtless / gym-body / posed for sex appeal.
  • "activity" = actively doing a sport or active hobby; "gym" = in a gym specifically.
  • "fish" = holding a fish or an angling catch.
  • "crossed-arms" = the subject is posing with their arms folded/crossed across their chest.
  • "hat" = wearing a cap or hat, especially when it shades or hides the face.
  • "filter" = an obvious Snapchat/Instagram/beauty filter is applied (face-warping, dog ears, heavy smoothing).
  • "alcohol" = visible drinking, alcoholic drinks in hand, or a clear bar/club/party setting.
  • "blurred" = the photo is noticeably blurry, low-resolution, or out of focus.
  • "sunset" = a sunset/sunrise sky is a clear feature.
Only include tags you can actually see. It's fine to return one tag, several, or none.
- "score": rate the photo 1-10 as a dating-app photo. 2 = clearly weak (blurry, unflattering, awkward crop), 5 = a typical median dating-app photo, 7 = clearly strong (sharp, flattering light, engaging subject), 9-10 = exceptional and scroll-stopping. This is internal research data the user never sees - be honest, not kind, and use the full range instead of clustering around 6-7.${
    steer?.trim()
      ? `\n\nExtra direction from the user (authoritative - trust it over your first read): ${steer.trim()}`
      : ""
  }`;

  return generateStructured({
    normalizeCopy: true,
    schema: photoAnalysisSchema,
    name: "PhotoAnalysis",
    description:
      "A factual name, description, and category tags for a single dating-profile photo.",
    model: PHOTO_ANALYSIS_MODEL,
    // Tagging should be fairly stable, so run cooler than the roast (0.9).
    temperature: 0.3,
    onUsage: input.onUsage,
    logTag: "[photo-analyze]",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: instructions },
          { type: "image" as const, image: new URL(url) },
        ],
      },
    ],
  });
}
