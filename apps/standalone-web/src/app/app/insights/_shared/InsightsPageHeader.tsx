import { AppLogo, type LogoApp } from "@/components/AppLogo";

/** The app's page header on an insights page: name, period, actions. */
export function InsightsPageHeader({
  app,
  logo,
  period,
  actions,
}: {
  app: string;
  logo?: LogoApp;
  period: string | null;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-foreground flex items-center gap-3 text-[clamp(30px,4vw,40px)] leading-[1.05] font-bold tracking-[-0.035em]">
          {logo && (
            <AppLogo app={logo} className="size-[1em] rounded-[0.28em]" />
          )}
          {app}
        </h1>
        {period && <p className="text-muted-foreground text-sm">{period}</p>}
      </div>
      {actions}
    </header>
  );
}
