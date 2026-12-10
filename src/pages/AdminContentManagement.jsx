import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState, useEffect } from 'react';
import { PLANS } from '@/lib/plans';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  ArrowLeft, Save, Image, Video, Type, DollarSign,
  Plus, Trash2, Edit2, GripVertical, Crown, Check, X,
  Loader2, Eye, MessageCircle, Users, Footprints, Phone, MapPin, Layout,
  HelpCircle, ChevronUp, ChevronDown, Sparkles, Facebook, Search, Store, Star, Shield, Headphones
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const DEFAULT_HERO = {
  hero_headline: "Launch Your Restaurant's Official App in Less Than an Hour",
  hero_headline_size: "h1",
  hero_static_text: "Launch Your Restaurant's App",
  hero_rotating_words: ["Your Brand", "Your App", "Your Control", "Your Success"],
  hero_subheadline: "No coding. No waiting. No hidden fees.",
  hero_description: "We provide the technology so you can focus on the food. Get a stunning, branded ordering system that gives you full control over payments and customer data.",
  hero_cta_text: "Build My App Now",
  hero_cta_url: "",
  hero_cta_secondary_text: "View Demo Store",
  hero_cta_secondary_url: "",
  hero_image_url: "https://images.unsplash.com/photo-1600565193348-f74bd3c7ccdf?w=800&q=80",
  hero_video_url: "",
  hero_badge_text: "✨ 50% OFF Limited Time",
  hero_stats: [
    { value: "500+", label: "Active Restaurants" },
    { value: "50K+", label: "Orders Processed" },
    { value: "99.9%", label: "Uptime" },
    { value: "24/7", label: "Support" }
  ]
};

const DEFAULT_FEATURES = [
  { title: 'Core Features', icon: 'Store', color: 'purple', items: ['Digital Menu', 'QR Code Generator', 'Store Settings', 'WhatsApp Integration'] },
  { title: 'Order Management', icon: 'ShoppingBag', color: 'blue', items: ['Order Dashboard', 'Order Status Updates', 'Order Notifications', 'Order History'] },
  { title: 'POS & Payments', icon: 'Receipt', color: 'pink', items: ['Point of Sale', 'Multiple Terminals', 'Cash Drawer', 'Receipt Printing'] },
  { title: 'Kitchen & Operations', icon: 'ChefHat', color: 'orange', items: ['Kitchen Display System', 'Table Management', 'QR Table Ordering', 'Order Sections'] },
  { title: 'Delivery & Logistics', icon: 'Truck', color: 'teal', items: ['Delivery Zone Setup', 'Rider Management', 'Rider Tracking', 'Delivery Analytics'] },
  { title: 'Staff & HR', icon: 'UserCog', color: 'cyan', items: ['Staff Management', 'Role Permissions', 'Payroll Management', 'Activity Logging'] },
  { title: 'Marketing & CRM', icon: 'Users', color: 'green', items: ['Customer Database', 'Coupon System', 'Loyalty Program', 'Customer Insights'] },
  { title: 'Back Office', icon: 'FileText', color: 'indigo', items: ['Accounting', 'Inventory Management', 'Reports Dashboard', 'Analytics'] },
  { title: 'Customization', icon: 'Palette', color: 'rose', items: ['Design Studio', 'PWA Mobile App', 'Custom Branding', 'Banner Management'] },
];

const DEFAULT_FAQ = [
  { question: "What is OrderFlow?", answer: "OrderFlow is an all-in-one digital ordering platform that helps restaurants create their own branded online menu and ordering system. Launch your app in minutes with no coding required." },
  { question: "How does OrderFlow work with WhatsApp?", answer: "We use WhatsApp's official 'Click-to-Chat' feature. When customers place orders, they can instantly connect with you via WhatsApp with pre-filled order details. It's seamless and free!" },
  { question: "Is WhatsApp integration legal?", answer: "Yes, 100% legal! We use WhatsApp's official 'Click-to-Chat' feature where customers initiate the conversation by clicking a link. This is fully compliant with WhatsApp's terms of service. You're not sending unsolicited messages — customers choose to contact you, making it completely legal and spam-free." },
  { question: "What subscription plans does OrderFlow offer?", answer: "We offer 4 plans: Standard (Free), Standard Plus, Prime, and Prime Plus. Each plan unlocks more features like Design Studio, POS, Kitchen Display, and more. Start free and upgrade as you grow." },
  { question: "Can my store accept credit cards and other payment methods?", answer: "Yes! OrderFlow supports multiple payment methods including Cash on Delivery, Card on Delivery, Interac e-Transfer, Square card payments, and more. Configure what works best for your business." },
  { question: "Is OrderFlow available in my country?", answer: "OrderFlow is available worldwide! We support multiple currencies including PKR, USD, EUR, GBP, AED, SAR, and CAD. Your customers can order from anywhere." },
  { question: "Can I cancel my subscription plan anytime?", answer: "Yes, you can cancel anytime with no hidden fees. You'll retain access until the end of your billing period, and you can always export your data." }
];

const DEFAULT_BUSINESS_TYPES = [
  {
    title: "Restaurants",
    description: "Full-service dining with complete POS",
    image_url: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=800&q=80"
  },
  {
    title: "Cafe",
    description: "Coffee shops and quick-service cafes",
    image_url: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=800&q=80"
  },
  {
    title: "Home Chef",
    description: "Home-based food businesses",
    image_url: "https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=800&q=80"
  },
  {
    title: "Food Truck",
    description: "Mobile food vendors on the go",
    image_url: "https://images.unsplash.com/photo-1565123409695-7b5ef63a2efb?w=800&q=80"
  }
];

const DEFAULT_SECTIONS = {
  // Data Ownership Section
  data_section_title: "Your Data. Your Customers. Your Goldmine.",
  data_section_subtitle: "Stop using third party delivery apps. With OrderFlow, you don't just get an order; you get a relationship.",
  data_cards: [
    { icon: "Users", title: "Build Your Own Database", description: "Automatically capture names, emails, and phone numbers with every order. This is data you own, forever." },
    { icon: "Star", title: "Know Their Favorites", description: "See exactly who orders what and when. Use these insights to craft menus that sell out." },
    { icon: "FileText", title: "Total Export Freedom", description: "Your data is yours to keep. Download your customer list anytime to use in your favorite tools." },
    { icon: "MessageCircle", title: "Instant Re-Engagement", description: "Send branded email blasts or SMS updates to your entire customer base in seconds." },
    { icon: "Gift", title: "Automated Loyalty", description: "Reward your VIPs without lifting a finger. Set up automated discounts for repeat customers to keep them hooked." },
    { icon: "Bell", title: "Push Perfection", description: "Launching a new dish? Send a direct push notification to your customers' phones and watch the orders roll in." }
  ],

  // Testimonials Section
  show_testimonials: true,
  testimonials_title: "What Our Customers Say",
  testimonials_subtitle: "Join hundreds of satisfied restaurant owners",
  testimonials: [
    { name: "Ahmed Khan", business: "Khan's BBQ House", rating: 5, text: "OrderFlow transformed our business. We went from pen and paper to a fully digital system in one day!", image: "" },
    { name: "Sarah Ali", business: "Cafe Delights", rating: 5, text: "The best investment we made. Our orders increased by 40% in the first month!", image: "" },
    { name: "Muhammad Rashid", business: "Spice Kitchen", rating: 5, text: "Easy to use and our customers love the QR ordering. Highly recommend!", image: "" }
  ],

  // Trust Badges Section
  show_trust_badges: true,
  trust_badges_title: "Trusted By",
  trust_badges: [
    { name: "500+ Restaurants", icon: "Store" },
    { name: "99.9% Uptime", icon: "Shield" },
    { name: "24/7 Support", icon: "Headphones" },
    { name: "Secure Payments", icon: "Lock" }
  ],
  
  // WhatsApp Section
  whatsapp_section_title: "Connect Instantly with WhatsApp Click-to-Chat",
  whatsapp_section_description: "WhatsApp is the world's most popular messaging app with over 2 billion users. Leverage its power to communicate directly with your customers — no app downloads, no complicated setups, just instant connection.",
  whatsapp_features: [
    { title: "Instant Customer Engagement", description: "Customers can reach you with a single tap. No forms, no waiting — just real-time conversations that build trust and loyalty." },
    { title: "100% Free Communication", description: "Say goodbye to SMS costs and expensive call centers. WhatsApp messages are free for both you and your customers." },
    { title: "Faster Order Updates", description: "Send order confirmations, delivery updates, and special offers directly to customers' phones with 98% open rates." },
    { title: "Personal Touch at Scale", description: "Build genuine relationships with personalized messages. Customers feel valued when they can chat directly with you." }
  ],
  
  // Launch Steps
  launch_steps: [
    { step: "1", title: "Set Up Your Store", description: "Add your restaurant details, logo, and configure your settings." },
    { step: "2", title: "Add Your Menu", description: "Upload your menu items with photos, prices, and customization options." },
    { step: "3", title: "Go Live", description: "Share your QR code or link and start receiving orders instantly." }
  ],
  
  // CTA Section
  cta_title: "Ready to Transform Your Restaurant?",
  cta_description: "Join hundreds of restaurants already using OrderFlow to grow their business.",
  cta_button_text: "Start Your Free Trial",
  
  // Contact Section
  contact_title: "Need Help?",
  contact_description: "Our team is here to help you get started",
  whatsapp_support_number: "12345293161",
  
  // Footer
  footer_description: "OrderFlow empowers restaurants with powerful digital ordering solutions. Launch your own branded app, manage orders seamlessly, and grow your business with our all-in-one platform.",
  footer_address: "305 Spence Ave, Hawkesbury, Ontario K6A 3A4, Canada",
  footer_phone: "+1 234 529 3161"
};

// Seeded from the canonical PLANS object so the CMS-managed packages can never
// drift from published pricing. The previous seed offered a "Standard Plus" plan
// at CAD 2,000 / 12,000 — a price that does not exist on any published surface.
const DEFAULT_PACKAGES = PLANS.map((p) => ({
  name: p.name,
  key: p.key,
  price_monthly: p.priceMonthly,
  price_yearly: p.annualTotal,
  description: p.description,
  badge: p.badge,
  is_popular: p.isPopular,
  features: p.features,
}));

export default function AdminContentManagement() {
  const [user, setUser] = useState(null);
  const [heroForm, setHeroForm] = useState(DEFAULT_HERO);
  const [packages, setPackages] = useState(DEFAULT_PACKAGES);
  const [sectionsForm, setSectionsForm] = useState(DEFAULT_SECTIONS);
  const [faqList, setFaqList] = useState(DEFAULT_FAQ);
  const [featuresList, setFeaturesList] = useState(DEFAULT_FEATURES);
  const [businessTypes, setBusinessTypes] = useState(DEFAULT_BUSINESS_TYPES);
  const [businessSectionTitle, setBusinessSectionTitle] = useState("Built for Local Business");
  const [businessSectionSubtitle, setBusinessSectionSubtitle] = useState("From restaurants and cafes to food trucks, we help local food businesses grow online.");
  const [uploading, setUploading] = useState(false);
  const [editingPackageIndex, setEditingPackageIndex] = useState(null);
  const [showPackageDialog, setShowPackageDialog] = useState(false);
  const [packageForm, setPackageForm] = useState(null);
  const [editingFaqIndex, setEditingFaqIndex] = useState(null);
  const [faqForm, setFaqForm] = useState({ question: '', answer: '' });
  const [showFaqDialog, setShowFaqDialog] = useState(false);
  const [editingFeatureIndex, setEditingFeatureIndex] = useState(null);
  const [featureForm, setFeatureForm] = useState({ icon: 'Store', title: '', description: '', image_url: '' });
  const [showFeatureDialog, setShowFeatureDialog] = useState(false);
  const [editingBusinessIndex, setEditingBusinessIndex] = useState(null);
  const [businessForm, setBusinessForm] = useState({ title: '', description: '', image_url: '' });
  const [showBusinessDialog, setShowBusinessDialog] = useState(false);
  const [editingDataCardIndex, setEditingDataCardIndex] = useState(null);
  const [dataCardForm, setDataCardForm] = useState({ icon: 'Users', title: '', description: '' });
  const [showDataCardDialog, setShowDataCardDialog] = useState(false);
  const [editingWhatsappFeatureIndex, setEditingWhatsappFeatureIndex] = useState(null);
  const [whatsappFeatureForm, setWhatsappFeatureForm] = useState({ title: '', description: '' });
  const [showWhatsappFeatureDialog, setShowWhatsappFeatureDialog] = useState(false);
  const [facebookPixelId, setFacebookPixelId] = useState('');
  const [seoSettings, setSeoSettings] = useState({
    seo_home_title: '',
    seo_home_description: '',
    seo_home_keywords: '',
    seo_pricing_title: '',
    seo_pricing_description: '',
    seo_pricing_keywords: '',
    seo_og_image: ''
  });
  const [testimonialsForm, setTestimonialsForm] = useState({
    show_testimonials: true,
    testimonials_title: '',
    testimonials_subtitle: '',
    testimonials: []
  });
  const [editingTestimonialIndex, setEditingTestimonialIndex] = useState(null);
  const [testimonialForm, setTestimonialForm] = useState({ name: '', business: '', rating: 5, text: '', image: '' });
  const [showTestimonialDialog, setShowTestimonialDialog] = useState(false);
  const [trustBadgesForm, setTrustBadgesForm] = useState({
    show_trust_badges: true,
    trust_badges_title: '',
    trust_badges: []
  });
  const [editingBadgeIndex, setEditingBadgeIndex] = useState(null);
  const [badgeForm, setBadgeForm] = useState({ name: '', icon: 'Store' });
  const [showBadgeDialog, setShowBadgeDialog] = useState(false);
  const [customerLogosForm, setCustomerLogosForm] = useState({
    show_customer_logos: true,
    customer_logos_title: '',
    customer_logos: []
  });
  const [editingLogoIndex, setEditingLogoIndex] = useState(null);
  const [logoForm, setLogoForm] = useState({ name: '', logo_url: '' });
  const [showLogoDialog, setShowLogoDialog] = useState(false);
  const [supportForm, setSupportForm] = useState({
    show_support_section: true,
    support_section_title: '',
    support_section_subtitle: '',
    support_cards: []
  });
  const [editingSupportCardIndex, setEditingSupportCardIndex] = useState(null);
  const [supportCardForm, setSupportCardForm] = useState({ icon: 'Headphones', title: '', value: '', description: '' });
  const [showSupportCardDialog, setShowSupportCardDialog] = useState(false);
  
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    const loadUser = async () => {
      try {
        const currentUser = await base44.auth.me();
        if (currentUser.role !== 'admin') {
          navigate(createPageUrl('VendorDashboard'));
          return;
        }
        setUser(currentUser);
      } catch (error) {
        base44.auth.redirectToLogin();
      }
    };
    loadUser();
  }, [navigate]);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['platform-settings'],
    queryFn: async () => {
      const results = await base44.entities.PlatformSettings.filter({ setting_key: 'main' });
      return results[0] || null;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000
  });

  useEffect(() => {
    if (settings) {
      // Always load hero data from settings (use defaults for missing fields)
      setHeroForm({
        hero_headline: settings.hero_headline || DEFAULT_HERO.hero_headline,
        hero_headline_size: settings.hero_headline_size || DEFAULT_HERO.hero_headline_size,
        hero_static_text: settings.hero_static_text || DEFAULT_HERO.hero_static_text,
        hero_rotating_words: settings.hero_rotating_words || DEFAULT_HERO.hero_rotating_words,
        hero_subheadline: settings.hero_subheadline || DEFAULT_HERO.hero_subheadline,
        hero_description: settings.hero_description || DEFAULT_HERO.hero_description,
        hero_cta_text: settings.hero_cta_text || DEFAULT_HERO.hero_cta_text,
        hero_cta_url: settings.hero_cta_url || DEFAULT_HERO.hero_cta_url,
        hero_cta_secondary_text: settings.hero_cta_secondary_text || DEFAULT_HERO.hero_cta_secondary_text,
        hero_cta_secondary_url: settings.hero_cta_secondary_url || DEFAULT_HERO.hero_cta_secondary_url,
        hero_image_url: settings.hero_image_url || DEFAULT_HERO.hero_image_url,
        hero_video_url: settings.hero_video_url || "",
        hero_badge_text: settings.hero_badge_text || DEFAULT_HERO.hero_badge_text,
        hero_stats: settings.hero_stats || DEFAULT_HERO.hero_stats
      });
      if (settings.packages && settings.packages.length > 0) {
        setPackages(settings.packages);
      }
      // Load FAQ data
      if (settings.faq_list && settings.faq_list.length > 0) {
        setFaqList(settings.faq_list);
      }
      // Load Features data
      if (settings.features_list && settings.features_list.length > 0) {
        setFeaturesList(settings.features_list);
      }
      // Load Business Types
      if (settings.business_types && settings.business_types.length > 0) {
        setBusinessTypes(settings.business_types);
      }
      if (settings.business_section_title) {
        setBusinessSectionTitle(settings.business_section_title);
      }
      if (settings.business_section_subtitle) {
        setBusinessSectionSubtitle(settings.business_section_subtitle);
      }
      // Load Facebook Pixel
      if (settings.facebook_pixel_id) {
        setFacebookPixelId(settings.facebook_pixel_id);
      }
      // Load SEO settings
      setSeoSettings({
        seo_home_title: settings.seo_home_title || '',
        seo_home_description: settings.seo_home_description || '',
        seo_home_keywords: settings.seo_home_keywords || '',
        seo_pricing_title: settings.seo_pricing_title || '',
        seo_pricing_description: settings.seo_pricing_description || '',
        seo_pricing_keywords: settings.seo_pricing_keywords || '',
        seo_og_image: settings.seo_og_image || ''
      });
      // Load sections data
      setSectionsForm({
        data_section_title: settings.data_section_title || DEFAULT_SECTIONS.data_section_title,
        data_section_subtitle: settings.data_section_subtitle || DEFAULT_SECTIONS.data_section_subtitle,
        data_cards: settings.data_cards || DEFAULT_SECTIONS.data_cards,
        whatsapp_section_title: settings.whatsapp_section_title || DEFAULT_SECTIONS.whatsapp_section_title,
        whatsapp_section_description: settings.whatsapp_section_description || DEFAULT_SECTIONS.whatsapp_section_description,
        whatsapp_section_video: settings.whatsapp_section_video || '',
        whatsapp_features: settings.whatsapp_features || DEFAULT_SECTIONS.whatsapp_features,
        launch_steps: settings.launch_steps || DEFAULT_SECTIONS.launch_steps,
        cta_title: settings.cta_title || DEFAULT_SECTIONS.cta_title,
        cta_description: settings.cta_description || DEFAULT_SECTIONS.cta_description,
        cta_button_text: settings.cta_button_text || DEFAULT_SECTIONS.cta_button_text,
        contact_title: settings.contact_title || DEFAULT_SECTIONS.contact_title,
        contact_description: settings.contact_description || DEFAULT_SECTIONS.contact_description,
        whatsapp_support_number: settings.whatsapp_support_number || DEFAULT_SECTIONS.whatsapp_support_number,
        footer_description: settings.footer_description || DEFAULT_SECTIONS.footer_description,
        footer_address: settings.footer_address || DEFAULT_SECTIONS.footer_address,
        footer_phone: settings.footer_phone || DEFAULT_SECTIONS.footer_phone
      });
      // Load testimonials
      setTestimonialsForm({
        show_testimonials: settings.show_testimonials ?? DEFAULT_SECTIONS.show_testimonials,
        testimonials_title: settings.testimonials_title || DEFAULT_SECTIONS.testimonials_title,
        testimonials_subtitle: settings.testimonials_subtitle || DEFAULT_SECTIONS.testimonials_subtitle,
        testimonials: settings.testimonials || DEFAULT_SECTIONS.testimonials
      });
      // Load trust badges
      setTrustBadgesForm({
        show_trust_badges: settings.show_trust_badges ?? DEFAULT_SECTIONS.show_trust_badges,
        trust_badges_title: settings.trust_badges_title || DEFAULT_SECTIONS.trust_badges_title,
        trust_badges: settings.trust_badges || DEFAULT_SECTIONS.trust_badges
      });
      // Load customer logos
      setCustomerLogosForm({
        show_customer_logos: settings.show_customer_logos ?? true,
        customer_logos_title: settings.customer_logos_title || 'Trusted by Restaurant Brands',
        customer_logos: settings.customer_logos || []
      });
      // Load support section
      setSupportForm({
        show_support_section: settings.show_support_section ?? true,
        support_section_title: settings.support_section_title || "We've Got Your Back",
        support_section_subtitle: settings.support_section_subtitle || "Your success is our priority. Count on world-class support and security.",
        support_cards: settings.support_cards || [
          { icon: 'Headphones', title: '24/7 Support', value: 'Always Here', description: 'Live chat & phone support anytime' },
          { icon: 'Clock', title: 'Quick Response', value: '<5 min', description: 'Average response time' },
          { icon: 'Shield', title: 'Bank-Level Security', value: '256-bit SSL', description: 'Your data is encrypted & safe' },
          { icon: 'CheckCircle', title: 'Uptime Guarantee', value: '99.9%', description: 'Reliable & always online' }
        ]
      });
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (settings?.id) {
        return base44.entities.PlatformSettings.update(settings.id, data);
      } else {
        return base44.entities.PlatformSettings.create({ setting_key: 'main', ...data });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-settings'] });
      queryClient.invalidateQueries({ queryKey: ['home-platform-settings'] });
      toast.success('Settings saved successfully!');
    },
    onError: (error) => {
      toast.error('Failed to save: ' + error.message);
    }
  });

  const handleImageUpload = async (e, field) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      if (field === 'feature_video_temp') {
        setFeatureForm(prev => ({ ...prev, video: file_url, screenshot: '' }));
      } else {
        setHeroForm(prev => ({ ...prev, [field]: file_url }));
      }
    } catch (error) {
      toast.error('Failed to upload: ' + error.message);
    }
    setUploading(false);
  };

  const handleFeatureScreenshotUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setFeatureForm(prev => ({ ...prev, screenshot: file_url }));
      toast.success('Screenshot uploaded successfully!');
    } catch (error) {
      toast.error('Failed to upload screenshot: ' + error.message);
    }
    setUploading(false);
  };

  const handleSaveHero = () => {
    saveMutation.mutate(heroForm);
  };

  const handleSavePackages = () => {
    saveMutation.mutate({ packages });
  };

  const handleSaveSections = () => {
    saveMutation.mutate(sectionsForm);
  };

  const updateDataCard = (index, field, value) => {
    const updated = [...sectionsForm.data_cards];
    updated[index] = { ...updated[index], [field]: value };
    setSectionsForm({ ...sectionsForm, data_cards: updated });
  };

  const handleAddDataCard = () => {
    setEditingDataCardIndex(null);
    setDataCardForm({ icon: 'Users', title: '', description: '' });
    setShowDataCardDialog(true);
  };

  const handleEditDataCard = (index) => {
    setEditingDataCardIndex(index);
    setDataCardForm({ ...sectionsForm.data_cards[index] });
    setShowDataCardDialog(true);
  };

  const handleSaveDataCard = () => {
    if (!dataCardForm.title || !dataCardForm.title.trim() || !dataCardForm.description || !dataCardForm.description.trim()) {
      toast.info('Please fill in both title and description');
      return;
    }
    if (editingDataCardIndex !== null) {
      const updated = [...sectionsForm.data_cards];
      updated[editingDataCardIndex] = dataCardForm;
      setSectionsForm({ ...sectionsForm, data_cards: updated });
    } else {
      setSectionsForm({ ...sectionsForm, data_cards: [...sectionsForm.data_cards, dataCardForm] });
    }
    setShowDataCardDialog(false);
    setDataCardForm({ icon: 'Users', title: '', description: '' });
    setEditingDataCardIndex(null);
  };

  const handleDeleteDataCard = async (index) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Are you sure you want to delete this card?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      setSectionsForm({ 
        ...sectionsForm, 
        data_cards: sectionsForm.data_cards.filter((_, i) => i !== index) 
      });
    }
  };

  const moveDataCard = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= sectionsForm.data_cards.length) return;
    const updated = [...sectionsForm.data_cards];
    [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
    setSectionsForm({ ...sectionsForm, data_cards: updated });
  };

  const handleAddWhatsappFeature = () => {
    setEditingWhatsappFeatureIndex(null);
    setWhatsappFeatureForm({ title: '', description: '' });
    setShowWhatsappFeatureDialog(true);
  };

  const handleEditWhatsappFeature = (index) => {
    setEditingWhatsappFeatureIndex(index);
    setWhatsappFeatureForm({ ...sectionsForm.whatsapp_features[index] });
    setShowWhatsappFeatureDialog(true);
  };

  const handleSaveWhatsappFeature = () => {
    if (!whatsappFeatureForm.title || !whatsappFeatureForm.title.trim() || !whatsappFeatureForm.description || !whatsappFeatureForm.description.trim()) {
      toast.info('Please fill in both title and description');
      return;
    }
    if (editingWhatsappFeatureIndex !== null) {
      const updated = [...sectionsForm.whatsapp_features];
      updated[editingWhatsappFeatureIndex] = whatsappFeatureForm;
      setSectionsForm({ ...sectionsForm, whatsapp_features: updated });
    } else {
      setSectionsForm({ ...sectionsForm, whatsapp_features: [...sectionsForm.whatsapp_features, whatsappFeatureForm] });
    }
    setShowWhatsappFeatureDialog(false);
    setWhatsappFeatureForm({ title: '', description: '' });
    setEditingWhatsappFeatureIndex(null);
  };

  const handleDeleteWhatsappFeature = async (index) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Delete this feature?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      setSectionsForm({ 
        ...sectionsForm, 
        whatsapp_features: sectionsForm.whatsapp_features.filter((_, i) => i !== index) 
      });
    }
  };

  const moveWhatsappFeature = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= sectionsForm.whatsapp_features.length) return;
    const updated = [...sectionsForm.whatsapp_features];
    [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
    setSectionsForm({ ...sectionsForm, whatsapp_features: updated });
  };

  const updateLaunchStep = (index, field, value) => {
    const updated = [...sectionsForm.launch_steps];
    updated[index] = { ...updated[index], [field]: value };
    setSectionsForm({ ...sectionsForm, launch_steps: updated });
  };

  const handleSaveFaq = () => {
    console.log('Saving FAQ list:', faqList);
    saveMutation.mutate({ faq_list: faqList });
  };

  const handleAddFaq = () => {
    setEditingFaqIndex(null);
    setFaqForm({ question: '', answer: '' });
    setShowFaqDialog(true);
  };

  const handleEditFaq = (index) => {
    setEditingFaqIndex(index);
    setFaqForm({ ...faqList[index] });
    setShowFaqDialog(true);
  };

  const handleSaveFaqItem = () => {
    if (!faqForm.question || !faqForm.question.trim() || !faqForm.answer || !faqForm.answer.trim()) {
      toast.info('Please fill in both question and answer');
      return;
    }
    if (editingFaqIndex !== null) {
      const updated = [...faqList];
      updated[editingFaqIndex] = faqForm;
      setFaqList(updated);
    } else {
      setFaqList([...faqList, faqForm]);
    }
    setShowFaqDialog(false);
    setFaqForm({ question: '', answer: '' });
    setEditingFaqIndex(null);
  };

  const handleDeleteFaq = async (index) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Are you sure you want to delete this FAQ?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      setFaqList(faqList.filter((_, i) => i !== index));
    }
  };

  const moveFaq = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= faqList.length) return;
    const updated = [...faqList];
    [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
    setFaqList(updated);
  };

  const handleSaveFeatures = () => {
    saveMutation.mutate({ features_list: featuresList });
  };

  const handleSaveBusinessTypes = () => {
    saveMutation.mutate({ 
      business_types: businessTypes,
      business_section_title: businessSectionTitle,
      business_section_subtitle: businessSectionSubtitle
    });
  };

  const handleAddBusinessType = () => {
    setEditingBusinessIndex(null);
    setBusinessForm({ title: '', description: '', image_url: '' });
    setShowBusinessDialog(true);
  };

  const handleEditBusinessType = (index) => {
    setEditingBusinessIndex(index);
    setBusinessForm({ ...businessTypes[index] });
    setShowBusinessDialog(true);
  };

  const handleSaveBusinessType = () => {
    if (!businessForm.title || !businessForm.title.trim() || !businessForm.description || !businessForm.description.trim()) {
      toast.info('Please fill in title and description');
      return;
    }
    if (editingBusinessIndex !== null) {
      const updated = [...businessTypes];
      updated[editingBusinessIndex] = businessForm;
      setBusinessTypes(updated);
    } else {
      setBusinessTypes([...businessTypes, businessForm]);
    }
    setShowBusinessDialog(false);
    setBusinessForm({ title: '', description: '', image_url: '' });
    setEditingBusinessIndex(null);
  };

  const handleDeleteBusinessType = async (index) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Delete this business type?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      setBusinessTypes(businessTypes.filter((_, i) => i !== index));
    }
  };

  const moveBusinessType = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= businessTypes.length) return;
    const updated = [...businessTypes];
    [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
    setBusinessTypes(updated);
  };

  const handleBusinessImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setBusinessForm(prev => ({ ...prev, image_url: file_url }));
    } catch (error) {
      toast.error('Failed to upload: ' + error.message);
    }
    setUploading(false);
  };

  const handleAddFeature = () => {
    setEditingFeatureIndex(null);
    setFeatureForm({ icon: 'Store', title: '', description: '', image_url: '', video_url: '' });
    setShowFeatureDialog(true);
  };

  const handleEditFeature = (index) => {
    setEditingFeatureIndex(index);
    setFeatureForm({ ...featuresList[index] });
    setShowFeatureDialog(true);
  };

  const handleSaveFeatureItem = () => {
    if (!featureForm.title || !featureForm.title.trim() || !featureForm.description || !featureForm.description.trim()) {
      toast.info('Please fill in title and description');
      return;
    }
    if (editingFeatureIndex !== null) {
      const updated = [...featuresList];
      updated[editingFeatureIndex] = featureForm;
      setFeaturesList(updated);
    } else {
      setFeaturesList([...featuresList, featureForm]);
    }
    setShowFeatureDialog(false);
    setFeatureForm({ icon: 'Store', title: '', description: '', image_url: '', video_url: '' });
    setEditingFeatureIndex(null);
  };

  const handleDeleteFeature = async (index) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Are you sure you want to delete this feature category?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      setFeaturesList(featuresList.filter((_, i) => i !== index));
    }
  };

  const moveFeature = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= featuresList.length) return;
    const updated = [...featuresList];
    [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
    setFeaturesList(updated);
  };

  const handleFeatureImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setFeatureForm({ ...featureForm, image_url: file_url });
    } catch (error) {
      toast.error('Failed to upload: ' + error.message);
    }
    setUploading(false);
  };

  const handleFeatureVideoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setFeatureForm({ ...featureForm, video_url: file_url });
      toast.success('Video uploaded successfully! Click "Add" or "Update" to save the feature.');
    } catch (error) {
      toast.error('Failed to upload video: ' + error.message);
    }
    setUploading(false);
  };

  const handleEditPackage = (index) => {
    setEditingPackageIndex(index);
    setPackageForm({ ...packages[index] });
    setShowPackageDialog(true);
  };

  const handleSavePackage = () => {
    if (editingPackageIndex !== null && packageForm) {
      const updated = [...packages];
      updated[editingPackageIndex] = packageForm;
      setPackages(updated);
      setShowPackageDialog(false);
      setEditingPackageIndex(null);
      setPackageForm(null);
    }
  };

  const addFeature = () => {
    if (packageForm) {
      setPackageForm({
        ...packageForm,
        features: [...(packageForm.features || []), { text: '', included: true }]
      });
    }
  };

  const updateFeature = (index, field, value) => {
    if (packageForm) {
      const updated = [...packageForm.features];
      updated[index] = { ...updated[index], [field]: value };
      setPackageForm({ ...packageForm, features: updated });
    }
  };

  const removeFeature = (index) => {
    if (packageForm) {
      const updated = packageForm.features.filter((_, i) => i !== index);
      setPackageForm({ ...packageForm, features: updated });
    }
  };

  const updateStat = (index, field, value) => {
    const updated = [...heroForm.hero_stats];
    updated[index] = { ...updated[index], [field]: value };
    setHeroForm({ ...heroForm, hero_stats: updated });
  };

  // Testimonials handlers
  const handleSaveTestimonials = () => {
    saveMutation.mutate(testimonialsForm);
  };

  const handleAddTestimonial = () => {
    setEditingTestimonialIndex(null);
    setTestimonialForm({ name: '', business: '', rating: 5, text: '', image: '' });
    setShowTestimonialDialog(true);
  };

  const handleEditTestimonial = (index) => {
    setEditingTestimonialIndex(index);
    setTestimonialForm({ ...testimonialsForm.testimonials[index] });
    setShowTestimonialDialog(true);
  };

  const handleSaveTestimonial = () => {
    if (!testimonialForm.name || !testimonialForm.name.trim() || !testimonialForm.text || !testimonialForm.text.trim()) {
      toast.info('Please fill in name and testimonial text');
      return;
    }
    if (editingTestimonialIndex !== null) {
      const updated = [...testimonialsForm.testimonials];
      updated[editingTestimonialIndex] = testimonialForm;
      setTestimonialsForm({ ...testimonialsForm, testimonials: updated });
    } else {
      setTestimonialsForm({ ...testimonialsForm, testimonials: [...testimonialsForm.testimonials, testimonialForm] });
    }
    setShowTestimonialDialog(false);
    setTestimonialForm({ name: '', business: '', rating: 5, text: '', image: '' });
    setEditingTestimonialIndex(null);
  };

  const handleDeleteTestimonial = async (index) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Delete this testimonial?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      setTestimonialsForm({
        ...testimonialsForm,
        testimonials: testimonialsForm.testimonials.filter((_, i) => i !== index)
      });
    }
  };

  const handleTestimonialImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setTestimonialForm(prev => ({ ...prev, image: file_url }));
    } catch (error) {
      toast.error('Failed to upload: ' + error.message);
    }
    setUploading(false);
  };

  // Trust badges handlers
  const handleSaveTrustBadges = () => {
    saveMutation.mutate(trustBadgesForm);
  };

  const handleAddBadge = () => {
    setEditingBadgeIndex(null);
    setBadgeForm({ name: '', icon: 'Store' });
    setShowBadgeDialog(true);
  };

  const handleEditBadge = (index) => {
    setEditingBadgeIndex(index);
    setBadgeForm({ ...trustBadgesForm.trust_badges[index] });
    setShowBadgeDialog(true);
  };

  const handleSaveBadge = () => {
    if (!badgeForm.name || !badgeForm.name.trim()) {
      toast.info('Please fill in badge name');
      return;
    }
    if (editingBadgeIndex !== null) {
      const updated = [...trustBadgesForm.trust_badges];
      updated[editingBadgeIndex] = badgeForm;
      setTrustBadgesForm({ ...trustBadgesForm, trust_badges: updated });
    } else {
      setTrustBadgesForm({ ...trustBadgesForm, trust_badges: [...trustBadgesForm.trust_badges, badgeForm] });
    }
    setShowBadgeDialog(false);
    setBadgeForm({ name: '', icon: 'Store' });
    setEditingBadgeIndex(null);
  };

  const handleDeleteBadge = async (index) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Delete this badge?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      setTrustBadgesForm({
        ...trustBadgesForm,
        trust_badges: trustBadgesForm.trust_badges.filter((_, i) => i !== index)
      });
    }
  };

  // Customer Logos handlers
  const handleSaveCustomerLogos = () => {
    saveMutation.mutate(customerLogosForm);
  };

  const handleAddLogo = () => {
    setEditingLogoIndex(null);
    setLogoForm({ name: '', logo_url: '' });
    setShowLogoDialog(true);
  };

  const handleEditLogo = (index) => {
    setEditingLogoIndex(index);
    setLogoForm({ ...customerLogosForm.customer_logos[index] });
    setShowLogoDialog(true);
  };

  const handleSaveLogo = () => {
    if (!logoForm.name || !logoForm.name.trim() || !logoForm.logo_url || !logoForm.logo_url.trim()) {
      toast.info('Please fill in both name and logo URL');
      return;
    }
    if (editingLogoIndex !== null) {
      const updated = [...customerLogosForm.customer_logos];
      updated[editingLogoIndex] = logoForm;
      setCustomerLogosForm({ ...customerLogosForm, customer_logos: updated });
    } else {
      setCustomerLogosForm({ ...customerLogosForm, customer_logos: [...customerLogosForm.customer_logos, logoForm] });
    }
    setShowLogoDialog(false);
    setLogoForm({ name: '', logo_url: '' });
    setEditingLogoIndex(null);
  };

  const handleDeleteLogo = async (index) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Delete this logo?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      setCustomerLogosForm({
        ...customerLogosForm,
        customer_logos: customerLogosForm.customer_logos.filter((_, i) => i !== index)
      });
    }
  };

  const handleLogoImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setLogoForm(prev => ({ ...prev, logo_url: file_url }));
    } catch (error) {
      toast.error('Failed to upload: ' + error.message);
    }
    setUploading(false);
  };

  // Support section handlers
  const handleSaveSupport = () => {
    saveMutation.mutate(supportForm);
  };

  const handleAddSupportCard = () => {
    setEditingSupportCardIndex(null);
    setSupportCardForm({ icon: 'Headphones', title: '', value: '', description: '' });
    setShowSupportCardDialog(true);
  };

  const handleEditSupportCard = (index) => {
    setEditingSupportCardIndex(index);
    setSupportCardForm({ ...supportForm.support_cards[index] });
    setShowSupportCardDialog(true);
  };

  const handleSaveSupportCard = () => {
    if (!supportCardForm.title || !supportCardForm.title.trim() || !supportCardForm.value || !supportCardForm.value.trim()) {
      toast.info('Please fill in title and value');
      return;
    }
    if (editingSupportCardIndex !== null) {
      const updated = [...supportForm.support_cards];
      updated[editingSupportCardIndex] = supportCardForm;
      setSupportForm({ ...supportForm, support_cards: updated });
    } else {
      setSupportForm({ ...supportForm, support_cards: [...supportForm.support_cards, supportCardForm] });
    }
    setShowSupportCardDialog(false);
    setSupportCardForm({ icon: 'Headphones', title: '', value: '', description: '' });
    setEditingSupportCardIndex(null);
  };

  const handleDeleteSupportCard = async (index) => {
    if (await confirmDialog({ title: 'Delete?', body: 'Delete this support card?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) {
      setSupportForm({
        ...supportForm,
        support_cards: supportForm.support_cards.filter((_, i) => i !== index)
      });
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate(createPageUrl('AdminDashboard'))}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Content Management</h1>
            <p className="text-gray-600">Manage hero section and pricing packages</p>
          </div>
        </div>
        <Button variant="outline" onClick={() => window.open(createPageUrl('Home'), '_blank')}>
          <Eye className="w-4 h-4 mr-2" />
          Preview Home
        </Button>
      </div>

      <Tabs defaultValue="hero" className="space-y-6">
        <TabsList className="flex-wrap h-auto gap-1">
          <TabsTrigger value="hero">
            <Image className="w-4 h-4 mr-2" />
            Hero
          </TabsTrigger>
          <TabsTrigger value="business">
            <Store className="w-4 h-4 mr-2" />
            Business Types
          </TabsTrigger>
          <TabsTrigger value="data">
            <Users className="w-4 h-4 mr-2" />
            Data Section
          </TabsTrigger>
          <TabsTrigger value="whatsapp">
            <MessageCircle className="w-4 h-4 mr-2" />
            WhatsApp
          </TabsTrigger>
          <TabsTrigger value="steps">
            <Footprints className="w-4 h-4 mr-2" />
            Launch Steps
          </TabsTrigger>
          <TabsTrigger value="packages">
            <DollarSign className="w-4 h-4 mr-2" />
            Pricing
          </TabsTrigger>
          <TabsTrigger value="cta">
            <Layout className="w-4 h-4 mr-2" />
            CTA & Footer
          </TabsTrigger>
          <TabsTrigger value="faq">
            <HelpCircle className="w-4 h-4 mr-2" />
            FAQ
          </TabsTrigger>
          <TabsTrigger value="features">
            <Sparkles className="w-4 h-4 mr-2" />
            Features
          </TabsTrigger>
          <TabsTrigger value="tracking">
            <Facebook className="w-4 h-4 mr-2" />
            Tracking
          </TabsTrigger>
          <TabsTrigger value="seo">
            <Search className="w-4 h-4 mr-2" />
            SEO
          </TabsTrigger>
          <TabsTrigger value="testimonials">
            <Star className="w-4 h-4 mr-2" />
            Testimonials
          </TabsTrigger>
          <TabsTrigger value="trust">
            <Shield className="w-4 h-4 mr-2" />
            Trust Badges
          </TabsTrigger>
          <TabsTrigger value="logos">
            <Store className="w-4 h-4 mr-2" />
            Customer Logos
          </TabsTrigger>
          <TabsTrigger value="support">
            <Headphones className="w-4 h-4 mr-2" />
            Trust & Support
          </TabsTrigger>
        </TabsList>

        {/* Hero Section Tab */}
        <TabsContent value="hero" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Type className="w-5 h-5" />
                Hero Text Content
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Badge Text (Top of Hero)</Label>
                <Input
                  value={heroForm.hero_badge_text}
                  onChange={(e) => setHeroForm({ ...heroForm, hero_badge_text: e.target.value })}
                  placeholder="✨ 50% OFF Limited Time"
                />
              </div>

              <div className="space-y-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-start gap-2">
                  <Sparkles className="w-5 h-5 text-blue-600 mt-1" />
                  <div className="flex-1">
                    <p className="font-semibold text-blue-900 mb-1">Animated Hero Headline</p>
                    <p className="text-sm text-blue-700">Create an engaging headline with static text + rotating words</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Static Text (First Part)</Label>
                  <Input
                    value={heroForm.hero_static_text}
                    onChange={(e) => setHeroForm({ ...heroForm, hero_static_text: e.target.value })}
                    placeholder="Launch Your Restaurant's App"
                  />
                  <p className="text-xs text-gray-500">This text stays visible before the rotating words</p>
                </div>

                <div className="space-y-2">
                  <Label>Rotating Words (one per line)</Label>
                  <Textarea
                    value={(heroForm.hero_rotating_words || []).join('\n')}
                    onChange={(e) => {
                      const words = e.target.value.split('\n').filter(w => w.trim());
                      setHeroForm({ ...heroForm, hero_rotating_words: words });
                    }}
                    placeholder="Your Brand&#10;Your App&#10;Your Control&#10;Your Success"
                    rows={4}
                  />
                  <p className="text-xs text-gray-500">
                    Preview: "{heroForm.hero_static_text} <span className="text-blue-600 font-bold">{(heroForm.hero_rotating_words || [])[0]}</span>"
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Subheadline</Label>
                <Input
                  value={heroForm.hero_subheadline}
                  onChange={(e) => setHeroForm({ ...heroForm, hero_subheadline: e.target.value })}
                  placeholder="No coding. No waiting. No hidden fees."
                />
              </div>

              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea
                  value={heroForm.hero_description}
                  onChange={(e) => setHeroForm({ ...heroForm, hero_description: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Primary Button Text</Label>
                    <Input
                      value={heroForm.hero_cta_text}
                      onChange={(e) => setHeroForm({ ...heroForm, hero_cta_text: e.target.value })}
                      placeholder="Build My App Now"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Primary Button URL (Optional)</Label>
                    <Input
                      value={heroForm.hero_cta_url || ''}
                      onChange={(e) => setHeroForm({ ...heroForm, hero_cta_url: e.target.value })}
                      placeholder="https://example.com or leave empty for signup"
                    />
                    <p className="text-xs text-gray-500">Leave empty to use default signup action</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Secondary Button Text</Label>
                    <Input
                      value={heroForm.hero_cta_secondary_text}
                      onChange={(e) => setHeroForm({ ...heroForm, hero_cta_secondary_text: e.target.value })}
                      placeholder="View Demo Store"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Secondary Button URL (Optional)</Label>
                    <Input
                      value={heroForm.hero_cta_secondary_url || ''}
                      onChange={(e) => setHeroForm({ ...heroForm, hero_cta_secondary_url: e.target.value })}
                      placeholder="https://example.com or leave empty for demo"
                    />
                    <p className="text-xs text-gray-500">Leave empty to use default demo action</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Image className="w-5 h-5" />
                Hero Media
              </CardTitle>
              <CardDescription>Upload an image or video for the hero section</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label>Hero Mobile Screen - Image</Label>
                  <div className="border-2 border-dashed rounded-lg p-4">
                    {heroForm.hero_image_url ? (
                      <div className="space-y-2">
                        <img
                          src={heroForm.hero_image_url}
                          alt="Hero"
                          className="w-full h-48 object-cover rounded"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setHeroForm({ ...heroForm, hero_image_url: '' })}
                        >
                          <Trash2 className="w-4 h-4 mr-2" />
                          Remove
                        </Button>
                      </div>
                    ) : (
                      <div className="text-center py-8">
                        <Image className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                        <p className="text-sm text-gray-500">No image uploaded</p>
                      </div>
                    )}
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, 'hero_image_url')}
                      disabled={uploading}
                      className="mt-2"
                    />
                    <p className="text-xs text-gray-500 mt-2">This image will show in the mobile phone mockup (if no video is uploaded)</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Hero Mobile Screen - Video</Label>
                  <div className="border-2 border-dashed rounded-lg p-4">
                    {heroForm.hero_video_url ? (
                      <div className="space-y-2">
                        <video
                          src={heroForm.hero_video_url}
                          className="w-full h-48 object-cover rounded"
                          controls
                          muted
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setHeroForm({ ...heroForm, hero_video_url: '' })}
                        >
                          <Trash2 className="w-4 h-4 mr-2" />
                          Remove Video
                        </Button>
                      </div>
                    ) : (
                      <div className="text-center py-8">
                        <Video className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                        <p className="text-sm text-gray-500">No video uploaded</p>
                      </div>
                    )}
                    <Input
                      type="file"
                      accept="video/mp4,video/webm,video/ogg"
                      onChange={(e) => handleImageUpload(e, 'hero_video_url')}
                      disabled={uploading}
                      className="mt-2"
                    />
                    {uploading && <p className="text-xs text-blue-600 mt-1">Uploading video...</p>}
                    <p className="text-xs text-gray-500 mt-2">Upload a video to display in the mobile phone mockup (replaces image)</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Stats Section</CardTitle>
              <CardDescription>Edit the statistics shown below the hero</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {heroForm.hero_stats.map((stat, index) => (
                  <div key={index} className="space-y-2 p-3 border rounded-lg">
                    <Input
                      value={stat.value}
                      onChange={(e) => updateStat(index, 'value', e.target.value)}
                      placeholder="500+"
                      className="text-center font-bold"
                    />
                    <Input
                      value={stat.label}
                      onChange={(e) => updateStat(index, 'label', e.target.value)}
                      placeholder="Active Restaurants"
                      className="text-center text-sm"
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              onClick={handleSaveHero}
              disabled={saveMutation.isPending}
              className="bg-gradient-to-r from-blue-600 to-purple-600"
            >
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Hero Section
            </Button>
          </div>
        </TabsContent>

        {/* Built for Local Business Tab */}
        <TabsContent value="business" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Business Types Section</CardTitle>
              <CardDescription>Edit the section title and subtitle</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Section Title</Label>
                <Input
                  value={businessSectionTitle}
                  onChange={(e) => setBusinessSectionTitle(e.target.value)}
                  placeholder="Built for Local Business"
                />
              </div>
              <div className="space-y-2">
                <Label>Section Subtitle</Label>
                <Textarea
                  value={businessSectionSubtitle}
                  onChange={(e) => setBusinessSectionSubtitle(e.target.value)}
                  placeholder="From restaurants and cafes to food trucks..."
                  rows={2}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Business Type Cards</CardTitle>
                  <CardDescription>Manage business type showcase cards</CardDescription>
                </div>
                <Button onClick={handleAddBusinessType}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Business Type
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                {businessTypes.map((business, index) => (
                  <div key={index} className="relative group rounded-xl overflow-hidden border-2 border-gray-200 hover:border-blue-400 transition">
                    <div className="relative h-48">
                      <img
                        src={business.image_url || 'https://via.placeholder.com/400x300'}
                        alt={business.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent"></div>
                      <div className="absolute bottom-0 left-0 right-0 p-4">
                        <h4 className="font-bold text-white text-lg">{business.title}</h4>
                        <p className="text-white/90 text-xs">{business.description}</p>
                      </div>
                      <div className="absolute top-2 right-2 flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 bg-white/90 hover:bg-white"
                          onClick={() => moveBusinessType(index, -1)}
                          disabled={index === 0}
                        >
                          <ChevronUp className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 bg-white/90 hover:bg-white"
                          onClick={() => moveBusinessType(index, 1)}
                          disabled={index === businessTypes.length - 1}
                        >
                          <ChevronDown className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="flex gap-2 p-2">
                      <Button variant="outline" size="sm" className="flex-1" onClick={() => handleEditBusinessType(index)}>
                        <Edit2 className="w-3 h-3 mr-1" /> Edit
                      </Button>
                      <Button variant="outline" size="sm" className="text-red-600" onClick={() => handleDeleteBusinessType(index)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              {businessTypes.length === 0 && (
                <div className="text-center py-12 text-gray-500">
                  <Store className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p>No business types added yet</p>
                  <Button variant="outline" className="mt-4" onClick={handleAddBusinessType}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add Your First Type
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveBusinessTypes} disabled={saveMutation.isPending} className="bg-gradient-to-r from-blue-600 to-purple-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Business Types
            </Button>
          </div>
        </TabsContent>

        {/* Data Ownership Section Tab */}
        <TabsContent value="data" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Data Ownership Section</CardTitle>
              <CardDescription>Edit the "Your Data, Your Customers" section</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Section Title</Label>
                <Input
                  value={sectionsForm.data_section_title}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, data_section_title: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Section Subtitle</Label>
                <Textarea
                  value={sectionsForm.data_section_subtitle}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, data_section_subtitle: e.target.value })}
                  rows={2}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Data Cards</CardTitle>
                  <CardDescription>Manage the feature cards in this section</CardDescription>
                </div>
                <Button onClick={handleAddDataCard}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Card
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sectionsForm.data_cards.map((card, index) => (
                  <div key={index} className="border rounded-lg p-4 space-y-3 bg-gradient-to-br from-gray-50 to-white hover:shadow-md transition">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                          <span className="text-blue-600 text-sm font-medium">{card.icon}</span>
                        </div>
                        <span className="text-xs text-gray-400">#{index + 1}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          onClick={() => moveDataCard(index, -1)}
                          disabled={index === 0}
                        >
                          <ChevronUp className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          onClick={() => moveDataCard(index, 1)}
                          disabled={index === sectionsForm.data_cards.length - 1}
                        >
                          <ChevronDown className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-800">{card.title}</h4>
                      <p className="text-sm text-gray-500 mt-1 line-clamp-2">{card.description}</p>
                    </div>
                    <div className="flex gap-2 pt-2 border-t">
                      <Button variant="outline" size="sm" className="flex-1" onClick={() => handleEditDataCard(index)}>
                        <Edit2 className="w-3 h-3 mr-1" /> Edit
                      </Button>
                      <Button variant="outline" size="sm" className="text-red-600 hover:bg-red-50" onClick={() => handleDeleteDataCard(index)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              {sectionsForm.data_cards.length === 0 && (
                <div className="text-center py-12 text-gray-500">
                  <Users className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p>No data cards added yet</p>
                  <Button variant="outline" className="mt-4" onClick={handleAddDataCard}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add Your First Card
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveSections} disabled={saveMutation.isPending} className="bg-gradient-to-r from-blue-600 to-purple-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Data Section
            </Button>
          </div>
        </TabsContent>

        {/* WhatsApp Section Tab */}
        <TabsContent value="whatsapp" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-green-600" />
                WhatsApp Integration Section
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Section Title</Label>
                <Input
                  value={sectionsForm.whatsapp_section_title}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, whatsapp_section_title: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Section Description</Label>
                <Textarea
                  value={sectionsForm.whatsapp_section_description}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, whatsapp_section_description: e.target.value })}
                  rows={3}
                />
                </div>

                <div className="space-y-2">
                <Label>WhatsApp Section Video (Optional)</Label>
                <div className="border-2 border-dashed rounded-lg p-4">
                  {sectionsForm.whatsapp_section_video ? (
                    <div className="space-y-2">
                      <video
                        src={sectionsForm.whatsapp_section_video}
                        className="w-full max-w-md h-auto rounded"
                        controls
                        muted
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSectionsForm({ ...sectionsForm, whatsapp_section_video: '' })}
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Remove Video
                      </Button>
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <Video className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                      <p className="text-sm text-gray-500">No video uploaded</p>
                    </div>
                  )}
                  <Input
                    type="file"
                    accept="video/mp4,video/webm,video/ogg"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      try {
                        const { file_url } = await base44.integrations.Core.UploadFile({ file });
                        setSectionsForm({ ...sectionsForm, whatsapp_section_video: file_url });
                        toast.success('Video uploaded! Click "Save WhatsApp Section" to apply changes.');
                      } catch (error) {
                        toast.error('Failed to upload video: ' + error.message);
                      }
                      setUploading(false);
                    }}
                    disabled={uploading}
                    className="mt-2"
                  />
                  {uploading && <p className="text-xs text-blue-600 mt-1">Uploading video...</p>}
                  <p className="text-xs text-gray-500 mt-2">Upload a video to display alongside WhatsApp features</p>
                </div>
                </div>
                </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>WhatsApp Features</CardTitle>
                        <CardDescription>Manage feature points for WhatsApp section</CardDescription>
                      </div>
                      <Button onClick={handleAddWhatsappFeature}>
                        <Plus className="w-4 h-4 mr-2" />
                        Add Feature
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {sectionsForm.whatsapp_features.length === 0 ? (
                      <div className="text-center py-12 text-gray-500">
                        <MessageCircle className="w-12 h-12 mx-auto mb-4 opacity-20" />
                        <p>No WhatsApp features added yet</p>
                        <Button variant="outline" className="mt-4" onClick={handleAddWhatsappFeature}>
                          <Plus className="w-4 h-4 mr-2" />
                          Add Your First Feature
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {sectionsForm.whatsapp_features.map((feature, index) => (
                          <div key={index} className="border rounded-lg p-4 bg-gray-50 hover:bg-gray-100 transition">
                            <div className="flex items-start gap-3">
                              <div className="flex flex-col gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0"
                                  onClick={() => moveWhatsappFeature(index, -1)}
                                  disabled={index === 0}
                                >
                                  <ChevronUp className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0"
                                  onClick={() => moveWhatsappFeature(index, 1)}
                                  disabled={index === sectionsForm.whatsapp_features.length - 1}
                                >
                                  <ChevronDown className="w-4 h-4" />
                                </Button>
                              </div>
                              <div className="flex-1">
                                <p className="font-semibold text-gray-800">{feature.title}</p>
                                <p className="text-sm text-gray-500 mt-1 line-clamp-2">{feature.description}</p>
                              </div>
                              <div className="flex gap-2">
                                <Button variant="ghost" size="sm" onClick={() => handleEditWhatsappFeature(index)}>
                                  <Edit2 className="w-4 h-4" />
                                </Button>
                                <Button variant="ghost" size="sm" className="text-red-600" onClick={() => handleDeleteWhatsappFeature(index)}>
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveSections} disabled={saveMutation.isPending} className="bg-gradient-to-r from-green-600 to-teal-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save WhatsApp Section
            </Button>
          </div>
        </TabsContent>

        {/* Launch Steps Tab */}
        <TabsContent value="steps" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Launch Steps Section</CardTitle>
              <CardDescription>Edit the "Launch in 3 Steps" section</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-3 gap-4">
                {sectionsForm.launch_steps.map((step, index) => (
                  <div key={index} className="border rounded-lg p-4 space-y-3">
                    <div className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold">
                      {step.step}
                    </div>
                    <Input
                      value={step.title}
                      onChange={(e) => updateLaunchStep(index, 'title', e.target.value)}
                      placeholder="Step title"
                    />
                    <Textarea
                      value={step.description}
                      onChange={(e) => updateLaunchStep(index, 'description', e.target.value)}
                      placeholder="Step description"
                      rows={2}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveSections} disabled={saveMutation.isPending} className="bg-gradient-to-r from-blue-600 to-purple-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Launch Steps
            </Button>
          </div>
        </TabsContent>

        {/* Packages Tab */}
        <TabsContent value="packages" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Crown className="w-5 h-5" />
                Subscription Packages
              </CardTitle>
              <CardDescription>Edit pricing and features for each package</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                {packages.map((pkg, index) => (
                  <Card key={pkg.key} className={`relative ${pkg.is_popular ? 'ring-2 ring-blue-500' : ''}`}>
                    {pkg.badge && (
                      <Badge className="absolute -top-2 right-2 bg-blue-600">{pkg.badge}</Badge>
                    )}
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg">{pkg.name}</CardTitle>
                      <CardDescription>{pkg.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div>
                        <p className="text-2xl font-bold">
                          {pkg.price_monthly === 0 ? 'Free' : `PKR ${pkg.price_monthly.toLocaleString()}`}
                        </p>
                        {pkg.price_monthly > 0 && <p className="text-xs text-gray-500">/month</p>}
                        {pkg.price_yearly > 0 && (
                          <p className="text-sm text-green-600">
                            PKR {pkg.price_yearly.toLocaleString()}/year
                          </p>
                        )}
                      </div>
                      <div className="text-sm space-y-1">
                        {pkg.features.slice(0, 4).map((f, i) => (
                          <div key={i} className="flex items-center gap-2">
                            {f.included ? (
                              <Check className="w-3 h-3 text-green-500" />
                            ) : (
                              <X className="w-3 h-3 text-gray-300" />
                            )}
                            <span className={f.included ? '' : 'text-gray-400'}>{f.text}</span>
                          </div>
                        ))}
                        {pkg.features.length > 4 && (
                          <p className="text-xs text-gray-500">+{pkg.features.length - 4} more...</p>
                        )}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => handleEditPackage(index)}
                      >
                        <Edit2 className="w-4 h-4 mr-2" />
                        Edit
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              onClick={handleSavePackages}
              disabled={saveMutation.isPending}
              className="bg-gradient-to-r from-green-600 to-teal-600"
            >
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save All Packages
            </Button>
          </div>
        </TabsContent>

        {/* CTA & Footer Tab */}
        <TabsContent value="cta" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Call to Action Section</CardTitle>
              <CardDescription>The purple gradient section before footer</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>CTA Title</Label>
                <Input
                  value={sectionsForm.cta_title}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, cta_title: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>CTA Description</Label>
                <Textarea
                  value={sectionsForm.cta_description}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, cta_description: e.target.value })}
                  rows={2}
                />
              </div>
              <div className="space-y-2">
                <Label>CTA Button Text</Label>
                <Input
                  value={sectionsForm.cta_button_text}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, cta_button_text: e.target.value })}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Contact Section</CardTitle>
              <CardDescription>The "Need Help?" section</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Contact Title</Label>
                <Input
                  value={sectionsForm.contact_title}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, contact_title: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Contact Description</Label>
                <Input
                  value={sectionsForm.contact_description}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, contact_description: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>WhatsApp Support Number</Label>
                <Input
                  value={sectionsForm.whatsapp_support_number}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, whatsapp_support_number: e.target.value })}
                  placeholder="12345293161"
                />
                <p className="text-xs text-gray-500">Without + sign or spaces</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Footer Section</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Footer Description</Label>
                <Textarea
                  value={sectionsForm.footer_description}
                  onChange={(e) => setSectionsForm({ ...sectionsForm, footer_description: e.target.value })}
                  rows={3}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Address</Label>
                  <Textarea
                    value={sectionsForm.footer_address}
                    onChange={(e) => setSectionsForm({ ...sectionsForm, footer_address: e.target.value })}
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Phone Number</Label>
                  <Input
                    value={sectionsForm.footer_phone}
                    onChange={(e) => setSectionsForm({ ...sectionsForm, footer_phone: e.target.value })}
                    placeholder="+1 234 529 3161"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveSections} disabled={saveMutation.isPending} className="bg-gradient-to-r from-purple-600 to-pink-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save CTA & Footer
            </Button>
          </div>
        </TabsContent>

        {/* FAQ Tab */}
        <TabsContent value="faq" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <HelpCircle className="w-5 h-5" />
                    FAQ Management
                  </CardTitle>
                  <CardDescription>Add, edit, or remove frequently asked questions</CardDescription>
                </div>
                <Button onClick={handleAddFaq}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add FAQ
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {faqList.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <HelpCircle className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p>No FAQs added yet</p>
                  <Button variant="outline" className="mt-4" onClick={handleAddFaq}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add Your First FAQ
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {faqList.map((faq, index) => (
                    <div key={index} className="border rounded-lg p-4 bg-gray-50 hover:bg-gray-100 transition">
                      <div className="flex items-start gap-3">
                        <div className="flex flex-col gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0"
                            onClick={() => moveFaq(index, -1)}
                            disabled={index === 0}
                          >
                            <ChevronUp className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0"
                            onClick={() => moveFaq(index, 1)}
                            disabled={index === faqList.length - 1}
                          >
                            <ChevronDown className="w-4 h-4" />
                          </Button>
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold text-gray-800">{faq.question}</p>
                          <p className="text-sm text-gray-500 mt-1 line-clamp-2">{faq.answer}</p>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="ghost" size="sm" onClick={() => handleEditFaq(index)}>
                            <Edit2 className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm" className="text-red-600" onClick={() => handleDeleteFaq(index)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveFaq} disabled={saveMutation.isPending} className="bg-gradient-to-r from-blue-600 to-purple-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save FAQ
            </Button>
          </div>
        </TabsContent>

        {/* Features Tab */}
        <TabsContent value="features" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5" />
                    Features Management
                  </CardTitle>
                  <CardDescription>Manage the feature categories shown on the landing page</CardDescription>
                </div>
                <Button onClick={handleAddFeature}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Category
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {featuresList.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Sparkles className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p>No features added yet</p>
                  <Button variant="outline" className="mt-4" onClick={handleAddFeature}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add First Feature
                  </Button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {featuresList.map((feature, index) => (
                    <div key={index} className="rounded-xl p-4 border-2 border-purple-200 bg-purple-50 hover:shadow-lg transition">
                      <div className="flex items-start justify-between mb-3">
                        <Badge className="bg-purple-500">{feature.icon}</Badge>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => moveFeature(index, -1)} disabled={index === 0}>
                            <ChevronUp className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => moveFeature(index, 1)} disabled={index === featuresList.length - 1}>
                            <ChevronDown className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                      {feature.image_url && (
                        <img src={feature.image_url} alt={feature.title} className="w-full h-32 object-cover rounded-lg mb-3" />
                      )}
                      <h3 className="font-semibold text-gray-800 mb-1">{feature.title}</h3>
                      <p className="text-sm text-gray-600 mb-3 line-clamp-2">{feature.description}</p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => handleEditFeature(index)}>
                          <Edit2 className="w-3 h-3 mr-1" /> Edit
                        </Button>
                        <Button variant="outline" size="sm" className="text-red-600" onClick={() => handleDeleteFeature(index)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveFeatures} disabled={saveMutation.isPending} className="bg-gradient-to-r from-purple-600 to-pink-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Features
            </Button>
          </div>
        </TabsContent>

        {/* Tracking Tab */}
        <TabsContent value="tracking" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Facebook className="w-5 h-5 text-blue-600" />
                Facebook Pixel
              </CardTitle>
              <CardDescription>Add your Facebook Pixel ID to track ad campaign conversions</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Facebook Pixel ID</Label>
                <Input
                  value={facebookPixelId}
                  onChange={(e) => setFacebookPixelId(e.target.value)}
                  placeholder="e.g., 1234567890123456"
                />
                <p className="text-xs text-gray-500">
                  Find your Pixel ID in Facebook Events Manager → Data Sources → Your Pixel
                </p>
              </div>
              {facebookPixelId && (
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-sm text-green-700 flex items-center gap-2">
                    <Check className="w-4 h-4" />
                    Facebook Pixel is configured. It will track page views and events on your landing page.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button 
              onClick={() => saveMutation.mutate({ facebook_pixel_id: facebookPixelId })} 
              disabled={saveMutation.isPending} 
              className="bg-gradient-to-r from-blue-600 to-indigo-600"
            >
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Tracking Settings
            </Button>
          </div>
        </TabsContent>

        {/* SEO Tab */}
        <TabsContent value="seo" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Search className="w-5 h-5 text-green-600" />
                Homepage SEO
              </CardTitle>
              <CardDescription>Optimize your homepage for search engines</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Meta Title</Label>
                <Input
                  value={seoSettings.seo_home_title}
                  onChange={(e) => setSeoSettings({ ...seoSettings, seo_home_title: e.target.value })}
                  placeholder="OrderFlow - Restaurant Digital Ordering Platform"
                  maxLength={60}
                />
                <p className="text-xs text-gray-500">{seoSettings.seo_home_title?.length || 0}/60 characters (recommended)</p>
              </div>
              <div className="space-y-2">
                <Label>Meta Description</Label>
                <Textarea
                  value={seoSettings.seo_home_description}
                  onChange={(e) => setSeoSettings({ ...seoSettings, seo_home_description: e.target.value })}
                  placeholder="Launch your restaurant's official ordering app in minutes. Digital menu, QR ordering, POS system, and more."
                  rows={3}
                  maxLength={160}
                />
                <p className="text-xs text-gray-500">{seoSettings.seo_home_description?.length || 0}/160 characters (recommended)</p>
              </div>
              <div className="space-y-2">
                <Label>Keywords</Label>
                <Input
                  value={seoSettings.seo_home_keywords}
                  onChange={(e) => setSeoSettings({ ...seoSettings, seo_home_keywords: e.target.value })}
                  placeholder="restaurant ordering, digital menu, QR ordering, POS system, food delivery"
                />
                <p className="text-xs text-gray-500">Separate keywords with commas</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-blue-600" />
                Pricing Section SEO
              </CardTitle>
              <CardDescription>Optimize pricing page for search visibility</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Meta Title</Label>
                <Input
                  value={seoSettings.seo_pricing_title}
                  onChange={(e) => setSeoSettings({ ...seoSettings, seo_pricing_title: e.target.value })}
                  placeholder="Pricing - Affordable Restaurant Ordering Solutions"
                  maxLength={60}
                />
                <p className="text-xs text-gray-500">{seoSettings.seo_pricing_title?.length || 0}/60 characters</p>
              </div>
              <div className="space-y-2">
                <Label>Meta Description</Label>
                <Textarea
                  value={seoSettings.seo_pricing_description}
                  onChange={(e) => setSeoSettings({ ...seoSettings, seo_pricing_description: e.target.value })}
                  placeholder="Choose from our affordable plans. Start free and upgrade as you grow."
                  rows={3}
                  maxLength={160}
                />
                <p className="text-xs text-gray-500">{seoSettings.seo_pricing_description?.length || 0}/160 characters</p>
              </div>
              <div className="space-y-2">
                <Label>Keywords</Label>
                <Input
                  value={seoSettings.seo_pricing_keywords}
                  onChange={(e) => setSeoSettings({ ...seoSettings, seo_pricing_keywords: e.target.value })}
                  placeholder="restaurant software pricing, affordable POS, digital menu cost"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Image className="w-5 h-5 text-purple-600" />
                Social Sharing
              </CardTitle>
              <CardDescription>Image shown when your site is shared on social media</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Open Graph Image URL</Label>
                <Input
                  value={seoSettings.seo_og_image}
                  onChange={(e) => setSeoSettings({ ...seoSettings, seo_og_image: e.target.value })}
                  placeholder="https://example.com/og-image.jpg"
                />
                <p className="text-xs text-gray-500">Recommended size: 1200x630 pixels</p>
              </div>
              {seoSettings.seo_og_image && (
                <div className="border rounded-lg p-2">
                  <img src={seoSettings.seo_og_image} alt="OG Preview" className="w-full max-w-md h-auto rounded" />
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button 
              onClick={() => saveMutation.mutate(seoSettings)} 
              disabled={saveMutation.isPending} 
              className="bg-gradient-to-r from-green-600 to-teal-600"
            >
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save SEO Settings
            </Button>
          </div>
        </TabsContent>

        {/* Testimonials Tab */}
        <TabsContent value="testimonials" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Star className="w-5 h-5 text-yellow-600" />
                Testimonials Section
              </CardTitle>
              <CardDescription>Manage customer reviews and testimonials</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <Switch
                  checked={testimonialsForm.show_testimonials}
                  onCheckedChange={(checked) => setTestimonialsForm({ ...testimonialsForm, show_testimonials: checked })}
                />
                <Label>Show Testimonials Section</Label>
              </div>
              <div className="space-y-2">
                <Label>Section Title</Label>
                <Input
                  value={testimonialsForm.testimonials_title}
                  onChange={(e) => setTestimonialsForm({ ...testimonialsForm, testimonials_title: e.target.value })}
                  placeholder="What Our Customers Say"
                />
              </div>
              <div className="space-y-2">
                <Label>Section Subtitle</Label>
                <Input
                  value={testimonialsForm.testimonials_subtitle}
                  onChange={(e) => setTestimonialsForm({ ...testimonialsForm, testimonials_subtitle: e.target.value })}
                  placeholder="Join hundreds of satisfied restaurant owners"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Testimonials</CardTitle>
                  <CardDescription>Add customer reviews</CardDescription>
                </div>
                <Button onClick={handleAddTestimonial}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Testimonial
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {testimonialsForm.testimonials.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Star className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p>No testimonials added yet</p>
                  <Button variant="outline" className="mt-4" onClick={handleAddTestimonial}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add First Testimonial
                  </Button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-4">
                  {testimonialsForm.testimonials.map((testimonial, index) => (
                    <div key={index} className="border rounded-lg p-4 bg-gray-50">
                      <div className="flex items-start gap-3 mb-3">
                        {testimonial.image ? (
                          <img src={testimonial.image} alt={testimonial.name} className="w-12 h-12 rounded-full object-cover" />
                        ) : (
                          <div className="w-12 h-12 bg-gray-200 rounded-full flex items-center justify-center">
                            <Users className="w-6 h-6 text-gray-400" />
                          </div>
                        )}
                        <div className="flex-1">
                          <p className="font-semibold">{testimonial.name}</p>
                          <p className="text-sm text-gray-500">{testimonial.business}</p>
                          <div className="flex gap-1 mt-1">
                            {[...Array(5)].map((_, i) => (
                              <Star key={i} className={`w-3 h-3 ${i < testimonial.rating ? 'text-yellow-500 fill-current' : 'text-gray-300'}`} />
                            ))}
                          </div>
                        </div>
                      </div>
                      <p className="text-sm text-gray-600 mb-3 line-clamp-3">{testimonial.text}</p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => handleEditTestimonial(index)}>
                          <Edit2 className="w-3 h-3 mr-1" /> Edit
                        </Button>
                        <Button variant="outline" size="sm" className="text-red-600" onClick={() => handleDeleteTestimonial(index)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveTestimonials} disabled={saveMutation.isPending} className="bg-gradient-to-r from-yellow-600 to-orange-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Testimonials
            </Button>
          </div>
        </TabsContent>

        {/* Customer Logos Tab */}
        <TabsContent value="logos" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Store className="w-5 h-5 text-blue-600" />
                Customer Logos Section
              </CardTitle>
              <CardDescription>Showcase restaurant brands using your platform</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <Switch
                  checked={customerLogosForm.show_customer_logos}
                  onCheckedChange={(checked) => setCustomerLogosForm({ ...customerLogosForm, show_customer_logos: checked })}
                />
                <Label>Show Customer Logos Section</Label>
              </div>
              <div className="space-y-2">
                <Label>Section Title</Label>
                <Input
                  value={customerLogosForm.customer_logos_title}
                  onChange={(e) => setCustomerLogosForm({ ...customerLogosForm, customer_logos_title: e.target.value })}
                  placeholder="Trusted by Restaurant Brands"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Customer Logos</CardTitle>
                  <CardDescription>Add logos of restaurants using your platform</CardDescription>
                </div>
                <Button onClick={handleAddLogo}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Logo
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {customerLogosForm.customer_logos.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Store className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p>No customer logos added yet</p>
                  <Button variant="outline" className="mt-4" onClick={handleAddLogo}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add First Logo
                  </Button>
                </div>
              ) : (
                <div className="grid md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {customerLogosForm.customer_logos.map((logo, index) => (
                    <div key={index} className="border rounded-lg p-4 bg-gray-50 text-center hover:shadow-md transition">
                      <div className="h-20 flex items-center justify-center mb-3 bg-white rounded p-2">
                        {logo.logo_url ? (
                          <img src={logo.logo_url} alt={logo.name} className="max-h-full max-w-full object-contain" />
                        ) : (
                          <Store className="w-12 h-12 text-gray-300" />
                        )}
                      </div>
                      <p className="text-sm font-medium text-gray-700 mb-3">{logo.name}</p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => handleEditLogo(index)}>
                          <Edit2 className="w-3 h-3" />
                        </Button>
                        <Button variant="outline" size="sm" className="text-red-600" onClick={() => handleDeleteLogo(index)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveCustomerLogos} disabled={saveMutation.isPending} className="bg-gradient-to-r from-blue-600 to-indigo-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Customer Logos
            </Button>
          </div>
        </TabsContent>

        {/* Trust & Support Tab */}
        <TabsContent value="support" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Headphones className="w-5 h-5 text-blue-600" />
                Trust & Support Section
              </CardTitle>
              <CardDescription>Build confidence with support guarantees and stats</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <Switch
                  checked={supportForm.show_support_section}
                  onCheckedChange={(checked) => setSupportForm({ ...supportForm, show_support_section: checked })}
                />
                <Label>Show Trust & Support Section</Label>
              </div>
              <div className="space-y-2">
                <Label>Section Title</Label>
                <Input
                  value={supportForm.support_section_title}
                  onChange={(e) => setSupportForm({ ...supportForm, support_section_title: e.target.value })}
                  placeholder="We've Got Your Back"
                />
              </div>
              <div className="space-y-2">
                <Label>Section Subtitle</Label>
                <Textarea
                  value={supportForm.support_section_subtitle}
                  onChange={(e) => setSupportForm({ ...supportForm, support_section_subtitle: e.target.value })}
                  placeholder="Your success is our priority..."
                  rows={2}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Support Cards</CardTitle>
                  <CardDescription>Add support features and guarantees</CardDescription>
                </div>
                <Button onClick={handleAddSupportCard}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Card
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {supportForm.support_cards.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Headphones className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p>No support cards added yet</p>
                  <Button variant="outline" className="mt-4" onClick={handleAddSupportCard}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add First Card
                  </Button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {supportForm.support_cards.map((card, index) => (
                    <div key={index} className="border rounded-lg p-4 bg-gradient-to-br from-blue-50 to-indigo-50 text-center">
                      <p className="text-xs text-gray-500 mb-2">Icon: {card.icon}</p>
                      <p className="text-2xl font-bold text-blue-600 mb-1">{card.value}</p>
                      <p className="font-semibold text-gray-800 mb-1">{card.title}</p>
                      <p className="text-xs text-gray-600 mb-3">{card.description}</p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => handleEditSupportCard(index)}>
                          <Edit2 className="w-3 h-3" />
                        </Button>
                        <Button variant="outline" size="sm" className="text-red-600" onClick={() => handleDeleteSupportCard(index)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveSupport} disabled={saveMutation.isPending} className="bg-gradient-to-r from-blue-600 to-indigo-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Trust & Support
            </Button>
          </div>
        </TabsContent>

        {/* Trust Badges Tab */}
        <TabsContent value="trust" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-blue-600" />
                Trust Badges Section
              </CardTitle>
              <CardDescription>Display trust indicators and achievements</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <Switch
                  checked={trustBadgesForm.show_trust_badges}
                  onCheckedChange={(checked) => setTrustBadgesForm({ ...trustBadgesForm, show_trust_badges: checked })}
                />
                <Label>Show Trust Badges Section</Label>
              </div>
              <div className="space-y-2">
                <Label>Section Title</Label>
                <Input
                  value={trustBadgesForm.trust_badges_title}
                  onChange={(e) => setTrustBadgesForm({ ...trustBadgesForm, trust_badges_title: e.target.value })}
                  placeholder="Trusted By"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Trust Badges</CardTitle>
                  <CardDescription>Add trust indicators</CardDescription>
                </div>
                <Button onClick={handleAddBadge}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Badge
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {trustBadgesForm.trust_badges.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Shield className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p>No badges added yet</p>
                  <Button variant="outline" className="mt-4" onClick={handleAddBadge}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add First Badge
                  </Button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {trustBadgesForm.trust_badges.map((badge, index) => (
                    <div key={index} className="border rounded-lg p-4 bg-gradient-to-br from-blue-50 to-blue-100 text-center">
                      <p className="font-semibold text-gray-800 mb-1">{badge.name}</p>
                      <p className="text-xs text-gray-500 mb-3">Icon: {badge.icon}</p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => handleEditBadge(index)}>
                          <Edit2 className="w-3 h-3" />
                        </Button>
                        <Button variant="outline" size="sm" className="text-red-600" onClick={() => handleDeleteBadge(index)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button onClick={handleSaveTrustBadges} disabled={saveMutation.isPending} className="bg-gradient-to-r from-blue-600 to-indigo-600">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Trust Badges
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* Testimonial Edit Dialog */}
      <Dialog open={showTestimonialDialog} onOpenChange={setShowTestimonialDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingTestimonialIndex !== null ? 'Edit Testimonial' : 'Add Testimonial'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Customer Photo (Optional)</Label>
              <div className="flex items-center gap-4">
                {testimonialForm.image ? (
                  <img src={testimonialForm.image} alt="Customer" className="w-16 h-16 rounded-full object-cover" />
                ) : (
                  <div className="w-16 h-16 bg-gray-200 rounded-full flex items-center justify-center">
                    <Users className="w-8 h-8 text-gray-400" />
                  </div>
                )}
                <div className="flex-1">
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={handleTestimonialImageUpload}
                    disabled={uploading}
                  />
                  {uploading && <p className="text-xs text-blue-600 mt-1">Uploading...</p>}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Customer Name</Label>
                <Input
                  value={testimonialForm.name}
                  onChange={(e) => setTestimonialForm({ ...testimonialForm, name: e.target.value })}
                  placeholder="John Doe"
                />
              </div>
              <div className="space-y-2">
                <Label>Business Name</Label>
                <Input
                  value={testimonialForm.business}
                  onChange={(e) => setTestimonialForm({ ...testimonialForm, business: e.target.value })}
                  placeholder="John's Restaurant"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Rating</Label>
              <Select
                value={String(testimonialForm.rating)}
                onValueChange={(v) => setTestimonialForm({ ...testimonialForm, rating: Number(v) })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">⭐⭐⭐⭐⭐ (5 stars)</SelectItem>
                  <SelectItem value="4">⭐⭐⭐⭐ (4 stars)</SelectItem>
                  <SelectItem value="3">⭐⭐⭐ (3 stars)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Testimonial Text</Label>
              <Textarea
                value={testimonialForm.text}
                onChange={(e) => setTestimonialForm({ ...testimonialForm, text: e.target.value })}
                placeholder="What did they say about your service..."
                rows={4}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowTestimonialDialog(false)}>Cancel</Button>
              <Button onClick={handleSaveTestimonial}>
                {editingTestimonialIndex !== null ? 'Update' : 'Add'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Support Card Edit Dialog */}
      <Dialog open={showSupportCardDialog} onOpenChange={setShowSupportCardDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingSupportCardIndex !== null ? 'Edit Support Card' : 'Add Support Card'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Icon</Label>
              <Select value={supportCardForm.icon} onValueChange={(v) => setSupportCardForm({ ...supportCardForm, icon: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Headphones">Headphones</SelectItem>
                  <SelectItem value="Clock">Clock</SelectItem>
                  <SelectItem value="Shield">Shield</SelectItem>
                  <SelectItem value="CheckCircle">Check Circle</SelectItem>
                  <SelectItem value="Lock">Lock</SelectItem>
                  <SelectItem value="Award">Award</SelectItem>
                  <SelectItem value="Users">Users</SelectItem>
                  <SelectItem value="TrendingUp">Trending Up</SelectItem>
                  <SelectItem value="Zap">Zap</SelectItem>
                  <SelectItem value="Globe">Globe</SelectItem>
                  <SelectItem value="Phone">Phone</SelectItem>
                  <SelectItem value="MessageCircle">Message Circle</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Title</Label>
              <Input
                value={supportCardForm.title}
                onChange={(e) => setSupportCardForm({ ...supportCardForm, title: e.target.value })}
                placeholder="e.g., 24/7 Support"
              />
            </div>
            <div className="space-y-2">
              <Label>Value/Stat</Label>
              <Input
                value={supportCardForm.value}
                onChange={(e) => setSupportCardForm({ ...supportCardForm, value: e.target.value })}
                placeholder="e.g., Always Here, <5 min, 99.9%"
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={supportCardForm.description}
                onChange={(e) => setSupportCardForm({ ...supportCardForm, description: e.target.value })}
                placeholder="Brief description..."
                rows={2}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowSupportCardDialog(false)}>Cancel</Button>
              <Button onClick={handleSaveSupportCard}>
                {editingSupportCardIndex !== null ? 'Update' : 'Add'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Customer Logo Edit Dialog */}
      <Dialog open={showLogoDialog} onOpenChange={setShowLogoDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingLogoIndex !== null ? 'Edit Customer Logo' : 'Add Customer Logo'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Restaurant Name</Label>
              <Input
                value={logoForm.name}
                onChange={(e) => setLogoForm({ ...logoForm, name: e.target.value })}
                placeholder="e.g., Pizza Palace"
              />
            </div>
            <div className="space-y-2">
              <Label>Logo Image</Label>
              <div className="border-2 border-dashed rounded-lg p-4">
                {logoForm.logo_url ? (
                  <div className="space-y-2">
                    <div className="h-32 flex items-center justify-center bg-white rounded p-2">
                      <img
                        src={logoForm.logo_url}
                        alt="Logo Preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setLogoForm({ ...logoForm, logo_url: '' })}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Remove
                    </Button>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Image className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="text-sm text-gray-500">No logo uploaded</p>
                  </div>
                )}
                <Input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoImageUpload}
                  disabled={uploading}
                  className="mt-2"
                />
                {uploading && <p className="text-xs text-blue-600 mt-1">Uploading...</p>}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowLogoDialog(false)}>Cancel</Button>
              <Button onClick={handleSaveLogo}>
                {editingLogoIndex !== null ? 'Update' : 'Add'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Trust Badge Edit Dialog */}
      <Dialog open={showBadgeDialog} onOpenChange={setShowBadgeDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingBadgeIndex !== null ? 'Edit Badge' : 'Add Trust Badge'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Badge Text</Label>
              <Input
                value={badgeForm.name}
                onChange={(e) => setBadgeForm({ ...badgeForm, name: e.target.value })}
                placeholder="500+ Restaurants"
              />
            </div>
            <div className="space-y-2">
              <Label>Icon</Label>
              <Select value={badgeForm.icon} onValueChange={(v) => setBadgeForm({ ...badgeForm, icon: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Store">Store</SelectItem>
                  <SelectItem value="Shield">Shield</SelectItem>
                  <SelectItem value="Headphones">Headphones</SelectItem>
                  <SelectItem value="Lock">Lock</SelectItem>
                  <SelectItem value="CheckCircle">Check Circle</SelectItem>
                  <SelectItem value="Award">Award</SelectItem>
                  <SelectItem value="Users">Users</SelectItem>
                  <SelectItem value="TrendingUp">Trending Up</SelectItem>
                  <SelectItem value="Zap">Zap</SelectItem>
                  <SelectItem value="Globe">Globe</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowBadgeDialog(false)}>Cancel</Button>
              <Button onClick={handleSaveBadge}>
                {editingBadgeIndex !== null ? 'Update' : 'Add'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* WhatsApp Feature Edit Dialog */}
      <Dialog open={showWhatsappFeatureDialog} onOpenChange={setShowWhatsappFeatureDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingWhatsappFeatureIndex !== null ? 'Edit WhatsApp Feature' : 'Add WhatsApp Feature'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Feature Title</Label>
              <Input
                value={whatsappFeatureForm.title}
                onChange={(e) => setWhatsappFeatureForm({ ...whatsappFeatureForm, title: e.target.value })}
                placeholder="e.g., Instant Customer Engagement"
              />
            </div>
            <div className="space-y-2">
              <Label>Feature Description</Label>
              <Textarea
                value={whatsappFeatureForm.description}
                onChange={(e) => setWhatsappFeatureForm({ ...whatsappFeatureForm, description: e.target.value })}
                placeholder="Describe the feature..."
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowWhatsappFeatureDialog(false)}>Cancel</Button>
              <Button onClick={handleSaveWhatsappFeature}>
                {editingWhatsappFeatureIndex !== null ? 'Update Feature' : 'Add Feature'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Data Card Edit Dialog */}
      <Dialog open={showDataCardDialog} onOpenChange={setShowDataCardDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingDataCardIndex !== null ? 'Edit Data Card' : 'Add New Data Card'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Icon</Label>
              <Select value={dataCardForm.icon} onValueChange={(v) => setDataCardForm({ ...dataCardForm, icon: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Users">Users</SelectItem>
                  <SelectItem value="Star">Star</SelectItem>
                  <SelectItem value="FileText">FileText</SelectItem>
                  <SelectItem value="MessageCircle">MessageCircle</SelectItem>
                  <SelectItem value="Gift">Gift</SelectItem>
                  <SelectItem value="Bell">Bell</SelectItem>
                  <SelectItem value="Shield">Shield</SelectItem>
                  <SelectItem value="Zap">Zap</SelectItem>
                  <SelectItem value="Heart">Heart</SelectItem>
                  <SelectItem value="TrendingUp">TrendingUp</SelectItem>
                  <SelectItem value="DollarSign">DollarSign</SelectItem>
                  <SelectItem value="ShoppingCart">ShoppingCart</SelectItem>
                  <SelectItem value="Settings">Settings</SelectItem>
                  <SelectItem value="Lock">Lock</SelectItem>
                  <SelectItem value="Globe">Globe</SelectItem>
                  <SelectItem value="Phone">Phone</SelectItem>
                  <SelectItem value="Mail">Mail</SelectItem>
                  <SelectItem value="Calendar">Calendar</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Title</Label>
              <Input
                value={dataCardForm.title}
                onChange={(e) => setDataCardForm({ ...dataCardForm, title: e.target.value })}
                placeholder="Enter the card title..."
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={dataCardForm.description}
                onChange={(e) => setDataCardForm({ ...dataCardForm, description: e.target.value })}
                placeholder="Enter the card description..."
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowDataCardDialog(false)}>Cancel</Button>
              <Button onClick={handleSaveDataCard}>
                {editingDataCardIndex !== null ? 'Update Card' : 'Add Card'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* FAQ Edit Dialog */}
      <Dialog open={showFaqDialog} onOpenChange={setShowFaqDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingFaqIndex !== null ? 'Edit FAQ' : 'Add New FAQ'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Question</Label>
              <Input
                value={faqForm.question}
                onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
                placeholder="Enter the question..."
              />
            </div>
            <div className="space-y-2">
              <Label>Answer</Label>
              <Textarea
                value={faqForm.answer}
                onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
                placeholder="Enter the answer..."
                rows={4}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowFaqDialog(false)}>Cancel</Button>
              <Button onClick={handleSaveFaqItem}>
                {editingFaqIndex !== null ? 'Update FAQ' : 'Add FAQ'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Feature Edit Dialog */}
      <Dialog open={showFeatureDialog} onOpenChange={setShowFeatureDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingFeatureIndex !== null ? 'Edit Feature' : 'Add Feature'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Icon</Label>
              <Select value={featureForm.icon} onValueChange={(v) => setFeatureForm({ ...featureForm, icon: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Store">Store</SelectItem>
                  <SelectItem value="ShoppingBag">Shopping Bag</SelectItem>
                  <SelectItem value="Smartphone">Smartphone</SelectItem>
                  <SelectItem value="BarChart3">Analytics</SelectItem>
                  <SelectItem value="Palette">Palette</SelectItem>
                  <SelectItem value="ChefHat">Chef Hat</SelectItem>
                  <SelectItem value="Truck">Truck</SelectItem>
                  <SelectItem value="Users">Users</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Title</Label>
              <Input
                value={featureForm.title}
                onChange={(e) => setFeatureForm({ ...featureForm, title: e.target.value })}
                placeholder="e.g., Digital Menu"
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={featureForm.description}
                onChange={(e) => setFeatureForm({ ...featureForm, description: e.target.value })}
                placeholder="Describe the feature..."
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label>Preview Image</Label>
              <div className="border-2 border-dashed rounded-lg p-4">
                {featureForm.image_url ? (
                  <div className="space-y-2">
                    <img
                      src={featureForm.image_url}
                      alt="Preview"
                      className="w-full h-48 object-cover rounded"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setFeatureForm({ ...featureForm, image_url: '' })}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Remove
                    </Button>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Image className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="text-sm text-gray-500">No image uploaded</p>
                  </div>
                )}
                <Input
                  type="file"
                  accept="image/*"
                  onChange={handleFeatureImageUpload}
                  disabled={uploading}
                  className="mt-2"
                />
                {uploading && <p className="text-xs text-blue-600 mt-1">Uploading...</p>}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Preview Video (Optional)</Label>
              <div className="border-2 border-dashed rounded-lg p-4">
                {featureForm.video_url ? (
                  <div className="space-y-2">
                    <video
                      src={featureForm.video_url}
                      className="w-full h-48 object-cover rounded"
                      controls
                      muted
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setFeatureForm({ ...featureForm, video_url: '' })}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Remove Video
                    </Button>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Video className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="text-sm text-gray-500">No video uploaded</p>
                  </div>
                )}
                <Input
                  type="file"
                  accept="video/mp4,video/webm,video/ogg"
                  onChange={handleFeatureVideoUpload}
                  disabled={uploading}
                  className="mt-2"
                />
                {uploading && <p className="text-xs text-blue-600 mt-1">Uploading video...</p>}
                <p className="text-xs text-gray-500 mt-2">Upload a video that will be shown in the phone mockup preview</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowFeatureDialog(false)}>Cancel</Button>
              <Button onClick={handleSaveFeatureItem}>
                {editingFeatureIndex !== null ? 'Update' : 'Add'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Business Type Edit Dialog */}
      <Dialog open={showBusinessDialog} onOpenChange={setShowBusinessDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingBusinessIndex !== null ? 'Edit Business Type' : 'Add Business Type'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Business Title</Label>
              <Input
                value={businessForm.title}
                onChange={(e) => setBusinessForm({ ...businessForm, title: e.target.value })}
                placeholder="e.g., Restaurants"
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={businessForm.description}
                onChange={(e) => setBusinessForm({ ...businessForm, description: e.target.value })}
                placeholder="Brief description..."
                rows={2}
              />
            </div>
            <div className="space-y-2">
              <Label>Background Image</Label>
              <div className="border-2 border-dashed rounded-lg p-4">
                {businessForm.image_url ? (
                  <div className="space-y-2">
                    <img
                      src={businessForm.image_url}
                      alt="Preview"
                      className="w-full h-48 object-cover rounded"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setBusinessForm({ ...businessForm, image_url: '' })}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Remove
                    </Button>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Image className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="text-sm text-gray-500">No image uploaded</p>
                  </div>
                )}
                <Input
                  type="file"
                  accept="image/*"
                  onChange={handleBusinessImageUpload}
                  disabled={uploading}
                  className="mt-2"
                />
                {uploading && <p className="text-xs text-blue-600 mt-1">Uploading...</p>}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowBusinessDialog(false)}>Cancel</Button>
              <Button onClick={handleSaveBusinessType}>
                {editingBusinessIndex !== null ? 'Update' : 'Add'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Package Dialog */}
      <Dialog open={showPackageDialog} onOpenChange={setShowPackageDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Package: {packageForm?.name}</DialogTitle>
          </DialogHeader>

          {packageForm && (
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Package Name</Label>
                  <Input
                    value={packageForm.name}
                    onChange={(e) => setPackageForm({ ...packageForm, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Badge Text</Label>
                  <Input
                    value={packageForm.badge}
                    onChange={(e) => setPackageForm({ ...packageForm, badge: e.target.value })}
                    placeholder="POPULAR, BEST VALUE, etc."
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Description</Label>
                <Input
                  value={packageForm.description}
                  onChange={(e) => setPackageForm({ ...packageForm, description: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Monthly Price (PKR)</Label>
                  <Input
                    type="number"
                    value={packageForm.price_monthly}
                    onChange={(e) => setPackageForm({ ...packageForm, price_monthly: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Yearly Price (PKR)</Label>
                  <Input
                    type="number"
                    value={packageForm.price_yearly}
                    onChange={(e) => setPackageForm({ ...packageForm, price_yearly: Number(e.target.value) })}
                  />
                  <p className="text-xs text-gray-500">Set to 0 if yearly billing not available</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  checked={packageForm.is_popular}
                  onCheckedChange={(checked) => setPackageForm({ ...packageForm, is_popular: checked })}
                />
                <Label>Mark as Popular (adds highlight border)</Label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Features</Label>
                  <Button variant="outline" size="sm" onClick={addFeature}>
                    <Plus className="w-4 h-4 mr-1" />
                    Add Feature
                  </Button>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {packageForm.features.map((feature, index) => (
                    <div key={index} className="flex items-center gap-2 p-2 border rounded">
                      <Switch
                        checked={feature.included}
                        onCheckedChange={(checked) => updateFeature(index, 'included', checked)}
                      />
                      <Input
                        value={feature.text}
                        onChange={(e) => updateFeature(index, 'text', e.target.value)}
                        placeholder="Feature text..."
                        className="flex-1"
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeFeature(index)}
                      >
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <Button variant="outline" onClick={() => setShowPackageDialog(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSavePackage}>
                  Save Package
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}