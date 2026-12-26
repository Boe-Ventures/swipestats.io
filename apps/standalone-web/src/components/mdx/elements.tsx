import React from "react";
import { cn } from "@/components/ui/lib/utils";

/**
 * Markdown tags in blog posts, styled with design-system classes and tokens.
 * Raw MDX tags can't take class names, so MDXContent maps them to these.
 * The article body itself is a flex column with the gap between blocks.
 */

type Props<T extends keyof React.JSX.IntrinsicElements> =
  React.ComponentProps<T>;

export function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node))
    return textOf(node.props.children);
  return "";
}

export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

function H2({ className, children, id, ...rest }: Props<"h2">) {
  return (
    <h2
      id={id ?? slugify(textOf(children))}
      className={cn(
        "ss-title mt-9 scroll-mt-24 text-[clamp(26px,3vw,32px)] leading-[1.12]",
        className,
      )}
      {...rest}
    >
      {children}
    </h2>
  );
}

function H3({ className, ...rest }: Props<"h3">) {
  return (
    <h3
      className={cn(
        "mt-3.5 text-[22px] leading-[1.3] font-bold tracking-[-0.02em] text-balance",
        className,
      )}
      {...rest}
    />
  );
}

function H4({ className, ...rest }: Props<"h4">) {
  return (
    <h4
      className={cn("mt-2 text-lg leading-snug font-bold", className)}
      {...rest}
    />
  );
}

const bodyText = "text-[17px] leading-[1.7] text-pretty sm:text-[18px]";

function P({ className, ...rest }: Props<"p">) {
  return <p className={cn("m-0", bodyText, className)} {...rest} />;
}

function Ul({ className, ...rest }: Props<"ul">) {
  return (
    <ul
      className={cn(
        "marker:text-muted-foreground m-0 flex list-disc flex-col gap-1.5 pl-[26px]",
        className,
      )}
      {...rest}
    />
  );
}

/** Numbered in grey mono; long lists (15+ items) flow into two columns. */
function Ol({ className, children, ...rest }: Props<"ol">) {
  const items = React.Children.toArray(children).filter(React.isValidElement);
  const long = items.length >= 15;
  return (
    <ol
      className={cn(
        "m-0 list-none pl-0 [counter-reset:n]",
        "[&>li]:relative [&>li]:pl-[38px] [&>li]:[counter-increment:n]",
        "[&>li]:before:text-muted-foreground [&>li]:before:absolute [&>li]:before:left-0 [&>li]:before:min-w-[26px] [&>li]:before:font-mono [&>li]:before:text-[13px] [&>li]:before:tabular-nums [&>li]:before:content-[counter(n)]",
        long
          ? "gap-x-11 sm:columns-2 [&>li]:break-inside-avoid [&>li]:py-[5px] [&>li]:text-[17px] [&>li]:leading-normal [&>li]:before:top-[5px] [&>li]:before:leading-[25.5px]"
          : "flex flex-col gap-1.5 [&>li]:before:top-0 [&>li]:before:leading-[30px]",
        className,
      )}
      {...rest}
    >
      {children}
    </ol>
  );
}

function Li({ className, ...rest }: Props<"li">) {
  return <li className={cn("m-0", bodyText, className)} {...rest} />;
}

function A({ className, ...rest }: Props<"a">) {
  const external = rest.href?.startsWith("http");
  return (
    <a
      className={cn(
        "text-primary underline underline-offset-[3px] hover:decoration-2",
        className,
      )}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...rest}
    />
  );
}

function Strong({ className, ...rest }: Props<"strong">) {
  return <strong className={cn("font-bold", className)} {...rest} />;
}

function Img({ className, alt, ...rest }: Props<"img">) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- MDX image, size unknown
    <img
      alt={alt ?? ""}
      loading="lazy"
      className={cn(
        "border-border my-2.5 block h-auto w-full rounded-[20px] border",
        className,
      )}
      {...rest}
    />
  );
}

function Em({ className, ...rest }: Props<"em">) {
  return <em className={cn("italic", className)} {...rest} />;
}

function Blockquote({ className, ...rest }: Props<"blockquote">) {
  return (
    <blockquote
      className={cn(
        "border-primary m-0 flex flex-col gap-3 border-l-[3px] py-1 pl-7 text-[20px] leading-[1.45] font-[550] tracking-[-0.01em] [&_p]:text-[inherit]",
        className,
      )}
      {...rest}
    />
  );
}

function Hr({ className, ...rest }: Props<"hr">) {
  return <hr className={cn("ss-rule my-4", className)} {...rest} />;
}

function Code({ className, ...rest }: Props<"code">) {
  return (
    <code
      className={cn(
        "ss-mono bg-muted rounded-md px-1.5 py-0.5 text-[0.88em]",
        className,
      )}
      {...rest}
    />
  );
}

function Table({ className, ...rest }: Props<"table">) {
  return (
    <div className="border-border overflow-x-auto rounded-2xl border">
      <table
        className={cn(
          "w-full border-collapse text-left text-[15px] leading-snug",
          "[&_th]:bg-muted [&_th]:text-muted-foreground [&_th]:px-4 [&_th]:py-3 [&_th]:font-mono [&_th]:text-xs [&_th]:font-medium [&_th]:tracking-[0.08em] [&_th]:uppercase",
          "[&_td]:border-border [&_td]:border-t [&_td]:px-4 [&_td]:py-3 [&_td]:align-top",
          className,
        )}
        {...rest}
      />
    </div>
  );
}

export const mdxElements = {
  h2: H2,
  h3: H3,
  h4: H4,
  p: P,
  ul: Ul,
  ol: Ol,
  li: Li,
  a: A,
  strong: Strong,
  em: Em,
  img: Img,
  blockquote: Blockquote,
  hr: Hr,
  code: Code,
  table: Table,
};
