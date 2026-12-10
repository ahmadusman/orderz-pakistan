import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { base44 } from '@/api/base44Client';
import { Upload, X, Sparkles, Eye, Flame, Zap, Star, Gift, Truck, Clock, Percent, Tag, Heart, Award, Timer, Package, AlignLeft, AlignCenter, AlignRight } from 'lucide-react';

const PROMO_TEMPLATES = [
  // 2-TONE GRADIENTS
  {
    id: '2tone-pink',
    name: '2-Tone Pink',
    preview: 'Pink Gradient',
    config: {
      layout: 'image-left',
      bg_color: '#EC4899',
      bg_gradient: 'linear-gradient(135deg, #EC4899 0%, #F472B6 100%)',
      title: 'Special Offer',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: '50% OFF',
      highlight_color: '#FFEB3B',
      highlight_size: 32,
      subtitle: 'Limited Time',
      subtitle_color: '#FFFFFF',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: '2tone-blue',
    name: '2-Tone Blue',
    preview: 'Blue Gradient',
    config: {
      layout: 'image-left',
      bg_color: '#3B82F6',
      bg_gradient: 'linear-gradient(135deg, #3B82F6 0%, #60A5FA 100%)',
      title: 'Flash Deal',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'BUY 1 GET 1',
      highlight_color: '#FCD34D',
      highlight_size: 28,
      subtitle: 'Today Only',
      subtitle_color: '#DBEAFE',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: '2tone-green',
    name: '2-Tone Green',
    preview: 'Green Gradient',
    config: {
      layout: 'image-right',
      bg_color: '#10B981',
      bg_gradient: 'linear-gradient(135deg, #10B981 0%, #34D399 100%)',
      title: 'Fresh Deals',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'FREE DELIVERY',
      highlight_color: '#FFFFFF',
      highlight_size: 26,
      subtitle: 'Orders over $25',
      subtitle_color: '#D1FAE5',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: '2tone-orange',
    name: '2-Tone Orange',
    preview: 'Orange Gradient',
    config: {
      layout: 'center',
      bg_color: '#F97316',
      bg_gradient: 'linear-gradient(135deg, #F97316 0%, #FB923C 100%)',
      title: 'Hot Deal',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: '30% OFF',
      highlight_color: '#FFFFFF',
      highlight_size: 32,
      subtitle: 'All Items',
      subtitle_color: '#FED7AA',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: '2tone-purple',
    name: '2-Tone Purple',
    preview: 'Purple Gradient',
    config: {
      layout: 'image-left',
      bg_color: '#8B5CF6',
      bg_gradient: 'linear-gradient(135deg, #8B5CF6 0%, #A78BFA 100%)',
      title: 'Premium Offer',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'VIP DEAL',
      highlight_color: '#FCD34D',
      highlight_size: 28,
      subtitle: 'Members Only',
      subtitle_color: '#EDE9FE',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: '2tone-dark',
    name: '2-Tone Dark',
    preview: 'Dark Gradient',
    config: {
      layout: 'image-left',
      bg_color: '#1F2937',
      bg_gradient: 'linear-gradient(135deg, #1F2937 0%, #374151 100%)',
      title: 'Exclusive',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'SAVE BIG',
      highlight_color: '#F59E0B',
      highlight_size: 28,
      subtitle: 'Limited Stock',
      subtitle_color: '#9CA3AF',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  // 3-TONE GRADIENTS
  {
    id: '3tone-sunset',
    name: '3-Tone Sunset',
    preview: 'Orange-Pink-Purple',
    config: {
      layout: 'image-left',
      bg_color: '#F97316',
      bg_gradient: 'linear-gradient(135deg, #F97316 0%, #EC4899 50%, #8B5CF6 100%)',
      title: 'Sunset Sale',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: '40% OFF',
      highlight_color: '#FFFFFF',
      highlight_size: 32,
      subtitle: 'All Day',
      subtitle_color: '#FEE2E2',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 20
    }
  },
  {
    id: '3tone-ocean',
    name: '3-Tone Ocean',
    preview: 'Teal-Blue-Indigo',
    config: {
      layout: 'image-right',
      bg_color: '#14B8A6',
      bg_gradient: 'linear-gradient(135deg, #14B8A6 0%, #3B82F6 50%, #6366F1 100%)',
      title: 'Ocean Fresh',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'NEW ITEMS',
      highlight_color: '#FCD34D',
      highlight_size: 28,
      subtitle: 'Just Arrived',
      subtitle_color: '#E0F2FE',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 20
    }
  },
  {
    id: '3tone-fire',
    name: '3-Tone Fire',
    preview: 'Yellow-Orange-Red',
    config: {
      layout: 'center',
      bg_color: '#FBBF24',
      bg_gradient: 'linear-gradient(135deg, #FBBF24 0%, #F97316 50%, #EF4444 100%)',
      title: '🔥 HOT DEAL',
      title_color: '#FFFFFF',
      title_size: 18,
      highlight_text: 'UP TO 60%',
      highlight_color: '#FFFFFF',
      highlight_size: 30,
      subtitle: 'Limited Time',
      subtitle_color: '#FEF3C7',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 20
    }
  },
  {
    id: '3tone-forest',
    name: '3-Tone Forest',
    preview: 'Green-Teal-Emerald',
    config: {
      layout: 'image-left',
      bg_color: '#22C55E',
      bg_gradient: 'linear-gradient(135deg, #22C55E 0%, #14B8A6 50%, #10B981 100%)',
      title: 'Fresh Picks',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'HEALTHY',
      highlight_color: '#FCD34D',
      highlight_size: 28,
      subtitle: 'Organic Selection',
      subtitle_color: '#D1FAE5',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 18
    }
  },
  {
    id: '3tone-candy',
    name: '3-Tone Candy',
    preview: 'Pink-Purple-Blue',
    config: {
      layout: 'image-right',
      bg_color: '#EC4899',
      bg_gradient: 'linear-gradient(135deg, #EC4899 0%, #A855F7 50%, #6366F1 100%)',
      title: 'Sweet Deal',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'DESSERTS',
      highlight_color: '#FFFFFF',
      highlight_size: 28,
      subtitle: '20% Off Sweets',
      subtitle_color: '#FCE7F3',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 20
    }
  },
  {
    id: '3tone-neon',
    name: '3-Tone Neon',
    preview: 'Cyan-Pink-Yellow',
    config: {
      layout: 'center',
      bg_color: '#06B6D4',
      bg_gradient: 'linear-gradient(135deg, #06B6D4 0%, #D946EF 50%, #FBBF24 100%)',
      title: 'FLASH SALE',
      title_color: '#FFFFFF',
      title_size: 18,
      highlight_text: '⚡ 50% OFF',
      highlight_color: '#FFFFFF',
      highlight_size: 30,
      subtitle: 'Today Only!',
      subtitle_color: '#FFFFFF',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 20
    }
  },
  // ORIGINAL TEMPLATES
  {
    id: 'discount-1',
    name: 'Season Discount',
    preview: 'Season Discount 50% OFF',
    config: {
      layout: 'image-left',
      bg_color: '#EC4899',
      bg_gradient: 'linear-gradient(135deg, #EC4899 0%, #F472B6 100%)',
      title: 'Season Discount',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: '50% OFF',
      highlight_color: '#FFEB3B',
      highlight_size: 32,
      subtitle: 'Use Code',
      subtitle_color: '#FFFFFF',
      code_text: '"SEASON01"',
      code_color: '#FFFFFF',
      border_radius: 20
    }
  },
  {
    id: 'flash-sale',
    name: 'Flash Sale',
    preview: 'Flash Sale - Limited Time!',
    config: {
      layout: 'image-left',
      bg_color: '#EF4444',
      bg_gradient: 'linear-gradient(135deg, #EF4444 0%, #F97316 100%)',
      title: '⚡ Flash Sale',
      title_color: '#FFFFFF',
      title_size: 18,
      highlight_text: 'Up to 70% OFF',
      highlight_color: '#FFEB3B',
      highlight_size: 28,
      subtitle: 'Limited Time Only!',
      subtitle_color: '#FFFFFF',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: 'free-delivery',
    name: 'Free Delivery',
    preview: 'Free Delivery on orders',
    config: {
      layout: 'image-right',
      bg_color: '#10B981',
      bg_gradient: 'linear-gradient(135deg, #10B981 0%, #34D399 100%)',
      title: '🚚 Free Delivery',
      title_color: '#FFFFFF',
      title_size: 18,
      highlight_text: 'Orders Over $50',
      highlight_color: '#FFEB3B',
      highlight_size: 24,
      subtitle: 'No minimum order!',
      subtitle_color: '#FFFFFF',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: 'new-arrival',
    name: 'New Arrival',
    preview: 'New Items Added!',
    config: {
      layout: 'center',
      bg_color: '#8B5CF6',
      bg_gradient: 'linear-gradient(135deg, #8B5CF6 0%, #A78BFA 100%)',
      title: '✨ New Arrival',
      title_color: '#FFFFFF',
      title_size: 18,
      highlight_text: 'Try Our New Items!',
      highlight_color: '#FFEB3B',
      highlight_size: 24,
      subtitle: 'Fresh & Delicious',
      subtitle_color: '#FFFFFF',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 20
    }
  },
  {
    id: 'combo-deal',
    name: 'Combo Deal',
    preview: 'Combo Meal Special',
    config: {
      layout: 'image-left',
      bg_color: '#F59E0B',
      bg_gradient: 'linear-gradient(135deg, #F59E0B 0%, #FBBF24 100%)',
      title: '🍔 Combo Deal',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'Save $5',
      highlight_color: '#FFFFFF',
      highlight_size: 32,
      subtitle: 'Burger + Fries + Drink',
      subtitle_color: '#1F2937',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: 'zomato-style',
    name: 'Zomato Style',
    preview: 'Zomato Red Theme',
    config: {
      layout: 'image-left',
      bg_color: '#E23744',
      bg_gradient: 'linear-gradient(135deg, #E23744 0%, #CB202D 100%)',
      title: '🍽️ Special Offer',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'FLAT 50% OFF',
      highlight_color: '#FFEB3B',
      highlight_size: 28,
      subtitle: 'On your first order',
      subtitle_color: '#FFFFFF',
      code_text: 'Use: WELCOME50',
      code_color: '#FFFFFF',
      border_radius: 12
    }
  },
  {
    id: 'skip-dishes',
    name: 'Skip Style',
    preview: 'Skip The Dishes Orange',
    config: {
      layout: 'image-right',
      bg_color: '#FF6B35',
      bg_gradient: 'linear-gradient(135deg, #FF6B35 0%, #F7931E 100%)',
      title: '🚀 Skip the Wait',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'FREE DELIVERY',
      highlight_color: '#FFFFFF',
      highlight_size: 28,
      subtitle: 'Orders over $25',
      subtitle_color: '#FFF3E0',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: 'grubhub-style',
    name: 'Grubhub Style',
    preview: 'Grubhub Bright Orange',
    config: {
      layout: 'image-left',
      bg_color: '#F63440',
      bg_gradient: 'linear-gradient(135deg, #F63440 0%, #FF7043 100%)',
      title: '🎉 Perks Deal',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: '$10 OFF',
      highlight_color: '#FFEB3B',
      highlight_size: 32,
      subtitle: 'Your next 3 orders',
      subtitle_color: '#FFFFFF',
      code_text: 'Code: GRUB10',
      code_color: '#FFFFFF',
      border_radius: 8
    }
  },
  {
    id: 'deliveroo-style',
    name: 'Deliveroo Style',
    preview: 'Deliveroo Teal',
    config: {
      layout: 'center',
      bg_color: '#00CCBC',
      bg_gradient: 'linear-gradient(135deg, #00CCBC 0%, #00A896 100%)',
      title: '🛵 Express Delivery',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: '25% OFF',
      highlight_color: '#FFFFFF',
      highlight_size: 30,
      subtitle: 'Plus members exclusive',
      subtitle_color: '#E0F7F4',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 16
    }
  },
  {
    id: 'foodhub-style',
    name: 'Foodhub Style',
    preview: 'Foodhub Green',
    config: {
      layout: 'image-left',
      bg_color: '#4CAF50',
      bg_gradient: 'linear-gradient(135deg, #4CAF50 0%, #66BB6A 100%)',
      title: '🥗 Healthy Choice',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: '20% OFF',
      highlight_color: '#FFEB3B',
      highlight_size: 28,
      subtitle: 'No service fees',
      subtitle_color: '#E8F5E9',
      code_text: 'Use: FRESH20',
      code_color: '#FFFFFF',
      border_radius: 12
    }
  },
  {
    id: 'talabat-style',
    name: 'Talabat Style',
    preview: 'Talabat Orange',
    config: {
      layout: 'image-right',
      bg_color: '#FF5A00',
      bg_gradient: 'linear-gradient(135deg, #FF5A00 0%, #FF8C00 100%)',
      title: '🔥 Hot Deal',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: 'BUY 1 GET 1',
      highlight_color: '#FFFFFF',
      highlight_size: 26,
      subtitle: 'Free on selected items',
      subtitle_color: '#FFF3E0',
      code_text: '',
      code_color: '#FFFFFF',
      border_radius: 14
    }
  },
  {
    id: 'eateasy-style',
    name: 'Eateasy Style',
    preview: 'Eateasy Purple',
    config: {
      layout: 'center',
      bg_color: '#6A1B9A',
      bg_gradient: 'linear-gradient(135deg, #6A1B9A 0%, #9C27B0 100%)',
      title: '✨ Premium Offer',
      title_color: '#FFFFFF',
      title_size: 16,
      highlight_text: '30% OFF',
      highlight_color: '#FFD700',
      highlight_size: 30,
      subtitle: 'On premium restaurants',
      subtitle_color: '#E1BEE7',
      code_text: 'Code: EASY30',
      code_color: '#FFFFFF',
      border_radius: 18
    }
  }
];

export default function PromoBannerEditor({ banner, onUpdate, onClose, menuItems = [] }) {
  const [activeTab, setActiveTab] = useState('templates');
  const [config, setConfig] = useState(banner?.promo_config || {
    layout: 'image-left',
    bg_color: '#EC4899',
    bg_gradient: 'linear-gradient(135deg, #EC4899 0%, #F472B6 100%)',
    bg_opacity: 100,
    title: 'Season Discount',
    title_color: '#FFFFFF',
    title_size: 16,
    highlight_text: '50% OFF',
    highlight_color: '#FFEB3B',
    highlight_size: 32,
    subtitle: 'Use Code',
    subtitle_color: '#FFFFFF',
    code_text: '"SEASON01"',
    code_color: '#FFFFFF',
    border_radius: 20,
    image_url: '',
    // Product deal
    linked_product_id: '',
    linked_product_name: '',
    linked_product_price: '',
    // Countdown timer
    timer_enabled: false,
    timer_end_datetime: '',
    timer_label: 'Ends in',
    timer_color: '#FFFFFF',
    // New elements
    badge_enabled: false,
    badge_text: 'NEW',
    badge_color: '#EF4444',
    badge_text_color: '#FFFFFF',
    badge_position: 'top-right',
    cta_enabled: false,
    cta_text: 'Order Now',
    cta_color: '#FFFFFF',
    cta_text_color: '#EC4899',
    cta_style: 'filled',
    icon_enabled: false,
    icon_type: 'fire',
    icon_color: '#FFEB3B',
    icon_size: 24,
    border_enabled: false,
    border_color: '#FFFFFF',
    border_width: 2,
    text_align: 'left',
    font_weight: 'normal',
    font_italic: false,
    subtitle_size: 14,
    code_size: 16
  });
  const [uploading, setUploading] = useState(false);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setConfig(prev => ({ ...prev, image_url: file_url }));
    } catch (error) {
      toast.error('Failed to upload image');
    }
    setUploading(false);
  };

  const applyTemplate = (template) => {
    setConfig({ ...template.config, image_url: config.image_url });
  };

  const handleSave = () => {
    console.log('💾 Saving promo banner config:', config);
    onUpdate({ ...banner, promo_config: config, banner_type: 'promo' });
    onClose();
  };

  // Icon component helper
  const renderIcon = (iconType, color, size) => {
    const iconProps = { className: "inline-block", style: { color, width: size, height: size } };
    switch (iconType) {
      case 'fire': return <Flame {...iconProps} />;
      case 'zap': return <Zap {...iconProps} />;
      case 'star': return <Star {...iconProps} />;
      case 'gift': return <Gift {...iconProps} />;
      case 'truck': return <Truck {...iconProps} />;
      case 'clock': return <Clock {...iconProps} />;
      case 'percent': return <Percent {...iconProps} />;
      case 'tag': return <Tag {...iconProps} />;
      case 'heart': return <Heart {...iconProps} />;
      case 'award': return <Award {...iconProps} />;
      default: return <Flame {...iconProps} />;
    }
  };

  // Render the promo banner preview
  // Live countdown display helper
  const getCountdownDisplay = (endDatetime) => {
    if (!endDatetime) return null;
    const end = new Date(endDatetime);
    const now = new Date();
    const diff = end - now;
    if (diff <= 0) return 'Expired';
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const d = Math.floor(diff / 86400000);
    if (d > 0) return `${d}d ${h % 24}h`;
    return `${h}h ${m}m`;
  };

  const renderPreview = () => {
    const { layout, bg_gradient, bg_opacity, title, title_color, title_size, highlight_text, highlight_color, highlight_size, subtitle, subtitle_color, code_text, code_color, border_radius, image_url, badge_enabled, badge_text, badge_color, badge_text_color, badge_position, cta_enabled, cta_text, cta_color, cta_text_color, cta_style, icon_enabled, icon_type, icon_color, icon_size, border_enabled, border_color, border_width, timer_enabled, timer_end_datetime, timer_label, timer_color, text_align, font_weight, font_italic, subtitle_size, code_size } = config;
    const weightMap = { normal: '400', medium: '500', semibold: '600', bold: '700' };
    const fontStyle = font_italic ? 'italic' : 'normal';
    const alignClass = text_align === 'center' ? 'text-center items-center' : text_align === 'right' ? 'text-right items-end' : 'text-left items-start';

    return (
      <div
        className="w-full overflow-hidden relative"
        style={{
          background: bg_gradient,
          opacity: (bg_opacity || 100) / 100,
          borderRadius: `${border_radius}px`,
          padding: '16px',
          border: border_enabled ? `${border_width}px solid ${border_color}` : 'none'
        }}
      >
        {/* Badge */}
        {badge_enabled && badge_text && (
          <div
            className={`absolute px-2 py-1 text-xs font-bold rounded ${
              badge_position === 'top-left' ? 'top-2 left-2' :
              badge_position === 'top-right' ? 'top-2 right-2' :
              badge_position === 'bottom-left' ? 'bottom-2 left-2' : 'bottom-2 right-2'
            }`}
            style={{ backgroundColor: badge_color, color: badge_text_color }}
          >
            {badge_text}
          </div>
        )}

        <div className={`flex items-center gap-4 ${layout === 'image-right' ? 'flex-row-reverse' : ''} ${layout === 'center' ? 'flex-col text-center' : ''}`}>
          {/* Image Section */}
          {image_url && layout !== 'center' && (
            <div className="flex-shrink-0">
              <img
                src={image_url}
                alt="Promo"
                className="w-24 h-24 object-cover rounded-xl"
              />
            </div>
          )}

          {/* Text Content */}
          <div className={`flex-1 flex flex-col ${alignClass}`}>
            {title && (
              <p
                className="flex items-center gap-2"
                style={{ color: title_color, fontSize: `${title_size}px`, fontWeight: weightMap[font_weight] || '600', fontStyle }}
              >
                {icon_enabled && renderIcon(icon_type, icon_color, icon_size)}
                {title}
              </p>
            )}
            {highlight_text && (
              <p
                style={{ color: highlight_color, fontSize: `${highlight_size}px`, fontWeight: weightMap[font_weight] || '700', fontStyle }}
              >
                {highlight_text}
              </p>
            )}
            {subtitle && (
              <p
                style={{ color: subtitle_color, fontSize: `${subtitle_size || 14}px`, fontWeight: weightMap[font_weight] || '500', fontStyle }}
              >
                {subtitle}
              </p>
            )}
            {code_text && (
              <p
                style={{ color: code_color, fontSize: `${code_size || 16}px`, fontWeight: weightMap[font_weight] || '700', fontStyle }}
              >
                {code_text}
              </p>
            )}
            {/* CTA Button */}
            {cta_enabled && cta_text && (
              <button
                className="mt-2 px-4 py-1.5 text-sm font-semibold rounded-full"
                style={{
                  backgroundColor: cta_style === 'filled' ? cta_color : 'transparent',
                  color: cta_text_color,
                  border: cta_style === 'outline' ? `2px solid ${cta_color}` : 'none'
                }}
              >
                {cta_text}
              </button>
            )}
            {/* Countdown Timer */}
            {timer_enabled && timer_end_datetime && (
              <div
                className="mt-2 flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: timer_color || '#FFFFFF' }}
              >
                <Clock className="w-3.5 h-3.5" />
                {timer_label || 'Ends in'} {getCountdownDisplay(timer_end_datetime)}
              </div>
            )}
          </div>

          {/* Center layout image below text */}
          {image_url && layout === 'center' && (
            <div className="mt-2">
              <img
                src={image_url}
                alt="Promo"
                className="w-20 h-20 object-cover rounded-xl"
              />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Live Preview */}
      <Card className="border-2 border-purple-300 bg-purple-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Eye className="w-4 h-4 text-purple-600" />
            Live Preview
          </CardTitle>
        </CardHeader>
        <CardContent>
          {renderPreview()}
        </CardContent>
      </Card>

      {/* Countdown Timer — always visible */}
      <div className="border-2 border-blue-300 rounded-lg p-4 space-y-3 bg-blue-50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4 text-blue-600" />
            <Label className="font-semibold text-blue-900">⏱ Countdown Timer</Label>
          </div>
          <Switch
            checked={!!config.timer_enabled}
            onCheckedChange={(checked) => setConfig({ ...config, timer_enabled: checked })}
          />
        </div>
        {config.timer_enabled && (
          <div className="space-y-3 pt-1">
            <div className="space-y-2">
              <Label>Deal Ends At</Label>
              <Input
                type="datetime-local"
                value={config.timer_end_datetime || ''}
                onChange={(e) => setConfig({ ...config, timer_end_datetime: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Timer Label</Label>
                <Input
                  value={config.timer_label || 'Ends in'}
                  onChange={(e) => setConfig({ ...config, timer_label: e.target.value })}
                  placeholder="Ends in"
                />
              </div>
              <div className="space-y-2">
                <Label>Timer Color</Label>
                <Input
                  type="color"
                  value={config.timer_color || '#FFFFFF'}
                  onChange={(e) => setConfig({ ...config, timer_color: e.target.value })}
                  className="w-full h-10"
                />
              </div>
            </div>
            {config.timer_end_datetime && (
              <p className="text-xs text-blue-700 font-medium bg-blue-100 rounded px-2 py-1">
                ⏱ Preview: {config.timer_label || 'Ends in'} {getCountdownDisplay(config.timer_end_datetime)}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Manual Tab Bar — avoids Radix Tabs nesting issues */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
        {['templates', 'content', 'elements', 'style'].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
              activeTab === tab ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {/* Templates Tab */}
        {activeTab === 'templates' && <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {PROMO_TEMPLATES.map((template) => (
              <button
                key={template.id}
                onClick={() => applyTemplate(template)}
                className="p-3 border-2 rounded-lg text-left hover:border-purple-400 transition"
              >
                <div
                  className="h-16 rounded-lg mb-2"
                  style={{ background: template.config.bg_gradient }}
                />
                <p className="text-sm font-semibold">{template.name}</p>
                <p className="text-xs text-gray-500">{template.preview}</p>
              </button>
            ))}
          </div>
        </div>}

        {/* Content Tab */}
        {activeTab === 'content' && <div className="space-y-4">
          {/* Image Upload */}
          <div className="space-y-2">
            <Label>Promo Image (Optional)</Label>
            {config.image_url ? (
              <div className="relative inline-block">
                <img
                  src={config.image_url}
                  alt="Promo"
                  className="w-24 h-24 object-cover rounded-xl"
                />
                <Button
                  size="sm"
                  variant="destructive"
                  className="absolute -top-2 -right-2 w-6 h-6 p-0 rounded-full"
                  onClick={() => setConfig({ ...config, image_url: '' })}
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
            ) : (
              <div>
                <Input
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={handleImageUpload}
                  disabled={uploading}
                  className="cursor-pointer"
                />
                {uploading && <p className="text-xs text-gray-500 mt-1">Uploading...</p>}
              </div>
            )}
            <p className="text-xs text-gray-500">Upload PNG, JPG, or WEBP image (recommended: 200x200px)</p>
          </div>

          {/* Text Alignment */}
          <div className="space-y-2">
            <Label>Text Alignment</Label>
            <div className="flex gap-2">
              {[
                { value: 'left', icon: AlignLeft, label: 'Left' },
                { value: 'center', icon: AlignCenter, label: 'Center' },
                { value: 'right', icon: AlignRight, label: 'Right' },
              ].map(opt => (
                <Button
                  key={opt.value}
                    variant={config.text_align === opt.value ? 'default' : 'outline'}
                    size="sm"
                    className="flex-1 flex items-center justify-center gap-1.5"
                    onClick={() => setConfig({ ...config, text_align: opt.value })}
                >
                  <opt.icon className="w-4 h-4" />
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Text Content */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Title</Label>
              <Input
                value={config.title || ''}
                onChange={(e) => setConfig({ ...config, title: e.target.value })}
                placeholder="e.g., Season Discount"
              />
            </div>
            <div className="space-y-2">
              <Label>Title Size (px)</Label>
              <Input
                type="number"
                value={config.title_size || 16}
                onChange={(e) => setConfig({ ...config, title_size: parseInt(e.target.value) || 16 })}
                min="12"
                max="32"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Highlight Text (Big Text)</Label>
              <Input
                value={config.highlight_text || ''}
                onChange={(e) => setConfig({ ...config, highlight_text: e.target.value })}
                placeholder="e.g., 50% OFF"
              />
            </div>
            <div className="space-y-2">
              <Label>Highlight Size (px)</Label>
              <Input
                type="number"
                value={config.highlight_size || 32}
                onChange={(e) => setConfig({ ...config, highlight_size: parseInt(e.target.value) || 32 })}
                min="18"
                max="48"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Subtitle</Label>
            <Input
              value={config.subtitle || ''}
              onChange={(e) => setConfig({ ...config, subtitle: e.target.value })}
              placeholder="e.g., Use Code"
            />
          </div>

          <div className="space-y-2">
            <Label>Promo Code (Optional)</Label>
            <Input
              value={config.code_text || ''}
              onChange={(e) => setConfig({ ...config, code_text: e.target.value })}
              placeholder='e.g., "SEASON01"'
            />
          </div>

          {/* Product on Deal */}
          <div className="border rounded-lg p-4 space-y-3 bg-orange-50 border-orange-200">
            <div className="flex items-center gap-2 mb-1">
              <Package className="w-4 h-4 text-orange-600" />
              <Label className="font-semibold text-orange-900">Product on Deal (Optional)</Label>
            </div>
            <p className="text-xs text-orange-700">Link a specific menu item — its image will auto-fill the banner</p>
            {menuItems.length > 0 ? (
              <Select
                value={config.linked_product_id || ''}
                onValueChange={(value) => {
                  const item = menuItems.find(i => i.id === value);
                  setConfig({
                    ...config,
                    linked_product_id: value,
                    linked_product_name: item?.name || '',
                    linked_product_price: item?.base_price ? `${item.base_price}` : '',
                    image_url: item?.image_url || config.image_url,
                    title: config.title || item?.name || '',
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a product..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={null}>No product linked</SelectItem>
                  {menuItems.map(item => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name} {item.base_price ? `— ${item.base_price}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-xs text-gray-500 italic">No menu items found. Add items in Menu Management first.</p>
            )}
            {config.linked_product_id && config.linked_product_name && (
              <div className="flex items-center gap-2 p-2 bg-white rounded border">
                {config.image_url && (
                  <img src={config.image_url} alt={config.linked_product_name} className="w-10 h-10 object-cover rounded" />
                )}
                <div>
                  <p className="text-sm font-semibold">{config.linked_product_name}</p>
                  {config.linked_product_price && (
                    <p className="text-xs text-gray-500">Price: {config.linked_product_price}</p>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-gray-400"
                  onClick={() => setConfig({ ...config, linked_product_id: '', linked_product_name: '', linked_product_price: '' })}
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
            )}
          </div>

          {/* Countdown Timer */}
          <div className="border rounded-lg p-4 space-y-3 bg-blue-50 border-blue-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-blue-600" />
                <Label className="font-semibold text-blue-900">Countdown Timer</Label>
              </div>
              <Switch
                checked={!!config.timer_enabled}
                onCheckedChange={(checked) => setConfig({ ...config, timer_enabled: checked })}
              />
            </div>
            {config.timer_enabled && (
              <div className="space-y-3 pt-1">
                <div className="space-y-2">
                  <Label>Deal Ends At</Label>
                  <Input
                    type="datetime-local"
                    value={config.timer_end_datetime || ''}
                    onChange={(e) => setConfig({ ...config, timer_end_datetime: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Timer Label</Label>
                    <Input
                      value={config.timer_label || 'Ends in'}
                      onChange={(e) => setConfig({ ...config, timer_label: e.target.value })}
                      placeholder="Ends in"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Timer Color</Label>
                    <Input
                      type="color"
                      value={config.timer_color || '#FFFFFF'}
                      onChange={(e) => setConfig({ ...config, timer_color: e.target.value })}
                      className="w-full h-10"
                    />
                  </div>
                </div>
                {config.timer_end_datetime && (
                  <p className="text-xs text-blue-700 font-medium">
                    ⏱ Preview: {config.timer_label || 'Ends in'} {getCountdownDisplay(config.timer_end_datetime)}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>}

        {/* Elements Tab */}
        {activeTab === 'elements' && <div className="space-y-4">
          {/* Badge Section */}
          <div className="border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="font-semibold">Badge / Label</Label>
              <Switch
                checked={config.badge_enabled}
                onCheckedChange={(checked) => setConfig({ ...config, badge_enabled: checked })}
              />
            </div>
            {config.badge_enabled && (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Badge Text</Label>
                    <Input
                      value={config.badge_text || 'NEW'}
                      onChange={(e) => setConfig({ ...config, badge_text: e.target.value })}
                      placeholder="NEW, HOT, SALE"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Position</Label>
                    <Select
                      value={config.badge_position || 'top-right'}
                      onValueChange={(value) => setConfig({ ...config, badge_position: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="top-left">Top Left</SelectItem>
                        <SelectItem value="top-right">Top Right</SelectItem>
                        <SelectItem value="bottom-left">Bottom Left</SelectItem>
                        <SelectItem value="bottom-right">Bottom Right</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Badge Color</Label>
                    <Input
                      type="color"
                      value={config.badge_color || '#EF4444'}
                      onChange={(e) => setConfig({ ...config, badge_color: e.target.value })}
                      className="w-full h-10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Text Color</Label>
                    <Input
                      type="color"
                      value={config.badge_text_color || '#FFFFFF'}
                      onChange={(e) => setConfig({ ...config, badge_text_color: e.target.value })}
                      className="w-full h-10"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Icon Section */}
          <div className="border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="font-semibold">Title Icon</Label>
              <Switch
                checked={config.icon_enabled}
                onCheckedChange={(checked) => setConfig({ ...config, icon_enabled: checked })}
              />
            </div>
            {config.icon_enabled && (
              <div className="space-y-3 pt-2">
                <div className="space-y-2">
                  <Label>Icon Type</Label>
                  <div className="grid grid-cols-5 gap-2">
                    {[
                      { id: 'fire', icon: Flame, label: 'Fire' },
                      { id: 'zap', icon: Zap, label: 'Zap' },
                      { id: 'star', icon: Star, label: 'Star' },
                      { id: 'gift', icon: Gift, label: 'Gift' },
                      { id: 'truck', icon: Truck, label: 'Truck' },
                      { id: 'clock', icon: Clock, label: 'Clock' },
                      { id: 'percent', icon: Percent, label: '%' },
                      { id: 'tag', icon: Tag, label: 'Tag' },
                      { id: 'heart', icon: Heart, label: 'Heart' },
                      { id: 'award', icon: Award, label: 'Award' }
                    ].map(({ id, icon: Icon, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setConfig({ ...config, icon_type: id })}
                        className={`p-2 border rounded-lg flex flex-col items-center gap-1 hover:bg-gray-100 ${config.icon_type === id ? 'border-purple-500 bg-purple-50' : ''}`}
                      >
                        <Icon className="w-5 h-5" />
                        <span className="text-[10px]">{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Icon Color</Label>
                    <Input
                      type="color"
                      value={config.icon_color || '#FFEB3B'}
                      onChange={(e) => setConfig({ ...config, icon_color: e.target.value })}
                      className="w-full h-10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Icon Size: {config.icon_size || 24}px</Label>
                    <Input
                      type="range"
                      min="16"
                      max="40"
                      value={config.icon_size || 24}
                      onChange={(e) => setConfig({ ...config, icon_size: parseInt(e.target.value) })}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* CTA Button Section */}
          <div className="border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="font-semibold">Call-to-Action Button</Label>
              <Switch
                checked={config.cta_enabled}
                onCheckedChange={(checked) => setConfig({ ...config, cta_enabled: checked })}
              />
            </div>
            {config.cta_enabled && (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Button Text</Label>
                    <Input
                      value={config.cta_text || 'Order Now'}
                      onChange={(e) => setConfig({ ...config, cta_text: e.target.value })}
                      placeholder="Order Now, Shop, etc."
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Style</Label>
                    <Select
                      value={config.cta_style || 'filled'}
                      onValueChange={(value) => setConfig({ ...config, cta_style: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="filled">Filled</SelectItem>
                        <SelectItem value="outline">Outline</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Button Color</Label>
                    <Input
                      type="color"
                      value={config.cta_color || '#FFFFFF'}
                      onChange={(e) => setConfig({ ...config, cta_color: e.target.value })}
                      className="w-full h-10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Text Color</Label>
                    <Input
                      type="color"
                      value={config.cta_text_color || '#EC4899'}
                      onChange={(e) => setConfig({ ...config, cta_text_color: e.target.value })}
                      className="w-full h-10"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Border Section */}
          <div className="border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="font-semibold">Banner Border</Label>
              <Switch
                checked={config.border_enabled}
                onCheckedChange={(checked) => setConfig({ ...config, border_enabled: checked })}
              />
            </div>
            {config.border_enabled && (
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="space-y-2">
                  <Label>Border Color</Label>
                  <Input
                    type="color"
                    value={config.border_color || '#FFFFFF'}
                    onChange={(e) => setConfig({ ...config, border_color: e.target.value })}
                    className="w-full h-10"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Border Width: {config.border_width || 2}px</Label>
                  <Input
                    type="range"
                    min="1"
                    max="6"
                    value={config.border_width || 2}
                    onChange={(e) => setConfig({ ...config, border_width: parseInt(e.target.value) })}
                  />
                </div>
              </div>
            )}
          </div>
        </div>}

        {/* Style Tab */}
        {activeTab === 'style' && <div className="space-y-4">
          {/* Template Colors Quick Picker */}
          <div className="border-2 border-purple-200 rounded-lg p-4 bg-purple-50">
            <Label className="text-base font-semibold mb-3 block text-purple-900">Quick Template Colors</Label>
            <div className="grid grid-cols-3 gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-auto py-2 flex flex-col gap-1"
                onClick={() => setConfig({ ...config, bg_color: '#EC4899', bg_gradient: 'linear-gradient(135deg, #EC4899 0%, #F472B6 100%)' })}
              >
                <div className="flex gap-1 w-full">
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#EC4899' }} />
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#F472B6' }} />
                </div>
                <span className="text-[10px]">Pink</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto py-2 flex flex-col gap-1"
                onClick={() => setConfig({ ...config, bg_color: '#EF4444', bg_gradient: 'linear-gradient(135deg, #EF4444 0%, #F97316 100%)' })}
              >
                <div className="flex gap-1 w-full">
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#EF4444' }} />
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#F97316' }} />
                </div>
                <span className="text-[10px]">Red</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto py-2 flex flex-col gap-1"
                onClick={() => setConfig({ ...config, bg_color: '#10B981', bg_gradient: 'linear-gradient(135deg, #10B981 0%, #34D399 100%)' })}
              >
                <div className="flex gap-1 w-full">
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#10B981' }} />
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#34D399' }} />
                </div>
                <span className="text-[10px]">Green</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto py-2 flex flex-col gap-1"
                onClick={() => setConfig({ ...config, bg_color: '#8B5CF6', bg_gradient: 'linear-gradient(135deg, #8B5CF6 0%, #A78BFA 100%)' })}
              >
                <div className="flex gap-1 w-full">
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#8B5CF6' }} />
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#A78BFA' }} />
                </div>
                <span className="text-[10px]">Purple</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto py-2 flex flex-col gap-1"
                onClick={() => setConfig({ ...config, bg_color: '#F59E0B', bg_gradient: 'linear-gradient(135deg, #F59E0B 0%, #FBBF24 100%)' })}
              >
                <div className="flex gap-1 w-full">
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#F59E0B' }} />
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#FBBF24' }} />
                </div>
                <span className="text-[10px]">Orange</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto py-2 flex flex-col gap-1"
                onClick={() => setConfig({ ...config, bg_color: '#3B82F6', bg_gradient: 'linear-gradient(135deg, #3B82F6 0%, #60A5FA 100%)' })}
              >
                <div className="flex gap-1 w-full">
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#3B82F6' }} />
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#60A5FA' }} />
                </div>
                <span className="text-[10px]">Blue</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto py-2 flex flex-col gap-1"
                onClick={() => setConfig({ ...config, bg_color: '#FFD700', bg_gradient: 'linear-gradient(135deg, #FFD700 0%, #FF6B00 100%)' })}
              >
                <div className="flex gap-1 w-full">
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#FFD700' }} />
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#FF6B00' }} />
                </div>
                <span className="text-[10px]">Gold</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto py-2 flex flex-col gap-1"
                onClick={() => setConfig({ ...config, bg_color: '#06C167', bg_gradient: 'linear-gradient(135deg, #06C167 0%, #00AA55 100%)' })}
              >
                <div className="flex gap-1 w-full">
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#06C167' }} />
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#00AA55' }} />
                </div>
                <span className="text-[10px]">Emerald</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto py-2 flex flex-col gap-1"
                onClick={() => setConfig({ ...config, bg_color: '#1E3A8A', bg_gradient: 'linear-gradient(135deg, #1E3A8A 0%, #3B82F6 100%)' })}
              >
                <div className="flex gap-1 w-full">
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#1E3A8A' }} />
                  <div className="w-6 h-6 rounded" style={{ backgroundColor: '#3B82F6' }} />
                </div>
                <span className="text-[10px]">Navy</span>
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Layout</Label>
            <Select
              value={config.layout || 'image-left'}
              onValueChange={(value) => setConfig({ ...config, layout: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="image-left">Image Left</SelectItem>
                <SelectItem value="image-right">Image Right</SelectItem>
                <SelectItem value="center">Centered</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Background Color</Label>
              <div className="flex gap-2">
                <Input
                  type="color"
                  value={config.bg_color || '#EC4899'}
                  onChange={(e) => {
                    const color = e.target.value;
                    setConfig({
                      ...config,
                      bg_color: color,
                      bg_gradient: `linear-gradient(135deg, ${color} 0%, ${lightenColor(color, 20)} 100%)`
                    });
                  }}
                  className="w-14 h-10"
                />
                <Input
                  value={config.bg_color || '#EC4899'}
                  onChange={(e) => {
                    const color = e.target.value;
                    setConfig({
                      ...config,
                      bg_color: color,
                      bg_gradient: `linear-gradient(135deg, ${color} 0%, ${lightenColor(color, 20)} 100%)`
                    });
                  }}
                  placeholder="#EC4899"
                  className="flex-1"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Background Opacity: {config.bg_opacity || 100}%</Label>
              <Input
                type="range"
                min="0"
                max="100"
                value={config.bg_opacity || 100}
                onChange={(e) => setConfig({ ...config, bg_opacity: parseInt(e.target.value) })}
              />
            </div>
            <div className="space-y-2">
              <Label>Border Radius (px)</Label>
              <Input
                type="number"
                value={config.border_radius || 20}
                onChange={(e) => setConfig({ ...config, border_radius: parseInt(e.target.value) || 20 })}
                min="0"
                max="32"
              />
            </div>
            </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Title Color</Label>
              <Input
                type="color"
                value={config.title_color || '#FFFFFF'}
                onChange={(e) => setConfig({ ...config, title_color: e.target.value })}
                className="w-full h-10"
              />
            </div>
            <div className="space-y-2">
              <Label>Highlight Color</Label>
              <Input
                type="color"
                value={config.highlight_color || '#FFEB3B'}
                onChange={(e) => setConfig({ ...config, highlight_color: e.target.value })}
                className="w-full h-10"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Subtitle Color</Label>
              <Input
                type="color"
                value={config.subtitle_color || '#FFFFFF'}
                onChange={(e) => setConfig({ ...config, subtitle_color: e.target.value })}
                className="w-full h-10"
              />
            </div>
            <div className="space-y-2">
              <Label>Subtitle Size (px)</Label>
              <Input
                type="number"
                value={config.subtitle_size || 14}
                onChange={(e) => setConfig({ ...config, subtitle_size: parseInt(e.target.value) || 14 })}
                min="10"
                max="24"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Code Color</Label>
              <Input
                type="color"
                value={config.code_color || '#FFFFFF'}
                onChange={(e) => setConfig({ ...config, code_color: e.target.value })}
                className="w-full h-10"
              />
            </div>
            <div className="space-y-2">
              <Label>Code Size (px)</Label>
              <Input
                type="number"
                value={config.code_size || 16}
                onChange={(e) => setConfig({ ...config, code_size: parseInt(e.target.value) || 16 })}
                min="12"
                max="28"
              />
            </div>
          </div>

          {/* Text Alignment & Font Style */}
          <div className="border-2 border-gray-200 rounded-lg p-4 space-y-3 bg-gray-50">
            <Label className="font-semibold text-gray-900">Text Alignment & Font Style</Label>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Text Alignment</Label>
                <Select
                  value={config.text_align || 'left'}
                  onValueChange={(value) => setConfig({ ...config, text_align: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="left">Left</SelectItem>
                    <SelectItem value="center">Center</SelectItem>
                    <SelectItem value="right">Right</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Font Weight</Label>
                <Select
                  value={config.font_weight || 'normal'}
                  onValueChange={(value) => setConfig({ ...config, font_weight: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="semibold">Semibold</SelectItem>
                    <SelectItem value="bold">Bold</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <Label>Italic Text</Label>
              <Switch
                checked={!!config.font_italic}
                onCheckedChange={(checked) => setConfig({ ...config, font_italic: checked })}
              />
            </div>
          </div>
        </div>}
      </div>

      {/* Save Button */}
      <div className="flex justify-end gap-3 pt-4 border-t">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={handleSave} className="bg-purple-600 hover:bg-purple-700">
          <Sparkles className="w-4 h-4 mr-2" />
          Save Promo Banner
        </Button>
      </div>
    </div>
  );
}

// Helper function to lighten a color
function lightenColor(hex, percent) {
  const num = parseInt(hex.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = (num >> 16) + amt;
  const G = ((num >> 8) & 0x00FF) + amt;
  const B = (num & 0x0000FF) + amt;
  return '#' + (
    0x1000000 +
    (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 +
    (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 +
    (B < 255 ? (B < 1 ? 0 : B) : 255)
  ).toString(16).slice(1);
}