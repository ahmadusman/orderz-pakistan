import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Calculator, Plus, Trash2, TrendingUp } from 'lucide-react';

export default function ItemPriceCalculator() {
  const [user, setUser] = useState(null);
  const [itemName, setItemName] = useState('');
  const [ingredients, setIngredients] = useState([{ name: '', cost: '' }]);
  const [laborCost, setLaborCost] = useState('');
  const [packagingCost, setPackagingCost] = useState('');
  const [overheadPercent, setOverheadPercent] = useState('15');
  const [desiredProfitPercent, setDesiredProfitPercent] = useState('30');
  const navigate = useNavigate();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: profile } = useQuery({
    queryKey: ['price-calc-profile', user?.id],
    queryFn: () => base44.entities.PublicVendorProfile.filter({ vendor_id: user?.id }),
    enabled: !!user?.id,
    select: (data) => data[0]
  });

  if (resolvingVendor || !user || !profile) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600"></div>
      </div>
    );
  }

  const currency = profile.vendor_currency || 'USD';

  // Calculations
  const ingredientTotal = ingredients.reduce((sum, ing) => sum + (parseFloat(ing.cost) || 0), 0);
  const labor = parseFloat(laborCost) || 0;
  const packaging = parseFloat(packagingCost) || 0;
  const directCosts = ingredientTotal + labor + packaging;
  
  const overheadRate = parseFloat(overheadPercent) || 0;
  const overheadCost = (directCosts * overheadRate) / 100;
  
  const totalCost = directCosts + overheadCost;
  
  const profitRate = parseFloat(desiredProfitPercent) || 0;
  const recommendedPrice = totalCost / (1 - (profitRate / 100));
  const profitAmount = recommendedPrice - totalCost;

  const addIngredient = () => {
    setIngredients([...ingredients, { name: '', cost: '' }]);
  };

  const removeIngredient = (index) => {
    setIngredients(ingredients.filter((_, i) => i !== index));
  };

  const updateIngredient = (index, field, value) => {
    const updated = [...ingredients];
    updated[index][field] = value;
    setIngredients(updated);
  };

  const clearAll = () => {
    setItemName('');
    setIngredients([{ name: '', cost: '' }]);
    setLaborCost('');
    setPackagingCost('');
    setOverheadPercent('15');
    setDesiredProfitPercent('30');
  };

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
              <Calculator className="w-8 h-8 text-purple-600" />
              Item Price Calculator
            </h1>
            <p className="text-gray-600">Calculate optimal pricing for your menu items</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Input Section */}
          <div className="lg:col-span-2 space-y-6">
            {/* Item Name */}
            <Card>
              <CardHeader>
                <CardTitle>Item Details</CardTitle>
              </CardHeader>
              <CardContent>
                <Label>Item Name</Label>
                <Input
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g., Beef Burger"
                  className="mt-1"
                />
              </CardContent>
            </Card>

            {/* Ingredients */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Ingredients</CardTitle>
                    <CardDescription>List all ingredients and their costs</CardDescription>
                  </div>
                  <Button onClick={addIngredient} size="sm" variant="outline">
                    <Plus className="w-4 h-4 mr-2" />
                    Add
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {ingredients.map((ingredient, index) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={ingredient.name}
                      onChange={(e) => updateIngredient(index, 'name', e.target.value)}
                      placeholder="Ingredient name"
                      className="flex-1"
                    />
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={ingredient.cost}
                      onChange={(e) => updateIngredient(index, 'cost', e.target.value)}
                      placeholder="0.00"
                      className="w-32"
                    />
                    {ingredients.length > 1 && (
                      <Button
                        onClick={() => removeIngredient(index)}
                        size="icon"
                        variant="ghost"
                        className="text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
                <div className="pt-3 border-t">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold">Ingredients Total:</span>
                    <span className="text-lg font-bold text-purple-600">
                      {currency} {ingredientTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Other Costs */}
            <Card>
              <CardHeader>
                <CardTitle>Other Costs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Labor Cost per Item ({currency})</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={laborCost}
                    onChange={(e) => setLaborCost(e.target.value)}
                    placeholder="0.00"
                    className="mt-1"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Estimated labor cost to prepare this item
                  </p>
                </div>

                <div>
                  <Label>Packaging Cost ({currency})</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={packagingCost}
                    onChange={(e) => setPackagingCost(e.target.value)}
                    placeholder="0.00"
                    className="mt-1"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Boxes, bags, containers, etc.
                  </p>
                </div>

                <div>
                  <Label>Overhead Allocation (%)</Label>
                  <Input
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    value={overheadPercent}
                    onChange={(e) => setOverheadPercent(e.target.value)}
                    className="mt-1"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Rent, utilities, marketing (typical: 15-25%)
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Desired Profit */}
            <Card>
              <CardHeader>
                <CardTitle>Profit Target</CardTitle>
              </CardHeader>
              <CardContent>
                <Label>Desired Profit Margin (%)</Label>
                <Input
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  value={desiredProfitPercent}
                  onChange={(e) => setDesiredProfitPercent(e.target.value)}
                  className="mt-1"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Industry standard: 20-40%
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Results Section */}
          <div className="space-y-6">
            <Card className="sticky top-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Recommended Price
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Recommended Price */}
                <div className="bg-gradient-to-br from-purple-50 to-blue-50 rounded-lg p-6 text-center">
                  <p className="text-sm text-gray-600 mb-2">Sell at</p>
                  <p className="text-4xl font-bold text-purple-600">
                    {currency} {recommendedPrice.toFixed(2)}
                  </p>
                  {itemName && (
                    <p className="text-sm text-gray-600 mt-2">{itemName}</p>
                  )}
                </div>

                {/* Cost Breakdown */}
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between py-2 border-b">
                    <span className="text-gray-600">Ingredients</span>
                    <span className="font-semibold">{currency} {ingredientTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b">
                    <span className="text-gray-600">Labor</span>
                    <span className="font-semibold">{currency} {labor.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b">
                    <span className="text-gray-600">Packaging</span>
                    <span className="font-semibold">{currency} {packaging.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b">
                    <span className="text-gray-600">Overhead ({overheadRate}%)</span>
                    <span className="font-semibold">{currency} {overheadCost.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-3 border-t-2 border-gray-300">
                    <span className="font-bold text-gray-900">Total Cost</span>
                    <span className="font-bold text-gray-900">{currency} {totalCost.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-3 bg-green-50 rounded-lg px-3">
                    <span className="font-bold text-green-700">Profit ({profitRate}%)</span>
                    <span className="font-bold text-green-700">{currency} {profitAmount.toFixed(2)}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-4 space-y-2">
                  <Button onClick={clearAll} variant="outline" className="w-full">
                    Clear All
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Quick Tips */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Pricing Tips</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-gray-600">
                <p>• Include ALL costs in your calculation</p>
                <p>• Consider competitor pricing in your area</p>
                <p>• Test prices with small menu changes first</p>
                <p>• Review and adjust prices quarterly</p>
                <p>• Factor in delivery platform fees if applicable</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}