import { ImageResponse } from 'next/og';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { SITE } from '@/lib/site';

// Aperçu des liens partagés (WhatsApp, Facebook, X…)
export const alt = SITE.title;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const logo = `data:image/png;base64,${await readFile(join(process.cwd(), 'public/brand/logo-white.png'), 'base64')}`;

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          background: '#000',
          color: 'white',
          fontFamily: 'sans-serif',
          overflow: 'hidden',
        }}
      >
        {/* Arcs : rappel du fond animé de l'app */}
        {[620, 760, 900, 1040].map((r, i) => (
          <div
            key={r}
            style={{
              position: 'absolute',
              left: -260 - r / 2,
              top: -420 - r / 2,
              width: r * 2,
              height: r * 2,
              borderRadius: '50%',
              border: `${[50, 80, 110, 60][i]}px solid rgba(241,90,36,${[0.08, 0.16, 0.28, 0.1][i]})`,
            }}
          />
        ))}
        <div
          style={{
            position: 'absolute',
            right: -120,
            bottom: -160,
            width: 620,
            height: 620,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(241,90,36,0.45) 0%, rgba(241,90,36,0) 70%)',
          }}
        />

        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            <div
              style={{
                width: 96,
                height: 96,
                borderRadius: 26,
                background: SITE.themeColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <img src={logo} height={64} alt="" />
            </div>
            <span style={{ fontSize: 52, fontWeight: 800, letterSpacing: -1 }}>Tontinier</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 22, maxWidth: 940 }}>
            <span style={{ fontSize: 70, fontWeight: 800, lineHeight: 1.04, letterSpacing: -2 }}>
              Le carnet digital des collecteurs de tontine
            </span>
            <span style={{ fontSize: 30, color: 'rgba(255,255,255,0.78)' }}>
              Qui a payé, qui est en retard, combien vous avez encaissé. Même sans internet.
            </span>
          </div>

          <div style={{ display: 'flex', gap: 14, fontSize: 24, fontWeight: 700 }}>
            {['Hors ligne', 'Retards', 'Remises'].map((n) => (
              <span
                key={n}
                style={{
                  padding: '10px 22px',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.1)',
                  border: '1px solid rgba(255,255,255,0.18)',
                }}
              >
                {n}
              </span>
            ))}
          </div>
        </div>
      </div>
    ),
    size
  );
}
