import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Inbox,
  IndianRupee,
  Loader2,
  Plus,
  Receipt,
  Store,
  Ticket,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { AdminBusinessOverview } from '../types.ts';
import { formatInr } from '../utils/business.ts';

interface AdminBusinessPanelProps {
  onShowToast?: (msg: string) => void;
}

export function AdminBusinessPanel({ onShowToast }: AdminBusinessPanelProps) {
  const [data, setData] = useState<AdminBusinessOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // New partner form
  const [showNewPartner, setShowNewPartner] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [title, setTitle] = useState('');
  const [discountText, setDiscountText] = useState('');
  const [category, setCategory] = useState('Food & Cafes');
  const [location, setLocation] = useState('Central District / City Hub');
  const [description, setDescription] = useState('');
  const [creditCost, setCreditCost] = useState(2);
  const [tierRequired, setTierRequired] = useState<'free' | 'plus' | 'pro'>('free');
  const [creatingPartner, setCreatingPartner] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminBusinessOverview>('/api/admin/business-overview');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load Founder Business Operations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleInquiryStatus = async (
    inquiryId: number,
    status: 'new' | 'contacted' | 'approved' | 'archived'
  ) => {
    setBusyId(`inq:${inquiryId}`);
    try {
      await apiFetch(`/api/admin/inquiries/${inquiryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              inquiries: prev.inquiries.map((inq) =>
                inq.id === inquiryId ? { ...inq, status } : inq
              ),
            }
          : prev
      );
      onShowToast?.(`Inquiry updated to ${status}.`);
    } catch (err: any) {
      setError(err?.message || 'Could not update inquiry status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePartner = async (partnerId: number, nextActive: boolean) => {
    setBusyId(`partner:${partnerId}`);
    try {
      await apiFetch(`/api/admin/partners/${partnerId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              partnerOffers: prev.partnerOffers.map((p) =>
                p.id === partnerId ? { ...p, isActive: nextActive } : p
              ),
            }
          : prev
      );
      onShowToast?.(nextActive ? 'Partner offer activated.' : 'Partner offer paused.');
    } catch (err: any) {
      setError(err?.message || 'Could not update partner status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingPartner(true);
    setError(null);
    try {
      await apiFetch('/api/admin/partners', {
        method: 'POST',
        body: JSON.stringify({
          partnerName,
          title,
          discountText,
          category,
          location,
          description,
          creditCost,
          tierRequired,
        }),
      });
      setPartnerName('');
      setTitle('');
      setDiscountText('');
      setDescription('');
      setShowNewPartner(false);
      onShowToast?.('New commercial partner deal published.');
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Could not add commercial partner.');
    } finally {
      setCreatingPartner(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="py-12 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#FF4D29]" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-[#111827] text-white p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#FF7A59] flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5" />
            <span>Founder &amp; Revenue Operations</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
            SOCIALISE Business Console
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Track recurring subscription revenue, GST billing receipts, local partner offers, and inbound B2B leads.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewPartner((v) => !v)}
          className="min-h-[42px] px-4 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{showNewPartner ? 'Close partner form' : 'Add partner offer'}</span>
        </button>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      {data && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-1">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <IndianRupee className="h-3.5 w-3.5 text-[#FF4D29]" />
              <span>Projected MRR</span>
            </p>
            <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {formatInr(data.metrics.mrrInr)}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {data.metrics.plusSubscribers} Plus · {data.metrics.proSubscribers} Pro
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-1">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Receipt className="h-3.5 w-3.5 text-[#0D9488]" />
              <span>Billed Volume (incl. GST)</span>
            </p>
            <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {formatInr(data.metrics.totalRevenueInr)}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {data.recentOrders.length} recorded tax invoices
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-1">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-slate-700" />
              <span>Active Members</span>
            </p>
            <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {data.metrics.totalStudents}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {data.metrics.totalRedemptions} partner voucher claims
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-1">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Inbox className="h-3.5 w-3.5 text-[#FF4D29]" />
              <span>Open B2B &amp; Support Leads</span>
            </p>
            <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {data.metrics.openInquiries}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {data.inquiries.length} total submissions
            </p>
          </div>
        </section>
      )}

      {/* Create New Partner Offer Form */}
      {showNewPartner && (
        <form
          onSubmit={handleCreatePartner}
          className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-slate-900">Publish New Merchant Offer</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder="Merchant or club name (e.g. Third Wave Coffee)"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm"
            />
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Deal title (e.g. 20% Off Study Brews)"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm"
            />
            <input
              type="text"
              required
              value={discountText}
              onChange={(e) => setDiscountText(e.target.value)}
              placeholder="Badge text (e.g. 20% OFF)"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm"
            />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Venue location"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm"
            />
            <input
              type="number"
              min={0}
              max={50}
              value={creditCost}
              onChange={(e) => setCreditCost(Number(e.target.value))}
              placeholder="Credits cost"
              className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm"
            />
            <select
              value={tierRequired}
              onChange={(e) => setTierRequired(e.target.value as 'free' | 'plus' | 'pro')}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm"
            >
              <option value="free">All Tiers (Free+)</option>
              <option value="plus">Socialise Plus+</option>
              <option value="pro">Socialise Pro only</option>
            </select>
          </div>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Redemption instructions or hours..."
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm"
          />
          <button
            type="submit"
            disabled={creatingPartner}
            className="min-h-[42px] px-5 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-2"
          >
            {creatingPartner && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Publish Offer</span>
          </button>
        </form>
      )}

      {/* Inbound Partnerships & Support Inbox */}
      {data && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Inbound Business &amp; Support Inquiries
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">{data.inquiries.length} records</span>
            </div>

            {data.inquiries.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                No inbound partner or support inquiries yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.inquiries.map((inq) => (
                  <div key={inq.id} className="py-4 first:pt-1 last:pb-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono text-slate-500">
                          {inq.referenceCode} · {inq.inquiryType.replace('_', ' ')} · {inq.cityOrCampus}
                        </p>
                        <p className="font-display text-base font-bold text-slate-900">
                          {inq.organizationName}
                        </p>
                      </div>
                      <select
                        aria-label={`Status for ${inq.referenceCode}`}
                        disabled={busyId === `inq:${inq.id}`}
                        value={inq.status}
                        onChange={(e) =>
                          handleInquiryStatus(
                            inq.id,
                            e.target.value as 'new' | 'contacted' | 'approved' | 'archived'
                          )
                        }
                        className="min-h-[34px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="approved">Approved</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                    <p className="text-xs text-slate-700">{inq.message}</p>
                    <p className="text-[11px] text-slate-500">
                      {inq.contactName} · {inq.contactEmail}
                      {inq.contactPhone ? ` · ${inq.contactPhone}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* Recent Billing Invoices */}
            <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#0D9488]" />
                <span>Recent Tax Invoices</span>
              </h2>
              {data.recentOrders.length === 0 ? (
                <p className="text-xs text-slate-500">No billing checkouts recorded yet.</p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {data.recentOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-2xl border border-slate-100 bg-[#F8F9FA] p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{ord.itemLabel}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {ord.customerName} · <span className="font-mono">{ord.receiptCode}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-slate-900 tabular-nums">{formatInr(ord.totalInr)}</p>
                        <p className="text-[10px] text-slate-500 uppercase">{ord.paymentMethod}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Commercial Partner Catalog Control */}
            <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <Store className="h-4 w-4 text-[#FF4D29]" />
                <span>Partner Catalog</span>
              </h2>
              <div className="space-y-2.5">
                {data.partnerOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">
                        {offer.partnerName} · {offer.discountText}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                        <Ticket className="h-3 w-3 shrink-0" />
                        <span>{offer.title}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === `partner:${offer.id}`}
                      onClick={() => handleTogglePartner(offer.id, !offer.isActive)}
                      className={`min-h-[34px] px-3 rounded-xl font-semibold shrink-0 inline-flex items-center gap-1 ${
                        offer.isActive
                          ? 'bg-teal-50 text-teal-800 border border-teal-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {offer.isActive && <CheckCircle2 className="h-3 w-3" />}
                      <span>{offer.isActive ? 'Live' : 'Paused'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
