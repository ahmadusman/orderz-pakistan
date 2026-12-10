/**
 * Shared menu utilities extracted from CustomerMenu.jsx / DesignStudio.jsx
 * (pattern backgrounds, distance, polygon & geocoding helpers) so those
 * page files stay under the editor size limit.
 */

const generatePatternBackground = (primaryColor, secondaryColor, type = 'bubbles') => {
  const hexToRgba = (hex, alpha) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  if (type === 'bubbles') {
    return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='800' viewBox='0 0 400 800'%3E%3Cdefs%3E%3ClinearGradient id='grad' x1='0%25' y1='0%25' x2='0%25' y2='100%25'%3E%3Cstop offset='0%25' style='stop-color:${encodeURIComponent(primaryColor)};stop-opacity:1' /%3E%3Cstop offset='100%25' style='stop-color:${encodeURIComponent(secondaryColor)};stop-opacity:1' /%3E%3C/linearGradient%3E%3C/defs%3E%3Crect fill='url(%23grad)' width='400' height='800'/%3E%3Ccircle cx='350' cy='80' r='60' fill='${encodeURIComponent(hexToRgba(primaryColor, 0.2))}'/%3E%3Ccircle cx='50' cy='200' r='40' fill='${encodeURIComponent(hexToRgba(secondaryColor, 0.15))}'/%3E%3Ccircle cx='100' cy='350' r='70' fill='${encodeURIComponent(hexToRgba(primaryColor, 0.12))}'/%3E%3Ccircle cx='320' cy='300' r='35' fill='${encodeURIComponent(hexToRgba(secondaryColor, 0.18))}'/%3E%3Ccircle cx='380' cy='500' r='50' fill='${encodeURIComponent(hexToRgba(primaryColor, 0.15))}'/%3E%3Ccircle cx='60' cy='550' r='45' fill='${encodeURIComponent(hexToRgba(secondaryColor, 0.1))}'/%3E%3Ccircle cx='200' cy='650' r='55' fill='${encodeURIComponent(hexToRgba(primaryColor, 0.12))}'/%3E%3Ccircle cx='350' cy='720' r='65' fill='${encodeURIComponent(hexToRgba(secondaryColor, 0.2))}'/%3E%3C/svg%3E")`;
  }
  return '';
};

const PATTERN_BACKGROUNDS = {
  foodpanda: generatePatternBackground('#D70F64', '#FF1493', 'bubbles'),
  'uber-eats': generatePatternBackground('#06C167', '#00AA55', 'bubbles'),
  doordash: generatePatternBackground('#FF3008', '#FF6B4A', 'bubbles'),
  'modern-minimal': generatePatternBackground('#4299E1', '#667EEA', 'bubbles'),
  'elegant-luxury': generatePatternBackground('#D4AF37', '#B8860B', 'bubbles'),
  'vibrant-colorful': generatePatternBackground('#FF6B6B', '#4ECDC4', 'bubbles'),
  'classic-restaurant': generatePatternBackground('#8B0000', '#A52A2A', 'bubbles'),
  'dark-mode': generatePatternBackground('#BB86FC', '#7C4DFF', 'bubbles'),
  'fresh-organic': generatePatternBackground('#2E7D32', '#66BB6A', 'bubbles'),
  'new-year': generatePatternBackground('#FFD700', '#FF6B00', 'bubbles'),
  'valentines-day': generatePatternBackground('#FF1744', '#FF4081', 'bubbles'),
  ramadan: generatePatternBackground('#006B3F', '#00A651', 'bubbles'),
  'eid-fitr': generatePatternBackground('#00A651', '#FFD700', 'bubbles'),
  'pakistan-day': generatePatternBackground('#01411C', '#006B3F', 'bubbles'),
  'eid-adha': generatePatternBackground('#8B4513', '#D2691E', 'bubbles'),
  'fathers-day': generatePatternBackground('#1E3A8A', '#3B82F6', 'bubbles'),
  'mothers-day': generatePatternBackground('#EC4899', '#F472B6', 'bubbles'),
  'canada-day': generatePatternBackground('#FF0000', '#DC143C', 'bubbles'),
  'defence-day': generatePatternBackground('#01411C', '#FFD700', 'bubbles'),
  'independence-day': generatePatternBackground('#01411C', '#FFFFFF', 'bubbles'),
  halloween: generatePatternBackground('#FF6B00', '#8B008B', 'bubbles'),
  christmas: generatePatternBackground('#C41E3A', '#165B33', 'bubbles'),
  'ocean-breeze': generatePatternBackground('#006994', '#4FC3F7', 'bubbles'),
  'sunset-cafe': generatePatternBackground('#FF6F00', '#FF9E40', 'bubbles'),
  'neon-nights': generatePatternBackground('#E91E63', '#9C27B0', 'bubbles'),
  'farm-fresh': generatePatternBackground('#827717', '#AFB42B', 'bubbles'),
  'ice-cream-parlor': generatePatternBackground('#F06292', '#64B5F6', 'bubbles'),
  'steakhouse-elite': generatePatternBackground('#3E2723', '#8D6E63', 'bubbles'),
  'bubble-tea': generatePatternBackground('#E91E63', '#BA68C8', 'bubbles'),
  'mediterranean': generatePatternBackground('#0277BD', '#00ACC1', 'bubbles'),
  'korean-bbq': generatePatternBackground('#C62828', '#000000', 'bubbles'),
  'pizza-perfection': generatePatternBackground('#D32F2F', '#4CAF50', 'bubbles'),
  'pakistani-desi': generatePatternBackground('#01411C', '#FFD700', 'bubbles'),
  'chinese-cuisine': generatePatternBackground('#DC143C', '#FFD700', 'bubbles'),
  'italian-trattoria': generatePatternBackground('#008C45', '#CD212A', 'bubbles'),
  'thai-spice': generatePatternBackground('#ED1C24', '#FFD700', 'bubbles'),
  'middle-eastern': generatePatternBackground('#D4AF37', '#8B4513', 'bubbles'),
  'fine-dining': generatePatternBackground('#1A1A1A', '#D4AF37', 'bubbles'),
  'fast-food': generatePatternBackground('#FFC107', '#FF5722', 'bubbles'),
  'cafe-bistro': generatePatternBackground('#6D4C41', '#D7CCC8', 'bubbles'),
  'artisan-bakery': generatePatternBackground('#E65100', '#FFA726', 'bubbles'),
  'food-truck': generatePatternBackground('#F57C00', '#212121', 'bubbles')
};

// Haversine distance in km
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const isPointInPolygon = (point, polygon) => {
  if (!polygon || polygon.length < 3) return false;

  const [lat, lng] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const polygonLatI = polygon[i][0];
    const polygonLngI = polygon[i][1];
    const polygonLatJ = polygon[j][0];
    const polygonLngJ = polygon[j][1];

    const intersect = ((polygonLngI > lng) !== (polygonLngJ > lng)) &&
      (lat < (polygonLatJ - polygonLatI) * (lng - polygonLngI) / (polygonLngJ - polygonLngI) + polygonLatI);

    if (intersect) inside = !inside;
  }

  return inside;
};

const reverseGeocode = async (lat, lng) => {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`
    );
    const data = await response.json();
    if (data.display_name) return data.display_name;
    return null;
  } catch (error) {
    console.error('Reverse geocoding failed:', error);
    return null;
  }
};

// City-level reverse geocode for compact location labels ("Toronto"), where the
// full display_name is far too long to show.
const reverseGeocodeCity = async (lat, lng) => {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&addressdetails=1`
    );
    const data = await response.json();
    const a = data.address || {};
    return a.city || a.town || a.village || a.municipality || a.suburb || a.county || a.state || null;
  } catch (error) {
    console.error('Reverse geocoding failed:', error);
    return null;
  }
};

export { generatePatternBackground, PATTERN_BACKGROUNDS, calculateDistance, isPointInPolygon, reverseGeocode, reverseGeocodeCity };