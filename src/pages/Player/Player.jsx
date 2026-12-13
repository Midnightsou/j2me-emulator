import { fetchCloudCatalogue } from '../../storage/CloudSyncService.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { CATALOGUE_GAMES } from '../../catalogue/games.js';
import { GameStorage } from '../../storage/GameStorage.js';
import { InputManager } from '../../emulator/InputManager.js';
import { resolveControlProfile } from '../../emulator/ControlProfiles.js';
import { installJarForStandalone } from '../../emulator/StandaloneJarStorage.js';
import { detectInitialDisplayConfig } from '../../emulator/DisplayManager.js';
import { useGamepad } from '../../emulator/useGamepad.js';
import { pullGameSaveFromCloud, pushGameSaveToCloud } from '../../storage/CloudSyncService.js';
import { isSupabaseConfigured } from '../../lib/supabase.js';

import PhoneShell from '../../components/Phone/PhoneShell.jsx';

export default function Player({ localGames = [], settings, onRefreshGames }) {

  const [cloudGames, setCloudGames] = React.useState([]);

  React.useEffect(() => {
    let active = true;
    fetchCloudCatalogue().then((rows) => {
      if (active && Array.isArray(rows)) setCloudGames(rows);
    });
    return () => { active = false; };
  }, []);

  const { id } = useParams();
  const navigate = useNavigate();

  const game = useMemo(
    () =>
      localGames.find((entry) => entry.id === id) ||
      CATALOGUE_GAMES.find((entry) => entry.id === id) ||
      null,
    [id, localGames]
  );

  const gameId = game?.id;
  const profile = useMemo(() => resolveControlProfile(game), [game]);

  const [iframeSrc, setIframeSrc] = useState('');
  const [runtimeStatus, setRuntimeStatus] = useState('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [lastInput, setLastInput] = useState(null);
  const [telemetry, setTelemetry] = useState(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [showKeypadDrawer, setShowKeypadDrawer] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState('');
  const [screenSize, setScreenSize] = useState(null);
  const [displayConfig, setDisplayConfig] = useState(() =>
    detectInitialDisplayConfig({ game })
  );

  const iframeRef = useRef(null);
  const inputRef = useRef(null);
  const refreshGamesRef = useRef(onRefreshGames);

  useEffect(() => {
    refreshGamesRef.current = onRefreshGames;
  }, [onRefreshGames]);

  const syncCloudNow = useCallback(async () => {
    if (!game || !isSupabaseConfigured) return;
    setCloudSyncStatus('Syncing RMS save...');
    const res = await pushGameSaveToCloud(game);
    if (res.ok) {
      setCloudSyncStatus('Cloud save synced');
    } else if (res.reason === 'empty-rms') {
      setCloudSyncStatus('No save data yet');
    } else {
      setCloudSyncStatus('Offline (saved locally)');
    }
  }, [game]);

  const toggleKeypadDrawer = useCallback(() => {
    setShowKeypadDrawer((prev) => !prev);
  }, []);

  const togglePause = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      const iframeWindow = iframeRef.current?.contentWindow;
      if (iframeWindow) {
        iframeWindow.postMessage(
          { source: 'j2me-player', type: next ? 'vm-pause' : 'vm-resume' },
          window.location.origin
        );
      }
      if (next) {
        void syncCloudNow();
      }
      return next;
    });
  }, [syncCloudNow]);

  const handleExit = useCallback(async () => {
    inputRef.current?.releaseAll();
    await syncCloudNow();
    navigate(-1);
  }, [navigate, syncCloudNow]);

  const { connectedPad } = useGamepad({
    inputRef,
    onToggleKeypad: toggleKeypadDrawer,
    onTogglePause: togglePause,
    enabled: Boolean(gameId),
  });

  // Load JAR (IndexedDB -> silent cloud/bundled fetch) & restore cloud RMS save before boot
  useEffect(() => {
    let cancelled = false;

    setIframeSrc('');
    setErrorMessage('');
    setLastInput(null);
    setScreenSize(null);
    setTelemetry(null);
    setCloudSyncStatus('');
    setDisplayConfig(detectInitialDisplayConfig({ game }));

    if (!game) {
      setRuntimeStatus('error');
      setErrorMessage('This game could not be found in your library.');
      return undefined;
    }

    if (!game.isLocal && !game.jarUrl) {
      setRuntimeStatus('error');
      setErrorMessage('This game has no cloud or bundled JAR yet. Import a local JAR in My Games.');
      return undefined;
    }

    setRuntimeStatus('loading');

    async function prepareGame() {
      try {
        let jarBuffer = null;

        // 1. Check IndexedDB binary cache first
        const existingBinary = await GameStorage.getBinary(game.id).catch(() => null);
        if (existingBinary?.jarBuffer) {
          jarBuffer = existingBinary.jarBuffer;
        } else if (game.jarUrl) {
          // 2. Silently fetch from Supabase Storage / bundled /games/ & cache offline
          const response = await fetch(game.jarUrl);
          if (!response.ok) {
            throw new Error(`Unable to fetch game package (${response.status}).`);
          }
          jarBuffer = await response.arrayBuffer();

          if (typeof GameStorage.saveGame === 'function') {
            await GameStorage.saveGame({ ...game, isLocal: true }, jarBuffer).catch(() => {});
          }
        }

        if (!jarBuffer) {
          throw new Error('The JAR binary is missing. Import the game again.');
        }

        // 3. Pull cloud RMS save into IndexedDB before starting VM
        if (isSupabaseConfigured) {
          const restored = await pullGameSaveFromCloud(game.id).catch(() => false);
          if (!cancelled && restored) {
            setCloudSyncStatus('Cloud save restored');
          }
        }

        const installed = await installJarForStandalone(game, jarBuffer);
        if (cancelled) return;

        if (installed.initialDisplay) {
          setDisplayConfig(installed.initialDisplay);
        }
        setIframeSrc(installed.url);

        try {
          await GameStorage.markPlayed(game.id);
          await refreshGamesRef.current?.();
        } catch {}
      } catch (error) {
        if (cancelled) return;
        setRuntimeStatus('error');
        setErrorMessage(
          error instanceof Error ? error.message : 'Unable to prepare this JAR for the emulator.'
        );
      }
    }

    void prepareGame();
    return () => {
      cancelled = true;
    };
  }, [gameId, game?.isLocal, game?.jarUrl]);

  // Listen to standalone VM telemetry & status
  useEffect(() => {
    function handleMessage(event) {
      if (event.origin !== window.location.origin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;

      const message = event.data;
      if (message?.source !== 'j2me-standalone') return;

      if (message.telemetry) {
        setTelemetry({ ...message.telemetry });
      }

      if (message.type === 'game-screen' || message.type === 'vm-ready' || message.type === 'vm-display-resized') {
        if (message.width && message.height) {
          setDisplayConfig(
            detectInitialDisplayConfig({
              game,
              manifest: message.manifest || {},
              runtimeDisplay: {
                width: message.width,
                height: message.height,
                reason: message.reason || message.type,
                confidence: message.confidence || 'high',
              },
            })
          );
          setScreenSize({ width: Number(message.width), height: Number(message.height) });
        }
        if (message.type === 'vm-ready') {
          setRuntimeStatus('running');
          setErrorMessage('');
        }
      }

      if (message.type === 'runtime-error') {
        setRuntimeStatus('error');
        setErrorMessage(message.message || 'The standalone emulator encountered an error.');
      }
    }

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [game]);

  // Wire InputManager to iframe
  useEffect(() => {
    if (!gameId) return undefined;

    const inputManager = new InputManager(profile, (phase, controlName, keyCode) => {
      if (phase === 'down') {
        setLastInput({ controlName, keyCode });
      }
      const iframeWindow = iframeRef.current?.contentWindow;
      if (!iframeWindow) return;

      iframeWindow.postMessage(
        {
          source: 'j2me-player',
          type: phase === 'down' ? 'key-down' : 'key-up',
          keyCode,
        },
        window.location.origin
      );
    });

    inputRef.current = inputManager;
    return () => {
      inputManager.releaseAll();
      if (inputRef.current === inputManager) inputRef.current = null;
    };
  }, [gameId, profile]);

  // Desktop keyboard controls
  useEffect(() => {
    const keyMap = {
      ArrowUp: 'UP',
      ArrowDown: 'DOWN',
      ArrowLeft: 'LEFT',
      ArrowRight: 'RIGHT',
      Enter: 'ACTION_PRIMARY',
      Space: 'ACTION_PRIMARY',
      KeyZ: 'ACTION_PRIMARY',
      KeyX: 'ACTION_SECONDARY',
      KeyA: 'ACTION_TERTIARY',
      KeyS: 'ACTION_QUATERNARY',
      KeyQ: 'SOFT_LEFT',
      KeyE: 'SOFT_RIGHT',
      Digit0: 'KEY_0',
      Numpad0: 'KEY_0',
      KeyC: 'KEY_0',
      Minus: 'KEY_STAR',
      NumpadMultiply: 'KEY_STAR',
      Equal: 'KEY_POUND',
      NumpadDivide: 'KEY_POUND',
      Digit1: 'KEY_1',
      Digit2: 'KEY_2',
      Digit3: 'KEY_3',
      Digit4: 'KEY_4',
      Digit5: 'KEY_5',
      Digit6: 'KEY_6',
      Digit7: 'KEY_7',
      Digit8: 'KEY_8',
      Digit9: 'KEY_9',
    };

    function handleKeyDown(event) {
      if (event.key === '*') {
        event.preventDefault();
        inputRef.current?.press('KEY_STAR');
        return;
      }
      if (event.key === '#') {
        event.preventDefault();
        inputRef.current?.press('KEY_POUND');
        return;
      }
      const control = keyMap[event.code];
      if (!control) return;
      event.preventDefault();
      inputRef.current?.press(control);
    }

    function handleKeyUp(event) {
      if (event.key === '*') {
        event.preventDefault();
        inputRef.current?.release('KEY_STAR');
        return;
      }
      if (event.key === '#') {
        event.preventDefault();
        inputRef.current?.release('KEY_POUND');
        return;
      }
      const control = keyMap[event.code];
      if (!control) return;
      event.preventDefault();
      inputRef.current?.release(control);
    }

    function releaseAll() {
      inputRef.current?.releaseAll();
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', releaseAll);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', releaseAll);
    };
  }, []);

  const displayedResolution = screenSize
    ? `${screenSize.width}×${screenSize.height}`
    : game?.resolution || '240×320';

  return (
    <div
      className="player-workspace"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 350px), 1fr))',
        gap: '28px',
        alignItems: 'start',
      }}
    >
      <PhoneShell
        game={game}
        displayConfig={displayConfig}
        runtimeStatus={runtimeStatus}
        errorMessage={errorMessage}
        lastInput={lastInput}
        settings={settings}
        iframeRef={iframeRef}
        iframeSrc={iframeSrc}
        screenSize={screenSize}
        connectedPad={connectedPad}
        isPaused={isPaused}
        showKeypadDrawer={showKeypadDrawer}
        onTogglePause={togglePause}
        onToggleKeypadDrawer={toggleKeypadDrawer}
        onPress={(control) => inputRef.current?.press(control)}
        onRelease={(control) => inputRef.current?.release(control)}
        onExit={handleExit}
      />

      <div
        style={{
          background: '#09090b',
          color: '#f8fafc',
          border: '1px solid #27272a',
          borderRadius: '16px',
          padding: '22px',
          display: 'grid',
          gap: '16px',
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-block',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.06em',
              padding: '3px 9px',
              borderRadius: '999px',
              background: '#f8fafc',
              color: '#09090b',
              marginBottom: '10px',
            }}
          >
            CLASSIC J2ME · {connectedPad ? 'GAMEPAD ACTIVE' : 'TOUCH / KEYBOARD'}
          </span>

          <h1 className="page-title" style={{ color: '#f8fafc' }}>
            {game ? game.title : 'Virtual Phone Ready'}
          </h1>

          <p className="page-subtitle" style={{ color: '#a1a1aa' }}>
            {game
              ? `${game.publisher || game.vendor || 'Gameloft SA'} · ${displayedResolution}`
              : 'Select a game from Explore to launch immediately.'}
          </p>
        </div>

        {/* Cloud Save Sync Bar */}
        {game && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '10px',
              background: '#141416',
              border: '1px solid #27272a',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '12px' }}>
              <strong style={{ display: 'block', color: '#f8fafc' }}>Supabase Cloud Save (RMS)</strong>
              <span style={{ color: '#a1a1aa' }}>
                {cloudSyncStatus || (isSupabaseConfigured ? 'Auto-syncs on Pause & Exit' : 'Add Supabase keys in .env.local')}
              </span>
            </div>
            <button
              type="button"
              onClick={syncCloudNow}
              disabled={!isSupabaseConfigured}
              style={{
                background: '#f8fafc',
                color: '#09090b',
                border: 'none',
                borderRadius: '999px',
                padding: '6px 12px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: isSupabaseConfigured ? 'pointer' : 'not-allowed',
                opacity: isSupabaseConfigured ? 1 : 0.5,
                whiteSpace: 'nowrap',
              }}
            >
              Sync Now
            </button>
          </div>
        )}

        {runtimeStatus === 'error' && errorMessage && (
          <p role="alert" style={{ color: '#f87171' }}>
            {errorMessage}
          </p>
        )}

        <div
          style={{
            padding: '14px',
            borderRadius: '10px',
            background: '#141416',
            border: '1px solid #27272a',
            fontSize: '13px',
            color: '#d4d4d8',
            display: 'grid',
            gap: '6px',
          }}
        >
          <strong style={{ color: '#f8fafc' }}>Controller Mapping</strong>
          <span>Joypad Ball: 8-Way Movement + Diagonals (1, 3, 7, 9)</span>
          <span>✕ (Cross): 5 / Primary · ○ (Circle): 0 (Zero)</span>
          <span>□ (Square): * (Star) · △ (Triangle): # (Hash)</span>
          <span>L / R: Softkeys · ||: In-Game Pause · 123: T9 Keypad</span>
        </div>

        <div
          style={{
            padding: '12px 14px',
            borderRadius: '10px',
            background: '#141416',
            border: '1px solid #27272a',
            display: 'grid',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '13px' }}>Runtime Diagnostics</strong>
            <button
              type="button"
              onClick={() => setShowDiagnostics((v) => !v)}
              style={{
                background: '#09090b',
                color: '#f8fafc',
                border: '1px solid #52525b',
                borderRadius: '999px',
                padding: '4px 10px',
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              {showDiagnostics ? 'Hide Logs' : 'Show Logs'}
            </button>
          </div>

          {showDiagnostics && (
            <div
              style={{
                maxHeight: '180px',
                overflowY: 'auto',
                fontFamily: 'monospace',
                fontSize: '11px',
                background: '#000',
                color: '#e4e4e7',
                padding: '10px',
                borderRadius: '6px',
              }}
            >
              {(telemetry?.startupLogs || []).length === 0 ? (
                <span style={{ opacity: 0.65 }}>Waiting for VM startup telemetry...</span>
              ) : (
                telemetry.startupLogs.map((log, i) => (
                  <div key={i}>
                    <span style={{ opacity: 0.6 }}>[{log.category.toUpperCase()}]</span>{' '}
                    <span>{log.message}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {!game?.isLocal && !game?.jarUrl && (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to="/explore" className="btn btn-primary">
              Browse Cloud Catalogue
            </Link>
            <Link to="/my-games" className="btn btn-secondary">
              Import Custom .JAR
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
