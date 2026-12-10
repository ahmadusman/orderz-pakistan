import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Sparkles, Loader2, CheckCircle, AlertCircle, Link2 } from 'lucide-react';

/**
 * Reusable platform import card for onboarding.
 * Currently supports GloriaFood. Designed to be extended with other platforms.
 *
 * Props:
 *   onImported: (data) => void  — called with { storeData, locationData, deliveryData } overrides
 */
export default function PlatformImportCard({ onImported }) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [importedSummary, setImportedSummary] = useState(null);

  const handleImport = async () => {
    if (!url.trim()) {
      setError('Please enter your GloriaFood menu URL');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess(false);
    setImportedSummary(null);

    try {
      const res = await base44.functions.invoke('importFromGloriaFood', { restaurantUrl: url.trim() });
      // invoke() wraps the reply; the function nests its payload again under
      // `data`. Mirror the working pattern in GloriaFoodImportDialog.
      if (res.data?.error) throw new Error(res.data.error);
      const data = res.data?.data;

      if (!data?.restaurant) {
        throw new Error('No restaurant data found at this URL');
      }

      const r = data.restaurant;
      const summary = [];

      // Build store data overrides
      const storeOverrides = {};
      if (r.name) { storeOverrides.vendor_store_name = r.name; summary.push('Store name'); }
      if (r.description) { storeOverrides.vendor_description = r.description; summary.push('Description'); }
      if (r.phone) { storeOverrides.vendor_phone = r.phone; summary.push('Phone'); }
      if (r.whatsapp) { storeOverrides.vendor_whatsapp = r.whatsapp; }
      if (r.email) { storeOverrides.vendor_email = r.email; summary.push('Email'); }
      if (r.currency) { storeOverrides.vendor_currency = r.currency; summary.push('Currency'); }

      // Build delivery overrides (order types)
      const deliveryOverrides = {};
      if (r.order_types?.length) { deliveryOverrides.vendor_order_types = r.order_types; }

      // Build location overrides — try geocoding the address
      const locationOverrides = {};
      if (r.address) {
        summary.push('Address');
        try {
          const geoRes = await base44.functions.invoke('geocodeAddress', { address: r.address });
          const geo = geoRes.data || geoRes;
          if (geo.success && geo.lat) {
            locationOverrides.vendor_location = {
              lat: geo.lat,
              lng: geo.lng,
              address: geo.formatted_address || r.address,
            };
            summary.push('Map location (lat/long)');
          } else {
            // Geocoding failed — still set the address, user will pin on map
            locationOverrides.vendor_location = {
              lat: null,
              lng: null,
              address: r.address,
            };
          }
        } catch {
          // Geocoding failed — still set the address
          locationOverrides.vendor_location = {
            lat: null,
            lng: null,
            address: r.address,
          };
        }
      }

      // If whatsapp wasn't in the import but phone was, use phone for whatsapp
      if (!r.whatsapp && r.phone) {
        storeOverrides.vendor_whatsapp = r.phone;
      }

      onImported({
        storeData: storeOverrides,
        locationData: locationOverrides,
        deliveryData: deliveryOverrides,
      });

      setImportedSummary(summary);
      setSuccess(true);
    } catch (err) {
      const msg = err?.message || 'Could not import from this URL. Please check the link and try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-blue-50 to-purple-50 border-2 border-blue-200 rounded-xl p-5 mb-6">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-10 h-10 bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 className="font-semibold text-blue-900">Migrating from GloriaFood?</h3>
          <p className="text-sm text-blue-700">
            Paste your GloriaFood menu link and we'll auto-fill your restaurant details — name, phone, address, and location on the map.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://yourrestaurant.gloriafood.com or your website /menu link"
            className="pl-10"
            disabled={loading || success}
            onKeyDown={(e) => e.key === 'Enter' && handleImport()}
          />
        </div>
        <Button
          onClick={handleImport}
          disabled={loading || success || !url.trim()}
          className="bg-gradient-to-r from-blue-600 to-purple-600"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Importing...
            </>
          ) : success ? (
            <>
              <CheckCircle className="w-4 h-4 mr-2" />
              Imported
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 mr-2" />
              Auto-Fill My Details
            </>
          )}
        </Button>
      </div>

      {error && (
        <Alert className="mt-3 border-red-200 bg-red-50">
          <AlertCircle className="w-4 h-4 text-red-600" />
          <AlertDescription className="text-sm text-red-800">{error}</AlertDescription>
        </Alert>
      )}

      {success && importedSummary?.length > 0 && (
        <Alert className="mt-3 border-green-200 bg-green-50">
          <CheckCircle className="w-4 h-4 text-green-600" />
          <AlertDescription className="text-sm text-green-800">
            <strong>Auto-filled:</strong> {importedSummary.join(', ')}. Review the fields below and adjust as needed.
            {importedSummary.includes('Address') && !importedSummary.includes('Map location (lat/long)') && (
              <span className="block mt-1">⚠️ We couldn't pin your exact location — please click the map in the Location step to set it.</span>
            )}
          </AlertDescription>
        </Alert>
      )}

      <p className="text-xs text-gray-500 mt-2">
        💡 This is optional — you can always fill in the details manually below.
      </p>
    </div>
  );
}