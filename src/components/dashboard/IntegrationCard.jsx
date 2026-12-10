import React from 'react';

// One compact integration square on the vendor dashboard: icon, name and live
// connection state. Small enough that four sit on a single row. Presentational
// only — the status comes from IntegrationsConnectCards.
export default function IntegrationCard({ icon: Icon, title, connected, statusLabel, onOpen }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      title={title}
      className="vd-card flex aspect-square flex-col items-center justify-center gap-2 p-2 text-center transition hover:border-vd-accent"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-vd-control bg-vd-muted">
        <Icon className="h-4 w-4 text-vd-body" />
      </span>
      <span className="block w-full truncate text-[12px] font-medium leading-tight text-vd-text">{title}</span>
      <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${connected ? 'text-vd-accent' : 'text-vd-meta'}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-vd-accent' : 'bg-vd-meta'}`} />
        {statusLabel || (connected ? 'Connected' : 'Not connected')}
      </span>
    </button>
  );
}