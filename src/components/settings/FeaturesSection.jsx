import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import WhatsAppAutoReplySettings from '@/components/settings/WhatsAppAutoReplySettings';
import TipSettingsSection from '@/components/settings/TipSettingsSection';
import { Clock, MessageCircle, Star, BellRing } from 'lucide-react';

// Extracted VERBATIM from StoreSettings' Features tab — the inline version is
// the source of truth (this file's previous content was a stale, drifted
// extraction and was replaced, not reconciled from). Every change flows back
// through setFormData; WhatsAppAutoReplySettings keeps its own vendor prop.
export default function FeaturesSection({ formData, setFormData, user }) {
  return (
    <Card>
              <CardHeader>
                <CardTitle>Feature Settings</CardTitle>
                <CardDescription>Enable or disable optional features for your customers</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Scheduled Orders */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg flex items-center gap-2">
                        <Clock className="w-5 h-5 text-blue-600" />
                        Scheduled Orders
                      </h3>
                      <p className="text-sm text-gray-600 mt-1">
                        Allow customers to place orders in advance for specific times
                      </p>
                    </div>
                    <Switch
                      checked={formData.scheduled_orders_enabled ?? true}
                      onCheckedChange={(checked) => setFormData(prev => ({
                        ...prev,
                        scheduled_orders_enabled: checked
                      }))}
                    />
                  </div>

                  {formData.scheduled_orders_enabled !== false && (
                    <div className="space-y-4">
                      <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                        <p className="text-sm text-green-900">
                          ✅ Customers can schedule orders up to {formData.scheduled_orders_max_days_ahead || 7} days in advance
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Minimum Lead Time (minutes)</Label>
                          <Input
                            type="number"
                            min="0"
                            value={formData.scheduled_orders_min_lead_time ?? 30}
                            onChange={(e) => setFormData(prev => ({
                              ...prev,
                              scheduled_orders_min_lead_time: parseInt(e.target.value) || 0
                            }))}
                          />
                          <p className="text-xs text-gray-500">How soon the earliest slot is available</p>
                        </div>
                        <div className="space-y-2">
                          <Label>Max Days Ahead</Label>
                          <Input
                            type="number"
                            min="1"
                            max="90"
                            value={formData.scheduled_orders_max_days_ahead ?? 7}
                            onChange={(e) => setFormData(prev => ({
                              ...prev,
                              scheduled_orders_max_days_ahead: Math.min(parseInt(e.target.value) || 7, 90)
                            }))}
                          />
                          <p className="text-xs text-gray-500">Up to 90 days (3 months)</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Time Slot Interval</Label>
                          <Select
                            value={String(formData.scheduled_orders_slot_interval ?? 30)}
                            onValueChange={(value) => setFormData(prev => ({
                              ...prev,
                              scheduled_orders_slot_interval: parseInt(value)
                            }))}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="15">Every 15 minutes</SelectItem>
                              <SelectItem value="30">Every 30 minutes</SelectItem>
                              <SelectItem value="60">Every 1 hour</SelectItem>
                              <SelectItem value="90">Every 1.5 hours</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Max Orders Per Slot</Label>
                          <Input
                            type="number"
                            min="0"
                            value={formData.scheduled_orders_max_per_slot ?? 0}
                            onChange={(e) => setFormData(prev => ({
                              ...prev,
                              scheduled_orders_max_per_slot: parseInt(e.target.value) || 0
                            }))}
                          />
                          <p className="text-xs text-gray-500">0 = unlimited</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {formData.scheduled_orders_enabled === false && (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                      <p className="text-sm text-gray-700">
                        ⏸️ Customers can only place immediate orders
                      </p>
                    </div>
                  )}
                </div>

                {/* Ratings & Reviews */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg flex items-center gap-2">
                        <Star className="w-5 h-5 text-yellow-600" />
                        Ratings & Reviews
                      </h3>
                      <p className="text-sm text-gray-600 mt-1">
                        Allow customers to rate and review their orders and menu items
                      </p>
                    </div>
                    <Switch
                      checked={formData.reviews_enabled ?? true}
                      onCheckedChange={(checked) => setFormData(prev => ({
                        ...prev,
                        reviews_enabled: checked
                      }))}
                    />
                  </div>

                  {formData.reviews_enabled !== false && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                      <p className="text-sm text-green-900">
                        ✅ Customers can leave ratings and reviews after completing orders
                      </p>
                    </div>
                  )}

                  {formData.reviews_enabled === false && (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                      <p className="text-sm text-gray-700">
                        🔒 Rating and review features are disabled
                      </p>
                    </div>
                  )}
                </div>

                {/* Customer Messaging */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg flex items-center gap-2">
                        <MessageCircle className="w-5 h-5 text-green-600" />
                        Customer Messaging
                      </h3>
                      <p className="text-sm text-gray-600 mt-1">
                        Show WhatsApp contact button in footer for customer support
                      </p>
                    </div>
                    <Switch
                      checked={formData.customer_messaging_enabled ?? true}
                      onCheckedChange={(checked) => setFormData(prev => ({
                        ...prev,
                        customer_messaging_enabled: checked
                      }))}
                    />
                  </div>

                  {formData.customer_messaging_enabled !== false && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                      <p className="text-sm text-green-900">
                        ✅ Customers will see a "Contact Us" WhatsApp button in the menu footer
                      </p>
                      {formData.vendor_whatsapp && (
                        <p className="text-xs text-green-800 mt-2">
                          📱 WhatsApp: {formData.vendor_whatsapp}
                        </p>
                      )}
                    </div>
                  )}

                  {formData.customer_messaging_enabled === false && (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                      <p className="text-sm text-gray-700">
                        🔒 Customer messaging button is hidden from menu
                      </p>
                    </div>
                  )}
                </div>

                {/* WhatsApp Ordering */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg flex items-center gap-2">
                        <MessageCircle className="w-5 h-5 text-green-600" />
                        WhatsApp Ordering
                      </h3>
                      <p className="text-sm text-gray-600 mt-1">
                        Send customer orders to your WhatsApp via wa.me checkout
                      </p>
                    </div>
                    <Switch
                      checked={formData.whatsapp_ordering_enabled ?? true}
                      onCheckedChange={(checked) => setFormData(prev => ({
                        ...prev,
                        whatsapp_ordering_enabled: checked
                      }))}
                    />
                  </div>

                  {formData.whatsapp_ordering_enabled !== false ? (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                      <p className="text-sm text-green-900">
                        ✅ After placing an order, customers are redirected to WhatsApp to send order details to your number
                      </p>
                      {formData.vendor_whatsapp && (
                        <p className="text-xs text-green-800 mt-2">
                          📱 Orders sent to: {formData.vendor_whatsapp}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                      <p className="text-sm text-gray-700">
                        🔒 Orders are saved to your dashboard only — customers will see a plain confirmation without a WhatsApp redirect
                      </p>
                    </div>
                  )}
                </div>

                {/* Order Status Notifications */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg flex items-center gap-2">
                        <BellRing className="w-5 h-5 text-blue-600" />
                        Order Status Notifications
                      </h3>
                      <p className="text-sm text-gray-600 mt-1">
                        Send customers push notifications when their order status changes
                      </p>
                    </div>
                    <Switch
                      checked={formData.order_status_notifications_enabled ?? true}
                      onCheckedChange={(checked) => setFormData(prev => ({
                        ...prev,
                        order_status_notifications_enabled: checked
                      }))}
                    />
                  </div>

                  {formData.order_status_notifications_enabled !== false ? (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                      <p className="text-sm text-green-900">
                        ✅ Customers receive notifications when orders are confirmed, preparing, ready, out for delivery, or cancelled
                      </p>
                    </div>
                  ) : (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                      <p className="text-sm text-gray-700">
                        🔒 Customers will not receive status update notifications
                      </p>
                    </div>
                  )}
                </div>

                {/* WhatsApp Auto-Reply Bot — public bot config (menu, deals) PLUS
                    the order-status update toggles + templates. This is the ONE
                    status-update config the sender reads (WhatsAppReplyConfig);
                    the old standalone WhatsAppStatusSettings card wrote a second
                    entity (WhatsAppStatusConfig) that nothing read, so it was a
                    dead duplicate and has been removed. */}
                <WhatsAppAutoReplySettings vendor={user} />

                {/* Online Table Booking */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg flex items-center gap-2">
                        🪑 Online Table Booking
                      </h3>
                      <p className="text-sm text-gray-600 mt-1">
                        Allow customers to book a table in advance directly from your web menu
                      </p>
                    </div>
                    <Switch
                      checked={formData.online_table_booking_enabled ?? false}
                      onCheckedChange={(checked) => setFormData(prev => ({
                        ...prev,
                        online_table_booking_enabled: checked
                      }))}
                    />
                  </div>

                  {formData.online_table_booking_enabled && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                      <p className="text-sm text-green-900">
                        ✅ Customers will see a "Book a Table" button on your web menu. Reservations are sent to your WhatsApp for confirmation.
                      </p>
                    </div>
                  )}
                  {!formData.online_table_booking_enabled && (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                      <p className="text-sm text-gray-700">
                        🔒 Online table booking is disabled. Enable it to let customers reserve tables.
                      </p>
                    </div>
                  )}
                </div>

                {/* QR Tableside First-Order Confirmation */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg flex items-center gap-2">
                        🪑 First-Order Confirmation (Table QR)
                      </h3>
                      <p className="text-sm text-gray-600 mt-1">
                        A guest's first table-QR order waits for staff confirmation before the kitchen sees it
                      </p>
                    </div>
                    <Switch
                      checked={formData.tableside_first_order_confirmation ?? true}
                      onCheckedChange={(checked) => setFormData(prev => ({
                        ...prev,
                        tableside_first_order_confirmation: checked
                      }))}
                    />
                  </div>

                  {(formData.tableside_first_order_confirmation ?? true) ? (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                      <p className="text-sm text-green-900">
                        ✅ The first order a guest places by scanning a table QR is held for a server to confirm at the table. An order sent from a saved link away from the restaurant never reaches the kitchen.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                      <p className="text-sm text-gray-700">
                        🔒 Guest table-QR orders go straight to the kitchen.
                      </p>
                    </div>
                  )}
                </div>

                <TipSettingsSection user={user} />

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-blue-900">
                    <strong>💡 Tips:</strong>
                  </p>
                  <ul className="text-sm text-blue-800 mt-2 space-y-1">
                    <li>✅ Scheduled orders help manage kitchen capacity during busy periods</li>
                    <li>✅ Customer messaging provides instant support via WhatsApp</li>
                    <li>✅ Reviews build trust and improve your menu offerings</li>
                    <li>✅ Online table booking requires tables to be configured in Table Management</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
  );
}