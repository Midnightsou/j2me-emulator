import React from 'react';

const BUY_ME_A_MALT_URL = 'https://buymeamalt.com/@midnight';

export default function Support() {
  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', display: 'grid', gap: '20px' }}>
      <div
        style={{
          background: '#09090b',
          color: '#f8fafc',
          border: '1px solid #27272a',
          borderRadius: '18px',
          padding: '26px 22px',
          display: 'grid',
          gap: '16px',
        }}
      >
        <span
          style={{
            display: 'inline-block',
            width: 'fit-content',
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.08em',
            padding: '4px 10px',
            borderRadius: '999px',
            background: '#18181b',
            color: '#d4d4d8',
            border: '1px solid #3f3f46',
          }}
        >
          OPTIONAL SUPPORT · 100% FREE TO PLAY
        </span>

        <h1 className="page-title" style={{ color: '#f8fafc', fontSize: '24px', lineHeight: 1.25 }}>
          Buy the Developer a Malt
        </h1>

        <p style={{ color: '#d4d4d8', fontSize: '14px', lineHeight: 1.65 }}>
          Every game, cloud save slot, and controller feature on J2ME Player is completely free to play.
          If this emulator brought back classic mobile gaming memories for you, you can optionally support
          ongoing server hosting, new game additions, and updates by buying the developer a chilled bottle of malt.
        </p>

        <div
          style={{
            background: '#141416',
            border: '1px solid #27272a',
            borderRadius: '12px',
            padding: '14px 16px',
            display: 'grid',
            gap: '6px',
            fontSize: '13px',
            color: '#a1a1aa',
          }}
        >
          <strong style={{ color: '#f8fafc' }}>What your support helps cover:</strong>
          <span>• Cloud storage & bandwidth for instant `.JAR` streaming and RMS saves</span>
          <span>• Testing & adding more verified 240×320 classic titles</span>
          <span>• Mobile performance & controller improvements</span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', marginTop: '4px' }}>
          <a
            href={BUY_ME_A_MALT_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              background: '#f8fafc',
              color: '#09090b',
              textDecoration: 'none',
              fontWeight: 800,
              fontSize: '14px',
              padding: '12px 22px',
              borderRadius: '999px',
            }}
          >
            Buy Me a Malt (@midnight) ↗
          </a>

          <span style={{ fontSize: '12px', color: '#71717a' }}>
            Completely optional — zero features are locked behind payment.
          </span>
        </div>
      </div>
    </div>
  );
}
