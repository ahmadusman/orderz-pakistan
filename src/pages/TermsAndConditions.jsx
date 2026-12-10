import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

export default function TermsAndConditions() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-blue-900 to-indigo-900 py-12 px-6">
      <div className="max-w-4xl mx-auto">
        <Link to={createPageUrl('Home')}>
          <Button variant="ghost" className="text-white mb-6 hover:bg-white/10">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Home
          </Button>
        </Link>

        <Card className="bg-white/95 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-3xl font-bold text-gray-900">Terms and Conditions</CardTitle>
            <p className="text-gray-600">Last Updated: February 17, 2026</p>
          </CardHeader>
          <CardContent className="prose prose-gray max-w-none space-y-6">
            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">1. Acceptance of Terms</h2>
              <p className="text-gray-700">
                By accessing and using OrderFlow's platform, you accept and agree to be bound by these Terms and Conditions. 
                If you do not agree to these terms, please do not use our services.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">2. Service Description</h2>
              <p className="text-gray-700">
                OrderFlow provides restaurant management software including but not limited to online ordering, 
                menu management, POS systems, delivery management, and analytics tools. We reserve the right to 
                modify, suspend, or discontinue any part of our service at any time.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">3. User Accounts</h2>
              <p className="text-gray-700 mb-2">When creating an account, you agree to:</p>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Provide accurate and complete information</li>
                <li>Maintain the security of your account credentials</li>
                <li>Accept responsibility for all activities under your account</li>
                <li>Notify us immediately of any unauthorized access</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">4. Subscription and Payment</h2>
              <p className="text-gray-700 mb-2">
                Our services are offered under various subscription plans. By subscribing, you agree to:
              </p>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Pay all fees associated with your chosen plan</li>
                <li>Automatic renewal unless cancelled before the renewal date</li>
                <li>No refunds for partial subscription periods</li>
                <li>Price changes with 30 days advance notice</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">5. Acceptable Use</h2>
              <p className="text-gray-700 mb-2">You agree not to:</p>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                <li>Use the service for any illegal purposes</li>
                <li>Interfere with or disrupt the service</li>
                <li>Attempt to gain unauthorized access to our systems</li>
                <li>Upload malicious code or content</li>
                <li>Violate any applicable laws or regulations</li>
              </ul>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">6. Intellectual Property</h2>
              <p className="text-gray-700">
                All content, features, and functionality of OrderFlow are owned by us and are protected by 
                international copyright, trademark, and other intellectual property laws. You may not copy, 
                modify, distribute, or create derivative works without our explicit permission.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">7. Data and Privacy</h2>
              <p className="text-gray-700">
                Your use of our service is also governed by our Privacy Policy. We collect, use, and protect 
                your data as described in our Privacy Policy. You retain ownership of your business data.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">8. Limitation of Liability</h2>
              <p className="text-gray-700">
                OrderFlow shall not be liable for any indirect, incidental, special, consequential, or punitive 
                damages resulting from your use or inability to use the service. Our total liability shall not 
                exceed the amount you paid for the service in the last 12 months.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">9. Termination</h2>
              <p className="text-gray-700">
                We reserve the right to terminate or suspend your account at any time for violations of these 
                terms. You may terminate your account at any time by contacting our support team.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">10. Changes to Terms</h2>
              <p className="text-gray-700">
                We may update these Terms and Conditions from time to time. We will notify you of any material 
                changes via email or through the platform. Continued use after changes constitutes acceptance.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">11. Governing Law</h2>
              <p className="text-gray-700">
                These terms are governed by the laws of Pakistan. Any disputes shall be resolved in the courts 
                of Pakistan.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-gray-900 mb-3">12. Contact Information</h2>
              <p className="text-gray-700">
                For questions about these Terms and Conditions, please contact us at:
              </p>
              <p className="text-gray-700 mt-2">
                Email: support@orderflow.com<br />
                Phone: +92 300 1234567
              </p>
            </section>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}