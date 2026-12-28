import React, { useState } from 'react';
import OrderTypeTabs from '@/components/webmenu/variants/OrderTypeTabs';
import useSharedOrderType from '@/hooks/useSharedOrderType';

// The Menu screen's Pickup / Delivery / Schedule selector, bound to the shared
// order-type store. Because it reads and writes that store directly it needs no
// order state from the layout it sits in: every menu layout can render the same
// control and the cart always shows the same selection.
//
// Only the modes the restaurant offers are rendered, and a refused choice (a
// disabled mode, or Schedule with no bookable slot inside opening hours) leaves
// the previous selection in place and says why.
export default function OrderTypeSelector({
  orderTypes = [],
  scheduleEnabled = true,
  style = 'pills',
  size = 'default',
  className = '',
  bookATable = false,
  onBookATable,
}) {
  const { value, setType } = useSharedOrderType();
  const [notice, setNotice] = useState('');

  const offered = (orderTypes.length ? orderTypes : ['pickup', 'delivery'])
    .filter((t) => t === 'pickup' || t === 'delivery');

  const handleSelect = (type) => {
    const applied = setType(type);
    if (applied) setNotice('');
    else if (type === 'schedule') setNotice('No scheduled times are available right now.');
    else setNotice('That order type is not available.');
  };

  return (
    <div className={className}>
      <OrderTypeTabs
        style={style}
        size={size}
        orderTypes={offered}
        activeType={value}
        onSelect={handleSelect}
        scheduleEnabled={scheduleEnabled}
        bookATable={bookATable}
        onBookATable={onBookATable}
      />
      {notice && (
        <p className="text-xs mt-2" style={{ color: '#B42318' }}>{notice}</p>
      )}
    </div>
  );
}