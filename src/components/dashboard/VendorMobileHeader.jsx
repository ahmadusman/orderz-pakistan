import React from 'react';
import { createPageUrl, formatPackageName } from '@/utils';
import PauseOrderingControl from '@/components/dashboard/PauseOrderingControl';
import OutOfStockQuickAction from '@/components/dashboard/OutOfStockQuickAction';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ExternalLink, RefreshCw, Crown, LogOut, Store, Menu as MenuIcon, MapPin } from 'lucide-react';

// Mobile header (≤820px): store identity, pause ordering, mark-item-unavailable
// and the overflow actions. Moved out of VendorDashboard so every vendor page
// shares one header. The ≤500px hamburger opens the navigation drawer.
export default function VendorMobileHeader({
  user, effectivePackage, menuUrl, navigate, onOpenNav, onDayEnd, onRefresh, onLogout,
}) {
  return (
    <div className="hidden max-[820px]:flex sticky top-0 z-40 bg-vd-card border-b border-vd-border shrink-0 flex-col">
      <div className="px-4 py-3 flex items-center justify-between w-full">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-vd-muted">
            <Store className="w-4 h-4 text-vd-meta" />
          </div>
          <div>
            <p className="max-w-[45vw] truncate font-bold text-vd-text text-sm">
              {user.vendor_store_name || 'My Store'}
            </p>
            <span className="text-xs px-2 py-0.5 rounded-vd-pill bg-vd-muted text-vd-meta font-medium">
              {formatPackageName(effectivePackage).toUpperCase()}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenNav}
            className="max-[500px]:flex hidden w-8 h-8 rounded-vd-control bg-vd-muted items-center justify-center"
            aria-label="Open navigation"
          >
            <MenuIcon className="w-4 h-4 text-vd-meta" />
          </button>
          <PauseOrderingControl vendorId={user.id} compact />
          <OutOfStockQuickAction vendorId={user.id} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="w-8 h-8 rounded-vd-control bg-vd-muted flex items-center justify-center" aria-label="More actions">
                <MenuIcon className="w-4 h-4 text-vd-meta" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => window.open(menuUrl, '_blank')} className="flex items-center gap-2 text-sm">
                <ExternalLink className="w-4 h-4" /> View Menu
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDayEnd} className="flex items-center gap-2 text-sm">🌙 Day End</DropdownMenuItem>
              <DropdownMenuItem onClick={onRefresh} className="flex items-center gap-2 text-sm">
                <RefreshCw className="w-4 h-4" /> Refresh
              </DropdownMenuItem>
              {user.role === 'admin' && (
                <DropdownMenuItem
                  onClick={() => navigate(createPageUrl('AdminDashboard'))}
                  className="flex items-center gap-2 text-sm text-vd-dangerChipText"
                >
                  <Crown className="w-4 h-4" /> Admin Panel
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onLogout} className="flex items-center gap-2 text-sm text-vd-dangerChipText">
                <LogOut className="w-4 h-4" /> Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {user.vendor_location?.address ? (
        <div className="px-4 pb-2 flex items-center justify-end gap-1 text-xs text-vd-meta">
          <MapPin className="w-3 h-3 shrink-0 text-vd-meta" />
          <span className="truncate max-w-[75vw]">{user.vendor_location.address}</span>
        </div>
      ) : null}
    </div>
  );
}