"use client";

import { useState } from "react";
import { Play } from "lucide-react";

interface VideoProps {
  url: string;
  title?: string;
}

// Extract video ID from YouTube or Vimeo URLs
function extractVideoId(
  url: string,
): { id: string; platform: "youtube" | "vimeo" } | null {
  // YouTube patterns
  const youtubeRegex =
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
  const youtubeId = youtubeRegex.exec(url)?.[1];
  if (youtubeId) {
    return { id: youtubeId, platform: "youtube" };
  }

  // Vimeo patterns
  const vimeoRegex = /(?:vimeo\.com\/)(?:.*\/)?(\d+)/;
  const vimeoId = vimeoRegex.exec(url)?.[1];
  if (vimeoId) {
    return { id: vimeoId, platform: "vimeo" };
  }

  return null;
}

/** Poster with a play button; the player loads only when clicked. */
export function Video({ url, title }: VideoProps) {
  const [playing, setPlaying] = useState(false);
  const videoInfo = extractVideoId(url);
  if (!videoInfo) return null;

  const { id, platform } = videoInfo;
  const src =
    platform === "youtube"
      ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`
      : `https://player.vimeo.com/video/${id}?autoplay=1`;
  const poster =
    platform === "youtube"
      ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
      : undefined;
  const label = title || "Video";

  return (
    <figure className="m-0 flex flex-col gap-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-[20px] bg-black">
        {playing || !poster ? (
          <iframe
            src={src}
            title={label}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 size-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={`Play video: ${label}`}
            className="group absolute inset-0 cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- remote poster */}
            <img
              src={poster}
              alt=""
              loading="lazy"
              className="size-full object-cover"
            />
            <span className="text-foreground absolute top-1/2 left-1/2 grid size-[72px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white shadow-[0_10px_30px_oklch(0_0_0/0.3)] transition group-hover:scale-105">
              <Play className="ml-1 size-7 fill-current" aria-hidden />
            </span>
          </button>
        )}
      </div>
      {title && (
        <figcaption className="text-muted-foreground text-sm">
          <span className="ss-mono text-xs tracking-[0.04em]">VIDEO · </span>
          <strong className="text-foreground">{title}</strong>
        </figcaption>
      )}
    </figure>
  );
}
