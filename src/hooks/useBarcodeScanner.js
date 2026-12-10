import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Detects input from a USB/Bluetooth barcode scanner (which acts as a HID keyboard).
 * Scanners typically type a sequence of characters very quickly (faster than a human
 * could type) and end with an Enter key. This hook distinguishes scanner input from
 * human typing by measuring the time between keystrokes.
 *
 * @param {Array} menuItems - Menu items to match against (must have `barcode` or `sku` field)
 * @param {Function} onScan - Callback when a barcode is scanned
 * @param {Boolean} enabled - Whether the scanner is active
 */
export function useBarcodeScanner(menuItems, onScan, enabled = true) {
  const [isListening, setIsListening] = useState(enabled);
  const [lastScan, setLastScan] = useState(null);
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const MAX_DELAY = 50; // ms between keys to be considered a scanner (humans type ~100ms+)

  useEffect(() => {
    if (!isListening) return;

    const handleKeyDown = (e) => {
      // Skip if user is typing in an input/textarea/search field
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;

      const now = Date.now();

      if (e.key === 'Enter') {
        if (bufferRef.current.length >= 3 && now - lastKeyTimeRef.current < MAX_DELAY * 3) {
          const barcode = bufferRef.current.trim();
          setLastScan(barcode);
          onScanRef.current?.(barcode);
        }
        bufferRef.current = '';
        lastKeyTimeRef.current = 0;
        return;
      }

      // Only track printable characters
      if (e.key.length === 1) {
        if (now - lastKeyTimeRef.current > MAX_DELAY) {
          bufferRef.current = '';
        }
        bufferRef.current += e.key;
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isListening]);

  const toggle = useCallback(() => setIsListening((prev) => !prev), []);

  return { isListening, toggle, lastScan, setIsListening };
}