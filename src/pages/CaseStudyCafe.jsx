import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, TrendingUp, Users, ShoppingBag, Star, CheckCircle, Coffee } from 'lucide-react';

export default function CaseStudyCafe() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-amber-900 to-orange-900">
      {/* Header */}
      <nav className="bg-gray-900/80 backdrop-blur-xl border-b border-amber-500/20 py-4 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <img
            src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png"
            alt="OrderFlow"
            className="h-10 w-auto"
          />
          <Link to={createPageUrl('Home')}>
            <Button variant="ghost" className="text-white hover:text-amber-400">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <Badge className="mb-4 bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-2 w-fit">
            <Coffee className="w-4 h-4" />
            Example Scenario — Cafe
          </Badge>
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            <span className="bg-gradient-to-r from-white to-amber-200 bg-clip-text text-transparent">
              How a Cafe Would Double Sales with Mobile Ordering
            </span>
          </h1>
          <p className="text-xl text-gray-300 mb-6">
            Here's how a small coffee shop could use OrderFlow to become a neighborhood favorite
          </p>
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 text-sm text-amber-200/90">
            <strong>Illustrative example.</strong> This scenario shows how a typical cafe would use OrderFlow — it is not based on a real customer. Once we complete our first migrations, this page will feature real names and verified results.
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-4 gap-6">
            <Card className="bg-white/10 border-amber-500/30 p-6 text-center">
              <TrendingUp className="w-8 h-8 text-green-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">200%</p>
              <p className="text-gray-300">Sales Growth</p>
            </Card>
            <Card className="bg-white/10 border-amber-500/30 p-6 text-center">
              <Users className="w-8 h-8 text-blue-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">1,200+</p>
              <p className="text-gray-300">Regular Customers</p>
            </Card>
            <Card className="bg-white/10 border-amber-500/30 p-6 text-center">
              <ShoppingBag className="w-8 h-8 text-amber-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">85%</p>
              <p className="text-gray-300">Mobile Orders</p>
            </Card>
            <Card className="bg-white/10 border-amber-500/30 p-6 text-center">
              <Star className="w-8 h-8 text-yellow-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">4.9</p>
              <p className="text-gray-300">App Rating</p>
            </Card>
          </div>
        </div>
      </section>

      {/* Story */}
      <section className="py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <Card className="bg-white/10 border-amber-500/30 p-8">
            <h2 className="text-3xl font-bold text-white mb-6">The Challenge</h2>
            <p className="text-gray-300 mb-6 leading-relaxed">
              Brew & Beans was a cozy neighborhood cafe in Lahore with long morning queues. Customers waiting for their coffee often left frustrated, and the limited seating meant lost revenue. The owners knew they needed to serve more customers without expanding physically.
            </p>
            
            <h2 className="text-3xl font-bold text-white mb-6 mt-8">The Solution</h2>
            <p className="text-gray-300 mb-6 leading-relaxed">
              OrderFlow's mobile-first approach was perfect for Brew & Beans. Customers could now order ahead through the PWA app and pick up their coffee without waiting in line. The cafe added QR codes at tables for seated customers to browse pastries and snacks. WhatsApp integration made it easy for regular customers to place repeat orders.
            </p>

            <h2 className="text-3xl font-bold text-white mb-6 mt-8">Key Features Used</h2>
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Order Ahead with PWA</p>
                  <p className="text-gray-400 text-sm">Skip the queue, grab and go</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Customization Options</p>
                  <p className="text-gray-400 text-sm">Perfect coffee, every time</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">WhatsApp Integration</p>
                  <p className="text-gray-400 text-sm">Quick reorders for regulars</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Loyalty Rewards</p>
                  <p className="text-gray-400 text-sm">Free coffee after 10 visits</p>
                </div>
              </div>
            </div>

            <h2 className="text-3xl font-bold text-white mb-6 mt-8">The Results</h2>
            <p className="text-gray-300 leading-relaxed">
              Within 2 months, 85% of orders came through the app. Morning rush efficiency improved dramatically—customers loved skipping the queue. The loyalty program brought customers back 3x more often. Revenue doubled, and they opened a second location within a year, both powered by OrderFlow.
            </p>
          </Card>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-4xl font-bold text-white mb-6">
            Ready to Transform Your Cafe?
          </h2>
          <p className="text-xl text-gray-300 mb-8">
            Join the digital coffee revolution with OrderFlow
          </p>
          <Link to={createPageUrl('Home')}>
            <Button size="lg" className="bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700">
              Get Started Today
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}