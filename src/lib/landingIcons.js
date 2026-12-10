import {
  Globe, Receipt, ChefHat, Tablet, QrCode, Truck, Star, Zap,
  BarChart3, Users, Smartphone, Tag, ShoppingBag,
} from 'lucide-react';

// Icons a landing block can name in its data (`icon: 'Globe'`). Blocks store
// the name, never the component, because block data lives in the database.
export const LANDING_ICONS = {
  Globe, Receipt, ChefHat, Tablet, QrCode, Truck, Star, Zap,
  BarChart3, Users, Smartphone, Tag, ShoppingBag,
};

export function resolveLandingIcon(name) {
  return LANDING_ICONS[name] || ShoppingBag;
}