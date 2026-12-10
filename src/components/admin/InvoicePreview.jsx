import React from 'react';
import { Badge } from '@/components/ui/badge';

export default function InvoicePreview({ invoice, template }) {
  const primaryColor = template?.primary_color || '#3B82F6';
  const secondaryColor = template?.secondary_color || '#1E40AF';

  const statusColors = {
    draft: 'bg-gray-500',
    sent: 'bg-blue-500',
    paid: 'bg-green-500',
    overdue: 'bg-red-500',
    cancelled: 'bg-gray-400'
  };

  return (
    <div id="invoice-content" className="bg-white p-8 max-w-[800px] mx-auto shadow-lg" style={{ fontFamily: 'Arial, sans-serif' }}>
      {/* Header */}
      <div className="flex justify-between items-start mb-8 pb-6 border-b-4" style={{ borderColor: primaryColor }}>
        <div>
          {template?.company_logo_url ? (
            <img src={template.company_logo_url} alt="Company Logo" className="h-16 mb-2 object-contain" />
          ) : (
            <h1 className="text-3xl font-bold" style={{ color: primaryColor }}>
              {template?.company_name || 'OrderFlow'}
            </h1>
          )}
          <p className="text-gray-600 text-sm mt-1">{template?.company_address || ''}</p>
          <p className="text-gray-600 text-sm">{template?.company_email || ''}</p>
          <p className="text-gray-600 text-sm">{template?.company_phone || ''}</p>
          {template?.tax_id && <p className="text-gray-600 text-sm">Tax ID: {template.tax_id}</p>}
        </div>
        <div className="text-right">
          <h2 className="text-4xl font-bold" style={{ color: secondaryColor }}>INVOICE</h2>
          <p className="text-lg font-semibold mt-2">#{invoice.invoice_number}</p>
          <Badge className={`${statusColors[invoice.status]} mt-2`}>
            {invoice.status?.toUpperCase()}
          </Badge>
        </div>
      </div>

      {/* Bill To & Invoice Details */}
      <div className="grid grid-cols-2 gap-8 mb-8">
        <div>
          <h3 className="text-sm font-semibold text-gray-500 uppercase mb-2">Bill To</h3>
          <p className="font-bold text-lg">{invoice.vendor_name}</p>
          <p className="text-gray-600">{invoice.vendor_email}</p>
        </div>
        <div className="text-right">
          <div className="space-y-1">
            <p><span className="text-gray-500">Issue Date:</span> <span className="font-medium">{new Date(invoice.created_date || new Date()).toLocaleDateString()}</span></p>
            <p><span className="text-gray-500">Due Date:</span> <span className="font-medium">{invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'N/A'}</span></p>
            <p><span className="text-gray-500">Billing Period:</span> <span className="font-medium">
              {invoice.billing_period_start && invoice.billing_period_end 
                ? `${new Date(invoice.billing_period_start).toLocaleDateString()} - ${new Date(invoice.billing_period_end).toLocaleDateString()}`
                : 'N/A'}
            </span></p>
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className="mb-8">
        <table className="w-full">
          <thead>
            <tr style={{ backgroundColor: primaryColor }} className="text-white">
              <th className="text-left py-3 px-4">Description</th>
              <th className="text-center py-3 px-4">Qty</th>
              <th className="text-right py-3 px-4">Rate</th>
              <th className="text-right py-3 px-4">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b">
              <td className="py-4 px-4">
                <p className="font-medium">{invoice.subscription_package?.replace('_', ' ').toUpperCase()} Subscription</p>
                <p className="text-sm text-gray-500">Annual subscription plan (billed yearly)</p>
              </td>
              <td className="text-center py-4 px-4">1</td>
              <td className="text-right py-4 px-4">{invoice.currency} {invoice.amount?.toLocaleString()}</td>
              <td className="text-right py-4 px-4 font-medium">{invoice.currency} {invoice.amount?.toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Usage Metrics */}
      {invoice.usage_metrics && (
        <div className="mb-8 p-4 bg-gray-50 rounded-lg">
          <h3 className="text-sm font-semibold text-gray-500 uppercase mb-3">Usage Summary</h3>
          <div className="grid grid-cols-4 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold" style={{ color: primaryColor }}>{invoice.usage_metrics.total_orders || 0}</p>
              <p className="text-xs text-gray-500">Orders</p>
            </div>
            <div>
              <p className="text-2xl font-bold" style={{ color: primaryColor }}>{invoice.currency} {(invoice.usage_metrics.total_revenue || 0).toLocaleString()}</p>
              <p className="text-xs text-gray-500">Revenue</p>
            </div>
            <div>
              <p className="text-2xl font-bold" style={{ color: primaryColor }}>{invoice.usage_metrics.menu_items || 0}</p>
              <p className="text-xs text-gray-500">Menu Items</p>
            </div>
            <div>
              <p className="text-2xl font-bold" style={{ color: primaryColor }}>{invoice.usage_metrics.staff_members || 0}</p>
              <p className="text-xs text-gray-500">Staff</p>
            </div>
          </div>
        </div>
      )}

      {/* Totals */}
      <div className="flex justify-end mb-8">
        <div className="w-64">
          <div className="flex justify-between py-2 border-b">
            <span className="text-gray-600">Subtotal</span>
            <span>{invoice.currency} {invoice.amount?.toLocaleString()}</span>
          </div>
          <div className="flex justify-between py-2 border-b">
            <span className="text-gray-600">Tax (0%)</span>
            <span>{invoice.currency} 0</span>
          </div>
          <div className="flex justify-between py-3 text-xl font-bold" style={{ color: primaryColor }}>
            <span>Total</span>
            <span>{invoice.currency} {invoice.amount?.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Bank Details */}
      {template?.bank_details?.bank_name && (
        <div className="mb-8 p-4 border rounded-lg">
          <h3 className="text-sm font-semibold text-gray-500 uppercase mb-2">Payment Details</h3>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <p><span className="text-gray-500">Bank:</span> {template.bank_details.bank_name}</p>
            <p><span className="text-gray-500">Account Title:</span> {template.bank_details.account_title}</p>
            <p><span className="text-gray-500">Account #:</span> {template.bank_details.account_number}</p>
            {template.bank_details.iban && <p><span className="text-gray-500">IBAN:</span> {template.bank_details.iban}</p>}
          </div>
        </div>
      )}

      {/* Notes */}
      {invoice.notes && (
        <div className="mb-8">
          <h3 className="text-sm font-semibold text-gray-500 uppercase mb-2">Notes</h3>
          <p className="text-gray-600 text-sm">{invoice.notes}</p>
        </div>
      )}

      {/* Payment Terms */}
      {template?.payment_terms && (
        <div className="mb-8">
          <h3 className="text-sm font-semibold text-gray-500 uppercase mb-2">Terms & Conditions</h3>
          <p className="text-gray-600 text-sm">{template.payment_terms}</p>
        </div>
      )}

      {/* Footer */}
      <div className="text-center pt-6 border-t" style={{ borderColor: primaryColor }}>
        <p className="text-gray-500 text-sm">{template?.footer_text || 'Thank you for your business!'}</p>
        {template?.company_website && (
          <p className="text-sm mt-1" style={{ color: primaryColor }}>{template.company_website}</p>
        )}
      </div>
    </div>
  );
}