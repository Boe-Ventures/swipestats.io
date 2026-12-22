/** The app's page header on an insights page: name, period, actions. */
export function InsightsPageHeader({
  app,
  period,
  actions,
}: {
  app: string;
  period: string | null;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-foreground text-[clamp(30px,4vw,40px)] leading-[1.05] font-bold tracking-[-0.035em]">
          {app}
        </h1>
        {period && <p className="text-muted-foreground text-sm">{period}</p>}
      </div>
      {actions}
    </header>
  );
}
