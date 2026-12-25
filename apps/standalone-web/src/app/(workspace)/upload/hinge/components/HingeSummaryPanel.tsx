"use client";

import { format } from "date-fns";

import { tryParseHingeTimestampToDate } from "@/lib/hinge/timestamp";
import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";
import type { SwipestatsHingeProfilePayload } from "@/lib/interfaces/HingeDataJSON";
import { mapHingeGender } from "@/lib/utils/gender";

import {
  PreviewFigures,
  PreviewLines,
  PreviewProfile,
} from "../../_components/PreviewStep";
import { photosDetail, type PhotoBlur } from "../../_components/photosDetail";
import { nf, plural, type HingeUploadSummary } from "../hinge-upload-summary";

/** What the extractor drops, per export format. */
function removedItems(summary: HingeUploadSummary) {
  return summary.format === "csv"
    ? "Name, email, phone, login IDs, birthday, exact location, voice note files, selfies, app logs and payment details"
    : "Name, email, phone, IP addresses, device IDs, exact location and selfie checks";
}

function genderLabel(gender: string | null | undefined) {
  const mapped = mapHingeGender(gender ?? "");
  if (mapped === "MALE") return "Man";
  if (mapped === "FEMALE") return "Woman";
  if (mapped === "OTHER") return "Nonbinary";
  return "Person";
}

function profileBits(
  payload: SwipestatsHingeProfilePayload,
  summary: HingeUploadSummary,
) {
  const { profile, preferences, location } = payload.anonymizedHingeJson.User;
  return [
    "Age",
    profile.gender ? "gender" : null,
    profile.height_centimeters ? "height" : null,
    location?.country ? "country" : null,
    profile.dating_intention ? "dating intention" : null,
    profile.religions ? "religion" : null,
    profile.ethnicities ? "ethnicity" : null,
    summary.jobTitle ? "job title" : null,
    profile.schools ? "school" : null,
    profile.smoking || profile.drinking || profile.marijuana || profile.drugs
      ? "habits"
      : null,
    profile.children || profile.family_plans ? "family plans" : null,
    profile.politics ? "politics" : null,
    preferences.age_min != null || preferences.height_min != null
      ? "age and height filters"
      : null,
    summary.prompts > 0 ? plural(summary.prompts, "prompt answer") : null,
  ].filter(Boolean);
}

const and = new Intl.ListFormat("en-GB");

/** The counts the figures above leave out. */
function activityDetail(summary: HingeUploadSummary) {
  const { roses, skips, removed } = summary;
  const bits = [
    roses > 0 && `sent ${plural(roses, "rose")}`,
    skips > 0 && `skipped ${plural(skips, "person", "people")}`,
    removed > 0 &&
      `removed ${summary.format === "json" ? plural(removed, "match", "matches") : plural(removed, "person", "people")}`,
  ].filter((bit) => bit !== false);
  return bits.length > 0 ? `You ${and.format(bits)}` : null;
}

/** What the file holds, once it is read. */
export function HingePreview({
  payload,
  summary,
  consent,
  blur,
  hasPhotos,
}: {
  payload: SwipestatsHingeProfilePayload;
  summary: HingeUploadSummary;
  consent: HingeConsentState;
  blur: PhotoBlur;
  hasPhotos: boolean;
}) {
  const user = payload.anonymizedHingeJson.User;
  const signup = tryParseHingeTimestampToDate(user.account.signup_time);
  const messages = [
    `${plural(summary.messagesSent, "message")} from you`,
    summary.messagesReceived > 0
      ? `${nf.format(summary.messagesReceived)} from matches`
      : null,
    summary.likeComments > 0
      ? plural(summary.likeComments, "like comment")
      : null,
    summary.format === "json" && summary.voiceNotesSent > 0
      ? plural(summary.voiceNotesSent, "voice note link")
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  const activity = activityDetail(summary);

  return (
    <>
      <PreviewProfile
        who={`${genderLabel(user.profile.gender)}, ${user.profile.age}`}
        since={signup ? `Joined ${format(signup, "MMM d, yyyy")}` : undefined}
        jobTitle={summary.jobTitle}
        company={consent.shareWorkInfo ? summary.company : null}
      />
      <PreviewFigures
        items={[
          { one: "day", many: "days", value: summary.days },
          { one: "like", many: "likes", value: summary.likes },
          summary.matches === null
            ? { one: "chat", many: "chats", value: summary.conversations }
            : { one: "match", many: "matches", value: summary.matches },
          {
            one: "message",
            many: "messages",
            value: summary.messagesSent + summary.messagesReceived,
          },
        ]}
      />
      <PreviewLines
        lines={[
          {
            title: plural(summary.conversations, "conversation"),
            detail: messages,
          },
          activity ? { title: "Activity", detail: activity } : null,
          {
            title: "Profile",
            detail: profileBits(payload, summary).join(", "),
          },
          hasPhotos && {
            title: "Photos",
            detail: photosDetail(blur, consent, { canShare: false }),
          },
          summary.subscriptions > 0 && {
            title: "Subscription dates",
            detail: plural(summary.subscriptions, "period"),
          },
          { title: "Removed", detail: removedItems(summary) },
        ]}
      />
    </>
  );
}
