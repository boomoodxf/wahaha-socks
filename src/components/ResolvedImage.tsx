import type { ImgHTMLAttributes } from 'react';
import { useImageSrc } from '@/hooks/useImageSrc';

/** `<img>` that understands `localimg:` references as well as plain URLs. */
export function ResolvedImage({
  src,
  ...rest
}: ImgHTMLAttributes<HTMLImageElement> & { src?: string | null }) {
  const resolved = useImageSrc(src);
  return <img {...rest} src={resolved || undefined} />;
}
