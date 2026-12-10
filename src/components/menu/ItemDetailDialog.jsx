import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { AlertCircle, Clock, Flame, Minus, Plus } from 'lucide-react';
import { UNCLAIMED_ORDERING_MESSAGE } from '@/lib/claimStatus';

// Readable foreground (black/white) for a hex background — used on solid
// coloured buttons/badges so text stays legible against the vendor's palette.
function readableFg(hex) {
  const h = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return '#FFFFFF';
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#000000' : '#FFFFFF';
}

export default function ItemDetailDialog({ item, currency, designConfig, onAddToCart, onClose, showDialog, isStoreClosed, orderingDisabled = false }) {
  const variations = item.size_variations || item.variations || [];
  const [selectedVariation, setSelectedVariation] = useState(variations[0] || null);
  const [selectedAddons, setSelectedAddons] = useState([]);
  const customizationGroups = item.customization_groups || [];
  const [selectedCustomizations, setSelectedCustomizations] = useState({});
  const preferences = item.preferences || [];
  const [selectedPreferences, setSelectedPreferences] = useState([]);
  // True from the instant Add to Cart is pressed until the dialog closes (or
  // the add is rejected and the button re-enables) — blocks double-taps.
  const [isAdding, setIsAdding] = useState(false);

  // Semantic colour tints — derived from the vendor's design_config so the
  // dialog (rendered in a Radix portal, OUTSIDE the menu's theme wrapper) still
  // matches the themed menu. Defaults reproduce today's red/green/primary.
  const dc = designConfig || {};
  const primary = dc.primary_color || '#3B82F6';
  const danger = dc.color_danger || '#DC2626';
  const success = dc.color_success || '#16A34A';
  const tint = (c) => ({
    bg: `color-mix(in srgb, ${c} 12%, #FFFFFF)`,
    border: `color-mix(in srgb, ${c} 30%, #FFFFFF)`,
    text: `color-mix(in srgb, ${c} 60%, #000000)`,
  });
  const dT = tint(danger);
  const sT = tint(success);
  const pT = tint(primary);

  useEffect(() => {
    const initialCustomizations = {};
    customizationGroups.forEach(group => {
      const defaultOption = group.options?.find(opt => opt.is_default);
      if (group.is_required && group.selection_type === 'single') {
        initialCustomizations[group.id] = defaultOption ? [defaultOption] : (group.options?.[0] ? [group.options[0]] : []);
      } else {
        initialCustomizations[group.id] = defaultOption ? [defaultOption] : [];
      }
    });
    setSelectedCustomizations(initialCustomizations);
  }, [item]);

  const handleCustomizationChange = (groupId, option, selectionType, groupObj) => {
    setSelectedCustomizations(prev => {
      const currentSelections = prev[groupId] || [];
      if (selectionType === 'single') return { ...prev, [groupId]: [option] };
      const isSelected = currentSelections.some(o => o.name === option.name);
      if (isSelected) return { ...prev, [groupId]: currentSelections.filter(o => o.name !== option.name) };
      if (groupObj.max_selections && currentSelections.length >= groupObj.max_selections) {
        toast.info(`You can only select up to ${groupObj.max_selections} options for ${groupObj.name}.`);
        return prev;
      }
      return { ...prev, [groupId]: [...currentSelections, option] };
    });
  };

  const toggleAddon = (addon) => {
    if (selectedAddons.find(a => a.name === addon.name)) {
      setSelectedAddons(selectedAddons.filter(a => a.name !== addon.name));
    } else {
      setSelectedAddons([...selectedAddons, addon]);
    }
  };

  let itemBasePrice = item.base_price;
  if (item.has_discount && item.discount_value > 0) {
    if (item.discount_type === 'percentage') {
      itemBasePrice = itemBasePrice - (itemBasePrice * item.discount_value / 100);
    } else {
      itemBasePrice = itemBasePrice - item.discount_value;
    }
    itemBasePrice = Math.max(0, itemBasePrice);
  }

  const variationPrice = selectedVariation?.price_adjustment !== undefined ? selectedVariation.price_adjustment : (selectedVariation?.price || 0);
  const customizationPrice = Object.values(selectedCustomizations).flat().reduce((sum, option) => sum + (option.price_adjustment || 0), 0);
  const preferencesPrice = selectedPreferences.reduce((sum, pref) => sum + (pref.price_adjustment || 0), 0);
  const totalPrice = itemBasePrice + variationPrice + customizationPrice + preferencesPrice + selectedAddons.reduce((sum, a) => sum + (a.price || 0), 0);

  const canAddToCart = customizationGroups.every(group => {
    if (!group.is_required) return true;
    return (selectedCustomizations[group.id] || []).length >= (group.min_selections || 1);
  });

  return (
    <Dialog open={showDialog} onOpenChange={onClose}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {item.name}
            {(isStoreClosed || orderingDisabled) && (
              <Badge style={{ background: danger, color: readableFg(danger) }}>
                {orderingDisabled ? 'Ordering Unavailable' : 'Store Closed'}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>{item.description}</DialogDescription>
        </DialogHeader>

        {orderingDisabled && (
          <div className="rounded-lg p-3" style={{ background: '#FEF3C7', border: '2px solid #FCD34D' }}>
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" style={{ color: '#B45309' }} />
              <p className="text-sm font-semibold" style={{ color: '#78350F' }}>{UNCLAIMED_ORDERING_MESSAGE}</p>
            </div>
          </div>
        )}

        {isStoreClosed && !orderingDisabled && (
          <div className="rounded-lg p-3" style={{ background: dT.bg, border: `2px solid ${dT.border}` }}>
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5" style={{ color: danger }} />
              <div>
                <p className="font-semibold" style={{ color: dT.text }}>Store Currently Closed</p>
                <p className="text-sm" style={{ color: dT.text }}>You can view items but cannot add to cart</p>
              </div>
            </div>
          </div>
        )}

        {item.image_url && <img src={item.image_url} alt={item.name} loading="lazy" className="w-full h-48 object-cover rounded-lg" />}

        {(dc.show_prep_time === true && item.preparation_time) || (dc.show_calories === true && item.nutritional_info?.calories) ? (
          <div className="flex flex-wrap gap-3 text-sm text-gray-500">
            {dc.show_prep_time === true && item.preparation_time && (
              <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4" />{item.preparation_time} min</span>
            )}
            {dc.show_calories === true && item.nutritional_info?.calories && (
              <span className="inline-flex items-center gap-1"><Flame className="w-4 h-4" />{item.nutritional_info.calories} cal</span>
            )}
          </div>
        ) : null}

        {dc.show_allergens !== false && item.allergens && item.allergens.length > 0 && (
          <div className="rounded-lg p-3" style={{ background: dT.bg, border: `2px solid ${dT.border}` }}>
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: danger }} />
              <div>
                <p className="font-semibold text-sm" style={{ color: dT.text }}>Allergen Information</p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {item.allergens.map((allergen, idx) => <Badge key={idx} className="text-xs" style={{ background: dT.bg, color: dT.text }}>{allergen}</Badge>)}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {variations.length > 0 && (
            <div className="space-y-2">
              <Label className="font-semibold">Size:</Label>
              <div className="grid grid-cols-2 gap-2">
                {variations.map((v, idx) => {
                  const vPrice = v.price_adjustment !== undefined ? v.price_adjustment : (v.price || 0);
                  const vSelected = selectedVariation?.name === v.name;
                  return (
                    <Button key={idx} variant={vSelected ? 'default' : 'outline'} size="sm"
                      onClick={() => setSelectedVariation(v)}
                      style={vSelected ? { backgroundColor: primary, color: readableFg(primary) } : {}}>
                      {v.name} {vPrice !== 0 && `(${vPrice > 0 ? '+' : ''}${currency} ${Math.abs(vPrice).toFixed(2)})`}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          {customizationGroups.map((group) => (
            <div key={group.id} className="space-y-2 rounded-lg p-3" style={{ background: pT.bg, border: `2px solid ${pT.border}` }}>
              <div className="flex items-center justify-between">
                <Label className="font-semibold" style={{ color: pT.text }}>{group.name}{group.is_required && <span className="ml-1" style={{ color: danger }}>*</span>}</Label>
                <Badge variant="secondary" className="text-xs">{group.selection_type === 'single' ? 'Choose 1' : `Choose ${group.min_selections || 0}-${group.max_selections || 'many'}`}</Badge>
              </div>
              <div className="space-y-2">
                {group.options?.map((option, optIdx) => {
                  const isSelected = (selectedCustomizations[group.id] || []).some(o => o.name === option.name);
                  return (
                    <button key={optIdx} onClick={() => handleCustomizationChange(group.id, option, group.selection_type, group)}
                      className="w-full flex items-center justify-between p-3 rounded-lg border-2 transition"
                      style={isSelected ? { borderColor: primary, background: pT.bg } : { borderColor: '#E5E7EB', background: '#FFFFFF' }}>
                      <div className="flex items-center gap-3">
                        <div className={`w-5 h-5 rounded ${group.selection_type === 'single' ? 'rounded-full' : ''} border-2 flex items-center justify-center`} style={isSelected ? { background: primary, borderColor: primary } : { borderColor: '#D1D5DB' }}>
                          {isSelected && <div className={`${group.selection_type === 'single' ? 'w-2 h-2 rounded-full' : 'w-3 h-3'} bg-white`}></div>}
                        </div>
                        <span className="font-medium text-sm">{option.name}</span>
                      </div>
                      {option.price_adjustment !== 0 && <span className="text-sm font-semibold text-gray-700">{option.price_adjustment > 0 ? '+' : ''}{currency} {Math.abs(option.price_adjustment || 0).toFixed(2)}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {preferences.length > 0 && (
            <div className="space-y-2 rounded-lg p-3" style={{ background: sT.bg, border: `2px solid ${sT.border}` }}>
              <Label className="font-semibold" style={{ color: sT.text }}>Preferences:</Label>
              <div className="flex flex-wrap gap-2">
                {preferences.map((pref, idx) => {
                  const isSelected = selectedPreferences.find(p => p.name === pref.name);
                  return (
                    <button key={idx} onClick={() => isSelected ? setSelectedPreferences(selectedPreferences.filter(p => p.name !== pref.name)) : setSelectedPreferences([...selectedPreferences, pref])}
                      className="px-3 py-2 rounded-lg text-sm font-medium transition border-2"
                      style={isSelected ? { background: success, color: readableFg(success), borderColor: success } : { background: '#FFFFFF', color: '#374151', borderColor: sT.border }}>
                      {pref.name}{pref.price_adjustment > 0 && ` (+${currency} ${pref.price_adjustment.toFixed(2)})`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {item.addons && item.addons.length > 0 && (
            <div className="space-y-2">
              <Label className="font-semibold">Add-ons:</Label>
              {item.addons.map((addon, idx) => (
                <div key={idx} className="flex items-center justify-between p-2 border rounded">
                  <span className="text-sm">{addon.name} (+{currency} {addon.price})</span>
                  <Button size="sm" variant={selectedAddons.find(a => a.name === addon.name) ? 'default' : 'outline'}
                    onClick={() => toggleAddon(addon)}
                    style={selectedAddons.find(a => a.name === addon.name) ? { backgroundColor: primary, color: readableFg(primary) } : {}}>
                    {selectedAddons.find(a => a.name === addon.name) ? <Minus className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                  </Button>
                </div>
              ))}
            </div>
          )}

          {!canAddToCart && (
            <div className="rounded-lg p-3 text-sm" style={{ background: dT.bg, border: `1px solid ${dT.border}`, color: dT.text }}>
              <AlertCircle className="w-4 h-4 inline mr-2" />
              Please select all required options
            </div>
          )}

          <div className="flex justify-between items-center pt-4 border-t">
            <span className="font-bold">Total:</span>
            <span className="text-xl font-bold" style={{ color: primary }}>{currency} {totalPrice.toFixed(2)}</span>
          </div>

          <Button className="w-full"
            onClick={() => {
              // Double-tap guard: the button disables the instant it is
              // pressed, so a fast second tap cannot add a duplicate.
              if (isAdding) return;
              setIsAdding(true);
              const customizationsForCart = Object.entries(selectedCustomizations).flatMap(([groupId, options]) =>
                options.map(opt => ({ group: customizationGroups.find(g => g.id === groupId)?.name, ...opt }))
              );
              onAddToCart(item, selectedVariation, [...customizationsForCart, ...selectedPreferences, ...selectedAddons]);
              // The parent closes this dialog on a successful add. If it is
              // still open shortly after (add rejected, e.g. scheduling
              // required), re-enable so the customer can retry.
              setTimeout(() => setIsAdding(false), 500);
            }}
            style={{ backgroundColor: primary, color: readableFg(primary) }}
            disabled={!canAddToCart || isStoreClosed || orderingDisabled || isAdding}>
            {orderingDisabled
              ? <><Clock className="w-4 h-4 mr-2" />Ordering Unavailable</>
              : isStoreClosed
                ? <><Clock className="w-4 h-4 mr-2" />Store Closed</>
                : isAdding
                  ? <><Plus className="w-4 h-4 mr-2" />Adding…</>
                  : <><Plus className="w-4 h-4 mr-2" />Add to Cart</>}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}