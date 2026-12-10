import React from 'react';
import { Star } from 'lucide-react';

// Star display + input. Colour is amber for filled, neutral grey for empty —
// never green/red here. Rating severity colour lives only on alert surfaces.
export function Stars({ value = 0, size = 16, className = '' }) {
  return (
    <span className={`inline-flex items-center ${className}`} aria-label={`${Math.round(value)} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} style={{ width: size, height: size }} className={n <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'fill-gray-200 text-gray-200'} />
      ))}
    </span>
  );
}

export function StarInput({ value = 0, onChange, size = 30 }) {
  const [hover, setHover] = React.useState(0);
  return (
    <div className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} className="p-0.5" aria-label={`${n} stars`}>
          <Star style={{ width: size, height: size }} className={n <= (hover || value) ? 'fill-amber-400 text-amber-400' : 'fill-gray-200 text-gray-200'} />
        </button>
      ))}
    </div>
  );
}