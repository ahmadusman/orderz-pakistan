import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { getPublicOrigin } from '@/lib/publicOrigin';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { isItemLocked, NAV_ITEMS_BY_ID } from '@/lib/vendorNav';
import { capClaimedPackage } from '@/lib/packageTier';
import FeatureGateScreen from '@/components/dashboard/FeatureGateScreen';
import FloorPlanView from '@/components/tables/FloorPlanView';
import FloorPlanEditor from '@/components/tables/FloorPlanEditor';
import { hasFloorPlan, MIN_SEATS, MAX_SEATS } from '@/components/tables/floorPlanConfig';
import useStandalone from '@/hooks/useStandalone';
import StandaloneManifest from '@/components/standalone/StandaloneManifest';
import StandaloneTablesScreen from '@/components/tables/standalone/StandaloneTablesScreen';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { 
  Users, Plus, Edit2, Trash2, QrCode, ArrowLeft, 
  CheckCircle, Clock, Loader2, ChevronsDown, Search, Filter,
  CalendarDays, Phone, X, LayoutGrid, Map, Package
} from 'lucide-react';

const TABLES_PER_PAGE = 20;

// Lazily free scanned-but-abandoned tables — the same 30-minute rule the POS
// and waiter floor enforce server-side (managePOSTerminal get_tables /
// get_waiter_data). This page reads Table records directly, so without this
// pass the vendor floor plan keeps an abandoned scan "occupied" forever:
// occupied only because a guest scanned, no open check pointer, and no guest
// activity for 30 minutes. Staff-set occupancy (no ping ever recorded) and
// tables with a check are never auto-freed — staff only.
const ABANDONED_TABLE_MS = 30 * 60 * 1000;
async function freeAbandonedGuestTables(tables) {
  const stale = tables.filter(
    (t) =>
      t.status === 'occupied' &&
      !t.current_order_id &&
      t.last_guest_ping &&
      !Number.isNaN(Date.parse(t.last_guest_ping)) &&
      Date.now() - Date.parse(t.last_guest_ping) > ABANDONED_TABLE_MS
  );
  if (stale.length === 0) return tables;
  await Promise.all(
    stale.map((t) =>
      base44.entities.Table
        .update(t.id, {
          status: 'available',
          last_guest_ping: null,
          guest_session_epoch: (t.guest_session_epoch || 0) + 1,
        })
        .catch(() => {})
    )
  );
  const staleIds = new Set(stale.map((t) => t.id));
  return tables.map((t) =>
    staleIds.has(t.id) ? { ...t, status: 'available', last_guest_ping: null } : t
  );
}

export default function DiningTableManager() {
  const [user, setUser] = useState(null);
  const [selectedTable, setSelectedTable] = useState(null);
  const [showDialog, setShowDialog] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [onlineBookingEnabled, setOnlineBookingEnabled] = useState(false);
  const [savingToggle, setSavingToggle] = useState(false);
  // null = auto: floor plan once the vendor has positioned tables, grid before.
  const [viewMode, setViewMode] = useState(null);
  const [floorEdit, setFloorEdit] = useState(false);
  // Table whose QR is being prepared (secret fetch in flight) — its print
  // button is disabled so a token-less code can never be produced.
  const [qrBusyId, setQrBusyId] = useState(null);
  const [formData, setFormData] = useState({
    table_number: '',
    capacity: 4,
    location: '',
    status: 'available',
    is_active: true
  });

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  // Standalone mode (?app=1): full-screen service view for the wrapped WebView /
  // installed PWA. Additive only — without the param this page is unchanged.
  const isStandalone = useStandalone();
  useEffect(() => {
    if (effectiveUser) setUser(effectiveUser);
    else if (!resolvingVendor) base44.auth.redirectToLogin();
  }, [effectiveUser, resolvingVendor]);

  useEffect(() => {
    if (user) setOnlineBookingEnabled(user.online_table_booking_enabled ?? false);
  }, [user]);

  const { data: reservations = [], refetch: refetchReservations } = useQuery({
    queryKey: ['table-reservations', user?.id],
    queryFn: () => base44.entities.TableReservation.filter({ vendor_id: user?.id }, '-created_date', 50),
    enabled: !!user?.id,
    staleTime: 30 * 1000,
  });

  const updateReservationMutation = useMutation({
    mutationFn: ({ id, status }) => base44.entities.TableReservation.update(id, { status }),
    onSuccess: () => refetchReservations(),
  });

  const toggleOnlineBooking = async (checked) => {
    setSavingToggle(true);
    try {
      await base44.auth.updateMe({ online_table_booking_enabled: checked });
      // Also update PublicVendorProfile
      const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      if (profiles.length > 0) {
        await base44.entities.PublicVendorProfile.update(profiles[0].id, { online_table_booking_enabled: checked });
      }
      setOnlineBookingEnabled(checked);
      setUser(prev => ({ ...prev, online_table_booking_enabled: checked }));
    } catch (e) { toast.error('Failed to save setting'); }
    setSavingToggle(false);
  };

  // Infinite scroll pagination for tables
  const {
    data: tablesData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: isLoadingTables
  } = useInfiniteQuery({
    queryKey: ['tables', user?.id, searchQuery, statusFilter],
    queryFn: async ({ pageParam = 0 }) => {
      const query = { vendor_id: user?.id };
      if (statusFilter !== 'all') {
        query.status = statusFilter;
      }
      
      const allTables = await base44.entities.Table.filter(query, 'table_number', TABLES_PER_PAGE + pageParam);
      
      // Client-side search filtering
      let filteredTables = allTables.slice(pageParam, pageParam + TABLES_PER_PAGE);
      
      if (searchQuery) {
        filteredTables = filteredTables.filter(table =>
          table.table_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          table.location?.toLowerCase().includes(searchQuery.toLowerCase())
        );
      }
      
      return filteredTables;
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < TABLES_PER_PAGE) {
        return undefined;
      }
      return allPages.length * TABLES_PER_PAGE;
    },
    enabled: !!user?.id,
    staleTime: 30 * 1000,
    cacheTime: 5 * 60 * 1000
  });

  const tables = tablesData?.pages.flat() || [];

  // Floor plan data — the service screen needs every table at once, so it uses
  // its own full fetch. Money-critical service surface: a full-rate 30s
  // heartbeat that deliberately does NOT back off when the tab is hidden (the
  // same exception pattern as Kitchen Display and Live Orders — see
  // useVisibilityPoll), with the realtime subscription as primary transport.
  const { data: floorTables = [] } = useQuery({
    queryKey: ['floor-tables', user?.id],
    queryFn: async () =>
      freeAbandonedGuestTables(
        await base44.entities.Table.filter({ vendor_id: user?.id }, 'table_number', 500)
      ),
    enabled: !!user?.id,
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchInterval: 30 * 1000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });

  const { data: floorOrders = [] } = useQuery({
    queryKey: ['floor-orders', user?.id],
    queryFn: () => base44.entities.Order.filter({ vendor_id: user?.id, order_type: 'dine_in' }, '-created_date', 200),
    enabled: !!user?.id,
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchInterval: 30 * 1000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!user?.id) return;
    const unsubTables = base44.entities.Table.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ['floor-tables'] });
    });
    const unsubOrders = base44.entities.Order.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ['floor-orders'] });
    });
    return () => {
      if (typeof unsubTables === 'function') unsubTables();
      if (typeof unsubOrders === 'function') unsubOrders();
    };
  }, [user?.id, queryClient]);

  const planReady = hasFloorPlan(floorTables);
  const positionedTables = floorTables.filter(
    (t) => Number.isFinite(t.x) && Number.isFinite(t.y)
  );
  const effectiveViewMode = viewMode || (planReady ? 'floor' : 'grid');

  const createTableMutation = useMutation({
    mutationFn: (data) => base44.entities.Table.create({ ...data, vendor_id: user.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-tables'] }); // Invalidate dashboard tables as well
      setShowDialog(false);
      resetForm();
    }
  });

  const updateTableMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Table.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-tables'] }); // Invalidate dashboard tables as well
      setShowDialog(false);
      resetForm();
    }
  });

  const deleteTableMutation = useMutation({
    mutationFn: (id) => base44.entities.Table.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-tables'] }); // Invalidate dashboard tables as well
    }
  });

  const resetForm = () => {
    setFormData({
      table_number: '',
      capacity: 4,
      location: '',
      status: 'available',
      is_active: true
    });
    setSelectedTable(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    // Seat count is bounded to the supported range (2–20) on save; existing
    // tables are untouched — this only sanitizes the value being written.
    const data = {
      ...formData,
      capacity: Math.min(MAX_SEATS, Math.max(MIN_SEATS, parseInt(formData.capacity) || 4)),
    };
    if (selectedTable) {
      // Saving a table as available frees it — end its outstanding QR guest
      // sessions with the session-epoch bump. Any staff status change here
      // also ends the paid-but-uncleared state (bill_closed_at).
      if (data.status === 'available') {
        data.guest_session_epoch = (selectedTable.guest_session_epoch || 0) + 1;
      }
      data.bill_closed_at = null;
      updateTableMutation.mutate({ id: selectedTable.id, data });
    } else {
      createTableMutation.mutate(data);
    }
  };

  const handleEdit = (table) => {
    setSelectedTable(table);
    setFormData({
      table_number: table.table_number,
      capacity: table.capacity,
      location: table.location || '',
      status: table.status,
      is_active: table.is_active
    });
    setShowDialog(true);
  };

  // A printed table QR must carry that table's secret (?t=<qr_token>): the guest
  // session token is HMAC-signed with it, so a code without it can only browse
  // the menu and the guest is told the QR is out of date. Secrets are minted
  // lazily server-side, so fetch and AWAIT them — never print a token-less QR.
  const handleGenerateQR = async (table) => {
    // Open the print window inside the click gesture, before awaiting: a window
    // opened after an await is eaten by the browser's popup blocker.
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Allow pop-ups to print the QR code');
      return;
    }
    setQrBusyId(table.id);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'get_table_qr_codes',
        vendor_id: user.id,
      });
      const token = (res.data?.tables || []).find((t) => t.id === table.id)?.token;
      if (!token) {
        printWindow.close();
        toast.error("Could not prepare this table's QR code — nothing was printed. Please try again.");
        return;
      }
      const menuUrl = `${getPublicOrigin()}${createPageUrl('CustomerMenu')}?vendor=${user.id}&table=${table.id}&t=${token}`;
      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(menuUrl)}`;

      printWindow.document.write(`
      <html>
        <head>
          <title>QR Code - Table ${table.table_number}</title>
          <style>
            body { display: flex; flex-direction: column; justify-content: center; align-items: center; height: 100vh; margin: 0; font-family: Arial, sans-serif; }
            h1 { margin-bottom: 20px; }
            img { border: 4px solid #ccc; padding: 20px; }
            p { margin-top: 20px; font-size: 18px; color: #666; }
            .url { font-size: 11px; color: #999; word-break: break-all; max-width: 80vw; text-align: center; }
          </style>
        </head>
        <body>
          <h1>Table ${table.table_number}</h1>
          <img src="${qrUrl}" />
          <p>Scan to view menu and order</p>
          <p class="url">${menuUrl}</p>
        </body>
      </html>
    `);
      printWindow.document.close();
      setTimeout(() => printWindow.print(), 500);
    } finally {
      setQrBusyId(null);
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const effectiveTier = user._is_unclaimed_listing ? 'standard' : capClaimedPackage(user.subscription_package, user.is_claimed_listing);
  if (isItemLocked(NAV_ITEMS_BY_ID['tables'], effectiveTier)) {
    if (isStandalone) {
      return (
        <div className="fixed inset-0 bg-gray-50 flex items-center justify-center p-6">
          <div className="max-w-sm w-full bg-white rounded-2xl border border-gray-200 shadow-sm p-6 text-center">
            <Package className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <h1 className="text-lg font-bold text-gray-900">Table Management</h1>
            <p className="text-sm text-gray-500 mt-2">
              This app is part of the Standard package. Upgrade from the OrderFlow dashboard to start using it.
            </p>
          </div>
        </div>
      );
    }
    return <FeatureGateScreen moduleId="tables" user={user} />;
  }

  // Standalone render: the whole viewport is the floor — plan on tablets,
  // status-card grid on phones. No header, no back button, no route switching;
  // the table dialog keeps its on-device actions (view check, mark available,
  // needs-bill) and hides the ones that navigate away (start order via
  // WaiterInterface, print bill / QR print windows).
  if (isStandalone) {
    return (
      <>
        <StandaloneManifest appKey="tables" />
        <StandaloneTablesScreen
          user={user}
          tables={floorTables}
          orders={floorOrders}
          reservations={reservations}
          currency={user.vendor_currency || 'PKR'}
          isLoading={isLoadingTables}
        />
      </>
    );
  }

  const availableTables = tables.filter(t => t.status === 'available').length;
  const occupiedTables = tables.filter(t => t.status === 'occupied').length;
  const reservedTables = tables.filter(t => t.status === 'reserved').length;

  const reservationStatusColor = { pending: 'bg-yellow-100 text-yellow-700', confirmed: 'bg-green-100 text-green-700', cancelled: 'bg-red-100 text-red-700', completed: 'bg-gray-100 text-gray-600' };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Table Management</h1>
          <p className="text-gray-600">Manage your restaurant tables and QR codes</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(createPageUrl('VendorDashboard'))}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <Dialog open={showDialog} onOpenChange={setShowDialog}>
            <DialogTrigger asChild>
              <Button onClick={resetForm}>
                <Plus className="w-4 h-4 mr-2" />
                Add Table
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{selectedTable ? 'Edit Table' : 'Add New Table'}</DialogTitle>
                <DialogDescription>
                  {selectedTable ? 'Update table details' : 'Create a new table for your restaurant'}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="table_number">Table Number *</Label>
                  <Input
                    id="table_number"
                    value={formData.table_number}
                    onChange={(e) => setFormData({...formData, table_number: e.target.value})}
                    required
                    placeholder="e.g., T1, Table 1, A1"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="capacity">Capacity *</Label>
                  <Input
                    id="capacity"
                    type="number"
                    min={MIN_SEATS}
                    max={MAX_SEATS}
                    value={formData.capacity}
                    onChange={(e) => setFormData({...formData, capacity: parseInt(e.target.value)})}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="location">Location</Label>
                  <Input
                    id="location"
                    value={formData.location}
                    onChange={(e) => setFormData({...formData, location: e.target.value})}
                    placeholder="e.g., Indoor, Outdoor, Floor 1"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="status">Status</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(value) => setFormData({...formData, status: value})}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="available">Available</SelectItem>
                      <SelectItem value="occupied">Occupied</SelectItem>
<SelectItem value="needs_bill">Needs Bill</SelectItem>
                      <SelectItem value="reserved">Reserved</SelectItem>
                      <SelectItem value="cleaning">Cleaning</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setShowDialog(false)} className="flex-1">
                    Cancel
                  </Button>
                  <Button 
                    type="submit" 
                    className="flex-1"
                    disabled={createTableMutation.isPending || updateTableMutation.isPending}
                  >
                    {createTableMutation.isPending || updateTableMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      selectedTable ? 'Update' : 'Create'
                    )}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Online booking toggle */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center justify-between shadow-sm">
        <div>
          <p className="font-semibold text-gray-800 flex items-center gap-2"><CalendarDays className="w-5 h-5 text-blue-500" /> Online Table Booking</p>
          <p className="text-xs text-gray-500 mt-0.5">Allow customers to book tables in advance from your web menu</p>
        </div>
        <div className="flex items-center gap-2">
          {savingToggle && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
          <Switch checked={onlineBookingEnabled} onCheckedChange={toggleOnlineBooking} disabled={savingToggle} />
        </div>
      </div>

      <Tabs defaultValue="tables">
        <TabsList>
          <TabsTrigger value="tables"><Users className="w-4 h-4 mr-2" />Tables</TabsTrigger>
          <TabsTrigger value="reservations">
            <CalendarDays className="w-4 h-4 mr-2" />
            Reservations
            {reservations.filter(r => r.status === 'pending').length > 0 && (
              <span className="ml-2 bg-yellow-500 text-white text-xs px-1.5 py-0.5 rounded-full">{reservations.filter(r => r.status === 'pending').length}</span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tables">
      <div className="grid md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Total Tables</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{tables.length}{hasNextPage && '+'}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Available</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">{availableTables}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Occupied</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600">{occupiedTables}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Reserved</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-yellow-600">{reservedTables}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle>All Tables</CardTitle>
            <CardDescription>
              Manage your tables {tables.length > 0 && `(${tables.length}${hasNextPage ? '+' : ''} tables)`}
            </CardDescription>
          </div>
          <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
            <Button
              size="sm"
              variant={effectiveViewMode === 'grid' && !floorEdit ? 'default' : 'ghost'}
              onClick={() => { setViewMode('grid'); setFloorEdit(false); }}
              className="h-8"
            >
              <LayoutGrid className="w-4 h-4 mr-1" />
              Grid
            </Button>
            <Button
              size="sm"
              variant={effectiveViewMode === 'floor' && !floorEdit ? 'default' : 'ghost'}
              onClick={() => { setViewMode('floor'); setFloorEdit(false); }}
              className="h-8"
            >
              <Map className="w-4 h-4 mr-1" />
              Floor Plan
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {floorEdit ? (
            <FloorPlanEditor
              user={user}
              tables={floorTables}
              onCancel={() => setFloorEdit(false)}
              onSaved={() => setFloorEdit(false)}
            />
          ) : effectiveViewMode === 'floor' ? (
            planReady ? (
              <FloorPlanView
                user={user}
                tables={positionedTables}
                orders={floorOrders}
                reservations={reservations}
                currency={user.vendor_currency || 'PKR'}
                onOpenQR={handleGenerateQR}
                onEditPlan={() => setFloorEdit(true)}
              />
            ) : (
              <div className="text-center py-12">
                <Map className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                <p className="text-gray-600 font-semibold mb-1">No floor plan yet</p>
                <p className="text-sm text-gray-500 mb-4">
                  Lay your tables out on a room plan so staff see the floor at a glance.
                </p>
                <Button onClick={() => setFloorEdit(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Build Floor Plan
                </Button>
              </div>
            )
          ) : (
          <div>
          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search tables..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-48">
                <Filter className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="available">Available</SelectItem>
                <SelectItem value="occupied">Occupied</SelectItem>
<SelectItem value="needs_bill">Needs Bill</SelectItem>
                <SelectItem value="reserved">Reserved</SelectItem>
                <SelectItem value="cleaning">Cleaning</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Tables Grid */}
          {isLoadingTables ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
          ) : tables.length === 0 ? (
            <div className="text-center py-12">
              <Users className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <p className="text-gray-600 font-semibold mb-2">No tables yet</p>
              <p className="text-sm text-gray-500 mb-4">Add your first table to get started</p>
              <Button onClick={() => setShowDialog(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Add Table
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {tables.map((table) => (
                  <div
                    key={table.id}
                    className={`p-4 rounded-lg border-2 ${
                      table.status === 'occupied' ? 'border-red-300 bg-red-50' :
                      table.status === 'needs_bill' ? 'border-amber-300 bg-amber-50' :
                      table.status === 'reserved' ? 'border-yellow-300 bg-yellow-50' :
                      table.status === 'cleaning' ? 'border-orange-300 bg-orange-50' :
                      'border-green-300 bg-green-50'
                    }`}
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-lg">T{table.table_number}</span>
                        <Badge className={`
                          ${table.status === 'occupied' ? 'bg-red-500 hover:bg-red-500' :
                            table.status === 'needs_bill' ? 'bg-amber-500 hover:bg-amber-500' :
                            table.status === 'reserved' ? 'bg-yellow-500 hover:bg-yellow-500' :
                            table.status === 'cleaning' ? 'bg-orange-500 hover:bg-orange-500' :
                            'bg-green-500 hover:bg-green-500'} text-white capitalize`
                        }>
                          {table.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-600">{table.capacity} seats</p>
                      {table.location && (
                        <p className="text-xs text-gray-500">{table.location}</p>
                      )}
                      <div className="flex gap-1 mt-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(table)}
                          className="flex-1 h-8"
                        >
                          <Edit2 className="w-3 h-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleGenerateQR(table)}
                          disabled={qrBusyId === table.id}
                          className="flex-1 h-8"
                        >
                          {qrBusyId === table.id
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <QrCode className="w-3 h-3" />}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={async () => {
                            if (await confirmDialog({ title: 'Delete?', body: 'Delete this table?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                              deleteTableMutation.mutate(table.id);
                            }
                          }}
                          className="flex-1 h-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                          disabled={deleteTableMutation.isPending}
                        >
                          {deleteTableMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Load More Button */}
              {hasNextPage && (
                <div className="flex justify-center py-6 border-t mt-6">
                  <Button
                    onClick={() => fetchNextPage()}
                    disabled={isFetchingNextPage}
                    variant="outline"
                    size="lg"
                    className="gap-2"
                  >
                    {isFetchingNextPage ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Loading...
                      </>
                    ) : (
                      <>
                        <ChevronsDown className="w-4 h-4" />
                        Load More Tables ({TABLES_PER_PAGE} per page)
                      </>
                    )}
                  </Button>
                </div>
              )}

              {/* End of List Indicator */}
              {!hasNextPage && tables.length > 0 && (
                <div className="text-center py-4 text-sm text-gray-500 border-t mt-6">
                  ✓ All tables loaded ({tables.length} total)
                </div>
              )}
            </>
          )}
          </div>
          )}
        </CardContent>
      </Card>
        </TabsContent>

        <TabsContent value="reservations">
          <Card>
            <CardHeader>
              <CardTitle>Online Reservations</CardTitle>
              <CardDescription>Table booking requests from customers via your web menu</CardDescription>
            </CardHeader>
            <CardContent>
              {reservations.length === 0 ? (
                <div className="text-center py-12">
                  <CalendarDays className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                  <p className="text-gray-500">No reservations yet.</p>
                  <p className="text-xs text-gray-400 mt-1">Enable online table booking above so customers can reserve tables.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {reservations.map(r => (
                    <div key={r.id} className="flex items-start gap-4 p-4 rounded-xl border bg-white">
                      <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0 font-bold text-blue-700">
                        {r.guests}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-gray-900">{r.customer_name}</p>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${reservationStatusColor[r.status] || 'bg-gray-100 text-gray-600'}`}>{r.status}</span>
                        </div>
                        <p className="text-sm text-gray-500 mt-0.5">
                          📅 {r.date} at {r.time} · 👥 {r.guests} guests
                        </p>
                        {r.customer_phone && (
                          <a href={`tel:${r.customer_phone}`} className="text-xs text-blue-500 flex items-center gap-1 mt-0.5 hover:underline">
                            <Phone className="w-3 h-3" />{r.customer_phone}
                          </a>
                        )}
                        {r.special_requests && (
                          <p className="text-xs text-gray-400 mt-1 italic">"{r.special_requests}"</p>
                        )}
                      </div>
                      <div className="flex gap-2 shrink-0">
                        {r.status === 'pending' && (
                          <>
                            <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white h-8 px-3"
                              onClick={() => updateReservationMutation.mutate({ id: r.id, status: 'confirmed' })}>
                              Confirm
                            </Button>
                            <Button size="sm" variant="outline" className="h-8 px-3 text-red-600 border-red-200 hover:bg-red-50"
                              onClick={() => updateReservationMutation.mutate({ id: r.id, status: 'cancelled' })}>
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        )}
                        {r.status === 'confirmed' && (
                          <Button size="sm" variant="outline" className="h-8 px-3"
                            onClick={() => updateReservationMutation.mutate({ id: r.id, status: 'completed' })}>
                            Complete
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}