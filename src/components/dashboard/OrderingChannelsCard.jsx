import React from 'react';

// "Ordering channels" card (operate band, right column): h2 plus one row per
// channel. The rows themselves are WhatsAppOrderingToggle and the KioskSettings
// enable row — same logic, restyled presentation.
export default function OrderingChannelsCard({ children }) {
  return (
    <div className="vd-card flex flex-col gap-3.5 px-5 py-[18px]">
      <h2 className="vd-h2">Ordering channels</h2>
      {children}
    </div>
  );
}