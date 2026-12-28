import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { marketingButton } from "./marketing-ui";

const HOMI_UTM =
  "utm_source=swipestats&utm_medium=homepage_about&utm_campaign=creator_crosspromo";
const HOMI_LANDING = `https://www.homi.so/?${HOMI_UTM}`;
const HOMI_STORY = `https://www.homi.so/blog/leaving-billion-dollar-startup-for-homi?${HOMI_UTM}`;

function Founder() {
  return (
    <div className="grid items-center gap-x-20 gap-y-12 lg:grid-cols-2">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl lg:aspect-[6/5]">
        <Image
          src="/images/marketing/founder2.png"
          alt="Kristian Elset Bø, founder of SwipeStats, with colored powder on his face"
          fill
          sizes="(max-width: 1024px) 100vw, 600px"
          className="object-cover object-[78%_50%]"
        />
      </div>
      <div className="flex flex-col gap-6">
        <p className="ss-label ss-label-rose">About SwipeStats</p>
        <h2 className="ss-title">Empowering insight through data.</h2>
        <p className="ss-lede">
          See and understand your own dating trends, and compare them with
          people worldwide.
        </p>
        <p className="ss-body">
          SwipeStats is fully open source.{" "}
          <a
            href="https://github.com/Boe-Ventures/swipestats.io"
            target="_blank"
            rel="noopener noreferrer"
            className="ss-link"
          >
            Read the code
          </a>{" "}
          or help build it.
        </p>
        <figure className="border-border m-0 mt-2 flex flex-col gap-4 border-t pt-7">
          <blockquote className="text-foreground m-0 text-[20px] leading-[30px] font-medium tracking-[-0.01em] text-pretty">
            &ldquo;It started as a weekend project born out of curiosity and a
            love for data. I never imagined it would reach thousands of people
            worldwide.&rdquo;
          </blockquote>
          <figcaption className="text-muted-foreground text-[15px]">
            <span className="text-foreground font-semibold">
              Kristian Elset Bø
            </span>
            , founder
          </figcaption>
        </figure>
      </div>
    </div>
  );
}

/** Homi keeps its own blue, so it reads as a sister product and not a feature. */
function HomiCard() {
  return (
    <div className="grid overflow-hidden rounded-3xl border border-[#CFE3FF] bg-[#F1F7FF] lg:grid-cols-2 dark:border-[#1E3A5F] dark:bg-[#0E1B2C]">
      <div className="flex flex-col items-start gap-5 p-8 sm:p-12">
        <div className="flex items-center gap-3">
          <Image
            src="/images/cross-promo/homi-logo.svg"
            alt=""
            width={32}
            height={32}
            className="size-8"
          />
          <span className="text-muted-foreground text-[15px] font-medium">
            Homi, also from Boe Ventures
          </span>
        </div>
        <h3 className="ss-heading text-[32px] leading-[38px] text-balance">
          House hunting, but with a memory.
        </h3>
        <p className="ss-body max-w-[460px]">
          Homi brings the same clarity to finding a place to live. Save
          listings, compare tradeoffs and keep everyone&apos;s notes together.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-4">
          <a
            href={HOMI_LANDING}
            target="_blank"
            rel="noopener noreferrer"
            className={marketingButton({
              variant: "bare",
              className:
                "bg-[#1766DA] text-white hover:bg-[#1257BD] hover:text-white",
            })}
          >
            Visit Homi
            <ArrowUpRight className="size-4" aria-hidden />
          </a>
          <a
            href={HOMI_STORY}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[15px] font-semibold text-[#1766DA] underline-offset-4 hover:underline dark:text-[#7AB7FF]"
          >
            Why Homi exists
          </a>
        </div>
      </div>
      <div className="relative min-h-[260px] max-lg:mx-8 max-sm:min-h-[200px] lg:min-h-[380px]">
        <Image
          src="/images/cross-promo/homi-collections.webp"
          alt="Homi showing saved home searches in New York, Oslo, Sydney and San Francisco"
          fill
          sizes="(max-width: 1024px) 100vw, 720px"
          className="rounded-t-2xl border border-[#CFE3FF] object-cover object-left-top lg:top-12! lg:h-[calc(100%-48px)]! lg:rounded-tr-none lg:border-r-0 dark:border-[#1E3A5F]"
        />
      </div>
    </div>
  );
}

export function AboutBand() {
  return (
    <section
      id="about"
      className="border-border scroll-mt-20 border-t py-28 max-[720px]:py-16"
    >
      <div className="ss-wrap flex flex-col gap-20 max-[720px]:gap-14">
        <Founder />
        <HomiCard />
      </div>
    </section>
  );
}
