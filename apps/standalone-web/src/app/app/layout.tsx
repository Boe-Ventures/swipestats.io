import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { SidebarInset } from "@/components/ui/sidebar";
import { domain, HydrateClient, prefetch } from "@/domain/server";
import { AUTH_RETURN_TO_HEADER, getSafeInternalPath } from "@/lib/auth-utils";
import { getSession } from "@/server/better-auth/server";
import {
  InsightsChatHeaderButton,
  InsightsChatShell,
} from "@/components/assistant/InsightsChatShell";
import { AppMain } from "./AppMain";
import { AppMobileHeader } from "./AppMobileHeader";
import { AppSidebar } from "./AppSidebar";
import { AppSidebarProvider } from "./AppSidebarProvider";
import { AnonymousUpgradeBanner } from "./dashboard/AnonymousUpgradeBanner";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getSession();

  if (!session?.user) {
    const returnTo = getSafeInternalPath(
      (await headers()).get(AUTH_RETURN_TO_HEADER),
    );
    redirect(
      returnTo ? `/signin?returnTo=${encodeURIComponent(returnTo)}` : "/signin",
    );
  }

  const isAnonymous = session.user.isAnonymous ?? false;
  const sidebarState = (await cookies()).get("sidebar_state")?.value;
  // The sidebar and the dashboard both read the uploaded profiles. Resolve them
  // here so server and client render the same first frame: left to the client,
  // the sidebar starts the fetch before the dashboard hydrates, and the
  // dashboard then hydrates a skeleton over the server's markup.
  await prefetch(
    domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
  );

  return (
    // Fixed frame (same as Homi's workspace shell): the shell is exactly one
    // viewport tall and never scrolls; only the inset scrolls. The sidebar is
    // a separate `fixed h-svh` layer, so if the document scrolled instead, any
    // page taller than its content would scroll on past the sidebar.
    <HydrateClient>
      <InsightsChatShell everywhere>
        <AppSidebarProvider
          defaultOpen={sidebarState !== "false"}
          className="h-dvh overflow-hidden"
        >
          <AppSidebar session={session} />
          <SidebarInset className="dark:bg-background min-h-0 min-w-0 overflow-y-auto bg-gray-50">
            <AppMobileHeader home="/app/dashboard">
              <InsightsChatHeaderButton />
            </AppMobileHeader>
            {isAnonymous && <AnonymousUpgradeBanner />}
            <AppMain>{children}</AppMain>
          </SidebarInset>
        </AppSidebarProvider>
      </InsightsChatShell>
    </HydrateClient>
  );
}
