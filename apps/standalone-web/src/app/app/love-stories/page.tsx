import type { Metadata } from "next";
import { LoveStoriesClient } from "./LoveStoriesClient";

export const metadata: Metadata = {
  title: "Love Stories",
  robots: { index: false, follow: false },
};

export default function LoveStoriesPage() {
  return (
    <div className="ph-no-capture amp-block" data-amp-block>
      <LoveStoriesClient />
    </div>
  );
}
