import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  supabase,
  isSupabaseConfigured,
  signUpOrUpgradeEmail,
  signInWithEmail,
  sendMagicLink,
  signOutCloud,
} from '../../lib/supabase.js';
import {
  listUserCloudSaves,
  deleteCloudSave,
  fetchUserCloudJars,
} from '../../storage/CloudSyncService.js';

export default function Account() {
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'magic'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const [cloudSaves, setCloudSaves] = useState([]);
  const [cloudJars, setCloudJars] = useState([]);

  async function refreshCloudData() {
    const [saves, jars] = await Promise.all([
      listUserCloudSaves(),
      fetchUserCloudJars(),
    ]);
    setCloudSaves(saves);
    setCloudJars(jars);
  }

  useEffect(() => {
    if (!supabase) return undefined;

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user || null);
      if (session?.user) void refreshCloudData();
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
      if (session?.user) {
        void refreshCloudData();
      } else {
        setCloudSaves([]);
        setCloudJars([]);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setLoading(true);

    try {
      if (mode === 'magic') {
        await sendMagicLink(email.trim());
        setStatusMsg('Magic login link sent! Check your email inbox.');
      } else if (mode === 'signup') {
        await signUpOrUpgradeEmail(email.trim(), password, username.trim());
        setStatusMsg('Account ready! Your cloud saves are now linked to your email.');
      } else {
        await signInWithEmail(email.trim(), password);
        setStatusMsg('Signed in! Cloud saves synced.');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteSave(saveId) {
    const ok = await deleteCloudSave(saveId);
    if (ok) {
      setCloudSaves((prev) => prev.filter((s) => s.id !== saveId));
    }
  }

  const cardStyle = {
    background: '#09090b',
    color: '#f8fafc',
    border: '1px solid #27272a',
    borderRadius: '16px',
    padding: '22px',
    display: 'grid',
    gap: '16px',
  };

  const inputStyle = {
    width: '100%',
    background: '#141416',
    color: '#f8fafc',
    border: '1px solid #3f3f46',
    borderRadius: '10px',
    padding: '10px 12px',
    fontSize: '14px',
  };

  const primaryBtn = {
    background: '#f8fafc',
    color: '#09090b',
    border: 'none',
    borderRadius: '999px',
    padding: '10px 18px',
    fontSize: '13px',
    fontWeight: 700,
    cursor: 'pointer',
  };

  const pillBtn = (active) => ({
    background: active ? '#f8fafc' : '#141416',
    color: active ? '#09090b' : '#a1a1aa',
    border: '1px solid #3f3f46',
    borderRadius: '999px',
    padding: '6px 14px',
    fontSize: '12px',
    fontWeight: 700,
    cursor: 'pointer',
  });

  if (!isSupabaseConfigured) {
    return (
      <div style={cardStyle}>
        <h1 className="page-title">Cloud & Account</h1>
        <p style={{ color: '#a1a1aa' }}>
          Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in{' '}
          <code>.env.local</code> to enable cross-device login and RMS cloud saves.
        </p>
      </div>
    );
  }

  const isGuest = Boolean(user?.is_anonymous);
  const isSignedInAccount = Boolean(user && !user.is_anonymous);

  return (
    <div style={{ display: 'grid', gap: '24px', maxWidth: '780px', margin: '0 auto' }}>
      {/* Account Status / Login Card */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span
              style={{
                display: 'inline-block',
                fontSize: '11px',
                fontWeight: 700,
                padding: '3px 9px',
                borderRadius: '999px',
                background: '#f8fafc',
                color: '#09090b',
                marginBottom: '8px',
              }}
            >
              {isSignedInAccount ? 'CLOUD ACCOUNT ACTIVE' : isGuest ? 'GUEST CLOUD SESSION' : 'SIGNED OUT'}
            </span>
            <h1 className="page-title" style={{ color: '#f8fafc' }}>
              {isSignedInAccount ? user.email : 'Cloud Save & Account'}
            </h1>
            <p style={{ color: '#a1a1aa', fontSize: '13px', marginTop: '4px' }}>
              {isSignedInAccount
                ? 'Your RMS save states and personal JAR backups sync automatically across devices.'
                : isGuest
                  ? 'You are currently playing on a temporary guest session. Create an account below to keep your saves permanently.'
                  : 'Sign in or create a free account to sync your J2ME save data across devices.'}
            </p>
          </div>

          {user && (
            <button type="button" onClick={() => signOutCloud()} style={pillBtn(false)}>
              Sign Out
            </button>
          )}
        </div>

        {!isSignedInAccount && (
          <>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" style={pillBtn(mode === 'signin')} onClick={() => setMode('signin')}>
                Sign In
              </button>
              <button type="button" style={pillBtn(mode === 'signup')} onClick={() => setMode('signup')}>
                {isGuest ? 'Upgrade Guest Account' : 'Create Account'}
              </button>
              <button type="button" style={pillBtn(mode === 'magic')} onClick={() => setMode('magic')}>
                Magic Link
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '12px' }}>
              {mode === 'signup' && (
                <input
                  type="text"
                  placeholder="Player Tag / Username (optional)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  style={inputStyle}
                />
              )}

              <input
                type="email"
                required
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={inputStyle}
              />

              {mode !== 'magic' && (
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password (min 6 characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={inputStyle}
                />
              )}

              {errorMsg && <p style={{ color: '#f87171', fontSize: '13px' }}>{errorMsg}</p>}
              {statusMsg && <p style={{ color: '#4ade80', fontSize: '13px' }}>{statusMsg}</p>}

              <div>
                <button type="submit" disabled={loading} style={primaryBtn}>
                  {loading
                    ? 'Please wait...'
                    : mode === 'magic'
                      ? 'Send Magic Login Link'
                      : mode === 'signup'
                        ? 'Save & Create Account'
                        : 'Sign In to Cloud'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Cloud RMS Save States */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Cloud RMS Save States ({cloudSaves.length})</h2>
          <button type="button" onClick={refreshCloudData} style={pillBtn(false)}>
            Refresh
          </button>
        </div>

        {cloudSaves.length === 0 ? (
          <p style={{ color: '#a1a1aa', fontSize: '13px' }}>
            No cloud save snapshots yet. Launch any game and press Pause (||) or Exit to upload your RMS save automatically.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '10px' }}>
            {cloudSaves.map((save) => (
              <div
                key={save.id}
                style={{
                  background: '#141416',
                  border: '1px solid #27272a',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div>
                  <strong style={{ display: 'block', fontSize: '14px' }}>{save.game_title || save.game_id}</strong>
                  <span style={{ fontSize: '12px', color: '#a1a1aa' }}>
                    Last synced: {new Date(save.updated_at).toLocaleString()}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <Link to={`/player/${save.game_id}`} style={primaryBtn}>
                    Resume
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDeleteSave(save.id)}
                    style={{ ...pillBtn(false), color: '#f87171', borderColor: '#3f3f46' }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Personal Cloud JAR Backups */}
      {cloudJars.length > 0 && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: '16px', fontWeight: 700 }}>My Cloud JAR Backups ({cloudJars.length})</h2>
          <div style={{ display: 'grid', gap: '10px' }}>
            {cloudJars.map((jar) => (
              <div
                key={jar.id}
                style={{
                  background: '#141416',
                  border: '1px solid #27272a',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <strong style={{ display: 'block', fontSize: '14px' }}>{jar.title}</strong>
                  <span style={{ fontSize: '12px', color: '#a1a1aa' }}>
                    {jar.publisher} · {Math.max(1, Math.round(jar.sizeBytes / 1024))} KB
                  </span>
                </div>
                <Link to={`/player/${jar.id}`} style={primaryBtn}>
                  Play
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
