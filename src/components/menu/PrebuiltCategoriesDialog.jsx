import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Download, Check, Loader2, Globe, Utensils } from 'lucide-react';

export const CUISINE_CATEGORIES = {
  pakistani: {
    name: 'Pakistani',
    flag: '🇵🇰',
    categories: [
      { name: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=200&h=200&fit=crop', description: 'Aromatic rice dishes' },
      { name: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=200&h=200&fit=crop', description: 'Traditional wok dishes' },
      { name: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=200&h=200&fit=crop', description: 'Grilled meats & kebabs' },
      { name: 'Nihari & Paya', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=200&h=200&fit=crop', description: 'Slow-cooked stews' },
      { name: 'Haleem', image: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=200&h=200&fit=crop', description: 'Traditional meat porridge' },
      { name: 'Chapli Kebab', image: 'https://images.unsplash.com/photo-1603360946369-dc9bb6258143?w=200&h=200&fit=crop', description: 'Peshawari flat kebabs' },
      { name: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=200&h=200&fit=crop', description: 'Fresh breads' },
      { name: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=200&h=200&fit=crop', description: 'Lentils & vegetables' },
      { name: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=200&h=200&fit=crop', description: 'Morning favorites' },
      { name: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Kheer, Gulab Jamun, etc.' },
    ]
  },
  indian: {
    name: 'Indian',
    flag: '🇮🇳',
    categories: [
      { name: 'Tandoori', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=200&h=200&fit=crop', description: 'Clay oven specialties' },
      { name: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=200&h=200&fit=crop', description: 'Rich curry dishes' },
      { name: 'Biryani', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=200&h=200&fit=crop', description: 'Hyderabadi & Lucknowi' },
      { name: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=200&h=200&fit=crop', description: 'South Indian favorites' },
      { name: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=200&h=200&fit=crop', description: 'Street food snacks' },
      { name: 'Thali', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=200&h=200&fit=crop', description: 'Complete meal platters' },
      { name: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=200&h=200&fit=crop', description: 'Cottage cheese specialties' },
      { name: 'Indian Breads', image: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=200&h=200&fit=crop', description: 'Naan, Roti, Paratha' },
      { name: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Mithai & desserts' },
    ]
  },
  chinese: {
    name: 'Chinese',
    flag: '🇨🇳',
    categories: [
      { name: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=200&h=200&fit=crop', description: 'Chow mein, Lo mein' },
      { name: 'Fried Rice', image: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=200&h=200&fit=crop', description: 'Wok-fried rice dishes' },
      { name: 'Dim Sum', image: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=200&h=200&fit=crop', description: 'Steamed dumplings' },
      { name: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=200&h=200&fit=crop', description: 'Indo-Chinese favorites' },
      { name: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop', description: 'Hot & sour, corn soup' },
      { name: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1539755530862-00f623c00f52?w=200&h=200&fit=crop', description: 'Crispy appetizers' },
      { name: 'Szechuan', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=200&h=200&fit=crop', description: 'Spicy Sichuan dishes' },
      { name: 'Sweet & Sour', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=200&h=200&fit=crop', description: 'Classic Chinese flavors' },
    ]
  },
  italian: {
    name: 'Italian',
    flag: '🇮🇹',
    categories: [
      { name: 'Pizza', image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=200&h=200&fit=crop', description: 'Wood-fired & classic' },
      { name: 'Pasta', image: 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?w=200&h=200&fit=crop', description: 'Spaghetti, Penne, etc.' },
      { name: 'Risotto', image: 'https://images.unsplash.com/photo-1476124369491-e7addf5db371?w=200&h=200&fit=crop', description: 'Creamy rice dishes' },
      { name: 'Lasagna', image: 'https://images.unsplash.com/photo-1574894709920-11b28e7367e3?w=200&h=200&fit=crop', description: 'Layered pasta bakes' },
      { name: 'Antipasti', image: 'https://images.unsplash.com/photo-1541014741259-de529411b96a?w=200&h=200&fit=crop', description: 'Italian starters' },
      { name: 'Italian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Tiramisu, Panna Cotta' },
    ]
  },
  arabic: {
    name: 'Arabic',
    flag: '🇸🇦',
    categories: [
      { name: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=200&h=200&fit=crop', description: 'Grilled meat wraps' },
      { name: 'Kebabs', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=200&h=200&fit=crop', description: 'Shish & Kofta kebabs' },
      { name: 'Mezze', image: 'https://images.unsplash.com/photo-1541014741259-de529411b96a?w=200&h=200&fit=crop', description: 'Hummus, Falafel, etc.' },
      { name: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=200&h=200&fit=crop', description: 'Arabian rice dishes' },
      { name: 'Fattoush & Salads', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200&h=200&fit=crop', description: 'Fresh Middle Eastern salads' },
      { name: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=200&h=200&fit=crop', description: 'Mixed grill platters' },
      { name: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Baklava, Kunafa' },
    ]
  },
  american: {
    name: 'American',
    flag: '🇺🇸',
    categories: [
      { name: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200&h=200&fit=crop', description: 'Classic American burgers' },
      { name: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=200&h=200&fit=crop', description: 'Crispy & juicy' },
      { name: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062126-d7d2a03434ec?w=200&h=200&fit=crop', description: 'American classics' },
      { name: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=200&h=200&fit=crop', description: 'Premium cuts' },
      { name: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?w=200&h=200&fit=crop', description: 'Smoked & grilled' },
      { name: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=200&h=200&fit=crop', description: 'Deli favorites' },
      { name: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=200&h=200&fit=crop', description: 'Crispy sides' },
      { name: 'American Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Cheesecake, Brownies' },
    ]
  },
  british: {
    name: 'British',
    flag: '🇬🇧',
    categories: [
      { name: 'Fish & Chips', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=200&h=200&fit=crop', description: 'Classic British' },
      { name: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1574894709920-11b28e7367e3?w=200&h=200&fit=crop', description: 'Meat & veggie pies' },
      { name: 'Roasts', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=200&h=200&fit=crop', description: 'Sunday roast dinners' },
      { name: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?w=200&h=200&fit=crop', description: 'Full English' },
      { name: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1558160074-4d7d8bdf4256?w=200&h=200&fit=crop', description: 'Scones & sandwiches' },
    ]
  },
  canadian: {
    name: 'Canadian',
    flag: '🇨🇦',
    categories: [
      { name: 'Poutine', image: 'https://images.unsplash.com/photo-1586805608485-add336722759?w=200&h=200&fit=crop', description: 'Fries, gravy & cheese curds' },
      { name: 'Montreal Smoked Meat', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=200&h=200&fit=crop', description: 'Deli classic' },
      { name: 'Canadian Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200&h=200&fit=crop', description: 'Gourmet burgers' },
      { name: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Maple-infused treats' },
    ]
  },
  mexican: {
    name: 'Mexican',
    flag: '🇲🇽',
    categories: [
      { name: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=200&h=200&fit=crop', description: 'Authentic tacos' },
      { name: 'Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=200&h=200&fit=crop', description: 'Loaded burritos' },
      { name: 'Quesadillas', image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=200&h=200&fit=crop', description: 'Cheesy tortillas' },
      { name: 'Nachos', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=200&h=200&fit=crop', description: 'Loaded nachos' },
      { name: 'Enchiladas', image: 'https://images.unsplash.com/photo-1534352956036-cd81e27dd615?w=200&h=200&fit=crop', description: 'Rolled tortilla dishes' },
      { name: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Churros, Tres Leches' },
    ]
  },
  thai: {
    name: 'Thai',
    flag: '🇹🇭',
    categories: [
      { name: 'Pad Thai', image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?w=200&h=200&fit=crop', description: 'Stir-fried noodles' },
      { name: 'Thai Curries', image: 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=200&h=200&fit=crop', description: 'Green, Red, Yellow' },
      { name: 'Tom Yum', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop', description: 'Hot & sour soup' },
      { name: 'Thai Salads', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200&h=200&fit=crop', description: 'Som Tum, Larb' },
      { name: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Mango sticky rice' },
    ]
  },
  japanese: {
    name: 'Japanese',
    flag: '🇯🇵',
    categories: [
      { name: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=200&h=200&fit=crop', description: 'Fresh sushi rolls' },
      { name: 'Ramen', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=200&h=200&fit=crop', description: 'Japanese noodle soup' },
      { name: 'Tempura', image: 'https://images.unsplash.com/photo-1539755662778-989d0524087e?w=200&h=200&fit=crop', description: 'Crispy fried dishes' },
      { name: 'Teriyaki', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=200&h=200&fit=crop', description: 'Glazed grilled dishes' },
      { name: 'Donburi', image: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=200&h=200&fit=crop', description: 'Rice bowl dishes' },
    ]
  },
  turkish: {
    name: 'Turkish',
    flag: '🇹🇷',
    categories: [
      { name: 'Doner Kebab', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=200&h=200&fit=crop', description: 'Rotating meat grill' },
      { name: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=200&h=200&fit=crop', description: 'Adana, Urfa kebabs' },
      { name: 'Pide & Lahmacun', image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=200&h=200&fit=crop', description: 'Turkish flatbreads' },
      { name: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?w=200&h=200&fit=crop', description: 'Traditional spread' },
      { name: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Baklava, Turkish Delight' },
    ]
  },
  general: {
    name: 'General',
    flag: '🍽️',
    categories: [
      { name: 'Appetizers', image: 'https://images.unsplash.com/photo-1541014741259-de529411b96a?w=200&h=200&fit=crop', description: 'Starters & snacks' },
      { name: 'Main Course', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=200&h=200&fit=crop', description: 'Main dishes' },
      { name: 'Beverages', image: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=200&h=200&fit=crop', description: 'Drinks & refreshments' },
      { name: 'Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Sweet treats' },
      { name: 'Salads', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200&h=200&fit=crop', description: 'Fresh salads' },
      { name: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop', description: 'Hot soups' },
      { name: 'Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=200&h=200&fit=crop', description: 'Side dishes' },
      { name: 'Specials', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=200&h=200&fit=crop', description: 'Chef specials' },
    ]
  },
  fastfood: {
    name: 'Fast Food',
    flag: '🍔',
    categories: [
      { name: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=200&h=200&fit=crop', description: 'Beef, chicken & veggie burgers' },
      { name: 'Pizza', image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=200&h=200&fit=crop', description: 'Classic & gourmet pizzas' },
      { name: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=200&h=200&fit=crop', description: 'Crispy fried chicken' },
      { name: 'Fries & Loaded Fries', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=200&h=200&fit=crop', description: 'French fries & toppings' },
      { name: 'Sandwiches & Wraps', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=200&h=200&fit=crop', description: 'Subs, clubs & wraps' },
      { name: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062126-d7d2a03434ec?w=200&h=200&fit=crop', description: 'Classic hot dogs' },
      { name: 'Nuggets & Tenders', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=200&h=200&fit=crop', description: 'Chicken nuggets & strips' },
      { name: 'Wings', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=200&h=200&fit=crop', description: 'Buffalo & BBQ wings' },
      { name: 'Tacos & Burritos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=200&h=200&fit=crop', description: 'Mexican fast food' },
      { name: 'Onion Rings', image: 'https://images.unsplash.com/photo-1639024471283-03518883512d?w=200&h=200&fit=crop', description: 'Crispy onion rings' },
      { name: 'Shakes & Floats', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=200&h=200&fit=crop', description: 'Milkshakes & ice cream floats' },
      { name: 'Combo Meals', image: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?w=200&h=200&fit=crop', description: 'Value meal deals' },
    ]
  },
  korean: {
    name: 'Korean',
    flag: '🇰🇷',
    categories: [
      { name: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=200&h=200&fit=crop', description: 'Grilled meats & banchan' },
      { name: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=200&h=200&fit=crop', description: 'Mixed rice bowls' },
      { name: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=200&h=200&fit=crop', description: 'Crispy Korean chicken' },
      { name: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224964978-2257b960c3d3?w=200&h=200&fit=crop', description: 'Fermented vegetables' },
      { name: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=200&h=200&fit=crop', description: 'Jjigae & hot pots' },
      { name: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=200&h=200&fit=crop', description: 'Korean rice rolls' },
    ]
  },
  vietnamese: {
    name: 'Vietnamese',
    flag: '🇻🇳',
    categories: [
      { name: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=200&h=200&fit=crop', description: 'Traditional noodle soups' },
      { name: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=200&h=200&fit=crop', description: 'Vietnamese sandwiches' },
      { name: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=200&h=200&fit=crop', description: 'Fresh & fried rolls' },
      { name: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=200&h=200&fit=crop', description: 'Com tam & rice plates' },
      { name: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1511690656952-34342bb7c2f2?w=200&h=200&fit=crop', description: 'Rice vermicelli bowls' },
      { name: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=200&h=200&fit=crop', description: 'Ca phe & drinks' },
    ]
  },
  greek: {
    name: 'Greek',
    flag: '🇬🇷',
    categories: [
      { name: 'Gyros & Souvlaki', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=200&h=200&fit=crop', description: 'Greek wraps & skewers' },
      { name: 'Mezze', image: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=200&h=200&fit=crop', description: 'Small plates & dips' },
      { name: 'Greek Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=200&h=200&fit=crop', description: 'Fresh Mediterranean salads' },
      { name: 'Moussaka', image: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=200&h=200&fit=crop', description: 'Layered casseroles' },
      { name: 'Grilled Seafood', image: 'https://images.unsplash.com/photo-1534604973900-c43ab4c2e0ab?w=200&h=200&fit=crop', description: 'Fresh fish & seafood' },
      { name: 'Baklava & Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=200&h=200&fit=crop', description: 'Greek sweets' },
    ]
  },
  french: {
    name: 'French',
    flag: '🇫🇷',
    categories: [
      { name: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=200&h=200&fit=crop', description: 'French bakery items' },
      { name: 'French Onion Soup', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop', description: 'Classic soups' },
      { name: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=200&h=200&fit=crop', description: 'Sweet & savory crepes' },
      { name: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1608039829572-39a85af15878?w=200&h=200&fit=crop', description: 'Savory tarts' },
      { name: 'French Entrees', image: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=200&h=200&fit=crop', description: 'Main courses' },
      { name: 'French Desserts', image: 'https://images.unsplash.com/photo-1470124182917-cc6e71b22ecc?w=200&h=200&fit=crop', description: 'Macarons & more' },
    ]
  },
  spanish: {
    name: 'Spanish',
    flag: '🇪🇸',
    categories: [
      { name: 'Tapas', image: 'https://images.unsplash.com/photo-1515443961218-a51367888e4b?w=200&h=200&fit=crop', description: 'Small plates & appetizers' },
      { name: 'Paella', image: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?w=200&h=200&fit=crop', description: 'Spanish rice dishes' },
      { name: 'Churros', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898c?w=200&h=200&fit=crop', description: 'Fried dough treats' },
      { name: 'Bocadillos', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=200&h=200&fit=crop', description: 'Spanish sandwiches' },
      { name: 'Gazpacho & Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop', description: 'Cold & hot soups' },
      { name: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1534604973900-c43ab4c2e0ab?w=200&h=200&fit=crop', description: 'Fresh seafood dishes' },
    ]
  },
  lebanese: {
    name: 'Lebanese',
    flag: '🇱🇧',
    categories: [
      { name: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=200&h=200&fit=crop', description: 'Chickpea & eggplant dips' },
      { name: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=200&h=200&fit=crop', description: 'Marinated meat wraps' },
      { name: 'Falafel', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=200&h=200&fit=crop', description: 'Fried chickpea balls' },
      { name: 'Manakish', image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=200&h=200&fit=crop', description: 'Lebanese flatbreads' },
      { name: 'Grilled Meats', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=200&h=200&fit=crop', description: 'Kebabs & kofta' },
      { name: 'Lebanese Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=200&h=200&fit=crop', description: 'Knafeh & sweets' },
    ]
  },
  indonesian: {
    name: 'Indonesian',
    flag: '🇮🇩',
    categories: [
      { name: 'Nasi Goreng', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=200&h=200&fit=crop', description: 'Indonesian fried rice' },
      { name: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=200&h=200&fit=crop', description: 'Grilled skewers' },
      { name: 'Mie Goreng', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=200&h=200&fit=crop', description: 'Fried noodles' },
      { name: 'Rendang', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=200&h=200&fit=crop', description: 'Spicy meat dishes' },
      { name: 'Gado-Gado', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200&h=200&fit=crop', description: 'Vegetable salads' },
      { name: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Sweet treats' },
    ]
  },
  malaysian: {
    name: 'Malaysian',
    flag: '🇲🇾',
    categories: [
      { name: 'Nasi Lemak', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=200&h=200&fit=crop', description: 'Coconut rice dishes' },
      { name: 'Laksa', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=200&h=200&fit=crop', description: 'Spicy noodle soups' },
      { name: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=200&h=200&fit=crop', description: 'Flatbreads & curries' },
      { name: 'Char Kway Teow', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=200&h=200&fit=crop', description: 'Stir-fried noodles' },
      { name: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=200&h=200&fit=crop', description: 'Grilled skewers' },
      { name: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=200&h=200&fit=crop', description: 'Teh tarik & more' },
    ]
  },
  persian: {
    name: 'Persian',
    flag: '🇮🇷',
    categories: [
      { name: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=200&h=200&fit=crop', description: 'Grilled meat skewers' },
      { name: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=200&h=200&fit=crop', description: 'Polo & tahdig' },
      { name: 'Stews', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop', description: 'Ghormeh sabzi & more' },
      { name: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=200&h=200&fit=crop', description: 'Appetizers & dips' },
      { name: 'Persian Bread', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=200&h=200&fit=crop', description: 'Fresh baked breads' },
      { name: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Saffron & rose sweets' },
    ]
  },
  ethiopian: {
    name: 'Ethiopian',
    flag: '🇪🇹',
    categories: [
      { name: 'Injera & Stews', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=200&h=200&fit=crop', description: 'Flatbread with wots' },
      { name: 'Tibs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=200&h=200&fit=crop', description: 'Sautéed meat dishes' },
      { name: 'Vegetarian Platters', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200&h=200&fit=crop', description: 'Lentil & veggie dishes' },
      { name: 'Ethiopian Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=200&h=200&fit=crop', description: 'Traditional coffee' },
    ]
  },
  brazilian: {
    name: 'Brazilian',
    flag: '🇧🇷',
    categories: [
      { name: 'Churrasco', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=200&h=200&fit=crop', description: 'Brazilian BBQ' },
      { name: 'Feijoada', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=200&h=200&fit=crop', description: 'Black bean stew' },
      { name: 'Pão de Queijo', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=200&h=200&fit=crop', description: 'Cheese bread' },
      { name: 'Açaí Bowls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=200&h=200&fit=crop', description: 'Açaí & fruit bowls' },
      { name: 'Coxinha', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=200&h=200&fit=crop', description: 'Fried snacks' },
      { name: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200&h=200&fit=crop', description: 'Brigadeiros & more' },
    ]
  }
};

export default function PrebuiltCategoriesDialog({ vendorId, children }) {
  const [open, setOpen] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [activeCuisine, setActiveCuisine] = useState('pakistani');
  const queryClient = useQueryClient();

  // Load admin-customized cuisines if available
  const savedCuisines = localStorage.getItem('admin_cuisine_data');
  const cuisineData = savedCuisines ? (() => {
    try {
      const parsed = JSON.parse(savedCuisines);
      // Convert to CUISINE_CATEGORIES format
      return Object.keys(parsed).reduce((acc, key) => {
        const items = parsed[key].items || [];
        const categories = [...new Set(items.map(item => item.category))];
        acc[key] = {
          name: parsed[key].name,
          flag: parsed[key].flag,
          categories: categories.map(catName => ({
            name: catName,
            image: items.find(i => i.category === catName)?.image || 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=200&h=200&fit=crop',
            description: `${catName} specialties`
          }))
        };
        return acc;
      }, {});
    } catch (e) {
      return CUISINE_CATEGORIES;
    }
  })() : CUISINE_CATEGORIES;

  const importMutation = useMutation({
    mutationFn: async () => {
      const categoriesToImport = selectedCategories.map((cat, index) => ({
        vendor_id: vendorId,
        name: cat.name,
        description: cat.description,
        image_url: cat.image,
        sort_order: index,
        is_active: true
      }));

      await base44.entities.Category.bulkCreate(categoriesToImport);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-categories'] });
      setSelectedCategories([]);
      setOpen(false);
      toast.success(`Successfully imported ${selectedCategories.length} categories!`);
    },
    onError: (error) => {
      toast.error('Failed to import categories: ' + error.message);
    }
  });

  const toggleCategory = (category) => {
    const exists = selectedCategories.find(c => c.name === category.name);
    if (exists) {
      setSelectedCategories(selectedCategories.filter(c => c.name !== category.name));
    } else {
      setSelectedCategories([...selectedCategories, category]);
    }
  };

  const selectAllFromCuisine = (cuisineKey) => {
    const cuisine = cuisineData[cuisineKey];
    const newCategories = [...selectedCategories];
    cuisine.categories.forEach(cat => {
      if (!newCategories.find(c => c.name === cat.name)) {
        newCategories.push(cat);
      }
    });
    setSelectedCategories(newCategories);
  };

  const cuisineKeys = Object.keys(cuisineData);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-blue-600" />
            Import Pre-built Categories
          </DialogTitle>
          <DialogDescription>
            Choose categories from popular cuisines around the world
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeCuisine} onValueChange={setActiveCuisine} className="mt-4 flex-1 flex flex-col min-h-0">
          <div className="overflow-x-auto pb-2">
            <TabsList className="inline-flex w-max gap-1 p-1">
              {cuisineKeys.map(key => {
                const cuisine = cuisineData[key];
                return (
                  <TabsTrigger key={key} value={key} className="flex items-center gap-1 px-3">
                    <span>{cuisine.flag}</span>
                    <span className="hidden sm:inline">{cuisine.name}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>

          <ScrollArea className="flex-1 min-h-0 mt-2">
            {cuisineKeys.map(key => {
              const cuisine = cuisineData[key];
              return (
                <TabsContent key={key} value={key} className="mt-0">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold flex items-center gap-2">
                      <span className="text-2xl">{cuisine.flag}</span>
                      {cuisine.name} Cuisine
                    </h3>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => selectAllFromCuisine(key)}
                    >
                      Select All
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {cuisine.categories.map(category => {
                      const isSelected = selectedCategories.find(c => c.name === category.name);
                      return (
                        <div
                          key={category.name}
                          onClick={() => toggleCategory(category)}
                          className={`relative cursor-pointer rounded-lg border-2 overflow-hidden transition-all hover:shadow-lg ${
                            isSelected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200'
                          }`}
                        >
                          <div className="relative h-24">
                            <img
                              src={category.image}
                              alt={category.name}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                            <div className="absolute bottom-2 left-2 right-2">
                              <p className="text-white font-semibold text-sm truncate">{category.name}</p>
                              <p className="text-white/80 text-xs truncate">{category.description}</p>
                            </div>
                            {isSelected && (
                              <div className="absolute top-2 right-2 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center">
                                <Check className="w-4 h-4 text-white" />
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TabsContent>
              );
            })}
          </ScrollArea>
        </Tabs>

        {/* Selected Summary */}
        <div className="border-t pt-4 mt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-sm">
                {selectedCategories.length} selected
              </Badge>
              {selectedCategories.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedCategories([])}
                  className="text-red-600 hover:text-red-700"
                >
                  Clear All
                </Button>
              )}
            </div>
            <Button
              onClick={() => importMutation.mutate()}
              disabled={selectedCategories.length === 0 || importMutation.isPending}
              className="bg-gradient-to-r from-blue-600 to-purple-600"
            >
              {importMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 mr-2" />
                  Import {selectedCategories.length} Categories
                </>
              )}
            </Button>
          </div>

          {/* Selected Preview */}
          {selectedCategories.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {selectedCategories.slice(0, 8).map(cat => (
                <Badge key={cat.name} variant="outline" className="flex items-center gap-1">
                  <Utensils className="w-3 h-3" />
                  {cat.name}
                </Badge>
              ))}
              {selectedCategories.length > 8 && (
                <Badge variant="secondary">+{selectedCategories.length - 8} more</Badge>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}