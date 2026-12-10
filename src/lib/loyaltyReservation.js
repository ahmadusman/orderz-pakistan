import { base44 } from '@/api/base44Client';

/**
 * Free a loyalty reward hold with NO deduction — the checkout's × chip, or a
 * checkout the customer closed without ordering. The server releases only a
 * still-reserved hold, so calling this after the order was placed (points
 * already spent) is a harmless no-op.
 *
 * Fire-and-forget by design: the customer is never blocked, and the hold also
 * expires on its own, so a failed call can never cost anyone points.
 */
export async function releaseLoyaltyReservation(vendorId, reservationId, reason) {
  if (!vendorId || !reservationId) return null;
  try {
    const res = await base44.functions.invoke('redeemLoyaltyPoints', {
      action: 'release',
      vendor_id: vendorId,
      reservation_id: reservationId,
      reason: reason || 'customer_removed',
    });
    return res.data || null;
  } catch {
    return null;
  }
}