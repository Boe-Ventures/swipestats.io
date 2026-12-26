"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ConversionModal } from "@/app/app/dashboard/ConversionModal";

/** Shown to the guest who owns these insights: save them to a real account. */
export function UpgradeAccountCTA() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <section
        id="upgrade-account"
        className="ss-ink flex flex-wrap items-end justify-between gap-x-16 gap-y-8 rounded-3xl px-6 py-12 sm:px-14 sm:py-14"
      >
        <div className="flex max-w-2xl flex-col gap-4">
          <p className="ss-label text-[oklch(0.81_0.1_13)]">
            Before you close this tab
          </p>
          <h2 className="ss-title text-[clamp(32px,4vw,44px)]">
            Keep your swiping history in one place.
          </h2>
          <p className="ss-lede">
            Save once and your upload, life events and comparisons stay with
            you, on any device.
          </p>
        </div>
        <Button size="lg" onClick={() => setModalOpen(true)}>
          Save your results
        </Button>
      </section>

      <ConversionModal open={modalOpen} onOpenChange={setModalOpen} />
    </>
  );
}
