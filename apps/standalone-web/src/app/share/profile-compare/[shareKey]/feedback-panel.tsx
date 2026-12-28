"use client";

import { useMemo, useState } from "react";
import { Loader2, MessageSquare, Send } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { getProviderConfig } from "@/app/app/profile-compare/[id]/provider-config";
import { useDomain, type RouterOutputs } from "@/domain/react";
import { authClient } from "@/server/better-auth/client";
import { ensureGuest } from "./use-friend-feedback";

type Comparison = RouterOutputs["profileCompare"]["getPublic"];

function initials(name?: string | null) {
  return (
    name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "A"
  );
}

export function useFeedbackFeed(comparisonId: string) {
  const domain = useDomain();
  const options = domain.profileCompare.getFeedback.queryOptions({
    input: { comparisonId },
  });
  const { data = [] } = useQuery({ ...options, enabled: !!comparisonId });
  const feed = useMemo(
    () =>
      [...data].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [data],
  );
  return { feed, queryKey: options.queryKey };
}

/**
 * Every comment on the comparison, newest first, each tagged with the profile
 * and photo it is about, plus a composer for a general comment.
 */
export function FeedbackPanel({ comparison }: { comparison: Comparison }) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const [comment, setComment] = useState("");
  const { feed, queryKey } = useFeedbackFeed(comparison.id);

  const sourceById = useMemo(() => {
    const map: Record<string, string> = {};
    comparison.columns.forEach((col) => {
      const name = col.title || getProviderConfig(col.dataProvider).name;
      map[col.id] = name;
      col.content.forEach((item, i) => {
        map[item.id] =
          item.type === "photo" ? `${name} · photo ${i + 1}` : `${name} · bio`;
      });
    });
    return map;
  }, [comparison.columns]);

  const create = useMutation({
    mutationFn: async (input: { comparisonId: string; body: string }) => {
      await ensureGuest();
      return domain.profileCompare.createFeedback.call(input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      setComment("");
      toast.success("Comment sent");
    },
    onError: (error) => {
      toast.error(error.message || "Couldn't send the comment.");
    },
  });

  const submit = () => {
    const body = comment.trim();
    if (!body) return;
    create.mutate({ comparisonId: comparison.id, body });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5">
        {feed.length === 0 ? (
          <div className="text-muted-foreground flex flex-col items-center py-12 text-center">
            <MessageSquare className="mb-3 size-7 opacity-40" />
            <p className="text-foreground text-sm font-medium">
              No comments yet
            </p>
            <p className="mt-1 text-[13px]">
              Comments on a photo or the whole thing show up here.
            </p>
          </div>
        ) : (
          <ul>
            {feed.map((item) => {
              const source =
                (item.contentId && sourceById[item.contentId]) ||
                (item.columnId && sourceById[item.columnId]) ||
                (item.comparisonId ? "Everything" : null);
              return (
                <li
                  key={item.id}
                  className="border-border flex gap-3 border-b py-3.5 last:border-b-0"
                >
                  <Avatar className="size-7 shrink-0">
                    <AvatarImage src={item.author?.image ?? undefined} />
                    <AvatarFallback className="text-[11px]">
                      {initials(item.author?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-foreground text-sm font-semibold">
                        {item.author?.name || "Anonymous"}
                      </span>
                      {source ? (
                        <span className="text-muted-foreground font-mono text-[11px]">
                          {source}
                        </span>
                      ) : null}
                      <span className="text-muted-foreground ml-auto text-xs">
                        {formatDistanceToNow(new Date(item.createdAt), {
                          addSuffix: true,
                        })}
                      </span>
                    </div>
                    {item.body ? (
                      <p className="text-foreground/85 mt-0.5 text-sm leading-[21px]">
                        {item.body}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-border border-t px-5 py-4">
        <Textarea
          placeholder="Say what works, or what you would change"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          rows={2}
          maxLength={2000}
          className="min-h-16 resize-none"
        />
        <div className="mt-2.5 flex items-center justify-between gap-3">
          <span className="text-muted-foreground truncate text-[12.5px]">
            Commenting as {session?.user?.name || "Anonymous"}
          </span>
          <Button
            size="sm"
            onClick={submit}
            disabled={create.isPending || !comment.trim()}
          >
            {create.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}
