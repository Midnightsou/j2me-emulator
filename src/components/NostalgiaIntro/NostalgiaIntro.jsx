import React, { useEffect, useRef, useState } from 'react';
import './NostalgiaIntro.css';

const STORAGE_KEY = 'j2me_nostalgia_intro_seen_v1';

export default function NostalgiaIntro({
  forceOpen = false,
  videoSrc = '/promo/nostalgia-reel.mp4',
  onClose,
}) {
  const [visible, setVisible] = useState(() => {
    if (forceOpen) return true;
    try {
      return localStorage.getItem(STORAGE_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [muted, setMuted] = useState(true);
  const videoRef = useRef(null);

  useEffect(() => {
    if (forceOpen) setVisible(true);
  }, [forceOpen]);

  if (!visible) return null;

  function dismissIntro() {
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {}
    setVisible(false);
    if (onClose) onClose();
  }

  function toggleAudio() {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  }

  return (
    <div className="phone-intro-backdrop">
      <div className="phone-intro-topbar">
        <span className="phone-intro-badge">240×320 ARCHIVE REEL</span>
        <button type="button" className="phone-intro-skip" onClick={dismissIntro}>
          Skip ✕
        </button>
      </div>

      <div className="promo-phone-chassis">
        <div className="promo-phone-earpiece" />

        <div className="promo-phone-lcd">
          <video
            ref={videoRef}
            src={videoSrc}
            autoPlay
            loop
            muted={muted}
            playsInline
            preload="metadata"
          />
          <div className="promo-lcd-overlay">
            <span className="promo-lcd-rec">
              <span className="promo-lcd-dot" />
              MIDP-2.0 LIVE REEL
            </span>
            <button type="button" className="promo-sound-btn" onClick={toggleAudio}>
              {muted ? 'Unmute' : 'Mute'}
            </button>
          </div>
        </div>

        <div className="promo-phone-chin" aria-hidden="true">
          <span>L</span>
          <div className="promo-dpad-pill" />
          <div className="promo-face-cluster">
            <span>△</span>
            <span>○</span>
            <span>□</span>
            <span>✕</span>
          </div>
          <span>R</span>
        </div>
      </div>

      <div className="phone-intro-copy">
        <h2>Remember these classics?</h2>
        <p>Wanna beat nostalgia? Download once, play offline right in your browser.</p>
        <button type="button" className="phone-intro-cta" onClick={dismissIntro}>
          Play It Here →
        </button>
      </div>
    </div>
  );
}
