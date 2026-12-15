import React, { useEffect, useState } from 'react';
import { Camera, Check, Fingerprint, Loader2, LogOut, Shield, Trash2, X } from 'lucide-react';
import { ACTIVITY_CATEGORIES, INTERESTS } from '../shared/constants.ts';
import { apiFetch, readAndResizeImageFile } from '../lib/api.ts';
import {
  ActivitySummary,
  DemoAccount,
  GroupItem,
  PasskeySummary,
  University,
  UserProfile,
} from '../types.ts';
import {
  checkPasskeySupport,
  fetchPasskeyStatus,
  getFriendlyDeviceLabel,
  registerPasskeyForCurrentUser,
  removePasskeyHintByCredentialId,
} from '../utils/passkeyClient.ts';
import { isActivityUpcoming } from '../utils/scheduleExperience.ts';
import { Avatar } from './BrandMark.tsx';
import { PWAInstallHeaderButton } from './PWAInstallPrompt.tsx';

interface ProfileModalProps {
  user: UserProfile;
  universities: University[];
  activities: ActivitySummary[];
  groups: GroupItem[];
  demoAccounts: DemoAccount[];
  browserNotifPermission?: 'default' | 'granted' | 'denied' | 'unsupported';
  onEnableBrowserNotifications?: () => Promise<any>;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
  onSwitchDemo: (demoId: number) => Promise<void>;
  onLogout: () => Promise<void>;
  onOpenActivity: (activityId: number) => void;
  onOpenPerksAndBilling?: () => void;
  onOpenCreditsModal?: () => void;
}

export function ProfileModal({
  user,
  universities,
  activities,
  groups,
  demoAccounts,
  browserNotifPermission = 'default',
  onEnableBrowserNotifications,
  onClose,
  onUpdated,
  onSwitchDemo,
  onLogout,
  onOpenActivity,
  onOpenPerksAndBilling,
  onOpenCreditsModal,
}: ProfileModalProps) {
  const [tab, setTab] = useState<'overview' | 'edit' | 'privacy'>('overview');
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username);
  const [universityId, setUniversityId] = useState<number>(user.universityId || universities[0]?.id || 1);
  const [batch, setBatch] = useState(user.batch);
  const [bio, setBio] = useState(user.bio);
  const [interests, setInterests] = useState<string[]>(user.interests);
  const [preferredCategories, setPreferredCategories] = useState<string[]>(user.preferredCategories);
  const [budgetPreference, setBudgetPreference] = useState<number>(user.budgetPreference);
  const [privacyVisibility, setPrivacyVisibility] = useState<'campus' | 'friends' | 'open'>(
    user.privacyVisibility
  );
  const [hideExactLocation, setHideExactLocation] = useState(user.hideExactLocation);
  const [notifPrefs, setNotifPrefs] = useState(user.notificationPrefs);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user.avatarUrl);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<Array<{ id: number; name: string; username: string }>>([]);
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeySummary[]>([]);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ blockedUsers: Array<{ id: number; name: string; username: string }> }>('/api/blocks')
      .then((d) => setBlockedUsers(d.blockedUsers))
      .catch(() => {});
    checkPasskeySupport().then((res) => {
      setPasskeySupported(res.supported);
      if (res.supported) {
        fetchPasskeyStatus()
          .then((s) => setPasskeys(s.passkeys))
          .catch(() => {});
      }
    });
  }, []);

  const handleAddPasskey = async () => {
    setPasskeyBusy(true);
    setError(null);
    setMsg(null);
    try {
      const saved = await registerPasskeyForCurrentUser(user, getFriendlyDeviceLabel());
      setPasskeys((prev) => [saved, ...prev]);
      setMsg('Face ID / Fingerprint passkey saved for 1-tap login.');
    } catch (err: any) {
      setError(err?.message || 'Could not save passkey.');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleDeletePasskey = async (pk: PasskeySummary) => {
    setPasskeyBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/auth/passkey/${pk.id}`, { method: 'DELETE' });
      removePasskeyHintByCredentialId(pk.credentialId);
      setPasskeys((prev) => prev.filter((item) => item.id !== pk.id));
      setMsg('Passkey removed from this account.');
    } catch (err: any) {
      setError(err?.message || 'Could not remove passkey.');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleAvatarPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndResizeImageFile(file, 512, 0.85);
      setAvatarPreview(dataUrl);
      setAvatarDataUrl(dataUrl);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          username,
          universityId,
          batch,
          bio,
          interests,
          preferredCategories,
          budgetPreference,
          privacyVisibility,
          hideExactLocation,
          notificationPrefs: notifPrefs,
          ...(avatarDataUrl ? { avatarDataUrl } : {}),
        }),
      });
      onUpdated(res.user);
      setAvatarDataUrl(null);
      setMsg('Profile & preferences saved.');
    } catch (err: any) {
      setError(err.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (id: number) => {
    await apiFetch(`/api/users/${id}/block`, { method: 'DELETE' });
    setBlockedUsers((prev) => prev.filter((b) => b.id !== id));
  };

  const upcomingMine = activities.filter((a) => a.isParticipant && isActivityUpcoming(a));
  const pastMine = activities.filter((a) => a.isParticipant && a.status === 'completed');

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="User profile and settings"
    >
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={user.name} src={avatarPreview} size="sm" />
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-slate-900 truncate">
                {user.name}
                {user.isDemo ? ' · Demo profile' : ''}
              </p>
              <p className="text-xs text-slate-500 truncate">@{user.username}</p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close profile"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-slate-100 flex items-center gap-2">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'edit', label: 'Edit profile' },
            { id: 'privacy', label: 'Privacy & alerts' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'border-[#FF4D29] text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {error && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
          {msg && (
            <div className="rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-teal-800">
              {msg}
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <Avatar name={user.name} src={user.avatarUrl} size="lg" />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-xl font-bold text-slate-900">{user.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    @{user.username} · {user.universityName || 'Campus'} · {user.batch}
                  </p>
                  <p className="text-sm text-slate-700 mt-2">
                    {user.bio || 'No bio added yet.'}
                  </p>
                  <p className="text-xs text-slate-500 mt-2 tabular-nums">
                    Interests: {user.interests.length > 0 ? user.interests.join(', ') : 'None selected'} · Budget: ~₹
                    {user.budgetPreference}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Upcoming plans ({upcomingMine.length})
                  </p>
                  {upcomingMine.length === 0 ? (
                    <p className="text-xs text-slate-400">No upcoming plans.</p>
                  ) : (
                    upcomingMine.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenActivity(a.id);
                        }}
                        className="w-full text-left text-xs py-1.5 px-2 rounded-lg hover:bg-slate-50 flex justify-between gap-2"
                      >
                        <span className="font-medium text-slate-900 truncate">{a.title}</span>
                        <span className="text-slate-500 tabular-nums shrink-0">{a.date}</span>
                      </button>
                    ))
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Past activities ({pastMine.length}) · Groups ({groups.length})
                  </p>
                  {pastMine.map((a) => (
                    <p key={a.id} className="text-xs text-slate-600 truncate">
                      {a.title} · {a.date}
                    </p>
                  ))}
                  {groups.map((g) => (
                    <p key={g.id} className="text-xs text-slate-700 font-medium truncate">
                      Group: {g.name} ({g.members.length} members)
                    </p>
                  ))}
                </div>
              </div>

              {(onOpenPerksAndBilling || onOpenCreditsModal) && (
                <div className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900 capitalize">
                      {user.subscriptionTier} Plan · {user.creditsBalance} credits
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Earn &amp; spend credits, redeem vouchers, or manage Pro perks
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <PWAInstallHeaderButton />
                    {onOpenCreditsModal && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenCreditsModal();
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold shrink-0"
                      >
                        Credits &amp; Invite
                      </button>
                    )}
                    {onOpenPerksAndBilling && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPerksAndBilling();
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shrink-0"
                      >
                        Manage Plan
                      </button>
                    )}
                  </div>
                </div>
              )}

              {demoAccounts.length > 0 && (user.isDemo || user.isAdmin) && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-700">
                    Switch demo student account (multi-user preview)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {demoAccounts.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        disabled={d.id === user.id}
                        onClick={() => onSwitchDemo(d.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                          d.id === user.id
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        {d.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 flex items-center gap-1.5"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Log out</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'edit' && (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar name={name} src={avatarPreview} size="lg" />
                <div>
                  <label
                    htmlFor="profile-avatar-upload"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer hover:bg-slate-50 min-h-[40px]"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Change profile picture</span>
                  </label>
                  <input
                    id="profile-avatar-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarPick}
                    className="sr-only"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    Name
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="prof-user" className="block text-xs font-semibold text-slate-700 mb-1">
                    Username
                  </label>
                  <input
                    id="prof-user"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prof-uni" className="block text-xs font-semibold text-slate-700 mb-1">
                    University
                  </label>
                  <select
                    id="prof-uni"
                    value={universityId}
                    onChange={(e) => setUniversityId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {universities.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="prof-batch" className="block text-xs font-semibold text-slate-700 mb-1">
                    Batch / Year
                  </label>
                  <input
                    id="prof-batch"
                    type="text"
                    value={batch}
                    onChange={(e) => setBatch(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prof-bio" className="block text-xs font-semibold text-slate-700 mb-1">
                  Bio
                </label>
                <textarea
                  id="prof-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Interests</p>
                <div className="flex flex-wrap gap-1.5">
                  {INTERESTS.map((item) => {
                    const active = interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() =>
                          setInterests((prev) =>
                            prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1 ${
                          active
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        <span>{item}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Preferred categories</p>
                <div className="flex flex-wrap gap-1.5">
                  {ACTIVITY_CATEGORIES.map((cat) => {
                    const active = preferredCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setPreferredCategories((prev) =>
                            prev.includes(cat) ? prev.filter((x) => x !== cat) : [...prev, cat]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl border text-xs font-medium ${
                          active
                            ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Budget preference</span>
                  <span className="tabular-nums">₹{budgetPreference}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1500}
                  step={50}
                  value={budgetPreference}
                  onChange={(e) => setBudgetPreference(Number(e.target.value))}
                  className="w-full accent-[#FF4D29]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Save profile</span>
              </button>
            </form>
          )}

          {tab === 'privacy' && (
            <form onSubmit={handleSave} className="space-y-5">
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-slate-500" />
                  <span>Profile visibility</span>
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'campus', label: 'My campus' },
                    { id: 'open', label: 'All campuses' },
                    { id: 'friends', label: 'Friends only' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPrivacyVisibility(opt.id as any)}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                        privacyVisibility === opt.id
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 cursor-pointer">
                <span className="text-sm font-medium text-slate-800">
                  Keep exact dorm / personal address hidden
                </span>
                <input
                  type="checkbox"
                  checked={hideExactLocation}
                  onChange={(e) => setHideExactLocation(e.target.checked)}
                  className="h-4 w-4 accent-[#FF4D29]"
                />
              </label>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">Notification preferences</p>
                {onEnableBrowserNotifications && browserNotifPermission !== 'unsupported' && (
                  <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F8F9FA] border border-slate-200">
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        Mobile &amp; Desktop OS Alerts
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {browserNotifPermission === 'granted'
                          ? 'Active on this device'
                          : browserNotifPermission === 'denied'
                          ? 'Blocked in browser site settings'
                          : 'Tap to enable live alerts on this phone or laptop'}
                      </p>
                    </div>
                    {browserNotifPermission === 'default' && (
                      <button
                        type="button"
                        onClick={() => onEnableBrowserNotifications()}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#FF4D29] text-white text-xs font-bold shrink-0"
                      >
                        Enable
                      </button>
                    )}
                  </div>
                )}
                {[
                  { key: 'invites', label: 'Direct messages, group chats & invitations' },
                  { key: 'joinRequests', label: 'Join request updates' },
                  { key: 'activityUpdates', label: 'Plan edits, joins & cancellations' },
                  { key: 'polls', label: 'New polls & confirmed decisions' },
                  { key: 'memories', label: 'New group memory photos' },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 cursor-pointer text-sm text-slate-800"
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(notifPrefs[item.key as keyof typeof notifPrefs])}
                      onChange={(e) =>
                        setNotifPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#FF4D29]"
                    />
                  </label>
                ))}
              </div>

              {passkeySupported && (
                <div className="space-y-2.5 p-4 rounded-2xl border border-slate-200 bg-slate-50">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Fingerprint className="h-5 w-5 text-[#FF4D29] shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Face ID / Fingerprint Passkeys
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {passkeys.length > 0
                            ? `${passkeys.length} saved passkey${passkeys.length === 1 ? '' : 's'} for 1-tap sign in`
                            : 'Save biometrics to sign in without typing your password'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={passkeyBusy}
                      onClick={handleAddPasskey}
                      className="min-h-[36px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                    >
                      {passkeyBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Add passkey</span>
                    </button>
                  </div>

                  {passkeys.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {passkeys.map((pk) => (
                        <div
                          key={pk.id}
                          className="flex items-center justify-between rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{pk.deviceLabel}</p>
                            <p className="text-[10px] text-slate-400">
                              Saved {new Date(pk.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={passkeyBusy}
                            onClick={() => handleDeletePasskey(pk)}
                            aria-label={`Remove ${pk.deviceLabel}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {blockedUsers.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Blocked accounts</p>
                  {blockedUsers.map((bu) => (
                    <div
                      key={bu.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    >
                      <span>
                        {bu.name} (@{bu.username})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUnblock(bu.id)}
                        className="font-semibold text-slate-700 hover:text-slate-900"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-semibold"
              >
                Save privacy &amp; notification settings
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
