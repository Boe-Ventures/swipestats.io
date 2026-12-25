"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { toast } from "@/components/ui/toast";
import { useDomain } from "@/domain/react";
import type { DataProvider } from "@/server/db/schema";

import { getProviderConfig } from "../[id]/provider-config";
import { ProviderIconChip } from "../[id]/provider-icon-chip";
import { getDefaultComparisonName } from "../_lib/default-name";
import { useUploadPhotos } from "./upload-photos-row";
import { Spinner } from "@/components/ui/spinner";

const APPS: DataProvider[] = ["TINDER", "HINGE", "RAYA", "BUMBLE"];

/** No comparisons yet: capture the profiles they use now, then a demo. */
export function ProfileCompareStart() {
  return (
    <div className="space-y-7">
      <div className="space-y-3">
        <p className="text-muted-foreground font-mono text-[11px] font-medium tracking-[0.08em] uppercase">
          Profile Compare
        </p>
        <h1 className="text-[34px] leading-[40px] font-bold tracking-[-0.03em]">
          Your profiles
        </h1>
      </div>
      <div className="space-y-5">
        <StartCard />
        <DemoCard />
      </div>
    </div>
  );
}

function StartCard() {
  const domain = useDomain();
  const router = useRouter();
  const queryClient = useQueryClient();
  const uploads = useQuery(
    domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
  );
  const uploadPhotos = useUploadPhotos();
  const photoCount = uploadPhotos.reduce((n, { urls }) => n + urls.length, 0);

  const uploaded: DataProvider[] = [
    ...(uploads.data?.tinder.length ? (["TINDER"] as const) : []),
    ...(uploads.data?.hinge.length ? (["HINGE"] as const) : []),
    ...(uploads.data?.raya.length ? (["RAYA"] as const) : []),
  ];
  const [picked, setPicked] = useState<DataProvider[] | null>(null);
  const apps = picked ?? (uploaded.length > 0 ? uploaded : ["TINDER"]);

  const start = useMutation(
    domain.profileCompare.startFromApps.mutationOptions({
      onSuccess: async (comparison) => {
        await queryClient.invalidateQueries({
          queryKey: domain.profileCompare.list.queryKey(),
        });
        router.push(`/app/profile-compare/${comparison.id}`);
      },
      onError: (error) =>
        toast.error(error.message || "Couldn't add your profiles"),
    }),
  );

  const toggle = (app: DataProvider) =>
    setPicked(
      apps.includes(app) ? apps.filter((a) => a !== app) : [...apps, app],
    );

  return (
    <div className="bg-card flex flex-col gap-5 rounded-xl border p-7">
      <div className="space-y-1.5">
        <h2 className="text-[22px] leading-7 font-bold">
          What&apos;s on your apps right now?
        </h2>
        <p className="text-muted-foreground text-[15px] leading-[22px]">
          One column per app, as it looks today. Better versions come after.
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5">
        {APPS.map((app) => {
          const config = getProviderConfig(app);
          const on = apps.includes(app);
          return (
            <button
              key={app}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => toggle(app)}
              className={cn(
                "bg-background inline-flex min-h-10 items-center gap-2 rounded-full border py-1 pr-3.5 pl-2.5 text-sm font-medium",
                on &&
                  "border-foreground shadow-[inset_0_0_0_1px_var(--foreground)]",
              )}
            >
              <span
                className={cn(
                  "grid size-4 place-items-center rounded-[5px] border-[1.5px]",
                  on
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-transparent",
                )}
              >
                <Check className="size-3" strokeWidth={3} />
              </span>
              <ProviderIconChip config={config} className="size-5 rounded-md" />
              {config.name}
            </button>
          );
        })}
      </div>

      {apps.includes("RAYA") && uploaded.includes("RAYA") && (
        <p className="text-muted-foreground text-sm">
          Your Raya column will use the details and photos you saved with your
          upload. Photos will also appear in your gallery.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t pt-[18px]">
        {photoCount > 0 ? (
          <>
            <span className="flex" aria-hidden="true">
              {uploadPhotos
                .flatMap(({ urls }) => urls.slice(0, 4 / uploadPhotos.length))
                .map((url, i) => (
                  // The links can be on any host, so a plain img
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={url}
                    src={url}
                    alt=""
                    className={cn(
                      "border-card h-[38px] w-[30px] rounded-md border-2 object-cover",
                      i > 0 && "-ml-2",
                    )}
                  />
                ))}
            </span>
            <div className="flex min-w-[240px] flex-1 flex-col gap-0.5">
              <span className="text-sm leading-5 font-semibold">
                Your{" "}
                {uploadPhotos
                  .map(({ app }) => getProviderConfig(app).name)
                  .join(" and ")}{" "}
                {uploadPhotos.length > 1 ? "profiles are" : "profile is"} ready
                to add
              </span>
              <span className="text-muted-foreground font-mono text-xs">
                {photoCount} {photoCount === 1 ? "photo" : "photos"} · from your{" "}
                {uploadPhotos.length > 1 ? "uploads" : "upload"}
              </span>
            </div>
          </>
        ) : (
          <p className="text-muted-foreground min-w-[240px] flex-1 text-sm leading-5">
            Next you add the photos and bio from each app. Or{" "}
            <Link href="/upload" className="text-foreground font-semibold">
              upload your Tinder, Hinge or Raya data
            </Link>{" "}
            to fill them in.
          </p>
        )}
        <div className="flex flex-wrap gap-2.5">
          <ButtonLink href="/app/profile-compare/photos" variant="outline">
            Add photos
          </ButtonLink>
          <Button
            disabled={apps.length === 0 || start.isPending}
            onClick={() =>
              start.mutate({ apps, name: getDefaultComparisonName() })
            }
          >
            {start.isPending && <Spinner className="size-4" />}
            Add my current profiles
          </Button>
        </div>
      </div>
    </div>
  );
}

function DemoCard() {
  const domain = useDomain();
  const demo = useQuery(domain.profileCompare.getDemo.queryOptions());
  const data = demo.data;
  if (!data?.shareKey) return null;

  const title = [data.profileName, data.age].filter(Boolean).join(", ");
  const facts = [
    data.city,
    data.heightCm ? `${data.heightCm} cm` : null,
    `${data.profiles.length} ${data.profiles.length === 1 ? "profile" : "profiles"}`,
  ].filter(Boolean);

  return (
    <Link
      href={`/share/profile-compare/${data.shareKey}`}
      className="bg-card flex flex-wrap items-center gap-x-8 gap-y-5 rounded-xl border px-6 py-5 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="flex min-w-[220px] flex-1 flex-col gap-2.5">
        <span className="text-muted-foreground self-start rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
          Demo
        </span>
        <div>
          <p className="text-lg leading-6 font-bold">{title}</p>
          <p className="text-muted-foreground mt-0.5 text-[13px] leading-[18px]">
            {facts.join(" · ")}
          </p>
        </div>
        <span className="text-sm font-semibold">Open the demo →</span>
      </div>
      <div className="flex gap-3">
        {data.profiles.map((profile) => {
          const config = getProviderConfig(profile.dataProvider);
          return (
            <div key={profile.id} className="flex w-28 flex-col gap-2">
              <div className="bg-muted aspect-[4/5] overflow-hidden rounded-xl">
                {profile.photoUrl && (
                  // Demo photos can be on any host, so a plain img
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.photoUrl}
                    alt=""
                    className="size-full object-cover"
                  />
                )}
              </div>
              <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                <ProviderIconChip
                  config={config}
                  className="size-5 rounded-md"
                />
                {config.name}
              </span>
            </div>
          );
        })}
      </div>
    </Link>
  );
}
