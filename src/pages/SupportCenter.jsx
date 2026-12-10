import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import {
  ArrowLeft, Search, HelpCircle, BookOpen, AlertCircle, Mail, MessageCircle,
  Phone, Shield, Package, Settings, CreditCard, Store, Users, TrendingUp,
  FileText, CheckCircle, XCircle, Clock, Truck, Star
} from 'lucide-react';

export default function SupportCenter() {
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const troubleshootingIssues = [
    {
      category: 'Login and Account Access',
      icon: Shield,
      issues: [
        {
          problem: "I can't log in / My password isn't working",
          solutions: [
            "Double-check your email and password for typos. Ensure Caps Lock is off.",
            "Use the 'Forgot Password' link on the login page to reset your password.",
            "If you're an admin trying to log in as a vendor, use correct admin credentials first, then use 'View as Vendor' from Admin Dashboard.",
            "Clear your browser's cache and cookies, then try logging in again."
          ]
        },
        {
          problem: "My account is locked",
          solutions: [
            "After multiple failed login attempts, your account might be temporarily locked for security.",
            "Wait for 15-30 minutes and try again, or use the 'Forgot Password' link immediately.",
            "If the issue persists, contact support."
          ]
        },
        {
          problem: "I'm redirected to the login page after logging in",
          solutions: [
            "This usually indicates a session or cookie issue.",
            "Clear your browser's cache and cookies, then try logging in again.",
            "Ensure your browser allows cookies for this site."
          ]
        }
      ]
    },
    {
      category: 'Order Management',
      icon: Package,
      issues: [
        {
          problem: "New orders are not appearing / Notifications are not working",
          solutions: [
            "Check your internet connection. A stable connection is required for real-time updates.",
            "Refresh the Order Management page in your browser.",
            "Ensure your browser is not blocking notifications. Check browser settings for notification permissions.",
            "Verify that online ordering is not 'Paused' from your Order Management page.",
            "For new order sounds, ensure your browser's tab is not muted.",
            "If you are an admin viewing as a vendor, ensure the vendor's subscription is active."
          ]
        },
        {
          problem: "I can't change an order's status",
          solutions: [
            "Ensure you have the necessary permissions (if you are a staff member).",
            "Check for any specific error messages displayed.",
            "Try refreshing the page and attempting the status change again."
          ]
        },
        {
          problem: "WhatsApp notifications are not sending to customers/riders",
          solutions: [
            "Ensure your WhatsApp Web is open and logged in on the same browser.",
            "Verify that the customer's or rider's phone number is correct and includes the country code.",
            "Check for any browser pop-up blockers preventing WhatsApp Web from opening.",
            "Ensure the message content isn't excessively long or contains unsupported characters."
          ]
        },
        {
          problem: "I assigned a rider but they didn't receive the order details",
          solutions: [
            "Confirm the rider's phone number is accurate and they are using WhatsApp.",
            "Ensure WhatsApp Web is active and connected when assigning.",
            "Manually re-send the rider details via the 'Send to Rider' button in order details."
          ]
        }
      ]
    },
    {
      category: 'Menu Management',
      icon: BookOpen,
      issues: [
        {
          problem: "My menu items or categories are not saving/updating",
          solutions: [
            "Check if all required fields (name, price, etc.) are filled out correctly.",
            "Ensure your internet connection is stable.",
            "If uploading an image, ensure it's a supported format and within file size limits.",
            "Refresh the page and try again."
          ]
        },
        {
          problem: "My menu isn't visible on the customer-facing site",
          solutions: [
            "In Menu Management, ensure menu items and categories are marked as 'is_active'.",
            "Verify that your public vendor profile is set up and active.",
            "Check that your store operating hours allow for orders.",
            "Verify if your online ordering has been paused."
          ]
        },
        {
          problem: "CSV import is failing or incorrect",
          solutions: [
            "Download the sample CSV template and ensure your file matches the format, including column headers.",
            "Check for any special characters or formatting errors in your CSV file.",
            "Ensure that categories referenced in the CSV already exist or are handled for auto-creation."
          ]
        }
      ]
    },
    {
      category: 'Payments & Subscriptions',
      icon: CreditCard,
      issues: [
        {
          problem: "My payment for a subscription failed",
          solutions: [
            "Double-check your payment details (card number, expiry, CVV, billing address).",
            "Ensure you have sufficient funds or credit limit.",
            "Contact your bank or card provider to ensure there are no blocks on transactions.",
            "If using manual payment, ensure you followed instructions exactly."
          ]
        },
        {
          problem: "My subscription isn't active after successful payment",
          solutions: [
            "Allow a few minutes for the system to process the payment.",
            "If you made a manual payment, it might require admin approval.",
            "Refresh your dashboard page.",
            "Contact support with your payment reference if issue persists."
          ]
        }
      ]
    },
    {
      category: 'Store Settings',
      icon: Settings,
      issues: [
        {
          problem: "Changes to store settings are not saving or appearing",
          solutions: [
            "After making changes, ensure you click the 'Save' or 'Update' button.",
            "Clear your browser's cache and cookies.",
            "If viewing the customer site, refresh the page.",
            "Verify that your subscription package supports the features you're configuring."
          ]
        },
        {
          problem: "My store location on the map is incorrect",
          solutions: [
            "Re-open the Location Picker in Store Settings and accurately drop the pin on your correct location.",
            "Ensure the address field also updates.",
            "Save the changes after selecting the correct location."
          ]
        },
        {
          problem: "Payment methods configured are not showing up for customers",
          solutions: [
            "Ensure the payment method is marked as 'enabled' in your Store Settings.",
            "For external payment gateways (Square), double-check the account is connected.",
            "Ensure your subscription package supports the payment gateway you're trying to use."
          ]
        }
      ]
    }
  ];

  const featureGuides = [
    {
      title: 'Adding a New Menu Item',
      icon: BookOpen,
      steps: [
        "Navigate to Menu Management from your Vendor Dashboard.",
        "Create a Category (if needed) by clicking 'Add Category', fill in details and save.",
        "Click 'Add Menu Item'.",
        "Fill in Basic Info: name, description, base price, category, and upload an image.",
        "Configure Customizations (Optional): Go to 'Customization' tab to add size variations, customization groups.",
        "Add Extras & Add-ons (Optional): Define optional add-ons or combo suggestions.",
        "Provide Additional Info (Optional): preparation time, ingredients, allergens, nutritional info.",
        "Click 'Save Menu Item' to make it live."
      ]
    },
    {
      title: 'Updating Operating Hours',
      icon: Clock,
      steps: [
        "Go to Store Settings from your Vendor Dashboard.",
        "Navigate to Operating Hours section.",
        "For each day, toggle 'Open/Closed' and set 'Start Time' and 'End Time'.",
        "Click 'Save' or 'Update' button for the operating hours section."
      ]
    },
    {
      title: 'Processing an Order',
      icon: Package,
      steps: [
        "Access Order Management from your dashboard.",
        "View New Orders - they appear with 'Pending' status and notification sound.",
        "Update Status - Click on an order to view details, use status buttons (Confirm, Prepare, Ready).",
        "Assign Delivery Rider (for delivery orders) - Select rider from dropdown, WhatsApp messages sent automatically.",
        "Send WhatsApp Update - Click to notify customer of status changes."
      ]
    },
    {
      title: 'Setting Up a Loyalty Program',
      icon: Star,
      steps: [
        "Navigate to Loyalty Management from your Vendor Dashboard.",
        "Enable Program - Toggle 'Is Active' switch.",
        "Configure Earning Rules - Set points per currency, points expiry days, minimum order amount.",
        "Set Bonuses (Optional) - Configure welcome, birthday, and referral bonus points.",
        "Define Tiers (Optional) - Customize tier names, minimum points, and benefits.",
        "Create Rewards - Add rewards (Free Item, Discount) specifying points required and value.",
        "Save All Changes - Ensure all sections are saved."
      ]
    },
    {
      title: 'Managing Vendors (Admin)',
      icon: Users,
      steps: [
        "Login as an admin.",
        "Go to Vendor Management by clicking 'Vendor Control' tab.",
        "Filter/Search Vendors using search bar and filters.",
        "View Vendor Details by clicking on a vendor.",
        "Impersonate Vendor - Click 'View As' to access vendor's dashboard. Use 'Back to Admin Dashboard' to return."
      ]
    }
  ];

  const errorMessages = [
    {
      error: '"Unauthorized" / "Forbidden: Admin access required"',
      meaning: "You are not logged in or do not have the necessary permissions.",
      action: "Ensure you are logged in. If you believe this is an error, contact support with your role."
    },
    {
      error: '"Failed to fetch" / "Network Error"',
      meaning: "The application couldn't connect to the server or API.",
      action: "Check your internet connection. Try refreshing the page. If issue persists, contact support."
    },
    {
      error: '"Missing required fields" / "Validation Error"',
      meaning: "You tried to save data, but some mandatory fields were left empty or entered incorrectly.",
      action: "Review the form for highlighted fields or specific error messages. Correct the input and try again."
    },
    {
      error: '"Item not found" / "Order not found"',
      meaning: "The item or order you are trying to access no longer exists or its ID is incorrect.",
      action: "Refresh the page to ensure you have the latest data. It might have been deleted by another user."
    },
    {
      error: '"Subscription package not supported"',
      meaning: "You are trying to use a feature only available in a higher-tier subscription package.",
      action: "Upgrade your subscription or consider alternatives available in your current package."
    },
    {
      error: 'General "Something went wrong" message',
      meaning: "An unexpected error occurred on the server or client-side.",
      action: "Try the action again. If it repeats, refresh the page. If continues, document steps taken and contact support."
    }
  ];

  const vendorFAQs = [
    {
      question: "How do I upgrade my subscription?",
      answer: "Go to your Vendor Dashboard and look for the 'Upgrade' or 'View Plans' option, or navigate to the Vendor Payment page."
    },
    {
      question: "How do I connect my WhatsApp?",
      answer: "Navigate to Order Management and click 'Open WhatsApp Web' in the WhatsApp Center panel. You'll need to log into WhatsApp Web once."
    },
    {
      question: "Can I pause orders temporarily?",
      answer: "Yes, on the Order Management page, click 'Pause Ordering' and select a duration."
    },
    {
      question: "Where can I find my public menu link and QR code?",
      answer: "On your Vendor Dashboard, under the 'Share Menu' dropdown, you'll find your menu URL and QR code generation option."
    },
    {
      question: "How do I add my staff members?",
      answer: "If your subscription includes Staff Management (Prime+), you can add and manage staff roles and permissions on the Staff Management page."
    }
  ];

  const customerFAQs = [
    {
      question: "How do I place an order?",
      answer: "Visit your store's unique menu link, browse the menu, add items to your cart, and proceed to checkout."
    },
    {
      question: "Can I track my order?",
      answer: "Yes, you will receive WhatsApp updates on your order status. For delivery orders, you'll receive rider details when dispatched."
    },
    {
      question: "What payment methods are accepted?",
      answer: "Payment methods vary by store. Check the available options during checkout."
    },
    {
      question: "How do I apply a coupon?",
      answer: "Enter the coupon code in the designated field during checkout."
    },
    {
      question: "What if I have a food allergy?",
      answer: "Please mention any allergies in the 'Special Instructions' box during checkout."
    }
  ];

  const filteredContent = (content) => {
    if (!searchQuery) return content;
    const query = searchQuery.toLowerCase();
    return content.filter(item => {
      const text = JSON.stringify(item).toLowerCase();
      return text.includes(query);
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => window.location.href = '/'}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Button>
            <div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Support Center
              </h1>
              <p className="text-gray-600 mt-1">Get help with OrderFlow platform</p>
            </div>
          </div>
        </div>

        {/* Search Bar */}
        <Card className="mb-8 border-2 border-blue-200">
          <CardContent className="pt-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <Input
                placeholder="Search for help... (e.g., 'login issues', 'add menu item', 'payment')"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-12 h-12 text-lg"
              />
            </div>
          </CardContent>
        </Card>

        {/* Main Content Tabs */}
        <Tabs defaultValue="troubleshooting" className="space-y-6">
          <TabsList className="grid w-full grid-cols-5 h-auto p-1">
            <TabsTrigger value="troubleshooting" className="flex flex-col items-center gap-1 py-3">
              <AlertCircle className="w-5 h-5" />
              <span className="text-xs">Troubleshooting</span>
            </TabsTrigger>
            <TabsTrigger value="guides" className="flex flex-col items-center gap-1 py-3">
              <BookOpen className="w-5 h-5" />
              <span className="text-xs">How-To Guides</span>
            </TabsTrigger>
            <TabsTrigger value="faqs" className="flex flex-col items-center gap-1 py-3">
              <HelpCircle className="w-5 h-5" />
              <span className="text-xs">FAQs</span>
            </TabsTrigger>
            <TabsTrigger value="errors" className="flex flex-col items-center gap-1 py-3">
              <XCircle className="w-5 h-5" />
              <span className="text-xs">Error Messages</span>
            </TabsTrigger>
            <TabsTrigger value="contact" className="flex flex-col items-center gap-1 py-3">
              <Mail className="w-5 h-5" />
              <span className="text-xs">Contact Support</span>
            </TabsTrigger>
          </TabsList>

          {/* Troubleshooting Tab */}
          <TabsContent value="troubleshooting" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertCircle className="w-6 h-6 text-orange-600" />
                  Common Issues & Solutions
                </CardTitle>
                <CardDescription>
                  Find solutions to frequently encountered problems
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Accordion type="single" collapsible className="space-y-4">
                  {filteredContent(troubleshootingIssues).map((category, catIdx) => (
                    <div key={catIdx} className="border-2 border-gray-200 rounded-lg p-4">
                      <div className="flex items-center gap-3 mb-4">
                        <category.icon className="w-6 h-6 text-blue-600" />
                        <h3 className="text-xl font-bold text-gray-900">{category.category}</h3>
                      </div>
                      <Accordion type="single" collapsible>
                        {category.issues.map((issue, issueIdx) => (
                          <AccordionItem key={issueIdx} value={`${catIdx}-${issueIdx}`}>
                            <AccordionTrigger className="text-left">
                              <span className="font-semibold text-gray-800">{issue.problem}</span>
                            </AccordionTrigger>
                            <AccordionContent>
                              <div className="bg-blue-50 rounded-lg p-4 space-y-2">
                                {issue.solutions.map((solution, solIdx) => (
                                  <div key={solIdx} className="flex items-start gap-2">
                                    <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
                                    <p className="text-sm text-gray-700">{solution}</p>
                                  </div>
                                ))}
                              </div>
                            </AccordionContent>
                          </AccordionItem>
                        ))}
                      </Accordion>
                    </div>
                  ))}
                </Accordion>
              </CardContent>
            </Card>
          </TabsContent>

          {/* How-To Guides Tab */}
          <TabsContent value="guides" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-purple-600" />
                  Step-by-Step Feature Guides
                </CardTitle>
                <CardDescription>
                  Learn how to use specific features of the platform
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 gap-6">
                  {filteredContent(featureGuides).map((guide, idx) => (
                    <Card key={idx} className="border-2 border-purple-200 hover:shadow-lg transition">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg">
                          <guide.icon className="w-5 h-5 text-purple-600" />
                          {guide.title}
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ol className="space-y-3">
                          {guide.steps.map((step, stepIdx) => (
                            <li key={stepIdx} className="flex items-start gap-3">
                              <Badge className="bg-purple-600 flex-shrink-0 mt-0.5">
                                {stepIdx + 1}
                              </Badge>
                              <p className="text-sm text-gray-700">{step}</p>
                            </li>
                          ))}
                        </ol>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* FAQs Tab */}
          <TabsContent value="faqs" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              {/* Vendor FAQs */}
              <Card className="border-2 border-green-200">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Store className="w-6 h-6 text-green-600" />
                    Vendor FAQs
                  </CardTitle>
                  <CardDescription>Common questions from vendors</CardDescription>
                </CardHeader>
                <CardContent>
                  <Accordion type="single" collapsible>
                    {filteredContent(vendorFAQs).map((faq, idx) => (
                      <AccordionItem key={idx} value={`vendor-${idx}`}>
                        <AccordionTrigger className="text-left text-sm">
                          {faq.question}
                        </AccordionTrigger>
                        <AccordionContent>
                          <p className="text-sm text-gray-700 bg-green-50 p-3 rounded-lg">
                            {faq.answer}
                          </p>
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </CardContent>
              </Card>

              {/* Customer FAQs */}
              <Card className="border-2 border-blue-200">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="w-6 h-6 text-blue-600" />
                    Customer FAQs
                  </CardTitle>
                  <CardDescription>Common questions from customers</CardDescription>
                </CardHeader>
                <CardContent>
                  <Accordion type="single" collapsible>
                    {filteredContent(customerFAQs).map((faq, idx) => (
                      <AccordionItem key={idx} value={`customer-${idx}`}>
                        <AccordionTrigger className="text-left text-sm">
                          {faq.question}
                        </AccordionTrigger>
                        <AccordionContent>
                          <p className="text-sm text-gray-700 bg-blue-50 p-3 rounded-lg">
                            {faq.answer}
                          </p>
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Error Messages Tab */}
          <TabsContent value="errors" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <XCircle className="w-6 h-6 text-red-600" />
                  Understanding Error Messages
                </CardTitle>
                <CardDescription>
                  What error messages mean and how to resolve them
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {filteredContent(errorMessages).map((error, idx) => (
                    <Card key={idx} className="border-l-4 border-red-500 bg-red-50">
                      <CardContent className="pt-4">
                        <div className="space-y-3">
                          <div>
                            <h4 className="font-bold text-red-900 mb-1">Error Message:</h4>
                            <code className="text-sm bg-red-100 px-2 py-1 rounded text-red-800">
                              {error.error}
                            </code>
                          </div>
                          <div>
                            <h4 className="font-semibold text-red-900 mb-1">What it means:</h4>
                            <p className="text-sm text-red-800">{error.meaning}</p>
                          </div>
                          <div>
                            <h4 className="font-semibold text-red-900 mb-1">What to do:</h4>
                            <p className="text-sm text-red-800">{error.action}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Contact Support Tab */}
          <TabsContent value="contact" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              {/* Contact Channels */}
              <Card className="border-2 border-green-200">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Mail className="w-6 h-6 text-green-600" />
                    Get in Touch
                  </CardTitle>
                  <CardDescription>Multiple ways to reach our support team</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-start gap-3 p-3 bg-green-50 rounded-lg">
                    <Mail className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-semibold text-green-900">Email Support</h4>
                      <p className="text-sm text-green-800">
                        <a href="mailto:info@tryorderflow.ca" className="hover:underline">info@tryorderflow.ca</a>
                      </p>
                      <Badge className="bg-green-600 mt-1">Most replies within a few hours</Badge>
                      <p className="text-xs text-green-700 mt-2">Direct support from the founder — no ticket queue, no offshore call centre.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-green-50 rounded-lg">
                    <Phone className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-semibold text-green-900">Phone Support</h4>
                      <p className="text-sm text-green-800">
                        <a href="tel:+16136780925" className="hover:underline">+1-613-678-0925</a>
                      </p>
                      <p className="text-xs text-green-700 mt-2">Call us during business hours for urgent issues.</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Escalation Path */}
              <Card className="border-2 border-orange-200">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="w-6 h-6 text-orange-600" />
                    Escalation Path
                  </CardTitle>
                  <CardDescription>How your support request is handled</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <Badge className="bg-blue-600 flex-shrink-0">General</Badge>
                      <div>
                        <h4 className="font-semibold">Direct support</h4>
                        <p className="text-sm text-gray-600">
                          General inquiries, troubleshooting, and feature guidance — answered directly by the founder.
                        </p>
                        <p className="text-xs text-blue-600 mt-1">Most replies within a few hours</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Badge className="bg-red-600 flex-shrink-0">Urgent</Badge>
                      <div>
                        <h4 className="font-semibold">Critical issues</h4>
                        <p className="text-sm text-gray-600">
                          Outages and payment problems are prioritized and handled as soon as possible.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-orange-50 rounded-lg p-4 mt-4">
                    <h4 className="font-semibold text-orange-900 mb-2">
                      What to Include in Your Request:
                    </h4>
                    <ul className="text-sm text-orange-800 space-y-1">
                      <li>• Your account email</li>
                      <li>• Clear description of the problem</li>
                      <li>• Steps to reproduce the issue</li>
                      <li>• Exact error messages</li>
                      <li>• Screenshots or screen recordings</li>
                      <li>• Browser and device details</li>
                    </ul>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Admin Support Procedures */}
            <Card className="border-2 border-red-200">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="w-6 h-6 text-red-600" />
                  Admin Support Procedures
                </CardTitle>
                <CardDescription>
                  Special procedures for administrators managing vendors and payments
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Accordion type="single" collapsible>
                  <AccordionItem value="admin-1">
                    <AccordionTrigger>Processing Pending Manual Payments</AccordionTrigger>
                    <AccordionContent>
                      <div className="bg-red-50 rounded-lg p-4 space-y-2">
                        <p className="font-semibold text-red-900">Procedure:</p>
                        <ol className="list-decimal list-inside space-y-1 text-sm text-red-800">
                          <li>Navigate to "Pending Payments" tab on Admin Dashboard</li>
                          <li>Review payment details provided by vendor</li>
                          <li>Verify payment through bank statements or payment processor</li>
                          <li>Click "Approve" or "Reject"</li>
                          <li>Add relevant "Admin Notes"</li>
                          <li>System automatically updates vendor's subscription and sends email</li>
                        </ol>
                      </div>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="admin-2">
                    <AccordionTrigger>Managing Vendor Subscriptions</AccordionTrigger>
                    <AccordionContent>
                      <div className="bg-red-50 rounded-lg p-4 space-y-2">
                        <p className="font-semibold text-red-900">Procedure:</p>
                        <ol className="list-decimal list-inside space-y-1 text-sm text-red-800">
                          <li>Go to "Vendor Control" tab on Admin Dashboard</li>
                          <li>Search for vendor whose subscription needs modification</li>
                          <li>Click to edit their profile</li>
                          <li>Update subscription_package or subscription_expires fields</li>
                          <li>Save changes</li>
                        </ol>
                      </div>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="admin-3">
                    <AccordionTrigger>Backend Function Failures</AccordionTrigger>
                    <AccordionContent>
                      <div className="bg-red-50 rounded-lg p-4 space-y-2">
                        <p className="font-semibold text-red-900">Debugging Steps:</p>
                        <ol className="list-decimal list-inside space-y-1 text-sm text-red-800">
                          <li>Go to Dashboard → Code → Functions</li>
                          <li>Locate relevant function (e.g., processManualPayment)</li>
                          <li>Review recent logs for errors</li>
                          <li>Trigger test with appropriate payload to debug</li>
                        </ol>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Bottom CTA */}
        <Card className="mt-8 bg-gradient-to-r from-blue-600 to-purple-600 text-white border-0">
          <CardContent className="py-8 text-center">
            <h3 className="text-2xl font-bold mb-2">Still Need Help?</h3>
            <p className="mb-4 text-blue-100">
              Our support team is here to assist you with any questions or issues
            </p>
            <Button
              size="lg"
              variant="secondary"
              className="bg-white text-blue-600 hover:bg-blue-50"
            >
              <Mail className="w-5 h-5 mr-2" />
              Contact Support Team
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}