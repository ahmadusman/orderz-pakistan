import { useState, useEffect } from 'react';

export default function CountdownTimer({ targetDate, variant = 'banner' }) {
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const target = new Date(targetDate);
    const tick = () => {
      const now = new Date();
      const diff = target - now;
      if (diff <= 0) return;
      setCountdown({
        days: Math.floor(diff / 86400000),
        hours: Math.floor((diff % 86400000) / 3600000),
        minutes: Math.floor((diff % 3600000) / 60000),
        seconds: Math.floor((diff % 60000) / 1000),
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetDate]);

  const items = variant === 'banner'
    ? [
        { v: countdown.days, l: 'Days' },
        { v: countdown.hours, l: 'Hrs' },
        { v: countdown.minutes, l: 'Min' },
        { v: countdown.seconds, l: 'Sec' },
      ]
    : [
        { v: countdown.days, l: 'Days' },
        { v: countdown.hours, l: 'Hours' },
        { v: countdown.minutes, l: 'Mins' },
        { v: countdown.seconds, l: 'Secs' },
      ];

  if (variant === 'banner') {
    return (
      <div className="flex gap-2 text-center">
        {items.map(({ v, l }) => (
          <div key={l} className="bg-black/30 rounded-lg px-2 py-1 min-w-[44px]">
            <div className="text-lg font-bold leading-none tabular-nums">{String(v).padStart(2, '0')}</div>
            <div className="text-xs opacity-80">{l}</div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-3">
      {items.map(({ v, l }) => (
        <div key={l} className="flex flex-col items-center">
          <div className="bg-gradient-to-b from-red-600 to-red-800 rounded-2xl w-16 h-16 md:w-20 md:h-20 flex items-center justify-center shadow-lg shadow-red-900/50 mb-2">
            <span className="text-2xl md:text-3xl font-extrabold text-white tabular-nums">{String(v).padStart(2, '0')}</span>
          </div>
          <span className="text-red-300 text-xs font-semibold uppercase tracking-wide">{l}</span>
        </div>
      ))}
    </div>
  );
}