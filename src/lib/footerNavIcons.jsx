// Built-in footer-nav icon library — 45 restaurant-relevant lucide icons.
// Searchable by label in the icon picker; every bar style and every slot
// (Cart included) can use any of these. resolveFooterNavIcon maps the stored
// kebab-case name back to the component; unknown names resolve to null so the
// renderer can fall back safely.

import {
  Utensils, UtensilsCrossed, Pizza, Coffee, CupSoda, Soup, Salad, Sandwich,
  Croissant, Drumstick, Fish, Egg, Cookie, CakeSlice, IceCreamCone, Wheat,
  Beer, Wine, Flame, Sparkles, Star, Trophy, Heart, Percent, Tag, Gift,
  Wallet, CreditCard, Bell, Clock, CalendarDays, MapPin, Phone, MessageCircle,
  QrCode, ChefHat, Store, Users, User, ShoppingCart, ReceiptText,
  Award, Calendar, List, ExternalLink,
} from 'lucide-react';

export const FOOTER_NAV_ICONS = [
  { name: 'utensils', label: 'Cutlery', Icon: Utensils },
  { name: 'utensils-crossed', label: 'Fork and knife', Icon: UtensilsCrossed },
  { name: 'pizza', label: 'Pizza', Icon: Pizza },
  { name: 'coffee', label: 'Coffee', Icon: Coffee },
  { name: 'cup-soda', label: 'Drink', Icon: CupSoda },
  { name: 'soup', label: 'Soup bowl', Icon: Soup },
  { name: 'salad', label: 'Salad', Icon: Salad },
  { name: 'sandwich', label: 'Sandwich', Icon: Sandwich },
  { name: 'croissant', label: 'Croissant', Icon: Croissant },
  { name: 'drumstick', label: 'Fried chicken', Icon: Drumstick },
  { name: 'fish', label: 'Seafood', Icon: Fish },
  { name: 'egg', label: 'Egg', Icon: Egg },
  { name: 'cookie', label: 'Dessert', Icon: Cookie },
  { name: 'cake-slice', label: 'Cake', Icon: CakeSlice },
  { name: 'ice-cream-cone', label: 'Ice cream', Icon: IceCreamCone },
  { name: 'wheat', label: 'Bakery', Icon: Wheat },
  { name: 'beer', label: 'Beer', Icon: Beer },
  { name: 'wine', label: 'Wine', Icon: Wine },
  { name: 'flame', label: 'Grill', Icon: Flame },
  { name: 'sparkles', label: 'Specials', Icon: Sparkles },
  { name: 'star', label: 'Favourites', Icon: Star },
  { name: 'trophy', label: 'Top rated', Icon: Trophy },
  { name: 'heart', label: 'Likes', Icon: Heart },
  { name: 'percent', label: 'Deals', Icon: Percent },
  { name: 'tag', label: 'Offers', Icon: Tag },
  { name: 'gift', label: 'Gift', Icon: Gift },
  { name: 'wallet', label: 'Wallet', Icon: Wallet },
  { name: 'credit-card', label: 'Pay by card', Icon: CreditCard },
  { name: 'bell', label: 'Notifications', Icon: Bell },
  { name: 'clock', label: 'Hours', Icon: Clock },
  { name: 'calendar-days', label: 'Booking', Icon: CalendarDays },
  { name: 'map-pin', label: 'Location', Icon: MapPin },
  { name: 'phone', label: 'Call us', Icon: Phone },
  { name: 'message-circle', label: 'Chat', Icon: MessageCircle },
  { name: 'qr-code', label: 'Scan QR', Icon: QrCode },
  { name: 'chef-hat', label: 'Kitchen', Icon: ChefHat },
  { name: 'store', label: 'Store', Icon: Store },
  { name: 'users', label: 'For groups', Icon: Users },
  { name: 'user', label: 'My profile', Icon: User },
  { name: 'shopping-cart', label: 'Cart', Icon: ShoppingCart },
  { name: 'receipt-text', label: 'Receipt', Icon: ReceiptText },
  { name: 'award', label: 'Reward', Icon: Award },
  { name: 'calendar', label: 'Calendar', Icon: Calendar },
  { name: 'list', label: 'List', Icon: List },
  { name: 'external-link', label: 'Website', Icon: ExternalLink },
];

const BY_NAME = Object.fromEntries(FOOTER_NAV_ICONS.map((i) => [i.name, i]));

export function resolveFooterNavIcon(name) {
  return BY_NAME[String(name)] || null;
}