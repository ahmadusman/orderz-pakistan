import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Receipt } from 'lucide-react';

// Group live check lines into rounds — the server groups by fired_at, in
// order. Voided lines are already excluded from totals and stay staff-visible
// only; the guest surface shows what is actually on the bill.
function roundsOf(check) {
  const voided = new Set((check?.voided_lines || []).map((v) => v.line_id));
  const rounds = [];
  for (const line of check?.items || []) {
    if (voided.has(line.line_id)) continue;
    const key = line.fired_at || '—';
    let round = rounds[rounds.length - 1];
    if (!round || round.key !== key) {
      round = { key, lines: [] };
      rounds.push(round);
    }
    round.lines.push(line);
  }
  return rounds;
}

// Collapsible "Your check" strip for the table-QR guest surface. Read-only:
// once a round is sent it belongs to the kitchen and the check — guests ask
// their server for changes, and pay at the counter.
export default function TablesideCheckPanel({ check, sessionId, currency }) {
  const [open, setOpen] = useState(false);
  if (!check) return null;

  const rounds = roundsOf(check);
  const muted = 'rgba(0,0,0,0.55)';
  const hairline = 'rgba(0,0,0,0.08)';

  return (
    <div style={{ backgroundColor: 'var(--of-color-card)', borderBottom: `1px solid ${hairline}` }}>
      <div className="max-w-5xl mx-auto" style={{ padding: '10px var(--of-page-padding)' }}>
        <button className="w-full flex items-center gap-2 text-left" onClick={() => setOpen(!open)}>
          <Receipt className="w-4 h-4 shrink-0" style={{ color: 'var(--of-color-primary)' }} />
          <span className="text-sm font-semibold truncate" style={{ color: 'var(--of-color-text)' }}>
            Your check{check.order_number ? ` · #${check.order_number}` : ''}
          </span>
          <span className="text-[11px] font-medium shrink-0" style={{ color: muted }}>
            {rounds.length} round{rounds.length !== 1 ? 's' : ''}
          </span>
          {check.awaiting_confirmation && (
            <span
              className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full shrink-0"
              style={{ backgroundColor: 'rgba(245,158,11,0.15)', color: '#b45309' }}
            >
              Waiting for server
            </span>
          )}
          <span className="ml-auto text-sm font-bold shrink-0" style={{ color: 'var(--of-color-text)' }}>
            {currency} {(check.total_amount || 0).toFixed(2)}
          </span>
          {open
            ? <ChevronUp className="w-4 h-4 shrink-0" style={{ color: muted }} />
            : <ChevronDown className="w-4 h-4 shrink-0" style={{ color: muted }} />}
        </button>

        {open && (
          <div className="mt-2 space-y-3">
            {rounds.map((round, i) => {
              const mine = round.lines.some((l) => sessionId && l.session_id === sessionId);
              return (
                <div key={round.key} className="rounded-lg border" style={{ borderColor: hairline }}>
                  <div className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-medium" style={{ color: muted }}>
                    Round {i + 1}
                    {mine && (
                      <span
                        className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full"
                        style={{ backgroundColor: 'var(--of-color-primary)', color: '#fff' }}
                      >
                        You
                      </span>
                    )}
                  </div>
                  {round.lines.map((l) => (
                    <div key={l.line_id} className="flex items-start justify-between gap-3 px-3 pb-1.5 text-sm">
                      <span style={{ color: 'var(--of-color-text)' }}>
                        {l.quantity}× {l.name}
                        {l.variation ? ` (${l.variation})` : ''}
                        {sessionId && l.session_id === sessionId && (
                          <span className="text-[10px] font-semibold ml-1" style={{ color: muted }}>· you</span>
                        )}
                      </span>
                      <span className="font-medium shrink-0" style={{ color: 'var(--of-color-text)' }}>
                        {currency} {(l.subtotal || 0).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}

            {check.awaiting_confirmation && (
              <p className="text-[11px] font-medium" style={{ color: '#b45309' }}>
                Your order is waiting for your server to confirm it — the kitchen starts once they do.
              </p>
            )}
            <div className="pt-2 border-t flex justify-between text-sm font-bold" style={{ borderColor: hairline, color: 'var(--of-color-text)' }}>
              <span>Total so far</span>
              <span>{currency} {(check.total_amount || 0).toFixed(2)}</span>
            </div>
            <p className="text-[11px]" style={{ color: muted }}>
              Pay at the counter when you're done — your server can help with any changes.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}