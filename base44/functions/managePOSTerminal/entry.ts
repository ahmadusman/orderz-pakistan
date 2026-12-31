// SDK 0.8.54: the udhaar tender reads the ledger with a paged filter, which
// returns HTTP 400 on 0.8.38. Do not downgrade this import.
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isEntitled, isAdminDisabled, resolvePlatformSettings } from '../../shared/planGating.ts';
import { expectedLineSubtotal } from '../../shared/orderPricing.ts';
import { revertClaim, commitReservation } from '../../shared/loyaltyReservation.ts';
import { claimPosRedemption } from '../../shared/posLoyalty.ts';
import { taxAmountFor } from '../../shared/taxCalc.ts';
import { generateToken } from '../../shared/orderToken.ts';
import { clearNeedsBillOnPayment } from '../../shared/clearNeedsBillOnPayment.ts';
import { occupyTableForOrder, LIVE_ORDER_STATUSES } from '../../shared/tableOccupancy.ts';
import { creditOrderPoints } from '../../shared/loyaltyEngine.ts';
import { validateGiftCardForSale, redeemGiftCardForSale, clearGiftCardAuth } from '../../shared/posGiftCard.ts';
import {
  generateQrToken,
  hashQrToken,
  signGuestSession,
  classifyGuestSession,
} from '../../shared/tablesideAuth.ts';
import { enqueueReceipts } from '../../shared/receiptQueue.ts';
import { kitchenPaymentVisible, kitchenPaymentQueryClause, failedPaymentWorkGate } from '../../shared/cardPending.ts';
import { ensurePosTillSession } from '../../shared/posTillSession.ts';
import { handlePrintBridgeAction } from './printBridge.ts';
import { generateTerminalToken, hashPin } from './posAuth.ts';
import { getVendor as resolveVendorById } from '../../shared/posTerminalAdmin.ts';
import { findTerminalByToken } from '../../shared/terminalLookup.ts';
import { posEntitlement } from '../../shared/posEntitlement.ts';
import { SUSPEND_ACTIONS, handleSuspendedAction } from './suspendedSales.ts';
import { CUSTOMER_DISPLAY_ACTIONS, handleCustomerDisplayAction } from './customerDisplay.ts';
import { handleVoidCheckLine } from './voidCheckLine.ts';
import { recordOverrideTrail } from './overrideTrail.ts';
import { setOrderStatus } from '../../shared/orderStatusWriter.ts';
import { fulfilmentOf } from '../../shared/fulfilment.ts';
import { legacySourceFor } from '../../shared/orderChannel.ts';
import { ORDERS_CONSOLE_ACTIONS, handleOrdersConsoleAction } from './ordersConsole.ts';
import {
  CREDIT_ACTIONS,
  handleCreditAction,
  resolveCreditTender,
  commitCreditCharge,
} from './credit.ts';
import { normalizePhone } from '../../shared/customerIdentity.ts';
import { handleGetOnlineOrders } from './onlineOrders.ts';
import {
  resolveGuestContext,
  findOpenCheck,
  freeAbandonedGuestTables,
  guestCheckView,
} from './guestSessionHelpers.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { action } = body;

    // ── Helpers ──
    // Terminal-token minting and PIN hashing live in ./posAuth.ts.

    // Cached (shared/terminalLookup): the till polls several actions every few
    // seconds, and a POSTerminal.filter() on each one is an entity_list call —
    // the budget a single open sale used to exhaust.
    async function findTerminal(token) {
      return findTerminalByToken(base44, token);
    }

    // One resolution shared with the dashboard (shared/posTerminalAdmin), so the
    // till and the dashboard can never disagree — and an admin-created listing's
    // UUID vendor id is never sent to the User collection as a record id.
    async function getVendor(vendorId) {
      return resolveVendorById(base44, vendorId);
    }

    // Reads the SAME effective settings the admin Feature Control panel shows.
    // Several admin surfaces create the 'main' record lazily, so duplicates can
    // exist; taking an arbitrary records[0] made the panel and this gate
    // disagree (admin sees POS enabled, the till is refused). Resolve them into
    // one object, newest write winning.
    async function getPlatformSettings() {
      const all = await base44.asServiceRole.entities.PlatformSettings.filter({
        setting_key: 'main',
      });
      return resolvePlatformSettings(all);
    }
    

    // Server-side POS entitlement gate. A client route guard is bypassable by
    // calling this function directly; this check ensures a vendor whose plan
    // does not include POS (All-in-One), or for whom an admin disabled POS,
    // cannot ring up sales or read POS data. Returns { ok, vendor?, response? }.
    //
    // The decision itself is cached per vendor (shared/posEntitlement): the till
    // calls this on every action — including the 3s display sync — and each
    // uncached check is up to three list() reads, the calls the platform caps.
    async function assertPOSEntitled(terminal) {
      const d = await posEntitlement(base44, terminal.vendor_id);
      if (!d.ok) {
        return {
          ok: false,
          response: Response.json({ error: d.error }, { status: d.status }),
        };
      }
      return { ok: true, vendor: d.vendor };
    }

    // ── Vendor-authenticated actions ──
    if (action === 'generate_token') {
      const user = await base44.auth.me();
      if (!user)
        return Response.json({ error: 'Unauthorized' }, { status: 401 });

      const psGen = await getPlatformSettings();
      // A vendor whose plan does not include POS cannot create a terminal.
      if (!isEntitled(user.subscription_package, 'pos', psGen))
        return Response.json(
          { error: 'Your plan does not include the POS system. Upgrade to All-in-One to create a POS terminal.' },
          { status: 403 },
        );
      if (isAdminDisabled(psGen, user.id, 'pos'))
        return Response.json(
          { error: 'The POS system is switched off for this restaurant by your platform administrator. Ask your admin to turn it back on under Admin → Feature Control.' },
          { status: 403 },
        );

      const token = generateTerminalToken();
      const terminal = await base44.asServiceRole.entities.POSTerminal.create({
        vendor_id: user.id,
        terminal_token: token,
        terminal_name: body.terminal_name || 'POS Terminal',
        terminal_type: body.terminal_type || 'counter',
        assigned_section: body.assigned_section || '',
        // Waiter tablets have no device-PIN activation step — their person-layer
        // is the staff PIN — so they are usable the moment the token exists.
        // POS tills keep the first-run device-PIN activation.
        is_activated: body.terminal_type === 'waiter',
        is_active: true,
      });
      return Response.json({
        success: true,
        terminal_id: terminal.id,
        token,
        terminal_name: terminal.terminal_name,
      });
    }

    if (action === 'list_terminals') {
      const user = await base44.auth.me();
      if (!user)
        return Response.json({ error: 'Unauthorized' }, { status: 401 });

      const terminals = await base44.asServiceRole.entities.POSTerminal.filter({
        vendor_id: user.id,
      });
      return Response.json({
        success: true,
        terminals: terminals.map((t) => ({
          id: t.id,
          terminal_token: t.terminal_token,
          terminal_name: t.terminal_name,
          terminal_type: t.terminal_type || 'counter',
          assigned_section: t.assigned_section || '',
          is_activated: t.is_activated,
          is_active: t.is_active,
          menu_filter_mode: t.menu_filter_mode || 'all',
          assigned_menu_item_ids: t.assigned_menu_item_ids || [],
          last_login_date: t.last_login_date,
          created_date: t.created_date,
        })),
      });
    }

    if (action === 'delete_terminal') {
      const user = await base44.auth.me();
      if (!user)
        return Response.json({ error: 'Unauthorized' }, { status: 401 });

      const terminal = await base44.asServiceRole.entities.POSTerminal.get(
        body.terminal_id
      );
      if (!terminal || terminal.vendor_id !== user.id)
        return Response.json({ error: 'Not found' }, { status: 404 });

      await base44.asServiceRole.entities.POSTerminal.delete(body.terminal_id);
      return Response.json({ success: true });
    }

    // ── Menu Item Assignment ──
    if (action === 'get_menu_assignment') {
      const user = await base44.auth.me();
      if (!user)
        return Response.json({ error: 'Unauthorized' }, { status: 401 });

      const terminal = await base44.asServiceRole.entities.POSTerminal.get(
        body.terminal_id
      );
      if (!terminal || terminal.vendor_id !== user.id)
        return Response.json({ error: 'Not found' }, { status: 404 });

      const [menuItems, categories] = await Promise.all([
        base44.asServiceRole.entities.MenuItem.filter({
          vendor_id: user.id,
        }),
        base44.asServiceRole.entities.Category.filter({
          vendor_id: user.id,
          is_active: true,
        }),
      ]);

      return Response.json({
        success: true,
        menu_filter_mode: terminal.menu_filter_mode || 'all',
        assigned_menu_item_ids: terminal.assigned_menu_item_ids || [],
        menu_items: menuItems.map((m) => ({
          id: m.id,
          name: m.name,
          base_price: m.base_price,
          image_url: m.image_url,
          category_id: m.category_id,
          is_available: m.is_available,
        })),
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
        })),
      });
    }

    if (action === 'update_menu_assignment') {
      const user = await base44.auth.me();
      if (!user)
        return Response.json({ error: 'Unauthorized' }, { status: 401 });

      const terminal = await base44.asServiceRole.entities.POSTerminal.get(
        body.terminal_id
      );
      if (!terminal || terminal.vendor_id !== user.id)
        return Response.json({ error: 'Not found' }, { status: 404 });

      await base44.asServiceRole.entities.POSTerminal.update(body.terminal_id, {
        menu_filter_mode: body.menu_filter_mode || 'all',
        assigned_menu_item_ids: body.assigned_menu_item_ids || [],
      });

      return Response.json({ success: true });
    }

    // ── Table QR secrets (vendor-session auth) ──
    // Minted lazily the first time the QR designer asks. Stored raw
    // (vendor-only via Table RLS; never in public projections) plus a hash
    // that doubles as the guest-session signing key. Regenerating a QR (a new
    // token) invalidates every outstanding guest session for that table.
    if (action === 'get_table_qr_codes') {
      const user = await base44.auth.me();
      if (!user)
        return Response.json({ error: 'Unauthorized' }, { status: 401 });

      // Admin view-as: the dashboard acts on the vendor it is viewing.
      const vendorId = user.role === 'admin' && body.vendor_id ? body.vendor_id : user.id;

      const tables = await base44.asServiceRole.entities.Table.filter({
        vendor_id: vendorId,
      });
      const out: any[] = [];
      for (const t of tables) {
        let token = t.qr_token;
        if (!token) {
          token = generateQrToken();
          await base44.asServiceRole.entities.Table.update(t.id, {
            qr_token: token,
            qr_token_hash: await hashQrToken(token),
          });
        }
        out.push({ id: t.id, table_number: t.table_number, token });
      }
      return Response.json({ success: true, tables: out });
    }

    // ── Public actions (token-based auth) ──
    if (action === 'check_token') {
      const { terminal_token } = body;
      if (!terminal_token)
        return Response.json({ error: 'Token required' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal) return Response.json({ exists: false });
      return Response.json({
        exists: true,
        is_activated: terminal.is_activated,
        // Waiter tablets have no activation step; the login UI treats a waiter
        // token as ready as soon as it exists.
        terminal_type: terminal.terminal_type || 'counter',
      });
    }

    if (action === 'activate') {
      const { terminal_token, pin } = body;
      if (!terminal_token || !pin || !/^\d{4}$/.test(pin))
        return Response.json(
          { error: 'Invalid token or PIN' },
          { status: 400 }
        );

      const terminal = await findTerminal(terminal_token);
      if (!terminal)
        return Response.json({ error: 'Invalid token' }, { status: 404 });
      if (terminal.is_activated)
        return Response.json(
          { error: 'Terminal already activated' },
          { status: 400 }
        );

      const salt = crypto.randomUUID();
      const pinHash = await hashPin(pin, salt);
      await base44.asServiceRole.entities.POSTerminal.update(terminal.id, {
        pin_hash: pinHash + ':' + salt,
        is_activated: true,
        device_info: body.device_info || '',
      });
      return Response.json({ success: true, terminal_id: terminal.id });
    }

    if (action === 'login') {
      const { terminal_token, pin } = body;
      if (!terminal_token || !pin)
        return Response.json(
          { error: 'Invalid credentials' },
          { status: 400 }
        );

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json(
          { error: 'Invalid token or not activated' },
          { status: 404 }
        );

      // Entitlement gate: a terminal created while entitled, then used after a
      // downgrade or an admin disabling POS, must not be able to log in.
      const entitled = await assertPOSEntitled(terminal);
      if (!entitled.ok) return entitled.response;

      const [storedHash, salt] = terminal.pin_hash.split(':');
      const inputHash = await hashPin(pin, salt);
      if (inputHash !== storedHash)
        return Response.json({ error: 'Invalid PIN' }, { status: 401 });

      await base44.asServiceRole.entities.POSTerminal.update(terminal.id, {
        last_login_date: new Date().toISOString(),
      });

      const vendor = entitled.vendor;

      // ── POS till-session bridge ──
      // The running POS is a cash drawer, so a till login IS a session start:
      // the shared module ensures this terminal exists as a Till (one per
      // terminal, matched by name) and that it has an open CashSession.
      // Best-effort — a cash-module failure must never block a till login.
      if (terminal.terminal_type !== 'waiter') {
        try {
          await ensurePosTillSession(base44, terminal, vendor);
        } catch { /* cash module is best-effort on login */ }
      }

      return Response.json({
        success: true,
        terminal_id: terminal.id,
        terminal_name: terminal.terminal_name,
        vendor_id: terminal.vendor_id,
        vendor_name: vendor?.vendor_store_name || 'Store',
        vendor_logo_url: vendor?.vendor_logo_url || '',
        vendor_currency: vendor?.vendor_currency || 'USD',
        vendor_tax: vendor?.vendor_tax || { name: 'Tax', percentage: 0 },
        tax_id: vendor?.tax_id || '',
        tax_id_label: vendor?.tax_id_label || '',
      });
    }

    if (action === 'get_pos_data') {
      const { terminal_token } = body;
      if (!terminal_token)
        return Response.json({ error: 'Token required' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json(
          { error: 'Invalid or inactive terminal' },
          { status: 404 }
        );

      const entitledPos = await assertPOSEntitled(terminal);
      if (!entitledPos.ok) return entitledPos.response;

      // ── Till-session rollover while the POS is running ──
      // A POS till stays logged in for days, so the login bridge alone left a
      // previous business day's session open: the dashboard warned about a
      // stale session the POS itself never showed, and the drawer never rolled
      // over. Re-running the same idempotent bridge on each data load fixes it
      // at the source — it closes any previous-day session (carrying its cash
      // forward) and opens today's; when today's session is already running it
      // returns immediately. Best-effort: the cash module must never block the
      // POS from loading its menu.
      if (terminal.terminal_type !== 'waiter') {
        try {
          await ensurePosTillSession(base44, terminal, entitledPos.vendor);
        } catch { /* cash module is best-effort */ }
      }

      const [allMenuItems, categories] = await Promise.all([
        base44.asServiceRole.entities.MenuItem.filter({
          vendor_id: terminal.vendor_id,
          is_available: true,
        }),
        base44.asServiceRole.entities.Category.filter({
          vendor_id: terminal.vendor_id,
          is_active: true,
        }),
      ]);
      const vendor = entitledPos.vendor;

      // POS v2 canvas background color (vendor-chosen, synced across terminals).
      // Stored on the PublicVendorProfile's free-form design_config. Default is
      // an elegant warm white. Best-effort: never block the POS from loading.
      let posBgColor = '#F7F6F3';
      try {
        let dconf = vendor?.design_config;
        if (!dconf) {
          const profs =
            await base44.asServiceRole.entities.PublicVendorProfile.filter({
              vendor_id: terminal.vendor_id,
            });
          dconf = profs?.[0]?.design_config;
        }
        if (dconf && typeof dconf.pos_bg_color === 'string' && dconf.pos_bg_color)
          posBgColor = dconf.pos_bg_color;
      } catch { /* fall back to default */ }

      // Filter menu items based on terminal's assignment config
      const menuItems =
        terminal.menu_filter_mode === 'selected' &&
        Array.isArray(terminal.assigned_menu_item_ids) &&
        terminal.assigned_menu_item_ids.length > 0
          ? allMenuItems.filter((m) =>
              terminal.assigned_menu_item_ids.includes(m.id)
            )
          : allMenuItems;

      return Response.json({
        success: true,
        // POS v2 light-theme canvas color (vendor-chosen, synced).
        pos_bg_color: posBgColor,
        // Server clock anchor: the offline queue stamps every order with a
        // server-corrected time so a wrong tablet clock cannot file sales into
        // the wrong business day (Day End corruption).
        server_now: new Date().toISOString(),
        // Full option structures — the same data the customer app and waiter
        // tablet price from. The till computes display prices from these;
        // create_pos_order re-audits every line against expectedLineSubtotal
        // (base + variation adjustment + option adjustments + addon prices)
        // resolved from the same stored menu data.
        menu_items: menuItems.map((m) => ({
          id: m.id,
          name: m.name,
          base_price: m.base_price,
          image_url: m.image_url,
          category_id: m.category_id,
          barcode: m.barcode,
          size_variations: m.size_variations || [],
          customization_groups: m.customization_groups || [],
          addons: m.addons || [],
          preferences: m.preferences || [],
        })),
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          sort_order: c.sort_order,
          image_url: c.image_url,
        })),
        vendor: {
          vendor_id: terminal.vendor_id,
          vendor_name: vendor?.vendor_store_name || 'Store',
          vendor_currency: vendor?.vendor_currency || 'USD',
          vendor_tax: vendor?.vendor_tax || { name: 'Tax', percentage: 0 },
          tax_id: vendor?.tax_id || '',
          tax_id_label: vendor?.tax_id_label || '',
        },
      });
    }

    // Save the vendor's chosen POS canvas background color. Persists to the
    // PublicVendorProfile's design_config so every terminal syncs it on next
    // get_pos_data. The terminal_token identifies the vendor; the entitlement
    // gate ensures only an active POS-entitled terminal can write it.
    if (action === 'set_pos_theme') {
      const { terminal_token, pos_bg_color } = body;
      if (!terminal_token)
        return Response.json({ error: 'Token required' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json(
          { error: 'Invalid or inactive terminal' },
          { status: 404 }
        );

      const entitledPos = await assertPOSEntitled(terminal);
      if (!entitledPos.ok) return entitledPos.response;

      const color =
        typeof pos_bg_color === 'string' ? pos_bg_color.trim() : '';
      if (!/^#[0-9a-fA-F]{6}$/.test(color))
        return Response.json(
          { error: 'Invalid color (expected #RRGGBB)' },
          { status: 400 }
        );

      const profs =
        await base44.asServiceRole.entities.PublicVendorProfile.filter({
          vendor_id: terminal.vendor_id,
        });
      const prof = profs?.[0];
      if (!prof)
        return Response.json(
          { error: 'Vendor profile not found' },
          { status: 404 }
        );

      const design_config = { ...(prof.design_config || {}), pos_bg_color: color };
      await base44.asServiceRole.entities.PublicVendorProfile.update(prof.id, {
        design_config,
      });

      return Response.json({ success: true, pos_bg_color: color });
    }

    if (action === 'get_tables') {
      const { terminal_token } = body;
      if (!terminal_token)
        return Response.json({ error: 'Token required' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json(
          { error: 'Invalid or inactive terminal' },
          { status: 404 }
        );

      const entitledTables = await assertPOSEntitled(terminal);
      if (!entitledTables.ok) return entitledTables.response;

      const tables = await base44.asServiceRole.entities.Table.filter({
        vendor_id: terminal.vendor_id,
        is_active: true,
      });

      // Scanned-but-abandoned tables lazily free (30 min, no open check).
      const resolvedTables = await freeAbandonedGuestTables(base44, tables);

      // The floor-plan marker must read the SAME definition of "open check"
      // as the Checks modal (get_open_checks) — the raw Table pointer alone
      // goes stale when an order ends outside POS settlement (online
      // tableside payment, dashboard cancel/complete), and then the marker
      // advertises a check that isn't there. Validate every pointer against
      // the live open set, self-heal the stale ones, and expose only valid
      // pointers so the marker and the tap handler can never disagree.
      const openChecks = await base44.asServiceRole.entities.Order.filter(
        {
          vendor_id: terminal.vendor_id,
          order_type: 'dine_in',
          payment_status: 'pending',
          status: { $in: ['pending', 'confirmed', 'preparing', 'ready', 'delivered'] },
        },
        '-created_date',
        100
      );
      const openCheckIds = new Set(openChecks.map((o: any) => o.id));
      const checkById = new Map(openChecks.map((o: any) => [o.id, o]));

      // A pointer is STALE only when its order has ENDED. A paid-but-still-live
      // dine-in sale (rung up and paid at the till up front) is a seated party:
      // its pointer is the seat marker that keeps the table occupied and that
      // the abandoned-scan sweep refuses to free, so it must survive.
      const endedCandidates = resolvedTables
        .filter((t) => t.current_order_id && !openCheckIds.has(t.current_order_id))
        .map((t) => t.current_order_id);
      let livePointerIds = new Set<string>();
      if (endedCandidates.length > 0) {
        const livePointers = await base44.asServiceRole.entities.Order
          .filter({
            id: { $in: endedCandidates },
            status: { $in: LIVE_ORDER_STATUSES },
          })
          .catch(() => []);
        livePointerIds = new Set((livePointers || []).map((o: any) => o.id));
      }

      for (const t of resolvedTables) {
        if (
          t.current_order_id &&
          !openCheckIds.has(t.current_order_id) &&
          !livePointerIds.has(t.current_order_id)
        ) {
          // Stale pointer — release it (also unblocks guest auto-free, which
          // refuses to free any table that still carries a check pointer).
          try {
            await base44.asServiceRole.entities.Table.update(t.id, {
              current_order_id: null,
              last_guest_ping: null,
            });
            t.current_order_id = null;
          } catch { /* best-effort self-heal */ }
        }
      }

      // Active reservations so the floor plan can flag reserved tables. We take
      // today + tomorrow in UTC to cover the vendor's local day near midnight;
      // the POS formats the date/time in its own locale.
      const resDates = [new Date(), new Date(Date.now() + 86400000)].map((d) => d.toISOString().slice(0, 10));
      let reservations: any[] = [];
      try {
        reservations = await base44.asServiceRole.entities.TableReservation.filter({
          vendor_id: terminal.vendor_id,
          date: { $in: resDates },
          status: { $in: ['pending', 'confirmed'] },
        });
      } catch { reservations = []; }
      const resByTableId = new Map<string, any>();
      const resByNumber = new Map<string, any>();
      const keepEarliest = (map: Map<string, any>, key: string, r: any) => {
        if (!key) return;
        const ex = map.get(key);
        const rk = `${r.date} ${r.time}`;
        const ek = ex ? `${ex.date} ${ex.time}` : '';
        if (!ex || rk < ek) map.set(key, r);
      };
      for (const r of (Array.isArray(reservations) ? reservations : [])) {
        if (r.table_id) keepEarliest(resByTableId, String(r.table_id), r);
        if (r.table_number) keepEarliest(resByNumber, String(r.table_number), r);
      }

      return Response.json({
        success: true,
        tables: resolvedTables.map((t) => {
          const resv = resByTableId.get(String(t.id)) || resByNumber.get(String(t.table_number)) || null;
          return ({
          id: t.id,
          table_number: t.table_number,
          capacity: t.capacity,
          location: t.location,
          status: t.status,
          // An active reservation for this table (today/tomorrow). The POS shows
          // a "Reserved" marker with the time; it does not block seating.
          reserved: !!resv,
          reservation_time: resv?.time || null,
          reservation_date: resv?.date || null,
          reservation_name: resv?.customer_name || null,
          reservation_guests: resv?.guests || null,
          // The open-check pointer: tapping a table with this set must open
          // its check, never start a second cart on the same bill.
          current_order_id: t.current_order_id || null,
          // Whether that pointer is an OPEN (unpaid) check — only then does a
          // ring-up join it instead of taking payment. A pointer to a paid-but
          // still-seated order (a dine-in sale paid up front) is a seat marker,
          // not a bill.
          has_open_check: !!t.current_order_id && openCheckIds.has(t.current_order_id),
          // Running total of that open check, so the floor-plan tile shows
          // what the table owes without opening the checks modal.
          check_total: checkById.get(t.current_order_id)?.total_amount ?? null,
          });
        })
      });
    }

    // Held sales (suspend / list / resume / discard) — logic in ./suspendedSales.ts.
    // A suspended sale is never paid, so it never earns points.
    if (SUSPEND_ACTIONS.has(action)) {
      return await handleSuspendedAction({
        base44, action, body, findTerminal, assertPOSEntitled, round2,
      });
    }

    // Customer-facing display (the QR on the order screen) — logic in
    // ./customerDisplay.ts. The customer watches the live transaction and can
    // attach their own rewards card; the session ends the moment the sale is
    // paid, suspended or replaced.
    if (CUSTOMER_DISPLAY_ACTIONS.has(action)) {
      return await handleCustomerDisplayAction({
        base44, action, body, findTerminal, assertPOSEntitled,
      });
    }

    // Orders console (POS slide-over) — logic in ./ordersConsole.ts.
    if (ORDERS_CONSOLE_ACTIONS.has(action)) {
      return await handleOrdersConsoleAction({
        base44, action, body, findTerminal, assertPOSEntitled,
      });
    }

    // Udhaar / credit at the till — logic in ./credit.ts.
    if (CREDIT_ACTIONS.has(action)) {
      return await handleCreditAction({
        base44, action, body, findTerminal, assertPOSEntitled,
      });
    }

    // The till's online-orders list — logic in ./onlineOrders.ts.
    if (action === 'get_online_orders') {
      return await handleGetOnlineOrders({ base44, body, findTerminal, assertPOSEntitled });
    }

    // ── Open table checks (POS) ──
    // The identical open-check query the waiter tablet uses, surfaced on the
    // till so a check opened by a waiter OR a guest's table QR can be settled
    // in place — one Order, one billing record, never a second ring-up.
    if (action === 'get_open_checks') {
      const { terminal_token } = body;
      if (!terminal_token)
        return Response.json({ error: 'Token required' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json(
          { error: 'Invalid or inactive terminal' },
          { status: 404 }
        );

      const entitledChecks = await assertPOSEntitled(terminal);
      if (!entitledChecks.ok) return entitledChecks.response;

      const checks = await base44.asServiceRole.entities.Order.filter(
        {
          vendor_id: terminal.vendor_id,
          order_type: 'dine_in',
          payment_status: 'pending',
          status: { $in: ['pending', 'confirmed', 'preparing', 'ready', 'delivered'] },
        },
        '-created_date',
        100
      );

      // Join the live table status so the till can surface bill-requested
      // checks first — a table flagged needs_bill is the cashier's queue.
      const vendorTables = await base44.asServiceRole.entities.Table.filter({
        vendor_id: terminal.vendor_id,
      });
      const tableStatusById = new Map(vendorTables.map((t: any) => [t.id, t.status]));

      const projected = checks.map((o: any) => ({
        id: o.id,
        order_number: o.order_number,
        table_id: o.table_id,
        table_number: o.table_number,
        status: o.status,
        source: o.source,
        staff_name: o.staff_name,
        items: o.items || [],
        voided_lines: o.voided_lines || [],
        subtotal: o.subtotal,
        tax_amount: o.tax_amount,
        total_amount: o.total_amount,
        notes: o.notes || '',
        created_date: o.created_date,
        table_status: tableStatusById.get(o.table_id) || null,
        needs_bill: tableStatusById.get(o.table_id) === 'needs_bill',
        awaiting_confirmation: !!o.awaiting_confirmation,
      }));
      // Bill-requested checks float to the top of the cashier's list, then
      // checks still waiting for staff confirmation — both are action items.
      projected.sort(
        (a: any, b: any) =>
          Number(b.needs_bill) - Number(a.needs_bill) ||
          Number(b.awaiting_confirmation) - Number(a.awaiting_confirmation)
      );

      return Response.json({ success: true, checks: projected });
    }

    // Settle an open check at the till: pay the existing Order in place.
    // This is the one path that closes a table check — after it, the guest
    // session is dead (its check no longer exists), the table's bill flag
    // clears, the check pointer releases, and the table stays occupied for
    // staff to clear when the guests actually leave.
    if (action === 'settle_check') {
      const { terminal_token, order_id, payment_method, split_payment, gift_card_code, customer_phone } = body;
      if (!terminal_token || !order_id)
        return Response.json({ error: 'Missing required fields' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json(
          { error: 'Invalid or inactive terminal' },
          { status: 404 }
        );

      const entitledSettle = await assertPOSEntitled(terminal);
      if (!entitledSettle.ok) return entitledSettle.response;
      const vendor = entitledSettle.vendor;

      const order = await getFreshOrder(order_id);
      if (!order || order.vendor_id !== terminal.vendor_id)
        return Response.json({ error: 'Check not found for this store' }, { status: 404 });
      if (order.payment_status !== 'pending' || order.status === 'cancelled')
        return Response.json({ error: 'This check is no longer open' }, { status: 409 });

      const method = ['cash', 'card', 'split', 'gift_card'].includes(payment_method)
        ? payment_method
        : 'cash';

      // The phone keyed at settlement, or one already carried by the check
      // (a till ring-up or waiter order stamped it). Loyalty is credited ONCE
      // for the whole paid check below — the same idempotent engine online
      // orders use, so a retried or duplicate settle can never credit twice.
      const settlePhone = (customer_phone || order.customer_phone || '').toString().trim();

      // Gift-card settlement validates exactly like a till ring-up: same store
      // (or multi-branch), active, unexpired, and enough balance for the full
      // check. The redemption itself happens after the order is marked paid.
      let giftCard: any = null;
      if (method === 'gift_card') {
        const gcCheck = await validateGiftCardForSale(base44, {
          vendor_id: terminal.vendor_id,
          code: gift_card_code,
          amount: order.total_amount,
          terminal_id: terminal.id,
        });
        if (!gcCheck.ok) {
          return Response.json({ error: gcCheck.error }, { status: gcCheck.status });
        }
        giftCard = gcCheck.card;
      }

      // Paid + completed in ONE write through the canonical writer: a settled
      // dine-in check is served AND paid, so it lands on the board as done.
      await setOrderStatus({
        base44: base44.asServiceRole,
        order,
        toStatus: 'delivered',
        actor: { name: order.staff_name || 'POS', type: 'pos' },
        reason: 'check settled',
        force: true,
        patch: {
          payment_status: 'paid',
          payment_method: method,
          amount_paid: Number(order.total_amount) || 0,
          // A phone keyed at settlement is kept on the check, so the customer's
          // card shows this sale and a later re-read never loses the identity.
          ...(settlePhone && settlePhone !== order.customer_phone
            ? { customer_phone: settlePhone }
            : {}),
        },
      });

      // ── Loyalty earning (table / waiter check) ──
      // The check is PAID now: credit the whole check once, on the subtotal.
      // Best-effort — loyalty never blocks a settlement.
      let loyalty: any = null;
      if (settlePhone) {
        try {
          loyalty = await creditOrderPoints(base44, {
            vendor_id: terminal.vendor_id,
            customer_phone: settlePhone,
            customer_name: order.customer_name || '',
            subtotal: Number(order.subtotal) || 0,
            order_id: order.id,
            order_number: order.order_number,
          });
        } catch { /* non-critical */ }
      }

      // Table bookkeeping: shared post-payment bill-flag helper, then release
      // the check pointer and stop the guest-occupancy ping — from here on,
      // only staff clear the table. The table stays 'occupied': guests may
      // still be seated.
      if (order.table_id) {
        await clearNeedsBillOnPayment(base44, terminal.vendor_id, order.table_id, order.id);
        try {
          await base44.asServiceRole.entities.Table.update(order.table_id, {
            current_order_id: null,
            last_guest_ping: null,
          });
        } catch { /* best-effort */ }
      }

      // Gift-card redemption — mirrors the till ring-up path exactly, filed
      // only after the check is marked paid so a failed payment never debits.
      const giftCardResult = giftCard
        ? await redeemGiftCardForSale(base44, {
            card: giftCard,
            vendor_id: terminal.vendor_id,
            vendor_name: vendor?.vendor_store_name,
            order_id: order.id,
            order_number: order.order_number,
            amount: order.total_amount,
            processed_by: terminal.terminal_name,
            notes: 'Redeemed settling a table check at the POS',
          })
        : null;
      // Consume the display PIN approval so it can't be replayed on a later sale.
      if (giftCardResult) await clearGiftCardAuth(base44, terminal.id);

      // Receipt + drawer kick, identical rules to a till ring-up. A split
      // counts as cash for the drawer whenever any cash portion was taken.
      const receiptResult = await enqueueReceipts(base44, {
        vendorId: terminal.vendor_id,
        order: await getFreshOrder(order_id),
        event: 'payment_completed',
        triggeredBy: 'pos',
        paymentMethod: method,
        hasCash: method === 'cash' || (method === 'split' && Number((split_payment || {}).cash || 0) > 0),
        taxId: vendor?.tax_id || '',
        taxIdLabel: vendor?.tax_id_label || '',
        actor: { id: terminal.id, full_name: terminal.terminal_name || 'POS Terminal' },
      });

      return Response.json({
        success: true,
        order: await getFreshOrder(order_id),
        gift_card: giftCardResult,
        drawer: receiptResult.drawer,
        loyalty,
      });
    }

    // ── Gift-card PIN: put the pad on the customer display ──
    // The till asks the customer to approve spending this card. We validate the
    // card (balance/scope) WITHOUT the PIN gate here, then push a pad to the
    // terminal's live display. The customer approves on their screen; the sale
    // commits only once approved (validateGiftCardForSale enforces that).
    if (action === 'giftcard_pin_request') {
      const { terminal_token, code, amount } = body;
      if (!terminal_token || !code) return Response.json({ error: 'Missing required fields' }, { status: 400 });
      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      const chk = await validateGiftCardForSale(base44, { vendor_id: terminal.vendor_id, code, amount: Number(amount) || 0 });
      if (!chk.ok) return Response.json({ error: chk.error }, { status: chk.status });
      const card = chk.card;
      const hasPin = !!(card.gift_pin_set && card.gift_pin_hash);

      const ent = base44.asServiceRole.entities.CustomerDisplaySession;
      const liveRaw = await ent.filter({ terminal_id: terminal.id, status: 'live' });
      const now = Date.now();
      const session = (Array.isArray(liveRaw) ? liveRaw : [])
        .filter((s: any) => !s.expires_at || new Date(s.expires_at).getTime() > now)
        .sort((a: any, b: any) => new Date(b.created_date || 0).getTime() - new Date(a.created_date || 0).getTime())[0];
      if (!session) return Response.json({ error: 'Open the customer display for this terminal first.', no_display: true }, { status: 409 });

      await ent.update(session.id, {
        giftcard_auth: {
          card_id: card.id,
          code: card.code,
          customer_name: card.customer_name || '',
          amount: Number(amount) || 0,
          currency: card.currency || '',
          status: hasPin ? 'awaiting_pin' : 'awaiting_enrollment',
          needs_enrollment: !hasPin,
          attempts_left: 5,
          locked_until: '',
          expires_at: new Date(now + 5 * 60 * 1000).toISOString(),
        },
      });
      return Response.json({ success: true, needs_pin: true, code: card.code, current_balance: card.current_balance, currency: card.currency });
    }

    // The till polls this until the customer has approved on the display.
    if (action === 'giftcard_pin_status') {
      const { terminal_token, code } = body;
      if (!terminal_token) return Response.json({ error: 'Missing required fields' }, { status: 400 });
      const terminal = await findTerminal(terminal_token);
      if (!terminal) return Response.json({ error: 'Invalid terminal' }, { status: 404 });
      const wanted = String(code || '').trim().toUpperCase();
      const ent = base44.asServiceRole.entities.CustomerDisplaySession;
      const liveRaw = await ent.filter({ terminal_id: terminal.id, status: 'live' });
      const sessions = (Array.isArray(liveRaw) ? liveRaw : [])
        .sort((a: any, b: any) => new Date(b.created_date || 0).getTime() - new Date(a.created_date || 0).getTime());
      const ga = sessions.map((s: any) => s.giftcard_auth).find((g: any) => g && g.code === wanted);
      return Response.json({ success: true, status: ga?.status || 'none', attempts_left: ga?.attempts_left ?? null });
    }

    // ── Sell a gift card at the till (cash) ──
    // Issue a new card, record the cash in the drawer, and optionally email it.
    if (action === 'sell_gift_card') {
      const { terminal_token, amount, customer_email, customer_name, gift_message, sender_name, expiry_date, send_email, currency } = body;
      if (!terminal_token) return Response.json({ error: 'Missing required fields' }, { status: 400 });
      const amt = Number(amount) || 0;
      if (amt <= 0) return Response.json({ error: 'Enter an amount greater than 0.' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });
      const entitled = await assertPOSEntitled(terminal);
      if (!entitled.ok) return entitled.response;
      const vendor = entitled.vendor;
      const vendorName = vendor?.vendor_store_name || 'Store';
      const cur = String(currency || vendor?.currency || 'PKR');

      const makeCode = () => {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let c = '';
        for (let g = 0; g < 3; g++) {
          for (let i = 0; i < 4; i++) c += chars.charAt(Math.floor(Math.random() * chars.length));
          if (g < 2) c += '-';
        }
        return c;
      };
      let code = makeCode();
      for (let tries = 0; tries < 5; tries++) {
        const ex = await base44.asServiceRole.entities.GiftCard.filter({ code });
        if (!(Array.isArray(ex) ? ex : []).length) break;
        code = makeCode();
      }

      const card = await base44.asServiceRole.entities.GiftCard.create({
        vendor_id: terminal.vendor_id,
        vendor_name: vendorName,
        code,
        initial_balance: amt,
        current_balance: amt,
        currency: cur,
        status: 'active',
        expiry_date: expiry_date || null,
        is_multi_branch: true,
        customer_name: customer_name || '',
        customer_email: customer_email || '',
        customer_phone: '',
        design_template: 'classic',
        notes: 'Sold at POS (cash)',
        total_redemed: 0,
      });
      await base44.asServiceRole.entities.GiftCardTransaction.create({
        gift_card_id: card.id,
        gift_card_code: code,
        vendor_id: terminal.vendor_id,
        vendor_name: vendorName,
        order_id: null,
        order_number: null,
        transaction_type: 'issuance',
        amount: amt,
        balance_after: amt,
        processed_by: terminal.terminal_name,
        customer_name: customer_name || '',
        notes: 'Gift card sold at POS (cash)',
      });

      // Cash into the drawer so day-end reconciles.
      try {
        const sessions = await base44.asServiceRole.entities.CashSession.filter({ vendor_id: terminal.vendor_id, status: 'open' });
        const s = (Array.isArray(sessions) ? sessions : [])[0];
        await base44.asServiceRole.entities.CashMovement.create({
          vendor_id: terminal.vendor_id,
          session_id: s?.id || null,
          till_id: s?.till_id || null,
          till_name: s?.till_name || null,
          type: 'paid_in',
          direction: 'in',
          amount: amt,
          category: 'gift_card_sale',
          note: `Gift card ${code} sold`,
          actor_id: terminal.id,
          actor_name: terminal.terminal_name || 'POS',
          business_day_start: new Date().toISOString(),
        });
      } catch { /* drawer is best-effort; the card and transaction still stand */ }

      // Optional email to the recipient.
      let emailed = false;
      let email_error = '';
      if (send_email) {
        const to = String(customer_email || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
          email_error = 'No valid email address, so nothing was sent.';
        } else {
          try {
            const fromLine = sender_name ? `${sender_name} has sent you a gift card for ${vendorName}!` : `You've received a gift card for ${vendorName}!`;
            const body2 =
              `Hi ${customer_name || 'there'},\n\n` +
              `${fromLine}${gift_message ? `\n\n"${gift_message}"` : ''}\n\n` +
              `Gift card code:\n${code}\n\n` +
              `Value: ${cur} ${amt}\n\n` +
              `How to use it:\n• Online: enter the code at checkout.\n• In store: show the code at the counter.\n\n` +
              `Enjoy!\n${vendorName}`;
            await base44.asServiceRole.integrations.Core.SendEmail({ to, subject: `Your gift card for ${vendorName} 🎁`, body: body2 });
            emailed = true;
          } catch (e: any) {
            email_error = e?.message || 'The card was created but the email could not be sent.';
          }
        }
      }

      return Response.json({ success: true, code, current_balance: amt, currency: cur, emailed, email_error });
    }

    if (action === 'update_order_status') {
      const { terminal_token, order_id, status } = body;
      if (!terminal_token || !order_id || !status)
        return Response.json(
          { error: 'Missing required fields' },
          { status: 400 }
        );

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json(
          { error: 'Invalid or inactive terminal' },
          { status: 404 }
        );

      const entitledUpd = await assertPOSEntitled(terminal);
      if (!entitledUpd.ok) return entitledUpd.response;

      // The failed-payment work gate, server-side: a declined order is never
      // advanced from the till until an acknowledgement cleared payment_status
      // (mirrors updateOrderStatus set_status). Load the order to gate it and
      // to prove it belongs to this terminal's store.
      const order: any = await base44.asServiceRole.entities.Order.get(order_id);
      if (!order || order.vendor_id !== terminal.vendor_id)
        return Response.json({ error: 'Order not found' }, { status: 404 });
      const failedGate = failedPaymentWorkGate(order, status);
      if (failedGate) return Response.json({ error: failedGate.error }, { status: 409 });

      // The single writer — validation, the transition hooks (table release,
      // loyalty clawback on cancel, Uber dispatch on ready) and the audit trail
      // are the same here as on the dashboard. The till is just another channel.
      await setOrderStatus({
        base44: base44.asServiceRole,
        order,
        toStatus: status,
        actor: {
          id: terminal.id,
          name: terminal.terminal_name || 'POS Terminal',
          type: 'pos',
        },
        sideEffects: true,
      });
      return Response.json({ success: true });
    }

    if (action === 'set_table_status') {
      // POS terminals authenticate with a token, not a vendor session, and the
      // Table RLS blocks direct client writes — so status changes from the POS
      // (e.g. flagging a table "needs bill") go through this service-role
      // action, which validates the table belongs to this terminal's store.
      const { terminal_token, table_id, status } = body;
      const ALLOWED_TABLE_STATUSES = ['available', 'occupied', 'reserved', 'cleaning', 'needs_bill'];
      if (!terminal_token || !table_id || !ALLOWED_TABLE_STATUSES.includes(status))
        return Response.json({ error: 'Missing or invalid fields' }, { status: 400 });

      // Dual-auth, mirroring findWaiterTerminal: a waiter tablet legitimately
      // changes table status (seated / needs bill / cleared) without the
      // device-PIN activation step, which is a POS till concept. Waiter
      // tokens route through the waiter entitlement; till tokens keep the
      // activated + POS-entitled path.
      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_active)
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      if (terminal.terminal_type === 'waiter') {
        const entitledWaiter = await assertWaiterEntitled(terminal);
        if (!entitledWaiter.ok) return entitledWaiter.response;
      } else {
        if (!terminal.is_activated)
          return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });
        const entitledStatus = await assertPOSEntitled(terminal);
        if (!entitledStatus.ok) return entitledStatus.response;
      }

      const vendorTables = await base44.asServiceRole.entities.Table.filter(
        { vendor_id: terminal.vendor_id }
      );
      const table = vendorTables.find((t: any) => t.id === table_id);
      if (!table)
        return Response.json({ error: 'Table not found for this store' }, { status: 404 });

      // Freeing a table ends every outstanding QR guest session for it: bump
      // the session epoch so tokens signed earlier are refused from now on.
      // Any staff status change also ends the paid-but-uncleared state —
      // staff are actively managing this table (seating, cleaning, freeing).
      const updates: any = { status, bill_closed_at: null };
      if (status === 'available') {
        updates.guest_session_epoch = (table.guest_session_epoch || 0) + 1;
      }
      await base44.asServiceRole.entities.Table.update(table_id, updates);
      return Response.json({ success: true, status });
    }

    // ── Confirm a table-QR guest's first order (staff-only) ──
    // A guest-opened check with awaiting_confirmation holds its lines unfired:
    // nothing reaches the kitchen until staff at the table confirm. The guest
    // path can NEVER call this — it requires a terminal token (POS till, or a
    // waiter tablet + staff PIN) — so an order placed from a saved QR link
    // away from the restaurant is never silently confirmed or cooked.
    if (action === 'confirm_check') {
      const { terminal_token, staff_pin, order_id } = body;
      if (!terminal_token || !order_id)
        return Response.json({ error: 'Missing required fields' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_active)
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      let confirmer: any = null;
      if (terminal.terminal_type === 'waiter') {
        if (!staff_pin)
          return Response.json({ error: 'Staff PIN required' }, { status: 400 });
        const entitledConfirm = await assertWaiterEntitled(terminal);
        if (!entitledConfirm.ok) return entitledConfirm.response;
        confirmer = await findStaffByPin(terminal.vendor_id, staff_pin);
        if (!confirmer)
          return Response.json({ error: 'Invalid PIN or inactive staff' }, { status: 401 });
      } else {
        if (!terminal.is_activated)
          return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });
        const entitledConfirm = await assertPOSEntitled(terminal);
        if (!entitledConfirm.ok) return entitledConfirm.response;
      }

      const order = await getFreshOrder(order_id);
      if (!order || order.vendor_id !== terminal.vendor_id)
        return Response.json({ error: 'Check not found for this store' }, { status: 404 });
      if (order.payment_status !== 'pending' || order.status === 'cancelled')
        return Response.json({ error: 'This check is no longer open' }, { status: 409 });
      if (!order.awaiting_confirmation)
        return Response.json({ error: 'This check does not need confirmation' }, { status: 409 });

      const voidedIds = new Set((order.voided_lines || []).map((v: any) => v.line_id));
      const confirmAt = new Date().toISOString();
      // Fire every held line. Positional per-line $set (same shape the KDS
      // mark-ready uses): a concurrent append can never be clobbered.
      const held = (order.items || []).filter(
        (l: any) => l.line_id && !l.fired_at && !voidedIds.has(l.line_id)
      );
      for (const l of held) {
        await base44.asServiceRole.entities.Order.updateMany(
          { id: order_id, 'items.line_id': l.line_id },
          { $set: { 'items.$.fired_at': confirmAt, 'items.$.item_status': 'pending' } }
        );
      }
      await setOrderStatus({
        base44: base44.asServiceRole,
        orderId: order_id,
        toStatus: 'confirmed',
        patch: { awaiting_confirmation: false },
        actor: confirmer
          ? { id: confirmer.id, name: confirmer.name, type: 'pos' }
          : { name: 'POS', type: 'pos' },
        reason: 'guest QR order confirmed',
        force: true,
      });

      if (confirmer) {
        try {
          await base44.asServiceRole.entities.StaffActivityLog.create({
            vendor_id: terminal.vendor_id,
            staff_id: confirmer.id,
            staff_name: confirmer.name,
            action_type: 'order_modified',
            action_description: `Confirmed guest QR order ${order.order_number} (Table ${order.table_number}) — ${held.length} line(s) sent to the kitchen`,
            related_entity_type: 'Order',
            related_entity_id: order_id,
            metadata: {
              order_number: order.order_number,
              terminal_id: terminal.id,
              terminal_name: terminal.terminal_name || '',
            },
          });
        } catch { /* audit trail best-effort */ }
      }

      return Response.json({ success: true, order: await getFreshOrder(order_id) });
    }

    // ── Real printer state for the till (terminal-token auth) ──
    // The POS header pill shows the heartbeat-maintained Printer.status, so
    // it never claims a printer that isn't there.
    if (action === 'get_printer_status') {
      const { terminal_token } = body;
      if (!terminal_token)
        return Response.json({ error: 'Token required' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      const entitledPrinters = await assertPOSEntitled(terminal);
      if (!entitledPrinters.ok) return entitledPrinters.response;

      const printers = await base44.asServiceRole.entities.Printer.filter({
        vendor_id: terminal.vendor_id,
        is_active: true,
      });
      return Response.json({
        success: true,
        printers: printers.map((p: any) => ({
          name: p.name,
          connection: p.connection,
          status: p.status || 'unknown',
        })),
      });
    }

    // ── Browser print bridge (terminal-token auth) ──
    // The POS polls the SAME PrintJob queue through these actions — there is
    // no second print path — and prints Bluetooth/USB jobs via Web Bluetooth
    // / WebUSB in the till's browser. Outcomes are written back onto the job
    // and the Printer record so the queue UI and offline alerts are unchanged.
    // (Handlers live in ./printBridge.ts.)
    const bridgeResponse = await handlePrintBridgeAction(base44, action, body, findTerminal, assertPOSEntitled);
    if (bridgeResponse) return bridgeResponse;

    // ── Price-override authorization ──
    // A manual price change on a shared till is a theft vector, so the
    // cashier control requires the PIN of a manager (role 'manager') or a
    // staff member explicitly granted edit_orders. The POS dialog calls this
    // for immediate feedback; create_pos_order re-verifies the same PIN at
    // checkout, so a tampered client cannot file an override without a live
    // valid PIN.
    if (action === 'verify_override_pin') {
      const { terminal_token, pin } = body;
      if (!terminal_token || !pin)
        return Response.json({ error: 'Token and PIN required' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      const staff = await findStaffByPin(terminal.vendor_id, String(pin || ''));
      if (!staff || !(staff.role === 'manager' || staff.permissions?.edit_orders === true))
        return Response.json(
          { error: 'This PIN cannot approve price overrides. A manager PIN is required.' },
          { status: 403 }
        );

      return Response.json({
        success: true,
        staff_id: staff.id,
        staff_name: staff.name,
      });
    }

    if (action === 'create_pos_order') {
      const { terminal_token, order_data } = body;
      if (!terminal_token || !order_data || !order_data.items)
        return Response.json(
          { error: 'Missing required fields' },
          { status: 400 }
        );

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json(
          { error: 'Invalid or inactive terminal' },
          { status: 404 }
        );

      const entitledCreate = await assertPOSEntitled(terminal);
      if (!entitledCreate.ok) return entitledCreate.response;

      const vendor = entitledCreate.vendor;
      const taxRate = vendor?.vendor_tax?.percentage || 0;
      const currency = vendor?.vendor_currency || 'USD';

      // ── Idempotent checkout ──
      // The till generates one client_order_id per cart. A retried request
      // (e.g. a timeout where the server already created the order) must
      // return the existing order — never a second, double-charged one.
      const clientOrderId = (order_data.client_order_id || '').toString().trim();

      // ── Loyalty phone capture ──
      // The till (or the offline queue replaying through here) supplies the
      // customer's phone. Earning happens on the SAME idempotent engine the
      // online channels use (creditOrderPoints), keyed on this order_id — so a
      // retried checkout or a replayed offline sale can never credit twice.
      // POS has no customer login, so the wallet is resolved by phone alone;
      // resolveWallet still collapses duplicates and binds the phone to an
      // account if a logged-in customer later matches it.
      const loyaltyPhone = (order_data.customer_phone || '').toString().trim();
      if (clientOrderId) {
        const existingOrders = await base44.asServiceRole.entities.Order.filter({
          vendor_id: terminal.vendor_id,
          client_order_id: clientOrderId,
        });
        if (existingOrders.length > 0) {
          const existing = existingOrders[0];
          return Response.json({
            success: true,
            order_id: existing.id,
            order_number: existing.order_number,
            subtotal: existing.subtotal,
            tax_amount: existing.tax_amount,
            total: existing.total_amount,
            currency,
            gift_card: null,
            duplicate: true,
          });
        }
      }

      // ── One check per table ──
      // A dine-in ring-up against a table that already has an open check
      // JOINS it: the cart is appended to that check as a new fired round,
      // so the table still settles exactly one bill with everything on it.
      // (A paid check never lands here — its table pointer is released at
      // payment — so this only ever joins a genuinely open check.)
      let appendCheck: any = null;
      if (order_data.table_id) {
        const tappedTables = await base44.asServiceRole.entities.Table.filter({
          id: order_data.table_id,
        });
        const tappedTable = tappedTables[0];
        if (tappedTable && tappedTable.current_order_id) {
          const openCheck = await getFreshOrder(tappedTable.current_order_id);
          if (openCheck && openCheck.payment_status === 'pending' && openCheck.status !== 'cancelled') {
            appendCheck = openCheck;
          }
        }
        // A settled-but-uncleared table (bill_closed_at) takes a new sale: the
        // next party sitting down IS the clear, so no manual staff reset is
        // needed before seating them. occupyTableForOrder stamps the new seat.
      }

      // ── POS price-override audit ──
      // (a) recompute the expected price from stored menu data for every line
      //     that carries a menu_item_id;
      // (b) when the supplied subtotal differs, record override:true + the
      //     expected price and the signed delta on the line — manual pricing
      //     stays (the supplied subtotal still drives the order total);
      // (c) reject any menu_item_id that does not belong to this terminal's
      //     vendor.
      const vendorMenuItems = await base44.asServiceRole.entities.MenuItem.filter(
        { vendor_id: terminal.vendor_id }, '-created_date', 2000
      );
      const menuItemMap = new Map(vendorMenuItems.map((m: any) => [m.id, m]));

      // Offline replay mode (price_mode: 'server'): a queued offline order
      // was priced from the device's cached menu, which may be stale. The
      // stored menu is authoritative — every line's subtotal is REPLACED with
      // the server's expected subtotal, and the signed delta stays on the
      // line so Day End still sees the stale-price difference. Not a manual
      // override: no POSPriceOverride record is filed. The sync engine
      // compares the server total against the device's provisional total and
      // flags any difference for the vendor — never silently accepted.
      const serverPriced = order_data.price_mode === 'server';

      const overrides: any[] = [];
      const auditedItems: any[] = [];
      for (const line of order_data.items) {
        if (!line.menu_item_id) { auditedItems.push(line); continue; }
        const stored = menuItemMap.get(line.menu_item_id);
        if (!stored) {
          return Response.json(
            { error: `Menu item "${line.menu_item_id}" does not belong to this store` },
            { status: 400 }
          );
        }
        const expected = expectedLineSubtotal(stored, {
          variation: line.variation || '',
          addons: Array.isArray(line.addons) ? line.addons : [],
          customizations: (line.customizations || []).map((c: any) => ({ group: c.group, option: c.option })),
          quantity: line.quantity,
        });
        const supplied = Math.round((Number(line.subtotal) || 0) * 100) / 100;
        const delta = Math.round((supplied - expected) * 100) / 100;
        const overridden = Math.abs(delta) > 0.001;
        auditedItems.push({
          ...line,
          subtotal: serverPriced ? expected : supplied,
          override: serverPriced ? false : overridden,
          expected_price: expected,
          price_delta: delta,
        });
        if (overridden && !serverPriced) {
          overrides.push({
            menu_item_id: line.menu_item_id,
            item_name: line.name || stored.name,
            expected_subtotal: expected,
            supplied_subtotal: supplied,
            delta,
            override_value: Math.abs(delta),
            quantity: line.quantity || 1,
            // From the cashier control: why the price was moved and which
            // manager approved it. The PIN itself is verified below — these
            // are labels for the audit records, never proof.
            reason: (line.override_reason || '').toString().slice(0, 1000),
            authorized_by: (line.override_authorized_by || '').toString().slice(0, 200),
          });
        }
      }

      // Overrides require a live manager PIN at checkout — server-side
      // re-verification (the dialog check is UX only). Offline replay
      // (price_mode 'server') never files overrides, so it is exempt.
      let overrideAuthorizer: any = null;
      if (overrides.length > 0 && !serverPriced) {
        const overridePin = (order_data.override_pin || '').toString().trim();
        if (!overridePin)
          return Response.json(
            { error: 'A manager PIN is required to complete a sale with price overrides' },
            { status: 403 }
          );
        overrideAuthorizer = await findStaffByPin(terminal.vendor_id, overridePin);
        if (
          !overrideAuthorizer ||
          !(
            overrideAuthorizer.role === 'manager' ||
            overrideAuthorizer.permissions?.edit_orders === true
          )
        )
          return Response.json(
            { error: 'Override PIN rejected — the sale was not completed' },
            { status: 403 }
          );
      }

      const subtotal = auditedItems.reduce(
        (sum, item) => sum + (Number(item.subtotal) || 0),
        0
      );
      // Cart-level discount from the till (was previously IGNORED here — the
      // server taxed and charged the full subtotal while the POS screen
      // showed the discounted one). A vendor's own discount is deducted from
      // the selling price BEFORE tax (CRA). The server recomputes the money;
      // it never trusts a client-supplied tax/total.
      const manualDiscount = Math.min(
        Math.max(0, Number(order_data.discount_amount) || 0),
        subtotal
      );

      // ── Loyalty redemption at the till (member_code barcode) ──
      // The customer scanned their card at the discount step; the hold taken
      // then is claimed here and committed once the order row exists. BOTH
      // halves are required — the barcode proves the card is present, and the
      // reservation must belong to that same card — so a typed phone alone or
      // a leaked reservation id can never redeem. No points move before commit.
      const loyaltyReservationId = String(order_data.loyalty_reservation_id || '').trim();
      const loyaltyMemberCode = String(order_data.loyalty_member_code || '').trim();
      let loyaltyClaim: any = null;
      let loyaltyRedeemed: any = null;
      let loyaltyDiscount = 0;
      if (loyaltyReservationId || loyaltyMemberCode) {
        if (!loyaltyReservationId || !loyaltyMemberCode) {
          return Response.json(
            { error: 'Scan the customer’s loyalty card and re-apply the reward.' },
            { status: 400 }
          );
        }
        if (appendCheck) {
          return Response.json(
            { error: 'A loyalty reward cannot be applied to a round added to a table check — settle the check instead.' },
            { status: 400 }
          );
        }
        const redemption = await claimPosRedemption(base44, {
          vendor_id: terminal.vendor_id,
          member_code: loyaltyMemberCode,
          reservation_id: loyaltyReservationId,
          server_subtotal: subtotal,
        });
        if (!redemption.ok) {
          return Response.json({ error: redemption.error }, { status: redemption.status || 400 });
        }
        loyaltyClaim = redemption.claim;
        if (redemption.grant?.type === 'free_item' && redemption.free_item) {
          // A SERVER-priced zero line, capped at one — never a discount, and
          // never a price the till supplied.
          auditedItems.push({
            menu_item_id: redemption.free_item.id,
            name: redemption.free_item.name || '',
            quantity: 1,
            price: 0,
            subtotal: 0,
            variation: '',
            addons: [],
            customizations: [],
            line_id: crypto.randomUUID(),
            item_status: 'pending',
          });
        } else if (redemption.grant?.type === 'free_delivery') {
          await revertClaim(base44, loyaltyClaim);
          return Response.json(
            { error: 'Delivery rewards only apply to delivery orders.' },
            { status: 400 }
          );
        } else {
          loyaltyDiscount = Math.min(redemption.value, Math.max(0, subtotal - manualDiscount));
        }
        loyaltyRedeemed = {
          reward_id: redemption.reward.id,
          reward_name: redemption.reward.reward_name || '',
          points_held: Number(loyaltyClaim.points_held) || 0,
          discount_amount: loyaltyDiscount,
          grant: redemption.grant || null,
        };
      }

      const discountAmount = round2(manualDiscount + loyaltyDiscount);
      if (appendCheck && discountAmount > 0) {
        return Response.json(
          { error: 'A discount cannot be applied to a round added to a table check — remove the discount or settle the check directly.' },
          { status: 400 }
        );
      }
      const taxableBase = Math.max(0, subtotal - discountAmount);
      const taxAmount = taxAmountFor(subtotal, discountAmount, taxRate);
      const total = round2(taxableBase + taxAmount);

      // ── Udhaar tender ──
      // Validated in ./credit.ts BEFORE the order exists: the customer must
      // belong to this store, and a sale over their ceiling needs a manager PIN
      // verified server-side. The sale stays fully priced — only amount_paid
      // (money collected) differs from the total.
      const creditTender = await resolveCreditTender({
        base44, terminal, order_data, total, appendCheck,
      });
      if (!creditTender.ok) return creditTender.response;
      const credit = creditTender.credit;
      let creditResult: any = null;

      // Short, shared token + order number (e.g. "P042") — same identifier the
      // customer-facing queue, KDS and receipts show. Replaces the old long
      // "POS-25315682" with a per-vendor-daily sequence.
      // A joined check keeps the check's own order number — no new queue
      // token is issued for a round on a table bill.
      let posToken = '';
      let orderNumber = '';
      if (appendCheck) {
        posToken = appendCheck.order_number;
        orderNumber = appendCheck.order_number;
      } else {
        try {
          const tk = await generateToken(base44, terminal.vendor_id, 'counter');
          posToken = tk.full_token;
        } catch {
          posToken = `P${Date.now().toString().slice(-4)}`;
        }
        orderNumber = posToken;
      }

      // ── Gift Card Validation (before order creation) ──
      // Skipped for a joined check: no payment is taken at ring time on a
      // table bill — settlement collects for the whole check later.
      const giftCardCheck =
        !appendCheck && order_data.payment_method === 'gift_card' && order_data.gift_card_code
          ? await validateGiftCardForSale(base44, {
              vendor_id: terminal.vendor_id,
              code: order_data.gift_card_code,
              amount: total,
              terminal_id: terminal.id,
            })
          : null;
      if (giftCardCheck && !giftCardCheck.ok) {
        return Response.json({ error: giftCardCheck.error }, { status: giftCardCheck.status });
      }
      const giftCard = giftCardCheck && giftCardCheck.ok ? giftCardCheck.card : null;

      let order: any;
      if (appendCheck) {
        // ── Append the cart as a new fired round on the open check ──
        // The check stays open (nothing is paid here); settlement collects
        // for the whole bill. Line ids derive from this cart's idempotency
        // key, so a retried checkout replays the same ids and the dedupe
        // below skips lines the check already carries instead of
        // double-firing the round.
        const firedAt = new Date().toISOString();
        const stamped = auditedItems.map((l: any, i: number) => ({
          ...l,
          line_id: crypto.randomUUID(),
          client_line_id: clientOrderId ? `${clientOrderId}#${i}` : '',
          item_status: 'pending',
          fired_at: firedAt,
          created_by: 'pos',
          section: l.section || 'kitchen',
        }));
        const existingLineIds = new Set(
          (appendCheck.items || []).map((l: any) => l.client_line_id).filter(Boolean)
        );
        const newLines = stamped.filter(
          (l: any) => !l.client_line_id || !existingLineIds.has(l.client_line_id)
        );
        if (newLines.length === 0) {
          return Response.json({
            success: true,
            appended: true,
            duplicate: true,
            order_id: appendCheck.id,
            order_number: appendCheck.order_number,
            subtotal,
            tax_amount: taxAmount,
            total,
            currency,
            gift_card: null,
          });
        }
        // TABLE-CHECK DISCOUNT: none — a round append refuses a discount (guard above) and the check settles at stored totals, so the increment is computed undiscounted.
        const roundSubtotal = round2(
          newLines.reduce((sum: number, l: any) => sum + (Number(l.subtotal) || 0), 0)
        );
        const roundTax = taxAmountFor(roundSubtotal, 0, taxRate);
        const setOp: any = {};
        // A round after the kitchen finished the check re-opens it — the
        // KDS open list keys off the whole-check status.
        if (appendCheck.status === 'ready') setOp.status = 'preparing';
        // The phone the cashier captured rides the check so settlement can
        // credit the customer — never overwrite a phone the check already has.
        if (loyaltyPhone && !appendCheck.customer_phone) setOp.customer_phone = loyaltyPhone;
        await base44.asServiceRole.entities.Order.updateMany(
          { id: appendCheck.id },
          {
            $push: { items: { $each: newLines } },
            $inc: {
              subtotal: roundSubtotal,
              tax_amount: roundTax,
              total_amount: round2(roundSubtotal + roundTax),
            },
            ...(Object.keys(setOp).length > 0 ? { $set: setOp } : {}),
          }
        );
        order = appendCheck;
      } else {
        order = await base44.asServiceRole.entities.Order.create({
          vendor_id: terminal.vendor_id,
          order_number: orderNumber,
          order_token: posToken,
          client_order_id: clientOrderId || null,
          // MIRROR ONLY — derived from the canonical channel (shared/orderChannel.ts).
          order_source: legacySourceFor('pos'),
          source: 'pos',
          order_type: order_data.order_type || 'counter',
          table_id: order_data.table_id || null,
          table_number: order_data.table_number || null,
          // THE CREDIT CUSTOMER IS THE ORDER'S CUSTOMER. An udhaar sale is
          // somebody's debt: the order carries their record id, name and phone,
          // so it can never be saved as "Walk-in Customer" while a customer is
          // attached, and their history/totals key off one id.
          customer_id: credit ? credit.customer.id : null,
          customer_name: credit
            ? credit.customer.customer_name || order_data.customer_name || 'Walk-in Customer'
            : order_data.customer_name || 'Walk-in Customer',
          customer_phone: credit
            ? normalizePhone(credit.customer.customer_phone) || loyaltyPhone || null
            : loyaltyPhone || null,
          items: auditedItems,
          subtotal: subtotal,
          discount_amount: discountAmount,
          coupon_code: order_data.coupon_code || null,
          tax_amount: taxAmount,
          total_amount: total,
          status: 'confirmed',
          // An udhaar sale is still a normal completed order: the part paid at
          // the till is amount_paid and payment_status is DERIVED from it, so
          // the credit portion is never counted as collected money.
          payment_status: credit ? credit.payment_status : 'paid',
          payment_method: credit ? credit.payment_method : order_data.payment_method || 'cash',
          amount_paid: credit ? credit.paid_major : total,
          staff_name: terminal.terminal_name,
        });
        creditResult = await commitCreditCharge({ base44, credit, order, terminal });
      }

      // ── Loyalty earning (POS counter sale) ──
      // A PAID counter sale earns on the same idempotent path online orders
      // use. A round appended to an open table check earns nothing here — no
      // money has moved yet; settle_check credits the whole check once it is
      // paid. Best-effort: loyalty never blocks a sale.
      // POINTS ON FULL PAYMENT ONLY: a split tender that does not cover the
      // total is not a paid sale, so it earns nothing.
      const tenderPaid = order_data.split_payment
        ? Number(order_data.split_payment.cash || 0) + Number(order_data.split_payment.card || 0)
        : credit
          ? credit.paid_major
          : total;
      const fullyPaid = tenderPaid >= round2(total) - 0.01;
      let loyalty: any = null;
      if (!appendCheck && loyaltyPhone && fullyPaid) {
        try {
          loyalty = await creditOrderPoints(base44, {
            vendor_id: terminal.vendor_id,
            customer_phone: loyaltyPhone,
            customer_name: order_data.customer_name || '',
            subtotal,
            order_id: order.id,
            order_number: orderNumber,
          });
        } catch { /* loyalty is non-critical to the sale */ }
      }

      // ── Loyalty redemption COMMIT ──
      // The deduction: the held points move into points_redeemed in one guarded
      // $inc, and the 'redeemed' ledger row is written with THIS order_id. The
      // money has already been taken, so a failed commit is reported rather
      // than rolled back — and nothing is deducted if the commit could not run.
      if (loyaltyClaim) {
        try {
          const committed = await commitReservation(base44, {
            reservation: loyaltyClaim,
            order_id: order.id,
            server_subtotal: subtotal,
          });
          loyaltyRedeemed = {
            ...loyaltyRedeemed,
            redeemed: committed.ok,
            balance_after: committed.ok ? committed.balance_after : undefined,
            error: committed.ok ? null : committed.error,
          };
        } catch (e) {
          loyaltyRedeemed = { ...loyaltyRedeemed, redeemed: false, error: e?.message || 'Loyalty redemption failed.' };
        }
      }

      // ── Auto-clear "needs bill" ──
      // The check for this table was settled and paid at the terminal, so the
      // waiting-to-pay flag must not survive payment. The table returns to
      // 'occupied' (guests may still be seated) via the shared helper, which
      // keeps the POS and online payment paths identical. Failure there is
      // non-critical — the sale has already succeeded. Skipped for a joined
      // check: nothing was paid here, so the table's pointer and flag must
      // survive until the bill is settled from Table Checks.
      if (!appendCheck)
        await clearNeedsBillOnPayment(base44, terminal.vendor_id, order_data.table_id, order.id);

      // ── Seat the table ──
      // A dine-in sale rung up against a table occupies it for the life of the
      // order (freed when the order is completed). A round appended to an open
      // check changes nothing — that table is already seated.
      if (!appendCheck && order_data.table_id) {
        await occupyTableForOrder(base44, terminal.vendor_id, order_data.table_id, order.id);
      }

      // ── Append-only audit trail for price overrides ──
      // One POSPriceOverride record per overridden line (the report source) +
      // one StaffActivityLog entry per override (the existing audit trail).
      // Both writes are best-effort: an audit failure must never block a sale.
      await recordOverrideTrail(base44, {
        vendor,
        terminal,
        overrides,
        overrideAuthorizer,
        order,
        orderNumber,
      });

      // ── Gift Card Redemption (after order creation) ──
      const giftCardResult = giftCard
        ? await redeemGiftCardForSale(base44, {
            card: giftCard,
            vendor_id: terminal.vendor_id,
            vendor_name: vendor?.vendor_store_name,
            order_id: order.id,
            order_number: orderNumber,
            amount: total,
            processed_by: terminal.terminal_name,
            notes: 'Redeemed via POS terminal',
          })
        : null;
      // Consume the display PIN approval so it can't be replayed on a later sale.
      if (giftCardResult) await clearGiftCardAuth(base44, terminal.id);

      return Response.json({
        success: true,
        appended: !!appendCheck,
        order_id: order.id,
        order_number: orderNumber,
        subtotal: subtotal,
        tax_amount: taxAmount,
        total: total,
        currency: currency,
        gift_card: giftCardResult,
        loyalty,
        loyalty_redemption: loyaltyRedeemed,
        // Tells the till the udhaar row landed (or still needs recording).
        credit: creditResult,
      });
    }

    // ── Print a customer bill for an open check (terminal-token auth) ──
    // The pre-payment bill: the guest asks for the bill, the cashier prints
    // it. Same receipt printers as the paid receipt, but the document is
    // clearly marked BILL — NOT PAID and never kicks the drawer (no payment
    // has happened). Distinct from the receipt that prints at settlement.
    if (action === 'queue_bill') {
      const { terminal_token, order_id } = body;
      if (!terminal_token || !order_id)
        return Response.json({ error: 'Missing required fields' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      const entitledBill = await assertPOSEntitled(terminal);
      if (!entitledBill.ok) return entitledBill.response;
      const vendor = entitledBill.vendor;

      const order = await base44.asServiceRole.entities.Order.get(order_id);
      if (!order || order.vendor_id !== terminal.vendor_id)
        return Response.json({ error: 'Order not found for this store' }, { status: 404 });

      const result = await enqueueReceipts(base44, {
        vendorId: terminal.vendor_id,
        order,
        event: 'manual',
        receiptTypes: ['receipt'],
        isBill: true,
        triggeredBy: 'pos',
        taxId: vendor?.tax_id || '',
        taxIdLabel: vendor?.tax_id_label || '',
        actor: { id: terminal.id, full_name: terminal.terminal_name || 'POS Terminal' },
      });

      return Response.json({
        success: true,
        printers: result.printers.map((p) => ({ name: p.name, connection: p.connection })),
        jobs: result.created.map((j) => ({ printer_name: j.printer_name })),
      });
    }

    // ── Queue a receipt for a POS sale (terminal-token auth) ──
    // The POS runs on a terminal token, not a vendor session, so it cannot call
    // thermalPrint directly (that path requires an authenticated vendor user).
    // This action validates the terminal + order server-side, then uses the
    // shared receipt-queue core — one receipt job per receipt-role printer,
    // plus the payment-completion cash-drawer kick. The response tells the
    // till exactly which printer situation the vendor is in so the success
    // screen can say what to do next, honestly.
    if (action === 'queue_receipt') {
      const { terminal_token, order_id, payment_method, has_cash } = body;
      if (!terminal_token || !order_id)
        return Response.json({ error: 'Missing required fields' }, { status: 400 });

      const terminal = await findTerminal(terminal_token);
      if (!terminal || !terminal.is_activated || !terminal.is_active)
        return Response.json({ error: 'Invalid or inactive terminal' }, { status: 404 });

      const entitledReceipt = await assertPOSEntitled(terminal);
      if (!entitledReceipt.ok) return entitledReceipt.response;
      const vendor = entitledReceipt.vendor;

      const order = await base44.asServiceRole.entities.Order.get(order_id);
      if (!order || order.vendor_id !== terminal.vendor_id)
        return Response.json({ error: 'Order not found for this store' }, { status: 404 });

      const result = await enqueueReceipts(base44, {
        vendorId: terminal.vendor_id,
        order,
        event: 'payment_completed',
        triggeredBy: 'pos',
        paymentMethod: payment_method || order.payment_method || 'cash',
        hasCash: !!has_cash,
        taxId: vendor?.tax_id || '',
        taxIdLabel: vendor?.tax_id_label || '',
        actor: { id: terminal.id, full_name: terminal.terminal_name || 'POS Terminal' },
      });

      return Response.json({
        success: true,
        // Which situations the till distinguishes: printers.length === 0 → no
        // printer configured at all; jobs (receipt-type only) → queued and
        // waiting on the bridge; printers but no jobs → printer exists but
        // none assigned to receipts.
        printers: result.printers.map((p) => ({ name: p.name, connection: p.connection })),
        jobs: result.created
          .filter((j) => j.receipt_type === 'receipt')
          .map((j) => ({ printer_name: j.printer_name, receipt_type: j.receipt_type })),
        drawer: result.drawer,
      });
    }

    // ── Waiter tablet actions ──
    // Two-layer auth: the device is authorised by a waiter-type terminal token
    // (created by the vendor), the person by their staff PIN. Every action
    // validates both plus the waiter entitlement, server-side.
    //
    // Concurrency contract: waiters never rewrite the check wholesale. Appends
    // push lines and increment totals atomically ($push/$inc); voids append to
    // voided_lines and decrement totals atomically — so two waiters working
    // the same table, or a section handover, can never lose a line.

    async function assertWaiterEntitled(terminal) {
      const vendor = await getVendor(terminal.vendor_id);
      if (!vendor)
        return { ok: false, response: Response.json({ error: 'Vendor not found' }, { status: 404 }) };
      const ps = await getPlatformSettings();
      if (!isEntitled(vendor.subscription_package, 'waiter', ps))
        return {
          ok: false,
          response: Response.json(
            { error: 'Your plan does not include the Waiter tablet. Upgrade to All-in-One to use it.' },
            { status: 403 },
          ),
        };
      return { ok: true, vendor };
    }

    async function findWaiterTerminal(token) {
      const terminal = await findTerminal(token);
      if (!terminal || !terminal.is_active) return null;
      // is_activated is intentionally NOT required: it is a POS device-PIN
      // concept, and waiter terminals created before that distinction was
      // clear would otherwise be locked out forever.
      if (terminal.terminal_type !== 'waiter') return null;
      return terminal;
    }

    async function findStaffByPin(vendorId, pin) {
      const matches = await base44.asServiceRole.entities.Staff.filter({
        vendor_id: vendorId,
        pin_code: pin,
        is_active: true,
      });
      return matches.length > 0 ? matches[0] : null;
    }

    // Price waiter lines entirely server-side from stored menu data. Waiters
    // get no manual-pricing feature: supplied money fields are ignored, so a
    // tampered tablet cannot set a price at all.
    async function priceWaiterLines(vendorId, lines) {
      const vendorMenuItems = await base44.asServiceRole.entities.MenuItem.filter(
        { vendor_id: vendorId }, '-created_date', 2000
      );
      const menuItemMap = new Map(vendorMenuItems.map((m: any) => [m.id, m]));
      const priced: any[] = [];
      for (const line of lines || []) {
        const stored = line.menu_item_id ? menuItemMap.get(line.menu_item_id) : null;
        if (!stored) {
          return { error: `Menu item "${line.name || line.menu_item_id}" is not available` };
        }
        const quantity = Number(line.quantity) || 1;
        priced.push({
          menu_item_id: stored.id,
          name: stored.name,
          client_line_id: line.client_line_id || '',
          quantity,
          price: Number(stored.base_price) || 0,
          variation: line.variation || '',
          addons: Array.isArray(line.addons) ? line.addons : [],
          customizations: Array.isArray(line.customizations) ? line.customizations : [],
          section: line.section || 'kitchen',
          line_id: crypto.randomUUID(),
          subtotal: expectedLineSubtotal(stored, {
            variation: line.variation || '',
            addons: Array.isArray(line.addons) ? line.addons : [],
            customizations: (line.customizations || []).map((c: any) => ({ group: c.group, option: c.option })),
            quantity,
          }),
        });
      }
      return { priced };
    }

    function round2(n: number) {
      return Math.round(n * 100) / 100;
    }

    async function getFreshOrder(orderId) {
      return await base44.asServiceRole.entities.Order.get(orderId);
    }

    // Guest-session helpers (resolveGuestContext, findOpenCheck,
    // freeAbandonedGuestTables, guestCheckView) live in
    // ./guestSessionHelpers.ts — base44 is passed in explicitly.

    // ── Table-QR guest session (public; per-table secret auth) ──
    // Scanning the table QR opens a signed guest session. Occupancy starts at
    // scan, not at first order — a seated party is a party. The same action is
    // the heartbeat: any guest activity refreshes the 30-minute abandoned
    // table timer, the session expiry, and returns the live check.
    if (action === 'qr_session_open') {
      const { table_id, qr_token, session_token } = body;
      if (!table_id || !qr_token)
        return Response.json({ error: 'Missing table or QR token' }, { status: 400 });

      const table = await base44.asServiceRole.entities.Table.get(table_id);
      if (!table || !table.is_active || !table.qr_token_hash)
        return Response.json(
          { error: 'Ordering from this table is not available — please order with your server.' },
          { status: 404 }
        );

      const tokenHash = await hashQrToken(qr_token);
      if (tokenHash !== table.qr_token_hash)
        return Response.json(
          { error: 'This QR code is out of date — please ask your server.' },
          { status: 403 }
        );

      // Tableside QR ordering can be switched off per-vendor (or system-wide)
      // from Feature Control (the 'qr_tableside' module). When it's off, no
      // guest session opens, so a scan falls back to ordering with a server.
      // Staff POS/waiter ordering, pickup, delivery and the kitchen are all
      // unaffected — this gate is only on the public guest path.
      if (isAdminDisabled(await getPlatformSettings(), table.vendor_id, 'qr_tableside'))
        return Response.json(
          { error: 'Ordering from this table is not available — please order with your server.' },
          { status: 403 }
        );

      // A still-valid presented session keeps its identity (refresh +
      // heartbeat). A STALE token — signature still valid but signed before
      // the table's current session epoch — belongs to a party whose check
      // was paid or whose table was freed by staff: that party is over, so
      // refuse instead of quietly re-issuing a live session to an old tab.
      const cls = session_token
        ? await classifyGuestSession(session_token, table)
        : { status: 'invalid' };
      // A stale token on a settled bill is the paid party's own phone: tell
      // them the bill is closed — not "scan again", which would just mint a
      // fresh session and re-open ordering.
      if (cls.status === 'stale')
        return Response.json(
          {
            error: table.bill_closed_at
              ? 'Your bill has been settled — please speak to our staff.'
              : 'Your session has ended — please ask your server to start a new one.',
            // Definitive end: the guest tab must not recover by re-minting.
            session_ended: true,
          },
          { status: 401 }
        );
      let sessionId = crypto.randomUUID();
      const prior = cls.status === 'valid' ? cls.session : null;
      if (prior) sessionId = prior.session_id;

      const openCheck = await findOpenCheck(base44, table.vendor_id, table_id);
      // Paid-but-uncleared: the previous party's bill was settled and staff
      // have not reset the table yet. No guest session may start on it — not
      // from a stored token (refused as stale above) and not from a fresh
      // scan of the QR link. Any staff status change clears the marker; the
      // next party then scans and orders normally.
      if (
        !openCheck &&
        !prior &&
        table.bill_closed_at &&
        ['occupied', 'needs_bill'].includes(table.status)
      ) {
        return Response.json(
          {
            error: 'This table\u2019s bill has been settled — please speak to our staff.',
            session_ended: true,
          },
          { status: 409 }
        );
      }

      // Occupancy starts at the FIRST ORDER, never at a scan: opening the QR
      // alone must not take the table out of the pool, and a saved QR URL
      // opened from elsewhere must never occupy anything. Only the heartbeat
      // ping refreshes here (abandonment timer).
      const nowIso = new Date().toISOString();
      await base44.asServiceRole.entities.Table.update(table_id, {
        last_guest_ping: nowIso,
      });
      // Hold the paid-check binding across the refresh. findOpenCheck matches
      // only unpaid checks, so right after the party pays it returns null — a
      // naive re-sign would drop the binding to null and the guest's next
      // round would create a SECOND check on the paid table. Keep the session
      // pinned to its settled check while the table is still the paid party's
      // (occupied / needs_bill — staff flip it to available/cleaning when the
      // party leaves, which drops the binding); the paid view also lets the
      // guest surface show the check as settled.
      let boundCheck = openCheck;
      if (
        !boundCheck &&
        prior?.check_id &&
        ['occupied', 'needs_bill'].includes(table.status)
      ) {
        const settledCheck = await getFreshOrder(prior.check_id).catch(() => null);
        if (
          settledCheck &&
          settledCheck.table_id === table_id &&
          settledCheck.payment_status !== 'pending' &&
          settledCheck.status !== 'cancelled'
        ) {
          boundCheck = settledCheck;
        }
      }
      const vendor = await getVendor(table.vendor_id);
      const signed = await signGuestSession(table.qr_token_hash, {
        table_id,
        session_id: sessionId,
        check_id: boundCheck ? boundCheck.id : null,
        epoch: table.guest_session_epoch || 0,
      });

      return Response.json({
        success: true,
        session_token: signed.token,
        expires_at: new Date(signed.exp).toISOString(),
        table_number: table.table_number,
        vendor_name: vendor?.vendor_store_name || '',
        currency: vendor?.vendor_currency || 'USD',
        tax: vendor?.vendor_tax || { name: 'Tax', percentage: 0 },
        check: guestCheckView(boundCheck),
      });
    }

    if (action === 'waiter_login') {
      const { terminal_token, staff_pin } = body;
      if (!terminal_token || !staff_pin)
        return Response.json({ error: 'Token and PIN required' }, { status: 400 });

      const terminal = await findWaiterTerminal(terminal_token);
      if (!terminal)
        return Response.json({ error: 'Invalid or non-waiter terminal token' }, { status: 404 });

      const entitledWaiter = await assertWaiterEntitled(terminal);
      if (!entitledWaiter.ok) return entitledWaiter.response;

      const staff = await findStaffByPin(terminal.vendor_id, staff_pin);
      if (!staff)
        return Response.json({ error: 'Invalid PIN or inactive staff' }, { status: 401 });
      if (staff.permissions && staff.permissions.create_orders === false)
        return Response.json({ error: 'This staff member is not allowed to take orders' }, { status: 403 });

      const vendor = entitledWaiter.vendor;
      return Response.json({
        success: true,
        staff: {
          id: staff.id,
          name: staff.name,
          role: staff.role,
          assigned_tables: staff.assigned_tables || [],
          total_orders_taken: staff.total_orders_taken || 0,
          total_sales: staff.total_sales || 0,
        },
        vendor: {
          id: vendor.id,
          vendor_name: vendor.vendor_store_name || 'Store',
          vendor_currency: vendor.vendor_currency || 'USD',
        },
        terminal: {
          id: terminal.id,
          terminal_name: terminal.terminal_name,
          assigned_section: terminal.assigned_section || '',
        },
      });
    }

    if (action === 'get_waiter_data') {
      const { terminal_token } = body;
      if (!terminal_token)
        return Response.json({ error: 'Token required' }, { status: 400 });

      const terminal = await findWaiterTerminal(terminal_token);
      if (!terminal)
        return Response.json({ error: 'Invalid or non-waiter terminal token' }, { status: 404 });
      const entitledData = await assertWaiterEntitled(terminal);
      if (!entitledData.ok) return entitledData.response;

      const [menuItems, categories, tables, checks] = await Promise.all([
        base44.asServiceRole.entities.MenuItem.filter({
          vendor_id: terminal.vendor_id,
          is_available: true,
        }),
        base44.asServiceRole.entities.Category.filter({
          vendor_id: terminal.vendor_id,
          is_active: true,
        }),
        base44.asServiceRole.entities.Table.filter({
          vendor_id: terminal.vendor_id,
          is_active: true,
        }),
        // Open table checks: dine-in, unpaid, not cancelled.
        base44.asServiceRole.entities.Order.filter(
          {
            vendor_id: terminal.vendor_id,
            order_type: 'dine_in',
            payment_status: 'pending',
            status: { $in: ['pending', 'confirmed', 'preparing', 'ready', 'delivered'] },
          },
          '-created_date',
          100
        ),
      ]);

      // Scanned-but-abandoned tables lazily free (30 min, no open check).
      const resolvedTables = await freeAbandonedGuestTables(base44, tables);

      return Response.json({
        success: true,
        menu_items: menuItems.map((m: any) => ({
          id: m.id,
          name: m.name,
          description: m.description || '',
          base_price: m.base_price,
          image_url: m.image_url,
          category_id: m.category_id,
          // MenuItem stores sizes as size_variations (price_adjustment over
          // base). Project to the { name, price } shape the shared
          // customization dialog prices from — the same base + adjustment
          // math the server's pricing engine uses.
          variations: (m.size_variations || []).map((v: any) => ({
            name: v.name,
            price: v.price_adjustment || 0,
          })),
          addons: m.addons || [],
          customization_groups: m.customization_groups || [],
        })),
        categories: categories.map((c: any) => ({ id: c.id, name: c.name, sort_order: c.sort_order })),
        tables: resolvedTables.map((t: any) => ({
          id: t.id,
          table_number: t.table_number,
          capacity: t.capacity,
          location: t.location || '',
          status: t.status,
        })),
        checks: checks.map((o: any) => ({
          id: o.id,
          order_number: o.order_number,
          order_token: o.order_token,
          table_id: o.table_id,
          table_number: o.table_number,
          status: o.status,
          awaiting_confirmation: !!o.awaiting_confirmation,
          staff_name: o.staff_name,
          items: o.items || [],
          voided_lines: o.voided_lines || [],
          subtotal: o.subtotal,
          tax_amount: o.tax_amount,
          total_amount: o.total_amount,
          notes: o.notes || '',
          created_date: o.created_date,
        })),
      });
    }

    if (action === 'create_table_check') {
      const { terminal_token, staff_pin, table_id, items, notes, client_order_id, session_token } = body;
      if (!table_id || !Array.isArray(items) || items.length === 0)
        return Response.json({ error: 'Missing required fields' }, { status: 400 });

      // ── Auth: staff (waiter terminal + PIN) or table-QR guest session ──
      // The guest path proves possession of the table's QR secret; it carries
      // no terminal token and no PIN, and is scoped to exactly one table.
      const isGuest = !!session_token;
      let vendorId: string;
      let vendor: any = null;
      let staff: any = null;
      let terminal: any = null;
      let guestSession: any = null;
      let table: any = null;
      if (isGuest) {
        const ctx = await resolveGuestContext(base44, session_token, table_id);
        if (ctx.error) return ctx.response;
        table = ctx.table;
        vendorId = ctx.vendorId;
        guestSession = ctx.session;
        // Tableside QR ordering off (Feature Control) → no guest check opens.
        if (isAdminDisabled(await getPlatformSettings(), vendorId, 'qr_tableside'))
          return Response.json(
            { error: 'Ordering from this table is not available — please order with your server.' },
            { status: 403 }
          );
        vendor = await getVendor(vendorId);
        // Defense in depth against a session minted in the settle window: a
        // table whose bill was settled but not yet cleared by staff takes no
        // new guest check.
        if (
          table.bill_closed_at &&
          ['occupied', 'needs_bill'].includes(table.status) &&
          !guestSession.check_id
        )
          return Response.json(
            {
              error: 'This table\u2019s bill has been settled — please speak to our staff.',
              session_ended: true,
            },
            { status: 409 }
          );
        // The session was bound to a check at scan time — that check must not
        // exist by the time a new one is created.
        if (guestSession.check_id)
          return Response.json(
            { error: 'This table already has an open check', order_id: guestSession.check_id },
            { status: 409 }
          );
      } else {
        if (!terminal_token || !staff_pin)
          return Response.json({ error: 'Missing required fields' }, { status: 400 });

        terminal = await findWaiterTerminal(terminal_token);
        if (!terminal)
          return Response.json({ error: 'Invalid or non-waiter terminal token' }, { status: 404 });
        const entitledCreateCheck = await assertWaiterEntitled(terminal);
        if (!entitledCreateCheck.ok) return entitledCreateCheck.response;
        staff = await findStaffByPin(terminal.vendor_id, staff_pin);
        if (!staff)
          return Response.json({ error: 'Invalid PIN or inactive staff' }, { status: 401 });
        vendorId = terminal.vendor_id;
        vendor = entitledCreateCheck.vendor;

        const vendorTables = await base44.asServiceRole.entities.Table.filter({
          vendor_id: terminal.vendor_id,
        });
        table = vendorTables.find((t: any) => t.id === table_id);
        if (!table)
          return Response.json({ error: 'Table not found for this store' }, { status: 404 });
      }

      // ── Idempotent replay ──
      // A retried/queued create replays the same client_order_id; return the
      // check that was already opened instead of a 409 (or a second check).
      const clientId = (client_order_id || '').toString().trim();
      if (clientId) {
        const existingChecks = await base44.asServiceRole.entities.Order.filter({
          vendor_id: vendorId,
          client_order_id: clientId,
        });
        if (existingChecks.length > 0) {
          return Response.json({ success: true, order: existingChecks[0], duplicate: true });
        }
      }

      // An existing open check means this is an append, not a new check.
      const existingOpen = await base44.asServiceRole.entities.Order.filter(
        {
          vendor_id: vendorId,
          table_id,
          order_type: 'dine_in',
          payment_status: 'pending',
          status: { $in: ['pending', 'confirmed', 'preparing', 'ready', 'delivered'] },
        },
        '-created_date',
        1
      );
      if (existingOpen.length > 0)
        return Response.json(
          { error: 'This table already has an open check', order_id: existingOpen[0].id },
          { status: 409 }
        );

      const pricedResult = await priceWaiterLines(vendorId, items);
      if (pricedResult.error)
        return Response.json({ error: pricedResult.error }, { status: 400 });

      const taxRate = vendor?.vendor_tax?.percentage || 0;
      const firedAt = new Date().toISOString();
      // ── First-order confirmation ──
      // When a table has no staff-opened check, the first order from a NEW
      // guest session waits for staff to confirm before reaching the kitchen:
      // lines stay unfired (fired_at null) so the KDS — which only shows
      // confirmed/preparing — never sees the check. A saved QR URL opened
      // from home mints a fresh session and lands here, held. Vendor setting,
      // default ON. Waiter-opened checks and later rounds on a confirmed
      // check fire immediately as before.
      const awaitingConfirmation = isGuest && vendor?.tableside_first_order_confirmation !== false;
      // Per-line attribution: who placed this round (waiter tablet vs the
      // guest's QR session). Rounds group by fired_at; this is the source the
      // kitchen "QR" marker and POS check chips read.
      const priced = pricedResult.priced.map((line: any) => ({
        ...line,
        item_status: 'pending',
        fired_at: awaitingConfirmation ? null : firedAt,
        created_by: isGuest ? 'qr_tableside' : 'waiter',
        session_id: isGuest ? guestSession.session_id : null,
      }));

      // TABLE-CHECK DISCOUNT: none — a table check cannot carry a coupon (round appends refuse one and settlement charges the stored totals), so the check is created on the undiscounted base.
      const subtotal = round2(priced.reduce((sum: number, l: any) => sum + l.subtotal, 0));
      const taxAmount = taxAmountFor(subtotal, 0, taxRate);
      const total = round2(subtotal + taxAmount);

      // Short shared token + order number (e.g. "T042") — same identifier the
      // kitchen display, order board and receipts show.
      let checkToken = '';
      try {
        const tk = await generateToken(base44, vendorId, 'table');
        checkToken = tk.full_token;
      } catch {
        checkToken = `T${Date.now().toString().slice(-4)}`;
      }

      const order = await base44.asServiceRole.entities.Order.create({
        vendor_id: vendorId,
        order_number: checkToken,
        order_token: checkToken,
        client_order_id: clientId || null,
        // 'qr_table' rides the existing reporting channel split; the
        // accountable human stays unset for guest-opened checks. The legacy
        // mirror is derived from that canonical channel, never written by hand.
        source: isGuest ? 'qr_table' : 'table_ordering',
        order_source: legacySourceFor(isGuest ? 'qr_table' : 'table_ordering'),
        order_type: 'dine_in',
        delivery_type: fulfilmentOf('dine_in'),
        table_id,
        table_number: table.table_number,
        staff_id: staff ? staff.id : null,
        staff_name: staff ? staff.name : null,
        terminal_id: terminal ? terminal.id : null,
        customer_name: `Table ${table.table_number}`,
        items: priced,
        subtotal,
        tax_amount: taxAmount,
        total_amount: total,
        status: awaitingConfirmation ? 'pending' : 'confirmed',
        awaiting_confirmation: awaitingConfirmation,
        payment_status: 'pending',
        payment_method: 'cash',
        notes: notes || '',
        voided_lines: [],
      });

      // Opening a check seats the party: the pointer holds the table (so the
      // abandoned-scan sweep never frees it) and a settled-but-uncleared
      // marker from the previous party is cleared by the new seating.
      await base44.asServiceRole.entities.Table.update(table_id, {
        status: 'occupied',
        current_order_id: order.id,
        last_guest_ping: null,
        bill_closed_at: null,
      });

      // Staff performance stats — atomic increment, safe across tablets.
      // Guest-opened checks have no accountable staff member to credit.
      if (staff) {
        try {
          await base44.asServiceRole.entities.Staff.updateMany(
            { id: staff.id },
            { $inc: { total_orders_taken: 1, total_sales: total } }
          );
        } catch { /* stats are non-critical */ }

        try {
          await base44.asServiceRole.entities.StaffActivityLog.create({
            vendor_id: vendorId,
            staff_id: staff.id,
            staff_name: staff.name,
            action_type: 'order_created',
            action_description: `Opened check ${checkToken} for Table ${table.table_number} (${priced.length} lines)`,
            related_entity_type: 'Order',
            related_entity_id: order.id,
            metadata: {
              order_number: checkToken,
              amount: total,
              terminal_id: terminal.id,
              terminal_name: terminal.terminal_name || '',
            },
          });
        } catch { /* audit trail best-effort */ }
      }

      // Bind the guest session to the check it just opened: the returned
      // token replaces the scan-time token and is the only token that can
      // append to this check.
      let guestToken: string | null = null;
      if (isGuest) {
        guestToken = (await signGuestSession(table.qr_token_hash, {
          table_id,
          session_id: guestSession.session_id,
          check_id: order.id,
          epoch: table.guest_session_epoch || 0,
        })).token;
      }

      return Response.json({
        success: true,
        order: await getFreshOrder(order.id),
        ...(guestToken ? { session_token: guestToken } : {}),
      });
    }

    if (action === 'append_check_items') {
      const { terminal_token, staff_pin, order_id, items, notes, session_token } = body;
      if (!order_id || !Array.isArray(items) || items.length === 0)
        return Response.json({ error: 'Missing required fields' }, { status: 400 });

      // ── Auth: staff (waiter terminal + PIN) or table-QR guest session ──
      // The order id alone is not a credential: a guest session resolves to
      // its table, and the order must be that table's open check. A session
      // bound to a different (settled) check may not touch a new check.
      const isGuest = !!session_token;
      let vendorId: string;
      let vendor: any = null;
      let staff: any = null;
      let terminal: any = null;
      let guestSession: any = null;
      let guestTable: any = null;
      if (isGuest) {
        const orderPre = await getFreshOrder(order_id);
        if (!orderPre || !orderPre.table_id)
          return Response.json({ error: 'Check not found' }, { status: 404 });
        const ctx = await resolveGuestContext(base44, session_token, orderPre.table_id);
        if (ctx.error) return ctx.response;
        guestTable = ctx.table;
        vendorId = ctx.vendorId;
        guestSession = ctx.session;
        // Tableside QR ordering off (Feature Control) → guests add nothing.
        if (isAdminDisabled(await getPlatformSettings(), vendorId, 'qr_tableside'))
          return Response.json(
            { error: 'Ordering from this table is not available — please order with your server.' },
            { status: 403 }
          );
        if (guestSession.check_id && guestSession.check_id !== order_id)
          return Response.json({ error: 'This check is no longer open' }, { status: 409 });
        vendor = await getVendor(vendorId);
      } else {
        if (!terminal_token || !staff_pin)
          return Response.json({ error: 'Missing required fields' }, { status: 400 });

        terminal = await findWaiterTerminal(terminal_token);
        if (!terminal)
          return Response.json({ error: 'Invalid or non-waiter terminal token' }, { status: 404 });
        const entitledAppend = await assertWaiterEntitled(terminal);
        if (!entitledAppend.ok) return entitledAppend.response;
        staff = await findStaffByPin(terminal.vendor_id, staff_pin);
        if (!staff)
          return Response.json({ error: 'Invalid PIN or inactive staff' }, { status: 401 });
        vendorId = terminal.vendor_id;
        vendor = entitledAppend.vendor;
      }

      const order = await getFreshOrder(order_id);
      if (!order || order.vendor_id !== vendorId)
        return Response.json({ error: 'Check not found for this store' }, { status: 404 });
      if (order.status === 'cancelled')
        return Response.json({ error: 'This check is no longer open' }, { status: 409 });
      // A paid check is staff-managed from here: rounds are refused until the
      // table is cleared, never silently re-opened.
      if (order.payment_status !== 'pending')
        return Response.json(
          { error: 'This check has been paid — please ask your server to start a new one.' },
          { status: 409 }
        );

      const pricedResult = await priceWaiterLines(vendorId, items);
      if (pricedResult.error)
        return Response.json({ error: pricedResult.error }, { status: 400 });

      const taxRate = vendor?.vendor_tax?.percentage || 0;
      const firedAt = new Date().toISOString();
      // While the check awaits staff confirmation, nothing fires: a new round
      // (guest or waiter) joins the held lines and the kitchen stays blind
      // until confirm_check fires the whole check.
      const holdRound = !!order.awaiting_confirmation;
      const priced = pricedResult.priced.map((line: any) => ({
        ...line,
        item_status: 'pending',
        fired_at: holdRound ? null : firedAt,
        created_by: isGuest ? 'qr_tableside' : 'waiter',
        session_id: isGuest ? guestSession.session_id : null,
      }));

      // ── Idempotent replay ──
      // A queued/retried round replays the same client_line_ids; lines the
      // check already carries are skipped, so a replay never double-sends to
      // the kitchen or double-charges the table.
      const existingLineIds = new Set(
        (order.items || []).map((l: any) => l.client_line_id).filter(Boolean)
      );
      const newLines = priced.filter(
        (l: any) => !l.client_line_id || !existingLineIds.has(l.client_line_id)
      );
      if (newLines.length === 0) {
        return Response.json({ success: true, order: await getFreshOrder(order_id), duplicate: true });
      }

      // Atomic append: $push the new round and $inc the totals in one write.
      // A second waiter appending concurrently can never clobber these lines.
      // Guest rounds do not move the check's accountable human: staff_id /
      // staff_name stay whatever the last staff action set.
      // TABLE-CHECK DISCOUNT: none — a round append refuses a discount (guard below) and the check settles at stored totals, so the increment is computed undiscounted.
      const roundSubtotal = round2(newLines.reduce((sum: number, l: any) => sum + l.subtotal, 0));
      const roundTax = taxAmountFor(roundSubtotal, 0, taxRate);
      const setOp: any = {};
      if (staff) {
        setOp.staff_id = staff.id;
        setOp.staff_name = staff.name;
      }
      if (notes) setOp.notes = notes;
      // A round appended after the kitchen finished the check re-opens it:
      // order status is the coarse "whole check cooked" signal the KDS open
      // list keys off, so the new round must flip it back from 'ready'.
      if (order.status === 'ready') setOp.status = 'preparing';
      await base44.asServiceRole.entities.Order.updateMany(
        { id: order_id },
        {
          $push: { items: { $each: newLines } },
          $inc: {
            subtotal: roundSubtotal,
            tax_amount: roundTax,
            total_amount: round2(roundSubtotal + roundTax),
          },
          $set: setOp,
        }
      );

      if (staff) {
        try {
          await base44.asServiceRole.entities.StaffActivityLog.create({
            vendor_id: vendorId,
            staff_id: staff.id,
            staff_name: staff.name,
            action_type: 'order_modified',
            action_description: `Added ${newLines.length} lines to check ${order.order_number} (Table ${order.table_number})`,
            related_entity_type: 'Order',
            related_entity_id: order_id,
            metadata: {
              order_number: order.order_number,
              amount: roundSubtotal,
              terminal_id: terminal.id,
              terminal_name: terminal.terminal_name || '',
            },
          });
        } catch { /* audit trail best-effort */ }
      }

      // First guest round on a check the session was not bound to (opened by
      // a waiter after the guest scanned): bind now so later calls are pinned
      // to this check.
      let guestToken: string | null = null;
      if (isGuest && guestSession.check_id !== order_id) {
        guestToken = (await signGuestSession(guestTable.qr_token_hash, {
          table_id: order.table_id,
          session_id: guestSession.session_id,
          check_id: order_id,
          epoch: guestTable.guest_session_epoch || 0,
        })).token;
      }

      return Response.json({
        success: true,
        order: await getFreshOrder(order_id),
        ...(guestToken ? { session_token: guestToken } : {}),
      });
    }

    // Void a fired line (staff PIN or table-QR guest) — logic in ./voidCheckLine.ts.
    if (action === 'void_check_line') {
      return await handleVoidCheckLine({
        base44,
        body,
        getFreshOrder,
        resolveGuestContext,
        findWaiterTerminal,
        assertWaiterEntitled,
        findStaffByPin,
        getVendor,
        round2,
      });
    }

    if (action === 'assign_tables_to_staff') {
      const { terminal_token, staff_pin, table_ids, mode } = body;
      if (!terminal_token || !staff_pin || !Array.isArray(table_ids) || !['add', 'remove'].includes(mode))
        return Response.json({ error: 'Missing or invalid fields' }, { status: 400 });

      const terminal = await findWaiterTerminal(terminal_token);
      if (!terminal)
        return Response.json({ error: 'Invalid or non-waiter terminal token' }, { status: 404 });
      const entitledAssign = await assertWaiterEntitled(terminal);
      if (!entitledAssign.ok) return entitledAssign.response;
      const staff = await findStaffByPin(terminal.vendor_id, staff_pin);
      if (!staff)
        return Response.json({ error: 'Invalid PIN or inactive staff' }, { status: 401 });

      const vendorTables = await base44.asServiceRole.entities.Table.filter({
        vendor_id: terminal.vendor_id,
      });
      const validIds = table_ids.filter((id: string) => vendorTables.some((t: any) => t.id === id));
      if (validIds.length === 0)
        return Response.json({ error: 'No valid tables to assign' }, { status: 400 });

      const updateOp: any =
        mode === 'add'
          ? { $addToSet: { assigned_tables: { $each: validIds } } }
          : { $pull: { assigned_tables: { $in: validIds } } };
      await base44.asServiceRole.entities.Staff.updateMany({ id: staff.id }, updateOp);

      const freshStaff = await base44.asServiceRole.entities.Staff.get(staff.id);
      return Response.json({ success: true, assigned_tables: freshStaff.assigned_tables || [] });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});