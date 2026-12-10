// Sample menu used by the admin template preview so an admin sees exactly what a
// vendor would get — rendered with the same preview components the real menu uses.
// Field names mirror the real MenuItem record (base_price, not price): the menu
// cards read base_price, so sample items must carry it or the preview crashes.
export const SAMPLE_CATEGORIES = [
  { id: 'c1', name: 'Starters', is_active: true, sort_order: 1 },
  { id: 'c2', name: 'Main Course', is_active: true, sort_order: 2 },
  { id: 'c3', name: 'Desserts', is_active: true, sort_order: 3 },
];

export const SAMPLE_ITEMS = [
  { id: 'i1', category_id: 'c1', name: 'Crispy Calamari', description: 'Lightly battered, lemon aioli', base_price: 12.5, is_available: true, is_featured: true, sort_order: 1, image_url: 'https://images.unsplash.com/photo-1599487488170-d11ec2c3a8d6?w=400' },
  { id: 'i2', category_id: 'c1', name: 'Garden Bruschetta', description: 'Tomato, basil, balsamic glaze', base_price: 8.0, is_available: true, is_featured: false, sort_order: 2, image_url: '' },
  { id: 'i3', category_id: 'c2', name: 'Wood-fired Margherita', description: 'San Marzano, fresh mozzarella', base_price: 16.0, is_available: true, is_featured: true, sort_order: 1, image_url: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=400' },
  { id: 'i4', category_id: 'c2', name: 'Truffle Mushroom Pasta', description: 'Creamy tagliatelle, shaved truffle', base_price: 18.5, is_available: true, is_featured: false, sort_order: 2, image_url: '' },
  { id: 'i5', category_id: 'c3', name: 'Tiramisu', description: 'Classic Italian dessert', base_price: 7.5, is_available: true, is_featured: true, sort_order: 1, image_url: 'https://images.unsplash.com/photo-1571877227200-a0d982c2b4a3?w=400' },
  { id: 'i6', category_id: 'c3', name: 'Lava Cake', description: 'Warm chocolate, vanilla gelato', base_price: 8.5, is_available: true, is_featured: false, sort_order: 2, image_url: '' },
];

export const SAMPLE_VENDOR = {
  vendor_store_name: 'Bella Cucina',
  vendor_slug: 'bella-cucina',
  vendor_currency: 'CAD',
  vendor_logo_url: '',
  vendor_header_bg_image: '',
  vendor_operating_hours: { monday: { open: '11:00', close: '22:00', is_closed: false } },
};