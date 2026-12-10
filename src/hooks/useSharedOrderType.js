import { useSyncExternalStore } from 'react';
import {
  getOrderType,
  setOrderType,
  setOrderTypeValue,
  subscribeOrderType,
  orderTypeValue,
} from '@/lib/orderTypeStore';

// Subscribes a component to the shared order-type selection (see
// lib/orderTypeStore). Every menu layout and the cart read the same value, so
// the choice made on one screen is already selected on the other.
//
//   const { mode, scheduled, slot, value, setType } = useSharedOrderType();
//   value   → 'pickup' | 'delivery' | 'schedule'   (what a selector shows)
//   slot    → ISO date/time of the scheduled slot (null until one is picked)
//   setType → (value) => boolean                  (false = refused, e.g. a
//             disabled mode, or Schedule with no bookable slot)
export default function useSharedOrderType() {
  const selection = useSyncExternalStore(subscribeOrderType, getOrderType, getOrderType);
  return {
    mode: selection.mode,
    scheduled: selection.scheduled,
    slot: selection.slot || null,
    value: orderTypeValue(selection),
    setType: setOrderTypeValue,
    set: setOrderType,
  };
}