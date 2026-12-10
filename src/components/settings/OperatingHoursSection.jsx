import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DAYS } from '@/lib/storeSettingsConstants';

// Extracted verbatim from StoreSettings' Operating Hours tab (the inline
// version is the source of truth). Every change flows back through
// updateOperatingHours / copyHoursToAll.
export default function OperatingHoursSection({ formData, updateOperatingHours, copyHoursToAll }) {
  return (
    <Card>
              <CardHeader>
                <CardTitle>Operating Hours</CardTitle>
                <CardDescription>Set your store's opening and closing times for each day</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {DAYS.map((day) => (
                  <div key={day} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <Label className="text-base font-semibold capitalize">{day}</Label>
                        <Switch
                          checked={!formData.vendor_operating_hours[day]?.is_closed}
                          onCheckedChange={(checked) => updateOperatingHours(day, 'is_closed', !checked)}
                        />
                        <span className="text-sm text-gray-500">
                          {formData.vendor_operating_hours[day]?.is_closed ? 'Closed' : 'Open'}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => copyHoursToAll(day)}
                      >
                        Copy to All Days
                      </Button>
                    </div>

                    {!formData.vendor_operating_hours[day]?.is_closed && (
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Opening Time</Label>
                          <Input
                            type="time"
                            value={formData.vendor_operating_hours[day]?.open || '09:00'}
                            onChange={(e) => updateOperatingHours(day, 'open', e.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Closing Time</Label>
                          <Input
                            type="time"
                            value={formData.vendor_operating_hours[day]?.close || '22:00'}
                            onChange={(e) => updateOperatingHours(day, 'close', e.target.value)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
  );
}