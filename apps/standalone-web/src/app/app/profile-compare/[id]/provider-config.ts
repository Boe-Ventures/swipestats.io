import { Ghost, Heart, Hexagon, House, Users } from "lucide-react";
import type { ComponentType } from "react";

import type { DataProvider } from "@/server/db/schema";
import { MAX_PROFILE_PHOTOS } from "@/lib/profile-compare/profile-fields";
import { RayaIcon, TinderIcon } from "./brand-icons";

export const DISPLAY_MODES = ["stack", "flow", "platform"] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];

/** Accepts both lucide icons and our inline brand-icon SVG components. */
export type ProviderIcon = ComponentType<{ className?: string }>;

export interface ProviderConfig {
  name: string;
  brandColor: string;
  secondaryColor: string;
  accentColor: string;
  /** Vector glyph (lucide or inline brand SVG), drawn white on the brand chip. */
  icon: ProviderIcon;
  /**
   * Optional raster brand icon that already has an on-brand background baked in
   * (e.g. Hinge white-on-dark, Bumble dark-on-yellow). When set, the chip
   * renders this image full-bleed instead of `icon` on a colored background.
   */
  iconImage?: string;
  /** The app has no bio, so the card hides the field unless one is already set. */
  noBio?: boolean;
  defaultDisplayMode: DisplayMode;
  supportedModes: DisplayMode[];
  description: string;
}

export const PROVIDER_CONFIGS: Record<DataProvider, ProviderConfig> = {
  TINDER: {
    name: "Tinder",
    brandColor: "#FF6B6B", // Tinder red/pink
    secondaryColor: "#FD297B",
    accentColor: "#FF7854",
    icon: TinderIcon,
    defaultDisplayMode: "stack",
    supportedModes: ["stack", "flow", "platform"],
    description: "Swipe-based dating - stack view recommended",
  },
  HINGE: {
    name: "Hinge",
    brandColor: "#9D4EDD", // Hinge purple
    secondaryColor: "#7209B7",
    accentColor: "#B185DB",
    icon: House,
    iconImage: "/images/brand/hinge.jpg",
    noBio: true,
    defaultDisplayMode: "flow",
    supportedModes: ["flow", "stack", "platform"],
    description: "Profile-based dating - flow view recommended",
  },
  BUMBLE: {
    name: "Bumble",
    brandColor: "#FFD200", // Bumble yellow
    secondaryColor: "#FFA500",
    accentColor: "#FFE55C",
    icon: Hexagon,
    iconImage: "/images/brand/bumble.jpg",
    defaultDisplayMode: "flow",
    supportedModes: ["flow", "stack", "platform"],
    description: "Women make the first move",
  },
  GRINDR: {
    name: "Grindr",
    brandColor: "#FFCE00", // Grindr yellow
    secondaryColor: "#FF9900",
    accentColor: "#FFE066",
    icon: Heart,
    defaultDisplayMode: "stack",
    supportedModes: ["stack", "flow", "platform"],
    description: "LGBTQ+ dating app",
  },
  BADOO: {
    name: "Badoo",
    brandColor: "#6F5CF8", // Badoo purple
    secondaryColor: "#5A4BD9",
    accentColor: "#8B7FFF",
    icon: Heart,
    defaultDisplayMode: "flow",
    supportedModes: ["stack", "flow", "platform"],
    description: "Social dating network",
  },
  BOO: {
    name: "Boo",
    brandColor: "#7C3AED", // Purple
    secondaryColor: "#6D28D9",
    accentColor: "#9F7AEA",
    icon: Ghost,
    defaultDisplayMode: "flow",
    supportedModes: ["stack", "flow", "platform"],
    description: "Personality-based dating",
  },
  OK_CUPID: {
    name: "OkCupid",
    brandColor: "#0084FF", // OkCupid blue
    secondaryColor: "#006DD9",
    accentColor: "#4DA6FF",
    icon: Heart,
    defaultDisplayMode: "flow",
    supportedModes: ["stack", "flow", "platform"],
    description: "Question-based matching",
  },
  FEELD: {
    name: "Feeld",
    brandColor: "#1A1A1A", // Feeld dark
    secondaryColor: "#2D2D2D",
    accentColor: "#404040",
    icon: Heart,
    defaultDisplayMode: "flow",
    supportedModes: ["stack", "flow", "platform"],
    description: "Open-minded dating",
  },
  RAYA: {
    name: "Raya",
    brandColor: "#000000", // Raya black
    secondaryColor: "#1A1A1A",
    accentColor: "#404040",
    icon: RayaIcon,
    defaultDisplayMode: "stack",
    supportedModes: ["stack", "flow", "platform"],
    description: "Membership-based dating",
  },
};

/** Photo slots per app, as the apps allow them. */
const MAX_PHOTOS: Partial<Record<DataProvider, number>> = {
  TINDER: 9,
  RAYA: MAX_PROFILE_PHOTOS,
};

export function maxPhotosFor(provider: DataProvider | "FRIEND"): number {
  return provider === "FRIEND" ? 6 : (MAX_PHOTOS[provider] ?? 6);
}

export function getProviderConfig(
  provider: DataProvider | "FRIEND",
): ProviderConfig {
  if (provider !== "FRIEND") return PROVIDER_CONFIGS[provider];

  // FRIEND columns get a default config; their title is used for display.
  return {
    name: "Friend",
    brandColor: "#6366F1", // Indigo
    secondaryColor: "#4F46E5",
    accentColor: "#818CF8",
    icon: Users,
    defaultDisplayMode: "flow",
    supportedModes: ["flow", "stack", "platform"],
    description: "Friend-curated profile",
  };
}
