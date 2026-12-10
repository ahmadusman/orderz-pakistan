import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';

const QUEUE_KEY = 'waiter_offline_queue';

/**
 * Offline queue for waiter tablets.
 *
 * Sends (new checks and rounds) are queued in localStorage while offline and
 * replayed through the server action in order when the connection returns —
 * the server's atomic append ($push/$inc) makes replayed rounds merge-safe.
 *
 * Voids are NOT queued: a void the kitchen never sees is the exact failure the
 * void feature exists to prevent, so the UI blocks voids while offline.
 */
export function useWaiterOffline(onSynced) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [queue, setQueue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(QUEUE_KEY)) || [];
    } catch {
      return [];
    }
  });
  const drainingRef = useRef(false);

  useEffect(() => {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  }, [queue]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const queueOp = (payload) => {
    setQueue((q) => [...q, { id: `wq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, payload }]);
  };

  const removeOp = (id) => {
    setQueue((q) => q.filter((op) => op.id !== id));
  };

  const drain = async () => {
    if (drainingRef.current || !navigator.onLine || queue.length === 0) return;
    drainingRef.current = true;
    try {
      for (const op of [...queue]) {
        const res = await base44.functions.invoke('managePOSTerminal', op.payload);
        if (res.data?.success || res.data?.order) {
          removeOp(op.id);
        } else {
          // A rejected op stays queued (e.g. the check was closed while
          // offline) — surfaced as a pending item so it isn't lost silently.
          console.warn('Queued waiter op rejected:', res.data?.error);
        }
      }
      if (onSynced) onSynced();
    } finally {
      drainingRef.current = false;
    }
  };

  useEffect(() => {
    if (isOnline && queue.length > 0) {
      drain();
    }
  }, [isOnline, queue.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    isOnline,
    queuedCount: queue.length,
    queueOp,
    isSyncing: drainingRef.current,
  };
}