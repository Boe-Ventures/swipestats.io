"use client";

import { useState, useEffect } from "react";
import { Download, Pencil, List, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SimpleDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/form-new";
import { toast } from "@/components/ui/toast";

import { useDomain } from "@/domain/react";
import type { RouterOutputs } from "@/domain/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PromptSelector } from "./prompt-selector";
import type { Prompt, PromptSource } from "@/lib/prompt-bank";
import { type PhotoCrop } from "@/lib/photo-crop";
import { downloadCroppedPhoto } from "@/lib/photo-crop-download";
import { PhotoCropper } from "./photo-cropper";
import { Spinner } from "@/components/ui/spinner";

type ContentItem =
  RouterOutputs["profileCompare"]["get"]["columns"][number]["content"][number];

interface EditContentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  content: ContentItem | null;
  comparisonId: string;
  currentApp?: PromptSource;
  /** The app this column is for, e.g. "Tinder". */
  appName?: string;
  /**
   * Removes this content from the profile. Also the delete path on touch,
   * where the grid tiles' hover-only trash button doesn't exist.
   */
  onDelete?: (contentId: string) => void;
}

export function EditContentDialog({
  open,
  onOpenChange,
  content,
  comparisonId,
  currentApp,
  appName,
  onDelete,
}: EditContentDialogProps) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const [caption, setCaption] = useState("");
  const [crop, setCrop] = useState<PhotoCrop | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [answer, setAnswer] = useState("");
  const [promptSelectorOpen, setPromptSelectorOpen] = useState(false);

  // Initialize form when content changes
  useEffect(() => {
    if (content) {
      setCaption(content.caption || "");
      setCrop(content.crop ?? null);
      setPrompt(content.prompt || "");
      setAnswer(content.answer || "");
    }
  }, [content]);

  const updateMutation = useMutation(
    domain.profileCompare.updateContent.mutationOptions({
      onSuccess: () => {
        toast.success("Content updated!");
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
        onOpenChange(false);
      },
      onError: (error) => {
        toast.error(error.message || "Failed to update content");
      },
    }),
  );

  const handleSelectPrompt = (selectedPrompt: Prompt) => {
    setPrompt(selectedPrompt.text);
  };

  const handleSave = () => {
    if (!content) return;

    if (content.type === "photo") {
      // An empty caption removes it; a null crop shows the photo uncropped.
      updateMutation.mutate({
        contentId: content.id,
        caption: caption.trim(),
        crop,
      });
    } else if (content.type === "prompt") {
      // For prompts, update prompt and answer
      if (!prompt.trim() || !answer.trim()) {
        toast.error("Prompt and answer are required");
        return;
      }
      updateMutation.mutate({
        contentId: content.id,
        prompt: prompt.trim(),
        answer: answer.trim(),
      });
    }
  };

  const handleClose = () => {
    onOpenChange(false);
    // Reset form
    setCaption("");
    setCrop(null);
    setPrompt("");
    setAnswer("");
  };

  if (!content) return null;

  return (
    <>
      <SimpleDialog
        title={content.type === "photo" ? "Edit photo" : "Edit prompt"}
        description={
          content.type === "photo"
            ? `How ${appName ?? "this app"} shows the photo, and its caption`
            : "Update the prompt and answer"
        }
        open={open}
        onOpenChange={handleClose}
        footer={
          <div className="flex items-center gap-3">
            {onDelete && (
              <Button
                variant="ghost"
                onClick={() => {
                  onDelete(content.id);
                  handleClose();
                }}
                className="text-destructive hover:text-destructive mr-auto"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Remove
              </Button>
            )}
            <Button variant="outline" onClick={handleClose} className="ml-auto">
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={updateMutation.isPending}>
              {updateMutation.isPending ? (
                <>
                  <Spinner className="mr-2 h-4 w-4" />
                  Saving...
                </>
              ) : (
                <>
                  <Pencil className="mr-2 h-4 w-4" />
                  Save changes
                </>
              )}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 py-4">
          {content.type === "photo" && (
            <>
              {content.attachment && (
                <>
                  <PhotoCropper
                    url={content.attachment.url}
                    crop={crop}
                    onChange={setCrop}
                    appName={appName}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="self-start"
                    disabled={downloading}
                    onClick={() => {
                      const url = content.attachment?.url;
                      if (!url) return;
                      setDownloading(true);
                      downloadCroppedPhoto(
                        url,
                        crop,
                        `${(appName ?? "profile").toLowerCase()}-photo-${content.order + 1}.jpg`,
                      )
                        .catch((error: unknown) =>
                          toast.error(
                            error instanceof Error
                              ? error.message
                              : "The photo could not be saved",
                          ),
                        )
                        .finally(() => setDownloading(false));
                    }}
                  >
                    {downloading ? (
                      <Spinner className="h-4 w-4" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    Download cropped photo
                  </Button>
                </>
              )}

              <Field>
                <FieldLabel htmlFor="caption">Caption</FieldLabel>
                <Input
                  id="caption"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="e.g., Too tall to be a hobbit"
                />
                <p className="text-muted-foreground text-xs">
                  Leave empty to remove caption
                </p>
              </Field>
            </>
          )}

          {content.type === "prompt" && (
            <>
              <Field>
                <div className="flex items-center justify-between">
                  <FieldLabel htmlFor="prompt">Prompt</FieldLabel>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPromptSelectorOpen(true)}
                    className="h-auto px-2 py-1 text-xs"
                  >
                    <List className="mr-1 h-3 w-3" />
                    Browse Prompts
                  </Button>
                </div>
                <Input
                  id="prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g., My simple pleasures"
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="answer">Answer</FieldLabel>
                <textarea
                  id="answer"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="e.g., Coffee and long walks"
                  className="border-input bg-background min-h-24 w-full rounded-md border px-3 py-2 text-sm"
                />
              </Field>
            </>
          )}
        </div>
      </SimpleDialog>

      {/* Prompt Selector Dialog */}
      <PromptSelector
        open={promptSelectorOpen}
        onOpenChange={setPromptSelectorOpen}
        onSelect={handleSelectPrompt}
        currentApp={currentApp}
      />
    </>
  );
}
