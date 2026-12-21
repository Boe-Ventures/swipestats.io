"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { SimpleDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldDescription } from "@/components/ui/form-new";
import { toast } from "@/components/ui/toast";

import { useDomain } from "@/domain/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authClient } from "@/server/better-auth/client";
import type { DataProvider } from "@/server/db/schema";

interface PublishDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shareKey: string;
  selectedPhotos: string[];
  dataProvider: DataProvider;
  /** Who the version goes to, for the title. Null when the share has no name. */
  ownerName: string | null;
  onSuccess: () => void;
}

const FORM_ID = "friend-publish-form";

export function PublishDialog({
  open,
  onOpenChange,
  shareKey,
  selectedPhotos,
  dataProvider,
  ownerName,
  onSuccess,
}: PublishDialogProps) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [isCreatingSession, setIsCreatingSession] = useState(false);

  const createColumnMutation = useMutation(
    domain.profileCompare.createFriendColumn.mutationOptions({
      onSuccess: () => {
        setName("");
        setIsCreatingSession(false);
        onOpenChange(false);
        void queryClient.invalidateQueries(
          domain.profileCompare.getPublic.queryOptions({ input: { shareKey } }),
        );
        onSuccess();
      },
      onError: (error) => {
        toast.error(error.message || "Failed to send your version");
        setIsCreatingSession(false);
      },
    }),
  );

  const updateNameMutation = useMutation(
    domain.profileCompare.updateAnonymousUserName.mutationOptions({
      onError: (error) => {
        toast.error(error.message || "Failed to set your name");
        setIsCreatingSession(false);
      },
    }),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();

    if (!trimmedName) {
      toast.error("Please enter your name");
      return;
    }

    if (selectedPhotos.length === 0) {
      toast.error("Please select at least one photo");
      return;
    }

    setIsCreatingSession(true);

    try {
      // Step 1: Create anonymous session
      const sessionResult = await authClient.signIn.anonymous({
        fetchOptions: {
          headers: {
            "X-Anonymous-Source": "comparison_view",
          },
        },
      });
      if (sessionResult.error) {
        throw new Error(
          sessionResult.error.message || "Failed to create session",
        );
      }

      // Step 2: Update user name
      await updateNameMutation.mutateAsync({ name: trimmedName });

      // Step 3: Create column with auto-generated label from name
      const columnLabel = `${trimmedName}'s Version`;
      await createColumnMutation.mutateAsync({
        shareKey,
        columnLabel,
        photoAttachmentIds: selectedPhotos,
        dataProvider,
      });
    } catch (err) {
      console.error("Publish error:", err);
      toast.error(err instanceof Error ? err.message : "Something went wrong");
      setIsCreatingSession(false);
    }
  };

  const isLoading =
    isCreatingSession ||
    updateNameMutation.isPending ||
    createColumnMutation.isPending;

  return (
    <SimpleDialog
      title={ownerName ? `Send to ${ownerName}` : "Send your version"}
      description="Add your name so they know whose version it is."
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            loading={isLoading}
            disabled={!name.trim()}
          >
            Send
          </Button>
        </div>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit}>
        <Field>
          <FieldLabel htmlFor="friend-name">Your name</FieldLabel>
          <Input
            id="friend-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your first name"
            disabled={isLoading}
            autoFocus
            maxLength={100}
          />
          <FieldDescription>
            This makes a guest account, no sign-up. Your version is called
            &quot;{name.trim() || "Your"}&apos;s Version&quot;.
          </FieldDescription>
        </Field>
      </form>
    </SimpleDialog>
  );
}
