import React from 'react';
import { SocialiseWordmark } from './BrandMark.tsx';

export function BootSplash() {
  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col items-center justify-center p-6 gap-5">
      <div className="animate-gentle-float">
        <SocialiseWordmark size="md" />
      </div>
      <div className="w-48 h-1.5 rounded-full bg-slate-200 overflow-hidden">
        <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#FF4D29] via-amber-500 to-[#FF4D29] animate-shimmer-slide" />
      </div>
      <p className="text-sm font-medium text-slate-500">Loading your spontaneous social feed...</p>
    </div>
  );
}

export function CardGridSkeleton({
  count = 4,
  columns = 2,
}: {
  count?: number;
  columns?: 1 | 2 | 3;
}) {
  const gridClass =
    columns === 1
      ? 'grid grid-cols-1 gap-5'
      : columns === 3
      ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
      : 'grid grid-cols-1 md:grid-cols-2 gap-6';

  return (
    <div className={gridClass} aria-busy="true" aria-label="Loading cards">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-slate-200 rounded-3xl overflow-hidden p-5 space-y-4"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl skeleton-shimmer shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-2/5 rounded-lg skeleton-shimmer" />
              <div className="h-3 w-3/5 rounded-lg skeleton-shimmer" />
            </div>
          </div>
          <div className="aspect-[16/9] w-full rounded-2xl skeleton-shimmer" />
          <div className="space-y-2">
            <div className="h-5 w-4/5 rounded-lg skeleton-shimmer" />
            <div className="h-3.5 w-full rounded-lg skeleton-shimmer" />
            <div className="h-3.5 w-2/3 rounded-lg skeleton-shimmer" />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="h-12 rounded-2xl skeleton-shimmer" />
            <div className="h-12 rounded-2xl skeleton-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessageThreadSkeleton() {
  return (
    <div className="p-5 space-y-4" aria-busy="true" aria-label="Loading messages">
      <div className="flex justify-start">
        <div className="h-12 w-56 rounded-2xl skeleton-shimmer" />
      </div>
      <div className="flex justify-end">
        <div className="h-12 w-64 rounded-2xl skeleton-shimmer" />
      </div>
      <div className="flex justify-start">
        <div className="h-10 w-44 rounded-2xl skeleton-shimmer" />
      </div>
    </div>
  );
}
