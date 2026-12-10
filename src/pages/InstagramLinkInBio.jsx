import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MessageCircle, ShoppingBag, MapPin, Phone, ExternalLink } from 'lucide-react';

export default function InstagramLinkInBio() {
  const [vendorId, setVendorId] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const vendor = params.get('vendor');
    if (vendor) {
      setVendorId(vendor);
    }
  }, []);

  const { data: profile } = useQuery({
    queryKey: ['instagram-bio-profile', vendorId],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ vendor_id: vendorId }),
    enabled: !!vendorId,
    select: (data) => data[0]
  });

  const { data: menuItems = [] } = useQuery({
    queryKey: ['instagram-bio-items', vendorId],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: vendorId, is_featured: true }),
    enabled: !!vendorId
  });

  if (!vendorId || !profile) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-pink-50 to-purple-50 flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  const bgGradient = profile.design_config?.instagram_bio_gradient || 'from-pink-50 to-purple-50';
  const accentColor = profile.design_config?.primary_color || '#8B5CF6';

  return (
    <div className={`min-h-screen bg-gradient-to-br ${bgGradient}`}>
      <div className="max-w-md mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          {profile.vendor_logo_url && (
            <div className="mb-4 flex justify-center">
              <img
                src={profile.vendor_logo_url}
                alt={profile.vendor_store_name}
                className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-lg"
              />
            </div>
          )}
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            {profile.vendor_store_name}
          </h1>
          {profile.vendor_description && (
            <p className="text-gray-600 text-sm max-w-sm mx-auto">
              {profile.vendor_description}
            </p>
          )}
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-3 mb-8">
          <Link to={`${createPageUrl('CustomerMenu')}?vendor=${vendorId}`}>
            <Button
              className="w-full"
              style={{ backgroundColor: accentColor }}
            >
              <ShoppingBag className="w-4 h-4 mr-2" />
              Order Now
            </Button>
          </Link>
          {profile.vendor_whatsapp && (
            <a
              href={`https://wa.me/${profile.vendor_whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button variant="outline" className="w-full border-2">
                <MessageCircle className="w-4 h-4 mr-2" />
                WhatsApp
              </Button>
            </a>
          )}
        </div>

        {/* Featured Items */}
        {menuItems.length > 0 && (
          <div className="mb-8">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Featured Items</h2>
            <div className="grid grid-cols-2 gap-4">
              {menuItems.slice(0, 6).map((item) => (
                <Card key={item.id} className="overflow-hidden hover:shadow-lg transition">
                  {item.image_url && (
                    <div className="aspect-square overflow-hidden">
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <CardContent className="p-3">
                    <h3 className="font-semibold text-sm text-gray-900 mb-1 line-clamp-1">
                      {item.name}
                    </h3>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold" style={{ color: accentColor }}>
                        {profile.vendor_currency} {item.base_price}
                      </p>
                      {item.is_halal && (
                        <Badge className="bg-green-500 text-white text-xs">Halal</Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Contact Info */}
        <div className="bg-white rounded-2xl p-6 shadow-lg">
          <h3 className="font-bold text-gray-900 mb-4">Get in Touch</h3>
          <div className="space-y-3">
            {profile.vendor_phone && (
              <a href={`tel:${profile.vendor_phone}`} className="flex items-center gap-3 text-gray-600 hover:text-gray-900">
                <Phone className="w-5 h-5" />
                <span>{profile.vendor_phone}</span>
              </a>
            )}
            {profile.vendor_location?.address && (
              <div className="flex items-start gap-3 text-gray-600">
                <MapPin className="w-5 h-5 mt-0.5" />
                <span className="text-sm">{profile.vendor_location.address}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="text-center mt-8 text-gray-500 text-xs">
          <p>Powered by OrderFlow</p>
        </div>
      </div>
    </div>
  );
}