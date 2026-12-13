import React from 'react';
import './SaberProgress.css';

export default function SaberProgress({ percent = 0, label = 'DOWNLOADING' }) {
  const clamped = Math.max(2, Math.min(100, Math.round(percent)));

  return (
    <div className="mono-saber-wrap" role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
      <div className="mono-saber-header">
        <span>{label}</span>
        <span>{clamped}%</span>
      </div>
      <div className="mono-saber">
        <div className="mono-saber-hilt">
          <span className="mono-saber-hilt-tip" />
          <span className="mono-saber-grip" />
          <span className="mono-saber-emitter" />
        </div>
        <div className="mono-saber-track">
          <div className="mono-saber-blade" style={{ width: `${clamped}%` }}>
            <span className="mono-saber-blade-core" />
          </div>
        </div>
      </div>
    </div>
  );
}
