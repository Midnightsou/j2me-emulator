(function() {
  // Hide standalone chrome/keypad so only the game screen fills the iframe
  const style = document.createElement('style');
  style.textContent = `
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      height: 100% !important;
      overflow: hidden !important;
      background: #000 !important;
    }
    #keypad, #panel, .panel, .controls, #header, #footer {
      display: none !important;
    }
    #display, #screen, canvas {
      width: 100% !important;
      height: 100% !important;
      max-width: 100% !important;
      max-height: 100% !important;
      object-fit: contain !important;
      image-rendering: pixelated !important;
    }
  `;
  document.head.appendChild(style);

  // Map J2ME keyCodes to standard keyboard events understood by keymap.js
  const KEY_CODE_TO_DOM = {
    '-1': { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
    '-2': { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
    '-3': { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
    '-4': { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
    '-5': { key: 'Enter', code: 'Enter', keyCode: 13 },
    '-6': { key: 'F1', code: 'F1', keyCode: 112 },
    '-7': { key: 'F2', code: 'F2', keyCode: 113 },
    '48': { key: '0', code: 'Digit0', keyCode: 48 },
    '49': { key: '1', code: 'Digit1', keyCode: 49 },
    '50': { key: '2', code: 'Digit2', keyCode: 50 },
    '51': { key: '3', code: 'Digit3', keyCode: 51 },
    '52': { key: '4', code: 'Digit4', keyCode: 52 },
    '53': { key: '5', code: 'Digit5', keyCode: 53 },
    '54': { key: '6', code: 'Digit6', keyCode: 54 },
    '55': { key: '7', code: 'Digit7', keyCode: 55 },
    '56': { key: '8', code: 'Digit8', keyCode: 56 },
    '57': { key: '9', code: 'Digit9', keyCode: 57 },
    '42': { key: '*', code: 'NumpadMultiply', keyCode: 106 },
    '35': { key: '#', code: 'NumpadDivide', keyCode: 111 },
  };

  function dispatchKey(type, j2meCode) {
    // Prefer direct MIDP key API if exposed by j2me.js
    if (window.MIDP && typeof window.MIDP.sendKeyDown === 'function') {
      if (type === 'keydown') window.MIDP.sendKeyDown(j2meCode);
      else window.MIDP.sendKeyUp(j2meCode);
      return;
    }

    const mapped = KEY_CODE_TO_DOM[String(j2meCode)];
    if (!mapped) return;

    const evt = new KeyboardEvent(type, {
      key: mapped.key,
      code: mapped.code,
      keyCode: mapped.keyCode,
      which: mapped.keyCode,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(evt);
    document.dispatchEvent(evt);
  }

  window.addEventListener('message', async (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'J2ME_KEY') {
      dispatchKey(msg.phase === 'down' ? 'keydown' : 'keyup', msg.keyCode);
      return;
    }

    if (msg.type === 'J2ME_BOOT_JAR' && msg.jarArrayBuffer) {
      // Boot the JAR in the standalone player
      const jarBlob = new Blob([msg.jarArrayBuffer], { type: 'application/java-archive' });
      const jarUrl = URL.createObjectURL(jarBlob);
      
      // Find the game selector or main area and set the JAR URL
      const gameSelect = document.getElementById('game-select');
      if (gameSelect) {
        gameSelect.value = jarUrl;
      }
      const bootBtn = document.getElementById('boot-btn');
      if (bootBtn) {
        bootBtn.click();
      }
      return;
    }

    if (msg.type === 'J2ME_RESET') {
      // Reset the game state
      if (window.MIDP && window.MIDP.reset) {
        window.MIDP.reset();
      }
      return;
    }
  });

  // Expose a clean API for the React phone shell
  window.J2MEBridge = {
    keyDown: (keyCode) => dispatchKey('keydown', keyCode),
    keyUp: (keyCode) => dispatchKey('keyup', keyCode),
    bootJar: (jarArrayBuffer) => {
      window.postMessage({ type: 'J2ME_BOOT_JAR', jarArrayBuffer }, '*');
    },
    reset: () => {
      window.postMessage({ type: 'J2ME_RESET' }, '*');
    }
  };
})();