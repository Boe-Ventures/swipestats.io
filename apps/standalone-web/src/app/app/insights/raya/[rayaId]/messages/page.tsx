import type { Metadata } from "next";

import { MessagesPage } from "@/app/app/insights/_messages/MessagesPage";

export const metadata: Metadata = {
  title: "Your Raya messages",
  robots: { index: false, follow: false },
};

export default async function RayaMessagesPage({
  params,
}: {
  params: Promise<{ rayaId: string }>;
}) {
  const { rayaId } = await params;
  return <MessagesPage app="raya" profileId={rayaId} />;
}
