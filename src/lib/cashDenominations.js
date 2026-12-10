// Currency denomination sets for the counted-cash breakdown at session close.
// Whole-unit currencies (PKR, JPY…) use banknotes only; decimal currencies
// include coins. The breakdown is stored verbatim on the session so the audit
// trail shows exactly what was counted.

export const DENOMINATIONS = {
  PKR: [5000, 1000, 500, 100, 50, 20, 10],
  JPY: [10000, 5000, 2000, 1000, 500, 100, 50],
  KRW: [50000, 10000, 5000, 1000],
  VND: [500000, 200000, 100000, 50000, 20000, 10000, 5000],
  IDR: [100000, 50000, 20000, 10000, 5000, 2000, 1000],
  CAD: [100, 50, 20, 10, 5, 2, 1, 0.25, 0.10, 0.05],
  USD: [100, 50, 20, 10, 5, 1, 0.25, 0.10, 0.05, 0.01],
  GBP: [50, 20, 10, 5, 2, 1, 0.50, 0.20, 0.10, 0.05, 0.02, 0.01],
  EUR: [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.50, 0.20, 0.10, 0.05, 0.02, 0.01],
  AUD: [100, 50, 20, 10, 5, 2, 1, 0.50, 0.20, 0.10, 0.05],
  INR: [500, 200, 100, 50, 20, 10, 5, 2, 1],
};

const DEFAULT_DENOMS = [100, 50, 20, 10, 5, 1, 0.25, 0.10, 0.05, 0.01];

export function denominationsFor(currency) {
  return DENOMINATIONS[currency] || DEFAULT_DENOMS;
}

export function denomTotal(breakdown) {
  if (!breakdown || typeof breakdown !== 'object') return 0;
  return Object.entries(breakdown).reduce((sum, [denom, count]) => {
    const d = Number(denom);
    const n = Number(count);
    if (!isFinite(d) || !isFinite(n)) return sum;
    return sum + d * n;
  }, 0);
}