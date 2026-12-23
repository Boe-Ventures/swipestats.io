import { defineCollection, defineConfig, s } from "velite";
import { existsSync } from "fs";
import { join } from "path";
import { AUTHOR_KEYS } from "./src/lib/blog-authors";

// Helper function to check if thumbnail exists
function checkThumbnailExists(slug: string): string | null {
  const thumbnailBase = join(
    process.cwd(),
    "public",
    "images",
    "blog",
    "thumbnails",
    slug,
  );

  // Prefer modern, optimized editorial covers while keeping compatibility
  // with the older PNG/JPEG library.
  for (const extension of ["webp", "png", "jpg", "jpeg"]) {
    if (existsSync(`${thumbnailBase}.${extension}`)) {
      return `/images/blog/thumbnails/${slug}.${extension}`;
    }
  }

  return null;
}

interface MdastNode {
  type: string;
  depth?: number;
  children?: MdastNode[];
  [key: string]: unknown;
}

/**
 * Puts a <CtaSlot index={n} /> before every top-level h2, so the post page
 * can render its in-article cards as ordinary React blocks. Which slot gets
 * which card is decided in src/components/mdx/CtaSlot.tsx.
 */
function remarkCtaSlots() {
  return (tree: MdastNode) => {
    const children = tree.children ?? [];
    const next: MdastNode[] = [];
    let index = 0;
    for (const node of children) {
      if (node.type === "heading" && node.depth === 2) {
        next.push({
          type: "mdxJsxFlowElement",
          name: "CtaSlot",
          attributes: [
            { type: "mdxJsxAttribute", name: "index", value: String(index) },
          ],
          children: [],
        });
        index += 1;
      }
      next.push(node);
    }
    tree.children = next;
  };
}

const FAQ_HEADING =
  /\bFAQs?\b|frequently asked|\bgot (more )?questions|questions,? (answered|about this)/i;

function textOf(node: MdastNode): string {
  if (typeof node.value === "string") return node.value;
  return (node.children ?? []).map(textOf).join("");
}

/**
 * Wraps the questions (h3s) under an FAQ h2 in <FAQ>, so every post gets the
 * same cards and structured data. The section ends at the next h2, rule or
 * component. Posts with closing text after the last answer write <FAQ> around
 * the questions themselves; those are left alone.
 */
function remarkFaq() {
  return (tree: MdastNode) => {
    const next: MdastNode[] = [];
    let inFaq = false;
    let faq: MdastNode | null = null;
    for (const node of tree.children ?? []) {
      const isHeading = node.type === "heading";
      if (
        (isHeading && (node.depth ?? 0) <= 2) ||
        node.type === "thematicBreak" ||
        node.type === "mdxJsxFlowElement"
      ) {
        inFaq = isHeading && node.depth === 2 && FAQ_HEADING.test(textOf(node));
        faq = null;
      } else if (inFaq && !faq && isHeading && node.depth === 3) {
        faq = {
          type: "mdxJsxFlowElement",
          name: "FAQ",
          attributes: [],
          children: [],
        };
        next.push(faq);
      }
      if (faq) faq.children!.push(node);
      else next.push(node);
    }
    tree.children = next;
  };
}

// Note: tags are always lowercase!
const posts = defineCollection({
  name: "Post",
  pattern: "posts/**/*.mdx",
  schema: s
    .object({
      // Primary content (shown in blog)
      h1: s.string().max(120),
      h1Subtitle: s.string().max(200).optional(),

      // SEO metadata (for <head>)
      metaTitle: s.string().max(60),
      metaDescription: s.string().max(160),

      // Social metadata can be shorter and more conversational than search copy.
      ogTitle: s.string().max(80).optional(),
      ogDescription: s.string().max(120).optional(),

      // Publishing & updates
      publishedAt: s.isodate(),
      updatedAt: s.isodate().optional(),

      // Organization
      author: s.enum(AUTHOR_KEYS).default("paw"),
      category: s
        .enum([
          "Texting", // e.g. rizz lines, opening lines, how to text etc.
          "Prompts", // e.g. together we could hinge prompt answers
          "Guides", // e.g. how to get more matches, how to write a bio, photo tips
          "Reviews", // e.g. app-specific reviews and roundup reviews
          "Statistics", // e.g. tinder statistics, bumble statistics
        ])
        .optional()
        .describe(
          "Optional primary category for the post. Texting (e.g. rizz lines, opening lines, how to text etc.), Prompts (e.g. together we could hinge prompt answers), Guides (e.g. how-to and strategic guides), Reviews (e.g. app reviews and roundups), Statistics (e.g. tinder statistics, bumble statistics)",
        ),
      tags: s
        .array(s.string())
        .optional()
        .default([])
        .describe(
          "Optional tags for additional categorization. Tags are always lowercase. Common suggestions: tinder, hinge, bumble, quick read, dating tips, etc.",
        ),
      language: s.enum(["en-US", "es-ES", "pt-BR"]).default("en-US"),

      // Optional features
      showStickyCTA: s.boolean().default(true),
      enableAutoCtAs: s.boolean().default(true),
      readingTime: s.number().optional(),

      // Thumbnail image (optional - auto-detected if not provided)
      thumbnail: s.string().optional(),

      // Content
      content: s.mdx(),

      // Auto-generated from filename
      slug: s.path().transform((path) => path.replace(/^posts\//, "")),
    })
    .transform((data) => ({
      ...data,
      permalink: `/blog/${data.slug}`,
      // Published if publishedAt is in the past/present
      isPublished: new Date(data.publishedAt) <= new Date(),
      // Use updatedAt for last modified, fallback to publishedAt
      lastModified: data.updatedAt || data.publishedAt,
      // Use explicit thumbnail from frontmatter, or auto-detect from file system
      thumbnail: data.thumbnail || checkThumbnailExists(data.slug),
    })),
});

export default defineConfig({
  root: "content",
  output: {
    data: ".velite",
    assets: "public/static",
    base: "/static/",
    name: "[name]-[hash:6].[ext]",
    clean: true,
  },
  collections: { posts },
  mdx: {
    remarkPlugins: [remarkFaq, remarkCtaSlots],
  },
});
