"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { domain, domainClient } from "@/domain/react";
import { authClient } from "@/server/better-auth/client";
import { API_KEY_LIFETIMES, type KeyAccess } from "@/lib/api-keys";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/select";
import { KeyRound, Plus } from "lucide-react";
import { SettingRow } from "./settings-ui";

const accessOptions = [
  { value: "none", label: "No access" },
  { value: "read", label: "Read only" },
  { value: "write", label: "Read and write" },
] as const;
type ApiKeyLifetime = (typeof API_KEY_LIFETIMES)[number];

/** Select controls carry strings, so each lifetime gets a string key. */
const lifetimeKey = (lifetime: ApiKeyLifetime) =>
  lifetime === null ? "never" : String(lifetime);

export function ApiKeysCard() {
  const session = authClient.useSession();
  const registered = !!session.data?.user && !session.data.user.isAnonymous;
  const cache = useQueryClient();
  const [name, setName] = useState("");
  const [access, setAccess] = useState<KeyAccess>("write");
  const [compare, setCompare] = useState<KeyAccess>("none");
  const [days, setDays] = useState<ApiKeyLifetime>(90);
  const [credential, setCredential] = useState<{
    id: string;
    key: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [creating, setCreating] = useState(false);
  const keys = useQuery(
    domain.apiKeys.list.queryOptions({ enabled: registered }),
  );
  const refresh = () =>
    cache.invalidateQueries({ queryKey: domain.apiKeys.list.key() });
  const create = useMutation({
    mutationFn: async () => {
      const result = await domainClient.apiKeys.create({
        name,
        expiresInDays: days,
        loveStoriesAccess: access,
        profileCompareAccess: compare,
      });
      setCredential({ id: result.id, key: result.key });
      setCopied(false);
      setCopyError(false);
      setName("");
      setCreating(false);
      // The reusable query cache never receives the plaintext credential.
      return { id: result.id };
    },
    onSuccess: refresh,
  });
  const revoke = useMutation(
    domain.apiKeys.revoke.mutationOptions({
      onSuccess: async (_result, input) => {
        if (credential?.id === input.id) setCredential(null);
        await refresh();
      },
    }),
  );
  const accessLabel = (value: KeyAccess) =>
    accessOptions.find((o) => o.value === value)?.label;

  return (
    <SettingRow
      id="api-keys"
      label="API keys"
      description="For MCP clients and scripts. Send as Authorization: Bearer."
      className="scroll-mt-20 md:scroll-mt-8"
    >
      <div className="ph-no-capture amp-block space-y-2.5" data-amp-block>
        {session.isPending ? (
          <p className="text-muted-foreground text-sm">Loading API keys…</p>
        ) : !registered ? (
          <p className="text-muted-foreground text-sm">
            Sign in to a registered account to manage API keys.
          </p>
        ) : (
          <>
            {keys.isPending ? (
              <p className="text-muted-foreground text-sm">Loading API keys…</p>
            ) : keys.error ? (
              <p role="alert" className="text-destructive text-sm">
                Could not load API keys.
              </p>
            ) : !keys.data?.length ? (
              <p className="text-muted-foreground text-sm">
                No active API keys.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {keys.data.map((key) => (
                  <li
                    key={key.id}
                    className="flex items-center gap-3.5 rounded-xl border px-3.5 py-3"
                  >
                    <span className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-lg">
                      <KeyRound className="size-[15px]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {key.name}
                      </p>
                      <p className="ss-mono text-muted-foreground text-xs">
                        {key.start}… ·{" "}
                        {key.expiresAt
                          ? `${key.expiresAt <= new Date() ? "Expired" : "Expires"} ${key.expiresAt.toLocaleDateString()}`
                          : "Never expires"}{" "}
                        ·{" "}
                        {key.lastRequest
                          ? `Last used ${key.lastRequest.toLocaleDateString()}`
                          : "Not used yet"}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        Love Stories · {accessLabel(key.loveStoriesAccess)}
                        {" · "}
                        Profile Compare ·{" "}
                        {accessLabel(key.profileCompareAccess)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-primary hover:text-primary"
                      disabled={revoke.isPending}
                      onClick={() => revoke.mutate({ id: key.id })}
                    >
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {revoke.error && (
              <p role="alert" className="text-destructive text-sm">
                Could not revoke the key. Please try again.
              </p>
            )}

            {credential && (
              <div className="space-y-3 rounded-xl border p-4">
                <p className="text-sm font-medium">
                  Copy your key now. It will not be shown again.
                </p>
                <Input
                  aria-label="New API key"
                  type="password"
                  readOnly
                  value={credential.key}
                  autoComplete="off"
                  data-1p-ignore
                  data-lpignore="true"
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(credential.key);
                        setCopied(true);
                        setCopyError(false);
                      } catch {
                        setCopyError(true);
                      }
                    }}
                  >
                    {copied ? "Copied" : "Copy key"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCredential(null)}
                  >
                    Done
                  </Button>
                </div>
                {copyError && (
                  <p role="alert" className="text-destructive text-sm">
                    Clipboard access failed. Select the key field and copy it
                    manually.
                  </p>
                )}
              </div>
            )}

            {creating && !credential ? (
              <form
                className="space-y-4 rounded-xl border p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  create.mutate();
                }}
              >
                <p className="text-muted-foreground text-sm">
                  All keys can read your analytics. Choose access for each
                  additional feature.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label
                      htmlFor="api-key-name"
                      className="text-sm font-medium"
                    >
                      Key name
                    </label>
                    <Input
                      id="api-key-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="My MCP client"
                      required
                      maxLength={80}
                      disabled={create.isPending}
                    />
                  </div>
                  <div className="space-y-2">
                    <span className="text-sm font-medium">Expires after</span>
                    <SimpleSelect
                      aria-label="API key expiration"
                      className="w-full"
                      value={lifetimeKey(days)}
                      options={API_KEY_LIFETIMES.map((value) => ({
                        value: lifetimeKey(value),
                        label:
                          value === null ? "Never expires" : `${value} days`,
                      }))}
                      onValueChange={(key) => {
                        const next = API_KEY_LIFETIMES.find(
                          (value) => lifetimeKey(value) === key,
                        );
                        if (next !== undefined) setDays(next);
                      }}
                      disabled={create.isPending}
                    />
                  </div>
                  <div className="space-y-2">
                    <span className="text-sm font-medium">Love Stories</span>
                    <SimpleSelect
                      aria-label="Love Stories access"
                      className="w-full"
                      value={access}
                      options={[...accessOptions]}
                      onValueChange={setAccess}
                      disabled={create.isPending}
                    />
                    {access !== "none" && (
                      <p className="text-muted-foreground text-xs">
                        {access === "write"
                          ? "Allows reading, creating, editing and permanently deleting your people, encounters and reflections."
                          : "Allows exporting your people, encounters and reflections."}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <span className="text-sm font-medium">Profile Compare</span>
                    <SimpleSelect
                      aria-label="Profile Compare access"
                      className="w-full"
                      value={compare}
                      options={[...accessOptions]}
                      onValueChange={setCompare}
                      disabled={create.isPending}
                    />
                    {compare !== "none" && (
                      <p className="text-muted-foreground text-xs">
                        Includes gallery photos, saved Raya details and profile
                        analyses.
                        {compare === "write" &&
                          " Allows editing comparisons, adding photos, removing content and running AI analysis."}
                      </p>
                    )}
                  </div>
                </div>
                {create.error && (
                  <p role="alert" className="text-destructive text-sm">
                    Could not create the key. Please try again.
                  </p>
                )}
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={create.isPending}>
                    {create.isPending ? "Creating…" : "Create API key"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={create.isPending}
                    onClick={() => setCreating(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              !credential && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCreating(true)}
                >
                  <Plus aria-hidden="true" />
                  Create API key
                </Button>
              )
            )}

            <p className="text-muted-foreground text-xs">
              MCP endpoint: <code className="ss-mono">/api/mcp</code> on this
              SwipeStats instance. Send your key as{" "}
              <code className="ss-mono">Authorization: Bearer YOUR_KEY</code> or{" "}
              <code className="ss-mono">x-api-key</code>.
            </p>
          </>
        )}
      </div>
    </SettingRow>
  );
}
