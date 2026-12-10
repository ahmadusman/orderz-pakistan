import React from 'react';
import { UserRound } from 'lucide-react';

// The customer's profile entry in the web menu header — one button, three
// header styles (overlay hero, minimal bar, split card) use the same control.
export default function ProfileHeaderButton({ onClick, tone = 'light', className = '' }) {
  const style = tone === 'light'
    ? 'w-9 h-9 bg-white rounded-full flex items-center justify-center shadow hover:bg-gray-50'
    : 'w-9 h-9 bg-white rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50';
  return (
    <button type="button" onClick={onClick} aria-label="My profile" className={`${style} ${className}`}>
      <UserRound className="w-4 h-4 text-gray-600" />
    </button>
  );
}