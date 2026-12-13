import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import './EnjoymentPrompt.css';

const PLAYED_KEY = 'j2me_played_games_v1';
const ANSWERED_KEY = 'j2me_enjoyment_answered_v1';
const FEEDBACK_KEY = 'j2me_enjoyment_feedback_v1';
const TRIGGER_COUNT = 3;

const NO_REASONS = [
  'Controls / Keypad',
  'Game Lag / Speed',
  'Missing My Favorite Game',
  'Screen / Audio Issue',
];

export default function EnjoymentPrompt() {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('ask'); // 'ask' | 'yes' | 'no' | 'thanks'
  const [selectedReason, setSelectedReason] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    const match = /^\/player\/([^/]+)/.exec(location.pathname);
    if (!match) return;

    const gameId = decodeURIComponent(match[1]);
    try {
      if (localStorage.getItem(ANSWERED_KEY) === '1') return;

      const raw = localStorage.getItem(PLAYED_KEY);
      const list = Array.isArray(JSON.parse(raw || '[]')) ? JSON.parse(raw || '[]') : [];
      if (!list.includes(gameId)) {
        list.push(gameId);
        localStorage.setItem(PLAYED_KEY, JSON.stringify(list));
      }

      if (list.length >= TRIGGER_COUNT) {
        const timer = setTimeout(() => {
          setStep('ask');
          setOpen(true);
        }, 1800);
        return () => clearTimeout(timer);
      }
    } catch {}
    return undefined;
  }, [location.pathname]);

  if (!open) return null;

  function markDone() {
    try {
      localStorage.setItem(ANSWERED_KEY, '1');
    } catch {}
    setOpen(false);
  }

  function handleSupport() {
    markDone();
    navigate('/support');
  }

  function handleSubmitNo(e) {
    e.preventDefault();
    try {
      localStorage.setItem(
        FEEDBACK_KEY,
        JSON.stringify({
          reason: selectedReason || 'Other',
          note: note.trim(),
          submittedAt: new Date().toISOString(),
        })
      );
    } catch {}
    setStep('thanks');
    setTimeout(() => markDone(), 1400);
  }

  return (
    <div className="enjoy-backdrop" role="dialog" aria-modal="true">
      <div className="enjoy-card">
        <span className="enjoy-badge">J2ME VAULT CHECK-IN</span>

        {step === 'ask' && (
          <>
            <h3>Are you enjoying the games?</h3>
            <p>You’ve jumped into a few classics already—quick feedback helps keep the vault sharp.</p>
            <div className="enjoy-row">
              <button
                type="button"
                className="enjoy-btn-primary"
                onClick={() => setStep('yes')}
              >
                Yes, loving it
              </button>
              <button
                type="button"
                className="enjoy-btn-secondary"
                onClick={() => setStep('no')}
              >
                No
              </button>
            </div>
          </>
        )}

        {step === 'yes' && (
          <>
            <h3>Glad you’re having fun!</h3>
            <p>Would you like to support the creator by buying him a malt?</p>
            <div className="enjoy-row">
              <button
                type="button"
                className="enjoy-btn-primary"
                onClick={handleSupport}
              >
                Buy Him a Malt →
              </button>
              <button
                type="button"
                className="enjoy-btn-secondary"
                onClick={markDone}
              >
                Maybe Later
              </button>
            </div>
          </>
        )}

        {step === 'no' && (
          <form onSubmit={handleSubmitNo} style={{ display: 'grid', gap: '12px' }}>
            <h3>Tell us why</h3>
            <p>What should we improve on the emulator or game vault?</p>
            <div className="enjoy-chips">
              {NO_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  className={`enjoy-chip ${selectedReason === reason ? 'is-selected' : ''}`}
                  onClick={() => setSelectedReason(reason)}
                >
                  {reason}
                </button>
              ))}
            </div>
            <textarea
              className="enjoy-textarea"
              placeholder="Optional: tell us what happened or which game you want..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="enjoy-row">
              <button type="submit" className="enjoy-btn-primary">
                Send Feedback
              </button>
              <button
                type="button"
                className="enjoy-btn-secondary"
                onClick={markDone}
              >
                Close
              </button>
            </div>
          </form>
        )}

        {step === 'thanks' && (
          <>
            <h3>Feedback received</h3>
            <p>Appreciate you—we’ll use this to make the vault better.</p>
          </>
        )}
      </div>
    </div>
  );
}
