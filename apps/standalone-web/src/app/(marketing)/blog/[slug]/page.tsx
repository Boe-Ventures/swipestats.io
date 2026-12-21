import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AUTHORS, type Author } from "@/lib/blog-authors";
import { env } from "@/env";

import { MDXContent } from "@/components/mdx/MDXContent";
import { Prose } from "@/components/mdx/Prose";
import { cn } from "@/components/ui/lib/utils";
import { posts } from "@velite";
import { ArticleRail } from "../_components/ArticleRail";
import { UploadCtaBand } from "@/app/(marketing)/_components/UploadCtaBand";
import { PostCard, formatPostDate, toCardData } from "../_components/post-card";

export const dynamic = "force-static";

export function generateStaticParams() {
  // Only generate static paths for published posts
  return posts
    .filter((post) => post.isPublished)
    .map((post) => ({
      slug: post.slug,
    }));
}

function getPostBySlug(slug: string) {
  return posts.find((post) => post.slug === slug);
}

/** Lists of prompts and lines read best as one column; long guides get the rail. */
const SINGLE_COLUMN_CATEGORIES = new Set(["Prompts", "Texting"]);

/** Same category first, then a shared tag, then the newest posts. */
function keepReading(current: (typeof posts)[number]) {
  const others = posts
    .filter((p) => p.isPublished && p.slug !== current.slug)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const score = (p: (typeof posts)[number]) =>
    (current.category && p.category === current.category ? 2 : 0) +
    (p.tags.some((tag) => current.tags.includes(tag)) ? 1 : 0);
  return [...others]
    .sort((a, b) => score(b) - score(a))
    .slice(0, 3)
    .map(toCardData);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    return {};
  }

  const ogTitle = post.ogTitle || post.metaTitle;
  const ogDescription =
    post.ogDescription || post.h1Subtitle || post.metaDescription;
  const ogParams = new URLSearchParams({
    title: ogTitle,
    subtitle: ogDescription,
    path: `/blog/${post.slug}`,
    variant: "hero",
  });
  if (post.thumbnail) {
    ogParams.set("screenshot", post.thumbnail.replace(/\.webp$/, ".jpg"));
  }
  const ogImageUrl = `${env.NEXT_PUBLIC_BASE_URL}/api/og?${ogParams.toString()}`;

  return {
    title: post.metaTitle,
    description: post.metaDescription,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      type: "article",
      url: `/blog/${post.slug}`,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      authors: [AUTHORS[post.author].name],
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: ogTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: [ogImageUrl],
    },
    alternates: {
      canonical: `/blog/${post.slug}`,
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post?.isPublished) {
    notFound();
  }

  const { content, ...meta } = post;
  const readingTime = meta.readingTime;
  const authorInfo: Author = AUTHORS[meta.author] ?? AUTHORS.paw;
  const withRail =
    meta.showStickyCTA && !SINGLE_COLUMN_CATEGORIES.has(meta.category ?? "");
  const updated = meta.updatedAt ?? meta.publishedAt;
  const metaLine = [
    `${meta.updatedAt && meta.updatedAt !== meta.publishedAt ? "Updated " : ""}${formatPostDate(updated)}`,
    readingTime ? `${readingTime} min read` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const baseUrl = env.NEXT_PUBLIC_BASE_URL;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: meta.h1,
    description: meta.metaDescription,
    image: meta.thumbnail
      ? `${baseUrl}${meta.thumbnail}`
      : `${baseUrl}/SwipeStats-og.png`,
    datePublished: meta.publishedAt,
    dateModified: meta.updatedAt || meta.publishedAt,
    author: {
      "@type": "Person",
      name: authorInfo.name,
      url: authorInfo.instagram,
    },
    publisher: {
      "@type": "Organization",
      name: "SwipeStats",
      logo: {
        "@type": "ImageObject",
        url: `${baseUrl}/icon.png`,
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${baseUrl}/blog/${meta.slug}`,
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: baseUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Blog",
        item: `${baseUrl}/blog`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: meta.h1,
      },
    ],
  };

  const schemaScripts = (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
    </>
  );

  const article = (
    <Prose>
      <MDXContent code={content} autoCtas={meta.enableAutoCtAs} />
    </Prose>
  );

  return (
    <div lang={meta.language}>
      {schemaScripts}
      <article>
        <header className="pt-14 pb-12">
          <div
            className={cn(
              "ss-wrap flex flex-col gap-[22px]",
              "max-w-[784px]",
              withRail && "xl:max-w-[1144px]",
            )}
          >
            <nav aria-label="Breadcrumb" className="ss-label flex gap-2">
              <Link href="/blog" className="hover:text-foreground">
                Blog
              </Link>
              {meta.category && (
                <>
                  <span aria-hidden="true">/</span>
                  <Link
                    href={`/blog?category=${encodeURIComponent(meta.category)}`}
                    className="text-primary"
                  >
                    {meta.category}
                  </Link>
                </>
              )}
            </nav>
            <h1 className="ss-display max-w-[960px] text-[clamp(38px,4.6vw,64px)]">
              {meta.h1}
            </h1>
            {meta.h1Subtitle && (
              <p className="ss-lede max-w-[720px]">{meta.h1Subtitle}</p>
            )}
            <div className="flex items-center gap-3.5">
              <Image
                src={authorInfo.image}
                alt=""
                width={44}
                height={44}
                className="size-11 rounded-full object-cover"
              />
              <div className="flex flex-col gap-0.5">
                <span className="text-[15px] font-[650]">
                  {authorInfo.name}
                </span>
                <span className="ss-mono text-muted-foreground text-xs tracking-[0.04em]">
                  {metaLine}
                </span>
              </div>
            </div>
            {meta.thumbnail && (
              <figure className="relative mt-[18px] aspect-video overflow-hidden rounded-[28px]">
                <Image
                  src={meta.thumbnail}
                  alt=""
                  fill
                  priority
                  sizes={withRail ? "1144px" : "784px"}
                  className="object-cover"
                />
              </figure>
            )}
          </div>
        </header>

        <div
          className={cn(
            "ss-wrap pb-16",
            withRail &&
              "xl:grid xl:grid-cols-[minmax(0,720px)_280px] xl:items-start xl:justify-center xl:gap-20",
          )}
        >
          <div
            className={cn(
              "mx-auto max-w-[720px] min-w-0",
              withRail && "xl:mx-0 xl:max-w-none",
            )}
          >
            {article}
            <AuthorRow author={authorInfo} meta={metaLine} />
          </div>
          {withRail && <ArticleRail />}
        </div>
      </article>

      <section className="pt-[72px] pb-12">
        <div className="ss-wrap flex flex-col gap-7">
          <h2 className="ss-heading">Keep reading</h2>
          <div className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {keepReading(post).map((p) => (
              <PostCard key={p.slug} post={p} />
            ))}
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
    </div>
  );
}

function AuthorRow({ author, meta }: { author: Author; meta: string }) {
  return (
    <div className="border-border mt-12 grid grid-cols-[56px_minmax(0,1fr)] items-center gap-[18px] border-y py-6 sm:grid-cols-[64px_minmax(0,1fr)_auto]">
      <Image
        src={author.image}
        alt={author.name}
        width={64}
        height={64}
        className="size-14 rounded-full object-cover sm:size-16"
      />
      <div className="flex flex-col gap-1">
        <p className="ss-label">Written by</p>
        <p className="text-[19px] font-[750] tracking-[-0.02em]">
          {author.name}{" "}
          <span className="text-muted-foreground text-[15px] font-medium">
            · {author.description}
          </span>
        </p>
        <p className="ss-mono text-muted-foreground text-xs tracking-[0.04em] uppercase">
          {meta}
        </p>
      </div>
      <Link
        href="/blog"
        className="border-border hover:bg-muted col-span-2 inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-sm font-medium sm:col-span-1"
      >
        ← All posts
      </Link>
    </div>
  );
}
