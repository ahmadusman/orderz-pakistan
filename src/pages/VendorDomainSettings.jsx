import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Globe, CheckCircle, AlertCircle, Clock, Copy, ExternalLink,
  Shield, RefreshCw, Trash2, ArrowLeft
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import SubdomainSettings from '@/components/dashboard/SubdomainSettings';

export default function VendorDomainSettings() {
  const { effectiveUser: user, isLoading: resolvingVendor } = useEffectiveVendor();
  const [customDomain, setCustomDomain] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: domainMappings = [], isLoading } = useQuery({
    queryKey: ['domain-mappings', user?.id],
    queryFn: () => base44.entities.DomainMapping.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
  });

  const createDomainMutation = useMutation({
    mutationFn: (domainData) => base44.entities.DomainMapping.create(domainData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['domain-mappings'] });
      setCustomDomain('');
      setIsAdding(false);
      toast.success('Domain added! Please configure your DNS records now.');
    },
    onError: (error) => {
      toast.error('Failed to add domain: ' + error.message);
    },
  });

  const deleteDomainMutation = useMutation({
    mutationFn: (id) => base44.entities.DomainMapping.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['domain-mappings'] });
      toast.success('Domain removed successfully');
    },
  });

  const handleAddDomain = () => {
    if (!customDomain.trim()) {
      toast.error('Please enter a domain name');
      return;
    }

    // Basic domain validation
    const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?\.([a-zA-Z]{2,}|[a-zA-Z]{2,}\.[a-zA-Z]{2,})$/;
    if (!domainRegex.test(customDomain)) {
      toast.error('Please enter a valid domain (e.g., myrestaurant.com)');
      return;
    }

    createDomainMutation.mutate({
      domain: customDomain.toLowerCase().trim(),
      vendor_id: user.id,
      vendor_name: user.vendor_store_name || user.full_name,
      is_active: true,
      is_verified: false,
      ssl_status: 'pending',
      notes: '',
    });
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

  if (user._is_unclaimed_listing) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <Button variant="outline" size="sm" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
              <ArrowLeft className="w-4 h-4 mr-2" /> Back
            </Button>
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Globe className="w-5 h-5" /> Custom Domain</CardTitle>
              <CardDescription>
                Custom domains are only available once a restaurant owner claims this listing. Once claimed, the owner can point their own domain to the menu.
              </CardDescription>
            </CardHeader>
          </Card>
          <SubdomainSettings user={user} />
        </div>
      </div>
    );
  }

  const currentDomain = domainMappings[0]; // Assuming one domain per vendor

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="sm" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <div>
              <h1 className="text-3xl font-bold">Custom Domain</h1>
              <p className="text-gray-600">Connect your own domain to your restaurant</p>
            </div>
          </div>
          <Globe className="w-12 h-12 text-blue-600" />
        </div>

        {/* Current Domain Status */}
        {currentDomain ? (
          <Card className="border-2">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Globe className="w-5 h-5" />
                    {currentDomain.domain}
                  </CardTitle>
                  <CardDescription>Your custom domain</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(`https://${currentDomain.domain}`, '_blank')}
                  >
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Visit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      if (await confirmDialog({ title: 'Delete?', body: 'Are you sure you want to remove this domain?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
                        deleteDomainMutation.mutate(currentDomain.id);
                      }
                    }}
                    className="text-red-600 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Status Badges */}
              <div className="flex items-center gap-3">
                <Badge className={currentDomain.is_active ? 'bg-green-500' : 'bg-gray-500'}>
                  {currentDomain.is_active ? (
                    <>
                      <CheckCircle className="w-3 h-3 mr-1" />
                      Active
                    </>
                  ) : (
                    <>
                      <Clock className="w-3 h-3 mr-1" />
                      Inactive
                    </>
                  )}
                </Badge>

                <Badge className={currentDomain.is_verified ? 'bg-green-500' : 'bg-orange-500'}>
                  {currentDomain.is_verified ? (
                    <>
                      <CheckCircle className="w-3 h-3 mr-1" />
                      DNS Verified
                    </>
                  ) : (
                    <>
                      <Clock className="w-3 h-3 mr-1" />
                      DNS Pending
                    </>
                  )}
                </Badge>

                <Badge className={currentDomain.ssl_status === 'active' ? 'bg-green-500' : 'bg-orange-500'}>
                  {currentDomain.ssl_status === 'active' ? (
                    <>
                      <Shield className="w-3 h-3 mr-1" />
                      SSL Active
                    </>
                  ) : (
                    <>
                      <Clock className="w-3 h-3 mr-1" />
                      SSL Pending
                    </>
                  )}
                </Badge>
              </div>

              {/* Vendor Info */}
              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div>
                  <p className="text-sm text-gray-600">Vendor</p>
                  <p className="font-medium">{currentDomain.vendor_name}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Created</p>
                  <p className="font-medium">
                    {new Date(currentDomain.created_date).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          // Add New Domain
          <Card>
            <CardHeader>
              <CardTitle>Add Your Custom Domain</CardTitle>
              <CardDescription>
                Connect your own domain (e.g., myrestaurant.com) to your menu
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!isAdding ? (
                <Button onClick={() => setIsAdding(true)} className="w-full">
                  <Globe className="w-4 h-4 mr-2" />
                  Add Custom Domain
                </Button>
              ) : (
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="domain">Domain Name</Label>
                    <div className="flex gap-2 mt-2">
                      <Input
                        id="domain"
                        placeholder="myrestaurant.com"
                        value={customDomain}
                        onChange={(e) => setCustomDomain(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && handleAddDomain()}
                      />
                      <Button onClick={handleAddDomain} disabled={createDomainMutation.isPending}>
                        {createDomainMutation.isPending ? 'Adding...' : 'Add'}
                      </Button>
                      <Button variant="outline" onClick={() => setIsAdding(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                  <Alert>
                    <AlertCircle className="w-4 h-4" />
                    <AlertDescription>
                      Enter only the domain (e.g., myrestaurant.com), not the full URL
                    </AlertDescription>
                  </Alert>
                </div>
              )}
            </CardContent>
          </Card>
        )}

          {/* Subdomain Settings */}
        <SubdomainSettings user={user} />

      {/* DNS Configuration Instructions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RefreshCw className="w-5 h-5" />
              DNS Configuration Instructions
            </CardTitle>
            <CardDescription>
              Follow these steps to point your domain to your restaurant menu
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Step 1 */}
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                  1
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold mb-2">Go to Your Domain Registrar</h3>
                  <p className="text-gray-600 text-sm mb-3">
                    Log in to the service where you purchased your domain (e.g., GoDaddy, Namecheap, Cloudflare)
                  </p>
                </div>
              </div>
            </div>

            {/* Step 2 */}
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                  2
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold mb-2">Add DNS Records</h3>
                  <p className="text-gray-600 text-sm mb-3">
                    In your domain's DNS settings, add the following records:
                  </p>

                  {/* CNAME Record */}
                  <div className="bg-gray-50 rounded-lg p-4 space-y-3 border">
                    <div className="flex items-center justify-between">
                      <h4 className="font-medium text-sm">CNAME Record</h4>
                      <Badge variant="outline">Recommended</Badge>
                    </div>
                    <div className="grid gap-3">
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Type</p>
                        <div className="flex items-center gap-2">
                          <code className="bg-white px-3 py-2 rounded border flex-1 text-sm">CNAME</code>
                          <Button variant="ghost" size="sm" onClick={() => copyToClipboard('CNAME')}>
                            <Copy className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Name</p>
                        <div className="flex items-center gap-2">
                          <code className="bg-white px-3 py-2 rounded border flex-1 text-sm">
                            {currentDomain ? currentDomain.domain.split('.')[0] : 'www (or @)'}
                          </code>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => copyToClipboard(currentDomain ? currentDomain.domain.split('.')[0] : 'www')}
                          >
                            <Copy className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Value / Target</p>
                        <div className="flex items-center gap-2">
                          <code className="bg-white px-3 py-2 rounded border flex-1 text-sm">
                            orderz.online
                          </code>
                          <Button variant="ghost" size="sm" onClick={() => copyToClipboard('orderz.online')}>
                            <Copy className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <Alert className="mt-3">
                    <AlertCircle className="w-4 h-4" />
                    <AlertDescription className="text-xs">
                      Point your CNAME record to <strong>orderz.online</strong>. DNS propagation can take up to 48 hours; SSL is provisioned automatically after verification.
                    </AlertDescription>
                  </Alert>
                </div>
              </div>
            </div>

            {/* Step 3 */}
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                  3
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold mb-2">Wait for DNS Propagation</h3>
                  <p className="text-gray-600 text-sm">
                    DNS changes can take anywhere from a few minutes to 48 hours to propagate globally. 
                    Once complete, the "DNS Pending" status will automatically change to "DNS Verified".
                  </p>
                </div>
              </div>
            </div>

            {/* Step 4 */}
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-green-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                  4
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold mb-2">SSL Certificate (Automatic)</h3>
                  <p className="text-gray-600 text-sm">
                    After DNS verification, an SSL certificate will be automatically provisioned for your domain.
                    This ensures your site is secure with HTTPS. The "SSL Pending" status will change to "SSL Active".
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Troubleshooting */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5" />
              Troubleshooting
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <h4 className="font-medium mb-1">DNS Not Verifying?</h4>
              <p className="text-sm text-gray-600">
                • Double-check your DNS records are correct
                <br />
                • Wait up to 48 hours for propagation
                <br />
                • Use a DNS checker tool (e.g., dnschecker.org) to verify
              </p>
            </div>
            <div>
              <h4 className="font-medium mb-1">SSL Certificate Issues?</h4>
              <p className="text-sm text-gray-600">
                • Ensure DNS is fully verified first
                <br />
                • SSL provisioning can take up to 1 hour after DNS verification
                <br />
                • Contact support if it takes longer
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Help Section */}
        <Alert>
          <AlertCircle className="w-4 h-4" />
          <AlertDescription>
            Need help? Contact our support team at support@orderflow.com or visit our{' '}
            <a href={createPageUrl('SupportCenter')} className="underline font-medium">
              Support Center
            </a>
          </AlertDescription>
        </Alert>
      </div>
    </div>
  );
}