import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";

import { InsightsChatShell } from "@/components/assistant/InsightsChatShell";
import { SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { domain, HydrateClient, prefetch } from "@/domain/server";
import { getSession } from "@/server/better-auth/server";

import { AppMain } from "../app/AppMain";
import { AppSidebar } from "../app/AppSidebar";
import { AppSidebarProvider } from "../app/AppSidebarProvider";
import { StartGuestAccount } from "./upload/_components/StartGuestAccount";

/**
 * The app shell for pages that people reach before they have an account,
 * such as the upload flow. Unlike `/app`, it never redirects to sign-in: a
 * visitor without a session gets a guest account as they enter.
 */
export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSession();
  const sidebarState = (await cookies()).get("sidebar_state")?.value;
  if (session?.user) {
    await prefetch(
      domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
    );
  }

  return (
    <HydrateClient>
      <InsightsChatShell everywhere={!!session?.user}>
        <AppSidebarProvider
          defaultOpen={sidebarState !== "false"}
          className="h-dvh overflow-hidden"
        >
          <AppSidebar session={session?.user ? session : null} />
          <SidebarInset className="dark:bg-background min-h-0 min-w-0 overflow-y-auto bg-gray-50">
            <header className="bg-background/90 sticky top-0 z-20 flex h-14 items-center gap-3 border-b px-4 backdrop-blur md:hidden">
              <SidebarTrigger />
              <Link
                href={session?.user ? "/app/dashboard" : "/"}
                className="flex items-center gap-2"
              >
                <SwipeStatsMark tile className="size-6 shrink-0" />
                <span className="text-[15px] font-extrabold tracking-[-0.03em]">
                  SwipeStats
                </span>
              </Link>
            </header>
            <AppMain>{children}</AppMain>
            {!session?.user && <StartGuestAccount />}
          </SidebarInset>
        </AppSidebarProvider>
      </InsightsChatShell>
    </HydrateClient>
  );
}
