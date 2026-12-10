// Web Bluetooth / WebUSB transports for the browser print bridge.
//
// IMPORTANT platform fact: Web Bluetooth and WebUSB are NOT exposed inside a
// plain Android WebView — which is what the store-wrappered app is. They ARE
// available in Chrome on Android (browser tab, Custom Tab, TWA, or a PWA
// installed from Chrome). iOS never has them. getBridgeSupport() reports this
// so the UI can tell the vendor what to do instead of failing silently.

export function getBridgeSupport() {
  const bluetooth = !!(navigator.bluetooth && typeof navigator.bluetooth.requestDevice === 'function');
  const usb = !!(navigator.usb && typeof navigator.usb.requestDevice === 'function');
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isAndroid = /android/i.test(navigator.userAgent);
  return {
    bluetooth,
    usb,
    isIOS,
    isAndroid,
    // Neither API on a mobile OS → almost certainly a WebView shell (or iOS,
    // which never supports either). Chrome on Android exposes both.
    needsChrome: (isAndroid || isIOS) && !bluetooth && !usb,
  };
}

// Candidate GATT services/characteristics used by commodity BLE ESC/POS
// printers (0x18F0/0x2AF1 and the 0xFFxx family are the common ones). We
// accept any device and, at connect time, use the first writable
// characteristic on the first service that offers one — that is how nearly
// all cheap BLE receipt printers are wired.
const BLE_SERVICES = [0x18f0, 0xff00, 0xfff0, 0xffe0, 0xae30, '6e400001-b5a3-f393-e0a9-e50e24dcca9e'];
const CHUNK_BLE = 100; // safe under default BLE writes
const CHUNK_USB = 4096;
const BLE_DELAY = 20; // ms between chunks — tiny printers have small buffers
const CONN_TTL = 30000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Pairing ──
// The browser remembers the device grant per origin across page reloads AND
// device restarts; we also store the id on the Printer record so the POS can
// match the paired device without asking again.
export async function pairBluetooth() {
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_SERVICES,
  });
  return { deviceId: device.id, name: device.name || 'Bluetooth printer' };
}

export async function pairUsb() {
  const device = await navigator.usb.requestDevice({ filters: [] });
  const id = device.serialNumber
    ? String(device.serialNumber)
    : `usb-${device.vendorId}-${device.productId}`;
  return { deviceId: id, name: device.productName || 'USB printer' };
}

export const pairDevice = (connection) =>
  connection === 'usb' ? pairUsb() : pairBluetooth();

// ── Connections (cached, reconnect on failure) ──
const connections = new Map(); // device_id → { kind, device, ch|ep, at }

async function connectBluetooth(printer) {
  const devices = await navigator.bluetooth.getDevices();
  const device = devices.find((d) => d.id === printer.device_id);
  if (!device) throw new Error('Printer is not paired with this device — pair it from Printers.');
  const server = await device.gatt.connect();
  for (const svc of await server.getPrimaryServices()) {
    for (const ch of await svc.getCharacteristics()) {
      if (ch.properties.write || ch.properties.writeWithoutResponse) {
        return { kind: 'ble', device, ch };
      }
    }
  }
  try { device.gatt.disconnect(); } catch { /* already gone */ }
  throw new Error('No writable print channel on this printer.');
}

async function connectUsb(printer) {
  const devices = await navigator.usb.getDevices();
  const device = devices.find(
    (d) =>
      (d.serialNumber && String(d.serialNumber) === printer.device_id) ||
      `usb-${d.vendorId}-${d.productId}` === printer.device_id
  );
  if (!device) throw new Error('Printer is not paired with this device — pair it from Printers.');
  if (!device.opened) await device.open();
  if (!device.configuration) await device.selectConfiguration(1);
  for (const iface of device.configuration.interfaces) {
    const ep = (iface.alternate.endpoints || []).find((e) => e.direction === 'out');
    if (ep) {
      await device.claimInterface(iface.interfaceNumber);
      return { kind: 'usb', device, ep };
    }
  }
  throw new Error('No printer output endpoint found on this device.');
}

async function getConnection(printer) {
  const cached = connections.get(printer.device_id);
  if (cached) {
    const stale = Date.now() - cached.at > CONN_TTL;
    const dead = cached.kind === 'ble' && (!cached.device.gatt || !cached.device.gatt.connected);
    if (!stale && !dead) return cached;
    connections.delete(printer.device_id);
  }
  const conn = printer.connection === 'usb'
    ? await connectUsb(printer)
    : await connectBluetooth(printer);
  conn.at = Date.now();
  connections.set(printer.device_id, conn);
  return conn;
}

function friendlyError(e) {
  const raw = `${e?.name || ''} ${e?.message || ''}`;
  if (/timed out|networkerror|connect.*fail|not ready/i.test(raw)) {
    return 'Printer not reachable — it may be off, out of range, or out of paper.';
  }
  if (/claiminterface|busy/i.test(raw)) {
    return 'The printer is in use by another app on this device. Close other printing apps and retry.';
  }
  return e?.message || 'Print failed';
}

async function writeAll(conn, data) {
  if (conn.kind === 'usb') {
    for (let o = 0; o < data.length; o += CHUNK_USB) {
      await conn.device.transferOut(conn.ep.endpointNumber, data.slice(o, o + CHUNK_USB));
    }
    return;
  }
  for (let o = 0; o < data.length; o += CHUNK_BLE) {
    const chunk = data.slice(o, o + CHUNK_BLE);
    if (conn.ch.properties.writeWithoutResponse) await conn.ch.writeValueWithoutResponse(chunk);
    else await conn.ch.writeValue(chunk);
    await sleep(BLE_DELAY);
  }
}

// Send raw ESC/POS bytes to a paired printer. Throws a plain-English error on
// failure; the caller marks the job failed/retrying so it never vanishes.
export async function sendBytes(printer, bytes) {
  try {
    const conn = await getConnection(printer);
    await writeAll(conn, bytes);
  } catch (e) {
    if (printer.device_id) connections.delete(printer.device_id);
    throw new Error(friendlyError(e));
  }
}

// Print a small confirmation strip from the pairing dialog so the vendor sees
// paper come out before trusting the pairing.
export async function sendTestPrint(printer) {
  const enc = new TextEncoder().encode(
    `\n\nORDERFLOW TEST PRINT\n${(printer.name || 'Printer') + ' OK'}\n\n\n`
  );
  const payload = new Uint8Array([...enc, 0x1d, 0x56, 0x00, 0x1b, 0x4a, 0x03]);
  await sendBytes(printer, payload);
}