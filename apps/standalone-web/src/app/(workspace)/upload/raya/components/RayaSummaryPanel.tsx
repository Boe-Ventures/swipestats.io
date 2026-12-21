"use client";

import { differenceInYears, format } from "date-fns";
import {
  Activity,
  AtSign,
  ContactRound,
  CreditCard,
  ImageIcon,
  Mail,
  MapPin,
  MessageCircle,
  ShieldCheck,
  User,
} from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
import type { SwipestatsRayaProfilePayload } from "@/lib/interfaces/RayaDataJSON";

import {
  BlurredCopiesRow,
  type BlurProgress,
} from "../../_components/BlurredCopiesRow";
import { kicker, PhotoStrip, Row } from "../../_components/panel";
import {
  nf,
  plural,
  type RayaConsent,
  type RayaLeftBehind,
  type RayaUploadSummary,
} from "../raya-upload-summary";

const count = (n: number | null | undefined) =>
  n === null || n === undefined ? undefined : nf.format(n);

/** What `extractRayaData` never reads into the payload. */
function StaysList({ leftBehind }: { leftBehind: RayaLeftBehind | null }) {
  return (
    <ul>
      <Row icon={<Mail />} title="Your name and email address" />
      <Row
        icon={<MessageCircle />}
        title="The text of your messages"
        value={count(leftBehind?.messageTexts)}
      />
      <Row
        icon={<ContactRound />}
        title="Your contacts list"
        value={count(leftBehind?.contacts)}
      />
      <Row
        icon={<MapPin />}
        title="Location history and check-ins"
        value={count(leftBehind?.locations)}
      />
      <Row
        icon={<AtSign />}
        title="Instagram username and website"
        detail="Only whether you linked them is sent."
      />
      <Row icon={<CreditCard />} title="Purchases, events and playlist" />
    </ul>
  );
}

function genderLabel(gender: string) {
  const g = gender.toLowerCase();
  if (g.includes("female") || g.includes("woman")) return "Woman";
  if (g.includes("male") || g.includes("man")) return "Man";
  return "Person";
}

/** The aside: what leaves this browser, before and after the file is read. */
export function RayaSummaryPanel({
  payload,
  summary,
  consent,
  leftBehind,
  blur,
  onBrokenPhoto,
}: {
  payload: SwipestatsRayaProfilePayload | null;
  summary: RayaUploadSummary | null;
  consent: RayaConsent;
  leftBehind: RayaLeftBehind | null;
  /** Face blurring of the photo links in this browser, for the preview. */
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
            <Row
              sent
              icon={<Activity />}
              title="Likes, passes and matches per day"
            />
            <Row
              sent
              icon={<MessageCircle />}
              title="How many messages you sent each day"
            />
            <Row
              sent
              icon={<User />}
              title="Profile, photos and work, if you keep them on"
            />
          </ul>
        </div>
        <div>
          <p className={kicker}>Stays in this browser</p>
          <div className="mt-1">
            <StaysList leftBehind={null} />
          </div>
        </div>
      </aside>
    );
  }

  const user = payload.anonymizedRayaJson.User;
  const age = differenceInYears(new Date(), new Date(user.birth_date));
  const photos = consent.photos ? user.photos.map((url) => ({ url })) : [];
  const profileBits = [
    "age",
    "gender",
    user.residence_location ? "city" : null,
    user.status ? "Raya status" : null,
    user.instagram_connected ? "Instagram linked" : null,
    user.website_connected ? "website linked" : null,
  ].filter(Boolean);
  const keptBits = [
    consent.photos && summary.photos > 0
      ? plural(summary.photos, "photo")
      : null,
    consent.work && user.occupation ? "occupation" : null,
    consent.work && user.company ? "company" : null,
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
          {genderLabel(user.gender)}
          {Number.isFinite(age) ? `, ${age}` : ""}
        </p>
        <p className="text-muted-foreground font-mono text-[11.5px]">
          Active since {format(summary.firstDay, "MMM d, yyyy")}
        </p>
      </div>

      <div>
        <p className={kicker}>Sent once you confirm</p>
        <ul className="mt-1">
          <Row
            sent
            icon={<Activity />}
            title="Activity per day"
            detail={`${nf.format(summary.days)} days · ${nf.format(summary.likes)} likes · ${nf.format(summary.passes)} passes · ${nf.format(summary.matches)} matches`}
          />
          <Row
            sent
            icon={<MessageCircle />}
            title="Messages you sent, as daily counts"
            detail={`${nf.format(summary.messagesSent)} messages. Raya's export has no received messages.`}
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
        </ul>
      </div>
      <div>
        <p className={kicker}>Stays in this browser</p>
        <div className="mt-1">
          <StaysList leftBehind={leftBehind} />
          {consent.photos && (
            <ul>
              <BlurredCopiesRow blur={blur} stored={false} />
            </ul>
          )}
        </div>
      </div>
      <p className="text-muted-foreground text-[13px] leading-5">
        Saved under an ID made by scrambling your email in this browser. The
        email itself is not sent.
      </p>
    </aside>
  );
}
