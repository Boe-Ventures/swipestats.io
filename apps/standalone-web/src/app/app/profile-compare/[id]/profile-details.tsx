"use client";

import { useEffect, useState } from "react";
import {
  AtSign,
  Baby,
  BookOpen,
  Check,
  ChevronRight,
  Cigarette,
  Dumbbell,
  Gift,
  GraduationCap,
  Heart,
  HeartHandshake,
  Landmark,
  Leaf,
  type LucideIcon,
  MessageCircle,
  Moon,
  PawPrint,
  Pill,
  Search,
  Sparkles,
  Users,
  Wine,
  X,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  DialogRoot,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { cn } from "@/components/ui/lib/utils";
import { useDomain } from "@/domain/react";
import type { RouterOutputs } from "@/domain/react";
import { EDUCATION_LABELS } from "@/lib/format";
import {
  CANNABIS_LABELS,
  CHILDREN_LABELS,
  DATING_INTENTION_LABELS,
  DRINKING_LABELS,
  FAMILY_PLAN_LABELS,
  HINGE_DRUG_LABELS,
  PET_LABELS,
  POLITICS_LABELS,
  RELATIONSHIP_TYPE_LABELS,
  RELIGION_LABELS,
  SMOKING_LABELS,
  TINDER_COMMUNICATION_STYLE_LABELS,
  TINDER_LOVE_LANGUAGE_LABELS,
  TINDER_SLEEPING_HABIT_LABELS,
  TINDER_SOCIAL_MEDIA_LABELS,
  WORKOUT_LABELS,
  ZODIAC_LABELS,
  type HingeDetails,
  type RayaDetails,
  type Pet,
  type TinderDetails,
} from "@/lib/profile-compare/profile-fields";
import type { ColumnProfileFields } from "@/lib/profile-compare/profile-fields.schemas";
import {
  interestCatalogFor,
  type InterestCatalog,
} from "@/lib/profile-compare/interest-catalog";
import { isOneOf } from "@/lib/utils/guards";
import { getProviderConfig } from "./provider-config";
import { ProviderIconChip } from "./provider-icon-chip";

type Column = RouterOutputs["profileCompare"]["get"]["columns"][number];

const sectionLabel =
  "text-muted-foreground font-mono text-[11px] tracking-[0.08em] uppercase";

function tinderDetailsOf(column: Column): TinderDetails {
  return column.dataProvider === "TINDER" ? column.providerDetails : {};
}
function hingeDetailsOf(column: Column): HingeDetails {
  return column.dataProvider === "HINGE" ? column.providerDetails : {};
}
function rayaDetailsOf(column: Column): RayaDetails {
  return column.dataProvider === "RAYA" ? column.providerDetails : {};
}

const keysOf = <T extends string>(labels: Record<T, string>) =>
  Object.keys(labels).filter((key): key is T => key in labels);
/** A stored value's label, or null when unset. */
const labelOf = <T extends string>(
  labels: Record<T, string>,
  value: T | null | undefined,
) => (value ? labels[value] : null);
const joined = (parts: (string | number | null | undefined | false)[]) =>
  parts.filter((part): part is string => Boolean(part)).join(", ");

// ---- Groups -------------------------------------------------------------

type GroupKey =
  | "looking"
  | "essentials"
  | "basics"
  | "lifestyle"
  | "interests"
  | "app";

const GROUP_TITLES: Record<GroupKey, string> = {
  looking: "Looking for",
  essentials: "Essentials",
  basics: "Basics",
  lifestyle: "Lifestyle",
  interests: "Interests",
  app: "Only on this app",
};

/** The shared fields each group saves. The app group saves providerDetails. */
const GROUP_FIELDS = {
  looking: ["datingIntention", "relationshipType"],
  essentials: [
    "heightCm",
    "city",
    "jobTitle",
    "company",
    "school",
    "educationLevel",
    "hometown",
    "languages",
  ],
  basics: ["zodiac", "familyPlans", "children", "religion", "politics"],
  lifestyle: ["drinking", "smoking", "cannabis", "workout", "pets"],
  interests: ["interests"],
  app: [],
} satisfies Record<GroupKey, (keyof ColumnProfileFields)[]>;

/** What each group's row on the card says. Empty means nothing is set. */
function groupSummary(column: Column, group: GroupKey): string {
  switch (group) {
    case "looking":
      return joined([
        labelOf(DATING_INTENTION_LABELS, column.datingIntention),
        labelOf(RELATIONSHIP_TYPE_LABELS, column.relationshipType),
      ]);
    case "essentials":
      return joined([
        column.heightCm && `${column.heightCm} cm`,
        [column.jobTitle, column.company].filter(Boolean).join(" at "),
        column.school,
        labelOf(EDUCATION_LABELS, column.educationLevel),
        column.city && `Lives in ${column.city}`,
        column.hometown && `From ${column.hometown}`,
        column.languages?.join(", "),
      ]);
    case "basics":
      return joined([
        labelOf(ZODIAC_LABELS, column.zodiac),
        labelOf(FAMILY_PLAN_LABELS, column.familyPlans),
        labelOf(CHILDREN_LABELS, column.children),
        labelOf(RELIGION_LABELS, column.religion),
        labelOf(POLITICS_LABELS, column.politics),
      ]);
    case "lifestyle":
      return joined([
        labelOf(DRINKING_LABELS, column.drinking),
        labelOf(SMOKING_LABELS, column.smoking),
        labelOf(CANNABIS_LABELS, column.cannabis),
        labelOf(WORKOUT_LABELS, column.workout),
        ...(column.pets ?? []).map((pet) => PET_LABELS[pet]),
      ]);
    case "interests":
      return joined(column.interests ?? []);
    case "app": {
      const tinder = tinderDetailsOf(column);
      const hinge = hingeDetailsOf(column);
      const raya = rayaDetailsOf(column);
      return joined([
        labelOf(TINDER_COMMUNICATION_STYLE_LABELS, tinder.communicationStyle),
        labelOf(TINDER_LOVE_LANGUAGE_LABELS, tinder.loveLanguage),
        labelOf(TINDER_SOCIAL_MEDIA_LABELS, tinder.socialMedia),
        labelOf(TINDER_SLEEPING_HABIT_LABELS, tinder.sleepingHabits),
        tinder.personalityType,
        hinge.ethnicities?.join(", "),
        labelOf(HINGE_DRUG_LABELS, hinge.drugs),
        raya.instagram && `@${raya.instagram}`,
        raya.website,
        raya.profileSong && `Song: ${raya.profileSong}`,
      ]);
    }
  }
}

const hasAppGroup = (column: Column) =>
  column.dataProvider === "TINDER" ||
  column.dataProvider === "HINGE" ||
  column.dataProvider === "RAYA";

/** The card section: one row per group, each opening its own dialog. */
export function ProfileDetailsSection({
  column,
  comparisonId,
  profileCount,
  owner,
}: {
  column: Column;
  comparisonId: string;
  /** Profiles in the comparison, for "Save to all N". */
  profileCount: number;
  /** Whose profiles these are, e.g. "Kristian, 34". */
  owner?: string;
}) {
  const [openGroup, setOpenGroup] = useState<GroupKey | null>(null);
  const appName = getProviderConfig(column.dataProvider).name;
  const groups = (
    [
      "looking",
      "essentials",
      "basics",
      "lifestyle",
      "interests",
      "app",
    ] as const
  ).filter((group) => group !== "app" || hasAppGroup(column));
  const titleOf = (group: GroupKey) =>
    group === "app" ? `Only on ${appName}` : GROUP_TITLES[group];

  return (
    <div className="space-y-2">
      <Label className={sectionLabel}>Details</Label>
      <div className="divide-y rounded-xl border">
        {groups.map((group) => {
          const summary = groupSummary(column, group);
          return (
            <button
              key={group}
              type="button"
              onClick={() => setOpenGroup(group)}
              className="hover:bg-muted/50 flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm transition-colors first:rounded-t-xl last:rounded-b-xl"
            >
              <span className="w-28 shrink-0 font-medium">
                {titleOf(group)}
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  summary ? "text-muted-foreground" : "text-foreground/40",
                )}
              >
                {summary || "Add"}
              </span>
              <ChevronRight className="text-muted-foreground size-4 shrink-0" />
            </button>
          );
        })}
      </div>
      {openGroup && (
        <GroupDialog
          key={openGroup}
          group={openGroup}
          title={titleOf(openGroup)}
          column={column}
          comparisonId={comparisonId}
          profileCount={profileCount}
          owner={owner}
          onClose={() => setOpenGroup(null)}
        />
      )}
    </div>
  );
}

// ---- Dialog -------------------------------------------------------------

type Draft = {
  heightCm: string;
  city: string;
  hometown: string;
  jobTitle: string;
  company: string;
  school: string;
  educationLevel: string | null;
  languages: string;
  datingIntention: string | null;
  relationshipType: string | null;
  zodiac: string | null;
  familyPlans: string | null;
  children: string | null;
  religion: string | null;
  politics: string | null;
  drinking: string | null;
  smoking: string | null;
  cannabis: string | null;
  workout: string | null;
  pets: Pet[];
  interests: string[];
  tinder: {
    communicationStyle: string | null;
    loveLanguage: string | null;
    socialMedia: string | null;
    sleepingHabits: string | null;
    personalityType: string;
  };
  hinge: { ethnicities: string; drugs: string | null };
  raya: { instagram: string; website: string; profileSong: string };
};

const splitList = (value: string) =>
  value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
const text = (value: string) => value.trim() || null;
/** Empty lists are stored as null, like any unset field. */
const listOrNull = <T,>(items: T[]) => (items.length > 0 ? items : null);
/** A chip value back to a typed field: none picked is null. */
const pick = <T extends string>(labels: Record<T, string>, value: unknown) =>
  isOneOf(keysOf(labels), value) ? value : null;

function draftOf(column: Column): Draft {
  const tinder = tinderDetailsOf(column);
  const hinge = hingeDetailsOf(column);
  const raya = rayaDetailsOf(column);
  return {
    heightCm: column.heightCm?.toString() ?? "",
    city: column.city ?? "",
    hometown: column.hometown ?? "",
    jobTitle: column.jobTitle ?? "",
    company: column.company ?? "",
    school: column.school ?? "",
    educationLevel: column.educationLevel,
    languages: (column.languages ?? []).join(", "),
    datingIntention: column.datingIntention,
    relationshipType: column.relationshipType,
    zodiac: column.zodiac,
    familyPlans: column.familyPlans,
    children: column.children,
    religion: column.religion,
    politics: column.politics,
    drinking: column.drinking,
    smoking: column.smoking,
    cannabis: column.cannabis,
    workout: column.workout,
    pets: column.pets ?? [],
    interests: column.interests ?? [],
    tinder: {
      communicationStyle: tinder.communicationStyle ?? null,
      loveLanguage: tinder.loveLanguage ?? null,
      socialMedia: tinder.socialMedia ?? null,
      sleepingHabits: tinder.sleepingHabits ?? null,
      personalityType: tinder.personalityType ?? "",
    },
    hinge: {
      ethnicities: (hinge.ethnicities ?? []).join(", "),
      drugs: hinge.drugs ?? null,
    },
    raya: {
      instagram: raya.instagram ?? "",
      website: raya.website ?? "",
      profileSong: raya.profileSong ?? "",
    },
  };
}

function fieldsOf(draft: Draft): ColumnProfileFields {
  const height = parseInt(draft.heightCm, 10);
  return {
    heightCm: Number.isFinite(height) ? height : null,
    city: text(draft.city),
    hometown: text(draft.hometown),
    jobTitle: text(draft.jobTitle),
    company: text(draft.company),
    school: text(draft.school),
    educationLevel: pick(EDUCATION_LABELS, draft.educationLevel),
    languages: listOrNull(splitList(draft.languages)),
    datingIntention: pick(DATING_INTENTION_LABELS, draft.datingIntention),
    relationshipType: pick(RELATIONSHIP_TYPE_LABELS, draft.relationshipType),
    zodiac: pick(ZODIAC_LABELS, draft.zodiac),
    familyPlans: pick(FAMILY_PLAN_LABELS, draft.familyPlans),
    children: pick(CHILDREN_LABELS, draft.children),
    religion: pick(RELIGION_LABELS, draft.religion),
    politics: pick(POLITICS_LABELS, draft.politics),
    drinking: pick(DRINKING_LABELS, draft.drinking),
    smoking: pick(SMOKING_LABELS, draft.smoking),
    cannabis: pick(CANNABIS_LABELS, draft.cannabis),
    workout: pick(WORKOUT_LABELS, draft.workout),
    pets: listOrNull(draft.pets),
    interests: listOrNull(draft.interests),
  };
}

/** Only the group's own fields, so saving one group never touches another. */
function groupFields(draft: Draft, group: GroupKey): ColumnProfileFields {
  const all = fieldsOf(draft);
  const out: ColumnProfileFields = {};
  for (const key of GROUP_FIELDS[group])
    Object.assign(out, { [key]: all[key] });
  return out;
}

function providerDetailsOf(column: Column, draft: Draft): object | undefined {
  // Undefined keys drop out when the request is serialized.
  if (column.dataProvider === "TINDER") {
    const t = draft.tinder;
    return {
      communicationStyle:
        pick(TINDER_COMMUNICATION_STYLE_LABELS, t.communicationStyle) ??
        undefined,
      loveLanguage:
        pick(TINDER_LOVE_LANGUAGE_LABELS, t.loveLanguage) ?? undefined,
      socialMedia: pick(TINDER_SOCIAL_MEDIA_LABELS, t.socialMedia) ?? undefined,
      sleepingHabits:
        pick(TINDER_SLEEPING_HABIT_LABELS, t.sleepingHabits) ?? undefined,
      personalityType: t.personalityType.trim() || undefined,
    } satisfies TinderDetails;
  }
  if (column.dataProvider === "HINGE") {
    const ethnicities = splitList(draft.hinge.ethnicities);
    return {
      ethnicities: ethnicities.length ? ethnicities : undefined,
      drugs: pick(HINGE_DRUG_LABELS, draft.hinge.drugs) ?? undefined,
    } satisfies HingeDetails;
  }
  if (column.dataProvider === "RAYA") {
    const r = draft.raya;
    return {
      instagram: r.instagram.trim().replace(/^@/, "") || undefined,
      website: r.website.trim() || undefined,
      profileSong: r.profileSong.trim() || undefined,
    } satisfies RayaDetails;
  }
  return undefined;
}

const chipClass = (on: boolean) =>
  cn(
    "inline-flex h-[30px] items-center gap-1 rounded-lg border px-2.5 text-[13px] font-medium transition-colors",
    on
      ? "bg-foreground text-background border-foreground"
      : "hover:border-foreground/30",
  );

/** Icon, name and the current value, above the field's options. */
function FieldLabel({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
}) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <Icon className="text-muted-foreground size-4 shrink-0" />
      <span className="text-sm font-medium">{label}</span>
      <span className="text-muted-foreground ml-auto truncate font-mono text-xs">
        {value ?? "Not set"}
      </span>
    </div>
  );
}

/** One choice as chips; picking the chosen one again clears it. */
function ChipField({
  icon,
  label,
  labels,
  value,
  onChange,
  grid,
}: {
  icon: LucideIcon;
  label: string;
  labels: Record<string, string>;
  value: string | null;
  onChange: (value: string | null) => void;
  /** Lay options out in even columns (zodiac), without check marks. */
  grid?: boolean;
}) {
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <FieldLabel
        icon={icon}
        label={label}
        value={value ? (labels[value] ?? null) : null}
      />
      <div
        className={
          grid
            ? "grid grid-cols-4 gap-1 sm:grid-cols-6"
            : "flex flex-wrap gap-1"
        }
      >
        {Object.entries(labels).map(([key, optionLabel]) => {
          const on = value === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? null : key)}
              className={cn(chipClass(on), grid && "justify-center px-1")}
            >
              {on && !grid && <Check className="-ml-0.5 size-3.5" />}
              {optionLabel}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  type,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="text-sm">{label}</Label>
      <Input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** Type and press Enter (or a comma) to add; click a chip to remove it. */
function TagField({
  values,
  onChange,
  max,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  max: number;
}) {
  const [input, setInput] = useState("");
  const add = () => {
    const next = input.trim();
    if (next && !values.includes(next) && values.length < max) {
      onChange([...values, next]);
    }
    setInput("");
  };
  return (
    <div className="space-y-2">
      <FieldLabel
        icon={Sparkles}
        label="Interests"
        value={`${values.length} of ${max}`}
      />
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {values.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onChange(values.filter((v) => v !== value))}
              className={chipClass(true)}
              aria-label={`Remove ${value}`}
            >
              {value}
              <X className="size-3" />
            </button>
          ))}
        </div>
      )}
      <Input
        value={input}
        disabled={values.length >= max}
        placeholder={
          values.length >= max ? `Up to ${max}` : "Type one, press Enter"
        }
        onChange={(e) => setInput(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          }
        }}
      />
    </div>
  );
}

/**
 * An app's own interest list: search on top, every group below. Picks keep
 * the order they were made in, like the apps show them.
 */
function InterestPicker({
  catalog,
  values,
  onChange,
}: {
  catalog: InterestCatalog;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const full = values.length >= catalog.max;
  const emojiOf = new Map(
    catalog.groups.flatMap((g) => g.options.map((o) => [o.label, o.emoji])),
  );
  const groups = catalog.groups
    .map((g) => ({
      ...g,
      options: q
        ? g.options.filter((o) => o.label.toLowerCase().includes(q))
        : g.options,
    }))
    .filter((g) => g.options.length > 0);
  // A label the list doesn't have, for when the app adds one.
  const custom =
    q && groups.length === 0 && !values.some((v) => v.toLowerCase() === q)
      ? query.trim()
      : null;

  const toggle = (label: string) => {
    if (values.includes(label)) onChange(values.filter((v) => v !== label));
    else if (!full) onChange([...values, label]);
  };
  const pickFirst = () => {
    const pick = groups[0]?.options[0]?.label ?? custom;
    if (!pick) return;
    if (!values.includes(pick) && !full) onChange([...values, pick]);
    setQuery("");
  };

  return (
    <div className="space-y-5">
      <div className="bg-background sticky top-0 z-10 -mt-1 space-y-3 pt-1 pb-3">
        <FieldLabel
          icon={Sparkles}
          label="Interests"
          value={`${values.length} of ${catalog.max}`}
        />
        {values.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {values.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => toggle(value)}
                className={chipClass(true)}
                aria-label={`Remove ${value}`}
              >
                {emojiOf.get(value) && (
                  <span aria-hidden>{emojiOf.get(value)}</span>
                )}
                {value}
                <X className="size-3" />
              </button>
            ))}
          </div>
        )}
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={query}
            className="pl-9"
            placeholder={
              full ? `All ${catalog.max} picked` : "Search interests"
            }
            aria-label="Search interests"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                pickFirst();
              }
            }}
          />
        </div>
      </div>

      {custom && (
        <button
          type="button"
          disabled={full}
          onClick={pickFirst}
          className={cn(chipClass(false), "border-dashed disabled:opacity-40")}
        >
          Add “{custom}”
        </button>
      )}

      {groups.map((group) => (
        <section key={group.name} className="space-y-2">
          <h3 className="text-sm font-semibold">{group.name}</h3>
          <div className="flex flex-wrap gap-1.5">
            {group.options.map((option) => {
              const on = values.includes(option.label);
              return (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={on}
                  disabled={full && !on}
                  onClick={() => toggle(option.label)}
                  className={cn(
                    chipClass(on),
                    "gap-1.5 rounded-full disabled:opacity-40",
                  )}
                >
                  {option.emoji && <span aria-hidden>{option.emoji}</span>}
                  {option.label}
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {groups.length === 0 && !custom && (
        <p className="text-muted-foreground text-sm">No interests match.</p>
      )}
    </div>
  );
}

const isSet = (value: unknown) =>
  value !== null &&
  value !== undefined &&
  value !== "" &&
  !(Array.isArray(value) && value.length === 0);

function GroupDialog({
  group,
  title,
  column,
  comparisonId,
  profileCount,
  owner,
  onClose,
}: {
  group: GroupKey;
  title: string;
  column: Column;
  comparisonId: string;
  profileCount: number;
  owner?: string;
  onClose: () => void;
}) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(() => draftOf(column));
  const [scope, setScope] = useState<"one" | "all">("one");
  const appName = column.title || getProviderConfig(column.dataProvider).name;
  const catalog =
    group === "interests" ? interestCatalogFor(column.dataProvider) : undefined;

  useEffect(() => setDraft(draftOf(column)), [column]);

  const save = useMutation(
    domain.profileCompare.updateColumn.mutationOptions({
      onSuccess: () => {
        toast.success(
          scope === "all"
            ? `Saved to all ${profileCount} profiles`
            : `Saved to ${appName}`,
        );
        onClose();
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
      },
      onError: (error) => {
        toast.error(error.message || "Couldn't save");
      },
    }),
  );

  const submit = (nextScope: "one" | "all") => {
    setScope(nextScope);
    save.mutate(
      group === "app"
        ? {
            columnId: column.id,
            providerDetails: providerDetailsOf(column, draft),
          }
        : {
            columnId: column.id,
            fields: groupFields(draft, group),
            applyFieldsToAll: nextScope === "all",
          },
    );
  };

  const set =
    <K extends keyof Draft>(key: K) =>
    (value: Draft[K]) =>
      setDraft((d) => ({ ...d, [key]: value }));
  const setTinder =
    <K extends keyof Draft["tinder"]>(key: K) =>
    (value: Draft["tinder"][K]) =>
      setDraft((d) => ({ ...d, tinder: { ...d.tinder, [key]: value } }));
  const setRaya = (key: keyof Draft["raya"]) => (value: string) =>
    setDraft((d) => ({ ...d, raya: { ...d.raya, [key]: value } }));
  const togglePet = (pet: Pet) =>
    setDraft((d) => ({
      ...d,
      pets: d.pets.includes(pet)
        ? d.pets.filter((p) => p !== pet)
        : [...d.pets, pet],
    }));

  const canSaveToAll = group !== "app" && profileCount > 1;
  const counted: unknown[] =
    group === "app"
      ? column.dataProvider === "TINDER"
        ? Object.values(draft.tinder)
        : column.dataProvider === "HINGE"
          ? Object.values(draft.hinge)
          : []
      : Object.values(groupFields(draft, group));
  const setCount = counted.filter(isSet).length;

  return (
    <DialogRoot open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          "gap-3 sm:gap-5",
          catalog ? "sm:h-[min(760px,85vh)] sm:max-w-3xl" : "sm:max-w-[540px]",
        )}
      >
        <DialogHeader className="flex-row items-center gap-3 px-0 pt-2 pb-0 text-left sm:pt-0">
          <ProviderIconChip
            config={getProviderConfig(column.dataProvider)}
            className="size-9"
          />
          <div className="min-w-0 space-y-0.5 text-left">
            <DialogTitle className="justify-start text-left">
              {title}
            </DialogTitle>
            <DialogDescription>
              {[appName, owner].filter(Boolean).join(" · ")}
            </DialogDescription>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-3.5 py-1 sm:space-y-4">
          {group === "looking" && (
            <>
              <ChipField
                icon={Heart}
                label="Dating intention"
                labels={DATING_INTENTION_LABELS}
                value={draft.datingIntention}
                onChange={set("datingIntention")}
              />
              <ChipField
                icon={HeartHandshake}
                label="Relationship type"
                labels={RELATIONSHIP_TYPE_LABELS}
                value={draft.relationshipType}
                onChange={set("relationshipType")}
              />
            </>
          )}

          {group === "essentials" && (
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label="Height (cm)"
                type="number"
                value={draft.heightCm}
                onChange={set("heightCm")}
                placeholder="e.g., 180"
              />
              <TextField
                label="Lives in"
                value={draft.city}
                onChange={set("city")}
                placeholder="e.g., Oslo"
              />
              <TextField
                label="Job title"
                value={draft.jobTitle}
                onChange={set("jobTitle")}
              />
              <TextField
                label="Company"
                value={draft.company}
                onChange={set("company")}
              />
              <TextField
                label="School"
                value={draft.school}
                onChange={set("school")}
              />
              <TextField
                label="Hometown"
                value={draft.hometown}
                onChange={set("hometown")}
              />
              <TextField
                className="col-span-2"
                label="Languages"
                value={draft.languages}
                onChange={set("languages")}
                placeholder="English, Norwegian"
              />
              <div className="col-span-2 pt-1">
                <ChipField
                  icon={GraduationCap}
                  label="Education"
                  labels={EDUCATION_LABELS}
                  value={draft.educationLevel}
                  onChange={set("educationLevel")}
                />
              </div>
            </div>
          )}

          {group === "basics" && (
            <>
              <ChipField
                grid
                icon={Sparkles}
                label="Zodiac"
                labels={ZODIAC_LABELS}
                value={draft.zodiac}
                onChange={set("zodiac")}
              />
              <ChipField
                icon={Baby}
                label="Family plans"
                labels={FAMILY_PLAN_LABELS}
                value={draft.familyPlans}
                onChange={set("familyPlans")}
              />
              <ChipField
                icon={Users}
                label="Children"
                labels={CHILDREN_LABELS}
                value={draft.children}
                onChange={set("children")}
              />
              <ChipField
                icon={BookOpen}
                label="Religion"
                labels={RELIGION_LABELS}
                value={draft.religion}
                onChange={set("religion")}
              />
              <ChipField
                icon={Landmark}
                label="Politics"
                labels={POLITICS_LABELS}
                value={draft.politics}
                onChange={set("politics")}
              />
            </>
          )}

          {group === "lifestyle" && (
            <>
              <ChipField
                icon={Wine}
                label="Drinking"
                labels={DRINKING_LABELS}
                value={draft.drinking}
                onChange={set("drinking")}
              />
              <ChipField
                icon={Cigarette}
                label="Smoking"
                labels={SMOKING_LABELS}
                value={draft.smoking}
                onChange={set("smoking")}
              />
              <ChipField
                icon={Leaf}
                label="Cannabis"
                labels={CANNABIS_LABELS}
                value={draft.cannabis}
                onChange={set("cannabis")}
              />
              <ChipField
                icon={Dumbbell}
                label="Workout"
                labels={WORKOUT_LABELS}
                value={draft.workout}
                onChange={set("workout")}
              />
              <fieldset>
                <legend className="sr-only">Pets</legend>
                <FieldLabel
                  icon={PawPrint}
                  label="Pets"
                  value={
                    draft.pets.length
                      ? draft.pets.map((pet) => PET_LABELS[pet]).join(", ")
                      : null
                  }
                />
                <div className="flex flex-wrap gap-1">
                  {keysOf(PET_LABELS).map((pet) => {
                    const on = draft.pets.includes(pet);
                    return (
                      <button
                        key={pet}
                        type="button"
                        aria-pressed={on}
                        onClick={() => togglePet(pet)}
                        className={cn(chipClass(on), "gap-1.5")}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "grid size-3.5 place-items-center rounded-[4px] border",
                            on
                              ? "border-background bg-background text-foreground"
                              : "border-foreground/30",
                          )}
                        >
                          {on && <Check className="size-2.5" strokeWidth={3} />}
                        </span>
                        {PET_LABELS[pet]}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </>
          )}

          {catalog && (
            <InterestPicker
              catalog={catalog}
              values={draft.interests}
              onChange={set("interests")}
            />
          )}

          {group === "interests" && !catalog && (
            <TagField
              values={draft.interests}
              onChange={set("interests")}
              max={10}
            />
          )}

          {group === "app" && column.dataProvider === "TINDER" && (
            <>
              <ChipField
                icon={MessageCircle}
                label="Communication style"
                labels={TINDER_COMMUNICATION_STYLE_LABELS}
                value={draft.tinder.communicationStyle}
                onChange={setTinder("communicationStyle")}
              />
              <ChipField
                icon={Gift}
                label="Love language"
                labels={TINDER_LOVE_LANGUAGE_LABELS}
                value={draft.tinder.loveLanguage}
                onChange={setTinder("loveLanguage")}
              />
              <ChipField
                icon={AtSign}
                label="Social media"
                labels={TINDER_SOCIAL_MEDIA_LABELS}
                value={draft.tinder.socialMedia}
                onChange={setTinder("socialMedia")}
              />
              <ChipField
                icon={Moon}
                label="Sleeping habits"
                labels={TINDER_SLEEPING_HABIT_LABELS}
                value={draft.tinder.sleepingHabits}
                onChange={setTinder("sleepingHabits")}
              />
              <TextField
                label="Personality type"
                value={draft.tinder.personalityType}
                onChange={setTinder("personalityType")}
                placeholder="e.g., ENTJ"
              />
            </>
          )}

          {group === "app" && column.dataProvider === "HINGE" && (
            <>
              <TextField
                label="Ethnicity"
                value={draft.hinge.ethnicities}
                onChange={(value) =>
                  setDraft((d) => ({
                    ...d,
                    hinge: { ...d.hinge, ethnicities: value },
                  }))
                }
              />
              <ChipField
                icon={Pill}
                label="Drugs"
                labels={HINGE_DRUG_LABELS}
                value={draft.hinge.drugs}
                onChange={(value) =>
                  setDraft((d) => ({
                    ...d,
                    hinge: { ...d.hinge, drugs: value },
                  }))
                }
              />
            </>
          )}

          {group === "app" && column.dataProvider === "RAYA" && (
            <>
              <TextField
                label="Instagram"
                value={draft.raya.instagram}
                onChange={setRaya("instagram")}
                placeholder="e.g., yourhandle"
              />
              <TextField
                label="Website"
                value={draft.raya.website}
                onChange={setRaya("website")}
                placeholder="e.g., yourname.com"
              />
              <TextField
                label="Profile song"
                value={draft.raya.profileSong}
                onChange={setRaya("profileSong")}
                placeholder="e.g., Song by Artist"
              />
            </>
          )}
        </DialogBody>

        <DialogFooter className="flex-row items-center gap-2 py-3 sm:justify-between sm:py-0">
          <span className="text-muted-foreground mr-auto font-mono text-xs">
            {setCount} of {counted.length} set
          </span>
          <div className="flex gap-2">
            {canSaveToAll && (
              <Button
                variant="outline"
                disabled={save.isPending}
                onClick={() => submit("all")}
              >
                Save to all {profileCount}
              </Button>
            )}
            <Button disabled={save.isPending} onClick={() => submit("one")}>
              {canSaveToAll ? `Save to ${appName}` : "Save"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </DialogRoot>
  );
}
