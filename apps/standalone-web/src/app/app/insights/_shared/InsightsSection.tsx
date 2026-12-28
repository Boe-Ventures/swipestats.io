/** The bordered card each insights section sits in. */
export function InsightsSection({
  title,
  aside,
  description,
  footer,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  description?: React.ReactNode;
  /** Full-width strip along the card's bottom edge. */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-card flex min-w-0 flex-col gap-4 self-stretch rounded-xl border p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="ss-heading">{title}</h2>
          {aside && (
            <span className="ss-mono text-muted-foreground text-xs">
              {aside}
            </span>
          )}
        </div>
        {description && (
          <p className="text-muted-foreground text-sm">{description}</p>
        )}
      </div>
      {children}
      {footer && (
        <div className="-mx-5 mt-2 -mb-5 overflow-hidden rounded-b-[inherit] sm:-mx-6 sm:-mb-6">
          {footer}
        </div>
      )}
    </section>
  );
}
