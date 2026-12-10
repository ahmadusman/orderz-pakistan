import React, { useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import { Plus, X } from 'lucide-react';
import 'leaflet/dist/leaflet.css';

import L from 'leaflet';
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// The store-location map, moved verbatim from StoreSettings (the inline
// version is the source of truth) so the leaflet imports travel with it.
function LocationPicker({ position, setPosition }) {
  const MapClickHandler = () => {
    useMapEvents({
      click: (e) => {
        setPosition({ lat: e.latlng.lat, lng: e.latlng.lng });
      },
    });
    return null;
  };

  const DEFAULT_POS = { lat: 24.8607, lng: 67.0011 };
  const hasValidCoords = position &&
    typeof position.lat === 'number' && !isNaN(position.lat) &&
    typeof position.lng === 'number' && !isNaN(position.lng);
  const safePosition = hasValidCoords ? position : DEFAULT_POS;

  const MapRecenter = ({ pos }) => {
    const map = useMap();
    useEffect(() => {
      if (pos && typeof pos.lat === 'number' && !isNaN(pos.lat) &&
          typeof pos.lng === 'number' && !isNaN(pos.lng)) {
        map.setView([pos.lat, pos.lng], 14, { animate: true });
      }
    }, [pos?.lat, pos?.lng]);
    return null;
  };

  return (
    <MapContainer
      center={safePosition}
      zoom={13}
      style={{ height: '300px', width: '100%', borderRadius: '8px' }}
    >
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Marker position={[safePosition.lat, safePosition.lng]} />
      <MapClickHandler />
      <MapRecenter pos={position} />
    </MapContainer>
  );
  }

// Extracted verbatim from StoreSettings' Location & Delivery tab (the inline
// version is the source of truth). Every change flows back through setFormData.
export default function LocationDeliverySection({ formData, setFormData }) {
  return (
    <Card>
              <CardHeader>
                <CardTitle>Location & Delivery</CardTitle>
                <CardDescription>Set your location and delivery options</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label>Store Location * (Click on map to set)</Label>
                  <LocationPicker
                    position={formData.vendor_location}
                    setPosition={(pos) => setFormData(prev => ({ ...prev, vendor_location: { ...pos, address: prev.vendor_location.address } }))}
                  />
                  <Input
                    placeholder="Address"
                    value={formData.vendor_location.address}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      vendor_location: { ...prev.vendor_location, address: e.target.value }
                    }))}
                  />
                </div>

                <div className="space-y-3">
                  <div>
                    <Label className="text-base">Fulfillment Options</Label>
                    <p className="text-sm text-gray-500">Choose what customers can select at checkout</p>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { value: ['pickup', 'delivery'], label: 'Pickup & Delivery', desc: 'Both options', icon: '🍽️' },
                      { value: ['pickup'], label: 'Pickup Only', desc: 'Customer picks up', icon: '🛍️' },
                      { value: ['delivery'], label: 'Delivery Only', desc: 'No pickup', icon: '🚚' },
                    ].map((option) => {
                      const current = [...(formData.vendor_order_types || [])].sort();
                      const target = [...option.value].sort();
                      const isSelected = JSON.stringify(current) === JSON.stringify(target);
                      return (
                        <Card
                          key={option.label}
                          className={`cursor-pointer transition-all hover:shadow-md ${isSelected ? 'ring-2 ring-blue-500 border-blue-400' : 'border-gray-200 hover:border-gray-300'}`}
                          onClick={() => setFormData(prev => ({ ...prev, vendor_order_types: option.value }))}
                        >
                          <CardContent className="p-4 text-center">
                            <div className="text-2xl mb-2">{option.icon}</div>
                            <p className="font-semibold text-sm">{option.label}</p>
                            <p className="text-xs text-gray-500 mt-1">{option.desc}</p>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </div>

                {(formData.vendor_order_types || ['pickup','delivery']).includes('delivery') && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="delivery_radius">Delivery Radius (km)</Label>
                      <Input
                        id="delivery_radius"
                        type="number"
                        value={formData.vendor_delivery_radius}
                        onChange={(e) => setFormData(prev => ({ ...prev, vendor_delivery_radius: parseFloat(e.target.value) || 0 }))}
                      />
                    </div>

                    <div className="space-y-4">
                      <Label>Delivery Fee Configuration</Label>
                  <Select
                    value={formData.vendor_delivery_config.type}
                    onValueChange={(value) => setFormData(prev => ({
                      ...prev,
                      vendor_delivery_config: { ...prev.vendor_delivery_config, type: value }
                    }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No Delivery Fee</SelectItem>
                      <SelectItem value="fixed">Fixed Amount</SelectItem>
                      <SelectItem value="distance">Based on Distance</SelectItem>
                      <SelectItem value="free_on_minimum">Free on Minimum Order</SelectItem>
                      <SelectItem value="dynamic">Dynamic Pricing (Peak Hours + Distance)</SelectItem>
                    </SelectContent>
                  </Select>

                  {formData.vendor_delivery_config.type === 'fixed' && (
                    <Input
                      type="number"
                      placeholder="Fixed delivery fee"
                      value={formData.vendor_delivery_config.fixed_amount}
                      onChange={(e) => setFormData(prev => ({
                        ...prev,
                        vendor_delivery_config: {
                          ...prev.vendor_delivery_config,
                          fixed_amount: parseFloat(e.target.value) || 0
                        }
                      }))}
                    />
                  )}

                  {formData.vendor_delivery_config.type === 'distance' && (
                    <Input
                      type="number"
                      placeholder="Rate per kilometer"
                      value={formData.vendor_delivery_config.per_km_rate}
                      onChange={(e) => setFormData(prev => ({
                        ...prev,
                        vendor_delivery_config: {
                          ...prev.vendor_delivery_config,
                          per_km_rate: parseFloat(e.target.value) || 0
                        }
                      }))}
                    />
                  )}

                  {formData.vendor_delivery_config.type === 'free_on_minimum' && (
                    <Input
                      type="number"
                      placeholder="Minimum order amount for free delivery"
                      value={formData.vendor_delivery_config.minimum_order}
                      onChange={(e) => setFormData(prev => ({
                        ...prev,
                        vendor_delivery_config: {
                          ...prev.vendor_delivery_config,
                          minimum_order: parseFloat(e.target.value) || 0
                        }
                      }))}
                    />
                  )}

                  {formData.vendor_delivery_config.type === 'dynamic' && (
                    <div className="border-2 border-blue-200 rounded-lg p-4 space-y-4 bg-blue-50">
                      <div className="bg-blue-100 border border-blue-300 rounded-lg p-3 mb-4">
                        <p className="text-sm text-blue-900 font-semibold mb-1">🚀 Dynamic Delivery Pricing</p>
                        <p className="text-xs text-blue-800">
                          Set base fees, distance rates, peak hour surge pricing, and fee caps for flexible delivery pricing
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="base_fee">Base Delivery Fee *</Label>
                          <Input
                            id="base_fee"
                            type="number"
                            step="0.01"
                            placeholder="0.00"
                            value={formData.vendor_delivery_config.dynamic_config?.base_fee || 0}
                            onChange={(e) => setFormData(prev => ({
                              ...prev,
                              vendor_delivery_config: {
                                ...prev.vendor_delivery_config,
                                dynamic_config: {
                                  ...prev.vendor_delivery_config.dynamic_config,
                                  base_fee: parseFloat(e.target.value) || 0
                                }
                              }
                            }))}
                          />
                          <p className="text-xs text-gray-600">Starting fee for all deliveries</p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="per_km_dynamic">Per Kilometer Rate *</Label>
                          <Input
                            id="per_km_dynamic"
                            type="number"
                            step="0.01"
                            placeholder="0.00"
                            value={formData.vendor_delivery_config.dynamic_config?.per_km_rate || 0}
                            onChange={(e) => setFormData(prev => ({
                              ...prev,
                              vendor_delivery_config: {
                                ...prev.vendor_delivery_config,
                                dynamic_config: {
                                  ...prev.vendor_delivery_config.dynamic_config,
                                  per_km_rate: parseFloat(e.target.value) || 0
                                }
                              }
                            }))}
                          />
                          <p className="text-xs text-gray-600">Additional fee per km</p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="min_fee">Minimum Fee</Label>
                          <Input
                            id="min_fee"
                            type="number"
                            step="0.01"
                            placeholder="0.00"
                            value={formData.vendor_delivery_config.dynamic_config?.min_fee || 0}
                            onChange={(e) => setFormData(prev => ({
                              ...prev,
                              vendor_delivery_config: {
                                ...prev.vendor_delivery_config,
                                dynamic_config: {
                                  ...prev.vendor_delivery_config.dynamic_config,
                                  min_fee: parseFloat(e.target.value) || 0
                                }
                              }
                            }))}
                          />
                          <p className="text-xs text-gray-600">Minimum delivery charge</p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="max_fee">Maximum Fee Cap</Label>
                          <Input
                            id="max_fee"
                            type="number"
                            step="0.01"
                            placeholder="No cap"
                            value={formData.vendor_delivery_config.dynamic_config?.max_fee || ''}
                            onChange={(e) => setFormData(prev => ({
                              ...prev,
                              vendor_delivery_config: {
                                ...prev.vendor_delivery_config,
                                dynamic_config: {
                                  ...prev.vendor_delivery_config.dynamic_config,
                                  max_fee: parseFloat(e.target.value) || undefined
                                }
                              }
                            }))}
                          />
                          <p className="text-xs text-gray-600">Maximum delivery charge</p>
                        </div>

                        <div className="col-span-2 space-y-2">
                          <Label htmlFor="free_delivery_over">Free Delivery Over</Label>
                          <Input
                            id="free_delivery_over"
                            type="number"
                            step="0.01"
                            placeholder="Optional"
                            value={formData.vendor_delivery_config.dynamic_config?.free_delivery_over || ''}
                            onChange={(e) => setFormData(prev => ({
                              ...prev,
                              vendor_delivery_config: {
                                ...prev.vendor_delivery_config,
                                dynamic_config: {
                                  ...prev.vendor_delivery_config.dynamic_config,
                                  free_delivery_over: parseFloat(e.target.value) || undefined
                                }
                              }
                            }))}
                          />
                          <p className="text-xs text-gray-600">Waive delivery fee for orders above this amount</p>
                        </div>
                      </div>

                      {/* Peak Hours Section */}
                      <div className="border-t-2 border-blue-300 pt-4 mt-4">
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <Label className="text-base font-semibold">Peak Hours Surge Pricing</Label>
                            <p className="text-xs text-gray-600 mt-1">Increase delivery fees during busy hours</p>
                          </div>
                          <Switch
                            checked={formData.vendor_delivery_config.dynamic_config?.peak_hours_enabled || false}
                            onCheckedChange={(checked) => setFormData(prev => ({
                              ...prev,
                              vendor_delivery_config: {
                                ...prev.vendor_delivery_config,
                                dynamic_config: {
                                  ...prev.vendor_delivery_config.dynamic_config,
                                  peak_hours_enabled: checked,
                                  peak_hours: checked ? (prev.vendor_delivery_config.dynamic_config?.peak_hours || []) : []
                                }
                              }
                            }))}
                          />
                        </div>

                        {formData.vendor_delivery_config.dynamic_config?.peak_hours_enabled && (
                          <div className="space-y-3">
                            {(formData.vendor_delivery_config.dynamic_config?.peak_hours || []).map((peak, index) => (
                              <div key={index} className="bg-white border border-blue-200 rounded-lg p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                  <h4 className="font-semibold text-sm">Peak Period {index + 1}</h4>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      const peaks = [...(formData.vendor_delivery_config.dynamic_config?.peak_hours || [])];
                                      peaks.splice(index, 1);
                                      setFormData(prev => ({
                                        ...prev,
                                        vendor_delivery_config: {
                                          ...prev.vendor_delivery_config,
                                          dynamic_config: {
                                            ...prev.vendor_delivery_config.dynamic_config,
                                            peak_hours: peaks
                                          }
                                        }
                                      }));
                                    }}
                                  >
                                    <X className="w-4 h-4" />
                                  </Button>
                                </div>

                                <div className="grid grid-cols-3 gap-3">
                                  <div className="space-y-2">
                                    <Label>Start Time</Label>
                                    <Input
                                      type="time"
                                      value={peak.start || ''}
                                      onChange={(e) => {
                                        const peaks = [...(formData.vendor_delivery_config.dynamic_config?.peak_hours || [])];
                                        peaks[index] = { ...peaks[index], start: e.target.value };
                                        setFormData(prev => ({
                                          ...prev,
                                          vendor_delivery_config: {
                                            ...prev.vendor_delivery_config,
                                            dynamic_config: {
                                              ...prev.vendor_delivery_config.dynamic_config,
                                              peak_hours: peaks
                                            }
                                          }
                                        }));
                                      }}
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <Label>End Time</Label>
                                    <Input
                                      type="time"
                                      value={peak.end || ''}
                                      onChange={(e) => {
                                        const peaks = [...(formData.vendor_delivery_config.dynamic_config?.peak_hours || [])];
                                        peaks[index] = { ...peaks[index], end: e.target.value };
                                        setFormData(prev => ({
                                          ...prev,
                                          vendor_delivery_config: {
                                            ...prev.vendor_delivery_config,
                                            dynamic_config: {
                                              ...prev.vendor_delivery_config.dynamic_config,
                                              peak_hours: peaks
                                            }
                                          }
                                        }));
                                      }}
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <Label>Surge (e.g., 1.5x)</Label>
                                    <Input
                                      type="number"
                                      step="0.1"
                                      min="1"
                                      placeholder="1.5"
                                      value={peak.surge_multiplier || 1.5}
                                      onChange={(e) => {
                                        const peaks = [...(formData.vendor_delivery_config.dynamic_config?.peak_hours || [])];
                                        peaks[index] = { ...peaks[index], surge_multiplier: parseFloat(e.target.value) || 1.5 };
                                        setFormData(prev => ({
                                          ...prev,
                                          vendor_delivery_config: {
                                            ...prev.vendor_delivery_config,
                                            dynamic_config: {
                                              ...prev.vendor_delivery_config.dynamic_config,
                                              peak_hours: peaks
                                            }
                                          }
                                        }));
                                      }}
                                    />
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <Label className="text-xs">Active Days</Label>
                                  <div className="flex flex-wrap gap-2">
                                    {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((day) => {
                                      const isActive = (peak.days || []).includes(day);
                                      return (
                                        <Button
                                          key={day}
                                          type="button"
                                          size="sm"
                                          variant={isActive ? 'default' : 'outline'}
                                          className={isActive ? 'bg-blue-600' : ''}
                                          onClick={() => {
                                            const peaks = [...(formData.vendor_delivery_config.dynamic_config?.peak_hours || [])];
                                            const currentDays = peaks[index].days || [];
                                            peaks[index] = {
                                              ...peaks[index],
                                              days: isActive
                                                ? currentDays.filter(d => d !== day)
                                                : [...currentDays, day]
                                            };
                                            setFormData(prev => ({
                                              ...prev,
                                              vendor_delivery_config: {
                                                ...prev.vendor_delivery_config,
                                                dynamic_config: {
                                                  ...prev.vendor_delivery_config.dynamic_config,
                                                  peak_hours: peaks
                                                }
                                              }
                                            }));
                                          }}
                                        >
                                          {day.substring(0, 3).toUpperCase()}
                                        </Button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            ))}

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full border-blue-300 text-blue-700 hover:bg-blue-50"
                              onClick={() => {
                                setFormData(prev => ({
                                  ...prev,
                                  vendor_delivery_config: {
                                    ...prev.vendor_delivery_config,
                                    dynamic_config: {
                                      ...prev.vendor_delivery_config.dynamic_config,
                                      peak_hours: [
                                        ...(prev.vendor_delivery_config.dynamic_config?.peak_hours || []),
                                        {
                                          start: '12:00',
                                          end: '14:00',
                                          days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
                                          surge_multiplier: 1.5
                                        }
                                      ]
                                    }
                                  }
                                }));
                              }}
                            >
                              <Plus className="w-4 h-4 mr-2" />
                              Add Peak Period
                            </Button>
                          </div>
                        )}
                      </div>

                      {/* Example Calculation */}
                      <div className="bg-green-50 border border-green-200 rounded-lg p-3 mt-4">
                        <p className="text-sm font-semibold text-green-900 mb-2">📊 Example Calculation:</p>
                        <p className="text-xs text-green-800">
                          Base Fee: {formData.vendor_currency} {formData.vendor_delivery_config.dynamic_config?.base_fee || 0} +
                          (Distance × {formData.vendor_currency} {formData.vendor_delivery_config.dynamic_config?.per_km_rate || 0}/km)
                          {formData.vendor_delivery_config.dynamic_config?.peak_hours_enabled && ' × Surge Multiplier (during peak hours)'}
                        </p>
                        <p className="text-xs text-green-800 mt-1">
                          For 5km delivery: {formData.vendor_currency} {
                            ((formData.vendor_delivery_config.dynamic_config?.base_fee || 0) +
                            (5 * (formData.vendor_delivery_config.dynamic_config?.per_km_rate || 0))).toFixed(2)
                          }
                          {formData.vendor_delivery_config.dynamic_config?.peak_hours_enabled &&
                            ` (or ${formData.vendor_currency} ${
                              (((formData.vendor_delivery_config.dynamic_config?.base_fee || 0) +
                              (5 * (formData.vendor_delivery_config.dynamic_config?.per_km_rate || 0))) * 1.5).toFixed(2)
                            } during peak hours)`
                          }
                        </p>
                      </div>
                    </div>
                  )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
  );
}