// TAX AUTHORITY — one model for every Pakistani sales-tax authority.
//
// FBR (federal), PRA (Punjab), SRB (Sindh), KPRA (KP) and BRA (Balochistan) all
// look the same to the app: a DRIVER reports one sale and answers with a fiscal
// invoice number and a QR payload. What differs is which driver runs, and the
// sales-tax rate that applies to a sale.
//
// This module is the single source of truth for:
//   • which authorities exist and which driver reports for each,
//   • which authority a province defaults to,
//   • the sales-tax rate for an authority + payment method.
//
// Nothing else hardcodes a rate: change one number below and checkout, the
// authority driver and the settings preview all follow.
//
// Frontend mirror (labels + rate preview for the settings screen):
// src/lib/taxAuthority.js — keep the two in step.
//
// Server-only (reads the restricted VendorPaymentCredentials entity).

import { reportOrderToFbr } from './fbrReporting.ts';
import { reportOrderToPra } from './praReporting.ts';
import { reportOrderToSrb } from './srbReporting.ts';
import { reportOrderToKpra } from './kpraReporting.ts';
import { reportOrderToBra } from './braReporting.ts';

export const PROVINCES = ['Punjab', 'Sindh', 'KP', 'Balochistan', 'ICT_Islamabad'] as const;
export type Province = (typeof PROVINCES)[number];

export type TaxAuthorityId = 'fbr' | 'pra' | 'srb' | 'kpra' | 'bra' | 'none';

export type TaxAuthority = {
  id: TaxAuthorityId;
  label: string;
  short: string;
  // null = this authority has no rate of its own, so the store's own configured
  // tax (PublicVendorProfile.vendor_tax) is used. That is deliberately how FBR
  // behaves: an FBR invoice reports whatever rate the store already charges, so
  // switching a store to FBR never moves its prices.
  digital_rate: number | null;
  cash_rate: number | null;
};

// ── RATES ────────────────────────────────────────────────────────────────────
// digital = card / wallet / QR / Raast / PayFast / bank transfer (money that
// leaves a trace); cash = cash on delivery and till cash.
// Rates for authorities other than PRA are left null until confirmed: they fall
// back to the store's own tax setting rather than guessing a legal rate.
export const TAX_AUTHORITIES: Record<TaxAuthorityId, TaxAuthority> = {
  fbr: { id: 'fbr', label: 'FBR — Federal Board of Revenue', short: 'FBR', digital_rate: null, cash_rate: null },
  pra: { id: 'pra', label: 'PRA — Punjab Revenue Authority', short: 'PRA', digital_rate: 8, cash_rate: 16 },
  // Sindh: the reduced 8% rate applies to digital payments at SRB-integrated
  // outlets; cash stays on the standard 15%. An outlet SRB has given written
  // permission to charge 15% on digital overrides the digital rate through
  // srb_rate_override (see resolveTaxRate).
  srb: { id: 'srb', label: 'SRB — Sindh Revenue Board', short: 'SRB', digital_rate: 8, cash_rate: 15 },
  // Khyber Pakhtunkhwa: a restaurant reporting through RIMS charges the ONE
  // reduced 5% rate on every sale — there is no card-vs-cash split, only the
  // payment_mode sent with the invoice. Change the numbers here and checkout, the
  // KPRA invoice and the settings preview follow.
  kpra: { id: 'kpra', label: 'KPRA — Khyber Pakhtunkhwa Revenue Authority', short: 'KPRA', digital_rate: 5, cash_rate: 5 },
  // Balochistan: a POS-linked reduced rate, NOT a card-vs-cash split — an outlet
  // issuing every bill through a BRA-linked POS charges 4%, and 8% otherwise.
  // The 4% needs bra_enabled (see resolveTaxRate), so the two numbers here are
  // the non-integrated rate.
  bra: { id: 'bra', label: 'BRA — Balochistan Revenue Authority', short: 'BRA', digital_rate: 8, cash_rate: 8 },
  none: { id: 'none', label: 'No tax authority', short: 'None', digital_rate: null, cash_rate: null },
};

export const AUTHORITY_IDS = Object.keys(TAX_AUTHORITIES) as TaxAuthorityId[];

// Payment methods that count as CASH for tax purposes. Everything else (card,
// wallet, QR, Raast, PayFast, bank transfer, online gateway) is digital.
const CASH_METHODS = new Set([
  'cash', 'cod', 'cash_on_delivery', 'counter_cash', 'cash_delivery',
]);

export function isCashPaymentMethod(paymentMethod?: string | null): boolean {
  return CASH_METHODS.has(String(paymentMethod || '').trim().toLowerCase());
}

export function normalizeAuthority(value?: string | null): TaxAuthorityId {
  const v = String(value || '').trim().toLowerCase();
  return (AUTHORITY_IDS as string[]).includes(v) ? (v as TaxAuthorityId) : 'none';
}

// Punjab → PRA, Islamabad → FBR, Sindh → SRB, KP → KPRA, Balochistan → BRA.
// Accepts both our own province ids and FBR's reference-list names/codes.
export function defaultAuthorityForProvince(province?: string | null): TaxAuthorityId {
  const p = String(province || '').trim().toLowerCase();
  if (!p) return 'none';
  if (p.includes('punjab') || p === '1') return 'pra';
  if (p.includes('sindh') || p === '2') return 'srb';
  if (p.includes('khyber') || p.includes('pakhtunkhwa') || p === 'kp' || p === '3') return 'kpra';
  if (p.includes('balochistan') || p === '4') return 'bra';
  if (p.includes('islamabad') || p.includes('ict') || p === '5') return 'fbr';
  return 'fbr';
}

// The authority a vendor invoices under: their explicit choice wins (including a
// deliberate 'none'); otherwise it follows their province.
export function authorityForVendor(creds?: any): TaxAuthorityId {
  const explicit = String(creds?.tax_authority || '').trim();
  if (explicit) return normalizeAuthority(explicit);
  return defaultAuthorityForProvince(creds?.province);
}

// THE RATE RESOLVER used at checkout.
// Returns the sales-tax percentage for this authority + payment method, or null
// when the authority has no rate of its own (caller falls back to the store tax).
//
// `creds` (the vendor's private credentials) is optional and only consulted for
// an authority whose rate depends on how the vendor reports — SRB, where
// "standard_15" means SRB gave this outlet written permission to charge 15% on
// digital payments, and BRA, where a POS-integrated outlet charges the reduced 4%.
export function resolveTaxRate(authority?: string | null, paymentMethod?: string | null, creds?: any): number | null {
  const id = normalizeAuthority(authority);
  const config = TAX_AUTHORITIES[id];
  if (!config) return null;
  if (id === 'srb' && String(creds?.srb_rate_override || '').trim() === 'standard_15') return 15;
  // BRA: 4% once the outlet issues every bill through a BRA-linked POS, 8%
  // otherwise — the same rate on cash and digital alike.
  if (id === 'bra') return creds?.bra_enabled === true ? 4 : 8;
  const rate = isCashPaymentMethod(paymentMethod) ? config.cash_rate : config.digital_rate;
  return typeof rate === 'number' ? rate : null;
}

// What checkout actually charges. Reads the vendor's credentials once, resolves
// the authority rate, and falls back to the store's own configured tax when the
// authority has no rate — so a store without an authority behaves exactly as before.
export async function resolveVendorTaxRate(
  base44: any,
  vendorId: string,
  profile: any,
  paymentMethod?: string | null,
): Promise<{ authority: TaxAuthorityId; rate: number; name: string; source: 'authority' | 'vendor_tax' }> {
  let creds: any = null;
  try {
    creds = (await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: vendorId }))[0] || null;
  } catch (_) {
    creds = null;
  }
  const authority = authorityForVendor(creds);
  const rate = resolveTaxRate(authority, paymentMethod, creds);
  if (rate != null) {
    return {
      authority,
      rate,
      name: `${TAX_AUTHORITIES[authority].short} sales tax`,
      source: 'authority',
    };
  }
  return {
    authority,
    rate: Number(profile?.vendor_tax?.percentage) || 0,
    name: profile?.vendor_tax?.name || 'Tax',
    source: 'vendor_tax',
  };
}

// ── DRIVERS ──────────────────────────────────────────────────────────────────
// authority → the driver that reports a sale to it. Adding an authority means
// adding its driver here; the dispatcher and every caller stay unchanged.
export const TAX_DRIVERS: Record<string, { id: string; report: (base44: any, order: any) => Promise<any> }> = {
  fbr: { id: 'reportInvoiceToFBR', report: reportOrderToFbr },
  pra: { id: 'reportInvoiceToPRA', report: reportOrderToPra },
  srb: { id: 'reportInvoiceToSRB', report: reportOrderToSrb },
  kpra: { id: 'reportInvoiceToKPRA', report: reportOrderToKpra },
  bra: { id: 'reportInvoiceToBRA', report: reportOrderToBra },
};

export const AUTHORITY_DRIVER_READY = Object.keys(TAX_DRIVERS);

// Reports one sale through the vendor's authority and mirrors the driver's
// answer into the generic tax_* fields on the order.
//
// A reporting failure NEVER blocks the sale — the driver already records what
// the authority said; the generic fields are the authority-agnostic copy every
// receipt and admin view reads.
export async function reportOrderToTaxAuthority(base44: any, order: any): Promise<any> {
  const creds = (await base44.asServiceRole.entities.VendorPaymentCredentials.filter({ vendor_id: order.vendor_id }))[0];
  const authority = authorityForVendor(creds);

  if (authority === 'none') {
    return { status: 'not_sent', skipped: true, reason: 'no_authority', authority };
  }
  const driver = TAX_DRIVERS[authority];
  if (!driver) {
    return { status: 'not_sent', skipped: true, reason: 'driver_not_available', authority };
  }

  const result = await driver.report(base44, order);

  // Nothing was attempted (authority not enabled, no token, no items): leave the
  // generic fields untouched. Writing tax_status again would re-trigger the
  // reporting workflow on an unchanged sale.
  if (result?.skipped && result?.status === 'not_sent') {
    return { ...result, authority };
  }

  const patch: Record<string, any> = {
    tax_authority_used: authority,
    tax_status: result.status,
    tax_response: {
      authority,
      driver: driver.id,
      status: result.status,
      reason: result.reason || '',
      stage: result.stage || '',
      http_status: result.http_status ?? null,
      errors: Array.isArray(result.errors) ? result.errors : [],
      provisional_ref: result.provisional_ref || '',
      // FBR keeps its raw answer in fbr_response; every other driver has no
      // per-authority field of its own, so its raw answer is kept here.
      ...(authority === 'fbr' ? {} : { response: result.response ?? null }),
      at: new Date().toISOString(),
    },
  };
  if (result.status === 'reported') {
    const invoice = result.invoice_number || order.fbr_invoice_number || '';
    const qr = result.qr_payload || order.fbr_qr_payload || '';
    if (invoice) patch.tax_invoice_number = invoice;
    if (qr) patch.tax_qr_payload = qr;
  }

  await base44.asServiceRole.entities.Order.update(order.id, patch);
  return { ...result, authority };
}