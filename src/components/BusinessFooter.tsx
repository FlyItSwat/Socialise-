import React from 'react';
import { SocialiseWordmark } from './BrandMark.tsx';
import type { LegalSupportTab } from './LegalSupportModal.tsx';

interface BusinessFooterProps {
  onOpenLegal: (tab: LegalSupportTab) => void;
  onOpenPartnerInquiry?: () => void;
  onOpenPerks?: () => void;
  compact?: boolean;
}

export function BusinessFooter({
  onOpenLegal,
  onOpenPartnerInquiry,
  onOpenPerks,
  compact = false,
}: BusinessFooterProps) {
  if (compact) {
    return (
      <footer className="border-t border-slate-200/80 bg-white/80 text-slate-500 mt-10 mb-16 md:mb-0 py-4">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-slate-400">&copy; {new Date().getFullYear()} SOCIALISE</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-slate-600">
            <button type="button" onClick={() => onOpenLegal('terms')} className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29]">
              Terms
            </button>
            <button type="button" onClick={() => onOpenLegal('privacy')} className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29]">
              Privacy
            </button>
            <button type="button" onClick={() => onOpenLegal('safety')} className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29]">
              Safety
            </button>
            <button type="button" onClick={() => onOpenLegal('support')} className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29]">
              Support
            </button>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="border-t border-slate-200/90 bg-white text-slate-600 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-md">
            <SocialiseWordmark size="sm" />
            <p className="text-xs text-slate-500 leading-relaxed">
              SOCIALISE Social Networks Pvt. Ltd. · Location-aware spontaneous social planning, verified memberships &amp;
              local venue partnerships across cities &amp; campuses.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-700">
            {onOpenPerks && (
              <button
                type="button"
                onClick={onOpenPerks}
                className="hover:text-[#FF4D29] transition-colors py-1"
              >
                Plans &amp; Perks
              </button>
            )}
            {onOpenPartnerInquiry && (
              <button
                type="button"
                onClick={onOpenPartnerInquiry}
                className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29] transition-colors"
              >
                Partner With Us
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29] transition-colors"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29] transition-colors"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('refunds')}
              className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29] transition-colors"
            >
              Refund Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('safety')}
              className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29] transition-colors"
            >
              Community Safety
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('support')}
              className="min-h-[44px] px-2 inline-flex items-center hover:text-[#FF4D29] transition-colors"
            >
              Support
            </button>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] text-slate-400">
          <p>
            &copy; {new Date().getFullYear()} SOCIALISE. All INR prices exclude 18% GST unless shown on
            final tax invoice.
          </p>
          <p className="font-mono text-slate-500">Support Desk: hello@socialise.app</p>
        </div>
      </div>
    </footer>
  );
}
