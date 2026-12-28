import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { InsightsChatShell } from "@/components/assistant/InsightsChatShell";
import { SidebarInset } from "@/components/ui/sidebar";
import { domain, HydrateClient, prefetch } from "@/domain/server";
import { getSession } from "@/server/better-auth/server";

import { AppMain } from "../app/AppMain";
import { AppMobileHeader } from "../app/AppMobileHeader";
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
            <AppMobileHeader home={session?.user ? "/app/dashboard" : "/"} />
            <AppMain>{children}</AppMain>
            {!session?.user && <StartGuestAccount />}
          </SidebarInset>
        </AppSidebarProvider>
      </InsightsChatShell>
    </HydrateClient>
  );
}
