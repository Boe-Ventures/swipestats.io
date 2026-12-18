import Image from "next/image";
import Link from "next/link";
import { format, parseISO } from "date-fns";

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

/** A cover, or a tinted panel with the category when a post has none. */
export function PostCover({
  post,
  sizes,
  className = "aspect-[16/10] rounded-2xl",
}: {
  post: PostCardData;
  sizes: string;
  className?: string;
}) {
  return (
    <div className={`bg-muted relative overflow-hidden ${className}`}>
      {post.thumbnail ? (
        <Image
          src={post.thumbnail}
          alt=""
          fill
          sizes={sizes}
          className="object-cover transition-transform duration-400 ease-[cubic-bezier(.2,.7,.2,1)] group-hover:scale-[1.03]"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col justify-end gap-1.5 bg-[linear-gradient(120deg,oklch(0.74_0.17_5/0.14),oklch(0.7_0.14_285/0.16))] p-[22px]">
          <span className="h-[5px] w-12 rounded-full bg-[linear-gradient(90deg,oklch(0.74_0.17_5),oklch(0.7_0.14_285))]" />
          <span className="ss-num text-[40px]">{post.category ?? "Blog"}</span>
          {post.minutes && (
            <span className="text-muted-foreground text-sm">
              {post.minutes} min read
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function PostCard({ post }: { post: PostCardData }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group flex min-w-0 flex-col gap-3.5"
    >
      <PostCover
        post={post}
        sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
      />
      <div className="flex flex-col gap-2">
        <h3 className="group-hover:text-primary text-xl leading-[1.3] font-[650] tracking-[-0.015em] text-balance">
          {post.title}
        </h3>
        <p className="text-muted-foreground line-clamp-2 text-[15px] leading-[1.55]">
          {post.sub}
        </p>
        <p className="ss-mono text-muted-foreground text-xs tracking-[0.04em]">
          {post.category && (
            <b className="text-primary font-semibold">{post.category} · </b>
          )}
          {postMetaLine(post)}
        </p>
      </div>
    </Link>
  );
}
