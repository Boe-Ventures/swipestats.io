import { isSustainedConversation } from "./conversation-replay";

export type OpeningConversation = {
  opener: string;
  firstMessageType: string;
  messageCount: number;
  activeDays: number;
  durationDays: number;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

// Capped, diminishing returns keep a message burst or a long dormant gap from
// dominating. These are product heuristics for comparing conversation momentum.
function conversationMomentum(c: OpeningConversation) {
  const depth =
    Math.log1p(Math.min(Math.max(c.messageCount - 1, 0), 19)) / Math.log(20);
  const days =
    Math.log1p(Math.min(Math.max(c.activeDays - 1, 0), 6)) / Math.log(7);
  const duration =
    Math.log1p(Math.min(Math.max(c.durationDays, 0), 7)) / Math.log(8);
  return (
    0.5 * Number(isSustainedConversation(c)) +
    0.3 * depth +
    0.15 * days +
    0.05 * duration
  );
}

/** Rank first retained outgoing text by observed conversation momentum. */
export function buildOpeningLineAnalysis(conversations: OpeningConversation[]) {
  const eligible = conversations.filter(
    (c) =>
      c.firstMessageType === "TEXT" &&
      c.opener.trim().length > 0 &&
      c.opener.length <= 600,
  );
  const grouped = new Map<string, OpeningConversation[]>();
  for (const conversation of eligible) {
    // Preserve punctuation, emoji and names. Never merge unrelated personalized lines.
    const key = conversation.opener.trim().replace(/\s+/g, " ").toLowerCase();
    const group = grouped.get(key) ?? [];
    group.push(conversation);
    grouped.set(key, group);
  }
  const baselineMomentum = eligible.length
    ? eligible.reduce((sum, c) => sum + conversationMomentum(c), 0) /
      eligible.length
    : 0;
  const groups = [...grouped.values()].map((group) => {
    const sustained = group.filter(isSustainedConversation).length;
    const momentum = group.reduce((sum, c) => sum + conversationMomentum(c), 0);
    // Five baseline conversations temper tiny samples without hiding useful leads.
    const adjustedMomentum =
      (momentum + 5 * baselineMomentum) / (group.length + 5);
    return {
      momentumScore: Math.round(adjustedMomentum * 1000) / 10,
      text: group[0]!.opener.trim(),
      uses: group.length,
      sustainedConversations: sustained,
      sustainedRate: sustained / group.length,
      medianOutgoingMessages: median(group.map((c) => c.messageCount)),
      medianActiveDays: median(group.map((c) => c.activeDays)),
      medianDurationDays: median(group.map((c) => c.durationDays)),
      longestDurationDays: Math.max(...group.map((c) => c.durationDays)),
    };
  });
  const ranked = groups
    .filter((group) => group.uses >= 3)
    .sort(
      (a, b) =>
        b.momentumScore - a.momentumScore ||
        b.medianOutgoingMessages - a.medianOutgoingMessages ||
        b.uses - a.uses ||
        a.text.localeCompare(b.text),
    );
  return {
    conversationsWithOutgoingMessages: conversations.length,
    eligibleTextOpeners: eligible.length,
    excludedOpeners: conversations.length - eligible.length,
    uniqueOpeningLines: groups.length,
    baseline: {
      sustainedRate: eligible.length
        ? eligible.filter(isSustainedConversation).length / eligible.length
        : 0,
      medianOutgoingMessages: eligible.length
        ? median(eligible.map((c) => c.messageCount))
        : 0,
      medianActiveDays: eligible.length
        ? median(eligible.map((c) => c.activeDays))
        : 0,
    },
    recurringCandidates: ranked.slice(0, 8),
    emergingCandidates: groups
      .filter((group) => group.uses === 2)
      .sort(
        (a, b) =>
          b.momentumScore - a.momentumScore || a.text.localeCompare(b.text),
      )
      .slice(0, 3),
    // Separate these from repeated candidates: a long single chat cannot establish a best line.
    oneOffExamples: groups
      .filter((group) => group.uses === 1)
      .sort(
        (a, b) =>
          b.momentumScore - a.momentumScore ||
          b.medianOutgoingMessages - a.medianOutgoingMessages ||
          a.text.localeCompare(b.text),
      )
      .slice(0, 3),
    method:
      "First retained outgoing message per conversation, only if it is nonempty TEXT of at most 600 characters. Case and whitespace variants are grouped; punctuation and personalized wording stay distinct. Recurring candidates require at least 3 uses and rank by holistic conversation momentum, then median outgoing messages and uses. Momentum combines sustained activity (50%), outgoing depth beyond the first message (30%, capped at 19 further messages), additional active days (15%, capped at 6), and elapsed duration (5%, capped at 7 days). Depth, days and duration use logarithmic diminishing returns. Each group is tempered with five conversations at this profile's mean momentum, so small samples receive less weight. momentumScore is a 0-100 heuristic, not a probability or statistical confidence. Two-use candidates and one-off examples are separate promising leads. Compare evidence to the profile baseline; do not infer that the top-ranked line necessarily beats the baseline. Sustained means at least 5 outgoing messages OR activity on at least 2 UTC dates, matching Conversation Replay. This is an exploratory association, not a statistically established winner.",
    coverage:
      "Both Tinder and Hinge exports retain the uploader's outgoing message text, not the other person's message text. The first retained outgoing line may be a response or may follow missing history. Outgoing activity is a proxy, not a reply rate, date outcome, or proof the opener caused success. Aggregate incoming-message counts cannot be attributed to individual openers. GIF/voice/other first messages, blank first messages, and long first messages are excluded rather than replaced by a later text. Hinge pre-match like comments are not ranked here. One-off examples are anecdotes, not a repeatable winner.",
  };
}
