import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckCircle, X, ArrowRight, AlertTriangle } from 'lucide-react';

export default function FoodpandaComparison({ onGetStarted }) {
  const features = [
    { category: "Commission & Fees", items: [
      { name: "Commission Rate", orderflow: "0%", foodpanda: "15-30% per order" },
      { name: "Monthly Subscription", orderflow: "PKR 2,000 (Standard Plus)", foodpanda: "Free (but high commission)" },
      { name: "Delivery Fee Paid By", orderflow: "You control", foodpanda: "Customer pays" },
      { name: "Setup Cost", orderflow: "Free", foodpanda: "Free" }
    ]},
    { category: "Business Control", items: [
      { name: "Customer Data Ownership", orderflow: true, foodpanda: false },
      { name: "Direct Customer Relationship", orderflow: true, foodpanda: false },
      { name: "Brand Control", orderflow: true, foodpanda: false },
      { name: "Menu & Pricing Control", orderflow: true, foodpanda: "Limited" },
      { name: "Marketing to Your Customers", orderflow: true, foodpanda: false }
    ]},
    { category: "Features", items: [
      { name: "Online Ordering System", orderflow: true, foodpanda: true },
      { name: "Your Own Website/App", orderflow: true, foodpanda: false },
      { name: "WhatsApp Integration", orderflow: true, foodpanda: false },
      { name: "POS System", orderflow: true, foodpanda: false },
      { name: "Kitchen Display", orderflow: true, foodpanda: false },
      { name: "Table Management & QR", orderflow: true, foodpanda: false },
      { name: "Staff Management", orderflow: true, foodpanda: false },
      { name: "Loyalty Program", orderflow: true, foodpanda: false },
      { name: "Sales Analytics", orderflow: true, foodpanda: "Limited" },
      { name: "Delivery Management", orderflow: true, foodpanda: "Via Foodpanda" }
    ]},
    { category: "Cost Example (Monthly)", items: [
      { name: "100 Orders @ PKR 1,000 avg", orderflow: "PKR 2,000 subscription = 2% cost", foodpanda: "PKR 20,000-30,000 commission = 20-30% cost" },
      { name: "500 Orders @ PKR 1,000 avg", orderflow: "PKR 2,000 subscription = 0.4% cost", foodpanda: "PKR 75,000-150,000 commission = 15-30% cost" }
    ]}
  ];

  return (
    <section id="foodpanda-comparison" className="py-20 px-6 bg-gradient-to-br from-orange-900 via-red-900 to-pink-900 relative overflow-hidden">
      {/* Background Effects */}
      <div className="absolute inset-0 opacity-20">
        <div className="absolute top-20 left-10 w-96 h-96 bg-orange-500 rounded-full blur-3xl"></div>
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-pink-500 rounded-full blur-3xl"></div>
      </div>

      <div className="max-w-7xl mx-auto relative z-10">
        <div className="text-center mb-16">
          <Badge className="mb-4 bg-orange-500/20 text-orange-200 border border-orange-400/30">
            Platform Comparison
          </Badge>
          <h2 className="text-4xl md:text-5xl font-bold mb-4">
            <span className="bg-gradient-to-r from-white to-orange-200 bg-clip-text text-transparent">
              OrderFlow vs Foodpanda
            </span>
          </h2>
          <p className="text-xl text-gray-300 max-w-3xl mx-auto">
            Why paying 15-30% commission doesn't make sense when you can own everything
          </p>
        </div>

        {/* Alert Box */}
        <Card className="bg-orange-950/50 border-orange-500/30 mb-8 max-w-4xl mx-auto">
          <CardContent className="p-6">
            <div className="flex items-start gap-4">
              <AlertTriangle className="w-6 h-6 text-orange-400 flex-shrink-0 mt-1" />
              <div>
                <h3 className="text-lg font-bold text-white mb-2">The Hidden Cost of Aggregators</h3>
                <p className="text-gray-300 text-sm">
                  With 500 orders/month at PKR 1,000 average, you'd pay <strong className="text-orange-400">PKR 75,000-150,000</strong> to 
                  Foodpanda vs just <strong className="text-green-400">PKR 2,000</strong> to OrderFlow. 
                  That's saving <strong className="text-green-400">PKR 73,000-148,000 every month!</strong>
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Comparison Table */}
        <div className="overflow-x-auto">
          <div className="min-w-[800px]">
            {/* Header */}
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="col-span-1"></div>
              <Card className="bg-gradient-to-br from-green-600 to-emerald-600 border-none">
                <CardContent className="p-6 text-center">
                  <h3 className="text-2xl font-bold text-white mb-2">OrderFlow</h3>
                  <Badge className="bg-white text-green-600">Own Your Business</Badge>
                </CardContent>
              </Card>
              <Card className="bg-gray-800/50 border-gray-700">
                <CardContent className="p-6 text-center">
                  <h3 className="text-2xl font-bold text-white mb-2">Foodpanda</h3>
                  <Badge className="bg-orange-500 text-white">High Commission</Badge>
                </CardContent>
              </Card>
            </div>

            {/* Feature Rows */}
            {features.map((section, sectionIndex) => (
              <div key={sectionIndex} className="mb-8">
                <h3 className="text-2xl font-bold text-white mb-4 px-4">{section.category}</h3>
                {section.items.map((feature, index) => (
                  <div key={index} className="grid grid-cols-3 gap-4 mb-3">
                    <div className="flex items-center px-4">
                      <span className="text-gray-300 font-medium">{feature.name}</span>
                    </div>
                    
                    {/* OrderFlow Column */}
                    <Card className="bg-green-900/30 border-green-500/30 hover:border-green-500/50 transition">
                      <CardContent className="p-4 flex items-center justify-center">
                        {typeof feature.orderflow === 'boolean' ? (
                          feature.orderflow ? (
                            <CheckCircle className="w-6 h-6 text-green-400" />
                          ) : (
                            <X className="w-6 h-6 text-red-400" />
                          )
                        ) : (
                          <span className="text-white font-semibold text-center">{feature.orderflow}</span>
                        )}
                      </CardContent>
                    </Card>

                    {/* Foodpanda Column */}
                    <Card className="bg-gray-800/30 border-gray-700/50">
                      <CardContent className="p-4 flex items-center justify-center">
                        {typeof feature.foodpanda === 'boolean' ? (
                          feature.foodpanda ? (
                            <CheckCircle className="w-6 h-6 text-green-400" />
                          ) : (
                            <X className="w-6 h-6 text-red-400" />
                          )
                        ) : (
                          <span className="text-gray-300 font-medium text-center text-sm">{feature.foodpanda}</span>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="text-center mt-12">
          <Card className="bg-gradient-to-r from-green-600 to-emerald-600 border-none max-w-2xl mx-auto">
            <CardContent className="p-8">
              <h3 className="text-2xl font-bold text-white mb-4">
                Stop Paying High Commissions. Own Your Business.
              </h3>
              <p className="text-green-100 mb-6">
                Build direct relationships with your customers and keep 100% of your revenue
              </p>
              <Button
                size="lg"
                onClick={onGetStarted}
                className="bg-white text-green-600 hover:bg-gray-100 text-lg px-8 py-6 rounded-full shadow-xl"
              >
                Start Saving Money Today
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}