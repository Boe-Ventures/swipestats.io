import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getSession } from "@/server/better-auth/server";
import { db } from "@/server/db";
import { hingeProfileTable } from "@/server/db/schema";

import { SharedHingeInsights } from "../../_components/SharedInsights";

export const metadata: Metadata = {
  title: "Hinge stats",
  robots: { index: false, follow: false },
};

export default async function SharedHingeInsightsPage({
  params,
}: {
  params: Promise<{ hingeId: string }>;
}) {
  const { hingeId } = await params;
  const [profile, session] = await Promise.all([
    db.query.hingeProfileTable.findFirst({
      where: eq(hingeProfileTable.hingeId, hingeId),
      columns: { userId: true },
    }),
    getSession(),
  ]);
  if (!profile) notFound();
  const isOwner = !!session?.user && session.user.id === profile.userId;

  return (
    <SharedHingeInsights
      hingeId={hingeId}
      ownerHref={isOwner ? `/app/insights/hinge/${hingeId}` : null}
    />
  );
}
