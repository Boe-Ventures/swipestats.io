import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ExternalLink, Eye, EyeOff, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";

import { ComparisonCover } from "@/app/app/profile-compare/ComparisonCover";

import type { RouterOutputs } from "@/domain/react";

type Comparison = RouterOutputs["profileCompare"]["list"][number];

interface ProfileComparisonCardProps {
  comparison: Comparison;
  onDelete: (id: string) => void;
}

export function ProfileComparisonCard({
  comparison,
  onDelete,
}: ProfileComparisonCardProps) {
  const href = `/app/profile-compare/${comparison.id}`;
  const columns = comparison.columns;
  const who = [
    [comparison.profileName, comparison.age].filter(Boolean).join(", "),
    comparison.city,
  ]
    .filter(Boolean)
    .join(" · ");
  const apps = `${columns.length} ${columns.length === 1 ? "profile" : "profiles"}`;
  const updated = formatDistanceToNow(new Date(comparison.updatedAt), {
    addSuffix: true,
  });

  return (
    <article className="group bg-card border-border hover:border-muted-foreground/40 relative flex flex-col overflow-hidden rounded-[18px] border shadow-[0_1px_2px_oklch(0.2_0.02_286/0.04)] transition-colors">
      <div className="p-3 pb-0">
        <ComparisonCover comparison={comparison} />
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <Link
            href={href}
            className="min-w-0 after:absolute after:inset-0 after:content-['']"
          >
            <h3 className="truncate text-[17px] font-semibold tracking-tight">
              {comparison.name || "Untitled comparison"}
            </h3>
            {who ? (
              <p className="text-muted-foreground mt-0.5 truncate text-sm">
                {who}
              </p>
            ) : null}
          </Link>
          <Badge
            variant={comparison.isPublic ? "secondary" : "outline"}
            className="text-muted-foreground shrink-0 gap-1 font-normal"
          >
            {comparison.isPublic ? (
              <Eye className="h-3 w-3" />
            ) : (
              <EyeOff className="h-3 w-3" />
            )}
            {comparison.isPublic ? "Public" : "Private"}
          </Badge>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2">
          <p className="text-muted-foreground font-mono text-xs">
            {apps} · Updated {updated}
          </p>
          <div className="relative z-10 flex items-center gap-0.5">
            {comparison.isPublic && comparison.shareKey ? (
              <ButtonLink
                href={`/share/profile-compare/${comparison.shareKey}`}
                target="_blank"
                variant="ghost"
                size="icon"
                className="text-muted-foreground h-8 w-8"
                aria-label="Open share link"
                title="Open share link"
              >
                <ExternalLink className="h-4 w-4" />
              </ButtonLink>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground hover:text-destructive h-8 w-8"
              aria-label="Delete comparison"
              title="Delete comparison"
              onClick={() => onDelete(comparison.id)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
