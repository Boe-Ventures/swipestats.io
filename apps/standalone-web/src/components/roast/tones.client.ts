/**
 * The client-facing roast "tone dial" (label / emoji / blurb), shared by the
 * profile-compare roast dialog and the marketing stats-roast dialog so the two
 * can't drift (the `helpful` blurb already had - "Constructive," vs "Honest,").
 *
 * Distinct from the SERVER tone personas in `roast-tone.ts` (`TONE_PERSONA`),
 * which are the prompt-injection voice strings. The tone KEYS match the server
 * enum (`ROAST_TONES`: helpful / mild / spicy), and `Tone` is derived from it.
 * `roast-tone.ts` has no imports, so the type-only import is client-safe.
 */
import type { RoastTone } from "@/server/services/roast-tone";

export type Tone = RoastTone;

export const TONES = [
  {
    key: "helpful",
    label: "Helpful",
    emoji: "💡",
    blurb: "Constructive, encouraging notes.",
  },
  {
    key: "mild",
    label: "Mild",
    emoji: "😏",
    blurb: "Playful jabs, mostly friendly.",
  },
  {
    key: "spicy",
    label: "Spicy",
    emoji: "🌶️",
    blurb: "No mercy. Bring tissues.",
  },
] as const satisfies readonly {
  key: Tone;
  label: string;
  emoji: string;
  blurb: string;
}[];
