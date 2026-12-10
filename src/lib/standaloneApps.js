// Registry for the five standalone operational apps (`<route>?app=1`), each
// installed as its own PWA with its own name, icon and start_url — a vendor
// gets five distinct home-screen apps, not five copies of one.
// Screen passes add their entry here: orders → tables → kitchen → pos → queue.
export const STANDALONE_APPS = {
  orders: {
    name: 'OrderFlow Orders',
    shortName: 'Orders',
    appleTitle: 'Orders',
    path: '/OrderManagement',
    manifest: '/app-manifests/orders.webmanifest',
    icon: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/181f187e9_generated_image.png',
    themeColor: '#059669',
  },
  tables: {
    name: 'OrderFlow Tables',
    shortName: 'Tables',
    appleTitle: 'Tables',
    path: '/DiningTableManager',
    manifest: '/app-manifests/tables.webmanifest',
    icon: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/ec369cb32_generated_image.png',
    themeColor: '#D97706',
  },
  kitchen: {
    name: 'OrderFlow Kitchen',
    shortName: 'Kitchen',
    appleTitle: 'Kitchen',
    path: '/KitchenDisplay',
    manifest: '/app-manifests/kitchen.webmanifest',
    icon: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/8e6deb317_generated_image.png',
    themeColor: '#DC2626',
  },
  pos: {
    name: 'OrderFlow POS',
    shortName: 'POS',
    appleTitle: 'POS',
    path: '/StandardPOS',
    manifest: '/app-manifests/pos.webmanifest',
    icon: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/e331e7e06_generated_image.png',
    themeColor: '#2563EB',
  },
  token: {
    name: 'OrderFlow Queue Display',
    shortName: 'Queue',
    appleTitle: 'Queue',
    path: '/TokenQueueDisplay',
    manifest: '/app-manifests/token.webmanifest',
    icon: 'https://media.base44.com/images/public/694db571cf9dcb239e37fc90/31d668681_generated_image.png',
    themeColor: '#14B8A6',
  },
};