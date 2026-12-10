import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { toast, confirmDialog } from '@/lib/dialogs';
import { MapContainer, TileLayer, Marker, Circle, Polygon, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import DeliveryZoneEditor, { restaurantIcon } from '@/components/delivery/DeliveryZoneEditor';
import DeliveryZoneCard from '@/components/delivery/DeliveryZoneCard';
import { AlertCircle, ArrowLeft, Crown, Layers, MapPin, Plus } from 'lucide-react';

const ZONE_COLORS = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899', '#06B6D4', '#EF4444'];

export default function DeliveryZoneManagement() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();
  // null = editor closed, {} = new zone, record = edit that zone. editorKey
  // remounts the editor per session so state resets between zones.
  const [editing, setEditing] = useState(null);
  const [editorKey, setEditorKey] = useState(0);
  const openEditor = (zone) => { setEditing(zone || {}); setEditorKey((k) => k + 1); };

  useEffect(() => {
    if (!resolvingVendor && !user) base44.auth.redirectToLogin();
  }, [resolvingVendor, user]);

  const { data: zones = [], isLoading: zonesLoading } = useQuery({
    queryKey: ['delivery-zones', user?.id],
    queryFn: () => base44.entities.DeliveryZone.filter({ vendor_id: user.id }),
    enabled: !!user?.id,
  });

  const saveMutation = useMutation({
    mutationFn: ({ id, data }) => (id
      ? base44.entities.DeliveryZone.update(id, data)
      : base44.entities.DeliveryZone.create({ ...data, vendor_id: user.id })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-zones'] });
      setEditing(null);
      toast.success('Zone saved successfully!');
    },
    onError: (error) => toast.error('Failed to save zone: ' + error.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.DeliveryZone.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-zones'] });
      toast.success('Zone deleted');
    },
    onError: (error) => toast.error('Failed to delete zone: ' + error.message),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }) => base44.entities.DeliveryZone.update(id, { is_active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['delivery-zones'] }),
    onError: (error) => toast.error('Failed to update zone: ' + error.message),
  });

  const handleDelete = async (zone) => {
    const ok = await confirmDialog({
      title: 'Delete zone?',
      body: `Delete "${zone.name}"? Addresses covered only by this zone will no longer be deliverable.`,
      tone: 'danger',
      confirmLabel: 'Delete',
    });
    if (ok) deleteMutation.mutate(zone.id);
  };

  if (resolvingVendor || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  // Check subscription - Available for Standard and above
  if ((user.subscription_package || 'starter') === 'starter') {
    return (
      <div className="p-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(createPageUrl('VendorDashboard'))}
          className="flex items-center gap-2 mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Button>
        <Card className="max-w-2xl mx-auto mt-20">
          <CardHeader>
            <CardTitle className="text-2xl">Delivery Zones - Standard Feature</CardTitle>
            <CardDescription>
              Upgrade to the Standard or All-in-One package to access delivery zone management
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-gray-600">With the Standard package and above, you get:</p>
              <ul className="list-disc list-inside space-y-2 text-gray-700">
                <li>Multiple delivery zones — circles or custom polygons</li>
                <li>A different delivery fee per zone</li>
                <li>Overlapping areas automatically charge the cheaper zone</li>
                <li>Automatic customer location validation</li>
                <li>Out-of-zone customers see only the pickup option</li>
              </ul>
              <Button className="bg-gradient-to-r from-blue-600 to-purple-600 mt-4" onClick={() => navigate(createPageUrl('VendorPayment'))}>
                <Crown className="w-4 h-4 mr-2" />
                Upgrade to Standard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!user.vendor_location?.lat || !user.vendor_location?.lng) {
    return (
      <div className="p-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(createPageUrl('VendorDashboard'))}
          className="flex items-center gap-2 mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Button>
        <Card className="max-w-2xl mx-auto mt-20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-orange-900">
              <AlertCircle className="w-6 h-6 text-orange-600" />
              Restaurant Location Required
            </CardTitle>
            <CardDescription>
              You need to set your restaurant location before configuring delivery zones
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-gray-700">
              Please go to <strong>Store Settings</strong> and set your restaurant's location on the map first.
            </p>
            <Button onClick={() => navigate(createPageUrl('StoreSettings'))}>
              <MapPin className="w-4 h-4 mr-2" />
              Go to Store Settings
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const store = user.vendor_location;
  const sortedZones = [...zones].sort((a, b) =>
    ((a.sort_order || 0) - (b.sort_order || 0)) || (a.name || '').localeCompare(b.name || ''));
  const activeCount = sortedZones.filter((z) => z.is_active !== false).length;
  const centerFor = (z) => (typeof z.center_lat === 'number' ? [z.center_lat, z.center_lng] : [store.lat, store.lng]);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(createPageUrl('VendorDashboard'))}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </Button>
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Layers className="w-8 h-8 text-blue-600" />
              Delivery Zones
              <Badge className={user.subscription_package === 'all_in_one' ? 'bg-purple-500' : 'bg-blue-500'}>
                {user.subscription_package === 'all_in_one' ? 'ALL-IN-ONE' : 'STANDARD'}
              </Badge>
            </h1>
            <p className="text-gray-600">
              {sortedZones.length
                ? `${activeCount} active of ${sortedZones.length} zone${sortedZones.length === 1 ? '' : 's'}`
                : 'Define where you deliver'}
            </p>
          </div>
        </div>
        <Button onClick={() => openEditor({})}>
          <Plus className="w-4 h-4 mr-2" />
          Add Zone
        </Button>
      </div>

      {/* Info Banner */}
      <Card className="border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-blue-900">
            <MapPin className="w-6 h-6" />
            How delivery zones work
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc list-inside space-y-1 text-sm text-gray-700">
            <li>Create as many zones as you need — circles around a center or drawn polygons.</li>
            <li>Customers inside <strong>any active zone</strong> can order delivery; each zone has its own fee.</li>
            <li>Where zones overlap, the customer is charged the <strong>cheaper</strong> zone.</li>
            <li>With no zones configured, the single delivery area from your store settings still applies.</li>
          </ul>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Zone list */}
        <div className="lg:col-span-1 space-y-4">
          {zonesLoading ? (
            <Card>
              <CardContent className="p-6 text-center text-gray-500">Loading zones…</CardContent>
            </Card>
          ) : sortedZones.length === 0 ? (
            <Card className="border-dashed">
              <CardHeader>
                <CardTitle>No zones yet</CardTitle>
                <CardDescription>
                  You're using the single delivery area ({user.vendor_delivery_zone_type === 'polygon' ? 'custom shape' : `${user.vendor_delivery_radius || 5} km radius`}) from your store settings. Add zones here to define multiple areas with different fees — once a zone exists, zones take over.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button className="w-full" onClick={() => openEditor({})}>
                  <Plus className="w-4 h-4 mr-2" /> Create your first zone
                </Button>
              </CardContent>
            </Card>
          ) : (
            sortedZones.map((z, i) => (
              <DeliveryZoneCard
                key={z.id}
                zone={z}
                color={ZONE_COLORS[i % ZONE_COLORS.length]}
                busy={deleteMutation.isPending || toggleMutation.isPending}
                onEdit={() => openEditor(z)}
                onDelete={() => handleDelete(z)}
                onToggle={(checked) => toggleMutation.mutate({ id: z.id, is_active: checked })}
              />
            ))
          )}
        </div>

        {/* Map */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Zone map</CardTitle>
              <CardDescription>
                {sortedZones.length ? 'All your zones at a glance' : 'Your zones will appear here'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* `isolate` traps Leaflet's internal z-indexes (panes 400–700,
                  controls 800) inside this wrapper. Without it they escape to the
                  root stacking context and paint OVER dialogs (z-50), so the map
                  covered the New Delivery Zone form. */}
              <div className="isolate relative z-0 rounded-lg overflow-hidden border-2 border-gray-200 shadow-lg">
                <MapContainer center={[store.lat, store.lng]} zoom={12} style={{ height: 560, width: '100%' }} scrollWheelZoom>
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Marker position={[store.lat, store.lng]} icon={restaurantIcon}>
                    <Popup>
                      <div className="p-2">
                        <p className="font-bold text-red-600">Your Restaurant</p>
                        <p className="font-semibold">{user.vendor_store_name || 'Restaurant'}</p>
                        {store.address && <p className="text-xs text-gray-600 mt-1">{store.address}</p>}
                      </div>
                    </Popup>
                  </Marker>
                  {sortedZones.map((z, i) => {
                    const color = ZONE_COLORS[i % ZONE_COLORS.length];
                    return z.zone_type === 'polygon' ? (
                      (z.polygon || []).length >= 3 && (
                        <Polygon key={z.id} positions={z.polygon}
                          pathOptions={{ color, fillColor: color, fillOpacity: 0.15, weight: 2 }}>
                          <Popup><p className="font-semibold" style={{ color }}>{z.name}</p></Popup>
                        </Polygon>
                      )
                    ) : (
                      <Circle key={z.id} center={centerFor(z)} radius={(z.radius_km || 5) * 1000}
                        pathOptions={{ color, fillColor: color, fillOpacity: 0.15, weight: 2 }}>
                        <Popup><p className="font-semibold" style={{ color }}>{z.name} • {z.radius_km || 5} km</p></Popup>
                      </Circle>
                    );
                  })}
                </MapContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <DeliveryZoneEditor
        key={editorKey}
        open={editing !== null}
        zone={editing}
        storeLocation={store}
        storeName={user.vendor_store_name}
        onClose={() => setEditing(null)}
        onSave={(data, id) => saveMutation.mutate({ id, data })}
        saving={saveMutation.isPending}
      />
    </div>
  );
}