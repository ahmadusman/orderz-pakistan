import React from 'react';
import { MapPin } from 'lucide-react';

// Compact "Switch location" control for the app menu. Only rendered for stores
// that link sibling branches (branch_links), so single-location vendors see
// nothing new. Sits bottom-right above the menu's bottom bars; tapping it
// clears this session's choice and brings the branch picker back.
export default function BranchSwitchButton({ design, onClick }) {
  const brand = design?.primary_color || '#111827';
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed bottom-24 right-3 z-40 flex items-center gap-1.5 rounded-full bg-white pl-2.5 pr-3 py-1.5 text-xs font-semibold shadow-lg border"
      style={{ borderColor: `${brand}33`, color: brand }}
      aria-label="Switch location"
    >
      <MapPin className="w-3.5 h-3.5" />
      Switch location
    </button>
  );
}