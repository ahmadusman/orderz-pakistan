import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Smartphone, ArrowLeft, Upload, Download, Share2, Copy,
  CheckCircle, AlertCircle, Sparkles, Image as ImageIcon, X, ExternalLink, Crown
} from 'lucide-react';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { persistVendorData } from '@/lib/vendorPersist';

export default function PWASettings() {
  const [user, setUser] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [showQRCode, setShowQRCode] = useState(false);
  const [config, setConfig] = useState({
    app_name: '',
    app_short_name: '',
    app_description: '',
    app_icon_url: '',
    app_theme_color: '#3B82F6',
    app_background_color: '#FFFFFF',
    pwa_enabled: false,
    start_url: '',
    version: Date.now() // Add version timestamp
  });

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { effectiveUser } = useEffectiveVendor();

  useEffect(() => {
    if (!effectiveUser) return;
    setUser(effectiveUser);

    // CRITICAL: Generate the correct menu URL with vendor parameter
    const menuUrl = `${window.location.origin}${createPageUrl('CustomerMenu')}?vendor=${effectiveUser.id}`;

    if (effectiveUser.pwa_config) {
      setConfig({
        ...effectiveUser.pwa_config,
        app_name: effectiveUser.pwa_config.app_name || effectiveUser.vendor_store_name || 'My Restaurant',
        app_short_name: effectiveUser.pwa_config.app_short_name || (effectiveUser.vendor_store_name || 'Restaurant').substring(0, 12),
        app_description: effectiveUser.pwa_config.app_description || effectiveUser.vendor_description || 'Order delicious food from our menu',
        app_icon_url: effectiveUser.pwa_config.app_icon_url || '',
        app_theme_color: effectiveUser.pwa_config.app_theme_color || effectiveUser.design_config?.primary_color || '#3B82F6',
        app_background_color: effectiveUser.pwa_config.app_background_color || effectiveUser.design_config?.background_color || '#FFFFFF',
        pwa_enabled: !!effectiveUser.pwa_config.pwa_enabled,
        start_url: menuUrl, // Always use the correct URL
        version: effectiveUser.pwa_config.version || Date.now() // Ensure version exists
      });
    } else {
      // Set defaults from store info
      setConfig({
        app_name: effectiveUser.vendor_store_name || 'My Restaurant',
        app_short_name: (effectiveUser.vendor_store_name || 'Restaurant').substring(0, 12),
        app_description: effectiveUser.vendor_description || 'Order delicious food from our menu',
        app_icon_url: effectiveUser.vendor_logo_url || '',
        app_theme_color: effectiveUser.design_config?.primary_color || '#3B82F6',
        app_background_color: effectiveUser.design_config?.background_color || '#FFFFFF',
        pwa_enabled: false,
        start_url: menuUrl,
        version: Date.now()
      });
    }
  }, [effectiveUser]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      // Ensure start_url is always set correctly
      const startUrl = `${window.location.origin}${createPageUrl('CustomerMenu')}?vendor=${user.id}`;

      // IMPORTANT: Update version timestamp to force cache refresh
      const configWithStartUrl = {
        ...data,
        start_url: startUrl,
        scope: `${window.location.origin}/`,
        display: 'standalone',
        version: Date.now() // Update version to force cache clear
      };

      console.log('💾 Saving PWA config with new version:', configWithStartUrl);

      // Save to vendor record (User or PublicVendorProfile depending on viewer)
      await persistVendorData(user, { pwa_config: configWithStartUrl });
      console.log('✅ PWA config saved to vendor record');

      // Ensure PublicVendorProfile exists with complete data
      try {
        const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });

        const publicProfileData = {
          vendor_id: user.id,
          vendor_store_name: user.vendor_store_name || 'My Restaurant',
          vendor_logo_url: user.vendor_logo_url || '',
          vendor_header_bg_image: user.vendor_header_bg_image || '',
          vendor_description: user.vendor_description || '',
          vendor_currency: user.vendor_currency || 'PKR',
          vendor_whatsapp: user.vendor_whatsapp || '',
          vendor_phone: user.vendor_phone || '',
          vendor_email: user.vendor_email || '',
          vendor_location: user.vendor_location || { lat: 0, lng: 0, address: '' },
          vendor_delivery_config: user.vendor_delivery_config || { type: 'none', fixed_amount: 0 },
          vendor_delivery_radius: user.vendor_delivery_radius || 5,
          vendor_operating_hours: user.vendor_operating_hours || {},
          vendor_tax: user.vendor_tax || { name: '', percentage: 0 },
          vendor_packaging_fee: user.vendor_packaging_fee || 0,
          vendor_other_fees: user.vendor_other_fees || [],
          vendor_banners: user.vendor_banners || [],
          vendor_payment_methods: user.vendor_payment_methods || {},
          design_config: user.design_config || {},
          pwa_config: configWithStartUrl
        };

        if (profiles.length > 0) {
          // Update existing profile
          await base44.entities.PublicVendorProfile.update(profiles[0].id, publicProfileData);
          console.log('✅ Updated existing PublicVendorProfile with ID:', profiles[0].id);
        } else {
          // Create new profile
          const newProfile = await base44.entities.PublicVendorProfile.create(publicProfileData);
          console.log('✅ Created new PublicVendorProfile with ID:', newProfile.id);
        }

        console.log('✅ PublicVendorProfile synced successfully');
      } catch (error) {
        console.error('❌ Failed to sync PWA config to PublicVendorProfile:', error);
        console.error('Error details:', error.message);
        throw new Error(`Failed to create/update public profile: ${error.message}`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast.success('PWA settings saved successfully!\n\n🔄 Cache Cleared: Customers will see updates immediately on next app launch!\n\nNote: Users may need to close and reopen the app to see changes.');
    },
    onError: (error) => {
      console.error('❌ Save failed:', error);
      toast.error(`Failed to save PWA settings: ${error.message}\n\nPlease ensure your store settings are complete and try again.`);
    }
  });

  const forceCacheClearMutation = useMutation({
    mutationFn: async () => {
      // Ensure user object and pwa_config exist before attempting to update
      if (!user) throw new Error('User not loaded.');

      const currentConfig = user.pwa_config || config; // Use current UI state if user.pwa_config isn't fully loaded yet

      const updatedConfig = {
        ...currentConfig,
        version: Date.now() // Force new version
      };

      // Update vendor record
      await persistVendorData(user, { pwa_config: updatedConfig });
      console.log('✅ Vendor record PWA config updated for cache clear.');

      // Also update PublicVendorProfile
      try {
        const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
        if (profiles.length > 0) {
          await base44.entities.PublicVendorProfile.update(profiles[0].id, {
            pwa_config: updatedConfig
          });
          console.log('✅ PublicVendorProfile updated for cache clear.');
        } else {
          console.warn('⚠️ No PublicVendorProfile found to update during cache clear. This might indicate an incomplete setup.');
          // Optionally create a profile if it doesn't exist, though typically it should by now.
        }
      } catch (error) {
        console.error('❌ Failed to update PublicVendorProfile during cache clear:', error);
        // Don't rethrow, as the user update was successful, but log for debug
      }

      return updatedConfig;
    },
    onSuccess: (updatedConfig) => {
      setConfig(updatedConfig); // Update local state to reflect new version
      queryClient.invalidateQueries();
      toast.success('Cache cleared successfully!\n\n🔄 All customers will get fresh content on next app launch.\n\nCustomers should:\n1. Close the app completely\n2. Reopen the app\n3. Fresh content will load automatically');
    },
    onError: (error) => {
      console.error('❌ Force cache clear failed:', error);
      toast.error('Failed to clear cache: ' + error.message);
    }
  });

  const handleIconUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setConfig({ ...config, app_icon_url: file_url });
    } catch (error) {
      toast.error('Failed to upload icon');
    }
    setUploading(false);
  };

  const handleSave = () => {
    if (!config.app_name) {
      toast.error('Please enter an app name');
      return;
    }
    if (!config.app_icon_url) {
      toast.info('Please upload an app icon');
      return;
    }
    saveMutation.mutate(config);
  };

  const getAppUrl = () => {
    // CRITICAL: This is the URL customers scan - must include vendor parameter
    return `${window.location.origin}${createPageUrl('CustomerMenu')}?vendor=${user?.id}`;
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard!');
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  // Check subscription - STANDARD AND ABOVE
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
            <CardTitle className="text-2xl">PWA Mobile App - Standard Feature</CardTitle>
            <CardDescription>
              Upgrade to the Standard or All-in-One package to create an installable mobile app for your customers
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-gray-600">With the Standard package and above, you get:</p>
              <ul className="list-disc list-inside space-y-2 text-gray-700">
                <li>📱 Installable Progressive Web App (PWA)</li>
                <li>🏠 Custom app icon and name</li>
                <li>🎨 Branded app theme colors</li>
                <li>🔄 Force cache refresh for updates</li>
                <li>📲 QR code for easy installation</li>
                <li>🚀 Works offline for customers</li>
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

  const appUrl = getAppUrl();

  // Determine badge based on subscription
  const packageBadge = user.subscription_package === 'all_in_one' ? 'ALL-IN-ONE' : 'STANDARD';
  const badgeColor = user.subscription_package === 'all_in_one' ? 'bg-purple-500' : 'bg-blue-500';


  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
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
              <Smartphone className="w-8 h-8 text-purple-600" />
              PWA Mobile App
              <Badge className={badgeColor}>{packageBadge}</Badge>
            </h1>
            <p className="text-gray-600">Create an installable mobile app for your customers</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => forceCacheClearMutation.mutate()}
            disabled={forceCacheClearMutation.isPending}
            variant="outline"
            className="border-orange-500 text-orange-600 hover:bg-orange-50"
          >
            {forceCacheClearMutation.isPending ? 'Clearing...' : '🔄 Force Cache Clear'}
          </Button>
          <Button onClick={handleSave} disabled={saveMutation.isPending || uploading}>
            {saveMutation.isPending ? 'Saving...' : 'Save Settings'}
          </Button>
        </div>
      </div>

      {/* Info Banner */}
      <Card className="border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-pink-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-purple-900">
            <Sparkles className="w-6 h-6" />
            What is a PWA App?
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-purple-800 mb-4">
            A Progressive Web App (PWA) allows your customers to install your menu as a mobile app on their phones -
            just like a native app, but without the App Store or Google Play!
          </p>

          {/* Cache Clear Info */}
          <div className="bg-orange-100 border-2 border-orange-300 rounded-lg p-4 mb-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-orange-700 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-orange-900 mb-1">🔄 Automatic Cache Updates</p>
                <p className="text-sm text-orange-800 mb-2">
                  Every time you save changes, the app version updates automatically. This forces customers' apps to refresh and show your latest updates!
                </p>
                <div className="bg-white rounded p-3 mt-2">
                  <p className="text-xs font-semibold text-orange-900 mb-1">When to use "Force Cache Clear":</p>
                  <ul className="text-xs text-orange-800 space-y-1">
                    <li>• Changed menu items, prices, or images</li>
                    <li>• Updated store information or branding</li>
                    <li>• Modified design or colors</li>
                    <li>• Customers report seeing old content</li>
                  </ul>
                  <p className="text-xs text-orange-700 mt-2 italic">
                    💡 Customers will see changes when they close and reopen the app
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Important Note about Start URL */}
          <div className="bg-blue-100 border-2 border-blue-300 rounded-lg p-4 mb-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-blue-700 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-blue-900 mb-1">Important: Direct Menu Access</p>
                <p className="text-sm text-blue-800">
                  When customers install your app, it will open directly to your menu page with your store information pre-loaded.
                  This ensures a seamless experience every time they launch the app!
                </p>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-white rounded-lg p-4">
              <CheckCircle className="w-8 h-8 text-green-600 mb-2" />
              <h3 className="font-semibold mb-1">Install on Home Screen</h3>
              <p className="text-sm text-gray-600">Customers can add your app to their phone's home screen</p>
            </div>
            <div className="bg-white rounded-lg p-4">
              <CheckCircle className="w-8 h-8 text-green-600 mb-2" />
              <h3 className="font-semibold mb-1">Auto-Updates</h3>
              <p className="text-sm text-gray-600">Changes sync automatically when you save settings</p>
            </div>
            <div className="bg-white rounded-lg p-4">
              <CheckCircle className="w-8 h-8 text-green-600 mb-2" />
              <h3 className="font-semibold mb-1">Push Notifications</h3>
              <p className="text-sm text-gray-600">Send updates and promotions (coming soon)</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Version Info Display */}
      {config.version && (
        <Card className="border-2 border-green-200 bg-green-50">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle className="w-6 h-6 text-green-600" />
                <div>
                  <p className="font-semibold text-green-900">App Version</p>
                  <p className="text-sm text-green-700">
                    Last updated: {new Date(config.version).toLocaleString()}
                  </p>
                </div>
              </div>
              <Badge className="bg-green-600">v{config.version}</Badge>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Settings Panel */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>App Configuration</CardTitle>
              <CardDescription>Customize how your app appears when installed</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Enable Toggle */}
              <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg border-2 border-blue-200">
                <div>
                  <Label htmlFor="pwa_enabled" className="text-base font-semibold">Enable PWA</Label>
                  <p className="text-sm text-gray-600">Make your menu installable as an app</p>
                </div>
                <Switch
                  id="pwa_enabled"
                  checked={config.pwa_enabled}
                  onCheckedChange={(checked) => setConfig({...config, pwa_enabled: checked})}
                />
              </div>

              {/* Start URL Display */}
              {config.start_url && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <Label className="text-sm font-semibold text-green-900 mb-2 block">App Start URL</Label>
                  <p className="text-xs text-green-800 mb-2">
                    This is the URL that opens when customers launch your installed app:
                  </p>
                  <code className="text-xs bg-white px-3 py-2 rounded border border-green-300 block overflow-x-auto">
                    {config.start_url}
                  </code>
                  <p className="text-xs text-green-700 mt-2">
                    ✓ Includes your vendor ID for direct menu access
                  </p>
                </div>
              )}

              {/* App Name */}
              <div className="space-y-2">
                <Label htmlFor="app_name">
                  App Name *
                  <span className="text-xs text-gray-500 ml-2">(Full name shown in app stores)</span>
                </Label>
                <Input
                  id="app_name"
                  value={config.app_name}
                  onChange={(e) => setConfig({...config, app_name: e.target.value})}
                  placeholder="My Restaurant"
                  maxLength={30}
                />
                <p className="text-xs text-gray-500">{config.app_name.length}/30 characters</p>
              </div>

              {/* Short Name */}
              <div className="space-y-2">
                <Label htmlFor="app_short_name">
                  Short Name *
                  <span className="text-xs text-gray-500 ml-2">(Shown on home screen)</span>
                </Label>
                <Input
                  id="app_short_name"
                  value={config.app_short_name}
                  onChange={(e) => setConfig({...config, app_short_name: e.target.value.substring(0, 12)})}
                  placeholder="Restaurant"
                  maxLength={12}
                />
                <p className="text-xs text-gray-500">{config.app_short_name.length}/12 characters</p>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <Label htmlFor="app_description">App Description</Label>
                <Textarea
                  id="app_description"
                  value={config.app_description}
                  onChange={(e) => setConfig({...config, app_description: e.target.value})}
                  placeholder="Order delicious food from our menu"
                  rows={3}
                  maxLength={150}
                />
                <p className="text-xs text-gray-500">{config.app_description.length}/150 characters</p>
              </div>

              {/* App Icon */}
              <div className="space-y-2">
                <Label>
                  App Icon *
                  <span className="text-xs text-gray-500 ml-2">(Recommended: 512x512px square)</span>
                </Label>
                <p className="text-sm text-gray-600 mb-3">
                  This icon will appear on users' home screens when they install your app
                </p>

                {config.app_icon_url ? (
                  <div className="relative inline-block">
                    <img
                      src={config.app_icon_url}
                      alt="App Icon"
                      className="w-32 h-32 object-cover rounded-xl border-4 border-gray-200 shadow-lg"
                    />
                    <Button
                      size="sm"
                      variant="destructive"
                      className="absolute -top-2 -right-2 rounded-full w-8 h-8 p-0"
                      onClick={() => setConfig({ ...config, app_icon_url: '' })}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
                    <ImageIcon className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={handleIconUpload}
                      disabled={uploading}
                      className="max-w-xs mx-auto cursor-pointer"
                    />
                    {uploading && <p className="text-sm text-gray-500 mt-2">Uploading...</p>}
                  </div>
                )}
              </div>

              {/* Colors */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="app_theme_color">Theme Color</Label>
                  <div className="flex gap-2">
                    <Input
                      id="app_theme_color"
                      type="color"
                      value={config.app_theme_color}
                      onChange={(e) => setConfig({...config, app_theme_color: e.target.value})}
                      className="w-16 h-10"
                    />
                    <Input
                      value={config.app_theme_color}
                      onChange={(e) => setConfig({...config, app_theme_color: e.target.value})}
                      placeholder="#3B82F6"
                      className="flex-1"
                    />
                  </div>
                  <p className="text-xs text-gray-500">Toolbar and status bar color</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="app_background_color">Background Color</Label>
                  <div className="flex gap-2">
                    <Input
                      id="app_background_color"
                      type="color"
                      value={config.app_background_color}
                      onChange={(e) => setConfig({...config, app_background_color: e.target.value})}
                      className="w-16 h-10"
                    />
                    <Input
                      value={config.app_background_color}
                      onChange={(e) => setConfig({...config, app_background_color: e.target.value})}
                      placeholder="#FFFFFF"
                      className="flex-1"
                    />
                  </div>
                  <p className="text-xs text-gray-500">App background color</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Preview & Share Panel */}
        <div className="space-y-6">
          {/* App Preview */}
          <Card>
            <CardHeader>
              <CardTitle>App Preview</CardTitle>
              <CardDescription>How your app will look when installed</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="bg-gray-100 rounded-2xl p-8 flex flex-col items-center">
                {/* Phone Mock */}
                <div className="bg-white rounded-3xl p-4 shadow-2xl w-64">
                  <div className="bg-gray-800 rounded-2xl p-3 relative" style={{ backgroundColor: config.app_theme_color }}>
                    {/* Status Bar */}
                    <div className="flex justify-between items-center text-white text-xs mb-4">
                      <span>9:41</span>
                      <div className="flex gap-1">
                        <div className="w-4 h-4 bg-white/30 rounded-full"></div>
                        <div className="w-4 h-4 bg-white/30 rounded-full"></div>
                        <div className="w-4 h-4 bg-white/30 rounded-full"></div>
                      </div>
                    </div>

                    {/* App Content */}
                    <div className="bg-white rounded-xl overflow-hidden" style={{ backgroundColor: config.app_background_color }}>
                      <div className="p-4 text-center">
                        {config.app_icon_url && (
                          <img
                            src={config.app_icon_url}
                            alt="App Icon"
                            className="w-16 h-16 mx-auto mb-2 rounded-xl"
                          />
                        )}
                        <h3 className="font-bold text-sm">{config.app_name || 'Your App Name'}</h3>
                        <p className="text-xs text-gray-600 mt-1">{config.app_description || 'App description'}</p>
                      </div>
                      <div className="h-24 bg-gray-100"></div>
                    </div>
                  </div>
                </div>

                {/* Home Screen Mock */}
                <div className="mt-6 text-center">
                  <p className="text-sm font-semibold mb-2">On Home Screen:</p>
                  <div className="inline-block bg-white rounded-2xl p-3 shadow-md">
                    {config.app_icon_url ? (
                      <img
                        src={config.app_icon_url}
                        alt="Icon"
                        className="w-16 h-16 rounded-xl mb-1"
                      />
                    ) : (
                      <div className="w-16 h-16 bg-gray-200 rounded-xl mb-1 flex items-center justify-center">
                        <ImageIcon className="w-8 h-8 text-gray-400" />
                      </div>
                    )}
                    <p className="text-xs font-medium truncate w-16">
                      {config.app_short_name || 'App'}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Share & Install */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Share2 className="w-5 h-5" />
                Share & Install Instructions
              </CardTitle>
              <CardDescription>Guide your customers to install the app</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!config.pwa_enabled && (
                <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 text-orange-900">
                    <AlertCircle className="w-5 h-5" />
                    <p className="font-semibold">PWA Not Enabled</p>
                  </div>
                  <p className="text-sm text-orange-800 mt-2">
                    Enable PWA above to make your menu installable as an app
                  </p>
                </div>
              )}

              {config.pwa_enabled && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 text-green-900 mb-2">
                    <CheckCircle className="w-5 h-5" />
                    <p className="font-semibold">PWA Enabled!</p>
                  </div>
                  <p className="text-sm text-green-800">
                    Your app is ready to be installed by customers
                  </p>
                </div>
              )}

              {/* App URL */}
              <div className="space-y-2">
                <Label>App URL</Label>
                <div className="flex gap-2">
                  <Input value={appUrl} readOnly className="font-mono text-sm" />
                  <Button onClick={() => copyToClipboard(appUrl)} variant="outline" size="sm">
                    <Copy className="w-4 h-4" />
                  </Button>
                  <Button onClick={() => window.open(appUrl, '_blank')} variant="outline" size="sm">
                    <ExternalLink className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* QR Code Section */}
              <div className="border-t pt-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="font-semibold">QR Code for App Link</h4>
                    <p className="text-sm text-gray-600">Generate a scannable QR code for easy app installation</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowQRCode(!showQRCode)}
                  >
                    <Download className="w-4 h-4 mr-2" />
                    {showQRCode ? 'Hide' : 'Show'} QR Code
                  </Button>
                </div>

                {showQRCode && (
                  <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg border-2 border-purple-200 p-6">
                    <div className="flex flex-col items-center">
                      <div className="inline-block p-4 bg-white border-4 border-purple-300 rounded-xl shadow-lg">
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(appUrl)}`}
                          alt="PWA App QR Code"
                          className="w-56 h-56"
                        />
                      </div>

                      <div className="mt-4 text-center">
                        <p className="font-semibold text-purple-900 mb-1">Scan to Install App</p>
                        <p className="text-sm text-purple-700">
                          {config.app_name || 'Your App'}
                        </p>
                      </div>

                      <div className="flex gap-3 mt-6 w-full">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 border-purple-300 text-purple-700 hover:bg-purple-50"
                          onClick={() => {
                            const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=1000x1000&data=${encodeURIComponent(appUrl)}`;
                            window.open(qrUrl, '_blank');
                          }}
                        >
                          <Download className="w-4 h-4 mr-2" />
                          Download HD
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 border-purple-300 text-purple-700 hover:bg-purple-50"
                          onClick={() => {
                            const printWindow = window.open('', '_blank');
                            printWindow.document.write(`
                              <html>
                                <head>
                                  <title>QR Code - ${config.app_name || 'PWA App'}</title>
                                  <style>
                                    body {
                                      display: flex;
                                      flex-direction: column;
                                      justify-content: center;
                                      align-items: center;
                                      height: 100vh;
                                      margin: 0;
                                      font-family: Arial, sans-serif;
                                    }
                                    h1 {
                                      margin-bottom: 10px;
                                      color: #7C3AED;
                                    }
                                    img {
                                      border: 6px solid #7C3AED;
                                      padding: 20px;
                                      background: white;
                                      border-radius: 16px;
                                    }
                                    p {
                                      margin-top: 20px;
                                      font-size: 18px;
                                      color: #666;
                                      text-align: center;
                                    }
                                    .subtitle {
                                      font-size: 24px;
                                      color: #7C3AED;
                                      font-weight: bold;
                                      margin-top: 10px;
                                    }
                                  </style>
                                </head>
                                <body>
                                  <h1>Install Our Mobile App</h1>
                                  <p class="subtitle">${config.app_name || 'Your App'}</p>
                                  <img src="https://api.qrserver.com/v1/create-qr-code/?size=800x800&data=${encodeURIComponent(appUrl)}" />
                                  <p>Scan this QR code with your phone camera<br/>to install our mobile app</p>
                                </body>
                              </html>
                            `);
                            printWindow.document.close();
                            setTimeout(() => printWindow.print(), 500);
                          }}
                        >
                          <Download className="w-4 h-4 mr-2" />
                          Print QR Code
                        </Button>
                      </div>

                      <div className="mt-6 bg-white rounded-lg p-4 w-full border border-purple-200">
                        <p className="text-sm text-purple-900 font-semibold mb-2">📱 How to use this QR code:</p>
                        <ul className="text-sm text-purple-800 space-y-1">
                          <li>✓ Print and display at your store entrance</li>
                          <li>✓ Add to table tents and menus</li>
                          <li>✓ Include in social media posts</li>
                          <li>✓ Add to receipts and packaging</li>
                          <li>✓ Share in email marketing</li>
                          <li>✓ Print QR codes on flyers and business cards</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Installation Instructions */}
              <div className="border-t pt-4">
                <h4 className="font-semibold mb-3">How Customers Install:</h4>

                <div className="space-y-4">
                  {/* iOS */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-8 h-8 bg-gray-800 rounded-lg flex items-center justify-center text-white text-xs font-bold">
                        iOS
                      </div>
                      <span className="font-semibold">iPhone/iPad</span>
                    </div>
                    <ol className="text-sm text-gray-600 space-y-1 ml-10 list-decimal">
                      <li>Open the app URL in Safari</li>
                      <li>Tap the Share button (square with arrow)</li>
                      <li>Scroll down and tap "Add to Home Screen"</li>
                      <li>Tap "Add" in the top right</li>
                    </ol>
                  </div>

                  {/* Android */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-8 h-8 bg-green-600 rounded-lg flex items-center justify-center text-white text-xs font-bold">
                        AND
                      </div>
                      <span className="font-semibold">Android</span>
                    </div>
                    <ol className="text-sm text-gray-600 space-y-1 ml-10 list-decimal">
                      <li>Open the app URL in Chrome</li>
                      <li>Tap the menu (three dots)</li>
                      <li>Tap "Add to Home screen" or "Install app"</li>
                      <li>Tap "Install" or "Add"</li>
                    </ol>
                  </div>
                </div>
              </div>

              {/* Marketing Tips */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-900">
                  <strong>💡 Marketing Tips:</strong>
                </p>
                <ul className="text-sm text-blue-800 mt-2 space-y-1">
                  <li>✅ Add "Install Our App" banners to your menu</li>
                  <li>✅ Share installation instructions on social media</li>
                  <li>✅ Offer a discount for first orders via the app</li>
                  <li>✅ Add QR codes linking to your app on table tents</li>
                  <li>✅ Include app install link in order confirmations</li>
                  <li>✅ Print QR codes on flyers and business cards</li>
                </ul>
              </div>

              {/* Test Button */}
              <Button
                className="w-full"
                variant="outline"
                onClick={() => window.open(appUrl, '_blank')}
              >
                <ExternalLink className="w-4 h-4 mr-2" />
                Test App Installation
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}