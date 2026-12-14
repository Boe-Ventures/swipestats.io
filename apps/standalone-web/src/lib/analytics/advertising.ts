import { z } from "zod";
import { ACQUISITION_WINDOW_MS } from "./acquisition";
import { CONSENT_VERSION, type ConsentRecord } from "./consent";

const metaId = z
  .string()
  .max(512)
  .regex(/^fb\.\d\.\d{13}\.[A-Za-z0-9_-]+$/);
export const advertisingTouchSchema = z.object({
  fbc: metaId.optional(),
  fbp: metaId.optional(),
  capturedAt: z.iso.datetime(),
});
export type AdvertisingTouch = z.infer<typeof advertisingTouchSchema>;
export type AdvertisingContext = AdvertisingTouch & {
  userAgent: string;
  consent: ConsentRecord;
};

export const consentRecordSchema = z.object({
  version: z.literal(CONSENT_VERSION),
  decidedAt: z.iso.datetime(),
  preferences: z.object({
    essential: z.literal(true),
    functional: z.boolean(),
    analytics: z.boolean(),
    advertising: z.boolean(),
  }),
});

export function readAdvertisingTouch(value: unknown, now = Date.now()) {
  const parsed = advertisingTouchSchema.safeParse(value);
  if (!parsed.success) return null;
  const touch = parsed.data;
  const age = now - Date.parse(touch.capturedAt);
  if (age < 0 || age > ACQUISITION_WINDOW_MS || (!touch.fbc && !touch.fbp))
    return null;
  for (const id of [touch.fbc, touch.fbp]) {
    if (!id) continue;
    const timestamp = Number(id.split(".")[2]);
    if (timestamp > now || now - timestamp > ACQUISITION_WINDOW_MS) return null;
  }
  return touch;
}
