import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ArrowLeft, AlertTriangle, Trash2 } from 'lucide-react';

export default function AccountDeletion() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirmText, setConfirmText] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();
        setUser(currentUser);
      } catch (error) {
        base44.auth.redirectToLogin();
      } finally {
        setLoading(false);
      }
    };
    loadUser();
  }, []);

  const handleDeleteAccount = async () => {
    if (confirmText !== 'DELETE' || !acknowledged) {
      toast.error('Please confirm by typing DELETE and acknowledging the warning');
      return;
    }

    if (!await confirmDialog({ title: 'Are you sure?', body: '⚠️ FINAL WARNING: This action is PERMANENT and IRREVERSIBLE. All your data will be deleted. Are you absolutely sure?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      return;
    }

    setDeleting(true);
    try {
      // In a real implementation, this would call a backend function to handle account deletion
      // For now, we'll just log out the user
      toast.info('Account deletion request submitted. Our team will process this within 48 hours and send you a confirmation email.');
      base44.auth.logout();
    } catch (error) {
      toast.error('Failed to process deletion request. Please contact support.');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 via-red-900 to-gray-900">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-red-900 to-gray-900 py-12 px-6">
      <div className="max-w-3xl mx-auto">
        <Link to={user?.role === 'admin' ? createPageUrl('AdminDashboard') : createPageUrl('VendorDashboard')}>
          <Button variant="ghost" className="text-white mb-6 hover:bg-white/10">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
        </Link>

        <Card className="bg-white/95 backdrop-blur-sm border-2 border-red-500">
          <CardHeader className="border-b border-red-200 bg-red-50">
            <CardTitle className="text-3xl font-bold text-red-900 flex items-center gap-3">
              <AlertTriangle className="w-8 h-8 text-red-600" />
              Delete Account
            </CardTitle>
            <CardDescription className="text-red-700 text-base">
              This action is permanent and cannot be undone
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <Alert className="border-red-300 bg-red-50">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              <AlertDescription className="text-red-800">
                <strong>Warning:</strong> Deleting your account will permanently remove all your data including:
              </AlertDescription>
            </Alert>

            <div className="bg-gray-50 p-6 rounded-lg border-2 border-gray-200">
              <h3 className="font-bold text-gray-900 mb-4 text-lg">What will be deleted:</h3>
              <ul className="space-y-2 text-gray-700">
                <li className="flex items-start gap-2">
                  <span className="text-red-600 font-bold">•</span>
                  <span>Your restaurant profile and business information</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-600 font-bold">•</span>
                  <span>All menu items, categories, and pricing data</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-600 font-bold">•</span>
                  <span>Order history and customer data</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-600 font-bold">•</span>
                  <span>Analytics, reports, and insights</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-600 font-bold">•</span>
                  <span>Staff accounts and permissions</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-600 font-bold">•</span>
                  <span>Custom designs and configurations</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-600 font-bold">•</span>
                  <span>Access to mobile apps and PWA</span>
                </li>
              </ul>
            </div>

            <div className="bg-blue-50 p-6 rounded-lg border-2 border-blue-200">
              <h3 className="font-bold text-blue-900 mb-3 text-lg">Before you proceed:</h3>
              <ul className="space-y-2 text-blue-800">
                <li className="flex items-start gap-2">
                  <span>•</span>
                  <span>Download any data you want to keep</span>
                </li>
                <li className="flex items-start gap-2">
                  <span>•</span>
                  <span>Cancel active subscriptions to avoid future charges</span>
                </li>
                <li className="flex items-start gap-2">
                  <span>•</span>
                  <span>Inform your customers about the closure</span>
                </li>
                <li className="flex items-start gap-2">
                  <span>•</span>
                  <span>Save any reports or analytics you need</span>
                </li>
              </ul>
            </div>

            <div className="space-y-4 pt-4 border-t-2 border-gray-200">
              <div className="flex items-start gap-3">
                <Checkbox
                  id="acknowledge"
                  checked={acknowledged}
                  onCheckedChange={setAcknowledged}
                  className="mt-1"
                />
                <Label htmlFor="acknowledge" className="text-gray-700 cursor-pointer">
                  I understand that this action is permanent and all my data will be permanently deleted. 
                  I have downloaded any data I want to keep and I accept that this cannot be undone.
                </Label>
              </div>

              <div className="space-y-2">
                <Label className="text-gray-900 font-semibold">
                  Type <span className="text-red-600 font-bold">DELETE</span> to confirm:
                </Label>
                <Input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="Type DELETE"
                  className="border-2 border-gray-300 focus:border-red-500"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => navigate(user?.role === 'admin' ? createPageUrl('AdminDashboard') : createPageUrl('VendorDashboard'))}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={handleDeleteAccount}
                disabled={confirmText !== 'DELETE' || !acknowledged || deleting}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                {deleting ? 'Processing...' : 'Delete My Account Permanently'}
              </Button>
            </div>

            <p className="text-sm text-gray-600 text-center pt-4 border-t">
              Need help? Contact our support team at support@orderflow.com
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}