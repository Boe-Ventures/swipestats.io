import type { Metadata } from "next";

import { AllAppsInsights } from "./AllAppsInsights";

export const metadata: Metadata = {
  title: "All apps",
  robots: { index: false, follow: false },
};

export default function AllAppsPage() {
  return <AllAppsInsights />;
}
