import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { channelOf } from '../../shared/orderChannel.ts';
import {
  SETUP_STEPS, evaluateSetup, detectPattern, isStalled, computeStallScore,
} from '../../shared/trialHealth.ts';

// Admin-only Trial Health console. Verifies the caller is an admin (server-side)
// before returning any data — the nav item being admin-only is not the protection.
// All setup completion is read from the same shared logic the vendor checklist uses.

const DAY_MS = 24 * 3600000;

function toMs(iso) { return iso ? new Date(iso).getTime() : null; }
function daysBetween(a, b) { return Math.floor((b - a) / DAY_MS); }

function hasActiveSub(u) {
  if (u.stripe_subscription_id) return true;
  if (u.subscription_expires && new Date(u.subscription_expires).getTime() > Date.now()) return true;
  return false;
}

function trialDaysLeft(u) {
  const end = u.trial_end_date ? new Date(u.trial_end_date).getTime()
    : (u.created_date ? new Date(u.created_date).getTime() + 30 * DAY_MS : null);
  if (!end) return null;
  const left = Math.ceil((end - Date.now()) / DAY_MS);
  return left <= 0 ? 0 : left;
}

function groupBy(list, key) {
  const m = {};
  for (const item of list) {
    const k = item[key];
    if (!k) continue;
    (m[k] = m[k] || []).push(item);
  }
  return m;
}

// Best-effort country/city. ListingVisit carries IP-geolocation; fall back to
// currency mapping, then address string. Reuses existing data — no new tracking.
function deriveLocation(profile, visits, currency) {
  let country = null, city = null;
  for (const v of visits) {
    if (v.country && !country) country = v.country;
    if (v.city && !city) city = v.city;
    if (country && city) break;
  }
  if (!country) {
    const map = { CAD: 'Canada', USD: 'United States', PKR: 'Pakistan', GBP: 'United Kingdom', EUR: 'Europe', INR: 'India', AED: 'UAE', BDT: 'Bangladesh', AUD: 'Australia' };
    country = currency ? (map[currency] || null) : null;
  }
  if (!city) {
    const addr = profile?.vendor_location?.address || '';
    const parts = addr.split(',').map((s) => s.trim());
    if (parts.length) city = parts[parts.length - 1];
  }
  return { country, city };
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'callList';
    const user = await base44.auth.me().catch(() => null);
    const isAdmin = !!user && user.role === 'admin';

    // All data-reading actions are strictly admin-only (server-side). The daily
    // digest may also be fired by the scheduled automation, which runs as the
    // platform service role (authenticated, no end user). Authentication is
    // enforced via isAuthenticated() / admin role — a hardcoded bypass token is
    // not an auth mechanism and has been removed. Anonymous HTTP callers are
    // rejected; the digest body is only returned to an authenticated admin.
    const isPlatform = await base44.auth.isAuthenticated().catch(() => false);
    if (action === 'digest') {
      if (!isAdmin && !isPlatform) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
      }
    } else if (!isAdmin) {
      return Response.json({ error: user ? 'Forbidden' : 'Unauthorized' }, { status: user ? 403 : 401 });
    }

    if (action === 'callList') return await callList(base44);
    if (action === 'funnel') return await funnel(base44);
    if (action === 'cohorts') return await cohorts(base44);
    if (action === 'account') return await account(base44, body.vendor_id);
    if (action === 'digest') return await digest(base44, isAdmin);
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

async function loadAll(base44) {
  // Bulk-fetch + group once; the call list, funnel, and cohorts all reuse this.
  const [users, profiles, menuItems, orders, visits, contacts, states, leads] = await Promise.all([
    base44.entities.User.filter({ role: 'user' }, '-created_date', 500),
    base44.entities.PublicVendorProfile.list('-created_date', 500),
    base44.entities.MenuItem.list('-created_date', 1000),
    base44.entities.Order.list('-created_date', 1000),
    base44.entities.ListingVisit.list('-created_date', 1000),
    base44.entities.TrialContact.list('-created_date', 500),
    base44.entities.TrialAccountState.list('-created_date', 500),
    base44.entities.SalesLead.list('-created_date', 500),
  ]);
  return {
    users,
    byProfile: groupBy(profiles, 'vendor_id'),
    byMenu: groupBy(menuItems, 'vendor_id'),
    byOrder: groupBy(orders, 'vendor_id'),
    byVisit: groupBy(visits, 'vendor_id'),
    byContact: groupBy(contacts, 'vendor_id'),
    stateByVendor: Object.fromEntries(states.map((s) => [s.vendor_id, s])),
    profileByVendor: Object.fromEntries(profiles.map((p) => [p.vendor_id, p])),
    leadByEmail: Object.fromEntries(leads.map((l) => [l.email, l])),
    profiles, orders, visits, menuItems, contacts, states, leads,
  };
}

function buildAccount(u, data) {
  const now = Date.now();
  const profile = data.profileByVendor[u.id];
  const menus = data.byMenu[u.id] || [];
  const orders = data.byOrder[u.id] || [];
  const visits = data.byVisit[u.id] || [];
  const contacts = data.byContact[u.id] || [];
  const state = data.stateByVendor[u.id];
  const lead = u.email ? data.leadByEmail[u.email] : null;

  const orderTypes = profile?.vendor_order_types || ['pickup', 'delivery'];
  const isPickupOnly = Array.isArray(orderTypes) && orderTypes.length === 1 && orderTypes[0] === 'pickup';
  const ctx = {
    menuItemCount: menus.length,
    vendorProfile: profile,
    linkShared: visits.length > 0,
    isPickupOnly,
  };
  const setup = evaluateSetup(ctx);

  const menuTimes = menus.map((m) => toMs(m.created_date)).filter(Boolean);
  const orderTimes = orders.map((o) => toMs(o.created_date)).filter(Boolean);
  const visitTimes = visits.map((v) => toMs(v.created_date)).filter(Boolean);
  const profileUpdated = toMs(profile?.updated_date);
  const signupAt = toMs(u.created_date);

  // lastProgress = last time their store state advanced (menu/profile/orders).
  const progressCandidates = [profileUpdated, menuTimes.length ? Math.max(...menuTimes) : null, orderTimes.length ? Math.min(...orderTimes) : null].filter(Boolean);
  const lastProgressAt = progressCandidates.length ? Math.max(...progressCandidates) : signupAt;
  const activityCandidates = [lastProgressAt, visitTimes.length ? Math.max(...visitTimes) : null].filter(Boolean);
  const lastActivityAt = activityCandidates.length ? Math.max(...activityCandidates) : signupAt;

  const trialLeft = trialDaysLeft(u);
  const converted = hasActiveSub(u);
  const followUpDue = !!(state?.next_follow_up_date && new Date(state.next_follow_up_date).getTime() <= now + DAY_MS);

  const acc = {
    now, signupAt, trialDaysLeft: trialLeft, reachedStep: setup.reachedStep,
    completed: setup.completed, allDone: setup.allDone, lastProgressAt, lastActivityAt,
    orderCount: orders.length, lastOrderAt: orderTimes.length ? Math.max(...orderTimes) : null,
    designOpenedButNoMenu: !!setup.steps.find((s) => s.id === 'design')?.done && !setup.steps.find((s) => s.id === 'menu')?.done,
    converted, followUpDue, setupSteps: setup.steps,
  };
  const pattern = detectPattern(acc);
  const stalled = isStalled(acc);
  const score = computeStallScore(acc);
  const { country, city } = deriveLocation(profile, visits, profile?.vendor_currency || u.vendor_currency);

  let source = 'organic';
  if (profile?.is_admin_created) source = 'admin_created';
  else if (lead?.source) source = lead.source;

  const lastContact = contacts[0]; // list is -created_date, so [0] is newest
  const stallHours = lastProgressAt ? Math.floor((now - lastProgressAt) / 3600000) : null;

  return {
    vendor_id: u.id,
    store_name: u.vendor_store_name || u.full_name || 'Unnamed',
    email: u.email,
    phone: profile?.vendor_phone || u.vendor_phone,
    whatsapp: profile?.vendor_whatsapp || u.vendor_whatsapp,
    city, country,
    signup_date: u.created_date,
    trial_days_left: trialLeft,
    subscription_package: u.subscription_package || 'starter',
    is_claimed_listing: !!u.is_claimed_listing,
    converted,
    reached_step: setup.reachedStep,
    completed: setup.completed,
    all_done: setup.allDone,
    current_step_id: setup.currentStepId,
    setup_steps: setup.steps,
    order_count: orders.length,
    last_order_at: orderTimes.length ? new Date(Math.max(...orderTimes)).toISOString() : null,
    last_activity_at: lastActivityAt ? new Date(lastActivityAt).toISOString() : null,
    stall_hours: stallHours,
    stalled,
    pattern,
    stall_score: score,
    menu_has_photos: menus.some((m) => m.image_url),
    source,
    state: state ? { status: state.status, next_follow_up_date: state.next_follow_up_date, last_contacted_at: state.last_contacted_at, notes: state.notes } : null,
    last_contact: lastContact ? { channel: lastContact.channel, outcome: lastContact.outcome, at: lastContact.created_date, note: lastContact.note } : null,
    restaurant_disabled: profile?.is_preview_mode === true,
    not_interested: state?.status === 'not_interested',
    not_interested_reason: state?.not_interested_reason,
  };
}

async function callList(base44) {
  const data = await loadAll(base44);
  const accounts = data.users
    .filter((u) => (u.vendor_store_name || u.subscription_package || u.is_trial_active || u.trial_end_date))
    .map((u) => buildAccount(u, data));

  const active = accounts.filter((a) => !a.not_interested && !a.converted);
  active.sort((a, b) => b.stall_score - a.stall_score);

  // Follow-ups due today surface at the very top.
  const dueToday = active.filter((a) => a.state?.next_follow_up_date && new Date(a.state.next_follow_up_date).getTime() <= Date.now() + DAY_MS);
  const rest = active.filter((a) => !dueToday.includes(a));
  const tyreKickers = rest.filter((a) => a.pattern?.id === 'never_returned');
  const focused = rest.filter((a) => a.pattern?.id !== 'never_returned');

  return Response.json({
    accounts: [...dueToday, ...focused, ...tyreKickers],
    not_interested: accounts.filter((a) => a.not_interested),
    converted: accounts.filter((a) => a.converted),
    totals: { active: active.length, not_interested: accounts.filter((a) => a.not_interested).length, converted: accounts.filter((a) => a.converted).length },
  });
}

async function funnel(base44) {
  const data = await loadAll(base44);
  const trials = data.users
    .filter((u) => (u.vendor_store_name || u.subscription_package || u.is_trial_active || u.trial_end_date) && !hasActiveSub(u))
    .map((u) => buildAccount(u, data));
  // Step 0 = signed up only; 1..5 = reached that step; 6 = first order; 7 = fifth order.
  const buckets = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const a of trials) {
    const step = a.order_count >= 5 ? 7 : a.order_count >= 1 ? 6 : a.completed;
    buckets[step] = (buckets[step] || 0) + 1;
  }
  return Response.json({ funnel: buckets, total_trials: trials.length, step_labels: ['Signed up', 'Menu added', 'Zones set', 'Payments connected', 'Design customised', 'Link shared', 'First order', 'Fifth order'] });
}

async function cohorts(base44) {
  const data = await loadAll(base44);
  const all = data.users
    .filter((u) => (u.vendor_store_name || u.subscription_package || u.is_trial_active || u.trial_end_date))
    .map((u) => buildAccount(u, data));

  const byMonth = {};
  const byCountry = {};
  const bySource = {};
  let firstOrderDurations = [];
  let contacted = 0, contactedConverted = 0, notContacted = 0, notContactedConverted = 0;
  const stepReached = [0, 0, 0, 0, 0, 0];

  for (const a of all) {
    const month = a.signup_date ? new Date(a.signup_date).toISOString().slice(0, 7) : 'unknown';
    const bucket = (map, key) => { (map[key] = map[key] || { total: 0, converted: 0 }); map[key].total++; if (a.converted) map[key].converted++; };
    bucket(byMonth, month);
    bucket(byCountry, a.country || 'Unknown');
    bucket(bySource, a.source || 'organic');

    if (a.reached_step < 6) stepReached[a.reached_step] = (stepReached[a.reached_step] || 0) + 1;

    const firstOrder = a.last_order_at && a.signup_date ? daysBetween(new Date(a.signup_date).getTime(), new Date(a.last_order_at).getTime()) : null;
    if (firstOrder != null) firstOrderDurations.push(firstOrder);

    const wasContacted = !!a.last_contact;
    if (wasContacted) { contacted++; if (a.converted) contactedConverted++; }
    else { notContacted++; if (a.converted) notContactedConverted++; }
  }

  firstOrderDurations.sort((x, y) => x - y);
  const median = firstOrderDurations.length
    ? firstOrderDurations[Math.floor(firstOrderDurations.length / 2)]
    : null;

  const convRate = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { total: v.total, converted: v.converted, rate: v.total ? Math.round((v.converted / v.total) * 100) : 0 }]));

  return Response.json({
    by_month: convRate(byMonth),
    by_country: convRate(byCountry),
    by_source: convRate(bySource),
    median_days_to_first_order: median,
    step_reached_counts: stepReached,
    contacted_vs_not: {
      contacted: { total: contacted, converted: contactedConverted, rate: contacted ? Math.round((contactedConverted / contacted) * 100) : 0 },
      not_contacted: { total: notContacted, converted: notContactedConverted, rate: notContacted ? Math.round((notContactedConverted / notContacted) * 100) : 0 },
    },
  });
}

async function account(base44, vendorId) {
  if (!vendorId) return Response.json({ error: 'vendor_id required' }, { status: 400 });
  const [u, profiles, menuItems, orders, contacts, visits] = await Promise.all([
    base44.entities.User.filter({ id: vendorId }),
    base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId }),
    base44.entities.MenuItem.filter({ vendor_id: vendorId }, '-created_date', 200),
    base44.entities.Order.filter({ vendor_id: vendorId }, '-created_date', 200),
    base44.entities.TrialContact.filter({ vendor_id: vendorId }, '-created_date', 200),
    base44.entities.ListingVisit.filter({ vendor_id: vendorId }, '-created_date', 50),
  ]);
  const user = u[0];
  const profile = profiles[0];
  if (!user) return Response.json({ error: 'not found' }, { status: 404 });
  const data = {
    profileByVendor: { [vendorId]: profile }, byMenu: { [vendorId]: menuItems }, byOrder: { [vendorId]: orders },
    byVisit: { [vendorId]: visits }, byContact: { [vendorId]: contacts }, stateByVendor: {},
    leadByEmail: {}, users: [user],
  };
  const summary = buildAccount(user, data);

  // Activity timeline (dates only) — setup completions + orders + contacts.
  const timeline = [];
  timeline.push({ at: user.created_date, label: 'Signed up' });
  if (menuItems.length) timeline.push({ at: menuItems[menuItems.length - 1].created_date, label: 'First menu item added' });
  if (profile?.updated_date) timeline.push({ at: profile.updated_date, label: 'Store settings updated' });
  for (const o of orders.slice(0, 20)) timeline.push({ at: o.created_date, label: `Order ${o.order_number || ''} (${channelOf(o)})` });
  for (const c of contacts) timeline.push({ at: c.created_date, label: `Contact: ${c.channel} — ${c.outcome}` });
  timeline.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const features = [];
  if (user.feature_pos_enabled) features.push('POS');
  if (user.feature_kitchen_display_enabled) features.push('Kitchen Display');
  if (user.feature_table_management_enabled) features.push('Table Management');
  if (user.whatsapp_ordering_enabled) features.push('WhatsApp Ordering');
  if (profile?.design_config?.layout_variant) features.push(`Design: ${profile.design_config.layout_variant}`);

  return Response.json({
    summary,
    timeline,
    orders: orders.slice(0, 50).map((o) => ({ order_number: o.order_number, source: channelOf(o), total: o.total_amount, status: o.status, created_date: o.created_date })),
    menu_count: menuItems.length,
    menu_with_photos: menuItems.filter((m) => m.image_url).length,
    features,
    contacts: contacts.map((c) => ({ channel: c.channel, outcome: c.outcome, note: c.note, follow_up_date: c.follow_up_date, actor_name: c.actor_name, created_date: c.created_date })),
  });
}

async function digest(base44, includeBody) {
  const data = await loadAll(base44);
  const now = Date.now();
  const yesterdayStart = now - DAY_MS;
  const accounts = data.users
    .filter((u) => (u.vendor_store_name || u.subscription_package || u.is_trial_active || u.trial_end_date))
    .map((u) => buildAccount(u, data));

  const newSignups = accounts.filter((a) => a.signup_date && new Date(a.signup_date).getTime() >= yesterdayStart);
  const stalledSinceYesterday = accounts.filter((a) => a.stalled && a.last_activity_at && new Date(a.last_activity_at).getTime() >= yesterdayStart);
  const finalThreeDays = accounts.filter((a) => !a.converted && a.trial_days_left != null && a.trial_days_left <= 3 && a.trial_days_left >= 0);
  const firstOrders = accounts.filter((a) => a.order_count === 1 && a.last_order_at && new Date(a.last_order_at).getTime() >= yesterdayStart);
  const followUpsDue = accounts.filter((a) => a.state?.next_follow_up_date && new Date(a.state.next_follow_up_date).getTime() <= now + DAY_MS);

  const lines = ['OrderFlow Trial Health — daily digest\n'];
  lines.push(`New signups yesterday: ${newSignups.length}`);
  for (const a of newSignups) lines.push(`  • ${a.store_name} — ${a.country || '?'} (${a.source})`);
  lines.push(`\nStalled since yesterday: ${stalledSinceYesterday.length}`);
  for (const a of stalledSinceYesterday) lines.push(`  • ${a.store_name} — stuck at ${a.current_step_id || 'done'} (${a.pattern?.label || 'stalled'})`);
  lines.push(`\nFinal 3 days of trial (unconverted): ${finalThreeDays.length}`);
  for (const a of finalThreeDays) lines.push(`  • ${a.store_name} — ${a.trial_days_left}d left, step ${a.reached_step}`);
  lines.push(`\nFirst order received yesterday (congratulate!): ${firstOrders.length}`);
  for (const a of firstOrders) lines.push(`  • ${a.store_name}`);
  lines.push(`\nFollow-ups due today: ${followUpsDue.length}`);
  for (const a of followUpsDue) lines.push(`  • ${a.store_name} — ${a.state.next_follow_up_date}`);
  const body = lines.join('\n');

  const admins = await base44.entities.User.filter({ role: 'admin' }, '-created_date', 50);
  let sent = 0;
  for (const admin of admins) {
    if (!admin.email) continue;
    try {
      await base44.integrations.Core.SendEmail({ to: admin.email, subject: 'OrderFlow Trial Health — daily digest', body });
      sent++;
    } catch (_) {}
  }
  const counts = { new_signups: newSignups.length, stalled: stalledSinceYesterday.length, final_three_days: finalThreeDays.length, first_orders: firstOrders.length, follow_ups: followUpsDue.length };
  return Response.json(includeBody ? { sent, counts, body } : { sent, counts });
}