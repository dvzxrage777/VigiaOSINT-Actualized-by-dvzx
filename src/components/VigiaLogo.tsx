import { useEffect, useState } from 'react';
import vigiaCleanIcon from '../assets/images/vigia_icon_clean_1798551757270.jpg';

let cachedLogoDataUrl: string | null = null;

interface VigiaLogoProps {
  className?: string;
}

export function VigiaLogo({ className = 'w-7 h-7' }: VigiaLogoProps) {
  const [src, setSrc] = useState<string>(cachedLogoDataUrl || vigiaCleanIcon);

  useEffect(() => {
    if (cachedLogoDataUrl) {
      setSrc(cachedLogoDataUrl);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 128;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        const imageData = ctx.getImageData(0, 0, size, size);
        const d = imageData.data;

        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const peak = Math.max(r, g, b);

          if (peak <= 16) {
            d[i + 3] = 0;
          } else {
            const aNorm = Math.min(1, Math.max(0, (peak - 16) / 56));
            const smooth = aNorm * aNorm * (3 - 2 * aNorm);
            d[i + 3] = Math.round(smooth * 255);
            const boost = Math.min(1.16, 1 / Math.max(0.6, Math.sqrt(smooth)));
            d[i] = Math.min(255, Math.round(r * boost));
            d[i + 1] = Math.min(255, Math.round(g * boost));
            d[i + 2] = Math.min(255, Math.round(b * boost));
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const dataUrl = off.toDataURL('image/png');
        cachedLogoDataUrl = dataUrl;
        if (!cancelled) setSrc(dataUrl);
      } catch {
        // Leave fallback image src
      }
    };
    img.src = vigiaCleanIcon;
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <img
      src={src}
      alt="VigiaOSINT"
      referrerPolicy="no-referrer"
      className={`${className} object-contain shrink-0 select-none pointer-events-none vigia-logo-mark`}
    />
  );
}
