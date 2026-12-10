import { useCallback, useEffect, useState } from 'react';

// A tiny persisted set of ids (saved restaurant, saved dishes) held in
// localStorage on the customer's device. No backend, no account needed — it
// survives reloads and is scoped by the caller's key (per vendor).
export default function useSavedSet(storageKey) {
  const [ids, setIds] = useState([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setIds(Array.isArray(parsed) ? parsed : []);
    } catch {
      setIds([]);
    }
  }, [storageKey]);

  const toggle = useCallback((id) => {
    if (!id) return;
    setIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Private mode / quota — the in-memory toggle still works for the visit.
      }
      return next;
    });
  }, [storageKey]);

  return [ids, toggle];
}