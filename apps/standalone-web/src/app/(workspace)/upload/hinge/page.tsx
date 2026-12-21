import type { Metadata } from "next";

import { marketingOgImage } from "@/lib/og-images";

import { HingeUploadPage } from "./HingeUploadPage";

const hingeUploadOgImage = marketingOgImage({
  title: "Upload your Hinge data",
  subtitle:
    "Turn your private export into anonymous insights about likes, matches, and conversations.",
  path: "/upload/hinge",
  screenshot: "/images/og/screenshots/upload-hinge.jpg",
});

// Dynamic because of searchParams (?update=true, ?debug=true).
export const dynamic = "force-dynamic";
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Upload Your Hinge Data",
  description:
    "Upload your Hinge data anonymously and get insights into your dating profile and activity.",
  alternates: {
    canonical: "/upload/hinge",
  },
  openGraph: {
    title: "Upload Your Hinge Data | SwipeStats",
    description:
      "Upload your Hinge data anonymously and compare it to demographics from around the world!",
    url: "/upload/hinge",
    images: [
      {
        url: hingeUploadOgImage,
        width: 1200,
        height: 630,
        alt: "SwipeStats Hinge data upload",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Upload Your Hinge Data",
    description:
      "Turn your private export into anonymous insights about likes, matches, and conversations.",
    images: [hingeUploadOgImage],
  },
};

export default async function HingeUpload({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <HingeUploadPage
      isUpdate={params.update === "true"}
      isDebug={params.debug === "true"}
    />
  );
}
