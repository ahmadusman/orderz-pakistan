// Live order transport for the Vendor Dashboard (Pass E).
//
// Preferred: the platform's native realtime channel (base44.entities.Order
// .subscribe) — the same mechanism KitchenDisplay already uses — for instant
// create / update / delete events.
// Fallback: react-query polling — 15s ALWAYS, including when the tab is hidden
// (full rate). This is the one poll deliberately excluded from the visibility
// backoff: a missed order on the Live Orders strip costs money, so the heartbeat
// never slows down. The realtime channel is the primary transport; the 15s poll
// is a heartbeat so that if realtime silently drops the dashboard still stays
// current and we can detect the failure. See useVisibilityPoll.
//
// Connection state is inferred from data-arrival health (we get no explicit
// socket events from the subscribe API):
//   connected    — last fetch succeeded recently
//   degraded     — a fetch failed (network); retrying
//   disconnected  — no successful data arrival for > 60s
// On recovery from disconnected/degraded we refetch the full current state and
// toast how many orders arrived during the gap.

import { useEffect, useRef, useState, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';

const VISIBLE_INTERVAL = 15000;
const HIDDEN_INTERVAL = 15000; // full rate when hidden — money-critical (excluded from visibility backoff)
const DISCONNECT_MS = 60000;

export function useLiveOrders(vendorId, { enabled = true } = {}) {
  const queryClient = useQueryClient();
  const queryKey = ['recent-orders', vendorId];

  const [status, setStatus] = useState('connected');
  const [lastUpdated, setLastUpdated] = useState(Date.now());
  const statusRef = useRef('connected');
  const lastUpdatedRef = useRef(Date.now());
  const knownIdsRef = useRef(new Set());

  const query = useQuery({
    queryKey,
    queryFn: () => base44.entities.Order.filter({ vendor_id: vendorId }, '-created_date', 50),
    enabled: !!vendorId && enabled,
    staleTime: 0,
    gcTime: 10 * 60 * 1000,
    refetchInterval: () => (document.hidden ? HIDDEN_INTERVAL : VISIBLE_INTERVAL),
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  // Successful data arrival → connected + refresh lastUpdated. On recovery from
  // degraded/disconnected, count orders we didn't know about and toast.
  useEffect(() => {
    if (!query.data) return;
    const ids = new Set(query.data.map((o) => o.id));
    if (statusRef.current === 'degraded' || statusRef.current === 'disconnected') {
      const missed = query.data.filter((o) => !knownIdsRef.current.has(o.id));
      if (missed.length > 0) {
        toast.success(
          `${missed.length} ${missed.length === 1 ? 'order' : 'orders'} arrived while you were offline`
        );
      }
    }
    knownIdsRef.current = ids;
    statusRef.current = 'connected';
    setStatus('connected');
    const now = Date.now();
    lastUpdatedRef.current = now;
    setLastUpdated(now);
  }, [query.data, query.dataUpdatedAt]);

  // Fetch error → degraded (Reconnecting…).
  useEffect(() => {
    if (query.isError && statusRef.current !== 'disconnected') {
      statusRef.current = 'degraded';
      setStatus('degraded');
    }
  }, [query.isError]);

  // Heartbeat: if we haven't received any data for >60s while not connected,
  // escalate to disconnected.
  useEffect(() => {
    const t = setInterval(() => {
      if (statusRef.current === 'disconnected') return;
      if (statusRef.current !== 'connected' && Date.now() - lastUpdatedRef.current > DISCONNECT_MS) {
        statusRef.current = 'disconnected';
        setStatus('disconnected');
      }
    }, 5000);
    return () => clearInterval(t);
  }, []);

  // Realtime subscription — instant updates; also keeps lastUpdated fresh so a
  // quiet restaurant never falsely shows "Reconnecting…".
  useEffect(() => {
    if (!vendorId || !enabled) return;
    let active = true;
    let unsub = () => {};
    try {
      unsub = base44.entities.Order.subscribe((event) => {
        if (!active) return;
        const order = event.data;
        if (!order || order.vendor_id !== vendorId) return;
        queryClient.setQueryData(queryKey, (old = []) => {
          if (event.type === 'create') {
            if (old.some((o) => o.id === order.id)) return old; // dedup
            return [order, ...old].slice(0, 50);
          }
          if (event.type === 'update') {
            return old.map((o) => (o.id === order.id ? { ...o, ...order } : o));
          }
          if (event.type === 'delete') {
            return old.filter((o) => o.id !== order.id);
          }
          return old;
        });
        const now = Date.now();
        lastUpdatedRef.current = now;
        setLastUpdated(now);
        if (statusRef.current !== 'connected') {
          statusRef.current = 'connected';
          setStatus('connected');
        }
      });
    } catch {
      // Subscribe unavailable — polling fallback is already running.
    }
    return () => { active = false; unsub(); };
  }, [vendorId, enabled, queryClient]);

  const refresh = useCallback(() => {
    return queryClient.invalidateQueries({ queryKey }).then(() => query.refetch());
  }, [queryClient, query]);

  return {
    orders: query.data || [],
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    status,
    lastUpdated,
    refresh,
  };
}