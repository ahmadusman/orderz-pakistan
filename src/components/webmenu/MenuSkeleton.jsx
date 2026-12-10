import React from "react";
import { Skeleton } from "@/components/ui/skeleton";

// Content-shaped loading placeholder for customer-facing menus (mobile and
// web). Mirrors the real structure — header block, category chip row, then a
// product card grid — so the layout doesn't jump when the menu data lands.
export default function MenuSkeleton({ columns = 2 }) {
  return (
    <div className="min-h-screen bg-white" aria-busy="true" aria-label="Loading menu">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-8">
        {/* Header block */}
        <div className="flex flex-col items-center gap-3 pb-8">
          <Skeleton className="h-16 w-16 rounded-full" />
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-4 w-64" />
        </div>
        {/* Category chip row */}
        <div className="flex justify-center gap-2 overflow-hidden pb-6">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 rounded-full" />
          ))}
        </div>
        {/* Product card grid */}
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns * 3 }).map((_, i) => (
            <div key={i} className="space-y-3 rounded-xl border border-gray-100 p-3">
              <Skeleton className="aspect-square w-full rounded-lg" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}