
import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup } from 'react-leaflet';
import { Store, MapPin } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix default marker icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Custom icons for restaurant and delivery location
const restaurantIcon = new L.Icon({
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

const deliveryIcon = new L.Icon({
  iconUrl: 'data:image/svg+xml;base64,' + btoa(`
    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
      <circle cx="12" cy="10" r="3"/>
    </svg>
  `),
  iconSize: [40, 40],
  iconAnchor: [20, 40],
  popupAnchor: [0, -40]
});

export default function DeliveryMap({ restaurantLocation, deliveryLocation, restaurantName, deliveryAddress }) {
  const [route, setRoute] = useState(null);
  const [distance, setDistance] = useState(null);
  const [duration, setDuration] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (restaurantLocation && deliveryLocation) {
      fetchRoute();
    }
  }, [restaurantLocation, deliveryLocation]);

  const fetchRoute = async () => {
    try {
      setLoading(true);
      
      // Use OSRM (Open Source Routing Machine) for routing
      const response = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${restaurantLocation.lng},${restaurantLocation.lat};${deliveryLocation.lng},${deliveryLocation.lat}?overview=full&geometries=geojson`
      );
      
      const data = await response.json();
      
      if (data.routes && data.routes.length > 0) {
        const routeData = data.routes[0];
        
        // Convert coordinates to Leaflet format [lat, lng]
        const coordinates = routeData.geometry.coordinates.map(coord => [coord[1], coord[0]]);
        setRoute(coordinates);
        
        // Distance in kilometers
        const distanceKm = (routeData.distance / 1000).toFixed(2);
        setDistance(distanceKm);
        
        // Duration in minutes
        const durationMin = Math.ceil(routeData.duration / 60);
        setDuration(durationMin);
        
        console.log('✅ Route fetched:', coordinates.length, 'points');
      }
    } catch (error) {
      console.error('Failed to fetch route:', error);
      // If routing fails, draw a straight line
      setRoute([
        [restaurantLocation.lat, restaurantLocation.lng],
        [deliveryLocation.lat, deliveryLocation.lng]
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!restaurantLocation || !deliveryLocation) {
    return (
      <div className="w-full h-80 bg-gray-100 rounded-lg flex items-center justify-center">
        <p className="text-gray-500">Map unavailable - location data missing</p>
      </div>
    );
  }

  // Calculate center point between restaurant and delivery location
  const centerLat = (restaurantLocation.lat + deliveryLocation.lat) / 2;
  const centerLng = (restaurantLocation.lng + deliveryLocation.lng) / 2;

  // Calculate appropriate zoom level based on distance
  const latDiff = Math.abs(restaurantLocation.lat - deliveryLocation.lat);
  const lngDiff = Math.abs(restaurantLocation.lng - deliveryLocation.lng);
  const maxDiff = Math.max(latDiff, lngDiff);
  let zoom = 13;
  if (maxDiff > 0.1) zoom = 11;
  if (maxDiff > 0.2) zoom = 10;
  if (maxDiff > 0.5) zoom = 9;

  return (
    <div className="space-y-3">
      {/* Map Info Banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
        <div className="flex items-start gap-3">
          <MapPin className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-blue-900 text-sm mb-2">🚗 Delivery Route (via roads)</p>
            <div className="grid grid-cols-2 gap-4 text-xs">
              {distance && (
                <div>
                  <span className="text-blue-700 font-medium">Distance:</span>
                  <span className="ml-1 text-blue-900 font-bold">{distance} km</span>
                </div>
              )}
              {duration && (
                <div>
                  <span className="text-blue-700 font-medium">Est. Time:</span>
                  <span className="ml-1 text-blue-900 font-bold">{duration} min</span>
                </div>
              )}
            </div>
            {route && (
              <p className="text-xs text-blue-700 mt-2">
                ✓ Showing actual road route ({route.length} waypoints)
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Map Container */}
      <div className="relative rounded-lg overflow-hidden border-2 border-gray-200 shadow-lg">
        {loading && (
          <div className="absolute top-3 left-1/2 transform -translate-x-1/2 z-[1000] bg-blue-600 text-white px-4 py-2 rounded-full shadow-lg">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              <span className="text-sm font-medium">Calculating route...</span>
            </div>
          </div>
        )}

        <MapContainer
          center={[centerLat, centerLng]}
          zoom={zoom}
          style={{ height: '350px', width: '100%' }}
          scrollWheelZoom={false}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Restaurant Marker */}
          <Marker 
            position={[restaurantLocation.lat, restaurantLocation.lng]} 
            icon={restaurantIcon}
          >
            <Popup>
              <div className="p-2">
                <div className="flex items-center gap-2 mb-2">
                  <Store className="w-4 h-4 text-red-600" />
                  <span className="font-bold text-red-600">Restaurant</span>
                </div>
                <p className="font-semibold">{restaurantName || 'Restaurant'}</p>
                {restaurantLocation.address && (
                  <p className="text-xs text-gray-600 mt-1">{restaurantLocation.address}</p>
                )}
              </div>
            </Popup>
          </Marker>

          {/* Delivery Location Marker */}
          <Marker 
            position={[deliveryLocation.lat, deliveryLocation.lng]} 
            icon={deliveryIcon}
          >
            <Popup>
              <div className="p-2">
                <div className="flex items-center gap-2 mb-2">
                  <MapPin className="w-4 h-4 text-green-600" />
                  <span className="font-bold text-green-600">Delivery Location</span>
                </div>
                <p className="text-sm">{deliveryAddress || 'Your Location'}</p>
              </div>
            </Popup>
          </Marker>

          {/* Route Line - ENHANCED */}
          {route && (
            <>
              {/* Outer glow/shadow line for better visibility */}
              <Polyline
                positions={route}
                color="#FFFFFF"
                weight={8}
                opacity={0.8}
              />
              {/* Main route line */}
              <Polyline
                positions={route}
                color="#3B82F6"
                weight={5}
                opacity={1}
              />
            </>
          )}
        </MapContainer>
      </div>

      {/* Legend - ENHANCED */}
      <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
        <div className="grid grid-cols-3 gap-4 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-red-500 rounded-full border-2 border-white shadow"></div>
            <span className="text-gray-700 font-medium">Restaurant</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center">
              <div className="w-6 h-1 bg-blue-500"></div>
            </div>
            <span className="text-gray-700 font-medium">Road Route</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-green-500 rounded-full border-2 border-white shadow"></div>
            <span className="text-gray-700 font-medium">Your Location</span>
          </div>
        </div>
      </div>
    </div>
  );
}
