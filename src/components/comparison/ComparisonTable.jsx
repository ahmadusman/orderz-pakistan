import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckCircle, X, ArrowRight } from 'lucide-react';

export default function ComparisonTable({ onGetStarted }) {
  const features = [
    { category: "Pricing", items: [
      { name: "Light Plan", orderflow: "PKR 15,000/year (front-end app)", ordrz: "30 orders/month only" },
      { name: "All-in-One Plan", orderflow: "PKR 5,000/mo (Unlimited Orders)", ordrz: "PKR 4,999/mo (150 orders)" },
      { name: "Extra Order Charges", orderflow: "PKR 0", ordrz: "PKR 30/order after limit" },
      { name: "Commission", orderflow: "0%", ordrz: "0%" }
    ]},
    { category: "Core Features", items: [
      { name: "Digital Menu & QR Code", orderflow: true, ordrz: true },
      { name: "WhatsApp Integration", orderflow: true, ordrz: true },
      { name: "Order Management", orderflow: true, ordrz: true },
      { name: "Customer CRM", orderflow: true, ordrz: true },
      { name: "Analytics & Reports", orderflow: true, ordrz: true }
    ]},
    { category: "Advanced Features", items: [
      { name: "Design Studio (Full Customization)", orderflow: true, ordrz: "PKR 5,000/mo extra" },
      { name: "PWA Mobile App", orderflow: true, ordrz: "PKR 5,000/mo extra" },
      { name: "Android/iOS Native App", orderflow: true, ordrz: "PKR 10,000/mo extra" },
      { name: "POS System", orderflow: true, ordrz: true },
      { name: "Kitchen Display System", orderflow: true, ordrz: false },
      { name: "Table Management", orderflow: true, ordrz: true },
      { name: "Staff Management", orderflow: true, ordrz: false },
      { name: "Loyalty Program", orderflow: true, ordrz: "Paid (PKR 5,000 - 30,000/mo)" },
      { name: "Delivery Management", orderflow: true, ordrz: true },
      { name: "Rider Cash Reconciliation", orderflow: true, ordrz: false }
    ]},
    { category: "Support", items: [
      { name: "Setup & Configuration", orderflow: "Free", ordrz: "Free" },
      { name: "Customer Support", orderflow: "24/7", ordrz: "Business Hours" },
      { name: "Training & Onboarding", orderflow: "Included", ordrz: "Limited" }
    ]}
  ];

  return (
    <section id="comparison" className="py-20 px-6 bg-gradient-to-br from-gray-900 via-purple-900 to-indigo-900 relative overflow-hidden">
      {/* Background Effects */}
      <div className="absolute inset-0 opacity-20">
        <div className="absolute top-20 left-10 w-96 h-96 bg-purple-500 rounded-full blur-3xl"></div>
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-blue-500 rounded-full blur-3xl"></div>
      </div>

      <div className="max-w-7xl mx-auto relative z-10">
        <div className="text-center mb-16">
          <Badge className="mb-4 bg-purple-500/20 text-purple-200 border border-purple-400/30">
            Competitive Comparison
          </Badge>
          <h2 className="text-4xl md:text-5xl font-bold mb-4">
            <span className="bg-gradient-to-r from-white to-purple-200 bg-clip-text text-transparent">
              OrderFlow vs Ordrz.pk
            </span>
          </h2>
          <p className="text-xl text-gray-300 max-w-3xl mx-auto">
            See why restaurant owners choose OrderFlow for better value and more features
          </p>
        </div>

        {/* Comparison Table */}
        <div className="overflow-x-auto">
          <div className="min-w-[800px]">
            {/* Header */}
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="col-span-1"></div>
              <Card className="bg-gradient-to-br from-purple-600 to-pink-600 border-none">
                <CardContent className="p-6 text-center">
                  <h3 className="text-2xl font-bold text-white mb-2">OrderFlow</h3>
                  <Badge className="bg-white text-purple-600">Best Value</Badge>
                </CardContent>
              </Card>
              <Card className="bg-gray-800/50 border-gray-700">
                <CardContent className="p-6 text-center">
                  <h3 className="text-2xl font-bold text-white mb-2">Ordrz.pk</h3>
                  <Badge className="bg-gray-700 text-gray-300">Competitor</Badge>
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
                    <Card className="bg-purple-900/30 border-purple-500/30 hover:border-purple-500/50 transition">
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

                    {/* Ordrz Column */}
                    <Card className="bg-gray-800/30 border-gray-700/50">
                      <CardContent className="p-4 flex items-center justify-center">
                        {typeof feature.ordrz === 'boolean' ? (
                          feature.ordrz ? (
                            <CheckCircle className="w-6 h-6 text-green-400" />
                          ) : (
                            <X className="w-6 h-6 text-red-400" />
                          )
                        ) : (
                          <span className="text-gray-300 font-medium text-center text-sm">{feature.ordrz}</span>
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
          <Card className="bg-gradient-to-r from-purple-600 to-pink-600 border-none max-w-2xl mx-auto">
            <CardContent className="p-8">
              <h3 className="text-2xl font-bold text-white mb-4">
                Ready to save more and get more features?
              </h3>
              <p className="text-purple-100 mb-6">
                Start with OrderFlow today and get unlimited orders with no hidden charges
              </p>
              <Button
                size="lg"
                onClick={onGetStarted}
                className="bg-white text-purple-600 hover:bg-gray-100 text-lg px-8 py-6 rounded-full shadow-xl"
              >
                Start Free Trial
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}