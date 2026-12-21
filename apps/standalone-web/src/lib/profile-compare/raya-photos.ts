import { z } from "zod";

// A reference to a Raya photo, never an arbitrary remote fetch or a signed link.
export const rayaPhotoUrl = z
  .string()
  .max(512)
  .regex(/^https:\/\/media\.rayatheapp\.com\/large\/[A-Za-z0-9_-]+\.jpe?g$/);
export const rayaPhotoUrls = z.array(rayaPhotoUrl).min(1);
