import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Globe, Check, ExternalLink, Loader2, AlertCircle } from 'lucide-react';
import { MAIN_DOMAIN, buildSubdomainUrl } from '@/lib/subdomain-config';

export default function SubdomainSettings({ user }) {
  const [slugInput, setSlugInput] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const queryClient = useQueryClient();

  // Load the vendor's PublicVendorProfile to get current slug
  const { data: profile, isLoading } = useQuery({
    queryKey: ['vendor-profile-subdomain', user?.id],
    queryFn: async () => {
      const profiles = await base44.entities.PublicVendorProfile.filter({ vendor_id: user.id });
      return profiles[0] || null;
    },
    enabled: !!user?.id,
  });

  useEffect(() => {
    if (profile?.vendor_slug) setSlugInput(profile.vendor_slug);
  }, [profile]);

  const currentSlug = profile?.vendor_slug || '';

  const slugRegex = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

  const saveMutation = useMutation({
    mutationFn: async (slug) => {
      const cleanSlug = slug.toLowerCase().trim();
      if (profile) {
        return await base44.entities.PublicVendorProfile.update(profile.id, { vendor_slug: cleanSlug });
      } else {
        return await base44.entities.PublicVendorProfile.create({
          vendor_id: user.id,
          vendor_slug: cleanSlug,
          vendor_store_name: user.vendor_store_name || user.full_name || '',
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendor-profile-subdomain'] });
      setIsEditing(false);
    },
  });

  const handleSave = () => {
    const cleanSlug = slugInput.toLowerCase().trim();
    if (!slugRegex.test(cleanSlug)) {
      toast.error('Slug must be 3-32 characters, lowercase letters/numbers/hyphens only, and start/end with a letter or number.');
      return;
    }
    saveMutation.mutate(cleanSlug);
  };

  const handleSlugChange = (val) => {
    // Force lowercase, strip invalid chars
    setSlugInput(val.toLowerCase().replace(/[^a-z0-9-]/g, ''));
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-2">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-blue-600" />
              Subdomain
            </CardTitle>
            <CardDescription>Your menu accessible at slug.{MAIN_DOMAIN}</CardDescription>
          </div>
          {currentSlug && (
            <Badge className="bg-green-500">
              <Check className="w-3 h-3 mr-1" />
              Active
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {currentSlug && !isEditing ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 bg-vd-muted rounded-vd-control p-4 border">
              <Globe className="w-5 h-5 text-gray-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-500">Your menu URL</p>
                <p className="font-mono font-semibold text-blue-600 truncate">
                  {currentSlug}.{MAIN_DOMAIN}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(buildSubdomainUrl(currentSlug), '_blank')}
              >
                <ExternalLink className="w-4 h-4 mr-1" />
                Visit
              </Button>
            </div>

            {/* App Menu URL (slug-based) */}
            <div className="flex items-center gap-2 bg-vd-muted rounded-vd-control p-4 border">
              <Globe className="w-5 h-5 text-gray-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-500">App menu URL</p>
                <p className="font-mono font-semibold text-blue-600 truncate">
                  {currentSlug}.{MAIN_DOMAIN}/AppMenu?vendor={currentSlug}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(`${buildSubdomainUrl(currentSlug)}/AppMenu?vendor=${currentSlug}`, '_blank')}
              >
                <ExternalLink className="w-4 h-4 mr-1" />
                Visit
              </Button>
            </div>

            <Button variant="outline" onClick={() => setIsEditing(true)}>
              Change Subdomain
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <Label htmlFor="subdomain-slug">Choose your subdomain</Label>
              <div className="flex items-center gap-1 mt-2">
                <Input
                  id="subdomain-slug"
                  placeholder="myrestaurant"
                  value={slugInput}
                  onChange={(e) => handleSlugChange(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                  className="flex-1 font-mono"
                  maxLength={32}
                />
                <span className="text-gray-400 font-mono text-sm whitespace-nowrap">.{MAIN_DOMAIN}</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Lowercase letters, numbers, and hyphens only (3-32 chars)
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleSave} disabled={saveMutation.isPending || !slugInput}>
                {saveMutation.isPending ? 'Saving...' : currentSlug ? 'Save' : 'Activate Subdomain'}
              </Button>
              {isEditing && (
                <Button variant="outline" onClick={() => { setIsEditing(false); setSlugInput(currentSlug); }}>
                  Cancel
                </Button>
              )}
            </div>
            {saveMutation.isError && (
              <Alert variant="destructive">
                <AlertCircle className="w-4 h-4" />
                <AlertDescription>
                  {saveMutation.error?.message || 'Failed to save subdomain. It may already be taken.'}
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        <Alert>
          <AlertCircle className="w-4 h-4" />
          <AlertDescription className="text-xs">
            Your menu will be accessible at <strong>{currentSlug || 'yourslug'}.{MAIN_DOMAIN}</strong>.
            A wildcard DNS record (*.{MAIN_DOMAIN}) must be configured by the platform admin for subdomains to work.
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}