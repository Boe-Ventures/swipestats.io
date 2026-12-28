import sharp from "sharp";
import { z } from "zod";

const JEV_MODEL = "jev-1.16.0";
/** Low on purpose: a wrong flag costs one Claude call, a miss shows a face. */
const FLAG_AT = 0.2;
/** Inside Jev's limits of 280 to 1568 pixels a side, whatever the photo. */
const SIDE = 1536;

const responseSchema = z.object({
  answers: z.object({
    identifiable: z.object({ noul: z.number().min(0).max(1) }),
  }),
});

/** Asks Jev whether a face-blurred photo still needs a closer look. */
export async function photoNeedsReview(photo: Buffer, apiKey: string) {
  const jpeg = await sharp(photo)
    .resize(SIDE, SIDE, { fit: "contain", background: "black" })
    .jpeg({ quality: 88 })
    .toBuffer();
  const asset = crypto.randomUUID();
  const response = await fetch("https://api.typesafe.ai/v1/systemone", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      // Every request with an image needs this opt-in.
      "TypeSafe-Danger-Zone-Images": "true",
    },
    body: JSON.stringify({
      model: JEV_MODEL,
      state: { photo: asset },
      assets: {
        [asset]: {
          type: "image",
          format: "jpg",
          data_base64: jpeg.toString("base64"),
        },
      },
      questions: {
        identifiable: {
          type: "noul",
          instructions:
            "Faces in `photo` should be blurred beyond recognition. Is any face still recognizable, or can you read a name, social handle, email address, phone number, license plate, QR code, barcode or personal document? Ordinary scenery, clothing and tattoos do not count. If unsure, answer yes.",
        },
      },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Jev photo screen failed with HTTP ${response.status}.`);
  }
  const { answers } = responseSchema.parse(await response.json());
  return answers.identifiable.noul >= FLAG_AT;
}
