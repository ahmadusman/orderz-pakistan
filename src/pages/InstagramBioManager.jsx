import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { ArrowLeft, Copy, CheckCircle, Instagram, ExternalLink, Star } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function InstagramBioManager() {
  const [user, setUser] = useState(null);
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: profile } = useQuery({
    queryKey: ['bio-profile', user?.id],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    select: (data) => data[0]
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['bio-menu-items', user?.id],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: user?.id }),
    enabled: !!user?.id
  });

  const updateProfileMutation = useMutation({
    mutationFn: (data) => base44.entities.PublicVendorProfile.update(profile.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bio-profile'] });
    }
  });

  const toggleFeaturedMutation = useMutation({
    mutationFn: ({ id, is_featured }) => base44.entities.MenuItem.update(id, { is_featured }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bio-menu-items'] });
    }
  });

  if (resolvingVendor || !user || !profile) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600"></div>
      </div>
    );
  }

  const bioLink = `${window.location.origin}${createPageUrl('InstagramLinkInBio')}?vendor=${user.id}`;
  const featuredItems = menuItems.filter(item => item.is_featured);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(bioLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const gradientOptions = [
    { label: 'Pink & Purple', value: 'from-pink-50 to-purple-50' },
    { label: 'Blue & Cyan', value: 'from-blue-50 to-cyan-50' },
    { label: 'Green & Teal', value: 'from-green-50 to-teal-50' },
    { label: 'Orange & Red', value: 'from-orange-50 to-red-50' },
    { label: 'Yellow & Amber', value: 'from-yellow-50 to-amber-50' }
  ];

  return (
    <div className="p-6 min-h-screen bg-gray-50">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2">
              <Instagram className="w-8 h-8 text-pink-600" />
              Instagram Link-in-Bio
            </h1>
            <p className="text-gray-600">Create a beautiful landing page for your Instagram bio</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Settings */}
          <div className="space-y-6">
            {/* Bio Link */}
            <Card>
              <CardHeader>
                <CardTitle>Your Instagram Bio Link</CardTitle>
                <CardDescription>Copy this link and paste it in your Instagram bio</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2">
                  <Input value={bioLink} readOnly className="font-mono text-sm" />
                  <Button onClick={copyToClipboard} variant="outline">
                    {copied ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
                <a href={bioLink} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block">
                  <Button variant="ghost" size="sm">
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Preview
                  </Button>
                </a>
              </CardContent>
            </Card>

            {/* Design Settings */}
            <Card>
              <CardHeader>
                <CardTitle>Design</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Background Gradient</Label>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    {gradientOptions.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => {
                          updateProfileMutation.mutate({
                            design_config: {
                              ...profile.design_config,
                              instagram_bio_gradient: option.value
                            }
                          });
                        }}
                        className={`p-3 rounded-lg border-2 transition ${
                          profile.design_config?.instagram_bio_gradient === option.value
                            ? 'border-purple-600'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className={`h-12 rounded bg-gradient-to-br ${option.value} mb-2`}></div>
                        <p className="text-xs text-gray-600">{option.label}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Featured Items */}
            <Card>
              <CardHeader>
                <CardTitle>Featured Items ({featuredItems.length}/6)</CardTitle>
                <CardDescription>
                  Select up to 6 items to showcase on your Instagram bio page
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {menuItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50"
                    >
                      <div className="flex items-center gap-3">
                        {item.image_url && (
                          <img
                            src={item.image_url}
                            alt={item.name}
                            className="w-12 h-12 rounded object-cover"
                          />
                        )}
                        <div>
                          <p className="font-semibold text-sm">{item.name}</p>
                          <p className="text-xs text-gray-600">
                            {profile.vendor_currency} {item.base_price}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.is_featured && (
                          <Star className="w-4 h-4 text-yellow-500 fill-current" />
                        )}
                        <Switch
                          checked={item.is_featured || false}
                          disabled={!item.is_featured && featuredItems.length >= 6}
                          onCheckedChange={(checked) => {
                            toggleFeaturedMutation.mutate({
                              id: item.id,
                              is_featured: checked
                            });
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Preview */}
          <div>
            <Card className="sticky top-6">
              <CardHeader>
                <CardTitle>Live Preview</CardTitle>
                <CardDescription>How your bio page looks on mobile</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="bg-gray-100 rounded-2xl p-4 flex justify-center">
                  <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl">
                    <iframe
                      src={bioLink}
                      className="w-full h-[600px] border-0"
                      title="Instagram Bio Preview"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}