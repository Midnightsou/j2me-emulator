(function () {
  'use strict';

  var PLAYER_SOURCE = 'j2me-player';
  var VM_SOURCE = 'j2me-standalone';
  var targetOrigin = window.location.origin;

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

  // Unlock Web Audio on first gesture
  function unlockAudioContexts() {
    document.querySelectorAll('audio, video').forEach(function (el) {
      el.play().catch(function () {});
    });
    pushLog('audio', 'info', 'User gesture received; audio playback unlocked.');
  }
  window.addEventListener('pointerdown', unlockAudioContexts, { once: true });
  window.addEventListener('keydown', unlockAudioContexts, { once: true });

  // Intercept console.warn / console.error inside VM to structure Java exceptions, natives & audio
  var origWarn = console.warn.bind(console);
  var origError = console.error.bind(console);

  function classifyConsoleMessage(level, args) {
    var text = Array.prototype.map.call(args, function (a) {
      if (typeof a === 'string') return a;
      try { return JSON.stringify(a); } catch (e) { return String(a); }
    }).join(' ');

    // 1. Java Exception trace from j2me.js
    if (/error occurs at\s*:/i.test(text)) {
      var excMatch = text.match(/error occurs at\s*:\s*([^\s]+)(?:\s+detailMessage:\s*(.*?))?\s+at\s+([^\s]+)\s+pc\s+(\d+)/i);
      var excItem = excMatch
        ? {
            exceptionClass: excMatch[1],
            detail: (excMatch[2] || '').trim(),
            location: excMatch[3],
            pc: Number(excMatch[4]),
            likelyCaught: /Display\.getDisplay|getAppProperty|HAS-BLOOD/i.test(text)
          }
        : { exceptionClass: 'JavaException', detail: text, location: 'unknown', pc: -1, likelyCaught: false };

      telemetry.exceptions.push(excItem);
      pushLog(
        'exception',
        excItem.likelyCaught ? 'warn' : 'error',
        excItem.exceptionClass + ' at ' + excItem.location + ' (pc ' + excItem.pc + ')',
        excItem.likelyCaught
          ? 'Caught internally by MIDlet/LCDUI startup guard.'
          : (excItem.detail || 'Uncaught or late-stage exception; inspect stack frame.')
      );
      return;
    }

    // 2. Unimplemented Java ME native methods
    if (/not implemented/i.test(text)) {
      var sig = text.split(' not implemented')[0].trim();
      telemetry.missingNatives[sig] = (telemetry.missingNatives[sig] || 0) + 1;
      if (telemetry.missingNatives[sig] === 1) {
        pushLog('native', 'warn', 'Missing native: ' + sig, text);
      }
      return;
    }

    // 3. Audio decoder warnings
    if (/\[J2ME Audio|decodeAudioData|AudioContext|create player\s*:/i.test(text)) {
      telemetry.audioEvents.push(text);
      pushLog('audio', 'warn', text);
      return;
    }
  }

  console.warn = function () {
    classifyConsoleMessage('warn', arguments);
    return origWarn.apply(console, arguments);
  };

  console.error = function () {
    classifyConsoleMessage('error', arguments);
    return origError.apply(console, arguments);
  };

  // Forward virtual/keyboard input from React to MIDP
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
      try {
        if (typeof MIDP !== 'undefined') {
          // 1. Trigger standard Gameloft/J2ME in-game pause keys (# = 35 and Right Softkey = -7)
          MIDP.sendKeyPress(35);
          setTimeout(function () { MIDP.sendKeyRelease(35); }, 90);
          setTimeout(function () {
            MIDP.sendKeyPress(-7);
            setTimeout(function () { MIDP.sendKeyRelease(-7); }, 90);
          }, 110);
        }
      } catch (e) {}
      return;
    }
    if (message.type === 'vm-resume') {
      try {
        if (typeof MIDP !== 'undefined' && typeof MIDP.resume === 'function') MIDP.resume();
      } catch (e) {}
      return;
    }

    if (typeof MIDP === 'undefined') return;
    var keyCode = Number(message.keyCode);
    if (!Number.isInteger(keyCode)) return;

    try {
      if (message.type === 'key-down') MIDP.sendKeyPress(keyCode);
      if (message.type === 'key-up') MIDP.sendKeyRelease(keyCode);
    } catch (error) {
      pushLog('input', 'error', 'Key dispatch failed for keyCode ' + keyCode, error.message);
    }
  });

  // Hook ScreenSetup.started() to capture manifest, resolution & compatibility hints
  if (typeof ScreenSetup !== 'undefined' && typeof ScreenSetup.started === 'function') {
    var originalStarted = ScreenSetup.started;
    ScreenSetup.started = function () {
      var result = originalStarted.apply(this, arguments);
      var canvasEl = document.getElementById('canvas');
      var w = canvasEl && canvasEl.width ? canvasEl.width : 240;
      var h = canvasEl && canvasEl.height ? canvasEl.height : 320;
      var mf = (typeof MIDP !== 'undefined' && MIDP.manifest) ? MIDP.manifest : {};

      telemetry.stage = 'running';
      telemetry.manifest = mf;
      telemetry.display = { width: w, height: h };

      pushLog(
        'startup',
        'info',
        'MIDlet started (' + (mf['MIDlet-Name'] || 'Unknown') + ' · ' + w + '×' + h + ')',
        'Profile: ' + (mf['MicroEdition-Profile'] || 'MIDP-2.0') + ' | Config: ' + (mf['MicroEdition-Configuration'] || 'CLDC-1.1')
      );

      sendToPlayer('vm-ready', { width: w, height: h, manifest: mf, telemetry: telemetry });
      attachCanvasResizeObserver();
      emitGameScreen('startup');
      var lastReportedW = 0;
      var lastReportedH = 0;
      function reportCanvasSize() {
        var c = document.getElementById('canvas');
        if (!c || !c.width || !c.height) return;
        if (c.width !== lastReportedW || c.height !== lastReportedH) {
          lastReportedW = c.width;
          lastReportedH = c.height;
          telemetry.display = { width: c.width, height: c.height };
          sendToPlayer('vm-display-resized', {
            width: c.width,
            height: c.height,
            manifest: mf,
            telemetry: telemetry
          });
          sendToPlayer('screen-size', {
            width: c.width,
            height: c.height
          });
        }
      }
      setInterval(reportCanvasSize, 400);
      return result;
    };
  } else {
    sendToPlayer('runtime-error', {
      message: 'Standalone emulator startup hook (ScreenSetup.started) was not found.'
    });
  }

  window.addEventListener('error', function (event) {
    var msg = event.message || 'An emulator runtime error occurred.';
    pushLog('runtime', 'error', msg, (event.filename || '') + ':' + (event.lineno || 0));
    sendToPlayer('runtime-error', { message: msg, telemetry: telemetry });
  });

  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    var msg = reason && reason.message ? reason.message : String(reason || '');
    if (/audio|decode|EncodingError|MIDP/i.test(msg)) {
      event.preventDefault();
      pushLog('audio', 'warn', 'Non-fatal audio decode skipped: ' + msg);
      return;
    }
    pushLog('runtime', 'error', msg || 'Unhandled promise rejection');
    sendToPlayer('runtime-error', { message: msg || 'Emulator startup failed.', telemetry: telemetry });
  });

  var style = document.createElement('style');
  style.textContent = `
    html, body {
      width: 100% !important;
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      overflow: hidden !important;
      background: #000 !important;
    }
    #keypad, #panel, #editor-layer {
      display: none !important;
    }
    #display-container {
      position: fixed !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      overflow: hidden !important;
      background: #000 !important;
    }
    #display {
      width: 100% !important;
      height: 100% !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      margin: 0 auto !important;
      position: relative !important;
    }
    #canvas {
      width: 100% !important;
      height: 100% !important;
      object-fit: contain !important;
      display: block !important;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }
  `;
  document.head.appendChild(style);

  // Enforce full centered scaling even when j2me-web sets inline styles on #canvas/#display
  function enforceFullLcdFit() {
    var container = document.getElementById('display-container');
    var display = document.getElementById('display');
    var canvas = document.getElementById('canvas');
    if (container) {
      container.style.cssText = 'position:fixed !important;inset:0 !important;width:100vw !important;height:100vh !important;display:flex !important;align-items:center !important;justify-content:center !important;background:#000 !important;margin:0 !important;padding:0 !important;overflow:hidden !important;';
    }
    if (display) {
      display.style.cssText = 'position:relative !important;width:100% !important;height:100% !important;display:flex !important;align-items:center !important;justify-content:center !important;margin:0 !important;padding:0 !important;transform:none !important;';
    }
    if (canvas) {
      canvas.style.position = 'static';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.maxWidth = '100%';
      canvas.style.maxHeight = '100%';
      canvas.style.objectFit = 'contain';
      canvas.style.margin = '0 auto';
      canvas.style.display = 'block';
      canvas.style.imageRendering = 'pixelated';
    }
  }

  setInterval(enforceFullLcdFit, 250);
  window.addEventListener('resize', enforceFullLcdFit);
  document.addEventListener('DOMContentLoaded', enforceFullLcdFit);


  // Phase 2: Adaptive Display Engine reporter (canvasresize + initial post-start dimensions)
  var lastGameScreenKey = '';
  function emitGameScreen(reason) {
    var c = (typeof MIDP !== 'undefined' && MIDP.deviceContext && MIDP.deviceContext.canvas)
      ? MIDP.deviceContext.canvas
      : document.getElementById('canvas');
    var setupRes = (typeof ScreenSetup !== 'undefined' && typeof ScreenSetup.result === 'function')
      ? ScreenSetup.result()
      : null;

    var w = c && c.width ? c.width : 240;
    var h = c && c.height ? c.height : 320;
    if (setupRes && setupRes.observed) {
      var parts = setupRes.observed.split('x');
      if (parts.length === 2) {
        w = Number(parts[0]) || w;
        h = Number(parts[1]) || h;
      }
    }

    var orientation = w > h ? 'landscape' : 'portrait';
    var key = w + 'x' + h + ':' + orientation;
    if (key === lastGameScreenKey && reason !== 'startup') return;
    lastGameScreenKey = key;

    telemetry.display = { width: w, height: h, orientation: orientation };
    sendToPlayer('game-screen', {
      width: w,
      height: h,
      orientation: orientation,
      confidence: setupRes ? setupRes.sure : 'runtime',
      reason: reason || 'runtime',
      manifest: (typeof MIDP !== 'undefined' && MIDP.manifest) ? MIDP.manifest : {},
      telemetry: telemetry
    });
  }

  function attachCanvasResizeObserver() {
    var targets = [
      document.getElementById('canvas'),
      typeof MIDP !== 'undefined' && MIDP.deviceContext ? MIDP.deviceContext.canvas : null
    ].filter(Boolean);

    targets.forEach(function (cv) {
      if (cv.__adaptiveListenerAttached) return;
      cv.__adaptiveListenerAttached = true;
      cv.addEventListener('canvasresize', function () {
        emitGameScreen('canvasresize');
      });
    });

    if (typeof ScreenSetup !== 'undefined' && typeof ScreenSetup.onChange === 'function' && !ScreenSetup.__bridgeSubscribed) {
      ScreenSetup.__bridgeSubscribed = true;
      ScreenSetup.onChange(function () {
        emitGameScreen('screen-setup');
      });
    }
  }

  setInterval(attachCanvasResizeObserver, 300);

})();
