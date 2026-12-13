import React, { useRef, useState } from 'react';
import './VirtualControls.css';

const T9_KEYS = [
  { control: 'KEY_1', digit: '1', letters: '' },
  { control: 'KEY_2', digit: '2', letters: 'ABC' },
  { control: 'KEY_3', digit: '3', letters: 'DEF' },
  { control: 'KEY_4', digit: '4', letters: 'GHI' },
  { control: 'KEY_5', digit: '5', letters: 'JKL' },
  { control: 'KEY_6', digit: '6', letters: 'MNO' },
  { control: 'KEY_7', digit: '7', letters: 'PQRS' },
  { control: 'KEY_8', digit: '8', letters: 'TUV' },
  { control: 'KEY_9', digit: '9', letters: 'WXYZ' },
  { control: 'KEY_STAR', digit: '*', letters: '' },
  { control: 'KEY_0', digit: '0', letters: '+' },
  { control: 'KEY_POUND', digit: '#', letters: '' },
];

function resolve8WayControl(dx, dy, deadzone = 10) {
  const dist = Math.hypot(dx, dy);
  if (dist < deadzone) return null;

  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg >= -22.5 && deg < 22.5) return 'RIGHT';
  if (deg >= 22.5 && deg < 67.5) return 'DIAG_DOWN_RIGHT';   // 9
  if (deg >= 67.5 && deg < 112.5) return 'DOWN';
  if (deg >= 112.5 && deg < 157.5) return 'DIAG_DOWN_LEFT'; // 7
  if (deg >= 157.5 || deg < -157.5) return 'LEFT';
  if (deg >= -157.5 && deg < -112.5) return 'DIAG_UP_LEFT'; // 1
  if (deg >= -112.5 && deg < -67.5) return 'UP';
  return 'DIAG_UP_RIGHT';                                   // 3
}

const DIR_LABELS = {
  UP: '▲',
  DOWN: '▼',
  LEFT: '◀',
  RIGHT: '▶',
  DIAG_UP_LEFT: '1',
  DIAG_UP_RIGHT: '3',
  DIAG_DOWN_LEFT: '7',
  DIAG_DOWN_RIGHT: '9',
};

export default function VirtualControls({
  hapticsEnabled = true,
  leftHanded = false,
  showKeypadDrawer = false,
  onPress,
  onRelease,
}) {
  const padRef = useRef(null);
  const activeDirRef = useRef(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [activeDir, setActiveDir] = useState(null);

  function pulse(ms = 10) {
    if (hapticsEnabled && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch {}
    }
  }

  function handleStickMove(clientX, clientY) {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.33;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    setKnobOffset({ x: dx, y: dy });

    const nextControl = resolve8WayControl(dx, dy, 10);
    const prevControl = activeDirRef.current;

    if (nextControl !== prevControl) {
      if (prevControl) onRelease?.(prevControl);
      if (nextControl) {
        pulse(8);
        onPress?.(nextControl);
      }
      activeDirRef.current = nextControl;
      setActiveDir(nextControl);
    }
  }

  function handleStickRelease() {
    if (activeDirRef.current) {
      onRelease?.(activeDirRef.current);
      activeDirRef.current = null;
    }
    setActiveDir(null);
    setKnobOffset({ x: 0, y: 0 });
  }

  function bindBtn(control) {
    return {
      onPointerDown: (e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        pulse(12);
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
      onContextMenu: (e) => e.preventDefault(),
    };
  }

  return (
    <div className="ps-controls-wrapper">
      {showKeypadDrawer && (
        <div className="ps-t9-drawer" role="group" aria-label="T9 Keypad">
          <div className="ps-t9-grid">
            {T9_KEYS.map((item) => (
              <button
                key={item.control}
                type="button"
                className="ps-t9-btn"
                {...bindBtn(item.control)}
              >
                <span className="ps-t9-digit">{item.digit}</span>
                {item.letters ? <span className="ps-t9-letters">{item.letters}</span> : null}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={`ps-pad-deck ${leftHanded ? 'ps-pad-deck--reversed' : ''}`}>
        {/* Left: Recessed Analog Joypad with Smooth Thumb Puck */}
        <div
          ref={padRef}
          className="ps-joypad-well"
          role="group"
          aria-label="8-Way Analog Joypad"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            handleStickMove(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture?.(e.pointerId) && e.buttons === 0) return;
            e.preventDefault();
            handleStickMove(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            handleStickRelease();
          }}
          onPointerCancel={(e) => {
            e.preventDefault();
            handleStickRelease();
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="ps-joypad-inner-ring" aria-hidden="true" />

          <span className={`ps-jp-mark ps-jp-n ${activeDir === 'UP' ? 'on' : ''}`}>▲</span>
          <span className={`ps-jp-mark ps-jp-s ${activeDir === 'DOWN' ? 'on' : ''}`}>▼</span>
          <span className={`ps-jp-mark ps-jp-w ${activeDir === 'LEFT' ? 'on' : ''}`}>◀</span>
          <span className={`ps-jp-mark ps-jp-e ${activeDir === 'RIGHT' ? 'on' : ''}`}>▶</span>

          <span className={`ps-jp-diag ps-jp-nw ${activeDir === 'DIAG_UP_LEFT' ? 'on' : ''}`}>1</span>
          <span className={`ps-jp-diag ps-jp-ne ${activeDir === 'DIAG_UP_RIGHT' ? 'on' : ''}`}>3</span>
          <span className={`ps-jp-diag ps-jp-sw ${activeDir === 'DIAG_DOWN_LEFT' ? 'on' : ''}`}>7</span>
          <span className={`ps-jp-diag ps-jp-se ${activeDir === 'DIAG_DOWN_RIGHT' ? 'on' : ''}`}>9</span>

          <div
            className={`ps-joypad-puck ${activeDir ? 'is-moving' : ''}`}
            style={{ transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)` }}
          >
            <div className="ps-joypad-cap">
              <span>{activeDir ? DIR_LABELS[activeDir] : ''}</span>
            </div>
          </div>
        </div>

        {/* Right: PlayStation Diamond (△=#, □=*, ○=0, ✕=5) */}
        <div className="ps-diamond" role="group" aria-label="PlayStation Action Buttons">
          <button
            type="button"
            className="ps-face-btn ps-face-top"
            title="Triangle (# Hash)"
            {...bindBtn('ACTION_QUATERNARY')}
          >
            <span className="ps-symbol">△</span>
            <span className="ps-subkey">#</span>
          </button>

          <button
            type="button"
            className="ps-face-btn ps-face-left"
            title="Square (* Star)"
            {...bindBtn('ACTION_TERTIARY')}
          >
            <span className="ps-symbol">□</span>
            <span className="ps-subkey">*</span>
          </button>

          <button
            type="button"
            className="ps-face-btn ps-face-right"
            title="Circle (0 Zero)"
            {...bindBtn('ACTION_SECONDARY')}
          >
            <span className="ps-symbol">○</span>
            <span className="ps-subkey">0</span>
          </button>

          <button
            type="button"
            className="ps-face-btn ps-face-bottom"
            title="Cross (5 / Fire)"
            {...bindBtn('ACTION_PRIMARY')}
          >
            <span className="ps-symbol">✕</span>
            <span className="ps-subkey">5</span>
          </button>
        </div>
      </div>
    </div>
  );
}
