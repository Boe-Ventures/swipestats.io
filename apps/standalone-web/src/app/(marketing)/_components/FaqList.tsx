import { ChevronDown } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";

/**
 * The marketing FAQ: each question a rounded card that lightens when open.
 * Native <details>, so it works without JavaScript and search engines read
 * every answer; `.ss-faq` animates the opening where the browser can.
 */
export function FaqList({
  items,
  openFirst = true,
  className,
}: {
  items: { q: string; a: React.ReactNode }[];
  openFirst?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("ss-faq flex flex-col gap-2", className)}>
      {items.map((item, i) => (
        <details
          key={item.q}
          open={openFirst && i === 0}
          className="group bg-muted/55 open:bg-muted hover:bg-muted rounded-2xl transition-colors"
        >
          <summary className="text-foreground flex cursor-pointer list-none items-center justify-between gap-5 px-6 py-5 text-[16.5px] font-semibold max-sm:px-5 [&::-webkit-details-marker]:hidden">
            {item.q}
            <ChevronDown
              className="text-muted-foreground size-[18px] flex-none transition-transform duration-300 group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <div className="text-muted-foreground max-w-[720px] px-6 pb-6 text-[15px] leading-[1.7] max-sm:px-5">
            {item.a}
          </div>
        </details>
      ))}
    </div>
  );
}
