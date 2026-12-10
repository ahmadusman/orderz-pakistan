import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Star, TrendingUp, Sparkles } from 'lucide-react';

const PersonalizedRecommendations = React.memo(({ vendorId, customerPhone, currentCart, onItemClick, designConfig, currency }) => {
  // Fetch customer's past orders
  const { data: customerOrders = [] } = useQuery({
    queryKey: ['customer-past-orders', vendorId, customerPhone],
    // Reads route through getCustomerOrders (authenticated, own-orders-only,
    // internal fields stripped server-side); guests get an empty list.
    queryFn: async () => {
      try {
        const res = await base44.functions.invoke('getCustomerOrders', { vendor_id: vendorId, limit: 20 });
        return (res.data?.orders || []).filter((o) => o.status === 'delivered');
      } catch {
        return [];
      }
    },
    enabled: !!vendorId && !!customerPhone,
    staleTime: 5 * 60 * 1000
  });

  // Fetch all menu items
  const { data: allMenuItems = [] } = useQuery({
    queryKey: ['recommendations-menu', vendorId],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: vendorId, is_available: true }),
    enabled: !!vendorId,
    staleTime: 10 * 60 * 1000
  });

  // Calculate personalized recommendations
  const getRecommendations = () => {
    if (customerOrders.length === 0) {
      // New customer - show popular items (featured or top rated)
      return allMenuItems
        .filter(item => item.is_featured || item.tags?.includes('popular'))
        .slice(0, 4);
    }

    // Extract frequently ordered items
    const itemFrequency = {};
    customerOrders.forEach(order => {
      order.items?.forEach(item => {
        itemFrequency[item.menu_item_id] = (itemFrequency[item.menu_item_id] || 0) + item.quantity;
      });
    });

    // Get items customer hasn't ordered yet
    const orderedItemIds = Object.keys(itemFrequency);
    const newItems = allMenuItems.filter(item => !orderedItemIds.includes(item.id));

    // Find complementary items based on what customer orders frequently
    const mostOrderedItemId = Object.entries(itemFrequency)
      .sort((a, b) => b[1] - a[1])[0]?.[0];
    
    const mostOrderedItem = allMenuItems.find(item => item.id === mostOrderedItemId);
    
    // Recommend items from same category or with similar tags
    let recommendations = [];
    
    if (mostOrderedItem) {
      recommendations = newItems.filter(item => 
        item.category_id === mostOrderedItem.category_id ||
        item.tags?.some(tag => mostOrderedItem.tags?.includes(tag))
      );
    }

    // Add combo suggestions from most ordered item
    if (mostOrderedItem?.combo_suggestions?.length > 0) {
      const comboIds = mostOrderedItem.combo_suggestions.map(c => c.item_id);
      const comboItems = allMenuItems.filter(item => 
        comboIds.includes(item.id) && !orderedItemIds.includes(item.id)
      );
      recommendations = [...recommendations, ...comboItems];
    }

    // If not enough, add popular items customer hasn't tried
    if (recommendations.length < 4) {
      const popularNewItems = newItems.filter(item => 
        item.is_featured || item.tags?.includes('popular')
      );
      recommendations = [...recommendations, ...popularNewItems];
    }

    // Remove duplicates and limit to 4
    const uniqueRecs = [...new Map(recommendations.map(item => [item.id, item])).values()];
    return uniqueRecs.slice(0, 4);
  };

  const recommendations = getRecommendations();

  if (recommendations.length === 0) return null;

  const isNewCustomer = customerOrders.length === 0;

  return (
    <div className="mb-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="bg-gradient-to-r from-purple-500 to-pink-500 p-2 rounded-lg">
          <Sparkles className="w-6 h-6 text-white" />
        </div>
        <div>
          <h2 className="text-2xl font-bold" style={{ color: designConfig.primary_color || '#3B82F6' }}>
            {isNewCustomer ? 'Popular Items' : 'Recommended For You'}
          </h2>
          <p className="text-sm text-gray-600">
            {isNewCustomer ? 'Try our customer favorites' : 'Based on your previous orders'}
          </p>
        </div>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory hide-scrollbar">
        {recommendations.map(item => {
          const basePrice = item.base_price;
          const hasDiscount = item.has_discount && item.discount_value > 0;
          const discountedPrice = hasDiscount
            ? item.discount_type === 'percentage'
              ? basePrice - (basePrice * item.discount_value / 100)
              : basePrice - item.discount_value
            : basePrice;

          return (
            <div key={item.id} className="flex-shrink-0 w-44 snap-start">
              <Card 
                className="cursor-pointer hover:shadow-lg transition relative"
                onClick={() => onItemClick(item)}
                style={{
                  backgroundColor: designConfig.card_bg_color || '#FFFFFF',
                  borderRadius: `${designConfig.card_border_radius || 12}px`
                }}
              >
                <div className="absolute top-2 right-2 z-10">
                  <Badge className="bg-gradient-to-r from-purple-500 to-pink-500">
                    <Sparkles className="w-3 h-3 mr-1" />
                    For You
                  </Badge>
                </div>

                {item.image_url && (
                  <div className="relative w-full" style={{ paddingTop: '100%' }}>
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{
                        borderRadius: `${designConfig.card_border_radius || 12}px ${designConfig.card_border_radius || 12}px 0 0`
                      }}
                    />
                  </div>
                )}

                <CardHeader className="p-3">
                  <CardTitle className="text-sm line-clamp-2">{item.name}</CardTitle>
                </CardHeader>

                <CardContent className="p-3 pt-0">
                  {hasDiscount && (
                    <p className="text-xs line-through text-gray-500">
                      {currency} {basePrice.toFixed(2)}
                    </p>
                  )}
                  <p className={`font-bold ${hasDiscount ? 'text-green-600' : ''}`}>
                    {currency} {discountedPrice.toFixed(2)}
                  </p>
                </CardContent>
              </Card>
            </div>
          );
        })}
      </div>
    </div>
  );
});

PersonalizedRecommendations.displayName = 'PersonalizedRecommendations';

export default PersonalizedRecommendations;