"use client";

import Link from "next/link";
import type * as React from "react";
import {
  BarChart3,
  Briefcase,
  CalendarHeart,
  Columns2,
  Heart,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Plus,
  Sparkles,
  Trophy,
} from "lucide-react";

import { AppLogo } from "@/components/AppLogo";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";

/**
 * The app's navigation, shared by the /app sidebar and the marketing hero's
 * picture of the app, so the two can't drift apart.
 */

type NavItem = {
  label: string;
  icon: React.ComponentType;
  /** No href means the page doesn't exist yet: shown with a Soon badge. */
  href?: string;
  /** Opens a panel or dialog over the page instead of navigating. */
  action?: "chat" | "events";
  /** Overrides the default "path starts with href" active check. */
  activeWhen?: (pathname: string) => boolean;
  tail?: string;
};

export type AppNavGroup = { label?: string; items: NavItem[] };

/** An uploaded app: `null` means none uploaded, `undefined` not known yet. */
type UploadedApp = { href: string; matches?: number } | null | undefined;

const TinderLogo = () => <AppLogo app="tinder" />;
const HingeLogo = () => <AppLogo app="hinge" />;
const RayaLogo = () => <AppLogo app="raya" />;

const nf = new Intl.NumberFormat("en-US");

function appItem(
  label: string,
  icon: NavItem["icon"],
  app: UploadedApp,
  uploadHref: string,
): NavItem {
  if (app === null) return { label, icon, href: uploadHref, tail: "Upload" };
  return {
    label,
    icon,
    href: app?.href ?? uploadHref,
    tail: app?.matches != null ? nf.format(app.matches) : undefined,
  };
}

export function appNavGroups({
  tinder,
  hinge,
  raya,
}: {
  tinder: UploadedApp;
  hinge: UploadedApp;
  raya: UploadedApp;
}): AppNavGroup[] {
  const uploaded = [tinder, hinge, raya].filter((app) => app != null);
  return [
    {
      items: [
        { label: "Dashboard", icon: LayoutDashboard, href: "/app/dashboard" },
        { label: "Ask SwipeStats", icon: Sparkles, action: "chat" },
      ],
    },
    {
      label: "Insights",
      items: [
        ...(uploaded.length > 1
          ? [
              {
                label: "All apps",
                icon: Layers,
                href: "/app/insights/all",
                tail: uploaded.every((app) => app.matches != null)
                  ? nf.format(
                      uploaded.reduce(
                        (sum, app) => sum + (app.matches ?? 0),
                        0,
                      ),
                    )
                  : undefined,
              },
            ]
          : []),
        appItem("Tinder", TinderLogo, tinder, "/upload/tinder"),
        appItem("Hinge", HingeLogo, hinge, "/upload/hinge"),
        // Raya is listed once uploaded; until then "Add an app" covers it.
        ...(raya ? [appItem("Raya", RayaLogo, raya, "/upload/raya")] : []),
        {
          label: "Add an app",
          icon: Plus,
          href: "/upload",
          // Tinder and Hinge light up their own row on their upload page.
          activeWhen: (p) =>
            p === "/upload" ||
            p.startsWith("/upload/raya") ||
            p.startsWith("/upload/bumble"),
        },
      ],
    },
    {
      label: "Tools",
      items: [
        {
          label: "Profile Compare",
          icon: Columns2,
          href: "/app/profile-compare",
          activeWhen: (p) =>
            p === "/app/profile-compare" ||
            p.startsWith("/app/profile-compare/prc_"),
        },
        {
          label: "Photos",
          icon: ImageIcon,
          href: "/app/profile-compare/photos",
        },
        { label: "Life events", icon: CalendarHeart, action: "events" },
        {
          label: "SwipeRank",
          icon: Trophy,
          href: "/app/swipe-rank",
          tail: SWIPE_RANK_LIVE ? "Beta" : "Soon",
        },
        {
          label: "Love Stories",
          icon: Heart,
          href: "/app/love-stories",
          tail: "Soon",
        },
      ],
    },
    {
      label: "Dating services",
      items: [
        { label: "Services", icon: Briefcase, href: "/dating-services" },
        ...(SWIPE_RANK_LIVE
          ? [
              {
                label: "SwipeRank board",
                icon: BarChart3,
                href: "/leaderboard",
              },
            ]
          : []),
      ],
    },
  ];
}

function isActive(pathname: string, item: NavItem) {
  if (item.activeWhen) return item.activeWhen(pathname);
  const href = item.href?.split("?")[0];
  if (!href) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The logo row. With `href` unset it is a picture, not a link. */
export function AppNavBrand({ href }: { href?: string }) {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          size="lg"
          render={href ? <Link href={href} /> : <div />}
          className="group-data-[collapsible=icon]:p-0! hover:bg-transparent"
        >
          <SwipeStatsMark tile className="size-8! shrink-0" />
          <span className="text-[20px] font-extrabold tracking-[-0.03em] group-data-[collapsible=icon]:hidden">
            SwipeStats
          </span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/**
 * The grouped menu. `inert` renders it as a picture (no links, no focus),
 * for the marketing hero.
 */
export function AppNavMenu({
  groups,
  pathname,
  inert = false,
  onChat,
  onEvents,
  chatOpen = false,
}: {
  groups: AppNavGroup[];
  pathname: string;
  inert?: boolean;
  onChat?: () => void;
  onEvents?: () => void;
  chatOpen?: boolean;
}) {
  return groups.map((group, gi) => (
    <SidebarGroup key={group.label ?? gi}>
      {group.label && (
        <SidebarGroupLabel className="font-mono text-[11px] tracking-[0.08em] uppercase">
          {group.label}
        </SidebarGroupLabel>
      )}
      <SidebarGroupContent>
        <SidebarMenu>
          {group.items.map((item) => {
            const chat = item.action === "chat";
            const active = chat ? chatOpen : isActive(pathname, item);
            const Icon = item.icon;
            const soon = !item.href && !item.action;
            const open = chat ? onChat : onEvents;
            return (
              <SidebarMenuItem key={item.label}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={inert ? undefined : item.label}
                  disabled={!inert && (soon || (!!item.action && !open))}
                  aria-disabled={soon || undefined}
                  onClick={item.action && !inert ? open : undefined}
                  render={
                    inert ? (
                      <div />
                    ) : item.href ? (
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                      />
                    ) : undefined
                  }
                  className="text-muted-foreground data-active:text-foreground data-active:[&>svg]:text-primary font-medium"
                >
                  <Icon />
                  <span>{item.label}</span>
                </SidebarMenuButton>
                {(soon || item.tail) && (
                  <SidebarMenuBadge className="text-muted-foreground font-mono text-[11px] font-medium">
                    {soon ? "Soon" : item.tail}
                  </SidebarMenuBadge>
                )}
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}
