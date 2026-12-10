import { toast } from '@/lib/dialogs';
import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Bell, BellOff, X } from 'lucide-react';

export default function PushNotificationManager({ vendorId, vendorName }) {
  const [permission, setPermission] = useState('default');
  const [showPrompt, setShowPrompt] = useState(false);
  const [subscription, setSubscription] = useState(null);

  useEffect(() => {
    if ('Notification' in window) {
      setPermission(Notification.permission);
      
      // Check if already subscribed
      if ('serviceWorker' in navigator && Notification.permission === 'granted') {
        navigator.serviceWorker.ready.then((registration) => {
          registration.pushManager.getSubscription().then((sub) => {
            setSubscription(sub);
          });
        });
      }

      // Show prompt after 10 seconds if not granted and not dismissed
      const dismissed = localStorage.getItem(`push_prompt_dismissed_${vendorId}`);
      if (Notification.permission === 'default' && !dismissed) {
        const timer = setTimeout(() => setShowPrompt(true), 10000);
        return () => clearTimeout(timer);
      }
    }
  }, [vendorId]);

  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      toast.info('This browser does not support notifications');
      return;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result === 'granted') {
        setShowPrompt(false);
        
        // Show welcome notification
        new Notification(`Welcome to ${vendorName}!`, {
          body: 'You\'ll now receive updates on special offers and order status',
          icon: '/icon-192x192.png',
          badge: '/icon-192x192.png'
        });

        // Subscribe to push notifications
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.ready.then(async (registration) => {
            try {
              const sub = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(
                  'BEl62iUYgUivxIkv69yViEuiBIa-Ib27SawkmGZwBI3jJMvDxzm79cqQHGXRsJPF7fGl5QRNx1n-cPJhiX8-Mko'
                )
              });
              setSubscription(sub);
            } catch (error) {
              console.error('Push subscription failed:', error);
            }
          });
        }
      } else {
        setShowPrompt(false);
      }
    } catch (error) {
      console.error('Notification permission error:', error);
    }
  };

  const dismissPrompt = () => {
    setShowPrompt(false);
    localStorage.setItem(`push_prompt_dismissed_${vendorId}`, 'true');
  };

  // Helper function to convert base64 to Uint8Array
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  if (!showPrompt || permission === 'granted' || permission === 'denied') {
    return null;
  }

  return (
    <div className="fixed bottom-20 left-4 right-4 z-50 max-w-md mx-auto animate-slide-up">
      <Card className="bg-gradient-to-r from-blue-600 to-purple-600 text-white border-none shadow-2xl">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
              <Bell className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <h3 className="font-bold mb-1">Stay Updated!</h3>
              <p className="text-sm text-white/90 mb-3">
                Get notified about special offers, order updates, and exclusive deals
              </p>
              <div className="flex gap-2">
                <Button
                  onClick={requestNotificationPermission}
                  size="sm"
                  className="bg-white text-blue-600 hover:bg-blue-50 font-semibold"
                >
                  <Bell className="w-4 h-4 mr-2" />
                  Enable
                </Button>
                <Button
                  onClick={dismissPrompt}
                  size="sm"
                  variant="ghost"
                  className="text-white/80 hover:bg-white/20"
                >
                  Not Now
                </Button>
              </div>
            </div>
            <Button
              onClick={dismissPrompt}
              variant="ghost"
              size="sm"
              className="text-white/80 hover:text-white hover:bg-white/20 p-1 h-auto"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}