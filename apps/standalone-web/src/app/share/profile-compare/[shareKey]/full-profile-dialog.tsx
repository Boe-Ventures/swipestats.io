"use client";

import { Dialog } from "@/components/ui/dialog";
import { EDUCATION_LABELS } from "@/lib/format";
import {
  PhoneFlow,
  PhoneStack,
} from "@/app/app/profile-compare/[id]/phone-preview";
import type { ShareVersion } from "./use-friend-feedback";

/** One version as the app shows it: photos, bio, prompts and facts. */
export function FullProfileDialog({
  version,
  who,
  age,
  onClose,
}: {
  version: ShareVersion | null;
  who: string;
  age: number | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={!!version}
      onOpenChange={(open) => !open && onClose()}
      size="sheet"
      title={version?.name ?? ""}
    >
      {version && <FullProfile version={version} who={who} age={age} />}
    </Dialog>
  );
}

function FullProfile({
  version,
  who,
  age,
}: {
  version: ShareVersion;
  who: string;
  age: number | null;
}) {
  const { column, config } = version;
  const stack = config.defaultDisplayMode === "stack";
  const shared = {
    column,
    profileName: who,
    age: age ?? undefined,
    heightCm: column.heightCm ?? undefined,
    city: column.city ?? undefined,
  };
  // The facts the share page has always shown; work and school are left out.
  const facts = [
    [
      "Education",
      column.educationLevel && EDUCATION_LABELS[column.educationLevel],
    ],
    ["Hometown", column.hometown],
  ].filter((fact): fact is [string, string] => !!fact[1]);

  return (
    <div className="flex flex-col items-center gap-4">
      {stack ? (
        <PhoneStack
          {...shared}
          bio={column.bio ?? undefined}
          interests={column.interests ?? undefined}
        />
      ) : (
        <PhoneFlow {...shared} />
      )}
      {facts.length > 0 && (
        <dl className="w-full max-w-[440px] divide-y text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-6 py-2.5">
              <dt className="text-muted-foreground shrink-0">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {!stack && column.bio && (
        <p className="bg-muted/60 w-full max-w-[440px] rounded-xl p-4 text-sm leading-relaxed">
          {column.bio}
        </p>
      )}
    </div>
  );
}
