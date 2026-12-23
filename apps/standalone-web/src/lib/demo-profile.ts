import type {
  Event,
  ProfileMeta,
  TinderProfile,
  TinderUsage,
} from "@/server/db/schema";
import type { TinderInsightsProfile } from "@/app/app/insights/tinder/[tinderId]/TinderProfileProvider";

/**
 * The public demo profile, /demo-profile.json. Anyone can download that file,
 * so only the fields named here are ever written to it. Everything else a
 * component's type asks for is filled in blank when the file is read.
 */

const PROFILE_FIELDS = [
  "ageAtUpload",
  "gender",
  "createDateSource",
  "daysInProfilePeriod",
] as const;

// No userAgeThisDay: the day it goes up is the person's birthday.
const USAGE_FIELDS = [
  "dateStampRaw",
  "appOpens",
  "matches",
  "swipeLikes",
  "swipeSuperLikes",
  "swipePasses",
  "swipesCombined",
  "messagesReceived",
  "messagesSent",
  "matchRate",
  "likeRate",
  "messagesSentRate",
  "responseRate",
  "engagementRate",
] as const;

const META_FIELDS = [
  "daysInPeriod",
  "daysActive",
  "swipeLikesTotal",
  "swipePassesTotal",
  "matchesTotal",
  "messagesSentTotal",
  "messagesReceivedTotal",
  "appOpensTotal",
  "likeRate",
  "matchRate",
  "swipesPerDay",
  "conversationCount",
  "conversationsWithMessages",
  "ghostedCount",
  "averageResponseTimeSeconds",
  "meanResponseTimeSeconds",
  "medianConversationDurationDays",
  "longestConversationDays",
  "averageMessagesPerConversation",
  "medianMessagesPerConversation",
] as const;

const EVENT_FIELDS = ["name", "type"] as const;

function pick<T extends object, K extends keyof T>(
  row: T,
  keys: readonly K[],
): Pick<T, K> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- built from exactly these keys
  return Object.fromEntries(keys.map((key) => [key, row[key]])) as Pick<T, K>;
}

/**
 * The day alone: an exact time could match the file to one account. Rounded,
 * because a day picked in Oslo is stored as 22:00 or 23:00 the evening before.
 */
const day = (date: Date) =>
  new Date(date.getTime() + 12 * 60 * 60 * 1000).toISOString().slice(0, 10);

type Source = {
  profile: Pick<
    TinderProfile,
    | (typeof PROFILE_FIELDS)[number]
    | "createDate"
    | "firstDayOnApp"
    | "lastDayOnApp"
  >;
  usage: Pick<TinderUsage, (typeof USAGE_FIELDS)[number]>[];
  meta: Pick<ProfileMeta, (typeof META_FIELDS)[number] | "from" | "to">;
  events: Pick<
    Event,
    (typeof EVENT_FIELDS)[number] | "startDate" | "endDate"
  >[];
};

/** What the export script writes. */
export function toDemoJson({ profile, usage, meta, events }: Source) {
  return {
    profile: {
      ...pick(profile, PROFILE_FIELDS),
      createDate: day(profile.createDate),
      firstDayOnApp: day(profile.firstDayOnApp),
      lastDayOnApp: day(profile.lastDayOnApp),
    },
    meta: {
      ...pick(meta, META_FIELDS),
      from: day(meta.from),
      to: day(meta.to),
    },
    usage: usage.map((row) => pick(row, USAGE_FIELDS)),
    events: events.map((event) => ({
      ...pick(event, EVENT_FIELDS),
      startDate: day(event.startDate),
      endDate: event.endDate && day(event.endDate),
    })),
  };
}

export type DemoJson = ReturnType<typeof toDemoJson>;

export type DemoData = {
  profile: TinderInsightsProfile & { usage: TinderUsage[] };
  events: Event[];
};

const DEMO_ID = "demo";

/** Turns the file back into the rows the insights components take. */
export function fromDemoJson(json: DemoJson): DemoData {
  const createDate = new Date(json.profile.createDate);
  return {
    profile: {
      ...json.profile,
      tinderId: DEMO_ID,
      createDate,
      firstDayOnApp: new Date(json.profile.firstDayOnApp),
      lastDayOnApp: new Date(json.profile.lastDayOnApp),
      computed: false,
      ageAtLastUsage: json.profile.ageAtUpload,
      activeTime: null,
      genderStr: "",
      bio: null,
      city: null,
      country: null,
      region: null,
      userInterests: null,
      interests: null,
      descriptors: null,
      instagramConnected: false,
      spotifyConnected: false,
      jobTitle: null,
      jobTitleDisplayed: null,
      company: null,
      companyDisplayed: null,
      school: null,
      schoolDisplayed: null,
      college: null,
      jobsRaw: null,
      schoolsRaw: null,
      educationLevel: null,
      ageFilterMin: null,
      ageFilterMax: null,
      interestedIn: "UNKNOWN",
      interestedInStr: "",
      genderFilter: "UNKNOWN",
      genderFilterStr: "",
      profileMeta: [
        {
          ...json.meta,
          id: DEMO_ID,
          tinderProfileId: DEMO_ID,
          hingeProfileId: null,
          from: new Date(json.meta.from),
          to: new Date(json.meta.to),
          computedAt: createDate,
          // The file has no message text, so no real-conversation estimate.
          realConversationsStatus: null,
          realConversationsCount: null,
          realConversationsUnclearCount: null,
          realConversationsAttempts: 0,
          realConversationsClaimedAt: null,
          realConversationsVersion: null,
          realConversationsComputedAt: null,
        },
      ],
      usage: json.usage.map((row) => ({
        ...row,
        dateStamp: new Date(row.dateStampRaw),
        tinderProfileId: DEMO_ID,
        userAgeThisDay: json.profile.ageAtUpload,
      })),
    },
    events: json.events.map((event, i) => {
      const startDate = new Date(event.startDate);
      return {
        ...event,
        id: `${DEMO_ID}-event-${i}`,
        startDate,
        endDate: event.endDate ? new Date(event.endDate) : null,
        locationId: null,
        userId: DEMO_ID,
        createdAt: startDate,
        updatedAt: startDate,
      };
    }),
  };
}
