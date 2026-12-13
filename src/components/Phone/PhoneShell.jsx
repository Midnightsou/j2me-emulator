import SaberProgress from '../../components/SaberProgress/SaberProgress.jsx';
import React, { useEffect, useMemo, useState } from 'react';
import { calculateAdaptiveViewport } from '../../emulator/DisplayManager.js';
import VirtualControls from '../VirtualControls/VirtualControls.jsx';
import './PhoneShell.css';

export default function PhoneShell({
  game,
  displayConfig,
  runtimeStatus,
  errorMessage,
  lastInput,
  settings,
  iframeRef,
  iframeSrc,
  screenSize,
  connectedPad,
  showKeypadDrawer,
  onTogglePause,
  onToggleKeypadDrawer,
  onPress,
  onRelease,
  onExit,
}) {

  const [bootProgress, setBootProgress] = React.useState(12);

  React.useEffect(() => {
    if (runtimeStatus !== 'loading') {
      if (runtimeStatus === 'running') setBootProgress(100);
      return undefined;
    }
    setBootProgress(14);
    const timer = setInterval(() => {
      setBootProgress((prev) => (prev >= 92 ? 92 : prev + Math.max(2, Math.round((92 - prev) * 0.14))));
    }, 180);
    return () => clearInterval(timer);
  }, [runtimeStatus]);

  const [viewportBounds, setViewportBounds] = useState(() => ({
    width: typeof window === 'undefined' ? 1280 : window.innerWidth,
    height: typeof window === 'undefined' ? 800 : window.innerHeight,
  }));

  useEffect(() => {
    function handleResize() {
      setViewportBounds({ width: window.innerWidth, height: window.innerHeight });
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const nativeWidth = screenSize?.width || displayConfig?.width || game?.nativeWidth || 240;
  const nativeHeight = screenSize?.height || displayConfig?.height || game?.nativeHeight || 320;
  const isLandscape = nativeWidth > nativeHeight;

  const viewport = useMemo(() => {
    const maxLcdWidth = isLandscape
      ? Math.min(540, viewportBounds.width - 36)
      : Math.min(320, viewportBounds.width - 36);
    const maxLcdHeight = isLandscape
      ? Math.min(340, Math.round(viewportBounds.height * 0.46))
      : Math.min(420, Math.round(viewportBounds.height * 0.5));

    return calculateAdaptiveViewport({
      nativeWidth,
      nativeHeight,
      maxWidth: Math.max(180, maxLcdWidth),
      maxHeight: Math.max(200, maxLcdHeight),
    });
  }, [nativeWidth, nativeHeight, isLandscape, viewportBounds]);

  const showOverlay = runtimeStatus !== 'running';

  function bindSoftKey(control) {
    return {
      onPointerDown: (e) => {
        e.preventDefault();
        onPress?.(control);
      },
      onPointerUp: (e) => {
        e.preventDefault();
        onRelease?.(control);
      },
      onPointerCancel: (e) => {
        e.preventDefault();
        onRelease?.(control);
      },
    };
  }

  return (
    <div
      className={`phone-chassis phone-chassis--monochrome phone-chassis--${viewport.orientation}`}
      aria-label="Virtual J2ME Phone"
    >
      <div className="phone-top-speaker-row">
        <button
          type="button"
          onClick={onExit}
          style={{
            position: 'absolute',
            left: '4px',
            background: 'transparent',
            color: '#a1a1aa',
            border: '1px solid #3f3f46',
            borderRadius: '999px',
            padding: '2px 8px',
            fontSize: '10px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ← EXIT
        </button>
        <div className="phone-earpiece" />
        {connectedPad && (
          <span className="phone-pad-pill" title={connectedPad}>
            PAD
          </span>
        )}
      </div>

      <div className="phone-screen-bezel">
        <div
          className="phone-lcd-viewport"
          style={{
            width: `${viewport.displayWidth}px`,
            height: `${viewport.displayHeight}px`,
            position: 'relative',
            overflow: 'hidden',
            background: '#000',
            flexShrink: 0,
          }}
        >
          {iframeSrc && (
            <iframe
              ref={iframeRef}
              src={iframeSrc}
              title="J2ME Game Runtime"
              allow="autoplay; fullscreen"
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                border: 0,
                background: '#000',
              }}
            />
          )}

          {showOverlay && (
            <div
              className="phone-lcd-overlay"
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 5,
                justifyContent: 'center',
                background: '#09090b',
                color: '#f8fafc',
                overflowWrap: 'anywhere',
              }}
            >
              <strong>{game?.title || 'NO MIDLET LOADED'}</strong>
              <span className="lcd-sub">
                {viewport.nativeWidth} × {viewport.nativeHeight}
              </span>
              <span className="lcd-sub">
                {runtimeStatus === 'loading'
                  ? 'BOOTING VM...'
                  : runtimeStatus === 'error'
                    ? 'RUNTIME ERROR'
                    : 'SELECT A GAME TO PLAY'}
              </span>
              {runtimeStatus === 'error' && errorMessage && (
                <span className="lcd-sub">{errorMessage}</span>
              )}
              {lastInput && (
                <span className="lcd-sub">
                  INPUT: {lastInput.controlName} ({lastInput.keyCode})
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Gameloft Classics Bar: L · || (In-Game Pause) · 123 (T9 Keypad) · R */}
      <div className="phone-controls-deck">
        <div className="ps-top-pill-bar" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}>
          <button type="button" className="ps-pill-btn" aria-label="Left Softkey (L)" {...bindSoftKey('SOFT_LEFT')}>
            L
          </button>
          <button
            type="button"
            className="ps-pill-btn"
            aria-label="In-Game Pause"
            title="Trigger In-Game Pause Menu"
            onClick={onTogglePause}
          >
            ||
          </button>
          <button
            type="button"
            className={`ps-pill-btn ${showKeypadDrawer ? 'ps-pill-btn--active' : ''}`}
            aria-label="Toggle T9 Keypad"
            onClick={onToggleKeypadDrawer}
          >
            123
          </button>
          <button type="button" className="ps-pill-btn" aria-label="Right Softkey (R)" {...bindSoftKey('SOFT_RIGHT')}>
            R
          </button>
        </div>

        <VirtualControls
          hapticsEnabled={settings?.hapticsEnabled}
          leftHanded={settings?.leftHanded}
          showKeypadDrawer={showKeypadDrawer}
          onPress={onPress}
          onRelease={onRelease}
        />
      </div>
    </div>
  );
}
