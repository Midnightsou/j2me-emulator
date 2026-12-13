import { useEffect, useRef, useState } from 'react';

const BUTTON_CONTROL_MAP = {
  0: 'ACTION_PRIMARY',    // Cross (✕) / A
  1: 'ACTION_SECONDARY',  // Circle (○) / B
  2: 'ACTION_TERTIARY',   // Square (□) / X
  3: 'ACTION_QUATERNARY', // Triangle (△) / Y
  4: 'SOFT_LEFT',         // L1
  5: 'SOFT_RIGHT',        // R1
  6: 'KEY_STAR',          // L2 -> Star (*)
  7: 'KEY_POUND',         // R2 -> Hash (#)
  10: 'KEY_0',            // L3 -> Zero (0)
  12: 'UP',               // D-Pad Up
  13: 'DOWN',             // D-Pad Down
  14: 'LEFT',             // D-Pad Left
  15: 'RIGHT',            // D-Pad Right
};

export function useGamepad({ inputRef, onToggleKeypad, onTogglePause, enabled = true }) {
  const [connectedPad, setConnectedPad] = useState(null);
  const activeButtonsRef = useRef(new Set());

  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !navigator.getGamepads) {
      return undefined;
    }

    let rafId = 0;

    function syncConnectionState() {
      const pads = Array.from(navigator.getGamepads() || []).filter(Boolean);
      setConnectedPad(pads[0] ? pads[0].id : null);
    }

    function poll() {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads && (pads[0] || Array.from(pads).find(Boolean));
      const nextPressed = new Set();

      if (pad) {
        pad.buttons.forEach((btn, idx) => {
          if (btn && btn.pressed) {
            if (idx === 8) nextPressed.add('SYS_KEYPAD');
            else if (idx === 9) nextPressed.add('SYS_PAUSE');
            else if (BUTTON_CONTROL_MAP[idx]) nextPressed.add(BUTTON_CONTROL_MAP[idx]);
          }
        });

        const axX = pad.axes?.[0] ?? 0;
        const axY = pad.axes?.[1] ?? 0;
        if (axY < -0.45) nextPressed.add('UP');
        if (axY > 0.45) nextPressed.add('DOWN');
        if (axX < -0.45) nextPressed.add('LEFT');
        if (axX > 0.45) nextPressed.add('RIGHT');
      }

      const prevPressed = activeButtonsRef.current;

      nextPressed.forEach((control) => {
        if (!prevPressed.has(control)) {
          if (control === 'SYS_KEYPAD') onToggleKeypad?.();
          else if (control === 'SYS_PAUSE') onTogglePause?.();
          else inputRef.current?.press(control);
        }
      });

      prevPressed.forEach((control) => {
        if (!nextPressed.has(control) && !control.startsWith('SYS_')) {
          inputRef.current?.release(control);
        }
      });

      activeButtonsRef.current = nextPressed;
      rafId = window.requestAnimationFrame(poll);
    }

    syncConnectionState();
    window.addEventListener('gamepadconnected', syncConnectionState);
    window.addEventListener('gamepaddisconnected', syncConnectionState);
    rafId = window.requestAnimationFrame(poll);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('gamepadconnected', syncConnectionState);
      window.removeEventListener('gamepaddisconnected', syncConnectionState);
      activeButtonsRef.current.forEach((control) => {
        if (!control.startsWith('SYS_')) inputRef.current?.release(control);
      });
      activeButtonsRef.current.clear();
    };
  }, [enabled, inputRef, onToggleKeypad, onTogglePause]);

  return { connectedPad };
}
