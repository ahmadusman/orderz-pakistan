// Rider Cash Reconciliation lives inside the Money section now (Money → Cash →
// Deposits tab). The page stays as a re-export so the auto-generated pages
// config keeps resolving, and the /RiderCashReconciliation route redirects to
// the Money Cash tab (see App.jsx).
export { default } from '@/components/cash/RiderDeposits';