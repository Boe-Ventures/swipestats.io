"use client";

import { format } from "date-fns";
import {
  Activity,
  CalendarRange,
  CreditCard,
  Heart,
  ImageIcon,
  Mail,
  MapPin,
  MessageCircle,
  Mic,
  ShieldCheck,
  Smartphone,
  User,
} from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
import { tryParseHingeTimestampToDate } from "@/lib/hinge/timestamp";
import type { HingeConsentState } from "@/lib/interfaces/HingeConsent";
import type { SwipestatsHingeProfilePayload } from "@/lib/interfaces/HingeDataJSON";
import { mapHingeGender } from "@/lib/utils/gender";

import {
  BlurredCopiesRow,
  type BlurProgress,
} from "../../_components/BlurredCopiesRow";
import { kicker, PhotoStrip, Row } from "../../_components/panel";
import {
  nf,
  photoList,
  plural,
  type HingeUploadSummary,
} from "../hinge-upload-summary";

/** What the extractor drops, per export format. Counts come from the file. */
function StaysList({ summary }: { summary: HingeUploadSummary | null }) {
  if (summary?.format === "csv") {
    return (
      <ul>
        <Row icon={<Mail />} title="Name, email, phone and login IDs" />
        <Row
          icon={<MapPin />}
          title="Birthday and exact location"
          detail="Only your age and country are sent."
        />
        <Row
          icon={<MessageCircle />}
          title="The text of your messages"
          detail="Only the length of each one is sent."
          value={nf.format(summary.messagesSent + summary.messagesReceived)}
        />
        {summary.likeComments > 0 && (
          <Row
            icon={<Heart />}
            title="Comments on your likes"
            detail="Only whether a like had one is sent."
            value={nf.format(summary.likeComments)}
          />
        )}
        <Row icon={<Mic />} title="Voice note files, selfies and app logs" />
        <Row
          icon={<CreditCard />}
          title="Prices and payment details"
          detail={
            summary.subscriptions > 0
              ? "Only subscription dates are sent."
              : undefined
          }
        />
      </ul>
    );
  }
  if (summary?.format === "json") {
    return (
      <ul>
        <Row icon={<Mail />} title="Name, email and phone number" />
        <Row icon={<Smartphone />} title="IP addresses and device IDs" />
        <Row
          icon={<MapPin />}
          title="Exact location"
          detail="Only your country is sent."
        />
        <Row icon={<CreditCard />} title="Purchases and selfie checks" />
      </ul>
    );
  }
  return (
    <ul>
      <Row icon={<Mail />} title="Name, email and phone number" />
      <Row icon={<MapPin />} title="IP addresses and exact location" />
      <Row icon={<CreditCard />} title="Payment details and selfie checks" />
    </ul>
  );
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
    "age",
    profile.gender ? "gender" : null,
    profile.height_centimeters ? "height" : null,
    location?.country ? "country" : null,
    profile.dating_intention ? "dating intention" : null,
    profile.religions || profile.ethnicities ? "background" : null,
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

function activityDetail(summary: HingeUploadSummary) {
  const bits = [
    plural(summary.days, "day"),
    plural(summary.likes, "like"),
    summary.format === "csv" ? plural(summary.roses, "rose") : null,
    summary.format === "csv" ? plural(summary.skips, "skip") : null,
    summary.matches !== null
      ? plural(summary.matches, "match", "matches")
      : null,
    `${nf.format(summary.removed)} removed`,
  ].filter(Boolean);
  return bits.join(" · ");
}

/** The aside: what leaves this browser, before and after the file is read. */
export function HingeSummaryPanel({
  payload,
  summary,
  consent,
  blur,
  onBrokenPhoto,
}: {
  payload: SwipestatsHingeProfilePayload | null;
  summary: HingeUploadSummary | null;
  consent: HingeConsentState;
  /** Face blurring of the zip's photo files in this browser. */
  blur: BlurProgress & { previews: ReadonlyMap<string, string> };
  onBrokenPhoto: (url: string) => void;
}) {
  if (!payload || !summary) {
    return (
      <aside className="bg-card flex flex-col gap-4 rounded-[18px] border p-5 sm:p-6">
        <p className={cn(kicker, "flex items-center gap-1.5")}>
          <ShieldCheck className="size-3.5" />
          Before anything is sent
        </p>
        <h2 className="text-lg font-semibold tracking-[-0.01em]">
          What leaves this browser
        </h2>
        <p className="text-muted-foreground text-sm leading-[21px]">
          Your export is opened on this device. Only the activity and profile
          you check in step 3 is uploaded.
        </p>
        <div>
          <p className={kicker}>Sent once you confirm</p>
          <ul className="mt-1">
            <Row sent icon={<Activity />} title="Activity per day" />
            <Row
              sent
              icon={<MessageCircle />}
              title="Your messages"
              detail="From the CSV export, only counts and lengths."
            />
            <Row
              sent
              icon={<User />}
              title="Profile and photos, if you keep them on"
            />
          </ul>
        </div>
        <div>
          <p className={kicker}>Stays in this browser</p>
          <div className="mt-1">
            <StaysList summary={null} />
          </div>
        </div>
      </aside>
    );
  }

  const user = payload.anonymizedHingeJson.User;
  const signup = tryParseHingeTimestampToDate(user.account.signup_time);
  const photos = consent.sharePhotos ? photoList(payload) : [];
  const kept = [
    consent.sharePhotos && summary.photos > 0
      ? plural(summary.photos, "photo")
      : null,
    consent.sharePhotos && summary.videos > 0
      ? plural(summary.videos, "video")
      : null,
    consent.shareWorkInfo && summary.hasJobTitle ? "job title" : null,
    consent.shareWorkInfo && summary.workplaces > 0
      ? plural(summary.workplaces, "workplace")
      : null,
  ].filter(Boolean);

  return (
    <aside className="bg-card flex flex-col gap-4 rounded-[18px] border p-5 sm:p-6">
      <p className={cn(kicker, "flex items-center gap-1.5")}>
        <ShieldCheck className="size-3.5" />
        Cleaned in this browser
      </p>
      <h2 className="text-lg font-semibold tracking-[-0.01em]">
        What will be uploaded
      </h2>
      <PhotoStrip
        urls={photos}
        onBroken={onBrokenPhoto}
        blurred={blur.previews}
      />
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-lg font-bold">
          {genderLabel(user.profile.gender)}, {user.profile.age}
        </p>
        {signup && (
          <p className="text-muted-foreground font-mono text-[11.5px]">
            Joined {format(signup, "MMM d, yyyy")}
          </p>
        )}
      </div>

      <div>
        <p className={kicker}>Sent once you confirm</p>
        <ul className="mt-1">
          <Row
            sent
            icon={<Activity />}
            title="Activity per day"
            detail={activityDetail(summary)}
          />
          {summary.format === "csv" ? (
            <Row
              sent
              icon={<MessageCircle />}
              title="Message counts and lengths, no text"
              detail={`${nf.format(summary.messagesSent)} sent and ${nf.format(summary.messagesReceived)} received in ${plural(summary.conversations, "conversation")}`}
            />
          ) : (
            <Row
              sent
              icon={<MessageCircle />}
              title="Messages you sent, with their text"
              detail={[
                `${nf.format(summary.messagesSent)} in ${plural(summary.conversations, "conversation")}`,
                summary.likeComments > 0
                  ? plural(summary.likeComments, "like comment")
                  : null,
                summary.voiceNotesSent > 0
                  ? plural(summary.voiceNotesSent, "voice note link")
                  : null,
              ]
                .filter(Boolean)
                .join(", ")}
            />
          )}
          <Row
            sent
            icon={<User />}
            title="Profile"
            detail={profileBits(payload, summary).join(", ")}
          />
          {kept.length > 0 && (
            <Row
              sent
              icon={<ImageIcon />}
              title="Photos and work"
              detail={kept.join(", ")}
            />
          )}
          {consent.sharePhotos && <BlurredCopiesRow blur={blur} stored />}
          {summary.subscriptions > 0 && (
            <Row
              sent
              icon={<CalendarRange />}
              title="Subscription dates"
              detail={plural(summary.subscriptions, "period")}
            />
          )}
        </ul>
      </div>
      <div>
        <p className={kicker}>Stays in this browser</p>
        <div className="mt-1">
          <StaysList summary={summary} />
        </div>
      </div>
      <p className="text-muted-foreground text-[13px] leading-5">
        Saved under an ID made from this export, not your name.
      </p>
    </aside>
  );
}
