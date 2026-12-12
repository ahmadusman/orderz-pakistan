import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, Loader2 } from 'lucide-react';

/**
 * Menu page that routes by slug
 * URL format: /Menu?s=pizzapalace OR /Menu?s=pizzapalace&table=123
 * 
 * This page looks up the vendor by slug and redirects to CustomerMenu with the vendor ID
 */
export default function Menu() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const resolveSlugOrDomain = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const slug = urlParams.get('s');
      const tableId = urlParams.get('table');
      // The per-table QR secret. Forwarded untouched: dropping it leaves the
      // guest with a table link that can only browse, never order.
      const tableToken = urlParams.get('t');
      const lat = urlParams.get('lat');
      const lng = urlParams.get('lng');

      // Check for custom domain mapping first
      const currentDomain = window.location.hostname;
      
      try {
        // Try to find a domain mapping for the current hostname
        const domainMappings = await base44.entities.DomainMapping.filter({ 
          domain: currentDomain,
          is_active: true 
        });

        if (domainMappings.length > 0) {
          // Custom domain found - redirect to vendor's menu
          const mapping = domainMappings[0];
          let redirectUrl = `${createPageUrl('CustomerMenu')}?vendor=${mapping.vendor_id}`;
          
          if (tableId) redirectUrl += `&table=${tableId}`;
          if (tableId && tableToken) redirectUrl += `&t=${encodeURIComponent(tableToken)}`;
          if (lat && lng) redirectUrl += `&lat=${lat}&lng=${lng}`;

          window.location.href = redirectUrl;
          return;
        }
      } catch (err) {
        console.log('No custom domain mapping found, checking slug...');
      }

      // If no custom domain, require slug parameter
      if (!slug) {
        setError('No store specified. Please use a valid menu link.');
        setLoading(false);
        return;
      }

      try {
        // Look up vendor by slug
        const profiles = await base44.entities.PublicVendorProfile.filter({ 
          vendor_slug: slug.toLowerCase() 
        });

        if (profiles.length === 0) {
          setError(`Store "${slug}" not found. Please check the URL and try again.`);
          setLoading(false);
          return;
        }

        const profile = profiles[0];
        
        // Build redirect URL with vendor ID
        let redirectUrl = `${createPageUrl('CustomerMenu')}?vendor=${profile.vendor_id}`;
        
        if (tableId) {
          redirectUrl += `&table=${tableId}`;
          if (tableToken) redirectUrl += `&t=${encodeURIComponent(tableToken)}`;
        }
        if (lat && lng) {
          redirectUrl += `&lat=${lat}&lng=${lng}`;
        }

        // Redirect to CustomerMenu
        window.location.href = redirectUrl;
        
      } catch (err) {
        console.error('Error resolving slug:', err);
        setError('Failed to load store. Please try again.');
        setLoading(false);
      }
    };

    resolveSlugOrDomain();
  }, [navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 to-purple-50 p-4">
        <Loader2 className="w-12 h-12 text-blue-600 animate-spin mb-4" />
        <p className="text-lg text-gray-700 font-medium">Loading menu...</p>
        <p className="text-sm text-gray-500 mt-2">Please wait</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="max-w-md mx-auto text-center">
          <CardHeader>
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <CardTitle>Store Not Found</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => window.location.href = createPageUrl('Home')}>
              Go to Homepage
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return null;
}