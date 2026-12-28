import { formatDistanceToNow } from "date-fns";
import { ArrowRight, ExternalLink, Eye, EyeOff, Trash2 } from "lucide-react";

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
  const name = comparison.name || "Untitled comparison";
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
    <article className="bg-card border-border hover:border-muted-foreground/40 relative flex min-w-0 flex-col gap-4 rounded-[18px] border p-4 shadow-[0_1px_2px_oklch(0.2_0.02_286/0.04)] transition-colors @[620px]/comparisons:flex-row @[620px]/comparisons:items-center @[620px]/comparisons:gap-6 @[860px]/comparisons:gap-8 @[860px]/comparisons:p-5">
      <ComparisonCover
        comparison={comparison}
        fit
        className="w-full gap-2 @[620px]/comparisons:w-[48%] @[620px]/comparisons:shrink-0"
      />

      <div className="flex min-w-0 flex-1 flex-col gap-4 @[620px]/comparisons:justify-center @[620px]/comparisons:self-stretch @[860px]/comparisons:gap-6">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 text-xl font-semibold tracking-tight wrap-anywhere @[860px]/comparisons:text-2xl">
              {name}
            </h2>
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
          {who ? (
            <p className="text-muted-foreground mt-1 text-sm wrap-anywhere @[860px]/comparisons:text-base">
              {who}
            </p>
          ) : null}
          <p className="text-muted-foreground mt-2 text-sm">
            {apps} · Updated {updated}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <ButtonLink
            href={href}
            variant="outline"
            size="sm"
            className="h-9 after:absolute after:inset-0 after:rounded-[18px]"
            aria-label={`Open comparison: ${name}`}
          >
            Open comparison
            <ArrowRight className="size-4" />
          </ButtonLink>
          <div className="relative z-10 flex items-center gap-0.5">
            {comparison.isPublic && comparison.shareKey ? (
              <ButtonLink
                href={`/share/profile-compare/${comparison.shareKey}`}
                target="_blank"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                aria-label="Open share link"
                title="Open share link"
              >
                <ExternalLink className="h-4 w-4" />
              </ButtonLink>
            ) : null}
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-destructive"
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
