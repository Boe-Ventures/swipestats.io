"use client";

import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { SimpleDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/toast";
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

import { useDomain } from "@/domain/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { dataProviderEnum } from "@/server/db/schema";
import { getDefaultComparisonName } from "./_lib/default-name";

interface CreateComparisonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const AVAILABLE_APPS = dataProviderEnum.enumValues;

// Form validation schema
const formSchema = z.object({
  name: z.string().max(255).optional(),
  profileName: z.string().max(255).optional(),
  age: z
    .string()
    .optional()
    .refine(
      (val) => !val || (!isNaN(Number(val)) && Number(val) > 0),
      "Age must be a positive number",
    ),
  heightCm: z
    .string()
    .optional()
    .refine(
      (val) => !val || (!isNaN(Number(val)) && Number(val) > 0),
      "Height must be a positive number",
    ),
  city: z.string().optional(),
  nationality: z.string().optional(),
  hometown: z.string().optional(),
  defaultBio: z.string().optional(),
  columns: z
    .array(z.enum(dataProviderEnum.enumValues))
    .min(1, "Please add at least one profile"),
});

type FormValues = z.infer<typeof formSchema>;

export function CreateComparisonDialog({
  open,
  onOpenChange,
}: CreateComparisonDialogProps) {
  const router = useRouter();
  const domain = useDomain();
  const queryClient = useQueryClient();

  const defaultName = getDefaultComparisonName();
  const namePlaceholder = `e.g., ${defaultName}`;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: defaultName,
      profileName: "",
      age: "",
      heightCm: "",
      city: "",
      nationality: "",
      hometown: "",
      defaultBio: "",
      columns: ["TINDER", "HINGE"],
    },
  });

  const createMutation = useMutation(
    domain.profileCompare.create.mutationOptions({
      onSuccess: (newComparison) => {
        toast.success("Comparison created!");
        void queryClient.invalidateQueries(
          domain.profileCompare.list.queryOptions(),
        );
        form.reset();
        onOpenChange(false);
        // Navigate to detail page
        router.push(`/app/profile-compare/${newComparison.id}`);
      },
      onError: (error) => {
        toast.error(error.message || "Failed to create comparison");
      },
    }),
  );

  const columns = form.watch("columns");

  const handleAddColumn = () => {
    const currentColumns = form.getValues("columns");
    form.setValue("columns", [...currentColumns, "TINDER"], {
      shouldValidate: true,
    });
  };

  const handleRemoveColumn = (index: number) => {
    const currentColumns = form.getValues("columns");
    form.setValue(
      "columns",
      currentColumns.filter((_, i) => i !== index),
      { shouldValidate: true },
    );
  };

  const handleChangeColumn = (
    index: number,
    app: (typeof AVAILABLE_APPS)[number],
  ) => {
    const currentColumns = form.getValues("columns");
    const newColumns = [...currentColumns];
    newColumns[index] = app;
    form.setValue("columns", newColumns, { shouldValidate: true });
  };

  const onSubmit = (data: FormValues) => {
    const columnsData = data.columns.map((app) => ({
      dataProvider: app,
      bio: undefined,
    }));

    createMutation.mutate({
      name: data.name || undefined,
      profileName: data.profileName?.trim() || undefined,
      age: data.age ? parseInt(data.age, 10) : undefined,
      heightCm: data.heightCm ? parseInt(data.heightCm, 10) : undefined,
      city: data.city?.trim() || undefined,
      nationality: data.nationality?.trim() || undefined,
      hometown: data.hometown?.trim() || undefined,
      defaultBio: data.defaultBio || undefined,
      columns: columnsData,
    });
  };

  return (
    <SimpleDialog
      title="Create New Comparison"
      description="Compare your dating profiles across different apps"
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) form.reset();
        onOpenChange(isOpen);
      }}
      size="default"
    >
      <FormProvider {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          {/* Name */}
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={field.name}>Comparison name</FieldLabel>
                <Input
                  placeholder={namePlaceholder}
                  {...field}
                  id={field.name}
                  aria-invalid={fieldState.invalid}
                  autoFocus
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

          {/* Comparison Columns */}
          <Controller
            control={form.control}
            name="columns"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <div className="mb-3 flex items-center justify-between">
                  <FieldLabel htmlFor={field.name}>
                    Profiles to compare
                  </FieldLabel>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddColumn}
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Add profile
                  </Button>
                </div>

                <>
                  {columns.length === 0 ? (
                    <div className="bg-muted/50 flex items-center justify-center rounded-lg border border-dashed py-8">
                      <div className="text-center">
                        <p className="text-muted-foreground mb-2 text-sm">
                          No profiles yet
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAddColumn}
                        >
                          <Plus className="mr-1.5 h-3.5 w-3.5" />
                          Add your first profile
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {columns.map((app, index) => (
                        <div
                          key={index}
                          className="bg-background flex items-center gap-2 rounded-lg border p-2"
                        >
                          <Badge variant="secondary" className="min-w-[80px]">
                            Profile {index + 1}
                          </Badge>
                          <Select
                            value={app}
                            onValueChange={(value) => {
                              if (value !== null)
                                handleChangeColumn(index, value);
                            }}
                          >
                            <SelectTrigger className="flex-1">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {AVAILABLE_APPS.map((availableApp) => (
                                <SelectItem
                                  key={availableApp}
                                  value={availableApp}
                                >
                                  {availableApp.charAt(0) +
                                    availableApp.slice(1).toLowerCase()}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {columns.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveColumn(index)}
                              className="text-destructive hover:text-destructive"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
                <FieldDescription>
                  Add more than one profile from the same app to A/B test
                  different versions (e.g., two Tinder profiles)
                </FieldDescription>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          {/* About you - the cross-app identity fields. Stored on the parent
              comparison and rendered into every column's preview; all optional
              and editable later in Settings. */}
          <div>
            <FieldLabel className="mb-3 block">About you (optional)</FieldLabel>
            <div className="grid grid-cols-2 gap-3">
              <Controller
                control={form.control}
                name="profileName"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <Input
                      placeholder="Your name"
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
                    <Input
                      type="number"
                      placeholder="Age"
                      min={18}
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
                name="heightCm"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <Input
                      type="number"
                      placeholder="Height (cm)"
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
                name="city"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <Input
                      placeholder="City"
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
                name="nationality"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <Input
                      placeholder="Nationality"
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
                name="hometown"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <Input
                      placeholder="Hometown"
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
            <FieldDescription className="mt-2">
              Shared across all your app profiles - shown in the previews and on
              your share page.
            </FieldDescription>
          </div>

          {/* Default Bio */}
          <Controller
            control={form.control}
            name="defaultBio"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={field.name}>
                  Default Bio (optional)
                </FieldLabel>
                <textarea
                  placeholder="A bio that applies to all apps (you can customize per app later)"
                  className="border-input bg-background min-h-24 w-full rounded-md border px-3 py-2 text-sm"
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

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                form.reset();
                onOpenChange(false);
              }}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creating..." : "Create Comparison"}
            </Button>
          </div>
        </form>
      </FormProvider>
    </SimpleDialog>
  );
}
