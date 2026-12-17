'use client';
import NextImage, { type ImageProps } from 'next/image';
import { useState } from 'react';

// DB/CMS image paths may point at binary assets that are not deployed
// (e.g. local-only photos). Fall back to a branded SVG placeholder instead
// of a broken-image icon. Real uploads via CMS replace the path.
export const PLACEHOLDER_IMAGE = '/assets/placeholder.svg';
export default function SafeImage(props: ImageProps) {
  const [src, setSrc] = useState(props.src);
  return <NextImage {...props} src={src} unoptimized={src === PLACEHOLDER_IMAGE}
    onError={() => { if (src !== PLACEHOLDER_IMAGE) setSrc(PLACEHOLDER_IMAGE); }} />;
}
