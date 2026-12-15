import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  Check,
  Copy,
  CreditCard,
  Loader2,
  LogOut,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { ACTIVITY_CATEGORIES, INTERESTS } from '../shared/constants.ts';
import type {
  DemoAccount,
  PartnerOfferItem,
  SocialIntelligenceProfile,
  SocialWrappedSummary,
  UserProfile,
} from '../types.ts';
import { Avatar } from './BrandMark.tsx';
import { PerksAndBillingView } from './PerksAndBillingView.tsx';

interface SocialProfileViewProps {
  user: UserProfile;
  demoAccounts: DemoAccount[];
  onUserUpdated: (user: UserProfile) => void;
  onSwitchDemo: (demoId: number) => Promise<void>;
  onLogout: () => Promise<void>;
  onOpenCreditsModal: () => void;
  onOpenNotifications: () => void;
  onPlanWithPartner: (offer: PartnerOfferItem) => void;
  onOpenRefundPolicy: () => void;
  onOpenAdminOps?: () => void;
  onShowToast?: (msg: string) => void;
}

type ProfileSection = 'you' | 'account';

const ENVIRONMENTS = ['outdoors', 'indoors', 'quiet', 'energetic'];
const FOOD_PREFS = ['cafes', 'street_food', 'mess_comfort', 'sit_down_dinner', 'late_night_dhaba'];
const PREFERRED_TIMES = ['morning', 'afternoon', 'evening', 'night'];

export function SocialProfileView({
  user,
  demoAccounts,
  onUserUpdated,
  onSwitchDemo,
  onLogout,
  onOpenCreditsModal,
  onOpenNotifications,
  onPlanWithPartner,
  onOpenRefundPolicy,
  onOpenAdminOps,
  onShowToast,
}: SocialProfileViewProps) {
  const [section, setSection] = useState<ProfileSection>('you');
  const [socialProfile, setSocialProfile] = useState<SocialIntelligenceProfile | null>(null);
  const [wrapped, setWrapped] = useState<SocialWrappedSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [copiedWrapped, setCopiedWrapped] = useState(false);
  const [showPrefsEditor, setShowPrefsEditor] = useState(false);

  const loadProfileAndMomentum = useCallback(async () => {
    setLoading(true);
    try {
      const [spRes, wrapRes] = await Promise.all([
        apiFetch<{ profile: SocialIntelligenceProfile }>('/api/social-profile'),
        apiFetch<{ wrapped: SocialWrappedSummary }>('/api/momentum/wrapped'),
      ]);
      setSocialProfile(spRes.profile);
      setWrapped(wrapRes.wrapped);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfileAndMomentum();
  }, [loadProfileAndMomentum, user.id]);

  const handleSaveSocialProfile = async () => {
    if (!socialProfile) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ profile: SocialIntelligenceProfile }>('/api/social-profile', {
        method: 'PUT',
        body: JSON.stringify(socialProfile),
      });
      setSocialProfile(res.profile);
      onUserUpdated({
        ...user,
        interests: res.profile.interests,
        budgetPreference: res.profile.preferredSpendingMax,
      });
      onShowToast?.('Saved your adaptive social profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetLearned = async () => {
    setResetting(true);
    try {
      const res = await apiFetch<{ profile: SocialIntelligenceProfile }>(
        '/api/social-profile/learned',
        { method: 'DELETE' }
      );
      setSocialProfile(res.profile);
      onShowToast?.('Learned weights, tried history, and rejections cleared.');
    } finally {
      setResetting(false);
    }
  };

  const handleCopyWrapped = () => {
    if (!wrapped) return;
    const summary = `My SOCIALISE ${wrapped.periodLabel}: ${wrapped.activitiesTriedCount} activities tried, ${wrapped.newPeopleMetCount} people connected, ${wrapped.gamesPlayedCount} games played${
      wrapped.topSquadName ? `, Top squad: ${wrapped.topSquadName}` : ''
    }.`;
    navigator.clipboard?.writeText(summary).catch(() => {});
    setCopiedWrapped(true);
    setTimeout(() => setCopiedWrapped(false), 2000);
  };

  const toggleInArray = (arr: string[], item: string): string[] =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-8">
      {/* Midnight Navy Hero Header Card */}
      <section className="rounded-[2.5rem] bg-[#0B132B] bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#080D1F] text-white p-7 sm:p-10 shadow-2xl border border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-5 min-w-0">
          <div className="ring-2 ring-white/20 rounded-full p-0.5 shrink-0">
            <Avatar name={user.name} src={user.avatarUrl} size="lg" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-bold text-[#FF7A59] tracking-wide">
              @{user.username} · {user.batch}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight truncate">
              {user.name}
            </h1>
            <p className="text-sm text-slate-300 truncate">
              {user.universityName || 'Urban Social Radar'} · Active Member
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCreditsModal}
            className="min-h-[48px] px-5 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold inline-flex items-center gap-2 tabular-nums shadow-lg shadow-[#FF4D29]/25 transition-colors press-scale"
          >
            <Zap className="h-4 w-4" />
            <span>{user.creditsBalance ?? 0} credits</span>
          </button>
          <button
            type="button"
            onClick={onOpenNotifications}
            className="min-h-[48px] px-5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-bold text-white inline-flex items-center gap-2 transition-colors press-scale"
          >
            <Bell className="h-4 w-4" />
            <span>Alerts</span>
          </button>
          {user.isAdmin && onOpenAdminOps && (
            <button
              type="button"
              onClick={onOpenAdminOps}
              className="min-h-[48px] px-5 rounded-2xl bg-white text-slate-900 hover:bg-slate-100 text-sm font-bold transition-colors press-scale"
            >
              Admin Ops
            </button>
          )}
        </div>
      </section>

      {/* Clean 2-Tab Profile Navigation */}
      <div className="border-b border-slate-200/80">
        <div
          role="tablist"
          aria-label="Profile sections"
          className="flex items-center gap-7 overflow-x-auto no-scrollbar max-w-full"
        >
          {[
            { id: 'you', label: 'You & Preferences' },
            { id: 'account', label: 'Account & Credits' },
          ].map((t) => {
            const active = section === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(t.id as ProfileSection)}
                className={`min-h-[44px] py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 -mb-[1px] transition-colors ${
                  active
                    ? 'text-slate-900 border-[#FF4D29]'
                    : 'text-slate-500 border-transparent hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: MOMENTUM, BADGES & SOCIAL PREFERENCES */}
      {section === 'you' && (
        <div className="space-y-7">
          {loading || !socialProfile ? (
            <div className="rounded-[2.5rem] bg-white border border-slate-200 p-10 text-center text-sm text-slate-500 shadow-sm">
              Loading your Social Intelligence profile...
            </div>
          ) : (
            <>
              <section className="bg-white border border-slate-200/90 rounded-[2.5rem] p-7 sm:p-9 space-y-6 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2.5">
                      <SlidersHorizontal className="h-5 w-5 text-[#FF4D29]" />
                      <span>Your Social Style</span>
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Budget up to ₹{socialProfile.preferredSpendingMax} · {socialProfile.preferredGroupSizeMin}–
                      {socialProfile.preferredGroupSizeMax} people · {socialProfile.socialEnergy} ·{' '}
                      {socialProfile.interests.slice(0, 3).join(', ') || 'No interests yet'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowPrefsEditor((v) => !v)}
                      className="min-h-[44px] px-5 rounded-2xl border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-sm font-semibold text-slate-800 press-scale"
                    >
                      {showPrefsEditor ? 'Hide editor' : 'Edit preferences'}
                    </button>
                    {showPrefsEditor && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveSocialProfile}
                        className="min-h-[44px] px-5 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold inline-flex items-center gap-2 press-scale"
                      >
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                        <span>Save preferences</span>
                      </button>
                    )}
                  </div>
                </div>

                {showPrefsEditor && (
                  <div className="space-y-6 pt-3 border-t border-slate-100">
                {/* Spending & Group Size */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="rounded-2xl bg-[#F8F9FA] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>Comfortable budget range</span>
                      <span className="tabular-nums text-slate-900">
                        ₹{socialProfile.preferredSpendingMin} – ₹{socialProfile.preferredSpendingMax}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1500}
                      step={50}
                      value={socialProfile.preferredSpendingMax}
                      onChange={(e) =>
                        setSocialProfile({
                          ...socialProfile,
                          preferredSpendingMax: Number(e.target.value),
                        })
                      }
                      aria-label="Maximum preferred spending"
                      className="w-full accent-[#FF4D29]"
                    />
                  </div>

                  <div className="rounded-2xl bg-[#F8F9FA] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>Preferred group size</span>
                      <span className="tabular-nums text-slate-900">
                        {socialProfile.preferredGroupSizeMin}–{socialProfile.preferredGroupSizeMax} people
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={14}
                      step={1}
                      value={socialProfile.preferredGroupSizeMax}
                      onChange={(e) =>
                        setSocialProfile({
                          ...socialProfile,
                          preferredGroupSizeMax: Number(e.target.value),
                        })
                      }
                      aria-label="Maximum preferred group size"
                      className="w-full accent-[#FF4D29]"
                    />
                  </div>
                </div>

                {/* Energy, Play Style, Pace, Openness */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Social energy</p>
                    <div className="flex flex-wrap gap-2">
                      {(['introverted', 'balanced', 'extroverted'] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setSocialProfile({ ...socialProfile, socialEnergy: v })}
                          className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize ${
                            socialProfile.socialEnergy === v
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Activity style</p>
                    <div className="flex flex-wrap gap-2">
                      {(['relaxed', 'balanced', 'competitive'] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() =>
                            setSocialProfile({ ...socialProfile, competitiveVsRelaxed: v })
                          }
                          className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize ${
                            socialProfile.competitiveVsRelaxed === v
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Planning rhythm</p>
                    <div className="flex flex-wrap gap-2">
                      {(['spontaneous', 'balanced', 'planned'] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() =>
                            setSocialProfile({ ...socialProfile, spontaneousVsPlanned: v })
                          }
                          className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize ${
                            socialProfile.spontaneousVsPlanned === v
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Meeting new people</p>
                    <div className="flex flex-wrap gap-2">
                      {(['low', 'medium', 'high'] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() =>
                            setSocialProfile({ ...socialProfile, opennessToNewPeople: v })
                          }
                          className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize ${
                            socialProfile.opennessToNewPeople === v
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Interests, Favourite Activities, Environments, Food, Times */}
                <div className="space-y-4 pt-2 border-t border-slate-100">
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Interests</p>
                    <div className="flex flex-wrap gap-2">
                      {INTERESTS.map((item) => {
                        const active = socialProfile.interests.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() =>
                              setSocialProfile({
                                ...socialProfile,
                                interests: toggleInArray(socialProfile.interests, item),
                              })
                            }
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold ${
                              active
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Favourite activities</p>
                    <div className="flex flex-wrap gap-2">
                      {ACTIVITY_CATEGORIES.map((cat) => {
                        const active = socialProfile.favouriteActivities.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() =>
                              setSocialProfile({
                                ...socialProfile,
                                favouriteActivities: toggleInArray(
                                  socialProfile.favouriteActivities,
                                  cat
                                ),
                              })
                            }
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold ${
                              active
                                ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">Environments</p>
                      <div className="flex flex-wrap gap-2">
                        {ENVIRONMENTS.map((env) => (
                          <button
                            key={env}
                            type="button"
                            onClick={() =>
                              setSocialProfile({
                                ...socialProfile,
                                preferredEnvironments: toggleInArray(
                                  socialProfile.preferredEnvironments,
                                  env
                                ),
                              })
                            }
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize ${
                              socialProfile.preferredEnvironments.includes(env)
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {env}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">Food vibes</p>
                      <div className="flex flex-wrap gap-2">
                        {FOOD_PREFS.map((fp) => (
                          <button
                            key={fp}
                            type="button"
                            onClick={() =>
                              setSocialProfile({
                                ...socialProfile,
                                foodPreferences: toggleInArray(socialProfile.foodPreferences, fp),
                              })
                            }
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize ${
                              socialProfile.foodPreferences.includes(fp)
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {fp.replace(/_/g, ' ')}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">Preferred times</p>
                      <div className="flex flex-wrap gap-2">
                        {PREFERRED_TIMES.map((tm) => (
                          <button
                            key={tm}
                            type="button"
                            onClick={() =>
                              setSocialProfile({
                                ...socialProfile,
                                preferredTimes: toggleInArray(socialProfile.preferredTimes, tm),
                              })
                            }
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize ${
                              socialProfile.preferredTimes.includes(tm)
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {tm}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                  </div>
                )}
              </section>

              {/* Learned Behaviour Transparency & Reset */}
              <section className="bg-white border border-slate-200/90 rounded-[2.5rem] p-7 sm:p-9 space-y-5 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="font-display text-xl font-bold text-slate-900">
                      What SOCIALISE has learned from your feedback
                    </h3>
                    <p className="text-sm text-slate-500">
                      Transparent signals derived from plans you loved, tried, or skipped.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={handleResetLearned}
                    className="min-h-[44px] px-4 rounded-2xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-800 inline-flex items-center gap-2 shrink-0 press-scale"
                  >
                    {resetting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    <span>Reset learned preferences</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-3xl bg-[#F8F9FA] p-5 space-y-1.5 border border-slate-200/60">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Activities tried</p>
                    <p className="text-sm font-medium text-slate-800 leading-relaxed">
                      {socialProfile.triedActivities.length > 0
                        ? socialProfile.triedActivities.slice(0, 5).join(', ')
                        : 'None logged yet'}
                    </p>
                  </div>
                  <div className="rounded-3xl bg-[#F8F9FA] p-5 space-y-1.5 border border-slate-200/60">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Repeatedly skipped</p>
                    <p className="text-sm font-medium text-slate-800 leading-relaxed">
                      {socialProfile.rejectedActivities.length > 0
                        ? socialProfile.rejectedActivities.slice(0, 5).join(', ')
                        : 'None skipped yet'}
                    </p>
                  </div>
                  <div className="rounded-3xl bg-[#F8F9FA] p-5 space-y-1.5 border border-slate-200/60">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Learned category signals</p>
                    <p className="text-sm font-medium text-slate-800 tabular-nums leading-relaxed">
                      {Object.keys(socialProfile.learnedWeights || {}).length > 0
                        ? Object.entries(socialProfile.learnedWeights)
                            .slice(0, 5)
                            .map(([k, v]) => `${k}: ${v > 0 ? `+${v}` : v}`)
                            .join(' · ')
                        : 'Neutral baseline'}
                    </p>
                  </div>
                </div>
              </section>
              {/* Social Momentum & Badges Unified Under You */}
              {wrapped && (
                <>
                  <section className="rounded-[2.5rem] bg-[#0B132B] bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#080D1F] text-white p-7 sm:p-10 space-y-6 shadow-xl border border-slate-800/80">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#FF4D29]">{wrapped.periodLabel}</p>
                        <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                          Your Social Wrapped
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyWrapped}
                        className="min-h-[46px] px-5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-bold inline-flex items-center gap-2 self-start sm:self-auto transition-colors press-scale"
                      >
                        {copiedWrapped ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4 text-[#FF4D29]" />}
                        <span>{copiedWrapped ? 'Copied summary' : 'Copy share summary'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                      {[
                        { label: 'Activities tried', value: wrapped.activitiesTriedCount },
                        { label: 'People connected', value: wrapped.newPeopleMetCount },
                        { label: 'Games played', value: wrapped.gamesPlayedCount },
                        { label: 'Challenges done', value: wrapped.challengesCompletedCount },
                        { label: 'Memories', value: wrapped.memoriesCreatedCount },
                      ].map((stat) => (
                        <div key={stat.label} className="rounded-3xl bg-white/10 border border-white/10 p-5">
                          <p className="font-display text-3xl font-bold text-white tabular-nums">
                            {stat.value}
                          </p>
                          <p className="text-xs text-slate-300 mt-1">{stat.label}</p>
                        </div>
                      ))}
                    </div>

                    {wrapped.topSquadName && (
                      <p className="text-sm text-slate-300">
                        Top squad this term: <strong className="text-white">{wrapped.topSquadName}</strong>
                      </p>
                    )}
                  </section>

                  <section className="bg-white border border-slate-200/90 rounded-[2.5rem] p-7 sm:p-9 space-y-5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2.5">
                        <Trophy className="h-5 w-5 text-[#FF4D29]" />
                        <span>Social Badges</span>
                      </h3>
                      <span className="text-sm font-semibold text-slate-600 tabular-nums">
                        {wrapped.badges.filter((b) => b.unlocked).length}/{wrapped.badges.length} unlocked
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {wrapped.badges.map((b) => {
                        const pct = Math.min(
                          100,
                          Math.round((b.progressCurrent / Math.max(1, b.progressTarget)) * 100)
                        );
                        return (
                          <div
                            key={b.key}
                            className={`rounded-3xl border p-5 space-y-2.5 ${
                              b.unlocked
                                ? 'border-teal-200 bg-teal-50/40'
                                : 'border-slate-200 bg-[#F8F9FA]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-base font-bold text-slate-900">{b.title}</p>
                              <span className="text-xs font-bold tabular-nums text-[#FF4D29]">
                                {b.unlocked ? 'Unlocked' : `${b.progressCurrent}/${b.progressTarget}`}
                              </span>
                            </div>
                            <p className="text-sm text-slate-600 leading-relaxed">{b.description}</p>
                            <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  b.unlocked ? 'bg-teal-600' : 'bg-[#FF4D29]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: PRIVACY, QUIET HOURS, CREDITS, PERKS & ACCOUNT */}
      {section === 'account' && socialProfile && (
        <div className="space-y-7">
          <section className="bg-white border border-slate-200/90 rounded-[2.5rem] p-7 sm:p-9 space-y-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2.5">
                  <Shield className="h-5 w-5 text-[#FF4D29]" />
                  <span>Privacy &amp; Nudge Controls</span>
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Control what peers can see and when SOCIALISE sends subtle nudges.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSocialProfile}
                className="min-h-[44px] px-5 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-sm font-bold press-scale"
              >
                Save privacy
              </button>
            </div>

            <div className="space-y-3.5">
              <label className="flex items-start gap-3.5 rounded-3xl bg-[#F8F9FA] p-4 sm:p-5 cursor-pointer border border-slate-200/60">
                <input
                  type="checkbox"
                  checked={socialProfile.allowMoodSharing}
                  onChange={(e) =>
                    setSocialProfile({ ...socialProfile, allowMoodSharing: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 accent-[#FF4D29]"
                />
                <span>
                  <span className="block text-sm font-bold text-slate-900">
                    Share my daily mood vibe with peers
                  </span>
                  <span className="block text-xs sm:text-sm text-slate-500 mt-0.5">
                    When off, your daily vibe stays private to your Home recommendations only.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-3.5 rounded-3xl bg-[#F8F9FA] p-4 sm:p-5 cursor-pointer border border-slate-200/60">
                <input
                  type="checkbox"
                  checked={socialProfile.allowPreferenceMatching}
                  onChange={(e) =>
                    setSocialProfile({
                      ...socialProfile,
                      allowPreferenceMatching: e.target.checked,
                    })
                  }
                  className="mt-1 h-4 w-4 accent-[#FF4D29]"
                />
                <span>
                  <span className="block text-sm font-bold text-slate-900">
                    Allow interest-overlap matching in Explore
                  </span>
                  <span className="block text-xs sm:text-sm text-slate-500 mt-0.5">
                    Lets compatible people see shared hobbies when discovering activity peers.
                  </span>
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">Nudge frequency</p>
                <div className="flex gap-2">
                  {(['off', 'light', 'balanced'] as const).map((fq) => (
                    <button
                      key={fq}
                      type="button"
                      onClick={() => setSocialProfile({ ...socialProfile, nudgeFrequency: fq })}
                      className={`min-h-[44px] px-3.5 rounded-2xl border text-xs font-bold capitalize ${
                        socialProfile.nudgeFrequency === fq
                          ? 'bg-[#0B132B] border-[#0B132B] text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {fq}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Quiet hours start (24h)
                </label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={socialProfile.quietHoursStart}
                  onChange={(e) =>
                    setSocialProfile({
                      ...socialProfile,
                      quietHoursStart: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 px-3.5 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Quiet hours end (24h)
                </label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={socialProfile.quietHoursEnd}
                  onChange={(e) =>
                    setSocialProfile({
                      ...socialProfile,
                      quietHoursEnd: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 px-3.5 text-sm tabular-nums"
                />
              </div>
            </div>
          </section>

          {/* Demo Account Switcher & Sign Out */}
          <section className="bg-white border border-slate-200/90 rounded-[2.5rem] p-7 sm:p-9 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">Switch account</h3>
                <p className="text-sm text-slate-500 mt-0.5">
                  Test friend-to-friend invites, approvals, and compatibility cleanly.
                </p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[44px] px-4 rounded-2xl border border-slate-200 hover:border-red-300 text-xs font-bold text-red-700 inline-flex items-center gap-2 press-scale"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {demoAccounts.map((acc) => {
                const isMe = acc.id === user.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={isMe}
                    onClick={() => onSwitchDemo(acc.id)}
                    className={`min-h-[44px] px-4 rounded-2xl border text-xs font-bold transition-colors ${
                      isMe
                        ? 'bg-[#0B132B] border-[#0B132B] text-white'
                        : 'bg-[#F8F9FA] border-slate-200 text-slate-800 hover:border-slate-400'
                    }`}
                  >
                    {acc.name} ({acc.batch})
                  </button>
                );
              })}
            </div>
          </section>

          {/* Friend Referral & Squad Credits Loop */}
          <section className="rounded-[2.5rem] bg-[#0B132B] text-white p-7 sm:p-10 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-bold text-[#FF7A59] uppercase tracking-wider">
                Bring Your Crew · Business Growth Loop
              </p>
              <h3 className="font-display text-2xl font-black text-white">
                Invite friends &amp; unlock venue credits together
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Share your invite link so friends can join your city squad. Every accepted friend who joins a hangout or redeems a partner perk earns +10 credits for your circle.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const refUrl = `${window.location.origin}/?ref=${encodeURIComponent(user.username)}`;
                navigator.clipboard?.writeText(`Join me on SOCIALISE (${refUrl})`).catch(() => {});
                onShowToast?.('Referral invite link copied! Share it with your crew.');
              }}
              className="min-h-[50px] px-6 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-black inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-lg shadow-[#FF4D29]/25"
            >
              <Copy className="h-4 w-4" />
              <span>Copy Invite Link</span>
            </button>
          </section>

          <PerksAndBillingView
            currentUser={user}
            onUserUpdated={onUserUpdated}
            onPlanWithPartner={onPlanWithPartner}
            onOpenRefundPolicy={onOpenRefundPolicy}
          />
        </div>
      )}
    </div>
  );
}
