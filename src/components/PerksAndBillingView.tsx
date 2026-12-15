import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Building2,
  CalendarPlus,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Gift,
  Handshake,
  Loader2,
  Receipt,
  ShieldCheck,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { ACTION_CREDIT_COSTS, CREDIT_PACKS, SUBSCRIPTION_PLANS, SubscriptionTier } from '../utils/credits.ts';
import { calculateOrderBreakdown, formatInr, type PaymentMethodType } from '../utils/business.ts';
import type {
  BillingOrderItem,
  CreditTransactionItem,
  PartnerOfferItem,
  UserProfile,
} from '../types.ts';
import { PartnerInquiryModal } from './PartnerInquiryModal.tsx';

interface PerksAndBillingViewProps {
  currentUser: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onPlanWithPartner: (offer: PartnerOfferItem) => void;
  onOpenRefundPolicy?: () => void;
}

type CheckoutDraft =
  | { kind: 'subscription'; tier: SubscriptionTier; label: string; subtotalInr: number; creditsLabel: string }
  | { kind: 'credit_pack'; packId: string; label: string; subtotalInr: number; creditsLabel: string };

export function PerksAndBillingView({
  currentUser,
  onUserUpdated,
  onPlanWithPartner,
  onOpenRefundPolicy,
}: PerksAndBillingViewProps) {
  const [loading, setLoading] = useState(true);
  const [offers, setOffers] = useState<PartnerOfferItem[]>([]);
  const [transactions, setTransactions] = useState<CreditTransactionItem[]>([]);
  const [orders, setOrders] = useState<BillingOrderItem[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutDraft | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('upi');
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [latestReceipt, setLatestReceipt] = useState<BillingOrderItem | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [showPartnerInquiry, setShowPartnerInquiry] = useState(false);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        subscriptionTier: SubscriptionTier;
        creditsBalance: number;
        transactions: CreditTransactionItem[];
        orders?: BillingOrderItem[];
        partnerOffers: PartnerOfferItem[];
      }>('/api/billing');
      setOffers(res.partnerOffers);
      setTransactions(res.transactions);
      setOrders(res.orders ?? []);
    } catch (err: any) {
      setError(err.message || 'Could not load plans & credits');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const handleConfirmCheckout = async () => {
    if (!checkoutDraft) return;
    setSubmittingCheckout(true);
    setError(null);
    setFeedback(null);
    try {
      if (checkoutDraft.kind === 'subscription') {
        const res = await apiFetch<{
          user: UserProfile;
          orderReceipt?: BillingOrderItem;
        }>('/api/billing/subscribe', {
          method: 'POST',
          body: JSON.stringify({ tier: checkoutDraft.tier, paymentMethod }),
        });
        onUserUpdated(res.user);
        setLatestReceipt(res.orderReceipt ?? null);
        setFeedback(`Membership updated to ${checkoutDraft.label}.`);
      } else {
        const res = await apiFetch<{
          user: UserProfile;
          orderReceipt?: BillingOrderItem;
        }>('/api/billing/top-up', {
          method: 'POST',
          body: JSON.stringify({ packId: checkoutDraft.packId, paymentMethod }),
        });
        onUserUpdated(res.user);
        setLatestReceipt(res.orderReceipt ?? null);
        setFeedback(`${checkoutDraft.label} added to your credit wallet.`);
      }
      setCheckoutDraft(null);
      await loadBilling();
    } catch (err: any) {
      setError(err?.message || 'Could not complete checkout.');
    } finally {
      setSubmittingCheckout(false);
    }
  };

  const handleClaimOffer = async (offer: PartnerOfferItem) => {
    setBusyKey(`offer:${offer.id}`);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ voucherCode: string; creditsBalance: number }>(
        `/api/partners/${offer.id}/claim`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        }
      );
      onUserUpdated({ ...currentUser, creditsBalance: res.creditsBalance });
      setFeedback(`Unlocked voucher ${res.voucherCode} for ${offer.partnerName}.`);
      await loadBilling();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCopyReceipt = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2000);
    } catch {
      // ignore
    }
  };

  const currentPlan =
    SUBSCRIPTION_PLANS.find((p) => p.id === currentUser.subscriptionTier) ?? SUBSCRIPTION_PLANS[0];
  const draftBreakdown = checkoutDraft ? calculateOrderBreakdown(checkoutDraft.subtotalInr) : null;

  return (
    <div className="space-y-8">
      {/* Wallet & Original Purpose Callout */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div>
          <p className="text-xs font-semibold text-[#FF4D29] mb-1">
            Campus Wallet · Affordable Student Pricing
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Credits, Plans &amp; Partner With SOCIALISE
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            AI Squad Concierge ideation, live 3-card votes, and ringing friends for meals cost 0 credits. Launching
            confirmed plans takes {ACTION_CREDIT_COSTS.launch_on_campus} credit (and earns +
            {ACTION_CREDIT_COSTS.reward_complete_activity} cr back when finished, +
            {ACTION_CREDIT_COSTS.reward_share_story} cr for stories).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200 px-4 py-3">
            <p className="text-[11px] font-semibold text-slate-500">Current plan</p>
            <p className="font-display text-lg font-bold text-slate-900 flex items-center gap-1.5">
              <Crown className="h-4 w-4 text-[#FF4D29]" />
              <span>{currentPlan.name}</span>
            </p>
          </div>
          <div className="rounded-2xl bg-slate-900 text-white px-4 py-3">
            <p className="text-[11px] font-medium text-slate-300">Credits left</p>
            <p className="font-display text-lg font-bold tabular-nums flex items-center gap-1.5">
              <Coins className="h-4 w-4 text-[#FF4D29]" />
              <span>{currentUser.creditsBalance}</span>
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-teal-900 font-medium">
          {feedback}
        </div>
      )}

      {/* Latest Tax Receipt Banner */}
      {latestReceipt && (
        <section
          aria-label="Order tax receipt"
          className="rounded-3xl border border-teal-200 bg-white p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-teal-800 text-xs font-bold">
              <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
              <span>Tax Invoice Paid · {latestReceipt.paymentMethod.toUpperCase()}</span>
            </div>
            <p className="font-display text-lg font-bold text-slate-900">{latestReceipt.itemLabel}</p>
            <p className="text-xs text-slate-600 tabular-nums">
              Subtotal {formatInr(latestReceipt.subtotalInr)} + 18% GST {formatInr(latestReceipt.gstInr)} ={' '}
              <strong className="text-slate-900">{formatInr(latestReceipt.totalInr)}</strong>
              {latestReceipt.creditsGranted > 0 ? ` · +${latestReceipt.creditsGranted} credits added` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyReceipt(latestReceipt.receiptCode)}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-mono font-bold text-slate-900 inline-flex items-center gap-1.5"
            >
              {copiedReceipt ? <Check className="h-3.5 w-3.5 text-[#0D9488]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{latestReceipt.receiptCode}</span>
            </button>
            <button
              type="button"
              onClick={() => setLatestReceipt(null)}
              aria-label="Dismiss receipt"
              className="h-9 w-9 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 flex items-center justify-center"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Earn Free Credits Strip (Prioritizing Spontaneity & Hangouts Over Spending) */}
      <section className="rounded-3xl border border-slate-200 bg-[#F8F9FA] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-xl bg-white border border-slate-200 text-[#FF4D29] flex items-center justify-center shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">AI Concierge &amp; Meal Rings: 0 cr</p>
            <p className="text-[11px] text-slate-500">Chat, remix picks, vote live &amp; ring crew free</p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-xl bg-white border border-slate-200 text-slate-800 flex items-center justify-center shrink-0">
            <Coins className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Launch a hangout: 1–2 cr</p>
            <p className="text-[11px] text-slate-500">Private squad lock or open campus plans</p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-xl bg-white border border-slate-200 text-[#0D9488] flex items-center justify-center shrink-0">
            <Award className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Complete any hangout: +10 cr</p>
            <p className="text-[11px] text-slate-500">Show up in person and wrap the plan</p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-xl bg-white border border-slate-200 text-[#FF4D29] flex items-center justify-center shrink-0">
            <Gift className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Invite a classmate: +10 cr</p>
            <p className="text-[11px] text-slate-500">Plus +15 cr when they join with your link</p>
          </div>
        </div>
      </section>

      {/* Memberships, Pocket-Friendly Top-Ups & Invoices */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-slate-900">Student Memberships</h2>
            {onOpenRefundPolicy && (
              <button
                type="button"
                onClick={onOpenRefundPolicy}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline"
              >
                GST &amp; Refund Policy
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const isCurrent = currentUser.subscriptionTier === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                    isCurrent
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                >
                  <div className="space-y-3">
                    <div>
                      <p className="font-display text-lg font-bold">{plan.name}</p>
                      <p className="font-display text-2xl font-bold mt-1 tabular-nums">
                        {plan.monthlyPriceInr === 0 ? 'Free' : `₹${plan.monthlyPriceInr}/mo`}
                      </p>
                      <p className={`text-xs mt-1 ${isCurrent ? 'text-slate-300' : 'text-slate-500'}`}>
                        {plan.tagline}
                      </p>
                    </div>
                    <ul className="space-y-1.5 text-xs">
                      {plan.perks.map((perk) => (
                        <li key={perk} className="flex items-start gap-1.5">
                          <Check className="h-3.5 w-3.5 text-[#FF4D29] shrink-0 mt-0.5" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() =>
                      setCheckoutDraft({
                        kind: 'subscription',
                        tier: plan.id,
                        label: `${plan.name} Membership`,
                        subtotalInr: plan.monthlyPriceInr,
                        creditsLabel: `${plan.monthlyCredits} monthly credits`,
                      })
                    }
                    className={`w-full min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
                      isCurrent
                        ? 'bg-white/15 text-white cursor-default'
                        : 'bg-[#FF4D29] text-white hover:bg-[#E63E1C]'
                    }`}
                  >
                    {isCurrent ? 'Current plan' : `Switch to ${plan.name}`}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Billing Invoices History */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#0D9488]" />
                <span>Tax Invoices &amp; Billing History</span>
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">{orders.length} receipts</span>
            </div>
            {orders.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No paid orders yet. Any optional upgrade or credit pack generates an instant tax receipt here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {orders.map((ord) => (
                  <div key={ord.id} className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{ord.itemLabel}</p>
                      <p className="text-[11px] text-slate-500">
                        <span className="font-mono">{ord.receiptCode}</span> · {ord.paymentMethod.toUpperCase()} ·{' '}
                        {new Date(ord.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-slate-900 tabular-nums">{formatInr(ord.totalInr)}</p>
                      <p className="text-[10px] text-slate-500 tabular-nums">incl. ₹{ord.gstInr} GST</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900">Quick Credit Packs</h2>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            {CREDIT_PACKS.map((pack) => (
              <div
                key={pack.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F8F9FA] p-3"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {pack.label} · +{pack.credits} credits
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">₹{pack.priceInr} + 18% GST</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCheckoutDraft({
                      kind: 'credit_pack',
                      packId: pack.id,
                      label: pack.label,
                      subtotalInr: pack.priceInr,
                      creditsLabel: `+${pack.credits} credits added immediately`,
                    })
                  }
                  className="min-h-[36px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  Buy
                </button>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-700">Recent credit activity</p>
            {transactions.length === 0 ? (
              <p className="text-xs text-slate-400">No credit activity yet.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 pb-1.5 last:border-0"
                  >
                    <span className="text-slate-600 truncate">{tx.description}</span>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        tx.amount >= 0 ? 'text-[#0D9488]' : 'text-slate-900'
                      }`}
                    >
                      {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Partner With SOCIALISE (Only shows verified real offers if any exist, never fake deals) */}
      <section aria-labelledby="partners-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 id="partners-heading" className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
              <Handshake className="h-5 w-5 text-[#FF4D29]" />
              <span>Partner With SOCIALISE</span>
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Verified collaborations from student clubs, local venues, and sponsors will appear here as they go live.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPartnerInquiry(true)}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Partner With SOCIALISE</span>
          </button>
        </div>

        {loading ? (
          <div className="py-6 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#FF4D29]" />
          </div>
        ) : offers.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <p className="font-display text-base font-bold text-slate-900">
                Open for Campus Clubs, Events &amp; Local Venues
              </p>
              <p className="text-xs sm:text-sm text-slate-500">
                Know a spot near campus or running a student society event? Submit a collaboration pitch — we only list
                real, verified partners here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPartnerInquiry(true)}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-bold text-slate-900 shrink-0"
            >
              Submit a Proposal
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {offers.map((offer) => (
              <article
                key={offer.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#FF4D29]">
                      {offer.partnerName} · {offer.discountText}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {offer.creditCost} credits
                      {offer.tierRequired !== 'free' ? ` · ${offer.tierRequired.toUpperCase()}+` : ''}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900">{offer.title}</h3>
                  <p className="text-sm text-slate-600">{offer.description}</p>
                  <p className="text-xs text-slate-500">{offer.location}</p>
                </div>

                {offer.claimedCode ? (
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-3 py-2">
                      <Ticket className="h-3.5 w-3.5" />
                      <span>{offer.claimedCode}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPlanWithPartner(offer)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>Use in a plan</span>
                    </button>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      disabled={busyKey === `offer:${offer.id}`}
                      onClick={() => handleClaimOffer(offer)}
                      className="min-h-[40px] px-4 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-semibold transition-colors disabled:opacity-60"
                    >
                      {busyKey === `offer:${offer.id}`
                        ? 'Unlocking...'
                        : `Unlock voucher (${offer.creditCost} cr)`}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Checkout Confirmation Modal */}
      {checkoutDraft && draftBreakdown && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm SOCIALISE order checkout"
        >
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#FF4D29]" />
                <h3 className="font-display text-lg font-bold text-slate-900">Order Checkout</h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutDraft(null)}
                aria-label="Close checkout"
                className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200 p-4 space-y-1">
                <p className="text-xs font-semibold text-slate-500">Selected item</p>
                <p className="font-display text-base font-bold text-slate-900">{checkoutDraft.label}</p>
                <p className="text-xs text-[#0D9488] font-medium">{checkoutDraft.creditsLabel}</p>
              </div>

              {draftBreakdown.totalInr > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Payment method</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'upi', label: 'UPI (GPay / PhonePe)' },
                      { id: 'card', label: 'Debit / Credit Card' },
                      { id: 'netbanking', label: 'NetBanking' },
                      { id: 'campus_wallet', label: 'Campus Wallet' },
                    ].map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id as PaymentMethodType)}
                        className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold text-left transition-colors ${
                          paymentMethod === pm.id
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums font-medium">{formatInr(draftBreakdown.subtotalInr)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST (18%)</span>
                  <span className="tabular-nums font-medium">{formatInr(draftBreakdown.gstInr)}</span>
                </div>
                <div className="pt-2 border-t border-slate-100 flex justify-between text-sm font-bold text-slate-900">
                  <span>Total payable</span>
                  <span className="tabular-nums">{formatInr(draftBreakdown.totalInr)}</span>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-950 font-medium leading-relaxed">
                Simulated Student Preview Billing — no real payment gateway charge or bank debit occurs.
              </div>

              <div className="flex items-start gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
                <span>
                  Generates a preview <span className="font-mono">INV-SOC</span> invoice record in your workspace history.
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCheckoutDraft(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submittingCheckout}
                  onClick={handleConfirmCheckout}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submittingCheckout && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {draftBreakdown.totalInr === 0
                      ? 'Confirm Preview Switch'
                      : `Simulate Pay ${formatInr(draftBreakdown.totalInr)}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <PartnerInquiryModal
        isOpen={showPartnerInquiry}
        defaultName={currentUser.name}
        defaultEmail={currentUser.email}
        onClose={() => setShowPartnerInquiry(false)}
      />
    </div>
  );
}
