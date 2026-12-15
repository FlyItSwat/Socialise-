import React, { useState } from 'react';
import { Building2, CheckCircle2, Loader2, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { BusinessInquiryType } from '../utils/business.ts';

interface InquiryFormBodyProps {
  initialType?: BusinessInquiryType;
  defaultEmail?: string;
  defaultName?: string;
  onSuccess?: (referenceCode: string) => void;
}

export function PartnerInquiryForm({
  initialType = 'partner_venue',
  defaultEmail = '',
  defaultName = '',
  onSuccess,
}: InquiryFormBodyProps) {
  const [inquiryType, setInquiryType] = useState<BusinessInquiryType>(initialType);
  const [organizationName, setOrganizationName] = useState('');
  const [contactName, setContactName] = useState(defaultName);
  const [contactEmail, setContactEmail] = useState(defaultEmail);
  const [contactPhone, setContactPhone] = useState('');
  const [cityOrCampus, setCityOrCampus] = useState('Delhi NCR / Central Hub');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; referenceCode: string }>('/api/public/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          inquiryType,
          organizationName,
          contactName,
          contactEmail,
          contactPhone,
          cityOrCampus,
          message,
        }),
      });
      setSubmittedRef(res.referenceCode);
      setOrganizationName('');
      setMessage('');
      onSuccess?.(res.referenceCode);
    } catch (err: any) {
      setError(err?.message || 'Could not submit inquiry. Please check all required fields.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRef) {
    return (
      <div className="rounded-2xl border border-teal-200 bg-teal-50 p-6 space-y-3">
        <div className="flex items-center gap-2 text-teal-900 font-display text-lg font-bold">
          <CheckCircle2 className="h-5 w-5 text-[#0D9488] shrink-0" />
          <span>Commercial Inquiry Received</span>
        </div>
        <p className="text-sm text-teal-800 leading-relaxed">
          Thank you for reaching out to SOCIALISE Campus Networks. Our partnerships team reviews campus &amp; merchant
          proposals daily.
        </p>
        <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-teal-200 px-3.5 py-2 text-xs text-slate-700">
          <span>Reference ID:</span>
          <strong className="font-mono text-slate-900">{submittedRef}</strong>
        </div>
        <div>
          <button
            type="button"
            onClick={() => setSubmittedRef(null)}
            className="text-xs font-semibold text-teal-900 underline"
          >
            Submit another proposal
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs sm:text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {[
          { id: 'partner_venue', label: 'Venue / Cafe Perk' },
          { id: 'sponsor_event', label: 'Event Sponsorship' },
          { id: 'campus_launch', label: 'Launch New Campus' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setInquiryType(opt.id as BusinessInquiryType)}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
              inquiryType === opt.id
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-[#F8F9FA] border-slate-200 text-slate-700 hover:bg-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="inq-org" className="block text-xs font-semibold text-slate-700 mb-1">
            Brand, venue, or university name
          </label>
          <input
            id="inq-org"
            type="text"
            required
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            placeholder="e.g. Campus Cafe / Sports Turf / Student Club"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
          />
        </div>
        <div>
          <label htmlFor="inq-city" className="block text-xs font-semibold text-slate-700 mb-1">
            City or campus hub
          </label>
          <input
            id="inq-city"
            type="text"
            value={cityOrCampus}
            onChange={(e) => setCityOrCampus(e.target.value)}
            placeholder="City or neighborhood"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label htmlFor="inq-name" className="block text-xs font-semibold text-slate-700 mb-1">
            Contact name
          </label>
          <input
            id="inq-name"
            type="text"
            required
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder="Riya Kapoor"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
          />
        </div>
        <div>
          <label htmlFor="inq-email" className="block text-xs font-semibold text-slate-700 mb-1">
            Work or campus email
          </label>
          <input
            id="inq-email"
            type="email"
            required
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="riya@brand.in"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
          />
        </div>
        <div>
          <label htmlFor="inq-phone" className="block text-xs font-semibold text-slate-700 mb-1">
            Phone / WhatsApp (optional)
          </label>
          <input
            id="inq-phone"
            type="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
          />
        </div>
      </div>

      <div>
        <label htmlFor="inq-msg" className="block text-xs font-semibold text-slate-700 mb-1">
          Partnership offer or campus launch goals
        </label>
        <textarea
          id="inq-msg"
          rows={3}
          required
          minLength={10}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us about your student discount, featured hangout sponsorship, or campus rollout timeline..."
          className="w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>Submit Partnership Inquiry</span>
      </button>
    </form>
  );
}

interface PartnerInquiryModalProps {
  isOpen: boolean;
  defaultEmail?: string;
  defaultName?: string;
  onClose: () => void;
}

export function PartnerInquiryModal({
  isOpen,
  defaultEmail,
  defaultName,
  onClose,
}: PartnerInquiryModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Partner with SOCIALISE"
    >
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl border border-slate-200 overflow-hidden flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#FF4D29]/10 text-[#FF4D29] flex items-center justify-center">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Partner With SOCIALISE
              </h2>
              <p className="text-xs text-slate-500">
                Reach spontaneous social crews, students, and local hangout groups nearby
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close partner inquiry modal"
            className="h-9 w-9 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <PartnerInquiryForm defaultEmail={defaultEmail} defaultName={defaultName} />
        </div>
      </div>
    </div>
  );
}
