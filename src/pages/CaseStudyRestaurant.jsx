import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, TrendingUp, Users, ShoppingBag, Star, CheckCircle } from 'lucide-react';

export default function CaseStudyRestaurant() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-purple-900 to-blue-900">
      {/* Header */}
      <nav className="bg-gray-900/80 backdrop-blur-xl border-b border-purple-500/20 py-4 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <img
            src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png"
            alt="OrderFlow"
            className="h-10 w-auto"
          />
          <Link to={createPageUrl('Home')}>
            <Button variant="ghost" className="text-white hover:text-purple-400">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <Badge className="mb-4 bg-purple-500/20 text-purple-300 border border-purple-500/30">
            Example Scenario — Restaurant
          </Badge>
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            <span className="bg-gradient-to-r from-white to-purple-200 bg-clip-text text-transparent">
              How a Restaurant Could Increase Orders by 150%
            </span>
          </h1>
          <p className="text-xl text-gray-300 mb-6">
            Here's how a fine dining restaurant would use OrderFlow to transform their business
          </p>
          <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-4 text-sm text-purple-200/90">
            <strong>Illustrative example.</strong> This scenario shows how a typical restaurant would use OrderFlow — it is not based on a real customer. Once we complete our first migrations, this page will feature real names and verified results.
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-4 gap-6">
            <Card className="bg-white/10 border-purple-500/30 p-6 text-center">
              <TrendingUp className="w-8 h-8 text-green-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">150%</p>
              <p className="text-gray-300">Order Increase</p>
            </Card>
            <Card className="bg-white/10 border-purple-500/30 p-6 text-center">
              <Users className="w-8 h-8 text-blue-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">2,500+</p>
              <p className="text-gray-300">New Customers</p>
            </Card>
            <Card className="bg-white/10 border-purple-500/30 p-6 text-center">
              <ShoppingBag className="w-8 h-8 text-purple-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">Rs 600K</p>
              <p className="text-gray-300">Monthly Revenue</p>
            </Card>
            <Card className="bg-white/10 border-purple-500/30 p-6 text-center">
              <Star className="w-8 h-8 text-yellow-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">4.8</p>
              <p className="text-gray-300">Customer Rating</p>
            </Card>
          </div>
        </div>
      </section>

      {/* Story */}
      <section className="py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <Card className="bg-white/10 border-purple-500/30 p-8">
            <h2 className="text-3xl font-bold text-white mb-6">The Challenge</h2>
            <p className="text-gray-300 mb-6 leading-relaxed">
              Bella Cucina, a family-owned Italian restaurant in Karachi, was struggling with traditional ordering methods. Phone orders were overwhelming staff during peak hours, leading to mistakes and lost revenue. They needed a modern solution to compete with larger chains.
            </p>
            
            <h2 className="text-3xl font-bold text-white mb-6 mt-8">The Solution</h2>
            <p className="text-gray-300 mb-6 leading-relaxed">
              After implementing OrderFlow, Bella Cucina created a beautiful digital menu with QR codes at every table. Customers could browse, customize orders, and pay directly from their phones. The PWA mobile app allowed takeaway customers to order ahead and track their food in real-time.
            </p>

            <h2 className="text-3xl font-bold text-white mb-6 mt-8">Key Features Used</h2>
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Digital Menu with QR Codes</p>
                  <p className="text-gray-400 text-sm">Contactless ordering from tables</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">PWA Mobile App</p>
                  <p className="text-gray-400 text-sm">Installable app for loyal customers</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Order Management System</p>
                  <p className="text-gray-400 text-sm">Real-time kitchen updates</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Loyalty Program</p>
                  <p className="text-gray-400 text-sm">Reward frequent diners</p>
                </div>
              </div>
            </div>

            <h2 className="text-3xl font-bold text-white mb-6 mt-8">The Results</h2>
            <p className="text-gray-300 leading-relaxed">
              Within 3 months, Bella Cucina saw a 150% increase in orders. Staff efficiency improved by 40%, allowing them to serve more customers without hiring additional help. The digital loyalty program brought back 60% of first-time customers. Today, 75% of their orders come through the OrderFlow platform.
            </p>
          </Card>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-4xl font-bold text-white mb-6">
            Ready to Transform Your Restaurant?
          </h2>
          <p className="text-xl text-gray-300 mb-8">
            Join hundreds of successful restaurants using OrderFlow
          </p>
          <Link to={createPageUrl('Home')}>
            <Button size="lg" className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
              Get Started Today
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}