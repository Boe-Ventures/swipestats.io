import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { marketingOgImage } from "@/lib/og-images";

import { UploadPicker } from "./UploadPicker";

const uploadOgImage = marketingOgImage({
  title: "Visualize your dating data",
  subtitle:
    "Choose your app, upload anonymously, and see what your dating history reveals.",
  path: "/upload",
  screenshot: "/images/og/screenshots/upload-picker.jpg",
});

export const metadata: Metadata = {
  title: "Upload Dating App Data",
  description:
    "Upload Tinder or Hinge data anonymously to visualize swipes, matches, messages, and dating patterns.",
  alternates: { canonical: "/upload" },
  openGraph: {
    title: "Visualize Your Dating Data | SwipeStats",
    description:
      "Choose your app, upload anonymously, and see what your dating history reveals.",
    url: "/upload",
    images: [
      {
        url: uploadOgImage,
        width: 1200,
        height: 630,
        alt: "SwipeStats upload flow",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Visualize Your Dating Data",
    description:
      "Choose your app, upload anonymously, and see what your dating history reveals.",
    images: [uploadOgImage],
  },
};

const APPS = ["tinder", "hinge", "raya", "bumble"];

export default async function UploadPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Older links pick the app with ?provider=; keep the rest of the query.
  const { provider, ...rest } = await searchParams;
  if (typeof provider === "string" && APPS.includes(provider)) {
    const query = new URLSearchParams(
      Object.entries(rest).flatMap(([key, value]) =>
        [value ?? []].flat().map((v): [string, string] => [key, v]),
      ),
    ).toString();
    redirect(`/upload/${provider}${query ? `?${query}` : ""}`);
  }
  return <UploadPicker />;
}
