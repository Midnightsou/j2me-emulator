(function () {
  'use strict';

  var PLAYER_SOURCE = 'j2me-player';
  var VM_SOURCE = 'j2me-standalone';
  var targetOrigin = window.location.origin;
  var readySent = false;

  var telemetry = {
    stage: 'initializing',
    manifest: {},
    display: { width: 240, height: 320 },
    exceptions: [],
    missingNatives: {},
    audioEvents: [],
    startupLogs: []
  };

  function sendToPlayer(type, extra) {
    if (window.parent === window) return;
    window.parent.postMessage(
      Object.assign({ source: VM_SOURCE, type: type }, extra || {}),
      targetOrigin
    );
  }

  function pushLog(category, level, message, detail) {
    var entry = {
      ts: Date.now(),
      category: category,
      level: level,
      message: message,
      detail: detail || ''
    };
    telemetry.startupLogs.push(entry);
    if (telemetry.startupLogs.length > 60) telemetry.startupLogs.shift();
    sendToPlayer('vm-diagnostic', { entry: entry, telemetry: telemetry });
  }

  // Safely unlock Web Audio on mobile touch without crashing suspended AudioContexts
  function unlockAudioContexts() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx && window.__j2meAudioCtx && window.__j2meAudioCtx.state === 'suspended') {
        window.__j2meAudioCtx.resume().catch(function () {});
      }
      document.querySelectorAll('audio, video').forEach(function (el) {
        el.play().catch(function () {});
      });
    } catch (e) {}
  }
  window.addEventListener('touchstart', unlockAudioContexts, { passive: true, once: true });
  window.addEventListener('pointerdown', unlockAudioContexts, { passive: true, once: true });
  window.addEventListener('keydown', unlockAudioContexts, { once: true });

  var MIDP_TO_DOM = {
    '-1': { key: 'ArrowUp', code: 'ArrowUp', domCode: 38 },
    '-2': { key: 'ArrowDown', code: 'ArrowDown', domCode: 40 },
    '-3': { key: 'ArrowLeft', code: 'ArrowLeft', domCode: 37 },
    '-4': { key: 'ArrowRight', code: 'ArrowRight', domCode: 39 },
    '-5': { key: 'Enter', code: 'Enter', domCode: 13 },
    '-6': { key: 'F1', code: 'F1', domCode: 112 },
    '-7': { key: 'F2', code: 'F2', domCode: 113 },
    '48': { key: '0', code: 'Digit0', domCode: 48 },
    '49': { key: '1', code: 'Digit1', domCode: 49 },
    '50': { key: '2', code: 'Digit2', domCode: 50 },
    '51': { key: '3', code: 'Digit3', domCode: 51 },
    '52': { key: '4', code: 'Digit4', domCode: 52 },
    '53': { key: '5', code: 'Digit5', domCode: 53 },
    '54': { key: '6', code: 'Digit6', domCode: 54 },
    '55': { key: '7', code: 'Digit7', domCode: 55 },
    '56': { key: '8', code: 'Digit8', domCode: 56 },
    '57': { key: '9', code: 'Digit9', domCode: 57 },
    '42': { key: '*', code: 'NumpadMultiply', domCode: 106 },
    '35': { key: '#', code: 'NumpadDivide', domCode: 111 }
  };

  function dispatchMidpKey(phase, keyCode) {
    var c = document.getElementById('canvas');
    if (c) {
      if (!c.hasAttribute('tabindex')) c.setAttribute('tabindex', '0');
      try { c.focus(); } catch (e) {}
    }

    if (typeof MIDP !== 'undefined') {
      try {
        if (phase === 'down' && typeof MIDP.sendKeyPress === 'function') {
          MIDP.sendKeyPress(keyCode);
        } else if (phase === 'up' && typeof MIDP.sendKeyRelease === 'function') {
          MIDP.sendKeyRelease(keyCode);
        }
      } catch (err) {
        pushLog('input', 'error', 'MIDP key dispatch failed: ' + keyCode, err.message);
      }
    }

    var domInfo = MIDP_TO_DOM[String(keyCode)];
    if (domInfo) {
      var evType = phase === 'down' ? 'keydown' : 'keyup';
      var ev = new KeyboardEvent(evType, {
        key: domInfo.key,
        code: domInfo.code,
        keyCode: domInfo.domCode,
        which: domInfo.domCode,
        bubbles: true,
        cancelable: true
      });
      window.dispatchEvent(ev);
      document.dispatchEvent(ev);
      if (c) c.dispatchEvent(ev);
    }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== targetOrigin) return;
    if (event.source !== window.parent) return;

    var message = event.data;
    if (!message || message.source !== PLAYER_SOURCE) return;

    if (message.type === 'request-diagnostics') {
      sendToPlayer('vm-diagnostic', { telemetry: telemetry });
      return;
    }

    if (message.type === 'vm-pause') {
      dispatchMidpKey('down', 35);
      setTimeout(function () { dispatchMidpKey('up', 35); }, 80);
      setTimeout(function () {
        dispatchMidpKey('down', -7);
        setTimeout(function () { dispatchMidpKey('up', -7); }, 80);
      }, 110);
      return;
    }

    if (message.type === 'vm-resume') {
      try {
        if (typeof MIDP !== 'undefined' && typeof MIDP.resume === 'function') MIDP.resume();
      } catch (e) {}
      return;
    }

    var keyCode = Number(message.keyCode);
    if (!Number.isInteger(keyCode)) return;

    if (message.type === 'key-down' || message.type === 'keydown') {
      dispatchMidpKey('down', keyCode);
    } else if (message.type === 'key-up' || message.type === 'keyup') {
      dispatchMidpKey('up', keyCode);
    }
  });

  function notifyVmReady(sourceReason) {
    if (readySent) return;
    var canvasEl = document.getElementById('canvas');
    var w = canvasEl && canvasEl.width ? canvasEl.width : 240;
    var h = canvasEl && canvasEl.height ? canvasEl.height : 320;
    var mf = (typeof MIDP !== 'undefined' && MIDP.manifest) ? MIDP.manifest : {};

    readySent = true;
    telemetry.stage = 'running';
    telemetry.manifest = mf;
    telemetry.display = { width: w, height: h };

    pushLog('startup', 'info', 'MIDlet ready (' + sourceReason + ' · ' + w + '×' + h + ')');
    sendToPlayer('vm-ready', { width: w, height: h, manifest: mf, telemetry: telemetry });
  }

  // 1. Hook ScreenSetup.started() if it hasn't fired yet
  if (typeof ScreenSetup !== 'undefined') {
    if (ScreenSetup.running) {
      notifyVmReady('ScreenSetup.running');
    }
    if (typeof ScreenSetup.started === 'function') {
      var originalStarted = ScreenSetup.started;
      ScreenSetup.started = function () {
        var result = originalStarted.apply(this, arguments);
        notifyVmReady('ScreenSetup.started');
        return result;
      };
    }
  }

  // 2. Mobile safety fallback: poll ScreenSetup.running & MIDP.manifest so mobile never stays stuck on LOADING GAME
  var bootPoll = setInterval(function () {
    if (readySent) {
      clearInterval(bootPoll);
      return;
    }
    var hasManifest = typeof MIDP !== 'undefined' && MIDP.manifest && Object.keys(MIDP.manifest).length > 0;
    var isRunning = typeof ScreenSetup !== 'undefined' && ScreenSetup.running;
    if (isRunning || hasManifest) {
      notifyVmReady(isRunning ? 'poll-running' : 'poll-manifest');
      clearInterval(bootPoll);
    }
  }, 300);

  window.addEventListener('unhandledrejection', function (event) {
    var msg = event.reason && event.reason.message ? event.reason.message : String(event.reason || '');
    if (/audio|decode|EncodingError|NotAllowedError|MIDP/i.test(msg)) {
      event.preventDefault();
      pushLog('audio', 'warn', 'Non-fatal mobile audio skipped: ' + msg);
    }
  });

  var style = document.createElement('style');
  style.textContent = `
    html, body { width: 100% !important; height: 100% !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; background: #000 !important; touch-action: manipulation; }
    #keypad, #panel, #editor-layer { display: none !important; }
    #display-container, #display { position: fixed !important; inset: 0 !important; width: 100% !important; height: 100% !important; display: flex !important; align-items: center !important; justify-content: center !important; background: #000 !important; }
    #canvas { width: 100% !important; height: 100% !important; object-fit: contain !important; display: block !important; image-rendering: pixelated; }
  `;
  document.head.appendChild(style);
})();
