import React, { useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Eye, Loader2, Globe, Store, CheckCircle2, XCircle, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

function timeAgo(iso) {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export default function LinkVisitAnalytics() {
  const { data: visits = [], isLoading } = useQuery({
    queryKey: ['admin-listing-visits'],
    queryFn: () => base44.entities.ListingVisit.list('-created_date', 200),
    staleTime: 60 * 1000,
  });

  const [query, setQuery] = useState('');

  const geoVisits = useMemo(
    () => visits.filter(v => typeof v.lat === 'number' && typeof v.lng === 'number'),
    [visits]
  );

  const total = visits.length;
  const uniqueVendors = new Set(visits.map(v => v.vendor_id)).size;
  const uniqueCities = new Set(visits.map(v => v.city).filter(Boolean)).size;
  const ownerVisits = useMemo(() => visits.filter(v => v.is_owner).length, [visits]);

  // Per-restaurant breakdown — one row per vendor_id.
  const perVendor = useMemo(() => {
    const map = new Map();
    for (const v of visits) {
      const id = v.vendor_id || 'unknown';
      const row = map.get(id) || {
        vendor_id: id,
        vendor_name: v.vendor_name || 'Unknown',
        total: 0,
        ownerVisited: false,
        lastVisit: null,
        lastLocation: ''
      };
      row.total += 1;
      if (v.is_owner) row.ownerVisited = true;
      if (!row.lastVisit || (v.created_date && new Date(v.created_date) > new Date(row.lastVisit))) {
        row.lastVisit = v.created_date;
        row.lastLocation = [v.city, v.region, v.country].filter(Boolean).join(', ') || 'Unknown';
      }
      map.set(id, row);
    }
    const rows = Array.from(map.values());
    rows.sort((a, b) => new Date(b.lastVisit || 0).getTime() - new Date(a.lastVisit || 0).getTime());
    return rows;
  }, [visits]);

  const filteredVendors = useMemo(() => {
    if (!query.trim()) return perVendor;
    const q = query.toLowerCase();
    return perVendor.filter(r => r.vendor_name.toLowerCase().includes(q));
  }, [perVendor, query]);

  return (
    <Card className="border-blue-200">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Eye className="w-4 h-4 text-blue-600" /> Link Visit Analytics
        </CardTitle>
        <p className="text-xs text-gray-500">
          Tracks every public menu link view per restaurant, including whether the owner has opened their own link.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-blue-600" /></div>
        ) : total === 0 ? (
          <div className="py-6 text-center text-sm text-gray-400">No link visits recorded yet.</div>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-2">
              <div className="bg-blue-50 rounded-lg p-2 text-center">
                <p className="text-xl font-bold text-blue-700">{total}</p>
                <p className="text-[10px] text-gray-500 uppercase">Total Visits</p>
              </div>
              <div className="bg-purple-50 rounded-lg p-2 text-center">
                <p className="text-xl font-bold text-purple-700">{uniqueVendors}</p>
                <p className="text-[10px] text-gray-500 uppercase">Restaurants</p>
              </div>
              <div className="bg-green-50 rounded-lg p-2 text-center">
                <p className="text-xl font-bold text-green-700">{uniqueCities}</p>
                <p className="text-[10px] text-gray-500 uppercase">Cities</p>
              </div>
              <div className="bg-amber-50 rounded-lg p-2 text-center">
                <p className="text-xl font-bold text-amber-700">{ownerVisits}</p>
                <p className="text-[10px] text-gray-500 uppercase">Owner Visits</p>
              </div>
            </div>

            {/* Per-restaurant breakdown */}
            <div className="border rounded-lg">
              <div className="p-2 border-b bg-gray-50 sticky top-0">
                <div className="flex items-center gap-2">
                  <Store className="w-4 h-4 text-gray-500" />
                  <span className="text-sm font-medium">Per-Restaurant Visits</span>
                  <span className="text-xs text-gray-400">({perVendor.length})</span>
                  <div className="relative ml-auto">
                    <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" />
                    <Input
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      placeholder="Search restaurant…"
                      className="h-7 pl-7 text-xs w-44"
                    />
                  </div>
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
                {filteredVendors.length === 0 ? (
                  <div className="py-4 text-center text-xs text-gray-400">No restaurants match your search.</div>
                ) : filteredVendors.map(row => (
                  <div key={row.vendor_id} className="px-3 py-2 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{row.vendor_name}</p>
                      <p className="text-[11px] text-gray-500 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {row.lastLocation}
                        <span className="text-gray-400">· last {timeAgo(row.lastVisit)}</span>
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">{row.total} visit{row.total !== 1 ? 's' : ''}</Badge>
                    {row.ownerVisited ? (
                      <Badge className="bg-emerald-100 text-emerald-700 text-[10px] shrink-0 gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Owner viewed
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] shrink-0 gap-1 text-gray-400">
                        <XCircle className="w-3 h-3" /> Owner not viewed
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {geoVisits.length > 0 && (
              <div className="rounded-lg overflow-hidden border border-gray-200">
                <MapContainer
                  center={[geoVisits[0].lat, geoVisits[0].lng]}
                  zoom={2}
                  style={{ height: '240px', width: '100%' }}
                  scrollWheelZoom={false}
                >
                  <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                  {geoVisits.map((v) => (
                    <CircleMarker
                      key={v.id}
                      center={[v.lat, v.lng]}
                      radius={6}
                      pathOptions={{ color: '#2563eb', fillColor: '#2563eb', fillOpacity: 0.6 }}
                    >
                      <Popup>
                        <div className="text-xs space-y-0.5">
                          <p className="font-semibold">{v.vendor_name || 'Vendor'}</p>
                          {v.city && <p>{[v.city, v.country].filter(Boolean).join(', ')}</p>}
                          <p className="text-gray-500">{new Date(v.created_date).toLocaleString()}</p>
                        </div>
                      </Popup>
                    </CircleMarker>
                  ))}
                </MapContainer>
              </div>
            )}

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {visits.slice(0, 12).map((v) => (
                <div key={v.id} className="flex items-start gap-2 text-xs border-b border-gray-100 pb-2">
                  <MapPin className="w-3.5 h-3.5 text-gray-400 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{v.vendor_name || 'Unknown vendor'}</p>
                    <p className="text-gray-500 flex items-center gap-1">
                      <Globe className="w-3 h-3" />
                      {[v.city, v.region, v.country].filter(Boolean).join(', ') || 'Location unknown'}
                      {v.ip && <span className="text-gray-400"> · {v.ip}</span>}
                    </p>
                    <p className="text-gray-400">{new Date(v.created_date).toLocaleString()}</p>
                  </div>
                  <Badge variant="outline" className="text-[10px] shrink-0">{v.source || 'visit'}</Badge>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}