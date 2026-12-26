"use client";

import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Activity,
  Briefcase,
  Camera,
  ChevronRight,
  Crown,
  FileText,
  GraduationCap,
  Heart,
  ImagePlus,
  MapPin,
  Plane,
  Sparkles,
  Users,
} from "lucide-react";
import { z } from "zod";

import { AppLogo } from "@/components/AppLogo";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Dialog } from "@/components/ui/dialog";
import { DatePickerField } from "@/components/ui/form-inputs/DatePickerField";
import {
  Controller,
  Field,
  FieldError,
  FieldLabel,
  useForm,
  zodResolver,
} from "@/components/ui/form-new";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useDomain } from "@/domain/react";
import { entriesOf } from "@/lib/utils/guards";
import type { Event, EventType } from "@/server/db/schema";
import { eventTypeEnum } from "@/server/db/schema";

/** `example` is the name field's placeholder, for types worth a real name. */
const EVENT_TYPES: Record<
  EventType,
  { label: string; icon: React.ReactNode; example?: string }
> = {
  TRIP: { label: "Trip", icon: <Plane />, example: "Trip to Colombia" },
  RELATIONSHIP: { label: "Relationship", icon: <Heart /> },
  NEW_LOCATION: {
    label: "New city",
    icon: <MapPin />,
    example: "Moved to Oslo",
  },
  NEW_JOB: { label: "New job", icon: <Briefcase /> },
  GRADUATION: { label: "Graduation", icon: <GraduationCap /> },
  FRIENDS_WITH_BENEFITS: { label: "Friends with benefits", icon: <Users /> },
  NEW_PHOTOS: { label: "New photos", icon: <Camera /> },
  NEW_FIRST_PHOTO: { label: "New first photo", icon: <ImagePlus /> },
  NEW_BIO: { label: "New bio", icon: <FileText /> },
  SUBSCRIPTION: {
    label: "Subscription",
    icon: <Crown />,
    example: "Tinder Gold",
  },
  JOINED_TINDER: { label: "Joined Tinder", icon: <AppLogo app="tinder" /> },
  JOINED_HINGE: { label: "Joined Hinge", icon: <AppLogo app="hinge" /> },
  JOINED_SWIPESTATS: { label: "Joined SwipeStats", icon: <Activity /> },
  CUSTOM: {
    label: "Something else",
    icon: <Sparkles />,
    example: "What happened?",
  },
};

const eventSchema = z
  .object({
    type: z.enum(eventTypeEnum.enumValues),
    name: z.string().trim().max(255),
    startDate: z.date({ error: "Pick a start date" }),
    endDate: z.date().optional(),
  })
  .refine((v) => v.type !== "CUSTOM" || v.name, {
    message: "Give it a name",
    path: ["name"],
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    message: "The end can't be before the start",
    path: ["endDate"],
  });
type EventValues = z.infer<typeof eventSchema>;

const day = (date: Date) => format(new Date(date), "MMM d, yyyy");

/** Add life events to the activity chart, and edit the ones already there. */
export function AddEventDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [view, setView] = useState<"new" | "list" | Event>("new");
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Every opening starts on a blank event. Reset here and not on close, so
  // the content doesn't swap while the dialog fades out.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setView("new");
  }

  const formId = useId();
  const domain = useDomain();
  const queryClient = useQueryClient();
  const events =
    useQuery(
      domain.event.list.queryOptions({
        input: undefined,
        refetchOnWindowFocus: false,
      }),
    ).data ?? [];

  const saved = (message: string) => ({
    onSuccess: () => {
      toast.success(message);
      setConfirmDelete(false);
      setView("list");
      void queryClient.invalidateQueries({ queryKey: domain.event.list.key() });
    },
    onError: (error: Error) => {
      toast.error(error.message || "That didn't save. Try again.");
    },
  });
  const create = useMutation(
    domain.event.create.mutationOptions(saved("Event added")),
  );
  const update = useMutation(
    domain.event.update.mutationOptions(saved("Event updated")),
  );
  const remove = useMutation(
    domain.event.delete.mutationOptions(saved("Event deleted")),
  );
  const saving = create.isPending || update.isPending;

  const editing = typeof view === "object" ? view : null;
  const showList = view === "list" && events.length > 0;

  const onSubmit = ({ name, endDate, ...rest }: EventValues) => {
    const values = { ...rest, name: name || EVENT_TYPES[rest.type].label };
    if (editing)
      update.mutate({ ...values, id: editing.id, endDate: endDate ?? null });
    else create.mutate({ ...values, endDate });
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={
          editing ? "Edit event" : events.length ? "Life events" : "Add event"
        }
        subHeader={
          !editing && events.length > 0 ? (
            <Tabs<"new" | "list">
              value={showList ? "list" : "new"}
              onValueChange={setView}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="new">New event</TabsTrigger>
                <TabsTrigger value="list">
                  Your events
                  <span className="text-muted-foreground tabular-nums">
                    {events.length}
                  </span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          ) : undefined
        }
        footer={
          showList ? undefined : (
            <div className="flex items-center justify-end gap-2">
              {editing && (
                <Button
                  variant="ghost"
                  className="text-destructive hover:text-destructive mr-auto -ml-4"
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() =>
                  editing ? setView("list") : onOpenChange(false)
                }
              >
                Cancel
              </Button>
              <Button type="submit" form={formId} disabled={saving}>
                {saving ? "Saving…" : editing ? "Save" : "Add event"}
              </Button>
            </div>
          )
        }
      >
        {showList ? (
          <ul className="divide-y rounded-lg border">
            {events.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => setView(event)}
                  className="hover:bg-muted/50 focus-visible:ring-ring/50 flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
                >
                  <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-md [&_svg]:size-4">
                    {EVENT_TYPES[event.type].icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {event.name}
                    </span>
                    <span className="ss-mono text-muted-foreground block text-xs">
                      {day(event.startDate)}
                      {event.endDate && ` to ${day(event.endDate)}`}
                    </span>
                  </span>
                  <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EventForm
            key={editing?.id ?? "new"}
            id={formId}
            event={editing}
            onSubmit={onSubmit}
          />
        )}
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {editing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              It comes off your charts. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => editing && remove.mutate({ id: editing.id })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function EventForm({
  id,
  event,
  onSubmit,
}: {
  id: string;
  event: Event | null;
  onSubmit: (values: EventValues) => void;
}) {
  const form = useForm<EventValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      type: event?.type ?? "TRIP",
      name: event?.name ?? "",
      startDate: event ? new Date(event.startDate) : new Date(),
      endDate: event?.endDate ? new Date(event.endDate) : undefined,
    },
  });
  const [type, startDate, endDate] = form.watch([
    "type",
    "startDate",
    "endDate",
  ]);
  const placeholder = EVENT_TYPES[type].example ?? EVENT_TYPES[type].label;
  const years = { fromYear: 1990, toYear: new Date().getFullYear() + 5 };

  return (
    <form
      id={id}
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex flex-col gap-5"
    >
      <div role="group" aria-label="Type" className="flex flex-wrap gap-2">
        {entriesOf(EVENT_TYPES).map(([value, { icon, label }]) => (
          <Chip
            key={value}
            variant="choice"
            selected={type === value}
            className="gap-1.5"
            onClick={() =>
              form.setValue("type", value, {
                shouldValidate: form.formState.isSubmitted,
              })
            }
          >
            {icon}
            {label}
          </Chip>
        ))}
      </div>

      <Controller
        control={form.control}
        name="name"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={`${id}-name`}>
              Name
              {type !== "CUSTOM" && (
                <span className="text-muted-foreground ml-1.5 font-normal">
                  optional
                </span>
              )}
            </FieldLabel>
            <Input
              {...field}
              id={`${id}-name`}
              placeholder={placeholder}
              aria-invalid={fieldState.invalid}
            />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
        <DatePickerField
          control={form.control}
          name="startDate"
          label="Start"
          {...years}
        />
        <div className="relative">
          <DatePickerField
            control={form.control}
            name="endDate"
            label="End"
            placeholder="No end date"
            disabledDates={(date) => !!startDate && date < startDate}
            {...years}
          />
          {endDate && (
            <button
              type="button"
              onClick={() =>
                form.setValue("endDate", undefined, { shouldValidate: true })
              }
              className="text-muted-foreground hover:text-foreground absolute top-0 right-0 text-xs underline-offset-4 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
