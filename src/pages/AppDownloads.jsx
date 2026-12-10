import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  Smartphone, Monitor, ChefHat, Receipt, 
  ExternalLink, ArrowLeft, QrCode, Copy, CheckCircle,
  Wifi, WifiOff, Info, ShoppingBag
} from 'lucide-react';

const APP_CONFIGS = [
  {
    id: 'pos',
    name: 'POS App',
    description: 'Point of Sale system for taking orders at the counter',
    icon: Receipt,
    color: 'from-blue-500 to-indigo-600',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200',
    page: 'POSApp',
    features: ['Take counter & dine-in orders', 'Manage cart and checkout', 'Print receipts', 'Import online orders', 'Customer search & history'],
    bestFor: 'Tablets at cashier counter',
    note: 'Printing to a Bluetooth or USB receipt printer works only in Chrome on an Android tablet. Open the POS in Chrome, pair your printer, then Add to Home Screen. An iPad can run the POS but cannot print to a Bluetooth or USB receipt printer — buy the printer knowing this.'
  },
  {
    id: 'kds',
    name: 'Kitchen Display',
    description: 'Kitchen Display System for order preparation',
    icon: ChefHat,
    color: 'from-orange-500 to-red-600',
    bgColor: 'bg-orange-50',
    borderColor: 'border-orange-200',
    page: 'KitchenDisplayApp',
    features: ['View all kitchen orders', 'Update order status', 'Track item preparation', 'Sound notifications', 'Dispatch to delivery'],
    bestFor: 'Kitchen display screens'
  },
  {
    id: 'orders',
    name: 'Order Management',
    description: 'Track and manage all incoming orders',
    icon: ShoppingBag,
    color: 'from-purple-500 to-violet-600',
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-200',
    page: 'OrderManagementApp',
    features: ['View all orders in real-time', 'Update order status', 'Filter by status & type', 'Customer communication', 'Order history & details'],
    bestFor: 'Manager tablets & phones'
  }
];

const AppCard = React.memo(({ app, copied, onCopy }) => {
  const url = `${window.location.origin}${createPageUrl(app.page)}`;
  
  return (
    <Card className={`${app.borderColor} border-2 overflow-hidden`}>
      <div className={`h-2 bg-gradient-to-r ${app.color}`} />
      <CardHeader className={app.bgColor}>
        <div className="flex items-center gap-4">
          <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${app.color} flex items-center justify-center shadow-lg`}>
            <app.icon className="w-8 h-8 text-white" />
          </div>
          <div>
            <CardTitle className="text-2xl">{app.name}</CardTitle>
            <CardDescription className="text-base">{app.description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6 space-y-6">
        <div>
          <p className="font-semibold mb-3">Features:</p>
          <ul className="space-y-2">
            {app.features.map((feature, idx) => (
              <li key={idx} className="flex items-center gap-2 text-sm text-gray-700">
                <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                {feature}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-2 text-sm text-gray-600">
          <Monitor className="w-4 h-4" />
          <span><strong>Best for:</strong> {app.bestFor}</span>
        </div>

        {app.note && (
          <div className="flex items-start gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <span>{app.note}</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={url}
              readOnly
              className="flex-1 px-3 py-2 bg-gray-100 border rounded-lg text-sm"
            />
            <Button variant="outline" size="sm" onClick={() => onCopy(url, app.id)}>
              {copied === app.id ? <CheckCircle className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Button
              className={`bg-gradient-to-r ${app.color} text-white`}
              onClick={() => window.open(url, '_blank')}
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              Open App
            </Button>
            <Button
              variant="outline"
              onClick={() => window.open(`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(url)}`, '_blank')}
            >
              <QrCode className="w-4 h-4 mr-2" />
              QR Code
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});

export default function AppDownloads() {
  const [copied, setCopied] = useState(null);
  const navigate = useNavigate();

  const { data: user, isLoading } = useQuery({
    queryKey: ['app-downloads-user'],
    queryFn: () => base44.auth.me(),
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000
  });

  const copyToClipboard = useCallback((text, id) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!user) {
    base44.auth.redirectToLogin();
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl('VendorDashboard'))}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
        </div>

        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold mb-4">Download Apps</h1>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Install our PWA apps on your devices for the best experience.
          </p>
        </div>

        <Card className="mb-8 border-blue-200 bg-blue-50">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-blue-900">How to Install PWA Apps</p>
                <p className="text-sm text-blue-800 mt-1">
                  <strong>Android:</strong> Open in Chrome → Tap "Install" or menu → "Add to Home Screen"<br />
                  <strong>iOS:</strong> Open in Safari → Tap Share → "Add to Home Screen"<br />
                  <strong>Desktop:</strong> Open in Chrome/Edge → Click install icon in address bar
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {APP_CONFIGS.map((app) => (
            <AppCard key={app.id} app={app} copied={copied} onCopy={copyToClipboard} />
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-6 mt-10">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="w-5 h-5" />
                Installation Tips
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {['Open in Chrome', 'Look for Install Banner', 'Install & Launch'].map((step, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-sm flex-shrink-0">
                      {i + 1}
                    </div>
                    <p className="text-sm text-gray-600 pt-1">{step}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wifi className="w-5 h-5" />
                Connectivity
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-start gap-3">
                <WifiOff className="w-5 h-5 text-gray-400 flex-shrink-0" />
                <p className="text-sm text-gray-600">
                  These PWA apps require internet for real-time order syncing. 
                  Static assets are cached for faster loading.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}