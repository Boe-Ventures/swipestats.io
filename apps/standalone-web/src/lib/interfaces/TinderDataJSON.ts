/* eslint-disable @typescript-eslint/no-redundant-type-constituents */
import type { DateValueMap, DateString } from "./utilInterfaces";

export interface SwipestatsProfilePayload {
  tinderId: string;
  anonymizedTinderJson: AnonymizedTinderDataJSON;
}

// New photo format used in newer Tinder data exports (2025+)
export interface TinderPhoto {
  id: string;
  created_at: string;
  type: string;
  url: string;
  updated_at: string;
  selfie_verified?: boolean;
  prompt_id: string | null;
  prompt_text?: string | null;
  filename: string;
  fb_id?: string;
}

/** Photo shape retained in the strict public upload contract. */
export interface AnonymizedTinderPhoto {
  extra?: Record<string, unknown>;
  type?: string;
  url: string;
  /** Our stored face-blurred copy, for a photo sent with its original. */
  blurredUrl?: string;
  prompt_text?: string | null;
}

export type TinderPhotoData = TinderPhoto | AnonymizedTinderPhoto;

export interface AnonymizedTinderDataJSON {
  Usage: Usage;
  User: AnonymizedTinderUser;
  Messages: TinderJsonMatch[];
  Photos: string[] | AnonymizedTinderPhoto[];
  /** Export fields we do not read yet. See `src/lib/upload/saved-extras.ts`. */
  extra?: Record<string, unknown>;
}

export interface Usage {
  app_opens: DateValueMap;
  swipes_likes?: DateValueMap;
  swipes_passes?: DateValueMap;
  superlikes?: DateValueMap;
  matches?: DateValueMap;
  messages_sent?: DateValueMap;
  messages_received?: DateValueMap;
  advertising_id?: Record<string, string>;
  idfa?: Record<string, string>;
}
export const TinderJsonGenderValues = [
  "M",
  "F",
  "Other",
  "More",
  "Unknown",
] as const;
export type TinderJsonGender = (typeof TinderJsonGenderValues)[number];

interface Descriptor {
  // Known descriptor types found in real data (as of 2026-01):
  // Lifestyle: "Smoking", "Drinking", "Workout", "Dietary Preference", "Sleeping Habits", "Social Media"
  // Personal: "Zodiac", "Height", "Personality Type", "Education"
  // Languages: "Languages I Know"
  // Relationship: "Looking for", "Relationship Type", "Relationship Goals", "Love Style", "Communication Style", "Family Plans"
  // Pets: "Pets"
  // Legacy: "Basics" (appears in older exports, contains mixed data like zodiac, education, vaccination status, personality type, family plans)
  // Legacy: "Lifestyle" (appears in older exports, contains drinking/smoking data)
  name: string;

  // Example choices by category:
  // Smoking: "Non-smoker", "Trying to quit"
  // Drinking: "Socially on weekends", "Sober curious", "On special occasions"
  // Workout: "Everyday", "Often", "Never"
  // Dietary Preference: "Vegetarian", "Omnivore", "Other"
  // Sleeping Habits: "Early bird", "Night owl", "In a spectrum"
  // Social Media: "Socially active", "Passive scroller"
  // Zodiac: "Aries", "Leo", "Virgo", "Gemini", "Scorpio", "Capricorn", etc.
  // Height: "158 cm", "178 cm", "180 cm", "181 cm", "182 cm", "6' 2"", etc.
  // Personality Type: "ENTP", "ESFJ", "ISTP", "ENTJ", etc. (MBTI types)
  // Education: "High School", "In College", "Bachelors", "Masters"
  // Languages I Know: "English", "Spanish", "French", "German", "Norwegian", "Polish", "Persian", "Swedish", etc.
  // Looking for: "Long-term partner", "Long-term, open to short", "Short-term, open to long"
  // Relationship Type: "Monogamy"
  // Love Style: "Touch", "Time together", "Thoughtful gestures"
  // Communication Style: "Better in person"
  // Family Plans: "Not sure yet", "I want children"
  // Pets: "Cat", "Don't have but love"
  // Basics (legacy): Mixed values like "Scorpio", "Masters", "I want children", "Vaccinated", "ENTJ"
  choices: string[];

  visibility: string; // "public" - all observed descriptors have been public
}

export interface AnonymizedTinderUser {
  active_time?: DateString;
  age_filter_max?: number;
  age_filter_min?: number;
  birth_date: DateString;
  create_date: DateString;
  /** True only when SwipeStats inferred create_date from observed app opens. */
  create_date_inferred?: boolean;
  gender: TinderJsonGender;
  gender_filter: TinderJsonGender;
  interested_in: TinderJsonGender;
  bio?: string;
  city?: City | string;
  education?: string;
  jobs?: Job[];
  schools?: School[];
  user_interests?: string[];
  sexual_orientations?: string[] | string;
  descriptors?: Descriptor[];
  instagram: boolean;
  spotify: boolean;
  country?: { code: string } | string;
}

export type Experiences = Record<string, unknown>;
// export interface Experiences {
//   [key: string]: any;
//   // "Series Name": "Swipe Night",
//   // "Episode 1 Ending": "PHOBE"
//   // "EPISODE 1 Decisions": [
//   // "LIED TO TEX ABOUT BENJY"
//   // "LET BENJY JUMP ALONE"
//   // ]
//   // "Personalized Videos": [
//   // "Swipe Night: KILLER WEEKENS EPISODE 2"
//   // ]
// }

export interface RoomsAndInteractions {
  rooms: {
    role: null;
    is_active: boolean; // almost always true
    is_open: boolean; // almost always true
    room_type: "sync_swipe" | string;
    created_at: string; // not iso date, but close
    interactions: unknown[];
  }[];
}

interface Coords {
  lat: number;
  lon: number;
}

export interface City {
  name: string;
  region?: string;
  coords?: Coords;
}

interface Company {
  displayed: boolean;
  name: string;
}

interface Title {
  displayed: boolean;
  name: string;
}

interface Job {
  company?: Company;
  title?: Title;
}

interface School {
  displayed: boolean;
  name: string;
}

interface Pos2 {
  lat: number;
  lon: number;
}

interface Subscription {
  status: string;
  terms: number;
  product_type: string; // "plus"
  create_date: Date;
  expire_date: Date;
  platform: string; // "apple_store"
  pos: Pos2;
}

export interface Purchases {
  subscription: Subscription[];
  consumable: unknown[];
  boost_tracking: unknown[];
  super_like_tracking: unknown[];
}

interface SpotifyTrack {
  id: string;
  uri: string;
  name: string;
  album: {
    id: string;
    name: string;
    images: {
      url: string;
      width: number;
      height: number;
    }[];
  };
  artists: {
    id: string;
    name: string;
  }[];
  preview_url: string;
  spotify_top_artists: {
    id: string;
    name: string;
    selected: boolean;
  }[];
}

export type Spotify =
  | {
      spotify_connected: boolean;
      // below is only present if spotify_connected is true
      spotify_username?: string;
      spotify_user_type?: "premium" | "free";
      spotify_theme_track?: SpotifyTrack;
      spotify_top_artists?: {
        id: string;
        name: string;
        top_track: SpotifyTrack;
        popularity: number;
      }[];
      spotify_last_updated_at?: string; // date
    }
  | Record<string, never>; // Empty object in newer exports

export interface Message {
  // Zero-based provider-local match reference; not message direction.
  to: number;
  from?: string; // "You" or "Match N" in raw exports; removed from the public blob
  // Set by extraction from `from`: "You" is the uploader, anything else the match.
  sender?: "user" | "match";
  extra?: Record<string, unknown>;
  message?: string; // should maybe clean this from HTML to string. Lot's of "don&rsquo;t"
  sent_date: string; // not iso string, but close "Tue, 30 Nov 2021 05:08:21 GMT" // new Date() actually works well to parse it
  // Undefined is text. Tinder also emits undocumented values such as song,
  // sticker, and tombstone; the transformer maps unknown values to OTHER.
  type?: string | number;
  fixed_height?: string; // url (to gif)
  gif_description?: string; // provider caption for a GIF, when present
  // Raw exports: [{ emoji, count, by: ["You" | "Match N"] }]. The saved blob
  // keeps the same shape with `by` mapped to "user" or "match".
  reactions?: Array<{ emoji: string; count: number; by: string[] }>;
}

export interface TinderJsonMatch {
  match_id: string;
  messages: Message[];
}

// Type guards to detect which format is being used
export function isNewPhotoFormat(
  photos: string[] | TinderPhotoData[],
): photos is TinderPhotoData[] {
  return (
    Array.isArray(photos) &&
    photos.length > 0 &&
    typeof photos[0] === "object" &&
    photos[0] !== null &&
    "url" in photos[0]
  );
}

export function isOldPhotoFormat(
  photos: string[] | TinderPhotoData[],
): photos is string[] {
  return (
    Array.isArray(photos) &&
    (photos.length === 0 || typeof photos[0] === "string")
  );
}
