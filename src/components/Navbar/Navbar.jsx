import React from 'react';
import { NavLink } from 'react-router-dom';
import './Navbar.css';

export default function Navbar() {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <NavLink to="/" className="app-brand">
          J2ME PLAYER
        </NavLink>

        <nav className="app-nav" aria-label="Main Navigation">
          <NavLink to="/" end className={({ isActive }) => `app-nav-link ${isActive ? 'is-active' : ''}`}>
            Home
          </NavLink>
          <NavLink to="/explore" className={({ isActive }) => `app-nav-link ${isActive ? 'is-active' : ''}`}>
            Explore
          </NavLink>
          <NavLink to="/my-games" className={({ isActive }) => `app-nav-link ${isActive ? 'is-active' : ''}`}>
            My Games
          </NavLink>
          <NavLink to="/account" style={{ whiteSpace: "nowrap" }}>Cloud</NavLink>
          <NavLink to="/settings" className={({ isActive }) => `app-nav-link ${isActive ? 'is-active' : ''}`}>
            Settings
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
