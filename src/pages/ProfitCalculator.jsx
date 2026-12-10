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
import { ArrowLeft, Calculator, TrendingUp, DollarSign, Percent } from 'lucide-react';

export default function ProfitCalculator() {
  const [user, setUser] = useState(null);
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const navigate = useNavigate();

  const { effectiveUser, isLoading: resolvingVendor } = useEffectiveVendor();
  useEffect(() => {
    if (resolvingVendor) return;
    if (!effectiveUser) { base44.auth.redirectToLogin(); return; }
    setUser(effectiveUser);
  }, [effectiveUser, resolvingVendor]);

  const { data: profile } = useQuery({
    queryKey: ['calculator-profile', user?.id],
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
  const cost = parseFloat(costPrice) || 0;
  const selling = parseFloat(sellingPrice) || 0;
  const profit = selling - cost;
  const profitMargin = selling > 0 ? ((profit / selling) * 100) : 0;
  const markup = cost > 0 ? ((profit / cost) * 100) : 0;
  const isProfitable = profit > 0;

  return (
    <div className="p-6 min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2">
              <Calculator className="w-8 h-8 text-purple-600" />
              Profit Calculator
            </h1>
            <p className="text-gray-600">Calculate profit margins for your menu items</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Input Section */}
          <Card>
            <CardHeader>
              <CardTitle>Item Costs</CardTitle>
              <CardDescription>Enter the cost and selling price</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Cost Price ({currency})</Label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    placeholder="0.00"
                    className="pl-10"
                  />
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Total cost (ingredients, labor, packaging, etc.)
                </p>
              </div>

              <div>
                <Label>Selling Price ({currency})</Label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="0.00"
                    className="pl-10"
                  />
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Price you charge customers
                </p>
              </div>

              <div className="pt-4 border-t">
                <Button
                  onClick={() => {
                    setCostPrice('');
                    setSellingPrice('');
                  }}
                  variant="outline"
                  className="w-full"
                >
                  Clear
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Results Section */}
          <div className="space-y-4">
            <Card className={isProfitable ? 'border-green-500' : profit < 0 ? 'border-red-500' : ''}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Results
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-600">Profit per Item</span>
                    <Badge className={isProfitable ? 'bg-green-500' : profit < 0 ? 'bg-red-500' : 'bg-gray-500'}>
                      {isProfitable ? 'Profitable' : profit < 0 ? 'Loss' : 'Break-even'}
                    </Badge>
                  </div>
                  <p className={`text-3xl font-bold ${isProfitable ? 'text-green-600' : profit < 0 ? 'text-red-600' : 'text-gray-600'}`}>
                    {currency} {profit.toFixed(2)}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Percent className="w-4 h-4 text-blue-600" />
                      <span className="text-sm font-medium text-gray-700">Profit Margin</span>
                    </div>
                    <span className="text-lg font-bold text-blue-600">
                      {profitMargin.toFixed(1)}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-purple-600" />
                      <span className="text-sm font-medium text-gray-700">Markup</span>
                    </div>
                    <span className="text-lg font-bold text-purple-600">
                      {markup.toFixed(1)}%
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Recommendations */}
            {cost > 0 && selling > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Recommendations</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {profitMargin < 20 && (
                    <div className="flex gap-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                      <span className="text-yellow-600">⚠️</span>
                      <p className="text-yellow-800">
                        Low margin. Consider increasing price or reducing costs.
                      </p>
                    </div>
                  )}
                  {profitMargin >= 20 && profitMargin < 40 && (
                    <div className="flex gap-2 p-3 bg-green-50 border border-green-200 rounded-lg">
                      <span className="text-green-600">✓</span>
                      <p className="text-green-800">
                        Good margin. This is a healthy profit range.
                      </p>
                    </div>
                  )}
                  {profitMargin >= 40 && (
                    <div className="flex gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <span className="text-blue-600">★</span>
                      <p className="text-blue-800">
                        Excellent margin! This item is highly profitable.
                      </p>
                    </div>
                  )}
                  {profit < 0 && (
                    <div className="flex gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                      <span className="text-red-600">✕</span>
                      <p className="text-red-800">
                        You're losing money on this item. Increase price or reduce costs.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        {/* Quick Guide */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-lg">Understanding Your Numbers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-3 gap-4 text-sm">
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Profit Margin</h4>
                <p className="text-gray-600">
                  Percentage of selling price that is profit. Industry standard: 20-40%
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Markup</h4>
                <p className="text-gray-600">
                  Percentage added to cost price. Shows how much you're increasing the price.
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-900 mb-2">Cost Price</h4>
                <p className="text-gray-600">
                  Include all costs: ingredients, labor, packaging, and overhead.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}