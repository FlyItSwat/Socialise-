import React, { useState } from 'react';
import { Calendar, Compass } from 'lucide-react';

export function SocialiseWordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const textSize =
    size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-[15px] sm:text-lg' : 'text-xl';

  return (
    <span className={`inline-flex items-center gap-1.5 sm:gap-2 font-display font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 ${textSize}`}>
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center rounded-lg bg-[#FF4D29] text-white shadow-sm ${
          size === 'sm' ? 'h-6 w-6 sm:h-7 sm:w-7' : 'h-7 w-7'
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" stroke="currentColor" strokeWidth="2.4">
          <circle cx="8.5" cy="9.5" r="3" />
          <circle cx="16" cy="14.5" r="3" />
          <path d="M11 11l2.5 2" strokeLinecap="round" />
        </svg>
      </span>
      <span>SOCIALISE</span>
    </span>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Compass className="h-6 w-6 text-slate-400 mb-1" />
        {fallbackTitle ? (
          <span className="px-3 text-center text-xs font-medium text-slate-500 line-clamp-1">
            {fallbackTitle}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}

export function Avatar({
  name,
  src,
  size = 'md',
}: {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [errored, setErrored] = useState(false);
  const dims =
    size === 'xs'
      ? 'h-6 w-6 text-[10px]'
      : size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
      ? 'h-16 w-16 text-lg'
      : 'h-10 w-10 text-sm';

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  if (src && !errored) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setErrored(true)}
        className={`${dims} rounded-full object-cover border border-slate-200 shrink-0`}
      />
    );
  }

  return (
    <span
      className={`${dims} inline-flex items-center justify-center rounded-full bg-slate-900 font-semibold text-white shrink-0`}
      aria-label={name}
    >
      {initials || <Calendar className="h-3.5 w-3.5" />}
    </span>
  );
}
