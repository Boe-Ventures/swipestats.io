"use client";

import { differenceInYears, format } from "date-fns";

import type { SwipestatsRayaProfilePayload } from "@/lib/interfaces/RayaDataJSON";

import {
  PreviewFigures,
  PreviewLines,
  PreviewProfile,
} from "../../_components/PreviewStep";
import { photosDetail, type PhotoBlur } from "../../_components/photosDetail";
import {
  nf,
  plural,
  type RayaConsent,
  type RayaUploadSummary,
} from "../raya-upload-summary";

const REMOVED =
  "Name, email, the text of your messages, contacts, location history, check-ins, Instagram username, website, purchases, events and playlist";

function genderLabel(gender: string) {
  const g = gender.toLowerCase();
  if (g.includes("female") || g.includes("woman")) return "Woman";
  if (g.includes("male") || g.includes("man")) return "Man";
  return "Person";
}

/** What the file holds, once it is read. */
export function RayaPreview({
  payload,
  summary,
  consent,
  blur,
  hasPhotos,
}: {
  payload: SwipestatsRayaProfilePayload;
  summary: RayaUploadSummary;
  consent: RayaConsent;
  blur: PhotoBlur;
  hasPhotos: boolean;
}) {
  const user = payload.anonymizedRayaJson.User;
  const age = differenceInYears(new Date(), new Date(user.birth_date));
  const profileBits = [
    "Age",
    "gender",
    user.residence_location ? "city" : null,
    summary.jobTitle ? "job title" : null,
    user.status ? "Raya status" : null,
    user.instagram_connected ? "Instagram linked" : null,
    user.website_connected ? "website linked" : null,
  ].filter(Boolean);

  return (
    <>
      <PreviewProfile
        who={`${genderLabel(user.gender)}${Number.isFinite(age) ? `, ${age}` : ""}`}
        since={`Active since ${format(summary.firstDay, "MMM d, yyyy")}`}
        jobTitle={summary.jobTitle}
        company={consent.work ? summary.company : null}
      />
      <PreviewFigures
        items={[
          { one: "day", many: "days", value: summary.days },
          { one: "like", many: "likes", value: summary.likes },
          { one: "match", many: "matches", value: summary.matches },
          { one: "message", many: "messages", value: summary.messagesSent },
        ]}
      />
      <PreviewLines
        lines={[
          {
            title: "Messages per day",
            detail: `${nf.format(summary.messagesSent)} from you. Raya leaves out replies`,
          },
          {
            title: "Activity",
            detail: plural(summary.passes, "pass", "passes"),
          },
          { title: "Profile", detail: profileBits.join(", ") },
          hasPhotos && {
            title: "Photos",
            detail: photosDetail(blur, { blurred: false, originals: true }),
          },
          { title: "Removed", detail: REMOVED },
        ]}
      />
    </>
  );
}
