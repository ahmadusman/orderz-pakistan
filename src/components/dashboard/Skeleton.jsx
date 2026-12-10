import React from 'react';
import { cn } from '@/lib/utils';

// Single skeleton box. Respects prefers-reduced-motion (no shimmer). Uses the
// muted token surface so loading placeholders sit on cards quietly.
export default function Skeleton({ className }) {
  return <div className={cn('rounded-vd-control bg-vd-muted animate-pulse motion-reduce:animate-none', className)} />;
}

// 4-card row matching the TodayMetrics grid shape.
export function MetricsSkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-4 w-32 rounded-vd-control bg-vd-muted" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="vd-card p-4">
            <div className="flex items-start justify-between mb-2">
              <Skeleton className="w-10 h-10 rounded-vd-control" />
              <Skeleton className="w-10 h-4 rounded-vd-pill" />
            </div>
            <Skeleton className="w-16 h-6 mb-2" />
            <Skeleton className="w-20 h-3" />
          </div>
        ))}
      </div>
    </div>
  );
}

// Chart-sized skeleton (matches a 200px tall ResponsiveContainer).
export function ChartSkeleton({ height = 200 }) {
  return (
    <div className="space-y-3">
      <Skeleton className="w-40 h-4" />
      <div className="space-y-2" style={{ height }}>
        <Skeleton className="w-full h-full" />
      </div>
    </div>
  );
}

// Horizontal scroller skeleton matching the Live Orders strip cards.
export function OrdersStripSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="w-40 h-5 rounded-vd-pill" />
      <div className="flex gap-3 overflow-hidden pb-2">
        {[0, 1, 2].map(i => (
          <div key={i} className="min-w-[220px] vd-card p-3 shrink-0">
            <div className="flex justify-between mb-1">
              <Skeleton className="w-12 h-4" />
              <Skeleton className="w-4 h-4 rounded-vd-pill" />
            </div>
            <Skeleton className="w-16 h-3 mb-1" />
            <Skeleton className="w-24 h-3 mb-1" />
            <Skeleton className="w-16 h-4 mb-2" />
            <Skeleton className="w-full h-6 rounded-vd-control" />
          </div>
        ))}
      </div>
    </div>
  );
}

// Vertical list skeleton for customer / order lists.
export function ListSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-1.5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="vd-card p-3">
          <div className="flex justify-between">
            <div className="space-y-1.5">
              <Skeleton className="w-24 h-4" />
              <Skeleton className="w-32 h-3" />
            </div>
            <Skeleton className="w-14 h-7 rounded-vd-control" />
          </div>
        </div>
      ))}
    </div>
  );
}