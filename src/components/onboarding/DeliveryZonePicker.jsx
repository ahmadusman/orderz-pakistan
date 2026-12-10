import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Circle, Polygon, useMap, useMapEvents } from 'react-leaflet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Trash2, Undo2, MapPin, Shapes } from 'lucide-react';

const DEFAULT_CENTER = [24.8607, 67.0011];

function ClickHandler({ onAddPoint, enabled }) {
  useMapEvents({
    click: (e) => { if (enabled) onAddPoint(e.latlng); },
  });
  return null;
}

function MapRecenter({ pos }) {
  const map = useMap();
  useEffect(() => {
    if (pos && pos.lat != null && pos.lng != null) {
      map.flyTo([pos.lat, pos.lng], 12, { duration: 1 });
    }
  }, [pos?.lat, pos?.lng]);
  return null;
}

export default function DeliveryZonePicker({
  storeLocation,
  radius, setRadius,
  zoneType, setZoneType,
  polygon, setPolygon,
}) {
  const hasStore = storeLocation && storeLocation.lat != null && storeLocation.lng != null;
  const center = hasStore ? [storeLocation.lat, storeLocation.lng] : DEFAULT_CENTER;
  const radiusMeters = Math.max(0, (radius || 0)) * 1000;
  const polyPoints = (polygon || []).map(p => [p[0], p[1]]);

  const addPoint = (latlng) => setPolygon([...(polygon || []), [latlng.lat, latlng.lng]]);
  const undo = () => setPolygon((polygon || []).slice(0, -1));
  const clear = () => setPolygon([]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Label className="text-base mr-2">Delivery Area on Map</Label>
        <div className="inline-flex rounded-md border overflow-hidden">
          <button
            type="button"
            onClick={() => setZoneType('radius')}
            className={`px-3 py-1.5 text-sm flex items-center gap-1 ${zoneType === 'radius' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            <MapPin className="w-4 h-4" /> Radius
          </button>
          <button
            type="button"
            onClick={() => setZoneType('polygon')}
            className={`px-3 py-1.5 text-sm flex items-center gap-1 ${zoneType === 'polygon' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            <Shapes className="w-4 h-4" /> Custom Area
          </button>
        </div>
      </div>

      {zoneType === 'radius' ? (
        <div className="flex items-center gap-3">
          <Label className="whitespace-nowrap">Radius (km):</Label>
          <Input
            type="number" min="0" max="50" step="0.5"
            value={radius}
            onChange={(e) => setRadius(parseFloat(e.target.value) || 0)}
            className="w-28"
          />
          <input type="range" min="0" max="50" step="0.5" value={Math.min(radius || 0, 50)}
            onChange={(e) => setRadius(parseFloat(e.target.value))}
            className="flex-1"
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-gray-500 flex-1">Click on the map to add boundary points — your store should be inside the area.</p>
          <Button type="button" variant="outline" size="sm" onClick={undo} disabled={!polygon?.length}><Undo2 className="w-4 h-4 mr-1" />Undo</Button>
          <Button type="button" variant="outline" size="sm" onClick={clear} disabled={!polygon?.length}><Trash2 className="w-4 h-4 mr-1" />Clear</Button>
        </div>
      )}

      <MapContainer
        center={center}
        zoom={hasStore ? 12 : 3}
        style={{ height: '380px', width: '100%', borderRadius: '12px' }}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {hasStore && <Marker position={center} />}
        {zoneType === 'radius' && radiusMeters > 0 && (
          <Circle center={center} radius={radiusMeters} pathOptions={{ color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 0.15 }} />
        )}
        {zoneType === 'polygon' && polyPoints.length >= 2 && (
          <Polygon positions={polyPoints} pathOptions={{ color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 0.15 }} />
        )}
        <ClickHandler onAddPoint={addPoint} enabled={zoneType === 'polygon'} />
        <MapRecenter pos={storeLocation} />
      </MapContainer>

      {!hasStore && (
        <p className="text-xs text-orange-600">Set your store location in the Location step first — it will be shown as a pin here.</p>
      )}

      {zoneType === 'radius' && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <p className="text-sm text-blue-900">Customers within <strong>{radius || 0} km</strong> of your store can order delivery.</p>
        </div>
      )}
      {zoneType === 'polygon' && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <p className="text-sm text-blue-900">{polygon?.length ? `${polygon.length} boundary points set` : 'No points yet — click the map to draw your delivery zone.'}</p>
        </div>
      )}
    </div>
  );
}