"use client";

import { useEffect } from "react";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Controller,
  useForm,
  zodResolver,
  Field,
  FieldLabel,
  FieldError,
} from "@/components/ui/form-new";
import { CountrySelect } from "@/components/ui/form-inputs/CountrySelect";
import { useDomain } from "@/domain/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getContinentFromCountry } from "@/lib/utils/continent";
import { Globe } from "lucide-react";
import { useSaveGroupEntry } from "./save-group";
import { SaveStatus, SettingRow } from "./settings-ui";

const locationSchema = z.object({
  timeZone: z.string().optional(),
  city: z.string().optional(),
  country: z.string().length(2).optional(), // ISO-2 only
  region: z.string().optional(),
});

type LocationFormData = z.infer<typeof locationSchema>;

export function LocationForm() {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: user } = useQuery(domain.user.me.queryOptions());

  const form = useForm<LocationFormData>({
    resolver: zodResolver(locationSchema),
    defaultValues: {
      timeZone: "",
      city: "",
      country: "",
      region: "",
    },
  });

  const updateLocation = useMutation(
    domain.user.updateLocation.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(domain.user.me.queryOptions());
      },
    }),
  );

  const detectMutation = useMutation(
    domain.user.detectLocation.mutationOptions({
      onSuccess: (result) => {
        if (!result.detected) return;
        // Invalidate user query to trigger refetch and update form
        void queryClient.invalidateQueries(domain.user.me.queryOptions());
      },
    }),
  );

  // Load user data into form
  useEffect(() => {
    if (user) {
      form.reset({
        timeZone: user.timeZone ?? "",
        city: user.city ?? "",
        country: user.country ?? "",
        region: user.region ?? "",
      });
    }
  }, [user, form]);

  // Watch country for continent display
  const selectedCountry = form.watch("country");
  const continent = getContinentFromCountry(selectedCountry);

  const onSubmit = (data: LocationFormData) => {
    updateLocation.mutate(data);
  };
  const submit = form.handleSubmit(onSubmit);

  useSaveGroupEntry({
    dirty: form.formState.isDirty,
    pending: updateLocation.isPending,
    save: () => void submit(),
  });

  return (
    <SettingRow
      label="Where you live"
      description="Sets your comparison cohort."
    >
      <form
        onSubmit={submit}
        className="grid max-w-[520px] gap-2.5 sm:grid-cols-2"
      >
        {/* Country - Use existing CountrySelect component */}
        <CountrySelect
          control={form.control}
          name="country"
          label="Country"
          placeholder="Country"
          className="[&>[data-slot=field-label]]:sr-only"
        />

        {/* City */}
        <Controller
          control={form.control}
          name="city"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name} className="sr-only">
                City
              </FieldLabel>
              <Input
                {...field}
                id={field.name}
                aria-invalid={fieldState.invalid}
                placeholder="City"
                autoComplete="address-level2"
              />
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        {/* Timezone */}
        <Controller
          control={form.control}
          name="timeZone"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid} className="sm:col-span-2">
              <FieldLabel htmlFor={field.name} className="sr-only">
                Timezone
              </FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <Globe aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  {...field}
                  id={field.name}
                  aria-invalid={fieldState.invalid}
                  placeholder="Timezone, e.g. Europe/London"
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="xs"
                    className="text-primary hover:text-primary font-semibold"
                    onClick={() => detectMutation.mutate()}
                    disabled={detectMutation.isPending}
                  >
                    {detectMutation.isPending ? "Detecting..." : "Detect"}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        {/* Continent - read-only, derived from country */}
        <p className="text-muted-foreground text-xs sm:col-span-2">
          {continent ? `Continent: ${continent}, from your country. ` : ""}
          Timezones use the IANA format.
        </p>

        {detectMutation.data && !detectMutation.data.detected && (
          <p
            role="status"
            className="text-muted-foreground text-sm sm:col-span-2"
          >
            {detectMutation.data.message}
          </p>
        )}
        {detectMutation.isError && (
          <p role="alert" className="text-destructive text-sm sm:col-span-2">
            {detectMutation.error.message}
          </p>
        )}
        <div className="empty:hidden sm:col-span-2">
          <SaveStatus
            success={updateLocation.isSuccess}
            error={updateLocation.error}
            successText="Location updated."
          />
        </div>
      </form>
    </SettingRow>
  );
}
