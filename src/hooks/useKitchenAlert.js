import { useState, useEffect, useRef, useCallback } from 'react';
import { unlock, isBlocked, getSettings, setSettings, subscribeSettings } from '@/lib/orderAlarm';

/**
 * Detects new orders arriving on the Kitchen Display and drives the visual
 * ticket highlight. The SOUND is owned by the app-level OrderAlertProvider
 * (Pass F) — this hook no longer plays audio itself, so the kitchen never
 * double-bells.
 *
 * @param {Array} orders - The current list of orders from the query
 * @returns {{ newOrderIds: Set, isNewOrder: (id) => boolean, acknowledge: () => void, soundEnabled: boolean, toggleSound: () => void, alertActive: boolean, audioBlocked: boolean }}
 */
export function useKitchenAlert(orders) {
  const [newOrderIds, setNewOrderIds] = useState(new Set());
  const [alertActive, setAlertActive] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(getSettings().enabled);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const prevOrderIdsRef = useRef(new Set());
  const isFirstLoadRef = useRef(true);

  useEffect(() => subscribeSettings(() => setSoundEnabled(getSettings().enabled)), []);

  useEffect(() => { setAudioBlocked(isBlocked()); }, []);

  // Unlock audio on first gesture.
  useEffect(() => {
    const onGesture = () => {
      const ok = unlock();
      setAudioBlocked(!ok);
      if (ok) {
        window.removeEventListener('pointerdown', onGesture);
        window.removeEventListener('keydown', onGesture);
      }
    };
    window.addEventListener('pointerdown', onGesture);
    window.addEventListener('keydown', onGesture);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, []);

  useEffect(() => {
    if (!orders || orders.length === 0) {
      prevOrderIdsRef.current = new Set();
      return;
    }
    const currentIds = new Set(orders.map((o) => o.id));
    if (isFirstLoadRef.current) {
      prevOrderIdsRef.current = currentIds;
      isFirstLoadRef.current = false;
      return;
    }
    const freshIds = new Set();
    currentIds.forEach((id) => { if (!prevOrderIdsRef.current.has(id)) freshIds.add(id); });
    if (freshIds.size > 0) {
      setNewOrderIds((prev) => new Set([...prev, ...freshIds]));
      setAlertActive(true);
    }
    prevOrderIdsRef.current = currentIds;
  }, [orders]);

  // Auto-clear the "new" flag after 30 seconds.
  useEffect(() => {
    if (newOrderIds.size === 0) return;
    const timer = setTimeout(() => setNewOrderIds(new Set()), 30000);
    return () => clearTimeout(timer);
  }, [newOrderIds]);

  const acknowledge = useCallback(() => {
    setAlertActive(false);
    setNewOrderIds(new Set());
  }, []);

  const toggleSound = useCallback(() => {
    const next = !getSettings().enabled;
    if (next) unlock(); // unlock audio on enable
    setSettings({ enabled: next });
    setSoundEnabled(next);
  }, []);

  const isNewOrder = useCallback((id) => newOrderIds.has(id), [newOrderIds]);

  return { newOrderIds, isNewOrder, acknowledge, soundEnabled, toggleSound, alertActive, audioBlocked };
}