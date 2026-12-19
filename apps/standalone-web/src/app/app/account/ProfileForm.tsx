"use client";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/form-new";
import { useDomain } from "@/domain/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const schema = z.object({
  name: z.string().trim(),
  displayUsername: z.string().trim(),
});

export function ProfileForm() {
  const domain = useDomain();
  const queryClient = useQueryClient();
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
    <form
      noValidate
      onSubmit={form.handleSubmit(handleSubmit)}
      className="space-y-4"
    >
      <Field>
        <FieldLabel htmlFor="name">Name</FieldLabel>
        <Input
          id="name"
          type="text"
          placeholder="Your name"
          {...form.register("name")}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="displayUsername">Display Username</FieldLabel>
        <Input
          id="displayUsername"
          type="text"
          placeholder="Your display username"
          {...form.register("displayUsername")}
        />
      </Field>

      <Button type="submit" disabled={updateProfile.isPending}>
        {updateProfile.isPending ? "Saving..." : "Save Changes"}
      </Button>

      {updateProfile.isSuccess && (
        <p className="text-sm text-green-600 dark:text-green-400">
          Profile updated successfully!
        </p>
      )}
      {updateProfile.isError && (
        <p className="text-destructive text-sm">
          Error: {updateProfile.error.message}
        </p>
      )}
    </form>
  );
}
