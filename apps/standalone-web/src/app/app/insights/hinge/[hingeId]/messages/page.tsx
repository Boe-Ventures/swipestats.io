import type { Metadata } from "next";

import { MessagesPage } from "@/app/app/insights/_messages/MessagesPage";

export const metadata: Metadata = {
  title: "Your Hinge messages",
  robots: { index: false, follow: false },
};

export default async function HingeMessagesPage({
  params,
}: {
  params: Promise<{ hingeId: string }>;
}) {
  const { hingeId } = await params;
  return <MessagesPage app="hinge" profileId={hingeId} />;
}
