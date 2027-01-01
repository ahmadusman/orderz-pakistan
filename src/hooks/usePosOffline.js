import { useCallback, useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { orderErrorMessage } from '@/lib/orderErrorMessage';
import {
  listQueue,
  putQueueRecord,
  patchQueueRecord,
  deleteQueueRecord,
  saveServerClock,
  loadServerClock,
  nowOnServer,
} from '@/lib/posOfflineStore';

// Offline POS queue + sync engine.
//
// The queue holds intent, never prices: order_data carries items/choices and
// the client_order_id idempotency key; provisional_* totals exist only for
// the offline receipt and the post-sync discrepancy check. Sync replays every
// queued order through the SAME create_pos_order action (price_mode: 'server')
// that prices it authoritatively — there is no second order path.
//
// Rejected and price-flagged orders NEVER auto-void: they stay in the queue as
// Needs Attention until a human retries or resolves them with a note.

const REJECT_AFTER_ATTEMPTS = 3;

export default function usePosOffline({ terminalToken }) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [queue, setQueue] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [storageError, setStorageError] = useState(null);
  const syncRef = useRef(false);

  const refresh = useCallback(async () => {
    setQueue(await listQueue());
  }, []);

  useEffect(() => {
    loadServerClock().then(refresh);
  }, [refresh]);

  // C7: keep isOnline in sync with real connectivity after page load. Without
  // this, isOnline is frozen at the load-time value: a till that loads online
  // then loses Wi-Fi keeps thinking it is online (checkout hits the network and
  // the cash sale is NOT queued), and one booted offline stays "offline" after
  // reconnecting until a reload.
  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const syncQueue = useCallback(async () => {
    if (syncRef.current || !navigator.onLine) return;
    const pending = (await listQueue()).filter(
      (r) => r.status === 'queued' || r.status === 'retrying'
    );
    if (pending.length === 0) return;
    syncRef.current = true;
    setSyncing(true);

    let synced = 0;
    let flagged = 0;
    let rejected = 0;

    for (const rec of pending) {
      try {
        const res = await base44.functions.invoke('managePOSTerminal', {
          action: 'create_pos_order',
          terminal_token: terminalToken,
          // price_mode 'server' = the stored menu prices this order
          // authoritatively; client_order_id makes a replay idempotent.
          order_data: { ...rec.order_data, price_mode: 'server' },
        });
        const d = res.data || {};
        if (d.success) {
          const diff = Math.abs((Number(d.total) || 0) - (Number(rec.provisional_total) || 0));
          if (diff > 0.01) {
            // The order went through at the server price — the difference is
            // flagged for the vendor, never silently accepted.
            await patchQueueRecord(rec.id, {
              status: 'flagged',
              server_total: d.total,
              server_order_number: d.order_number,
            });
            flagged += 1;
          } else {
            await deleteQueueRecord(rec.id);
            synced += 1;
          }
          // Late receipts / kitchen tickets ride the existing queue system.
          if (!d.duplicate && d.order_id) {
            base44.functions
              .invoke('managePOSTerminal', {
                action: 'queue_receipt',
                terminal_token: terminalToken,
                order_id: d.order_id,
                payment_method: rec.order_data.payment_method || 'cash',
                has_cash: (rec.order_data.payment_method || 'cash') === 'cash',
              })
              .catch(() => {});
          }
        } else {
          // Business rejection (item removed from menu, terminal deactivated…)
          // — stays visible in Needs Attention until a human decides.
          await patchQueueRecord(rec.id, {
            status: 'rejected',
            reject_reason: orderErrorMessage(res, 'The server rejected this order.'),
          });
          rejected += 1;
        }
      } catch (e) {
        // Transport/runtime failure: could be a dead connection or a thrown
        // business error. After REJECT_AFTER_ATTEMPTS consecutive failures it
        // becomes a loud, reviewable, retryable rejection — never a silent
        // drop, and never an endless invisible retry loop.
        const attempts = (rec.attempts || 0) + 1;
        if (attempts >= REJECT_AFTER_ATTEMPTS) {
          await patchQueueRecord(rec.id, {
            status: 'rejected',
            reject_reason: e?.message || 'Sync failed repeatedly',
          });
          rejected += 1;
        } else {
          await patchQueueRecord(rec.id, { attempts, last_error: e?.message || '' });
        }
        break; // the connection is likely gone — stop the batch
      }
    }

    syncRef.current = false;
    setSyncing(false);
    await refresh();

    if (rejected > 0)
      toast.error(
        `${rejected} offline order${rejected > 1 ? 's were' : ' was'} rejected on sync — review in Needs Attention.`
      );
    if (flagged > 0)
      toast.error(
        `${flagged} synced order${flagged > 1 ? 's' : ''} total${flagged > 1 ? 's' : ''} differ${flagged > 1 ? '' : 's'} from the offline total — review in Needs Attention.`
      );
    else if (synced > 0)
      toast.success(`Synced ${synced} offline order${synced > 1 ? 's' : ''}.`);
  }, [terminalToken, refresh]);

  // Auto-sync when connectivity returns + periodically while online with
  // orders still queued.
  useEffect(() => {
    const onOnline = () => syncQueue();
    window.addEventListener('online', onOnline);
    const interval = setInterval(() => syncQueue(), 30000);
    return () => {
      window.removeEventListener('online', onOnline);
      clearInterval(interval);
    };
  }, [syncQueue]);

  // Queue an order locally. Throws (QueueStorageError) loudly when the device
  // cannot persist it — the caller must treat that as "the sale did NOT save".
  const enqueueOrder = useCallback(
    async (orderData, provisional) => {
      const record = {
        id: orderData.client_order_id,
        status: 'queued',
        attempts: 0,
        queued_at: nowOnServer().toISOString(),
        order_data: orderData,
        provisional_total: provisional.total,
        provisional_subtotal: provisional.subtotal,
        provisional_tax: provisional.tax,
        currency: provisional.currency,
      };
      try {
        await putQueueRecord(record);
        setStorageError(null);
      } catch (e) {
        setStorageError(e.message);
        throw e;
      }
      await refresh();
      return record;
    },
    [refresh]
  );

  const retryRecord = useCallback(
    async (id) => {
      await patchQueueRecord(id, { status: 'retrying', attempts: 0, reject_reason: null });
      await refresh();
      syncQueue();
    },
    [refresh, syncQueue]
  );

  const resolveRecord = useCallback(
    async (id, note) => {
      await patchQueueRecord(id, {
        status: 'resolved',
        resolution_note: note || '',
        resolved_at: nowOnServer().toISOString(),
      });
      await refresh();
    },
    [refresh]
  );

  const pending = queue.filter((r) => r.status === 'queued' || r.status === 'retrying');
  const needsAttention = queue.filter((r) => r.status === 'rejected' || r.status === 'flagged');

  return {
    isOnline,
    isOffline: !isOnline,
    queue,
    pending,
    pendingCount: pending.length,
    needsAttention,
    syncing,
    storageError,
    enqueueOrder,
    retryRecord,
    resolveRecord,
    syncQueue,
    recordServerClock: saveServerClock,
  };
}