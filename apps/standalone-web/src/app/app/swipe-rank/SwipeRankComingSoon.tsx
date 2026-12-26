import { RankCard } from "@/app/(marketing)/leaderboard/SwipeRankLanding";
import { ButtonLink } from "@/components/ui/button";

/** What everyone but admins sees until SwipeRank launches. */
export function SwipeRankComingSoon() {
  return (
    <section className="bg-card grid overflow-hidden rounded-[18px] border lg:grid-cols-2">
      <div className="flex flex-col items-start justify-center p-6 sm:p-10">
        <p className="ss-label ss-label-rose">SwipeRank · Coming soon</p>
        <h1 className="mt-4 text-[34px] leading-[1.05] font-bold tracking-[-0.035em] text-balance sm:text-[44px]">
          Is your match rate any good?
        </h1>
        <p className="ss-body mt-4 max-w-md">
          Soon you&apos;ll see your Tinder match rate next to everyone
          else&apos;s on SwipeStats, with a new board every month.
        </p>
        <ButtonLink href="/leaderboard" variant="outline" className="mt-7">
          How it works
        </ButtonLink>
      </div>
      <div className="bg-muted/50 flex items-center justify-center p-6 sm:p-10">
        <RankCard />
      </div>
    </section>
  );
}
