import { z } from "zod";
import { SPONSOR_PLACEMENTS } from "./sponsorship";
import type { SponsorPlacement } from "./sponsorship";

export const INQUIRY_KINDS = [
  "GENERAL",
  "SPONSORSHIP",
  "PLATFORM_REQUEST",
] as const;

export type InquiryKind = (typeof INQUIRY_KINDS)[number];

export interface InquiryData {
  message: string;
  company?: string;
  website?: string;
  budget?: string;
  sourcePath: string;
  placement?: SponsorPlacement;
  /** PLATFORM_REQUEST: the dating app someone wants imports for. */
  platform?: string;
}

export const inquiryFields = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters.").max(120),
  email: z.email("Enter a valid email address."),
  company: z.string().trim().max(180).optional(),
  website: z.url("Enter a full website URL.").optional(),
  message: z.string().trim().min(10, "Enter at least 10 characters.").max(3000),
  budget: z.string().trim().max(80).optional(),
});

export const inquiryInput = inquiryFields.extend({
  kind: z.enum(INQUIRY_KINDS),
  sourcePath: z.string().trim().min(1).max(500),
  placement: z.enum(SPONSOR_PLACEMENTS).optional(),
});

/** Apps people ask for most, offered as one-tap choices. */
export const REQUESTABLE_PLATFORMS = [
  "Bumble",
  "Feeld",
  "Known",
  "OkCupid",
  "Happn",
  "Badoo",
] as const;

/** "Which app should SwipeStats import next?" Email is optional. */
export const platformRequestInput = z.object({
  platform: z.string().trim().min(2, "Name the app.").max(60),
  email: z.email("Enter a valid email address.").optional(),
  sourcePath: z.string().trim().min(1).max(500),
});
