/**
 * pages.config.js - Page routing configuration
 * 
 * This file is AUTO-GENERATED. Do not add imports or modify PAGES manually.
 * Pages are auto-registered when you create files in the ./pages/ folder.
 * 
 * THE ONLY EDITABLE VALUE: mainPage
 * This controls which page is the landing page (shown when users visit the app).
 * 
 * Example file structure:
 * 
 *   import HomePage from './pages/HomePage';
 *   import Dashboard from './pages/Dashboard';
 *   import Settings from './pages/Settings';
 *   
 *   export const PAGES = {
 *       "HomePage": HomePage,
 *       "Dashboard": Dashboard,
 *       "Settings": Settings,
 *   }
 *   
 *   export const pagesConfig = {
 *       mainPage: "HomePage",
 *       Pages: PAGES,
 *   };
 * 
 * Example with Layout (wraps all pages):
 *
 *   import Home from './pages/Home';
 *   import Settings from './pages/Settings';
 *   import __Layout from './Layout.jsx';
 *
 *   export const PAGES = {
 *       "Home": Home,
 *       "Settings": Settings,
 *   }
 *
 *   export const pagesConfig = {
 *       mainPage: "Home",
 *       Pages: PAGES,
 *       Layout: __Layout,
 *   };
 *
 * To change the main page from HomePage to Dashboard, use find_replace:
 *   Old: mainPage: "HomePage",
 *   New: mainPage: "Dashboard",
 *
 * The mainPage value must match a key in the PAGES object exactly.
 */
import AdminAnalytics from './pages/AdminAnalytics';
import AdminContentManagement from './pages/AdminContentManagement';
import AdminDashboard from './pages/AdminDashboard';
import AdminMarketingAutomation from './pages/AdminMarketingAutomation';
import Analytics from './pages/Analytics';
import AppDownloads from './pages/AppDownloads';
import BackupManagement from './pages/BackupManagement';
import CRM from './pages/CRM';
import CaseStudyCafe from './pages/CaseStudyCafe';
import CaseStudyFoodTruck from './pages/CaseStudyFoodTruck';
import CaseStudyHomeChef from './pages/CaseStudyHomeChef';
import CaseStudyRestaurant from './pages/CaseStudyRestaurant';
import CouponManagement from './pages/CouponManagement';
import CustomerAccount from './pages/CustomerAccount';
import CustomerLoyalty from './pages/CustomerLoyalty';
import CustomerMenu from './pages/CustomerMenu';
import CustomerOrderHistory from './pages/CustomerOrderHistory';
import DeliveryManagement from './pages/DeliveryManagement';
import DeliveryZoneManagement from './pages/DeliveryZoneManagement';
import DesignStudio from './pages/DesignStudio';
import FacebookBioManager from './pages/FacebookBioManager';
import FacebookLinkInBio from './pages/FacebookLinkInBio';
import FeedbackManagement from './pages/FeedbackManagement';
import Home from './pages/Home';
import Index from './pages/Index';
import InventoryManagement from './pages/InventoryManagement';
import InstagramBioManager from './pages/InstagramBioManager';
import InstagramLinkInBio from './pages/InstagramLinkInBio';
import InvoiceManagement from './pages/InvoiceManagement';
import ItemPriceCalculator from './pages/ItemPriceCalculator';
import KitchenDisplay from './pages/KitchenDisplay';
import LoyaltyManagement from './pages/LoyaltyManagement';
import Menu from './pages/Menu';
import MenuManagement from './pages/MenuManagement';
import OrderManagement from './pages/OrderManagement';
import OrderManagementApp from './pages/OrderManagementApp';
import OrderManagementMobile from './pages/OrderManagementMobile';
import PWASettings from './pages/PWASettings';
import PaymentCancelled from './pages/PaymentCancelled';
import PaymentSuccess from './pages/PaymentSuccess';
import PrivacyPolicy from './pages/PrivacyPolicy';
import ProfitCalculator from './pages/ProfitCalculator';
import ReportsDashboard from './pages/ReportsDashboard';
import RiderCashReconciliation from './pages/RiderCashReconciliation';
import StaffActivityLog from './pages/StaffActivityLog';
import StaffLogin from './pages/StaffLogin';
import StaffManagement from './pages/StaffManagement';
import StoreSettings from './pages/StoreSettings';
import SupportCenter from './pages/SupportCenter';
import SurveyManagement from './pages/SurveyManagement';
import DiningTableManager from './pages/DiningTableManager';
import TemplateManagement from './pages/TemplateManagement';
import TermsAndConditions from './pages/TermsAndConditions';
import VendorDashboard from './pages/VendorDashboard';
import VendorDomainSettings from './pages/VendorDomainSettings';
import VendorMarketing from './pages/VendorMarketing';
import VendorOnboarding from './pages/VendorOnboarding';
import VendorPayment from './pages/VendorPayment';
import WaiterInterface from './pages/WaiterInterface';
import AccountDeletion from './pages/AccountDeletion';
import __Layout from './Layout.jsx';


export const PAGES = {
    "AdminAnalytics": AdminAnalytics,
    "AdminContentManagement": AdminContentManagement,
    "AdminDashboard": AdminDashboard,
    "AdminMarketingAutomation": AdminMarketingAutomation,
    "Analytics": Analytics,
    "AppDownloads": AppDownloads,
    "BackupManagement": BackupManagement,
    "CRM": CRM,
    "CaseStudyCafe": CaseStudyCafe,
    "CaseStudyFoodTruck": CaseStudyFoodTruck,
    "CaseStudyHomeChef": CaseStudyHomeChef,
    "CaseStudyRestaurant": CaseStudyRestaurant,
    "CouponManagement": CouponManagement,
    "CustomerAccount": CustomerAccount,
    "CustomerLoyalty": CustomerLoyalty,
    "CustomerMenu": CustomerMenu,
    "CustomerOrderHistory": CustomerOrderHistory,
    "DeliveryManagement": DeliveryManagement,
    "DeliveryZoneManagement": DeliveryZoneManagement,
    "DesignStudio": DesignStudio,
    "FacebookBioManager": FacebookBioManager,
    "FacebookLinkInBio": FacebookLinkInBio,
    "FeedbackManagement": FeedbackManagement,
    "Home": Home,
    "Index": Index,
    "InventoryManagement": InventoryManagement,
    "InstagramBioManager": InstagramBioManager,
    "InstagramLinkInBio": InstagramLinkInBio,
    "InvoiceManagement": InvoiceManagement,
    "ItemPriceCalculator": ItemPriceCalculator,
    "KitchenDisplay": KitchenDisplay,
    "LoyaltyManagement": LoyaltyManagement,
    "Menu": Menu,
    "MenuManagement": MenuManagement,
    "OrderManagement": OrderManagement,
    "OrderManagementApp": OrderManagementApp,
    "OrderManagementMobile": OrderManagementMobile,
    "PWASettings": PWASettings,
    "PaymentCancelled": PaymentCancelled,
    "PaymentSuccess": PaymentSuccess,
    "PrivacyPolicy": PrivacyPolicy,
    "ProfitCalculator": ProfitCalculator,
    "ReportsDashboard": ReportsDashboard,
    "RiderCashReconciliation": RiderCashReconciliation,
    "StaffActivityLog": StaffActivityLog,
    "StaffLogin": StaffLogin,
    "StaffManagement": StaffManagement,
    "StoreSettings": StoreSettings,
    "SupportCenter": SupportCenter,
    "SurveyManagement": SurveyManagement,
    "DiningTableManager": DiningTableManager,
    "TemplateManagement": TemplateManagement,
    "TermsAndConditions": TermsAndConditions,
    "VendorDashboard": VendorDashboard,
    "VendorDomainSettings": VendorDomainSettings,
    "VendorMarketing": VendorMarketing,
    "VendorOnboarding": VendorOnboarding,
    "VendorPayment": VendorPayment,
    "WaiterInterface": WaiterInterface,
    "AccountDeletion": AccountDeletion,
}

export const pagesConfig = {
    mainPage: "Home",
    Pages: PAGES,
    Layout: __Layout,
};