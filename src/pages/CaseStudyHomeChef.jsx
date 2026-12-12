import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, TrendingUp, Users, ShoppingBag, Star, CheckCircle, ChefHat } from 'lucide-react';

export default function CaseStudyHomeChef() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-pink-900 to-rose-900">
      {/* Header */}
      <nav className="bg-gray-900/80 backdrop-blur-xl border-b border-pink-500/20 py-4 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <img
            src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png"
            alt="OrderFlow"
            className="h-10 w-auto"
          />
          <Link to={createPageUrl('Home')}>
            <Button variant="ghost" className="text-white hover:text-pink-400">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <Badge className="mb-4 bg-pink-500/20 text-pink-300 border border-pink-500/30 flex items-center gap-2 w-fit">
            <ChefHat className="w-4 h-4" />
            Example Scenario — Home Chef
          </Badge>
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            <span className="bg-gradient-to-r from-white to-pink-200 bg-clip-text text-transparent">
              How a Home Chef Could Turn Their Kitchen Into a Thriving Business
            </span>
          </h1>
          <p className="text-xl text-gray-300 mb-6">
            Here's how a home chef could launch a professional delivery service in 30 days
          </p>
          <div className="bg-pink-500/10 border border-pink-500/30 rounded-lg p-4 text-sm text-pink-200/90">
            <strong>Illustrative example.</strong> This scenario shows how a typical home chef would use OrderFlow — it is not based on a real customer. Once we complete our first migrations, this page will feature real names and verified results.
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-4 gap-6">
            <Card className="bg-white/10 border-pink-500/30 p-6 text-center">
              <TrendingUp className="w-8 h-8 text-green-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">300%</p>
              <p className="text-gray-300">Order Growth</p>
            </Card>
            <Card className="bg-white/10 border-pink-500/30 p-6 text-center">
              <Users className="w-8 h-8 text-blue-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">800+</p>
              <p className="text-gray-300">Weekly Orders</p>
            </Card>
            <Card className="bg-white/10 border-pink-500/30 p-6 text-center">
              <ShoppingBag className="w-8 h-8 text-pink-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">Rs 150K</p>
              <p className="text-gray-300">Monthly Revenue</p>
            </Card>
            <Card className="bg-white/10 border-pink-500/30 p-6 text-center">
              <Star className="w-8 h-8 text-yellow-400 mx-auto mb-3" />
              <p className="text-4xl font-bold text-white mb-2">5.0</p>
              <p className="text-gray-300">Perfect Rating</p>
            </Card>
          </div>
        </div>
      </section>

      {/* Story */}
      <section className="py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <Card className="bg-white/10 border-pink-500/30 p-8">
            <h2 className="text-3xl font-bold text-white mb-6">The Challenge</h2>
            <p className="text-gray-300 mb-6 leading-relaxed">
              Sara was a passionate home cook who started selling homemade meals to friends and family. Managing orders through WhatsApp messages was chaotic—customers forgot to send addresses, she missed orders during busy hours, and there was no way to showcase her daily menu professionally.
            </p>
            
            <h2 className="text-3xl font-bold text-white mb-6 mt-8">The Solution</h2>
            <p className="text-gray-300 mb-6 leading-relaxed">
              OrderFlow gave Sara a professional platform overnight. She created a beautiful digital menu with photos of her dishes, set up delivery zones around her neighborhood, and automated order notifications. Customers could now browse her daily specials, customize meals, and schedule pickup times—all from their phones.
            </p>

            <h2 className="text-3xl font-bold text-white mb-6 mt-8">Key Features Used</h2>
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Daily Menu Updates</p>
                  <p className="text-gray-400 text-sm">Fresh offerings every day</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Delivery Zone Management</p>
                  <p className="text-gray-400 text-sm">Automated area coverage</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Scheduled Orders</p>
                  <p className="text-gray-400 text-sm">Plan ahead for lunch/dinner</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                <div>
                  <p className="text-white font-semibold">Customer Database</p>
                  <p className="text-gray-400 text-sm">Build loyal customer base</p>
                </div>
              </div>
            </div>

            <h2 className="text-3xl font-bold text-white mb-6 mt-8">The Results</h2>
            <p className="text-gray-300 leading-relaxed">
              In just 30 days, Sara's orders tripled. She hired help to manage the kitchen and added two delivery riders. The professional platform gave her credibility—corporate clients started ordering catering. Today, she runs a successful home-based food business serving 800+ orders weekly, all managed through OrderFlow's simple dashboard.
            </p>
          </Card>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-4xl font-bold text-white mb-6">
            Ready to Start Your Food Business?
          </h2>
          <p className="text-xl text-gray-300 mb-8">
            Turn your passion into profit with OrderFlow
          </p>
          <Link to={createPageUrl('Home')}>
            <Button size="lg" className="bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700">
              Get Started Today
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}