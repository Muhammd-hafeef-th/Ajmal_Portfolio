"use client";

import { getImageProps } from "next/image";
import type { CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";
import { loaderFor } from "@/components/ui/img";
import { ImageVeil, useImageLoad } from "@/components/ui/image-status";
import type { ShowcaseImage } from "@/lib/types";

function props(img: ShowcaseImage, sizes: string, preload: boolean) {
  return getImageProps({
    src: img.url,
    alt: img.alt,
    fill: true,
    sizes,
    quality: preload ? 85 : undefined,
    loader: loaderFor(img.url),
    loading: preload ? "eager" : "lazy",
    fetchPriority: preload ? "high" : undefined,
  }).props;
}

/**
 * A photograph that fills its frame, cropped around a focal point. A separate
 * phone image is only downloaded on phones (<picture>), and the frame opens
 * gently the first time it scrolls into view.
 */
export function ArtImage({
  image,
  mobile,
  sizes,
  mobileSizes,
  preload = false,
  className = "",
}: {
  image: ShowcaseImage;
  mobile: ShowcaseImage | null;
  sizes: string;
  mobileSizes?: string;
  preload?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const { ref, attempt, state, near, retry, onLoad, onError } = useImageLoad();
  const phone = mobile ?? image;
  const style = {
    "--fx": `${image.focal.x}%`,
    "--fy": `${image.focal.y}%`,
    "--mx": `${phone.focal.x}%`,
    "--my": `${phone.focal.y}%`,
  } as CSSProperties;
  const separate = !!mobile && mobile.url !== image.url;
  const desktop = props(image, sizes, preload);
  const small = separate ? props(mobile, mobileSizes ?? sizes, preload) : desktop;
  const imgClass =
    "focal-img absolute inset-0 h-full w-full object-cover transition-transform duration-[1600ms] ease-calm group-hover:scale-[1.03]";

  return (
    <motion.div
      className={`absolute inset-0 overflow-hidden ${className}`}
      initial={reduce || preload ? false : { clipPath: "inset(9% 0% 0% 0%)" }}
      whileInView={{ clipPath: "inset(0% 0% 0% 0%)" }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.div
        className="absolute inset-0"
        initial={reduce || preload ? false : { scale: 1.06 }}
        whileInView={{ scale: 1 }}
        viewport={{ once: true, margin: "0px 0px -12% 0px" }}
        transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
      >
        {separate ? (
          <picture key={attempt}>
            <source media="(min-width: 768px)" srcSet={desktop.srcSet} sizes={desktop.sizes} />
            {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from the props */}
            <img {...small} ref={ref} onLoad={onLoad} onError={onError} style={style} className={imgClass} />
          </picture>
        ) : (
          // eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element -- alt and optimised srcSet come from getImageProps
          <img key={attempt} {...desktop} ref={ref} onLoad={onLoad} onError={onError} style={style} className={imgClass} />
        )}
        <ImageVeil state={state} near={near} onRetry={retry} errorOnly={preload} />
      </motion.div>
    </motion.div>
  );
}
