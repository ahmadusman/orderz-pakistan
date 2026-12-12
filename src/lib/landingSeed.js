// One-time seed for the LandingContent 'home' record.
//
// Every value here is a verbatim copy of what src/pages/Landing.jsx used to
// hardcode, so the first deploy renders exactly the same page. Editing a block
// (in the LandingContent record) is what changes the page from then on.

export const LANDING_SEED_BLOCKS = [
  {
    id: 'hero',
    type: 'hero',
    visible: true,
    data: {
      eyebrow: 'All-In-One Restaurant Platform',
      heading: 'The Smarter Way to Run Your',
      heading_highlight: 'Restaurant',
      subheading:
        'OrderFlow is the all-in-one restaurant OS — online ordering, POS, kitchen display, loyalty, staff management, analytics, and WhatsApp marketing in one platform.',
      bullets: ['No credit card needed', 'Free plan forever', 'Setup in 5 minutes'],
      primary_btn: { label: 'Start for Free', href: '/VendorOnboarding' },
      secondary_btn: { label: 'See How It Works', href: '#features' },
      show_mockup: true,
    },
  },
  {
    id: 'stats',
    type: 'stats',
    visible: true,
    data: {
      bg_style: 'white',
      items: [
        { value: '2,000+', label: 'Restaurants' },
        { value: '50M+', label: 'Orders Processed' },
        { value: '98%', label: 'Uptime SLA' },
        { value: '4.9★', label: 'Average Rating' },
      ],
    },
  },
  {
    id: 'products',
    type: 'products',
    visible: true,
    data: {
      eyebrow: 'Full Product Suite',
      heading: 'Every Tool Your Restaurant Needs',
      subheading:
        'Start with one product and grow. Every OrderFlow module is deeply integrated so your data and customers move seamlessly.',
      items: [
        { icon: 'Globe', title: 'Online Ordering', text: 'Beautiful mobile-optimised menu with WhatsApp, pickup & delivery ordering built-in.', tag: 'Core', color: '#6366F1', bg: '#EEF2FF' },
        { icon: 'Receipt', title: 'POS System', text: 'Full point-of-sale with barcode scanning, table assignment, and thermal receipt printing.', tag: 'Core', color: '#3B82F6', bg: '#EFF6FF' },
        { icon: 'ChefHat', title: 'Kitchen Display', text: 'Real-time order tickets on kitchen screens. Section-aware routing for bar, grill & pastry.', tag: 'Operations', color: '#F59E0B', bg: '#FFFBEB' },
        { icon: 'Tablet', title: 'Self-Serve Kiosk', text: 'Reduce queue lines with a beautiful self-ordering kiosk with token display.', tag: 'Operations', color: '#10B981', bg: '#ECFDF5' },
        { icon: 'QrCode', title: 'Dine-in QR Ordering', text: 'Scan-and-order from the table. No app install needed — just a QR code.', tag: 'Dine-in', color: '#8B5CF6', bg: '#F5F3FF' },
        { icon: 'Truck', title: 'Delivery Management', text: 'Assign riders, track zones, and manage delivery fees — all in one place.', tag: 'Delivery', color: '#06B6D4', bg: '#ECFEFF' },
        { icon: 'Star', title: 'Loyalty Program', text: 'Gamified rewards with points, tiers, and redeemable loyalty currency.', tag: 'Retention', color: '#EAB308', bg: '#FEFCE8' },
        { icon: 'Zap', title: 'Marketing & WhatsApp', text: 'Send bulk WhatsApp campaigns, automate follow-ups, and run targeted promotions.', tag: 'Marketing', color: '#22C55E', bg: '#F0FDF4' },
        { icon: 'BarChart3', title: 'Analytics & Reports', text: 'Revenue trends, best-sellers, peak hours, customer insights, and forecasting.', tag: 'Intelligence', color: '#EC4899', bg: '#FDF2F8' },
        { icon: 'Users', title: 'Staff Management', text: 'Role-based access, shift scheduling, GPS clock-in/out, and payroll tracking.', tag: 'HR', color: '#0EA5E9', bg: '#F0F9FF' },
        { icon: 'Smartphone', title: 'PWA Mobile App', text: 'Give customers a branded installable app — no App Store needed.', tag: 'Branding', color: '#7C3AED', bg: '#F5F3FF' },
        { icon: 'Tag', title: 'Coupons & Promos', text: 'Create discount codes with usage limits, expiry, and order-type targeting.', tag: 'Marketing', color: '#F43F5E', bg: '#FFF1F2' },
      ],
    },
  },
  {
    id: 'features',
    type: 'feature_grid',
    visible: true,
    data: {
      variant: 'rows',
      items: [
        {
          title: 'One Platform. Every Channel.',
          subtitle: 'Online · Dine-in · Counter · Kiosk · Delivery',
          text: 'Whether a customer orders from your website, scans a QR at the table, walks up to the counter, or uses a kiosk — every order flows into a single dashboard with live status and notifications.',
          image_url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=700&q=80',
          reverse: false,
          accent: '#6366F1',
          bullets: ['Real-time order sync across all channels', 'Single kitchen display for all sources', 'Consolidated daily reporting'],
          cta: { label: 'Get Started', href: '/VendorOnboarding' },
        },
        {
          title: 'Menu Builder That Sells More',
          subtitle: 'AI-assisted • Multi-platform import',
          text: 'Build your menu once and publish everywhere. Import from GloriaFood, a menu photo, or a CSV in seconds with AI. Set size variations, add-ons, customisation groups, and smart combo suggestions.',
          image_url: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=700&q=80',
          reverse: true,
          accent: '#F59E0B',
          bullets: ['AI menu import from photos & GloriaFood', 'Unlimited add-ons & customisations', 'Real-time availability toggle'],
          cta: { label: 'Get Started', href: '/VendorOnboarding' },
        },
        {
          title: 'Customer Retention Engine',
          subtitle: 'Loyalty • CRM • WhatsApp Marketing',
          text: 'Know your best customers by name. Automate WhatsApp messages, run personalised campaigns, and reward repeat visits with points, badges, and redeemable cashback.',
          image_url: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=700&q=80',
          reverse: false,
          accent: '#22C55E',
          bullets: ['Automated post-order WhatsApp', 'Points + tier loyalty system', 'Customer spend analytics'],
          cta: { label: 'Get Started', href: '/VendorOnboarding' },
        },
      ],
    },
  },
  {
    id: 'integrations',
    type: 'logo_marquee',
    visible: true,
    data: {
      variant: 'integrations',
      eyebrow: 'Works with everything you use',
      heading: 'Powerful Integrations',
      subheading:
        'Connect your existing tools. OrderFlow plays nice with the platforms you already rely on.',
      items: [],
    },
  },
  {
    id: 'testimonials',
    type: 'testimonials',
    visible: true,
    data: {
      eyebrow: 'Real Results',
      heading: 'Restaurants Love OrderFlow',
      items: [
        {
          quote: 'OrderFlow completely transformed our operations. We went from paper orders to a fully digital system in 2 days. Revenue is up 35%.',
          name: 'Ahmed Al-Rashidi',
          role: 'Owner, The Grill House',
          avatar: 'A',
          color: '#6366F1',
          rating: 5,
        },
        {
          quote: 'The WhatsApp integration is incredible. Our repeat customer rate went from 20% to 58% in 3 months. The loyalty program actually works!',
          name: 'Sara Khan',
          role: 'Manager, Café Luxe',
          avatar: 'S',
          color: '#EC4899',
          rating: 5,
        },
        {
          quote: 'Managing 3 locations was a nightmare before OrderFlow. Now everything is in one dashboard. The analytics alone paid for the subscription.',
          name: 'Omar Farooq',
          role: 'Owner, Pizza Palace (3 branches)',
          avatar: 'O',
          color: '#F59E0B',
          rating: 5,
        },
      ],
    },
  },
  {
    id: 'pricing',
    type: 'pricing',
    visible: true,
    data: {
      eyebrow: 'Transparent Pricing',
      heading: 'Plans for Every Stage',
      note: 'Start free. Scale as you grow. No hidden fees.',
      plans: [
        {
          name: 'Orderz Light',
          price: 'Rs 15,000',
          period: '/year',
          desc: 'Front-end app, Design Studio and WhatsApp ordering.',
          color: '#6B7280',
          features: ['Front-end app (PWA + Play Store)', 'Design Studio', 'WhatsApp ordering', 'Digital menu with QR code', '0% commission'],
          cta: { label: 'Start Free Trial', href: '/VendorOnboarding' },
          highlighted: false,
        },
        {
          name: 'All-in-One',
          price: 'Rs 5,000',
          period: '/mo',
          desc: 'Everything for a single restaurant.',
          color: '#22C55E',
          features: ['Everything in Orderz Light', 'POS System', 'Kitchen Display', 'Table management', 'Staff management', 'Loyalty program & gift cards', 'Delivery management'],
          cta: { label: 'Start Free Trial', href: '/VendorOnboarding' },
          highlighted: true,
        },
        {
          name: 'Multi-Branch & Chains',
          price: 'Custom',
          period: '',
          desc: 'For groups running several locations.',
          color: '#8B5CF6',
          features: ['Everything in All-in-One', 'Multi-location management', 'Restaurant groups', 'Consolidated reporting', 'Priority support', 'Custom integrations'],
          cta: { label: 'Contact Us', href: '/VendorOnboarding' },
          highlighted: false,
        },
      ],
    },
  },
  {
    id: 'cta',
    type: 'cta_banner',
    visible: true,
    data: {
      heading: 'Ready to Grow Your Restaurant?',
      text: 'Join 2,000+ restaurants already using OrderFlow to streamline operations and increase sales. Set up in under 5 minutes.',
      bg_style: 'violet',
      button: { label: 'Start for Free', href: '/VendorOnboarding' },
      secondary_button: { label: 'Login to Dashboard', href: '/StaffLogin' },
    },
  },
];