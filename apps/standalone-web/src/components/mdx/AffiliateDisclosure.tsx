import { Info } from "lucide-react";

export function AffiliateDisclosure() {
  return (
    <div className="bg-muted text-muted-foreground flex items-start gap-2.5 rounded-[14px] px-4 py-3 text-sm leading-normal">
      <Info className="mt-0.5 size-4 flex-none" aria-hidden />
      <span>
        <strong className="text-foreground">Affiliate links.</strong> If you
        sign up through some links here we earn a small commission, at no extra
        cost to you. It doesn&apos;t change our opinions. We&apos;d tell you if
        something sucked.
      </span>
    </div>
  );
}
