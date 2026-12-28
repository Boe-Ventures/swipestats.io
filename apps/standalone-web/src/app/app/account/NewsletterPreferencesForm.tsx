"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDomain, useDomainClient, type RouterInputs } from "@/domain/react";
import { useBotCheck } from "@/hooks/useBotCheck";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/form-new";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Mail, Loader2, Info } from "lucide-react";
import { useNewsletter } from "@/hooks/useNewsletter";
import { authClient } from "@/server/better-auth/client";
import { isAnonymousEmail } from "@/lib/utils/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { TopicKey } from "@/server/clients/resend.client";
import { keysOf, recordFromKeys } from "@/lib/utils/guards";
import { SettingRow, SettingsFooter } from "./settings-ui";

// Topics to show in the form. Profile Comparisons has shipped, so its launch
// alert is hidden here; anyone subscribed stays subscribed (see handleSave).
const NEWSLETTER_TOPIC = "newsletter-general" satisfies TopicKey;
const LAUNCH_TOPICS = [
  "waitlist-bumble",
  "waitlist-message-analysis",
  "waitlist-love-stories",
] as const satisfies readonly TopicKey[];
const VISIBLE_TOPICS = [NEWSLETTER_TOPIC, ...LAUNCH_TOPICS] as const;
type VisibleTopic = (typeof VISIBLE_TOPICS)[number];
const isVisibleTopic = (topic: TopicKey): topic is VisibleTopic =>
  VISIBLE_TOPICS.some((visible) => visible === topic);

/** Row copy for each topic shown. */
const TOPIC_ROW: Record<VisibleTopic, { name: string; description: string }> = {
  "newsletter-general": {
    name: "The SwipeStats newsletter",
    description: "About one email a week",
  },
  "waitlist-bumble": {
    name: "Bumble imports",
    description: "When Bumble exports can be uploaded",
  },
  "waitlist-message-analysis": {
    name: "Message analysis",
    description: "When conversations get their own insights",
  },
  "waitlist-love-stories": {
    name: "Love Stories",
    description: "When the private journal opens",
  },
};

export function NewsletterPreferencesForm() {
  const domain = useDomain();
  const client = useDomainClient();
  const queryClient = useQueryClient();
  // null until the subscribed topics load
  const [localTopics, setLocalTopics] = useState<Record<
    VisibleTopic,
    boolean
  > | null>(null);
  const [preferenceEmail, setPreferenceEmail] = useState("");
  const [requestSent, setRequestSent] = useState(false);
  const { data: session } = authClient.useSession();

  // Get localStorage email for anonymous users
  const { email: localStorageEmail } = useNewsletter({ autoFetch: false });
  const isAnonymous = session?.user?.email
    ? isAnonymousEmail(session.user.email)
    : false;
  const isRealUser = !!session?.user?.email && !isAnonymous;

  const topicsQuery = useQuery(
    domain.newsletter.getMyTopics.queryOptions({
      input: undefined,
      ...{
        enabled: isRealUser,
        staleTime: 1000 * 60 * 5, // Cache for 5 minutes
      },
    }),
  );

  const settingsBotCheck = useBotCheck("newsletter_settings");
  // Until the address is verified, the server treats this as a public form.
  const needsBotCheck = !session?.user?.emailVerified;
  const updateTopicsMutation = useMutation({
    mutationFn: async (
      input: Omit<
        RouterInputs["newsletter"]["updateMyTopics"],
        "turnstileToken"
      >,
    ) =>
      client.newsletter.updateMyTopics({
        ...input,
        turnstileToken: needsBotCheck
          ? await settingsBotCheck.getToken()
          : undefined,
      }),
    onSuccess: () => {
      toast.success("Preferences updated successfully");
      // Invalidate all instances of the getMyTopics query globally
      void queryClient.invalidateQueries({
        queryKey: [["newsletter", "getMyTopics"]],
      });
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update preferences");
    },
  });

  const botCheck = useBotCheck("preference_link");
  const requestPreferenceLinkMutation = useMutation({
    mutationFn: async (
      input: Omit<
        RouterInputs["newsletter"]["requestPreferenceLink"],
        "turnstileToken"
      >,
    ) =>
      client.newsletter.requestPreferenceLink({
        ...input,
        turnstileToken: await botCheck.getToken(),
      }),
    onSuccess: () => setRequestSent(true),
    onError: (error) => {
      toast.error(error.message || "Failed to request preferences link");
    },
  });

  useEffect(() => {
    if (localStorageEmail && !preferenceEmail) {
      setPreferenceEmail(localStorageEmail);
    }
  }, [localStorageEmail, preferenceEmail]);

  // Initialize local state when data loads
  const topicsData = topicsQuery.data;
  const subscribedTopics: readonly TopicKey[] = topicsData?.topics ?? [];

  useEffect(() => {
    if (topicsData) {
      const subscribed: readonly TopicKey[] = topicsData.topics;
      setLocalTopics(
        recordFromKeys(VISIBLE_TOPICS, (topic) => subscribed.includes(topic)),
      );
    }
  }, [topicsData]);

  const handleToggle = (topic: VisibleTopic) => {
    setLocalTopics((prev) => prev && { ...prev, [topic]: !prev[topic] });
  };

  const handleSave = () => {
    if (!localTopics) return;
    const selectedTopics = keysOf(localTopics).filter(
      (topic) => localTopics[topic],
    );
    // The update replaces the whole set, so keep every subscribed topic this
    // form does not show.
    const unshownTopics = subscribedTopics.filter(
      (topic) => !isVisibleTopic(topic),
    );

    updateTopicsMutation.mutate({
      topics: [...selectedTopics, ...unshownTopics],
    });
  };

  const hasChanges =
    localTopics !== null &&
    topicsData !== undefined &&
    keysOf(localTopics).some(
      (topic) => localTopics[topic] !== subscribedTopics.includes(topic),
    );

  if (!isRealUser) {
    return (
      <SettingRow
        label="Newsletter"
        description="Research, dating tips and product updates."
      >
        <div className="max-w-[420px] space-y-3">
          {requestSent ? (
            <Alert variant="success">
              <Info className="h-4 w-4" />
              <AlertDescription>
                If that email can receive SwipeStats updates, a preferences link
                is on its way.
              </AlertDescription>
            </Alert>
          ) : (
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                requestPreferenceLinkMutation.mutate({
                  email: preferenceEmail,
                });
              }}
            >
              <FieldLabel htmlFor="preference-email">Email address</FieldLabel>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="preference-email"
                  type="email"
                  value={preferenceEmail}
                  onChange={(event) => setPreferenceEmail(event.target.value)}
                  placeholder="you@example.com"
                  required
                  className="min-w-0 flex-1 basis-48"
                />
                <Button
                  type="submit"
                  variant="outline"
                  loading={requestPreferenceLinkMutation.isPending}
                  disabled={!preferenceEmail}
                >
                  Send preferences link
                </Button>
              </div>
              {botCheck.slot}
            </form>
          )}

          {localStorageEmail && (
            <Alert variant="info">
              <Info className="h-4 w-4" />
              <AlertDescription>
                {localStorageEmail} is saved on this device for form prefilling.
                For security, preference changes now use an emailed link.
              </AlertDescription>
            </Alert>
          )}
        </div>
      </SettingRow>
    );
  }

  if (topicsQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!topicsData?.isSubscribed && topicsData?.email) {
    return (
      <SettingRow
        label="Newsletter"
        description="Research, dating tips and product updates."
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="bg-muted text-muted-foreground flex size-8 items-center justify-center rounded-full">
            <Mail className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Not subscribed</p>
            <p className="text-muted-foreground text-[13px]">
              You&apos;re not currently subscribed to our newsletter
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              // Trigger subscribe with all visible topics
              updateTopicsMutation.mutate({
                topics: [...VISIBLE_TOPICS],
              });
            }}
            disabled={updateTopicsMutation.isPending}
          >
            Subscribe
          </Button>
        </div>
        {settingsBotCheck.slot}
      </SettingRow>
    );
  }

  const toggle = (topic: VisibleTopic) => (
    <div key={topic} className="flex items-center gap-4 py-1">
      <div className="min-w-0 flex-1">
        <label htmlFor={topic} className="text-sm font-medium">
          {TOPIC_ROW[topic].name}
        </label>
        <p className="text-muted-foreground text-[13px]">
          {TOPIC_ROW[topic].description}
        </p>
      </div>
      <Switch
        id={topic}
        checked={localTopics?.[topic] ?? false}
        onCheckedChange={() => handleToggle(topic)}
      />
    </div>
  );

  return (
    <>
      <SettingRow
        label="Newsletter"
        description="Research, dating tips and product updates."
      >
        {toggle(NEWSLETTER_TOPIC)}
      </SettingRow>
      <SettingRow
        label="Launch alerts"
        description="One email when it ships, then nothing."
      >
        <div className="flex flex-col gap-2.5">{LAUNCH_TOPICS.map(toggle)}</div>
      </SettingRow>
      {settingsBotCheck.slot}
      <SettingsFooter
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSave}
            loading={updateTopicsMutation.isPending}
            disabled={!hasChanges || updateTopicsMutation.isPending}
          >
            Save
          </Button>
        }
      >
        <p className="text-muted-foreground text-xs">
          Unsubscribing from every topic removes you from our mailing list.
        </p>
      </SettingsFooter>
    </>
  );
}
