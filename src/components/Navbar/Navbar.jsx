import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import './Navbar.css';

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/explore', label: 'Explore' },
  { to: '/favorites', label: 'Favourited Games' },
  { to: '/account', label: 'Cloud Saves & Login' },
  { to: '/settings', label: 'Settings' },
  { to: '/support', label: 'Buy Me a Malt (Optional)' },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <header className="mono-header">
      <div className="mono-header-bar">
        <NavLink to="/" className="mono-brand">
          J2ME PLAYER
        </NavLink>

        <button
          type="button"
          className="mono-hamburger-btn"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span className={`mono-burger-bars ${menuOpen ? 'is-open' : ''}`}>
            <i />
            <i />
            <i />
          </span>
        </button>
      </div>

      {menuOpen && (
        <>
          <div className="mono-drawer-backdrop" onClick={() => setMenuOpen(false)} />
          <nav className="mono-drawer" aria-label="Primary Navigation">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `mono-drawer-link ${isActive ? 'is-active' : ''} ${
                    item.to === '/support' ? 'mono-drawer-link--support' : ''
                  }`
                }
              >
                <span>{item.label}</span>
                <span aria-hidden="true">→</span>
              </NavLink>
            ))}
          </nav>
        </>
      )}
    </header>
  );
}
