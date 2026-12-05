'use client';

import { useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';

/**
 * Fond « arcs chromés » : grandes courbes en diagonale, un reflet orange et
 * blanc glisse lentement le long de chaque bande.
 *
 * - Noir (#000) en sombre, blanc en clair ; seules couleurs : blanc et l'orange
 *   du logo, toujours en transparence.
 * - SVG pur (aucune image à télécharger), animation SMIL : fonctionne sur Safari iOS.
 * - « Réduire les animations » activé sur le téléphone : fond immobile.
 */

const ORANGE = '#F15A24';

/** Arcs : cercles centrés hors écran (en haut à gauche) ; seule une portion est visible. */
const ARCS = [
  { r: 1480, w: 70, dur: 11, delay: 0, glow: 0.35 },
  { r: 1590, w: 120, dur: 9, delay: -3, glow: 0.55 },
  { r: 1715, w: 150, dur: 12, delay: -6, glow: 1 },
  { r: 1845, w: 90, dur: 10, delay: -2, glow: 0.6 },
  { r: 1960, w: 110, dur: 13, delay: -8, glow: 0.4 },
  { r: 2080, w: 70, dur: 14, delay: -4, glow: 0.3 },
  { r: 2190, w: 50, dur: 15, delay: -10, glow: 0.2 },
] as const;

// Centre hors écran en haut à gauche : les bandes traversent le milieu en diagonale,
// visibles aussi bien en paysage (ordinateur) qu'en portrait (téléphone)
const CX = -400;
const CY = -700;

function subscribeMotion(cb: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => true // rendu serveur : immobile, l'animation démarre après le chargement
  );
}

export function ChromeArcs({ className }: { className?: string }) {
  const still = useReducedMotion();

  return (
    <svg
      className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}
      viewBox="0 0 1600 1000"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {ARCS.map((a, i) => (
          <linearGradient
            key={i}
            id={`tt-sheen-${i}`}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="1000"
            x2="1600"
            y2="0"
          >
            <stop offset="0" style={{ stopColor: 'var(--arc-a)' }} stopOpacity="0" />
            <stop offset="0.36" stopColor={ORANGE} stopOpacity="0" />
            <stop offset="0.44" stopColor={ORANGE} stopOpacity={0.55 * a.glow} />
            <stop offset="0.5" style={{ stopColor: 'var(--arc-core)' }} stopOpacity={0.9 * a.glow} />
            <stop offset="0.54" stopColor={ORANGE} stopOpacity={0.45 * a.glow} />
            <stop offset="0.64" stopColor={ORANGE} stopOpacity="0" />
            <stop offset="1" style={{ stopColor: 'var(--arc-a)' }} stopOpacity="0" />
            {!still && (
              <animateTransform
                attributeName="gradientTransform"
                type="translate"
                values="-900 0; 900 0; -900 0"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.45 0 0.55 1; 0.45 0 0.55 1"
                dur={`${a.dur * 2}s`}
                begin={`${a.delay}s`}
                repeatCount="indefinite"
              />
            )}
          </linearGradient>
        ))}
        <filter id="tt-soft" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        {/* Vignettage : les bords s'effacent dans le fond */}
        <radialGradient id="tt-vignette" cx="0.55" cy="0.5" r="0.75">
          <stop offset="0.55" style={{ stopColor: 'var(--arc-bg)' }} stopOpacity="0" />
          <stop offset="1" style={{ stopColor: 'var(--arc-bg)' }} stopOpacity="0.9" />
        </radialGradient>
      </defs>

      <rect width="1600" height="1000" style={{ fill: 'var(--arc-bg)' }} />

      {/* Corps des bandes : à peine visibles */}
      <g fill="none">
        {ARCS.map((a, i) => (
          <circle key={i} cx={CX} cy={CY} r={a.r} style={{ stroke: 'var(--arc-body)' }} strokeWidth={a.w} />
        ))}
      </g>

      {/* Reflets : halo flou + cœur net */}
      <g fill="none" filter="url(#tt-soft)">
        {ARCS.map((a, i) => (
          <circle key={i} cx={CX} cy={CY} r={a.r} stroke={`url(#tt-sheen-${i})`} strokeWidth={a.w} />
        ))}
      </g>
      <g fill="none">
        {ARCS.map((a, i) => (
          <circle key={i} cx={CX} cy={CY} r={a.r} stroke={`url(#tt-sheen-${i})`} strokeWidth={a.w * 0.45} />
        ))}
      </g>

      {/* Arêtes fines, comme le bord d'une pièce de chrome */}
      <g fill="none" style={{ stroke: 'var(--arc-edge)' }} strokeWidth="1.2">
        {ARCS.map((a, i) => (
          <circle key={i} cx={CX} cy={CY} r={a.r + a.w / 2} />
        ))}
      </g>

      <rect width="1600" height="1000" fill="url(#tt-vignette)" />
    </svg>
  );
}
