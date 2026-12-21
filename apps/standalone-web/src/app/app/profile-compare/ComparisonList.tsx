"use client";

import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Plus } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { SimpleDialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useDomain } from "@/domain/react";

import { CreateComparisonDialog } from "./create-comparison-dialog";
import { ProfileComparisonCard } from "./ProfileComparisonCard";

/** Every comparison the user has, newest edit first. */
export function ComparisonList() {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [toDelete, setToDelete] = useState<string | null>(null);

  const { data, isLoading } = useQuery(
    domain.profileCompare.list.queryOptions(),
  );
  const remove = useMutation(
    domain.profileCompare.delete.mutationOptions({
      onSuccess: () => {
        toast.success("Comparison deleted");
        setToDelete(null);
        void queryClient.invalidateQueries(
          domain.profileCompare.list.queryOptions(),
        );
      },
      onError: (error) => {
        toast.error(error.message || "Couldn't delete the comparison.");
      },
    }),
  );

  if (isLoading || !data) {
    return (
      <div className="flex flex-col gap-7">
        <Skeleton className="h-20 w-80" />
        <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-80 rounded-[18px]" />
          ))}
        </div>
      </div>
    );
  }

  const comparisons = data
    .slice()
    .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
  const deleting = comparisons.find((item) => item.id === toDelete);
  const newest = comparisons[0];

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted-foreground font-mono text-[10.5px] font-medium tracking-[0.07em] uppercase">
            Profile Compare
          </p>
          <h1 className="text-foreground mt-1.5 text-[clamp(30px,4vw,44px)] leading-[1.03] font-bold tracking-[-0.035em]">
            Your comparisons
          </h1>
          {newest ? (
            <p className="text-muted-foreground mt-1.5 text-[15px]">
              {comparisons.length}{" "}
              {comparisons.length === 1 ? "comparison" : "comparisons"} · last
              edited{" "}
              {formatDistanceToNow(new Date(newest.updatedAt), {
                addSuffix: true,
              })}
            </p>
          ) : null}
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" />
          New comparison
        </Button>
      </header>

      <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {comparisons.map((comparison) => (
          <ProfileComparisonCard
            key={comparison.id}
            comparison={comparison}
            onDelete={setToDelete}
          />
        ))}
      </div>

      <CreateComparisonDialog open={createOpen} onOpenChange={setCreateOpen} />
      <SimpleDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
        title={`Delete ${deleting?.name || "this comparison"}?`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => toDelete && remove.mutate({ id: toDelete })}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </Button>
          </div>
        }
      >
        <p className="text-muted-foreground text-sm leading-6">
          This deletes the comparison and everything in it. You can&apos;t undo
          this.
        </p>
      </SimpleDialog>
    </div>
  );
}
