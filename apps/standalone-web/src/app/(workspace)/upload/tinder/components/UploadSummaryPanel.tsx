"use client";

import { differenceInYears, format } from "date-fns";
import {
  Activity,
  CreditCard,
  ImageIcon,
  Mail,
  MapPin,
  MessageCircle,
  ShieldCheck,
  User,
} from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
import type { TinderConsentState } from "@/lib/interfaces/TinderConsent";
import type { SwipestatsProfilePayload } from "@/lib/interfaces/TinderDataJSON";

import {
  nf,
  photoList,
  type TinderUploadSummary,
} from "../tinder-upload-summary";

import { BlurredCopiesRow } from "../../_components/BlurredCopiesRow";
import { kicker, PhotoStrip, Row } from "../../_components/panel";

/** `matchMessages` is the count left out of the upload, or null when none are. */
function StaysList({ matchMessages }: { matchMessages: number | null }) {
  return (
    <ul>
      <Row icon={<Mail />} title="Name, username, email and phone ID" />
      <Row icon={<MapPin />} title="IP address and GPS location" />
      {matchMessages !== null && matchMessages > 0 && (
        <Row
          icon={<MessageCircle />}
          title="Messages from your matches"
          value={nf.format(matchMessages)}
        />
      )}
      <Row icon={<CreditCard />} title="Purchases and verification data" />
    </ul>
  );
}

function genderLabel(gender: string) {
  if (gender === "M") return "Man";
  if (gender === "F") return "Woman";
  if (gender === "Other") return "Other";
  return "Person";
}

/** The aside: what leaves this browser, before and after the file is read. */
export function UploadSummaryPanel({
  payload,
  summary,
  consent,
  matchMessages,
  blur,
  gender,
  onBrokenPhoto,
}: {
  payload: SwipestatsProfilePayload | null;
  summary: TinderUploadSummary | null;
  consent: TinderConsentState;
  matchMessages: number | null;
  /** Face blurring of the export's photo files in this browser. */
  blur: {
    previews: ReadonlyMap<string, string>;
    done: number;
    blurring: number;
    failed: number;
  };
  /** The answered gender, or the export's own. */
  gender: string | null;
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
            <Row sent icon={<MessageCircle />} title="Your conversations" />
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
            <StaysList matchMessages={null} />
          </div>
        </div>
      </aside>
    );
  }

  const user = payload.anonymizedTinderJson.User;
  const age = differenceInYears(new Date(), new Date(user.birth_date));
  const photos = consent.photos
    ? photoList(payload.anonymizedTinderJson.Photos)
    : [];
  const profileBits = [
    "age",
    "gender",
    user.city ? "city" : null,
    user.bio ? "bio" : null,
    "age range",
    user.user_interests?.length ? "interests" : null,
    user.schools?.length ? "school" : null,
  ].filter(Boolean);
  const keptBits = [
    consent.photos && summary.photos > 0
      ? `${summary.photos} photo${summary.photos === 1 ? "" : "s"}`
      : null,
    consent.work && summary.jobs > 0
      ? `${summary.jobs} job${summary.jobs === 1 ? "" : "s"}`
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
          {genderLabel(gender ?? user.gender)}
          {Number.isFinite(age) ? `, ${age}` : ""}
        </p>
        <p className="text-muted-foreground font-mono text-[11.5px]">
          {user.create_date_inferred ? "Seen since" : "Joined"}{" "}
          {format(new Date(user.create_date), "MMM d, yyyy")}
        </p>
      </div>

      <div>
        <p className={kicker}>Sent once you confirm</p>
        <ul className="mt-1">
          <Row
            sent
            icon={<Activity />}
            title="Activity per day"
            detail={`${nf.format(summary.days)} days · ${nf.format(summary.appOpens)} app opens · ${nf.format(summary.swipes)} swipes · ${nf.format(summary.matches)} matches`}
          />
          <Row
            sent
            icon={<MessageCircle />}
            title={
              summary.matchMessages > 0
                ? "Both sides of your conversations, with their text"
                : "Messages you sent, with their text"
            }
            detail={
              summary.matchMessages > 0
                ? `${nf.format(summary.messagesSent)} yours, ${nf.format(summary.matchMessages)} from matches, in ${nf.format(summary.conversations)} conversations`
                : `${nf.format(summary.messagesSent)} in ${nf.format(summary.conversations)} conversations`
            }
          />
          <Row
            sent
            icon={<User />}
            title="Profile"
            detail={profileBits.join(", ")}
          />
          {keptBits.length > 0 && (
            <Row
              sent
              icon={<ImageIcon />}
              title="Photos and work"
              detail={keptBits.join(", ")}
            />
          )}
          {consent.photos && <BlurredCopiesRow blur={blur} stored />}
        </ul>
      </div>
      <div>
        <p className={kicker}>Stays in this browser</p>
        <div className="mt-1">
          <StaysList
            matchMessages={
              matchMessages === null
                ? null
                : matchMessages - summary.matchMessages
            }
          />
        </div>
      </div>
      <p className="text-muted-foreground text-[13px] leading-5">
        Saved under an ID made from this export, not your name.
      </p>
    </aside>
  );
}
