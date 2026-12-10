import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Plus, X } from 'lucide-react';

// Extracted verbatim from StoreSettings' Fees & Taxes tab (the inline version
// is the source of truth). Every change flows back through setFormData and the
// other-fee handlers.
export default function FeesTaxesSection({ formData, setFormData, addOtherFee, removeOtherFee, updateOtherFee }) {
  return (
    <Card>
              <CardHeader>
                <CardTitle>Fees & Taxes</CardTitle>
                <CardDescription>Configure pricing and charges</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <Label>Tax Settings</Label>
                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      placeholder="Tax name (e.g., GST)"
                      value={formData.vendor_tax.name}
                      onChange={(e) => setFormData(prev => ({
                        ...prev,
                        vendor_tax: { ...prev.vendor_tax, name: e.target.value }
                      }))}
                    />
                    <Input
                      type="number"
                      placeholder="Percentage"
                      value={formData.vendor_tax.percentage}
                      onChange={(e) => setFormData(prev => ({
                        ...prev,
                        vendor_tax: { ...prev.vendor_tax, percentage: parseFloat(e.target.value) || 0 }
                      }))}
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <Label>Tax ID (for receipts)</Label>
                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      placeholder="Label (e.g., NTN, GST, HST)"
                      value={formData.tax_id_label}
                      onChange={(e) => setFormData(prev => ({ ...prev, tax_id_label: e.target.value }))}
                    />
                    <Input
                      placeholder="Tax number"
                      value={formData.tax_id}
                      onChange={(e) => setFormData(prev => ({ ...prev, tax_id: e.target.value }))}
                    />
                  </div>
                  <p className="text-xs text-gray-500">Printed on receipts as &ldquo;&lt;label&gt;: &lt;value&gt;&rdquo; when &ldquo;Show tax ID&rdquo; is on. Use the label your market recognizes (NTN, STRN, GST, HST, Business Number).</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="packaging_fee">Packaging Fee</Label>
                  <Input
                    id="packaging_fee"
                    type="number"
                    value={formData.vendor_packaging_fee}
                    onChange={(e) => setFormData(prev => ({ ...prev, vendor_packaging_fee: parseFloat(e.target.value) || 0 }))}
                  />
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label>Other Fees</Label>
                    <Button type="button" size="sm" variant="outline" onClick={addOtherFee}>
                      <Plus className="w-4 h-4 mr-2" />
                      Add Fee
                    </Button>
                  </div>
                  {formData.vendor_other_fees.map((fee, index) => (
                    <div key={index} className="flex gap-2">
                      <Input
                        placeholder="Fee name"
                        value={fee.name}
                        onChange={(e) => updateOtherFee(index, 'name', e.target.value)}
                      />
                      <Input
                        type="number"
                        placeholder="Amount"
                        value={fee.amount}
                        onChange={(e) => updateOtherFee(index, 'amount', e.target.value)}
                      />
                      <Button type="button" variant="ghost" size="sm" onClick={() => removeOtherFee(index)}>
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
  );
}