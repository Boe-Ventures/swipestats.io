"use client";

import { useState, useEffect } from "react";
import { Plus, Pencil, Sparkles } from "lucide-react";
import {
  ChatScope,
  useAskSwipeStats,
} from "@/components/assistant/InsightsChatShell";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { Input } from "@/components/ui/input";
import {
  DialogRoot,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Controller,
  FormProvider,
  useForm,
  zodResolver,
  Field,
  FieldLabel,
  FieldDescription,
  FieldError,
} from "@/components/ui/form-new";
import { toast } from "@/components/ui/toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { useDomain } from "@/domain/react";
import type { RouterOutputs } from "@/domain/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DataProvider } from "@/server/db/schema";
import { ComparisonColumn } from "./comparison-column";
import { ADD_ORDER, AddProfileColumn } from "./add-profile-column";
import {
  AddProfileDialog,
  type AddProfileView,
  type VariationSource,
} from "./add-profile-dialog";
import { getProviderConfig } from "./provider-config";
import { PhotoLibraryDialog } from "./photo-library-dialog";
import { FeedbackTab } from "./feedback-tab";
import { FriendsTab } from "./friends-tab";
import { ShareComparisonDialog } from "./share-comparison-dialog";
import { getDefaultComparisonName } from "../_lib/default-name";
import { useSubscription } from "@/hooks/useSubscription";
import { useUpgrade } from "@/contexts/UpgradeContext";
import type { ComposeProvider } from "../compose-providers";

type Comparison = RouterOutputs["profileCompare"]["get"];

interface ComparisonDetailProps {
  comparison: Comparison;
}

const settingsFormSchema = z.object({
  name: z.string().optional(),
  profileName: z.string().optional(),
  age: z
    .string()
    .optional()
    .refine(
      (val) => !val || (!isNaN(Number(val)) && Number(val) > 0),
      "Age must be a positive number",
    ),
});

type SettingsFormValues = z.infer<typeof settingsFormSchema>;

export function ComparisonDetail({ comparison }: ComparisonDetailProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [view, setView] = useState<"edit" | "preview" | "feedback" | "friends">(
    "edit",
  );
  // The profile open in Feedback, so the chat knows which one is meant.
  const [feedbackColumn, setFeedbackColumn] = useState<string>();
  // Columns only know Edit and Preview; Feedback replaces them.
  const mode = view === "preview" ? "preview" : "edit";
  const [shareOpen, setShareOpen] = useState(false);
  const [addColumnOpen, setAddColumnOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [addView, setAddView] = useState<AddProfileView>("new");
  const [composing, setComposing] = useState<ComposeProvider | null>(null);
  const openAdd = (view: AddProfileView) => {
    setAddView(view);
    setAddColumnOpen(true);
  };

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: {
      name: comparison.name || "",
      profileName: comparison.profileName || "",
      age: comparison.age?.toString() || "",
    },
  });

  // Reset form when comparison data changes or dialog opens
  useEffect(() => {
    if (settingsOpen) {
      form.reset({
        name: comparison.name || "",
        profileName: comparison.profileName || "",
        age: comparison.age?.toString() || "",
      });
    }
  }, [comparison, settingsOpen, form]);

  const domain = useDomain();
  const queryClient = useQueryClient();

  const addColumnMutation = useMutation(
    domain.profileCompare.addColumn.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.success(
          `Added ${getProviderConfig(variables.dataProvider).name} to your comparison`,
        );
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparison.id },
          }),
        );
        setAddColumnOpen(false);
      },
      onError: (error) => {
        toast.error(error.message || "Failed to add profile");
      },
    }),
  );

  const handleAddColumn = (provider: DataProvider) => {
    addColumnMutation.mutate({
      comparisonId: comparison.id,
      dataProvider: provider,
      prefill: provider === "RAYA" ? !comparison.isPublic : undefined,
    });
  };

  const duplicateMutation = useMutation(
    domain.profileCompare.duplicateColumn.mutationOptions({
      onSuccess: () => {
        setAddColumnOpen(false);
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparison.id },
          }),
        );
      },
      onError: (error) => {
        toast.error(error.message || "Failed to add profile");
      },
    }),
  );

  // With one profile, "Variation" copies it straight away; with more, the
  // dialog asks which.
  const onlyColumn =
    comparison.columns.length === 1 ? comparison.columns[0] : undefined;
  const variationSources: VariationSource[] = comparison.columns.map((c) => ({
    id: c.id,
    title: c.title,
    dataProvider: c.dataProvider,
    photoUrl:
      c.content.find((item) => item.type === "photo" && item.attachment)
        ?.attachment?.url ?? null,
  }));

  // Apps not in the comparison yet, offered in the empty column.
  const usedProviders = new Set(comparison.columns.map((c) => c.dataProvider));
  const addSuggestions = ADD_ORDER.filter((p) => !usedProviders.has(p)).slice(
    0,
    3,
  );

  // "Build with AI" in the Add Profile dialog: compose a column straight into
  // THIS comparison (the router takes a comparisonId), so there's no redirect  -
  // the dialog closes and the new column appears. Only offered for the apps the
  // composer supports, and gated like the rest of the AI features.
  const { effectiveTier } = useSubscription();
  const { openUpgradeModal } = useUpgrade();
  const isPaid = effectiveTier === "PLUS" || effectiveTier === "ELITE";

  const composeColumnMutation = useMutation(
    domain.profileCompose.compose.mutationOptions({
      onSuccess: () => {
        toast.success("AI profile added - tweak it however you like");
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparison.id },
          }),
        );
        setAddColumnOpen(false);
      },
      onError: (error) => {
        toast.error(error.message || "Couldn't compose a profile");
      },
      onSettled: () => setComposing(null),
    }),
  );

  const handleComposeColumn = (provider: ComposeProvider) => {
    if (!isPaid) {
      openUpgradeModal({ feature: "aiRoast" });
      return;
    }
    setComposing(provider);
    composeColumnMutation.mutate({
      provider,
      comparisonId: comparison.id,
    });
  };

  const getQueryKey = domain.profileCompare.get.queryOptions({
    input: {
      id: comparison.id,
    },
  }).queryKey;

  const reorderColumnsMutation = useMutation(
    domain.profileCompare.reorderColumns.mutationOptions({
      // Optimistically apply the new ordering so the columns move instantly.
      onMutate: async ({ columnOrders }) => {
        await queryClient.cancelQueries({ queryKey: getQueryKey });
        const previous = queryClient.getQueryData<Comparison>(getQueryKey);

        if (previous) {
          const orderById = new Map(
            columnOrders.map((c) => [c.id, c.order] as const),
          );
          const reordered = [...previous.columns]
            .map((col) => ({
              ...col,
              order: orderById.get(col.id) ?? col.order,
            }))
            .sort((a, b) => a.order - b.order);

          queryClient.setQueryData<Comparison>(getQueryKey, {
            ...previous,
            columns: reordered,
          });
        }

        return { previous };
      },
      onError: (error, _vars, context) => {
        // Roll back to the snapshot taken in onMutate.
        if (context?.previous) {
          queryClient.setQueryData(getQueryKey, context.previous);
        }
        toast.error(error.message || "Failed to reorder columns");
      },
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: getQueryKey });
      },
    }),
  );

  // Swap a column with its neighbour and persist the full new ordering.
  const handleMoveColumn = (columnId: string, direction: "left" | "right") => {
    const cols = comparison.columns;
    const index = cols.findIndex((c) => c.id === columnId);
    const target = direction === "left" ? index - 1 : index + 1;
    if (index === -1 || target < 0 || target >= cols.length) return;

    const reordered = [...cols];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(target, 0, moved);

    reorderColumnsMutation.mutate({
      comparisonId: comparison.id,
      columnOrders: reordered.map((c, i) => ({ id: c.id, order: i })),
    });
  };

  const updateMutation = useMutation(
    domain.profileCompare.update.mutationOptions({
      // Always refresh affected queries; callers add their own success toast
      // so the message matches the action (saving settings vs publishing).
      onSuccess: () => {
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparison.id },
          }),
        );
        void queryClient.invalidateQueries(
          domain.profileCompare.list.queryOptions(),
        );
      },
      onError: (error) => {
        toast.error(error.message || "Failed to update comparison");
      },
    }),
  );

  const onSubmit = (data: SettingsFormValues) => {
    // Cleared fields are sent as null (= clear in the DB) - undefined would
    // mean "leave unchanged", making it impossible to remove a value.
    updateMutation.mutate(
      {
        id: comparison.id,
        name: data.name?.trim() || null,
        profileName: data.profileName?.trim() || null,
        age: data.age ? parseInt(data.age, 10) : null,
      },
      {
        onSuccess: () => {
          toast.success("Settings saved successfully!");
          setSettingsOpen(false);
        },
      },
    );
  };

  // Public = the share links work. The switch lives in the Share dialog.
  const setPublic = (isPublic: boolean) => {
    updateMutation.mutate(
      { id: comparison.id, isPublic },
      {
        onSuccess: () => {
          toast.success(isPublic ? "Link created" : "Sharing stopped");
        },
      },
    );
  };

  // Every other column with photos, offered to empty columns to copy from.
  const photoSources = comparison.columns.flatMap((c) => {
    const attachmentIds = c.content.flatMap((x) =>
      x.type === "photo" && x.attachment ? [x.attachment.id] : [],
    );
    return attachmentIds.length > 0
      ? [
          {
            id: c.id,
            name: c.title || getProviderConfig(c.dataProvider).name,
            attachmentIds,
          },
        ]
      : [];
  });
  const copyFromFor = (columnId: string) =>
    photoSources.filter((source) => source.id !== columnId);

  const libraryQuery = useQuery(
    domain.blob.getUserUploads.queryOptions({ input: { limit: 100 } }),
  );
  const libraryCount = (libraryQuery.data ?? []).filter((p) =>
    p.mimeType.startsWith("image/"),
  ).length;

  // Who the profiles belong to, as data: "Kristian, 33".
  const who = [comparison.profileName, comparison.age]
    .filter(Boolean)
    .join(", ");
  const details = [who].filter(Boolean);
  const detailsAction = !comparison.profileName
    ? comparison.age
      ? "Add your name"
      : "Add your name and age"
    : "Edit";

  const [firstColumn] = comparison.columns;
  const chat = useAskSwipeStats();

  return (
    <div className="space-y-6">
      <ChatScope
        kind="comparison"
        comparisonId={comparison.id}
        columnId={view === "feedback" ? feedbackColumn : undefined}
      />
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
        <div className="space-y-3.5">
          <p className="text-muted-foreground font-mono text-[11px] font-medium tracking-[0.08em] uppercase">
            Profile Compare
          </p>
          <h1 className="text-[34px] leading-[40px] font-bold tracking-[-0.03em]">
            {comparison.name || "Your profiles"}
          </h1>
          <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 font-mono text-[13px]">
            {details.length > 0 && <span>{details.join(" · ")}</span>}
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setSettingsOpen(true)}
              className="text-foreground -my-1 font-sans font-semibold"
            >
              <Pencil className="size-3.5" />
              {detailsAction}
            </Button>
          </div>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <Tabs
            value={view}
            onValueChange={(v) =>
              setView(
                v === "preview" || v === "feedback" || v === "friends"
                  ? v
                  : "edit",
              )
            }
          >
            <TabsList>
              <TabsTrigger value="edit">Edit</TabsTrigger>
              <TabsTrigger value="preview">Preview</TabsTrigger>
              <TabsTrigger value="feedback">Feedback</TabsTrigger>
              <TabsTrigger value="friends">Friends</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="outline" onClick={() => setLibraryOpen(true)}>
            Photos{libraryCount > 0 && ` · ${libraryCount}`}
          </Button>
          <Button variant="outline" onClick={() => setShareOpen(true)}>
            Share
          </Button>
          {chat && (
            <Button
              variant="outline"
              onClick={() =>
                chat.ask(
                  undefined,
                  view === "feedback" && feedbackColumn
                    ? { columnId: feedbackColumn }
                    : undefined,
                )
              }
            >
              <Sparkles className="text-primary size-4" />
              Ask
            </Button>
          )}
          <Button onClick={() => openAdd("new")}>Add profile</Button>
        </div>
      </div>

      {view === "friends" ? (
        <FriendsTab
          comparison={comparison}
          onShare={() => setShareOpen(true)}
        />
      ) : null}

      {/* Stays mounted so a visit to Edit or Preview keeps its progress. */}
      <div hidden={view !== "feedback"}>
        <FeedbackTab
          comparison={comparison}
          onView={setView}
          onScope={setFeedbackColumn}
        />
      </div>

      {/* Desktop: Side-by-side columns */}
      {/* Full bleed, like Homi's board: the scroller spans the whole main
          area so columns slide to the sidebar edge instead of being clipped
          at the page gutter; the padding keeps the first and last columns
          on the content edges. */}
      <div
        className={cn(
          "relative -mt-1 ml-[calc(50%-50cqw)] hidden w-[100cqw] items-start gap-5 overflow-x-auto overscroll-x-contain px-[calc(50cqw-50%)] pt-1 pb-2 lg:flex [&>*]:w-[360px] [&>*]:shrink-0",
          (view === "feedback" || view === "friends") && "lg:hidden",
        )}
      >
        {comparison.columns.map((column, index) => (
          <ComparisonColumn
            key={column.id}
            column={column}
            comparisonId={comparison.id}
            profileName={comparison.profileName || undefined}
            age={comparison.age || undefined}
            heightCm={column.heightCm || undefined}
            city={column.city || undefined}
            canMoveLeft={index > 0}
            canMoveRight={index < comparison.columns.length - 1}
            onMove={(direction) => handleMoveColumn(column.id, direction)}
            mode={mode}
            copyFrom={copyFromFor(column.id)}
            profileCount={comparison.columns.length}
            owner={who || undefined}
            interests={column.interests ?? []}
          />
        ))}
        <AddProfileColumn
          mode={mode}
          suggestions={addSuggestions}
          hasProfiles={comparison.columns.length > 0}
          onlyProfileName={
            onlyColumn
              ? onlyColumn.title ||
                getProviderConfig(onlyColumn.dataProvider).name
              : undefined
          }
          busy={addColumnMutation.isPending || duplicateMutation.isPending}
          onAdd={handleAddColumn}
          onOpenNew={() => openAdd("new")}
          onVariation={() =>
            onlyColumn
              ? duplicateMutation.mutate({ columnId: onlyColumn.id })
              : openAdd("variation")
          }
        />
      </div>

      {/* Mobile: Tabs */}
      <div
        className={cn(
          "lg:hidden",
          (view === "feedback" || view === "friends") && "hidden",
        )}
      >
        {firstColumn ? (
          <Tabs defaultValue={firstColumn.id}>
            <TabsList className="w-full justify-start overflow-x-auto [scrollbar-width:none]">
              {comparison.columns.map((column) => (
                <TabsTrigger
                  key={column.id}
                  value={column.id}
                  className="flex-1 shrink-0"
                >
                  {column.title || getProviderConfig(column.dataProvider).name}
                </TabsTrigger>
              ))}
              <TabsTrigger value="add" className="flex-1">
                <Plus className="h-4 w-4" />
              </TabsTrigger>
            </TabsList>
            {comparison.columns.map((column, index) => (
              <TabsContent key={column.id} value={column.id}>
                <ComparisonColumn
                  column={column}
                  comparisonId={comparison.id}
                  profileName={comparison.profileName || undefined}
                  age={comparison.age || undefined}
                  heightCm={column.heightCm || undefined}
                  city={column.city || undefined}
                  canMoveLeft={index > 0}
                  canMoveRight={index < comparison.columns.length - 1}
                  onMove={(direction) => handleMoveColumn(column.id, direction)}
                  mode={mode}
                  copyFrom={copyFromFor(column.id)}
                  profileCount={comparison.columns.length}
                  owner={who || undefined}
                  interests={column.interests ?? []}
                />
              </TabsContent>
            ))}
            <TabsContent value="add">
              <div className="border-muted-foreground/25 flex items-center justify-center rounded-lg border-2 border-dashed py-12">
                <Button
                  variant="ghost"
                  onClick={() => openAdd("new")}
                  className="flex-col gap-2"
                >
                  <Plus className="text-muted-foreground h-8 w-8" />
                  <span className="text-muted-foreground">Add profile</span>
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        ) : (
          <div className="border-muted-foreground/25 flex items-center justify-center rounded-lg border-2 border-dashed py-12">
            <Button
              variant="ghost"
              onClick={() => openAdd("new")}
              className="flex-col gap-2"
            >
              <Plus className="text-muted-foreground h-8 w-8" />
              <span className="text-muted-foreground">
                Add your first profile
              </span>
            </Button>
          </div>
        )}
      </div>

      {/* Photo library - upload, analyze, build an AI draft, see results */}
      <PhotoLibraryDialog
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        comparisonId={comparison.id}
      />

      {/* Settings Dialog */}
      <DialogRoot open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Comparison Settings</DialogTitle>
            <DialogDescription>
              Name the comparison and say who it is. Your name and age are saved
              to your account, so every comparison shows them. Height, job and
              the rest are set on each profile.
            </DialogDescription>
          </DialogHeader>

          <FormProvider {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <Controller
                control={form.control}
                name="name"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name}>
                      Comparison name
                    </FieldLabel>
                    <Input
                      placeholder={`e.g., ${getDefaultComparisonName()}`}
                      {...field}
                      id={field.name}
                      aria-invalid={fieldState.invalid}
                    />
                    <FieldDescription>
                      Also the headline on your public share page.
                    </FieldDescription>
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <Controller
                  control={form.control}
                  name="profileName"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={field.name}>Your Name</FieldLabel>
                      <Input
                        placeholder="e.g., John"
                        {...field}
                        id={field.name}
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />

                <Controller
                  control={form.control}
                  name="age"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={field.name}>Age</FieldLabel>
                      <Input
                        type="number"
                        placeholder="e.g., 28"
                        {...field}
                        id={field.name}
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSettingsOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          </FormProvider>
        </DialogContent>
      </DialogRoot>

      <ShareComparisonDialog
        comparison={comparison}
        open={shareOpen}
        onOpenChange={setShareOpen}
        busy={updateMutation.isPending}
        onPublicChange={setPublic}
      />

      <AddProfileDialog
        open={addColumnOpen}
        onOpenChange={setAddColumnOpen}
        view={addView}
        onViewChange={setAddView}
        profiles={variationSources}
        busy={addColumnMutation.isPending || duplicateMutation.isPending}
        composing={composing}
        onAdd={handleAddColumn}
        onCompose={handleComposeColumn}
        onVariation={(columnId) => duplicateMutation.mutate({ columnId })}
      />
    </div>
  );
}
