import type { Metadata } from "next";

import { MessagesPage } from "@/app/app/insights/_messages/MessagesPage";

export const metadata: Metadata = {
  title: "Your Tinder messages",
  robots: { index: false, follow: false },
};

export default async function TinderMessagesPage({
  params,
}: {
  params: Promise<{ tinderId: string }>;
}) {
  const { tinderId } = await params;
  return <MessagesPage app="tinder" profileId={tinderId} />;
}
