import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarPlus, Check, Loader2, MapPin, Sparkles, UserPlus, Users, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { StudentSummary, UserProfile } from '../types.ts';
import { Avatar } from './BrandMark.tsx';

interface StudentProfileModalProps {
  studentId: number | null;
  currentUser: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onInviteToPlan: (personId: number, personName: string, prefillSpot?: string) => void;
  onShowToast?: (msg: string) => void;
}

interface StudentDetailData {
  id: number;
  name: string;
  username: string;
  avatarUrl: string | null;
  universityName: string | null;
  batch: string;
  bio: string;
  interests: string[];
  friendsCount: number;
  mutualFriendsCount: number;
  mutualFriends: Array<{ id: number; name: string; avatarUrl: string | null }>;
  connectionStatus: 'connected' | 'pending_sent' | 'pending_received' | 'none';
  connectionId?: number;
}

export function StudentProfileModal({
  studentId,
  currentUser,
  isOpen,
  onClose,
  onInviteToPlan,
  onShowToast,
}: StudentProfileModalProps) {
  const [data, setData] = useState<StudentDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen && studentId) {
      setLoading(true);
      apiFetch<StudentDetailData>(`/api/students/${studentId}`)
        .then((res) => setData(res))
        .catch(() => setData(null))
        .finally(() => setLoading(false));
    }
  }, [isOpen, studentId]);

  if (!isOpen || !studentId) return null;

  const handleConnectAction = async () => {
    if (!data) return;
    setBusy(true);
    try {
      if (data.connectionStatus === 'none') {
        await apiFetch('/api/connections/request', {
          method: 'POST',
          body: JSON.stringify({ targetUserId: data.id }),
        });
        setData({ ...data, connectionStatus: 'pending_sent' });
        onShowToast?.(`Friend request sent to ${data.name}`);
      } else if (data.connectionStatus === 'pending_received' && data.connectionId) {
        await apiFetch(`/api/connections/${data.connectionId}/respond`, {
          method: 'POST',
          body: JSON.stringify({ action: 'accept' }),
        });
        setData({ ...data, connectionStatus: 'connected' });
        onShowToast?.(`You are now friends with ${data.name}! 🎉`);
      }
    } catch {
      onShowToast?.('Could not process connection action');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Member Profile"
    >
      <div className="bg-white rounded-[2.5rem] border border-slate-200 max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl animate-spring-pop">
        {/* Midnight Navy Header */}
        <div className="px-7 pt-6 pb-5 bg-[#0B132B] text-white flex items-center justify-between shrink-0">
          <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider">
            Member Profile
          </p>
          <button
            type="button"
            aria-label="Close student profile"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center press-scale shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-[#FF4D29]" />
            <span className="text-xs text-slate-500">Loading student profile...</span>
          </div>
        ) : !data ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700">Student profile not found</p>
          </div>
        ) : (
          <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto no-scrollbar">
            {/* Main Bio Card */}
            <div className="flex items-start gap-4">
              <Avatar name={data.name} src={data.avatarUrl} size="lg" />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-xl font-bold text-slate-900 truncate">
                  {data.name}
                </h2>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  @{data.username} · {data.batch}
                </p>
                <p className="text-xs font-semibold text-[#0D9488] mt-1 flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  <span>{data.universityName || 'Verified Member'}</span>
                </p>
              </div>
            </div>

            {/* Instagram-style stats bar: Friends count, mutual friends */}
            <div className="grid grid-cols-2 gap-3 text-center bg-slate-50 border border-slate-100 rounded-2xl p-3.5">
              <div>
                <p className="font-display text-lg font-bold text-slate-900">{data.friendsCount}</p>
                <p className="text-[11px] text-slate-500 font-medium">Friends</p>
              </div>
              <div>
                <p className="font-display text-lg font-bold text-slate-900">{data.mutualFriendsCount}</p>
                <p className="text-[11px] text-slate-500 font-medium">Mutual Friends</p>
              </div>
            </div>

            {/* Mutual friends avatar row if any */}
            {data.mutualFriends.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Mutual Friends ({data.mutualFriends.length})
                </span>
                <div className="flex items-center gap-2">
                  <div className="flex -space-x-2 overflow-hidden">
                    {data.mutualFriends.map((mf) => (
                      <div key={mf.id} className="inline-block rounded-full ring-2 ring-white">
                        <Avatar name={mf.name} src={mf.avatarUrl} size="xs" />
                      </div>
                    ))}
                  </div>
                  <span className="text-xs text-slate-600 font-medium">
                    {data.mutualFriends.map((m) => m.name.split(' ')[0]).join(', ')}
                  </span>
                </div>
              </div>
            )}

            {/* Bio text */}
            <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200 p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                About &amp; Vibe
              </span>
              <p className="text-xs sm:text-sm text-slate-800 leading-relaxed font-medium">
                &ldquo;{data.bio || 'Always down for chai, board games, or campus walks.'}&rdquo;
              </p>
            </div>

            {/* Interests */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Interests &amp; Clubs
              </span>
              <p className="text-sm font-medium text-slate-800 leading-relaxed">
                {data.interests.length > 0 ? data.interests.join(' · ') : 'Open to new ideas'}
              </p>
            </div>

            {/* Actions */}
            <div className="pt-2 flex items-center gap-2.5">
              {data.connectionStatus === 'connected' ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onInviteToPlan(data.id, data.name, 'Nearby Cafe');
                  }}
                  className="flex-1 min-h-[44px] rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold inline-flex items-center justify-center gap-2 press-scale shadow-sm"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>Invite to Hangout ☕</span>
                </button>
              ) : data.connectionStatus === 'pending_sent' ? (
                <div className="flex-1 min-h-[44px] rounded-2xl bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center gap-1.5">
                  <Check className="h-4 w-4 text-[#0D9488]" />
                  <span>Friend Request Sent</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConnectAction}
                  className="flex-1 min-h-[44px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 press-scale"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  <span>Add Friend</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-2xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold press-scale"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
