import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Database, Download, Upload, AlertCircle, Check, 
  ArrowLeft, Clock, Shield, FileJson, Trash2, 
  HardDrive, RefreshCw, Package, Users, ShoppingBag,
  Layers, ChefHat, UserCog, Bike, Tag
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

export default function BackupManagement() {
  const [user, setUser] = useState(null);
  const [showBackupDialog, setShowBackupDialog] = useState(false);
  const [showRestoreDialog, setShowRestoreDialog] = useState(false);
  const [backupType, setBackupType] = useState('full');
  const [backupName, setBackupName] = useState('');
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [entityCounts, setEntityCounts] = useState({});

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();
        if (currentUser.role !== 'admin') {
          navigate(createPageUrl('VendorDashboard'));
          return;
        }
        setUser(currentUser);
        loadEntityCounts();
      } catch (error) {
        base44.auth.redirectToLogin();
      }
    };
    loadUser();
  }, [navigate]);

  const loadEntityCounts = async () => {
    const counts = {};
    for (const entity of ENTITY_TYPES) {
      try {
        const data = await base44.entities[entity.name].list('', 10000);
        counts[entity.name] = data.length;
      } catch (error) {
        counts[entity.name] = 0;
      }
    }
    setEntityCounts(counts);
  };

  const { data: backupHistory = [] } = useQuery({
    queryKey: ['backup-history'],
    queryFn: () => base44.entities.BackupHistory.list('-created_date', 50),
    enabled: !!user
  });

  const deleteBackupMutation = useMutation({
    mutationFn: (id) => base44.entities.BackupHistory.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['backup-history'] });
      toast.success('Backup record deleted');
    }
  });

  const createBackup = async () => {
    if (!backupName) {
      toast.error('Please enter a backup name');
      return;
    }

    setIsCreatingBackup(true);
    
    try {
      const backupData = {
        timestamp: new Date().toISOString(),
        backup_name: backupName,
        backup_type: backupType,
        entities: {}
      };

      const entitiesToBackup = backupType === 'full' ? ENTITY_TYPES.map(e => e.name) :
                               backupType === 'vendors_only' ? ['User', 'PublicVendorProfile'] :
                               backupType === 'orders_only' ? ['Order'] :
                               backupType === 'menu_only' ? ['MenuItem', 'Category', 'Coupon'] : [];

      const counts = {};

      for (const entityName of entitiesToBackup) {
        try {
          const data = await base44.entities[entityName].list('', 10000);
          backupData.entities[entityName] = data;
          counts[entityName.toLowerCase()] = data.length;
          console.log(`✅ Backed up ${data.length} ${entityName} records`);
        } catch (error) {
          console.error(`❌ Failed to backup ${entityName}:`, error);
          counts[entityName.toLowerCase()] = 0;
        }
      }

      // Calculate file size
      const jsonString = JSON.stringify(backupData, null, 2);
      const fileSizeMB = (new Blob([jsonString]).size / (1024 * 1024)).toFixed(2);

      // Download backup file to computer
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const fileName = `orderflow-backup-${backupType}-${Date.now()}.json`;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Upload to Google Drive if enabled
      let gdriveFileUrl = null;
      if (user.gdrive_enabled) {
        try {
          const base64File = btoa(jsonString);
          const driveResponse = await base44.functions.invoke('googleDriveUpload', {
            file: base64File,
            folder_type: 'backup',
            file_name: fileName
          });

          if (driveResponse.data.success) {
            gdriveFileUrl = driveResponse.data.file_url;
            console.log('✅ Backup uploaded to Google Drive');
          }
        } catch (gdriveError) {
          console.error('❌ Failed to upload to Google Drive:', gdriveError);
          // Continue even if Drive upload fails
        }
      }

      // Save backup history
      await base44.entities.BackupHistory.create({
        backup_name: backupName,
        backup_type: backupType,
        entity_counts: counts,
        file_size_mb: parseFloat(fileSizeMB),
        status: 'completed',
        gdrive_file_url: gdriveFileUrl
      });

      queryClient.invalidateQueries({ queryKey: ['backup-history'] });
      
      const successMessage = `✅ Backup created successfully!\n\nFile: ${fileName}\nSize: ${fileSizeMB} MB\n\nBackup downloaded to your computer${gdriveFileUrl ? ' and saved to Google Drive!' : '.'}`;
      toast.success(successMessage);
      setShowBackupDialog(false);
      setBackupName('');
      
    } catch (error) {
      console.error('Backup failed:', error);
      toast.error('Backup failed: ' + error.message);
      
      // Log failed backup
      try {
        await base44.entities.BackupHistory.create({
          backup_name: backupName,
          backup_type: backupType,
          status: 'failed',
          error_message: error.message
        });
      } catch (logError) {
        console.error('Failed to log backup error:', logError);
      }
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const restoreBackup = async () => {
    if (!restoreFile) {
      toast.info('Please select a backup file');
      return;
    }

    if (!await confirmDialog({ title: 'Are you sure?', body: '⚠️ WARNING: Restoring will OVERWRITE existing data!\n\nThis action cannot be undone. Are you absolutely sure?', tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) {
      return;
    }

    if (!await confirmDialog({ title: 'Are you sure?', body: '🔴 FINAL WARNING: All current data will be replaced with backup data.\n\nDo you want to proceed?', tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) {
      return;
    }

    setIsRestoring(true);

    try {
      const fileText = await restoreFile.text();
      const backupData = JSON.parse(fileText);

      if (!backupData.entities) {
        throw new Error('Invalid backup file format');
      }

      let restoredCounts = {};

      for (const [entityName, records] of Object.entries(backupData.entities)) {
        if (!records || records.length === 0) continue;

        try {
          console.log(`🔄 Restoring ${records.length} ${entityName} records...`);
          
          // Note: This is a simple restore that creates records
          // For production, you'd want to handle duplicates, conflicts, etc.
          for (const record of records) {
            // Remove id, created_date, updated_date as these are auto-generated
            const { id, created_date, updated_date, created_by, ...cleanRecord } = record;
            
            try {
              await base44.entities[entityName].create(cleanRecord);
            } catch (error) {
              console.error(`Failed to restore ${entityName} record:`, error);
            }
          }

          restoredCounts[entityName] = records.length;
          console.log(`✅ Restored ${records.length} ${entityName} records`);
        } catch (error) {
          console.error(`❌ Failed to restore ${entityName}:`, error);
          restoredCounts[entityName] = 0;
        }
      }

      toast.success(`Backup restored successfully!\n\nRestored:\n${Object.entries(restoredCounts).map(([entity, count]) => `- ${entity}: ${count} records`).join('\n')}\n\nPage will reload now.`);
      
      queryClient.invalidateQueries();
      setTimeout(() => window.location.reload(), 2000);
      
    } catch (error) {
      console.error('Restore failed:', error);
      toast.error('Restore failed: ' + error.message);
    } finally {
      setIsRestoring(false);
      setShowRestoreDialog(false);
      setRestoreFile(null);
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  const totalRecords = Object.values(entityCounts).reduce((sum, count) => sum + count, 0);

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(createPageUrl('AdminDashboard'))}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Database className="w-8 h-8 text-blue-600" />
              Backup Management
            </h1>
            <p className="text-gray-600">Database backups and restore points</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => loadEntityCounts()}
            variant="outline"
            size="sm"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh Stats
          </Button>
          <Button
            onClick={() => setShowBackupDialog(true)}
            className="bg-gradient-to-r from-blue-600 to-purple-600"
          >
            <Download className="w-4 h-4 mr-2" />
            Create Backup
          </Button>
        </div>
      </div>

      {/* Warning Banner */}
      <Card className="border-2 border-orange-300 bg-gradient-to-r from-orange-50 to-red-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Shield className="w-6 h-6 text-orange-600 flex-shrink-0" />
            <div>
              <h3 className="font-bold text-orange-900 mb-1">Critical Data Management</h3>
              <p className="text-sm text-orange-800">
                Backups are exported as JSON files to your computer. Store them securely! 
                Restoring from backup will create new records (duplicates possible). 
                <strong> Always create a backup before restoring.</strong>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Database Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-blue-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Records</CardTitle>
            <Database className="w-4 h-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalRecords.toLocaleString()}</div>
            <p className="text-xs text-blue-600">Across all entities</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-green-200 bg-gradient-to-br from-green-50 to-green-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Backups Created</CardTitle>
            <HardDrive className="w-4 h-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{backupHistory.length}</div>
            <p className="text-xs text-green-600">Total backups</p>
          </CardContent>
        </Card>

        <Card className="border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Last Backup</CardTitle>
            <Clock className="w-4 h-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-sm font-bold">
              {backupHistory.length > 0 
                ? new Date(backupHistory[0].created_date).toLocaleDateString()
                : 'Never'}
            </div>
            <p className="text-xs text-purple-600">
              {backupHistory.length > 0 ? backupHistory[0].backup_name : 'No backups yet'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 border-orange-200 bg-gradient-to-br from-orange-50 to-orange-100">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Storage Used</CardTitle>
            <FileJson className="w-4 h-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {backupHistory.reduce((sum, b) => sum + (b.file_size_mb || 0), 0).toFixed(1)} MB
            </div>
            <p className="text-xs text-orange-600">Total backup size</p>
          </CardContent>
        </Card>
      </div>

      {/* Entity Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Database Overview</CardTitle>
          <CardDescription>Current record counts per entity type</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-3 lg:grid-cols-4 gap-4">
            {ENTITY_TYPES.map((entity) => (
              <div key={entity.name} className="border rounded-lg p-4 hover:bg-gray-50 transition">
                <div className="flex items-center gap-3 mb-2">
                  <entity.icon className="w-5 h-5 text-blue-600" />
                  <h4 className="font-semibold">{entity.name}</h4>
                </div>
                <p className="text-2xl font-bold text-blue-600">
                  {entityCounts[entity.name]?.toLocaleString() || 0}
                </p>
                <p className="text-xs text-gray-600">{entity.description}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Backup History */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Backup History</CardTitle>
              <CardDescription>Previous backups and restore points</CardDescription>
            </div>
            <Button
              variant="outline"
              onClick={() => setShowRestoreDialog(true)}
            >
              <Upload className="w-4 h-4 mr-2" />
              Restore from Backup
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {backupHistory.length === 0 ? (
            <div className="text-center py-12">
              <Database className="w-16 h-16 mx-auto text-gray-300 mb-4" />
              <p className="text-gray-600 mb-4">No backups created yet</p>
              <Button onClick={() => setShowBackupDialog(true)} variant="outline">
                Create Your First Backup
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {backupHistory.map((backup) => (
                <div key={backup.id} className="border rounded-lg p-4 hover:bg-gray-50 transition">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="font-semibold text-lg">{backup.backup_name}</h3>
                        <Badge className={
                          backup.status === 'completed' ? 'bg-green-500' :
                          backup.status === 'failed' ? 'bg-red-500' : 'bg-yellow-500'
                        }>
                          {backup.status}
                        </Badge>
                        <Badge variant="outline">
                          {backup.backup_type.replace('_', ' ').toUpperCase()}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-3">
                        <div>
                          <p className="text-xs text-gray-500">Created</p>
                          <p className="text-sm font-medium">
                            {new Date(backup.created_date).toLocaleDateString()}
                          </p>
                          <p className="text-xs text-gray-500">
                            {new Date(backup.created_date).toLocaleTimeString()}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-gray-500">File Size</p>
                          <p className="text-sm font-medium">{backup.file_size_mb || 0} MB</p>
                        </div>

                        <div>
                          <p className="text-xs text-gray-500">Total Records</p>
                          <p className="text-sm font-medium">
                            {Object.values(backup.entity_counts || {}).reduce((sum, count) => sum + count, 0).toLocaleString()}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-gray-500">Created By</p>
                          <p className="text-sm font-medium truncate">{backup.created_by}</p>
                        </div>
                      </div>

                      {backup.entity_counts && (
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(backup.entity_counts).map(([entity, count]) => (
                            <Badge key={entity} variant="secondary" className="text-xs">
                              {entity}: {count}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {backup.error_message && (
                        <div className="mt-3 bg-red-50 border border-red-200 rounded p-2">
                          <p className="text-xs text-red-800">
                            <strong>Error:</strong> {backup.error_message}
                          </p>
                        </div>
                      )}
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        if (await confirmDialog({ title: 'Delete?', body: 'Delete this backup record?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                          deleteBackupMutation.mutate(backup.id);
                        }
                      }}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Backup Recommendations */}
      <Card className="border-2 border-green-200 bg-gradient-to-br from-green-50 to-teal-50">
        <CardHeader>
          <CardTitle className="text-green-900">💡 Backup Best Practices</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm text-green-800">
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span><strong>Weekly Full Backups:</strong> Create complete backups every week</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span><strong>Before Major Changes:</strong> Backup before bulk updates or migrations</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span><strong>Store Securely:</strong> Keep backups in multiple secure locations (cloud + local)</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span><strong>Test Restores:</strong> Periodically verify backups can be restored successfully</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span><strong>Naming Convention:</strong> Use descriptive names with dates (e.g., "Weekly-Full-2025-01-15")</span>
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Create Backup Dialog */}
      <Dialog open={showBackupDialog} onOpenChange={setShowBackupDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="w-5 h-5 text-blue-600" />
              Create New Backup
            </DialogTitle>
            <DialogDescription>
              Export database records to a downloadable JSON file
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="backup_name">Backup Name *</Label>
              <Input
                id="backup_name"
                value={backupName}
                onChange={(e) => setBackupName(e.target.value)}
                placeholder="e.g., Weekly Full Backup - Jan 2025"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="backup_type">Backup Type</Label>
              <Select value={backupType} onValueChange={setBackupType}>
                <SelectTrigger id="backup_type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full">
                    <div className="flex items-center gap-2">
                      <Database className="w-4 h-4" />
                      <span>Full Backup (All Data)</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="vendors_only">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4" />
                      <span>Vendors Only</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="orders_only">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4" />
                      <span>Orders Only</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="menu_only">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4" />
                      <span>Menu Items & Categories</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Preview what will be backed up */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <p className="text-sm font-semibold text-blue-900 mb-2">This backup will include:</p>
              <div className="space-y-1 text-xs text-blue-800">
                {backupType === 'full' && (
                  <>
                    <p>✓ {entityCounts.User || 0} Users</p>
                    <p>✓ {entityCounts.Order || 0} Orders</p>
                    <p>✓ {entityCounts.MenuItem || 0} Menu Items</p>
                    <p>✓ {entityCounts.Category || 0} Categories</p>
                    <p>✓ {entityCounts.Table || 0} Tables</p>
                    <p>✓ {entityCounts.Staff || 0} Staff Members</p>
                    <p>✓ {entityCounts.Coupon || 0} Coupons</p>
                    <p>✓ {entityCounts.DeliveryRider || 0} Delivery Riders</p>
                    <p>✓ {entityCounts.PublicVendorProfile || 0} Public Profiles</p>
                  </>
                )}
                {backupType === 'vendors_only' && (
                  <>
                    <p>✓ {entityCounts.User || 0} Users</p>
                    <p>✓ {entityCounts.PublicVendorProfile || 0} Public Profiles</p>
                  </>
                )}
                {backupType === 'orders_only' && (
                  <p>✓ {entityCounts.Order || 0} Orders</p>
                )}
                {backupType === 'menu_only' && (
                  <>
                    <p>✓ {entityCounts.MenuItem || 0} Menu Items</p>
                    <p>✓ {entityCounts.Category || 0} Categories</p>
                    <p>✓ {entityCounts.Coupon || 0} Coupons</p>
                  </>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setShowBackupDialog(false);
                  setBackupName('');
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={createBackup}
                disabled={isCreatingBackup || !backupName}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {isCreatingBackup ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Creating Backup...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 mr-2" />
                    Create & Download Backup
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Restore Dialog */}
      <Dialog open={showRestoreDialog} onOpenChange={setShowRestoreDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="w-5 h-5 text-orange-600" />
              Restore from Backup
            </DialogTitle>
            <DialogDescription>
              Upload a backup file to restore data
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* WARNING */}
            <div className="bg-red-50 border-2 border-red-300 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
                <div>
                  <h3 className="font-bold text-red-900 mb-1">⚠️ Critical Warning</h3>
                  <p className="text-sm text-red-800">
                    Restoring will <strong>create new records</strong> from the backup file.
                    This may create duplicates if data already exists!
                    <br /><br />
                    <strong>Recommended:</strong> Create a fresh backup before restoring.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="restore_file">Select Backup File (JSON)</Label>
              <Input
                id="restore_file"
                type="file"
                accept=".json"
                onChange={(e) => setRestoreFile(e.target.files?.[0])}
                className="cursor-pointer"
              />
              {restoreFile && (
                <div className="bg-blue-50 border border-blue-200 rounded p-3">
                  <p className="text-sm text-blue-900">
                    <strong>Selected:</strong> {restoreFile.name}
                  </p>
                  <p className="text-xs text-blue-700">
                    Size: {(restoreFile.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
              )}
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <p className="text-sm text-yellow-900">
                <strong>Note:</strong> The restore process will:
              </p>
              <ul className="text-xs text-yellow-800 mt-2 space-y-1 ml-4 list-disc">
                <li>Read the backup JSON file</li>
                <li>Create new records for each entity</li>
                <li>Auto-generate new IDs and timestamps</li>
                <li>May create duplicates if data exists</li>
              </ul>
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setShowRestoreDialog(false);
                  setRestoreFile(null);
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={restoreBackup}
                disabled={isRestoring || !restoreFile}
                className="bg-red-600 hover:bg-red-700"
              >
                {isRestoring ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Restoring...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Restore Backup
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}