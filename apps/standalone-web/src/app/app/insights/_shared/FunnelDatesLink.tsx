import Link from "next/link";
import { ArrowRight, Martini } from "lucide-react";

/** Leads from a funnel without dates to the chats to mark them on. */
export function FunnelDatesLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="hover:bg-muted/60 flex items-center gap-3 border-t px-6 py-4 text-sm transition-colors"
    >
      <Martini
        aria-hidden
        className="size-4 text-amber-700 dark:text-amber-300"
      />
      <span className="flex-1">
        <span className="font-semibold">Add your dates.</span>{" "}
        <span className="text-muted-foreground">
          Mark the chats where you met.
        </span>
      </span>
      <ArrowRight aria-hidden className="text-muted-foreground size-4" />
    </Link>
  );
}
