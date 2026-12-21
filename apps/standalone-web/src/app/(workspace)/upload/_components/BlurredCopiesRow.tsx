import { ScanFace } from "lucide-react";

import { Row } from "./panel";

export interface BlurProgress {
  done: number;
  blurring: number;
  failed: number;
}

/**
 * The panel row for face blurring in this browser. `stored` copies are sent
 * and become the shareable version after review; otherwise they only make the
 * preview.
 */
export function BlurredCopiesRow({
  blur,
  stored,
}: {
  blur: BlurProgress;
  stored: boolean;
}) {
  const total = blur.done + blur.blurring + blur.failed;
  if (total === 0) return null;
  const failed =
    blur.failed > 0
      ? ` ${blur.failed} could not be blurred${stored ? " and stay private" : ""}.`
      : "";
  return (
    <Row
      sent={stored}
      icon={<ScanFace />}
      title={stored ? "Face-blurred photo copies" : "Face-blurred previews"}
      detail={
        blur.blurring > 0
          ? `Blurring faces in this browser, ${blur.done} of ${total} done`
          : stored
            ? `${blur.done} made in this browser. Shown on shared pages after a privacy check; the originals stay private to you.${failed}`
            : `${blur.done} made in this browser for this preview. Your photos are saved as links only you can see.${failed}`
      }
    />
  );
}
