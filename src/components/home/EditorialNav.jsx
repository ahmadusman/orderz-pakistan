import React from 'react';
import { Link } from 'react-router-dom';
import { Menu as MenuIcon, X } from 'lucide-react';

const LOGO = 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png';

export default function EditorialNav({ user, open, onToggle, onDashboard, onSignIn, onGetStarted }) {
  return (
    <nav aria-label="Main navigation" className="ed-nav">
      <Link to="/"><img src={LOGO} alt="OrderFlow logo — restaurant ordering platform" /></Link>
      <div className={`links ${open ? 'open' : ''}`}>
        <Link to="/Features">Features</Link>
        <Link to="/gloriafood-alternative">Switch from GloriaFood <span className="dot" /></Link>
        <Link to="/About">About</Link>
        <Link to="/Pricing">Pricing</Link>
        <Link to="/lifetime-subscription">Lifetime</Link>
        <Link to="/FAQ">FAQ</Link>
        {user ? (
          <button type="button" className="btn pri" onClick={onDashboard}>Dashboard</button>
        ) : (
          <>
            <button type="button" className="lnk" onClick={onSignIn}>Sign In</button>
            <button type="button" className="btn pri" onClick={onGetStarted}>Get Started</button>
          </>
        )}
      </div>
      <button type="button" className="ed-burger" onClick={onToggle} aria-label="Toggle menu">
        {open ? <X className="w-6 h-6" /> : <MenuIcon className="w-6 h-6" />}
      </button>
    </nav>
  );
}