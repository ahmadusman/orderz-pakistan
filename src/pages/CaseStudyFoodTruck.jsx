import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, TrendingUp, Users, ShoppingBag, Star, CheckCircle, Truck } from 'lucide-react';

export default function CaseStudyFoodTruck() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-teal-900 to-cyan-900">
      {/* Header */}
      <nav className="bg-gray-900/80 backdrop-blur-xl border-b border-teal-500/20 py-4 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <img
            src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png"
            alt="OrderFlow"
            className="h-10 w-auto"
          />
          <Link to={createPageUrl('Home')}>
            <Button variant="ghost" className="text-white hover:text-teal-400">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <Badge className="mb-4 bg-teal-500/20 text-teal-300 border border-teal-500/30 flex items-center gap-2 w-fit">
            <Truck className="w-4 h-4" />
            Example Scenario — Food Truck
          </Badge>
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            <span className="bg-gradient-to-r from-white to-teal-200 bg-clip-text text-transparent">
              How a Food Truck Could Manage Multiple Locations with One App
            </span>
          </h1>
          <p className="text-xl text-gray-300 mb-6">
            Here's how a mobile food business would scale with OrderFlow
          </p>
          <div className="bg-teal-500/10 border border-teal-500/30 rounded-lg p-4 text-sm text-teal-200/90">
            <strong>Illustrative example.</strong> This scenario shows how a typical food truck would use OrderFlow — it is not based on a real customer. Once we complete our first migrations, this page will feature real names and verified results.
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-4 gap-6">
            <Card className="bg-white/10 border-teal-500/30 p-6 text-center">
              <TrendingUp className="w-8 h-8 text-green-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">250%</p>
              <p className="text-gray-300">Revenue Growth</p>
            </Card>
            <Card className="bg-white/10 border-teal-500/30 p-6 text-center">
              <Users className="w-8 h-8 text-blue-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">3,000+</p>
              <p className="text-gray-300">App Users</p>
            </Card>
            <Card className="bg-white/10 border-teal-500/30 p-6 text-center">
              <ShoppingBag className="w-8 h-8 text-teal-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">90%</p>
              <p className="text-gray-300">Pre-orders</p>
            </Card>
            <Card className="bg-white/10 border-teal-500/30 p-6 text-center">
              <Star className="w-8 h-8 text-yellow-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">4.7</p>
              <p className="text-gray-300">Customer Rating</p>
            </Card>
          </div>
        </div>
      </section>

      {/* Story */}
      <section className="py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <Card className="bg-white/10 border-teal-500/30 p-8">
            <h2 className="text-3xl font-bold text-white mb-6">The Challenge</h2>
            <p className="text-gray-300 mb-6 leading-relaxed">
              Street Eats operated a popular burger truck that moved between different locations daily. Finding customers at each spot was difficult, and managing cash payments while cooking was chaotic. They needed a way to notify customers of their location and take orders before arriving at each stop.
            </p>
            
            <h2 className="text-3xl font-bold text-white mb-6 mt-8">The Solution</h2>
            <p className="text-gray-300 mb-6 leading-relaxed">
              OrderFlow's mobile app became Street Eats' game-changer. Customers could see the truck's daily schedule and location in real-time. Pre-orders allowed them to skip the queue—food was ready when they arrived. Push notifications alerted fans when the truck was nearby, and WhatsApp integration made it easy to announce daily specials.
            </p>

            <h2 className="text-3xl font-bold text-white mb-6 mt-8">Key Features Used</h2>
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Location Updates</p>
                  <p className="text-gray-400 text-sm">Daily schedule in-app</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Pre-Order System</p>
                  <p className="text-gray-400 text-sm">Order ahead, skip queue</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Push Notifications</p>
                  <p className="text-gray-400 text-sm">Alert customers nearby</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Digital Payments</p>
                  <p className="text-gray-400 text-sm">Cashless transactions</p>
                </div>
              </div>
            </div>

            <h2 className="text-3xl font-bold text-white mb-6 mt-8">The Results</h2>
            <p className="text-gray-300 leading-relaxed">
              Pre-orders went from 10% to 90% of sales. The predictable order flow allowed them to prep ingredients better, reducing waste by 60%. They expanded to 3 trucks serving different areas, all managed through one OrderFlow account. Revenue grew 250%, and they're planning their first permanent location—still powered by OrderFlow.
            </p>
          </Card>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-4xl font-bold text-white mb-6">
            Ready to Scale Your Food Truck?
          </h2>
          <p className="text-xl text-gray-300 mb-8">
            Join the mobile food revolution with OrderFlow
          </p>
          <Link to={createPageUrl('Home')}>
            <Button size="lg" className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700">
              Get Started Today
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}