import { toast } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import {
  X, Search, Check, Utensils, LayoutGrid, Save, Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function POSMenuAssignment({ terminal, onClose }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filterMode, setFilterMode] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'get_menu_assignment',
        terminal_id: terminal.id,
      });
      if (res.data.success) {
        setMenuItems(res.data.menu_items);
        setCategories(res.data.categories);
        setFilterMode(res.data.menu_filter_mode || 'all');
        setSelectedIds(res.data.assigned_menu_item_ids || []);
      }
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to load menu');
    } finally {
      setLoading(false);
    }
  };

  const toggleItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleCategory = (categoryId) => {
    const catItems = filteredItems.filter((i) => i.category_id === categoryId);
    const allSelected = catItems.every((i) => selectedIds.includes(i.id));
    if (allSelected) {
      setSelectedIds((prev) =>
        prev.filter((id) => !catItems.some((i) => i.id === id))
      );
    } else {
      setSelectedIds((prev) => [
        ...prev,
        ...catItems.map((i) => i.id).filter((id) => !prev.includes(id)),
      ]);
    }
  };

  const selectAll = () => setSelectedIds(menuItems.map((i) => i.id));
  const clearAll = () => setSelectedIds([]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'update_menu_assignment',
        terminal_id: terminal.id,
        menu_filter_mode: filterMode,
        assigned_menu_item_ids: selectedIds,
      });
      if (res.data.success) {
        onClose();
      }
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = menuItems.filter((item) => {
    const matchCat =
      activeCategory === 'all' || item.category_id === activeCategory;
    const matchSearch =
      !search || item.name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const selectedCount = selectedIds.length;

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl p-8 flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
          <p className="text-sm text-gray-500">Loading menu items...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 shrink-0">
          <div>
            <h2 className="font-bold text-gray-900 text-sm">Menu Assignment</h2>
            <p className="text-xs text-gray-400">
              {terminal.terminal_name} — Choose which items appear on this POS
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Toggle */}
        <div className="px-5 py-3 border-b border-gray-100 shrink-0">
          <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => setFilterMode('all')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition ${
                filterMode === 'all'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-gray-500'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              All Menu Items
            </button>
            <button
              onClick={() => setFilterMode('selected')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition ${
                filterMode === 'selected'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-gray-500'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              Selected Items Only
            </button>
          </div>
          {filterMode === 'all' && (
            <p className="text-[11px] text-gray-400 mt-2 text-center">
              This terminal will show all available menu items.
            </p>
          )}
        </div>

        {/* Item Selection (only relevant in 'selected' mode) */}
        {filterMode === 'selected' && (
          <>
            {/* Search + Actions */}
            <div className="px-5 py-3 border-b border-gray-100 shrink-0 space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search items..."
                    className="w-full bg-gray-50 text-gray-900 text-sm rounded-lg pl-9 pr-3 py-2 border border-gray-200 focus:border-blue-500 focus:bg-white outline-none"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-xs"
                  onClick={selectAll}
                >
                  Select All
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-xs"
                  onClick={clearAll}
                >
                  Clear
                </Button>
              </div>

              {/* Category Tabs */}
              {categories.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  <button
                    onClick={() => setActiveCategory('all')}
                    className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition ${
                      activeCategory === 'all'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    All
                  </button>
                  {categories.map((cat) => {
                    const count = menuItems.filter(
                      (i) => i.category_id === cat.id
                    ).length;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setActiveCategory(cat.id)}
                        className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition ${
                          activeCategory === cat.id
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {cat.name} ({count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Item Grid */}
            <div className="flex-1 overflow-y-auto px-5 py-3 min-h-0">
              {activeCategory !== 'all' && (
                <button
                  onClick={() => toggleCategory(activeCategory)}
                  className="w-full mb-2 text-xs text-blue-600 font-medium hover:underline text-left"
                >
                  {filteredItems.every((i) => selectedIds.includes(i.id))
                    ? 'Deselect all in this category'
                    : 'Select all in this category'}
                </button>
              )}
              {filteredItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-gray-400">
                  <Utensils className="w-8 h-8 mb-2 opacity-30" />
                  <p className="text-sm">No items found</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {filteredItems.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        onClick={() => toggleItem(item.id)}
                        className={`relative rounded-xl border-2 overflow-hidden transition text-left ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-gray-200 hover:border-gray-300 bg-white'
                        }`}
                      >
                        <div className="h-20 bg-gray-100 relative">
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Utensils className="w-6 h-6 text-gray-300" />
                            </div>
                          )}
                          {isSelected && (
                            <div className="absolute top-1.5 right-1.5 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
                              <Check className="w-3 h-3 text-white" />
                            </div>
                          )}
                          {!item.is_available && (
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                              <span className="text-[9px] text-white font-semibold">
                                Unavailable
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="p-2">
                          <p className="text-xs font-medium text-gray-800 truncate">
                            {item.name}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            ${item.base_price?.toFixed(2) || '0.00'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* Footer */}
        <div className="px-5 py-4 border-t border-gray-200 shrink-0 flex items-center justify-between gap-3">
          <p className="text-xs text-gray-500">
            {filterMode === 'selected'
              ? `${selectedCount} of ${menuItems.length} items selected`
              : 'All items will be shown'}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} className="text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-xs"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
              ) : (
                <Save className="w-3.5 h-3.5 mr-1" />
              )}
              Save Assignment
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}