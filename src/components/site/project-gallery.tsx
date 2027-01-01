"use client";

import { useState } from "react";
import { Img } from "@/components/ui/img";
import type { ProjectImage } from "@/lib/types";
import { Lightbox } from "./lightbox";
import { Reveal } from "./reveal";

type Block =
  | { kind: "opening"; image: ProjectImage; index: number }
  | { kind: "single"; image: ProjectImage; index: number }
  | { kind: "pair"; images: [ProjectImage, ProjectImage]; index: number };

/** Group the image sequence into layout blocks: consecutive "half" images pair up. */
function toBlocks(images: ProjectImage[]): Block[] {
  const blocks: Block[] = [];
  images.forEach((image, index) => {
    if (index === 0) return blocks.push({ kind: "opening", image, index });
    const prev = blocks[blocks.length - 1];
    if (image.layout === "half" && prev?.kind === "single" && prev.image.layout === "half") {
      blocks[blocks.length - 1] = { kind: "pair", images: [prev.image, image], index: prev.index };
      return;
    }
    blocks.push({ kind: "single", image, index });
  });
  return blocks;
}

const ratioOf = (i: ProjectImage, fallback = 3 / 2) => (i.width && i.height ? i.width / i.height : fallback);
const pad2 = (n: number) => String(n).padStart(2, "0");

/** A small technical label: "02 / Spatial Planning". */
function Label({ n, text, className = "" }: { n: number | undefined; text: string; className?: string }) {
  if (!text || n === undefined) return null;
  return (
    <p className={`meta flex gap-3 ${className}`}>
      <span className="tabular-nums text-mute">{pad2(n)}</span>
      <span className="text-mute">/</span>
      <span>{text}</span>
    </p>
  );
}

function Frame({
  image,
  index,
  total,
  title,
  onOpen,
  ratio,
  className = "",
  sizes,
  preload = false,
  contain = false,
}: {
  image: ProjectImage;
  index: number;
  total: number;
  title: string;
  onOpen: (index: number) => void;
  ratio?: number;
  className?: string;
  sizes: string;
  preload?: boolean;
  contain?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(index)}
      className={`relative block w-full cursor-zoom-in overflow-hidden ${contain ? "" : "bg-soft"} ${className}`}
      style={ratio ? { aspectRatio: ratio } : undefined}
      aria-label={`View image ${index + 1} of ${total}${image.alt ? `: ${image.alt}` : ""}`}
    >
      <Img
        src={image.url}
        alt={image.alt || `${title} — image ${index + 1}`}
        fill
        sizes={sizes}
        preload={preload}
        quality={preload || contain ? 85 : undefined}
        className={contain ? "object-contain" : "object-cover"}
      />
    </button>
  );
}

export function ProjectGallery({ images, title }: { images: ProjectImage[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const common = { total: images.length, title, onOpen: setOpen };

  // Labelled images are numbered in sequence, like the sections of a case study.
  const numbers = new Map<string, number>();
  images.filter((i) => i.label).forEach((img, k) => numbers.set(img.key, k + 1));
  const label = (img: ProjectImage, className = "mb-3 md:mb-4") => (
    <Label n={numbers.get(img.key)} text={img.label} className={className} />
  );
  // Labelled blocks open a new section, so they get more room above them.
  const gap = (img: ProjectImage) => (img.label ? "pt-10 md:pt-24" : "");

  return (
    <>
      <div className="frame mt-12 space-y-4 md:mt-28 md:space-y-6">
        {toBlocks(images).map((block) => {
          if (block.kind === "opening") {
            return (
              <div key={block.image.key} className="animate-[fade_1.4s_var(--ease-calm)_0.3s_both]">
                {label(block.image)}
                <Frame
                  {...common}
                  image={block.image}
                  index={0}
                  className="aspect-[4/5] sm:aspect-[16/9]"
                  sizes="(min-width: 1680px) 1560px, 100vw"
                  preload
                />
              </div>
            );
          }
          if (block.kind === "pair") {
            const ratio = ratioOf(block.images[0], 4 / 5);
            const labelled = block.images.some((i) => i.label);
            return (
              <Reveal key={block.images[0].key} className={`grid gap-4 sm:grid-cols-2 md:gap-6 ${labelled ? "pt-10 md:pt-24" : ""}`}>
                {block.images.map((img, k) => (
                  <div key={img.key}>
                    {labelled && (img.label ? label(img) : <p className="meta mb-3 hidden sm:block md:mb-4">&nbsp;</p>)}
                    <Frame
                      {...common}
                      image={img}
                      index={block.index + k}
                      ratio={ratio}
                      sizes="(min-width: 1680px) 770px, (min-width: 640px) 50vw, 100vw"
                    />
                  </div>
                ))}
              </Reveal>
            );
          }
          const { image, index } = block;
          const ratio = ratioOf(image);
          switch (image.layout) {
            case "portrait":
              return (
                <Reveal key={image.key} className={`py-4 md:py-16 ${gap(image)}`}>
                  <div className="mx-auto w-full sm:w-2/3 md:w-1/2 lg:w-5/12">
                    {label(image)}
                    <Frame {...common} image={image} index={index} ratio={ratio} sizes="(min-width: 768px) 45vw, 100vw" />
                  </div>
                </Reveal>
              );
            case "original":
              return (
                <Reveal key={image.key} className={`py-4 md:py-16 ${gap(image)}`}>
                  <div className="mx-auto w-full md:w-3/4">
                    {label(image)}
                    <Frame {...common} image={image} index={index} ratio={ratio} sizes="(min-width: 768px) 75vw, 100vw" />
                  </div>
                </Reveal>
              );
            case "drawing":
              // Technical drawings: on a white sheet, always whole, never cropped.
              return (
                <Reveal key={image.key} className={`py-4 md:py-10 ${gap(image)}`}>
                  <figure className="border border-line bg-paper">
                    <div className="flex items-baseline justify-between gap-4 border-b border-line px-4 py-3 md:px-6 md:py-4">
                      {numbers.has(image.key) ? (
                        label(image, "")
                      ) : (
                        <p className="meta">Drawing</p>
                      )}
                      <p className="meta hidden text-mute sm:block">Concept illustration · Not to scale</p>
                    </div>
                    <div className="px-2 py-5 sm:px-8 md:px-16 md:py-14">
                      <div className="mx-auto max-w-[1180px]">
                        <Frame
                          {...common}
                          image={image}
                          index={index}
                          ratio={ratio}
                          sizes="(min-width: 1440px) 1180px, 92vw"
                          contain
                        />
                      </div>
                    </div>
                    <figcaption className="flex items-baseline justify-between gap-4 border-t border-line px-4 py-3 md:px-6 md:py-4">
                      <span className="meta min-w-0 text-mute">{image.alt}</span>
                      <button
                        type="button"
                        onClick={() => setOpen(index)}
                        className="meta -my-2 shrink-0 py-2"
                        aria-label={`View ${image.alt || "drawing"} full screen`}
                      >
                        <span className="link-static">View full screen</span>
                      </button>
                    </figcaption>
                  </figure>
                </Reveal>
              );
            default:
              return (
                <Reveal key={image.key} className={gap(image)}>
                  {label(image)}
                  <Frame {...common} image={image} index={index} ratio={ratio} sizes="(min-width: 1680px) 1560px, 100vw" />
                </Reveal>
              );
          }
        })}
      </div>

      <Lightbox images={images} index={open} onIndex={setOpen} title={title} />
    </>
  );
}
