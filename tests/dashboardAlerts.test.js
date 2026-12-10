import { describe, it, expect } from 'vitest';
import { evaluateDashboardAlerts, trialStage, trialDaysLeft } from '../base44/shared/dashboardAlerts.ts';

// Each condition the vendor dashboard surfaces, evaluated server-side. A
// baseline ctx with empty arrays is overridden per test so the assertions
// stay focused on one rule at a time. `now` is fixed so age-based rules
// (overdue, 86'd >24h, reviews <7d, trial days) are deterministic.
const NOW = new Date('2026-08-15T18:00:00Z').getTime();
const DAY = 24 * 60 * 60 * 1000;

function base(over = {}) {
  return {
    now: NOW,
    user: { subscription_package: 'starter', vendor_timezone: 'UTC', day_end_settings: {}, vendor_currency: 'USD' },
    orders: [],
    menuItems: [],
    inventory: [],
    cash: null,
    failedRefunds: [],
    openIssues: [],
    categories: [],
    schedules: [],
    vendorProfile: null,
    printers: [],
    failedJobs: [],
    posOverrides: [],
    printSettings: null,
    reviews: [],
    ...over,
  };
}

const ids = (alerts) => alerts.map((a) => a.id);

describe('dashboardAlerts', () => {
  it('fires no alerts on an idle, fully-configured store', () => {
    expect(evaluateDashboardAlerts(base())).toEqual([]);
  });

  it('flags orders overdue >20 min as danger', () => {
    const orders = [
      { status: 'pending', created_date: new Date(NOW - 25 * 60 * 1000).toISOString() },
      { status: 'preparing', created_date: new Date(NOW - 30 * 60 * 1000).toISOString() },
      { status: 'delivered', created_date: new Date(NOW - 40 * 60 * 1000).toISOString() }, // excluded
    ];
    const a = evaluateDashboardAlerts(base({ orders }));
    expect(a.find((x) => x.id === 'overdue')).toMatchObject({ tone: 'danger', actionTarget: 'OrderManagement' });
    expect(a.find((x) => x.id === 'overdue').text).toContain('2 orders');
  });

  it('flags low-stock inventory items', () => {
    const inventory = [
      { is_active: true, minimum_stock: 5, current_stock: 3 },
      { is_active: true, minimum_stock: 5, current_stock: 5 },
      { is_active: false, minimum_stock: 5, current_stock: 1 },
    ];
    const a = evaluateDashboardAlerts(base({ inventory }));
    expect(a.find((x) => x.id === 'lowstock')).toMatchObject({ tone: 'warning', actionTarget: 'InventoryManagement' });
  });

  it('flags failed refunds as danger', () => {
    const a = evaluateDashboardAlerts(base({ failedRefunds: [{ id: 'r1' }] }));
    expect(a.find((x) => x.id === 'failed_refund')).toMatchObject({ tone: 'danger', actionTarget: 'OrderManagement' });
  });

  it('flags unresolved order issues as warning', () => {
    const a = evaluateDashboardAlerts(base({ openIssues: [{ id: 'i1' }] }));
    expect(a.find((x) => x.id === 'open_issues')).toMatchObject({ tone: 'warning', actionTarget: 'OrderManagement' });
  });

  it('flags offline network printers + drawer offline', () => {
    const printers = [
      { connection: 'network', status: 'offline', name: 'Kitchen', cash_drawer: false },
      { connection: 'network', status: 'error', name: 'Counter', cash_drawer: true },
    ];
    const a = evaluateDashboardAlerts(base({ printers }));
    expect(a.find((x) => x.id === 'printer_offline')).toMatchObject({ tone: 'danger', actionTarget: 'Printers' });
    expect(a.find((x) => x.id === 'drawer_offline')).toMatchObject({ tone: 'danger' });
  });

  it('flags failed print jobs as danger', () => {
    const a = evaluateDashboardAlerts(base({ failedJobs: [{ receipt_type: 'kitchen', order_number: '1023' }] }));
    expect(a.find((x) => x.id === 'print_failed')).toMatchObject({ tone: 'danger', actionTarget: 'Printers' });
    expect(a.find((x) => x.id === 'print_failed').text).toContain('#1023');
  });

  it('fires POS override alert only above the threshold within the business day', () => {
    const printSettings = { pos_override_alert_threshold: 50 };
    const posOverrides = [
      { override_value: 40, created_date: new Date(NOW - 2 * 60 * 1000).toISOString() }, // today
      { override_value: 20, created_date: new Date(NOW - 5 * 60 * 1000).toISOString() }, // today
      { override_value: 1000, created_date: new Date(NOW - 2 * DAY).toISOString() }, // previous day, excluded
    ];
    const a = evaluateDashboardAlerts(base({ printSettings, posOverrides, user: { subscription_package: 'starter', vendor_timezone: 'UTC', day_end_settings: { day_rollover_time: '04:00' }, vendor_currency: 'USD' } }));
    const ov = a.find((x) => x.id === 'pos_overrides');
    expect(ov).toMatchObject({ tone: 'warning', actionTarget: 'POSOverrideReport' });
    // 40 + 20 = 60 within today; the 1000 from the previous business day is excluded.
    expect(ov.text).toContain('60.00');
  });

  it('does not fire the override alert below the threshold', () => {
    const a = evaluateDashboardAlerts(base({ printSettings: { pos_override_alert_threshold: 100 }, posOverrides: [{ override_value: 10, created_date: new Date(NOW).toISOString() }] }));
    expect(a.find((x) => x.id === 'pos_overrides')).toBeUndefined();
  });

  it('flags trial ending (critical) without a payment method', () => {
    const user = {
      subscription_package: 'standard', is_trial_active: true,
      trial_end_date: new Date(NOW + 2 * DAY).toISOString(),
      vendor_payment_methods: { stripe: { enabled: false } }, vendor_timezone: 'UTC', day_end_settings: {}, vendor_currency: 'USD',
    };
    expect(trialStage(user, NOW)).toBe('critical');
    const a = evaluateDashboardAlerts(base({ user }));
    expect(a.find((x) => x.id === 'payment')).toMatchObject({ tone: 'danger', actionTarget: 'VendorPayment' });
  });

  it('does not nag about payment once a method is connected', () => {
    const user = {
      subscription_package: 'standard', is_trial_active: true,
      trial_end_date: new Date(NOW + 2 * DAY).toISOString(),
      vendor_payment_methods: { stripe: { enabled: true } }, vendor_timezone: 'UTC', day_end_settings: {}, vendor_currency: 'USD',
    };
    expect(evaluateDashboardAlerts(base({ user })).find((x) => x.id === 'payment')).toBeUndefined();
  });

  it('flags stale till session open from a previous business day', () => {
    const cash = {
      openSessions: [{ till_name: 'Till 1', business_day_start: new Date(NOW - 2 * DAY).toISOString(), till_id: 't1', expected: 0 }],
      riders: [], sessions: [], tills: [],
    };
    const a = evaluateDashboardAlerts(base({ cash, user: { day_end_settings: { day_rollover_time: '04:00' }, vendor_timezone: 'UTC' } }));
    expect(a.find((x) => x.id === 'stale_session')).toMatchObject({ tone: 'warning', actionTarget: 'CashManagement' });
  });

  it('flags riders holding cash overnight', () => {
    const cash = { openSessions: [], riders: [{ heldFromPreviousDays: true }], sessions: [], tills: [] };
    const a = evaluateDashboardAlerts(base({ cash }));
    expect(a.find((x) => x.id === 'rider_overnight')).toMatchObject({ tone: 'warning', actionTarget: 'CashManagement' });
  });

  it('flags cash variance on the last close above tolerance', () => {
    const cash = {
      openSessions: [], riders: [],
      sessions: [{ status: 'closed', closed_at: new Date(NOW).toISOString(), till_name: 'Till 1', variance: -500, expected_balance: 1000 }],
      tills: [],
    };
    const a = evaluateDashboardAlerts(base({ cash, user: { day_end_settings: { cash_tolerance_pct: 1, cash_tolerance_flat: 10 }, vendor_timezone: 'UTC' } }));
    expect(a.find((x) => x.id === 'variance')).toMatchObject({ tone: 'danger', actionTarget: 'CashManagement' });
  });

  it('flags till above the drop threshold', () => {
    const cash = {
      openSessions: [{ till_id: 't1', till_name: 'Till 1', expected: 2000 }],
      riders: [], sessions: [],
      tills: [{ id: 't1', drop_threshold: 1000 }],
    };
    const a = evaluateDashboardAlerts(base({ cash }));
    expect(a.find((x) => x.id === 'drop_threshold')).toMatchObject({ tone: 'warning', actionTarget: 'CashManagement' });
  });

  it('flags 86\'d items stale for over 24h', () => {
    const menuItems = [{ is_available: false, updated_date: new Date(NOW - 30 * 60 * 60 * 1000).toISOString() }];
    const a = evaluateDashboardAlerts(base({ menuItems }));
    expect(a.find((x) => x.id === 'oos_stale')).toMatchObject({ tone: 'warning', actionTarget: 'MenuManagement' });
  });

  it('flags an unreplied 1-star review within 7 days as danger', () => {
    const reviews = [{ rating: 1, customer_name: 'Ada', created_date: new Date(NOW - 2 * DAY).toISOString(), reply: null }];
    const a = evaluateDashboardAlerts(base({ reviews }));
    expect(a.find((x) => x.id === 'review_low')).toMatchObject({ tone: 'danger', actionTarget: 'Reviews' });
  });

  it('flags an unreplied 3-star review within 7 days as warning', () => {
    const reviews = [{ rating: 3, customer_name: 'Bo', created_date: new Date(NOW - 1 * DAY).toISOString(), reply: null }];
    const a = evaluateDashboardAlerts(base({ reviews }));
    expect(a.find((x) => x.id === 'review_mid')).toMatchObject({ tone: 'warning', actionTarget: 'Reviews' });
  });

  it('ignores replied / old reviews', () => {
    const reviews = [
      { rating: 1, created_date: new Date(NOW - 10 * DAY).toISOString(), reply: null }, // too old
      { rating: 1, created_date: new Date(NOW - 1 * DAY).toISOString(), reply: { text: 'thanks' } }, // replied
    ];
    expect(evaluateDashboardAlerts(base({ reviews }))).toEqual([]);
  });

  it('trialDaysLeft / stage compute correctly across boundaries', () => {
    expect(trialDaysLeft({ is_trial_active: true, trial_end_date: new Date(NOW + 5 * DAY).toISOString() }, NOW)).toBe(5);
    expect(trialStage({ subscription_package: 'starter', is_trial_active: false }, NOW)).toBe('normal');
    expect(trialStage({ subscription_package: 'standard', is_trial_active: true, trial_end_date: new Date(NOW - 1 * DAY).toISOString(), vendor_payment_methods: {} }, NOW)).toBe('blocked');
  });
});