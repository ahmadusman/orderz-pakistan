import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { base44 } from '@/api/base44Client';
import { normalizePackage } from '@/lib/packageTier';
import { vendorScope } from '@/lib/vendorScope';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { Package, Check, Loader2, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

export const CUISINE_MENU_ITEMS = {
  general: {
    name: 'General',
    flag: '🍽️',
    items: [
      // Appetizers
      { name: 'Garlic Bread', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1619535860434-ba1d8fa12536?w=300&h=300&fit=crop', description: 'Toasted bread with garlic butter and herbs', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 10 },
      { name: 'Mozzarella Sticks', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy fried mozzarella with marinara', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 12 },
      { name: 'Chicken Wings', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Crispy wings with choice of sauce', tags: ['Popular'], serves: '2 people', prep_time: 18 },
      { name: 'Onion Rings', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1639024471283-03518883512d?w=300&h=300&fit=crop', description: 'Beer-battered crispy onion rings', tags: ['Vegetarian'], serves: '2 people', prep_time: 12 },
      { name: 'Nachos', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=300&h=300&fit=crop', description: 'Tortilla chips with cheese and toppings', tags: ['Vegetarian', 'Sharing'], serves: '2-3 people', prep_time: 15 },
      { name: 'Spring Rolls', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy vegetable spring rolls', tags: ['Vegetarian'], serves: '2 people', prep_time: 15 },
      { name: 'Bruschetta', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f?w=300&h=300&fit=crop', description: 'Toasted bread with tomato and basil', tags: ['Vegetarian'], serves: '2 people', prep_time: 10 },
      { name: 'Stuffed Mushrooms', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Mushrooms stuffed with cheese and herbs', tags: ['Vegetarian'], serves: '2 people', prep_time: 18 },
      { name: 'Calamari', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy fried squid with aioli', tags: ['Seafood'], serves: '2 people', prep_time: 15 },
      { name: 'Hummus Platter', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Creamy hummus with pita bread', tags: ['Vegetarian', 'Healthy'], serves: '2 people', prep_time: 10 },
      
      // Main Course
      { name: 'Grilled Chicken', category: 'Main Course', image: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?w=300&h=300&fit=crop', description: 'Herb-marinated grilled chicken breast', tags: ['Popular', 'Healthy'], serves: '1 person', prep_time: 25 },
      { name: 'Grilled Steak', category: 'Main Course', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Premium cut steak cooked to order', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Grilled Fish', category: 'Main Course', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Fresh fish fillet with lemon butter', tags: ['Seafood', 'Healthy'], serves: '1 person', prep_time: 20 },
      { name: 'Pasta Carbonara', category: 'Main Course', image: 'https://images.unsplash.com/photo-1612874742237-6526221588e3?w=300&h=300&fit=crop', description: 'Creamy pasta with bacon and parmesan', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Chicken Parmesan', category: 'Main Course', image: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?w=300&h=300&fit=crop', description: 'Breaded chicken with marinara and cheese', tags: ['Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Fish and Chips', category: 'Main Course', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Beer-battered fish with fries', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'BBQ Ribs', category: 'Main Course', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Slow-cooked ribs with BBQ glaze', tags: ['BBQ', 'Popular'], serves: '1 person', prep_time: 45 },
      { name: 'Lamb Chops', category: 'Main Course', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled lamb chops with herbs', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      { name: 'Vegetable Stir Fry', category: 'Main Course', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Mixed vegetables in savory sauce', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Shrimp Scampi', category: 'Main Course', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Garlic butter shrimp with pasta', tags: ['Seafood'], serves: '1 person', prep_time: 20 },
      
      // Beverages
      { name: 'Fresh Lemonade', category: 'Beverages', image: 'https://images.unsplash.com/photo-1621263764928-df1444c5e859?w=300&h=300&fit=crop', description: 'Freshly squeezed lemonade', tags: ['Refreshing'], serves: '1 person', prep_time: 5 },
      { name: 'Iced Tea', category: 'Beverages', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Chilled sweetened tea', tags: ['Refreshing'], serves: '1 person', prep_time: 5 },
      { name: 'Fresh Orange Juice', category: 'Beverages', image: 'https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?w=300&h=300&fit=crop', description: 'Freshly squeezed orange juice', tags: ['Healthy'], serves: '1 person', prep_time: 5 },
      { name: 'Smoothie', category: 'Beverages', image: 'https://images.unsplash.com/photo-1505252585461-04db1eb84625?w=300&h=300&fit=crop', description: 'Fresh fruit smoothie', tags: ['Healthy'], serves: '1 person', prep_time: 8 },
      { name: 'Milkshake', category: 'Beverages', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Creamy milkshake any flavor', tags: ['Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Coffee', category: 'Beverages', image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=300&h=300&fit=crop', description: 'Freshly brewed coffee', tags: ['Hot'], serves: '1 person', prep_time: 5 },
      { name: 'Cappuccino', category: 'Beverages', image: 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?w=300&h=300&fit=crop', description: 'Espresso with steamed milk foam', tags: ['Hot', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Hot Chocolate', category: 'Beverages', image: 'https://images.unsplash.com/photo-1517578239113-b03992dcdd25?w=300&h=300&fit=crop', description: 'Rich hot chocolate with cream', tags: ['Hot', 'Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Mint Lemonade', category: 'Beverages', image: 'https://images.unsplash.com/photo-1621263764928-df1444c5e859?w=300&h=300&fit=crop', description: 'Lemonade with fresh mint', tags: ['Refreshing', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Mango Lassi', category: 'Beverages', image: 'https://images.unsplash.com/photo-1505252585461-04db1eb84625?w=300&h=300&fit=crop', description: 'Creamy mango yogurt drink', tags: ['Sweet'], serves: '1 person', prep_time: 5 },
      
      // Desserts
      { name: 'Chocolate Cake', category: 'Desserts', image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=300&h=300&fit=crop', description: 'Rich chocolate layer cake', tags: ['Sweet', 'Popular'], serves: '1 slice', prep_time: 10 },
      { name: 'Cheesecake', category: 'Desserts', image: 'https://images.unsplash.com/photo-1524351199678-941a58a3df50?w=300&h=300&fit=crop', description: 'Creamy New York style cheesecake', tags: ['Sweet', 'Popular'], serves: '1 slice', prep_time: 10 },
      { name: 'Ice Cream Sundae', category: 'Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Ice cream with toppings and sauce', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Brownie', category: 'Desserts', image: 'https://images.unsplash.com/photo-1564355808539-22fda35bed7e?w=300&h=300&fit=crop', description: 'Warm chocolate brownie', tags: ['Sweet'], serves: '1 person', prep_time: 8 },
      { name: 'Apple Pie', category: 'Desserts', image: 'https://images.unsplash.com/photo-1568571780765-9276ac8b75a2?w=300&h=300&fit=crop', description: 'Classic apple pie with cinnamon', tags: ['Sweet', 'Classic'], serves: '1 slice', prep_time: 10 },
      { name: 'Tiramisu', category: 'Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Italian coffee-flavored dessert', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Creme Brulee', category: 'Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Vanilla custard with caramelized sugar', tags: ['Sweet', 'Premium'], serves: '1 person', prep_time: 15 },
      { name: 'Fruit Salad', category: 'Desserts', image: 'https://images.unsplash.com/photo-1564093497595-593b96d80180?w=300&h=300&fit=crop', description: 'Fresh seasonal fruit mix', tags: ['Healthy'], serves: '1 person', prep_time: 8 },
      { name: 'Panna Cotta', category: 'Desserts', image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=300&h=300&fit=crop', description: 'Italian cream dessert with berry sauce', tags: ['Sweet'], serves: '1 person', prep_time: 10 },
      { name: 'Molten Lava Cake', category: 'Desserts', image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=300&h=300&fit=crop', description: 'Warm cake with gooey chocolate center', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 15 },
      
      // Salads
      { name: 'Caesar Salad', category: 'Salads', image: 'https://images.unsplash.com/photo-1546793665-c74683f339c1?w=300&h=300&fit=crop', description: 'Romaine with caesar dressing and croutons', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Greek Salad', category: 'Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Tomato, cucumber, olives, and feta', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 10 },
      { name: 'Garden Salad', category: 'Salads', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=300&h=300&fit=crop', description: 'Fresh mixed greens with vegetables', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 8 },
      { name: 'Chicken Salad', category: 'Salads', image: 'https://images.unsplash.com/photo-1546793665-c74683f339c1?w=300&h=300&fit=crop', description: 'Grilled chicken on mixed greens', tags: ['Popular', 'Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Cobb Salad', category: 'Salads', image: 'https://images.unsplash.com/photo-1546793665-c74683f339c1?w=300&h=300&fit=crop', description: 'Chicken, bacon, egg, and avocado', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Caprese Salad', category: 'Salads', image: 'https://images.unsplash.com/photo-1608897013039-887f21d8c804?w=300&h=300&fit=crop', description: 'Fresh mozzarella, tomato, and basil', tags: ['Vegetarian'], serves: '1 person', prep_time: 8 },
      { name: 'Quinoa Salad', category: 'Salads', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=300&h=300&fit=crop', description: 'Quinoa with vegetables and herbs', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 12 },
      { name: 'Tuna Salad', category: 'Salads', image: 'https://images.unsplash.com/photo-1546793665-c74683f339c1?w=300&h=300&fit=crop', description: 'Tuna with mixed greens', tags: ['Seafood', 'Healthy'], serves: '1 person', prep_time: 12 },
      
      // Soups
      { name: 'Tomato Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Classic creamy tomato soup', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Chicken Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Hearty chicken noodle soup', tags: ['Comfort', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Mushroom Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Creamy wild mushroom soup', tags: ['Vegetarian'], serves: '1 person', prep_time: 18 },
      { name: 'Minestrone', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Italian vegetable soup with pasta', tags: ['Vegetarian'], serves: '1 person', prep_time: 20 },
      { name: 'French Onion Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Caramelized onion soup with cheese toast', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Lentil Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Hearty red lentil soup', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 25 },
      { name: 'Corn Chowder', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Creamy corn soup with potatoes', tags: ['Vegetarian'], serves: '1 person', prep_time: 20 },
      { name: 'Seafood Chowder', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Creamy soup with mixed seafood', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 25 },
      
      // Sides
      { name: 'French Fries', category: 'Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Crispy golden french fries', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Mashed Potatoes', category: 'Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Creamy mashed potatoes', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Rice', category: 'Sides', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Steamed white or brown rice', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Coleslaw', category: 'Sides', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=300&h=300&fit=crop', description: 'Creamy cabbage salad', tags: ['Vegetarian'], serves: '1 person', prep_time: 8 },
      { name: 'Grilled Vegetables', category: 'Sides', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Seasonal grilled vegetables', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Baked Potato', category: 'Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Baked potato with toppings', tags: ['Vegetarian'], serves: '1 person', prep_time: 45 },
      { name: 'Sweet Potato Fries', category: 'Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Crispy sweet potato fries', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Steamed Broccoli', category: 'Sides', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Steamed broccoli with butter', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 10 },
      
      // Specials
      { name: 'Chef\'s Special', category: 'Specials', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Daily chef\'s recommendation', tags: ['Premium', 'Daily'], serves: '1 person', prep_time: 30 },
      { name: 'Combo Platter', category: 'Specials', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Selection of house favorites', tags: ['Sharing', 'Value'], serves: '2-3 people', prep_time: 25 },
      { name: 'Seafood Platter', category: 'Specials', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Assorted grilled and fried seafood', tags: ['Seafood', 'Premium'], serves: '2 people', prep_time: 30 },
      { name: 'Surf and Turf', category: 'Specials', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Steak with lobster tail', tags: ['Premium'], serves: '1 person', prep_time: 30 },
      { name: 'Family Feast', category: 'Specials', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Large platter for the whole family', tags: ['Sharing', 'Value'], serves: '4-5 people', prep_time: 40 },
      { name: 'BBQ Platter', category: 'Specials', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Assorted BBQ meats with sides', tags: ['BBQ', 'Sharing'], serves: '2-3 people', prep_time: 35 },
      { name: 'Vegetarian Platter', category: 'Specials', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Assorted vegetarian dishes', tags: ['Vegetarian', 'Sharing'], serves: '2 people', prep_time: 25 },
      { name: 'Kids Meal', category: 'Specials', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: 'Kid-friendly meal with drink', tags: ['Kids', 'Value'], serves: '1 child', prep_time: 15 },
    ]
  },
  pakistani: {
    name: 'Pakistani',
    flag: '🇵🇰',
    items: [
      // Biryani & Rice
      { name: 'Chicken Biryani', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=400&q=80', description: 'Aromatic basmati rice layered with tender chicken, saffron, and traditional spices', tags: ['Popular', 'Spicy'], serves: '2-3 people', prep_time: 45 },
      { name: 'Mutton Biryani', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1642821373181-696a54913e93?w=400&q=80', description: 'Slow-cooked mutton with fragrant basmati rice and whole spices', tags: ['Premium', 'Spicy'], serves: '2-3 people', prep_time: 60 },
      { name: 'Beef Biryani', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=400&q=80', description: 'Tender beef pieces layered with spiced basmati rice', tags: ['Popular'], serves: '2-3 people', prep_time: 55 },
      { name: 'Sindhi Biryani', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Spicy biryani with potatoes, tomatoes, and green chilies', tags: ['Spicy', 'Regional'], serves: '2-3 people', prep_time: 50 },
      { name: 'Bombay Biryani', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=300&h=300&fit=crop', description: 'Tangy biryani with potatoes, plums, and dried fruits', tags: ['Sweet & Spicy'], serves: '2-3 people', prep_time: 55 },
      { name: 'Vegetable Pulao', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Fragrant rice cooked with mixed vegetables and mild spices', tags: ['Vegetarian'], serves: '2 people', prep_time: 30 },
      { name: 'Chicken Pulao', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'One-pot rice dish with chicken and whole spices', tags: ['Popular'], serves: '2-3 people', prep_time: 35 },
      { name: 'Mutton Pulao', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Aromatic rice with tender mutton pieces', tags: ['Premium'], serves: '2-3 people', prep_time: 45 },
      { name: 'Kabuli Pulao', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Afghan-style rice with carrots, raisins, and lamb', tags: ['Traditional'], serves: '2-3 people', prep_time: 50 },
      { name: 'Zarda', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Sweet saffron rice with nuts and dried fruits', tags: ['Sweet', 'Dessert'], serves: '4-5 people', prep_time: 40 },
      { name: 'Kheer Rice', category: 'Biryani & Rice', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Plain steamed basmati rice', tags: ['Basic'], serves: '2 people', prep_time: 20 },
      
      // Karahi & Handi
      { name: 'Chicken Karahi', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Wok-fried chicken with tomatoes, green chilies, and ginger', tags: ['Popular', 'Spicy'], serves: '2-3 people', prep_time: 35 },
      { name: 'Mutton Karahi', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Tender mutton cooked in traditional wok with tomatoes and spices', tags: ['Premium'], serves: '2-3 people', prep_time: 45 },
      { name: 'Beef Karahi', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Wok-fried beef with tomatoes and traditional spices', tags: ['Popular'], serves: '2-3 people', prep_time: 40 },
      { name: 'Prawn Karahi', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Jumbo prawns cooked karahi style with tomatoes', tags: ['Seafood', 'Premium'], serves: '2 people', prep_time: 25 },
      { name: 'Fish Karahi', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Fresh fish cooked in spicy karahi masala', tags: ['Seafood'], serves: '2 people', prep_time: 30 },
      { name: 'Chicken Handi', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Creamy chicken curry slow-cooked in clay pot', tags: ['Creamy'], serves: '2-3 people', prep_time: 40 },
      { name: 'Mutton Handi', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Rich mutton curry in cream and yogurt base', tags: ['Premium', 'Creamy'], serves: '2-3 people', prep_time: 50 },
      { name: 'Chicken White Karahi', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Mild creamy chicken without tomatoes', tags: ['Mild', 'Creamy'], serves: '2-3 people', prep_time: 35 },
      { name: 'Namkeen Gosht', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Simple salted meat curry with minimal spices', tags: ['Traditional'], serves: '2-3 people', prep_time: 45 },
      { name: 'Achari Gosht', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Meat curry with pickle spices', tags: ['Spicy', 'Tangy'], serves: '2-3 people', prep_time: 45 },
      { name: 'Kadai Chicken', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Chicken with bell peppers and kadai masala', tags: ['Popular'], serves: '2-3 people', prep_time: 35 },
      { name: 'Lahori Karahi', category: 'Karahi & Handi', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Extra spicy Lahori-style karahi', tags: ['Spicy', 'Regional'], serves: '2-3 people', prep_time: 40 },
      
      // BBQ & Tikka
      { name: 'Chicken Tikka', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Marinated chicken pieces grilled to perfection', tags: ['Popular', 'BBQ'], serves: '2 people', prep_time: 25 },
      { name: 'Malai Boti', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Creamy marinated chicken cubes, mildly spiced', tags: ['Mild', 'Creamy'], serves: '2 people', prep_time: 25 },
      { name: 'Seekh Kebab', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Spiced minced meat skewers grilled on charcoal', tags: ['BBQ', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Beef Seekh Kebab', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Minced beef kebabs with herbs and spices', tags: ['BBQ'], serves: '2 people', prep_time: 20 },
      { name: 'Reshmi Kebab', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Silky smooth chicken kebabs with cream and cheese', tags: ['Mild'], serves: '2 people', prep_time: 25 },
      { name: 'Bihari Kebab', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Thinly sliced marinated beef grilled on skewers', tags: ['Popular', 'Spicy'], serves: '2 people', prep_time: 30 },
      { name: 'Gola Kebab', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Round minced meat kebabs', tags: ['BBQ'], serves: '2 people', prep_time: 20 },
      { name: 'Shami Kebab', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1606491048874-ac749e702ea0?w=400&q=80', description: 'Pan-fried lentil and meat patties', tags: ['Popular'], serves: '2 people', prep_time: 45 },
      
      // Street Food
      { name: 'Gol Gappay', category: 'Street Food', image: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=400&q=80', description: 'Crispy spheres filled with spicy tamarind water, chickpeas, and potatoes', tags: ['Street Food', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Dahi Baray', category: 'Street Food', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=400&q=80', description: 'Soft lentil fritters soaked in sweet yogurt with chutneys', tags: ['Street Food', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Samosa', category: 'Street Food', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=400&q=80', description: 'Crispy triangular pastry filled with spiced potatoes and peas', tags: ['Street Food', 'Popular'], serves: '2 pieces', prep_time: 15 },
      { name: 'Pakora', category: 'Street Food', image: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=400&q=80', description: 'Crispy vegetable or chicken fritters in chickpea batter', tags: ['Street Food', 'Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Chana Chaat', category: 'Street Food', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=400&q=80', description: 'Spiced chickpea salad with onions, tomatoes, and tangy chutneys', tags: ['Street Food', 'Healthy'], serves: '1 person', prep_time: 10 },
      { name: 'Aloo Tikki', category: 'Street Food', image: 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?w=400&q=80', description: 'Crispy potato cutlets served with chutneys', tags: ['Street Food', 'Popular'], serves: '2 pieces', prep_time: 15 },
      { name: 'Papri Chaat', category: 'Street Food', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=400&q=80', description: 'Crispy wafers with yogurt, chickpeas, and sweet-sour chutneys', tags: ['Street Food', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Dahi Puri', category: 'Street Food', image: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=400&q=80', description: 'Hollow puris filled with sweet yogurt and tamarind chutney', tags: ['Street Food', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Chaat Masala Fries', category: 'Street Food', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=400&q=80', description: 'Crispy fries tossed with chaat masala and lemon', tags: ['Street Food', 'Fusion'], serves: '1 person', prep_time: 12 },
      { name: 'Bun Kebab', category: 'Street Food', image: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=400&q=80', description: 'Spicy shami kebab in bun with chutney and onions', tags: ['Street Food', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Aloo Chaat', category: 'Street Food', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=400&q=80', description: 'Crispy potatoes with chickpeas and tangy chutneys', tags: ['Street Food'], serves: '1 person', prep_time: 12 },
      { name: 'Fruit Chaat', category: 'Street Food', image: 'https://images.unsplash.com/photo-1564093497595-593b96d80180?w=400&q=80', description: 'Fresh fruit salad with chaat masala and lemon', tags: ['Street Food', 'Healthy'], serves: '1 person', prep_time: 8 },
      { name: 'Bhel Puri', category: 'Street Food', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=400&q=80', description: 'Puffed rice with vegetables, chutneys, and sev', tags: ['Street Food'], serves: '1 person', prep_time: 8 },
      { name: 'Pani Puri', category: 'Street Food', image: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=400&q=80', description: 'Crispy hollow shells with spicy mint water', tags: ['Street Food', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Basket Chaat', category: 'Street Food', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=400&q=80', description: 'Edible potato basket filled with chaat', tags: ['Street Food', 'Premium'], serves: '1 person', prep_time: 18 },
      
      // Fast Food Pakistani
      { name: 'Chicken Burger', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&q=80', description: 'Crispy or grilled chicken patty with Pakistani sauces', tags: ['Fast Food', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Zinger Burger', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1571091718767-18b5b1457add?w=400&q=80', description: 'Spicy crispy chicken fillet with special sauce', tags: ['Fast Food', 'Spicy', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Broast', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=400&q=80', description: 'Pressure-fried spiced chicken pieces', tags: ['Fast Food', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Chicken Tikka Roll', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Grilled chicken tikka wrapped in paratha with chutney', tags: ['Fast Food', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Seekh Kebab Roll', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Minced meat kebab wrapped in naan', tags: ['Fast Food', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Cheese Roll', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Fried chicken with cheese wrapped in paratha', tags: ['Fast Food', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Malai Boti Roll', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Creamy malai boti in fresh naan', tags: ['Fast Food', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Shawarma Pakistani Style', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=400&q=80', description: 'Desi-style chicken shawarma with Pakistani spices', tags: ['Fast Food', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Club Sandwich', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=400&q=80', description: 'Triple-decker with chicken, egg, and vegetables', tags: ['Fast Food'], serves: '1 person', prep_time: 12 },
      { name: 'Loaded Fries', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1630431341973-02e1a67c9440?w=400&q=80', description: 'Fries topped with cheese, chicken, and spicy mayo', tags: ['Fast Food', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Nuggets', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=400&q=80', description: 'Crispy chicken nuggets with dipping sauces', tags: ['Fast Food', 'Kids'], serves: '1 person', prep_time: 10 },
      { name: 'Pizza Paratha', category: 'Fast Food Pakistani', image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400&q=80', description: 'Paratha with pizza toppings and cheese', tags: ['Fast Food', 'Fusion'], serves: '1 person', prep_time: 15 },
      
      // Food Stall Favorites
      { name: 'Chicken Corn Soup', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=400&q=80', description: 'Creamy chicken and sweet corn soup', tags: ['Food Stall', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Hot & Sour Soup', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1603105037880-880cd4edfb0d?w=400&q=80', description: 'Spicy and tangy Chinese-style soup', tags: ['Food Stall', 'Spicy'], serves: '1 person', prep_time: 15 },
      { name: 'Chicken Manchurian', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=400&q=80', description: 'Indo-Chinese crispy chicken in tangy sauce', tags: ['Food Stall', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Chicken Tikka Pizza', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=400&q=80', description: 'Pizza topped with chicken tikka and Pakistani spices', tags: ['Food Stall', 'Fusion'], serves: '2-3 people', prep_time: 20 },
      { name: 'Chicken Fried Rice', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=400&q=80', description: 'Wok-tossed rice with chicken and vegetables', tags: ['Food Stall', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Chicken Chowmein', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=400&q=80', description: 'Stir-fried noodles with chicken and vegetables', tags: ['Food Stall', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Spring Rolls', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1541184784155-4c8e12ae9efc?w=400&q=80', description: 'Crispy vegetable or chicken spring rolls', tags: ['Food Stall'], serves: '4 pieces', prep_time: 15 },
      { name: 'Macaroni', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=400&q=80', description: 'Creamy white sauce macaroni Pakistani style', tags: ['Food Stall', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Chicken Wings', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1608039755401-742074f0548d?w=400&q=80', description: 'Spicy or BBQ glazed chicken wings', tags: ['Food Stall', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Fish Fingers', category: 'Food Stall', image: 'https://images.unsplash.com/photo-1580217593608-61931cefc821?w=400&q=80', description: 'Crispy breaded fish fingers', tags: ['Food Stall', 'Kids'], serves: '5 pieces', prep_time: 15 },
      
      // Beverages Pakistani
      { name: 'Mango Lassi', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4?w=400&q=80', description: 'Creamy mango yogurt drink', tags: ['Beverage', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Sweet Lassi', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4?w=400&q=80', description: 'Sweet yogurt drink with cardamom', tags: ['Beverage', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Salted Lassi', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4?w=400&q=80', description: 'Savory yogurt drink with cumin and mint', tags: ['Beverage'], serves: '1 person', prep_time: 5 },
      { name: 'Rooh Afza', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=400&q=80', description: 'Rose syrup with milk or water', tags: ['Beverage', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Sugarcane Juice', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=400&q=80', description: 'Freshly pressed sugarcane juice with lemon', tags: ['Beverage', 'Refreshing'], serves: '1 person', prep_time: 5 },
      { name: 'Lemon Soda', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1621263764928-df1444c5e859?w=400&q=80', description: 'Fresh lemon with soda and salt', tags: ['Beverage', 'Refreshing'], serves: '1 person', prep_time: 5 },
      { name: 'Mint Margarita', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=400&q=80', description: 'Virgin mojito with fresh mint and lime', tags: ['Beverage', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Kashmiri Chai', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?w=400&q=80', description: 'Pink salted tea with almonds', tags: ['Beverage', 'Traditional'], serves: '1 person', prep_time: 10 },
      { name: 'Doodh Patti', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?w=400&q=80', description: 'Traditional milk tea', tags: ['Beverage', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Green Tea', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?w=400&q=80', description: 'Fresh green tea with honey', tags: ['Beverage', 'Healthy'], serves: '1 person', prep_time: 5 },
      { name: 'Fresh Lime Water', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1621263764928-df1444c5e859?w=400&q=80', description: 'Fresh lime juice with water and sugar', tags: ['Beverage', 'Refreshing'], serves: '1 person', prep_time: 5 },
      { name: 'Sattu Drink', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=400&q=80', description: 'Roasted gram flour cold drink', tags: ['Beverage', 'Healthy'], serves: '1 person', prep_time: 5 },
      { name: 'Thandai', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=400&q=80', description: 'Spiced milk drink with nuts', tags: ['Beverage', 'Festive'], serves: '1 person', prep_time: 8 },
      { name: 'Falooda', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=400&q=80', description: 'Rose milk with vermicelli, basil seeds, and ice cream', tags: ['Beverage', 'Dessert', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Kheer Shake', category: 'Beverages Pakistani', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=400&q=80', description: 'Rice pudding blended into a milkshake', tags: ['Beverage', 'Sweet'], serves: '1 person', prep_time: 8 },
      
      // Rolls & Wraps
      { name: 'Chicken Tikka Roll', category: 'Rolls & Wraps', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Grilled chicken tikka wrapped in paratha', tags: ['Popular', 'Fast Food'], serves: '1 person', prep_time: 12 },
      { name: 'Malai Boti Roll', category: 'Rolls & Wraps', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Creamy malai boti in fresh naan', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Seekh Kebab Roll', category: 'Rolls & Wraps', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Minced meat kebab with onions and chutney', tags: ['Popular', 'Fast Food'], serves: '1 person', prep_time: 12 },
      { name: 'Bihari Boti Roll', category: 'Rolls & Wraps', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Spicy Bihari kebab wrapped in paratha', tags: ['Popular', 'Spicy'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Cheese Roll', category: 'Rolls & Wraps', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Fried chicken with cheese in paratha', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Paratha Roll', category: 'Rolls & Wraps', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Simple egg or vegetable paratha roll', tags: ['Fast Food'], serves: '1 person', prep_time: 10 },
      { name: 'Reshmi Kebab Roll', category: 'Rolls & Wraps', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Soft reshmi kebab in naan with mayo', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Tandoori Paneer Roll', category: 'Rolls & Wraps', image: 'https://images.unsplash.com/photo-1593560704563-f176a2eb61db?w=400&q=80', description: 'Grilled paneer with vegetables in wrap', tags: ['Vegetarian'], serves: '1 person', prep_time: 12 },
      { name: 'Boti Kebab', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Marinated meat cubes grilled on skewers', tags: ['BBQ'], serves: '2 people', prep_time: 25 },
      { name: 'Tandoori Chicken', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Whole chicken marinated and roasted in tandoor', tags: ['Popular', 'BBQ'], serves: '3-4 people', prep_time: 45 },
      { name: 'Mutton Chops', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Marinated lamb chops grilled to perfection', tags: ['Premium', 'BBQ'], serves: '2 people', prep_time: 30 },
      { name: 'Lamb Chops', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Tender lamb chops with special marinade', tags: ['Premium'], serves: '2 people', prep_time: 30 },
      { name: 'Tikka Platter', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Assorted tikka selection with naan and chutney', tags: ['Combo', 'Popular'], serves: '3-4 people', prep_time: 35 },
      { name: 'Mixed Grill', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Assortment of grilled meats and kebabs', tags: ['Premium', 'Combo'], serves: '3-4 people', prep_time: 40 },
      { name: 'Chicken Barra', category: 'BBQ & Tikka', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Whole leg piece marinated and grilled', tags: ['BBQ'], serves: '1 person', prep_time: 30 },
      
      // Chapli Kebab
      { name: 'Beef Chapli Kebab', category: 'Chapli Kebab', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Peshawar-style flat minced beef patty with tomatoes and spices', tags: ['Popular', 'Regional'], serves: '1 person', prep_time: 20 },
      { name: 'Mutton Chapli Kebab', category: 'Chapli Kebab', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Traditional Peshawari mutton chapli kebab', tags: ['Premium', 'Regional'], serves: '1 person', prep_time: 20 },
      { name: 'Chicken Chapli Kebab', category: 'Chapli Kebab', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Minced chicken patty Peshawari style', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Double Chapli Kebab', category: 'Chapli Kebab', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Extra large serving of chapli kebab', tags: ['Value'], serves: '2 people', prep_time: 22 },
      { name: 'Chapli Kebab Roll', category: 'Chapli Kebab', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Chapli kebab wrapped in fresh naan with salad', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      
      // Nihari & Paya
      { name: 'Beef Nihari', category: 'Nihari & Paya', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Slow-cooked beef stew with traditional spices, served with naan', tags: ['Traditional', 'Popular'], serves: '2 people', prep_time: 120 },
      { name: 'Mutton Nihari', category: 'Nihari & Paya', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Premium mutton slow-cooked in rich nihari masala', tags: ['Premium', 'Traditional'], serves: '2 people', prep_time: 150 },
      { name: 'Nalli Nihari', category: 'Nihari & Paya', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Bone marrow nihari with extra rich gravy', tags: ['Premium', 'Popular'], serves: '2 people', prep_time: 150 },
      { name: 'Chicken Nihari', category: 'Nihari & Paya', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Lighter version with tender chicken pieces', tags: ['Mild'], serves: '2 people', prep_time: 90 },
      { name: 'Beef Paya', category: 'Nihari & Paya', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Slow-cooked beef trotters in rich spiced gravy', tags: ['Traditional'], serves: '2 people', prep_time: 180 },
      { name: 'Mutton Paya', category: 'Nihari & Paya', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Goat trotters cooked overnight with spices', tags: ['Traditional', 'Premium'], serves: '2 people', prep_time: 200 },
      { name: 'Siri Paya', category: 'Nihari & Paya', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Head and trotters cooked together', tags: ['Traditional'], serves: '2-3 people', prep_time: 200 },
      { name: 'Maghaz Masala', category: 'Nihari & Paya', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Brain curry cooked with traditional spices', tags: ['Traditional', 'Delicacy'], serves: '2 people', prep_time: 45 },
      
      // Haleem
      { name: 'Beef Haleem', category: 'Haleem', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Slow-cooked beef with wheat and lentils, garnished with fried onions', tags: ['Traditional', 'Popular'], serves: '1 person', prep_time: 180 },
      { name: 'Mutton Haleem', category: 'Haleem', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Premium mutton haleem with rich texture', tags: ['Premium', 'Traditional'], serves: '1 person', prep_time: 200 },
      { name: 'Chicken Haleem', category: 'Haleem', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Lighter haleem made with chicken', tags: ['Popular'], serves: '1 person', prep_time: 150 },
      { name: 'Daleem', category: 'Haleem', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Vegetarian version with mixed lentils and wheat', tags: ['Vegetarian'], serves: '1 person', prep_time: 120 },
      { name: 'Special Haleem', category: 'Haleem', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Extra meat haleem with special garnishing', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 180 },
      
      // Naan & Roti
      { name: 'Plain Naan', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Soft leavened bread baked in tandoor', tags: ['Bread'], serves: '1 person', prep_time: 5 },
      { name: 'Butter Naan', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Naan brushed with melted butter', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Garlic Naan', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Tandoor bread topped with garlic and butter', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Roghni Naan', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Butter-brushed soft naan with sesame seeds', tags: ['Bread'], serves: '1 person', prep_time: 5 },
      { name: 'Cheese Naan', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Naan stuffed with melted cheese', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Keema Naan', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Naan stuffed with spiced minced meat', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Peshawari Naan', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Sweet naan with coconut, raisins, and nuts', tags: ['Sweet', 'Bread'], serves: '1 person', prep_time: 8 },
      { name: 'Tandoori Roti', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Whole wheat bread baked in clay oven', tags: ['Bread', 'Healthy'], serves: '1 person', prep_time: 5 },
      { name: 'Rumali Roti', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Paper-thin handkerchief bread', tags: ['Bread'], serves: '1 person', prep_time: 5 },
      { name: 'Laccha Paratha', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Layered flaky flatbread', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Kulcha', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Leavened bread, slightly thicker than naan', tags: ['Bread'], serves: '1 person', prep_time: 6 },
      { name: 'Taftan', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Saffron-flavored sweet bread', tags: ['Bread', 'Sweet'], serves: '1 person', prep_time: 8 },
      { name: 'Sheermal', category: 'Naan & Roti', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Sweet saffron milk bread', tags: ['Sweet', 'Bread'], serves: '1 person', prep_time: 10 },
      
      // Daal & Sabzi
      { name: 'Daal Makhani', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Creamy black lentils slow-cooked with butter and cream', tags: ['Vegetarian', 'Creamy', 'Popular'], serves: '2 people', prep_time: 45 },
      { name: 'Daal Chana', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Split chickpea lentils with traditional tadka', tags: ['Vegetarian'], serves: '2 people', prep_time: 35 },
      { name: 'Daal Maash', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'White urad lentils with cumin tempering', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Daal Moong', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Yellow moong lentils, light and nutritious', tags: ['Vegetarian', 'Healthy'], serves: '2 people', prep_time: 25 },
      { name: 'Mix Daal', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Combination of various lentils', tags: ['Vegetarian'], serves: '2 people', prep_time: 35 },
      { name: 'Daal Tadka', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Lentils with garlic and cumin tempering', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Chana Masala', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Spiced chickpea curry with tomatoes and onions', tags: ['Vegetarian', 'Spicy', 'Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Aloo Gobi', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Potato and cauliflower stir-fry with turmeric', tags: ['Vegetarian'], serves: '2 people', prep_time: 25 },
      { name: 'Bhindi Masala', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Spiced okra stir-fry', tags: ['Vegetarian'], serves: '2 people', prep_time: 20 },
      { name: 'Aloo Palak', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Potatoes cooked with spinach', tags: ['Vegetarian', 'Healthy'], serves: '2 people', prep_time: 25 },
      { name: 'Baingan Bharta', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Smoky mashed eggplant', tags: ['Vegetarian'], serves: '2 people', prep_time: 30 },
      { name: 'Mix Vegetable', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Seasonal mixed vegetables in curry', tags: ['Vegetarian'], serves: '2 people', prep_time: 25 },
      { name: 'Karahi Sabzi', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Wok-fried vegetables with tomatoes', tags: ['Vegetarian', 'Spicy'], serves: '2 people', prep_time: 20 },
      { name: 'Palak Gosht', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Meat curry with spinach', tags: ['Popular'], serves: '2-3 people', prep_time: 40 },
      { name: 'Keema Matar', category: 'Daal & Sabzi', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Minced meat with green peas', tags: ['Popular'], serves: '2-3 people', prep_time: 35 },
      
      // Paratha & Breakfast
      { name: 'Plain Paratha', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Simple layered flatbread', tags: ['Breakfast'], serves: '1 person', prep_time: 10 },
      { name: 'Aloo Paratha', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Stuffed potato flatbread served with yogurt', tags: ['Breakfast', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Keema Paratha', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Paratha stuffed with spiced minced meat', tags: ['Breakfast', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Gobhi Paratha', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Cauliflower stuffed paratha', tags: ['Breakfast', 'Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Paneer Paratha', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Cottage cheese stuffed paratha', tags: ['Breakfast', 'Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Egg Paratha', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Paratha with egg coating', tags: ['Breakfast', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Halwa Puri', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Traditional breakfast with fried bread, sweet halwa, and chickpeas', tags: ['Breakfast', 'Traditional', 'Popular'], serves: '1 person', prep_time: 30 },
      { name: 'Puri', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Deep-fried puffed bread', tags: ['Breakfast'], serves: '2 pieces', prep_time: 10 },
      { name: 'Channay', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=300&h=300&fit=crop', description: 'Spiced chickpea curry, perfect with puri', tags: ['Breakfast', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Suji Halwa', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Sweet semolina pudding with nuts', tags: ['Sweet', 'Breakfast'], serves: '2 people', prep_time: 20 },
      { name: 'Anda Paratha', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Paratha served with fried or scrambled eggs', tags: ['Breakfast', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Omelette', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Fluffy egg omelette with onions and tomatoes', tags: ['Breakfast'], serves: '1 person', prep_time: 8 },
      { name: 'Anda Bhurji', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Spiced scrambled eggs Indian style', tags: ['Breakfast', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Nihari Naan', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1574653853027-5e5c1a5d5c4b?w=300&h=300&fit=crop', description: 'Nihari served with fresh naan for breakfast', tags: ['Breakfast', 'Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Lassi', category: 'Paratha & Breakfast', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Sweet or salty yogurt drink', tags: ['Drink', 'Popular'], serves: '1 person', prep_time: 5 },
      
      // Pakistani Desserts
      { name: 'Gulab Jamun', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Deep-fried milk dumplings soaked in sugar syrup', tags: ['Sweet', 'Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Ras Malai', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Soft cheese patties in sweetened, thickened milk', tags: ['Sweet', 'Premium'], serves: '2 people', prep_time: 45 },
      { name: 'Kheer', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Creamy rice pudding with cardamom and nuts', tags: ['Sweet', 'Traditional'], serves: '2 people', prep_time: 40 },
      { name: 'Gajar Ka Halwa', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Sweet carrot pudding with nuts and khoya', tags: ['Sweet', 'Popular', 'Winter'], serves: '2 people', prep_time: 45 },
      { name: 'Jalebi', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Crispy fried sweet spirals in sugar syrup', tags: ['Sweet', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Rabri', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Thickened sweetened milk with layers', tags: ['Sweet'], serves: '2 people', prep_time: 60 },
      { name: 'Falooda', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Rose-flavored milk dessert with vermicelli and ice cream', tags: ['Sweet', 'Popular', 'Cold'], serves: '1 person', prep_time: 15 },
      { name: 'Kulfi', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Traditional dense frozen dairy dessert', tags: ['Sweet', 'Cold', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Shahi Tukray', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Fried bread soaked in sweetened milk', tags: ['Sweet', 'Traditional'], serves: '2 people', prep_time: 30 },
      { name: 'Barfi', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Dense milk-based sweet fudge', tags: ['Sweet'], serves: '4-5 pieces', prep_time: 40 },
      { name: 'Laddu', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Round sweet balls made with flour and ghee', tags: ['Sweet', 'Traditional'], serves: '4-5 pieces', prep_time: 35 },
      { name: 'Phirni', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Ground rice pudding served in clay pots', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 30 },
      { name: 'Zarda', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Sweet saffron rice with nuts and dried fruits', tags: ['Sweet', 'Popular'], serves: '3-4 people', prep_time: 40 },
      { name: 'Sohan Halwa', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Dense sweet from Multan with nuts', tags: ['Sweet', 'Regional'], serves: '4-5 pieces', prep_time: 60 },
      { name: 'Pateesa', category: 'Pakistani Desserts', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Flaky layered sweet', tags: ['Sweet'], serves: '2-3 pieces', prep_time: 45 },
    ]
  },
  indian: {
    name: 'Indian',
    flag: '🇮🇳',
    items: [
      // Tandoori
      { name: 'Tandoori Chicken', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Whole chicken marinated in yogurt and spices, roasted in tandoor', tags: ['Popular', 'BBQ'], serves: '2-3 people', prep_time: 45 },
      { name: 'Chicken Tikka', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Boneless chicken pieces marinated and grilled in tandoor', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Malai Tikka', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Creamy marinated chicken tikka, mild and tender', tags: ['Mild', 'Creamy'], serves: '2 people', prep_time: 25 },
      { name: 'Seekh Kebab', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Minced lamb skewers with herbs and spices', tags: ['BBQ', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Tandoori Prawns', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Jumbo prawns marinated and grilled in tandoor', tags: ['Seafood', 'Premium'], serves: '2 people', prep_time: 20 },
      { name: 'Paneer Tikka', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Cottage cheese cubes marinated and grilled', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Tandoori Fish', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Fish marinated in tandoori spices and grilled', tags: ['Seafood'], serves: '2 people', prep_time: 25 },
      { name: 'Lamb Chops', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Tender lamb chops with Indian spice marinade', tags: ['Premium'], serves: '2 people', prep_time: 30 },
      { name: 'Hariyali Tikka', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Chicken marinated in green herbs and mint', tags: ['Mild'], serves: '2 people', prep_time: 25 },
      { name: 'Reshmi Kebab', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Silky smooth chicken kebabs with cream', tags: ['Mild', 'Creamy'], serves: '2 people', prep_time: 25 },
      { name: 'Achari Tikka', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Chicken tikka with pickle spices', tags: ['Spicy', 'Tangy'], serves: '2 people', prep_time: 25 },
      { name: 'Mixed Grill Platter', category: 'Tandoori', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Assortment of tandoori items', tags: ['Combo', 'Popular'], serves: '3-4 people', prep_time: 35 },
      
      // Curry & Gravy
      { name: 'Butter Chicken', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Tender chicken in creamy tomato-based curry', tags: ['Popular', 'Creamy'], serves: '2-3 people', prep_time: 35 },
      { name: 'Chicken Tikka Masala', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=300&h=300&fit=crop', description: 'Grilled chicken in spiced tomato cream sauce', tags: ['Popular'], serves: '2-3 people', prep_time: 40 },
      { name: 'Lamb Rogan Josh', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Kashmiri-style lamb curry with aromatic spices', tags: ['Premium', 'Spicy'], serves: '2-3 people', prep_time: 50 },
      { name: 'Chicken Korma', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Mild creamy curry with nuts and coconut', tags: ['Mild', 'Creamy'], serves: '2-3 people', prep_time: 40 },
      { name: 'Lamb Vindaloo', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Hot and tangy Goan-style lamb curry', tags: ['Spicy', 'Tangy'], serves: '2-3 people', prep_time: 45 },
      { name: 'Chicken Madras', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'South Indian style hot curry', tags: ['Spicy'], serves: '2-3 people', prep_time: 40 },
      { name: 'Chicken Saag', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Chicken cooked with spinach and spices', tags: ['Healthy'], serves: '2-3 people', prep_time: 35 },
      { name: 'Lamb Bhuna', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Dry-style lamb curry with thick sauce', tags: ['Popular'], serves: '2-3 people', prep_time: 45 },
      { name: 'Prawn Curry', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Prawns in coconut and tomato curry', tags: ['Seafood'], serves: '2 people', prep_time: 25 },
      { name: 'Fish Curry', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Fish in tangy tomato-based curry', tags: ['Seafood'], serves: '2 people', prep_time: 30 },
      { name: 'Egg Curry', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Boiled eggs in spiced onion-tomato gravy', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Chicken Chettinad', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Spicy South Indian chicken curry', tags: ['Spicy', 'Regional'], serves: '2-3 people', prep_time: 40 },
      { name: 'Dal Makhani', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Creamy black lentils slow-cooked with butter', tags: ['Vegetarian', 'Creamy', 'Popular'], serves: '2 people', prep_time: 45 },
      { name: 'Lamb Keema', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Minced lamb cooked with peas and spices', tags: ['Popular'], serves: '2-3 people', prep_time: 35 },
      { name: 'Chicken Do Pyaza', category: 'Curry & Gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Chicken with double onion gravy', tags: ['Traditional'], serves: '2-3 people', prep_time: 40 },
      
      // Biryani
      { name: 'Hyderabadi Chicken Biryani', category: 'Biryani', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Authentic Hyderabadi dum biryani with chicken', tags: ['Popular', 'Spicy'], serves: '2-3 people', prep_time: 50 },
      { name: 'Hyderabadi Mutton Biryani', category: 'Biryani', image: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=300&h=300&fit=crop', description: 'Slow-cooked mutton layered with fragrant rice', tags: ['Premium', 'Popular'], serves: '2-3 people', prep_time: 60 },
      { name: 'Lucknowi Biryani', category: 'Biryani', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Awadhi-style mild and aromatic biryani', tags: ['Mild', 'Regional'], serves: '2-3 people', prep_time: 55 },
      { name: 'Kolkata Biryani', category: 'Biryani', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Biryani with potatoes and subtle spices', tags: ['Regional'], serves: '2-3 people', prep_time: 50 },
      { name: 'Vegetable Biryani', category: 'Biryani', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Mixed vegetables layered with spiced rice', tags: ['Vegetarian'], serves: '2-3 people', prep_time: 40 },
      { name: 'Paneer Biryani', category: 'Biryani', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Cottage cheese biryani with aromatic spices', tags: ['Vegetarian'], serves: '2-3 people', prep_time: 45 },
      { name: 'Egg Biryani', category: 'Biryani', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Flavorful rice with boiled eggs', tags: ['Popular'], serves: '2 people', prep_time: 40 },
      { name: 'Prawn Biryani', category: 'Biryani', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Coastal-style biryani with jumbo prawns', tags: ['Seafood', 'Premium'], serves: '2-3 people', prep_time: 45 },
      { name: 'Chicken Pulao', category: 'Biryani', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'One-pot rice dish with chicken', tags: ['Mild'], serves: '2-3 people', prep_time: 35 },
      { name: 'Jeera Rice', category: 'Biryani', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Cumin-flavored basmati rice', tags: ['Vegetarian', 'Basic'], serves: '2 people', prep_time: 20 },
      
      // Dosa & Idli
      { name: 'Plain Dosa', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Crispy rice and lentil crepe', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Masala Dosa', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Crispy dosa filled with spiced potato masala', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Mysore Masala Dosa', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Dosa with spicy red chutney and potato filling', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Rava Dosa', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Crispy semolina crepe with onions', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Onion Dosa', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Dosa topped with caramelized onions', tags: ['Vegetarian'], serves: '1 person', prep_time: 18 },
      { name: 'Cheese Dosa', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Dosa filled with melted cheese', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Paper Dosa', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Extra thin and crispy large dosa', tags: ['Vegetarian'], serves: '1 person', prep_time: 18 },
      { name: 'Set Dosa', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Soft spongy dosas served in set of 3', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Idli', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Steamed rice cakes served with sambar and chutney', tags: ['Vegetarian', 'Healthy'], serves: '2 pieces', prep_time: 10 },
      { name: 'Rava Idli', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Semolina steamed cakes', tags: ['Vegetarian'], serves: '2 pieces', prep_time: 12 },
      { name: 'Medu Vada', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Crispy lentil donuts with sambar', tags: ['Vegetarian', 'Popular'], serves: '2 pieces', prep_time: 15 },
      { name: 'Uttapam', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Thick rice pancake with vegetable toppings', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Pongal', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Rice and lentil porridge with ghee', tags: ['Vegetarian', 'Comfort'], serves: '1 person', prep_time: 25 },
      { name: 'Upma', category: 'Dosa & Idli', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Savory semolina breakfast dish', tags: ['Vegetarian', 'Breakfast'], serves: '1 person', prep_time: 15 },
      
      // Chaat
      { name: 'Pani Puri', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Crispy shells with spiced water and chutneys', tags: ['Vegetarian', 'Street Food', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Bhel Puri', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Puffed rice mixed with chutneys and vegetables', tags: ['Vegetarian', 'Street Food'], serves: '1 person', prep_time: 8 },
      { name: 'Sev Puri', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Crispy puris topped with potato, onion, and sev', tags: ['Vegetarian', 'Street Food'], serves: '1 person', prep_time: 10 },
      { name: 'Dahi Puri', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Puris filled with yogurt and sweet chutney', tags: ['Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Papdi Chaat', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Crispy wafers with yogurt, chutneys, and chickpeas', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Aloo Tikki', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Crispy potato patties with chutneys', tags: ['Vegetarian', 'Popular'], serves: '2 pieces', prep_time: 15 },
      { name: 'Dahi Bhalla', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Lentil dumplings in sweet yogurt', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Samosa Chaat', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Crushed samosa with chutneys and yogurt', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Ragda Pattice', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Potato patties with white peas curry', tags: ['Vegetarian'], serves: '1 person', prep_time: 18 },
      { name: 'Kachori Chaat', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Stuffed fried pastry with chutneys', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Samosa', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Crispy pastry filled with spiced potatoes', tags: ['Vegetarian', 'Popular'], serves: '2 pieces', prep_time: 15 },
      { name: 'Chana Chaat', category: 'Chaat', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Spiced chickpea salad with onions and lemon', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 10 },
      
      // Thali
      { name: 'Veg Thali', category: 'Thali', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Complete vegetarian meal with dal, sabzi, roti, rice, and dessert', tags: ['Vegetarian', 'Complete Meal'], serves: '1 person', prep_time: 30 },
      { name: 'Non-Veg Thali', category: 'Thali', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Complete meal with chicken curry, dal, roti, and rice', tags: ['Complete Meal', 'Popular'], serves: '1 person', prep_time: 35 },
      { name: 'Rajasthani Thali', category: 'Thali', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Traditional Rajasthani specialties with dal bati churma', tags: ['Regional', 'Vegetarian'], serves: '1 person', prep_time: 35 },
      { name: 'Gujarati Thali', category: 'Thali', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Sweet and savory Gujarati meal with dhokla and thepla', tags: ['Regional', 'Vegetarian'], serves: '1 person', prep_time: 35 },
      { name: 'South Indian Thali', category: 'Thali', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Complete South Indian meal with sambar, rasam, and rice', tags: ['Regional', 'Vegetarian'], serves: '1 person', prep_time: 30 },
      { name: 'Punjabi Thali', category: 'Thali', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Rich Punjabi dishes with butter naan and lassi', tags: ['Regional', 'Popular'], serves: '1 person', prep_time: 35 },
      { name: 'Special Thali', category: 'Thali', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Premium thali with multiple curries and desserts', tags: ['Premium', 'Complete Meal'], serves: '1 person', prep_time: 40 },
      { name: 'Maharashtrian Thali', category: 'Thali', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Traditional Marathi meal with puran poli', tags: ['Regional', 'Vegetarian'], serves: '1 person', prep_time: 35 },
      
      // Paneer Dishes
      { name: 'Palak Paneer', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Cottage cheese cubes in creamy spinach gravy', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Paneer Butter Masala', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Paneer in rich tomato and butter gravy', tags: ['Vegetarian', 'Creamy', 'Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Kadai Paneer', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Paneer with bell peppers in spicy kadai masala', tags: ['Vegetarian', 'Spicy'], serves: '2 people', prep_time: 25 },
      { name: 'Shahi Paneer', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Royal paneer in rich cashew and cream gravy', tags: ['Vegetarian', 'Premium', 'Creamy'], serves: '2 people', prep_time: 35 },
      { name: 'Paneer Do Pyaza', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Paneer with double onion gravy', tags: ['Vegetarian'], serves: '2 people', prep_time: 30 },
      { name: 'Matar Paneer', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Paneer and green peas in tomato gravy', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Paneer Lababdar', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Paneer in rich red gravy with cream', tags: ['Vegetarian', 'Creamy'], serves: '2 people', prep_time: 30 },
      { name: 'Paneer Bhurji', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Scrambled cottage cheese with spices', tags: ['Vegetarian'], serves: '2 people', prep_time: 15 },
      { name: 'Malai Paneer', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Paneer in mild cream and cashew gravy', tags: ['Vegetarian', 'Mild', 'Creamy'], serves: '2 people', prep_time: 30 },
      { name: 'Paneer Tikka Masala', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Grilled paneer in spiced tomato gravy', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 35 },
      { name: 'Paneer Kolhapuri', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Spicy Maharashtrian style paneer curry', tags: ['Vegetarian', 'Spicy', 'Regional'], serves: '2 people', prep_time: 35 },
      { name: 'Achari Paneer', category: 'Paneer Dishes', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=300&h=300&fit=crop', description: 'Paneer cooked with pickle spices', tags: ['Vegetarian', 'Tangy'], serves: '2 people', prep_time: 30 },
      
      // Indian Bread
      { name: 'Plain Naan', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Soft leavened bread from tandoor', tags: ['Bread'], serves: '1 person', prep_time: 5 },
      { name: 'Butter Naan', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Naan brushed with butter', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Garlic Naan', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Naan with garlic and coriander', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Cheese Naan', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Naan stuffed with cheese', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Keema Naan', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Naan stuffed with spiced minced meat', tags: ['Bread'], serves: '1 person', prep_time: 10 },
      { name: 'Peshawari Naan', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Sweet naan with nuts and coconut', tags: ['Bread', 'Sweet'], serves: '1 person', prep_time: 8 },
      { name: 'Tandoori Roti', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Whole wheat bread from tandoor', tags: ['Bread', 'Healthy'], serves: '1 person', prep_time: 5 },
      { name: 'Rumali Roti', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Paper-thin handkerchief bread', tags: ['Bread'], serves: '1 person', prep_time: 5 },
      { name: 'Laccha Paratha', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Layered flaky flatbread', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Pudina Paratha', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Mint-flavored paratha', tags: ['Bread'], serves: '1 person', prep_time: 8 },
      { name: 'Aloo Paratha', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Potato stuffed flatbread', tags: ['Bread', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Kulcha', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Leavened bread, slightly thicker', tags: ['Bread'], serves: '1 person', prep_time: 6 },
      { name: 'Bhatura', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Deep-fried fluffy bread', tags: ['Bread'], serves: '1 person', prep_time: 8 },
      { name: 'Poori', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=300&h=300&fit=crop', description: 'Deep-fried puffed bread', tags: ['Bread'], serves: '2 pieces', prep_time: 8 },
      { name: 'Missi Roti', category: 'Indian Bread', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Spiced gram flour flatbread', tags: ['Bread', 'Healthy'], serves: '1 person', prep_time: 8 },
      
      // Indian Sweets
      { name: 'Gulab Jamun', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Deep-fried milk dumplings in sugar syrup', tags: ['Sweet', 'Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Rasgulla', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Spongy cheese balls in light sugar syrup', tags: ['Sweet', 'Popular'], serves: '2 people', prep_time: 35 },
      { name: 'Ras Malai', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Soft cheese patties in sweetened saffron milk', tags: ['Sweet', 'Premium'], serves: '2 people', prep_time: 45 },
      { name: 'Kheer', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Creamy rice pudding with cardamom and nuts', tags: ['Sweet', 'Traditional'], serves: '2 people', prep_time: 40 },
      { name: 'Gajar Ka Halwa', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Sweet carrot pudding with nuts', tags: ['Sweet', 'Popular', 'Winter'], serves: '2 people', prep_time: 45 },
      { name: 'Jalebi', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Crispy fried spirals in sugar syrup', tags: ['Sweet', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Kulfi', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Traditional Indian ice cream', tags: ['Sweet', 'Cold', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Falooda', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Rose milk dessert with vermicelli and ice cream', tags: ['Sweet', 'Cold', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Barfi', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Dense milk fudge in various flavors', tags: ['Sweet'], serves: '4-5 pieces', prep_time: 40 },
      { name: 'Laddu', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Round sweet balls - Besan or Motichoor', tags: ['Sweet', 'Traditional'], serves: '4-5 pieces', prep_time: 35 },
      { name: 'Kaju Katli', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Diamond-shaped cashew fudge', tags: ['Sweet', 'Premium', 'Popular'], serves: '4-5 pieces', prep_time: 30 },
      { name: 'Sandesh', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Bengali cottage cheese sweet', tags: ['Sweet', 'Regional'], serves: '4-5 pieces', prep_time: 25 },
      { name: 'Rabri', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Thickened sweetened milk', tags: ['Sweet'], serves: '2 people', prep_time: 60 },
      { name: 'Shrikhand', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Sweet strained yogurt with saffron', tags: ['Sweet', 'Regional'], serves: '2 people', prep_time: 20 },
      { name: 'Malpua', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Sweet fried pancakes in sugar syrup', tags: ['Sweet', 'Traditional'], serves: '2 people', prep_time: 25 },
      { name: 'Mysore Pak', category: 'Indian Sweets', image: 'https://images.unsplash.com/photo-1666190053421-4efc12cf8618?w=300&h=300&fit=crop', description: 'Rich gram flour fudge from Karnataka', tags: ['Sweet', 'Regional'], serves: '4-5 pieces', prep_time: 35 },
    ]
  },
  chinese: {
    name: 'Chinese',
    flag: '🇨🇳',
    items: [
      // Noodles
      { name: 'Chicken Chow Mein', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Stir-fried egg noodles with chicken and vegetables', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Vegetable Lo Mein', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Soft noodles tossed with mixed vegetables', tags: ['Vegetarian'], serves: '2 people', prep_time: 18 },
      { name: 'Hakka Noodles', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Indo-Chinese style stir-fried noodles', tags: ['Popular', 'Spicy'], serves: '2 people', prep_time: 20 },
      { name: 'Beef Chow Mein', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Stir-fried noodles with tender beef strips', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Shrimp Lo Mein', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Soft noodles with juicy shrimp and vegetables', tags: ['Seafood'], serves: '2 people', prep_time: 18 },
      { name: 'Singapore Noodles', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Curry-flavored rice noodles with shrimp and pork', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Dan Dan Noodles', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Spicy Szechuan noodles with minced pork', tags: ['Spicy'], serves: '1 person', prep_time: 18 },
      { name: 'Crispy Noodles', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Crispy fried noodles with mixed vegetables and sauce', tags: ['Vegetarian'], serves: '2 people', prep_time: 22 },
      { name: 'Schezwan Noodles', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Spicy Schezwan sauce tossed noodles', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 18 },
      { name: 'Garlic Noodles', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Noodles stir-fried with garlic and soy sauce', tags: ['Vegetarian'], serves: '2 people', prep_time: 15 },
      { name: 'Pad Thai', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Thai-style rice noodles with peanuts and lime', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Chilli Garlic Noodles', category: 'Noodles', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Spicy noodles with chilli and garlic', tags: ['Spicy'], serves: '2 people', prep_time: 18 },

      // Fried Rice
      { name: 'Chicken Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Wok-fried rice with chicken, eggs, and vegetables', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Egg Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Classic fried rice with scrambled eggs', tags: ['Vegetarian'], serves: '2 people', prep_time: 12 },
      { name: 'Special Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Fried rice with chicken, shrimp, and vegetables', tags: ['Premium'], serves: '2-3 people', prep_time: 18 },
      { name: 'Vegetable Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Fried rice with mixed vegetables', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 12 },
      { name: 'Beef Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Fried rice with tender beef strips', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Shrimp Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Fried rice with juicy shrimp', tags: ['Seafood'], serves: '2 people', prep_time: 15 },
      { name: 'Schezwan Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Spicy Schezwan style fried rice', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Mushroom Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Fried rice with sautéed mushrooms', tags: ['Vegetarian'], serves: '2 people', prep_time: 15 },
      { name: 'Yang Chow Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Classic Cantonese fried rice with BBQ pork and shrimp', tags: ['Premium', 'Popular'], serves: '2 people', prep_time: 18 },
      { name: 'Pineapple Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Thai-style fried rice with pineapple chunks', tags: ['Sweet'], serves: '2 people', prep_time: 18 },
      { name: 'Garlic Fried Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Fragrant rice stir-fried with garlic', tags: ['Vegetarian'], serves: '2 people', prep_time: 12 },
      { name: 'Triple Schezwan Rice', category: 'Fried Rice', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Extra spicy rice with triple schezwan sauce', tags: ['Spicy'], serves: '2 people', prep_time: 18 },

      // Dim Sum
      { name: 'Chicken Dumplings', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Steamed dumplings filled with seasoned chicken', tags: ['Dim Sum', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Pork Dumplings', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Traditional steamed pork dumplings', tags: ['Dim Sum'], serves: '2 people', prep_time: 20 },
      { name: 'Shrimp Har Gow', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Translucent shrimp dumplings', tags: ['Dim Sum', 'Seafood', 'Premium'], serves: '2 people', prep_time: 25 },
      { name: 'Siu Mai', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Open-topped pork and shrimp dumplings', tags: ['Dim Sum', 'Popular'], serves: '2 people', prep_time: 22 },
      { name: 'Vegetable Dumplings', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Steamed dumplings with mixed vegetables', tags: ['Dim Sum', 'Vegetarian'], serves: '2 people', prep_time: 20 },
      { name: 'Pan-Fried Dumplings', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Crispy bottom pan-fried dumplings', tags: ['Dim Sum', 'Popular'], serves: '2 people', prep_time: 22 },
      { name: 'Char Siu Bao', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Fluffy BBQ pork buns', tags: ['Dim Sum', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Crystal Dumplings', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Translucent vegetable crystal dumplings', tags: ['Dim Sum', 'Vegetarian'], serves: '2 people', prep_time: 25 },
      { name: 'Xiao Long Bao', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Soup-filled pork dumplings', tags: ['Dim Sum', 'Premium', 'Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Prawn Cheung Fun', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Steamed rice rolls with prawns', tags: ['Dim Sum', 'Seafood'], serves: '2 people', prep_time: 22 },
      { name: 'Turnip Cake', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Pan-fried radish cake', tags: ['Dim Sum', 'Vegetarian'], serves: '2 people', prep_time: 20 },
      { name: 'Sesame Balls', category: 'Dim Sum', image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c416c?w=300&h=300&fit=crop', description: 'Fried glutinous rice balls with red bean paste', tags: ['Dim Sum', 'Sweet'], serves: '2 people', prep_time: 20 },

      // Manchurian
      { name: 'Chicken Manchurian', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy chicken balls in tangy Manchurian sauce', tags: ['Popular', 'Spicy'], serves: '2 people', prep_time: 25 },
      { name: 'Gobi Manchurian', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy cauliflower florets in spicy sauce', tags: ['Vegetarian', 'Spicy', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Vegetable Manchurian', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Mixed vegetable balls in Manchurian sauce', tags: ['Vegetarian'], serves: '2 people', prep_time: 22 },
      { name: 'Paneer Manchurian', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy paneer cubes in spicy Manchurian sauce', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 22 },
      { name: 'Mushroom Manchurian', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy mushrooms in tangy sauce', tags: ['Vegetarian'], serves: '2 people', prep_time: 20 },
      { name: 'Baby Corn Manchurian', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy baby corn in Manchurian gravy', tags: ['Vegetarian'], serves: '2 people', prep_time: 20 },
      { name: 'Dry Manchurian', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Dry style Manchurian with peppers', tags: ['Vegetarian', 'Spicy'], serves: '2 people', prep_time: 20 },
      { name: 'Manchurian Gravy', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Manchurian balls in thick gravy', tags: ['Vegetarian'], serves: '2 people', prep_time: 22 },
      { name: 'Fish Manchurian', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy fish pieces in Manchurian sauce', tags: ['Seafood', 'Spicy'], serves: '2 people', prep_time: 25 },
      { name: 'Prawn Manchurian', category: 'Manchurian', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy prawns in tangy Manchurian sauce', tags: ['Seafood', 'Premium'], serves: '2 people', prep_time: 25 },

      // Soups
      { name: 'Hot & Sour Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Spicy and tangy soup with vegetables and tofu', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Manchow Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Spicy Indo-Chinese soup with crispy noodles', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Sweet Corn Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Creamy soup with sweet corn kernels', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Wonton Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Clear broth with pork-filled wontons', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Chicken Clear Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Light chicken broth with vegetables', tags: ['Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Tom Yum Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Thai spicy and sour shrimp soup', tags: ['Spicy', 'Seafood'], serves: '1 person', prep_time: 18 },
      { name: 'Egg Drop Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Silky egg ribbons in chicken broth', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Vegetable Clear Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Light vegetable broth with mixed veggies', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Corn Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Creamy soup with chicken and sweet corn', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Seafood Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Rich soup with mixed seafood', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 20 },
      { name: 'Lemon Coriander Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Tangy soup with fresh coriander', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 12 },
      { name: 'Talumein Soup', category: 'Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Noodle soup with vegetables and meat', tags: ['Popular'], serves: '1 person', prep_time: 18 },

      // Spring Rolls
      { name: 'Vegetable Spring Rolls', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy rolls filled with mixed vegetables', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Chicken Spring Rolls', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy rolls with seasoned chicken filling', tags: ['Popular'], serves: '2 people', prep_time: 18 },
      { name: 'Prawn Spring Rolls', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy rolls with prawn filling', tags: ['Seafood', 'Premium'], serves: '2 people', prep_time: 20 },
      { name: 'Paneer Spring Rolls', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy rolls with spiced paneer', tags: ['Vegetarian'], serves: '2 people', prep_time: 18 },
      { name: 'Corn Cheese Spring Rolls', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy rolls with corn and cheese filling', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 18 },
      { name: 'Mushroom Spring Rolls', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy rolls with sautéed mushrooms', tags: ['Vegetarian'], serves: '2 people', prep_time: 18 },
      { name: 'Schezwan Spring Rolls', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Spicy spring rolls with schezwan sauce', tags: ['Vegetarian', 'Spicy'], serves: '2 people', prep_time: 18 },
      { name: 'Crispy Honey Chilli Rolls', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Spring rolls glazed with honey chilli sauce', tags: ['Sweet & Spicy'], serves: '2 people', prep_time: 20 },

      // Szechuan
      { name: 'Kung Pao Chicken', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Spicy stir-fried chicken with peanuts and chili', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Mapo Tofu', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Silken tofu in spicy Szechuan sauce', tags: ['Vegetarian', 'Spicy'], serves: '2 people', prep_time: 18 },
      { name: 'Szechuan Chicken', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Spicy chicken with Szechuan peppercorns', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 22 },
      { name: 'Szechuan Beef', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Tender beef in fiery Szechuan sauce', tags: ['Spicy'], serves: '2 people', prep_time: 22 },
      { name: 'Szechuan Prawns', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Prawns stir-fried with Szechuan spices', tags: ['Seafood', 'Spicy'], serves: '2 people', prep_time: 20 },
      { name: 'Dry Red Chilli Chicken', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy chicken with dried red chilies', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Szechuan Fish', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Fish fillets in spicy Szechuan sauce', tags: ['Seafood', 'Spicy'], serves: '2 people', prep_time: 22 },
      { name: 'Szechuan Vegetables', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Mixed vegetables in spicy Szechuan sauce', tags: ['Vegetarian', 'Spicy'], serves: '2 people', prep_time: 18 },
      { name: 'Twice Cooked Pork', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Sliced pork belly with fermented black beans', tags: ['Spicy'], serves: '2 people', prep_time: 25 },
      { name: 'Dan Dan Chicken', category: 'Szechuan', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Shredded chicken in spicy dan dan sauce', tags: ['Spicy'], serves: '2 people', prep_time: 20 },

      // Sweet & Sour
      { name: 'Sweet & Sour Chicken', category: 'Sweet & Sour', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy chicken with tangy sweet and sour sauce', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Sweet & Sour Pork', category: 'Sweet & Sour', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy pork pieces in sweet and sour sauce', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Sweet & Sour Fish', category: 'Sweet & Sour', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy fish fillets with sweet and sour glaze', tags: ['Seafood'], serves: '2 people', prep_time: 25 },
      { name: 'Sweet & Sour Prawns', category: 'Sweet & Sour', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy prawns in tangy sweet and sour sauce', tags: ['Seafood', 'Premium'], serves: '2 people', prep_time: 22 },
      { name: 'Sweet & Sour Vegetables', category: 'Sweet & Sour', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Mixed vegetables in sweet and sour sauce', tags: ['Vegetarian'], serves: '2 people', prep_time: 18 },
      { name: 'Sweet & Sour Paneer', category: 'Sweet & Sour', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy paneer in sweet and sour sauce', tags: ['Vegetarian'], serves: '2 people', prep_time: 20 },
      { name: 'Sweet & Sour Mushroom', category: 'Sweet & Sour', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy mushrooms with sweet and sour glaze', tags: ['Vegetarian'], serves: '2 people', prep_time: 18 },
      { name: 'Sweet & Sour Baby Corn', category: 'Sweet & Sour', image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=300&h=300&fit=crop', description: 'Crispy baby corn in sweet and sour sauce', tags: ['Vegetarian'], serves: '2 people', prep_time: 18 },
    ]
  },
  italian: {
    name: 'Italian',
    flag: '🇮🇹',
    items: [
      // Pizza
      { name: 'Margherita Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=300&h=300&fit=crop', description: 'Classic pizza with tomato sauce, mozzarella, and fresh basil', tags: ['Vegetarian', 'Classic'], serves: '2-3 people', prep_time: 20 },
      { name: 'Pepperoni Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=300&h=300&fit=crop', description: 'Loaded with pepperoni and melted mozzarella', tags: ['Popular'], serves: '2-3 people', prep_time: 20 },
      { name: 'BBQ Chicken Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=300&h=300&fit=crop', description: 'Grilled chicken with BBQ sauce and red onions', tags: ['Popular'], serves: '2-3 people', prep_time: 22 },
      { name: 'Quattro Formaggi', category: 'Pizza', image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=300&h=300&fit=crop', description: 'Four cheese pizza with mozzarella, gorgonzola, parmesan, and fontina', tags: ['Vegetarian', 'Premium'], serves: '2-3 people', prep_time: 20 },
      // Pasta
      { name: 'Spaghetti Carbonara', category: 'Pasta', image: 'https://images.unsplash.com/photo-1612874742237-6526221588e3?w=300&h=300&fit=crop', description: 'Creamy pasta with bacon, egg, and parmesan', tags: ['Classic', 'Creamy'], serves: '1-2 people', prep_time: 20 },
      { name: 'Fettuccine Alfredo', category: 'Pasta', image: 'https://images.unsplash.com/photo-1645112411341-6c4fd023714a?w=300&h=300&fit=crop', description: 'Fettuccine in rich parmesan cream sauce', tags: ['Vegetarian', 'Creamy'], serves: '1-2 people', prep_time: 18 },
      { name: 'Penne Arrabbiata', category: 'Pasta', image: 'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?w=300&h=300&fit=crop', description: 'Penne in spicy tomato sauce with garlic and chili', tags: ['Vegetarian', 'Spicy'], serves: '1-2 people', prep_time: 18 },
      { name: 'Lasagna', category: 'Pasta', image: 'https://images.unsplash.com/photo-1574894709920-11b28e7367e3?w=300&h=300&fit=crop', description: 'Layered pasta with meat sauce, béchamel, and cheese', tags: ['Classic', 'Popular'], serves: '2-3 people', prep_time: 45 },
      { name: 'Pesto Pasta', category: 'Pasta', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Pasta tossed with fresh basil pesto and pine nuts', tags: ['Vegetarian'], serves: '1-2 people', prep_time: 15 },
      // Risotto
      { name: 'Mushroom Risotto', category: 'Risotto', image: 'https://images.unsplash.com/photo-1476124369491-e7addf5db371?w=300&h=300&fit=crop', description: 'Creamy arborio rice with mixed mushrooms and parmesan', tags: ['Vegetarian', 'Creamy'], serves: '1-2 people', prep_time: 30 },
      // Appetizers
      { name: 'Bruschetta', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f?w=300&h=300&fit=crop', description: 'Toasted bread topped with tomatoes, basil, and olive oil', tags: ['Vegetarian', 'Appetizer'], serves: '2 people', prep_time: 10 },
      { name: 'Caprese Salad', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1608897013039-887f21d8c804?w=300&h=300&fit=crop', description: 'Fresh mozzarella, tomatoes, and basil with balsamic', tags: ['Vegetarian', 'Fresh'], serves: '1-2 people', prep_time: 8 },
      { name: 'Garlic Bread', category: 'Appetizers', image: 'https://images.unsplash.com/photo-1619535860434-ba1d8fa12536?w=300&h=300&fit=crop', description: 'Crispy bread with garlic butter and herbs', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 10 },
      // Desserts
      { name: 'Tiramisu', category: 'Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Classic Italian dessert with coffee-soaked ladyfingers and mascarpone', tags: ['Sweet', 'Classic'], serves: '2 people', prep_time: 30 },
      { name: 'Panna Cotta', category: 'Desserts', image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=300&h=300&fit=crop', description: 'Silky vanilla cream dessert with berry sauce', tags: ['Sweet'], serves: '1 person', prep_time: 20 },
    ]
  },
  arabic: {
    name: 'Arabic',
    flag: '🇸🇦',
    items: [
      // Shawarma
      { name: 'Chicken Shawarma', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Marinated chicken wrapped in pita with garlic sauce', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Beef Shawarma', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Spiced beef slices in warm pita bread', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Shawarma Plate', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Shawarma meat served with rice, salad, and sauces', tags: ['Meal'], serves: '1 person', prep_time: 18 },
      { name: 'Mixed Shawarma', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Chicken and beef shawarma combo', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Shawarma Sandwich', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Shawarma in Arabic bread with pickles', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Shawarma Box', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Shawarma with fries, salad, and drinks', tags: ['Combo'], serves: '1 person', prep_time: 20 },
      { name: 'Lamb Shawarma', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Tender lamb shawarma with tahini', tags: ['Premium'], serves: '1 person', prep_time: 18 },
      { name: 'Shawarma Platter for Two', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Large shawarma platter with rice and sides', tags: ['Sharing'], serves: '2 people', prep_time: 25 },

      // Kebabs
      { name: 'Shish Tawook', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Grilled marinated chicken skewers', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Kofta Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled minced meat skewers with spices', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Lamb Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Tender lamb cubes grilled on skewers', tags: ['Premium'], serves: '2 people', prep_time: 25 },
      { name: 'Adana Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Spicy minced lamb kebab', tags: ['Spicy'], serves: '2 people', prep_time: 22 },
      { name: 'Seekh Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Minced meat kebab on skewers', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Shish Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled meat cubes with vegetables', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Chicken Tikka Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Marinated chicken pieces grilled to perfection', tags: ['Popular'], serves: '2 people', prep_time: 22 },
      { name: 'Mixed Kebab Platter', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Assortment of different kebabs', tags: ['Premium', 'Sharing'], serves: '3-4 people', prep_time: 35 },
      { name: 'Joojeh Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Persian-style saffron chicken kebab', tags: ['Traditional'], serves: '2 people', prep_time: 25 },
      { name: 'Koobideh Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Persian minced meat kebab', tags: ['Traditional'], serves: '2 people', prep_time: 22 },

      // Mezze
      { name: 'Hummus', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Creamy chickpea dip with tahini and olive oil', tags: ['Vegetarian', 'Popular'], serves: '2-3 people', prep_time: 10 },
      { name: 'Baba Ganoush', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Smoky roasted eggplant dip', tags: ['Vegetarian'], serves: '2-3 people', prep_time: 15 },
      { name: 'Falafel', category: 'Mezze', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=300&h=300&fit=crop', description: 'Crispy fried chickpea patties', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Mutabbal', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Smoky eggplant dip with yogurt', tags: ['Vegetarian'], serves: '2-3 people', prep_time: 15 },
      { name: 'Labneh', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Strained yogurt with olive oil and herbs', tags: ['Vegetarian'], serves: '2-3 people', prep_time: 5 },
      { name: 'Muhammara', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Spicy red pepper and walnut dip', tags: ['Vegetarian', 'Spicy'], serves: '2-3 people', prep_time: 15 },
      { name: 'Stuffed Grape Leaves', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Grape leaves stuffed with rice and herbs', tags: ['Vegetarian'], serves: '2-3 people', prep_time: 25 },
      { name: 'Kibbeh', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Fried bulgur shells with spiced meat filling', tags: ['Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Shanklish', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Aged cheese with tomatoes and onions', tags: ['Vegetarian'], serves: '2 people', prep_time: 10 },
      { name: 'Mezze Platter', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Assortment of mezze favorites', tags: ['Vegetarian', 'Sharing'], serves: '4-5 people', prep_time: 20 },
      { name: 'Fried Halloumi', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Pan-fried halloumi cheese', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 10 },
      { name: 'Sambousek', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Fried pastries with meat or cheese filling', tags: ['Popular'], serves: '2 people', prep_time: 20 },

      // Mandi & Kabsa
      { name: 'Chicken Mandi', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Yemeni-style smoked chicken with fragrant rice', tags: ['Traditional', 'Popular'], serves: '2-3 people', prep_time: 45 },
      { name: 'Lamb Mandi', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Slow-cooked lamb with aromatic mandi rice', tags: ['Premium', 'Traditional'], serves: '2-3 people', prep_time: 60 },
      { name: 'Chicken Kabsa', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Saudi spiced rice with tender chicken', tags: ['Traditional', 'Popular'], serves: '2-3 people', prep_time: 45 },
      { name: 'Lamb Kabsa', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Saudi spiced rice with tender lamb', tags: ['Traditional', 'Premium'], serves: '2-3 people', prep_time: 50 },
      { name: 'Goat Mandi', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Tender goat meat with traditional mandi rice', tags: ['Premium'], serves: '2-3 people', prep_time: 60 },
      { name: 'Fish Kabsa', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Spiced rice with grilled fish', tags: ['Seafood'], serves: '2-3 people', prep_time: 40 },
      { name: 'Shrimp Kabsa', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Fragrant rice with seasoned shrimp', tags: ['Seafood'], serves: '2-3 people', prep_time: 35 },
      { name: 'Mandi Platter', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Mixed meat mandi for sharing', tags: ['Sharing', 'Premium'], serves: '4-5 people', prep_time: 60 },
      { name: 'Zurbian Rice', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Yemeni rice dish with meat and raisins', tags: ['Traditional'], serves: '2-3 people', prep_time: 50 },
      { name: 'Madfoon', category: 'Mandi & Kabsa', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&h=300&fit=crop', description: 'Buried lamb with spiced rice', tags: ['Traditional', 'Premium'], serves: '2-3 people', prep_time: 70 },

      // Fattoush & Salads
      { name: 'Fattoush', category: 'Fattoush & Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Lebanese salad with crispy pita chips', tags: ['Vegetarian', 'Fresh', 'Popular'], serves: '2 people', prep_time: 10 },
      { name: 'Tabbouleh', category: 'Fattoush & Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Parsley salad with bulgur, tomatoes, and lemon', tags: ['Vegetarian', 'Healthy'], serves: '2 people', prep_time: 15 },
      { name: 'Arabic Salad', category: 'Fattoush & Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Fresh cucumber, tomato, and onion salad', tags: ['Vegetarian', 'Fresh'], serves: '2 people', prep_time: 8 },
      { name: 'Rocca Salad', category: 'Fattoush & Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Arugula salad with parmesan and lemon', tags: ['Vegetarian'], serves: '2 people', prep_time: 8 },
      { name: 'Halloumi Salad', category: 'Fattoush & Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Fresh greens topped with grilled halloumi', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Caesar Arabic Style', category: 'Fattoush & Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Caesar salad with Arabic bread croutons', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Quinoa Tabbouleh', category: 'Fattoush & Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Modern tabbouleh made with quinoa', tags: ['Vegetarian', 'Healthy'], serves: '2 people', prep_time: 15 },
      { name: 'Grilled Vegetable Salad', category: 'Fattoush & Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Charred vegetables with olive oil dressing', tags: ['Vegetarian'], serves: '2 people', prep_time: 18 },

      // Arabic Grills
      { name: 'Mixed Grill Platter', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Assorted grilled meats with rice and sides', tags: ['Premium', 'Popular'], serves: '2-3 people', prep_time: 35 },
      { name: 'Lamb Chops', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled lamb chops with Arabic spices', tags: ['Premium'], serves: '2 people', prep_time: 25 },
      { name: 'Grilled Chicken', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Whole grilled chicken with garlic sauce', tags: ['Popular'], serves: '2-3 people', prep_time: 40 },
      { name: 'Grilled Fish', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Whole grilled fish with Arabic spices', tags: ['Seafood'], serves: '2 people', prep_time: 30 },
      { name: 'Grilled Shrimp', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Jumbo shrimp grilled with garlic butter', tags: ['Seafood', 'Premium'], serves: '2 people', prep_time: 20 },
      { name: 'Beef Steak Arabic Style', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled beef steak with Arabic spices', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      { name: 'Grilled Quail', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Marinated and grilled quail', tags: ['Traditional'], serves: '1 person', prep_time: 30 },
      { name: 'Ouzi', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Slow-roasted lamb with rice and nuts', tags: ['Premium', 'Traditional'], serves: '4-5 people', prep_time: 90 },
      { name: 'Grilled Liver', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled lamb liver with onions', tags: ['Traditional'], serves: '2 people', prep_time: 20 },
      { name: 'Hammour Grilled', category: 'Arabic Grills', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled hammour fish fillet', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 25 },

      // Arabic Sweets
      { name: 'Kunafa', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Sweet cheese pastry with crispy vermicelli and syrup', tags: ['Sweet', 'Popular'], serves: '2-3 people', prep_time: 35 },
      { name: 'Baklava', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Layered phyllo pastry with nuts and honey', tags: ['Sweet', 'Classic'], serves: '4-5 pieces', prep_time: 45 },
      { name: 'Basbousa', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Semolina cake soaked in sweet syrup', tags: ['Sweet', 'Popular'], serves: '4-5 pieces', prep_time: 40 },
      { name: 'Umm Ali', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Egyptian bread pudding with nuts and cream', tags: ['Sweet', 'Traditional'], serves: '2-3 people', prep_time: 35 },
      { name: 'Luqaimat', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Sweet fried dough balls with date syrup', tags: ['Sweet', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Maamoul', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Filled shortbread cookies with dates or nuts', tags: ['Sweet', 'Traditional'], serves: '4-5 pieces', prep_time: 40 },
      { name: 'Halawet El Jibn', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Sweet cheese rolls with cream', tags: ['Sweet'], serves: '2-3 people', prep_time: 30 },
      { name: 'Katayef', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Stuffed pancakes with nuts or cream', tags: ['Sweet', 'Ramadan Special'], serves: '2 people', prep_time: 25 },
      { name: 'Znoud El Sit', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Crispy phyllo rolls filled with cream', tags: ['Sweet'], serves: '2-3 pieces', prep_time: 30 },
      { name: 'Arabic Coffee with Dates', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Traditional Arabic coffee served with dates', tags: ['Beverage', 'Traditional'], serves: '1 person', prep_time: 10 },
      { name: 'Aseeda', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Traditional wheat flour pudding with honey', tags: ['Sweet', 'Traditional'], serves: '2 people', prep_time: 20 },
      { name: 'Qatayef Asafiri', category: 'Arabic Sweets', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Mini stuffed pancakes with ashta cream', tags: ['Sweet'], serves: '2 people', prep_time: 25 },
    ]
  },
  american: {
    name: 'American',
    flag: '🇺🇸',
    items: [
      // Burgers
      { name: 'Classic Cheeseburger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Beef patty with American cheese, lettuce, tomato, and pickles', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Bacon Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=300&h=300&fit=crop', description: 'Loaded with crispy bacon and cheddar cheese', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Mushroom Swiss Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Topped with sautéed mushrooms and Swiss cheese', tags: ['Premium'], serves: '1 person', prep_time: 18 },
      { name: 'BBQ Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Smoky BBQ sauce with onion rings', tags: ['BBQ'], serves: '1 person', prep_time: 18 },
      { name: 'Double Cheeseburger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=300&h=300&fit=crop', description: 'Two beef patties with double cheese', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Jalapeño Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Spicy burger with jalapeños and pepper jack', tags: ['Spicy'], serves: '1 person', prep_time: 18 },
      { name: 'Veggie Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Plant-based patty with fresh toppings', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Western Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'BBQ sauce, bacon, and onion rings', tags: ['BBQ'], serves: '1 person', prep_time: 20 },
      { name: 'Patty Melt', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Burger on rye bread with caramelized onions', tags: ['Classic'], serves: '1 person', prep_time: 18 },
      { name: 'Avocado Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Fresh avocado with bacon and Swiss', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Turkey Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Lean turkey patty with cranberry aioli', tags: ['Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Monster Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=300&h=300&fit=crop', description: 'Triple patty with all the toppings', tags: ['Premium'], serves: '1 person', prep_time: 22 },

      // Fried Chicken
      { name: 'Fried Chicken Bucket', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: '8-piece crispy fried chicken', tags: ['Popular', 'Family'], serves: '3-4 people', prep_time: 25 },
      { name: 'Chicken Tenders', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: 'Crispy breaded chicken strips with dipping sauce', tags: ['Popular'], serves: '2 people', prep_time: 18 },
      { name: 'Spicy Fried Chicken', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: 'Hot and spicy crispy fried chicken', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Buffalo Wings', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Crispy wings tossed in spicy buffalo sauce', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'BBQ Wings', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Wings glazed with smoky BBQ sauce', tags: ['BBQ'], serves: '2 people', prep_time: 25 },
      { name: 'Honey Garlic Wings', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Sweet and savory honey garlic wings', tags: ['Sweet'], serves: '2 people', prep_time: 25 },
      { name: 'Lemon Pepper Wings', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Tangy lemon pepper seasoned wings', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Chicken Nuggets', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: 'Bite-sized crispy chicken nuggets', tags: ['Kids', 'Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Popcorn Chicken', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: 'Crispy bite-sized chicken pieces', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Nashville Hot Chicken', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: 'Extra spicy Nashville-style fried chicken', tags: ['Spicy', 'Regional'], serves: '1 person', prep_time: 25 },
      { name: 'Chicken Fried Steak', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: 'Breaded steak with country gravy', tags: ['Classic', 'Comfort'], serves: '1 person', prep_time: 25 },
      { name: 'Boneless Wings', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Boneless chicken pieces with sauce', tags: ['Popular'], serves: '2 people', prep_time: 20 },

      // Hot Dogs
      { name: 'Classic Hot Dog', category: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'All-beef hot dog with mustard and ketchup', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Chicago Style Hot Dog', category: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Topped with relish, onions, tomato, and pickles', tags: ['Regional'], serves: '1 person', prep_time: 10 },
      { name: 'New York Style Hot Dog', category: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Sauerkraut and spicy mustard', tags: ['Regional'], serves: '1 person', prep_time: 8 },
      { name: 'Chili Cheese Dog', category: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Loaded with beef chili and melted cheese', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Bacon Wrapped Hot Dog', category: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Hot dog wrapped in crispy bacon', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Corn Dog', category: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Hot dog in cornmeal batter on a stick', tags: ['Classic', 'Kids'], serves: '1 person', prep_time: 10 },
      { name: 'Loaded Hot Dog', category: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'All toppings including jalapeños and cheese', tags: ['Premium'], serves: '1 person', prep_time: 12 },
      { name: 'Footlong Hot Dog', category: 'Hot Dogs', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Extra long hot dog with all toppings', tags: ['Value'], serves: '1 person', prep_time: 10 },

      // Steaks
      { name: 'Ribeye Steak', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Juicy ribeye grilled to perfection', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'New York Strip', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Classic NY strip with herb butter', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      { name: 'Filet Mignon', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Tender filet wrapped in bacon', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      { name: 'T-Bone Steak', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Classic T-bone with two cuts in one', tags: ['Premium'], serves: '1 person', prep_time: 28 },
      { name: 'Porterhouse Steak', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Large cut with strip and tenderloin', tags: ['Premium'], serves: '1-2 people', prep_time: 30 },
      { name: 'Sirloin Steak', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Lean and flavorful sirloin cut', tags: ['Popular'], serves: '1 person', prep_time: 22 },
      { name: 'Prime Rib', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Slow-roasted prime rib with au jus', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 35 },
      { name: 'Surf and Turf', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Steak with lobster tail', tags: ['Premium'], serves: '1 person', prep_time: 30 },
      { name: 'Steak and Eggs', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Breakfast steak with eggs any style', tags: ['Breakfast'], serves: '1 person', prep_time: 20 },
      { name: 'Cowboy Steak', category: 'Steaks', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Bone-in ribeye with garlic butter', tags: ['Premium'], serves: '1 person', prep_time: 28 },

      // BBQ & Ribs
      { name: 'Baby Back Ribs', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Tender baby back ribs with BBQ glaze', tags: ['BBQ', 'Popular'], serves: '1 person', prep_time: 45 },
      { name: 'Spare Ribs', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'St. Louis style spare ribs', tags: ['BBQ'], serves: '1 person', prep_time: 50 },
      { name: 'Pulled Pork', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Slow-smoked pulled pork with sauce', tags: ['BBQ', 'Popular'], serves: '1 person', prep_time: 35 },
      { name: 'Beef Brisket', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Smoked Texas-style beef brisket', tags: ['BBQ', 'Premium'], serves: '1 person', prep_time: 45 },
      { name: 'BBQ Chicken', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Grilled chicken with BBQ sauce', tags: ['BBQ', 'Popular'], serves: '1 person', prep_time: 30 },
      { name: 'Smoked Sausage', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'House-smoked sausage links', tags: ['BBQ'], serves: '1 person', prep_time: 25 },
      { name: 'BBQ Platter', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Sampler with ribs, brisket, and pulled pork', tags: ['BBQ', 'Sharing'], serves: '2-3 people', prep_time: 40 },
      { name: 'Burnt Ends', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Caramelized brisket burnt ends', tags: ['BBQ', 'Premium'], serves: '1 person', prep_time: 35 },
      { name: 'Rack of Ribs', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Full rack of baby back ribs', tags: ['BBQ', 'Sharing'], serves: '2 people', prep_time: 50 },
      { name: 'Tri-Tip', category: 'BBQ & Ribs', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'California-style smoked tri-tip', tags: ['BBQ', 'Regional'], serves: '1 person', prep_time: 35 },

      // Sandwiches & Subs
      { name: 'Philly Cheesesteak', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Sliced steak with melted cheese and peppers', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Club Sandwich', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Triple-decker with turkey, bacon, and avocado', tags: ['Classic'], serves: '1 person', prep_time: 12 },
      { name: 'BLT', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Bacon, lettuce, and tomato on toasted bread', tags: ['Classic'], serves: '1 person', prep_time: 10 },
      { name: 'Reuben Sandwich', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Corned beef with sauerkraut and Swiss', tags: ['Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Italian Sub', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Salami, ham, and provolone on Italian bread', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Pulled Pork Sandwich', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Slow-cooked pulled pork with coleslaw', tags: ['BBQ', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Grilled Cheese', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Classic melted cheese sandwich', tags: ['Classic', 'Vegetarian'], serves: '1 person', prep_time: 8 },
      { name: 'Chicken Sandwich', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Crispy or grilled chicken with toppings', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Meatball Sub', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Meatballs with marinara and cheese', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'French Dip', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Roast beef with au jus for dipping', tags: ['Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Tuna Melt', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Tuna salad with melted cheese', tags: ['Classic'], serves: '1 person', prep_time: 12 },
      { name: 'Po Boy Sandwich', category: 'Sandwiches & Subs', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Fried shrimp or oyster on French bread', tags: ['Regional', 'Seafood'], serves: '1 person', prep_time: 18 },

      // Fries & Sides
      { name: 'French Fries', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Crispy golden french fries', tags: ['Side', 'Popular'], serves: '2 people', prep_time: 12 },
      { name: 'Onion Rings', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1639024471283-03518883512d?w=300&h=300&fit=crop', description: 'Beer-battered crispy onion rings', tags: ['Side'], serves: '2 people', prep_time: 15 },
      { name: 'Mac and Cheese', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1543339494-b4cd4f7ba686?w=300&h=300&fit=crop', description: 'Creamy macaroni with cheddar cheese', tags: ['Vegetarian', 'Comfort'], serves: '2 people', prep_time: 20 },
      { name: 'Coleslaw', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=300&h=300&fit=crop', description: 'Creamy cabbage salad', tags: ['Vegetarian', 'Side'], serves: '2 people', prep_time: 10 },
      { name: 'Loaded Fries', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Fries with cheese, bacon, and sour cream', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Sweet Potato Fries', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Crispy sweet potato fries', tags: ['Side'], serves: '2 people', prep_time: 15 },
      { name: 'Curly Fries', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Seasoned curly fries', tags: ['Side', 'Popular'], serves: '2 people', prep_time: 12 },
      { name: 'Mashed Potatoes', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Creamy mashed potatoes with gravy', tags: ['Side', 'Comfort'], serves: '2 people', prep_time: 15 },
      { name: 'Baked Beans', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Sweet and savory baked beans', tags: ['Side', 'BBQ'], serves: '2 people', prep_time: 20 },
      { name: 'Corn on the Cob', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Grilled corn with butter', tags: ['Side', 'Vegetarian'], serves: '1 person', prep_time: 12 },
      { name: 'Chili Cheese Fries', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Fries topped with chili and cheese', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Tater Tots', category: 'Fries & Sides', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Crispy potato tots', tags: ['Side', 'Kids'], serves: '2 people', prep_time: 12 },

      // American Desserts
      { name: 'New York Cheesecake', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1524351199678-941a58a3df50?w=300&h=300&fit=crop', description: 'Classic creamy cheesecake with graham crust', tags: ['Sweet', 'Classic'], serves: '1 slice', prep_time: 60 },
      { name: 'Apple Pie', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1568571780765-9276ac8b75a2?w=300&h=300&fit=crop', description: 'Warm apple pie with cinnamon', tags: ['Sweet', 'Classic'], serves: '1 slice', prep_time: 45 },
      { name: 'Brownie Sundae', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Warm brownie with ice cream and chocolate sauce', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Chocolate Chip Cookies', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Fresh baked chocolate chip cookies', tags: ['Sweet', 'Popular'], serves: '2-3 cookies', prep_time: 15 },
      { name: 'Ice Cream Sundae', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Ice cream with toppings and whipped cream', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Pecan Pie', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1568571780765-9276ac8b75a2?w=300&h=300&fit=crop', description: 'Classic Southern pecan pie', tags: ['Sweet', 'Regional'], serves: '1 slice', prep_time: 50 },
      { name: 'Key Lime Pie', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1568571780765-9276ac8b75a2?w=300&h=300&fit=crop', description: 'Tangy Florida key lime pie', tags: ['Sweet', 'Regional'], serves: '1 slice', prep_time: 45 },
      { name: 'Banana Split', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Banana with ice cream and toppings', tags: ['Sweet', 'Classic'], serves: '1 person', prep_time: 10 },
      { name: 'Milkshake', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Thick creamy milkshake any flavor', tags: ['Drink', 'Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Carrot Cake', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Moist carrot cake with cream cheese frosting', tags: ['Sweet'], serves: '1 slice', prep_time: 50 },
      { name: 'Red Velvet Cake', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Red velvet with cream cheese frosting', tags: ['Sweet', 'Popular'], serves: '1 slice', prep_time: 50 },
      { name: 'S\'mores', category: 'American Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Graham cracker, chocolate, and marshmallow', tags: ['Sweet', 'Classic'], serves: '1 person', prep_time: 10 },
    ]
  },
  fastfood: {
    name: 'Fast Food',
    flag: '🍔',
    items: [
      // Burgers
      { name: 'Classic Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Beef patty with lettuce, tomato, and pickles', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Cheeseburger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Beef patty with melted cheese', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Double Cheeseburger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=300&h=300&fit=crop', description: 'Two beef patties with double cheese', tags: ['Popular', 'Value'], serves: '1 person', prep_time: 12 },
      { name: 'Zinger Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Crispy spicy chicken fillet with mayo', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Crispy Chicken Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Crispy fried chicken with special sauce', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Grilled Chicken Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Grilled chicken breast with lettuce', tags: ['Healthy'], serves: '1 person', prep_time: 12 },
      { name: 'Bacon Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=300&h=300&fit=crop', description: 'Beef patty with crispy bacon', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'BBQ Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Burger with BBQ sauce and onion rings', tags: ['BBQ'], serves: '1 person', prep_time: 12 },
      { name: 'Mushroom Swiss Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Beef with mushrooms and Swiss cheese', tags: ['Premium'], serves: '1 person', prep_time: 12 },
      { name: 'Veggie Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Plant-based patty with fresh toppings', tags: ['Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Fish Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Crispy fish fillet with tartar sauce', tags: ['Seafood'], serves: '1 person', prep_time: 12 },
      { name: 'Monster Burger', category: 'Burgers', image: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=300&h=300&fit=crop', description: 'Triple patty with all toppings', tags: ['Premium', 'Value'], serves: '1 person', prep_time: 15 },
      
      // Pizza
      { name: 'Margherita Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=300&h=300&fit=crop', description: 'Classic tomato, mozzarella, and basil', tags: ['Vegetarian', 'Classic'], serves: '2-3 people', prep_time: 18 },
      { name: 'Pepperoni Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=300&h=300&fit=crop', description: 'Loaded with pepperoni slices', tags: ['Popular'], serves: '2-3 people', prep_time: 18 },
      { name: 'Cheese Lovers Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=300&h=300&fit=crop', description: 'Four cheese blend pizza', tags: ['Vegetarian', 'Popular'], serves: '2-3 people', prep_time: 18 },
      { name: 'Meat Feast Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=300&h=300&fit=crop', description: 'Pepperoni, sausage, bacon, and ham', tags: ['Popular'], serves: '2-3 people', prep_time: 20 },
      { name: 'Veggie Supreme Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=300&h=300&fit=crop', description: 'Bell peppers, mushrooms, olives, onions', tags: ['Vegetarian'], serves: '2-3 people', prep_time: 18 },
      { name: 'BBQ Chicken Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=300&h=300&fit=crop', description: 'BBQ sauce with chicken and onions', tags: ['Popular'], serves: '2-3 people', prep_time: 18 },
      { name: 'Hawaiian Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=300&h=300&fit=crop', description: 'Ham and pineapple pizza', tags: ['Classic'], serves: '2-3 people', prep_time: 18 },
      { name: 'Supreme Pizza', category: 'Pizza', image: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=300&h=300&fit=crop', description: 'Loaded with meats and vegetables', tags: ['Premium'], serves: '2-3 people', prep_time: 20 },
      
      // Fried Chicken
      { name: 'Fried Chicken Bucket (8pc)', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: '8-piece crispy fried chicken', tags: ['Popular', 'Family'], serves: '3-4 people', prep_time: 20 },
      { name: 'Fried Chicken (2pc)', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: '2-piece crispy fried chicken', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Fried Chicken (4pc)', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: '4-piece crispy fried chicken', tags: ['Popular'], serves: '2 people', prep_time: 18 },
      { name: 'Spicy Fried Chicken', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: 'Hot and spicy crispy chicken', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 18 },
      { name: 'Crispy Chicken Strips', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: 'Breaded chicken strips with dipping sauce', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Popcorn Chicken', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: 'Bite-sized crispy chicken', tags: ['Popular', 'Kids'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Tenders (3pc)', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: '3-piece chicken tenders', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Tenders (5pc)', category: 'Fried Chicken', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: '5-piece chicken tenders', tags: ['Value'], serves: '1-2 people', prep_time: 15 },
      
      // Fries & Loaded Fries
      { name: 'Regular Fries', category: 'Fries & Loaded Fries', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Crispy golden french fries', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Large Fries', category: 'Fries & Loaded Fries', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Extra large portion of fries', tags: ['Vegetarian', 'Value'], serves: '2 people', prep_time: 10 },
      { name: 'Curly Fries', category: 'Fries & Loaded Fries', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Seasoned curly fries', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Sweet Potato Fries', category: 'Fries & Loaded Fries', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Crispy sweet potato fries', tags: ['Vegetarian'], serves: '1 person', prep_time: 12 },
      { name: 'Loaded Cheese Fries', category: 'Fries & Loaded Fries', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Fries with cheese sauce and jalapeños', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 12 },
      { name: 'Chili Cheese Fries', category: 'Fries & Loaded Fries', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Fries with beef chili and cheese', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Bacon Cheese Fries', category: 'Fries & Loaded Fries', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Fries with bacon and cheese sauce', tags: ['Popular'], serves: '2 people', prep_time: 12 },
      { name: 'Loaded Nacho Fries', category: 'Fries & Loaded Fries', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Fries with nacho toppings', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      
      // Sandwiches & Wraps
      { name: 'Grilled Chicken Wrap', category: 'Sandwiches & Wraps', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Grilled chicken with veggies in tortilla', tags: ['Healthy', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Crispy Chicken Wrap', category: 'Sandwiches & Wraps', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Crispy chicken with mayo and lettuce', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Caesar Wrap', category: 'Sandwiches & Wraps', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Chicken caesar salad in wrap', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Beef Sub', category: 'Sandwiches & Wraps', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Sliced beef with cheese in sub roll', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Sub', category: 'Sandwiches & Wraps', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Chicken with cheese and veggies', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Club Sandwich', category: 'Sandwiches & Wraps', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Triple-decker with turkey and bacon', tags: ['Classic'], serves: '1 person', prep_time: 12 },
      { name: 'BLT Sandwich', category: 'Sandwiches & Wraps', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Bacon, lettuce, and tomato', tags: ['Classic'], serves: '1 person', prep_time: 10 },
      { name: 'Falafel Wrap', category: 'Sandwiches & Wraps', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Crispy falafel with tahini sauce', tags: ['Vegetarian'], serves: '1 person', prep_time: 12 },
      
      // Hot Dog
      { name: 'Classic Hot Dog', category: 'Hot Dog', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Hot dog with ketchup and mustard', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Chili Dog', category: 'Hot Dog', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Hot dog with beef chili', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Cheese Dog', category: 'Hot Dog', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Hot dog with melted cheese', tags: ['Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Chili Cheese Dog', category: 'Hot Dog', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Hot dog with chili and cheese', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Bacon Wrapped Hot Dog', category: 'Hot Dog', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Hot dog wrapped in crispy bacon', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Corn Dog', category: 'Hot Dog', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Hot dog in cornmeal batter', tags: ['Classic', 'Kids'], serves: '1 person', prep_time: 10 },
      { name: 'Loaded Hot Dog', category: 'Hot Dog', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Hot dog with all toppings', tags: ['Premium'], serves: '1 person', prep_time: 10 },
      { name: 'Footlong Hot Dog', category: 'Hot Dog', image: 'https://images.unsplash.com/photo-1612392062631-94fba71cfc33?w=300&h=300&fit=crop', description: 'Extra long hot dog', tags: ['Value'], serves: '1 person', prep_time: 8 },
      
      // Nuggets & Tenders
      { name: 'Chicken Nuggets (6pc)', category: 'Nuggets & Tenders', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: '6 piece crispy chicken nuggets', tags: ['Popular', 'Kids'], serves: '1 person', prep_time: 10 },
      { name: 'Chicken Nuggets (10pc)', category: 'Nuggets & Tenders', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: '10 piece crispy chicken nuggets', tags: ['Popular', 'Value'], serves: '2 people', prep_time: 10 },
      { name: 'Chicken Nuggets (20pc)', category: 'Nuggets & Tenders', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: '20 piece crispy chicken nuggets', tags: ['Family', 'Value'], serves: '4 people', prep_time: 12 },
      { name: 'Chicken Tenders (3pc)', category: 'Nuggets & Tenders', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: '3-piece breaded chicken tenders', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Tenders (5pc)', category: 'Nuggets & Tenders', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: '5-piece breaded chicken tenders', tags: ['Value'], serves: '1-2 people', prep_time: 15 },
      { name: 'Spicy Nuggets', category: 'Nuggets & Tenders', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: 'Spicy breaded chicken nuggets', tags: ['Spicy'], serves: '1 person', prep_time: 10 },
      { name: 'Popcorn Chicken', category: 'Nuggets & Tenders', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: 'Bite-sized crispy chicken pieces', tags: ['Popular', 'Kids'], serves: '1 person', prep_time: 12 },
      { name: 'Buffalo Tenders', category: 'Nuggets & Tenders', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: 'Chicken tenders tossed in buffalo sauce', tags: ['Spicy'], serves: '1 person', prep_time: 12 },
      
      // Wings
      { name: 'Hot Wings (6pc)', category: 'Wings', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: '6 piece spicy hot wings', tags: ['Spicy', 'Popular'], serves: '1-2 people', prep_time: 15 },
      { name: 'Hot Wings (12pc)', category: 'Wings', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: '12 piece spicy hot wings', tags: ['Spicy', 'Value'], serves: '2-3 people', prep_time: 18 },
      { name: 'BBQ Wings (6pc)', category: 'Wings', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: '6 piece BBQ glazed wings', tags: ['BBQ', 'Popular'], serves: '1-2 people', prep_time: 15 },
      { name: 'BBQ Wings (12pc)', category: 'Wings', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: '12 piece BBQ glazed wings', tags: ['BBQ', 'Value'], serves: '2-3 people', prep_time: 18 },
      { name: 'Honey Garlic Wings', category: 'Wings', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Sweet honey garlic wings', tags: ['Sweet', 'Popular'], serves: '1-2 people', prep_time: 15 },
      { name: 'Buffalo Wings', category: 'Wings', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Classic buffalo sauce wings', tags: ['Spicy', 'Popular'], serves: '1-2 people', prep_time: 15 },
      { name: 'Lemon Pepper Wings', category: 'Wings', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Tangy lemon pepper wings', tags: ['Popular'], serves: '1-2 people', prep_time: 15 },
      { name: 'Boneless Wings', category: 'Wings', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: 'Boneless chicken pieces with sauce', tags: ['Popular'], serves: '1-2 people', prep_time: 12 },
      
      // Tacos & Burritos
      { name: 'Beef Taco', category: 'Tacos & Burritos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Seasoned beef in crispy shell', tags: ['Popular'], serves: '1 taco', prep_time: 8 },
      { name: 'Chicken Taco', category: 'Tacos & Burritos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Grilled chicken taco', tags: ['Popular'], serves: '1 taco', prep_time: 8 },
      { name: 'Soft Taco', category: 'Tacos & Burritos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Soft shell taco with beef or chicken', tags: ['Popular'], serves: '1 taco', prep_time: 8 },
      { name: 'Crunchy Taco', category: 'Tacos & Burritos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Crispy taco with seasoned beef', tags: ['Popular'], serves: '1 taco', prep_time: 8 },
      { name: 'Chicken Burrito', category: 'Tacos & Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Chicken with rice and beans', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Beef Burrito', category: 'Tacos & Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Seasoned beef burrito', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Bean Burrito', category: 'Tacos & Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Beans and cheese burrito', tags: ['Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Supreme Burrito', category: 'Tacos & Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Loaded burrito with everything', tags: ['Premium'], serves: '1 person', prep_time: 15 },
      
      // Onion Rings
      { name: 'Onion Rings', category: 'Onion Rings', image: 'https://images.unsplash.com/photo-1639024471283-03518883512d?w=300&h=300&fit=crop', description: 'Beer-battered crispy onion rings', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Large Onion Rings', category: 'Onion Rings', image: 'https://images.unsplash.com/photo-1639024471283-03518883512d?w=300&h=300&fit=crop', description: 'Extra large portion of onion rings', tags: ['Vegetarian', 'Value'], serves: '2 people', prep_time: 12 },
      { name: 'Spicy Onion Rings', category: 'Onion Rings', image: 'https://images.unsplash.com/photo-1639024471283-03518883512d?w=300&h=300&fit=crop', description: 'Spicy seasoned onion rings', tags: ['Vegetarian', 'Spicy'], serves: '1 person', prep_time: 12 },
      { name: 'Onion Ring Tower', category: 'Onion Rings', image: 'https://images.unsplash.com/photo-1639024471283-03518883512d?w=300&h=300&fit=crop', description: 'Giant stack of onion rings', tags: ['Vegetarian', 'Sharing'], serves: '3-4 people', prep_time: 15 },
      
      // Shakes & Floats
      { name: 'Chocolate Shake', category: 'Shakes & Floats', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Creamy chocolate milkshake', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Vanilla Shake', category: 'Shakes & Floats', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Classic vanilla milkshake', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Strawberry Shake', category: 'Shakes & Floats', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Fresh strawberry milkshake', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Oreo Shake', category: 'Shakes & Floats', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Cookies and cream milkshake', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Mango Shake', category: 'Shakes & Floats', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Tropical mango milkshake', tags: ['Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Banana Shake', category: 'Shakes & Floats', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Creamy banana milkshake', tags: ['Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Root Beer Float', category: 'Shakes & Floats', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Root beer with vanilla ice cream', tags: ['Sweet', 'Classic'], serves: '1 person', prep_time: 5 },
      { name: 'Coke Float', category: 'Shakes & Floats', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Cola with vanilla ice cream', tags: ['Sweet'], serves: '1 person', prep_time: 5 },
      
      // Combo Meals
      { name: 'Burger Combo', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?w=300&h=300&fit=crop', description: 'Burger + fries + drink', tags: ['Value', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Burger Combo', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?w=300&h=300&fit=crop', description: 'Chicken burger + fries + drink', tags: ['Value', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Fried Chicken Combo', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: '2pc chicken + fries + drink', tags: ['Value', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Family Bucket', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: '8pc chicken + 2 large fries + coleslaw + drinks', tags: ['Family', 'Value'], serves: '4 people', prep_time: 20 },
      { name: 'Wings Combo', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop', description: '6pc wings + fries + drink', tags: ['Value'], serves: '1 person', prep_time: 15 },
      { name: 'Nuggets Combo', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=300&h=300&fit=crop', description: '10pc nuggets + fries + drink', tags: ['Value', 'Kids'], serves: '1-2 people', prep_time: 12 },
      { name: 'Wrap Combo', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Wrap + fries + drink', tags: ['Value'], serves: '1 person', prep_time: 12 },
      { name: 'Fish Combo', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Fish burger + fries + drink', tags: ['Value'], serves: '1 person', prep_time: 12 },
      { name: 'Double Trouble Combo', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?w=300&h=300&fit=crop', description: '2 burgers + large fries + 2 drinks', tags: ['Sharing', 'Value'], serves: '2 people', prep_time: 15 },
      { name: 'Party Pack', category: 'Combo Meals', image: 'https://images.unsplash.com/photo-1626645738196-c2a7c87a8f58?w=300&h=300&fit=crop', description: '12pc chicken + 3 large fries + coleslaw + 4 drinks', tags: ['Family', 'Value'], serves: '5-6 people', prep_time: 25 },
    ]
  },
  mexican: {
    name: 'Mexican',
    flag: '🇲🇽',
    items: [
      // Tacos
      { name: 'Carne Asada Tacos', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Grilled steak tacos with onions and cilantro', tags: ['Popular'], serves: '2-3 tacos', prep_time: 15 },
      { name: 'Al Pastor Tacos', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Marinated pork with pineapple', tags: ['Popular', 'Classic'], serves: '2-3 tacos', prep_time: 15 },
      { name: 'Carnitas Tacos', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Slow-cooked pulled pork tacos', tags: ['Popular'], serves: '2-3 tacos', prep_time: 15 },
      { name: 'Chicken Tacos', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Seasoned chicken tacos', tags: ['Popular'], serves: '2-3 tacos', prep_time: 12 },
      { name: 'Fish Tacos', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Battered fish with cabbage slaw', tags: ['Seafood', 'Popular'], serves: '2-3 tacos', prep_time: 15 },
      { name: 'Shrimp Tacos', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Grilled shrimp with chipotle mayo', tags: ['Seafood'], serves: '2-3 tacos', prep_time: 15 },
      { name: 'Birria Tacos', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Crispy tacos with consomé for dipping', tags: ['Trending', 'Popular'], serves: '3 tacos', prep_time: 18 },
      { name: 'Veggie Tacos', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Grilled vegetables with guacamole', tags: ['Vegetarian'], serves: '2-3 tacos', prep_time: 12 },
      { name: 'Barbacoa Tacos', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Slow-cooked beef cheek tacos', tags: ['Traditional'], serves: '2-3 tacos', prep_time: 15 },
      { name: 'Taco Platter', category: 'Tacos', image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=300&h=300&fit=crop', description: 'Assorted tacos with rice and beans', tags: ['Sharing'], serves: '2 people', prep_time: 20 },

      // Burritos
      { name: 'Carne Asada Burrito', category: 'Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Grilled steak burrito with rice and beans', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Chicken Burrito', category: 'Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Seasoned chicken with all the fixings', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Carnitas Burrito', category: 'Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Slow-cooked pork burrito', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'California Burrito', category: 'Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Carne asada with fries inside', tags: ['Regional'], serves: '1 person', prep_time: 15 },
      { name: 'Bean & Cheese Burrito', category: 'Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Classic vegetarian burrito', tags: ['Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Wet Burrito', category: 'Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Burrito smothered in sauce and cheese', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Breakfast Burrito', category: 'Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Eggs, chorizo, potatoes, and cheese', tags: ['Breakfast'], serves: '1 person', prep_time: 15 },
      { name: 'Monster Burrito', category: 'Burritos', image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=300&h=300&fit=crop', description: 'Extra large burrito with everything', tags: ['Premium'], serves: '1-2 people', prep_time: 18 },

      // Quesadillas
      { name: 'Cheese Quesadilla', category: 'Quesadillas', image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=300&h=300&fit=crop', description: 'Melted cheese in a crispy tortilla', tags: ['Classic', 'Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Chicken Quesadilla', category: 'Quesadillas', image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=300&h=300&fit=crop', description: 'Grilled chicken with cheese', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Steak Quesadilla', category: 'Quesadillas', image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=300&h=300&fit=crop', description: 'Carne asada with melted cheese', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Shrimp Quesadilla', category: 'Quesadillas', image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=300&h=300&fit=crop', description: 'Seasoned shrimp with cheese', tags: ['Seafood'], serves: '1 person', prep_time: 12 },
      { name: 'Mushroom Quesadilla', category: 'Quesadillas', image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=300&h=300&fit=crop', description: 'Sautéed mushrooms with cheese', tags: ['Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Fajita Quesadilla', category: 'Quesadillas', image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=300&h=300&fit=crop', description: 'Fajita veggies and meat with cheese', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Chorizo Quesadilla', category: 'Quesadillas', image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=300&h=300&fit=crop', description: 'Spicy Mexican chorizo with cheese', tags: ['Spicy'], serves: '1 person', prep_time: 12 },
      { name: 'Supreme Quesadilla', category: 'Quesadillas', image: 'https://images.unsplash.com/photo-1618040996337-56904b7850b9?w=300&h=300&fit=crop', description: 'Loaded with meat, beans, and veggies', tags: ['Premium'], serves: '1 person', prep_time: 15 },

      // Nachos
      { name: 'Classic Nachos', category: 'Nachos', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=300&h=300&fit=crop', description: 'Chips with cheese, jalapeños, and salsa', tags: ['Classic', 'Popular'], serves: '2 people', prep_time: 12 },
      { name: 'Loaded Nachos', category: 'Nachos', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=300&h=300&fit=crop', description: 'Nachos with meat, beans, and all toppings', tags: ['Popular'], serves: '2-3 people', prep_time: 15 },
      { name: 'Chicken Nachos', category: 'Nachos', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=300&h=300&fit=crop', description: 'Nachos topped with seasoned chicken', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Beef Nachos', category: 'Nachos', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=300&h=300&fit=crop', description: 'Nachos with seasoned ground beef', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Fajita Nachos', category: 'Nachos', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=300&h=300&fit=crop', description: 'Nachos with fajita meat and peppers', tags: ['Premium'], serves: '2 people', prep_time: 18 },
      { name: 'BBQ Nachos', category: 'Nachos', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=300&h=300&fit=crop', description: 'Nachos with BBQ pulled pork', tags: ['Fusion'], serves: '2 people', prep_time: 15 },
      { name: 'Veggie Nachos', category: 'Nachos', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=300&h=300&fit=crop', description: 'Nachos with beans and veggies', tags: ['Vegetarian'], serves: '2 people', prep_time: 12 },
      { name: 'Supreme Nachos', category: 'Nachos', image: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=300&h=300&fit=crop', description: 'Ultimate loaded nachos platter', tags: ['Sharing', 'Premium'], serves: '3-4 people', prep_time: 18 },

      // Enchiladas
      { name: 'Chicken Enchiladas', category: 'Enchiladas', image: 'https://images.unsplash.com/photo-1534352956036-cd81e27fed39?w=300&h=300&fit=crop', description: 'Chicken enchiladas with red sauce', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Beef Enchiladas', category: 'Enchiladas', image: 'https://images.unsplash.com/photo-1534352956036-cd81e27fed39?w=300&h=300&fit=crop', description: 'Ground beef enchiladas', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Cheese Enchiladas', category: 'Enchiladas', image: 'https://images.unsplash.com/photo-1534352956036-cd81e27fed39?w=300&h=300&fit=crop', description: 'Classic cheese enchiladas', tags: ['Vegetarian'], serves: '1 person', prep_time: 18 },
      { name: 'Enchiladas Verdes', category: 'Enchiladas', image: 'https://images.unsplash.com/photo-1534352956036-cd81e27fed39?w=300&h=300&fit=crop', description: 'Enchiladas with green tomatillo sauce', tags: ['Traditional'], serves: '1 person', prep_time: 20 },
      { name: 'Enchiladas Suizas', category: 'Enchiladas', image: 'https://images.unsplash.com/photo-1534352956036-cd81e27fed39?w=300&h=300&fit=crop', description: 'Creamy green sauce enchiladas', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Mole Enchiladas', category: 'Enchiladas', image: 'https://images.unsplash.com/photo-1534352956036-cd81e27fed39?w=300&h=300&fit=crop', description: 'Enchiladas with rich mole sauce', tags: ['Traditional', 'Premium'], serves: '1 person', prep_time: 25 },
      { name: 'Shrimp Enchiladas', category: 'Enchiladas', image: 'https://images.unsplash.com/photo-1534352956036-cd81e27fed39?w=300&h=300&fit=crop', description: 'Seafood enchiladas with chipotle', tags: ['Seafood'], serves: '1 person', prep_time: 22 },
      { name: 'Enchilada Platter', category: 'Enchiladas', image: 'https://images.unsplash.com/photo-1534352956036-cd81e27fed39?w=300&h=300&fit=crop', description: 'Three enchiladas with rice and beans', tags: ['Popular'], serves: '1 person', prep_time: 22 },

      // Mexican Desserts
      { name: 'Churros', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Fried dough with cinnamon sugar', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Churros with Chocolate', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Churros with chocolate dipping sauce', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Tres Leches Cake', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Sponge cake soaked in three milks', tags: ['Sweet', 'Classic'], serves: '1 slice', prep_time: 45 },
      { name: 'Flan', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Creamy caramel custard', tags: ['Sweet', 'Classic'], serves: '1 person', prep_time: 40 },
      { name: 'Sopapillas', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Fried pastry with honey', tags: ['Sweet'], serves: '1 person', prep_time: 15 },
      { name: 'Fried Ice Cream', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Crispy coated ice cream', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Mexican Hot Chocolate', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Spiced hot chocolate', tags: ['Beverage', 'Sweet'], serves: '1 person', prep_time: 8 },
      { name: 'Arroz con Leche', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Mexican rice pudding', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 30 },
      { name: 'Paletas', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Mexican fruit popsicles', tags: ['Sweet', 'Refreshing'], serves: '1 person', prep_time: 5 },
      { name: 'Bunuelos', category: 'Mexican Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Crispy fried tortilla with sugar', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 15 },
    ]
  },
  canadian: {
    name: 'Canadian',
    flag: '🇨🇦',
    items: [
      // Poutine
      { name: 'Classic Poutine', category: 'Poutine', image: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?w=300&h=300&fit=crop', description: 'Fries with cheese curds and gravy', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Pulled Pork Poutine', category: 'Poutine', image: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?w=300&h=300&fit=crop', description: 'Poutine topped with BBQ pulled pork', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Smoked Meat Poutine', category: 'Poutine', image: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?w=300&h=300&fit=crop', description: 'Montreal smoked meat on classic poutine', tags: ['Premium'], serves: '1 person', prep_time: 18 },
      { name: 'Bacon Poutine', category: 'Poutine', image: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?w=300&h=300&fit=crop', description: 'Crispy bacon bits on poutine', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Veggie Poutine', category: 'Poutine', image: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?w=300&h=300&fit=crop', description: 'Poutine with mushroom gravy', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Buffalo Chicken Poutine', category: 'Poutine', image: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?w=300&h=300&fit=crop', description: 'Spicy buffalo chicken on poutine', tags: ['Spicy'], serves: '1 person', prep_time: 18 },
      { name: 'Lobster Poutine', category: 'Poutine', image: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?w=300&h=300&fit=crop', description: 'Luxurious lobster meat poutine', tags: ['Premium', 'Seafood'], serves: '1 person', prep_time: 20 },
      { name: 'Breakfast Poutine', category: 'Poutine', image: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?w=300&h=300&fit=crop', description: 'Poutine with fried egg and bacon', tags: ['Breakfast'], serves: '1 person', prep_time: 18 },

      // Montreal Smoked Meat
      { name: 'Smoked Meat Sandwich', category: 'Montreal Smoked Meat', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Classic Montreal smoked meat on rye', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Smoked Meat Platter', category: 'Montreal Smoked Meat', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Smoked meat with fries and coleslaw', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Smoked Meat Bagel', category: 'Montreal Smoked Meat', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Montreal bagel with smoked meat', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Smoked Meat Eggs Benedict', category: 'Montreal Smoked Meat', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Eggs benedict with smoked meat', tags: ['Breakfast'], serves: '1 person', prep_time: 18 },
      { name: 'Montreal Bagel', category: 'Montreal Smoked Meat', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Authentic Montreal-style bagel', tags: ['Classic'], serves: '1 person', prep_time: 5 },
      { name: 'Smoked Meat Reuben', category: 'Montreal Smoked Meat', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Smoked meat with sauerkraut and Swiss', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Smoked Meat Hash', category: 'Montreal Smoked Meat', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Diced smoked meat with potatoes', tags: ['Breakfast'], serves: '1 person', prep_time: 20 },
      { name: 'Double Smoked Meat', category: 'Montreal Smoked Meat', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Extra loaded smoked meat sandwich', tags: ['Premium'], serves: '1 person', prep_time: 12 },

      // Canadian Burgers
      { name: 'Canadian Bacon Burger', category: 'Canadian Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Beef burger with peameal bacon', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Maple Bacon Burger', category: 'Canadian Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Burger with maple glazed bacon', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Poutine Burger', category: 'Canadian Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Burger topped with poutine fixings', tags: ['Premium'], serves: '1 person', prep_time: 20 },
      { name: 'Elk Burger', category: 'Canadian Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Wild elk meat burger', tags: ['Premium'], serves: '1 person', prep_time: 18 },
      { name: 'Bison Burger', category: 'Canadian Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Lean bison patty burger', tags: ['Premium', 'Healthy'], serves: '1 person', prep_time: 18 },
      { name: 'Salmon Burger', category: 'Canadian Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Pacific salmon patty burger', tags: ['Seafood', 'Healthy'], serves: '1 person', prep_time: 18 },
      { name: 'Peameal Bacon Sandwich', category: 'Canadian Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Classic peameal bacon on a bun', tags: ['Classic'], serves: '1 person', prep_time: 12 },
      { name: 'Alberta Beef Burger', category: 'Canadian Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&h=300&fit=crop', description: 'Premium Alberta beef burger', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 18 },

      // Maple Specialties
      { name: 'Maple Glazed Salmon', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Atlantic salmon with maple glaze', tags: ['Seafood', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Maple Bacon Pancakes', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=300&h=300&fit=crop', description: 'Fluffy pancakes with maple syrup and bacon', tags: ['Breakfast', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Maple Butter Tarts', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Traditional butter tarts with maple', tags: ['Sweet', 'Classic'], serves: '2 tarts', prep_time: 35 },
      { name: 'Maple Glazed Ham', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Slow-roasted ham with maple glaze', tags: ['Premium'], serves: '2-3 people', prep_time: 60 },
      { name: 'Maple Walnut Ice Cream', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Creamy maple ice cream with walnuts', tags: ['Sweet'], serves: '1 person', prep_time: 10 },
      { name: 'Maple Glazed Donuts', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Fresh donuts with maple glaze', tags: ['Sweet', 'Popular'], serves: '2 donuts', prep_time: 20 },
      { name: 'Maple Baked Beans', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Sweet maple baked beans', tags: ['Side', 'Vegetarian'], serves: '2 people', prep_time: 45 },
      { name: 'Maple Syrup Pie', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Traditional Quebec maple pie', tags: ['Sweet', 'Classic'], serves: '1 slice', prep_time: 45 },
      { name: 'Nanaimo Bars', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Classic Canadian layered dessert bars', tags: ['Sweet', 'Classic'], serves: '2 bars', prep_time: 30 },
      { name: 'BeaverTails', category: 'Maple Specialties', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Fried dough pastry with toppings', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 15 },
    ]
  },
  british: {
    name: 'British',
    flag: '🇬🇧',
    items: [
      // Fish & Chips
      { name: 'Classic Fish & Chips', category: 'Fish & Chips', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Beer-battered cod with chips and mushy peas', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Haddock & Chips', category: 'Fish & Chips', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Crispy haddock with thick-cut chips', tags: ['Classic'], serves: '1 person', prep_time: 20 },
      { name: 'Plaice & Chips', category: 'Fish & Chips', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Delicate plaice in light batter', tags: ['Classic'], serves: '1 person', prep_time: 20 },
      { name: 'Scampi & Chips', category: 'Fish & Chips', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Breaded scampi with tartar sauce', tags: ['Seafood'], serves: '1 person', prep_time: 18 },
      { name: 'Fish Cake', category: 'Fish & Chips', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Homemade fish cake with chips', tags: ['Classic'], serves: '1 person', prep_time: 18 },
      { name: 'Battered Sausage & Chips', category: 'Fish & Chips', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Battered sausage with chips', tags: ['Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Chip Butty', category: 'Fish & Chips', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Chips in buttered bread', tags: ['Classic', 'Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Mushy Peas', category: 'Fish & Chips', image: 'https://images.unsplash.com/photo-1579208030886-b937da0925dc?w=300&h=300&fit=crop', description: 'Traditional mushy peas side', tags: ['Side', 'Vegetarian'], serves: '1 person', prep_time: 10 },

      // Pies & Pastries
      { name: 'Steak & Kidney Pie', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Classic British steak and kidney pie', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 45 },
      { name: 'Chicken & Mushroom Pie', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Creamy chicken and mushroom filling', tags: ['Popular'], serves: '1 person', prep_time: 40 },
      { name: 'Shepherd\'s Pie', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Lamb mince with mashed potato topping', tags: ['Classic', 'Comfort'], serves: '1 person', prep_time: 45 },
      { name: 'Cottage Pie', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Beef mince with mashed potato topping', tags: ['Classic', 'Comfort'], serves: '1 person', prep_time: 45 },
      { name: 'Pork Pie', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Traditional cold pork pie', tags: ['Classic'], serves: '1 person', prep_time: 60 },
      { name: 'Cornish Pasty', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Beef and vegetable filled pasty', tags: ['Regional', 'Popular'], serves: '1 person', prep_time: 40 },
      { name: 'Sausage Roll', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Flaky pastry with sausage filling', tags: ['Popular', 'Snack'], serves: '1 person', prep_time: 25 },
      { name: 'Scotch Egg', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Egg wrapped in sausage meat and breadcrumbs', tags: ['Classic'], serves: '1 person', prep_time: 30 },
      { name: 'Beef Wellington', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Beef fillet wrapped in mushroom and pastry', tags: ['Premium'], serves: '1 person', prep_time: 60 },
      { name: 'Game Pie', category: 'Pies & Pastries', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Mixed game meat pie', tags: ['Premium', 'Traditional'], serves: '1 person', prep_time: 50 },

      // Roasts
      { name: 'Sunday Roast Beef', category: 'Roasts', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Roast beef with Yorkshire pudding and gravy', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 60 },
      { name: 'Roast Chicken', category: 'Roasts', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Roast chicken with stuffing and gravy', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 55 },
      { name: 'Roast Lamb', category: 'Roasts', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Roast lamb with mint sauce', tags: ['Classic'], serves: '1 person', prep_time: 60 },
      { name: 'Roast Pork', category: 'Roasts', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Roast pork with crackling and apple sauce', tags: ['Classic'], serves: '1 person', prep_time: 60 },
      { name: 'Yorkshire Pudding', category: 'Roasts', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Traditional Yorkshire pudding', tags: ['Side', 'Classic'], serves: '1 person', prep_time: 25 },
      { name: 'Toad in the Hole', category: 'Roasts', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Sausages baked in Yorkshire pudding batter', tags: ['Classic', 'Comfort'], serves: '1 person', prep_time: 40 },
      { name: 'Bangers & Mash', category: 'Roasts', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Sausages with mashed potato and onion gravy', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 30 },
      { name: 'Bubble & Squeak', category: 'Roasts', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&h=300&fit=crop', description: 'Fried leftover vegetables and potato', tags: ['Classic', 'Vegetarian'], serves: '1 person', prep_time: 20 },

      // English Breakfast
      { name: 'Full English Breakfast', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Eggs, bacon, sausage, beans, mushrooms, toast', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Bacon & Eggs', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Crispy bacon with eggs any style', tags: ['Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Eggs Benedict', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Poached eggs with hollandaise on muffin', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Black Pudding', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Traditional blood sausage', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Kedgeree', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Smoked haddock with rice and eggs', tags: ['Traditional'], serves: '1 person', prep_time: 30 },
      { name: 'Kippers', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Smoked herring with butter', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Porridge', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Creamy oatmeal with honey', tags: ['Healthy', 'Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Crumpets', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Toasted crumpets with butter', tags: ['Classic', 'Vegetarian'], serves: '1 person', prep_time: 8 },
      { name: 'Beans on Toast', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Baked beans on buttered toast', tags: ['Classic', 'Vegetarian'], serves: '1 person', prep_time: 8 },
      { name: 'Fried Bread', category: 'English Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Bread fried in bacon fat', tags: ['Side'], serves: '1 person', prep_time: 5 },

      // Afternoon Tea
      { name: 'Afternoon Tea Set', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Selection of sandwiches, scones, and cakes', tags: ['Premium', 'Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Scones with Clotted Cream', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Fresh scones with cream and jam', tags: ['Classic', 'Popular'], serves: '2 scones', prep_time: 25 },
      { name: 'Cucumber Sandwiches', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Dainty cucumber finger sandwiches', tags: ['Classic', 'Vegetarian'], serves: '4 pieces', prep_time: 10 },
      { name: 'Smoked Salmon Sandwiches', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Smoked salmon with cream cheese', tags: ['Classic'], serves: '4 pieces', prep_time: 10 },
      { name: 'Victoria Sponge', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Classic sponge with jam and cream', tags: ['Classic', 'Sweet'], serves: '1 slice', prep_time: 40 },
      { name: 'Battenberg Cake', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Pink and yellow checkered cake', tags: ['Classic', 'Sweet'], serves: '1 slice', prep_time: 50 },
      { name: 'Lemon Drizzle Cake', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Moist lemon cake with icing', tags: ['Sweet', 'Popular'], serves: '1 slice', prep_time: 40 },
      { name: 'Eccles Cake', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Currant-filled flaky pastry', tags: ['Classic'], serves: '1 piece', prep_time: 30 },
      { name: 'Welsh Cakes', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Traditional griddle cakes', tags: ['Regional'], serves: '3 pieces', prep_time: 20 },
      { name: 'Sticky Toffee Pudding', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Date sponge with toffee sauce', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 35 },
      { name: 'Trifle', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Layered sponge, custard, and cream', tags: ['Classic', 'Sweet'], serves: '1 person', prep_time: 30 },
      { name: 'Earl Grey Tea', category: 'Afternoon Tea', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Classic Earl Grey tea pot', tags: ['Beverage'], serves: '2 cups', prep_time: 5 },
    ]
  },
  korean: {
    name: 'Korean',
    flag: '🇰🇷',
    items: [
      // Korean BBQ
      { name: 'Bulgogi', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Marinated beef slices grilled at table', tags: ['Popular', 'BBQ'], serves: '2 people', prep_time: 20 },
      { name: 'Galbi (Beef Short Ribs)', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Marinated beef short ribs', tags: ['Premium', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Samgyeopsal (Pork Belly)', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Thick sliced pork belly for grilling', tags: ['Popular', 'BBQ'], serves: '2 people', prep_time: 20 },
      { name: 'Dak Galbi', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Spicy stir-fried chicken with vegetables', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Chadolbaegi', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Thinly sliced beef brisket', tags: ['BBQ'], serves: '2 people', prep_time: 15 },
      { name: 'Moksal (Pork Neck)', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Tender pork neck meat for grilling', tags: ['BBQ'], serves: '2 people', prep_time: 20 },
      { name: 'Yangnyeom Galbi', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Sweet and spicy marinated ribs', tags: ['Spicy', 'Premium'], serves: '2 people', prep_time: 25 },
      { name: 'Korean BBQ Set', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Assorted meats with banchan', tags: ['Sharing', 'Value'], serves: '3-4 people', prep_time: 30 },
      
      // Bibimbap
      { name: 'Classic Bibimbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Mixed rice with vegetables and egg', tags: ['Popular', 'Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Dolsot Bibimbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Sizzling stone pot bibimbap', tags: ['Popular', 'Hot'], serves: '1 person', prep_time: 18 },
      { name: 'Bulgogi Bibimbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Bibimbap topped with marinated beef', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Chicken Bibimbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Bibimbap with grilled chicken', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Seafood Bibimbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Bibimbap with assorted seafood', tags: ['Seafood'], serves: '1 person', prep_time: 20 },
      { name: 'Vegetable Bibimbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Vegetarian bibimbap with tofu', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Hoedeopbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Raw fish bibimbap', tags: ['Seafood', 'Fresh'], serves: '1 person', prep_time: 15 },
      { name: 'Jeonju Bibimbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Traditional Jeonju style with beef tartare', tags: ['Premium', 'Traditional'], serves: '1 person', prep_time: 20 },
      
      // Korean Fried Chicken
      { name: 'Yangnyeom Chicken', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Sweet and spicy glazed fried chicken', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Crispy Fried Chicken', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Classic Korean crispy fried chicken', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Honey Butter Chicken', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Fried chicken with honey butter glaze', tags: ['Sweet', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Garlic Soy Chicken', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Fried chicken with garlic soy sauce', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Half & Half Chicken', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Half original, half spicy', tags: ['Popular', 'Value'], serves: '2-3 people', prep_time: 22 },
      { name: 'Boneless Chicken Bites', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Boneless fried chicken pieces', tags: ['Popular'], serves: '1-2 people', prep_time: 18 },
      { name: 'Cheese Buldak', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Fire chicken with melted cheese', tags: ['Spicy', 'Cheese'], serves: '2 people', prep_time: 22 },
      { name: 'Snow Onion Chicken', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Fried chicken topped with sweet onion', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      
      // Kimchi & Sides
      { name: 'Kimchi', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Traditional fermented cabbage', tags: ['Vegetarian', 'Traditional'], serves: '1 person', prep_time: 5 },
      { name: 'Kkakdugi', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Cubed radish kimchi', tags: ['Vegetarian'], serves: '1 person', prep_time: 5 },
      { name: 'Japchae', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Stir-fried glass noodles with vegetables', tags: ['Vegetarian', 'Popular'], serves: '1-2 people', prep_time: 15 },
      { name: 'Gyeran Jjim', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Steamed egg custard', tags: ['Vegetarian', 'Comfort'], serves: '1 person', prep_time: 12 },
      { name: 'Kongnamul', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Seasoned soybean sprouts', tags: ['Vegetarian'], serves: '1 person', prep_time: 8 },
      { name: 'Sigeumchi Namul', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Seasoned spinach side dish', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 8 },
      { name: 'Pajeon', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Savory scallion pancake', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Haemul Pajeon', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Seafood scallion pancake', tags: ['Seafood', 'Popular'], serves: '2 people', prep_time: 18 },
      { name: 'Tteokbokki', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Spicy rice cakes', tags: ['Spicy', 'Popular', 'Street Food'], serves: '1-2 people', prep_time: 15 },
      { name: 'Odeng', category: 'Kimchi & Sides', image: 'https://images.unsplash.com/photo-1583224944560-9ac9c6e80dc5?w=300&h=300&fit=crop', description: 'Fish cake skewers in broth', tags: ['Street Food'], serves: '1 person', prep_time: 10 },
      
      // Korean Stews
      { name: 'Kimchi Jjigae', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Spicy kimchi stew with pork', tags: ['Spicy', 'Popular', 'Comfort'], serves: '1 person', prep_time: 20 },
      { name: 'Doenjang Jjigae', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Fermented soybean paste stew', tags: ['Traditional', 'Comfort'], serves: '1 person', prep_time: 20 },
      { name: 'Sundubu Jjigae', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Soft tofu stew', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Budae Jjigae', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Army base stew with ramen', tags: ['Popular', 'Sharing'], serves: '2-3 people', prep_time: 25 },
      { name: 'Gamjatang', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Pork bone potato stew', tags: ['Hearty', 'Comfort'], serves: '2 people', prep_time: 30 },
      { name: 'Samgyetang', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Ginseng chicken soup', tags: ['Healthy', 'Traditional'], serves: '1 person', prep_time: 45 },
      { name: 'Yukgaejang', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Spicy shredded beef soup', tags: ['Spicy', 'Traditional'], serves: '1 person', prep_time: 25 },
      { name: 'Galbitang', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Beef short rib soup', tags: ['Premium', 'Comfort'], serves: '1 person', prep_time: 30 },
      
      // Kimbap & Rolls
      { name: 'Classic Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Seaweed rice rolls with vegetables', tags: ['Popular', 'Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Tuna Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Kimbap with seasoned tuna', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Bulgogi Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Kimbap with marinated beef', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Cheese Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Kimbap with melted cheese', tags: ['Popular', 'Kids'], serves: '1 person', prep_time: 15 },
      { name: 'Nude Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Inside-out kimbap roll', tags: ['Trendy'], serves: '1 person', prep_time: 18 },
      { name: 'Spicy Pork Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Kimbap with spicy pork', tags: ['Spicy'], serves: '1 person', prep_time: 18 },
      { name: 'Kimchi Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Kimbap filled with kimchi', tags: ['Spicy'], serves: '1 person', prep_time: 15 },
      { name: 'Triangle Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Convenient triangle shaped kimbap', tags: ['Quick', 'Snack'], serves: '1 person', prep_time: 8 },
      // Korean BBQ
      { name: 'Bulgogi', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Marinated sliced beef grilled to perfection', tags: ['Popular', 'BBQ'], serves: '2 people', prep_time: 20 },
      { name: 'Galbi', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Grilled marinated beef short ribs', tags: ['Premium', 'BBQ'], serves: '2 people', prep_time: 25 },
      { name: 'Samgyeopsal', category: 'Korean BBQ', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Grilled pork belly slices with sides', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      // Bibimbap
      { name: 'Beef Bibimbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Mixed rice bowl with beef, vegetables, and gochujang', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Dolsot Bibimbap', category: 'Bibimbap', image: 'https://images.unsplash.com/photo-1553163147-622ab57be1c7?w=300&h=300&fit=crop', description: 'Sizzling stone pot bibimbap with crispy rice', tags: ['Popular', 'Hot'], serves: '1 person', prep_time: 25 },
      // Korean Fried Chicken
      { name: 'Yangnyeom Chicken', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Sweet and spicy Korean fried chicken', tags: ['Popular', 'Spicy'], serves: '2 people', prep_time: 25 },
      { name: 'Honey Garlic Chicken', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Crispy chicken with honey garlic glaze', tags: ['Sweet'], serves: '2 people', prep_time: 25 },
      { name: 'Soy Garlic Chicken', category: 'Korean Fried Chicken', image: 'https://images.unsplash.com/photo-1575932444877-5106bee2a599?w=300&h=300&fit=crop', description: 'Crispy chicken with savory soy garlic sauce', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      // Korean Stews
      { name: 'Kimchi Jjigae', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Spicy kimchi stew with pork and tofu', tags: ['Spicy', 'Traditional'], serves: '1-2 people', prep_time: 25 },
      { name: 'Sundubu Jjigae', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Soft tofu stew with seafood', tags: ['Spicy', 'Seafood'], serves: '1 person', prep_time: 20 },
      { name: 'Budae Jjigae', category: 'Korean Stews', image: 'https://images.unsplash.com/photo-1498654896293-37aacf113fd9?w=300&h=300&fit=crop', description: 'Army stew with ham, sausage, and ramen', tags: ['Popular'], serves: '2-3 people', prep_time: 25 },
      // Kimbap & Rolls
      { name: 'Classic Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Korean rice rolls with vegetables and meat', tags: ['Popular'], serves: '1-2 people', prep_time: 15 },
      { name: 'Tuna Kimbap', category: 'Kimbap & Rolls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Rice rolls with tuna filling', tags: ['Seafood'], serves: '1-2 people', prep_time: 15 },
    ]
  },
  vietnamese: {
    name: 'Vietnamese',
    flag: '🇻🇳',
    items: [
      // Pho & Noodle Soups
      { name: 'Pho Bo (Beef Pho)', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Classic beef noodle soup with herbs', tags: ['Popular', 'Traditional'], serves: '1 person', prep_time: 20 },
      { name: 'Pho Ga (Chicken Pho)', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Chicken noodle soup with fresh herbs', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Pho Tai (Rare Beef Pho)', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Pho with rare sliced beef', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Pho Dac Biet (Special Pho)', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Pho with all beef cuts', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 22 },
      { name: 'Bun Bo Hue', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Spicy beef noodle soup from Hue', tags: ['Spicy', 'Traditional'], serves: '1 person', prep_time: 25 },
      { name: 'Hu Tieu', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Clear pork noodle soup', tags: ['Traditional'], serves: '1 person', prep_time: 20 },
      { name: 'Mi Quang', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Turmeric noodles with pork and shrimp', tags: ['Traditional'], serves: '1 person', prep_time: 22 },
      { name: 'Pho Chay (Vegetarian Pho)', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Vegetable pho with tofu', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 18 },
      
      // Banh Mi
      { name: 'Banh Mi Thit Nuong', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Grilled pork banh mi sandwich', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Banh Mi Ga (Chicken)', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Grilled chicken banh mi', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Banh Mi Dac Biet', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Special combo banh mi with cold cuts', tags: ['Popular', 'Traditional'], serves: '1 person', prep_time: 10 },
      { name: 'Banh Mi Cha Lua', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Vietnamese ham banh mi', tags: ['Traditional'], serves: '1 person', prep_time: 10 },
      { name: 'Banh Mi Xiu Mai', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Meatball banh mi in tomato sauce', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Banh Mi Bo Kho', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Beef stew banh mi', tags: ['Hearty'], serves: '1 person', prep_time: 15 },
      { name: 'Banh Mi Chay', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Vegetarian banh mi with tofu', tags: ['Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Banh Mi Op La', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Banh mi with sunny-side eggs', tags: ['Breakfast'], serves: '1 person', prep_time: 12 },
      
      // Spring Rolls
      { name: 'Goi Cuon (Fresh Spring Rolls)', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1562059390-a761a084768e?w=300&h=300&fit=crop', description: 'Fresh rice paper rolls with shrimp', tags: ['Popular', 'Healthy'], serves: '2 rolls', prep_time: 10 },
      { name: 'Cha Gio (Fried Spring Rolls)', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1562059390-a761a084768e?w=300&h=300&fit=crop', description: 'Crispy fried spring rolls', tags: ['Popular'], serves: '4 rolls', prep_time: 15 },
      { name: 'Bo Bia', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1562059390-a761a084768e?w=300&h=300&fit=crop', description: 'Jicama and egg rolls', tags: ['Traditional'], serves: '2 rolls', prep_time: 10 },
      { name: 'Goi Cuon Thit Nuong', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1562059390-a761a084768e?w=300&h=300&fit=crop', description: 'Fresh rolls with grilled pork', tags: ['Popular'], serves: '2 rolls', prep_time: 12 },
      { name: 'Goi Cuon Chay', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1562059390-a761a084768e?w=300&h=300&fit=crop', description: 'Vegetarian fresh spring rolls', tags: ['Vegetarian', 'Healthy'], serves: '2 rolls', prep_time: 10 },
      { name: 'Nem Nuong Cuon', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1562059390-a761a084768e?w=300&h=300&fit=crop', description: 'Grilled pork sausage rolls', tags: ['Popular'], serves: '2 rolls', prep_time: 12 },
      { name: 'Banh Trang Tron', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1562059390-a761a084768e?w=300&h=300&fit=crop', description: 'Rice paper salad', tags: ['Street Food'], serves: '1 person', prep_time: 10 },
      { name: 'Bi Cuon', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1562059390-a761a084768e?w=300&h=300&fit=crop', description: 'Shredded pork skin rolls', tags: ['Traditional'], serves: '2 rolls', prep_time: 10 },
      
      // Rice Dishes
      { name: 'Com Tam (Broken Rice)', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8e6?w=300&h=300&fit=crop', description: 'Broken rice with grilled pork chop', tags: ['Popular', 'Traditional'], serves: '1 person', prep_time: 18 },
      { name: 'Com Tam Suon Bi Cha', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8e6?w=300&h=300&fit=crop', description: 'Broken rice with pork, skin, and egg', tags: ['Popular', 'Premium'], serves: '1 person', prep_time: 20 },
      { name: 'Com Ga (Chicken Rice)', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8e6?w=300&h=300&fit=crop', description: 'Vietnamese chicken rice', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Com Chien (Fried Rice)', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8e6?w=300&h=300&fit=crop', description: 'Vietnamese style fried rice', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Com Bo Luc Lac', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8e6?w=300&h=300&fit=crop', description: 'Shaking beef with rice', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Com Ga Xoi Mo', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8e6?w=300&h=300&fit=crop', description: 'Crispy fried chicken with rice', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Com Thit Kho', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8e6?w=300&h=300&fit=crop', description: 'Caramelized pork with rice', tags: ['Comfort', 'Traditional'], serves: '1 person', prep_time: 25 },
      { name: 'Com Chay (Vegetarian Rice)', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8e6?w=300&h=300&fit=crop', description: 'Vegetarian rice plate', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      
      // Bun & Vermicelli
      { name: 'Bun Cha', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?w=300&h=300&fit=crop', description: 'Grilled pork with vermicelli', tags: ['Popular', 'Traditional'], serves: '1 person', prep_time: 18 },
      { name: 'Bun Thit Nuong', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?w=300&h=300&fit=crop', description: 'Vermicelli with grilled pork', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Bun Bo Nam Bo', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?w=300&h=300&fit=crop', description: 'Beef vermicelli salad', tags: ['Popular', 'Fresh'], serves: '1 person', prep_time: 18 },
      { name: 'Bun Rieu', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?w=300&h=300&fit=crop', description: 'Crab tomato noodle soup', tags: ['Traditional'], serves: '1 person', prep_time: 22 },
      { name: 'Bun Mam', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?w=300&h=300&fit=crop', description: 'Fermented fish noodle soup', tags: ['Traditional'], serves: '1 person', prep_time: 25 },
      { name: 'Bun Cha Gio', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?w=300&h=300&fit=crop', description: 'Vermicelli with fried spring rolls', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Bun Dau Mam Tom', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?w=300&h=300&fit=crop', description: 'Vermicelli with tofu and shrimp paste', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Bun Ga Nuong', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?w=300&h=300&fit=crop', description: 'Grilled chicken vermicelli', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      
      // Vietnamese Coffee
      { name: 'Ca Phe Sua Da', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Iced coffee with condensed milk', tags: ['Popular', 'Classic'], serves: '1 person', prep_time: 5 },
      { name: 'Ca Phe Den Da', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Iced black coffee', tags: ['Classic'], serves: '1 person', prep_time: 5 },
      { name: 'Ca Phe Sua Nong', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Hot coffee with condensed milk', tags: ['Classic'], serves: '1 person', prep_time: 5 },
      { name: 'Ca Phe Trung (Egg Coffee)', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Coffee with whipped egg cream', tags: ['Popular', 'Unique'], serves: '1 person', prep_time: 8 },
      { name: 'Bac Xiu', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Milk coffee (more milk than coffee)', tags: ['Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Ca Phe Dua (Coconut Coffee)', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Coffee with coconut cream', tags: ['Trendy', 'Sweet'], serves: '1 person', prep_time: 6 },
      { name: 'Sinh To Ca Phe', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Coffee smoothie', tags: ['Sweet', 'Cold'], serves: '1 person', prep_time: 8 },
      { name: 'Ca Phe Muoi (Salt Coffee)', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Coffee with salted cream', tags: ['Unique', 'Trendy'], serves: '1 person', prep_time: 6 },
      // Pho & Noodle Soups
      { name: 'Pho Bo', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Beef noodle soup with herbs and bean sprouts', tags: ['Traditional', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Pho Ga', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Chicken noodle soup with fresh herbs', tags: ['Traditional'], serves: '1 person', prep_time: 25 },
      { name: 'Bun Bo Hue', category: 'Pho & Noodle Soups', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Spicy beef noodle soup from Hue', tags: ['Spicy', 'Regional'], serves: '1 person', prep_time: 30 },
      // Banh Mi
      { name: 'Banh Mi Thit', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Classic Vietnamese sandwich with pork and pâté', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Banh Mi Ga', category: 'Banh Mi', image: 'https://images.unsplash.com/photo-1600688640154-9619e002df30?w=300&h=300&fit=crop', description: 'Vietnamese sandwich with grilled chicken', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      // Spring Rolls
      { name: 'Goi Cuon', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Fresh spring rolls with shrimp and herbs', tags: ['Fresh', 'Healthy'], serves: '2 people', prep_time: 15 },
      { name: 'Cha Gio', category: 'Spring Rolls', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy fried spring rolls', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      // Rice Dishes
      { name: 'Com Tam', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Broken rice with grilled pork chop and egg', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      // Bun & Vermicelli
      { name: 'Bun Cha', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1511690656952-34342bb7c2f2?w=300&h=300&fit=crop', description: 'Grilled pork with vermicelli and herbs', tags: ['Popular', 'Hanoi'], serves: '1 person', prep_time: 25 },
      { name: 'Bun Thit Nuong', category: 'Bun & Vermicelli', image: 'https://images.unsplash.com/photo-1511690656952-34342bb7c2f2?w=300&h=300&fit=crop', description: 'Vermicelli with grilled pork and spring rolls', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      // Vietnamese Coffee
      { name: 'Ca Phe Sua Da', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Iced Vietnamese coffee with condensed milk', tags: ['Drink', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Ca Phe Trung', category: 'Vietnamese Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Egg coffee - a Hanoi specialty', tags: ['Drink', 'Unique'], serves: '1 person', prep_time: 8 },
    ]
  },
  thai: {
    name: 'Thai',
    flag: '🇹🇭',
    items: [
      // Pad Thai
      { name: 'Classic Pad Thai', category: 'Pad Thai', image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?w=300&h=300&fit=crop', description: 'Stir-fried rice noodles with shrimp and peanuts', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Chicken Pad Thai', category: 'Pad Thai', image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?w=300&h=300&fit=crop', description: 'Pad Thai with tender chicken', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Shrimp Pad Thai', category: 'Pad Thai', image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?w=300&h=300&fit=crop', description: 'Pad Thai with jumbo shrimp', tags: ['Seafood', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Vegetable Pad Thai', category: 'Pad Thai', image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?w=300&h=300&fit=crop', description: 'Pad Thai with tofu and vegetables', tags: ['Vegetarian'], serves: '1 person', prep_time: 18 },
      { name: 'Pad Thai Combo', category: 'Pad Thai', image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?w=300&h=300&fit=crop', description: 'Pad Thai with chicken and shrimp', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Pad See Ew', category: 'Pad Thai', image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?w=300&h=300&fit=crop', description: 'Wide rice noodles with soy sauce', tags: ['Classic'], serves: '1 person', prep_time: 18 },
      { name: 'Drunken Noodles', category: 'Pad Thai', image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?w=300&h=300&fit=crop', description: 'Spicy wide noodles with basil', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Pad Woon Sen', category: 'Pad Thai', image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?w=300&h=300&fit=crop', description: 'Stir-fried glass noodles', tags: ['Classic'], serves: '1 person', prep_time: 18 },
      
      // Thai Curries
      { name: 'Green Curry', category: 'Thai Curries', image: 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=300&h=300&fit=crop', description: 'Creamy green curry with vegetables', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Red Curry', category: 'Thai Curries', image: 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=300&h=300&fit=crop', description: 'Spicy red curry with coconut milk', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Yellow Curry', category: 'Thai Curries', image: 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=300&h=300&fit=crop', description: 'Mild yellow curry with potatoes', tags: ['Mild'], serves: '1 person', prep_time: 25 },
      { name: 'Massaman Curry', category: 'Thai Curries', image: 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=300&h=300&fit=crop', description: 'Rich curry with potatoes and peanuts', tags: ['Mild', 'Popular'], serves: '1 person', prep_time: 30 },
      { name: 'Panang Curry', category: 'Thai Curries', image: 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=300&h=300&fit=crop', description: 'Thick creamy curry with peanuts', tags: ['Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Jungle Curry', category: 'Thai Curries', image: 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=300&h=300&fit=crop', description: 'Spicy curry without coconut milk', tags: ['Very Spicy'], serves: '1 person', prep_time: 25 },
      { name: 'Pineapple Curry', category: 'Thai Curries', image: 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=300&h=300&fit=crop', description: 'Red curry with pineapple chunks', tags: ['Sweet & Spicy'], serves: '1 person', prep_time: 25 },
      { name: 'Duck Curry', category: 'Thai Curries', image: 'https://images.unsplash.com/photo-1455619452474-d2be8b1e70cd?w=300&h=300&fit=crop', description: 'Red curry with roasted duck', tags: ['Premium'], serves: '1 person', prep_time: 30 },
      
      // Tom Yum
      { name: 'Tom Yum Goong', category: 'Tom Yum', image: 'https://images.unsplash.com/photo-1548943487-a2e4e43b4853?w=300&h=300&fit=crop', description: 'Hot and sour soup with shrimp', tags: ['Spicy', 'Classic', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Tom Yum Gai', category: 'Tom Yum', image: 'https://images.unsplash.com/photo-1548943487-a2e4e43b4853?w=300&h=300&fit=crop', description: 'Tom Yum soup with chicken', tags: ['Spicy'], serves: '1 person', prep_time: 20 },
      { name: 'Tom Kha Gai', category: 'Tom Yum', image: 'https://images.unsplash.com/photo-1548943487-a2e4e43b4853?w=300&h=300&fit=crop', description: 'Coconut chicken soup with galangal', tags: ['Mild', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Tom Yum Talay', category: 'Tom Yum', image: 'https://images.unsplash.com/photo-1548943487-a2e4e43b4853?w=300&h=300&fit=crop', description: 'Mixed seafood Tom Yum', tags: ['Seafood', 'Spicy'], serves: '1 person', prep_time: 22 },
      { name: 'Tom Yum Noodle Soup', category: 'Tom Yum', image: 'https://images.unsplash.com/photo-1548943487-a2e4e43b4853?w=300&h=300&fit=crop', description: 'Tom Yum broth with rice noodles', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 22 },
      { name: 'Tom Yum Fried Rice', category: 'Tom Yum', image: 'https://images.unsplash.com/photo-1548943487-a2e4e43b4853?w=300&h=300&fit=crop', description: 'Fried rice with Tom Yum flavors', tags: ['Spicy'], serves: '1 person', prep_time: 18 },
      { name: 'Clear Tom Yum', category: 'Tom Yum', image: 'https://images.unsplash.com/photo-1548943487-a2e4e43b4853?w=300&h=300&fit=crop', description: 'Light clear Tom Yum broth', tags: ['Healthy'], serves: '1 person', prep_time: 18 },
      { name: 'Creamy Tom Yum', category: 'Tom Yum', image: 'https://images.unsplash.com/photo-1548943487-a2e4e43b4853?w=300&h=300&fit=crop', description: 'Tom Yum with coconut cream', tags: ['Rich', 'Popular'], serves: '1 person', prep_time: 20 },
      
      // Thai Salads
      { name: 'Som Tam', category: 'Thai Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Green papaya salad', tags: ['Spicy', 'Classic', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Larb Gai', category: 'Thai Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Spicy minced chicken salad', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Larb Moo', category: 'Thai Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Spicy minced pork salad', tags: ['Spicy'], serves: '1 person', prep_time: 18 },
      { name: 'Yum Woon Sen', category: 'Thai Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Glass noodle salad with shrimp', tags: ['Seafood'], serves: '1 person', prep_time: 15 },
      { name: 'Yum Nua', category: 'Thai Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Spicy beef salad', tags: ['Spicy'], serves: '1 person', prep_time: 18 },
      { name: 'Nam Tok', category: 'Thai Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Grilled beef waterfall salad', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Yum Talay', category: 'Thai Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Spicy mixed seafood salad', tags: ['Seafood', 'Spicy'], serves: '1 person', prep_time: 18 },
      { name: 'Pla Goong', category: 'Thai Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Spicy shrimp salad with lemongrass', tags: ['Seafood', 'Spicy'], serves: '1 person', prep_time: 15 },
      
      // Thai Desserts
      { name: 'Mango Sticky Rice', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Sweet sticky rice with fresh mango', tags: ['Sweet', 'Classic', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Thai Tea', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Sweet iced Thai milk tea', tags: ['Beverage', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Coconut Ice Cream', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Creamy coconut ice cream with toppings', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Fried Banana', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Crispy fried banana fritters', tags: ['Sweet'], serves: '1 person', prep_time: 12 },
      { name: 'Tub Tim Grob', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Water chestnuts in coconut milk', tags: ['Sweet', 'Refreshing'], serves: '1 person', prep_time: 15 },
      { name: 'Khanom Krok', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Coconut rice pancakes', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 18 },
      { name: 'Bua Loy', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Rice balls in warm coconut milk', tags: ['Sweet'], serves: '1 person', prep_time: 20 },
      { name: 'Khao Niao Mamuang', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Durian with sticky rice', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Thai Pandan Custard', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Steamed pandan custard cake', tags: ['Sweet'], serves: '1 person', prep_time: 25 },
      { name: 'Roti with Condensed Milk', category: 'Thai Desserts', image: 'https://images.unsplash.com/photo-1621293954908-907159247fc8?w=300&h=300&fit=crop', description: 'Crispy roti with sweet toppings', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 10 },
    ]
  },
  turkish: {
    name: 'Turkish',
    flag: '🇹🇷',
    items: [
      // Doner Kebab
      { name: 'Chicken Doner', category: 'Doner Kebab', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Sliced chicken doner with garlic sauce', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Beef Doner', category: 'Doner Kebab', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Sliced beef doner with special sauce', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Mixed Doner', category: 'Doner Kebab', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Chicken and beef doner combo', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Doner Wrap', category: 'Doner Kebab', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Doner in lavash bread with salad', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Doner Plate', category: 'Doner Kebab', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Doner with rice, salad, and sauces', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Iskender Kebab', category: 'Doner Kebab', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Doner on bread with tomato sauce and yogurt', tags: ['Traditional', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Doner Box', category: 'Doner Kebab', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Doner with fries in a box', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Doner Pide', category: 'Doner Kebab', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Turkish flatbread with doner topping', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      
      // Turkish Kebabs
      { name: 'Adana Kebab', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Spicy minced lamb kebab on skewer', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Urfa Kebab', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Mild minced lamb kebab', tags: ['Traditional'], serves: '1 person', prep_time: 20 },
      { name: 'Shish Kebab', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled lamb cubes on skewer', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 22 },
      { name: 'Chicken Shish', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Marinated chicken cubes on skewer', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Kofte Kebab', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled Turkish meatballs', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Beyti Kebab', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Minced meat wrapped in lavash with yogurt', tags: ['Premium'], serves: '1 person', prep_time: 22 },
      { name: 'Ali Nazik', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Lamb kebab on smoky eggplant puree', tags: ['Traditional'], serves: '1 person', prep_time: 25 },
      { name: 'Mixed Kebab Platter', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Assortment of Turkish kebabs', tags: ['Sharing', 'Premium'], serves: '2-3 people', prep_time: 30 },
      { name: 'Lamb Chops', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled lamb chops with herbs', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      { name: 'Cop Shish', category: 'Turkish Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Small cubed lamb kebab', tags: ['Traditional'], serves: '1 person', prep_time: 20 },
      
      // Pide and Lahmacun
      { name: 'Cheese Pide', category: 'Pide and Lahmacun', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Turkish flatbread with melted cheese', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Minced Meat Pide', category: 'Pide and Lahmacun', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Pide with spiced minced meat', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Sucuk Pide', category: 'Pide and Lahmacun', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Pide with Turkish sausage and cheese', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Pastirmali Pide', category: 'Pide and Lahmacun', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Pide with cured beef pastirma', tags: ['Traditional'], serves: '1 person', prep_time: 18 },
      { name: 'Egg Pide', category: 'Pide and Lahmacun', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Pide topped with egg', tags: ['Breakfast'], serves: '1 person', prep_time: 15 },
      { name: 'Lahmacun', category: 'Pide and Lahmacun', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Thin Turkish pizza with minced meat', tags: ['Popular', 'Classic'], serves: '1 person', prep_time: 12 },
      { name: 'Etli Ekmek', category: 'Pide and Lahmacun', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Long thin flatbread with minced meat', tags: ['Regional'], serves: '1 person', prep_time: 15 },
      { name: 'Karisik Pide', category: 'Pide and Lahmacun', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Mixed topping pide', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      
      // Turkish Breakfast
      { name: 'Full Turkish Breakfast', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Complete spread with cheese, eggs, olives, and more', tags: ['Traditional', 'Sharing'], serves: '2 people', prep_time: 25 },
      { name: 'Menemen', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Scrambled eggs with tomatoes and peppers', tags: ['Popular', 'Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Sucuklu Yumurta', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Eggs with Turkish sausage', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Simit', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Sesame-crusted bread ring', tags: ['Classic'], serves: '1 person', prep_time: 5 },
      { name: 'Borek', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Flaky pastry with cheese or meat', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Sigara Boregi', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Crispy cheese-filled pastry rolls', tags: ['Popular'], serves: '4 pieces', prep_time: 15 },
      { name: 'Gozleme', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Stuffed flatbread with cheese or meat', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Acma', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Soft Turkish bread roll', tags: ['Classic'], serves: '1 person', prep_time: 5 },
      { name: 'Turkish Tea', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Traditional black tea in tulip glass', tags: ['Beverage'], serves: '1 person', prep_time: 5 },
      { name: 'Turkish Coffee', category: 'Turkish Breakfast', image: 'https://images.unsplash.com/photo-1533920379810-6bed1ccd1228?w=300&h=300&fit=crop', description: 'Strong coffee brewed in cezve', tags: ['Beverage', 'Traditional'], serves: '1 person', prep_time: 8 },
      
      // Turkish Desserts
      { name: 'Baklava', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Layered phyllo with pistachios and syrup', tags: ['Sweet', 'Classic', 'Popular'], serves: '4 pieces', prep_time: 45 },
      { name: 'Kunefe', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Crispy cheese pastry with syrup', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Turkish Delight', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Traditional lokum in various flavors', tags: ['Sweet', 'Classic'], serves: '6 pieces', prep_time: 5 },
      { name: 'Sutlac', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Baked Turkish rice pudding', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 40 },
      { name: 'Kazandibi', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Caramelized milk pudding', tags: ['Sweet'], serves: '1 person', prep_time: 35 },
      { name: 'Tavuk Gogsu', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Chicken breast pudding', tags: ['Sweet', 'Unique'], serves: '1 person', prep_time: 40 },
      { name: 'Sekerpare', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Sweet semolina cookies in syrup', tags: ['Sweet'], serves: '4 pieces', prep_time: 35 },
      { name: 'Tulumba', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Fried dough soaked in syrup', tags: ['Sweet', 'Popular'], serves: '6 pieces', prep_time: 25 },
      { name: 'Dondurma', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Stretchy Turkish ice cream', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Ayva Tatlisi', category: 'Turkish Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Poached quince with cream', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 45 },
    ]
  },
  japanese: {
    name: 'Japanese',
    flag: '🇯🇵',
    items: [
      // Sushi & Sashimi
      { name: 'Salmon Nigiri', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Fresh salmon over pressed rice', tags: ['Fresh', 'Popular'], serves: '2 pieces', prep_time: 5 },
      { name: 'Tuna Nigiri', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Fresh tuna over pressed rice', tags: ['Fresh', 'Popular'], serves: '2 pieces', prep_time: 5 },
      { name: 'Yellowtail Nigiri', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Fresh hamachi over pressed rice', tags: ['Fresh'], serves: '2 pieces', prep_time: 5 },
      { name: 'Eel Nigiri', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Grilled eel with sweet sauce', tags: ['Popular'], serves: '2 pieces', prep_time: 5 },
      { name: 'California Roll', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Crab, avocado, and cucumber roll', tags: ['Popular'], serves: '6 pieces', prep_time: 10 },
      { name: 'Spicy Tuna Roll', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Spicy tuna with cucumber', tags: ['Spicy', 'Popular'], serves: '6 pieces', prep_time: 10 },
      { name: 'Dragon Roll', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Eel and cucumber topped with avocado', tags: ['Premium'], serves: '8 pieces', prep_time: 12 },
      { name: 'Rainbow Roll', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'California roll topped with assorted fish', tags: ['Premium', 'Popular'], serves: '8 pieces', prep_time: 12 },
      { name: 'Philadelphia Roll', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Salmon and cream cheese roll', tags: ['Popular'], serves: '6 pieces', prep_time: 10 },
      { name: 'Salmon Sashimi', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Fresh sliced salmon', tags: ['Fresh', 'Popular'], serves: '5 pieces', prep_time: 5 },
      { name: 'Tuna Sashimi', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Fresh sliced tuna', tags: ['Fresh', 'Premium'], serves: '5 pieces', prep_time: 5 },
      { name: 'Sashimi Platter', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Assorted fresh raw fish slices', tags: ['Premium', 'Fresh'], serves: '2 people', prep_time: 10 },
      { name: 'Sushi Combo', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Assorted nigiri and rolls', tags: ['Popular', 'Value'], serves: '1 person', prep_time: 15 },
      { name: 'Omakase Platter', category: 'Sushi & Sashimi', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&h=300&fit=crop', description: 'Chef\'s choice premium selection', tags: ['Premium'], serves: '1 person', prep_time: 20 },
      
      // Ramen
      { name: 'Tonkotsu Ramen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Rich pork bone broth ramen with chashu', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Miso Ramen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Ramen in fermented soybean broth', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Shoyu Ramen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Soy sauce based clear broth ramen', tags: ['Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Shio Ramen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Salt-based light broth ramen', tags: ['Light'], serves: '1 person', prep_time: 15 },
      { name: 'Spicy Miso Ramen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Spicy miso broth with ground pork', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Tantanmen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Spicy sesame ramen with minced pork', tags: ['Spicy'], serves: '1 person', prep_time: 15 },
      { name: 'Tsukemen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Dipping noodles with rich broth', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Vegetable Ramen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Veggie broth ramen with tofu', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Black Garlic Ramen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Rich broth with black garlic oil', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Seafood Ramen', category: 'Ramen', image: 'https://images.unsplash.com/photo-1557872943-16a5ac26437e?w=300&h=300&fit=crop', description: 'Ramen with mixed seafood toppings', tags: ['Seafood'], serves: '1 person', prep_time: 18 },
      
      // Tempura
      { name: 'Shrimp Tempura', category: 'Tempura', image: 'https://images.unsplash.com/photo-1581436933283-f5d6db2c3e98?w=300&h=300&fit=crop', description: 'Light and crispy battered shrimp', tags: ['Popular'], serves: '1-2 people', prep_time: 15 },
      { name: 'Vegetable Tempura', category: 'Tempura', image: 'https://images.unsplash.com/photo-1581436933283-f5d6db2c3e98?w=300&h=300&fit=crop', description: 'Assorted vegetables in crispy batter', tags: ['Vegetarian'], serves: '1-2 people', prep_time: 15 },
      { name: 'Mixed Tempura', category: 'Tempura', image: 'https://images.unsplash.com/photo-1581436933283-f5d6db2c3e98?w=300&h=300&fit=crop', description: 'Shrimp and vegetables tempura', tags: ['Popular'], serves: '1-2 people', prep_time: 15 },
      { name: 'Kakiage', category: 'Tempura', image: 'https://images.unsplash.com/photo-1581436933283-f5d6db2c3e98?w=300&h=300&fit=crop', description: 'Mixed vegetable tempura fritter', tags: ['Vegetarian'], serves: '1 person', prep_time: 12 },
      { name: 'Soft Shell Crab Tempura', category: 'Tempura', image: 'https://images.unsplash.com/photo-1581436933283-f5d6db2c3e98?w=300&h=300&fit=crop', description: 'Crispy soft shell crab', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 15 },
      { name: 'Tempura Udon', category: 'Tempura', image: 'https://images.unsplash.com/photo-1581436933283-f5d6db2c3e98?w=300&h=300&fit=crop', description: 'Udon noodles with tempura', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Tendon', category: 'Tempura', image: 'https://images.unsplash.com/photo-1581436933283-f5d6db2c3e98?w=300&h=300&fit=crop', description: 'Tempura over rice with sauce', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Tempura Soba', category: 'Tempura', image: 'https://images.unsplash.com/photo-1581436933283-f5d6db2c3e98?w=300&h=300&fit=crop', description: 'Soba noodles with tempura', tags: ['Traditional'], serves: '1 person', prep_time: 18 },
      
      // Teriyaki
      { name: 'Chicken Teriyaki', category: 'Teriyaki', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Grilled chicken with teriyaki glaze', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Salmon Teriyaki', category: 'Teriyaki', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Grilled salmon with teriyaki sauce', tags: ['Seafood', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Beef Teriyaki', category: 'Teriyaki', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Grilled beef with teriyaki glaze', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Tofu Teriyaki', category: 'Teriyaki', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Grilled tofu with teriyaki sauce', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Shrimp Teriyaki', category: 'Teriyaki', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Grilled shrimp with teriyaki glaze', tags: ['Seafood'], serves: '1 person', prep_time: 15 },
      { name: 'Teriyaki Combo', category: 'Teriyaki', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Chicken and beef teriyaki combo', tags: ['Value'], serves: '1 person', prep_time: 20 },
      { name: 'Unagi Teriyaki', category: 'Teriyaki', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Grilled eel with sweet sauce', tags: ['Premium'], serves: '1 person', prep_time: 18 },
      { name: 'Teriyaki Bento', category: 'Teriyaki', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Teriyaki with rice and sides', tags: ['Popular', 'Value'], serves: '1 person', prep_time: 20 },
      
      // Donburi
      { name: 'Gyudon', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Simmered beef and onion over rice', tags: ['Popular', 'Comfort'], serves: '1 person', prep_time: 15 },
      { name: 'Katsudon', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Breaded pork cutlet with egg over rice', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Oyakodon', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Chicken and egg rice bowl', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Unadon', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Grilled eel over rice', tags: ['Premium'], serves: '1 person', prep_time: 18 },
      { name: 'Tekkadon', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Fresh tuna sashimi over rice', tags: ['Fresh'], serves: '1 person', prep_time: 10 },
      { name: 'Salmon Don', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Fresh salmon over sushi rice', tags: ['Fresh', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Chirashi Don', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Assorted sashimi over rice', tags: ['Premium', 'Fresh'], serves: '1 person', prep_time: 12 },
      { name: 'Karaage Don', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Fried chicken over rice', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Tendon', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Tempura over rice', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Poke Bowl', category: 'Donburi', image: 'https://images.unsplash.com/photo-1569058242567-93de6f36f8eb?w=300&h=300&fit=crop', description: 'Hawaiian-style raw fish bowl', tags: ['Fresh', 'Popular'], serves: '1 person', prep_time: 12 },
    ]
  },
  greek: {
    name: 'Greek',
    flag: '🇬🇷',
    items: [
      // Gyros & Souvlaki
      { name: 'Chicken Gyros', category: 'Gyros & Souvlaki', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Chicken gyros in pita with tzatziki', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Pork Gyros', category: 'Gyros & Souvlaki', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Traditional pork gyros wrap', tags: ['Popular', 'Traditional'], serves: '1 person', prep_time: 12 },
      { name: 'Lamb Gyros', category: 'Gyros & Souvlaki', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Lamb gyros with fresh vegetables', tags: ['Premium'], serves: '1 person', prep_time: 12 },
      { name: 'Chicken Souvlaki', category: 'Gyros & Souvlaki', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Grilled chicken skewers', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Pork Souvlaki', category: 'Gyros & Souvlaki', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Grilled pork skewers', tags: ['Popular', 'Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Lamb Souvlaki', category: 'Gyros & Souvlaki', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Grilled lamb skewers', tags: ['Premium'], serves: '1 person', prep_time: 15 },
      { name: 'Gyros Platter', category: 'Gyros & Souvlaki', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Gyros meat with rice and salad', tags: ['Popular', 'Value'], serves: '1 person', prep_time: 15 },
      { name: 'Mixed Souvlaki Platter', category: 'Gyros & Souvlaki', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Assorted souvlaki skewers', tags: ['Sharing', 'Premium'], serves: '2 people', prep_time: 20 },
      
      // Mezze
      { name: 'Hummus', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Creamy chickpea dip with pita', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 8 },
      { name: 'Tzatziki', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Yogurt cucumber garlic dip', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 8 },
      { name: 'Dolmades', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Stuffed grape leaves', tags: ['Vegetarian', 'Traditional'], serves: '2 people', prep_time: 10 },
      { name: 'Spanakopita', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Spinach and feta phyllo pastry', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Tirokafteri', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Spicy feta cheese dip', tags: ['Vegetarian', 'Spicy'], serves: '2 people', prep_time: 8 },
      { name: 'Melitzanosalata', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Roasted eggplant dip', tags: ['Vegetarian'], serves: '2 people', prep_time: 10 },
      { name: 'Saganaki', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Pan-fried cheese', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 10 },
      { name: 'Mezze Platter', category: 'Mezze', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Assortment of Greek dips and bites', tags: ['Sharing', 'Popular'], serves: '3-4 people', prep_time: 15 },
      
      // Greek Salads
      { name: 'Greek Salad (Horiatiki)', category: 'Greek Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Tomato, cucumber, olives, feta', tags: ['Vegetarian', 'Popular', 'Traditional'], serves: '1 person', prep_time: 10 },
      { name: 'Greek Salad with Chicken', category: 'Greek Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Classic Greek salad with grilled chicken', tags: ['Popular', 'Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Dakos Salad', category: 'Greek Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Cretan barley rusk salad', tags: ['Vegetarian', 'Traditional'], serves: '1 person', prep_time: 10 },
      { name: 'Marouli Salad', category: 'Greek Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Romaine lettuce with herbs', tags: ['Vegetarian', 'Light'], serves: '1 person', prep_time: 8 },
      { name: 'Politiki Salad', category: 'Greek Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Cabbage and carrot salad', tags: ['Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Beet Salad', category: 'Greek Salads', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Roasted beets with garlic sauce', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 12 },
      
      // Moussaka
      { name: 'Moussaka', category: 'Moussaka', image: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=300&h=300&fit=crop', description: 'Layered eggplant and beef casserole', tags: ['Popular', 'Traditional'], serves: '1 person', prep_time: 30 },
      { name: 'Vegetarian Moussaka', category: 'Moussaka', image: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=300&h=300&fit=crop', description: 'Moussaka with lentils', tags: ['Vegetarian'], serves: '1 person', prep_time: 30 },
      { name: 'Pastitsio', category: 'Moussaka', image: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=300&h=300&fit=crop', description: 'Greek baked pasta with meat', tags: ['Traditional', 'Comfort'], serves: '1 person', prep_time: 35 },
      { name: 'Kleftiko', category: 'Moussaka', image: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=300&h=300&fit=crop', description: 'Slow-roasted lamb with potatoes', tags: ['Premium', 'Traditional'], serves: '1 person', prep_time: 45 },
      { name: 'Stifado', category: 'Moussaka', image: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=300&h=300&fit=crop', description: 'Beef stew with pearl onions', tags: ['Traditional', 'Comfort'], serves: '1 person', prep_time: 40 },
      { name: 'Gemista', category: 'Moussaka', image: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=300&h=300&fit=crop', description: 'Stuffed tomatoes and peppers', tags: ['Vegetarian', 'Traditional'], serves: '1 person', prep_time: 35 },
      { name: 'Lamb Chops', category: 'Moussaka', image: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=300&h=300&fit=crop', description: 'Grilled lamb chops with herbs', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      { name: 'Giouvetsi', category: 'Moussaka', image: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=300&h=300&fit=crop', description: 'Baked lamb with orzo pasta', tags: ['Traditional', 'Comfort'], serves: '1 person', prep_time: 40 },
      
      // Grilled Seafood
      { name: 'Grilled Octopus', category: 'Grilled Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Charred octopus with olive oil', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Grilled Calamari', category: 'Grilled Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Tender grilled squid', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Fried Calamari', category: 'Grilled Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Crispy fried squid rings', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Grilled Sea Bass', category: 'Grilled Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Whole grilled sea bass', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      { name: 'Grilled Sardines', category: 'Grilled Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Fresh grilled sardines', tags: ['Traditional'], serves: '1 person', prep_time: 18 },
      { name: 'Shrimp Saganaki', category: 'Grilled Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Shrimp in tomato feta sauce', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Grilled Salmon', category: 'Grilled Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Herb-crusted grilled salmon', tags: ['Healthy'], serves: '1 person', prep_time: 20 },
      { name: 'Seafood Platter', category: 'Grilled Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Assorted grilled seafood', tags: ['Premium', 'Sharing'], serves: '2 people', prep_time: 30 },
      
      // Baklava & Desserts
      { name: 'Baklava', category: 'Baklava & Desserts', image: 'https://images.unsplash.com/photo-1598110750624-207050c4f28c?w=300&h=300&fit=crop', description: 'Layered phyllo with nuts and honey', tags: ['Popular', 'Traditional'], serves: '1 piece', prep_time: 5 },
      { name: 'Baklava Platter', category: 'Baklava & Desserts', image: 'https://images.unsplash.com/photo-1598110750624-207050c4f28c?w=300&h=300&fit=crop', description: 'Assorted baklava pieces', tags: ['Sharing'], serves: '3-4 people', prep_time: 5 },
      { name: 'Galaktoboureko', category: 'Baklava & Desserts', image: 'https://images.unsplash.com/photo-1598110750624-207050c4f28c?w=300&h=300&fit=crop', description: 'Custard filled phyllo pastry', tags: ['Popular', 'Traditional'], serves: '1 person', prep_time: 8 },
      { name: 'Loukoumades', category: 'Baklava & Desserts', image: 'https://images.unsplash.com/photo-1598110750624-207050c4f28c?w=300&h=300&fit=crop', description: 'Greek honey donuts', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Greek Yogurt with Honey', category: 'Baklava & Desserts', image: 'https://images.unsplash.com/photo-1598110750624-207050c4f28c?w=300&h=300&fit=crop', description: 'Thick yogurt with honey and walnuts', tags: ['Healthy', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Portokalopita', category: 'Baklava & Desserts', image: 'https://images.unsplash.com/photo-1598110750624-207050c4f28c?w=300&h=300&fit=crop', description: 'Orange phyllo cake', tags: ['Traditional'], serves: '1 person', prep_time: 8 },
      { name: 'Kataifi', category: 'Baklava & Desserts', image: 'https://images.unsplash.com/photo-1598110750624-207050c4f28c?w=300&h=300&fit=crop', description: 'Shredded phyllo with nuts', tags: ['Traditional'], serves: '1 person', prep_time: 5 },
      { name: 'Rizogalo', category: 'Baklava & Desserts', image: 'https://images.unsplash.com/photo-1598110750624-207050c4f28c?w=300&h=300&fit=crop', description: 'Greek rice pudding', tags: ['Comfort', 'Traditional'], serves: '1 person', prep_time: 8 },
    ]
  },
  french: {
    name: 'French',
    flag: '🇫🇷',
    items: [
      // Croissants & Pastries
      { name: 'Butter Croissant', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Flaky buttery croissant', tags: ['Classic', 'Popular', 'Breakfast'], serves: '1 person', prep_time: 5 },
      { name: 'Chocolate Croissant', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Pain au chocolat with dark chocolate', tags: ['Popular', 'Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Almond Croissant', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Croissant filled with almond cream', tags: ['Popular', 'Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Pain aux Raisins', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Spiral pastry with raisins and custard', tags: ['Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Éclair', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Choux pastry with cream and chocolate', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Mille-Feuille', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Napoleon pastry with cream layers', tags: ['Sweet', 'Premium'], serves: '1 person', prep_time: 5 },
      { name: 'Palmier', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Crispy caramelized puff pastry', tags: ['Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Kouign-Amann', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Caramelized butter pastry from Brittany', tags: ['Sweet', 'Regional'], serves: '1 person', prep_time: 5 },
      { name: 'Chausson aux Pommes', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Apple turnover pastry', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Brioche', category: 'Croissants & Pastries', image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=300&h=300&fit=crop', description: 'Rich butter bread', tags: ['Breakfast', 'Classic'], serves: '1 person', prep_time: 5 },
      
      // French Onion Soup
      { name: 'Classic French Onion Soup', category: 'French Onion Soup', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Caramelized onion soup with gruyère toast', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 45 },
      { name: 'Gratinée Lyonnaise', category: 'French Onion Soup', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Lyon-style onion soup', tags: ['Regional'], serves: '1 person', prep_time: 45 },
      { name: 'French Onion Soup Crock', category: 'French Onion Soup', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Individual crock with cheese crust', tags: ['Popular'], serves: '1 person', prep_time: 50 },
      { name: 'Vegetarian Onion Soup', category: 'French Onion Soup', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'French onion soup with vegetable broth', tags: ['Vegetarian'], serves: '1 person', prep_time: 40 },
      
      // Crepes
      { name: 'Crêpe Suzette', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Thin pancake with orange butter sauce', tags: ['Sweet', 'Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Nutella Crêpe', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Crêpe with hazelnut chocolate spread', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Ham & Cheese Crêpe', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Savory crêpe with ham and gruyère', tags: ['Savory', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Crêpe Complète', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Buckwheat crêpe with egg, ham, and cheese', tags: ['Savory', 'Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Banana Nutella Crêpe', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Sweet crêpe with banana and Nutella', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Strawberry Crêpe', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Fresh strawberries with whipped cream', tags: ['Sweet'], serves: '1 person', prep_time: 12 },
      { name: 'Lemon Sugar Crêpe', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Classic crêpe with lemon and sugar', tags: ['Sweet', 'Classic'], serves: '1 person', prep_time: 10 },
      { name: 'Mushroom Crêpe', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Savory crêpe with sautéed mushrooms', tags: ['Savory', 'Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Spinach & Ricotta Crêpe', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Savory crêpe with spinach and cheese', tags: ['Savory', 'Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Smoked Salmon Crêpe', category: 'Crepes', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Crêpe with smoked salmon and cream cheese', tags: ['Savory', 'Premium'], serves: '1 person', prep_time: 12 },
      
      // Quiche & Tarts
      { name: 'Quiche Lorraine', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Classic bacon and cheese quiche', tags: ['Classic', 'Popular'], serves: '1 slice', prep_time: 50 },
      { name: 'Mushroom Quiche', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Vegetarian quiche with mushrooms', tags: ['Vegetarian', 'Popular'], serves: '1 slice', prep_time: 50 },
      { name: 'Spinach Quiche', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Quiche with spinach and cheese', tags: ['Vegetarian'], serves: '1 slice', prep_time: 50 },
      { name: 'Salmon Quiche', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Quiche with smoked salmon', tags: ['Seafood'], serves: '1 slice', prep_time: 50 },
      { name: 'Tarte Tatin', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Upside-down caramelized apple tart', tags: ['Sweet', 'Classic'], serves: '1 slice', prep_time: 60 },
      { name: 'Fruit Tart', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Pastry cream with fresh fruits', tags: ['Sweet', 'Popular'], serves: '1 slice', prep_time: 45 },
      { name: 'Lemon Tart', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Tangy lemon custard tart', tags: ['Sweet', 'Popular'], serves: '1 slice', prep_time: 50 },
      { name: 'Tomato Tart', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Savory tomato and herb tart', tags: ['Savory', 'Vegetarian'], serves: '1 slice', prep_time: 45 },
      { name: 'Onion Tart', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Caramelized onion tart', tags: ['Savory', 'Vegetarian'], serves: '1 slice', prep_time: 50 },
      { name: 'Goat Cheese Tart', category: 'Quiche & Tarts', image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=300&h=300&fit=crop', description: 'Savory tart with goat cheese', tags: ['Savory', 'Vegetarian'], serves: '1 slice', prep_time: 45 },
      
      // French Entrees
      { name: 'Coq au Vin', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Chicken braised in red wine', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 60 },
      { name: 'Boeuf Bourguignon', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Beef stew in Burgundy wine', tags: ['Classic', 'Premium'], serves: '1 person', prep_time: 90 },
      { name: 'Confit de Canard', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Duck leg confit with potatoes', tags: ['Premium', 'Traditional'], serves: '1 person', prep_time: 120 },
      { name: 'Ratatouille', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Provençal vegetable stew', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 40 },
      { name: 'Steak Frites', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop', description: 'Grilled steak with french fries', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Cassoulet', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'White bean stew with duck and sausage', tags: ['Traditional', 'Hearty'], serves: '1 person', prep_time: 120 },
      { name: 'Moules Marinières', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Mussels in white wine and herbs', tags: ['Seafood', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Sole Meunière', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Dover sole in brown butter sauce', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 20 },
      { name: 'Bouillabaisse', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Provençal fish stew', tags: ['Seafood', 'Traditional'], serves: '1 person', prep_time: 50 },
      { name: 'Duck à l\'Orange', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Roasted duck with orange sauce', tags: ['Premium', 'Classic'], serves: '1 person', prep_time: 90 },
      { name: 'Blanquette de Veau', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Veal in white cream sauce', tags: ['Classic', 'Creamy'], serves: '1 person', prep_time: 70 },
      { name: 'Magret de Canard', category: 'French Entrees', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Pan-seared duck breast', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      
      // French Desserts
      { name: 'Crème Brûlée', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Vanilla custard with caramelized sugar', tags: ['Sweet', 'Classic', 'Popular'], serves: '1 person', prep_time: 40 },
      { name: 'Tarte au Citron', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1568571780765-9276ac8b75a2?w=300&h=300&fit=crop', description: 'Classic French lemon tart', tags: ['Sweet', 'Popular'], serves: '1 slice', prep_time: 50 },
      { name: 'Profiteroles', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Cream puffs with chocolate sauce', tags: ['Sweet', 'Popular'], serves: '3 pieces', prep_time: 35 },
      { name: 'Macarons', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Delicate almond meringue cookies', tags: ['Sweet', 'Premium'], serves: '3 pieces', prep_time: 60 },
      { name: 'Mousse au Chocolat', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Light chocolate mousse', tags: ['Sweet', 'Classic'], serves: '1 person', prep_time: 30 },
      { name: 'Île Flottante', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Floating island meringue in custard', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 40 },
      { name: 'Clafoutis', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1568571780765-9276ac8b75a2?w=300&h=300&fit=crop', description: 'Baked cherry custard cake', tags: ['Sweet', 'Traditional'], serves: '1 slice', prep_time: 45 },
      { name: 'Paris-Brest', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Choux pastry with praline cream', tags: ['Sweet', 'Premium'], serves: '1 person', prep_time: 50 },
      { name: 'Financiers', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Small almond cakes', tags: ['Sweet'], serves: '3 pieces', prep_time: 25 },
      { name: 'Madeleines', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Shell-shaped sponge cakes', tags: ['Sweet', 'Classic'], serves: '4 pieces', prep_time: 25 },
      { name: 'Canelé', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Caramelized custard pastry from Bordeaux', tags: ['Sweet', 'Regional'], serves: '2 pieces', prep_time: 60 },
      { name: 'Opera Cake', category: 'French Desserts', image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=300&h=300&fit=crop', description: 'Layered coffee and chocolate cake', tags: ['Sweet', 'Premium'], serves: '1 slice', prep_time: 90 },
    ]
  },
  spanish: {
    name: 'Spanish',
    flag: '🇪🇸',
    items: [
      // Tapas
      { name: 'Patatas Bravas', category: 'Tapas', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&h=300&fit=crop', description: 'Crispy potatoes with spicy tomato sauce', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Gambas al Ajillo', category: 'Tapas', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Garlic shrimp in olive oil', tags: ['Seafood', 'Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Tortilla Española', category: 'Tapas', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Spanish potato omelette', tags: ['Vegetarian', 'Classic'], serves: '2-3 people', prep_time: 25 },
      { name: 'Jamón Ibérico', category: 'Tapas', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Premium cured Iberian ham', tags: ['Premium', 'Popular'], serves: '2 people', prep_time: 5 },
      { name: 'Pulpo a la Gallega', category: 'Tapas', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Galician-style octopus with paprika', tags: ['Seafood', 'Traditional'], serves: '2 people', prep_time: 40 },
      { name: 'Croquetas de Jamón', category: 'Tapas', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Crispy ham croquettes', tags: ['Popular'], serves: '4 pieces', prep_time: 20 },
      { name: 'Albóndigas', category: 'Tapas', image: 'https://images.unsplash.com/photo-1548507200-d6c94a94ab18?w=300&h=300&fit=crop', description: 'Spanish meatballs in tomato sauce', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Pimientos de Padrón', category: 'Tapas', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Blistered Padrón peppers with sea salt', tags: ['Vegetarian'], serves: '2 people', prep_time: 10 },
      { name: 'Pan con Tomate', category: 'Tapas', image: 'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f?w=300&h=300&fit=crop', description: 'Toasted bread with tomato and olive oil', tags: ['Vegetarian', 'Classic'], serves: '2 people', prep_time: 8 },
      { name: 'Boquerones', category: 'Tapas', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Marinated white anchovies', tags: ['Seafood'], serves: '2 people', prep_time: 5 },
      { name: 'Chorizo al Vino', category: 'Tapas', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Chorizo cooked in red wine', tags: ['Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Aceitunas', category: 'Tapas', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Marinated Spanish olives', tags: ['Vegetarian'], serves: '2 people', prep_time: 5 },
      
      // Paella
      { name: 'Paella Valenciana', category: 'Paella', image: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?w=300&h=300&fit=crop', description: 'Traditional Valencia paella with chicken and rabbit', tags: ['Classic', 'Traditional'], serves: '2-3 people', prep_time: 50 },
      { name: 'Paella de Mariscos', category: 'Paella', image: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?w=300&h=300&fit=crop', description: 'Seafood paella with shrimp, mussels, and squid', tags: ['Seafood', 'Popular'], serves: '2-3 people', prep_time: 45 },
      { name: 'Paella Mixta', category: 'Paella', image: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?w=300&h=300&fit=crop', description: 'Mixed paella with meat and seafood', tags: ['Popular'], serves: '2-3 people', prep_time: 50 },
      { name: 'Paella Negra', category: 'Paella', image: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?w=300&h=300&fit=crop', description: 'Black rice paella with squid ink', tags: ['Seafood', 'Premium'], serves: '2-3 people', prep_time: 45 },
      { name: 'Paella Vegetariana', category: 'Paella', image: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?w=300&h=300&fit=crop', description: 'Vegetable paella with seasonal vegetables', tags: ['Vegetarian'], serves: '2-3 people', prep_time: 40 },
      { name: 'Arroz a Banda', category: 'Paella', image: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?w=300&h=300&fit=crop', description: 'Seafood rice with fish stock', tags: ['Seafood', 'Traditional'], serves: '2-3 people', prep_time: 45 },
      { name: 'Fideuà', category: 'Paella', image: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?w=300&h=300&fit=crop', description: 'Paella-style dish with noodles instead of rice', tags: ['Seafood', 'Popular'], serves: '2-3 people', prep_time: 40 },
      { name: 'Paella de Pollo', category: 'Paella', image: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?w=300&h=300&fit=crop', description: 'Chicken paella with vegetables', tags: ['Popular'], serves: '2-3 people', prep_time: 45 },
      
      // Churros
      { name: 'Churros con Chocolate', category: 'Churros', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Fried dough with thick hot chocolate', tags: ['Sweet', 'Popular', 'Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Churros with Dulce de Leche', category: 'Churros', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Churros with caramel sauce', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Porras', category: 'Churros', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Thick churros with hot chocolate', tags: ['Sweet'], serves: '1 person', prep_time: 15 },
      { name: 'Churros Rellenos', category: 'Churros', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Filled churros with cream or chocolate', tags: ['Sweet', 'Premium'], serves: '1 person', prep_time: 18 },
      { name: 'Mini Churros', category: 'Churros', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Bite-sized churros with dipping sauce', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Churros Platter', category: 'Churros', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Large portion for sharing', tags: ['Sweet', 'Sharing'], serves: '3-4 people', prep_time: 18 },
      
      // Bocadillos
      { name: 'Bocadillo de Jamón', category: 'Bocadillos', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Spanish ham sandwich on baguette', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'Bocadillo de Calamares', category: 'Bocadillos', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Fried squid sandwich', tags: ['Seafood', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Bocadillo de Tortilla', category: 'Bocadillos', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Spanish omelette sandwich', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Bocadillo de Chorizo', category: 'Bocadillos', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Grilled chorizo sandwich', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Bocadillo Mixto', category: 'Bocadillos', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Ham and cheese toasted sandwich', tags: ['Classic'], serves: '1 person', prep_time: 10 },
      { name: 'Bocadillo de Lomo', category: 'Bocadillos', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Pork loin sandwich', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Bocadillo Vegetal', category: 'Bocadillos', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Vegetable and cheese sandwich', tags: ['Vegetarian'], serves: '1 person', prep_time: 10 },
      { name: 'Bikini', category: 'Bocadillos', image: 'https://images.unsplash.com/photo-1553909489-cd47e0907980?w=300&h=300&fit=crop', description: 'Grilled ham and cheese sandwich', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 10 },
      
      // Gazpacho & Soups
      { name: 'Gazpacho Andaluz', category: 'Gazpacho & Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Cold tomato soup with vegetables', tags: ['Vegetarian', 'Refreshing', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Salmorejo', category: 'Gazpacho & Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Thick tomato soup from Córdoba', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Ajo Blanco', category: 'Gazpacho & Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Cold almond and garlic soup', tags: ['Vegetarian', 'Traditional'], serves: '1 person', prep_time: 25 },
      { name: 'Caldo Gallego', category: 'Gazpacho & Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Galician white bean soup', tags: ['Traditional', 'Hearty'], serves: '1 person', prep_time: 60 },
      { name: 'Sopa de Ajo', category: 'Gazpacho & Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Garlic soup with bread and egg', tags: ['Vegetarian', 'Comfort'], serves: '1 person', prep_time: 20 },
      { name: 'Fabada Asturiana', category: 'Gazpacho & Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Asturian bean stew with chorizo', tags: ['Traditional', 'Hearty'], serves: '1 person', prep_time: 90 },
      { name: 'Cocido Madrileño', category: 'Gazpacho & Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Madrid-style chickpea stew', tags: ['Traditional', 'Hearty'], serves: '1 person', prep_time: 120 },
      { name: 'Sopa de Marisco', category: 'Gazpacho & Soups', image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=300&h=300&fit=crop', description: 'Spanish seafood soup', tags: ['Seafood'], serves: '1 person', prep_time: 35 },
      
      // Spanish Seafood
      { name: 'Grilled Sardines', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Fresh sardines grilled with lemon', tags: ['Seafood', 'Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Bacalao a la Vizcaína', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Salt cod in red pepper sauce', tags: ['Seafood', 'Traditional'], serves: '1 person', prep_time: 40 },
      { name: 'Merluza a la Romana', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Battered fried hake', tags: ['Seafood', 'Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Chipirones', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Baby squid in ink sauce', tags: ['Seafood'], serves: '1 person', prep_time: 25 },
      { name: 'Zarzuela', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Catalan seafood stew', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 45 },
      { name: 'Vieiras a la Gallega', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Galician-style scallops', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 20 },
      { name: 'Almejas a la Marinera', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Clams in white wine sauce', tags: ['Seafood', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Rape a la Plancha', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Grilled monkfish', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 20 },
      { name: 'Calamares a la Romana', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Fried squid rings', tags: ['Seafood', 'Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Pulpo a la Plancha', category: 'Spanish Seafood', image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop', description: 'Grilled octopus with paprika', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 35 },
    ]
  },
  lebanese: {
    name: 'Lebanese',
    flag: '🇱🇧',
    items: [
      // Hummus & Dips
      { name: 'Classic Hummus', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Creamy chickpea dip with tahini', tags: ['Vegetarian', 'Popular', 'Classic'], serves: '2 people', prep_time: 10 },
      { name: 'Hummus Beiruti', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Hummus with garlic and lemon', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 10 },
      { name: 'Hummus with Meat', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Hummus topped with spiced ground meat', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Baba Ganoush', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Smoky roasted eggplant dip', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 15 },
      { name: 'Moutabal', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Grilled eggplant with tahini', tags: ['Vegetarian'], serves: '2 people', prep_time: 15 },
      { name: 'Muhammara', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Spicy red pepper and walnut dip', tags: ['Vegetarian', 'Spicy'], serves: '2 people', prep_time: 15 },
      { name: 'Labneh', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Strained yogurt with olive oil', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 8 },
      { name: 'Warak Enab', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Stuffed grape leaves with rice', tags: ['Vegetarian', 'Traditional'], serves: '2 people', prep_time: 30 },
      { name: 'Fattoush', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Lebanese salad with crispy pita', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 10 },
      { name: 'Mezze Platter', category: 'Hummus & Dips', image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=300&h=300&fit=crop', description: 'Assorted Lebanese dips and salads', tags: ['Vegetarian', 'Sharing', 'Popular'], serves: '3-4 people', prep_time: 20 },
      
      // Shawarma
      { name: 'Chicken Shawarma', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Marinated chicken in pita with garlic sauce', tags: ['Popular', 'Classic'], serves: '1 person', prep_time: 12 },
      { name: 'Beef Shawarma', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Spiced beef in warm pita', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Mixed Shawarma', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Chicken and beef combo', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Shawarma Plate', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Shawarma with rice, salad, and hummus', tags: ['Popular', 'Meal'], serves: '1 person', prep_time: 15 },
      { name: 'Lamb Shawarma', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Tender lamb shawarma with tahini', tags: ['Premium'], serves: '1 person', prep_time: 12 },
      { name: 'Shawarma Arabi', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Wrapped in thin Arabic bread', tags: ['Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Shawarma Saj', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Shawarma in fresh saj bread', tags: ['Traditional'], serves: '1 person', prep_time: 12 },
      { name: 'Shawarma Fatteh', category: 'Shawarma', image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=300&h=300&fit=crop', description: 'Shawarma with crispy bread and yogurt', tags: ['Traditional'], serves: '1 person', prep_time: 18 },
      
      // Falafel
      { name: 'Falafel Sandwich', category: 'Falafel', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=300&h=300&fit=crop', description: 'Crispy falafel in pita with tahini', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Falafel Plate', category: 'Falafel', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=300&h=300&fit=crop', description: 'Falafel with salad, hummus, and tahini', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Falafel Bowl', category: 'Falafel', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=300&h=300&fit=crop', description: 'Falafel over rice with vegetables', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Falafel Arabi', category: 'Falafel', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=300&h=300&fit=crop', description: 'Falafel in thin Arabic bread', tags: ['Vegetarian'], serves: '1 person', prep_time: 12 },
      { name: 'Falafel Saj', category: 'Falafel', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=300&h=300&fit=crop', description: 'Falafel wrapped in saj bread', tags: ['Vegetarian'], serves: '1 person', prep_time: 12 },
      { name: 'Falafel with Hummus', category: 'Falafel', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=300&h=300&fit=crop', description: 'Falafel served over hummus', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Falafel Salad', category: 'Falafel', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=300&h=300&fit=crop', description: 'Fresh salad topped with falafel', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 12 },
      { name: 'Spicy Falafel', category: 'Falafel', image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=300&h=300&fit=crop', description: 'Extra spicy falafel with hot sauce', tags: ['Vegetarian', 'Spicy'], serves: '1 person', prep_time: 12 },
      
      // Manakish
      { name: 'Zaatar Manakish', category: 'Manakish', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Flatbread with zaatar and olive oil', tags: ['Vegetarian', 'Popular', 'Breakfast'], serves: '1 person', prep_time: 12 },
      { name: 'Cheese Manakish', category: 'Manakish', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Flatbread with akkawi cheese', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Zaatar & Cheese Manakish', category: 'Manakish', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Combination of zaatar and cheese', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Lahmajoun', category: 'Manakish', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Lebanese meat pizza', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Kishek Manakish', category: 'Manakish', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Flatbread with kishek paste', tags: ['Traditional'], serves: '1 person', prep_time: 12 },
      { name: 'Muhammara Manakish', category: 'Manakish', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Flatbread with red pepper walnut spread', tags: ['Vegetarian'], serves: '1 person', prep_time: 12 },
      { name: 'Spinach Manakish', category: 'Manakish', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Flatbread with spinach filling', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      { name: 'Halloumi Manakish', category: 'Manakish', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Flatbread with halloumi cheese', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      
      // Grilled Meat
      { name: 'Shish Tawook', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Marinated chicken skewers', tags: ['Popular', 'BBQ'], serves: '2 people', prep_time: 25 },
      { name: 'Kafta', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled minced meat with spices', tags: ['Popular', 'BBQ'], serves: '2 people', prep_time: 20 },
      { name: 'Lamb Kebab', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled lamb cubes on skewers', tags: ['Premium', 'BBQ'], serves: '2 people', prep_time: 25 },
      { name: 'Mixed Grill', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Assorted grilled meats platter', tags: ['Premium', 'Sharing'], serves: '2-3 people', prep_time: 30 },
      { name: 'Chicken Wings', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Marinated grilled chicken wings', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Lamb Chops', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled lamb chops with herbs', tags: ['Premium'], serves: '2 people', prep_time: 25 },
      { name: 'Kafta Khashkhash', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Kafta with spicy tomato sauce', tags: ['Spicy'], serves: '2 people', prep_time: 25 },
      { name: 'Kafta bil Sanieh', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Baked kafta with potatoes and tomatoes', tags: ['Traditional'], serves: '1 person', prep_time: 40 },
      { name: 'Fatteh Hummus with Meat', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Layered dish with meat, chickpeas, and yogurt', tags: ['Traditional'], serves: '1 person', prep_time: 30 },
      { name: 'Sawda Djej', category: 'Grilled Meat', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Sautéed chicken liver with pomegranate', tags: ['Traditional'], serves: '2 people', prep_time: 15 },
      
      // Lebanese Dessert
      { name: 'Baklava', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Layered phyllo with pistachios and syrup', tags: ['Sweet', 'Popular', 'Classic'], serves: '4 pieces', prep_time: 5 },
      { name: 'Knafeh', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Sweet cheese pastry with orange blossom syrup', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 30 },
      { name: 'Maamoul', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Shortbread cookies filled with dates or nuts', tags: ['Sweet', 'Traditional'], serves: '4 pieces', prep_time: 45 },
      { name: 'Halawet el Jibn', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Sweet cheese rolls with ashta cream', tags: ['Sweet', 'Premium'], serves: '2 pieces', prep_time: 35 },
      { name: 'Osmalieh', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Crispy vermicelli with cream and pistachios', tags: ['Sweet'], serves: '1 person', prep_time: 30 },
      { name: 'Riz bi Haleeb', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Lebanese rice pudding with rose water', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 35 },
      { name: 'Moghli', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Spiced rice pudding with nuts', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 40 },
      { name: 'Ashta', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Lebanese clotted cream with honey', tags: ['Sweet'], serves: '1 person', prep_time: 25 },
      { name: 'Lebanese Coffee', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Traditional Lebanese coffee with cardamom', tags: ['Beverage', 'Traditional'], serves: '1 person', prep_time: 8 },
      { name: 'Namoura', category: 'Lebanese Dessert', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Semolina cake with almonds and syrup', tags: ['Sweet', 'Traditional'], serves: '4 pieces', prep_time: 45 },
    ]
  },
  indonesian: {
    name: 'Indonesian',
    flag: '🇮🇩',
    items: [
      // Nasi Goreng
      { name: 'Nasi Goreng Ayam', category: 'Nasi Goreng', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Indonesian fried rice with chicken', tags: ['Popular', 'Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Nasi Goreng Kambing', category: 'Nasi Goreng', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Fried rice with goat meat', tags: ['Premium'], serves: '1 person', prep_time: 18 },
      { name: 'Nasi Goreng Seafood', category: 'Nasi Goreng', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Fried rice with mixed seafood', tags: ['Seafood', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Nasi Goreng Jawa', category: 'Nasi Goreng', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Javanese-style fried rice with sweet soy sauce', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Nasi Goreng Spesial', category: 'Nasi Goreng', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Special fried rice with chicken, shrimp, and egg', tags: ['Popular', 'Premium'], serves: '1 person', prep_time: 18 },
      { name: 'Nasi Goreng Kampung', category: 'Nasi Goreng', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Village-style fried rice with anchovies', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Nasi Goreng Pete', category: 'Nasi Goreng', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Fried rice with stink beans', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Nasi Goreng Gila', category: 'Nasi Goreng', image: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=300&h=300&fit=crop', description: 'Crazy fried rice with multiple proteins', tags: ['Spicy', 'Premium'], serves: '1 person', prep_time: 20 },
      
      // Satay
      { name: 'Chicken Satay', category: 'Satay', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Grilled chicken skewers with peanut sauce', tags: ['Popular', 'Classic'], serves: '2 people', prep_time: 20 },
      { name: 'Beef Satay', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled beef skewers with sweet soy sauce', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Lamb Satay', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled lamb skewers with spices', tags: ['Premium'], serves: '2 people', prep_time: 22 },
      { name: 'Satay Padang', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Beef satay with spicy yellow sauce', tags: ['Spicy', 'Regional'], serves: '2 people', prep_time: 22 },
      { name: 'Satay Lilit', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Balinese minced seafood satay', tags: ['Seafood', 'Traditional'], serves: '2 people', prep_time: 18 },
      { name: 'Mixed Satay Platter', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Assorted satay with peanut sauce', tags: ['Popular', 'Sharing'], serves: '3-4 people', prep_time: 25 },
      { name: 'Satay Madura', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Madura-style chicken satay with sweet soy', tags: ['Regional'], serves: '2 people', prep_time: 20 },
      { name: 'Satay Kambing', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Goat meat satay with peanut sauce', tags: ['Premium'], serves: '2 people', prep_time: 22 },
      
      // Mie Goreng
      { name: 'Mie Goreng Ayam', category: 'Mie Goreng', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Indonesian fried noodles with chicken', tags: ['Popular', 'Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Mie Goreng Seafood', category: 'Mie Goreng', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Fried noodles with mixed seafood', tags: ['Seafood', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Mie Goreng Jawa', category: 'Mie Goreng', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Javanese-style fried noodles', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Mie Goreng Aceh', category: 'Mie Goreng', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Spicy Aceh-style fried noodles', tags: ['Spicy', 'Regional'], serves: '1 person', prep_time: 18 },
      { name: 'Mie Goreng Tek-Tek', category: 'Mie Goreng', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Street-style fried noodles', tags: ['Street Food'], serves: '1 person', prep_time: 12 },
      { name: 'Kwetiau Goreng', category: 'Mie Goreng', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Fried flat rice noodles', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Bihun Goreng', category: 'Mie Goreng', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Fried rice vermicelli', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Indomie Goreng', category: 'Mie Goreng', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Famous Indonesian instant noodles fried style', tags: ['Popular', 'Quick'], serves: '1 person', prep_time: 10 },
      
      // Rendang
      { name: 'Beef Rendang', category: 'Rendang', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Slow-cooked beef in coconut and spices', tags: ['Popular', 'Classic', 'Spicy'], serves: '2 people', prep_time: 120 },
      { name: 'Chicken Rendang', category: 'Rendang', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Tender chicken in rich rendang sauce', tags: ['Popular'], serves: '2 people', prep_time: 90 },
      { name: 'Lamb Rendang', category: 'Rendang', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Premium lamb rendang', tags: ['Premium'], serves: '2 people', prep_time: 120 },
      { name: 'Duck Rendang', category: 'Rendang', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Rich duck meat in rendang spices', tags: ['Premium'], serves: '2 people', prep_time: 100 },
      { name: 'Rendang Sapi Kering', category: 'Rendang', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Dry beef rendang, traditional style', tags: ['Traditional', 'Popular'], serves: '2 people', prep_time: 150 },
      { name: 'Rendang Padang', category: 'Rendang', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Authentic Padang-style beef rendang', tags: ['Traditional', 'Spicy'], serves: '2 people', prep_time: 120 },
      { name: 'Rendang Jengkol', category: 'Rendang', image: 'https://images.unsplash.com/photo-1545247181-516773cae754?w=300&h=300&fit=crop', description: 'Rendang with jengkol beans', tags: ['Traditional'], serves: '2 people', prep_time: 100 },
      { name: 'Rendang Telur', category: 'Rendang', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=300&h=300&fit=crop', description: 'Egg rendang in coconut sauce', tags: ['Vegetarian'], serves: '2 people', prep_time: 60 },
      
      // Gado-Gado
      { name: 'Gado-Gado Jakarta', category: 'Gado-Gado', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Mixed vegetables with peanut sauce', tags: ['Vegetarian', 'Popular', 'Healthy'], serves: '1 person', prep_time: 15 },
      { name: 'Gado-Gado with Egg', category: 'Gado-Gado', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Vegetable salad with boiled egg and peanut sauce', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Gado-Gado with Tempeh', category: 'Gado-Gado', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Gado-gado with fried tempeh', tags: ['Vegetarian'], serves: '1 person', prep_time: 18 },
      { name: 'Gado-Gado Surabaya', category: 'Gado-Gado', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Surabaya-style with spicy peanut sauce', tags: ['Vegetarian', 'Spicy'], serves: '1 person', prep_time: 15 },
      { name: 'Pecel', category: 'Gado-Gado', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Javanese vegetable salad with spicy peanut sauce', tags: ['Vegetarian', 'Spicy'], serves: '1 person', prep_time: 15 },
      { name: 'Karedok', category: 'Gado-Gado', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Raw vegetable salad with peanut sauce', tags: ['Vegetarian', 'Fresh'], serves: '1 person', prep_time: 12 },
      { name: 'Asinan', category: 'Gado-Gado', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Pickled vegetable salad', tags: ['Vegetarian', 'Tangy'], serves: '1 person', prep_time: 10 },
      { name: 'Urap', category: 'Gado-Gado', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Steamed vegetables with spiced coconut', tags: ['Vegetarian'], serves: '1 person', prep_time: 15 },
      
      // Indonesian Desserts
      { name: 'Es Teler', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Mixed fruit with coconut milk and ice', tags: ['Sweet', 'Refreshing', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Es Campur', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Mixed ice dessert with jelly and fruit', tags: ['Sweet', 'Refreshing'], serves: '1 person', prep_time: 10 },
      { name: 'Es Cendol', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Pandan jelly with coconut milk and palm sugar', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Klepon', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Pandan rice balls with palm sugar', tags: ['Sweet', 'Traditional'], serves: '5 pieces', prep_time: 25 },
      { name: 'Pisang Goreng', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1624371414361-e670edf4898e?w=300&h=300&fit=crop', description: 'Fried banana fritters', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Martabak Manis', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Sweet thick pancake with toppings', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Kue Lapis', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Layered steamed cake', tags: ['Sweet', 'Traditional'], serves: '1 slice', prep_time: 60 },
      { name: 'Dadar Gulung', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Pandan crepes with coconut filling', tags: ['Sweet'], serves: '2 pieces', prep_time: 20 },
      { name: 'Bubur Ketan Hitam', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Black glutinous rice pudding', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 40 },
      { name: 'Kolak', category: 'Indonesian Desserts', image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=300&h=300&fit=crop', description: 'Sweet coconut soup with banana and jackfruit', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 25 },
    ]
  },
  malaysian: {
    name: 'Malaysian',
    flag: '🇲🇾',
    items: [
      // Nasi Lemak
      { name: 'Nasi Lemak Ayam', category: 'Nasi Lemak', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Coconut rice with fried chicken, sambal, and anchovies', tags: ['Popular', 'Classic'], serves: '1 person', prep_time: 25 },
      { name: 'Nasi Lemak Rendang', category: 'Nasi Lemak', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Nasi lemak with beef rendang', tags: ['Popular', 'Premium'], serves: '1 person', prep_time: 30 },
      { name: 'Nasi Lemak Sambal Sotong', category: 'Nasi Lemak', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Coconut rice with spicy squid', tags: ['Seafood', 'Spicy'], serves: '1 person', prep_time: 25 },
      { name: 'Nasi Lemak Ikan', category: 'Nasi Lemak', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Nasi lemak with fried fish', tags: ['Seafood'], serves: '1 person', prep_time: 25 },
      { name: 'Nasi Lemak Special', category: 'Nasi Lemak', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Deluxe nasi lemak with multiple proteins', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 30 },
      { name: 'Nasi Lemak Paru', category: 'Nasi Lemak', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Nasi lemak with beef lung', tags: ['Traditional'], serves: '1 person', prep_time: 30 },
      { name: 'Nasi Lemak Vegetarian', category: 'Nasi Lemak', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Vegetarian coconut rice with tempeh', tags: ['Vegetarian'], serves: '1 person', prep_time: 20 },
      { name: 'Nasi Lemak Berlauk', category: 'Nasi Lemak', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Nasi lemak with assorted side dishes', tags: ['Popular'], serves: '1 person', prep_time: 25 },
      
      // Laksa
      { name: 'Laksa Lemak', category: 'Laksa', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Coconut curry noodle soup', tags: ['Popular', 'Spicy'], serves: '1 person', prep_time: 25 },
      { name: 'Asam Laksa', category: 'Laksa', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Sour fish-based noodle soup', tags: ['Traditional', 'Tangy'], serves: '1 person', prep_time: 30 },
      { name: 'Laksa Johor', category: 'Laksa', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Spaghetti-like noodles with fish curry', tags: ['Regional'], serves: '1 person', prep_time: 25 },
      { name: 'Laksa Sarawak', category: 'Laksa', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Sarawak-style laksa with shrimp paste', tags: ['Regional', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Curry Laksa', category: 'Laksa', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Rich coconut curry laksa', tags: ['Spicy', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Seafood Laksa', category: 'Laksa', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Laksa with mixed seafood', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 28 },
      { name: 'Laksa Penang', category: 'Laksa', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Penang-style sour fish laksa', tags: ['Regional', 'Tangy'], serves: '1 person', prep_time: 30 },
      { name: 'Vegetarian Laksa', category: 'Laksa', image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=300&h=300&fit=crop', description: 'Laksa with vegetables and tofu', tags: ['Vegetarian'], serves: '1 person', prep_time: 25 },
      
      // Roti Canai
      { name: 'Roti Canai Kosong', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Plain flaky flatbread with curry', tags: ['Vegetarian', 'Popular', 'Breakfast'], serves: '1 person', prep_time: 10 },
      { name: 'Roti Telur', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Roti canai with egg', tags: ['Popular', 'Breakfast'], serves: '1 person', prep_time: 12 },
      { name: 'Roti Bom', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Sweet roti with sugar and condensed milk', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Roti Tissue', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Paper-thin sweet crispy roti', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Roti Planta', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Roti with margarine', tags: ['Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Roti Cheese', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Roti canai with melted cheese', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 12 },
      { name: 'Roti Sardin', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Roti with sardine filling', tags: ['Seafood'], serves: '1 person', prep_time: 15 },
      { name: 'Roti Banana', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Sweet roti with banana', tags: ['Sweet'], serves: '1 person', prep_time: 12 },
      { name: 'Murtabak Ayam', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Stuffed roti with chicken and egg', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Murtabak Daging', category: 'Roti Canai', image: 'https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=300&h=300&fit=crop', description: 'Stuffed roti with minced beef', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      
      // Char Kway Teow
      { name: 'Char Kway Teow', category: 'Char Kway Teow', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Stir-fried flat noodles with prawns and cockles', tags: ['Popular', 'Classic'], serves: '1 person', prep_time: 15 },
      { name: 'Char Kway Teow Special', category: 'Char Kway Teow', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Extra prawns and Chinese sausage', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Char Kway Teow Kampung', category: 'Char Kway Teow', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Village-style with extra wok hei', tags: ['Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Char Kway Teow Basah', category: 'Char Kway Teow', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Wet-style with more gravy', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Duck Egg Char Kway Teow', category: 'Char Kway Teow', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Fried with rich duck egg', tags: ['Premium'], serves: '1 person', prep_time: 18 },
      { name: 'Seafood Char Kway Teow', category: 'Char Kway Teow', image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=300&h=300&fit=crop', description: 'Loaded with mixed seafood', tags: ['Seafood', 'Premium'], serves: '1 person', prep_time: 18 },
      
      // Satay
      { name: 'Chicken Satay', category: 'Satay', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Grilled chicken skewers with peanut sauce', tags: ['Popular', 'Classic'], serves: '2 people', prep_time: 20 },
      { name: 'Beef Satay', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled beef skewers with spicy peanut sauce', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Lamb Satay', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Tender lamb satay', tags: ['Premium'], serves: '2 people', prep_time: 22 },
      { name: 'Satay Kajang', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Famous Kajang-style chicken satay', tags: ['Regional', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Satay Padang', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Beef satay with yellow spicy sauce', tags: ['Spicy', 'Regional'], serves: '2 people', prep_time: 22 },
      { name: 'Mixed Satay Platter', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Assorted satay with ketupat', tags: ['Sharing', 'Popular'], serves: '3-4 people', prep_time: 25 },
      { name: 'Satay with Ketupat', category: 'Satay', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Satay served with compressed rice', tags: ['Traditional'], serves: '2 people', prep_time: 22 },
      { name: 'Satay Ayam Percik', category: 'Satay', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Chicken satay with coconut sauce', tags: ['Popular'], serves: '2 people', prep_time: 25 },
      
      // Malaysian Drinks
      { name: 'Teh Tarik', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Pulled milk tea', tags: ['Beverage', 'Popular', 'Classic'], serves: '1 person', prep_time: 5 },
      { name: 'Milo Ais', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Iced chocolate malt drink', tags: ['Beverage', 'Popular', 'Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Teh O Ais Limau', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Iced lemon tea', tags: ['Beverage', 'Refreshing'], serves: '1 person', prep_time: 5 },
      { name: 'Kopi O', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Black coffee Malaysian style', tags: ['Beverage'], serves: '1 person', prep_time: 5 },
      { name: 'Bandung', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Rose syrup with milk', tags: ['Beverage', 'Sweet', 'Popular'], serves: '1 person', prep_time: 5 },
      { name: 'Sirap Bandung', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=300&h=300&fit=crop', description: 'Iced rose syrup with milk', tags: ['Beverage', 'Sweet'], serves: '1 person', prep_time: 5 },
      { name: 'Air Kelapa', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Fresh coconut water', tags: ['Beverage', 'Healthy'], serves: '1 person', prep_time: 5 },
      { name: 'Cendol', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Iced sweet dessert drink with pandan jelly', tags: ['Beverage', 'Sweet', 'Popular'], serves: '1 person', prep_time: 8 },
      { name: 'ABC (Air Batu Campur)', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Shaved ice with mixed ingredients', tags: ['Beverage', 'Sweet', 'Refreshing'], serves: '1 person', prep_time: 10 },
      { name: 'Teh Halia', category: 'Malaysian Drinks', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Ginger milk tea', tags: ['Beverage', 'Hot'], serves: '1 person', prep_time: 8 },
    ]
  },
  persian: {
    name: 'Persian',
    flag: '🇮🇷',
    items: [
      // Kebabs
      { name: 'Koobideh Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Ground beef or lamb kebab with saffron rice', tags: ['Popular', 'Classic'], serves: '1 person', prep_time: 20 },
      { name: 'Joojeh Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Saffron marinated chicken kebab', tags: ['Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Barg Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Tender filet of beef kebab', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      { name: 'Chenjeh Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Cubed lamb or beef kebab', tags: ['Popular'], serves: '1 person', prep_time: 22 },
      { name: 'Shishlik Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Lamb chops marinated in saffron', tags: ['Premium'], serves: '1 person', prep_time: 25 },
      { name: 'Sultani Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Combination of koobideh and barg', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 28 },
      { name: 'Jegar Kebab', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Grilled lamb liver kebab', tags: ['Traditional'], serves: '1 person', prep_time: 18 },
      { name: 'Mixed Kebab Platter', category: 'Kebabs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Assortment of Persian kebabs', tags: ['Sharing', 'Premium'], serves: '2-3 people', prep_time: 30 },
      
      // Rice Dishes
      { name: 'Chelow Kebab', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Saffron rice with butter and kebab', tags: ['Classic', 'Popular'], serves: '1 person', prep_time: 30 },
      { name: 'Zereshk Polo ba Morgh', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Barberry rice with saffron chicken', tags: ['Popular'], serves: '1 person', prep_time: 45 },
      { name: 'Baghali Polo', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Dill and fava bean rice with lamb shank', tags: ['Traditional'], serves: '1 person', prep_time: 60 },
      { name: 'Tahdig', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Crispy saffron rice crust', tags: ['Popular', 'Classic'], serves: '2 people', prep_time: 45 },
      { name: 'Sabzi Polo ba Mahi', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Herb rice with fried fish', tags: ['Seafood', 'Traditional'], serves: '1 person', prep_time: 50 },
      { name: 'Adas Polo', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Lentil rice with raisins and dates', tags: ['Vegetarian'], serves: '1 person', prep_time: 40 },
      { name: 'Albaloo Polo', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Sour cherry rice with chicken', tags: ['Sweet-Savory'], serves: '1 person', prep_time: 50 },
      { name: 'Loobia Polo', category: 'Rice Dishes', image: 'https://images.unsplash.com/photo-1596560548464-f010549b84d7?w=300&h=300&fit=crop', description: 'Green bean rice with beef', tags: ['Traditional'], serves: '1 person', prep_time: 45 },
      
      // Stews
      { name: 'Ghormeh Sabzi', category: 'Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Herb stew with lamb and kidney beans', tags: ['Popular', 'Classic'], serves: '2 people', prep_time: 90 },
      { name: 'Gheymeh', category: 'Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Split pea stew with lamb', tags: ['Popular'], serves: '2 people', prep_time: 75 },
      { name: 'Fesenjan', category: 'Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Pomegranate walnut stew with chicken', tags: ['Popular', 'Traditional'], serves: '2 people', prep_time: 90 },
      { name: 'Khoresh Bademjan', category: 'Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Eggplant stew with lamb', tags: ['Traditional'], serves: '2 people', prep_time: 80 },
      { name: 'Khoresh Karafs', category: 'Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Celery stew with lamb', tags: ['Traditional'], serves: '2 people', prep_time: 75 },
      { name: 'Abgoosht', category: 'Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Traditional lamb and chickpea stew', tags: ['Traditional', 'Hearty'], serves: '2 people', prep_time: 120 },
      { name: 'Khoresh Aloo Esfenaj', category: 'Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Prune and spinach stew', tags: ['Sweet-Savory'], serves: '2 people', prep_time: 70 },
      { name: 'Tas Kebab', category: 'Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Lamb stew with tomatoes and onions', tags: ['Traditional'], serves: '2 people', prep_time: 90 },
      
      // Mezze
      { name: 'Mast-o-Khiar', category: 'Mezze', image: 'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?w=300&h=300&fit=crop', description: 'Persian cucumber yogurt dip', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 10 },
      { name: 'Mast-o-Moosir', category: 'Mezze', image: 'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?w=300&h=300&fit=crop', description: 'Shallot yogurt dip', tags: ['Vegetarian'], serves: '2 people', prep_time: 10 },
      { name: 'Kashk-e Bademjan', category: 'Mezze', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Smoky eggplant and whey dip', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 25 },
      { name: 'Mirza Ghasemi', category: 'Mezze', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Smoky eggplant with tomato and eggs', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 30 },
      { name: 'Salad Shirazi', category: 'Mezze', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Persian chopped salad', tags: ['Vegetarian', 'Fresh'], serves: '2 people', prep_time: 10 },
      { name: 'Dolmeh', category: 'Mezze', image: 'https://images.unsplash.com/photo-1541518763669-27fef04b14ea?w=300&h=300&fit=crop', description: 'Stuffed grape leaves', tags: ['Vegetarian'], serves: '4 pieces', prep_time: 45 },
      { name: 'Torshi', category: 'Mezze', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Persian pickled vegetables', tags: ['Vegetarian', 'Tangy'], serves: '2 people', prep_time: 5 },
      { name: 'Borani Esfenaj', category: 'Mezze', image: 'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?w=300&h=300&fit=crop', description: 'Spinach yogurt dip', tags: ['Vegetarian'], serves: '2 people', prep_time: 15 },
      
      // Persian Bread
      { name: 'Sangak', category: 'Persian Bread', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=300&h=300&fit=crop', description: 'Traditional stone-baked flatbread', tags: ['Vegetarian', 'Classic'], serves: '2 people', prep_time: 15 },
      { name: 'Barbari', category: 'Persian Bread', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=300&h=300&fit=crop', description: 'Thick oval flatbread with sesame', tags: ['Vegetarian', 'Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Lavash', category: 'Persian Bread', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=300&h=300&fit=crop', description: 'Thin soft flatbread', tags: ['Vegetarian'], serves: '2 people', prep_time: 10 },
      { name: 'Taftoon', category: 'Persian Bread', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=300&h=300&fit=crop', description: 'Soft leavened bread', tags: ['Vegetarian'], serves: '2 people', prep_time: 15 },
      { name: 'Noon Berenji', category: 'Persian Bread', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=300&h=300&fit=crop', description: 'Rice flour cookies', tags: ['Sweet', 'Traditional'], serves: '6 pieces', prep_time: 25 },
      { name: 'Noon Panjereh', category: 'Persian Bread', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=300&h=300&fit=crop', description: 'Window bread with decorative holes', tags: ['Vegetarian'], serves: '2 people', prep_time: 15 },
      
      // Persian Desserts
      { name: 'Sholeh Zard', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Saffron rice pudding', tags: ['Sweet', 'Traditional'], serves: '1 person', prep_time: 45 },
      { name: 'Faloodeh', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Rose water frozen noodle dessert', tags: ['Sweet', 'Refreshing'], serves: '1 person', prep_time: 15 },
      { name: 'Bastani Sonnati', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Traditional saffron ice cream', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Baghlava', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=300&h=300&fit=crop', description: 'Persian style baklava with cardamom', tags: ['Sweet', 'Traditional'], serves: '4 pieces', prep_time: 60 },
      { name: 'Gaz', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Persian nougat with pistachios', tags: ['Sweet'], serves: '4 pieces', prep_time: 5 },
      { name: 'Sohan', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Saffron brittle with nuts', tags: ['Sweet', 'Traditional'], serves: '4 pieces', prep_time: 5 },
      { name: 'Halva', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Persian flour halva with saffron', tags: ['Sweet', 'Traditional'], serves: '2 people', prep_time: 30 },
      { name: 'Ranginak', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Date and walnut dessert', tags: ['Sweet', 'Traditional'], serves: '4 pieces', prep_time: 20 },
      { name: 'Fereni', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Persian rice flour pudding', tags: ['Sweet'], serves: '1 person', prep_time: 25 },
      { name: 'Zoolbia Bamieh', category: 'Persian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Persian fried dough in syrup', tags: ['Sweet', 'Popular'], serves: '6 pieces', prep_time: 30 },
    ]
  },
  ethiopian: {
    name: 'Ethiopian',
    flag: '🇪🇹',
    items: [
      // Injera & Stews
      { name: 'Doro Wat', category: 'Injera & Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Spicy chicken stew with hard-boiled eggs', tags: ['Popular', 'Classic', 'Spicy'], serves: '2 people', prep_time: 90 },
      { name: 'Siga Wat', category: 'Injera & Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Spicy beef stew with berbere spice', tags: ['Spicy', 'Popular'], serves: '2 people', prep_time: 75 },
      { name: 'Yebeg Wat', category: 'Injera & Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Spicy lamb stew', tags: ['Spicy'], serves: '2 people', prep_time: 80 },
      { name: 'Key Wat', category: 'Injera & Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Red spicy beef stew', tags: ['Spicy', 'Traditional'], serves: '2 people', prep_time: 70 },
      { name: 'Alicha Wat', category: 'Injera & Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Mild turmeric-based stew', tags: ['Mild'], serves: '2 people', prep_time: 60 },
      { name: 'Injera Firfir', category: 'Injera & Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Shredded injera in spicy sauce', tags: ['Traditional', 'Breakfast'], serves: '1 person', prep_time: 20 },
      { name: 'Kitfo', category: 'Injera & Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Ethiopian beef tartare with mitmita', tags: ['Premium', 'Traditional'], serves: '1 person', prep_time: 15 },
      { name: 'Combination Platter', category: 'Injera & Stews', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Assorted stews on injera', tags: ['Popular', 'Sharing'], serves: '2-3 people', prep_time: 45 },
      
      // Tibs
      { name: 'Derek Tibs', category: 'Tibs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Dry-fried beef cubes with peppers', tags: ['Popular'], serves: '1 person', prep_time: 20 },
      { name: 'Lega Tibs', category: 'Tibs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Tender sautéed beef with onions', tags: ['Mild', 'Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Awaze Tibs', category: 'Tibs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Beef tibs in spicy awaze sauce', tags: ['Spicy'], serves: '1 person', prep_time: 22 },
      { name: 'Lamb Tibs', category: 'Tibs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Sautéed lamb with rosemary', tags: ['Premium'], serves: '1 person', prep_time: 22 },
      { name: 'Chicken Tibs', category: 'Tibs', image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&h=300&fit=crop', description: 'Sautéed chicken with vegetables', tags: ['Popular'], serves: '1 person', prep_time: 18 },
      { name: 'Zilzil Tibs', category: 'Tibs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Strips of beef with jalapeños', tags: ['Spicy'], serves: '1 person', prep_time: 20 },
      { name: 'Tibs Firfir', category: 'Tibs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Tibs mixed with shredded injera', tags: ['Traditional'], serves: '1 person', prep_time: 22 },
      { name: 'Special Tibs', category: 'Tibs', image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=300&h=300&fit=crop', description: 'Premium beef tibs with herbs', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 25 },
      
      // Vegetarian Platters
      { name: 'Yatakilt Alicha', category: 'Vegetarian Platters', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Cabbage, carrots, and potatoes', tags: ['Vegetarian', 'Mild'], serves: '1 person', prep_time: 25 },
      { name: 'Misir Wat', category: 'Vegetarian Platters', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Spicy red lentil stew', tags: ['Vegetarian', 'Spicy', 'Popular'], serves: '1 person', prep_time: 35 },
      { name: 'Gomen', category: 'Vegetarian Platters', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Sautéed collard greens', tags: ['Vegetarian', 'Healthy'], serves: '1 person', prep_time: 20 },
      { name: 'Shiro', category: 'Vegetarian Platters', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Chickpea flour stew', tags: ['Vegetarian', 'Popular'], serves: '1 person', prep_time: 25 },
      { name: 'Kik Alicha', category: 'Vegetarian Platters', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Mild yellow split pea stew', tags: ['Vegetarian', 'Mild'], serves: '1 person', prep_time: 30 },
      { name: 'Azifa', category: 'Vegetarian Platters', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Green lentil salad', tags: ['Vegetarian', 'Fresh'], serves: '1 person', prep_time: 15 },
      { name: 'Vegetarian Combo', category: 'Vegetarian Platters', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Assortment of vegetarian dishes', tags: ['Vegetarian', 'Popular', 'Sharing'], serves: '2 people', prep_time: 40 },
      { name: 'Beyaynetu', category: 'Vegetarian Platters', image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&h=300&fit=crop', description: 'Fasting platter with variety of veggies', tags: ['Vegetarian', 'Traditional'], serves: '2 people', prep_time: 45 },
      
      // Ethiopian Coffee
      { name: 'Ethiopian Coffee Ceremony', category: 'Ethiopian Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Traditional coffee ceremony experience', tags: ['Beverage', 'Traditional', 'Popular'], serves: '2-3 people', prep_time: 30 },
      { name: 'Buna (Ethiopian Coffee)', category: 'Ethiopian Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Fresh roasted Ethiopian coffee', tags: ['Beverage', 'Classic'], serves: '1 person', prep_time: 10 },
      { name: 'Spiced Coffee', category: 'Ethiopian Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Coffee with cardamom and cinnamon', tags: ['Beverage'], serves: '1 person', prep_time: 10 },
      { name: 'Coffee with Butter', category: 'Ethiopian Coffee', image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&h=300&fit=crop', description: 'Traditional coffee with spiced butter', tags: ['Beverage', 'Traditional'], serves: '1 person', prep_time: 12 },
      { name: 'Tej', category: 'Ethiopian Coffee', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Ethiopian honey wine', tags: ['Beverage', 'Alcoholic'], serves: '1 person', prep_time: 5 },
      { name: 'Tella', category: 'Ethiopian Coffee', image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=300&h=300&fit=crop', description: 'Traditional Ethiopian beer', tags: ['Beverage', 'Alcoholic'], serves: '1 person', prep_time: 5 },
    ]
  },
  brazilian: {
    name: 'Brazilian',
    flag: '🇧🇷',
    items: [
      // Churrasco
      { name: 'Picanha', category: 'Churrasco', image: 'https://images.unsplash.com/photo-1558030006-450675393462?w=300&h=300&fit=crop', description: 'Premium top sirloin cap, charcoal grilled', tags: ['Premium', 'Popular', 'Classic'], serves: '2 people', prep_time: 25 },
      { name: 'Costela', category: 'Churrasco', image: 'https://images.unsplash.com/photo-1558030006-450675393462?w=300&h=300&fit=crop', description: 'Slow-roasted beef ribs', tags: ['Premium'], serves: '2 people', prep_time: 180 },
      { name: 'Fraldinha', category: 'Churrasco', image: 'https://images.unsplash.com/photo-1558030006-450675393462?w=300&h=300&fit=crop', description: 'Grilled flank steak', tags: ['Popular'], serves: '2 people', prep_time: 20 },
      { name: 'Alcatra', category: 'Churrasco', image: 'https://images.unsplash.com/photo-1558030006-450675393462?w=300&h=300&fit=crop', description: 'Top sirloin steak', tags: ['Classic'], serves: '1 person', prep_time: 18 },
      { name: 'Linguiça', category: 'Churrasco', image: 'https://images.unsplash.com/photo-1558030006-450675393462?w=300&h=300&fit=crop', description: 'Brazilian pork sausage', tags: ['Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Coração de Frango', category: 'Churrasco', image: 'https://images.unsplash.com/photo-1558030006-450675393462?w=300&h=300&fit=crop', description: 'Grilled chicken hearts', tags: ['Traditional'], serves: '1 person', prep_time: 12 },
      { name: 'Cupim', category: 'Churrasco', image: 'https://images.unsplash.com/photo-1558030006-450675393462?w=300&h=300&fit=crop', description: 'Beef hump, slow roasted', tags: ['Premium', 'Traditional'], serves: '2 people', prep_time: 120 },
      { name: 'Rodizio Platter', category: 'Churrasco', image: 'https://images.unsplash.com/photo-1558030006-450675393462?w=300&h=300&fit=crop', description: 'All-you-can-eat meat selection', tags: ['Premium', 'Sharing', 'Popular'], serves: '4 people', prep_time: 45 },
      
      // Feijoada
      { name: 'Feijoada Completa', category: 'Feijoada', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Traditional black bean stew with pork', tags: ['Classic', 'Popular'], serves: '2 people', prep_time: 180 },
      { name: 'Feijoada Light', category: 'Feijoada', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Lighter version with lean meats', tags: ['Healthy'], serves: '1 person', prep_time: 120 },
      { name: 'Feijoada Vegetariana', category: 'Feijoada', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Vegetarian black bean stew', tags: ['Vegetarian'], serves: '1 person', prep_time: 90 },
      { name: 'Feijoada Individual', category: 'Feijoada', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Single portion feijoada', tags: ['Popular'], serves: '1 person', prep_time: 60 },
      { name: 'Feijoada com Arroz', category: 'Feijoada', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Feijoada served with rice and farofa', tags: ['Classic'], serves: '1 person', prep_time: 60 },
      { name: 'Caldinho de Feijão', category: 'Feijoada', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop', description: 'Black bean soup', tags: ['Light'], serves: '1 person', prep_time: 30 },
      
      // Pao de Queijo
      { name: 'Pão de Queijo', category: 'Pao de Queijo', image: 'https://images.unsplash.com/photo-1598733868833-8efbe2ddcb97?w=300&h=300&fit=crop', description: 'Classic cheese bread balls', tags: ['Popular', 'Classic', 'Vegetarian'], serves: '6 pieces', prep_time: 25 },
      { name: 'Pão de Queijo Recheado', category: 'Pao de Queijo', image: 'https://images.unsplash.com/photo-1598733868833-8efbe2ddcb97?w=300&h=300&fit=crop', description: 'Stuffed cheese bread with requeijão', tags: ['Popular'], serves: '4 pieces', prep_time: 30 },
      { name: 'Pão de Queijo Grande', category: 'Pao de Queijo', image: 'https://images.unsplash.com/photo-1598733868833-8efbe2ddcb97?w=300&h=300&fit=crop', description: 'Large cheese bread', tags: ['Popular'], serves: '2 pieces', prep_time: 28 },
      { name: 'Pão de Queijo com Goiabada', category: 'Pao de Queijo', image: 'https://images.unsplash.com/photo-1598733868833-8efbe2ddcb97?w=300&h=300&fit=crop', description: 'Cheese bread with guava paste', tags: ['Sweet-Savory'], serves: '4 pieces', prep_time: 30 },
      { name: 'Pão de Queijo Basket', category: 'Pao de Queijo', image: 'https://images.unsplash.com/photo-1598733868833-8efbe2ddcb97?w=300&h=300&fit=crop', description: 'Basket of assorted cheese breads', tags: ['Sharing'], serves: '12 pieces', prep_time: 30 },
      { name: 'Mini Pão de Queijo', category: 'Pao de Queijo', image: 'https://images.unsplash.com/photo-1598733868833-8efbe2ddcb97?w=300&h=300&fit=crop', description: 'Bite-sized cheese bread', tags: ['Snack'], serves: '10 pieces', prep_time: 20 },
      
      // Acai Bowls
      { name: 'Açaí na Tigela', category: 'Acai Bowls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Classic açaí bowl with granola and banana', tags: ['Healthy', 'Popular', 'Classic'], serves: '1 person', prep_time: 10 },
      { name: 'Açaí com Morango', category: 'Acai Bowls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Açaí with fresh strawberries', tags: ['Healthy', 'Popular'], serves: '1 person', prep_time: 10 },
      { name: 'Açaí Tropical', category: 'Acai Bowls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Açaí with mango, coconut, and passion fruit', tags: ['Healthy'], serves: '1 person', prep_time: 12 },
      { name: 'Açaí Power', category: 'Acai Bowls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Açaí with protein, peanut butter, and banana', tags: ['Healthy', 'Protein'], serves: '1 person', prep_time: 12 },
      { name: 'Açaí Premium', category: 'Acai Bowls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Loaded with all toppings', tags: ['Premium', 'Popular'], serves: '1 person', prep_time: 15 },
      { name: 'Açaí com Nutella', category: 'Acai Bowls', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Açaí with Nutella drizzle', tags: ['Sweet', 'Popular'], serves: '1 person', prep_time: 10 },
      
      // Coxinha
      { name: 'Coxinha de Frango', category: 'Coxinha', image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=300&h=300&fit=crop', description: 'Classic chicken croquette', tags: ['Popular', 'Classic'], serves: '2 pieces', prep_time: 15 },
      { name: 'Coxinha de Catupiry', category: 'Coxinha', image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=300&h=300&fit=crop', description: 'Chicken with creamy cheese', tags: ['Popular'], serves: '2 pieces', prep_time: 15 },
      { name: 'Coxinha de Carne Seca', category: 'Coxinha', image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=300&h=300&fit=crop', description: 'Dried beef croquette', tags: ['Traditional'], serves: '2 pieces', prep_time: 18 },
      { name: 'Coxinha Vegana', category: 'Coxinha', image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=300&h=300&fit=crop', description: 'Vegan jackfruit croquette', tags: ['Vegan'], serves: '2 pieces', prep_time: 18 },
      { name: 'Coxinha Party Pack', category: 'Coxinha', image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=300&h=300&fit=crop', description: 'Assorted mini coxinhas', tags: ['Sharing', 'Party'], serves: '12 pieces', prep_time: 25 },
      { name: 'Kibe', category: 'Coxinha', image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=300&h=300&fit=crop', description: 'Brazilian-style kibbeh', tags: ['Popular'], serves: '2 pieces', prep_time: 15 },
      { name: 'Bolinha de Queijo', category: 'Coxinha', image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=300&h=300&fit=crop', description: 'Fried cheese balls', tags: ['Vegetarian', 'Popular'], serves: '4 pieces', prep_time: 12 },
      { name: 'Risoles', category: 'Coxinha', image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=300&h=300&fit=crop', description: 'Shrimp or chicken pastry', tags: ['Popular'], serves: '2 pieces', prep_time: 15 },
      
      // Brazilian Desserts
      { name: 'Brigadeiro', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Chocolate fudge balls', tags: ['Sweet', 'Popular', 'Classic'], serves: '6 pieces', prep_time: 20 },
      { name: 'Beijinho', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Coconut fudge balls', tags: ['Sweet', 'Popular'], serves: '6 pieces', prep_time: 20 },
      { name: 'Pudim de Leite', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Brazilian milk flan', tags: ['Sweet', 'Classic'], serves: '1 slice', prep_time: 60 },
      { name: 'Quindim', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Coconut egg custard', tags: ['Sweet', 'Traditional'], serves: '2 pieces', prep_time: 45 },
      { name: 'Romeu e Julieta', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Cheese with guava paste', tags: ['Sweet-Savory', 'Classic'], serves: '1 person', prep_time: 5 },
      { name: 'Bolo de Rolo', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Rolled cake with guava', tags: ['Sweet', 'Traditional'], serves: '1 slice', prep_time: 60 },
      { name: 'Cocada', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Coconut candy', tags: ['Sweet'], serves: '4 pieces', prep_time: 25 },
      { name: 'Paçoca', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Peanut candy', tags: ['Sweet', 'Popular'], serves: '4 pieces', prep_time: 15 },
      { name: 'Açaí com Sorvete', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&h=300&fit=crop', description: 'Açaí with ice cream', tags: ['Sweet', 'Refreshing'], serves: '1 person', prep_time: 10 },
      { name: 'Churros Brasileiro', category: 'Brazilian Desserts', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=300&h=300&fit=crop', description: 'Brazilian churros with doce de leite', tags: ['Sweet', 'Popular'], serves: '3 pieces', prep_time: 15 },
    ]
  }
};

export default function PrebuiltMenuItemsDialog({ vendorId, categories, children }) {
  const [open, setOpen] = useState(false);
  const [selectedItems, setSelectedItems] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState(null); // null = show all, string = show specific category
  const queryClient = useQueryClient();

  // Fetch admin's bulk products
  const { data: adminProducts = [] } = useQuery({
    queryKey: ['admin-prebuilt-products'],
    queryFn: () => base44.entities.PrebuiltProduct.filter({ is_active: true }, '-created_date', 1000),
    staleTime: 5 * 60 * 1000
  });

  // Build admin library from prebuilt products
  const adminLibrary = {
    name: 'Admin Library',
    flag: '⭐',
    items: adminProducts.map(product => ({
      name: product.product_name,
      category: product.category,
      image: product.image_url || 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&h=300&fit=crop',
      description: product.description || '',
      tags: ['Admin Import'],
      serves: '',
      prep_time: 15,
      admin_price: product.price
    }))
  };

  // Load admin-customized cuisines if available
  const savedCuisines = localStorage.getItem('admin_cuisine_data');
  const baseCuisineData = savedCuisines ? JSON.parse(savedCuisines) : CUISINE_MENU_ITEMS;
  
  // Combine admin library with other cuisines
  const cuisineData = adminProducts.length > 0 
    ? { admin_library: adminLibrary, ...baseCuisineData }
    : baseCuisineData;
  
  const cuisineKeys = Object.keys(cuisineData);
  
  // Set initial cuisine to first available (pakistani if admin_library doesn't exist)
  const [activeCuisine, setActiveCuisine] = useState(cuisineKeys[0] || 'pakistani');

  const { effectiveUser } = useEffectiveVendor();

  const importMutation = useMutation({
    mutationFn: async (items) => {
      const itemsToCreate = items.map(item => {
        // Find matching category in vendor's categories
        const matchingCategory = categories.find(cat => 
          cat.name.toLowerCase().includes(item.category.toLowerCase()) ||
          item.category.toLowerCase().includes(cat.name.toLowerCase())
        );
        
        return {
          vendor_id: vendorId,
          category_id: matchingCategory?.id || categories[0]?.id || '',
          name: item.name,
          description: item.description,
          image_url: item.image,
          base_price: item.admin_price || 0, // Use admin price if from admin library, otherwise 0
          is_available: true,
          is_featured: item.tags?.includes('Popular') || false,
          tags: item.tags || [],
          serves: item.serves || '',
          preparation_time: item.prep_time || 15
        };
      });
      
      // Update import count for admin products
      const adminProductNames = items
        .filter(item => item.cuisine === 'admin_library')
        .map(item => item.name);
      
      if (adminProductNames.length > 0) {
        for (const productName of adminProductNames) {
          const product = adminProducts.find(p => p.product_name === productName);
          if (product) {
            // Best-effort analytics counter. PrebuiltProduct is admin-write, so a
            // vendor bumping import_count is expected to be blocked by RLS —
            // never let that fail the actual menu import.
            try {
              await base44.entities.PrebuiltProduct.update(product.id, {
                import_count: (product.import_count || 0) + 1
              });
            } catch { /* counter is best-effort */ }
          }
        }
      }
      
      return base44.entities.MenuItem.bulkCreate(itemsToCreate);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['menu-items'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-menu-items'] });
      setSelectedItems([]);
      setOpen(false);
      toast.success(`Successfully imported ${selectedItems.length} items! Don't forget to set prices for each item.`);
    },
    onError: (error) => {
      toast.error('Failed to import items: ' + error.message);
    }
  });

  const toggleItem = (item) => {
    const itemKey = `${activeCuisine}-${item.name}`;
    setSelectedItems(prev => {
      if (prev.find(i => `${i.cuisine}-${i.name}` === itemKey)) {
        return prev.filter(i => `${i.cuisine}-${i.name}` !== itemKey);
      }
      return [...prev, { ...item, cuisine: activeCuisine }];
    });
  };

  const selectAllInCategory = (categoryName) => {
    const cuisine = cuisineData[activeCuisine];
    const categoryItems = cuisine.items.filter(item => item.category === categoryName);
    const allSelected = categoryItems.every(item => 
      selectedItems.find(i => `${i.cuisine}-${i.name}` === `${activeCuisine}-${item.name}`)
    );
    
    if (allSelected) {
      setSelectedItems(prev => prev.filter(i => 
        !(i.cuisine === activeCuisine && categoryItems.find(ci => ci.name === i.name))
      ));
    } else {
      const newItems = categoryItems
        .filter(item => !selectedItems.find(i => `${i.cuisine}-${i.name}` === `${activeCuisine}-${item.name}`))
        .map(item => ({ ...item, cuisine: activeCuisine }));
      setSelectedItems(prev => [...prev, ...newItems]);
    }
  };

  const handleImport = async () => {
    if (selectedItems.length === 0) {
      toast.info('Please select at least one item to import');
      return;
    }
    if (categories.length === 0) {
      toast.info('Please create at least one category first before importing items');
      return;
    }

    // Fail loudly if no vendor account is selected.
    try { vendorScope(vendorId); } catch (e) { toast.error(e.message); return; }

    // Check package limits for Starter (free) users — use the EFFECTIVE vendor's
    // plan, not the session user's, so admin impersonation is still capped.
    try {
      const currentUser = effectiveUser;
      const existingItems = await base44.entities.MenuItem.filter({ vendor_id: vendorId });
      
      if (normalizePackage(currentUser.subscription_package) === 'starter') {
        const totalAfterImport = existingItems.length + selectedItems.length;
        if (totalAfterImport > 10) {
          toast.info(`Starter plan limit: You can have up to 10 menu items.\n\nCurrent items: ${existingItems.length}\nTrying to import: ${selectedItems.length}\nTotal would be: ${totalAfterImport}\n\nPlease upgrade to Standard for unlimited items.`);
          return;
        }
      }
    } catch (error) {
      console.error('Failed to check package limits:', error);
    }

    importMutation.mutate(selectedItems);
  };

  const currentCuisine = cuisineData[activeCuisine] || cuisineData[cuisineKeys[0]] || { items: [] };
  const cuisineCategories = [...new Set(currentCuisine.items.map(item => item.category))];
  
  // Reset active category when cuisine changes
  const handleCuisineChange = (cuisine) => {
    setActiveCuisine(cuisine);
    setActiveCategory(null);
  };

  const filteredItems = searchQuery 
    ? currentCuisine.items.filter(item => 
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : activeCategory
      ? currentCuisine.items.filter(item => item.category === activeCategory)
      : currentCuisine.items;

  const groupedItems = cuisineCategories.reduce((acc, category) => {
    acc[category] = filteredItems.filter(item => item.category === category);
    return acc;
  }, {});
  
  // Get category counts for the sidebar
  const categoryCounts = cuisineCategories.reduce((acc, category) => {
    acc[category] = currentCuisine.items.filter(item => item.category === category).length;
    return acc;
  }, {});

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="w-5 h-5 text-green-600" />
            Import Pre-built Menu Items
          </DialogTitle>
          <p className="text-sm text-gray-500">
            Choose items from popular cuisines. Prices are set to 0 - update them after import.
          </p>
        </DialogHeader>

        <Tabs value={activeCuisine} onValueChange={handleCuisineChange} className="mt-2 flex-1 flex flex-col min-h-0">
          <TabsList className="flex flex-wrap gap-1 p-1 bg-gray-100 h-auto mb-4">
            {cuisineKeys.map(key => {
              const cuisine = cuisineData[key];
              return (
                <TabsTrigger key={key} value={key} className="flex items-center gap-1 px-3">
                  <span>{cuisine.flag}</span>
                  <span>{cuisine.name}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>

          <div className="flex flex-1 min-h-0 gap-4">
            {/* Category Sidebar */}
            <div className="w-48 flex-shrink-0 border-r pr-3">
              <ScrollArea className="h-full">
                <div className="space-y-1">
                  <button
                    onClick={() => setActiveCategory(null)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm transition ${
                      activeCategory === null 
                        ? 'bg-green-100 text-green-800 font-medium' 
                        : 'hover:bg-gray-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>All Items</span>
                      <Badge variant="secondary" className="text-xs">{currentCuisine.items.length}</Badge>
                    </div>
                  </button>
                  {cuisineCategories.map(category => (
                    <button
                      key={category}
                      onClick={() => setActiveCategory(category)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition ${
                        activeCategory === category 
                          ? 'bg-green-100 text-green-800 font-medium' 
                          : 'hover:bg-gray-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="truncate">{category}</span>
                        <Badge variant="secondary" className="text-xs ml-1">{categoryCounts[category]}</Badge>
                      </div>
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </div>

            {/* Items Grid */}
            <ScrollArea className="flex-1 min-h-0">
              <div className="space-y-6 pr-4">
                {Object.entries(groupedItems).map(([category, items]) => {
                  if (items.length === 0) return null;
                  const allSelected = items.every(item => 
                    selectedItems.find(i => `${i.cuisine}-${i.name}` === `${activeCuisine}-${item.name}`)
                  );
                  
                  return (
                    <div key={category}>
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-semibold text-gray-800">{category}</h3>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => selectAllInCategory(category)}
                          className="text-xs"
                        >
                          {allSelected ? 'Deselect All' : 'Select All'}
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {items.map((item) => {
                        const isSelected = selectedItems.find(
                          i => `${i.cuisine}-${i.name}` === `${activeCuisine}-${item.name}`
                        );
                        return (
                          <div
                            key={item.name}
                            onClick={() => toggleItem(item)}
                            className={`relative cursor-pointer rounded-lg border-2 overflow-hidden transition-all ${
                              isSelected 
                                ? 'border-green-500 ring-2 ring-green-200' 
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            {isSelected && (
                              <div className="absolute top-2 right-2 z-10 bg-green-500 text-white rounded-full p-1">
                                <Check className="w-3 h-3" />
                              </div>
                            )}
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-full h-24 object-cover"
                            />
                            <div className="p-2">
                              <h4 className="font-medium text-sm truncate">{item.name}</h4>
                              <p className="text-xs text-gray-500 line-clamp-2 mt-1">{item.description}</p>
                              <div className="flex flex-wrap gap-1 mt-2">
                                {item.tags?.slice(0, 2).map(tag => (
                                  <Badge key={tag} variant="secondary" className="text-[10px] px-1 py-0">
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        </Tabs>

        {/* Footer */}
        <div className="flex items-center justify-between pt-4 border-t mt-4">
          <Badge variant="outline" className="text-sm">
            {selectedItems.length} items selected
          </Badge>
          <Button
            onClick={handleImport}
            disabled={selectedItems.length === 0 || importMutation.isPending}
            className="bg-green-600 hover:bg-green-700"
          >
            {importMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <Package className="w-4 h-4 mr-2" />
                Import {selectedItems.length} Items
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}