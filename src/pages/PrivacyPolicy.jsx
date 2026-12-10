import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-purple-900 to-indigo-900 py-12 px-6">
      <div className="max-w-4xl mx-auto">
        <Link to={createPageUrl('Home')}>
          <Button variant="ghost" className="text-white mb-6 hover:bg-white/10">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Home
          </Button>
        </Link>

        <Card className="bg-white/95 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-3xl font-bold text-gray-900">Privacy Policy</CardTitle>
            <p className="text-gray-600">Last Updated: February 17, 2026</p>
          </CardHeader>
          <CardContent className="prose prose-gray max-w-none space-y-6">
            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">1. Introduction</h2>
              <p className="text-gray-700">
                OrderFlow ("we," "us," or "our") is committed to protecting your privacy. This Privacy Policy 
                explains how we collect, use, disclose, and safeguard your information when you use our 
                restaurant management platform.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">2. Information We Collect</h2>
              
              <h3 className="text-xl font-semibold text-gray-800 mb-2 mt-4">2.1 Personal Information</h3>
              <p className="text-gray-700 mb-2">We collect information that you provide directly:</p>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Name, email address, phone number</li>
                <li>Restaurant/business information</li>
                <li>Payment information (processed securely through third-party providers)</li>
                <li>Profile photos and business logos</li>
              </ul>

              <h3 className="text-xl font-semibold text-gray-800 mb-2 mt-4">2.2 Business Data</h3>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Menu items, categories, and pricing</li>
                <li>Customer orders and transaction history</li>
                <li>Staff information and access logs</li>
                <li>Analytics and performance metrics</li>
              </ul>

              <h3 className="text-xl font-semibold text-gray-800 mb-2 mt-4">2.3 Automatically Collected Information</h3>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Device information and IP address</li>
                <li>Browser type and operating system</li>
                <li>Usage patterns and interactions with the platform</li>
                <li>Cookies and similar tracking technologies</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">3. How We Use Your Information</h2>
              <p className="text-gray-700 mb-2">We use collected information to:</p>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Provide, maintain, and improve our services</li>
                <li>Process transactions and send related information</li>
                <li>Send administrative information and updates</li>
                <li>Respond to customer service requests</li>
                <li>Monitor and analyze usage trends</li>
                <li>Detect and prevent fraud or security issues</li>
                <li>Comply with legal obligations</li>
                <li>Send marketing communications (with your consent)</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">4. Data Sharing and Disclosure</h2>
              
              <h3 className="text-xl font-semibold text-gray-800 mb-2 mt-4">4.1 We May Share Information With:</h3>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li><strong>Service Providers:</strong> Payment processors, hosting providers, analytics services</li>
                <li><strong>Business Partners:</strong> Delivery services, payment gateways</li>
                <li><strong>Legal Requirements:</strong> When required by law or to protect our rights</li>
                <li><strong>Business Transfers:</strong> In connection with mergers or acquisitions</li>
              </ul>

              <h3 className="text-xl font-semibold text-gray-800 mb-2 mt-4">4.2 We Do NOT:</h3>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Sell your personal information to third parties</li>
                <li>Share your customer data with competitors</li>
                <li>Use your data for purposes other than stated in this policy</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">5. Data Security</h2>
              <p className="text-gray-700">
                We implement appropriate technical and organizational measures to protect your information, 
                including encryption, secure servers, and access controls. However, no method of transmission 
                over the internet is 100% secure, and we cannot guarantee absolute security.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">6. Data Retention</h2>
              <p className="text-gray-700">
                We retain your information for as long as necessary to provide our services and comply with 
                legal obligations. You may request deletion of your data at any time, subject to legal 
                requirements for record retention.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">7. Your Rights and Choices</h2>
              <p className="text-gray-700 mb-2">You have the right to:</p>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Access and receive a copy of your personal data</li>
                <li>Correct inaccurate or incomplete information</li>
                <li>Delete your account and associated data</li>
                <li>Object to or restrict certain processing activities</li>
                <li>Opt-out of marketing communications</li>
                <li>Export your data in a portable format</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">8. Cookies and Tracking</h2>
              <p className="text-gray-700">
                We use cookies and similar technologies to enhance your experience, analyze usage, and deliver 
                personalized content. You can control cookies through your browser settings, but disabling them 
                may affect functionality.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">9. Children's Privacy</h2>
              <p className="text-gray-700">
                Our services are not directed to individuals under 18. We do not knowingly collect personal 
                information from children. If we become aware of such collection, we will delete the information 
                immediately.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">10. International Data Transfers</h2>
              <p className="text-gray-700">
                Your information may be transferred to and processed in countries other than your own. We ensure 
                appropriate safeguards are in place to protect your data during such transfers.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">11. Changes to Privacy Policy</h2>
              <p className="text-gray-700">
                We may update this Privacy Policy periodically. We will notify you of significant changes via 
                email or through the platform. Your continued use after changes indicates acceptance.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">12. Contact Us</h2>
              <p className="text-gray-700">
                For questions about this Privacy Policy or to exercise your rights, contact us at:
              </p>
              <p className="text-gray-700 mt-2">
                Email: privacy@orderflow.com<br />
                Phone: +92 300 1234567<br />
                Address: Lahore, Pakistan
              </p>
            </section>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}