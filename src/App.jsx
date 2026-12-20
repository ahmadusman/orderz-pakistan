import './App.css'
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import VisualEditAgent from '@/lib/VisualEditAgent'
import NavigationTracker from '@/lib/NavigationTracker'
import SEOIndexController from '@/lib/SEOIndexController'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom'; // Added Navigate
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';

import ComparisonPageRoute from './pages/ComparisonPage';
import WebMenu from './pages/WebMenu';
import VendorLandingPage from './pages/VendorLandingPage';
import VendorLegal from './pages/VendorLegal';
import CustomerMenu from './pages/CustomerMenu';
import CustomerProfile from './pages/CustomerProfile';
import CustomerDisplay from './pages/CustomerDisplay';
import Landing from './pages/Landing';
import KioskView from './pages/KioskView';
import TokenQueueDisplay from './pages/TokenQueueDisplay';
import SquarePOSIntegration from './pages/SquarePOSIntegration';
import SquareCallback from './pages/SquareCallback';
import ToastPOSIntegration from './pages/ToastPOSIntegration';
import CloverPOSIntegration from './pages/CloverPOSIntegration';
import CanadaPage from './pages/Canada';
import PakistanPage from './pages/Pakistan';
import CompetitorComparison from './pages/CompetitorComparison';
import GiftCardManagement from './pages/GiftCardManagement';
import CustomerCredit from './pages/CustomerCredit';
import StandardPOS from './pages/StandardPOS';
import QRCodeDesigner from './pages/QRCodeDesigner';
import DeliveryRiderFlow from './pages/DeliveryRiderFlow';
import SupportAssistant from './pages/SupportAssistant';
import PCICompliance from './pages/PCICompliance';
import CardTerminalSettings from './pages/CardTerminalSettings';
import Features from './pages/Features';
import About from './pages/About';
import Pricing from './pages/Pricing';
import FAQ from './pages/FAQ';
import WebsiteChannels from './pages/WebsiteChannels';
import Reviews from './pages/Reviews';
import PendingPayments from './pages/PendingPayments';
import Money from './pages/Money';
import Printers from './pages/Printers';
import ReviewForm from './pages/ReviewForm';
import FeaturePreview from './pages/FeaturePreview';
import ClaimRestaurant from './pages/ClaimRestaurant';
import GloriaFoodAlternative from './pages/GloriaFoodAlternative';
import LifetimeSubscription from './pages/LifetimeSubscription';
import PayPalReturn from './pages/PayPalReturn';
import BankReturn from './pages/BankReturn';
import OrderStatus from './pages/OrderStatus';
import CustomDomainRedirect from '@/components/CustomDomainRedirect';
import CustomLandingGate from '@/components/customPages/CustomLandingGate';
import CustomPageView from './pages/CustomPageView';
import OAuthConsent from './pages/OAuthConsent';
import DialogHost from '@/components/ui/DialogHost';
import ModuleGate from '@/components/guards/ModuleGate';
import OrderAlertProvider from '@/components/alerts/OrderAlertProvider';

// moduleId each gated page requires. Keys mirror the page component names used
// in the dynamic pagesConfig loop + explicit routes below. The moduleId is
// resolved against NAV_ITEMS_BY_ID (single source of truth in vendorNav) so the
// route guard and the sidebar read the exact same minPlan. StandardPOS is
// omitted here on purpose: it resolves its vendor via a terminal token (not a
// logged-in session), so its gate is enforced server-side in managePOSTerminal.
const GATED_MODULE_BY_PAGE = {
  KitchenDisplay: 'kitchen',
  DiningTableManager: 'tables',
  LoyaltyManagement: 'loyalty',
  InventoryManagement: 'inventory',
  DesignStudio: 'design_studio',
  PWASettings: 'pwa',
  DeliveryManagement: 'delivery',
  CRM: 'crm',
  VendorMarketing: 'whatsapp_campaigns',
  CouponManagement: 'coupons',
  StaffManagement: 'staff',
  InvoiceManagement: 'invoicing',
  ProfitCalculator: 'profit_calc',
  DeliveryZoneManagement: 'delivery_zones',
  GiftCardManagement: 'gift_cards',
  DeliveryRiderFlow: 'riders',
  Reviews: 'reviews',
  Money: 'money',
};

// Tablet surfaces opened via a ?vendor= URL param (no vendor login). The guard
// resolves the vendor's plan from the public-readable PublicVendorProfile so a
// kitchen/kiosk tablet still works, while a non-entitled vendor's surface is blocked.
// WaiterInterface is empty here on purpose: like StandardPOS it authenticates via a
// terminal token, so its gate is enforced server-side in managePOSTerminal.
const URL_VENDOR_GATED = new Set();

// Load pages from config
const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];

// Wrapper for the Layout
const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

// --- NEW PROTECTION COMPONENT ---
// This uses your existing Auth Context to check login status
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, isLoadingAuth, isLoadingPublicSettings } = useAuth();

  // Wait for auth check to complete before deciding to redirect
  if (isLoadingAuth || isLoadingPublicSettings) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/StaffLogin" replace />;
  }

  return children;
};

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError } = useAuth();

  // 1. Loading State
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // 2. Handle Fatal Errors (User not registered)
  if (authError && authError.type === 'user_not_registered') {
    return <UserNotRegisteredError />;
  }

  // If auth_required and no token at all, redirect to login
  // (but still render routes so public pages work)

  // 3. Define Routes
  // OrderAlertProvider mounts ABOVE the router outlet inside the
  // authenticated shell, so the new-order alert survives navigation and
  // fires on every vendor route (see src/components/alerts/OrderAlertProvider.jsx).
  return (
    <OrderAlertProvider>
    <Routes>

      {/* --- FULLY PUBLIC ROUTES (no auth needed) --- */}
      <Route path="/WebMenu" element={<WebMenu />} />
      <Route path="/vendor/:slug" element={<VendorLandingPage />} />
      <Route path="/VendorTerms" element={<VendorLegal docType="terms" />} />
      <Route path="/VendorPrivacy" element={<VendorLegal docType="privacy" />} />
      <Route path="/VendorAccountDeletion" element={<VendorLegal docType="deletion" />} />
      <Route path="/AppMenu" element={<CustomerMenu />} />
      <Route path="/CustomerProfile" element={<CustomerProfile />} />
      <Route path="/CustomerDisplay" element={<CustomerDisplay />} />
      <Route path="/ClaimRestaurant" element={<ClaimRestaurant />} />
      {/* MCP consent page — must stay outside every auth guard: the page
          handles the signed-out case itself and preserves the ctx on login. */}
      <Route path="/oauth/consent" element={<OAuthConsent />} />
      <Route path="/ReviewForm" element={<ReviewForm />} />
      <Route path="/gloriafood-alternative" element={<GloriaFoodAlternative />} />
      <Route path="/lifetime-subscription" element={<LifetimeSubscription />} />
      <Route path="/PayPalReturn" element={<PayPalReturn />} />
      <Route path="/BankReturn" element={<BankReturn />} />
      {/* Where a hosted payment (PayFast SUCCESS_URL / FAILURE_URL) returns the
          customer: reads the order's payment_status from the database, polls
          while the callback is still in flight, and never trusts the URL. */}
      <Route path="/OrderStatus" element={<OrderStatus />} />
      <Route path="/SquareCallback" element={<SquareCallback />} />
      <Route path="/compare/:slug" element={<CompetitorComparison />} />

      <Route path="/ComparisonPage" element={
        <LayoutWrapper currentPageName="ComparisonPage">
          <ComparisonPageRoute />
        </LayoutWrapper>
      } />
      <Route path="/landing" element={<Landing />} />
      <Route path="/KioskView" element={<ModuleGate moduleId="kiosk" allowUrlVendor><KioskView /></ModuleGate>} />
      <Route path="/TokenQueueDisplay" element={<ModuleGate moduleId="token" allowUrlVendor><TokenQueueDisplay /></ModuleGate>} />
      <Route path="/StandardPOS" element={<StandardPOS />} />
      <Route path="/Features" element={<Features />} />
      <Route path="/About" element={<About />} />
      <Route path="/Pricing" element={<Pricing />} />
      <Route path="/FAQ" element={<FAQ />} />

      {/* --- PUBLIC ROUTES --- */}
      
      {/* Redirect duplicate/legacy routes to canonical URLs */}
      <Route path="/Home" element={<Navigate to="/" replace />} />
      <Route path="/Index" element={<Navigate to="/" replace />} />
      <Route path="/CompetitorComparison" element={<Navigate to="/ComparisonPage" replace />} />

      {/* SITE ROOT. CustomLandingGate runs the landing-page check BEFORE the
          default home is rendered: a CustomPage with isLandingPage = true AND
          status = "published" is served here (sandboxed iframe) to every
          visitor; otherwise the default home renders as the fallback. */}
      <Route path="/" element={
        <CustomDomainRedirect>
          <CustomLandingGate>
            <LayoutWrapper currentPageName="Home">
               {Pages['Home'] ? <Pages.Home /> : <Pages.Accounting />} 
            </LayoutWrapper>
          </CustomLandingGate>
        </CustomDomainRedirect>
      } />

      {/* LOGIN & ONBOARDING */}
      <Route path="/StaffLogin" element={
        <LayoutWrapper currentPageName="StaffLogin">
          {Pages['StaffLogin'] ? <Pages.StaffLogin /> : <div>Login Page Not Found</div>}
        </LayoutWrapper>
      } />
      
      <Route path="/VendorOnboarding" element={
        <LayoutWrapper currentPageName="VendorOnboarding">
          {Pages['VendorOnboarding'] ? <Pages.VendorOnboarding /> : <div>Onboarding Page Not Found</div>}
        </LayoutWrapper>
      } />

      {/* --- PROTECTED ROUTES --- */}
      
      {/* DASHBOARD (Wrapped in ProtectedRoute) */}
      <Route path="/VendorDashboard" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="VendorDashboard">
            {Pages['VendorDashboard'] ? <Pages.VendorDashboard /> : <div>Dashboard Not Found</div>}
          </LayoutWrapper>
        </ProtectedRoute>
      } />

      <Route path="/FeaturePreview/:moduleId" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="FeaturePreview">
            <FeaturePreview />
          </LayoutWrapper>
        </ProtectedRoute>
      } />

      {/* --- DYNAMIC ROUTES (For everything else) --- */}
      {/* This maps all other pages automatically, but skips the ones we defined above */}
      {Object.entries(Pages).map(([path, Page]) => {
        if (['Home', 'StaffLogin', 'VendorOnboarding', 'VendorDashboard', 'Index', 'Analytics', 'ReportsDashboard', 'RiderCashReconciliation'].includes(path)) return null;
        const moduleId = GATED_MODULE_BY_PAGE[path];
        const allowUrlVendor = URL_VENDOR_GATED.has(path);
        const content = moduleId
          ? <ModuleGate moduleId={moduleId} allowUrlVendor={allowUrlVendor}><Page /></ModuleGate>
          : <Page />;
        return (
          <Route
            key={path}
            path={`/${path}`}
            element={
              <LayoutWrapper currentPageName={path}>
                {content}
              </LayoutWrapper>
            }
          />
        );
      })}

      <Route path="/CloverPOSIntegration" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="CloverPOSIntegration">
            <CloverPOSIntegration />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/ToastPOSIntegration" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="ToastPOSIntegration">
            <ToastPOSIntegration />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/SquarePOSIntegration" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="SquarePOSIntegration">
            <SquarePOSIntegration />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/GiftCardManagement" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="GiftCardManagement">
            <ModuleGate moduleId="gift_cards"><GiftCardManagement /></ModuleGate>
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      {/* Udhaar / customer credit — receivables, statements, aging. */}
      <Route path="/CustomerCredit" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="CustomerCredit">
            <ModuleGate moduleId="credit"><CustomerCredit /></ModuleGate>
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/QRCodeDesigner" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="QRCodeDesigner">
            <QRCodeDesigner />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/DeliveryRiderFlow" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="DeliveryRiderFlow">
            <ModuleGate moduleId="riders"><DeliveryRiderFlow /></ModuleGate>
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/SupportAssistant" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="SupportAssistant">
            <SupportAssistant />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/PCICompliance" element={<PCICompliance />} />
      <Route path="/CardTerminalSettings" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="CardTerminalSettings">
            <CardTerminalSettings />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/WebsiteChannels" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="WebsiteChannels">
            <WebsiteChannels />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/Money" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="Money">
            <ModuleGate moduleId="money"><Money /></ModuleGate>
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      {/* Money-section consolidation: the old financial screens keep their URLs
          and redirect to their Money tab, so bookmarks and every internal link
          (dashboard tiles, alerts) keep landing on the right screen. */}
      <Route path="/CashManagement" element={<Navigate to="/Money?tab=cash" replace />} />
      <Route path="/ReportsDashboard" element={<Navigate to="/Money?tab=insights&view=reports" replace />} />
      <Route path="/Analytics" element={<Navigate to="/Money?tab=insights&view=analytics" replace />} />
      <Route path="/RiderCashReconciliation" element={<Navigate to="/Money?tab=cash" replace />} />
      <Route path="/DayEndHistory" element={<Navigate to="/Money?tab=day_end" replace />} />
      <Route path="/OrderSources" element={<Navigate to="/Money?tab=insights&view=order_sources" replace />} />
      <Route path="/Reviews" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="Reviews">
            <ModuleGate moduleId="reviews"><Reviews /></ModuleGate>
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/PendingPayments" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="PendingPayments">
            <PendingPayments />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      <Route path="/POSOverrideReport" element={<Navigate to="/Money?tab=audits&sub=overrides" replace />} />
      <Route path="/Printers" element={
        <ProtectedRoute>
          <LayoutWrapper currentPageName="Printers">
            <Printers />
          </LayoutWrapper>
        </ProtectedRoute>
      } />
      {/* Public Custom Pages: a published CustomPage renders at /p/<slug>. */}
      <Route path="/p/:slug" element={<CustomPageView />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </OrderAlertProvider>
  );
};


function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <NavigationTracker />
          <SEOIndexController />
          <Routes>
            <Route path="/canada" element={<CanadaPage />} />
            <Route path="/Canada" element={<Navigate to="/canada" replace />} />
            <Route path="/pakistan" element={<PakistanPage />} />
            <Route path="/Pakistan" element={<Navigate to="/pakistan" replace />} />
            <Route path="*" element={<AuthenticatedApp />} />
          </Routes>
        </Router>
        <Toaster />
        <DialogHost />
        <VisualEditAgent />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App