import Link from "next/link";
import { withInternalUtm } from "@/lib/cta-links";
import { cn } from "@/components/ui/lib/utils";
import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";

interface CTAProps {
  label: string;
  href: string;
  variant?: "primary" | "secondary" | "ghost";
  className?: string;
  /** Short reassurance line under the button. */
  note?: string;
}

const variantClasses = {
  primary: marketingButton({ variant: "primary", size: "lg" }),
  secondary: marketingButton({ variant: "ghost", size: "lg" }),
  ghost: marketingButton({ variant: "ghost", size: "lg" }),
};

export function CTA({
  label,
  href,
  variant = "primary",
  className,
  note = "Free · takes about a minute",
}: CTAProps) {
  return (
    <div className="flex flex-col items-center gap-2.5 py-2">
      <Link
        href={withInternalUtm(href, {
          medium: "blog_cta",
          campaign: "blog_conversion",
          content: label,
        })}
        className={cn(variantClasses[variant], className)}
      >
        {label}
        <span aria-hidden="true">→</span>
      </Link>
      {note && (
        <span className="ss-mono text-muted-foreground text-xs tracking-[0.04em]">
          {note}
        </span>
      )}
    </div>
  );
}
