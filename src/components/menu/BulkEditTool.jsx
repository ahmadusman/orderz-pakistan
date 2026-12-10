import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { CheckSquare, Square, Eye, EyeOff, DollarSign, Loader2, Filter, Tag, RotateCcw, Trash2 } from 'lucide-react';


export default function BulkEditTool({ menuItems = [], categories = [], currency = 'PKR', onUpdate }) {
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterAvailability, setFilterAvailability] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Bulk action state
  const [action, setAction] = useState('');
  const [priceMode, setPriceMode] = useState('fixed'); // 'fixed', 'percentage_increase', 'percentage_decrease'
  const [priceValue, setPriceValue] = useState('');
  const [isApplying, setIsApplying] = useState(false);

  const filteredItems = useMemo(() => {
    return menuItems.filter(item => {
      if (!item) return false;
      const matchesCategory = filterCategory === 'all' || item.category_id === filterCategory;
      const matchesAvailability =
        filterAvailability === 'all' ||
        (filterAvailability === 'available' && item.is_available) ||
        (filterAvailability === 'hidden' && !item.is_available);
      const matchesSearch = !searchQuery || item.name?.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesAvailability && matchesSearch;
    });
  }, [menuItems, filterCategory, filterAvailability, searchQuery]);

  const allSelected = filteredItems.length > 0 && filteredItems.every(i => selectedIds.has(i.id));
  const someSelected = filteredItems.some(i => selectedIds.has(i.id));
  const selectedCount = filteredItems.filter(i => selectedIds.has(i.id)).length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(prev => {
        const next = new Set(prev);
        filteredItems.forEach(i => next.delete(i.id));
        return next;
      });
    } else {
      setSelectedIds(prev => {
        const next = new Set(prev);
        filteredItems.forEach(i => next.add(i.id));
        return next;
      });
    }
  };

  const toggleItem = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const getCategoryName = (catId) => categories.find(c => c.id === catId)?.name || '—';

  const newPrice = (item) => {
    if (!priceValue || isNaN(parseFloat(priceValue))) return item.base_price;
    const val = parseFloat(priceValue);
    if (priceMode === 'fixed') return val;
    if (priceMode === 'percentage_increase') return parseFloat((item.base_price * (1 + val / 100)).toFixed(2));
    if (priceMode === 'percentage_decrease') return parseFloat((item.base_price * (1 - val / 100)).toFixed(2));
    return item.base_price;
  };

  const applyBulkAction = async () => {
    const targetItems = filteredItems.filter(i => selectedIds.has(i.id));
    if (!targetItems.length) return;
    if (!action) { toast.error('Please select an action'); return; }
    if (action === 'set_price' && (!priceValue || isNaN(parseFloat(priceValue)))) {
      toast.error('Please enter a valid price value');
      return;
    }
    if (action === 'delete') {
      if (!await confirmDialog({ title: 'Delete?', body: `Delete ${targetItems.length} item${targetItems.length > 1 ? 's' : ''}? This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) return;
    }

    setIsApplying(true);
    try {
      if (action === 'delete') {
        await base44.entities.MenuItem.deleteMany({ id: { $in: targetItems.map(i => i.id) } });
      } else {
        await Promise.all(targetItems.map(item => {
          if (action === 'enable') return base44.entities.MenuItem.update(item.id, { is_available: true });
          if (action === 'disable') return base44.entities.MenuItem.update(item.id, { is_available: false });
          if (action === 'set_price') return base44.entities.MenuItem.update(item.id, { base_price: newPrice(item) });
          return Promise.resolve();
        }));
      }

      queryClient.invalidateQueries({ queryKey: ['menu-items'] });
      onUpdate?.();
      toast.success(`✅ Applied to ${targetItems.length} item${targetItems.length > 1 ? 's' : ''}`);
      setSelectedIds(new Set());
      setAction('');
      setPriceValue('');
    } catch (err) {
      toast.error('Failed to apply: ' + err.message);
    }
    setIsApplying(false);
  };

  return (
    <div className="space-y-4">
      {/* Filters Row */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <Input
                placeholder="Search items..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-3"
              />
            </div>
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger className="w-full md:w-48">
                <Tag className="w-4 h-4 mr-2 text-gray-400" />
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterAvailability} onValueChange={setFilterAvailability}>
              <SelectTrigger className="w-full md:w-44">
                <SelectValue placeholder="Availability" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Items</SelectItem>
                <SelectItem value="available">Available Only</SelectItem>
                <SelectItem value="hidden">Hidden Only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Action Bar */}
      <Card className="border-blue-200 bg-blue-50">
        <CardContent className="pt-4">
          <div className="flex flex-col md:flex-row gap-3 items-start md:items-end">
            <div className="flex-1 space-y-1">
              <Label className="text-blue-800 font-semibold">
                Bulk Action — {selectedCount} item{selectedCount !== 1 ? 's' : ''} selected
              </Label>
              <Select value={action} onValueChange={val => { setAction(val); setPriceValue(''); }}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Choose action..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="enable"><Eye className="w-4 h-4 inline mr-2" />Make Available</SelectItem>
                  <SelectItem value="disable"><EyeOff className="w-4 h-4 inline mr-2" />Hide Items</SelectItem>
                  <SelectItem value="set_price"><DollarSign className="w-4 h-4 inline mr-2" />Update Price</SelectItem>
                  <SelectItem value="delete" className="text-red-600"><Trash2 className="w-4 h-4 inline mr-2" />Delete Items</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {action === 'set_price' && (
              <div className="flex gap-2 flex-wrap items-end">
                <div className="space-y-1">
                  <Label className="text-blue-800">Price Mode</Label>
                  <Select value={priceMode} onValueChange={setPriceMode}>
                    <SelectTrigger className="bg-white w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fixed">Set Fixed Price</SelectItem>
                      <SelectItem value="percentage_increase">Increase by %</SelectItem>
                      <SelectItem value="percentage_decrease">Decrease by %</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-blue-800">
                    {priceMode === 'fixed' ? `New Price (${currency})` : 'Percentage (%)'}
                  </Label>
                  <Input
                    type="number"
                    min="0"
                    placeholder={priceMode === 'fixed' ? '0.00' : '10'}
                    value={priceValue}
                    onChange={e => setPriceValue(e.target.value)}
                    className="bg-white w-32"
                  />
                </div>
              </div>
            )}

            <Button
              onClick={applyBulkAction}
              disabled={isApplying || selectedCount === 0 || !action}
              className="bg-blue-600 hover:bg-blue-700 shrink-0"
            >
              {isApplying ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Apply to {selectedCount} Item{selectedCount !== 1 ? 's' : ''}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Select All Header */}
      <div className="flex items-center gap-3 px-1">
        <Checkbox
          checked={allSelected}
          onCheckedChange={toggleSelectAll}
          className="w-5 h-5"
          aria-label="Select all"
        />
        <span className="text-sm text-gray-600 font-medium">
          {allSelected ? 'Deselect all' : `Select all ${filteredItems.length} visible items`}
        </span>
        {someSelected && !allSelected && (
          <Badge variant="outline" className="text-xs">{selectedCount} selected</Badge>
        )}
      </div>

      {/* Items Table */}
      {filteredItems.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            No items match the current filters.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredItems.map(item => {
            const isSelected = selectedIds.has(item.id);
            const preview = action === 'set_price' && isSelected && priceValue
              ? newPrice(item)
              : null;

            return (
              <Card
                key={item.id}
                className={`cursor-pointer transition-all ${isSelected ? 'border-blue-400 bg-blue-50' : 'hover:border-gray-300'}`}
                onClick={() => toggleItem(item.id)}
              >
                <CardContent className="p-3">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleItem(item.id)}
                      onClick={e => e.stopPropagation()}
                      className="w-5 h-5 shrink-0"
                    />
                    {item.image_url && (
                      <img src={item.image_url} alt={item.name} className="w-10 h-10 rounded object-cover shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm truncate">{item.name}</span>
                        <Badge variant="outline" className="text-xs">{getCategoryName(item.category_id)}</Badge>
                      </div>
                      <p className="text-xs text-gray-500 truncate">{item.description}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="font-bold text-sm text-blue-600">
                          {currency} {item.base_price?.toFixed(2)}
                        </p>
                        {preview !== null && (
                          <p className="text-xs text-green-600 font-medium">→ {currency} {preview?.toFixed(2)}</p>
                        )}
                      </div>
                      <Badge className={item.is_available ? 'bg-green-500' : 'bg-gray-400'}>
                        {item.is_available ? 'On' : 'Off'}
                      </Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}