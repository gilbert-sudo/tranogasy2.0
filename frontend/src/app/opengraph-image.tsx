import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const alt =
  'TranoGasy — Immobilier à Madagascar : Location & Vente Maison, Appartement, Villa à Antananarivo';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

async function getLogoDataUrl(): Promise<string | null> {
  try {
    const logoBuffer = await readFile(
      join(process.cwd(), 'public', 'assets', 'icon-512.png'),
    );
    return `data:image/png;base64,${logoBuffer.toString('base64')}`;
  } catch {
    return null;
  }
}

export default async function OpenGraphImage() {
  const logoSrc = await getLogoDataUrl();

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          background:
            'linear-gradient(135deg, #090d16 0%, #0f172a 55%, #122618 100%)',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            {logoSrc ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '72px',
                  height: '72px',
                  borderRadius: '9999px',
                  background: '#ffffff',
                  padding: '6px',
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoSrc}
                  alt="TranoGasy"
                  width={60}
                  height={60}
                  style={{ borderRadius: '9999px', objectFit: 'contain' }}
                />
              </div>
            ) : null}
            <div style={{ display: 'flex', fontSize: 42, fontWeight: 800, letterSpacing: '-0.03em' }}>
              <span style={{ color: '#7cbd1e' }}>Trano</span>
              <span style={{ color: '#ffffff' }}>Gasy.</span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 22px',
              borderRadius: '9999px',
              background: 'rgba(124, 189, 30, 0.18)',
              border: '1px solid rgba(124, 189, 30, 0.45)',
              color: '#b7ef66',
              fontSize: 22,
              fontWeight: 700,
            }}
          >
            www.tranogasy.mg
          </div>
        </div>

        {/* Center hero copy */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            maxWidth: '1000px',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
            }}
          >
            L’immobilier à Madagascar, simple, géolocalisé et vérifié.
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 28,
              color: '#cbd5e1',
              lineHeight: 1.35,
            }}
          >
            Maisons, Appartements, Villas, Bureaux & Tsena à louer et à vendre à Antananarivo et dans tout Madagascar.
          </div>
        </div>

        {/* Bottom feature pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {[
            '4 500+ Annonces vérifiées',
            'Carte Interactive',
            'Trano Ahofa & Vente',
            'Contact Direct Propriétaire',
          ].map((label) => (
            <div
              key={label}
              style={{
                display: 'flex',
                padding: '12px 22px',
                borderRadius: '9999px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                color: '#f8fafc',
                fontSize: 20,
                fontWeight: 600,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
