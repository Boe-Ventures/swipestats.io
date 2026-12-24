import { Resend } from "resend";
import { render } from "@react-email/components";

import { env } from "@/env";
import { entriesOf } from "@/lib/utils/guards";
import { type NewsletterSource, type TopicKey } from "./resend.constants";

// Re-export TopicKey for convenience
export type { TopicKey };

// =====================================================
// INTERNAL MAPPING
// =====================================================

/**
 * Internal mapping of topic keys to Resend topic IDs
 *
 * IMPORTANT: These IDs are tied to your Resend account.
 * If you recreate topics, update these IDs.
 */
const TOPIC_ID_MAP: Record<TopicKey, string> = {
  "newsletter-general": "fd905a15-f22d-41f2-99dc-7d1befb14fab",
  "newsletter-dating-tips": "76c25611-40e5-4178-9c1d-e8e4b40e5b1f",
  "newsletter-product-updates": "490f7b31-60c2-4cbc-83a1-286e485cd24d",
  "newsletter-research": "90f97717-1e6f-4aed-8966-037e11ee533b",
  "waitlist-profile-compare": "66b842db-f5b1-4b84-923a-5ad8a17fee1f",
  "waitlist-bumble": "3dcbca3d-2141-409f-b792-fa55865b1c36",
  "waitlist-message-analysis": "8c9f81a4-a078-4c2a-b138-d4aa7d90307b",
  "waitlist-directory-profiles": "4ac8edc1-33ac-4008-b873-e76bdbd4e0da",
  "waitlist-love-stories": "fb34095d-cba1-4256-a10e-583b7989ae68",
} as const;

/**
 * Reverse mapping: Resend topic ID -> Topic key
 */
const TOPIC_KEY_MAP = new Map<string, TopicKey>(
  entriesOf(TOPIC_ID_MAP).map(([key, id]) => [id, key]),
);

// =====================================================
// HELPER FUNCTIONS
// =====================================================

/** Convert topic key to Resend ID */
function getTopicId(key: TopicKey): string {
  return TOPIC_ID_MAP[key];
}

/** Convert Resend ID to topic key */
function getTopicKey(id: string): TopicKey | undefined {
  return TOPIC_KEY_MAP.get(id);
}

/** Convert array of topic keys to IDs */
function getTopicIds(keys: TopicKey[]): string[] {
  return keys.map(getTopicId);
}

/** Convert array of topic IDs to keys */
function getTopicKeys(ids: string[]): TopicKey[] {
  return ids.map(getTopicKey).filter((k): k is TopicKey => k !== undefined);
}

// =====================================================
// CLIENT
// =====================================================

/** Resend client, or null when RESEND_API_KEY is not configured. */
const resendClient: Resend | null = env.RESEND_API_KEY
  ? new Resend(env.RESEND_API_KEY)
  : null;

/** The configured client; throws when email delivery is not configured. */
export function requireResend(): Resend {
  if (!resendClient) {
    throw new Error("Email delivery is not configured in this environment");
  }
  return resendClient;
}

/**
 * Email sending. Reading `emails` throws when Resend is not configured, so
 * callers fail at send time rather than at import.
 */
export const resend: Pick<Resend, "emails"> = {
  get emails() {
    return requireResend().emails;
  },
};

export async function sendEmailPreferencesEmail(
  email: string,
  preferencesUrl: string,
) {
  try {
    const { default: EmailPreferencesInline } =
      await import("../../../emails/EmailPreferencesInline");
    const html = await render(EmailPreferencesInline({ preferencesUrl }));
    const response = await resend.emails.send({
      from: "SwipeStats <noreply@mail.swipestats.io>",
      to: email,
      subject: "Manage your email preferences",
      html,
    });

    if (response.error) {
      console.error(
        "[Resend] Failed to send preferences email:",
        response.error,
      );
      return null;
    }

    return { id: response.data.id };
  } catch (error) {
    console.error("[Resend] Error sending preferences email:", error);
    return null;
  }
}

/**
 * Create or update a contact in Resend
 * Idempotent - safe to call multiple times with same email
 */
export async function createContact(params: {
  email: string;
  unsubscribed?: boolean;
  source?: NewsletterSource;
  path?: string;
}) {
  const subscribedAt = new Date().toISOString();
  const signupPath = params.path ?? "unknown";
  const attributionProperties = params.source
    ? {
        first_signup_source: params.source,
        first_signup_path: signupPath,
        first_signup_at: subscribedAt,
        last_signup_source: params.source,
        last_signup_path: signupPath,
        last_signup_at: subscribedAt,
      }
    : undefined;

  try {
    const client = requireResend();
    if (params.source) {
      const existingContact = await client.contacts.get({
        email: params.email,
      });

      if (existingContact.data) {
        const existingProperties = existingContact.data.properties;
        const existingString = (key: string) => {
          const property = existingProperties[key];
          return property?.type === "string" ? property.value : undefined;
        };

        const updateResponse = await client.contacts.update({
          email: params.email,
          properties: {
            first_signup_source:
              existingString("first_signup_source") ?? params.source,
            first_signup_path:
              existingString("first_signup_path") ?? signupPath,
            first_signup_at: existingString("first_signup_at") ?? subscribedAt,
            last_signup_source: params.source,
            last_signup_path: signupPath,
            last_signup_at: subscribedAt,
          },
        });

        if (updateResponse.error) {
          console.error(
            "Failed to update contact attribution:",
            updateResponse.error,
          );
          return { success: false, error: updateResponse.error.message };
        }

        return {
          success: true,
          data: updateResponse.data,
          alreadyExists: true,
        };
      }

      if (existingContact.error && existingContact.error.statusCode !== 404) {
        console.error(
          "Failed to read existing contact attribution:",
          existingContact.error,
        );
        return { success: false, error: existingContact.error.message };
      }
    }

    const createResponse = await client.contacts.create({
      email: params.email,
      unsubscribed: params.unsubscribed ?? false,
      properties: attributionProperties,
    });

    if (createResponse.error) {
      console.error("Failed to create contact:", createResponse.error);
      return { success: false, error: createResponse.error.message };
    }

    return { success: true, data: createResponse.data };
  } catch (error) {
    console.error("Failed to create contact:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * INTERNAL: Fetch all topics for a contact
 */
async function getContactTopics(params: { email: string }) {
  try {
    const client = requireResend();
    const { data, error } = await client.contacts.topics.list({
      email: params.email,
    });

    if (error) {
      console.error("❌ Failed to get contact topics:", error);
      return { success: false as const, error: error.message };
    }

    console.log(
      `📋 Retrieved ${data?.data?.length || 0} topics for ${params.email}`,
    );
    return { success: true as const, data };
  } catch (error) {
    console.error("❌ Failed to get contact topics:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * INTERNAL: Update all topics for a contact (replaces everything)
 * This is a low-level function - prefer using subscribeToTopics or unsubscribeFromTopics
 */
async function updateContactTopics(params: {
  email: string;
  topics: Array<{ id: string; subscription: "opt_in" | "opt_out" }>;
}) {
  try {
    const client = requireResend();
    console.log(
      `📝 Updating ${params.topics.length} topic(s) for ${params.email}:`,
      params.topics
        .map((t) => `${t.id.slice(0, 8)}...:${t.subscription}`)
        .join(", "),
    );

    const response = await client.contacts.topics.update({
      email: params.email,
      topics: params.topics,
    });

    if (response.error) {
      console.error("❌ Failed to update topics:", response.error);
      return { success: false as const, error: response.error.message };
    }

    console.log(`✅ Updated topics for ${params.email}`);
    return { success: true as const, data: response };
  } catch (error) {
    console.error("❌ Failed to update topics:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Subscribe a contact to specific topics
 *
 * This function uses Resend's MERGE behavior - it only updates the topics
 * specified without affecting other topic subscriptions. No need to fetch
 * existing topics first.
 *
 * Automatically:
 * 1. Creates the contact if needed
 * 2. Waits to respect rate limits (2 req/sec)
 * 3. Updates the specified topics to opt_in
 *
 * Note: Rate limiting waits 700ms between API calls.
 * For high-volume operations, consider implementing a queue system.
 *
 * @example
 * await subscribeToTopics({
 *   email: "user@example.com",
 *   topics: ["newsletter-general", "waitlist-bumble"]
 * });
 */
export async function subscribeToTopics(params: {
  email: string;
  topics: TopicKey[];
}) {
  try {
    // Ensure contact exists
    const _contactResult = await createContact({ email: params.email });

    // Wait to respect 2 req/sec rate limit
    // 700ms ensures we stay under the limit with buffer for API response time
    console.log("⏳ Waiting 700ms to respect rate limits...");
    await new Promise((resolve) => setTimeout(resolve, 700));

    // Convert topic keys to IDs and create opt_in subscriptions
    const topicIds = getTopicIds(params.topics);
    const topics = topicIds.map((id) => ({
      id,
      subscription: "opt_in" as const,
    }));

    // Update topics - Resend merges these with existing subscriptions
    return await updateContactTopics({ email: params.email, topics });
  } catch (error) {
    console.error("❌ Failed to subscribe to topics:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Set exact topic subscription state for a contact.
 *
 * Unlike subscribeToTopics (which only opts in), this function also opts out
 * topics that were previously subscribed but are no longer in the list.
 * Use this when replacing the full set of user preferences (e.g., account settings page).
 */
export async function setTopicSubscriptions(params: {
  email: string;
  topics: TopicKey[];
}) {
  try {
    // Ensure contact exists
    await createContact({ email: params.email });

    // Rate limit
    await new Promise((resolve) => setTimeout(resolve, 700));

    // Get current topic state to diff
    const currentResult = await getContactTopics({ email: params.email });

    // Rate limit
    await new Promise((resolve) => setTimeout(resolve, 700));

    // Build update: opt_in for selected, opt_out for previously-subscribed-but-now-removed
    const selectedIds = new Set(getTopicIds(params.topics));
    const topicUpdates: Array<{
      id: string;
      subscription: "opt_in" | "opt_out";
    }> = [];

    // Opt in all selected topics
    for (const id of selectedIds) {
      topicUpdates.push({ id, subscription: "opt_in" });
    }

    // Opt out topics that were opt_in but are no longer selected
    if (currentResult.success && currentResult.data?.data) {
      for (const topic of currentResult.data.data) {
        if (topic.subscription === "opt_in" && !selectedIds.has(topic.id)) {
          topicUpdates.push({ id: topic.id, subscription: "opt_out" });
        }
      }
    }

    if (topicUpdates.length === 0) {
      return { success: true as const };
    }

    return await updateContactTopics({
      email: params.email,
      topics: topicUpdates,
    });
  } catch (error) {
    console.error("❌ Failed to set topic subscriptions:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Unsubscribe a contact from specific topics (preserves other subscriptions)
 *
 * @example
 * await unsubscribeFromTopics({
 *   email: "user@example.com",
 *   topics: ["newsletter-general"]
 * });
 */
export async function unsubscribeFromTopics(params: {
  email: string;
  topics: TopicKey[];
}) {
  try {
    // Get current topics
    const currentTopicsResult = await getContactTopics({ email: params.email });

    if (!currentTopicsResult.success) {
      return currentTopicsResult;
    }

    // Build map of all topics
    const topicsMap = new Map<string, "opt_in" | "opt_out">();

    // Start with current subscriptions
    if (currentTopicsResult.data?.data) {
      currentTopicsResult.data.data.forEach((topic) => {
        topicsMap.set(topic.id, topic.subscription);
      });
    }

    // Set specified topics to opt_out - convert keys to IDs
    const topicIds = getTopicIds(params.topics);
    topicIds.forEach((topicId) => {
      topicsMap.set(topicId, "opt_out");
    });

    // Convert to array for API
    const topics = Array.from(topicsMap.entries()).map(
      ([id, subscription]) => ({ id, subscription }),
    );

    // Update all topics
    return await updateContactTopics({ email: params.email, topics });
  } catch (error) {
    console.error("❌ Failed to unsubscribe from topics:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Get a contact's topic subscriptions
 *
 * Returns which topics the contact is subscribed to (opt_in) and which they're not (opt_out)
 * Returns topic keys, not UUIDs
 */
export async function getContactTopicSubscriptions(params: {
  email: string;
}): Promise<{
  success: boolean;
  topics?: TopicKey[];
  error?: string;
}> {
  const result = await getContactTopics(params);

  if (!result.success || !result.data?.data) {
    return { success: result.success, error: result.error };
  }

  // Convert IDs to keys and filter for opt_in only
  const subscribedIds = result.data.data
    .filter((topic) => topic.subscription === "opt_in")
    .map((topic) => topic.id);

  const subscribedKeys = getTopicKeys(subscribedIds);

  return { success: true, topics: subscribedKeys };
}
