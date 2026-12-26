import type React from "react";

interface QuoteProps {
  children: React.ReactNode;
  author?: string;
  role?: string;
  /** Kept for old posts; testimonials render without photos. */
  avatar?: string;
}

/** A testimonial: rose rule, no photo, name and context on one line. */
export function Quote({ children, author, role }: QuoteProps) {
  return (
    <figure className="border-primary m-0 flex flex-col gap-4 border-l-[3px] py-1 pl-7">
      <blockquote className="m-0 text-[22px] leading-[1.35] font-[650] tracking-[-0.02em] sm:text-2xl [&_p]:leading-[inherit] [&_p]:text-[inherit]">
        {children}
      </blockquote>
      {author && (
        <figcaption className="text-[15px]">
          <strong>{author}</strong>
          {role && <span className="text-muted-foreground"> · {role}</span>}
        </figcaption>
      )}
    </figure>
  );
}
