import React from 'react';

export function CampusTopoPattern({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 180"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <pattern id="topo-dots" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="currentColor" fillOpacity="0.16" />
        </pattern>
      </defs>
      <rect width="400" height="180" fill="url(#topo-dots)" />
      <path
        d="M-20 130C60 70 140 165 225 92C295 32 355 88 420 42"
        stroke="#FF4D29"
        strokeOpacity="0.22"
        strokeWidth="1.5"
      />
      <path
        d="M-20 155C70 102 155 178 245 112C312 64 365 112 420 78"
        stroke="#0D9488"
        strokeOpacity="0.2"
        strokeWidth="1.25"
      />
    </svg>
  );
}

export function CompassSpinGraphic({
  rotationDeg = 0,
  className = '',
}: {
  rotationDeg?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
    >
      <circle
        cx="32"
        cy="32"
        r="28"
        stroke="currentColor"
        strokeOpacity="0.16"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />
      <circle cx="32" cy="32" r="21" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />
      <g
        style={{
          transform: `rotate(${rotationDeg}deg)`,
          transformOrigin: '32px 32px',
          transition: 'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <polygon points="32,11 38,32 32,28 26,32" fill="#FF4D29" />
        <polygon points="32,53 38,32 32,36 26,32" fill="#0F172A" fillOpacity="0.85" />
        <circle cx="32" cy="32" r="3.2" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

export function MatchRingSVG({
  percent,
  size = 54,
}: {
  percent: number;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#FF4D29"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <span className="absolute text-[11px] font-bold tabular-nums">{clamped}%</span>
    </div>
  );
}

export function GameCategoryArtwork({
  category,
}: {
  category: 'party' | 'deduction_quiz' | 'arcade';
}) {
  if (category === 'party') {
    return (
      <svg aria-hidden="true" viewBox="0 0 80 56" fill="none" className="w-16 h-11 shrink-0">
        <rect x="10" y="10" width="28" height="36" rx="6" transform="rotate(-10 10 10)" fill="#FFF1ED" stroke="#FF4D29" strokeWidth="1.5" />
        <rect x="34" y="8" width="28" height="36" rx="6" transform="rotate(8 34 8)" fill="#0F172A" />
        <circle cx="46" cy="26" r="5" fill="#FF4D29" />
        <circle cx="24" cy="27" r="3" fill="#FF4D29" fillOpacity="0.65" />
      </svg>
    );
  }
  if (category === 'deduction_quiz') {
    return (
      <svg aria-hidden="true" viewBox="0 0 80 56" fill="none" className="w-16 h-11 shrink-0">
        <circle cx="32" cy="28" r="17" fill="#CCFBF1" stroke="#0D9488" strokeWidth="1.5" />
        <path d="M44 40L58 50" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="32" cy="28" r="7" fill="#0D9488" fillOpacity="0.25" />
        <circle cx="32" cy="28" r="2.5" fill="#0F172A" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 80 56" fill="none" className="w-16 h-11 shrink-0">
      <rect x="10" y="10" width="60" height="36" rx="10" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
      <path d="M26 22V34M20 28H32" stroke="#0F172A" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="52" cy="24" r="3" fill="#FF4D29" />
      <circle cx="58" cy="31" r="3" fill="#0D9488" />
    </svg>
  );
}

export function CoinCrestIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
      <circle cx="10" cy="10" r="8.5" fill="#F59E0B" />
      <circle cx="10" cy="10" r="5.5" stroke="#FEF3C7" strokeWidth="1.25" />
      <path d="M10 6.8L11.2 9.2L13.6 10L11.2 10.8L10 13.2L8.8 10.8L6.4 10L8.8 9.2L10 6.8Z" fill="#FFFBEB" />
    </svg>
  );
}
