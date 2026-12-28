"use client";

import Image from "next/image";
import { Wand2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DialogRoot,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { dataProviderEnum, type DataProvider } from "@/server/db/schema";
import { COMPOSE_PROVIDERS, type ComposeProvider } from "../compose-providers";
import { getProviderConfig } from "./provider-config";
import { ProviderIconChip } from "./provider-icon-chip";
import { Spinner } from "@/components/ui/spinner";

export type AddProfileView = "new" | "variation";

export interface VariationSource {
  id: string;
  title: string | null;
  dataProvider: DataProvider;
  photoUrl: string | null;
}

interface AddProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: AddProfileView;
  onViewChange: (view: AddProfileView) => void;
  profiles: VariationSource[];
  busy: boolean;
  composing: ComposeProvider | null;
  onAdd: (provider: DataProvider) => void;
  onCompose: (provider: ComposeProvider) => void;
  onVariation: (columnId: string) => void;
}

const tile =
  "hover:border-foreground/30 hover:bg-muted flex items-center gap-3 rounded-xl border p-3 text-left text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50";

/**
 * One place to add a profile: a blank one for any app, or a variation of a
 * profile you already have. The header button and the column both open it.
 */
export function AddProfileDialog({
  open,
  onOpenChange,
  view,
  onViewChange,
  profiles,
  busy,
  composing,
  onAdd,
  onCompose,
  onVariation,
}: AddProfileDialogProps) {
  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add profile</DialogTitle>
        </DialogHeader>

        <Tabs
          value={view}
          onValueChange={(v) => onViewChange(v === "variation" ? v : "new")}
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="new">New profile</TabsTrigger>
            <TabsTrigger value="variation" disabled={profiles.length === 0}>
              Variation
            </TabsTrigger>
          </TabsList>

          <TabsContent value="new" className="mt-4 space-y-5">
            <div className="grid grid-cols-2 gap-2">
              {dataProviderEnum.enumValues.map((provider) => {
                const config = getProviderConfig(provider);
                return (
                  <button
                    key={provider}
                    type="button"
                    disabled={busy}
                    onClick={() => onAdd(provider)}
                    className={tile}
                  >
                    <ProviderIconChip config={config} className="size-7" />
                    {config.name}
                  </button>
                );
              })}
            </div>
            <div className="space-y-2">
              <p className="text-muted-foreground font-mono text-[11px] font-medium tracking-[0.08em] uppercase">
                AI draft from your photos
              </p>
              <div className="flex flex-wrap gap-2">
                {COMPOSE_PROVIDERS.map(({ key, label }) => (
                  <Button
                    key={key}
                    size="sm"
                    variant="outline"
                    disabled={busy || composing !== null}
                    onClick={() => onCompose(key)}
                  >
                    {composing === key ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <Wand2 className="size-3.5" />
                    )}
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="variation" className="mt-4">
            <div className="grid gap-2">
              {profiles.map((profile) => {
                const config = getProviderConfig(profile.dataProvider);
                return (
                  <button
                    key={profile.id}
                    type="button"
                    disabled={busy}
                    onClick={() => onVariation(profile.id)}
                    className={tile}
                  >
                    {profile.photoUrl ? (
                      <span className="relative size-12 shrink-0 overflow-hidden rounded-lg">
                        <Image
                          src={profile.photoUrl}
                          alt=""
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </span>
                    ) : (
                      <ProviderIconChip config={config} className="size-12" />
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">
                        {profile.title || config.name}
                      </span>
                      {profile.title && (
                        <span className="text-muted-foreground text-xs font-normal">
                          {config.name}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </DialogRoot>
  );
}
