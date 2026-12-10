import React, { useState } from 'react';
import {
  MapContainer, TileLayer, Marker, Polygon, Circle, Popup,
  useMap, useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/lib/dialogs';
import { Check, MapPin, Trash2, Undo } from 'lucide-react';

// Fix leaflet's bundled marker icons (they break under bundlers).
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Shared restaurant marker icon (also used by the zone management page).
export const restaurantIcon = new L.Icon({
  iconUrl: 'data:image/svg+xml;base64,' + btoa(`
    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9Z"/>
      <path d="m3 9 2.45-4.9A2 2 0 0 1 7.24 3h9.52a2 2 0 0 1 1.8 1.1L21 9"/>
      <path d="M12 3v6"/>
    </svg>
  `),
  iconSize: [40, 40],
  iconAnchor: [20, 40],
  popupAnchor: [0, -40]
});

// Re-measure once the dialog animation settles — leaflet misjudges its size
// while the dialog is animating, leaving grey tiles.
function MapResize() {
  const map = useMap();
  React.useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 250);
    return () => clearTimeout(t);
  }, [map]);
  return null;
}

function MapClick({ onClick }) {
  useMapEvents({ click: (e) => onClick(e.latlng) });
  return null;
}

const optionalNum = (v) => (v === '' || v === null || v === undefined ? undefined : Number(v));

export default function DeliveryZoneEditor({ open, zone, storeLocation, storeName, onClose, onSave, saving }) {
  const [name, setName] = useState(zone?.name || '');
  const [zoneType, setZoneType] = useState(zone?.zone_type || 'radius');
  const [center, setCenter] = useState(
    typeof zone?.center_lat === 'number'
      ? [zone.center_lat, zone.center_lng]
      : storeLocation
        ? [storeLocation.lat, storeLocation.lng]
        : [33.6844, 73.0479]
  );
  const [radiusKm, setRadiusKm] = useState(zone?.radius_km || 5);
  const [polygonPoints, setPolygonPoints] = useState(zone?.polygon || []);
  const [isDrawing, setIsDrawing] = useState(false);
  const [baseFee, setBaseFee] = useState(zone?.base_fee ?? 0);
  const [perKmRate, setPerKmRate] = useState(zone?.per_km_rate ?? 0);
  const [minFee, setMinFee] = useState(zone?.min_fee ?? '');
  const [maxFee, setMaxFee] = useState(zone?.max_fee ?? '');
  const [freeOver, setFreeOver] = useState(zone?.free_delivery_over ?? '');
  const [isActive, setIsActive] = useState(zone?.is_active !== false);

  const handleMapClick = (latlng) => {
    if (zoneType === 'radius') {
      setCenter([latlng.lat, latlng.lng]);
    } else if (isDrawing) {
      setPolygonPoints((pts) => [...pts, [latlng.lat, latlng.lng]]);
    }
  };

  const handleSave = () => {
    if (!name.trim()) { toast.error('Give this zone a name'); return; }
    if (zoneType === 'radius' && (!Number(radiusKm) || Number(radiusKm) <= 0)) {
      toast.error('Radius must be greater than 0 km'); return;
    }
    if (zoneType === 'polygon' && polygonPoints.length < 3) {
      toast.error('Add at least 3 points to the polygon'); return;
    }
    onSave({
      name: name.trim(),
      zone_type: zoneType,
      center_lat: zoneType === 'radius' ? center[0] : undefined,
      center_lng: zoneType === 'radius' ? center[1] : undefined,
      radius_km: zoneType === 'radius' ? Number(radiusKm) : undefined,
      polygon: zoneType === 'polygon' ? polygonPoints : [],
      base_fee: Number(baseFee) || 0,
      per_km_rate: Number(perKmRate) || 0,
      min_fee: optionalNum(minFee),
      max_fee: optionalNum(maxFee),
      free_delivery_over: optionalNum(freeOver),
      is_active: isActive,
    }, zone?.id);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-blue-600" />
            {zone?.id ? 'Edit Delivery Zone' : 'New Delivery Zone'}
          </DialogTitle>
          <DialogDescription>
            An address inside any active zone can order delivery. Where zones overlap, the customer is charged the cheaper zone.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="zone-name">Zone name</Label>
              <Input id="zone-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Downtown" />
            </div>
            <div className="space-y-2">
              <Label>Zone shape</Label>
              <Tabs value={zoneType} onValueChange={setZoneType}>
                <TabsList className="grid grid-cols-2 w-full">
                  <TabsTrigger value="radius">Circular</TabsTrigger>
                  <TabsTrigger value="polygon">Polygon</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>

          {/* Keep Leaflet's panes/controls (z-index 400–800) inside this wrapper
              so they can't stack above the dialog's fields and footer. */}
          <div className="isolate relative z-0 rounded-lg overflow-hidden border">
            <MapContainer center={center} zoom={12} style={{ height: 300, width: '100%' }} scrollWheelZoom>
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapClick onClick={handleMapClick} />
              <MapResize />
              <Marker position={center} icon={restaurantIcon}>
                <Popup>{storeName || 'Your Restaurant'}</Popup>
              </Marker>
              {zoneType === 'radius' && (
                <Circle center={center} radius={Number(radiusKm) * 1000}
                  pathOptions={{ color: '#3B82F6', fillColor: '#3B82F6', fillOpacity: 0.2, weight: 3 }} />
              )}
              {zoneType === 'polygon' && polygonPoints.length > 2 && (
                <Polygon positions={polygonPoints}
                  pathOptions={{ color: '#3B82F6', fillColor: '#3B82F6', fillOpacity: 0.2, weight: 3 }} />
              )}
            </MapContainer>
          </div>
          <p className="text-xs text-gray-500">
            {zoneType === 'radius'
              ? 'Click the map to move the zone center.'
              : isDrawing
                ? 'Click the map to add points.'
                : 'Click "Draw polygon" and then click the map to add points.'}
          </p>

          {zoneType === 'radius' ? (
            <div className="space-y-2">
              <Label htmlFor="zone-radius">Radius (km)</Label>
              <Input id="zone-radius" type="number" min="0.5" max="50" step="0.5" value={radiusKm}
                onChange={(e) => setRadiusKm(e.target.value)} />
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Polygon points: {polygonPoints.length}</Label>
                <Badge variant="secondary">{polygonPoints.length >= 3 ? 'Valid' : 'Need 3+ points'}</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {isDrawing ? (
                  <>
                    <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => setIsDrawing(false)} disabled={polygonPoints.length < 3}>
                      <Check className="w-4 h-4 mr-1" /> Done
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setPolygonPoints((p) => p.slice(0, -1))} disabled={!polygonPoints.length}>
                      <Undo className="w-4 h-4 mr-1" /> Undo
                    </Button>
                  </>
                ) : (
                  <Button size="sm" onClick={() => { setIsDrawing(true); setPolygonPoints([]); }}>
                    {polygonPoints.length ? 'Redraw polygon' : 'Draw polygon'}
                  </Button>
                )}
                {polygonPoints.length > 0 && (
                  <Button size="sm" variant="outline" className="text-red-600 border-red-300 hover:text-red-700"
                    onClick={() => { setPolygonPoints([]); setIsDrawing(false); }}>
                    <Trash2 className="w-4 h-4 mr-1" /> Clear
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="border-t pt-4 space-y-3">
            <p className="font-semibold text-sm">Delivery fee for this zone</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label htmlFor="zone-base" className="text-xs">Base fee</Label>
                <Input id="zone-base" type="number" min="0" step="0.5" value={baseFee} onChange={(e) => setBaseFee(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="zone-perkm" className="text-xs">Per km</Label>
                <Input id="zone-perkm" type="number" min="0" step="0.1" value={perKmRate} onChange={(e) => setPerKmRate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="zone-min" className="text-xs">Min fee (optional)</Label>
                <Input id="zone-min" type="number" min="0" step="0.5" value={minFee} onChange={(e) => setMinFee(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="zone-max" className="text-xs">Max fee (optional)</Label>
                <Input id="zone-max" type="number" min="0" step="0.5" value={maxFee} onChange={(e) => setMaxFee(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="zone-free" className="text-xs">Free delivery over (optional)</Label>
                <Input id="zone-free" type="number" min="0" step="1" value={freeOver} onChange={(e) => setFreeOver(e.target.value)} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label htmlFor="zone-active" className="text-xs">Zone active</Label>
                  <p className="text-xs text-gray-500">Inactive zones don't deliver</p>
                </div>
                <Switch id="zone-active" checked={isActive} onCheckedChange={setIsActive} />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save zone'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}