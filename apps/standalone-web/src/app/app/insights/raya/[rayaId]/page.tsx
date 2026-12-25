import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";

import { getSession } from "@/server/better-auth/server";
import { db } from "@/server/db";
import { matchTable, rayaProfileTable } from "@/server/db/schema";

import { RayaInsights } from "./RayaInsights";

export const metadata: Metadata = {
  title: "Your Raya Insights",
  robots: { index: false, follow: false },
};

export default async function RayaInsightsPage({
  params,
}: {
  params: Promise<{ rayaId: string }>;
}) {
  const { rayaId } = await params;
  const session = await getSession();
  const profile = await db.query.rayaProfileTable.findFirst({
    where: eq(rayaProfileTable.rayaId, rayaId),
    with: {
      usage: {
        orderBy: (usage, { asc }) => [asc(usage.dateStamp)],
      },
    },
  });

  if (!profile || !session?.user?.id || profile.userId !== session.user.id) {
    notFound();
  }

  const messageDays = await db.query.matchTable.findMany({
    where: eq(matchTable.rayaProfileId, rayaId),
    orderBy: desc(matchTable.initialMessageAt),
    columns: { id: true },
    with: {
      messages: {
        columns: { id: true, sentDate: true, content: true },
        orderBy: (message, { asc }) => [asc(message.order)],
      },
    },
  });

  return (
    <RayaInsights
      usage={profile.usage}
      messageDays={messageDays}
      facts={[
        [
          "Gender",
          profile.genderStr.charAt(0).toUpperCase() +
            profile.genderStr.slice(1),
        ],
        ["Age", String(profile.ageAtUpload)],
        ["Location", profile.residenceLocation ?? "N/A"],
        [
          "Work",
          [profile.occupation, profile.company].filter(Boolean).join(" · ") ||
            "N/A",
        ],
      ]}
    />
  );
}
