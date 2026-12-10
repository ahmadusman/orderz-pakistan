// Loads JsBarcode from cdnjs once and caches the promise, so the loyalty card
// can render its barcode without bundling the library. Version is pinned —
// swapping it is a deliberate change, never a silent "latest".
const JSBARCODE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jsbarcode/3.12.3/JsBarcode.all.min.js';

let loader = null;

export function loadJsBarcode() {
  if (typeof window !== 'undefined' && window.JsBarcode) return Promise.resolve(window.JsBarcode);
  if (loader) return loader;

  loader = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = JSBARCODE_URL;
    script.async = true;
    script.onload = () => {
      if (window.JsBarcode) resolve(window.JsBarcode);
      else reject(new Error('JsBarcode did not initialise'));
    };
    script.onerror = () => {
      loader = null; // allow a retry on the next mount
      reject(new Error('Failed to load JsBarcode'));
    };
    document.head.appendChild(script);
  });

  return loader;
}