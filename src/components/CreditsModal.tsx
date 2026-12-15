import React, { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Copy,
  Crown,
  Gift,
  History,
  Info,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { UserProfile } from '../types.ts';
import { ACTION_CREDIT_COSTS, buildReferralLink, getActivityCreditCost } from '../utils/credits.ts';

interface CreditTransaction {
  id: number;
  amount: number;
  kind: string;
  description: string;
  createdAt: string;
}

interface CreditsModalProps {
  currentUser: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onOpenPerksAndBilling?: () => void;
  onOpenRefundPolicy?: () => void;
  onShowToast?: (msg: string) => void;
}

export function CreditsModal({
  currentUser,
  isOpen,
  onClose,
  onUserUpdated,
  onOpenPerksAndBilling,
  onOpenRefundPolicy,
  onShowToast,
}: CreditsModalProps) {
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'balance' | 'invite' | 'pricing' | 'history'>('balance');

  // Friend Invite State
  const [inviteContact, setInviteContact] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviting, setInviting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [referralLink, setReferralLink] = useState(() => buildReferralLink(currentUser.username));

  const loadCredits = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        creditsBalance: number;
        subscriptionTier: string;
        transactions: CreditTransaction[];
        referralCode?: string;
        referralLink?: string;
      }>('/api/credits');
      setTransactions(res.transactions || []);
      if (res.referralLink) setReferralLink(res.referralLink);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (isOpen) {
      loadCredits();
    }
  }, [isOpen, loadCredits]);

  if (!isOpen) return null;

  const linkToShare = referralLink || buildReferralLink(currentUser.username);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(linkToShare);
      setCopiedLink(true);
      onShowToast?.('Referral link copied! Share with your friends.');
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      onShowToast?.(`Share link: ${linkToShare}`);
    }
  };

  const handleInviteFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteContact.trim() && !inviteName.trim()) {
      onShowToast?.('Please enter your friend\'s name or email.');
      return;
    }
    setInviting(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        creditsEarned: number;
        creditsBalance: number;
        user: UserProfile;
      }>('/api/credits/invite-friend', {
        method: 'POST',
        body: JSON.stringify({ contact: inviteContact, name: inviteName }),
      });
      onUserUpdated(res.user);
      onShowToast?.(`Friend invited! You earned +${res.creditsEarned} credits.`);
      setInviteContact('');
      setInviteName('');
      await loadCredits();
    } catch {
      onShowToast?.('Could not send friend invitation.');
    } finally {
      setInviting(false);
    }
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `Hey! Join me on SOCIALISE for spontaneous hangouts, food runs & events near you. Sign up with my link for +10 bonus credits: ${linkToShare}`
  )}`;

  const maxVisual = currentUser.subscriptionTier === 'pro' ? 200 : currentUser.subscriptionTier === 'plus' ? 80 : 30;
  const fillPct = Math.min(100, Math.round(((currentUser.creditsBalance ?? 0) / maxVisual) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full overflow-hidden shadow-2xl animate-spring-pop">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-2xl bg-[#FF4D29] text-white flex items-center justify-center shadow-sm">
              <Zap className="h-5 w-5 fill-current" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                <span>Socialise Credits</span>
                <span className="text-xs font-semibold text-slate-500 capitalize">
                  · {currentUser.subscriptionTier} plan
                </span>
              </h2>
              <p className="text-xs text-slate-500">AI Concierge &amp; Meal Rings are free (0 cr); wallet covers launched plans</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close credits modal"
            className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center press-scale"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-slate-100 bg-slate-50/70 p-1.5 gap-1 text-xs font-semibold overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('balance')}
            className={`min-h-[36px] px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors press-scale whitespace-nowrap ${
              activeTab === 'balance' ? 'bg-white text-slate-900 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Zap className="h-3.5 w-3.5 text-[#FF4D29]" />
            <span>Balance</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('invite')}
            className={`min-h-[36px] px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors press-scale whitespace-nowrap ${
              activeTab === 'invite'
                ? 'bg-[#FF4D29] text-white shadow-sm font-bold'
                : 'text-amber-700 bg-amber-50 hover:bg-amber-100'
            }`}
          >
            <Gift className="h-3.5 w-3.5" />
            <span>Invite &amp; Earn (+10 cr)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className={`min-h-[36px] px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors press-scale whitespace-nowrap ${
              activeTab === 'pricing' ? 'bg-white text-slate-900 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Info className="h-3.5 w-3.5 text-slate-500" />
            <span>Rates</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`min-h-[36px] px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors press-scale whitespace-nowrap ${
              activeTab === 'history' ? 'bg-white text-slate-900 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5 text-slate-500" />
            <span>Ledger</span>
          </button>
        </div>

        {/* Content body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto no-scrollbar space-y-5">
          {activeTab === 'balance' && (
            <div className="space-y-5">
              {/* Main Balance Gauge */}
              <div className="rounded-3xl bg-slate-900 text-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Current Balance
                  </span>
                  <span className="text-xs text-amber-400 font-medium flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Real-time ledger</span>
                  </span>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="font-display text-4xl sm:text-5xl font-extrabold text-white tabular-nums">
                    {currentUser.creditsBalance ?? 0}
                  </span>
                  <span className="text-slate-400 text-sm font-semibold">credits available</span>
                </div>

                {/* Progress bar */}
                <div className="space-y-1.5">
                  <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#FF4D29] transition-all duration-500 rounded-full"
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                    <span>0 cr</span>
                    <span>Monthly allowance: {maxVisual} cr/mo</span>
                  </div>
                </div>

                {/* Rewards callout */}
                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Award className="h-3.5 w-3.5 text-teal-400" />
                    <span>Complete hangouts: <strong>+10 cr</strong></span>
                  </span>
                  <span>Share 6-photo story: <strong>+5 cr</strong></span>
                </div>
              </div>

              {/* Invite Friends Highlight Card */}
              <div className="rounded-2xl p-4 bg-amber-50 border border-amber-200 flex items-center justify-between gap-3 animate-fade-in">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                    <Gift className="h-4 w-4 text-[#FF4D29]" />
                    <span>Invite Friends, Earn Free Credits</span>
                  </div>
                  <p className="text-[11px] text-amber-900 leading-tight">
                    Earn <strong>+10 credits</strong> for every invite &amp; <strong>+15 credits</strong> when they join.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('invite')}
                  className="px-3.5 py-2 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold shadow-sm shrink-0 press-scale"
                >
                  Invite
                </button>
              </div>

              {/* Production Billing & Plan Upgrade Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPerksAndBilling?.();
                  }}
                  className="min-h-[46px] px-4 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm press-scale"
                >
                  <Coins className="h-4 w-4" />
                  <span>Top Up Credits</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPerksAndBilling?.();
                  }}
                  className="min-h-[46px] px-4 rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-2 press-scale"
                >
                  <Crown className="h-4 w-4 text-[#FF4D29]" />
                  <span>Upgrade Plan &amp; Perks</span>
                </button>
              </div>

              <div className="text-[11px] text-slate-500 text-center leading-relaxed space-y-1">
                <p>
                  Credits renew monthly with your plan (plus free hangout rewards) and unlock squad planners,
                  off-campus trips, and priority waves.
                </p>
                {onOpenRefundPolicy && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRefundPolicy();
                    }}
                    className="text-slate-600 hover:text-slate-900 font-semibold underline"
                  >
                    View Credits, GST &amp; Refund Policy
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'invite' && (
            <div className="space-y-5 animate-fade-in">
              <div className="rounded-3xl bg-slate-900 text-white p-5 space-y-2.5 shadow-lg">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#FF7A59]">Campus Referral Rewards</span>
                  <span className="font-semibold text-slate-300 flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    Instant Credits
                  </span>
                </div>
                <h3 className="font-display text-xl font-bold text-white">
                  Bring Friends, Earn Credits
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Earn credits to launch activities, run group decision engines, and coordinate local plans.
                  Your friends start with +10 bonus credits.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <label className="text-xs font-bold text-slate-800 block">
                  Your Personal Invite Link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={linkToShare}
                    className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-700 truncate select-all focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 press-scale"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedLink ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={whatsappShareUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 press-scale transition-colors shadow-sm"
                  >
                    <MessageCircle className="h-4 w-4 fill-current" />
                    <span>Share on WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 press-scale"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share Link</span>
                  </button>
                </div>
              </div>

              <form onSubmit={handleInviteFriend} className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-white">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Send className="h-3.5 w-3.5 text-[#FF4D29]" />
                    <span>Send In-App Invite (+10 cr)</span>
                  </h4>
                  <span className="text-[11px] font-bold text-amber-700">+10 credits each</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Friend's name (e.g. Kabir)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#FF4D29]"
                  />
                  <input
                    type="text"
                    value={inviteContact}
                    onChange={(e) => setInviteContact(e.target.value)}
                    placeholder="Email or phone"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#FF4D29]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={inviting || (!inviteName.trim() && !inviteContact.trim())}
                  className="w-full min-h-[42px] rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm press-scale disabled:opacity-50"
                >
                  {inviting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />}
                  <span>Send Invite &amp; Claim +10 Credits</span>
                </button>
              </form>

              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 space-y-2.5">
                <h4 className="text-xs font-bold text-slate-800">Ways to Earn Credits</h4>
                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-100">
                    <span className="flex items-center gap-2">
                      <Zap className="h-3.5 w-3.5 text-[#FF4D29]" />
                      <span>Invite friends to an upcoming plan</span>
                    </span>
                    <strong className="text-teal-700 font-bold tabular-nums">+5 cr / friend</strong>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-100">
                    <span className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-blue-600" />
                      <span>Classmate registers with your referral code</span>
                    </span>
                    <strong className="text-teal-700 font-bold tabular-nums">+15 cr</strong>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-100">
                    <span className="flex items-center gap-2">
                      <Award className="h-3.5 w-3.5 text-purple-600" />
                      <span>Complete a campus hangout &amp; rate it</span>
                    </span>
                    <strong className="text-teal-700 font-bold tabular-nums">+10 cr</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'pricing' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">Updated Credit Rates</h3>
                <p className="text-xs text-slate-500">
                  AI ideation, meal rings, and live squad voting stay free—credits only apply when you launch confirmed plans.
                </p>
              </div>

              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-3 bg-slate-50 flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Activity / Action</span>
                  <span>Cost (Free tier)</span>
                </div>

                <div className="p-3 flex items-center justify-between text-xs bg-emerald-50/40">
                  <div>
                    <p className="font-semibold text-slate-900">AI Squad Concierge (3-Card Ideation &amp; Remix)</p>
                    <p className="text-slate-500 text-[11px]">Tailored to friend traits, hobbies &amp; time of day</p>
                  </div>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {ACTION_CREDIT_COSTS.ai_concierge_chat} cr (Free)
                  </span>
                </div>

                <div className="p-3 flex items-center justify-between text-xs bg-emerald-50/40">
                  <div>
                    <p className="font-semibold text-slate-900">Ring Squad or Friends for Meals</p>
                    <p className="text-slate-500 text-[11px]">Instant ring alert &amp; DM / group ping</p>
                  </div>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {ACTION_CREDIT_COSTS.meal_call_ring} cr (Free)
                  </span>
                </div>

                <div className="p-3 flex items-center justify-between text-xs bg-emerald-50/40">
                  <div>
                    <p className="font-semibold text-slate-900">Live 3-Card Voting &amp; Dice Roll</p>
                    <p className="text-slate-500 text-[11px]">Let your crew vote or break ties inside AI Concierge</p>
                  </div>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {ACTION_CREDIT_COSTS.live_squad_vote} cr (Free)
                  </span>
                </div>

                <div className="p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">Neighborhood Private or Open Hangout</p>
                    <p className="text-slate-500 text-[11px]">Walks, local cafes, pickup sports, co-work sprints</p>
                  </div>
                  <span className="font-bold text-[#FF4D29] tabular-nums">{ACTION_CREDIT_COSTS.launch_on_campus} cr</span>
                </div>

                <div className="p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">Nearby District Trip</p>
                    <p className="text-slate-500 text-[11px]">Short carpool, diner run, or neighboring plaza</p>
                  </div>
                  <span className="font-bold text-[#FF4D29] tabular-nums">
                    {getActivityCreditCost({ isOffCampus: true, locationType: 'sonipat_murthal' })} cr
                  </span>
                </div>

                <div className="p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">City Half-Day Expedition</p>
                    <p className="text-slate-500 text-[11px]">Food districts, museums, outdoor trails</p>
                  </div>
                  <span className="font-bold text-[#FF4D29] tabular-nums">{ACTION_CREDIT_COSTS.launch_off_campus} cr</span>
                </div>

                <div className="p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">Dating Priority Wave</p>
                    <p className="text-slate-500 text-[11px]">Super-like notice with campus invite</p>
                  </div>
                  <span className="font-bold text-[#FF4D29] tabular-nums">{ACTION_CREDIT_COSTS.dating_priority_wave} cr</span>
                </div>

                <div className="p-3 flex items-center justify-between text-xs bg-teal-50/50">
                  <div>
                    <p className="font-semibold text-teal-900">Complete a Hangout Reward</p>
                    <p className="text-teal-700 text-[11px]">Earned automatically when plan finishes</p>
                  </div>
                  <span className="font-bold text-teal-700 tabular-nums">+{ACTION_CREDIT_COSTS.reward_complete_activity} cr</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900">Recent Credit Activity</h3>
                <span className="text-[11px] text-slate-500 tabular-nums">{transactions.length} entries</span>
              </div>

              {loading ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#FF4D29]" />
                </div>
              ) : transactions.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No credit transactions recorded yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {transactions.map((tx) => {
                    const isPositive = tx.amount > 0;
                    return (
                      <div
                        key={tx.id}
                        className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{tx.description}</p>
                          <p className="text-[10px] text-slate-500">
                            {new Date(tx.createdAt).toLocaleDateString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                        <span
                          className={`font-bold font-mono text-xs px-2 py-0.5 rounded-lg shrink-0 tabular-nums ${
                            isPositive
                              ? 'bg-teal-50 text-teal-700 border border-teal-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {isPositive ? `+${tx.amount}` : tx.amount} cr
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[42px] rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors press-scale"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
