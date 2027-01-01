"use client";

import Image, { type ImageLoader, type ImageProps } from "next/image";
import { cloudinaryUrl, isCloudinary } from "@/lib/media";
import { ImageVeil, useImageLoad, type VeilTone } from "./image-status";

export const cloudinaryLoader: ImageLoader = ({ src, width, quality }) =>
  cloudinaryUrl(src, width, quality && quality !== 75 ? quality : "auto");

/** The loader for a given source: Cloudinary for uploads, built-in otherwise. */
export const loaderFor = (src: string) => (isCloudinary(src) ? cloudinaryLoader : undefined);

type Props = ImageProps & {
  src: string;
  /**
   * The loading veil (placeholder colour, delayed spinner, fade-in, error and
   * retry). On by default for images that fill their frame (the preloaded LCP
   * image gets only the failure fallback); pass a tone to match the frame, or false.
   */
  veil?: VeilTone | false;
};

/**
 * next/image with Cloudinary delivery for uploaded media (f_auto/q_auto,
 * responsive widths) and the built-in optimizer for local files.
 */
export function Img({ veil, ...props }: Props) {
  const tone = veil === undefined ? (props.fill ? "soft" : false) : veil;
  if (!tone) {
    const { src, alt, ...rest } = props;
    return <Image src={src} alt={alt} loader={loaderFor(src)} {...rest} />;
  }
  // The preloaded (LCP) image is never covered while it loads; it only gets the failure fallback.
  return <VeiledImg {...props} tone={tone} errorOnly={!!(props.preload || props.priority)} />;
}

function VeiledImg({
  tone,
  errorOnly,
  onLoad,
  onError,
  ...props
}: ImageProps & { src: string; tone: VeilTone; errorOnly: boolean }) {
  const { ref, attempt, state, near, retry, ...load } = useImageLoad();
  const { src, alt, ...rest } = props;
  return (
    <>
      <Image
        key={attempt}
        ref={ref}
        src={src}
        alt={alt}
        loader={loaderFor(src)}
        {...rest}
        onLoad={(e) => {
          load.onLoad();
          onLoad?.(e);
        }}
        onError={(e) => {
          load.onError();
          onError?.(e);
        }}
      />
      <ImageVeil state={state} near={near} tone={tone} onRetry={retry} errorOnly={errorOnly} />
    </>
  );
}
