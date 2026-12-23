import type { Metadata } from "next";

import { BumbleWaitlist } from "./BumbleWaitlist";

export const metadata: Metadata = {
  title: "Upload Your Bumble Data",
  description:
    "Bumble support is on its way. Request your data now and get an email when you can upload it.",
  alternates: { canonical: "/upload/bumble" },
};

export default function BumbleUpload() {
  return <BumbleWaitlist />;
}
