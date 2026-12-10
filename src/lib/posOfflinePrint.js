import { buildCustomerReceipt } from '@/lib/receiptLayout';
import { encodeJob } from '@/lib/escpos';
import { sendBytes } from '@/lib/printBridge';
import { readCachedPrinters, nowOnServer } from '@/lib/posOfflineStore';

// Offline receipt printing. Web Bluetooth / WebUSB write straight from this
// device to the paired printer over the device's own radio — no network is
// involved — so an offline sale can still hand the customer a receipt. The
// total printed is provisional and the receipt says so, small, under the
// total: "Provisional - final total confirmed on sync".

export function buildProvisionalReceiptDoc({ order, vendorInfo, width }) {
  return buildCustomerReceipt(
    {
      ...order,
      created_date: order.created_date || nowOnServer().toISOString(),
      payment_status: 'paid',
    },
    {
      vendor_store_name: vendorInfo.vendor_store_name,
      vendor_currency: vendorInfo.vendor_currency,
      vendor_phone: vendorInfo.vendor_phone,
      vendor_tax: vendorInfo.vendor_tax || null,
    },
    width,
    { provisional: true, kickDrawer: order.payment_method === 'cash' }
  );
}

export async function printProvisionalReceipt({ order, vendorInfo }) {
  const printers = (await readCachedPrinters()).filter(
    (p) => (p.connection === 'bluetooth' || p.connection === 'usb') && p.device_id
  );
  if (printers.length === 0) return { ok: false, reason: 'no_printer' };
  const printer =
    printers.find((p) => Array.isArray(p.roles) && p.roles.includes('receipt')) || printers[0];
  try {
    const doc = buildProvisionalReceiptDoc({
      order,
      vendorInfo,
      width: printer.paper_width || '80mm',
    });
    const bytes = encodeJob(doc, {
      imageMode: printer.char_mode === 'image',
      drawerOpts:
        printer.cash_drawer && order.payment_method === 'cash'
          ? {
              pin: printer.drawer_pin === 'pin5' ? 1 : 0,
              pulseOn: printer.drawer_pulse_on ?? 25,
              pulseOff: printer.drawer_pulse_off ?? 250,
            }
          : undefined,
    });
    await sendBytes(printer, bytes);
    return { ok: true, printerName: printer.name };
  } catch (e) {
    return { ok: false, reason: e?.message || 'Print failed' };
  }
}