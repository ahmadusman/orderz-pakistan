import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Database, Download, Upload, AlertCircle, Check,
  Clock, FileJson, Trash2, HardDrive, RefreshCw,
  Package, Users, ShoppingBag, Layers, ChefHat, UserCog, Bike, Tag, Shield
} from 'lucide-react';

const ENTITY_TYPES = [
  { name: 'User', icon: Users, description: 'All users (vendors & customers)' },
  { name: 'Order', icon: ShoppingBag, description: 'Order history' },
  { name: 'MenuItem', icon: Package, description: 'Menu items' },
  { name: 'Category', icon: Layers, description: 'Menu categories' },
  { name: 'Table', icon: ChefHat, description: 'Restaurant tables' },
  { name: 'Staff', icon: UserCog, description: 'Staff members' },
  { name: 'Coupon', icon: Tag, description: 'Discount coupons' },
  { name: 'DeliveryRider', icon: Bike, description: 'Delivery riders' },
  { name: 'PublicVendorProfile', icon: Users, description: 'Public vendor profiles' }
];

export default function BackupManagementPanel() {
  const [showBackupDialog, setShowBackupDialog] = useState(false);
  const [showRestoreDialog, setShowRestoreDialog] = useState(false);
  const [backupType, setBackupType] = useState('full');
  const [backupName, setBackupName] = useState('');
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [entityCounts, setEntityCounts] = useState({});

  const queryClient = useQueryClient();

  const loadEntityCounts = async () => {
    const counts = {};
    for (const entity of ENTITY_TYPES) {
      try {
        const data = await base44.entities[entity.name].list('', 10000);
        counts[entity.name] = data.length;
      } catch {
        counts[entity.name] = 0;
      }
    }
    setEntityCounts(counts);
  };

  const { data: backupHistory = [] } = useQuery({
    queryKey: ['backup-history'],
    queryFn: () => base44.entities.BackupHistory.list('-created_date', 50),
  });

  const deleteBackupMutation = useMutation({
    mutationFn: (id) => base44.entities.BackupHistory.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['backup-history'] }); toast.success('Backup record deleted'); }
  });

  const createBackup = async () => {
    if (!backupName) { toast.error('Please enter a backup name'); return; }
    setIsCreatingBackup(true);
    try {
      const backupData = { timestamp: new Date().toISOString(), backup_name: backupName, backup_type: backupType, entities: {} };
      const entitiesToBackup = backupType === 'full' ? ENTITY_TYPES.map(e => e.name) :
        backupType === 'vendors_only' ? ['User', 'PublicVendorProfile'] :
        backupType === 'orders_only' ? ['Order'] : ['MenuItem', 'Category', 'Coupon'];
      const counts = {};
      for (const entityName of entitiesToBackup) {
        try {
          const data = await base44.entities[entityName].list('', 10000);
          backupData.entities[entityName] = data;
          counts[entityName.toLowerCase()] = data.length;
        } catch { counts[entityName.toLowerCase()] = 0; }
      }
      const jsonString = JSON.stringify(backupData, null, 2);
      const fileSizeMB = (new Blob([jsonString]).size / (1024 * 1024)).toFixed(2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = `orderflow-backup-${backupType}-${Date.now()}.json`;
      document.body.appendChild(link); link.click(); document.body.removeChild(link); URL.revokeObjectURL(url);
      await base44.entities.BackupHistory.create({ backup_name: backupName, backup_type: backupType, entity_counts: counts, file_size_mb: parseFloat(fileSizeMB), status: 'completed' });
      queryClient.invalidateQueries({ queryKey: ['backup-history'] });
      toast.success(`Backup created and downloaded! Size: ${fileSizeMB} MB`);
      setShowBackupDialog(false); setBackupName('');
    } catch (error) {
      toast.error('Backup failed: ' + error.message);
    } finally { setIsCreatingBackup(false); }
  };

  const restoreBackup = async () => {
    if (!restoreFile) { toast.info('Please select a backup file'); return; }
    if (!await confirmDialog({ title: 'Please confirm', body: '⚠️ WARNING: Restoring will create new records from the backup. This may create duplicates. Continue?', tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) return;
    setIsRestoring(true);
    try {
      const fileText = await restoreFile.text();
      const backupData = JSON.parse(fileText);
      if (!backupData.entities) throw new Error('Invalid backup file format');
      for (const [entityName, records] of Object.entries(backupData.entities)) {
        if (!records?.length) continue;
        for (const record of records) {
          const { id, created_date, updated_date, created_by, ...cleanRecord } = record;
          try { await base44.entities[entityName].create(cleanRecord); } catch {}
        }
      }
      toast.success('Backup restored successfully! Page will reload.');
      queryClient.invalidateQueries();
      setTimeout(() => window.location.reload(), 2000);
    } catch (error) {
      toast.error('Restore failed: ' + error.message);
    } finally { setIsRestoring(false); setShowRestoreDialog(false); setRestoreFile(null); }
  };

  const totalRecords = Object.values(entityCounts).reduce((sum, c) => sum + c, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center gap-2 text-white">
          <Database className="w-6 h-6 text-blue-400" /> Backup Management
        </h2>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={loadEntityCounts}>
            <RefreshCw className="w-4 h-4 mr-2" /> Refresh Stats
          </Button>
          <Button onClick={() => setShowBackupDialog(true)} className="bg-gradient-to-r from-blue-600 to-purple-600">
            <Download className="w-4 h-4 mr-2" /> Create Backup
          </Button>
        </div>
      </div>

      <Card className="border-2 border-orange-300 bg-orange-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-orange-800">Backups are exported as JSON files. <strong>Always create a backup before restoring.</strong> Restoring creates new records and may cause duplicates.</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Total Records</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{totalRecords.toLocaleString()}</div><p className="text-xs text-gray-500">Across all entities</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Backups Created</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{backupHistory.length}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Last Backup</CardTitle></CardHeader><CardContent><div className="text-sm font-bold">{backupHistory[0] ? new Date(backupHistory[0].created_date).toLocaleDateString() : 'Never'}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Storage Used</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{backupHistory.reduce((sum, b) => sum + (b.file_size_mb || 0), 0).toFixed(1)} MB</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><CardTitle>Backup History</CardTitle><CardDescription>Previous backups and restore points</CardDescription></div>
            <Button variant="outline" onClick={() => setShowRestoreDialog(true)}><Upload className="w-4 h-4 mr-2" />Restore from Backup</Button>
          </div>
        </CardHeader>
        <CardContent>
          {backupHistory.length === 0 ? (
            <div className="text-center py-10 text-gray-500"><Database className="w-12 h-12 mx-auto mb-3 opacity-20" /><p>No backups yet</p></div>
          ) : (
            <div className="space-y-3">
              {backupHistory.map((backup) => (
                <div key={backup.id} className="border rounded-lg p-4 hover:bg-gray-50 flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold">{backup.backup_name}</h3>
                      <Badge className={backup.status === 'completed' ? 'bg-green-500' : 'bg-red-500'}>{backup.status}</Badge>
                      <Badge variant="outline">{backup.backup_type?.replace('_', ' ').toUpperCase()}</Badge>
                    </div>
                    <p className="text-xs text-gray-500">{new Date(backup.created_date).toLocaleString()} · {backup.file_size_mb || 0} MB</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={async () => { if (await confirmDialog({ title: 'Delete?', body: 'Delete this backup record?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) deleteBackupMutation.mutate(backup.id); }} className="text-red-600"><Trash2 className="w-4 h-4" /></Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Backup Dialog */}
      <Dialog open={showBackupDialog} onOpenChange={setShowBackupDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create New Backup</DialogTitle><DialogDescription>Export database records to a JSON file</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div><Label>Backup Name *</Label><Input value={backupName} onChange={(e) => setBackupName(e.target.value)} placeholder="e.g., Weekly Full Backup - Jan 2025" /></div>
            <div><Label>Backup Type</Label>
              <Select value={backupType} onValueChange={setBackupType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="full">Full Backup (All Data)</SelectItem>
                  <SelectItem value="vendors_only">Vendors Only</SelectItem>
                  <SelectItem value="orders_only">Orders Only</SelectItem>
                  <SelectItem value="menu_only">Menu Items & Categories</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => { setShowBackupDialog(false); setBackupName(''); }}>Cancel</Button>
              <Button onClick={createBackup} disabled={isCreatingBackup || !backupName} className="bg-blue-600 hover:bg-blue-700">
                {isCreatingBackup ? <><RefreshCw className="w-4 h-4 mr-2 animate-spin" />Creating...</> : <><Download className="w-4 h-4 mr-2" />Create & Download</>}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Restore Dialog */}
      <Dialog open={showRestoreDialog} onOpenChange={setShowRestoreDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Restore from Backup</DialogTitle><DialogDescription>Upload a backup JSON file to restore data</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="bg-red-50 border border-red-300 rounded-lg p-3 flex gap-2">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
              <p className="text-sm text-red-800">⚠️ This will <strong>create new records</strong> from the backup. May cause duplicates if data already exists!</p>
            </div>
            <div><Label>Select Backup File (JSON)</Label><Input type="file" accept=".json" onChange={(e) => setRestoreFile(e.target.files?.[0])} /></div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => { setShowRestoreDialog(false); setRestoreFile(null); }}>Cancel</Button>
              <Button onClick={restoreBackup} disabled={isRestoring || !restoreFile} className="bg-red-600 hover:bg-red-700">
                {isRestoring ? <><RefreshCw className="w-4 h-4 mr-2 animate-spin" />Restoring...</> : <><Upload className="w-4 h-4 mr-2" />Restore Backup</>}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}