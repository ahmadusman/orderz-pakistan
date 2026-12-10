import React from 'react';
import { Navigate } from 'react-router-dom';
import { getSubdomainFromHostname, getCustomDomain } from '@/lib/subdomain-config';

/**
 * Wraps the home route. When the current hostname is a vendor subdomain
 * (e.g. wingzmorse.orderz.online) or a custom domain (e.g. order.pizzapalace.com),
 * redirect to the public web menu instead of showing the platform landing page.
 */
export default function CustomDomainRedirect({ children }) {
  const subdomain = getSubdomainFromHostname();
  const customDomain = getCustomDomain();

  if (subdomain || customDomain) {
    return <Navigate to="/WebMenu" replace />;
  }

  return children;
}