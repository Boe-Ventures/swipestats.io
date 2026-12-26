import { cn } from "@/components/ui/lib/utils";

export type Proof = { label: string; href?: string };

/** One quiet row of names. Link each one to its source when there is one. */
export function ProofBand({
  label,
  items,
  className,
}: {
  label: string;
  items: Proof[];
  className?: string;
}) {
  return (
    <section className={cn("border-border border-t", className)}>
      <div className="ss-wrap flex flex-col gap-4 py-7 xl:flex-row xl:items-center xl:gap-12">
        <p className="ss-label flex-none">{label}</p>
        <ul className="m-0 flex flex-1 list-none flex-wrap gap-x-8 gap-y-3 p-0 max-sm:flex-col xl:justify-between">
          {items.map(({ label: name, href }) => {
            const external = href?.startsWith("http");
            const text = "text-[17px] font-bold tracking-[-0.02em]";
            return (
              <li key={name}>
                {href ? (
                  <a
                    href={href}
                    {...(external
                      ? { target: "_blank", rel: "noopener noreferrer" }
                      : {})}
                    className={cn(
                      text,
                      "hover:text-primary underline-offset-4 transition-colors hover:underline",
                    )}
                  >
                    {name}
                    {external && (
                      <span
                        aria-hidden
                        className="text-muted-foreground ml-1 text-[13px]"
                      >
                        ↗
                      </span>
                    )}
                  </a>
                ) : (
                  <span className={text}>{name}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
