import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, DollarSign, Percent, Check, Loader2, ChevronDown, ChevronUp } from 'lucide-react';

export default function PriceControl({ menuItems, categories, currency, onUpdate }) {
  const queryClient = useQueryClient();

  // Bulk state
  const [bulkMode, setBulkMode] = useState('percentage'); // 'percentage' | 'fixed'
  const [bulkValue, setBulkValue] = useState('');
  const [bulkDirection, setBulkDirection] = useState('increase');
  const [bulkCategoryId, setBulkCategoryId] = useState('all');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkSuccess, setBulkSuccess] = useState(false);

  // Inline price edit state: { [itemId]: newPrice }
  const [editPrices, setEditPrices] = useState({});
  const [savingIds, setSavingIds] = useState({});
  const [savedIds, setSavedIds] = useState({});

  // Collapsed categories
  const [collapsedCats, setCollapsedCats] = useState({});

  const updateItemPrice = async (item, newPrice) => {
    const parsed = parseFloat(newPrice);
    if (isNaN(parsed) || parsed < 0) return;
    setSavingIds(prev => ({ ...prev, [item.id]: true }));
    await base44.entities.MenuItem.update(item.id, { base_price: parsed });
    setSavingIds(prev => ({ ...prev, [item.id]: false }));
    setSavedIds(prev => ({ ...prev, [item.id]: true }));
    setTimeout(() => setSavedIds(prev => ({ ...prev, [item.id]: false })), 1500);
    queryClient.invalidateQueries({ queryKey: ['menu-items'] });
    if (onUpdate) onUpdate();
  };

  const handleBulkUpdate = async () => {
    const val = parseFloat(bulkValue);
    if (isNaN(val) || val <= 0) return;

    const targetItems = menuItems.filter(item =>
      bulkCategoryId === 'all' || item.category_id === bulkCategoryId
    );

    setBulkLoading(true);
    for (const item of targetItems) {
      let newPrice = item.base_price;
      if (bulkMode === 'percentage') {
        const delta = (item.base_price * val) / 100;
        newPrice = bulkDirection === 'increase' ? item.base_price + delta : item.base_price - delta;
      } else {
        newPrice = bulkDirection === 'increase' ? item.base_price + val : item.base_price - val;
      }
      newPrice = Math.max(0, Math.round(newPrice * 100) / 100);
      await base44.entities.MenuItem.update(item.id, { base_price: newPrice });
    }
    setBulkLoading(false);
    setBulkSuccess(true);
    setBulkValue('');
    setTimeout(() => setBulkSuccess(false), 2000);
    queryClient.invalidateQueries({ queryKey: ['menu-items'] });
    if (onUpdate) onUpdate();
  };

  // Group items by category
  const grouped = categories.map(cat => ({
    ...cat,
    items: menuItems.filter(i => i.category_id === cat.id)
  })).filter(cat => cat.items.length > 0);

  const uncategorized = menuItems.filter(i => !categories.find(c => c.id === i.category_id));

  return (
    <div className="space-y-6">
      {/* Bulk Price Update */}
      <Card className="border-2 border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-orange-900">
            <Percent className="w-5 h-5 text-orange-600" />
            Bulk Price Update — 1 Click
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-end gap-3">
            {/* Category Filter */}
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">Category</label>
              <select
                value={bulkCategoryId}
                onChange={e => setBulkCategoryId(e.target.value)}
                className="px-3 py-2 border rounded-lg text-sm bg-white"
              >
                <option value="all">All Items</option>
                {categories.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </div>

            {/* Mode: Percentage or Fixed */}
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">Type</label>
              <div className="flex border rounded-lg overflow-hidden">
                <button
                  className={`px-4 py-2 text-sm font-medium transition ${bulkMode === 'percentage' ? 'bg-orange-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                  onClick={() => setBulkMode('percentage')}
                >
                  % Percent
                </button>
                <button
                  className={`px-4 py-2 text-sm font-medium transition ${bulkMode === 'fixed' ? 'bg-orange-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                  onClick={() => setBulkMode('fixed')}
                >
                  {currency} Fixed
                </button>
              </div>
            </div>

            {/* Direction: Increase or Decrease */}
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">Direction</label>
              <div className="flex border rounded-lg overflow-hidden">
                <button
                  className={`px-4 py-2 text-sm font-medium transition flex items-center gap-1 ${bulkDirection === 'increase' ? 'bg-green-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                  onClick={() => setBulkDirection('increase')}
                >
                  <TrendingUp className="w-4 h-4" /> Increase
                </button>
                <button
                  className={`px-4 py-2 text-sm font-medium transition flex items-center gap-1 ${bulkDirection === 'decrease' ? 'bg-red-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                  onClick={() => setBulkDirection('decrease')}
                >
                  <TrendingDown className="w-4 h-4" /> Decrease
                </button>
              </div>
            </div>

            {/* Value */}
            <div>
              <label className="text-xs font-medium text-gray-600 mb-1 block">
                {bulkMode === 'percentage' ? 'Percentage (%)' : `Amount (${currency})`}
              </label>
              <Input
                type="number"
                min="0"
                step={bulkMode === 'percentage' ? '1' : '0.01'}
                placeholder={bulkMode === 'percentage' ? 'e.g. 10' : 'e.g. 50'}
                value={bulkValue}
                onChange={e => setBulkValue(e.target.value)}
                className="w-32"
              />
            </div>

            {/* Apply Button */}
            <Button
              onClick={handleBulkUpdate}
              disabled={!bulkValue || bulkLoading || bulkSuccess}
              className={`${bulkSuccess ? 'bg-green-600' : 'bg-orange-600 hover:bg-orange-700'} min-w-[140px]`}
            >
              {bulkLoading ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Updating...</>
              ) : bulkSuccess ? (
                <><Check className="w-4 h-4 mr-2" /> Done!</>
              ) : (
                <><Percent className="w-4 h-4 mr-2" /> Apply to {bulkCategoryId === 'all' ? 'All' : categories.find(c => c.id === bulkCategoryId)?.name}</>
              )}
            </Button>
          </div>

          {/* Preview */}
          {bulkValue && !isNaN(parseFloat(bulkValue)) && (
            <div className="mt-3 p-3 bg-white rounded-lg border text-sm text-gray-600">
              <span className="font-medium">Preview: </span>
              {bulkDirection === 'increase' ? '+' : '-'}
              {bulkMode === 'percentage' ? `${bulkValue}%` : `${currency} ${bulkValue}`}
              {' '}on {bulkCategoryId === 'all' ? `all ${menuItems.length}` : menuItems.filter(i => i.category_id === bulkCategoryId).length} items
            </div>
          )}
        </CardContent>
      </Card>

      {/* Per-Item Price Editor */}
      <div className="space-y-4">
        <h3 className="font-bold text-lg flex items-center gap-2">
          <DollarSign className="w-5 h-5 text-blue-600" />
          Edit Individual Prices
        </h3>

        {grouped.map(cat => (
          <Card key={cat.id} className="overflow-hidden">
            <button
              className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition text-left"
              onClick={() => setCollapsedCats(prev => ({ ...prev, [cat.id]: !prev[cat.id] }))}
            >
              <div className="flex items-center gap-3">
                <span className="font-semibold">{cat.name}</span>
                <Badge variant="secondary">{cat.items.length} items</Badge>
              </div>
              {collapsedCats[cat.id] ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>

            {!collapsedCats[cat.id] && (
              <CardContent className="p-0">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="text-left px-4 py-2 text-sm font-medium text-gray-600">Item</th>
                      <th className="text-right px-4 py-2 text-sm font-medium text-gray-600 w-40">Current Price</th>
                      <th className="text-right px-4 py-2 text-sm font-medium text-gray-600 w-48">New Price</th>
                      <th className="w-20"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {cat.items.map((item, idx) => {
                      const editVal = editPrices[item.id];
                      const isDirty = editVal !== undefined && parseFloat(editVal) !== item.base_price;
                      return (
                        <tr key={item.id} className={`border-b last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}`}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              {item.image_url && (
                                <img src={item.image_url} alt={item.name} className="w-8 h-8 rounded object-cover" />
                              )}
                              <span className="font-medium text-sm">{item.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right text-sm text-gray-500">
                            {currency} {item.base_price?.toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <span className="text-sm text-gray-400">{currency}</span>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={editVal !== undefined ? editVal : item.base_price}
                                onChange={e => setEditPrices(prev => ({ ...prev, [item.id]: e.target.value }))}
                                className={`w-28 text-right text-sm h-8 ${isDirty ? 'border-blue-400 bg-blue-50' : ''}`}
                                onKeyDown={e => {
                                  if (e.key === 'Enter' && isDirty) {
                                    updateItemPrice(item, editVal);
                                  }
                                }}
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            {savingIds[item.id] ? (
                              <Loader2 className="w-4 h-4 animate-spin text-blue-500 mx-auto" />
                            ) : savedIds[item.id] ? (
                              <Check className="w-4 h-4 text-green-500 mx-auto" />
                            ) : isDirty ? (
                              <Button
                                size="sm"
                                className="h-7 px-2 bg-blue-600 hover:bg-blue-700 text-xs"
                                onClick={() => updateItemPrice(item, editVal)}
                              >
                                Save
                              </Button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            )}
          </Card>
        ))}

        {uncategorized.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-500">Uncategorized Items</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full">
                <tbody>
                  {uncategorized.map((item, idx) => {
                    const editVal = editPrices[item.id];
                    const isDirty = editVal !== undefined && parseFloat(editVal) !== item.base_price;
                    return (
                      <tr key={item.id} className={`border-b last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}`}>
                        <td className="px-4 py-3">
                          <span className="font-medium text-sm">{item.name}</span>
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-gray-500 w-40">
                          {currency} {item.base_price?.toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-right w-48">
                          <div className="flex items-center justify-end gap-1">
                            <span className="text-sm text-gray-400">{currency}</span>
                            <Input
                              type="number" min="0" step="0.01"
                              value={editVal !== undefined ? editVal : item.base_price}
                              onChange={e => setEditPrices(prev => ({ ...prev, [item.id]: e.target.value }))}
                              className={`w-28 text-right text-sm h-8 ${isDirty ? 'border-blue-400 bg-blue-50' : ''}`}
                            />
                          </div>
                        </td>
                        <td className="w-20 px-4 py-3 text-center">
                          {savingIds[item.id] ? (
                            <Loader2 className="w-4 h-4 animate-spin text-blue-500 mx-auto" />
                          ) : savedIds[item.id] ? (
                            <Check className="w-4 h-4 text-green-500 mx-auto" />
                          ) : isDirty ? (
                            <Button size="sm" className="h-7 px-2 bg-blue-600 text-xs" onClick={() => updateItemPrice(item, editVal)}>Save</Button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}