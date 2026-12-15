import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  Bell,
  BellRing,
  CalendarCheck,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Send,
  UserPlus,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  ActivityDetail,
  AvailabilitySummary,
  ConnectionCandidate,
  StudentSummary,
  UserProfile,
} from '../types.ts';
import { filterToAcceptedFriends, getAcceptedFriendIdSet } from '../utils/friendsGuard.ts';
import { getPlanDirectionsAndGuide } from '../utils/planDirections.ts';
import { Avatar, SafeImage } from './BrandMark.tsx';
import { PlanGuideBlock } from './PlanGuideBlock.tsx';
import { type DraftMemoryPhoto, SixPhotoCameraGrid } from './SixPhotoCameraGrid.tsx';

interface ActivityDetailModalProps {
  activityId: number;
  currentUser: UserProfile;
  students: StudentSummary[];
  connections?: ConnectionCandidate[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onNavigateToMemories: (memoryId?: number) => void;
  onOpenMeetingPoint?: () => void;
}

export function ActivityDetailModal({
  activityId,
  currentUser,
  students,
  connections = [],
  onClose,
  onRefresh,
  onNavigateToMemories,
  onOpenMeetingPoint,
}: ActivityDetailModalProps) {
  const [detail, setDetail] = useState<ActivityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Request message
  const [joinMsg, setJoinMsg] = useState('');

  // Invite drawer
  const [showInvite, setShowInvite] = useState(false);
  const [selectedInvitees, setSelectedInvitees] = useState<number[]>([]);

  // Poll creation
  const [showPollForm, setShowPollForm] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '', '']);

  // Edit mode
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editBudget, setEditBudget] = useState(0);

  // Complete activity & memory modal section
  const [showComplete, setShowComplete] = useState(false);
  const [memoryCaption, setMemoryCaption] = useState('');
  const [draftPhotos, setDraftPhotos] = useState<DraftMemoryPhoto[]>([]);

  // Reminder state
  const [reminderMinutes, setReminderMinutes] = useState<number | null>(null);
  const [settingReminder, setSettingReminder] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyInviteLink = async () => {
    const shareUrl = `${window.location.origin}/?plan=${activityId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setActionMsg('Plan link copied — drop it in any group chat!');
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setActionMsg(`Share link: ${shareUrl}`);
    }
  };

  const handleSetReminder = async (minutes: number = 15) => {
    setSettingReminder(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        `/api/activities/${activityId}/reminder`,
        {
          method: 'POST',
          body: JSON.stringify({ minutesBefore: minutes }),
        }
      );
      setReminderMinutes(minutes);
      setActionMsg(res.message);
    } catch (err: any) {
      setError(err.message || 'Could not set reminder.');
    } finally {
      setSettingReminder(false);
    }
  };

  const loadDetail = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ activity: ActivityDetail }>(`/api/activities/${activityId}`);
      setDetail(data.activity);
      setEditTitle(data.activity.title);
      setEditLocation(data.activity.location);
      setEditTime(data.activity.time);
      setEditBudget(data.activity.budgetPerPerson);
    } catch (err: any) {
      setError(err.message || 'Could not load activity details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [activityId]);

  const handleJoin = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ status: string }>(`/api/activities/${activityId}/join`, {
        method: 'POST',
        body: JSON.stringify({ message: joinMsg }),
      });
      setActionMsg(
        res.status === 'joined'
          ? 'You joined the plan!'
          : 'Join request sent to the organiser.'
      );
      await loadDetail();
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/activities/${activityId}/leave`, { method: 'POST' });
      await loadDetail();
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleInviteRespond = async (inviteId: number, action: 'accept' | 'decline') => {
    setBusy(true);
    try {
      await apiFetch(`/api/invitations/${inviteId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await loadDetail();
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRequestRespond = async (reqId: number, action: 'accept' | 'reject') => {
    setBusy(true);
    try {
      await apiFetch(`/api/join-requests/${reqId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await loadDetail();
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendInvites = async () => {
    if (selectedInvitees.length === 0) return;
    setBusy(true);
    try {
      if (detail?.status === 'ongoing') {
        await apiFetch(`/api/activities/${activityId}/add-friends`, {
          method: 'POST',
          body: JSON.stringify({ friendIds: selectedInvitees }),
        });
        setActionMsg('Added friends directly to this live activity!');
      } else {
        const res = await apiFetch<{ ok: boolean; creditsEarned?: number; creditsBalance?: number }>(
          `/api/activities/${activityId}/invite`,
          {
            method: 'POST',
            body: JSON.stringify({ inviteeIds: selectedInvitees }),
          }
        );
        const earned = res?.creditsEarned ?? selectedInvitees.length * 5;
        setActionMsg(`Invitations sent! Earned +${earned} credits ⚡`);
      }
      setSelectedInvitees([]);
      setShowInvite(false);
      await loadDetail();
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleEndOngoing = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; memoryId: number }>(
        `/api/activities/${activityId}/end`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      await onRefresh();
      onClose();
      onNavigateToMemories(res.memoryId);
    } catch (err: any) {
      setError(err.message || 'Could not end activity.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/activities/${activityId}/polls`, {
        method: 'POST',
        body: JSON.stringify({
          question: pollQuestion,
          options: pollOptions.filter((o) => o.trim()),
        }),
      });
      setPollQuestion('');
      setPollOptions(['', '', '']);
      setShowPollForm(false);
      await loadDetail();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVote = async (pollId: number, optionId: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      await loadDetail();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPoll = async (pollId: number, optionId: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/polls/${pollId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      setActionMsg('Decision confirmed for the group!');
      await loadDetail();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAvailability = async (
    nextStatus: 'available' | 'maybe' | 'unavailable',
    nextDates: string[]
  ) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ availabilitySummary: AvailabilitySummary }>(
        `/api/activities/${activityId}/availability`,
        {
          method: 'POST',
          body: JSON.stringify({
            status: nextStatus,
            selectedDates: nextStatus === 'unavailable' ? [] : nextDates,
          }),
        }
      );
      setDetail((prev) =>
        prev ? { ...prev, availabilitySummary: res.availabilitySummary } : prev
      );
      setActionMsg('Availability updated.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not save availability.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch(`/api/activities/${activityId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editTitle,
          location: editLocation,
          time: editTime,
          budgetPerPerson: editBudget,
        }),
      });
      setEditing(false);
      setActionMsg('Plan updated and participants notified.');
      await loadDetail();
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCancelActivity = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/activities/${activityId}/cancel`, { method: 'POST' });
      await loadDetail();
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateAttendance = async (
    attendanceStatus: 'going' | 'checked_in' | 'cant_make_it'
  ) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/activities/${activityId}/attendance`, {
        method: 'POST',
        body: JSON.stringify({ attendanceStatus }),
      });
      const label =
        attendanceStatus === 'checked_in'
          ? 'Checked in! Your squad knows you are there.'
          : attendanceStatus === 'cant_make_it'
          ? 'Marked as unable to make it.'
          : 'Marked as going.';
      setActionMsg(label);
      await loadDetail();
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not update attendance.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/activities/${activityId}/complete`, {
        method: 'POST',
        body: JSON.stringify({
          caption: memoryCaption,
          requirePhotos: false,
          photos: draftPhotos.map((p) => ({
            photoDataUrl: p.photoDataUrl,
            caption: p.caption,
          })),
        }),
      });
      await onRefresh();
      onNavigateToMemories();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReportActivity = async () => {
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'activity',
          targetId: activityId,
          reason: 'Flagged for safety review by student.',
        }),
      });
      setActionMsg('Thank you—this activity has been reported for review.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleBlockOrganiser = async () => {
    if (!detail) return;
    try {
      await apiFetch(`/api/users/${detail.organiserId}/block`, { method: 'POST' });
      await onRefresh();
      onClose();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const participantIds = new Set(detail?.participants.map((p) => p.userId) ?? []);
  const invitableStudents = filterToAcceptedFriends(
    students,
    getAcceptedFriendIdSet(connections)
  ).filter((s) => !participantIds.has(s.id));

  const guide = detail
    ? getPlanDirectionsAndGuide({
        title: detail.title,
        location: detail.location,
        category: detail.category,
        isOffCampus: detail.isOffCampus,
      })
    : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-slate-900/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Activity details"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-4xl max-h-[92dvh] rounded-t-[2rem] sm:rounded-[2.5rem] overflow-hidden flex flex-col shadow-2xl border border-slate-200/80 my-auto animate-spring-pop">
        {/* Midnight Navy Header Bar */}
        <div className="px-6 sm:px-8 py-6 bg-[#0B132B] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF4D29]">
              {detail ? detail.category : 'Plan Overview'}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white truncate mt-0.5">
              {detail ? detail.title : 'Plan details'}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="min-h-[44px] px-4 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 transition-colors press-scale"
            >
              {copiedLink ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[#FF4D29]" />
                  <span>Copy link</span>
                </>
              )}
            </button>
            <button
              type="button"
              aria-label="Close activity details"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white shrink-0 transition-colors press-scale"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-7">
          {loading ? (
            <div className="py-12 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            </div>
          ) : error && !detail ? (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">
              {error}
            </div>
          ) : detail ? (
            <>
              {error && (
                <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}
              {actionMsg && (
                <div className="rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-teal-800">
                  {actionMsg}
                </div>
              )}

              <div className="rounded-2xl overflow-hidden border border-slate-200 h-48 bg-slate-100">
                <SafeImage
                  src={detail.imageUrl}
                  alt={detail.title}
                  className="w-full h-full object-cover"
                  fallbackTitle={detail.category}
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500 tabular-nums">
                    {detail.category}
                    <span aria-hidden="true"> · </span>
                    ₹{detail.budgetPerPerson} per person
                    <span aria-hidden="true"> · </span>
                    Status: <span className="font-semibold text-slate-900 capitalize">{detail.status}</span>
                    {detail.groupName ? ` · Group: ${detail.groupName}` : ''}
                  </p>
                  {!detail.isOrganiser && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleReportActivity}
                        className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1"
                      >
                        <Flag className="h-3.5 w-3.5" />
                        <span>Report</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleBlockOrganiser}
                        className="text-xs text-slate-500 hover:text-red-600 flex items-center gap-1"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Block host</span>
                      </button>
                    </div>
                  )}
                </div>

                <h2 className="font-display text-2xl font-bold text-slate-900 mt-1.5">
                  {detail.title}
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{detail.description}</p>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm">
                  <div className="flex items-center gap-2 text-slate-700 tabular-nums">
                    <Clock className="h-4 w-4 text-[#FF4D29] shrink-0" />
                    <span>
                      {detail.date} at {detail.time}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <MapPin className="h-4 w-4 text-[#FF4D29] shrink-0" />
                    <span>{detail.location}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <Users className="h-4 w-4 text-slate-500 shrink-0" />
                    <span className="tabular-nums">
                      {detail.participantCount} of {detail.maxParticipants} spots filled
                    </span>
                  </div>
                  <div className="text-slate-600 text-xs sm:text-sm">
                    Host: <span className="font-semibold text-slate-900">{detail.organiserName}</span>
                    {detail.organiserBatch ? ` (${detail.organiserBatch})` : ''}
                  </div>
                </div>
              </div>

              {/* Where It Is & Step-by-Step Guide */}
              {guide && <PlanGuideBlock guide={guide} />}

              {/* Fun Kit Playbook (for ongoing / Decide-launched plans) */}
              {detail.funKit && (
                <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-2.5 text-xs">
                  <p className="font-bold text-[#FF6B4A] uppercase tracking-wide text-[11px]">
                    Hangout Fun Kit · {detail.funKit.ashokaSpotDetail}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="font-semibold text-white mb-1">Carry with you:</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-200">
                        {detail.funKit.carryItems.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-white mb-1">Make it memorable:</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-200">
                        {detail.funKit.makeItFunTips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Action Controls */}
              {(detail.status === 'upcoming' || detail.status === 'ongoing') && (
                <div className="space-y-3">
                  {detail.pendingInviteId ? (
                    <div className="rounded-2xl border border-[#FF4D29]/30 bg-[#FF4D29]/5 p-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900">
                        You were invited to join this plan!
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleInviteRespond(detail.pendingInviteId!, 'decline')}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleInviteRespond(detail.pendingInviteId!, 'accept')}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FF4D29] text-white text-xs font-semibold"
                        >
                          Accept invite
                        </button>
                      </div>
                    </div>
                  ) : !detail.isParticipant && !detail.hasPendingRequest ? (
                    <div className="space-y-2.5">
                      {detail.joinPolicy === 'approval' && (
                        <input
                          type="text"
                          value={joinMsg}
                          onChange={(e) => setJoinMsg(e.target.value)}
                          placeholder="Optional note to the host (e.g. 'Count me in!')"
                          className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                        />
                      )}
                      <button
                        type="button"
                        disabled={busy || detail.participantCount >= detail.maxParticipants}
                        onClick={handleJoin}
                        className="w-full min-h-[44px] rounded-xl bg-[#FF4D29] text-white text-sm font-semibold hover:bg-[#E63E1C] transition-colors disabled:opacity-50"
                      >
                        {detail.participantCount >= detail.maxParticipants
                          ? 'Plan is full'
                          : detail.joinPolicy === 'approval'
                          ? 'Request to join'
                          : 'Join plan'}
                      </button>
                    </div>
                  ) : detail.hasPendingRequest ? (
                    <div className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-medium text-slate-700">
                      Join request pending organiser approval.
                    </div>
                  ) : null}

                  {detail.isParticipant && (
                    <div className="space-y-3">
                      {/* Live Attendance Check-In */}
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <span className="text-xs font-semibold text-slate-800">
                          Your check-in status:
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'going', label: 'Going' },
                              { id: 'checked_in', label: 'Checked in' },
                              { id: 'cant_make_it', label: "Can't make it" },
                            ] as const
                          ).map((st) => {
                            const currentStatus =
                              detail.myAttendanceStatus ??
                              detail.participants.find((p) => p.userId === currentUser.id)?.attendanceStatus ??
                              'going';
                            const active = currentStatus === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                disabled={busy}
                                onClick={() => handleUpdateAttendance(st.id)}
                                className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                  active
                                    ? st.id === 'checked_in'
                                      ? 'bg-teal-700 border-teal-700 text-white'
                                      : st.id === 'cant_make_it'
                                      ? 'bg-red-600 border-red-600 text-white'
                                      : 'bg-slate-900 border-slate-900 text-white'
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                                }`}
                              >
                                {st.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowInvite((v) => !v)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>{detail.status === 'ongoing' ? '+ Add friends' : 'Invite friends'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowPollForm((v) => !v)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Vote className="h-3.5 w-3.5" />
                            <span>Add poll</span>
                          </button>
                          {detail.status === 'ongoing' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleEndOngoing}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FF4D29] text-white text-xs font-semibold hover:bg-[#E63E1C] flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              <span>End activity &amp; save memory</span>
                            </button>
                          )}
                          {detail.isOrganiser && (
                            <>
                              <button
                                type="button"
                                onClick={() => setEditing((v) => !v)}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                              >
                                Edit plan
                              </button>
                              {detail.status === 'upcoming' && (
                                <button
                                  type="button"
                                  onClick={() => setShowComplete((v) => !v)}
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Complete plan</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>

                        {detail.status === 'upcoming' && (
                          <button
                            type="button"
                            disabled={settingReminder}
                            onClick={() => handleSetReminder(15)}
                            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors press-scale ${
                              reminderMinutes !== null
                                ? 'bg-amber-50 border-amber-300 text-amber-800'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {settingReminder ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF4D29]" />
                            ) : reminderMinutes !== null ? (
                              <BellRing className="h-3.5 w-3.5 text-amber-600" />
                            ) : (
                              <Bell className="h-3.5 w-3.5 text-slate-500" />
                            )}
                            <span>
                              {reminderMinutes !== null
                                ? `Reminder Set (${reminderMinutes}m)`
                                : 'Remind Me'}
                            </span>
                          </button>
                        )}

                        {detail.isOrganiser ? (
                          <button
                            type="button"
                            onClick={handleCancelActivity}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 whitespace-nowrap"
                          >
                            Cancel plan
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleLeave}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
                          >
                            Leave plan
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Edit Form */}
              {editing && detail.isOrganiser && (
                <form onSubmit={handleSaveEdit} className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50">
                  <p className="text-sm font-semibold text-slate-900">Edit activity details</p>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    required
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      required
                    />
                    <input
                      type="time"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      required
                    />
                    <input
                      type="number"
                      min={0}
                      value={editBudget}
                      onChange={(e) => setEditBudget(Number(e.target.value))}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                    >
                      Save changes
                    </button>
                  </div>
                </form>
              )}

              {/* Complete & Save Memory Form */}
              {showComplete && detail.isOrganiser && detail.status === 'upcoming' && (
                <form
                  onSubmit={handleCompleteActivity}
                  className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-4"
                >
                  <div>
                    <p className="font-display text-base font-bold text-slate-900">
                      Wrap up &amp; save to Memories
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Photos are optional — add up to 6 shots for the scrapbook, or wrap up right away.
                    </p>
                  </div>

                  <SixPhotoCameraGrid
                    photos={draftPhotos}
                    onChange={setDraftPhotos}
                    maxPhotos={6}
                    mandatory={false}
                  />

                  <textarea
                    rows={2}
                    value={memoryCaption}
                    onChange={(e) => setMemoryCaption(e.target.value)}
                    placeholder="How did it go? Add a short memory note..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  />

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[42px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                  >
                    <Camera className="h-4 w-4" />
                    <span>
                      {draftPhotos.length === 0
                        ? 'Complete & save memory'
                        : `Complete & save memory (${draftPhotos.length}/6 photos)`}
                    </span>
                  </button>
                </form>
              )}

              {/* Invite Friends Panel */}
              {showInvite && (
                <div className="rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-3.5 bg-slate-50 animate-fade-in">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900">Invite accepted friends</p>
                    <span className="text-xs font-bold text-[#FF4D29]">
                      +5 credits per friend
                    </span>
                  </div>
                  {invitableStudents.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Only accepted friends can be invited — send a friend request on Discover first or all friends are already in this plan.
                    </p>
                  ) : (
                    <div className="max-h-44 overflow-y-auto space-y-1.5 no-scrollbar">
                      {invitableStudents.map((s) => {
                        const checked = selectedInvitees.includes(s.id);
                        return (
                          <label
                            key={s.id}
                            className={`flex items-center justify-between gap-2 border rounded-xl px-3 py-2 cursor-pointer transition-colors ${
                              checked ? 'bg-amber-50/60 border-amber-300' : 'bg-white border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Avatar name={s.name} src={s.avatarUrl} size="xs" />
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                {s.name}
                              </span>
                              <span className="text-xs text-slate-500 truncate">{s.universityName}</span>
                            </span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedInvitees((prev) =>
                                  prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                                )
                              }
                              className="h-4 w-4 accent-[#FF4D29]"
                            />
                          </label>
                        );
                      })}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={busy || selectedInvitees.length === 0}
                    onClick={handleSendInvites}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF4D29] to-amber-500 hover:brightness-105 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 press-scale shadow-sm"
                  >
                    <Send className="h-4 w-4" />
                    <span>
                      Send Invites ({selectedInvitees.length})
                      {selectedInvitees.length > 0 ? ` · Earn +${selectedInvitees.length * 5} Credits ⚡` : ''}
                    </span>
                  </button>
                </div>
              )}

              {/* Pending Join Requests (Organiser only) */}
              {detail.isOrganiser && detail.pendingRequests.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Join requests ({detail.pendingRequests.length})
                  </h3>
                  <div className="space-y-2">
                    {detail.pendingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {req.name} <span className="text-xs font-normal text-slate-500">{req.batch}</span>
                          </p>
                          {req.message && (
                            <p className="text-xs text-slate-600 mt-0.5">&ldquo;{req.message}&rdquo;</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleJoinRequestRespond(req.id, 'reject')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleJoinRequestRespond(req.id, 'accept')}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                          >
                            Accept
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Poll Creation Form */}
              {showPollForm && (
                <form onSubmit={handleCreatePoll} className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50">
                  <p className="text-sm font-semibold text-slate-900">Create a group decision poll</p>
                  <input
                    type="text"
                    required
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="e.g. Which restaurant should we pick?"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  />
                  <div className="space-y-2">
                    {pollOptions.map((opt, idx) => (
                      <input
                        key={idx}
                        type="text"
                        value={opt}
                        onChange={(e) =>
                          setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                        }
                        placeholder={`Option ${idx + 1}`}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      />
                    ))}
                    {pollOptions.length < 5 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => [...prev, ''])}
                        className="text-xs font-semibold text-slate-700 flex items-center gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add option</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                  >
                    Launch poll
                  </button>
                </form>
              )}

              {/* Availability & Date Confirmation */}
              {detail.status === 'upcoming' && detail.availabilitySummary && (
                <div className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-1.5">
                      <CalendarCheck className="h-4 w-4 text-[#FF4D29]" />
                      <span>Confirm your availability</span>
                    </h3>
                    <span className="text-xs text-slate-600 tabular-nums">
                      {detail.availabilitySummary.availableCount} free ·{' '}
                      {detail.availabilitySummary.maybeCount} maybe
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'available', label: "I'm free" },
                        { id: 'maybe', label: 'Maybe' },
                        { id: 'unavailable', label: "Can't make it" },
                      ] as const
                    ).map((opt) => {
                      const active = detail.availabilitySummary?.myStatus === opt.id;
                      const currentDates =
                        detail.availabilitySummary?.mySelectedDates &&
                        detail.availabilitySummary.mySelectedDates.length > 0
                          ? detail.availabilitySummary.mySelectedDates
                          : [detail.proposedDates?.[0] || detail.date];
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveAvailability(opt.id, currentDates)}
                          className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {(detail.proposedDates?.length ?? 0) > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-slate-500">
                        Tap which dates work for you:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {(detail.proposedDates ?? [detail.date]).map((d, idx) => {
                          const myDates = detail.availabilitySummary?.mySelectedDates ?? [];
                          const picked = myDates.includes(d);
                          const countForDate = detail.availabilitySummary?.dateCounts[d] ?? 0;
                          return (
                            <button
                              key={`${d}-${idx}`}
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                const next = picked
                                  ? myDates.filter((x) => x !== d)
                                  : [...myDates, d];
                                handleSaveAvailability(
                                  detail.availabilitySummary?.myStatus === 'maybe' ? 'maybe' : 'available',
                                  next
                                );
                              }}
                              className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold tabular-nums inline-flex items-center gap-1.5 transition-colors ${
                                picked
                                  ? 'bg-[#FF4D29]/10 border-[#FF4D29] text-[#FF4D29]'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                              }`}
                            >
                              {picked && <Check className="h-3.5 w-3.5" />}
                              <span>{d}</span>
                              <span className="text-[11px] text-slate-500">({countForDate})</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Polls & Voting */}
              {detail.polls.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Decide together
                  </h3>
                  {detail.polls.map((poll) => {
                    const maxVotes = Math.max(0, ...poll.options.map((o) => o.voteCount));
                    return (
                      <div key={poll.id} className="rounded-2xl border border-slate-200 p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">{poll.question}</p>
                          <span className="text-xs text-slate-500 tabular-nums shrink-0">
                            {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'}
                          </span>
                        </div>

                        <div className="space-y-2">
                          {poll.options.map((opt) => {
                            const isSelected = poll.myVoteOptionId === opt.id;
                            const isConfirmed = poll.confirmedOptionId === opt.id;
                            const isLeading = !poll.isConfirmed && maxVotes > 0 && opt.voteCount === maxVotes;
                            const pct = poll.totalVotes > 0 ? Math.round((opt.voteCount / poll.totalVotes) * 100) : 0;
                            return (
                              <div key={opt.id} className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={poll.isConfirmed || !detail.isParticipant || busy}
                                  onClick={() => handleVote(poll.id, opt.id)}
                                  className={`flex-1 relative overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition-colors min-h-[42px] ${
                                    isConfirmed
                                      ? 'border-teal-600 bg-teal-50'
                                      : isSelected
                                      ? 'border-slate-900 bg-slate-50'
                                      : 'border-slate-200 hover:border-slate-300'
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    style={{ width: `${pct}%` }}
                                    className={`absolute inset-y-0 left-0 transition-all ${
                                      isConfirmed ? 'bg-teal-100/70' : 'bg-slate-100'
                                    }`}
                                  />
                                  <span className="relative flex items-center justify-between gap-2 text-xs sm:text-sm">
                                    <span className="font-medium text-slate-900 flex items-center gap-1.5">
                                      {(isSelected || isConfirmed) && (
                                        <Check className="h-3.5 w-3.5 text-teal-700 shrink-0" />
                                      )}
                                      <span>{opt.label}</span>
                                      {isConfirmed && (
                                        <span className="text-[11px] font-semibold text-teal-800">
                                          · Confirmed
                                        </span>
                                      )}
                                      {isLeading && (
                                        <span className="text-[11px] font-semibold text-[#FF4D29]">
                                          · Leading
                                        </span>
                                      )}
                                    </span>
                                    <span className="font-semibold text-slate-700 tabular-nums shrink-0">
                                      {opt.voteCount}
                                    </span>
                                  </span>
                                </button>

                                {!poll.isConfirmed &&
                                  (detail.isOrganiser || poll.creatorId === currentUser.id) && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleConfirmPoll(poll.id, opt.id)}
                                      className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-900 hover:text-white whitespace-nowrap shrink-0"
                                    >
                                      Confirm
                                    </button>
                                  )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Participants List */}
              <div className="space-y-2.5">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Participants ({detail.participants.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {detail.participants.map((p) => {
                    const statusLabel =
                      p.attendanceStatus === 'checked_in'
                        ? 'Checked in'
                        : p.attendanceStatus === 'cant_make_it'
                        ? "Can't make it"
                        : 'Going';
                    return (
                      <div
                        key={p.userId}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={p.name} src={p.avatarUrl} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">{p.name}</p>
                            <p className="text-xs text-slate-500 truncate">
                              @{p.username} · {p.role === 'organiser' ? 'Host' : 'Member'}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold shrink-0 ${
                            p.attendanceStatus === 'checked_in'
                              ? 'text-teal-700'
                              : p.attendanceStatus === 'cant_make_it'
                              ? 'text-red-600'
                              : 'text-slate-600'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
