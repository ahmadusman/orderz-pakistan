import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Plus, CheckCircle, AlertCircle } from 'lucide-react';

// Shared POS-style item customization dialog for the waiter tablet: variations,
// customization groups (min/max enforced) and add-ons. Selections only — the
// server prices every line from stored menu data.
export default function ItemCustomizationDialog({
  item,
  currency = '$',
  onAddToCart,
  onClose,
  contentClassName = 'max-w-md',
}) {
  // Variations arrive in two shapes: the waiter payload projects
  // size_variations into { name, price } up front; other surfaces (POS) hand
  // the raw stored size_variations ({ name, price_adjustment }) through.
  // Normalize once so every caller prices identically: a variation ADJUSTS
  // the base price, options and addons stack on top — mirroring the server's
  // expectedLineSubtotal exactly.
  const variations =
    item.variations && item.variations.length > 0
      ? item.variations
      : (item.size_variations || []).map(
          (v) => ({ name: v.name, price: v.price_adjustment || 0 })
        );
  const [selectedVariation, setSelectedVariation] = useState(variations[0] || null);
  const [selectedAddons, setSelectedAddons] = useState([]);
  const customizationGroups = item.customization_groups || [];
  const [selectedCustomizations, setSelectedCustomizations] = useState({});

  const money = (v) => `${currency} ${(Number(v) || 0).toFixed(2)}`;

  useEffect(() => {
    const initialCustomizations = {};
    customizationGroups.forEach((group) => {
      const defaultOption = group.options?.find((opt) => opt.is_default);
      if (group.is_required && group.selection_type === 'single') {
        initialCustomizations[group.id] = defaultOption ? [defaultOption] : (group.options?.[0] ? [group.options[0]] : []);
      } else {
        initialCustomizations[group.id] = defaultOption ? [defaultOption] : [];
      }
    });
    setSelectedCustomizations(initialCustomizations);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  const handleCustomizationChange = (groupId, option, selectionType) => {
    setSelectedCustomizations((prev) => {
      const currentSelections = prev[groupId] || [];
      if (selectionType === 'single') {
        return { ...prev, [groupId]: [option] };
      }
      const isSelected = currentSelections.some((o) => o.name === option.name);
      if (isSelected) {
        const group = customizationGroups.find((g) => g.id === groupId);
        if (group && group.min_selections && currentSelections.length <= group.min_selections) {
          return prev;
        }
        return { ...prev, [groupId]: currentSelections.filter((o) => o.name !== option.name) };
      }
      const group = customizationGroups.find((g) => g.id === groupId);
      if (group && group.max_selections && currentSelections.length >= group.max_selections) {
        return prev;
      }
      return { ...prev, [groupId]: [...currentSelections, option] };
    });
  };

  const toggleAddon = (addon) => {
    if (selectedAddons.find((a) => a.name === addon.name)) {
      setSelectedAddons(selectedAddons.filter((a) => a.name !== addon.name));
    } else {
      setSelectedAddons([...selectedAddons, addon]);
    }
  };

  const getBaseDisplayPrice = () => {
    if (variations.length > 0) {
      const lowestVariationPrice = Math.min(...variations.map((v) => v.price));
      return item.base_price + lowestVariationPrice;
    }
    return item.base_price;
  };

  const baseDisplayPrice = getBaseDisplayPrice();
  const hasVariations = variations.length > 0;

  const customizationPrice = Object.values(selectedCustomizations)
    .flat()
    .reduce((sum, option) => sum + (option.price_adjustment || 0), 0);

  const totalPrice =
    item.base_price +
    (selectedVariation?.price || 0) +
    customizationPrice +
    selectedAddons.reduce((sum, a) => sum + (a.price || 0), 0);

  const canAddToCart = customizationGroups.every((group) => {
    if (!group.is_required) return true;
    const selections = selectedCustomizations[group.id] || [];
    return (
      selections.length >= (group.min_selections || 1) &&
      selections.length <= (group.max_selections || selections.length + 1)
    );
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className={`${contentClassName} max-h-[90vh] overflow-y-auto`}>
        <DialogHeader>
          <DialogTitle className="text-xl">{item.name}</DialogTitle>
          {item.description && <DialogDescription className="text-base">{item.description}</DialogDescription>}
        </DialogHeader>

        {item.image_url && (
          <img src={item.image_url} alt={item.name} className="w-full h-48 object-cover rounded-lg" />
        )}

        <div className="space-y-6">
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">{hasVariations ? 'Starting From:' : 'Base Price:'}</span>
              <span className="text-lg font-bold text-blue-600">
                {hasVariations && <span className="text-sm font-normal mr-1">From</span>}
                {money(baseDisplayPrice)}
              </span>
            </div>
          </div>

          {variations.length > 0 && (
            <div className="space-y-3">
              <Label className="text-base font-semibold">Select Size/Variation:</Label>
              <div className="grid grid-cols-2 gap-3">
                {variations.map((v) => (
                  <Button
                    key={v.name}
                    variant={selectedVariation?.name === v.name ? 'default' : 'outline'}
                    className={`h-auto py-4 flex flex-col items-start ${
                      selectedVariation?.name === v.name ? 'ring-2 ring-blue-500' : ''
                    }`}
                    onClick={() => setSelectedVariation(v)}
                  >
                    <span className="font-semibold text-sm">{v.name}</span>
                    <span className="text-xs mt-1">+{money(v.price)}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}

          {customizationGroups.length > 0 &&
            customizationGroups.map((group) => (
              <div key={group.id} className="space-y-3 border-2 border-indigo-200 rounded-lg p-4 bg-indigo-50">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-semibold text-indigo-900">
                    {group.name}
                    {group.is_required && <span className="text-red-600 ml-1">*</span>}
                  </Label>
                  <Badge variant="secondary" className="text-xs">
                    {group.selection_type === 'single'
                      ? 'Choose 1'
                      : group.min_selections === group.max_selections && group.min_selections > 1
                      ? `Choose ${group.min_selections}`
                      : `Choose ${group.min_selections || 0}-${group.max_selections || 'Many'}`}
                  </Badge>
                </div>
                <div className="space-y-2">
                  {group.options?.map((option, optIdx) => {
                    const isSelected = (selectedCustomizations[group.id] || []).some((o) => o.name === option.name);
                    return (
                      <button
                        key={optIdx}
                        onClick={() => handleCustomizationChange(group.id, option, group.selection_type)}
                        className={`w-full flex items-center justify-between p-3 rounded-lg border-2 transition ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-100'
                            : 'border-gray-200 bg-white hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-5 h-5 rounded ${group.selection_type === 'single' ? 'rounded-full' : ''} border-2 flex items-center justify-center ${
                              isSelected ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300'
                            }`}
                          >
                            {isSelected && <CheckCircle className="w-4 h-4 text-white" />}
                          </div>
                          <span className="font-medium text-sm">{option.name}</span>
                        </div>
                        {option.price_adjustment !== 0 && (
                          <span className="text-sm font-semibold text-gray-700">
                            {option.price_adjustment > 0 ? '+' : ''}
                            {money(Math.abs(option.price_adjustment || 0))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

          {item.addons && item.addons.length > 0 && (
            <div className="space-y-3">
              <Label className="text-base font-semibold">Add-ons (Optional):</Label>
              <div className="space-y-2">
                {item.addons.map((addon) => {
                  const isSelected = selectedAddons.find((a) => a.name === addon.name);
                  return (
                    <button
                      key={addon.name}
                      className={`w-full flex items-center justify-between p-4 border-2 rounded-lg transition ${
                        isSelected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                      }`}
                      onClick={() => toggleAddon(addon)}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                            isSelected ? 'bg-blue-600 border-blue-600' : 'border-gray-300'
                          }`}
                        >
                          {isSelected && <CheckCircle className="w-4 h-4 text-white" />}
                        </div>
                        <span className="font-medium text-sm">{addon.name}</span>
                      </div>
                      <span className="text-sm font-semibold text-gray-700">+{money(addon.price)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!canAddToCart && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Please select all required options
            </div>
          )}

          <div className="border-t-2 pt-4">
            <div className="flex justify-between items-center mb-4">
              <span className="text-lg font-semibold">Total Price:</span>
              <span className="text-2xl font-bold text-green-600">{money(totalPrice)}</span>
            </div>

            <Button
              className="w-full bg-green-600 hover:bg-green-700 text-lg py-6"
              disabled={!canAddToCart}
              onClick={() => {
                const customizationsForCart = Object.entries(selectedCustomizations).flatMap(([groupId, options]) =>
                  options.map((opt) => ({
                    group: customizationGroups.find((g) => g.id === groupId)?.name,
                    ...opt,
                  }))
                );
                onAddToCart(item, selectedVariation, [...customizationsForCart, ...selectedAddons]);
              }}
            >
              <Plus className="w-5 h-5 mr-2" />
              Add to Order - {money(totalPrice)}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}