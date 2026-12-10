import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Phone, Mail } from 'lucide-react';
import { CURRENCIES, TIMEZONES } from '@/lib/storeSettingsConstants';

// Extracted verbatim from StoreSettings' Basic Info tab. Purely presentational —
// every change flows back through setFormData. Currency and timezone lists come
// from the one shared constants file.
export default function BasicInfoSection({ formData, setFormData }) {
  return (
    <Card>
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
                <CardDescription>Your store's basic details and contact information</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="store_name">Store Name *</Label>
                  <Input
                    id="store_name"
                    value={formData.vendor_store_name}
                    onChange={(e) => setFormData(prev => ({ ...prev, vendor_store_name: e.target.value }))}
                    required
                    placeholder="Your store name"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="vendor_slug">Custom URL Slug</Label>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-500 whitespace-nowrap">{window.location.origin}/Menu?s=</span>
                    <Input
                      id="vendor_slug"
                      value={formData.vendor_slug}
                      onChange={(e) => setFormData(prev => ({
                        ...prev,
                        vendor_slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
                      }))}
                      placeholder="pizzapalace"
                      className="flex-1"
                    />
                  </div>
                  <p className="text-xs text-gray-500">
                    Create a custom short URL for your menu (letters, numbers, and hyphens only).
                    Example: pizzapalace, burger-king, my-cafe
                  </p>
                  {formData.vendor_slug && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-2 mt-2">
                      <p className="text-sm text-green-800">
                        <strong>Your menu URL:</strong> {window.location.origin}/Menu?s={formData.vendor_slug}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Store Description</Label>
                  <Textarea
                    id="description"
                    value={formData.vendor_description}
                    onChange={(e) => setFormData(prev => ({ ...prev, vendor_description: e.target.value }))}
                    placeholder="Tell customers about your store..."
                    rows={4}
                  />
                  <p className="text-xs text-gray-500">This will be displayed on your menu page</p>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="whatsapp">
                      <Phone className="w-4 h-4 inline mr-2" />
                      WhatsApp Number * (with country code)
                    </Label>
                    <Input
                      id="whatsapp"
                      value={formData.vendor_whatsapp}
                      onChange={(e) => setFormData(prev => ({ ...prev, vendor_whatsapp: e.target.value }))}
                      required
                      placeholder="+92 300 1234567"
                    />
                    <p className="text-sm text-gray-500">Orders will be sent to this WhatsApp number</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">
                      <Phone className="w-4 h-4 inline mr-2" />
                      Store Phone Number
                    </Label>
                    <Input
                      id="phone"
                      value={formData.vendor_phone}
                      onChange={(e) => setFormData(prev => ({ ...prev, vendor_phone: e.target.value }))}
                      placeholder="+92 21 1234567"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">
                    <Mail className="w-4 h-4 inline mr-2" />
                    Store Email
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.vendor_email}
                    onChange={(e) => setFormData(prev => ({ ...prev, vendor_email: e.target.value }))}
                    placeholder="store@example.com"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="currency">Currency</Label>
                    <Select
                      value={formData.vendor_currency}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, vendor_currency: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {CURRENCIES.map((curr) => (
                          <SelectItem key={curr.code} value={curr.code}>
                            {curr.symbol} {curr.name} ({curr.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="timezone">Timezone</Label>
                    <Select
                      value={formData.vendor_timezone}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, vendor_timezone: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {TIMEZONES.map((tz) => (
                          <SelectItem key={tz} value={tz}>
                            {tz}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>
  );
}