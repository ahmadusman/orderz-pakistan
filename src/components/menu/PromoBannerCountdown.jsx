import React, { useState, useEffect } from 'react';

export default function PromoBannerCountdown({ endTime, textColor = '#FFFFFF' }) {
  const [timeLeft, setTimeLeft] = useState(null);

  useEffect(() => {
    const calc = () => {
      const diff = new Date(endTime) - new Date();
      if (diff <= 0) return setTimeLeft(null);
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setTimeLeft({ h, m, s });
    };
    calc();
    const id = setInterval(calc, 1000);
    return () => clearInterval(id);
  }, [endTime]);

  if (!timeLeft) return null;

  const box = { backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: '6px', padding: '4px 8px', textAlign: 'center', minWidth: '36px' };

  return (
    <div style={{ marginTop: '8px' }}>
      <p style={{ color: textColor, fontSize: '11px', opacity: 0.85, marginBottom: '4px' }}>⏰ Ends in</p>
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        <div style={box}><p style={{ color: textColor, fontSize: '18px', fontWeight: 'bold', lineHeight: 1 }}>{String(timeLeft.h).padStart(2,'0')}</p><p style={{ color: textColor, fontSize: '9px', opacity: 0.7 }}>HRS</p></div>
        <span style={{ color: textColor, fontWeight: 'bold', fontSize: '18px' }}>:</span>
        <div style={box}><p style={{ color: textColor, fontSize: '18px', fontWeight: 'bold', lineHeight: 1 }}>{String(timeLeft.m).padStart(2,'0')}</p><p style={{ color: textColor, fontSize: '9px', opacity: 0.7 }}>MIN</p></div>
        <span style={{ color: textColor, fontWeight: 'bold', fontSize: '18px' }}>:</span>
        <div style={box}><p style={{ color: textColor, fontSize: '18px', fontWeight: 'bold', lineHeight: 1 }}>{String(timeLeft.s).padStart(2,'0')}</p><p style={{ color: textColor, fontSize: '9px', opacity: 0.7 }}>SEC</p></div>
      </div>
    </div>
  );
}