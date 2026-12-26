import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import type { TinderInsightsProfile } from "@/app/app/insights/tinder/[tinderId]/TinderProfileProvider";
import { getSession } from "@/server/better-auth/server";
import { db } from "@/server/db";
import { tinderProfileTable } from "@/server/db/schema";

import { SharedTinderInsights } from "../../_components/SharedInsights";

type Props = { params: Promise<{ tinderId: string }> };

// Stats only. Who the person is (bio, work, school, place, photos, what they
// look for) never leaves the server for a shared link.
const getSharedProfile = cache((tinderId: string) =>
  db.query.tinderProfileTable.findFirst({
    where: eq(tinderProfileTable.tinderId, tinderId),
    columns: {
      userId: true,
      tinderId: true,
      firstDayOnApp: true,
      lastDayOnApp: true,
      daysInProfilePeriod: true,
    },
    with: { profileMeta: true },
  }),
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await getSharedProfile((await params).tinderId);
  const meta = profile?.profileMeta[0];
  const n = (value: number) => value.toLocaleString("en-US");
  const title = meta
    ? `${n(meta.matchesTotal)} Tinder matches from ${n(meta.swipeLikesTotal + meta.swipePassesTotal)} swipes`
    : "Tinder stats";
  const description =
    "Swipes, matches and conversations as charts on SwipeStats.";
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, images: ["/SwipeStats-og.png"] },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/SwipeStats-og.png"],
    },
  };
}

export default async function SharedTinderInsightsPage({ params }: Props) {
  const { tinderId } = await params;
  const [row, session] = await Promise.all([
    getSharedProfile(tinderId),
    getSession(),
  ]);
  if (!row) notFound();

  const { userId, ...stats } = row;
  const isOwner = !!session?.user && session.user.id === userId;

  // The insights components take a whole profile; everything personal is blank.
  const profile: TinderInsightsProfile = {
    ...stats,
    computed: false,
    ageAtUpload: 0,
    ageAtLastUsage: 0,
    createDate: stats.firstDayOnApp,
    createDateSource: null,
    activeTime: null,
    gender: "UNKNOWN",
    genderStr: "",
    bio: null,
    city: null,
    country: null,
    region: null,
    userInterests: null,
    interests: null,
    descriptors: null,
    instagramConnected: false,
    spotifyConnected: false,
    jobTitle: null,
    jobTitleDisplayed: null,
    company: null,
    companyDisplayed: null,
    school: null,
    schoolDisplayed: null,
    college: null,
    jobsRaw: null,
    schoolsRaw: null,
    educationLevel: null,
    ageFilterMin: null,
    ageFilterMax: null,
    interestedIn: "UNKNOWN",
    interestedInStr: "",
    genderFilter: "UNKNOWN",
    genderFilterStr: "",
  };

  return (
    <SharedTinderInsights
      profile={profile}
      ownerHref={isOwner ? `/app/insights/tinder/${tinderId}` : null}
    />
  );
}
