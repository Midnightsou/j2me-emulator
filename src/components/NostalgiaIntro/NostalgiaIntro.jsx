import React, { useEffect, useRef, useState } from 'react';
import './NostalgiaIntro.css';

const STORAGE_KEY = 'j2me_nostalgia_intro_seen_v1';

export default function NostalgiaIntro({
  forceOpen = false,
  videoSrc = '/promo/nostalgia-reel.mp4?v=fullframe',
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
  const videoRef = useRef(null);

  useEffect(() => {
    if (forceOpen) setVisible(true);
  }, [forceOpen]);

  useEffect(() => {
    const el = videoRef.current;
    if (!visible || !el) return undefined;

    el.muted = false;
    el.play().catch(() => {
      // If browser autoplay policy requires a user gesture for audio, resume on first tap
      const unlockAudio = () => {
        if (videoRef.current) {
          videoRef.current.muted = false;
          videoRef.current.play().catch(() => {});
        }
        window.removeEventListener('pointerdown', unlockAudio);
      };
      window.addEventListener('pointerdown', unlockAudio, { once: true });
    });

    return undefined;
  }, [visible]);

  if (!visible) return null;

  function dismissIntro() {
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {}
    setVisible(false);
    if (onClose) onClose();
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
            playsInline
            preload="metadata"
          />
          <div className="promo-lcd-overlay">
            <span className="promo-lcd-rec">
              <span className="promo-lcd-dot" />
              MIDP-2.0 LIVE REEL
            </span>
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
