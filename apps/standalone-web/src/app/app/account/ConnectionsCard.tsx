"use client";
import { useState } from "react";
import { ArrowUpRight, Bot, Plus } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { domain } from "@/domain/react";
import { Button } from "@/components/ui/button";
import { CopyableField } from "@/components/ui/copyable-field";
import { Dialog } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  PROFILE_COMPARE_READ_SCOPE,
  PROFILE_COMPARE_SCOPE,
  SWIPESTATS_ACCOUNT_SCOPE,
  SWIPESTATS_LEGACY_READ_SCOPE,
} from "@/lib/mcp-permissions";
import { SettingRow } from "./settings-ui";

/** What the granted scopes allow, reading and changing kept apart. */
function accessText(scopes: readonly string[]) {
  const account = scopes.includes(SWIPESTATS_ACCOUNT_SCOPE);
  const compareWrite = scopes.includes(PROFILE_COMPARE_SCOPE);
  const compareRead =
    !compareWrite && scopes.includes(PROFILE_COMPARE_READ_SCOPE);
  const reads = [
    (account || scopes.includes(SWIPESTATS_LEGACY_READ_SCOPE)) &&
      "your uploaded profiles",
    compareRead && "Profile Compare",
  ].filter(Boolean);
  const edits = [
    account && "Love Stories",
    compareWrite && "Profile Compare",
  ].filter(Boolean);
  return [
    reads.length > 0 && `Reads ${reads.join(" and ")}`,
    edits.length > 0 && `Edits ${edits.join(" and ")}`,
  ]
    .filter(Boolean)
    .join(". ");
}

export function ConnectionsCard() {
  const cache = useQueryClient();
  const connections = useQuery(domain.connections.list.queryOptions());
  const revoke = useMutation(
    domain.connections.revoke.mutationOptions({
      onSuccess: () =>
        cache.invalidateQueries({ queryKey: domain.connections.list.key() }),
    }),
  );
  return (
    <SettingRow
      label="Connected assistants"
      description="Use your SwipeStats data in Claude, ChatGPT and other AI apps. Connect as many as you like."
    >
      <div className="space-y-2.5">
        {connections.isPending ? (
          <p className="text-muted-foreground text-sm">
            Loading connections...
          </p>
        ) : connections.error ? (
          <p role="alert" className="text-destructive text-sm">
            Could not load connections.
          </p>
        ) : !connections.data?.length ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed px-4 py-4">
            <div>
              <p className="text-sm font-semibold">
                Work on your dating profile in Claude or ChatGPT
              </p>
              <p className="text-muted-foreground mt-0.5 text-[13px] leading-5">
                Ask for new prompts and a better photo order, and it saves the
                result to your Profile Compare.
              </p>
            </div>
            <ConnectAssistant connected={[]} />
          </div>
        ) : (
          connections.data.map((connection) => (
            <div
              key={connection.clientId}
              className="flex items-center gap-3.5 rounded-xl border px-3.5 py-3"
            >
              <span className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-lg">
                <Bot className="size-[15px]" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {connection.name ?? "Connected application"}
                </p>
                <p className="text-muted-foreground text-xs">
                  {accessText(connection.scopes)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-primary hover:text-primary"
                aria-label={`Disconnect ${connection.name ?? "application"}`}
                disabled={revoke.isPending}
                onClick={() => revoke.mutate({ clientId: connection.clientId })}
              >
                Disconnect
              </Button>
            </div>
          ))
        )}
        {revoke.error && (
          <p role="alert" className="text-destructive text-sm">
            Could not disconnect. Please try again.
          </p>
        )}
        {!!connections.data?.length && (
          <ConnectAssistant
            connected={connections.data.map((connection) =>
              (connection.name ?? "").toLowerCase(),
            )}
          />
        )}
      </div>
    </SettingRow>
  );
}

// Menu names follow the Claude and ChatGPT help pages as of December 2026.
const ASSISTANTS = [
  {
    id: "claude",
    name: "Claude",
    href: "https://claude.ai/customize/connectors",
    linkText: "Open Claude connectors",
    steps: [
      "Choose Add, then Add custom connector.",
      "Paste the URL above and add it.",
      "Sign in to SwipeStats and choose Allow.",
    ],
    note: "Claude's free plan allows one custom connector.",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    href: "https://chatgpt.com/plugins",
    linkText: "Open ChatGPT plugins",
    steps: [
      "Choose the plus button, then Add custom MCP server.",
      "Name it SwipeStats, paste the URL above and pick OAuth.",
      "Choose Create as a plugin, then sign in to SwipeStats and choose Allow.",
    ],
    note: "Set it up in ChatGPT on the web.",
  },
  {
    id: "other",
    name: "Other",
    href: null,
    linkText: null,
    steps: [
      "Add a remote MCP server in the app's settings.",
      "Paste the URL above. If asked, pick OAuth.",
      "Sign in to SwipeStats and choose Allow.",
    ],
    note: "For apps that ask for a key instead, create an API key below.",
  },
] as const;

function ConnectAssistant({ connected }: { connected: string[] }) {
  const [origin, setOrigin] = useState("");
  const next =
    ASSISTANTS.find(({ id }) => !connected.some((name) => name.includes(id))) ??
    ASSISTANTS[0];
  return (
    <Dialog
      title="Connect an assistant"
      description="Each one connects separately, so adding one never disconnects another."
      onOpenChange={(open) => {
        if (open) setOrigin(window.location.origin);
      }}
      trigger={
        <Button variant="outline" size="sm">
          <Plus className="size-4" aria-hidden="true" />
          {connected.length > 0 ? "Connect another" : "Connect an assistant"}
        </Button>
      }
    >
      <div className="space-y-4 text-sm">
        <CopyableField
          value={`${origin}/api/mcp`}
          successMessage="URL copied"
        />
        <Tabs defaultValue={next.id}>
          <TabsList>
            {ASSISTANTS.map(({ id, name }) => (
              <TabsTrigger key={id} value={id}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
          {ASSISTANTS.map(({ id, href, linkText, steps, note }) => (
            <TabsContent key={id} value={id} className="space-y-3 pt-2">
              <ol className="list-decimal space-y-1.5 pl-5">
                {href && (
                  <li>
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="ss-link inline-flex items-center gap-1"
                    >
                      {linkText}
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </a>
                  </li>
                )}
                {steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="text-muted-foreground text-xs">{note}</p>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </Dialog>
  );
}
