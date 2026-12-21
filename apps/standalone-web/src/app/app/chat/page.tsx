import { redirect } from "next/navigation";
import { getSession } from "@/server/better-auth/server";
import { ChatWorkspace } from "./ChatWorkspace";
export const metadata = {
  title: "Ask SwipeStats",
  description:
    "A little clarity for your dating life. Explore your data with SwipeStats.",
};
export default async function ChatPage() {
  const session = await getSession();
  if (!session?.user || session.user.isAnonymous)
    redirect("/signin?returnTo=%2Fapp%2Fchat");
  return <ChatWorkspace />;
}
