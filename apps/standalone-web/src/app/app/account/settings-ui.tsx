import type { ReactNode } from "react";
import {
  Bell,
  Crown,
  Download,
  Globe,
  Plug,
  Trash2,
  User,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/components/ui/lib/utils";

/**
 * The data export is not built yet. Flip this once it is, and the
 * "Download your data" section and its nav item appear.
 */
export const SHOW_DATA_EXPORT = false;

export const ACCOUNT_SECTIONS: readonly {
  id: string;
  title: string;
  icon: LucideIcon;
}[] = [
  { id: "profile", title: "Profile", icon: User },
  { id: "plan", title: "Plan", icon: Crown },
  { id: "about", title: "About you", icon: Globe },
  { id: "email", title: "Email", icon: Bell },
  { id: "connections", title: "Connections", icon: Plug },
  ...(SHOW_DATA_EXPORT
    ? [{ id: "data", title: "Download your data", icon: Download }]
    : []),
  { id: "delete", title: "Delete account", icon: Trash2 },
];

export function SettingsSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="flex scroll-mt-20 flex-col gap-3 md:scroll-mt-8"
    >
      <div>
        <h2
          id={`${id}-title`}
          className="text-xl leading-7 font-bold tracking-[-0.02em]"
        >
          {title}
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">{description}</p>
      </div>
      {children}
    </section>
  );
}

/** One bordered card of rows. Rows draw their own top rule; the first one
 * sits under the card's border, so it never doubles up. */
export function SettingsCard({
  danger = false,
  className,
  children,
}: {
  danger?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "bg-card rounded-panel @container overflow-hidden border shadow-xs",
        danger && "border-destructive/35",
        className,
      )}
    >
      <div className="-mt-px">{children}</div>
    </div>
  );
}

export function SettingRow({
  label,
  description,
  htmlFor,
  id,
  className,
  children,
}: {
  label: string;
  description?: ReactNode;
  /** Ties the row label to a single control. */
  htmlFor?: string;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      className={cn(
        "grid gap-3 border-t px-5 py-5 @2xl:grid-cols-[280px_minmax(0,1fr)] @2xl:gap-8 @2xl:px-6",
        className,
      )}
    >
      <div>
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-semibold">
            {label}
          </label>
        ) : (
          <p className="text-sm font-semibold">{label}</p>
        )}
        {description && (
          <p className="text-muted-foreground mt-0.5 text-[13px] leading-5">
            {description}
          </p>
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** The strip under a card's rows: status on the left, Save on the right. */
export function SettingsFooter({
  action,
  children,
}: {
  action: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="bg-muted/40 flex flex-wrap items-center justify-end gap-3 border-t px-5 py-3 @2xl:px-6">
      <div className="mr-auto min-w-0 text-sm">{children}</div>
      {action}
    </div>
  );
}

export function SaveStatus({
  success,
  error,
  successText = "Saved.",
}: {
  success: boolean;
  error?: { message: string } | null;
  successText?: string;
}) {
  if (error) {
    return (
      <p role="alert" className="text-destructive text-sm">
        Error: {error.message}
      </p>
    );
  }
  if (success) {
    return (
      <p role="status" className="text-sm text-green-600 dark:text-green-400">
        {successText}
      </p>
    );
  }
  return null;
}
