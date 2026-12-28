import Link from "next/link";
import { format, parseISO } from "date-fns";

import { AppLogo } from "@/components/AppLogo";

import type { Post } from "@velite";

/** What a card needs; small enough to send to the client index. */
export type PostCardData = {
  slug: string;
  title: string;
  sub: string;
  category: string | null;
  tags: string[];
  author: string;
  date: string;
  minutes: number | null;
  thumbnail: string | null;
};

export function toCardData(post: Post): PostCardData {
  return {
    slug: post.slug,
    title: post.h1,
    sub: post.h1Subtitle ?? post.metaDescription,
    category: post.category ?? null,
    tags: [...post.tags],
    author: post.author,
    date: post.updatedAt ?? post.publishedAt,
    minutes: post.readingTime ?? null,
    thumbnail: post.thumbnail ?? null,
  };
}

export function formatPostDate(iso: string) {
  return format(parseISO(iso), "MMM d, yyyy");
}

export function postMetaLine(p: Pick<PostCardData, "date" | "minutes">) {
  return formatPostDate(p.date) + (p.minutes ? ` · ${p.minutes} min read` : "");
}

const LOGO_APPS = ["tinder", "hinge", "bumble", "raya"] as const;

/** Text first, since most posts have no cover: the app logos carry the color. */
export function PostCard({ post }: { post: PostCardData }) {
  const apps = LOGO_APPS.filter((app) => post.tags.includes(app));

  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group border-border bg-card hover:border-foreground/30 focus-visible:outline-primary flex min-w-0 flex-col gap-4 rounded-[20px] border p-6 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-7"
    >
      <div className="flex h-6 items-center justify-between gap-3">
        <p className="ss-label ss-label-rose">{post.category ?? "Blog"}</p>
        {apps.length > 0 && (
          <span className="flex gap-1.5">
            {apps.map((app) => (
              <AppLogo key={app} app={app} className="size-6 rounded-[7px]" />
            ))}
          </span>
        )}
      </div>
      <h3 className="group-hover:text-primary text-[21px] leading-[1.28] font-[650] tracking-[-0.018em] text-balance transition-colors">
        {post.title}
      </h3>
      <p className="text-muted-foreground line-clamp-3 text-[15px] leading-[1.55]">
        {post.sub}
      </p>
      <p className="ss-mono text-muted-foreground mt-auto pt-3 text-xs tracking-[0.04em]">
        {postMetaLine(post)}
      </p>
    </Link>
  );
}
