"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { authClient } from "@/server/better-auth/client";

// Shared by every mount, so Strict Mode or a remount never makes two guests.
let starting: Promise<boolean> | null = null;

async function startGuest() {
  const { error } = await authClient.signIn.anonymous({
    fetchOptions: { headers: { "X-Anonymous-Source": "upload_flow" } },
  });
  if (error) console.error("Starting a guest account failed", error);
  return !error;
}

/**
 * Gives a visitor a guest account as they enter the upload flow, so the app
 * around it is theirs from the start. If it fails, the upload itself tries
 * again. Crawlers get the page without an account.
 */
export function StartGuestAccount() {
  const router = useRouter();

  useEffect(() => {
    if (/bot|crawl|spider|slurp|preview|lighthouse/i.test(navigator.userAgent))
      return;
    starting ??= startGuest();
    void starting.then((started) => {
      starting = null;
      if (started) router.refresh();
    });
  }, [router]);

  return null;
}
