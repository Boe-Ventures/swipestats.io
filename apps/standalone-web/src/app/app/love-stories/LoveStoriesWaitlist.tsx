"use client";
import { CircleCheck, Lock, MessageCircle, PenLine } from "lucide-react";
import { NewsletterSignup } from "@/app/(marketing)/_components/NewsletterSignup";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";

const FEATURES = [
  { icon: PenLine, text: "Start with a name. No upload needed." },
  { icon: Lock, text: "Private to your account." },
  { icon: MessageCircle, text: "Write by hand, or tell Claude or ChatGPT." },
];

const PEOPLE = [
  { name: "Mira", note: "2 dates", color: "bg-[#eadbcb]", open: true },
  { name: "Rowan", note: "Summer 2024", color: "bg-[#dbe3d6]" },
  { name: "Alex", note: "Just matched", color: "bg-[#e4dce8]" },
];

/** What people without any stories see until Love Stories opens. */
export function LoveStoriesWaitlist() {
  return (
    <section className="bg-card grid overflow-hidden rounded-[18px] border lg:grid-cols-2">
      <div className="flex flex-col justify-center p-6 sm:p-10">
        <p className="ss-label ss-label-rose">Love Stories · Coming soon</p>
        <h1 className="mt-4 text-[34px] leading-[1.05] font-bold tracking-[-0.035em] text-balance sm:text-[44px]">
          Remember the people, not just the matches.
        </h1>
        <p className="ss-body mt-4 max-w-md">
          A private journal for the people you meet, the dates you go on and
          what they meant to you.
        </p>
        <NewsletterSignup
          topic="newsletter-product-updates"
          source="love_stories_waitlist"
          buttonLabel="Tell me when it opens"
          loadingLabel="Saving..."
          placeholder="Your email"
          formClassName="mt-7 max-w-md"
          groupClassName="flex flex-col gap-2 sm:flex-row lg:max-xl:flex-col"
          inputWrapClassName="min-w-0 sm:flex-1 lg:max-xl:flex-none"
          inputClassName="border-input bg-background placeholder:text-muted-foreground focus:border-primary h-11 rounded-[10px] border px-3 text-base focus:outline-none"
          buttonClassName="bg-primary text-primary-foreground hover:bg-primary/90 h-11 flex-none rounded-[10px] px-4 text-sm font-semibold transition"
          errorClassName="text-destructive mt-2 text-sm"
          footer={
            <p className="text-muted-foreground mt-2.5 text-xs">
              You&apos;ll get SwipeStats product updates too. Unsubscribe any
              time.
            </p>
          }
          renderSuccess={() => (
            <p
              role="status"
              className="bg-muted/60 mt-7 flex max-w-md items-center gap-2.5 rounded-[10px] px-4 py-3 text-sm font-medium"
            >
              <CircleCheck className="text-primary size-5 flex-none" />
              You&apos;re on the list. We&apos;ll email you when it opens.
            </p>
          )}
        />
        <ul className="mt-8 flex flex-col gap-3 border-t pt-6">
          {FEATURES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm">
              <Icon className="text-primary size-4 flex-none" />
              {text}
            </li>
          ))}
        </ul>
      </div>
      <JournalPicture />
    </section>
  );
}

/** The journal itself, on its own paper in light and dark mode. */
function JournalPicture() {
  return (
    <div
      aria-hidden
      className="flex flex-col justify-center gap-4 bg-[#f7f4ee] p-6 text-[#302e2b] sm:p-10"
    >
      <div className="grid grid-cols-3 gap-2">
        {PEOPLE.map(({ name, note, color, open }) => (
          <div
            key={name}
            className={cn(
              "flex flex-col items-center gap-2 rounded-2xl px-2 py-4 text-center",
              open && "bg-white ring-1 ring-[#ded9d0]",
            )}
          >
            <span
              className={cn(
                "grid size-12 place-items-center rounded-full font-serif text-xl",
                color,
              )}
            >
              {name[0]}
            </span>
            <span>
              <span className="block text-sm font-medium">{name}</span>
              <span className="block text-xs text-[#756b60]">{note}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-white p-6 ring-1 ring-[#ded9d0] sm:p-7">
        <div className="flex justify-between gap-3 text-xs text-[#756b60]">
          <span>November 8</span>
          <span>Second date</span>
        </div>
        <p className="mt-3 font-serif text-[26px] leading-tight">
          The long way home
        </p>
        <p className="mt-3 text-[15px] leading-7">
          Dinner at eight. We took the long way home because neither of us
          wanted to leave just yet.
        </p>
        <p className="mt-5 border-l-2 border-[#b88170] pl-4 text-sm leading-6 text-[#756b60]">
          Easy conversation. I want to see her again.
        </p>
      </div>
    </div>
  );
}

/** Shown when the account's stories could not be checked. */
export function LoveStoriesUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="bg-card rounded-[18px] border p-6 text-sm" role="alert">
      <p className="font-semibold">Couldn&apos;t load your stories.</p>
      <Button size="sm" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
