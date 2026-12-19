"use client";

import { Search } from "lucide-react";
import { useQueryState } from "nuqs";
import { useMemo, useState } from "react";

import { cn } from "@/components/ui/lib/utils";
import { PostCard, type PostCardData } from "./post-card";

const CATEGORIES = ["Guides", "Prompts", "Texting", "Statistics", "Reviews"];
const PAGE = 9;

function matches(post: PostCardData, q: string) {
  const text = [post.title, post.sub, post.category ?? "", ...post.tags]
    .join(" ")
    .toLowerCase();
  return text.includes(q);
}

/** "All posts": category tabs, search and the card grid. Filters live in the URL. */
export function BlogIndex({ posts }: { posts: PostCardData[] }) {
  const [q, setQ] = useQueryState("q", { defaultValue: "" });
  const [category, setCategory] = useQueryState("category", {
    defaultValue: "",
  });
  const [tag, setTag] = useQueryState("tag", { defaultValue: "" });
  const [limit, setLimit] = useState(PAGE);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of posts)
      if (p.category) c[p.category] = (c[p.category] ?? 0) + 1;
    return c;
  }, [posts]);

  const query = q.trim().toLowerCase();
  const items = useMemo(
    () =>
      posts.filter(
        (p) =>
          (!category || p.category?.toLowerCase() === category.toLowerCase()) &&
          (!tag || p.tags.includes(tag.toLowerCase())) &&
          (!query || matches(p, query)),
      ),
    [posts, category, tag, query],
  );
  const shown = items.slice(0, limit);

  const status = query
    ? `${items.length} ${items.length === 1 ? "post matches" : "posts match"} “${q.trim()}”`
    : `Showing ${shown.length} of ${items.length} posts${tag ? ` tagged ${tag}` : ""}`;

  const tabs = [
    { id: "", label: "All", count: posts.length },
    ...CATEGORIES.filter((c) => counts[c]).map((c) => ({
      id: c,
      label: c,
      count: counts[c] ?? 0,
    })),
  ];

  function clear() {
    void setQ(null);
    void setCategory(null);
    void setTag(null);
    setLimit(PAGE);
  }

  return (
    <section id="all-posts" className="scroll-mt-20 pt-[104px] pb-24">
      <div className="ss-wrap flex flex-col gap-8">
        <div className="flex flex-col gap-3">
          <h2 className="ss-title text-[clamp(36px,3.6vw,52px)]">All posts</h2>
          <p className="ss-lede text-lg">
            Everything we&apos;ve written on swiping, matching and messaging,
            newest first.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Filter by category"
            className="bg-muted inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full p-1 [scrollbar-width:none]"
          >
            {tabs.map((t) => {
              const pressed = (category || "") === t.id;
              return (
                <button
                  key={t.label}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => {
                    void setCategory(t.id || null);
                    setLimit(PAGE);
                  }}
                  className={cn(
                    "text-muted-foreground hover:text-foreground focus-visible:outline-primary inline-flex h-10 flex-none cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap focus-visible:outline-2",
                    pressed &&
                      "bg-background text-foreground shadow-[0_1px_3px_oklch(0.2_0.02_286/0.12)]",
                  )}
                >
                  {t.label}
                  <span className="ss-mono text-[11px] opacity-75">
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="relative min-w-60 flex-[0_1_340px]">
            <label htmlFor="blog-q" className="sr-only">
              Search posts
            </label>
            <Search
              aria-hidden
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2"
            />
            <input
              id="blog-q"
              type="search"
              placeholder="Search posts"
              value={q}
              onChange={(e) => {
                void setQ(e.target.value || null);
                setLimit(PAGE);
              }}
              className="border-border bg-background focus-visible:outline-primary h-12 w-full rounded-full border pr-[18px] pl-[46px] text-base outline-offset-2 focus-visible:outline-2"
            />
          </div>
        </div>

        <p
          className="ss-mono text-muted-foreground text-xs tracking-[0.04em]"
          aria-live="polite"
        >
          {status}
        </p>

        {items.length === 0 ? (
          <div className="border-border flex flex-col items-start gap-3.5 rounded-[20px] border border-dashed p-12">
            <p className="text-lg font-[650]">Nothing on that yet.</p>
            <p className="ss-body">
              Try another word, or browse every category.
            </p>
            <button
              type="button"
              onClick={clear}
              className="border-border hover:bg-muted inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium"
            >
              Show all posts
            </button>
          </div>
        ) : (
          <div className="grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p) => (
              <PostCard key={p.slug} post={p} />
            ))}
          </div>
        )}

        {items.length > shown.length && (
          <div className="flex justify-center pt-4">
            <button
              type="button"
              onClick={() => setLimit((n) => n + PAGE * 2)}
              className="border-border hover:bg-muted inline-flex min-h-12 cursor-pointer items-center rounded-full border px-7 text-[15px] font-medium"
            >
              Load more posts
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
