"use client";
import type { ReactNode } from "react";
import { useId } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { useDomain } from "@/domain/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { SaveStatus, SettingRow, SettingsFooter } from "./settings-ui";

const schema = z.object({
  name: z.string().trim(),
  displayUsername: z.string().trim(),
});

/**
 * Name and username rows, then `children` (rows with their own logic), then
 * the Save strip for this form.
 */
export function ProfileForm({ children }: { children?: ReactNode }) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const formId = useId();
  const { data: user } = useQuery(domain.user.me.queryOptions());

  const form = useForm({
    resolver: zodResolver(schema),
    values: {
      name: user?.name ?? "",
      displayUsername: user?.displayUsername ?? "",
    },
    resetOptions: { keepDirtyValues: true },
  });
  const updateProfile = useMutation(
    domain.user.updateProfile.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(domain.user.me.queryOptions());
      },
    }),
  );

  const handleSubmit = ({ name, displayUsername }: z.output<typeof schema>) => {
    updateProfile.mutate({
      name: name || undefined,
      displayUsername: displayUsername || undefined,
    });
  };

  return (
    <>
      <form id={formId} noValidate onSubmit={form.handleSubmit(handleSubmit)}>
        <SettingRow
          label="Name"
          description="Only you see this."
          htmlFor="name"
        >
          <Input
            id="name"
            type="text"
            placeholder="Your name"
            autoComplete="name"
            className="max-w-[360px]"
            {...form.register("name")}
          />
        </SettingRow>
        <SettingRow
          label="Username"
          description="Your display name in SwipeStats."
          htmlFor="displayUsername"
        >
          <InputGroup className="max-w-[360px]">
            <InputGroupAddon>
              <InputGroupText>@</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              id="displayUsername"
              type="text"
              placeholder="Choose a username"
              autoComplete="username"
              {...form.register("displayUsername")}
            />
          </InputGroup>
        </SettingRow>
      </form>

      {children}

      <SettingsFooter
        action={
          <Button
            type="submit"
            form={formId}
            variant="outline"
            size="sm"
            loading={updateProfile.isPending}
            disabled={!form.formState.isDirty || updateProfile.isPending}
          >
            Save
          </Button>
        }
      >
        <SaveStatus
          success={updateProfile.isSuccess}
          error={updateProfile.error}
          successText="Profile updated."
        />
      </SettingsFooter>
    </>
  );
}
