import { toast } from '@/lib/dialogs';
import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import {
  Plus,
  Minus,
  Trash2,
  CheckCircle,
  X,
  Search,
  Settings,
  Globe,
  Table2,
  Send,
  Printer,
  CreditCard,
  Percent,
  Utensils,
  LayoutGrid,
  ShoppingBag,
  Receipt,
  LogOut,
  MapPin,
  ScanLine,
  PencilLine,
  Star,
  PauseCircle,
  RotateCcw,
  Gift,
  Loader2,
  Camera,
} from 'lucide-react';
import POSTableSelector from './POSTableSelector';
import POSEntryScreen from './POSEntryScreen';
import POSSoundChip from '@/components/alerts/POSSoundChip';
import POSOrdersConsole from './POSOrdersConsole';
import PaymentDialog from './PaymentDialog';
import PrinterSettings from './PrinterSettings';
import BrowserPrintBridge from '@/components/print/BrowserPrintBridge';
import DiscountDialog from './DiscountDialog';
import { printThermalReceipt } from './ThermalReceipt';
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner';
import { orderErrorMessage } from '@/lib/orderErrorMessage';
import { taxAmountFor } from '@/lib/taxCalc';
import usePosOffline from '@/hooks/usePosOffline';
import OfflineQueueDialog from './OfflineQueueDialog';
import POSOpenChecks from './POSOpenChecks';
import ItemCustomizationDialog from '@/components/waiter/ItemCustomizationDialog';
import POSPriceOverrideDialog from './POSPriceOverrideDialog';
import PosLoyaltyCustomer from './PosLoyaltyCustomer';
import SuspendedSalesDialog from './SuspendedSalesDialog';
import PosCustomerDisplayPanel from './PosCustomerDisplayPanel';
import POSOrderCompleteModal from './POSOrderCompleteModal';
import { pendingPointsFor } from '@/lib/posLoyaltyPending';
import { printProvisionalReceipt } from '@/lib/posOfflinePrint';
import { saveMenuSnapshot, readMenuSnapshot, saveCachedTables, readCachedTables } from '@/lib/posOfflineStore';
import { CloudOff, RefreshCw, AlertTriangle, Inbox } from 'lucide-react';

const CATEGORY_COLORS = [
  '#e53e3e',
  '#dd6b20',
  '#38a169',
  '#3182ce',
  '#805ad5',
  '#319795',
  '#d69e2e',
  '#e53e8e',
];

// POS v2 light-theme canvas background presets (the vendor can also pick a
// custom color). Default is an elegant warm white.
const POS_BG_DEFAULT = '#F7F6F3';
const POS_BG_PRESETS = [
  ['Warm White', '#F7F6F3'],
  ['Pure White', '#FFFFFF'],
  ['Cream', '#FBF6EB'],
  ['Sage', '#EDF2EC'],
  ['Mist', '#EAF0F4'],
  ['Blush', '#FBEFEF'],
  ['Sand', '#F4EEE4'],
  ['Linen', '#F3F1EC'],
  ['Powder', '#EDEEF6'],
  ['Slate', '#E6E8EC'],
  ['Graphite', '#2B2F38'],
  ['Espresso', '#24201D'],
];

// Real printer pill — driven by the heartbeat-maintained Printer.status.
// No configured printer → honest "No Printer"; a network printer the
// heartbeat can't reach → "Printer Offline"; browser-only → labelled as
// browser print, never as a connected network printer.
const PRINTER_PILLS = {
  none: { label: 'No Printer', tone: 'text-gray-500' },
  online: { label: 'Printer Online', tone: 'text-green-400' },
  browser: { label: 'Browser Print Only', tone: 'text-blue-400' },
  offline: { label: 'Printer Offline', tone: 'text-amber-400' },
};

// Right-panel tabs. Loyalty is NOT a tab: the customer card lives permanently
// on the order screen (below), so it is visible while ringing items instead of
// hiding behind a tab.
const ORDER_TABS = [
  { id: 'check', label: 'Check' },
  { id: 'actions', label: 'Actions' },
  { id: 'guest', label: 'Guest' },
];

// Sell a gift card at the till (cash). Issues a new card via managePOSTerminal
// 'sell_gift_card', records the cash in the drawer, and can email it. Inlined
// here so it needs no separate file.
function SellGiftCardDialog({ terminalToken, currency, onClose }) {
  const [amount, setAmount] = useState('');
  const [sendEmail, setSendEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [sender, setSender] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [issued, setIssued] = useState(null);

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const sell = async () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) { setError('Enter an amount greater than 0.'); return; }
    if (sendEmail && !EMAIL_RE.test(email.trim())) { setError('Enter a valid recipient email, or turn off emailing.'); return; }
    setBusy(true);
    setError('');
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'sell_gift_card',
        terminal_token: terminalToken,
        amount: amt,
        currency,
        send_email: sendEmail,
        customer_email: sendEmail ? email.trim() : '',
        customer_name: name.trim(),
        sender_name: sender.trim(),
        gift_message: message.trim(),
      });
      const d = res?.data || {};
      if (!d.success) { setError(d.error || 'Could not sell the gift card.'); return; }
      setIssued(d);
      if (sendEmail && !d.emailed) toast.error(d.email_error || 'Card created but the email could not be sent.');
    } catch (e) {
      setError(e?.response?.data?.error || 'Could not sell the gift card.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-purple-600" />
            <h3 className="font-bold text-gray-900">Sell Gift Card</h3>
          </div>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button>
        </div>

        {issued ? (
          <div className="p-6 text-center space-y-3">
            <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <p className="font-bold text-gray-900">Gift card sold</p>
            <div className="bg-gray-50 rounded-xl py-3">
              <p className="text-xs text-gray-500">Code</p>
              <p className="text-xl font-mono font-bold tracking-wider text-gray-900">{issued.code}</p>
              <p className="text-sm text-gray-600 mt-1">{issued.currency} {Number(issued.current_balance).toFixed(2)}</p>
            </div>
            {issued.emailed && <p className="text-xs text-purple-600">Emailed to {email.trim()}.</p>}
            <p className="text-[11px] text-gray-500">Cash recorded to the drawer. Hand the code to the customer.</p>
            <button onClick={onClose} className="w-full bg-gray-900 text-white font-bold py-3 rounded-xl">Done</button>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            {error && <div className="flex items-center gap-2 p-2.5 bg-red-50 rounded-lg text-red-700 text-sm"><X className="w-4 h-4 shrink-0" />{error}</div>}
            <div>
              <p className="text-gray-500 text-xs mb-1.5">Amount ({currency})</p>
              <input
                type="number" inputMode="decimal" value={amount}
                onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 1000" min="0"
                className="w-full text-center text-2xl font-bold bg-gray-50 rounded-xl py-3 border border-gray-200 focus:border-purple-500 outline-none"
              />
            </div>
            <div className="flex items-center justify-between p-3 bg-blue-50 rounded-xl">
              <span className="text-sm font-medium text-gray-800">Email the card to a recipient</span>
              <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} className="w-5 h-5" />
            </div>
            {sendEmail && (
              <div className="space-y-2">
                <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Recipient email" className="w-full bg-gray-50 rounded-xl py-2.5 px-3 border border-gray-200 outline-none text-sm" />
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Recipient name (optional)" className="w-full bg-gray-50 rounded-xl py-2.5 px-3 border border-gray-200 outline-none text-sm" />
                <input value={sender} onChange={(e) => setSender(e.target.value)} placeholder="From (optional)" className="w-full bg-gray-50 rounded-xl py-2.5 px-3 border border-gray-200 outline-none text-sm" />
                <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Gift message (optional)" rows={2} className="w-full bg-gray-50 rounded-xl py-2.5 px-3 border border-gray-200 outline-none text-sm" />
              </div>
            )}
            <button
              onClick={sell} disabled={busy}
              className="w-full bg-purple-600 text-white font-bold py-3.5 rounded-xl hover:bg-purple-500 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <>Take cash &amp; issue card</>}
            </button>
            <p className="text-[11px] text-gray-500 text-center">Cash only. The amount is recorded to the drawer.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// Camera barcode scanning for devices with no hardware gun (laptop/tablet
// webcam). Desktop Chrome on Windows/Linux has no native BarcodeDetector, so we
// load the html5-qrcode library from a CDN at runtime (no build dependency — if
// it can't load, only scanning is affected, never the POS). Each detected code
// goes to onDetected (which adds the item and returns the matched item or null);
// scanning continues so several items can be added in a row, with a 2s per-code
// debounce so one barcode doesn't add repeatedly.
const H5Q_SRC = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';
const SCAN_REGION_ID = 'of-pos-scan-region';

function loadHtml5Qrcode() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no-window'));
  if (window.Html5Qrcode) return Promise.resolve();
  if (!window.__ofH5QLoader) {
    window.__ofH5QLoader = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = H5Q_SRC;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { window.__ofH5QLoader = null; reject(new Error('cdn')); };
      document.head.appendChild(s);
    });
  }
  return window.__ofH5QLoader;
}

function CameraScannerDialog({ onDetected, onClose }) {
  const scannerRef = useRef(null);
  const lastHitRef = useRef({ code: '', t: 0 });
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [feedback, setFeedback] = useState(null); // { ok, text }
  const onDetectedRef = useRef(onDetected);
  useEffect(() => { onDetectedRef.current = onDetected; }, [onDetected]);

  useEffect(() => {
    let cancelled = false;

    const handleValue = (raw) => {
      const value = String(raw || '').trim();
      if (!value) return;
      const now = Date.now();
      if (value === lastHitRef.current.code && now - lastHitRef.current.t < 2000) return;
      lastHitRef.current = { code: value, t: now };
      const matched = onDetectedRef.current?.(value);
      setFeedback(matched
        ? { ok: true, text: `Added: ${matched.name || value}` }
        : { ok: false, text: `No item for ${value}` });
    };

    const start = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError('This device has no camera access. Use a USB/Bluetooth scanner.');
        return;
      }
      try {
        await loadHtml5Qrcode();
      } catch {
        setError("Couldn't load the camera scanner (no internet, or your network blocks it). You can still use a USB/Bluetooth scanner.");
        return;
      }
      if (cancelled || !window.Html5Qrcode) return;
      try {
        const scanner = new window.Html5Qrcode(SCAN_REGION_ID, { verbose: false });
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, aspectRatio: 1.0 },
          (text) => handleValue(text),
          () => { /* per-frame "not found" — ignored */ },
        );
        if (cancelled) { try { await scanner.stop(); scanner.clear(); } catch { /* ignore */ } return; }
        setReady(true);
      } catch (e) {
        const msg = String(e?.name || e?.message || e || '');
        setError(/NotAllowed|Permission|denied/i.test(msg)
          ? 'Camera permission was blocked. Allow camera access in the browser and reopen this.'
          : 'Could not start the camera. Make sure a camera is connected and not in use by another app.');
      }
    };

    start();
    return () => {
      cancelled = true;
      const sc = scannerRef.current;
      if (sc) {
        try { sc.stop().then(() => { try { sc.clear(); } catch { /* ignore */ } }).catch(() => {}); } catch { /* ignore */ }
      }
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <span className="font-bold flex items-center gap-2"><Camera className="w-5 h-5" /> Scan barcode</span>
        <button onClick={onClose} aria-label="Close" className="p-1 text-white/80 hover:text-white"><X className="w-6 h-6" /></button>
      </div>

      <div className="flex-1 flex items-center justify-center p-4">
        {error ? (
          <p className="text-white/90 text-center max-w-sm text-sm leading-relaxed">{error}</p>
        ) : (
          <div className="relative w-full max-w-sm">
            <div id={SCAN_REGION_ID} className="w-full rounded-2xl overflow-hidden bg-black" />
            {!ready && <p className="text-center text-white/70 text-sm mt-3">Starting camera…</p>}
          </div>
        )}
      </div>

      <div className="px-4 py-4 text-center space-y-2">
        {feedback && (
          <p className={`text-sm font-semibold ${feedback.ok ? 'text-green-400' : 'text-red-400'}`}>{feedback.text}</p>
        )}
        {!error && <p className="text-white/70 text-xs">Point the camera at a barcode — items add to the cart automatically.</p>}
        <button onClick={onClose} className="mt-1 bg-white text-black font-bold px-8 py-2.5 rounded-full">Done</button>
      </div>
    </div>
  );
}

export default function StandardPOSInterface({
  terminalToken,
  terminalData,
  onLock,
  isStandalone,
}) {
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [lastOrder, setLastOrder] = useState(null);

  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [orderType, setOrderType] = useState('counter');
  const [showTableSelector, setShowTableSelector] = useState(false);
  // Entry flow: 'start' = DINE IN / TAKE OUT chooser, 'tables' = dine-in table
  // list, 'order' = the ringing screen (unchanged).
  const [entryStage, setEntryStage] = useState('start');
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  // Optional phone → the customer earns loyalty points on this sale. The
  // server resolves the single wallet from it (no login exists at the till).
  const [customerPhone, setCustomerPhone] = useState('');

  // Orders console: the live queue, its new-order count (the shell badge) and
  // whether the slide-over is open. All three live in this persistent shell, so
  // opening the console from any state never touches the transaction below it.
  const [consoleOrders, setConsoleOrders] = useState([]);
  const [consoleRecent, setConsoleRecent] = useState([]);
  const [consoleNewCount, setConsoleNewCount] = useState(0);
  const [consoleLoading, setConsoleLoading] = useState(false);
  // Dispatch targets for the console's manager actions, and whether Uber Direct
  // is connected for this store (the till offers it disabled, with the reason).
  const [consoleRiders, setConsoleRiders] = useState([]);
  const [consoleUberAvailable, setConsoleUberAvailable] = useState(false);
  const [showOrdersConsole, setShowOrdersConsole] = useState(false);
  // Open table checks (waiter + guest-QR) — settled in place from the till.
  const [showOpenChecks, setShowOpenChecks] = useState(false);
  // Table whose check the cashier jumped to (tapped from the floor plan) —
  // focuses the Checks modal on that table's check.
  const [checksFocusTable, setChecksFocusTable] = useState(null);
  // Live open-checks summary for the nav badge (count + bill-requested).
  const [checksSummary, setChecksSummary] = useState({ count: 0, needsBill: 0 });

  const [activeTab, setActiveTab] = useState('check');
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [showPrinterSettings, setShowPrinterSettings] = useState(false);
  const [printerConfig, setPrinterConfig] = useState(terminalData.printer_config || {});
  const [scanFlash, setScanFlash] = useState(false);
  const [scanError, setScanError] = useState(null);
  const [discount, setDiscount] = useState(null);
  const [showDiscountDialog, setShowDiscountDialog] = useState(false);
  // Loyalty reward redeemed at the till by member-card barcode. The server
  // holds the points on apply; this only carries the reservation id, the
  // barcode that proved the card, and what the server said it is worth.
  const [loyalty, setLoyalty] = useState(null);
  // The loyalty customer attached to THIS order (phone or card lookup). It only
  // identifies who is buying: the points the order earns are shown as pending
  // and credited by the order path once the sale is paid.
  const [loyaltyCustomer, setLoyaltyCustomer] = useState(null);
  // Held sales: how many sit in the suspended list, and whether that list is
  // open. A suspended sale is unpaid — it earns nothing until it is resumed
  // and paid in full.
  const [suspendedCount, setSuspendedCount] = useState(0);
  const [showSuspended, setShowSuspended] = useState(false);
  const [showSellGiftCard, setShowSellGiftCard] = useState(false);
  const [showCamScan, setShowCamScan] = useState(false);
  const [displaySession, setDisplaySession] = useState(null);
  const [suspendLoading, setSuspendLoading] = useState(false);
  // Item whose options dialog is open (size variations, option groups, addons).
  const [optionItem, setOptionItem] = useState(null);
  // Line being price-adjusted, plus the verified manager PIN for the cart.
  // The PIN rides to checkout, where the server re-verifies it before filing
  // the POSPriceOverride audit records — the dialog check alone proves
  // nothing.
  const [overrideLine, setOverrideLine] = useState(null);
  const [overrideApprover, setOverrideApprover] = useState(null);
  // Standalone receipt-queue result for the just-paid order — drives the
  // honest, actionable status line in the order-complete modal.
  const [receiptQueue, setReceiptQueue] = useState(null);

  // POS v2 light-theme canvas color. localStorage holds a per-device cache so
  // the color never flashes on load; the vendor's saved color arrives via
  // get_pos_data and becomes the source of truth (syncs across terminals).
  const [posBgColor, setPosBgColor] = useState(() => {
    try { return localStorage.getItem('of_pos_bg') || POS_BG_DEFAULT; } catch { return POS_BG_DEFAULT; }
  });
  const [showBgPicker, setShowBgPicker] = useState(false);

  // Change the canvas color: instant locally (state + device cache) and saved
  // to the vendor account so every terminal picks it up. Account write is
  // best-effort — the till must stay usable if it fails.
  const applyPosBg = (color) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return;
    setPosBgColor(color);
    try { localStorage.setItem('of_pos_bg', color); } catch { /* private mode */ }
    base44.functions.invoke('managePOSTerminal', {
      action: 'set_pos_theme',
      terminal_token: terminalToken,
      pos_bg_color: color,
    }).catch(() => { /* synced on next successful write */ });
  };

  const currency = terminalData.vendor_currency || 'USD';

  // Offline queue + sync engine. The queue holds intent, never prices; sync
  // replays through create_pos_order which prices authoritatively.
  const offline = usePosOffline({ terminalToken });
  const [menuCachedAt, setMenuCachedAt] = useState(null);
  const [showQueueDialog, setShowQueueDialog] = useState(false);

  // Idempotency key for the current cart — one key per cart. A retried
  // checkout (timeout → resend) must return the order the server already
  // created instead of double-charging the customer.
  const clientOrderIdRef = useRef(null);

  // Open-checks badge: count of open checks, and whether any table has
  // requested its bill. Skipped while the Checks modal is open (it keeps its
  // own live list); re-polling on close picks the count back up instantly.
  useEffect(() => {
    if (offline.isOffline || showOpenChecks) return;
    const tick = async () => {
      try {
        const res = await base44.functions.invoke('managePOSTerminal', {
          action: 'get_open_checks',
          terminal_token: terminalToken,
        });
        if (res.data?.success) {
          const list = res.data.checks || [];
          setChecksSummary({
            count: list.length,
            needsBill: list.filter((c) => c.needs_bill).length,
          });
        }
      } catch { /* transient — next tick retries */ }
    };
    tick();
    const iv = setInterval(tick, 15000);
    return () => clearInterval(iv);
  }, [terminalToken, offline.isOffline, showOpenChecks]);

  // Real printer state from the heartbeat-maintained Printer.status, polled
  // through the terminal-token path (the till has no vendor session).
  const [printerState, setPrinterState] = useState('checking'); // checking | none | online | browser | offline

  const loadPrinterStatus = async () => {
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'get_printer_status',
        terminal_token: terminalToken,
      });
      if (!res.data.success) return;
      const printers = res.data.printers || [];
      if (printers.length === 0) setPrinterState('none');
      else if (printers.some((p) => p.status === 'connected')) setPrinterState('online');
      else if (printers.every((p) => p.connection === 'browser')) setPrinterState('browser');
      else setPrinterState('offline');
    } catch {
      // A transient poll failure is not a status change — keep the last state.
    }
  };

  useEffect(() => {
    loadData();
    loadTables();
    loadConsoleOrders();
    loadPrinterStatus();
    const interval = setInterval(loadConsoleOrders, 15000);
    const printerInterval = setInterval(loadPrinterStatus, 30000);
    // Menu refresh while online: a till with a week-old menu prices wrongly.
    const menuInterval = setInterval(loadData, 300000);
    return () => {
      clearInterval(interval);
      clearInterval(printerInterval);
      clearInterval(menuInterval);
    };
  }, []);

  // Fresh idempotency key whenever the cart empties — a rebuilt cart must
  // never be mistaken for a retry of the old one.
  useEffect(() => {
    if (cart.length === 0) clientOrderIdRef.current = null;
  }, [cart.length]);

  // Held-sale count for the Suspended badge (best-effort, online only).
  useEffect(() => {
    refreshSuspendedCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'get_pos_data',
        terminal_token: terminalToken,
      });
      if (res.data.success) {
        setMenuItems(res.data.menu_items);
        setCategories(res.data.categories);
        // Account-saved canvas color wins and refreshes the device cache.
        if (res.data.pos_bg_color && /^#[0-9a-fA-F]{6}$/.test(res.data.pos_bg_color)) {
          setPosBgColor(res.data.pos_bg_color);
          try { localStorage.setItem('of_pos_bg', res.data.pos_bg_color); } catch { /* ignore */ }
        }
        if (res.data.server_now) offline.recordServerClock(res.data.server_now);
        saveMenuSnapshot({
          savedAt: Date.now(),
          menu_items: res.data.menu_items,
          categories: res.data.categories,
          vendor: res.data.vendor || null,
        });
        setMenuCachedAt(Date.now());
        // A successful data call proves connectivity — drain the offline queue.
        offline.syncQueue();
      }
    } catch {
      // No connection: open from the cached menu snapshot. The queue lives in
      // IndexedDB and survives restarts; cash sales taken now queue locally.
      const snap = await readMenuSnapshot();
      if (snap) {
        setMenuItems(snap.menu_items || []);
        setCategories(snap.categories || []);
        setMenuCachedAt(snap.savedAt);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadTables = async () => {
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'get_tables',
        terminal_token: terminalToken,
      });
      if (res.data.success) {
        setTables(res.data.tables);
        saveCachedTables(res.data.tables);
      }
    } catch {
      // Offline fallback: the cached table list keeps table assignment working.
      const cached = await readCachedTables();
      if (cached) setTables(cached);
    }
  };

  // The live queue for the orders console, and the badge's new-order count.
  // One poll feeds both, so the badge never disagrees with the panel.
  const loadConsoleOrders = async () => {
    setConsoleLoading(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'get_orders_console',
        terminal_token: terminalToken,
      });
      if (res.data.success) {
        setConsoleOrders(res.data.orders || []);
        setConsoleRecent(res.data.recent || []);
        setConsoleNewCount(res.data.new_count || 0);
        setConsoleRiders(res.data.riders || []);
        setConsoleUberAvailable(!!res.data.uber_available);
      }
    } catch {
      // Transient — the next tick retries and the list keeps its last state.
    } finally {
      setConsoleLoading(false);
    }
  };

  // Items carrying any option structure open the shared customization dialog
  // (the same one the waiter tablet uses); plain items ring straight up.
  const hasOptions = (item) =>
    (item.size_variations?.length || 0) > 0 ||
    (item.addons?.length || 0) > 0 ||
    (item.customization_groups?.length || 0) > 0;

  // Display price for a line — identical to the server's expectedLineSubtotal:
  // base + variation adjustment + option adjustments + addon prices. Option and
  // addon adjustments STACK on the base; a size variation ADJUSTS the base
  // (never replaces it). create_pos_order re-audits every line against that
  // same formula from stored menu data, so the cashier's total and the charged
  // total agree unless the menu changed mid-sale (delta is then flagged).
  const addToCart = (item, variation = null, selections = []) => {
    if (!clientOrderIdRef.current) {
      clientOrderIdRef.current = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    const unit =
      Math.round(
        (item.base_price +
          (variation?.price || 0) +
          selections.reduce(
            (sum, sel) => sum + (sel.price ?? sel.price_adjustment ?? 0),
            0
          )) *
          100
      ) / 100;
    setCart((prev) => {
      // Plain re-taps merge into one line (key = menu item id); every
      // configured line from the dialog is its own line, like the waiter.
      const existing =
        !variation && selections.length === 0
          ? prev.find((c) => c.key === item.id)
          : null;
      if (existing) {
        return prev.map((c) =>
          c.key === item.id
            ? {
                ...c,
                quantity: c.quantity + 1,
                subtotal: Math.round((c.quantity + 1) * c.price * 100) / 100,
              }
            : c
        );
      }
      const configured = !!variation || selections.length > 0;
      return [
        ...prev,
        {
          key: configured
            ? `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
            : item.id,
          menu_item_id: item.id,
          name: item.name,
          quantity: 1,
          price: unit,
          subtotal: unit,
          // Choices only — the server re-resolves every price from stored
          // menu data at checkout.
          variation: variation?.name || '',
          addons: selections.filter((s) => !s?.group).map((s) => s?.name ?? ''),
          customizations: selections
            .filter((s) => s?.group)
            .map((s) => ({ group: s.group, option: s.name })),
        },
      ];
    });
  };

  // Barcode scanner: look up the scanned code in menu items and add to cart
  const handleBarcodeScan = (barcode) => {
    const matched = menuItems.find(
      (item) => item.barcode === barcode || item.sku === barcode || item.id === barcode
    );
    if (matched) {
      addToCart(matched);
      setScanFlash(true);
      setScanError(null);
      setTimeout(() => setScanFlash(false), 600);
    } else {
      setScanError(`No item found for barcode: ${barcode}`);
      setTimeout(() => setScanError(null), 3000);
    }
    return matched || null;
  };

  const { isListening: scannerActive, toggle: toggleScanner } = useBarcodeScanner(
    menuItems,
    handleBarcodeScan,
    true
  );

  // Print receipt for the last completed order
  const handlePrintReceipt = () => {
    if (!lastOrder) return;
    if (lastOrder.offline) {
      printProvisionalReceipt({
        order: {
          order_number: lastOrder.order_number,
          items: lastOrder.items,
          subtotal: lastOrder.subtotal,
          tax_amount: lastOrder.tax_amount,
          total_amount: lastOrder.total,
          payment_method: 'cash',
          order_type: orderType,
        },
        vendorInfo: {
          vendor_store_name: terminalData.vendor_name,
          vendor_currency: currency,
          vendor_phone: terminalData.vendor_phone,
          vendor_tax: terminalData.vendor_tax,
        },
      });
      return;
    }
    printThermalReceipt(
      {
        ...lastOrder,
        total_amount: lastOrder.total,
        items: lastOrder.items || cart,
        payment_method: lastOrder.payment_method || 'cash',
      },
      { vendor_store_name: terminalData.vendor_name, vendor_currency: currency, vendor_phone: terminalData.vendor_phone, tax_id: terminalData.tax_id, tax_id_label: terminalData.tax_id_label },
      printerConfig
    );
  };

  // Queue the receipt for a just-paid order via the token-authed backend
  // action (thermalPrint itself needs a vendor session, which a terminal-
  // token tablet doesn't have). The response tells us which printer situation
  // the vendor is in, so the success modal can say exactly what to do.
  const queueReceiptForOrder = async (order, paymentMethod, hasCash) => {
    setReceiptQueue({ state: 'loading' });
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'queue_receipt',
        terminal_token: terminalToken,
        order_id: order.order_id,
        payment_method: paymentMethod,
        has_cash: hasCash,
      });
      const printers = res.data.printers || [];
      const jobs = res.data.jobs || [];
      if (printers.length === 0) {
        setReceiptQueue({ state: 'no_printer' });
      } else if (jobs.length === 0) {
        setReceiptQueue({ state: 'no_receipt_role' });
      } else {
        setReceiptQueue({
          state: 'queued',
          names: [...new Set(jobs.map((j) => j.printer_name))].join(', '),
        });
      }
    } catch {
      setReceiptQueue({ state: 'error' });
    }
  };

  // Standalone receipt status, shown in the order-complete modal. The three
  // printer situations read differently: nothing configured at all, a printer
  // that isn't assigned to receipts, and a real queued job waiting on the
  // bridge. Each says what to do, never just that something is pending.
  const receiptQueueMessage = () => {
    if (!receiptQueue) return null;
    if (receiptQueue.state === 'loading') return 'Queueing receipt…';
    if (receiptQueue.state === 'no_printer')
      return 'No receipt printer is set up yet. Add one from the Printers screen on your dashboard — this order is saved, and you can print it from its order details there anytime.';
    if (receiptQueue.state === 'no_receipt_role')
      return 'Your printer isn’t assigned to receipts. Assign it from the Printers screen on your dashboard — this order is saved, and you can print it from its order details there anytime.';
    if (receiptQueue.state === 'queued')
      return `Receipt queued for ${receiptQueue.names}. It prints automatically once your print bridge is connected — to print it right now, open the print queue on your dashboard.`;
    return 'Receipt couldn’t be queued. The order is saved — print it later from your dashboard.';
  };

  // Approved price override: the unit price changes, the reason travels on
  // the line, and create_pos_order re-verifies the manager PIN at checkout
  // before filing the POSPriceOverride audit record. The line gets a unique
  // key so a later re-tap of the same item rings at menu price, not the
  // adjusted one.
  const applyPriceOverride = ({ price, reason, pin, staffName }) => {
    // Match the exact cart line by its unique key — never the menu item id
    // alone, so two lines of the same item can never cross-write. If the
    // target line is somehow gone (stale reference), fail loudly instead of
    // toasting success over a no-op.
    const targetKey = overrideLine.key || overrideLine.menu_item_id;
    const target = cart.find((c) => (c.key || c.menu_item_id) === targetKey);
    if (!target) {
      setOverrideLine(null);
      toast.error('That line is no longer on this order — the price was not changed.');
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        (c.key || c.menu_item_id) === targetKey
          ? {
              ...c,
              key: `${targetKey}-ov-${Date.now()}`,
              price,
              subtotal: Math.round(price * c.quantity * 100) / 100,
              override_reason: reason,
              override_authorized_by: staffName,
            }
          : c
      )
    );
    setOverrideApprover({ pin });
    setOverrideLine(null);
    toast.success(`Price adjusted — approved by ${staffName}`);
  };

  const updateQty = (key, delta) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.key !== key) return c;
          const newQty = c.quantity + delta;
          if (newQty <= 0) return null;
          return {
            ...c,
            quantity: newQty,
            subtotal: Math.round(newQty * c.price * 100) / 100,
          };
        })
        .filter(Boolean)
    );
  };

  // Attaching a loyalty customer identifies the buyer for this order: the phone
  // is what the order path keys the points on, so it travels with the sale and
  // the points land on the right wallet when it is paid.
  const attachLoyaltyCustomer = (member) => {
    setLoyaltyCustomer(member);
    setCustomerPhone(member?.phone || '');
    setCustomerName(member?.name || 'Walk-in Customer');
  };

  const clearLoyaltyCustomer = () => {
    setLoyaltyCustomer(null);
    setCustomerPhone('');
    setCustomerName('Walk-in Customer');
  };

  // A different number typed in the Guest tab is a different person — drop the
  // attached card rather than show one member's balance over another's order.
  const handleGuestPhoneChange = (value) => {
    setCustomerPhone(value);
    if (!loyaltyCustomer) return;
    const norm = (s) => String(s || '').replace(/\D/g, '');
    if (norm(value) !== norm(loyaltyCustomer.phone)) setLoyaltyCustomer(null);
  };

  // ── Customer display (QR on the order screen) ─────────────────────────
  // One display session per transaction. Paying, suspending or closing the
  // dialog ends it immediately, so the customer's link never shows a later
  // transaction's data.
  const endDisplaySession = async (reason) => {
    const token = displaySession?.token;
    setDisplaySession(null);
    if (!token || offline.isOffline) return;
    try {
      await base44.functions.invoke('managePOSTerminal', {
        action: 'end_customer_display',
        terminal_token: terminalToken,
        session_token: token,
        reason,
      });
    } catch {
      // The link expires on its own — nothing to recover here.
    }
  };

  // ── Suspend / resume ──────────────────────────────────────────────────
  // Clear the ringing screen for the next order. Nothing is credited here: a
  // suspended sale has no order yet, so no points exist to award.
  const resetOrderScreen = () => {
    setCart([]);
    setSelectedTable(null);
    setOrderType('counter');
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    setActiveTab('check');
    setDiscount(null);
    setLoyalty(null);
    setLoyaltyCustomer(null);
    setReceiptQueue(null);
    setOverrideApprover(null);
  };

  const refreshSuspendedCount = async () => {
    if (offline.isOffline) return;
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'list_suspended',
        terminal_token: terminalToken,
      });
      setSuspendedCount(Array.isArray(res.data?.sales) ? res.data.sales.length : 0);
    } catch {
      // The count is a convenience — it never blocks the till.
    }
  };

  const handleSuspend = async () => {
    if (cart.length === 0) {
      toast.error('Ring something first — there is nothing to suspend.');
      return;
    }
    if (offline.isOffline) {
      toast.error('Suspending an order needs a connection.');
      return;
    }
    setSuspendLoading(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'suspend_sale',
        terminal_token: terminalToken,
        sale: {
          items: cart,
          order_type: selectedTable ? 'dine_in' : orderType,
          table_id: selectedTable?.id || '',
          table_number: selectedTable?.table_number || '',
          customer_name: customerName,
          customer_phone: customerPhone.trim(),
          subtotal,
          discount: discount || null,
          loyalty_customer: loyaltyCustomer || null,
        },
      });
      if (res.data?.error) throw new Error(res.data.error);
      setSuspendedCount(Number(res.data?.count) || 0);
      endDisplaySession('suspended');
      resetOrderScreen();
      setEntryStage('start');
      toast.success('Order suspended — resume it from Suspended Orders.');
    } catch (e) {
      toast.error(
        e?.response?.data?.error || e?.message || 'The order could not be suspended.'
      );
    } finally {
      setSuspendLoading(false);
    }
  };

  // Hand a held sale back to the order screen: cart, table / take-out context
  // and the attached member all return, so the pending points recompute from
  // the restored cart and are awarded only when the sale is finally paid.
  const handleResumeSale = (sale) => {
    setCart(Array.isArray(sale.items) ? sale.items : []);
    setSelectedTable(
      sale.table_id ? { id: sale.table_id, table_number: sale.table_number } : null
    );
    setOrderType(sale.order_type === 'dine_in' ? 'counter' : sale.order_type || 'counter');
    setCustomerName(sale.customer_name || 'Walk-in Customer');
    setCustomerPhone(sale.customer_phone || '');
    setDiscount(sale.discount || null);
    setLoyaltyCustomer(sale.loyalty_customer || null);
    setActiveTab('check');
    setShowSuspended(false);
    setEntryStage('order');
    refreshSuspendedCount();
    toast.success('Suspended order resumed.');
  };

  const subtotal = cart.reduce((sum, c) => sum + c.subtotal, 0);
  const taxRate = terminalData.vendor_tax?.percentage || 0;
  const manualDiscount = discount
    ? discount.type === 'percentage'
      ? Math.round(subtotal * (discount.value / 100) * 100) / 100
      : Math.min(discount.value, subtotal)
    : 0;
  // What the scanned reward is worth — the server's figure, never ours.
  const loyaltyDiscount = Math.min(loyalty?.discount_amount || 0, Math.max(0, subtotal - manualDiscount));
  const discountAmount = Math.round((manualDiscount + loyaltyDiscount) * 100) / 100;
  const taxableBase = Math.max(subtotal - discountAmount, 0);
  const taxAmount = taxAmountFor(subtotal, discountAmount, taxRate);
  const total = Math.round((taxableBase + taxAmount) * 100) / 100;
  // Points the attached member WILL earn on this cart — displayed only. The
  // order path credits them when the sale is paid.
  const loyaltyPending = pendingPointsFor(loyaltyCustomer, subtotal);

  const filteredItems = menuItems.filter((item) => {
    const matchCat =
      activeCategory === 'all' || item.category_id === activeCategory;
    const matchSearch =
      !search || item.name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const handleCheckout = async (paymentMethod = 'cash', splitData = null) => {
    if (cart.length === 0) return;

    // ── Offline sale ──
    // Card/gift-card payments need a live gateway; cash sales queue locally
    // and sync through create_pos_order, which prices authoritatively.
    if (offline.isOffline) {
      if (offline.storageError) {
        toast.error(offline.storageError);
        return;
      }
      if (paymentMethod !== 'cash') {
        toast.error('Only cash sales can be taken offline — card and gift-card payments need a connection.');
        return;
      }
      setCheckoutLoading(true);
      setShowPaymentDialog(false);
      try {
        // Provisional totals mirror the server formula (line subtotals + tax)
        // so the post-sync discrepancy check is meaningful.
        const serverSubtotal = cart.reduce((s, c) => s + c.subtotal, 0);
        // Mirror the server formula INCLUDING the cart discount, so the
        // post-sync discrepancy check compares like with like.
        const provTax = taxAmountFor(serverSubtotal, discountAmount || 0, taxRate);
        const provTotal = Math.round((serverSubtotal - (discountAmount || 0) + provTax) * 100) / 100;
        const orderData = {
          client_order_id: clientOrderIdRef.current,
          items: cart,
          customer_name: customerName || 'Walk-in Customer',
          customer_phone: customerPhone.trim() || null,
          payment_method: 'cash',
          order_type: selectedTable ? 'dine_in' : orderType,
          table_id: selectedTable?.id || null,
          table_number: selectedTable?.table_number || null,
          split_payment: null,
          gift_card_code: null,
          discount_amount: discountAmount || 0,
          coupon_code: discount?.reason || null,
        };
        const rec = await offline.enqueueOrder(orderData, {
          total: provTotal,
          subtotal: serverSubtotal,
          tax: provTax,
          currency,
        });
        const localRef = `Q${rec.id.slice(-4).toUpperCase()}`;
        // Hand the customer a receipt now, if a paired printer is cached —
        // the Bluetooth/USB hardware path needs no network. Says provisional.
        const print = await printProvisionalReceipt({
          order: {
            order_number: localRef,
            items: cart,
            subtotal: serverSubtotal,
            tax_amount: provTax,
            total_amount: provTotal,
            payment_method: 'cash',
            customer_name: orderData.customer_name,
            order_type: orderData.order_type,
            table_number: orderData.table_number,
          },
          vendorInfo: {
            vendor_store_name: terminalData.vendor_name,
            vendor_currency: currency,
            vendor_phone: terminalData.vendor_phone,
            vendor_tax: terminalData.vendor_tax,
          },
        });
        setLastOrder({
          offline: true,
          currency,
          subtotal: serverSubtotal,
          tax_amount: provTax,
          total: provTotal,
          items: cart,
          payment_method: 'cash',
          order_number: localRef,
          print_result: print,
        });
        endDisplaySession('paid');
        // Sale finished — hand the till back to the main POS screen so the next
        // customer starts from Dine In / Take Out, not an empty order screen.
        setEntryStage('start');
        setCart([]);
        setSelectedTable(null);
        setOrderType('counter');
        setCustomerName('Walk-in Customer');
        setCustomerPhone('');
        setActiveTab('check');
        setDiscount(null);
        setLoyalty(null);
        setLoyaltyCustomer(null);
        setReceiptQueue(null);
      } catch (e) {
        // QueueStorageError (loud) or an unexpected failure — either way the
        // cashier must know the sale did NOT save before food leaves the pass.
        toast.error(e?.message || 'The offline sale could not be saved on this till.');
      } finally {
        setCheckoutLoading(false);
      }
      return;
    }

    setCheckoutLoading(true);
    setShowPaymentDialog(false);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'create_pos_order',
        terminal_token: terminalToken,
        order_data: {
          client_order_id: clientOrderIdRef.current,
          items: cart,
          customer_name: customerName || 'Walk-in Customer',
          customer_phone: customerPhone.trim() || null,
          payment_method: paymentMethod,
          order_type: selectedTable ? 'dine_in' : orderType,
          table_id: selectedTable?.id || null,
          table_number: selectedTable?.table_number || null,
          split_payment: paymentMethod === 'split' ? splitData : null,
          gift_card_code: paymentMethod === 'gift_card' ? splitData?.code : null,
          // Udhaar: the server re-reads the balance, applies the credit ceiling
          // and verifies the manager PIN — these values are only the request.
          ...(paymentMethod === 'credit' && splitData
            ? {
                credit_customer_id: splitData.credit_customer_id,
                credit_customer_phone: splitData.credit_customer_phone,
                credit_customer_name: splitData.credit_customer_name,
                credit_amount: splitData.credit_amount,
                credit_override_pin: splitData.credit_override_pin,
                // The approval the customer (or a manager) gave on the display.
                // create_pos_order refuses the credit without a valid one.
                credit_authorization_id: splitData.credit_authorization_id,
              }
            : {}),
          discount_amount: discountAmount || 0,
          coupon_code: discount?.reason || null,
          // Loyalty redemption by member barcode: the reservation is the hold
          // taken at the discount step; the barcode is what proves the card is
          // present at the till. The server claims + commits both together.
          loyalty_reservation_id: loyalty?.reservation_id || null,
          loyalty_member_code: loyalty?.member_code || null,
          // Manager PIN captured by the override dialog — the server
          // re-verifies it before accepting any adjusted price.
          override_pin: overrideApprover?.pin || null,
        },
      });
      if (res.data.success) {
        if (res.data.appended) {
          // The cart joined the table's open check as a new round — nothing
          // was paid, so no paid-receipt modal. Refresh the tables so the
          // check tile shows the new running total.
          toast.success(`Added to check ${res.data.order_number} — settle it from Table Checks.`);
          endDisplaySession('closed');
          setCart([]);
          setSelectedTable(null);
          setOrderType('counter');
          setCustomerName('Walk-in Customer');
          setCustomerPhone('');
          setActiveTab('check');
          setDiscount(null);
          setLoyalty(null);
          setLoyaltyCustomer(null);
          setReceiptQueue(null);
          setOverrideApprover(null);
          loadTables();
          return;
        }
        // The member name rides the receipt summary so the modal can confirm
        // whose balance the points landed on.
        setLastOrder({
          ...res.data,
          payment_method: paymentMethod,
          loyalty_customer_name: loyaltyCustomer?.name || '',
        });
        // The sale is paid — the customer's display closes with "Transaction
        // complete", never showing the next cart.
        endDisplaySession('paid');
        // Sale finished — hand the till back to the main POS screen so the next
        // customer starts from Dine In / Take Out, not an empty order screen.
        setEntryStage('start');
        setCart([]);
        setSelectedTable(null);
        setOrderType('counter');
        setCustomerName('Walk-in Customer');
        setCustomerPhone('');
        setActiveTab('check');
        setDiscount(null);
        setLoyalty(null);
        setLoyaltyCustomer(null);
        setReceiptQueue(null);
        setOverrideApprover(null);
        // Refresh the floor plan so a dine-in sale's table shows occupied
        // immediately, exactly as the appended-round branch does.
        loadTables();
        // Receipt after payment. Standalone runs in a wrapped WebView where
        // the browser print window cannot open — queue the receipt
        // server-side via the terminal-token path instead. In the dashboard
        // the browser print window works, so keep auto-print unchanged.
        if (isStandalone) {
          // duplicate = the server already created (and receipt-queued) this
          // order on the first attempt — don't queue a second receipt job.
          if (!res.data.duplicate) {
            queueReceiptForOrder(
              res.data,
              paymentMethod,
              paymentMethod === 'cash' || ((paymentMethod === 'split' || paymentMethod === 'credit') && (splitData?.cash || 0) > 0)
            );
          }
        } else if (printerConfig.auto_print && !res.data.duplicate) {
          setTimeout(() => {
            printThermalReceipt(
              { ...res.data, total_amount: res.data.total, items: res.data.items || cart },
              { vendor_store_name: terminalData.vendor_name, vendor_currency: currency, vendor_phone: terminalData.vendor_phone, tax_id: terminalData.tax_id, tax_id_label: terminalData.tax_id_label },
              printerConfig
            );
          }, 500);
        }
      } else {
        // Function returned an error body — surface the real message (incl.
        // computeOrderTotals errors[]), never silent. A mid-service POS failure
        // must tell staff the sale did not go through before the customer walks away.
        toast.error(orderErrorMessage(res, 'Checkout failed. Please try again.'));
      }
    } catch (e) {
      // Transport/runtime error — surface a real message, never silent.
      toast.error(e?.message || 'Checkout failed. Please try again.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  // Flag a dine-in table as waiting to pay (or clear the flag). POS runs on a
  // terminal token, not a vendor session, so the write goes through
  // managePOSTerminal's set_table_status action (service role, vendor-scoped).
  const toggleNeedsBill = async () => {
    if (!selectedTable) return;
    const next = selectedTable.status === 'needs_bill' ? 'occupied' : 'needs_bill';
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'set_table_status',
        terminal_token: terminalToken,
        table_id: selectedTable.id,
        status: next,
      });
      if (res.data.success) {
        setSelectedTable({ ...selectedTable, status: next });
        setTables((prev) =>
          prev.map((t) => (t.id === selectedTable.id ? { ...t, status: next } : t))
        );
        toast.success(
          next === 'needs_bill'
            ? `Table ${selectedTable.table_number} is waiting to pay`
            : `Table ${selectedTable.table_number} flag cleared`
        );
      } else {
        toast.error('Could not update the table status');
      }
    } catch (e) {
      toast.error(e?.message || 'Could not update the table status');
    }
  };

  if (loading) {
    return (
      <div className="h-screen bg-[#151c27] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-gray-700 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  const sortedCategories = [...categories].sort(
    (a, b) => (a.sort_order || 0) - (b.sort_order || 0)
  );

  const printerPill = PRINTER_PILLS[printerState] || null;

  // Menu age, shown plainly whenever a snapshot exists. Amber past 24 h
  // names the risk — but a stale till still sells: the server reprices on
  // sync and any difference is flagged for review, never silently accepted.
  let menuAgeLabel = null;
  if (menuCachedAt) {
    const ageMs = Date.now() - menuCachedAt;
    const hrs = Math.floor(ageMs / 3600000);
    const ageText =
      hrs < 1
        ? `${Math.max(1, Math.round(ageMs / 60000))} min`
        : hrs < 24
        ? `${hrs} h`
        : `${Math.floor(hrs / 24)} days`;
    const amber = ageMs > 86400000;
    menuAgeLabel = amber
      ? {
          text: `Menu ${ageText} old — prices may have changed`,
          amber: true,
          title:
            'Prices may have changed since this menu was cached. Sales continue; the server prices each order on sync and any difference is flagged for review.',
        }
      : {
          text: `Menu updated ${ageText} ago`,
          amber: false,
          title: 'The till menu refreshes automatically while online.',
        };
  }

  const navItems = [
    { icon: LogOut, label: 'Log out', onClick: onLock },
    { icon: MapPin, label: 'Floor plan', onClick: () => { loadTables(); setShowTableSelector(true); } },
    { icon: LayoutGrid, label: 'Menu', onClick: () => setActiveCategory('all') },
    { icon: ScanLine, label: 'Scanner', onClick: toggleScanner, active: scannerActive },
    { icon: Camera, label: 'Camera Scan', onClick: () => setShowCamScan(true) },
    // Printer settings opens setup links in new tabs — a navigation-away
    // action with no place in the wrapped WebView, so it is dashboard-only.
    ...(isStandalone
      ? []
      : [{ icon: Printer, label: 'Printer', onClick: () => setShowPrinterSettings(true) }]),
    {
      icon: Receipt,
      label: 'Table Checks',
      labelClassName: 'text-[10px] font-semibold',
      onClick: () => { setChecksFocusTable(null); setShowOpenChecks(true); },
      badge: checksSummary.count,
      badgeTone: checksSummary.needsBill > 0 ? 'amber' : 'red',
    },
    { icon: Inbox, label: 'Queue', onClick: () => setShowQueueDialog(true), badge: offline.needsAttention.length || offline.pendingCount },
  ];

  const orderTypeOptions = [
    { value: 'counter', label: 'Counter', icon: Receipt },
    { value: 'dine_in', label: 'Dine In', icon: Utensils },
    { value: 'pickup', label: 'Pickup', icon: ShoppingBag },
  ];

  // What the order is for, shown at the top of the order view: the chosen
  // table, a dine-in order with no table, or take out.
  const orderContextLabel = selectedTable
    ? `Table ${selectedTable.table_number}`
    : orderType === 'dine_in'
    ? 'No Table Order'
    : orderType === 'pickup'
    ? 'Take Out'
    : 'Counter';

  const startDineIn = () => {
    setOrderType('dine_in');
    setSelectedTable(null);
    loadTables();
    setEntryStage('tables');
  };

  const startTakeOut = () => {
    setOrderType('pickup');
    setSelectedTable(null);
    setEntryStage('order');
  };

  const startNoTableOrder = () => {
    setSelectedTable(null);
    setOrderType('dine_in');
    setEntryStage('order');
  };

  if (entryStage !== 'order') {
    return (
      <>
        <POSEntryScreen
          vendorName={terminalData.vendor_name}
          logoUrl={terminalData.vendor_logo_url}
          terminalName={terminalData.terminal_name}
          onDineIn={startDineIn}
          onTakeOut={startTakeOut}
        />
        {/* The same shell trigger on the mode chooser: the queue is reachable
            before a sale starts, not only mid-transaction. */}
        <button
          onClick={() => { loadConsoleOrders(); setShowOrdersConsole(true); }}
          className="fixed top-4 right-4 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1e2735] text-white text-xs font-bold shadow-lg border border-white/10 hover:border-blue-500"
        >
          <ShoppingBag className="w-4 h-4" />
          Orders
          {consoleNewCount > 0 && (
            <span className="bg-red-500 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">
              {consoleNewCount}
            </span>
          )}
        </button>
        {entryStage === 'tables' && (
          <POSTableSelector
            tables={tables}
            selectedTable={selectedTable}
            currency={currency}
            onSelect={(table) => {
              setSelectedTable(table);
              if (table) setEntryStage('order');
            }}
            onNoTable={startNoTableOrder}
            onOpenCheck={(table) => {
              // Jump straight to that table's check in the order view.
              setEntryStage('order');
              setChecksFocusTable(table.id);
              setShowOpenChecks(true);
            }}
            onClose={() => setEntryStage('start')}
          />
        )}

        {/* Held sales stay reachable from the chooser: after suspending, the
            till returns here, so resuming must not require starting an order. */}
        {suspendedCount > 0 && (
          <button
            onClick={() => setShowSuspended(true)}
            className="fixed bottom-5 right-5 z-40 flex items-center gap-2 px-4 py-3 rounded-full bg-white text-gray-800 text-xs font-bold shadow-lg border border-gray-200 hover:bg-gray-50"
          >
            <RotateCcw className="w-4 h-4" />
            Suspended
            <span className="bg-blue-600 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">
              {suspendedCount}
            </span>
          </button>
        )}

        {/* Sell a gift card without starting an order — a standalone cash sale. */}
        <button
          onClick={() => setShowSellGiftCard(true)}
          className={`fixed ${suspendedCount > 0 ? 'bottom-20' : 'bottom-5'} right-5 z-40 flex items-center gap-2 px-4 py-3 rounded-full bg-purple-600 text-white text-xs font-bold shadow-lg hover:bg-purple-500`}
        >
          <Gift className="w-4 h-4" />
          Sell Gift Card
        </button>
        {showSellGiftCard && (
          <SellGiftCardDialog
            terminalToken={terminalToken}
            currency={currency}
            onClose={() => setShowSellGiftCard(false)}
          />
        )}

        {showSuspended && (
          <SuspendedSalesDialog
            terminalToken={terminalToken}
            currency={currency}
            onResume={handleResumeSale}
            onClose={() => setShowSuspended(false)}
          />
        )}

        {/* The paid-sale confirmation sits over the main screen, so the till is
            already back on Dine In / Take Out when the cashier closes it. */}
        <POSOrderCompleteModal
          order={lastOrder}
          isStandalone={isStandalone}
          receiptMessage={receiptQueueMessage()}
          onPrint={handlePrintReceipt}
          onClose={() => { setLastOrder(null); setReceiptQueue(null); }}
        />

        {/* The console itself, mounted in the chooser branch too — same panel,
            same state, so it behaves identically in every POS state. */}
        <POSOrdersConsole
          open={showOrdersConsole}
          onOpenChange={setShowOrdersConsole}
          terminalToken={terminalToken}
          currency={currency}
          orders={consoleOrders}
          recent={consoleRecent}
          loading={consoleLoading}
          onRefresh={loadConsoleOrders}
          riders={consoleRiders}
          uberAvailable={consoleUberAvailable}
        />
      </>
    );
  }

  // ── POS layout toggle (opt-in, classic is the default & fallback) ────────
  // Enable the new Owner-style layout with ?pos=v2 (persists on this till);
  // ?pos=classic or the in-screen "Classic view" button switches back. Classic
  // below is completely unchanged — this only adds an alternative render.
  // NOTE: computed with a plain function, never a hook — this runs below the
  // component's early returns (start / tables screens), so a useEffect here
  // would change the hook count between renders (React #310). Persistence is
  // folded into the read instead.
  const posLayoutV2 = (() => {
    try {
      const p = new URLSearchParams(window.location.search).get('pos');
      if (p === 'v2') { try { localStorage.setItem('of_pos_layout', 'v2'); } catch (e) { /* ignore */ } return true; }
      if (p === 'classic') { try { localStorage.setItem('of_pos_layout', 'classic'); } catch (e) { /* ignore */ } return false; }
      // v2 is the default POS layout: show it unless this device explicitly chose classic.
      return localStorage.getItem('of_pos_layout') !== 'classic';
    } catch (e) { return true; }
  })();

  if (posLayoutV2) {
    return (
      <div className="h-screen flex flex-col bg-gray-100 overflow-hidden">
        <style>{`.pos-v2-noscroll{-ms-overflow-style:none;scrollbar-width:none;}.pos-v2-noscroll::-webkit-scrollbar{display:none;width:0;height:0;}`}</style>
        <div className="flex-1 flex min-h-0 overflow-hidden">

          {/* ── V2 Left category rail ── */}
          <div className="pos-v2-noscroll w-44 xl:w-48 shrink-0 bg-white border-r border-gray-200 overflow-y-auto p-2 flex flex-col gap-2">
            <button
              onClick={() => setActiveCategory('all')}
              className={`shrink-0 w-full rounded-xl p-2 flex items-center gap-2.5 text-left transition border ${activeCategory === 'all' ? 'bg-[#fff3f4] border-[#f6c9cd]' : 'bg-gray-50 border-transparent hover:bg-gray-100'}`}
            >
              <div className="w-11 h-11 rounded-lg bg-gray-200 flex items-center justify-center shrink-0"><LayoutGrid className="w-5 h-5 text-gray-600" /></div>
              <div className="min-w-0 flex-1">
                <div className={`font-semibold text-[12.5px] leading-tight truncate ${activeCategory === 'all' ? 'text-[#c21f2c]' : 'text-gray-800'}`}>All Items</div>
                <div className="text-gray-400 text-[10px]">{menuItems.length} items</div>
              </div>
            </button>
            {sortedCategories.map((cat) => {
              const isActive = activeCategory === cat.id;
              const count = menuItems.filter((i) => i.category_id === cat.id).length;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(isActive ? 'all' : cat.id)}
                  className={`shrink-0 w-full rounded-xl p-2 flex items-center gap-2.5 text-left transition border ${isActive ? 'bg-[#fff3f4] border-[#f6c9cd]' : 'bg-gray-50 border-transparent hover:bg-gray-100'}`}
                >
                  {cat.image_url ? (
                    <img src={cat.image_url} alt={cat.name} className="w-11 h-11 rounded-lg object-cover shrink-0" />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-gray-100 flex items-center justify-center shrink-0"><Utensils className="w-5 h-5 text-gray-400" /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className={`font-semibold text-[12.5px] leading-tight truncate ${isActive ? 'text-[#c21f2c]' : 'text-gray-800'}`}>{cat.name}</div>
                    <div className="text-gray-400 text-[10px]">{count} items</div>
                  </div>
                </button>
              );
            })}
            <button
              onClick={() => setShowDiscountDialog(true)}
              className={`shrink-0 w-full rounded-xl p-2 flex items-center gap-2.5 text-left transition border ${discount ? 'bg-emerald-100 border-emerald-200' : 'bg-emerald-50 border-emerald-100 hover:bg-emerald-100'}`}
            >
              <div className="w-11 h-11 rounded-lg bg-emerald-500 flex items-center justify-center shrink-0"><Percent className="w-5 h-5 text-white" /></div>
              <div className="min-w-0 flex-1">
                <div className="text-emerald-700 font-semibold text-[12.5px] leading-tight truncate">{discount ? `−${currency}${discountAmount.toFixed(2)}` : 'Discounts'}</div>
                <div className="text-emerald-600/70 text-[10px]">{discount ? 'Applied' : 'Offers'}</div>
              </div>
            </button>
          </div>

          {/* ── V2 Centre: header + grid ── */}
          <div className="flex-1 flex flex-col min-w-0" style={{ backgroundColor: posBgColor }}>
            <div className="flex items-center gap-4 px-6 py-3 border-b border-gray-200 bg-white shrink-0">
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setEntryStage('start')}
                  title="Change order type"
                  className="w-8 h-8 rounded-lg bg-gray-100 border border-gray-200 hover:border-blue-500 flex items-center justify-center overflow-hidden"
                >
                  {terminalData.vendor_logo_url ? (
                    <img src={terminalData.vendor_logo_url} alt={terminalData.vendor_name || 'Store'} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-gray-700 font-bold text-xs">{terminalData.terminal_name?.charAt(0) || 'P'}</span>
                  )}
                </button>
                <div className="min-w-0">
                  <p className="text-gray-400 text-[10px] truncate max-w-[160px]">{terminalData.vendor_name}</p>
                  <h1 className="text-gray-900 font-bold text-sm whitespace-nowrap">{orderContextLabel}</h1>
                </div>
              </div>
              <div className="flex-1 max-w-md">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search items..."
                    className="w-full bg-gray-100 text-gray-900 placeholder-gray-400 text-sm rounded-lg pl-9 pr-4 py-2 border border-gray-200 focus:border-blue-500 outline-none"
                  />
                </div>
              </div>
              <button
                onClick={() => { loadConsoleOrders(); setShowOrdersConsole(true); }}
                title="Live orders"
                className="relative flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-100 border border-gray-200 hover:border-blue-500 text-gray-600 hover:text-gray-900 shrink-0 transition"
              >
                <ShoppingBag className="w-4 h-4" />
                <span className="text-[11px] font-semibold hidden lg:inline">Orders</span>
                {consoleNewCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">{consoleNewCount}</span>
                )}
              </button>
              <div className="flex items-center gap-3 text-[10px] text-gray-400 shrink-0">
                {offline.isOffline && (
                  <span className="flex items-center gap-1 text-red-400 font-semibold" title="No connection — cash sales queue on this till and sync automatically when the connection returns.">
                    <CloudOff className="w-3 h-3" />
                    <span className="hidden xl:inline">Offline{offline.pendingCount > 0 ? ` — ${offline.pendingCount} queued` : ''}</span>
                  </span>
                )}
                {offline.syncing && (
                  <span className="flex items-center gap-1 text-blue-400"><RefreshCw className="w-3 h-3 animate-spin" /><span className="hidden xl:inline">Syncing…</span></span>
                )}
                {menuAgeLabel && (
                  <span className={`flex items-center gap-1 ${menuAgeLabel.amber ? 'text-amber-400 font-semibold' : ''}`} title={menuAgeLabel.title}><span className="hidden xl:inline">{menuAgeLabel.text}</span></span>
                )}
                {offline.needsAttention.length > 0 && (
                  <button onClick={() => setShowQueueDialog(true)} className="flex items-center gap-1 text-red-400 font-semibold" title="Offline orders rejected or repriced on sync — each needs a decision before it leaves this list.">
                    <AlertTriangle className="w-3 h-3" /><span className="hidden xl:inline">{offline.needsAttention.length} needs attention</span>
                  </button>
                )}
                {printerPill && (
                  <span className="flex items-center gap-1"><Printer className={`w-3 h-3 ${printerPill.tone}`} /><span className="hidden xl:inline">{printerPill.label}</span></span>
                )}
                <BrowserPrintBridge terminalToken={terminalToken} />
                <POSSoundChip />
                <div className="relative shrink-0">
                  <button
                    onClick={() => setShowBgPicker((v) => !v)}
                    title="Canvas background color"
                    className="flex items-center gap-1.5 text-[10px] text-gray-500 hover:text-gray-900 border border-gray-200 rounded-lg px-2 py-1.5 transition"
                  >
                    <span className="w-3.5 h-3.5 rounded border border-black/10" style={{ backgroundColor: posBgColor }} />
                    <span className="hidden xl:inline">Background</span>
                  </button>
                  {showBgPicker && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowBgPicker(false)} />
                      <div className="absolute right-0 top-10 z-50 w-72 bg-white border border-gray-200 rounded-2xl shadow-xl p-4">
                        <div className="text-[13px] font-bold text-gray-900">Canvas background</div>
                        <p className="text-[11px] text-gray-400 mt-0.5 mb-3">Saved to your account and synced to every terminal.</p>
                        <div className="grid grid-cols-6 gap-2">
                          {POS_BG_PRESETS.map(([name, hex]) => (
                            <button
                              key={hex}
                              title={name}
                              onClick={() => applyPosBg(hex)}
                              className={`aspect-square rounded-lg border transition hover:scale-110 ${posBgColor.toLowerCase() === hex.toLowerCase() ? 'ring-2 ring-offset-1 ring-red-500 border-white' : 'border-black/10'}`}
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-2.5 border-t border-gray-100 pt-3 mt-3">
                          <span className="text-[12px] font-semibold text-gray-700 flex-1">Custom color</span>
                          <span className="text-[11px] text-gray-400 font-mono">{posBgColor.toUpperCase()}</span>
                          <input
                            type="color"
                            value={/^#[0-9a-fA-F]{6}$/.test(posBgColor) ? posBgColor : '#ffffff'}
                            onChange={(e) => applyPosBg(e.target.value)}
                            className="w-9 h-8 rounded-lg border border-gray-200 bg-white cursor-pointer p-0.5"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
                <button
                  onClick={() => { try { localStorage.setItem('of_pos_layout', 'classic'); } catch (e) { /* ignore */ } window.location.search = '?pos=classic'; }}
                  className="shrink-0 text-[10px] text-gray-500 hover:text-gray-900 border border-gray-200 rounded-lg px-2 py-1.5 transition"
                  title="Switch back to the classic POS layout"
                >
                  Classic view
                </button>
              </div>
            </div>

            {offline.isOffline && offline.storageError && (
              <div className="mx-6 my-2 bg-red-600 text-white rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2 shrink-0">
                <AlertTriangle className="w-4 h-4 shrink-0" />{offline.storageError}
              </div>
            )}
            {scanFlash && (
              <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-green-500 text-white px-6 py-3 rounded-xl shadow-lg font-bold text-sm flex items-center gap-2 animate-bounce">
                <CheckCircle className="w-5 h-5" />Item Added to Cart
              </div>
            )}
            {scanError && (
              <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-red-500 text-white px-6 py-3 rounded-xl shadow-lg font-bold text-sm flex items-center gap-2">
                <X className="w-5 h-5" />{scanError}
              </div>
            )}

            <div className="pos-v2-noscroll flex-1 overflow-y-auto px-6 py-4">
              {filteredItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-500">
                  <ShoppingBag className="w-10 h-10 mb-2 opacity-30" /><p className="text-sm">No items found</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {filteredItems.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => hasOptions(item) ? setOptionItem(item) : addToCart(item)}
                      className="bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md hover:ring-2 hover:ring-blue-500 transition text-left group border border-gray-200"
                    >
                      {item.image_url ? (
                        <div className="relative h-28">
                          <img src={item.image_url} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition" />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                          <div className="absolute bottom-2 left-2.5 right-2.5">
                            <div className="font-semibold text-white text-xs truncate">{item.name}</div>
                            <div className="text-[10px] text-gray-200 mt-0.5">{currency} {item.base_price.toFixed(2)}</div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 h-28 flex flex-col justify-between">
                          <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center"><Utensils className="w-4 h-4 text-gray-400" /></div>
                          <div>
                            <div className="font-semibold text-gray-900 text-xs line-clamp-2">{item.name}</div>
                            <div className="text-gray-500 text-[10px] mt-0.5">{currency} {item.base_price.toFixed(2)}</div>
                          </div>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── V2 Right order ticket (reuses the classic white sidebar) ── */}
          <div className="w-80 lg:w-96 bg-white flex flex-col shrink-0 border-l border-gray-200">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="font-bold text-gray-900 text-sm">Select Table</h2>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => { loadTables(); setShowTableSelector(true); }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${selectedTable ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200'}`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  {selectedTable ? `Table ${selectedTable.table_number}` : 'Select Table'}
                </button>
                {selectedTable && (
                  <button
                    onClick={toggleNeedsBill}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${selectedTable.status === 'needs_bill' ? 'bg-amber-500 text-white border-amber-500' : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'}`}
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    {selectedTable.status === 'needs_bill' ? 'Clear Bill' : 'Needs Bill'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex border-b border-gray-200 shrink-0">
              {ORDER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 py-2.5 text-xs font-semibold transition ${activeTab === tab.id ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="px-4 py-3 border-b border-gray-200 shrink-0 max-h-[42vh] overflow-y-auto">
              <PosLoyaltyCustomer
                terminalToken={terminalToken}
                customer={loyaltyCustomer}
                subtotal={subtotal}
                currency={currency}
                disabled={offline.isOffline}
                onAttach={attachLoyaltyCustomer}
                onClear={clearLoyaltyCustomer}
              />
            </div>

            <div className="flex-1 overflow-y-auto min-h-0">
              {activeTab === 'check' && (
                <>
                  {cart.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                      <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-3"><ShoppingBag className="w-6 h-6 text-gray-300" /></div>
                      <p className="text-sm font-medium text-gray-500">No items in order</p>
                      <p className="text-xs text-gray-400 mt-1">Tap items to add them</p>
                    </div>
                  ) : (
                    <div className="p-4 space-y-2">
                      {cart.map((item) => (
                        <div key={item.key || item.menu_item_id} className="bg-gray-50 rounded-lg p-3 flex items-center gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-gray-900 text-xs font-medium truncate">{item.name}</p>
                            <p className={`text-[10px] ${item.override_reason ? 'text-amber-500' : 'text-gray-400'}`}>{currency} {item.price.toFixed(2)} × {item.quantity}</p>
                            {item.override_reason && (
                              <p className="text-amber-500 text-[10px] truncate">Adjusted · {item.override_reason}{item.override_authorized_by ? ` · ${item.override_authorized_by}` : ''}</p>
                            )}
                            {(item.variation || item.addons?.length > 0 || item.customizations?.length > 0) && (
                              <p className="text-gray-400 text-[10px] truncate">{[item.variation, ...(item.addons || []), ...(item.customizations || []).map((c) => c.option)].filter(Boolean).join(' • ')}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button onClick={() => updateQty(item.key || item.menu_item_id, -1)} className="w-6 h-6 rounded bg-gray-200 text-gray-700 flex items-center justify-center hover:bg-gray-300"><Minus className="w-3 h-3" /></button>
                            <span className="text-gray-900 text-xs font-semibold w-5 text-center">{item.quantity}</span>
                            <button onClick={() => updateQty(item.key || item.menu_item_id, 1)} className="w-6 h-6 rounded bg-gray-200 text-gray-700 flex items-center justify-center hover:bg-gray-300"><Plus className="w-3 h-3" /></button>
                          </div>
                          <button onClick={() => setOverrideLine(item)} className="text-amber-400 hover:text-amber-500 ml-1" title="Adjust price"><PencilLine className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setCart((prev) => prev.filter((c) => (c.key || c.menu_item_id) !== (item.key || item.menu_item_id)))} className="text-red-400 hover:text-red-600 ml-1"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      ))}
                      <div className="pt-3 mt-2 border-t border-gray-200 space-y-1">
                        <div className="flex justify-between text-xs"><span className="text-gray-500">Subtotal</span><span className="text-gray-900 font-medium">{currency} {subtotal.toFixed(2)}</span></div>
                        {discountAmount > 0 && (<div className="flex justify-between text-xs"><span className="text-green-600">Discount</span><span className="text-green-600 font-medium">−{currency} {discountAmount.toFixed(2)}</span></div>)}
                        {taxRate > 0 && (<div className="flex justify-between text-xs"><span className="text-gray-500">{terminalData.vendor_tax?.name || 'Tax'} ({taxRate}%)</span><span className="text-gray-900 font-medium">{currency} {taxAmount.toFixed(2)}</span></div>)}
                        {loyaltyCustomer && (
                          <div className="pt-2 mt-1 border-t border-gray-200">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-gray-600 flex items-center gap-1 min-w-0"><Star className="w-3 h-3 text-amber-500 shrink-0" /><span className="truncate">{loyaltyCustomer.name || 'Loyalty member'}</span></span>
                              <span className="text-gray-500 shrink-0 ml-2">{loyaltyCustomer.available_points} pts</span>
                            </div>
                            <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">{loyaltyPending > 0 ? `Will earn: ${loyaltyPending} points when paid` : 'Below the earning minimum'}</p>
                          </div>
                        )}
                        <div className="flex justify-between text-sm font-bold pt-1"><span className="text-gray-900">Total</span><span className="text-blue-600">{currency} {total.toFixed(2)}</span></div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'actions' && (
                <div className="p-4 space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-2">Order Type</p>
                    <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
                      {orderTypeOptions.map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => setOrderType(opt.value)}
                          className={`flex-1 flex flex-col items-center gap-1 py-2 rounded-md text-[10px] font-medium transition ${(selectedTable ? 'dine_in' : orderType) === opt.value ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}
                        >
                          <opt.icon className="w-3.5 h-3.5" />{opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-2">Table</p>
                    <button
                      onClick={() => { loadTables(); setShowTableSelector(true); }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg border transition text-xs ${selectedTable ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-gray-50 border-gray-200 text-gray-500'}`}
                    >
                      <span className="flex items-center gap-2"><Table2 className="w-3.5 h-3.5" />{selectedTable ? `Table ${selectedTable.table_number}` : 'Select a table'}</span>
                      {selectedTable && <CheckCircle className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-2">Quick Actions</p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setShowDiscountDialog(true)}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border text-xs font-medium transition ${discount ? 'bg-green-100 text-green-800 border-green-300' : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'}`}
                      >
                        <Percent className="w-3.5 h-3.5" />{discount ? `−${currency}${discountAmount.toFixed(2)}` : 'Discount'}
                      </button>
                      <button
                        onClick={handleSuspend}
                        disabled={cart.length === 0 || suspendLoading}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-xs font-medium hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        {suspendLoading ? (<span className="w-3.5 h-3.5 border-2 border-amber-300 border-t-amber-700 rounded-full animate-spin" />) : (<PauseCircle className="w-3.5 h-3.5" />)}Suspend
                      </button>
                    </div>
                    <button
                      onClick={() => setShowSuspended(true)}
                      className="w-full mt-2 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-gray-200 text-gray-600 text-xs font-medium hover:bg-gray-50 transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />Suspended Orders
                      {suspendedCount > 0 && (<span className="ml-1 bg-blue-600 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">{suspendedCount}</span>)}
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'guest' && (
                <div className="p-4 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-2">Customer Name</p>
                    <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Walk-in Customer" className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2.5 border border-gray-200 focus:border-blue-500 outline-none" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-2">Phone <span className="font-normal text-gray-400">— optional, earns loyalty points</span></p>
                    <input value={customerPhone} onChange={(e) => handleGuestPhoneChange(e.target.value)} inputMode="tel" placeholder="e.g. 416 555 0134" className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2.5 border border-gray-200 focus:border-blue-500 outline-none" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-2">Order Summary</p>
                    <div className="bg-gray-50 rounded-lg p-3 space-y-1">
                      <div className="flex justify-between text-xs"><span className="text-gray-500">Items</span><span className="text-gray-900">{cart.length}</span></div>
                      <div className="flex justify-between text-xs"><span className="text-gray-500">Subtotal</span><span className="text-gray-900">{currency} {subtotal.toFixed(2)}</span></div>
                      {discountAmount > 0 && (<div className="flex justify-between text-xs"><span className="text-green-600">Discount</span><span className="text-green-600">−{currency} {discountAmount.toFixed(2)}</span></div>)}
                      <div className="flex justify-between text-xs"><span className="text-gray-500">Tax</span><span className="text-gray-900">{currency} {taxAmount.toFixed(2)}</span></div>
                      <div className="flex justify-between text-sm font-bold pt-1 border-t border-gray-200"><span className="text-gray-900">Total</span><span className="text-blue-600">{currency} {total.toFixed(2)}</span></div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <PosCustomerDisplayPanel
                terminalToken={terminalToken}
                transactionId={clientOrderIdRef.current}
                items={cart}
                subtotal={subtotal}
                discountAmount={discountAmount}
                taxAmount={taxAmount}
                total={total}
                currency={currency}
                loyaltyCustomer={loyaltyCustomer}
                pendingPoints={loyaltyPending}
                offline={offline.isOffline}
                onCustomerAttached={attachLoyaltyCustomer}
                onSession={setDisplaySession}
              />
            )}

            <div className="p-4 border-t border-gray-200 space-y-2 shrink-0">
              <div className="flex gap-2">
                <button
                  onClick={() => { if (selectedTable?.has_open_check) { handleCheckout('cash'); } else { setShowPaymentDialog(true); } }}
                  disabled={cart.length === 0 || checkoutLoading}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-gray-300 text-gray-700 text-xs font-semibold hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <CreditCard className="w-3.5 h-3.5" />{selectedTable?.has_open_check ? 'Send to check' : 'Pay'}
                </button>
                <button
                  onClick={handleSuspend}
                  disabled={cart.length === 0 || suspendLoading}
                  title="Hold this order for later — no points are awarded while it is suspended"
                  className="px-3 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-700 text-xs font-semibold hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  {suspendLoading ? (<span className="w-3.5 h-3.5 border-2 border-amber-300 border-t-amber-700 rounded-full animate-spin" />) : (<PauseCircle className="w-3.5 h-3.5" />)}Suspend
                </button>
                <button
                  onClick={() => setShowSuspended(true)}
                  title="Suspended orders"
                  className="relative px-3 flex items-center justify-center py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {suspendedCount > 0 && (<span className="absolute -top-1.5 -right-1.5 bg-blue-600 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">{suspendedCount}</span>)}
                </button>
              </div>
              <button
                onClick={handleCheckout}
                disabled={cart.length === 0 || checkoutLoading}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-white font-bold text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition"
                style={{ backgroundColor: '#4a5568' }}
              >
                {checkoutLoading ? (<div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />) : (<><Send className="w-4 h-4" />Send</>)}
              </button>
            </div>
          </div>
        </div>

        {/* ── V2 Full-width footer nav ── */}
        <div className="flex items-center justify-around px-4 py-2 border-t border-gray-200 bg-white shrink-0">
          {navItems.map((item) => (
            <button
              key={item.label}
              onClick={item.onClick}
              className={`relative flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg transition ${item.active ? 'bg-amber-100 text-amber-700 ring-1 ring-amber-300' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'}`}
            >
              <item.icon className="w-4 h-4" />
              <span className={item.labelClassName || 'text-[9px] font-medium'}>{item.label}</span>
              {item.badge > 0 && (
                <span className={`absolute top-0 right-1 w-4 h-4 text-white text-[8px] font-bold rounded-full flex items-center justify-center ${item.badgeTone === 'amber' ? 'bg-amber-500' : 'bg-red-500'}`}>{item.badge}</span>
              )}
              {item.active && (<span className="absolute top-0 right-1 w-2 h-2 bg-green-400 rounded-full animate-pulse" />)}
            </button>
          ))}
        </div>

        {/* ── V2 shares all the same dialogs/modals ── */}
        <POSOrderCompleteModal order={lastOrder} isStandalone={isStandalone} receiptMessage={receiptQueueMessage()} onPrint={handlePrintReceipt} onClose={() => { setLastOrder(null); setReceiptQueue(null); }} />
        {showTableSelector && (
          <POSTableSelector
            tables={tables}
            selectedTable={selectedTable}
            currency={currency}
            onSelect={(table) => { setSelectedTable(table); if (table) setShowTableSelector(false); }}
            onOpenCheck={(table) => { setShowTableSelector(false); setChecksFocusTable(table.id); setShowOpenChecks(true); }}
            onClose={() => setShowTableSelector(false)}
          />
        )}
        <POSOrdersConsole open={showOrdersConsole} onOpenChange={setShowOrdersConsole} terminalToken={terminalToken} currency={currency} orders={consoleOrders} recent={consoleRecent} loading={consoleLoading} onRefresh={loadConsoleOrders} riders={consoleRiders} uberAvailable={consoleUberAvailable} />
        {showOpenChecks && (
          <POSOpenChecks terminalToken={terminalToken} currency={currency} vendorId={terminalData.vendor_id} offlineMode={offline.isOffline} isStandalone={isStandalone} focusTableId={checksFocusTable} onClose={() => { setShowOpenChecks(false); setChecksFocusTable(null); }} />
        )}
        {showSuspended && (<SuspendedSalesDialog terminalToken={terminalToken} currency={currency} onResume={handleResumeSale} onClose={() => setShowSuspended(false)} />)}
        {overrideLine && (<POSPriceOverrideDialog line={overrideLine} currency={currency} terminalToken={terminalToken} offline={offline.isOffline} onApply={applyPriceOverride} onClose={() => setOverrideLine(null)} />)}
        {optionItem && (<ItemCustomizationDialog item={optionItem} currency={currency} contentClassName="max-w-2xl" onAddToCart={(it, variation, selections) => { addToCart(it, variation, selections); setOptionItem(null); }} onClose={() => setOptionItem(null)} />)}
        {showPaymentDialog && (<PaymentDialog total={total} currency={currency} loading={checkoutLoading} onPay={handleCheckout} onClose={() => setShowPaymentDialog(false)} vendorId={terminalData.vendor_id} terminalToken={terminalToken} transactionId={clientOrderIdRef.current} isStandalone={isStandalone} offlineMode={offline.isOffline} />)}
        {showCamScan && (<CameraScannerDialog onDetected={handleBarcodeScan} onClose={() => setShowCamScan(false)} />)}
        {showDiscountDialog && (
          <DiscountDialog open={showDiscountDialog} onClose={() => setShowDiscountDialog(false)} onApply={setDiscount} currency={currency} currentDiscount={discount} subtotal={subtotal} terminalToken={terminalToken} items={cart} loyalty={loyalty} onLoyaltyApplied={setLoyalty} onLoyaltyCleared={() => setLoyalty(null)} loyaltyDisabled={offline.isOffline} />
        )}
        {showQueueDialog && (<OfflineQueueDialog queue={offline.queue} currency={currency} onRetry={offline.retryRecord} onResolve={offline.resolveRecord} onClose={() => setShowQueueDialog(false)} />)}
        {showPrinterSettings && (<PrinterSettings open={showPrinterSettings} onOpenChange={setShowPrinterSettings} user={{ ...terminalData, printer_config: printerConfig }} onSaved={(config) => setPrinterConfig(config)} />)}
      </div>
    );
  }

  return (
    <div className="h-screen flex bg-[#151c27] overflow-hidden">
      {/* ── Left Panel ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="flex items-center gap-4 px-6 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setEntryStage('start')}
              title="Change order type"
              className="w-8 h-8 rounded-lg bg-[#1e2735] border border-white/10 hover:border-blue-500 flex items-center justify-center overflow-hidden"
            >
              {terminalData.vendor_logo_url ? (
                <img
                  src={terminalData.vendor_logo_url}
                  alt={terminalData.vendor_name || 'Store'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-white font-bold text-xs">
                  {terminalData.terminal_name?.charAt(0) || 'P'}
                </span>
              )}
            </button>
            <div className="min-w-0">
              <p className="text-gray-400 text-[10px] truncate max-w-[160px]">
                {terminalData.vendor_name}
              </p>
              <h1 className="text-white font-bold text-sm whitespace-nowrap">
                {orderContextLabel}
              </h1>
            </div>
          </div>

          {/* Search */}
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items..."
                className="w-full bg-[#1e2735] text-white text-sm rounded-lg pl-9 pr-4 py-2 border border-white/10 focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          {/* Orders console trigger — the persistent shell's entry point, so the
              cashier reaches the live queue from anywhere without leaving the
              sale. Badge counts orders nobody has confirmed yet. */}
          <button
            onClick={() => { loadConsoleOrders(); setShowOrdersConsole(true); }}
            title="Live orders"
            className="relative flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2735] border border-white/10 hover:border-blue-500 text-gray-300 hover:text-white shrink-0 transition"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="text-[11px] font-semibold hidden lg:inline">Orders</span>
            {consoleNewCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                {consoleNewCount}
              </span>
            )}
          </button>

          {/* Status Indicators — real state only. The printer pill reflects
              the heartbeat-maintained Printer.status. No decorative "ready"
              chips. */}
          <div className="flex items-center gap-3 text-[10px] text-gray-400 shrink-0">
            {offline.isOffline && (
              <span
                className="flex items-center gap-1 text-red-400 font-semibold"
                title="No connection — cash sales queue on this till and sync automatically when the connection returns."
              >
                <CloudOff className="w-3 h-3" />
                <span className="hidden xl:inline">
                  Offline{offline.pendingCount > 0 ? ` — ${offline.pendingCount} queued` : ''}
                </span>
              </span>
            )}
            {offline.syncing && (
              <span className="flex items-center gap-1 text-blue-400">
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span className="hidden xl:inline">Syncing…</span>
              </span>
            )}
            {menuAgeLabel && (
              <span
                className={`flex items-center gap-1 ${menuAgeLabel.amber ? 'text-amber-400 font-semibold' : ''}`}
                title={menuAgeLabel.title}
              >
                <span className="hidden xl:inline">{menuAgeLabel.text}</span>
              </span>
            )}
            {offline.needsAttention.length > 0 && (
              <button
                onClick={() => setShowQueueDialog(true)}
                className="flex items-center gap-1 text-red-400 font-semibold"
                title="Offline orders rejected or repriced on sync — each needs a decision before it leaves this list."
              >
                <AlertTriangle className="w-3 h-3" />
                <span className="hidden xl:inline">{offline.needsAttention.length} needs attention</span>
              </button>
            )}
            {printerPill && (
              <span className="flex items-center gap-1">
                <Printer className={`w-3 h-3 ${printerPill.tone}`} />
                <span className="hidden xl:inline">{printerPill.label}</span>
              </span>
            )}
            <BrowserPrintBridge terminalToken={terminalToken} />
            {/* In-flow sound chip: the app-level alert provider renders no
                floating overlays on the POS, so the sound state lives here. */}
            <POSSoundChip />
          </div>
        </div>

        {/* Category Action Blocks */}
        <div className="px-6 py-3 flex flex-wrap gap-3 shrink-0">
          {/* All Items */}
          <button
            onClick={() => setActiveCategory('all')}
            className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 transition ${
              activeCategory === 'all'
                ? 'ring-2 ring-white ring-offset-2 ring-offset-[#151c27]'
                : ''
            }`}
            style={{ backgroundColor: '#2d3748' }}
          >
            <LayoutGrid className="w-5 h-5 text-white" />
            <div className="text-left">
              <p className="text-white font-semibold text-xs">All Items</p>
              <p className="text-white/60 text-[10px]">{menuItems.length} items</p>
            </div>
          </button>

          {sortedCategories.map((cat, idx) => {
            const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
            const isActive = activeCategory === cat.id;
            const count = menuItems.filter((i) => i.category_id === cat.id).length;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(isActive ? 'all' : cat.id)}
                className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 transition ${
                  isActive ? 'ring-2 ring-white ring-offset-2 ring-offset-[#151c27]' : ''
                }`}
                style={{ backgroundColor: color }}
              >
                <Utensils className="w-5 h-5 text-white" />
                <div className="text-left">
                  <p className="text-white font-semibold text-xs">{cat.name}</p>
                  <p className="text-white/70 text-[10px]">{count} items</p>
                </div>
              </button>
            );
          })}

          {/* Discounts */}
          <button
            onClick={() => setShowDiscountDialog(true)}
            className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 bg-[#38a169] transition ${
              discount ? 'ring-2 ring-white ring-offset-2 ring-offset-[#151c27]' : ''
            }`}
          >
            <Percent className="w-5 h-5 text-white" />
            <div className="text-left">
              <p className="text-white font-semibold text-xs">
                {discount ? `−${currency}${discountAmount.toFixed(2)}` : 'Discounts'}
              </p>
              <p className="text-white/70 text-[10px]">
                {discount ? discount.reason : 'Offers'}
              </p>
            </div>
          </button>

        </div>

        {/* Storage-full alarm: a till that silently stops queueing orders is
            the worst possible failure — block offline sales and say why. */}
        {offline.isOffline && offline.storageError && (
          <div className="mx-6 my-2 bg-red-600 text-white rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {offline.storageError}
          </div>
        )}

        {/* Scan Flash & Error Indicators */}
        {scanFlash && (
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-green-500 text-white px-6 py-3 rounded-xl shadow-lg font-bold text-sm flex items-center gap-2 animate-bounce">
            <CheckCircle className="w-5 h-5" />
            Item Added to Cart
          </div>
        )}
        {scanError && (
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-red-500 text-white px-6 py-3 rounded-xl shadow-lg font-bold text-sm flex items-center gap-2">
            <X className="w-5 h-5" />
            {scanError}
          </div>
        )}

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto px-6 pb-4">
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-500">
              <ShoppingBag className="w-10 h-10 mb-2 opacity-30" />
              <p className="text-sm">No items found</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() =>
                    hasOptions(item) ? setOptionItem(item) : addToCart(item)
                  }
                  className="bg-[#1e2735] rounded-xl overflow-hidden hover:ring-2 hover:ring-blue-500 transition text-left group border border-white/5"
                >
                  {item.image_url ? (
                    <div className="relative h-28">
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                      <div className="absolute bottom-2 left-2.5 right-2.5">
                        <div className="font-semibold text-white text-xs truncate">
                          {item.name}
                        </div>
                        <div className="text-[10px] text-gray-300 mt-0.5">
                          {currency} {item.base_price.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 h-28 flex flex-col justify-between">
                      <div className="w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center">
                        <Utensils className="w-4 h-4 text-gray-500" />
                      </div>
                      <div>
                        <div className="font-semibold text-white text-xs line-clamp-2">
                          {item.name}
                        </div>
                        <div className="text-gray-400 text-[10px] mt-0.5">
                          {currency} {item.base_price.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Navigation */}
        <div className="flex items-center justify-around px-4 py-2 border-t border-white/10 bg-[#1a212e] shrink-0">
          {navItems.map((item) => (
            <button
              key={item.label}
              onClick={item.onClick}
              className={`relative flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg transition ${
                item.active
                  ? 'bg-yellow-500/20 text-yellow-300 ring-1 ring-yellow-400'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span className={item.labelClassName || 'text-[9px] font-medium'}>{item.label}</span>
              {item.badge > 0 && (
                <span
                  className={`absolute top-0 right-1 w-4 h-4 text-white text-[8px] font-bold rounded-full flex items-center justify-center ${
                    item.badgeTone === 'amber' ? 'bg-amber-500' : 'bg-red-500'
                  }`}
                >
                  {item.badge}
                </span>
              )}
              {item.active && (
                <span className="absolute top-0 right-1 w-2 h-2 bg-green-400 rounded-full animate-pulse" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Right Sidebar (White) ── */}
      <div className="w-80 lg:w-96 bg-white flex flex-col shrink-0 border-l border-gray-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="font-bold text-gray-900 text-sm">Select Table</h2>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => { loadTables(); setShowTableSelector(true); }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                selectedTable
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              {selectedTable
                ? `Table ${selectedTable.table_number}`
                : 'Select Table'}
            </button>
            {selectedTable && (
              <button
                onClick={toggleNeedsBill}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                  selectedTable.status === 'needs_bill'
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                {selectedTable.status === 'needs_bill' ? 'Clear Bill' : 'Needs Bill'}
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 shrink-0">
          {ORDER_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-2.5 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Loyalty — permanently on the order screen, both Dine In and Take Out.
            Card scan or phone resolves the restaurant's existing customer record;
            an unknown number enrolls in one step. Points shown here are pending
            only; the order path credits them when the sale is paid. */}
        <div className="px-4 py-3 border-b border-gray-200 shrink-0 max-h-[42vh] overflow-y-auto">
          <PosLoyaltyCustomer
            terminalToken={terminalToken}
            customer={loyaltyCustomer}
            subtotal={subtotal}
            currency={currency}
            disabled={offline.isOffline}
            onAttach={attachLoyaltyCustomer}
            onClear={clearLoyaltyCustomer}
          />
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {activeTab === 'check' && (
            <>
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                  <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                    <ShoppingBag className="w-6 h-6 text-gray-300" />
                  </div>
                  <p className="text-sm font-medium text-gray-500">No items in order</p>
                  <p className="text-xs text-gray-400 mt-1">Tap items to add them</p>
                </div>
              ) : (
                <div className="p-4 space-y-2">
                  {cart.map((item) => (
                    <div
                      key={item.key || item.menu_item_id}
                      className="bg-gray-50 rounded-lg p-3 flex items-center gap-2"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-gray-900 text-xs font-medium truncate">
                          {item.name}
                        </p>
                        <p
                          className={`text-[10px] ${
                            item.override_reason ? 'text-amber-500' : 'text-gray-400'
                          }`}
                        >
                          {currency} {item.price.toFixed(2)} × {item.quantity}
                        </p>
                        {item.override_reason && (
                          <p className="text-amber-500 text-[10px] truncate">
                            Adjusted · {item.override_reason}
                            {item.override_authorized_by
                              ? ` · ${item.override_authorized_by}`
                              : ''}
                          </p>
                        )}
                        {(item.variation ||
                          item.addons?.length > 0 ||
                          item.customizations?.length > 0) && (
                          <p className="text-gray-400 text-[10px] truncate">
                            {[
                              item.variation,
                              ...(item.addons || []),
                              ...(item.customizations || []).map((c) => c.option),
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => updateQty(item.key || item.menu_item_id, -1)}
                          className="w-6 h-6 rounded bg-gray-200 text-gray-700 flex items-center justify-center hover:bg-gray-300"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-gray-900 text-xs font-semibold w-5 text-center">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQty(item.key || item.menu_item_id, 1)}
                          className="w-6 h-6 rounded bg-gray-200 text-gray-700 flex items-center justify-center hover:bg-gray-300"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        onClick={() => setOverrideLine(item)}
                        className="text-amber-400 hover:text-amber-500 ml-1"
                        title="Adjust price"
                      >
                        <PencilLine className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() =>
                          setCart((prev) =>
                            prev.filter(
                              (c) => (c.key || c.menu_item_id) !== (item.key || item.menu_item_id)
                            )
                          )
                        }
                        className="text-red-400 hover:text-red-600 ml-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {/* Totals */}
                  <div className="pt-3 mt-2 border-t border-gray-200 space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-500">Subtotal</span>
                      <span className="text-gray-900 font-medium">
                        {currency} {subtotal.toFixed(2)}
                      </span>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex justify-between text-xs">
                        <span className="text-green-600">Discount</span>
                        <span className="text-green-600 font-medium">
                          −{currency} {discountAmount.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {taxRate > 0 && (
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-500">
                          {terminalData.vendor_tax?.name || 'Tax'} ({taxRate}%)
                        </span>
                        <span className="text-gray-900 font-medium">
                          {currency} {taxAmount.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {loyaltyCustomer && (
                      <div className="pt-2 mt-1 border-t border-gray-200">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-gray-600 flex items-center gap-1 min-w-0">
                            <Star className="w-3 h-3 text-amber-500 shrink-0" />
                            <span className="truncate">
                              {loyaltyCustomer.name || 'Loyalty member'}
                            </span>
                          </span>
                          <span className="text-gray-500 shrink-0 ml-2">
                            {loyaltyCustomer.available_points} pts
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                          {loyaltyPending > 0
                            ? `Will earn: ${loyaltyPending} points when paid`
                            : 'Below the earning minimum'}
                        </p>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-bold pt-1">
                      <span className="text-gray-900">Total</span>
                      <span className="text-blue-600">
                        {currency} {total.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'actions' && (
            <div className="p-4 space-y-4">
              <div>
                <p className="text-xs font-semibold text-gray-700 mb-2">Order Type</p>
                <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
                  {orderTypeOptions.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setOrderType(opt.value)}
                      className={`flex-1 flex flex-col items-center gap-1 py-2 rounded-md text-[10px] font-medium transition ${
                        (selectedTable ? 'dine_in' : orderType) === opt.value
                          ? 'bg-white text-blue-600 shadow-sm'
                          : 'text-gray-500'
                      }`}
                    >
                      <opt.icon className="w-3.5 h-3.5" />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-gray-700 mb-2">Table</p>
                <button
                  onClick={() => { loadTables(); setShowTableSelector(true); }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg border transition text-xs ${
                    selectedTable
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : 'bg-gray-50 border-gray-200 text-gray-500'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Table2 className="w-3.5 h-3.5" />
                    {selectedTable
                      ? `Table ${selectedTable.table_number}`
                      : 'Select a table'}
                  </span>
                  {selectedTable && <CheckCircle className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div>
                <p className="text-xs font-semibold text-gray-700 mb-2">Quick Actions</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowDiscountDialog(true)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border text-xs font-medium transition ${
                      discount
                        ? 'bg-green-100 text-green-800 border-green-300'
                        : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                    }`}
                  >
                    <Percent className="w-3.5 h-3.5" />
                    {discount ? `−${currency}${discountAmount.toFixed(2)}` : 'Discount'}
                  </button>
                  <button
                    onClick={handleSuspend}
                    disabled={cart.length === 0 || suspendLoading}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-xs font-medium hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    {suspendLoading ? (
                      <span className="w-3.5 h-3.5 border-2 border-amber-300 border-t-amber-700 rounded-full animate-spin" />
                    ) : (
                      <PauseCircle className="w-3.5 h-3.5" />
                    )}
                    Suspend
                  </button>
                </div>
                <button
                  onClick={() => setShowSuspended(true)}
                  className="w-full mt-2 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-gray-200 text-gray-600 text-xs font-medium hover:bg-gray-50 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Suspended Orders
                  {suspendedCount > 0 && (
                    <span className="ml-1 bg-blue-600 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">
                      {suspendedCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'guest' && (
            <div className="p-4 space-y-3">
              <div>
                <p className="text-xs font-semibold text-gray-700 mb-2">Customer Name</p>
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in Customer"
                  className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2.5 border border-gray-200 focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-700 mb-2">
                  Phone <span className="font-normal text-gray-400">— optional, earns loyalty points</span>
                </p>
                <input
                  value={customerPhone}
                  onChange={(e) => handleGuestPhoneChange(e.target.value)}
                  inputMode="tel"
                  placeholder="e.g. 416 555 0134"
                  className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg px-3 py-2.5 border border-gray-200 focus:border-blue-500 outline-none"
                />
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-700 mb-2">Order Summary</p>
                <div className="bg-gray-50 rounded-lg p-3 space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">Items</span>
                    <span className="text-gray-900">{cart.length}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">Subtotal</span>
                    <span className="text-gray-900">
                      {currency} {subtotal.toFixed(2)}
                    </span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-xs">
                      <span className="text-green-600">Discount</span>
                      <span className="text-green-600">
                        −{currency} {discountAmount.toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">Tax</span>
                    <span className="text-gray-900">
                      {currency} {taxAmount.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold pt-1 border-t border-gray-200">
                    <span className="text-gray-900">Total</span>
                    <span className="text-blue-600">
                      {currency} {total.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Customer display QR — permanently in the order screen beside the
            payment controls, never behind a popup: closing a popup used to end
            the customer's session mid-sale. It lives until the transaction is
            paid or suspended, then a new transaction gets a fresh one. */}
        {cart.length > 0 && (
          <PosCustomerDisplayPanel
            terminalToken={terminalToken}
            transactionId={clientOrderIdRef.current}
            items={cart}
            subtotal={subtotal}
            discountAmount={discountAmount}
            taxAmount={taxAmount}
            total={total}
            currency={currency}
            loyaltyCustomer={loyaltyCustomer}
            pendingPoints={loyaltyPending}
            offline={offline.isOffline}
            onCustomerAttached={attachLoyaltyCustomer}
            onSession={setDisplaySession}
          />
        )}

        {/* Footer Buttons */}
        <div className="p-4 border-t border-gray-200 space-y-2 shrink-0">
          <div className="flex gap-2">
            <button
              onClick={() => {
                // A joined check takes no payment at ring time — the round
                // lands on the table's open bill, which settles (with
                // everything on it) from Table Checks. Skip the payment
                // dialog and send the round straight to the kitchen.
                if (selectedTable?.has_open_check) {
                  handleCheckout('cash');
                } else {
                  setShowPaymentDialog(true);
                }
              }}
              disabled={cart.length === 0 || checkoutLoading}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-gray-300 text-gray-700 text-xs font-semibold hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <CreditCard className="w-3.5 h-3.5" />
              {selectedTable?.has_open_check ? 'Send to check' : 'Pay'}
            </button>
            <button
              onClick={handleSuspend}
              disabled={cart.length === 0 || suspendLoading}
              title="Hold this order for later — no points are awarded while it is suspended"
              className="px-3 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-700 text-xs font-semibold hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              {suspendLoading ? (
                <span className="w-3.5 h-3.5 border-2 border-amber-300 border-t-amber-700 rounded-full animate-spin" />
              ) : (
                <PauseCircle className="w-3.5 h-3.5" />
              )}
              Suspend
            </button>
            <button
              onClick={() => setShowSuspended(true)}
              title="Suspended orders"
              className="relative px-3 flex items-center justify-center py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {suspendedCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-blue-600 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">
                  {suspendedCount}
                </span>
              )}
            </button>
          </div>
          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || checkoutLoading}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-white font-bold text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition"
            style={{ backgroundColor: '#4a5568' }}
          >
            {checkoutLoading ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Send className="w-4 h-4" />
                Send
              </>
            )}
          </button>
        </div>
      </div>

      {/* Order Success Modal */}
      <POSOrderCompleteModal
        order={lastOrder}
        isStandalone={isStandalone}
        receiptMessage={receiptQueueMessage()}
        onPrint={handlePrintReceipt}
        onClose={() => { setLastOrder(null); setReceiptQueue(null); }}
      />

      {/* Dialogs */}
      {showTableSelector && (
        <POSTableSelector
          tables={tables}
          selectedTable={selectedTable}
          currency={currency}
          onSelect={(table) => {
            setSelectedTable(table);
            if (table) setShowTableSelector(false);
          }}
          onOpenCheck={(table) => {
            // Tapping a table with an open check jumps straight to that
            // check — settle it or print the bill, never a second cart.
            setShowTableSelector(false);
            setChecksFocusTable(table.id);
            setShowOpenChecks(true);
          }}
          onClose={() => setShowTableSelector(false)}
        />
      )}
      <POSOrdersConsole
        open={showOrdersConsole}
        onOpenChange={setShowOrdersConsole}
        terminalToken={terminalToken}
        currency={currency}
        orders={consoleOrders}
        recent={consoleRecent}
        loading={consoleLoading}
        onRefresh={loadConsoleOrders}
        riders={consoleRiders}
        uberAvailable={consoleUberAvailable}
      />
      {showOpenChecks && (
        <POSOpenChecks
          terminalToken={terminalToken}
          currency={currency}
          vendorId={terminalData.vendor_id}
          offlineMode={offline.isOffline}
          isStandalone={isStandalone}
          focusTableId={checksFocusTable}
          onClose={() => {
            setShowOpenChecks(false);
            setChecksFocusTable(null);
          }}
        />
      )}
      {showSuspended && (
        <SuspendedSalesDialog
          terminalToken={terminalToken}
          currency={currency}
          onResume={handleResumeSale}
          onClose={() => setShowSuspended(false)}
        />
      )}
      {overrideLine && (
        <POSPriceOverrideDialog
          line={overrideLine}
          currency={currency}
          terminalToken={terminalToken}
          offline={offline.isOffline}
          onApply={applyPriceOverride}
          onClose={() => setOverrideLine(null)}
        />
      )}
      {optionItem && (
        <ItemCustomizationDialog
          item={optionItem}
          currency={currency}
          contentClassName="max-w-2xl"
          onAddToCart={(it, variation, selections) => {
            addToCart(it, variation, selections);
            setOptionItem(null);
          }}
          onClose={() => setOptionItem(null)}
        />
      )}
      {showPaymentDialog && (
        <PaymentDialog
          total={total}
          currency={currency}
          loading={checkoutLoading}
          onPay={handleCheckout}
          onClose={() => setShowPaymentDialog(false)}
          vendorId={terminalData.vendor_id}
          terminalToken={terminalToken}
          transactionId={clientOrderIdRef.current}
          isStandalone={isStandalone}
          offlineMode={offline.isOffline}
        />
      )}
      {showCamScan && (
        <CameraScannerDialog
          onDetected={handleBarcodeScan}
          onClose={() => setShowCamScan(false)}
        />
      )}
      {showDiscountDialog && (
        <DiscountDialog
          open={showDiscountDialog}
          onClose={() => setShowDiscountDialog(false)}
          onApply={setDiscount}
          currency={currency}
          currentDiscount={discount}
          subtotal={subtotal}
          terminalToken={terminalToken}
          items={cart}
          loyalty={loyalty}
          onLoyaltyApplied={setLoyalty}
          onLoyaltyCleared={() => setLoyalty(null)}
          // Reserve/commit needs the server: cash-only sales can still be
          // queued offline, a points redemption cannot.
          loyaltyDisabled={offline.isOffline}
        />
      )}
      {showQueueDialog && (
        <OfflineQueueDialog
          queue={offline.queue}
          currency={currency}
          onRetry={offline.retryRecord}
          onResolve={offline.resolveRecord}
          onClose={() => setShowQueueDialog(false)}
        />
      )}
      {showPrinterSettings && (
        <PrinterSettings
          open={showPrinterSettings}
          onOpenChange={setShowPrinterSettings}
          user={{ ...terminalData, printer_config: printerConfig }}
          onSaved={(config) => setPrinterConfig(config)}
        />
      )}
    </div>
  );
}