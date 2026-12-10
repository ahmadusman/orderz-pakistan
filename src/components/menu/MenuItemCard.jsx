import { toast } from '@/lib/dialogs';
import React, { useState, useMemo } from 'react';
import { createPageUrl } from '@/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useWebMenuTheme } from '@/components/theme/WebMenuThemeProvider';
import { Star, ShoppingCart, Plus, Phone, Heart, Share2, Clock, Flame, AlertCircle } from 'lucide-react';

// One menu-item card, shared by the featured / special-offers / category grids
// of the classic customer menu. Extracted verbatim from CustomerMenu.jsx so
// the default render stays pixel-identical, with the SpacingCard / item-info
// controls wired to the active --of-* tokens:
//   • padding: vertical grid card = var(--of-card-padding) (default 12px = the
//     classic p-3); list/compact cards = calc(token + 4px) (default 16px = p-4).
//   • shadow: only when card_shadow is on — the token carries the
//     shadow_intensity level mapped in themeBridge.
//   • border: only when card_border_style is 'solid'.
//   • meta row: prep time / calories / allergens chips, opt-in via
//     show_prep_time / show_calories (registry default false) and
//     show_allergens (registry default true).
const MenuItemCard = React.memo(({ item, designConfig, currency, onClick, showStar = false, showDiscount = false, vendorId, vendorName, compact = false, isStoreClosed, orderingDisabled = false, vertical = false }) => {
  const [showShareDialog, setShowShareDialog] = useState(false);
  // badge_style comes from the active theme (default 'tag' = today's rectangular badge).
  const { theme: cardTheme } = useWebMenuTheme();
  const badgeStyle = cardTheme?.badge_style || 'tag';
  // Item image corner — honours image_shape (circle/square) and falls back to
  // card_border_radius for "rounded", matching FeaturedItemCard's behaviour
  // instead of a hardcoded rounded-xl.
  const imageRadius = designConfig.image_shape === 'circle'
    ? '50%'
    : designConfig.image_shape === 'square'
      ? '4px'
      : `${designConfig.card_border_radius || 12}px`;

  // Opt-in card effects (SpacingCard). Absent keys keep today's borderless,
  // shadow-less card exactly.
  const cardEffects = {
    ...(designConfig.card_shadow === true ? { boxShadow: 'var(--of-shadow-card)' } : {}),
    ...(designConfig.card_border_style === 'solid' ? { border: 'var(--of-border-width) solid var(--of-color-card-border)' } : {}),
  };

  // Calculate display price
  const displayPrice = useMemo(() => {
    let basePrice = item.base_price;

    // Apply discount if item has one
    if (item.has_discount && item.discount_value > 0) {
      if (item.discount_type === 'percentage') {
        basePrice = basePrice - (basePrice * item.discount_value / 100);
      } else {
        basePrice = basePrice - item.discount_value;
      }
    }

    // Check for size_variations (new) or variations (old - backward compatibility)
    const variations = item.size_variations || item.variations || [];
    if (variations.length > 0) {
      // Use price_adjustment (new) or price (old) for backward compatibility
      const lowestVariationPrice = Math.min(...variations.map(v => v.price_adjustment !== undefined ? v.price_adjustment : (v.price || 0)));
      const totalPrice = basePrice + lowestVariationPrice;
      return {
        price: totalPrice,
        originalPrice: item.base_price + lowestVariationPrice,
        hasVariations: true,
        hasDiscount: item.has_discount && item.discount_value > 0
      };
    }
    return {
      price: basePrice,
      originalPrice: item.base_price,
      hasVariations: false,
      hasDiscount: item.has_discount && item.discount_value > 0
    };
  }, [item]);

  const handleShare = (platform) => {
    const menuUrl = `${window.location.origin}${createPageUrl('CustomerMenu')}?vendor=${vendorId}`;
    const itemName = item.name;
    const itemPrice = `${currency} ${displayPrice.price.toFixed(2)}`;
    const itemDescription = item.description || '';

    let shareText = `Check out *${itemName}* at ${vendorName || 'this restaurant'}! 🍽️\n\n`;
    if (itemDescription) {
      shareText += `${itemDescription}\n\n`;
    }

    if (displayPrice.hasDiscount) {
      shareText += `🔥 *SPECIAL OFFER* 🔥\n`;
      shareText += `💰 Was: ${currency} ${displayPrice.originalPrice.toFixed(2)}\n`;
      shareText += `💰 Now: ${displayPrice.hasVariations ? 'Starting from ' : ''}${itemPrice}\n`;
      if (item.discount_type === 'percentage') {
        shareText += `🎉 Save ${item.discount_value}%!\n\n`;
      } else {
        shareText += `🎉 Save ${currency} ${item.discount_value}!\n\n`;
      }
    } else {
      shareText += `💰 Price: ${displayPrice.hasVariations ? 'Starting from ' : ''}${itemPrice}\n\n`;
    }

    shareText += `Order now: ${menuUrl}`;

    if (platform === 'whatsapp') {
      const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
      window.open(whatsappUrl, '_blank');
    } else if (platform === 'facebook') {
      const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(menuUrl)}&quote=${encodeURIComponent(`Check out ${itemName} at ${vendorName || 'this restaurant'}! ${displayPrice.hasDiscount ? `Special offer - now only ${itemPrice}!` : `Price: ${displayPrice.hasVariations ? 'Starting from ' : ''}${itemPrice}`}`)}`;
      window.open(facebookUrl, '_blank', 'width=600,height=400');
    }

    setShowShareDialog(false);
  };

  const handleCopyLink = () => {
    const menuUrl = `${window.location.origin}${createPageUrl('CustomerMenu')}?vendor=${vendorId}`;
    navigator.clipboard.writeText(menuUrl);
    toast.success('Menu link copied to clipboard!');
    setShowShareDialog(false);
  };

  // Shared pieces so the horizontal (list) and vertical (grid) layouts stay in sync.
  const textContent = (
    <>
      {badgeStyle !== 'none' && (item.is_halal || item.is_vege || (designConfig.show_most_liked_badge === true && showStar)) && (
        <div className="flex flex-wrap gap-1 mb-0.5">
          {designConfig.show_halal_badge !== false && item.is_halal && <Badge className={`bg-green-600 text-white text-[10px] px-1.5 py-0 h-4 ${badgeStyle === 'pill' ? 'rounded-full' : ''}`}>HALAL</Badge>}
          {designConfig.show_vege_badge !== false && item.is_vege && <Badge className={`bg-emerald-500 text-white text-[10px] px-1.5 py-0 h-4 ${badgeStyle === 'pill' ? 'rounded-full' : ''}`}>VEGE</Badge>}
          {designConfig.show_most_liked_badge === true && showStar && <Star className="w-3 h-3 text-orange-500 fill-current" />}
        </div>
      )}
      <h4 className="font-semibold text-gray-900 leading-snug" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.875)' }}>{item.name}</h4>
      <div className="flex items-center gap-1.5">
        {displayPrice.hasDiscount && (
          <span className="line-through text-gray-400" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.75)', fontWeight: 'var(--of-font-weight-body, 400)' }}>
            {currency} {displayPrice.originalPrice.toFixed(2)}
          </span>
        )}
        <span className={`font-semibold ${displayPrice.hasDiscount ? 'text-green-600' : 'text-gray-800'}`} style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.875)' }}>
          {displayPrice.hasVariations && <span style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.75)', fontWeight: 'var(--of-font-weight-body, 400)' }}>From </span>}
          {currency} {displayPrice.price.toFixed(2)}
        </span>
        {displayPrice.hasDiscount && designConfig.show_discount_badge !== false && item.discount_type === 'percentage' && (
          <span className="text-[10px] bg-red-100 text-red-600 font-bold px-1 rounded">{item.discount_value}% off</span>
        )}
      </div>
      {designConfig.show_item_description !== false && item.description && (
        <p className="text-gray-500 line-clamp-2 leading-snug mt-0.5" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.75)', fontWeight: 'var(--of-font-weight-body, 400)' }}>{item.description}</p>
      )}
      {/* Prep time / calories / allergens meta row — opt-in chips (registry:
          prep_time & calories default false, allergens default true). */}
      {(designConfig.show_prep_time === true && item.preparation_time) ||
      (designConfig.show_calories === true && item.nutritional_info?.calories) ||
      (designConfig.show_allergens !== false && item.allergens?.length > 0) ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5" style={{ fontSize: 'calc(var(--of-text-base, 16px) * 0.6875)', fontWeight: 'var(--of-font-weight-body, 400)' }}>
          {designConfig.show_prep_time === true && item.preparation_time && (
            <span className="text-gray-500 inline-flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" />{item.preparation_time} min</span>
          )}
          {designConfig.show_calories === true && item.nutritional_info?.calories && (
            <span className="text-gray-500 inline-flex items-center gap-0.5"><Flame className="w-2.5 h-2.5" />{item.nutritional_info.calories} kcal</span>
          )}
          {designConfig.show_allergens !== false && item.allergens?.length > 0 && (
            <span className="text-gray-400 inline-flex items-center gap-0.5"><AlertCircle className="w-2.5 h-2.5" />{item.allergens.join(', ')}</span>
          )}
        </div>
      ) : null}
    </>
  );

  const imageEl = item.image_url ? (
    <img src={item.image_url} alt={item.name} loading="lazy" className="w-full h-full object-cover" />
  ) : (
    <div className="w-full h-full bg-gray-100 flex items-center justify-center text-gray-300">
      <ShoppingCart className="w-6 h-6" />
    </div>
  );

  const discountBadge = displayPrice.hasDiscount && designConfig.show_discount_badge !== false && (
    <div className="absolute top-1 left-1 bg-red-500 text-white text-[9px] font-bold px-1 py-0.5 rounded-full">
      {item.discount_type === 'percentage' ? `${item.discount_value}%` : `-${currency}${item.discount_value}`}
    </div>
  );

  // An unclaimed listing keeps its whole menu visible: the add button stays on
  // the card but is inert, so browsing is untouched and only ordering stops.
  // A closed store still hides it, as before.
  const addButton = !isStoreClosed && (
    <button
      disabled={orderingDisabled}
      aria-disabled={orderingDisabled}
      title={orderingDisabled ? 'Ordering unavailable' : undefined}
      className={`w-8 h-8 rounded-full flex items-center justify-center shadow-md flex-shrink-0 border-2 ${orderingDisabled ? 'cursor-not-allowed' : 'transition-transform hover:scale-110 active:scale-95'} ${designConfig.button_style === 'outline' ? 'border-current' : 'border-white'}`}
      style={orderingDisabled
        ? { backgroundColor: '#E5E7EB', color: '#9CA3AF', borderColor: '#E5E7EB' }
        : designConfig.button_style === 'outline'
          ? { backgroundColor: 'transparent', color: designConfig.primary_color || '#D70F64' }
          : { backgroundColor: designConfig.primary_color || '#D70F64', color: '#FFFFFF' }}
      onClick={(e) => { e.stopPropagation(); if (orderingDisabled) return; onClick(); }}
    >
      <Plus className={`w-4 h-4 ${designConfig.icon_style === 'solid' ? 'fill-current' : ''}`} />
    </button>
  );

  return (
    <>
      {designConfig.item_image_display === 'hide' ? (
        /* Text-only compact card — "text compact" item layout hides the image.
           Inline solid border replaces the divider bottom border when chosen. */
        <div
          className="relative flex items-center bg-white cursor-pointer hover:bg-gray-50 transition-colors group border-b border-gray-100"
          style={{ backgroundColor: designConfig.card_bg_color || '#FFFFFF', padding: 'calc(var(--of-card-padding, 12px) + 4px)', ...cardEffects }}
          onClick={onClick}
        >
          <div className="flex-1 min-w-0 flex flex-col gap-1">{textContent}</div>
          <div className="flex-shrink-0">{addButton}</div>
        </div>
      ) : vertical ? (
        /* Vertical grid card — image on top, text below (used for 2/3-column layouts) */
        <div
          className="relative flex flex-col bg-white cursor-pointer hover:bg-gray-50 transition-colors group h-full"
          style={{ backgroundColor: designConfig.card_bg_color || '#FFFFFF', padding: 'var(--of-card-padding, 12px)', ...cardEffects }}
          onClick={onClick}
        >
          <div className="relative w-full aspect-square overflow-hidden bg-gray-100" style={{ borderRadius: imageRadius }}>
            {imageEl}
            {discountBadge}
            <div className="absolute bottom-2 right-2">{addButton}</div>
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-1 mt-2">{textContent}</div>
        </div>
      ) : (
        /* UberEats-style horizontal list card (1-column) */
        <div
          className="relative flex items-center gap-4 bg-white cursor-pointer hover:bg-gray-50 transition-colors group"
          style={{ backgroundColor: designConfig.card_bg_color || '#FFFFFF', padding: 'calc(var(--of-card-padding, 12px) + 4px)', ...cardEffects }}
          onClick={onClick}
        >
          <div className="flex-1 min-w-0 flex flex-col gap-1">{textContent}</div>
          <div className="flex-shrink-0 relative" style={{ width: '96px', height: '96px' }}>
            <div className="w-full h-full overflow-hidden bg-gray-100" style={{ borderRadius: imageRadius }}>{imageEl}</div>
            {discountBadge}
            <div className="absolute -bottom-2 -right-2">{addButton}</div>
          </div>
        </div>
      )}

      {/* Share Dialog */}
      <Dialog open={showShareDialog} onOpenChange={setShowShareDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Share {item.name}</DialogTitle>
            <DialogDescription>
              Share this item with your friends or copy the menu link
            </DialogDescription>
          </DialogHeader>

          {item.image_url && (
            <img
              src={item.image_url}
              alt={item.name}
              className="w-full h-40 object-cover rounded-lg"
            />
          )}

          <div className="space-y-3">
            <Button
              className="w-full bg-green-600 hover:bg-green-700 flex items-center justify-center gap-2"
              onClick={() => handleShare('whatsapp')}
            >
              <Phone className="w-5 h-5" />
              Share on WhatsApp
            </Button>

            <Button
              className="w-full bg-blue-600 hover:bg-blue-700 flex items-center justify-center gap-2"
              onClick={() => handleShare('facebook')}
            >
              <Heart className="w-5 h-5" /> {/* Using heart for now, outline specified "Facebook" but not imported */}
              Share on Facebook
            </Button>

            <Button
              variant="outline"
              className="w-full flex items-center justify-center gap-2"
              onClick={handleCopyLink}
            >
              <Share2 className="w-4 h-4" />
              Copy Menu Link
            </Button>
          </div>

          <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-600">
            <p><strong>{item.name}</strong></p>
            {item.description && <p className="mt-1">{item.description}</p>}
            {displayPrice.hasDiscount && (
              <div className="mt-2 p-2 bg-red-50 rounded border border-red-200">
                <p className="text-red-600 font-bold text-sm">🔥 SPECIAL OFFER!</p>
                <p className="line-through text-gray-500">
                  Was: {currency} {displayPrice.originalPrice.toFixed(2)}
                </p>
                <p className="font-bold text-green-600">
                  Now: {displayPrice.hasVariations && 'Starting from '}
                  {currency} {displayPrice.price.toFixed(2)}
                </p>
              </div>
            )}
            {!displayPrice.hasDiscount && (
              <p className="font-bold mt-2" style={{ color: designConfig.primary_color || '#3B82F6' }}>
                {displayPrice.hasVariations && 'Starting from '}
                {currency} {displayPrice.price.toFixed(2)}
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
});

MenuItemCard.displayName = 'MenuItemCard';

export default MenuItemCard;