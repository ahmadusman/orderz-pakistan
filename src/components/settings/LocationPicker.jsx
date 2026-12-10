import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Leaflet's default marker icons are broken by bundlers — fix once at import.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Extracted unchanged from StoreSettings: click-to-set store location map.
export default function LocationPicker({ position, setPosition }) {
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