"use client";
import { useState } from "react";
import { ArrowRight, Bot } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { domain } from "@/domain/react";
import { Button } from "@/components/ui/button";
import { CopyableField } from "@/components/ui/copyable-field";
import { SimpleDialog } from "@/components/ui/dialog";
import { SettingRow } from "./settings-ui";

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
      description="Apps you signed in to with SwipeStats. Disconnecting stops their access."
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3.5">
            <span className="text-muted-foreground text-sm">
              No assistants connected.
            </span>
            <HowToConnect />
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
                  {connection.scopes.includes("swipestats:all")
                    ? "SwipeStats and Love Stories"
                    : "Analytics"}
                  {connection.scopes.includes("profileCompare:write")
                    ? " · Profile Compare (read and write)"
                    : connection.scopes.includes("profileCompare:read")
                      ? " · Profile Compare (read only)"
                      : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-primary hover:text-primary"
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
      </div>
    </SettingRow>
  );
}

function HowToConnect() {
  const [origin, setOrigin] = useState("");
  return (
    <SimpleDialog
      title="Connect an assistant"
      description="Add SwipeStats as a custom connector, then sign in with your SwipeStats account."
      onOpenChange={(open) => {
        if (open) setOrigin(window.location.origin);
      }}
      trigger={
        <button
          type="button"
          className="ss-link inline-flex items-center gap-1.5 text-sm"
        >
          How to connect
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </button>
      }
    >
      <div className="space-y-3 text-sm">
        <p>
          In Claude, ChatGPT or another MCP client, add a connector with this
          URL:
        </p>
        <CopyableField
          value={`${origin}/api/mcp`}
          successMessage="URL copied"
        />
        <p className="text-muted-foreground">
          You approve its access when you sign in. It shows up here once
          connected.
        </p>
      </div>
    </SimpleDialog>
  );
}
