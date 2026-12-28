"use client";

import { useEffect } from "react";
import Cal, { getCalApi } from "@calcom/embed-react";

import { useTheme } from "@/components/ui/theme";

const NAMESPACE = "swipestats-contact";

// Rose primary in each theme, so the booking slots match the page.
const CAL_BRAND = {
  light: { "cal-brand": "#e11d48" },
  dark: { "cal-brand": "#fb7185" },
};

export default function ContactBooking() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const initCal = async () => {
      try {
        const cal = await getCalApi({ namespace: NAMESPACE });
        cal("ui", {
          hideEventTypeDetails: false,
          layout: "month_view",
          theme: resolvedTheme,
          cssVarsPerTheme: CAL_BRAND,
        });
      } catch (error) {
        console.error("Failed to initialize Cal.com:", error);
      }
    };

    void initCal();
  }, [resolvedTheme]);

  return (
    <div className="border-border bg-background min-w-0 overflow-hidden rounded-3xl border">
      <Cal
        namespace={NAMESPACE}
        calLink="kristianeboe/30min"
        style={{
          width: "100%",
          height: "100%",
          overflow: "hidden",
          minHeight: "600px",
        }}
        config={{
          layout: "month_view",
          theme: resolvedTheme,
        }}
      />
    </div>
  );
}
