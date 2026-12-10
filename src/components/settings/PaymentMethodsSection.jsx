import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { squareStatusLabel, squareStatusTone } from '@/lib/squareConnectionStatus';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import GatewayOffBanner from '@/components/settings/GatewayOffBanner';
import ManualTransferMethods from '@/components/settings/ManualTransferMethods';
import PayFastCard from '@/components/settings/PayFastCard';

// Extracted VERBATIM from StoreSettings' Payment Methods tab — the inline
// version is the source of truth (this file's previous content was a stale,
// drifted extraction and was replaced, not reconciled from). Purely
// presentational: every change flows back through updatePaymentMethod.
// Includes the per-gateway availability / implemented gating exactly as they
// render inline.
export default function PaymentMethodsSection({
  formData,
  updatePaymentMethod,
  gatewayAvailable,
  gatewayImplemented,
  credMask,
  squareConn,
}) {
  return (
    <Card>
              <CardHeader>
                <CardTitle>Payment Methods</CardTitle>
                <CardDescription>Configure available payment methods for your customers</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Cash on Delivery */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">Cash on Delivery</h3>
                      <p className="text-sm text-gray-600">Accept cash payments on delivery or pickup</p>
                    </div>
                    <Switch
                      checked={formData.vendor_payment_methods.cash_on_delivery.enabled}
                      onCheckedChange={(checked) => updatePaymentMethod('cash_on_delivery', 'enabled', checked)}
                      disabled={!gatewayAvailable('cash_on_delivery')}
                    />
                  </div>
                  {!gatewayAvailable('cash_on_delivery') && <GatewayOffBanner />}
                  {formData.vendor_payment_methods.cash_on_delivery.enabled && (
                    <div className="space-y-2">
                      <Label>Instructions (Optional)</Label>
                      <Textarea
                        value={formData.vendor_payment_methods.cash_on_delivery.instructions}
                        onChange={(e) => updatePaymentMethod('cash_on_delivery', 'instructions', e.target.value)}
                        placeholder="e.g., Please have exact change ready"
                        rows={2}
                      />
                    </div>
                  )}
                </div>

                {/* Card on Delivery */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">Card on Delivery</h3>
                      <p className="text-sm text-gray-600">Accept card payments on delivery or pickup</p>
                    </div>
                    <Switch
                      checked={formData.vendor_payment_methods.card_on_delivery?.enabled}
                      onCheckedChange={(checked) => updatePaymentMethod('card_on_delivery', 'enabled', checked)}
                      disabled={!gatewayAvailable('card_on_delivery')}
                    />
                  </div>
                  {!gatewayAvailable('card_on_delivery') && <GatewayOffBanner />}
                  {formData.vendor_payment_methods.card_on_delivery?.enabled && (
                    <div className="space-y-2">
                      <Label>Instructions (Optional)</Label>
                      <Textarea
                        value={formData.vendor_payment_methods.card_on_delivery.instructions || ''}
                        onChange={(e) => updatePaymentMethod('card_on_delivery', 'instructions', e.target.value)}
                        placeholder="e.g., Card payments accepted on arrival"
                        rows={2}
                      />
                    </div>
                  )}
                </div>

                {/* Manual / Pay-by-Transfer — Raast, Bank Transfer (incl.
                    Interac e-Transfer), JazzCash and EasyPaisa. The customer
                    pays the vendor directly and the vendor confirms it. */}
                <ManualTransferMethods
                  formData={formData}
                  updatePaymentMethod={updatePaymentMethod}
                  gatewayAvailable={gatewayAvailable}
                />

                {/* PayFast — automated online checkout. Its credentials are saved
                    to the restricted VendorPaymentCredentials entity; only the
                    enable flag reaches the public profile. */}
                <PayFastCard
                  formData={formData}
                  updatePaymentMethod={updatePaymentMethod}
                  credMask={credMask}
                />

                {/* Square — enablement only. The OAuth connection (and its
                    location) is managed on the Square POS Integration page;
                    checkout charges the vendor's own connected account, and
                    the connection is re-verified server-side on every charge. */}
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">Square</h3>
                      <p className="text-sm text-gray-600">Card payments through Square</p>
                    </div>
                    <Switch
                      checked={formData.vendor_payment_methods.square?.enabled || false}
                      onCheckedChange={(checked) => updatePaymentMethod('square', 'enabled', checked)}
                      disabled={!gatewayAvailable('square') || (!!squareConn?.status && !squareConn.status.canEnable && !formData.vendor_payment_methods.square?.enabled)}
                    />
                  </div>
                  {!gatewayAvailable('square') && <GatewayOffBanner />}
                  <div className="space-y-2 text-sm text-gray-600">
                    <p>Customers pay by card, Apple Pay or Google Pay on your ordering page. The money goes straight into your Square account, and Square pays it out to your bank. We never hold your money and take no commission.</p>
                    <p>Connect your Square account on the Square page — nothing to copy or paste.</p>
                  </div>
                  <p className={`text-sm font-medium ${squareStatusTone(squareConn)}`}>{squareStatusLabel(squareConn)}</p>
                  {!gatewayAvailable('square') ? null : squareConn?.status && !squareConn.status.canEnable && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
                      {squareConn.status.connected ? (
                        <>Choose a Square location on the Square page first.</>
                      ) : (
                        <>Connect your Square account first. <Link className="underline font-medium" to={createPageUrl('SquarePOSIntegration')}>Open the Square page</Link></>
                      )}
                    </div>
                  )}
                </div>

                {/* Moneris — hidden until a real integration exists (registry
                    'implemented' flag). Stored configuration is never deleted. */}
                {gatewayImplemented('moneris') && (
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">Moneris</h3>
                      <p className="text-sm text-gray-600">Accept credit/debit card payments via Moneris (Canada)</p>
                    </div>
                    <Switch
                      checked={formData.vendor_payment_methods.moneris?.enabled || false}
                      onCheckedChange={(checked) => updatePaymentMethod('moneris', 'enabled', checked)}
                      disabled={!gatewayAvailable('moneris')}
                    />
                  </div>
                  {!gatewayAvailable('moneris') && <GatewayOffBanner />}
                  {formData.vendor_payment_methods.moneris?.enabled && (
                    <div className="space-y-4">
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                        <p className="text-sm text-yellow-800">
                          <strong>Note:</strong> Moneris integration requires an API key and Store ID. Get them from your Moneris Merchant Resource Centre.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>
                            API Key {credMask.moneris_api_key_configured
                              ? <span className="text-green-600 font-normal">(saved: {credMask.moneris_api_key_masked})</span>
                              : '*'}
                          </Label>
                          <Input
                            type="password"
                            value={formData.vendor_payment_methods.moneris?.api_key || ''}
                            onChange={(e) => updatePaymentMethod('moneris', 'api_key', e.target.value)}
                            placeholder={credMask.moneris_api_key_configured ? 'Enter a new key to replace' : 'Your Moneris API key'}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>
                            Store ID {credMask.moneris_store_id_configured
                              ? <span className="text-green-600 font-normal">(saved: {credMask.moneris_store_id_masked})</span>
                              : '*'}
                          </Label>
                          <Input
                            value={formData.vendor_payment_methods.moneris?.store_id || ''}
                            onChange={(e) => updatePaymentMethod('moneris', 'store_id', e.target.value)}
                            placeholder="store5"
                          />
                        </div>
                        <div className="col-span-2 space-y-2">
                          <Label>Instructions</Label>
                          <Textarea
                            value={formData.vendor_payment_methods.moneris?.instructions || ''}
                            onChange={(e) => updatePaymentMethod('moneris', 'instructions', e.target.value)}
                            placeholder="Pay securely with credit/debit card via Moneris"
                            rows={2}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                )}

                {/* Google Pay — hidden until implemented; stored config kept */}
                {gatewayImplemented('google_pay') && (
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">Google Pay</h3>
                      <p className="text-sm text-gray-600">Accept contactless payments via Google Pay</p>
                    </div>
                    <Switch
                      checked={formData.vendor_payment_methods.google_pay?.enabled || false}
                      onCheckedChange={(checked) => updatePaymentMethod('google_pay', 'enabled', checked)}
                      disabled={!gatewayAvailable('google_pay')}
                    />
                  </div>
                  {!gatewayAvailable('google_pay') && <GatewayOffBanner />}
                  {formData.vendor_payment_methods.google_pay?.enabled && (
                    <div className="space-y-4">
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                        <p className="text-sm text-yellow-800">
                          <strong>Note:</strong> Google Pay requires a Google Pay Merchant ID. You can obtain one from the Google Pay & Wallet Console after onboarding.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Google Pay Merchant ID *</Label>
                          <Input
                            value={formData.vendor_payment_methods.google_pay?.merchant_id || ''}
                            onChange={(e) => updatePaymentMethod('google_pay', 'merchant_id', e.target.value)}
                            placeholder="GPA_..."
                          />
                        </div>
                        <div className="col-span-2 space-y-2">
                          <Label>Instructions</Label>
                          <Textarea
                            value={formData.vendor_payment_methods.google_pay?.instructions || ''}
                            onChange={(e) => updatePaymentMethod('google_pay', 'instructions', e.target.value)}
                            placeholder="Pay with Google Pay at checkout"
                            rows={2}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                )}

                {/* Apple Pay — hidden until implemented; stored config kept */}
                {gatewayImplemented('apple_pay') && (
                <div className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">Apple Pay</h3>
                      <p className="text-sm text-gray-600">Accept contactless payments via Apple Pay</p>
                    </div>
                    <Switch
                      checked={formData.vendor_payment_methods.apple_pay?.enabled || false}
                      onCheckedChange={(checked) => updatePaymentMethod('apple_pay', 'enabled', checked)}
                      disabled={!gatewayAvailable('apple_pay')}
                    />
                  </div>
                  {!gatewayAvailable('apple_pay') && <GatewayOffBanner />}
                  {formData.vendor_payment_methods.apple_pay?.enabled && (
                    <div className="space-y-4">
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                        <p className="text-sm text-yellow-800">
                          <strong>Note:</strong> Apple Pay requires an Apple Merchant ID and a valid Payment Processing Certificate. Set these up in your Apple Developer account.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Apple Merchant ID *</Label>
                          <Input
                            value={formData.vendor_payment_methods.apple_pay?.merchant_id || ''}
                            onChange={(e) => updatePaymentMethod('apple_pay', 'merchant_id', e.target.value)}
                            placeholder="merchant.com.yourstore"
                          />
                        </div>
                        <div className="col-span-2 space-y-2">
                          <Label>Instructions</Label>
                          <Textarea
                            value={formData.vendor_payment_methods.apple_pay?.instructions || ''}
                            onChange={(e) => updatePaymentMethod('apple_pay', 'instructions', e.target.value)}
                            placeholder="Pay with Apple Pay at checkout"
                            rows={2}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                )}

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-blue-900">
                    <strong>💡 Tips:</strong>
                  </p>
                  <ul className="text-sm text-blue-800 mt-2 space-y-1">
                    <li>✅ Enable multiple payment methods to give customers flexibility</li>
                    <li>✅ Add clear instructions for each payment method</li>
                    <li>✅ Keep account details updated and accurate</li>
                    <li>✅ Test payment flows before going live</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
  );
}