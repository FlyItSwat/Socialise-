import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  HelpCircle,
  Loader2,
  Lock,
  RefreshCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';

export type LegalSupportTab = 'terms' | 'privacy' | 'refunds' | 'safety' | 'support';

interface LegalSupportModalProps {
  isOpen: boolean;
  initialTab?: LegalSupportTab;
  defaultEmail?: string;
  defaultName?: string;
  onClose: () => void;
}

const TABS: Array<{ id: LegalSupportTab; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'terms', label: 'Terms of Service', Icon: FileText },
  { id: 'privacy', label: 'Privacy Policy', Icon: Lock },
  { id: 'refunds', label: 'Refunds & Credits', Icon: RefreshCcw },
  { id: 'safety', label: 'Community Safety', Icon: ShieldCheck },
  { id: 'support', label: 'Contact Support', Icon: HelpCircle },
];

export function LegalSupportModal({
  isOpen,
  initialTab = 'terms',
  defaultEmail = '',
  defaultName = '',
  onClose,
}: LegalSupportModalProps) {
  const [activeTab, setActiveTab] = useState<LegalSupportTab>(initialTab);
  const [contactName, setContactName] = useState(defaultName);
  const [contactEmail, setContactEmail] = useState(defaultEmail);
  const [cityOrCampus, setCityOrCampus] = useState('Connaught Place, Delhi NCR');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [referenceCode, setReferenceCode] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setError(null);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (defaultEmail && !contactEmail) setContactEmail(defaultEmail);
    if (defaultName && !contactName) setContactName(defaultName);
  }, [defaultEmail, defaultName, contactEmail, contactName]);

  if (!isOpen) return null;

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; referenceCode: string }>('/api/public/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          inquiryType: 'support',
          organizationName: 'Community Member',
          contactName,
          contactEmail,
          cityOrCampus,
          message,
        }),
      });
      setReferenceCode(res.referenceCode);
      setMessage('');
    } catch (err: any) {
      setError(err?.message || 'Could not submit your support request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Legal, Policies, Community Safety, and Support"
    >
      <div className="bg-white w-full sm:max-w-3xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl border border-slate-200 overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#FF4D29]">SOCIALISE Networks</p>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
              Governance, Privacy &amp; Member Support
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal and support dialog"
            className="h-9 w-9 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 border-b border-slate-200 flex items-center gap-5 overflow-x-auto no-scrollbar">
          {TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setError(null);
                }}
                className={`min-h-[44px] py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 -mb-[1px] transition-colors ${
                  active
                    ? 'border-[#FF4D29] text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#FF4D29]' : 'text-slate-400'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm text-slate-700 leading-relaxed">
          {activeTab === 'terms' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="font-display text-lg font-bold text-slate-900">Terms of Service</h3>
                <span className="text-xs text-slate-500">Effective: Academic Year 2026–27</span>
              </div>
              <p>
                SOCIALISE provides a location-aware social coordination, group dining, activity planning, and local
                merchant perks platform for campuses, neighborhoods, and cities worldwide.
              </p>
              <div className="space-y-2">
                <p className="font-semibold text-slate-900">1. Eligibility &amp; Account Verification</p>
                <p>
                  Members register with an email address (university or personal) or passkey authentication. Commercial
                  partners register through verified merchant onboarding.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-slate-900">2. Community Conduct &amp; Real-World Plans</p>
                <p>
                  Members agree to honor RSVP commitments, treat fellow students respectfully across group chats,
                  community moments, and Campus Connect, and follow university residential and off-campus travel
                  guidelines. Harassment, impersonation, or spam triggers immediate suspension.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-slate-900">3. Memberships, Credits &amp; GST Invoicing</p>
                <p>
                  Paid plans (Socialise Plus ₹29/mo and Campus Pro ₹59/mo) and one-time credit packs are billed in
                  Indian Rupees (INR) plus applicable 18% GST, with a downloadable tax invoice generated for every order.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="font-display text-lg font-bold text-slate-900">Privacy Policy</h3>
                <span className="text-xs text-slate-500">DPDP Act Aligned · Campus First</span>
              </div>
              <p>
                We collect only what is needed to help you coordinate plans safely: your institutional name, campus
                handle, batch year, activity preferences, optional passkey public credentials (WebAuthn), and chat/plan
                activity stored securely in our encrypted PostgreSQL database.
              </p>
              <div className="space-y-2">
                <p className="font-semibold text-slate-900">Biometric Passkeys Stay on Your Device</p>
                <p>
                  Face ID and Fingerprint authentication uses FIDO2/WebAuthn public-key cryptography. Biometric scans
                  never leave your phone or laptop—our servers store only your public verification key.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-slate-900">Granular Visibility Controls</p>
                <p>
                  In Profile &rarr; Privacy &amp; Alerts, you control whether your profile is discoverable campus-wide,
                  within friends only, or masked from exact dorm details. You can block or report any account at any
                  time.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'refunds' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Refund, Cancellation &amp; Credits Policy
                </h3>
                <span className="text-xs text-slate-500">INR Billing Transparency</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="text-xs font-bold text-slate-900">Monthly Memberships</p>
                  <p className="text-xs text-slate-600">
                    Cancel or switch back to Campus Free anytime. Unused monthly benefits continue through the end of
                    your billing cycle, and annual/duplicate charges within 7 days are refunded in full.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="text-xs font-bold text-slate-900">Top-Up Credit Packs &amp; Perks</p>
                  <p className="text-xs text-slate-600">
                    Purchased credit packs never expire while your account is active. Unredeemed partner voucher
                    failures are automatically credited back to your wallet upon support verification.
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                Need an invoice adjustment or refund review? Submit your <span className="font-mono">INV-SOC-...</span>{' '}
                receipt code via the Contact Support tab and our campus operations desk responds within 24 hours.
              </p>
            </div>
          )}

          {activeTab === 'safety' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="font-display text-lg font-bold text-slate-900">Campus Safety &amp; Trust Charter</h3>
                <span className="text-xs text-slate-500">Verified Peers Only</span>
              </div>
              <ul className="space-y-3 text-sm">
                <li className="rounded-2xl border border-slate-200 p-4">
                  <p className="font-semibold text-slate-900">Strict Campus Gatekeeping</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Every member authenticates against a verified student domain or approved campus cohort. Non-student
                    guests cannot view student profiles or join private squad chats.
                  </p>
                </li>
                <li className="rounded-2xl border border-slate-200 p-4">
                  <p className="font-semibold text-slate-900">Public Campus Venues by Default</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Activity locations prioritize open public hubs (cafes, parks, sports arenas, neighborhood plazas)
                    and let members hide exact location details until a plan is confirmed.
                  </p>
                </li>
                <li className="rounded-2xl border border-slate-200 p-4">
                  <p className="font-semibold text-slate-900">1-Tap Reporting &amp; Blocking</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Members can block accounts or report plans/messages immediately, severing DM access and hiding
                    shared activity visibility in real time.
                  </p>
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'support' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h3 className="font-display text-lg font-bold text-slate-900">Contact Operations &amp; Support</h3>
                <span className="text-xs text-slate-500">24h Student Desk SLA</span>
              </div>

              {referenceCode ? (
                <div className="rounded-2xl border border-teal-200 bg-teal-50 p-5 space-y-2">
                  <div className="flex items-center gap-2 text-teal-900 font-bold">
                    <CheckCircle2 className="h-5 w-5 text-[#0D9488]" />
                    <span>Support Ticket Logged</span>
                  </div>
                  <p className="text-xs text-teal-800">
                    Our operations team received your message. Keep your reference code handy:{' '}
                    <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-teal-200">
                      {referenceCode}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setReferenceCode(null)}
                    className="text-xs font-semibold text-teal-900 underline pt-1"
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSupportSubmit} className="space-y-3.5">
                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                    >
                      {error}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="sup-name" className="block text-xs font-semibold text-slate-700 mb-1">
                        Your name
                      </label>
                      <input
                        id="sup-name"
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Aarav Mehta"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="sup-email" className="block text-xs font-semibold text-slate-700 mb-1">
                        Email address
                      </label>
                      <input
                        id="sup-email"
                        type="email"
                        required
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="sup-campus" className="block text-xs font-semibold text-slate-700 mb-1">
                      Neighborhood / City
                    </label>
                    <input
                      id="sup-campus"
                      type="text"
                      value={cityOrCampus}
                      onChange={(e) => setCityOrCampus(e.target.value)}
                      placeholder="Connaught Place, Delhi NCR"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="sup-msg" className="block text-xs font-semibold text-slate-700 mb-1">
                      How can we help? (include INV-SOC invoice code if billing related)
                    </label>
                    <textarea
                      id="sup-msg"
                      rows={3}
                      required
                      minLength={10}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Describe your question, safety report, or billing request..."
                      className="w-full rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Submit Support Request</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
