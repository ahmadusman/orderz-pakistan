import React from 'react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { RefreshCw, LogOut } from 'lucide-react';

// The account dropdown shared by the sidebar store button and the dashboard
// top-bar avatar. Same menu items as the account dropdown it was extracted
// from — nothing added or removed: account header, Refresh, Logout.
export default function AccountDropdown({ user, onRefresh, onLogout, children, align = 'start' }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-56">
        <div className="px-2 py-2">
          <p className="font-semibold">{user?.full_name}</p>
          <p className="text-xs text-vd-meta truncate">{user?.email}</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onRefresh}>
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onLogout} className="text-vd-dangerChipText">
          <LogOut className="w-4 h-4 mr-2" /> Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}