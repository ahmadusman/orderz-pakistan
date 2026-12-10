// The Orders page's ONE status-change path, extracted from OrderManagement so
// the page wiring — claim → mutate with the claim threaded through to the
// mutation's onSuccess (aimAutoOpen) / onError (abandonAutoOpen) — is tested
// as a PATH (tests/opsStatusChange.test.js), not just the helpers it composes.
import { claimAutoOpen } from './whatsappAutoOpen';

export function makeStatusChangeHandler({ orders, master, config, vendor, dispatches, mutate, claim }) {
  return (orderId, newStatus) => {
    const order = (orders || []).find((o) => o.id === orderId);
    const trackingUrl = (dispatches || []).find(
      (d) => d.order_id === orderId && d.tracking_url
    )?.tracking_url;
    // The popup is claimed SYNCHRONOUSLY inside the vendor's click handler,
    // before any await — a window.open after the awaited mutation would not
    // be a direct user gesture and browsers would block it. The claimed
    // window is aimed at wa.me only once the change applied (updateOrderStatus
    // onSuccess → aimAutoOpen) and closed when it fails (abandonAutoOpen).
    const { waUrl, waWindow } = claimAutoOpen(
      { master, order, nextStatus: newStatus, config, vendor, trackingUrl },
      claim
    );
    mutate({ orderId, data: { status: newStatus }, waUrl, waWindow, waStatus: newStatus });
  };
}