"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { authClient } from "@/server/better-auth/client";

/** Title block of every upload page, with the way back to an own account. */
export function UploadHeader({ title }: { title: string }) {
  const pathname = usePathname();
  const { data: session, isPending } = authClient.useSession();
  // The session can be known before hydration ends; the server never knows it.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const registered = session?.user && !session.user.isAnonymous;

  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <h1 className="text-foreground text-[clamp(30px,4vw,44px)] leading-[1.03] font-bold tracking-[-0.035em]">
        {title}
      </h1>
      {mounted && !isPending && !registered && (
        <p className="text-muted-foreground text-sm">
          Have an account?{" "}
          <Link
            href={`/signin?returnTo=${encodeURIComponent(pathname)}`}
            className="text-primary font-semibold hover:underline"
          >
            Sign in
          </Link>
        </p>
      )}
    </header>
  );
}
