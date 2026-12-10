import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, XCircle, MinusCircle, AlertTriangle, ArrowRight, RefreshCw } from 'lucide-react';

const POS_TYPES = [
  { key: 'square_pos',        label: 'Square',   path: '/SquarePOSIntegration',   color: '#1A1A2E', logo: '⬛', category: 'POS' },
];

function StatusIcon({ status }) {
  if (status === 'connected') return <CheckCircle className="w-5 h-5 text-vd-accent" />;
  if (status === 'error')     return <XCircle className="w-5 h-5 text-vd-dangerChipText" />;
  if (status === 'pending')   return <RefreshCw className="w-5 h-5 text-vd-warnChipText animate-spin" />;
  return <MinusCircle className="w-5 h-5 text-vd-border" />;
}

function StatusBadge({ status }) {
  const map = {
    connected:     'bg-vd-accentSoft text-vd-accentText',
    error:         'bg-vd-dangerChip text-vd-dangerChipText',
    pending:       'bg-vd-warnChip text-vd-warnChipText',
    not_connected: 'bg-vd-muted text-vd-meta',
  };
  const label = (status || 'not_connected').replace('_', ' ');
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-vd-pill capitalize ${map[status] || map.not_connected}`}>
      {label}
    </span>
  );
}

export default function POSIntegrationsPanel({ vendorId }) {
  const navigate = useNavigate();

  const { data: integrations = [], isLoading } = useQuery({
    queryKey: ['pos-integrations-panel', vendorId],
    queryFn: () => base44.entities.ThirdPartyIntegration.filter({ vendor_id: vendorId }),
    enabled: !!vendorId,
    staleTime: 60 * 1000,
  });

  // Map by type for easy lookup
  const byType = {};
  integrations.forEach(i => { byType[i.integration_type] = i; });

  const hasAnyConfigured = POS_TYPES.some(p => byType[p.key]);
  const errors = POS_TYPES
    .map(p => byType[p.key])
    .filter(i => i?.status === 'error' && i?.error_message);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <p className="text-sm font-bold text-vd-meta uppercase tracking-wide">Integrations</p>
        {!hasAnyConfigured && (
          <span className="text-xs text-vd-meta">No accounts connected</span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3">
        {POS_TYPES.map(({ key, label, path, color, logo, category }) => {
          const integration = byType[key];
          const status = integration?.status || 'not_connected';
          const isEnabled = integration?.is_enabled;
          const lastSync = integration?.last_sync;
          const ordersCount = integration?.stats?.orders_synced ?? null;

          return (
            <button
              key={key}
              onClick={() => navigate(path)}
              className="vd-card p-4 hover:border-vd-accent transition text-left group"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-vd-control flex items-center justify-center text-lg bg-vd-muted">
                    {logo}
                  </div>
                  <div>
                    <p className="font-bold text-vd-text text-sm">{label} {category === 'POS' ? 'POS' : ''}</p>
                    {isEnabled && status === 'connected' && (
                      <span className="text-xs text-vd-accent font-medium">● Live</span>
                    )}
                    {!isEnabled && status === 'connected' && (
                      <span className="text-xs text-vd-meta">Paused</span>
                    )}
                  </div>
                </div>
                <StatusIcon status={status} />
              </div>

              <StatusBadge status={status} />

              {lastSync && (
                <p className="text-xs text-vd-meta mt-2">
                  Last sync: {new Date(lastSync).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </p>
              )}
              {ordersCount !== null && (
                <p className="text-xs text-vd-meta mt-1">{ordersCount} orders synced</p>
              )}
              {!integration && (
                <p className="text-xs text-vd-meta mt-2">Click to configure →</p>
              )}

              <div className="flex items-center justify-end mt-3 opacity-0 group-hover:opacity-100 transition">
                <ArrowRight className="w-4 h-4 text-vd-meta" />
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-vd-meta px-1">
        Toast and Clover integrations are not yet available — they'll appear here when they ship.
      </p>

      {/* Sync Error Log */}
      {errors.length > 0 && (
        <div className="bg-vd-dangerChip border border-vd-divider rounded-vd-card p-4 space-y-2">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="w-4 h-4 text-vd-dangerChipText" />
            <p className="text-sm font-bold text-vd-dangerChipText">Sync Errors</p>
          </div>
          {errors.map(i => {
            const pos = POS_TYPES.find(p => p.key === i.integration_type);
            return (
              <div key={i.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-vd-dangerChipText">{pos?.label} POS</p>
                  <p className="text-xs text-vd-dangerChipText">{i.error_message}</p>
                </div>
                <button
                  onClick={() => navigate(pos?.path)}
                  className="text-xs text-vd-dangerChipText underline whitespace-nowrap shrink-0"
                >
                  Fix →
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}