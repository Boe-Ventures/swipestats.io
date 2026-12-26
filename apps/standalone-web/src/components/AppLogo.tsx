import { getProviderConfig } from "@/app/app/profile-compare/[id]/provider-config";
import { ProviderIconChip } from "@/app/app/profile-compare/[id]/provider-icon-chip";
import { cn } from "@/components/ui/lib/utils";

const PROVIDER = {
  tinder: "TINDER",
  hinge: "HINGE",
  raya: "RAYA",
  bumble: "BUMBLE",
} as const;

export type LogoApp = keyof typeof PROVIDER;

/**
 * A dating app's logo tile, 16px unless sized by `className`. Always shown
 * next to the app's name, so it is hidden from screen readers.
 */
export function AppLogo({
  app,
  className,
}: {
  app: LogoApp;
  className?: string;
}) {
  return (
    <ProviderIconChip
      decorative
      config={getProviderConfig(PROVIDER[app])}
      className={cn("size-4 rounded-[5px] shadow-none", className)}
    />
  );
}

/** Logo and name inside running text; the two never split across lines. */
export function AppName({ app }: { app: LogoApp }) {
  return (
    <span className="whitespace-nowrap">
      <AppLogo
        app={app}
        className="mr-[0.3em] inline-flex size-[1.15em] rounded-[0.32em] align-[-0.2em]"
      />
      {getProviderConfig(PROVIDER[app]).name}
    </span>
  );
}
