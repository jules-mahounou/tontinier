'use client';

import { useMemo } from 'react';
import { create } from 'qrcode';
import { cn } from '@/lib/utils';

/**
 * QR code dessiné en SVG à partir de la matrice (pas d'image distante, pas de
 * HTML injecté). Toujours noir sur blanc avec sa marge : lisible par tous les
 * téléphones, même en mode sombre.
 */
export function QrCode({ value, className, label }: { value: string; className?: string; label: string }) {
  const { d, size } = useMemo(() => {
    const qr = create(value, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    let path = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (qr.modules.get(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
      }
    }
    return { d: path, size: n + 8 };
  }, [value]);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={cn('block rounded-2xl', className)}
      style={{ background: '#fff' }}
    >
      <path d={d} fill="#000" />
    </svg>
  );
}
