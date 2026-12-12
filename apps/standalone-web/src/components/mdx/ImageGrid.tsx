import Image from "next/image";

interface ImageGridProps {
  images: {
    src: string;
    alt: string;
  }[];
}

function gridClass(imageCount: number) {
  if (imageCount <= 1) return "grid-cols-1 max-w-[250px]";
  if (imageCount === 2) return "grid-cols-2 max-w-lg";
  return "grid-cols-2 sm:grid-cols-3 max-w-2xl";
}

export function ImageGrid({ images }: ImageGridProps) {
  return (
    <div
      className={`not-prose mx-auto my-6 grid gap-4 ${gridClass(images.length)}`}
    >
      {images.map((img, i) => (
        <div
          key={i}
          className="dark:border-border overflow-hidden rounded-lg border border-gray-200"
        >
          <Image
            src={img.src}
            alt={img.alt}
            width={300}
            height={600}
            className="h-auto w-full"
          />
        </div>
      ))}
    </div>
  );
}
