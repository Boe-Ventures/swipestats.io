"use client";

import { differenceInYears, format } from "date-fns";

import type { TinderConsentState } from "@/lib/interfaces/TinderConsent";
import type { SwipestatsProfilePayload } from "@/lib/interfaces/TinderDataJSON";

import { nf, plural, type TinderUploadSummary } from "../tinder-upload-summary";

import {
  PreviewFigures,
  PreviewLines,
  PreviewProfile,
} from "../../_components/PreviewStep";
import { photosDetail, type PhotoBlur } from "../../_components/photosDetail";

const REMOVED =
  "Name, username, email, phone ID, IP address, GPS location and verification data";

function genderLabel(gender: string) {
  if (gender === "M") return "Man";
  if (gender === "F") return "Woman";
  if (gender === "Other") return "Other";
  return null;
}

/** What the file holds, once it is read. */
export function TinderPreview({
  payload,
  summary,
  consent,
  blur,
  gender,
  hasPhotos,
}: {
  payload: SwipestatsProfilePayload;
  summary: TinderUploadSummary;
  consent: TinderConsentState;
  blur: PhotoBlur;
  /** The answered gender, or the export's own. */
  gender: string | null;
  hasPhotos: boolean;
}) {
  const user = payload.anonymizedTinderJson.User;
  const age = differenceInYears(new Date(), new Date(user.birth_date));
  const who = genderLabel(gender ?? user.gender);
  const profileBits = [
    "Age",
    "gender",
    user.city ? "city" : null,
    user.bio ? "bio" : null,
    "age range",
    user.user_interests?.length ? "interests" : null,
    summary.jobTitle ? "job title" : null,
    user.schools?.length ? "school" : null,
  ].filter(Boolean);

  return (
    <>
      <PreviewProfile
        who={who ? `${who}, ${age}` : `Age ${age}`}
        since={`${user.create_date_inferred ? "Seen since" : "Joined"} ${format(new Date(user.create_date), "MMM d, yyyy")}`}
        jobTitle={summary.jobTitle}
        company={consent.work ? summary.company : null}
      />
      <PreviewFigures
        items={[
          { one: "day", many: "days", value: summary.days },
          { one: "swipe", many: "swipes", value: summary.swipes },
          { one: "match", many: "matches", value: summary.matches },
          {
            one: "message",
            many: "messages",
            value: summary.messagesSent + summary.matchMessages,
          },
        ]}
      />
      <PreviewLines
        lines={[
          {
            title: plural(summary.conversations, "conversation"),
            detail:
              summary.matchMessages > 0
                ? `${plural(summary.messagesSent, "message")} from you, ${nf.format(summary.matchMessages)} from matches`
                : `${plural(summary.messagesSent, "message")} from you`,
          },
          { title: "Profile", detail: profileBits.join(", ") },
          hasPhotos && {
            title: "Photos",
            detail: photosDetail(blur, consent, { canShare: true }),
          },
          { title: "Removed", detail: REMOVED },
        ]}
      />
    </>
  );
}
