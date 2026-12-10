import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { base44 } from '@/api/base44Client';
import SegmentedControl from '@/components/dashboard/SegmentedControl';
import EmptyState from '@/components/dashboard/EmptyState';
import { ListSkeleton } from '@/components/dashboard/Skeleton';
import {
  MessageCircle, ExternalLink, Search, Star, AlertTriangle, Users, ShoppingBag,
} from 'lucide-react';

// WhatsApp Business Center card (operate band, right column) — restyled from
// the old card+tabs widget. Every existing action survives: Open Web, the
// searchable customer list with per-customer Chat, the recent-orders list
// with per-order Message (same status-update message), New chat, Promo
// message, and the Surveys / Feedback / Templates engagement links. Up to
// three rows are visible; the list scrolls so no contact is cut off.
const WhatsAppIntegration = React.memo(function WhatsAppIntegration({ vendorId, vendorPhone, menuUrl }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tab, setTab] = useState('customers');
  const [whatsappWindow, setWhatsappWindow] = useState(null);

  // Fetch recent orders for customer list
  const { data: recentOrders = [], isLoading: ordersLoading, isError: ordersError, refetch: refetchOrders } = useQuery({
    queryKey: ['whatsapp-orders', vendorId],
    queryFn: () => base44.entities.Order.filter({ vendor_id: vendorId }, '-created_date', 100),
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
    enabled: !!vendorId
  });

  // Fetch customers
  const { data: customers = [], isLoading: customersLoading, isError: customersError, refetch: refetchCustomers } = useQuery({
    queryKey: ['whatsapp-customers', vendorId],
    queryFn: () => base44.entities.Customer.filter({ vendor_id: vendorId }),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    enabled: !!vendorId
  });

  // Get unique customers with last order info
  const customerContacts = React.useMemo(() => {
    const contactMap = new Map();

    recentOrders.forEach(order => {
      if (order.customer_phone) {
        const existing = contactMap.get(order.customer_phone);
        if (!existing || new Date(order.created_date) > new Date(existing.last_order_date)) {
          contactMap.set(order.customer_phone, {
            name: order.customer_name,
            phone: order.customer_phone,
            last_order_date: order.created_date,
            order_count: (existing?.order_count || 0) + 1,
            last_order_total: order.total_amount
          });
        }
      }
    });

    customers.forEach(customer => {
      if (customer.phone && !contactMap.has(customer.phone)) {
        contactMap.set(customer.phone, {
          name: customer.name,
          phone: customer.phone,
          last_order_date: customer.last_order_date,
          order_count: customer.total_orders || 0,
          total_spent: customer.total_spent || 0
        });
      }
    });

    return Array.from(contactMap.values())
      .sort((a, b) => new Date(b.last_order_date) - new Date(a.last_order_date));
  }, [recentOrders, customers]);

  const filteredContacts = customerContacts.filter(contact =>
    contact.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    contact.phone?.includes(searchQuery)
  );

  const openWhatsAppWeb = () => {
    const url = 'https://web.whatsapp.com';
    const popup = window.open(url, 'WhatsAppWeb', 'width=1200,height=800,scrollbars=yes,resizable=yes');
    setWhatsappWindow(popup);
  };

  const openChatWithCustomer = (phone, message = '') => {
    const formattedPhone = phone.replace(/[^0-9]/g, '');
    const encodedMessage = encodeURIComponent(message);
    const url = `https://web.whatsapp.com/send?phone=${formattedPhone}&text=${encodedMessage}`;
    window.open(url, 'WhatsAppWeb', 'width=1200,height=800,scrollbars=yes,resizable=yes');
  };

  const getDefaultMessage = (customerName) => {
    return `Hi ${customerName || 'there'}! Thank you for ordering from us. How can I help you today?`;
  };

  const initials = (name) =>
    (name || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();

  // Get recent messages (from orders)
  const recentMessages = recentOrders
    .filter(o => o.customer_phone)
    .slice(0, 10)
    .map(order => ({
      id: order.id,
      customer: order.customer_name,
      phone: order.customer_phone,
      orderNumber: order.order_number,
      status: order.status,
      date: order.created_date
    }));

  return (
    <div className="vd-card flex flex-col gap-3 px-5 py-[18px]">
      {/* Header: h2 + sub-line + Open Web link right */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="vd-h2">WhatsApp Business Center</h2>
          <p className="mt-0.5 text-xs text-vd-meta">Talk to your customers instantly</p>
        </div>
        <button
          onClick={openWhatsAppWeb}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-vd-accent hover:underline"
        >
          Open Web <ExternalLink className="h-3 w-3" />
        </button>
      </div>

      <SegmentedControl
        ariaLabel="WhatsApp lists"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'customers', label: `Customers (${filteredContacts.length})` },
          { value: 'recent', label: `Recent orders (${recentMessages.length})` },
        ]}
      />

      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-vd-meta" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by name or phone…"
          className="h-[34px] w-full rounded-vd-control border border-vd-border bg-vd-card pl-8 pr-3 text-[13px] text-vd-body placeholder:text-vd-meta focus:border-vd-accent focus:outline-none"
        />
      </div>

      {/* Up to 3 rows visible; scrolls so every contact/order stays reachable */}
      <div className="flex max-h-[168px] flex-col gap-1.5 overflow-y-auto">
        {tab === 'customers' ? (
          customersError ? (
            <EmptyState
              icon={AlertTriangle}
              title="Couldn't load customers"
              description="Your customer list didn't load."
              action={{ label: 'Retry', onClick: refetchCustomers }}
            />
          ) : customersLoading ? (
            <ListSkeleton rows={3} />
          ) : filteredContacts.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No customers yet"
              description="Customers appear here after their first order."
              action={menuUrl ? { label: 'Share your menu link →', onClick: () => { navigator.clipboard.writeText(menuUrl); toast.success('Link copied!'); } } : undefined}
            />
          ) : (
            filteredContacts.map((contact, index) => (
              <div key={index} className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-vd-accentSoft text-xs font-semibold text-vd-accentText">
                  {initials(contact.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-vd-text">{contact.name || 'Unknown'}</p>
                  <p className="truncate text-xs text-vd-meta">
                    {contact.order_count || 0} orders
                    {contact.total_spent > 0 ? ` · spent ${contact.total_spent}` : ''}
                    {contact.phone ? ` · ${contact.phone}` : ''}
                  </p>
                </div>
                <button
                  onClick={() => openChatWithCustomer(contact.phone, getDefaultMessage(contact.name))}
                  className="h-7 shrink-0 rounded-vd-control border border-vd-border px-2.5 text-xs font-semibold text-vd-body transition hover:border-vd-accent"
                >
                  Chat
                </button>
              </div>
            ))
          )
        ) : (
          ordersError ? (
            <EmptyState
              icon={AlertTriangle}
              title="Couldn't load orders"
              description="Your recent orders didn't load."
              action={{ label: 'Retry', onClick: refetchOrders }}
            />
          ) : ordersLoading ? (
            <ListSkeleton rows={3} />
          ) : recentMessages.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="No orders yet"
              description="Orders placed through any channel will show here."
            />
          ) : (
            recentMessages.map((msg) => (
              <div key={msg.id} className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-vd-accentSoft text-xs font-semibold text-vd-accentText">
                  {initials(msg.customer)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-vd-text">{msg.customer || 'Unknown'}</p>
                  <p className="truncate text-xs text-vd-meta">
                    #{msg.orderNumber} · {msg.status} · {new Date(msg.date).toLocaleDateString()}
                  </p>
                </div>
                <button
                  onClick={() => {
                    const message = `Hi ${msg.customer}! Your order #${msg.orderNumber} is ${msg.status}. ${
                      msg.status === 'pending' ? 'We are preparing it now!' :
                      msg.status === 'preparing' ? 'Your food is being prepared!' :
                      msg.status === 'ready' ? 'Your order is ready for pickup/delivery!' :
                      msg.status === 'delivered' ? 'Thank you for your order! Hope you enjoyed it!' :
                      'Need any help?'
                    }`;
                    openChatWithCustomer(msg.phone, message);
                  }}
                  className="h-7 shrink-0 rounded-vd-control border border-vd-border px-2.5 text-xs font-semibold text-vd-body transition hover:border-vd-accent"
                >
                  Message
                </button>
              </div>
            ))
          )
        )}
      </div>

      {/* New chat / Promo message */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => openChatWithCustomer('', 'Hello! Welcome to our restaurant!')}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-vd-control bg-vd-accent px-3 text-[13px] font-semibold text-white transition hover:opacity-90"
        >
          <MessageCircle className="h-3.5 w-3.5" /> New chat
        </button>
        <button
          onClick={() => {
            const message = `🎉 Special Offer! Order now and get 20% off on your next purchase!`;
            navigator.clipboard.writeText(message);
            toast.success('Message copied! Open WhatsApp to send.');
          }}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-vd-control border border-vd-border bg-vd-card px-3 text-[13px] font-semibold text-vd-body transition hover:border-vd-accent"
        >
          <Star className="h-3.5 w-3.5" /> Promo message
        </button>
      </div>

      {/* Engagement tools footer */}
      <div className="flex items-center gap-1.5 border-t border-vd-divider pt-3 text-xs">
        <span className="text-vd-meta">Engagement tools</span>
        <Link to={createPageUrl('SurveyManagement')} className="font-semibold text-vd-accent hover:underline">Surveys</Link>
        <span className="text-vd-meta">·</span>
        <Link to={createPageUrl('FeedbackManagement')} className="font-semibold text-vd-accent hover:underline">Feedback</Link>
        <span className="text-vd-meta">·</span>
        <Link to={createPageUrl('TemplateManagement')} className="font-semibold text-vd-accent hover:underline">Templates</Link>
      </div>
    </div>
  );
});

export default WhatsAppIntegration;