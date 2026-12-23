"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronsUpDown, Settings } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AppNavBrand, AppNavMenu, appNavGroups } from "@/components/app-nav";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { useDomain } from "@/domain/react";
import { useSubscription } from "@/hooks/useSubscription";
import type { Session } from "@/server/better-auth/config";

import { useAskSwipeStats } from "@/components/assistant/InsightsChatShell";

import { AddEventDialog } from "./events/AddEventDialog";
import { UserDropdown } from "./UserDropdown";

/**
 * `session` is null for a visitor whose guest account is still being made:
 * the workspace pages (upload) show the same shell before an account exists.
 */
export function AppSidebar({ session }: { session: Session | null }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  // The mobile sheet stays open across client navigation unless closed.
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);
  const domain = useDomain();
  const chat = useAskSwipeStats();
  const [eventsOpen, setEventsOpen] = useState(false);
  const { effectiveTier } = useSubscription();
  const { data: profiles } = useQuery({
    ...domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
    enabled: !!session,
  });

  const tinder = profiles?.tinder[0];
  const hinge = profiles?.hinge[0];
  const raya = profiles?.raya[0];
  // No session means nothing uploaded; a session without data yet is unknown.
  const missing = !session || profiles ? null : undefined;
  const groups = appNavGroups({
    tinder: tinder
      ? {
          href: `/app/insights/tinder/${tinder.tinderId}`,
          matches: tinder.stats?.matchesTotal,
        }
      : missing,
    hinge: hinge
      ? {
          href: `/app/insights/hinge/${hinge.hingeId}`,
          matches: hinge.stats?.matchesTotal ?? undefined,
        }
      : missing,
    raya: raya
      ? {
          href: `/app/insights/raya/${raya.rayaId}`,
          matches: raya.stats.matchesTotal,
        }
      : missing,
  });

  if (!session) {
    return (
      <Sidebar collapsible="icon">
        <SidebarHeader className="flex-row items-center gap-1 px-3 pt-4 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-2 group-data-[collapsible=icon]:px-2">
          <div className="min-w-0 flex-1">
            <AppNavBrand href="/" />
          </div>
          <SidebarTrigger className="text-muted-foreground hidden size-8 md:flex" />
        </SidebarHeader>
        <SidebarContent className="px-1">
          <AppNavMenu groups={groups} pathname={pathname} />
        </SidebarContent>
        <SidebarFooter className="px-3 pb-4">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                render={
                  <Link
                    href={`/signin?returnTo=${encodeURIComponent(pathname)}`}
                  />
                }
              >
                <Avatar className="size-8">
                  <AvatarFallback>G</AvatarFallback>
                </Avatar>
                <span className="flex min-w-0 flex-col gap-0.5 text-left">
                  <span className="truncate text-sm font-medium">Guest</span>
                  <span className="text-muted-foreground font-mono text-[11px] uppercase">
                    Sign in
                  </span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
    );
  }

  const user = session.user;
  const isGuest = user.isAnonymous ?? false;
  const settingsActive = pathname.startsWith("/app/account");
  const displayName = isGuest ? "Guest" : user.name || user.email || "You";
  const initials = isGuest
    ? "G"
    : displayName
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
  const planLabel = isGuest
    ? "Not saved yet"
    : effectiveTier === "FREE"
      ? "Free"
      : effectiveTier === "PLUS"
        ? "SwipeStats+"
        : "Elite";

  return (
    <>
      <Sidebar collapsible="icon">
        {/* Collapsed, the mark and the expand button stack, both visible. */}
        <SidebarHeader className="flex-row items-center gap-1 px-3 pt-4 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-2 group-data-[collapsible=icon]:px-2">
          <div className="min-w-0 flex-1">
            <AppNavBrand href="/app/dashboard" />
          </div>
          <SidebarTrigger className="text-muted-foreground hidden size-8 md:flex" />
        </SidebarHeader>

        <SidebarContent className="px-1">
          <AppNavMenu
            groups={groups}
            pathname={pathname}
            chatOpen={chat?.open}
            onChat={() => {
              setOpenMobile(false);
              if (chat?.open) chat.setOpen(false);
              else chat?.ask();
            }}
            onEvents={() => {
              setOpenMobile(false);
              setEventsOpen(true);
            }}
          />
        </SidebarContent>

        <SidebarFooter className="px-3 pb-4">
          <SidebarMenu>
            {!isGuest && (
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={settingsActive}
                  tooltip="Settings"
                  render={
                    <Link
                      href="/app/account"
                      aria-current={settingsActive ? "page" : undefined}
                    />
                  }
                  className="text-muted-foreground data-active:text-foreground data-active:[&>svg]:text-primary font-medium"
                >
                  <Settings />
                  <span>Settings</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}
            <SidebarMenuItem>
              <UserDropdown
                user={user}
                side="right"
                align="end"
                trigger={
                  <SidebarMenuButton size="lg">
                    <Avatar className="size-8">
                      <AvatarImage
                        src={user.image || undefined}
                        alt={displayName}
                      />
                      <AvatarFallback>{initials}</AvatarFallback>
                    </Avatar>
                    <span className="flex min-w-0 flex-col gap-0.5 text-left">
                      <span className="truncate text-sm font-medium">
                        {displayName}
                      </span>
                      <span
                        className={
                          effectiveTier !== "FREE" && !isGuest
                            ? "text-primary font-mono text-[11px] uppercase"
                            : "text-muted-foreground font-mono text-[11px] uppercase"
                        }
                      >
                        {planLabel}
                      </span>
                    </span>
                    <ChevronsUpDown className="ml-auto" />
                  </SidebarMenuButton>
                }
              />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <AddEventDialog open={eventsOpen} onOpenChange={setEventsOpen} />
    </>
  );
}
