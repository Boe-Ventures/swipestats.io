import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowDown, ArrowUpRight } from "lucide-react";

import { env } from "@/env";
import { cn } from "@/components/ui/lib/utils";
import { marketingButton } from "../_components/marketing-ui";

import { posts as allPosts } from "@velite";
import { UploadCtaBand } from "@/app/(marketing)/_components/UploadCtaBand";
import { BlogIndex } from "./_components/BlogIndex";
import { postMetaLine, toCardData } from "./_components/post-card";

const ogImageUrl = `${env.NEXT_PUBLIC_BASE_URL}/api/og?title=${encodeURIComponent("Dating Advice, Tested Against the Data")}&subtitle=${encodeURIComponent("Statistics, app reviews, prompts, and practical guides from SwipeStats.")}&path=%2Fblog&variant=hero&screenshot=${encodeURIComponent("/images/blog/thumbnails/tinder-statistics.jpg")}`;

const pageDescription =
  "Statistics, app reviews, prompts, and practical guides grounded in what people actually do.";

export const metadata = {
  // Root/marketing title.template appends " | SwipeStats", so don't repeat it here.
  title: "Dating App Data, Guides & Reviews",
  description:
    "Expert insights, data-driven strategies, and actionable advice for improving your online dating success.",
  keywords: [
    "dating app blog",
    "online dating tips",
    "dating app statistics",
    "tinder insights",
    "dating app strategy",
    "data-driven dating",
    "match rate optimization",
    "dating profile tips",
  ],
  openGraph: {
    title: "Dating Advice, Tested Against the Data",
    description:
      "Statistics, app reviews, prompts, and practical guides from SwipeStats.",
    type: "website",
    url: "/blog",
    siteName: "SwipeStats",
    images: [
      {
        url: ogImageUrl,
        width: 1200,
        height: 630,
        alt: "SwipeStats Blog - Data-Driven Dating Insights",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Dating Advice, Tested Against the Data",
    description:
      "Statistics, app reviews, prompts, and practical guides from SwipeStats.",
    images: [ogImageUrl],
    creator: "@SwipeStats",
  },
  alternates: {
    canonical: "/blog",
    types: {
      "application/rss+xml": "/blog/feed.xml",
    },
  },
};

export default function BlogPage() {
  const publishedPosts = allPosts.filter((post) => post.isPublished);
  const sortedPosts = publishedPosts.sort(
    (a, b) =>
      new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );

  // Manually specify featured post slugs (up to 3)
  const FEATURED_SLUGS = [
    "tinder-statistics",
    "free-dating-apps-without-payment",
    "best-hinge-openers",
  ];

  const blogJsonLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "SwipeStats Blog",
    description: pageDescription,
    url: `${env.NEXT_PUBLIC_BASE_URL}/blog`,
    publisher: {
      "@type": "Organization",
      name: "SwipeStats",
      url: env.NEXT_PUBLIC_BASE_URL,
    },
    blogPost: sortedPosts.map((post) => ({
      "@type": "BlogPosting",
      headline: post.h1,
      url: `${env.NEXT_PUBLIC_BASE_URL}/blog/${post.slug}`,
      datePublished: post.publishedAt,
      dateModified: post.updatedAt || post.publishedAt,
    })),
  };

  const featured = FEATURED_SLUGS.map((slug) =>
    sortedPosts.find((post) => post.slug === slug),
  )
    .filter((post): post is NonNullable<typeof post> => post !== undefined)
    .map(toCardData);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(blogJsonLd) }}
      />

      <section className="ss-hero-top">
        <div className="ss-wrap flex flex-col gap-14">
          <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
            <div className="flex max-w-[760px] flex-col gap-7">
              <p className="ss-label ss-label-rose">The SwipeStats blog</p>
              <h1 className="ss-display text-[clamp(44px,5.4vw,80px)]">
                Dating advice, tested against the data.
              </h1>
              <p className="ss-lede">
                Statistics, app reviews, prompts and practical guides, written
                from 12,000+ real Tinder profiles and nearly half a billion
                swipes.
              </p>
            </div>
            <a
              href="#all-posts"
              className="text-foreground inline-flex items-center gap-2 text-[15px] font-semibold hover:underline hover:underline-offset-4"
            >
              Browse all {sortedPosts.length} posts
              <ArrowDown className="size-4" aria-hidden />
            </a>
          </div>
          <div className="grid gap-8 md:grid-cols-3">
            {featured.map((post, i) => (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                className="group flex min-w-0 flex-col gap-[18px]"
              >
                <div className="bg-muted relative aspect-[4/5] overflow-hidden rounded-3xl max-md:aspect-[16/10]">
                  {post.thumbnail && (
                    <Image
                      src={post.thumbnail}
                      alt=""
                      fill
                      priority={i === 0}
                      sizes="(min-width: 768px) 33vw, 100vw"
                      className="object-cover transition-transform duration-400 ease-[cubic-bezier(.2,.7,.2,1)] group-hover:scale-[1.03]"
                    />
                  )}
                  {post.category && (
                    <span className="ss-mono absolute top-4 left-4 rounded-full bg-[oklch(0.15_0.02_286/0.55)] px-3 py-1.5 text-xs tracking-[0.04em] text-white backdrop-blur-md">
                      {post.category}
                    </span>
                  )}
                  <span className="absolute right-4 bottom-4 grid size-11 place-items-center rounded-full bg-white text-[oklch(0.2_0.02_286)] shadow-[0_6px_18px_oklch(0_0_0/0.25)]">
                    <ArrowUpRight className="size-[18px]" aria-hidden />
                  </span>
                </div>
                <div className="flex flex-col gap-2.5">
                  <h3 className="text-foreground text-[23px] leading-[1.25] font-[650] tracking-[-0.02em] text-balance group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                    {post.title}
                  </h3>
                  <p className="text-muted-foreground line-clamp-2 text-[15px] leading-[1.55]">
                    {post.sub}
                  </p>
                  <p className="ss-mono text-muted-foreground text-xs tracking-[0.04em]">
                    {postMetaLine(post)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <BlogIndex posts={sortedPosts.map(toCardData)} />
      </Suspense>

      <section className="pb-6">
        <div className="ss-wrap">
          <div className="flex flex-wrap items-center justify-between gap-x-16 gap-y-6 rounded-[28px] bg-[linear-gradient(120deg,oklch(0.74_0.17_5/0.14),oklch(0.7_0.14_285/0.16))] p-[clamp(32px,4vw,56px)]">
            <div className="flex max-w-[640px] flex-col gap-3">
              <h2 className="ss-heading text-[30px] leading-[1.15]">
                Every chart on this blog started as someone&apos;s data export.
              </h2>
              <p className="ss-body">
                Upload yours and see your own swipes, matches and conversations
                next to the averages.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/upload" className={marketingButton({ size: "lg" })}>
                Upload your data
              </Link>
              <Link
                href="/how-to-request-your-data"
                className={cn(
                  marketingButton({ variant: "ghost", size: "lg" }),
                )}
              >
                How to get your data
              </Link>
            </div>
          </div>
        </div>
      </section>

      <UploadCtaBand
        className="pt-6"
        label="Free · about a minute"
        title="That was everyone else. Now it's you."
        medium="blog_footer_cta"
        campaign="blog_conversion"
      />
      <div className="pb-28" />
    </>
  );
}
