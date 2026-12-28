"use client";

import type { ReactNode } from "react";

import { Info } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <span id={`q-${label}`} className="text-sm">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={`q-${label}`}
        className="flex w-full rounded-[10px] border bg-white p-0.5 sm:w-auto dark:bg-transparent"
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex-1 rounded-lg px-3.5 py-2 text-sm transition-colors sm:flex-none sm:py-1.5",
              value === option.value
                ? "bg-foreground text-background font-semibold"
                : "text-foreground hover:bg-muted",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SwitchRow({
  label,
  value,
  info,
  checked,
  onChange,
}: {
  label: string;
  value: string;
  /** More about the choice, behind an info icon. */
  info?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2.5 [&+&]:border-t">
      <Switch checked={checked} onCheckedChange={onChange} />
      <span className="shrink-0 text-sm">{label}</span>
      <span className="text-muted-foreground min-w-0 flex-1 truncate text-right text-[13px]">
        {value}
      </span>
      {info && (
        // A popover, because a tooltip does not open on a phone.
        <Popover>
          <PopoverTrigger
            openOnHover
            delay={100}
            aria-label={`About ${label.toLowerCase()}`}
            className="text-muted-foreground hover:text-foreground -m-2 p-2"
          >
            <Info className="size-3.5" />
          </PopoverTrigger>
          <PopoverContent side="top" className="w-60 p-3 text-[13px]">
            {info}
          </PopoverContent>
        </Popover>
      )}
    </label>
  );
}

export function Group({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}
