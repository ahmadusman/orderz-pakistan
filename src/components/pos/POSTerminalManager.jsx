import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import {
  Plus,
  Trash2,
  Check,
  Copy,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  X,
  Settings,
} from 'lucide-react';
import SegmentedControl from '@/components/dashboard/SegmentedControl';
import POSMenuAssignment from './POSMenuAssignment';

const MAX_TERMINALS = 5;

// Floor & devices band — POS terminals card (the old tile-grid manager
// restyled). Every action survives: create (with the waiter section field),
// the 5-terminal limit, pairing-code copy, open POS/waiter surface, per-
// terminal menu assignment, delete with confirmation, and the created-token
// dialog.
export default function POSTerminalManager({ user, onUserUpdate }) {
  const navigate = useNavigate();
  const [terminals, setTerminals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newTerminal, setNewTerminal] = useState(null);
  const [copied, setCopied] = useState(false);
  const [assignmentTerminal, setAssignmentTerminal] = useState(null);
  const [newType, setNewType] = useState('counter');
  const [newSection, setNewSection] = useState('');

  useEffect(() => {
    fetchTerminals();
  }, []);

  const fetchTerminals = async () => {
    try {
      const res = await base44.functions.invoke('posTerminals', {
        action: 'list_terminals',
        // An admin viewing this dashboard acts on THIS vendor, not on themselves.
        vendor_id: user?.id,
      });
      if (res.data.success) setTerminals(res.data.terminals);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const addTerminal = async () => {
    if (terminals.length >= MAX_TERMINALS) return;
    setCreating(true);
    try {
      const waiterCount = terminals.filter((t) => t.terminal_type === 'waiter').length;
      const counterCount = terminals.length - waiterCount;
      const name =
        newType === 'waiter'
          ? `Waiter Tablet ${waiterCount + 1}`
          : `POS Terminal ${counterCount + 1}`;
      const res = await base44.functions.invoke('posTerminals', {
        action: 'generate_token',
        vendor_id: user?.id,
        terminal_name: name,
        terminal_type: newType,
        assigned_section: newType === 'waiter' ? newSection.trim() : '',
      });
      if (res.data.success) {
        setNewTerminal({ token: res.data.token, name: res.data.terminal_name, type: newType });
        setNewSection('');
        fetchTerminals();
      }
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to create terminal');
    } finally {
      setCreating(false);
    }
  };

  const removeTerminal = async (id) => {
    if (!await confirmDialog({ title: 'Delete?', body: 'Remove this POS terminal? The token will stop working.', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) return;
    try {
      await base44.functions.invoke('posTerminals', {
        action: 'delete_terminal',
        vendor_id: user?.id,
        terminal_id: id,
      });
      fetchTerminals();
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to delete terminal');
    }
  };

  const copyToken = (token) => {
    navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="vd-card flex items-center justify-center px-5 py-10">
        <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-vd-border border-t-vd-accent" />
      </div>
    );
  }

  const atLimit = terminals.length >= MAX_TERMINALS;

  return (
    <div className="vd-card overflow-hidden">
      {/* Header row */}
      <div className="flex flex-wrap items-center gap-3.5 px-5 py-4">
        <h3 className="vd-h3">POS terminals</h3>
        <span className="text-[13px] text-vd-meta">{terminals.length} of {MAX_TERMINALS} used</span>
        <span className="flex-1" />
        <SegmentedControl
          ariaLabel="New terminal type"
          value={newType}
          onChange={(v) => setNewType(v)}
          options={[
            { value: 'counter', label: 'Counter (till)' },
            { value: 'waiter', label: 'Waiter tablet' },
          ]}
        />
        <button
          type="button"
          onClick={addTerminal}
          disabled={creating || atLimit}
          className="inline-flex h-9 items-center gap-1.5 rounded-vd-control bg-vd-accent px-3.5 text-[13px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {creating ? 'Generating…' : 'Add terminal'}
        </button>
      </div>

      {atLimit && (
        <p className="px-5 pb-3 text-xs text-vd-meta">
          Limit of {MAX_TERMINALS} terminals reached — delete one to add another.
        </p>
      )}

      {newType === 'waiter' && !atLimit && (
        <div className="px-5 pb-3">
          <input
            value={newSection}
            onChange={(e) => setNewSection(e.target.value)}
            placeholder="Section (optional, e.g. Main Hall)"
            className="h-8 w-full max-w-xs rounded-vd-control border border-vd-border bg-vd-card px-3 text-xs text-vd-body placeholder:text-vd-meta focus:border-vd-accent focus:outline-none"
          />
        </div>
      )}

      {terminals.length === 0 && (
        <p className="border-t border-vd-divider px-5 py-4 text-[13px] text-vd-meta">
          No terminals yet — add one to pair a POS station or waiter tablet.
        </p>
      )}

      {terminals.map((terminal) => (
        <div
          key={terminal.id}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-vd-divider px-5 py-3"
        >
          {/* Name + device type — flex-wrap lets the code chip and actions
              wrap to a second line on narrow columns rather than squashing. */}
          <div className="min-w-[120px] flex-1">
            <p className="text-[13px] font-semibold text-vd-text">{terminal.terminal_name}</p>
            <p className="truncate text-xs text-vd-meta">
              {terminal.terminal_type === 'waiter'
                ? `Waiter tablet${terminal.assigned_section ? ` · ${terminal.assigned_section}` : ''}`
                : 'Counter (till)'}
              {terminal.menu_filter_mode === 'selected' && ` · ${terminal.assigned_menu_item_ids?.length || 0} items assigned`}
            </p>
          </div>

          {/* Pairing code chip */}
          <div className="flex min-w-0 items-center gap-1.5 rounded-vd-control border border-vd-divider bg-vd-muted px-2 py-1.5">
            <code className="truncate font-mono text-xs text-vd-body">{terminal.terminal_token}</code>
            <button
              type="button"
              onClick={() => copyToken(terminal.terminal_token)}
              className="shrink-0 text-vd-meta transition hover:text-vd-accent"
              title="Copy pairing code"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-vd-accent" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>

          {/* Status pill — label always present */}
          {terminal.is_activated ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-vd-pill bg-vd-accentSoft px-2 py-0.5 text-xs font-semibold text-vd-accentText">
              <ShieldCheck className="h-3 w-3" /> Paired
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-vd-pill bg-vd-warnChip px-2 py-0.5 text-xs font-semibold text-vd-warnChipText">
              <AlertCircle className="h-3 w-3" /> Pending
            </span>
          )}

          {/* Actions — Open + menu assignment + delete (with confirmation) */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigate(terminal.terminal_type === 'waiter' ? '/WaiterInterface' : '/StandardPOS')}
              className="inline-flex h-9 items-center gap-1.5 rounded-vd-control border border-vd-border bg-vd-card px-3 text-[13px] font-semibold text-vd-body transition hover:border-vd-accent"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open
            </button>
            <button
              type="button"
              onClick={() => setAssignmentTerminal(terminal)}
              title="Assign menu items"
              className="flex h-9 w-9 items-center justify-center rounded-vd-control text-vd-meta transition hover:bg-vd-muted hover:text-vd-body"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => removeTerminal(terminal.id)}
              title="Delete terminal"
              className="flex h-9 w-9 items-center justify-center rounded-vd-control text-vd-meta transition hover:bg-vd-dangerChip hover:text-vd-dangerChipText"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}

      {/* Menu Assignment Dialog */}
      {assignmentTerminal && (
        <POSMenuAssignment
          terminal={assignmentTerminal}
          onClose={() => {
            setAssignmentTerminal(null);
            fetchTerminals();
          }}
        />
      )}

      {/* New Terminal Token Dialog */}
      {newTerminal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="vd-card p-6 max-w-md w-full">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-vd-control bg-vd-accentSoft flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-vd-accentText" />
                </div>
                <div>
                  <p className="font-bold text-vd-text text-sm">
                    Terminal Created
                  </p>
                  <p className="text-xs text-vd-meta">{newTerminal.name}</p>
                </div>
              </div>
              <button
                onClick={() => setNewTerminal(null)}
                className="text-vd-meta hover:text-vd-body"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-vd-muted rounded-vd-control p-4 border border-vd-border">
              <p className="text-xs text-vd-meta mb-2">
                {newTerminal.type === 'waiter'
                  ? "Share this token with your waiter tablet. On the tablet: enter the token once, then waiters sign in with their staff PIN."
                  : "Share this token with your POS station. They'll enter it on the POS setup screen, then create a 4-digit PIN."}
              </p>
              <div className="bg-vd-card rounded-vd-control p-3 flex items-center justify-between gap-2 border border-vd-border">
                <code className="text-lg font-mono font-bold text-vd-text tracking-wider">
                  {newTerminal.token}
                </code>
                <button
                  onClick={() => copyToken(newTerminal.token)}
                  className={`shrink-0 px-3 py-1.5 rounded-vd-control text-xs font-medium transition ${
                    copied
                      ? 'bg-vd-accentSoft text-vd-accentText'
                      : 'bg-vd-accent text-white hover:opacity-90'
                  }`}
                >
                  {copied ? (
                    <span className="flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Copied
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setNewTerminal(null)}
                className="h-9 flex-1 rounded-vd-control border border-vd-border bg-vd-card px-3 text-[13px] font-semibold text-vd-body transition hover:border-vd-accent"
              >
                Close
              </button>
              <button
                type="button"
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-vd-control bg-vd-accent px-3 text-[13px] font-semibold text-white transition hover:opacity-90"
                onClick={() => {
                  const isWaiter = newTerminal.type === 'waiter';
                  setNewTerminal(null);
                  navigate(isWaiter ? '/WaiterInterface' : '/StandardPOS');
                }}
              >
                <ExternalLink className="w-4 h-4" />
                {newTerminal.type === 'waiter' ? 'Open Waiter Tablet' : 'Open POS'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}