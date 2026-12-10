import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { base44 } from '@/api/base44Client';
import { CheckCircle, FolderOpen, HardDrive, RefreshCw, Upload } from 'lucide-react';
import { toast } from 'sonner';

export default function GoogleDriveSettings({ user, onUpdate }) {
  const [testing, setTesting] = useState(false);
  const [toggling, setToggling] = useState(false);

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      // Test upload a small file
      const testFile = btoa('Test file from OrderFlow');
      const response = await base44.functions.invoke('googleDriveUpload', {
        file: testFile,
        folder_type: 'public',
        file_name: `test_${Date.now()}.txt`
      });

      if (response.data.success) {
        toast.success('✅ Google Drive connection successful!');
      } else {
        toast.error('❌ Failed to connect to Google Drive');
      }
    } catch (error) {
      toast.error('❌ Connection test failed: ' + error.message);
    }
    setTesting(false);
  };

  const handleToggleDrive = async (enabled) => {
    setToggling(true);
    try {
      await base44.auth.updateMe({ gdrive_enabled: enabled });
      toast.success(enabled ? '✅ Google Drive enabled!' : '⚠️ Google Drive disabled');
      if (onUpdate) {
        const updatedUser = await base44.auth.me();
        onUpdate(updatedUser);
      }
    } catch (error) {
      toast.error('❌ Failed to update settings');
    }
    setToggling(false);
  };

  const isConnected = user.gdrive_public_folder_id || user.gdrive_backup_folder_id;

  return (
    <Card className="border-2 border-blue-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HardDrive className="w-6 h-6 text-blue-600" />
          Google Drive Integration
          {isConnected && (
            <Badge className="bg-green-500">
              <CheckCircle className="w-3 h-3 mr-1" />
              Connected
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Automatically save all images and backups to Google Drive
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Enable/Disable Toggle */}
        <div className="flex items-center justify-between p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-center gap-3">
            <HardDrive className="w-5 h-5 text-blue-600" />
            <div>
              <Label className="font-semibold text-blue-900">Enable Google Drive Storage</Label>
              <p className="text-xs text-blue-700">Save all images and backups to Google Drive</p>
            </div>
          </div>
          <Switch
            checked={user.gdrive_enabled || false}
            onCheckedChange={handleToggleDrive}
            disabled={toggling}
          />
        </div>

        {/* Connection Status */}
        <div className="grid md:grid-cols-2 gap-4">
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-center gap-3 mb-2">
              <FolderOpen className="w-5 h-5 text-green-600" />
              <h4 className="font-semibold text-green-900">Public Images Folder</h4>
            </div>
            <p className="text-sm text-green-700">
              {user.gdrive_public_folder_id ? (
                <>
                  <CheckCircle className="w-4 h-4 inline mr-1" />
                  Connected
                </>
              ) : (
                'Will be created on first upload'
              )}
            </p>
            {user.gdrive_public_folder_id && (
              <p className="text-xs text-green-600 mt-1 font-mono">
                ID: {user.gdrive_public_folder_id.slice(0, 20)}...
              </p>
            )}
          </div>

          <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
            <div className="flex items-center gap-3 mb-2">
              <FolderOpen className="w-5 h-5 text-purple-600" />
              <h4 className="font-semibold text-purple-900">Backup Folder (Private)</h4>
            </div>
            <p className="text-sm text-purple-700">
              {user.gdrive_backup_folder_id ? (
                <>
                  <CheckCircle className="w-4 h-4 inline mr-1" />
                  Connected
                </>
              ) : (
                'Will be created on first backup'
              )}
            </p>
            {user.gdrive_backup_folder_id && (
              <p className="text-xs text-purple-600 mt-1 font-mono">
                ID: {user.gdrive_backup_folder_id.slice(0, 20)}...
              </p>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <Button
            onClick={handleTestConnection}
            disabled={testing}
            variant="outline"
            className="flex items-center gap-2"
          >
            {testing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Testing...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                Test Connection
              </>
            )}
          </Button>

          {isConnected && (
            <Button
              variant="outline"
              onClick={() => {
                if (user.gdrive_public_folder_id) {
                  window.open(`https://drive.google.com/drive/folders/${user.gdrive_public_folder_id}`, '_blank');
                }
              }}
              disabled={!user.gdrive_public_folder_id}
            >
              Open Public Folder
            </Button>
          )}

          {isConnected && (
            <Button
              variant="outline"
              onClick={() => {
                if (user.gdrive_backup_folder_id) {
                  window.open(`https://drive.google.com/drive/folders/${user.gdrive_backup_folder_id}`, '_blank');
                }
              }}
              disabled={!user.gdrive_backup_folder_id}
            >
              Open Backup Folder
            </Button>
          )}
        </div>

        {/* Info */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 className="font-semibold text-blue-900 mb-2">How it works:</h4>
          <ul className="text-sm text-blue-800 space-y-1">
            <li>• All uploaded images (logos, menu items, banners) are saved to Google Drive public folder</li>
            <li>• All backups are saved to a private Google Drive backup folder</li>
            <li>• Files are automatically organized and accessible from your Google Drive</li>
            <li>• Public images are shareable, backup folder remains private</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}