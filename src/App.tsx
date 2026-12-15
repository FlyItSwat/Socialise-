import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  Bell,
  Calendar,
  Camera,
  Compass,
  Gamepad2,
  MessageCircle,
  Plus,
  Sparkles,
  User,
} from 'lucide-react';
import { auth } from './lib/firebase.ts';
import {
  apiFetch,
  getInMemoryToken,
  setFirebaseTokenProvider,
  setInMemoryToken,
} from './lib/api.ts';
import { connectRealtimeSocket } from './lib/realtime.ts';
import type {
  ActiveLocationState,
  ActivitySummary,
  BirthdayItem,
  ConnectionCandidate,
  DemoAccount,
  DirectConversationSummary,
  DirectMessageItem,
  DiscoverGroupItem,
  GroupItem,
  GroupMemoriesBundle,
  GroupMessageItem,
  MemoryItem,
  NotificationItem,
  StudentSummary,
  University,
  UserProfile,
  WeatherSnapshot,
} from './types.ts';
import { resolveDefaultUserLocation } from './utils/locationEngine.ts';
import { isActivityUpcoming } from './utils/scheduleExperience.ts';
import {
  buildAccurateNotifications,
  dedupeNotifications,
  getNotificationFingerprint,
} from './utils/accurateNotifications.ts';
import {
  enqueueNotificationToast,
  type ToastEntry,
  type UnifiedThreadKey,
} from './utils/messaging.ts';
import {
  dispatchOsNotification,
  formatOsNotificationPayload,
  getNotificationPermissionState,
  requestNativeNotificationPermission,
  shouldDispatchOsNotification,
  type BrowserNotifPermission,
} from './utils/webNotifications.ts';
import {
  findInteractiveClickElement,
  playClickSound,
  playMealCallRingSound,
  playNotificationSound,
  unlockAudioContext,
} from './utils/soundEffects.ts';
import {
  checkPasskeySupport,
  fetchPasskeyStatus,
  getSavedPasskeyHints,
  hasSkippedPasskeyPromptThisSession,
  markSkippedPasskeyPromptThisSession,
} from './utils/passkeyClient.ts';
import type { MealCallAlert } from './types.ts';
import { AuthScreen, type AuthMethod } from './components/AuthScreen.tsx';
import { OnboardingFlow } from './components/OnboardingFlow.tsx';
import { HomeCompanionView } from './components/HomeCompanionView.tsx';
import { ExploreDiscoveryView, type ExploreSubTab } from './components/ExploreDiscoveryView.tsx';
import { MemoriesView } from './components/MemoriesView.tsx';
import { SquadSpaceModal } from './components/SquadSpaceModal.tsx';
import { PlayHubView } from './components/PlayHubView.tsx';
import { SocialProfileView } from './components/SocialProfileView.tsx';
import { QuickPlanModal, getCachedActivityCardSnapshot, type QuickPlanPrefill } from './components/QuickPlanModal.tsx';
import { StudentProfileModal } from './components/StudentProfileModal.tsx';
import { ActivityDetailModal } from './components/ActivityDetailModal.tsx';
import { ExperienceDetailModal } from './components/ExperienceDetailModal.tsx';
import { ProfileModal } from './components/ProfileModal.tsx';
import { NotificationsDrawer } from './components/NotificationsDrawer.tsx';
import { OngoingActivityBar } from './components/OngoingActivityBar.tsx';
import { StoryViewerModal } from './components/StoryViewerModal.tsx';
import { CreditsModal } from './components/CreditsModal.tsx';
import { MealCallModal } from './components/MealCallModal.tsx';
import { MealCallAlertBanner } from './components/MealCallAlertBanner.tsx';
import { PasskeyEnrollPromptModal } from './components/PasskeyEnrollPromptModal.tsx';
import { NotificationPermissionBanner } from './components/NotificationPermissionBanner.tsx';
import { BootSplash } from './components/LoadingSkeletons.tsx';
import { NotificationToastStack } from './components/NotificationToastStack.tsx';
import { InstagramChatDrawer } from './components/InstagramChatDrawer.tsx';
import { BusinessFooter } from './components/BusinessFooter.tsx';
import { LegalSupportModal, type LegalSupportTab } from './components/LegalSupportModal.tsx';
import { PartnerInquiryModal } from './components/PartnerInquiryModal.tsx';
import { OfflineBanner } from './components/PWAInstallPrompt.tsx';
import { Avatar, SocialiseWordmark } from './components/BrandMark.tsx';
import { ParallaxBackdrop } from './components/MotionPrimitives.tsx';
import { LocationPickerModal } from './components/LocationPickerModal.tsx';
import { MeetingPointModal } from './components/MeetingPointModal.tsx';
import { UpcomingCalendarModal } from './components/UpcomingCalendarModal.tsx';

type PrimaryTab = 'home' | 'explore' | 'memories' | 'play' | 'profile';

export default function App() {
  const [bootLoading, setBootLoading] = useState(true);
  const [universities, setUniversities] = useState<University[]>([]);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<PrimaryTab>('home');
  const [exploreSubTab, setExploreSubTab] = useState<ExploreSubTab>('peers');
  const [showSquadSpaceModal, setShowSquadSpaceModal] = useState(false);
  const [preselectedGroupIdForAi, setPreselectedGroupIdForAi] = useState<number | null>(null);
  const [decideSessionUpdateTick, setDecideSessionUpdateTick] = useState(0);
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null);
  const [showQuickPlan, setShowQuickPlan] = useState(false);
  const [quickPlanPrefill, setQuickPlanPrefill] = useState<QuickPlanPrefill | null>(null);

  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [birthdays, setBirthdays] = useState<BirthdayItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [discoverGroups, setDiscoverGroups] = useState<DiscoverGroupItem[]>([]);
  const [groupInvitations, setGroupInvitations] = useState<GroupItem[]>([]);
  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [connections, setConnections] = useState<ConnectionCandidate[]>([]);
  const [myMemories, setMyMemories] = useState<MemoryItem[]>([]);
  const [groupMemories, setGroupMemories] = useState<GroupMemoriesBundle[]>([]);
  const [storyMemories, setStoryMemories] = useState<MemoryItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [accurateNotifications, setAccurateNotifications] = useState<NotificationItem[]>([]);
  const [dismissedNotifIds, setDismissedNotifIds] = useState<Set<number>>(() => new Set());
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [dmUnreadCount, setDmUnreadCount] = useState(0);
  const [latestDmMessage, setLatestDmMessage] = useState<DirectMessageItem | null>(null);
  const [latestGroupMessage, setLatestGroupMessage] = useState<{
    groupId: number;
    groupName: string;
    message: GroupMessageItem;
  } | null>(null);
  const [pendingDmPeerId, setPendingDmPeerId] = useState<number | null>(null);
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [chatInitialThreadKey, setChatInitialThreadKey] = useState<UnifiedThreadKey | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<BrowserNotifPermission>(() =>
    getNotificationPermissionState()
  );

  const seenNotifIdsRef = useRef<Set<number>>(new Set());
  const seenNotifFingerprintsRef = useRef<Set<string>>(new Set());
  const dismissedNotifFingerprintsRef = useRef<Set<string>>(new Set());
  const seenOsNotifTagsRef = useRef<Set<string>>(new Set());
  const initialNotifSyncDoneRef = useRef(false);
  const deliveredAccurateNotifKeysRef = useRef<Set<string>>(new Set());
  const handledPlanLinkRef = useRef(false);

  const [selectedActivityId, setSelectedActivityId] = useState<number | null>(null);
  const [forceLegacyModalForId, setForceLegacyModalForId] = useState<number | null>(null);
  const [pendingMemoryId, setPendingMemoryId] = useState<number | null>(null);
  const [endedMemoryBannerId, setEndedMemoryBannerId] = useState<number | null>(null);
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [gamesGroupId, setGamesGroupId] = useState<number | null>(null);
  const [showCreditsModal, setShowCreditsModal] = useState(false);
  const [mealCallTarget, setMealCallTarget] = useState<
    { groupId?: number | null; friendIds?: number[] } | undefined
  >(undefined);
  const [incomingMealCall, setIncomingMealCall] = useState<MealCallAlert | null>(null);
  const [showPasskeyPrompt, setShowPasskeyPrompt] = useState(false);
  const [lastAuthMethod, setLastAuthMethod] = useState<AuthMethod | null>(null);
  const [legalTab, setLegalTab] = useState<LegalSupportTab | null>(null);
  const [showPartnerInquiryModal, setShowPartnerInquiryModal] = useState(false);

  const [activeLocationOverride, setActiveLocationOverride] = useState<ActiveLocationState | null>(null);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showMeetingPointModal, setShowMeetingPointModal] = useState(false);
  const [meetingPointGroupId, setMeetingPointGroupId] = useState<number | null>(null);
  const [showCalendarModal, setShowCalendarModal] = useState(false);

  const activeLocation: ActiveLocationState = useMemo(() => {
    if (activeLocationOverride) return activeLocationOverride;
    if (user?.locationCity && user?.locationLocality && typeof user.locationLat === 'number' && typeof user.locationLng === 'number') {
      return {
        city: user.locationCity,
        locality: user.locationLocality,
        label: user.locationLabel || `${user.locationLocality}, ${user.locationCity}`,
        lat: user.locationLat,
        lng: user.locationLng,
        source: user.locationSource || 'manual',
        hideExactLocation: user.hideExactLocation !== false,
        savedLocations: user.savedLocations ?? [],
      };
    }
    const def = resolveDefaultUserLocation({ universityName: user?.universityName });
    return {
      ...def,
      hideExactLocation: user?.hideExactLocation !== false,
      savedLocations: user?.savedLocations ?? [],
    };
  }, [activeLocationOverride, user]);

  const pushSidePopupNotification = useCallback((notif: NotificationItem, currentUserId?: number | null) => {
    const fp = getNotificationFingerprint(notif);
    if (seenNotifFingerprintsRef.current.has(fp) || dismissedNotifFingerprintsRef.current.has(fp)) {
      return;
    }
    seenNotifFingerprintsRef.current.add(fp);
    if (currentUserId && typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(
          `socialise_seen_notifs_${currentUserId}`,
          JSON.stringify(Array.from(seenNotifFingerprintsRef.current).slice(-80))
        );
      } catch {
        // Ignore storage errors
      }
    }

    playNotificationSound();
    setToasts((prev) => {
      if (prev.some((t) => getNotificationFingerprint(t.notification) === fp)) return prev;
      const res = enqueueNotificationToast(prev, notif, seenNotifIdsRef.current);
      seenNotifIdsRef.current = res.nextSeenIds;
      return res.nextQueue;
    });

    const perm = getNotificationPermissionState();
    const osTag = `socialise-${fp}`;
    if (shouldDispatchOsNotification(perm, seenOsNotifTagsRef.current, osTag)) {
      seenOsNotifTagsRef.current.add(osTag);
      dispatchOsNotification(
        formatOsNotificationPayload({
          id: notif.id,
          title: notif.title,
          body: notif.body,
          linkType: notif.linkType,
          linkId: notif.linkId,
        })
      );
    }
  }, []);

  const handleEnableBrowserNotifications = useCallback(async () => {
    const next = await requestNativeNotificationPermission();
    setBrowserNotifPermission(next);
    if (next === 'granted') {
      dispatchOsNotification({
        tag: `socialise-enabled-${Date.now()}`,
        title: 'SOCIALISE alerts enabled',
        body: 'You will now receive instant mobile & desktop notifications for chats, plans, and polls.',
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
      });
    }
    return next;
  }, []);

  const loadWorkspaceData = useCallback(
    async (silent = false) => {
      if (!silent) setDataLoading(true);
      try {
        const [actRes, grpRes, stuRes, memRes, notifRes, connRes, dmRes, bdayRes] =
          await Promise.all([
            apiFetch<{ activities: ActivitySummary[] }>('/api/activities'),
            apiFetch<{
              groups: GroupItem[];
              myGroups?: GroupItem[];
              discoverGroups?: DiscoverGroupItem[];
              invitations?: GroupItem[];
            }>('/api/groups'),
            apiFetch<{ students: StudentSummary[] }>('/api/students'),
            apiFetch<{
              myMemories: MemoryItem[];
              groupMemories: GroupMemoriesBundle[];
              storyMemories?: MemoryItem[];
            }>('/api/memories'),
            apiFetch<{ notifications: NotificationItem[] }>('/api/notifications'),
            apiFetch<{ candidates: ConnectionCandidate[] }>('/api/connections').catch(() => ({
              candidates: [],
            })),
            apiFetch<{ conversations: DirectConversationSummary[] }>('/api/dm/conversations').catch(
              () => ({ conversations: [] })
            ),
            apiFetch<{ birthdays: BirthdayItem[] }>('/api/birthdays').catch(() => ({
              birthdays: [],
            })),
          ]);
        setActivities(actRes.activities);
        setBirthdays(bdayRes.birthdays ?? []);
        setGroups(grpRes.myGroups ?? grpRes.groups);
        setDiscoverGroups(grpRes.discoverGroups ?? []);
        setGroupInvitations(grpRes.invitations ?? []);
        setStudents(stuRes.students);
        setMyMemories(memRes.myMemories);
        setGroupMemories(memRes.groupMemories);
        setStoryMemories(memRes.storyMemories ?? []);

        const incomingNotifs = dedupeNotifications(notifRes.notifications ?? []).filter(
          (n) => !dismissedNotifFingerprintsRef.current.has(getNotificationFingerprint(n))
        );
        setNotifications(incomingNotifs);
        if (!initialNotifSyncDoneRef.current) {
          initialNotifSyncDoneRef.current = true;
          const latestUnread = incomingNotifs.find((n) => !n.isRead);
          for (const n of incomingNotifs) {
            if (!latestUnread || n.id !== latestUnread.id) {
              seenNotifIdsRef.current.add(n.id);
              seenNotifFingerprintsRef.current.add(getNotificationFingerprint(n));
            }
          }
          if (latestUnread) {
            pushSidePopupNotification(latestUnread, user?.id);
          }
        } else {
          const freshUnread = incomingNotifs.filter(
            (n) =>
              !n.isRead &&
              !seenNotifIdsRef.current.has(n.id) &&
              !seenNotifFingerprintsRef.current.has(getNotificationFingerprint(n))
          );
          for (const n of incomingNotifs) {
            if (n.isRead) {
              seenNotifIdsRef.current.add(n.id);
              seenNotifFingerprintsRef.current.add(getNotificationFingerprint(n));
            }
          }
          for (const n of freshUnread.slice(0, 1)) {
            pushSidePopupNotification(n, user?.id);
          }
        }

        setConnections(connRes.candidates ?? []);
        setDmUnreadCount(
          (dmRes.conversations ?? []).reduce((sum, c) => sum + (c.unreadCount || 0), 0)
        );
      } catch (err: any) {
        console.error('Failed to load workspace data:', err);
        if (
          err.message &&
          (err.message.includes('Session expired') ||
            err.message.includes('401') ||
            err.message.includes('Authentication required'))
        ) {
          setInMemoryToken(null);
          setUser(null);
        }
      } finally {
        if (!silent) setDataLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    setFirebaseTokenProvider(async () => {
      if (auth.currentUser) {
        return auth.currentUser.getIdToken();
      }
      return null;
    });

    let active = true;
    async function init() {
      try {
        const boot = await apiFetch<{
          universities: University[];
          demoAccounts: DemoAccount[];
        }>('/api/bootstrap');
        if (!active) return;
        setUniversities(boot.universities);
        setDemoAccounts(boot.demoAccounts);

        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1' && boot.demoAccounts.length > 0) {
          const demo = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/demo', {
            method: 'POST',
            body: JSON.stringify({ userId: boot.demoAccounts[0].id }),
          });
          if (!active) return;
          setInMemoryToken(demo.token);
          setUser(demo.user);
        }
      } catch (err) {
        console.error('Bootstrap failed:', err);
      } finally {
        if (active) setBootLoading(false);
      }
    }

    init();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && !getInMemoryToken()) {
        try {
          const idToken = await fbUser.getIdToken();
          const me = await apiFetch<{ user: UserProfile }>('/api/auth/me', {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (active) setUser(me.user);
        } catch {
          // Ignore if token verification fails
        }
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (user && user.onboardingCompleted) {
      if (typeof sessionStorage !== 'undefined') {
        try {
          const seenRaw = sessionStorage.getItem(`socialise_seen_notifs_${user.id}`);
          if (seenRaw) {
            for (const fp of JSON.parse(seenRaw)) {
              if (typeof fp === 'string') seenNotifFingerprintsRef.current.add(fp);
            }
          }
          const dismissedRaw = sessionStorage.getItem(`socialise_dismissed_notifs_${user.id}`);
          if (dismissedRaw) {
            for (const fp of JSON.parse(dismissedRaw)) {
              if (typeof fp === 'string') dismissedNotifFingerprintsRef.current.add(fp);
            }
          }
        } catch {
          // Ignore invalid cache
        }
      }
      loadWorkspaceData();
      apiFetch<{ location: ActiveLocationState }>('/api/location')
        .then((res) => {
          if (res?.location) setActiveLocationOverride(res.location);
        })
        .catch(() => {});

      const autoGeoSessionKey = `socialise_auto_geo_${user.id}`;
      if (
        typeof navigator !== 'undefined' &&
        navigator.geolocation &&
        !sessionStorage.getItem(autoGeoSessionKey)
      ) {
        sessionStorage.setItem(autoGeoSessionKey, '1');
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            try {
              const rev = await apiFetch<{
                city: string;
                locality: string;
                label: string;
                lat: number;
                lng: number;
              }>('/api/maps/reverse-geocode', {
                method: 'POST',
                body: JSON.stringify({
                  lat: pos.coords.latitude,
                  lng: pos.coords.longitude,
                }),
              });
              if (rev?.city && rev?.locality) {
                const saved = await apiFetch<{ location: ActiveLocationState }>('/api/location', {
                  method: 'PUT',
                  body: JSON.stringify({
                    city: rev.city,
                    locality: rev.locality,
                    label: rev.label,
                    lat: rev.lat,
                    lng: rev.lng,
                    source: 'gps',
                  }),
                });
                if (saved?.location) {
                  setActiveLocationOverride(saved.location);
                  setUser((prev) =>
                    prev
                      ? {
                          ...prev,
                          locationCity: saved.location.city,
                          locationLocality: saved.location.locality,
                          locationLabel: saved.location.label,
                          locationLat: saved.location.lat,
                          locationLng: saved.location.lng,
                          locationSource: 'gps',
                        }
                      : prev
                  );
                }
              }
            } catch {
              // Silent fallback to saved/default location
            }
          },
          () => {
            // Permission denied or unavailable: keep active/default location quietly
          },
          { enableHighAccuracy: false, timeout: 4500, maximumAge: 300000 }
        );
      }

      if (!handledPlanLinkRef.current) {
        handledPlanLinkRef.current = true;
        const planParam = Number(new URLSearchParams(window.location.search).get('plan'));
        if (Number.isInteger(planParam) && planParam > 0) {
          setSelectedActivityId(planParam);
        }
      }
      const pollId = window.setInterval(() => {
        loadWorkspaceData(true);
      }, 15000);
      return () => window.clearInterval(pollId);
    }
  }, [user?.id, user?.onboardingCompleted, loadWorkspaceData]);

  useEffect(() => {
    if (!user || !user.onboardingCompleted) return;
    let active = true;
    apiFetch<{ weather: WeatherSnapshot | null }>(
      `/api/location/weather?lat=${encodeURIComponent(activeLocation.lat)}&lng=${encodeURIComponent(activeLocation.lng)}`
    )
      .then((res) => {
        if (active) setWeather(res.weather ?? null);
      })
      .catch(() => {
        if (active) setWeather(null);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.onboardingCompleted, activeLocation.lat, activeLocation.lng]);

  // Continuous, real-state accurate notifications (birthdays, live plans, upcoming today/tomorrow, pending invites, unread DMs)
  useEffect(() => {
    if (!user || !user.onboardingCompleted) return;
    const evaluateAccurate = () => {
      const { newNotifications, nextDeliveredKeys } = buildAccurateNotifications({
        activities,
        birthdays,
        dmUnreadCount,
        currentUserId: user.id,
        deliveredKeys: deliveredAccurateNotifKeysRef.current,
      });
      deliveredAccurateNotifKeysRef.current = nextDeliveredKeys;
      if (newNotifications.length > 0) {
        const freshUnseen = newNotifications.filter(
          (n) => !dismissedNotifFingerprintsRef.current.has(getNotificationFingerprint(n))
        );
        if (freshUnseen.length > 0) {
          setAccurateNotifications((prev) => dedupeNotifications([...freshUnseen, ...prev]).slice(0, 25));
          for (const notif of freshUnseen.slice(0, 1)) {
            pushSidePopupNotification(notif, user.id);
          }
        }
      }
    };

    const initialTimer = window.setTimeout(evaluateAccurate, 3500);
    const continuousTimer = window.setInterval(evaluateAccurate, 45000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(continuousTimer);
    };
  }, [user?.id, user?.onboardingCompleted, activities, birthdays, dmUnreadCount, pushSidePopupNotification]);

  // Real-time WebSocket stream for DMs, Group Chats & 6-second auto-sliding + OS popups
  useEffect(() => {
    if (!user || !user.onboardingCompleted) return;
    const disconnect = connectRealtimeSocket(
      async () => {
        const memToken = getInMemoryToken();
        if (memToken) return memToken;
        if (auth.currentUser) {
          return auth.currentUser.getIdToken();
        }
        return null;
      },
      {
        onNotification: (notif) => {
          const fp = getNotificationFingerprint(notif);
          if (dismissedNotifFingerprintsRef.current.has(fp)) return;
          setNotifications((prev) => dedupeNotifications([notif, ...prev]).slice(0, 30));
          pushSidePopupNotification(notif, user.id);
        },
        onDirectMessage: (msg) => {
          setLatestDmMessage(msg);
          if (
            msg.recipientId === user.id &&
            !showChatDrawer
          ) {
            setDmUnreadCount((c) => c + 1);
          }
        },
        onGroupMessage: (payload) => {
          setLatestGroupMessage(payload);
          setGroups((prev) =>
            prev.map((g) => {
              if (g.id !== payload.groupId) return g;
              const alreadyHas = g.messages.some((m) => m.id === payload.message.id);
              const isFromOther = payload.message.userId !== user.id;
              return {
                ...g,
                messages: alreadyHas ? g.messages : [...g.messages, payload.message],
                unreadCount:
                  isFromOther && !showChatDrawer ? (g.unreadCount || 0) + 1 : g.unreadCount,
              };
            })
          );
        },
        onMealCall: (mealCall) => {
          if (mealCall.callerId === user.id) return;
          playMealCallRingSound();
          setIncomingMealCall(mealCall);
          const perm = getNotificationPermissionState();
          const osTag = `socialise-mealcall-${mealCall.id}`;
          if (shouldDispatchOsNotification(perm, seenOsNotifTagsRef.current, osTag)) {
            seenOsNotifTagsRef.current.add(osTag);
            dispatchOsNotification(
              formatOsNotificationPayload({
                id: `mealcall-${mealCall.id}`,
                title: `${mealCall.emoji} ${mealCall.callerName.split(' ')[0]} called ${mealCall.groupName} for ${mealCall.mealLabel}`,
                body: `When: ${mealCall.whenText} · ${mealCall.location} — ${mealCall.message}`,
                linkType: 'group',
                linkId: mealCall.groupId,
              })
            );
          }
        },
        onDecideUpdated: () => {
          setDecideSessionUpdateTick((n) => n + 1);
          loadWorkspaceData(true);
        },
      }
    );
    return disconnect;
  }, [
    user?.id,
    user?.onboardingCompleted,
    activeTab,
    exploreSubTab,
    showChatDrawer,
    pushSidePopupNotification,
  ]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab, exploreSubTab]);

  const navigatePrimary = (tab: PrimaryTab, sub?: string) => {
    setActiveTab(tab);
    if (tab === 'explore' && sub) {
      if (sub === 'quests') {
        setExploreSubTab('quests');
      } else if (sub === 'admin') {
        setExploreSubTab('admin');
      } else if (sub === 'perks') {
        setExploreSubTab('perks');
      } else if (sub === 'dating') {
        setExploreSubTab('dating');
      } else {
        setExploreSubTab('peers');
      }
    }
  };

  const openQuickPlan = (prefill?: QuickPlanPrefill | null) => {
    setQuickPlanPrefill(prefill ?? null);
    setShowQuickPlan(true);
  };

  const openGroupSpace = (groupId: number | null) => {
    setActiveGroupId(groupId);
    setShowSquadSpaceModal(true);
  };

  const maybeOfferPasskeyEnrollment = useCallback(
    async (authedUser: UserProfile, method?: AuthMethod) => {
      if (method === 'passkey' || method === 'demo') return;
      if (hasSkippedPasskeyPromptThisSession(authedUser.id)) return;
      const support = await checkPasskeySupport();
      if (!support.supported) return;
      try {
        const status = await fetchPasskeyStatus();
        const localHints = getSavedPasskeyHints();
        const hasLocalMatch = localHints.some(
          (h) =>
            h.userId === authedUser.id &&
            status.passkeys.some((srv) => srv.credentialId === h.credentialId)
        );
        if (!status.hasPasskey || !hasLocalMatch) {
          setShowPasskeyPrompt(true);
        }
      } catch {
        // ignore check errors
      }
    },
    []
  );

  const handleAuthenticated = (
    authedUser: UserProfile,
    token: string | null,
    method: AuthMethod = 'password'
  ) => {
    seenNotifIdsRef.current.clear();
    seenNotifFingerprintsRef.current.clear();
    dismissedNotifFingerprintsRef.current.clear();
    deliveredAccurateNotifKeysRef.current.clear();
    initialNotifSyncDoneRef.current = false;
    setAccurateNotifications([]);
    setToasts([]);
    setInMemoryToken(token);
    setLastAuthMethod(method);
    setUser(authedUser);
    if (authedUser.isAdmin) {
      setActiveTab('explore');
      setExploreSubTab('admin');
    }
    if (authedUser.onboardingCompleted) {
      maybeOfferPasskeyEnrollment(authedUser, method);
    }
  };

  const handleSwitchDemo = async (demoId: number) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ userId: demoId }),
    });
    seenNotifIdsRef.current.clear();
    seenNotifFingerprintsRef.current.clear();
    dismissedNotifFingerprintsRef.current.clear();
    deliveredAccurateNotifKeysRef.current.clear();
    initialNotifSyncDoneRef.current = false;
    setAccurateNotifications([]);
    setDismissedNotifIds(new Set());
    setToasts([]);
    setLatestDmMessage(null);
    setPendingDmPeerId(null);
    setInMemoryToken(res.token);
    setUser(res.user);
    setShowProfile(false);
    setActiveGroupId(null);
    setActiveTab('home');
  };

  const handleLogout = async () => {
    seenNotifIdsRef.current.clear();
    seenNotifFingerprintsRef.current.clear();
    dismissedNotifFingerprintsRef.current.clear();
    deliveredAccurateNotifKeysRef.current.clear();
    initialNotifSyncDoneRef.current = false;
    setAccurateNotifications([]);
    setDismissedNotifIds(new Set());
    setBirthdays([]);
    setToasts([]);
    setLatestDmMessage(null);
    setPendingDmPeerId(null);
    setInMemoryToken(null);
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    setUser(null);
    setShowProfile(false);
    setShowNotifications(false);
    setSelectedActivityId(null);
    setActiveGroupId(null);
  };

  const handleMarkAllRead = async () => {
    setAccurateNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    await apiFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({}),
    }).catch(() => {});
    await loadWorkspaceData(true);
  };

  const handleMarkNotificationRead = async (id: number) => {
    setAccurateNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
    );
    const isServerNotif = notifications.some((srv) => srv.id === id);
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
    );
    if (isServerNotif) {
      await apiFetch('/api/notifications/read', {
        method: 'POST',
        body: JSON.stringify({ notificationId: id }),
      }).catch(() => {});
    }
  };

  const handleDismissNotification = async (id: number) => {
    const target = [...accurateNotifications, ...notifications].find((item) => item.id === id);
    if (target) {
      dismissedNotifFingerprintsRef.current.add(getNotificationFingerprint(target));
      if (user?.id && typeof sessionStorage !== 'undefined') {
        try {
          sessionStorage.setItem(
            `socialise_dismissed_notifs_${user.id}`,
            JSON.stringify(Array.from(dismissedNotifFingerprintsRef.current).slice(-120))
          );
        } catch {
          // Ignore storage error
        }
      }
    }
    setDismissedNotifIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    setAccurateNotifications((prev) => prev.filter((item) => item.id !== id));
    const isServerNotif = notifications.some((item) => item.id === id);
    setNotifications((prev) => prev.filter((item) => item.id !== id));
    setToasts((prev) => prev.filter((t) => t.notification.id !== id));
    if (isServerNotif) {
      await apiFetch(`/api/notifications/${id}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
  };

  const handleClearAllNotifications = async () => {
    setDismissedNotifIds((prev) => {
      const next = new Set(prev);
      for (const n of accurateNotifications) {
        next.add(n.id);
        dismissedNotifFingerprintsRef.current.add(getNotificationFingerprint(n));
      }
      for (const n of notifications) {
        next.add(n.id);
        dismissedNotifFingerprintsRef.current.add(getNotificationFingerprint(n));
      }
      if (user?.id && typeof sessionStorage !== 'undefined') {
        try {
          sessionStorage.setItem(
            `socialise_dismissed_notifs_${user.id}`,
            JSON.stringify(Array.from(dismissedNotifFingerprintsRef.current).slice(-120))
          );
        } catch {
          // Ignore storage error
        }
      }
      return next;
    });
    setAccurateNotifications([]);
    setNotifications([]);
    setToasts([]);
    await apiFetch('/api/notifications', {
      method: 'DELETE',
    }).catch(() => {});
  };

  const handleSelectNotification = async (n: NotificationItem) => {
    if (!n.isRead) {
      setAccurateNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
      );
      if (notifications.some((srv) => srv.id === n.id)) {
        apiFetch('/api/notifications/read', {
          method: 'POST',
          body: JSON.stringify({ notificationId: n.id }),
        }).catch(() => {});
        setNotifications((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
        );
      }
    }
    setShowNotifications(false);
    if (n.linkType === 'dm' && n.linkId) {
      setChatInitialThreadKey(`dm:${n.linkId}`);
      setShowChatDrawer(true);
    } else if (n.type === 'group_message' && n.linkId) {
      setChatInitialThreadKey(`group:${n.linkId}`);
      setShowChatDrawer(true);
    } else if (n.linkType === 'dm') {
      setShowChatDrawer(true);
      if (n.linkId) setChatInitialThreadKey(`dm:${n.linkId}`);
    } else if (n.linkType === 'birthdays') {
      openGroupSpace(null);
    } else if (n.linkType === 'plans') {
      if (n.linkId) {
        setSelectedActivityId(n.linkId);
      } else {
        navigatePrimary('home');
      }
    } else if (n.linkType === 'feed') {
      navigatePrimary('explore', 'perks');
    } else if (n.linkType === 'partner') {
      navigatePrimary('explore', 'perks');
    } else if (n.linkType === 'explore') {
      navigatePrimary('explore', 'peers');
    } else if (n.linkType === 'activity' && n.linkId) {
      setSelectedActivityId(n.linkId);
    } else if (n.linkType === 'memory') {
      navigatePrimary('memories');
      if (n.linkId) setPendingMemoryId(n.linkId);
    } else if (n.linkType === 'group') {
      openGroupSpace(n.linkId ?? null);
    } else if (n.linkType === 'connect') {
      navigatePrimary('explore', 'peers');
    }
    await loadWorkspaceData(true);
  };

  const handleEndActivity = async (_activityId: number, memoryId: number) => {
    await loadWorkspaceData(true);
    setEndedMemoryBannerId(memoryId);
    setPendingMemoryId(memoryId);
    navigatePrimary('memories');
  };

  const handleCreditsUpdated = (nextBalance: number) => {
    setUser((prev) => (prev ? { ...prev, creditsBalance: nextBalance } : prev));
  };

  // Global tactile click sound + unlock Web Audio on first gesture for incoming meal call rings
  useEffect(() => {
    const handleUnlock = () => unlockAudioContext();
    const handleGlobalClick = (e: MouseEvent) => {
      unlockAudioContext();
      if (findInteractiveClickElement(e.target)) {
        playClickSound();
      }
    };
    document.addEventListener('pointerdown', handleUnlock, { capture: true, passive: true });
    document.addEventListener('keydown', handleUnlock, { capture: true, passive: true });
    document.addEventListener('click', handleGlobalClick, true);
    return () => {
      document.removeEventListener('pointerdown', handleUnlock, true);
      document.removeEventListener('keydown', handleUnlock, true);
      document.removeEventListener('click', handleGlobalClick, true);
    };
  }, []);

  const combinedNotifications = useMemo(
    () =>
      dedupeNotifications([...accurateNotifications, ...notifications])
        .filter(
          (n) =>
            !dismissedNotifIds.has(n.id) &&
            !dismissedNotifFingerprintsRef.current.has(getNotificationFingerprint(n))
        )
        .slice(0, 40),
    [accurateNotifications, notifications, dismissedNotifIds]
  );

  if (bootLoading) {
    return <BootSplash />;
  }

  if (!user) {
    return <AuthScreen demoAccounts={demoAccounts} onAuthenticated={handleAuthenticated} />;
  }

  if (!user.onboardingCompleted) {
    return (
      <OnboardingFlow
        user={user}
        universities={universities}
        onComplete={(updated) => {
          setUser(updated);
          maybeOfferPasskeyEnrollment(updated, lastAuthMethod ?? 'password');
        }}
      />
    );
  }

  const unreadNotifCount = combinedNotifications.filter((n) => !n.isRead).length;
  const totalUnreadGroupMsgs = groups.reduce((sum, g) => sum + (g.unreadCount || 0), 0);
  const totalChatUnread = dmUnreadCount + totalUnreadGroupMsgs;
  const myGroupIdSet = new Set(groups.map((g) => g.id));
  const ongoingActivities = activities
    .filter(
      (a) =>
        a.status === 'ongoing' &&
        (a.isParticipant || (a.groupId !== null && myGroupIdSet.has(a.groupId)))
    )
    .slice(0, 1);
  const upcomingActivities = activities.filter((a) => isActivityUpcoming(a));

  return (
    <div className="relative min-h-screen bg-[#FAF9F6] text-[#111827] pb-24 md:pb-14 overflow-x-hidden">
      <ParallaxBackdrop />
     

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-[60px] md:h-[72px] bg-[#FAF9F6]/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="h-full max-w-6xl mx-auto px-2.5 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigatePrimary('home')}
            className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D29] rounded-xl shrink-0 min-h-[44px] flex items-center"
          >
            <SocialiseWordmark size="sm" />
          </button>

          {/* Zone 2: Clean 4-Tab Core Navigation (Desktop) */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-7 lg:gap-9">
            {[
              { id: 'home', label: 'Home' },
              { id: 'explore', label: 'Discover' },
              { id: 'memories', label: 'Memories' },
              { id: 'play', label: 'Play' },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigatePrimary(tab.id as PrimaryTab)}
                  className={`min-h-[44px] px-1 py-2 text-[15px] font-semibold transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-slate-900 border-[#FF4D29]'
                      : 'text-slate-500 border-transparent hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Quick Start Plan, Chats, Alerts & Account */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openQuickPlan(null)}
              className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap press-scale"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Start plan</span>
              <span className="sm:hidden">Plan</span>
            </button>

            <button
              type="button"
              aria-label={`Open upcoming plans calendar (${upcomingActivities.length} upcoming)`}
              onClick={() => setShowCalendarModal(true)}
              title="Upcoming Plans Calendar"
              className="relative min-h-[44px] min-w-[44px] px-2 sm:px-3 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 flex items-center justify-center gap-1 text-slate-700 press-scale"
            >
              <Calendar className="h-4 w-4 text-slate-700" />
              {upcomingActivities.length > 0 && (
                <span className="text-[11px] font-bold text-[#FF4D29] tabular-nums">
                  {upcomingActivities.length}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label={`Open chat inbox (${totalChatUnread} unread)`}
              onClick={() => {
                setChatInitialThreadKey(null);
                setShowChatDrawer(true);
              }}
              title="Open Direct & Squad Chats"
              className="relative min-h-[44px] min-w-[44px] px-2 sm:px-3 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 flex items-center justify-center gap-1 sm:gap-1.5 text-slate-700 press-scale"
            >
              <MessageCircle className="h-4 w-4 text-slate-700" />
              {totalChatUnread > 0 && (
                <span className="min-w-[16px] sm:min-w-[18px] h-[16px] sm:h-[18px] px-1 rounded-full bg-[#FF4D29] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {totalChatUnread > 9 ? '9+' : totalChatUnread}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label={`Notifications (${unreadNotifCount} unread)`}
              onClick={() => setShowNotifications(true)}
              className="relative min-h-[44px] min-w-[44px] px-2 sm:px-3 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 flex items-center justify-center gap-1 text-slate-700 press-scale"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifCount > 0 && (
                <span className="text-[11px] sm:text-xs font-bold text-[#FF4D29] tabular-nums">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            {user.isAdmin && (
              <button
                type="button"
                onClick={() => navigatePrimary('explore', 'admin')}
                title="Open Business Ops Admin Console"
                className="min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap press-scale shadow-sm"
              >
                <span>Admin Ops</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Open profile"
              onClick={() => navigatePrimary('profile')}
              className={`min-h-[44px] min-w-[44px] sm:min-w-0 p-1.5 sm:pl-2 sm:pr-3 rounded-xl border flex items-center justify-center sm:gap-2 press-scale transition-colors ${
                activeTab === 'profile'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200/90 bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <Avatar name={user.name} src={user.avatarUrl} size="xs" />
              <span className="hidden sm:inline text-xs font-semibold max-w-[90px] truncate">
                {user.name.split(' ')[0]}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Website Browser Notification Permission Prompt */}
      <NotificationPermissionBanner
        permission={browserNotifPermission}
        onEnable={handleEnableBrowserNotifications}
      />

      {/* Sticky Ongoing Activity Banner visible across ALL screens */}
      {ongoingActivities.length > 0 && (
        <OngoingActivityBar
          ongoingActivities={ongoingActivities}
          students={students}
          connections={connections}
          currentUserId={user.id}
          onOpenActivity={(id) => setSelectedActivityId(id)}
          onEndActivity={handleEndActivity}
          onCancelActivity={async () => {
            await loadWorkspaceData(true);
          }}
          onRefresh={() => loadWorkspaceData(true)}
        />
      )}


      {/* 6-Second Auto-Sliding Side Notification Popups */}
      <NotificationToastStack
        toasts={toasts.map((t) => t.notification)}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((t) => t.notification.id !== id))
        }
        onOpen={(notif) => handleSelectNotification(notif)}
      />

      {/* Incoming Live Meal Call Alert Banner (Sound + Vibrate + Time & Message) */}
      <MealCallAlertBanner
        alert={incomingMealCall}
        onDismiss={() => setIncomingMealCall(null)}
        onOpenGroup={(gId) => openGroupSpace(gId)}
        onOpenDm={(uid) => {
          setChatInitialThreadKey(`dm:${uid}`);
          setShowChatDrawer(true);
        }}
        onReplied={() => loadWorkspaceData(true)}
      />

      {/* Main Content */}
      <main
        className={
          activeTab === 'home'
            ? 'relative z-10'
            : 'relative z-10 max-w-6xl mx-auto px-4 sm:px-8 py-7 sm:py-10'
        }
      >
        <div key={activeTab} className="animate-view-enter">
          {activeTab === 'home' && (
            <HomeCompanionView
              user={user}
              activeLocation={activeLocation}
              weather={weather}
              groups={groups}
              students={students}
              connections={connections}
              ongoingActivities={ongoingActivities}
              upcomingActivities={upcomingActivities}
              initialGroupId={preselectedGroupIdForAi}
              onConsumeInitialGroupId={() => setPreselectedGroupIdForAi(null)}
              decideSessionUpdateTick={decideSessionUpdateTick}
              onOpenLocationPicker={() => setShowLocationPicker(true)}
              onOpenCalendar={() => setShowCalendarModal(true)}
              onOpenMeetingPoint={(gId) => {
                setMeetingPointGroupId(gId ?? null);
                setShowMeetingPointModal(true);
              }}
              onOpenMapDiscovery={() => navigatePrimary('explore', 'perks')}
              onOpenQuickPlan={(prefill) => openQuickPlan(prefill)}
              onOpenActivity={(id) => setSelectedActivityId(id)}
              onOpenMealCall={(target) => setMealCallTarget(target)}
              onOpenExploreTempGroups={() => navigatePrimary('explore', 'peers')}
              onOpenPartnerDeals={() => navigatePrimary('explore', 'perks')}
              onOpenReferral={() => navigatePrimary('profile')}
              onLocationUpdated={(next) => setActiveLocationOverride(next)}
              onOpenChat={(peerId) => {
                setChatInitialThreadKey(`dm:${peerId}`);
                setShowChatDrawer(true);
              }}
              onRefreshWorkspace={() => loadWorkspaceData(true)}
              onShowToast={(msg) =>
                pushSidePopupNotification({
                  id: Date.now(),
                  type: 'activity_invite',
                  title: 'SOCIALISE Companion',
                  body: msg,
                  isRead: false,
                  createdAt: new Date().toISOString(),
                  linkType: 'plans',
                  linkId: null,
                })
              }
            />
          )}

          {activeTab === 'explore' && (
            <ExploreDiscoveryView
              currentUser={user}
              activeLocation={activeLocation}
              subTab={exploreSubTab}
              onSubTabChange={(next) => setExploreSubTab(next)}
              students={students}
              connections={connections}
              discoverGroups={discoverGroups}
              groups={groups}
              dmUnreadCount={dmUnreadCount}
              onOpenLocationPicker={() => setShowLocationPicker(true)}
              onOpenMeetingPoint={() => {
                setMeetingPointGroupId(null);
                setShowMeetingPointModal(true);
              }}
              onOpenPartnerInquiry={() => setShowPartnerInquiryModal(true)}
              onLaunchQuickPlan={(prefill) => openQuickPlan(prefill)}
              onOpenChat={(peerId) => {
                setChatInitialThreadKey(`dm:${peerId}`);
                setShowChatDrawer(true);
              }}
              onViewStudentProfile={(sId) => setSelectedStudentId(sId)}
              onUserUpdated={(updated) => setUser(updated)}
              onCreditsUpdated={handleCreditsUpdated}
              onRefreshWorkspace={() => loadWorkspaceData(true)}
              onGroupJoined={(groupId) => openGroupSpace(groupId)}
              onInviteToPlan={(personId, personName, prefillSpot) => {
                openQuickPlan({
                  title: prefillSpot
                    ? `${prefillSpot} with ${personName.split(' ')[0]}`
                    : `Coffee & Catch-up with ${personName.split(' ')[0]}`,
                  category: 'Cafes',
                  location: prefillSpot || activeLocation.locality || activeLocation.city || 'Nearby Cafe',
                  budgetPerPerson: 150,
                  startNow: true,
                  inviteeIds: [personId],
                });
              }}
              onPlanWithPartner={(offer) =>
                openQuickPlan({
                  title: `${offer.partnerName}: ${offer.discountText}`,
                  category: 'Food',
                  location: offer.location,
                  budgetPerPerson: 150,
                  startNow: false,
                })
              }
              onOpenRefundPolicy={() => setLegalTab('refunds')}
              onHostGameNight={(gId) => {
                openQuickPlan({
                  title: 'Squad Game Night',
                  category: 'Gaming',
                  location: activeLocation.locality || 'Common Lounge',
                  budgetPerPerson: 0,
                  groupId: gId ?? undefined,
                  startNow: false,
                });
              }}
              onShowToast={(msg) =>
                pushSidePopupNotification({
                  id: Date.now(),
                  type: 'activity_invite',
                  title: 'Discover',
                  body: msg,
                  isRead: false,
                  createdAt: new Date().toISOString(),
                  linkType: 'explore',
                  linkId: null,
                })
              }
            />
          )}

          {activeTab === 'memories' && (
            <div className="max-w-6xl mx-auto space-y-8 pb-8">
              <MemoriesView
                myMemories={myMemories}
                groupMemories={groupMemories}
                storyMemories={storyMemories}
                groups={groups}
                loading={dataLoading && myMemories.length === 0}
                initialMemoryId={pendingMemoryId}
                endedMemoryBannerId={endedMemoryBannerId}
                onClearInitialMemory={() => {
                  setPendingMemoryId(null);
                  setEndedMemoryBannerId(null);
                }}
                onOpenStory={(idx) => setActiveStoryIndex(idx)}
                onRefresh={() => loadWorkspaceData(true)}
                onOpenActivity={(id) => setSelectedActivityId(id)}
                onRemixMemory={(mem) =>
                  openQuickPlan({
                    title: `${mem.title} (Remix)`,
                    category: mem.category || 'Cafes',
                    location:
                      mem.location || activeLocation.locality || activeLocation.city || 'Nearby',
                    groupId: mem.groupId ?? undefined,
                    description: mem.caption
                      ? `Remixed from Memory Lane: "${mem.caption}"`
                      : 'Remixed from Memory Lane for another round!',
                    startNow: false,
                  })
                }
                onOpenGroup={(gId) => openGroupSpace(gId)}
              />
            </div>
          )}

          {activeTab === 'play' && (
            <PlayHubView
              currentUser={user}
              groups={groups}
              connections={connections}
              initialGroupId={gamesGroupId}
              onCreditsUpdated={handleCreditsUpdated}
              onHostGameNight={(gId) => {
                openQuickPlan({
                  title: 'Squad Game Night',
                  category: 'Gaming',
                  location: activeLocation.locality || 'Common Lounge',
                  budgetPerPerson: 0,
                  groupId: gId ?? undefined,
                  startNow: false,
                });
              }}
              onShowToast={(msg) =>
                pushSidePopupNotification({
                  id: Date.now(),
                  type: 'activity_invite',
                  title: 'Play Hub',
                  body: msg,
                  isRead: false,
                  createdAt: new Date().toISOString(),
                  linkType: 'feed',
                  linkId: null,
                })
              }
            />
          )}

          {activeTab === 'profile' && (
            <SocialProfileView
              user={user}
              demoAccounts={demoAccounts}
              onUserUpdated={(updated) => setUser(updated)}
              onSwitchDemo={handleSwitchDemo}
              onLogout={handleLogout}
              onOpenCreditsModal={() => setShowCreditsModal(true)}
              onOpenNotifications={() => setShowNotifications(true)}
              onPlanWithPartner={(offer) =>
                openQuickPlan({
                  title: `${offer.partnerName}: ${offer.discountText}`,
                  category: 'Food',
                  location: offer.location,
                  budgetPerPerson: 150,
                  startNow: false,
                })
              }
              onOpenRefundPolicy={() => setLegalTab('refunds')}
              onOpenAdminOps={
                user.isAdmin ? () => navigatePrimary('explore', 'admin') : undefined
              }
              onShowToast={(msg) =>
                pushSidePopupNotification({
                  id: Date.now(),
                  type: 'activity_invite',
                  title: 'Profile Updated',
                  body: msg,
                  isRead: false,
                  createdAt: new Date().toISOString(),
                  linkType: 'connect',
                  linkId: null,
                })
              }
            />
          )}
        </div>
      </main>

      <BusinessFooter
        compact
        onOpenLegal={(tab) => setLegalTab(tab)}
        onOpenPerks={() => navigatePrimary('profile')}
        onOpenPartnerInquiry={() => setShowPartnerInquiryModal(true)}
      />

      {/* Mobile Fixed Bottom Navigation Bar (5 clean tabs, 66px height) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[66px] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center pb-safe"
      >
        {[
          { id: 'home', label: 'Home', Icon: Sparkles, badge: 0 },
          { id: 'explore', label: 'Discover', Icon: Compass, badge: dmUnreadCount },
          { id: 'memories', label: 'Memories', Icon: Camera, badge: 0 },
          { id: 'play', label: 'Play', Icon: Gamepad2, badge: 0 },
          { id: 'profile', label: 'You', Icon: User, badge: 0 },
        ].map(({ id, label, Icon, badge }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigatePrimary(id as PrimaryTab)}
              className={`relative h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors press-scale ${
                active ? 'text-[#FF4D29]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF4D29] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold tracking-tight leading-tight">{label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineBanner />

      {/* Modals & Drawers */}
      {selectedActivityId !== null && (() => {
        const matchedActivity = activities.find((a) => a.id === selectedActivityId) ?? null;
        const snapshotCard =
          matchedActivity?.planCardSnapshot ?? getCachedActivityCardSnapshot(selectedActivityId);
        if (snapshotCard && forceLegacyModalForId !== selectedActivityId) {
          const inferredMode =
            matchedActivity?.maxParticipants === 1
              ? 'just_me'
              : matchedActivity?.openToNewPeople
              ? 'meet_people'
              : 'with_people';
          return (
            <ExperienceDetailModal
              card={snapshotCard}
              currentUser={user}
              mode={inferredMode}
              withWhomLabel={
                inferredMode === 'just_me'
                  ? 'Just You (Solo)'
                  : matchedActivity?.groupName || (inferredMode === 'meet_people' ? 'Meeting New Locals' : 'Your Crew')
              }
              originLat={activeLocation.lat}
              originLng={activeLocation.lng}
              isLockedLive={true}
              onClose={() => {
                setSelectedActivityId(null);
                setForceLegacyModalForId(null);
              }}
              onLockInPlan={() => {
                setForceLegacyModalForId(selectedActivityId);
              }}
            />
          );
        }
        return (
          <ActivityDetailModal
            activityId={selectedActivityId}
            currentUser={user}
            students={students}
            connections={connections}
            onClose={() => {
              setSelectedActivityId(null);
              setForceLegacyModalForId(null);
            }}
            onRefresh={() => loadWorkspaceData(true)}
            onOpenMeetingPoint={() => {
              setMeetingPointGroupId(null);
              setShowMeetingPointModal(true);
            }}
            onNavigateToMemories={(memId) => {
              if (memId) {
                setEndedMemoryBannerId(memId);
                setPendingMemoryId(memId);
              }
              navigatePrimary('memories');
            }}
          />
        );
      })()}

      {activeStoryIndex !== null && storyMemories.length > 0 && (
        <StoryViewerModal
          stories={storyMemories}
          initialIndex={activeStoryIndex}
          currentUserId={user.id}
          onClose={() => setActiveStoryIndex(null)}
          onRefresh={() => loadWorkspaceData(true)}
          onOpenMemory={(memId) => {
            setPendingMemoryId(memId);
            navigatePrimary('memories');
          }}
          onShowToast={(msg) =>
            pushSidePopupNotification({
              id: Date.now(),
              type: 'direct_message',
              title: 'Private DM Sent 💬',
              body: msg,
              isRead: false,
              createdAt: new Date().toISOString(),
              linkType: 'dm',
              linkId: null,
            })
          }
        />
      )}

      {showProfile && (
        <ProfileModal
          user={user}
          universities={universities}
          activities={activities}
          groups={groups}
          demoAccounts={demoAccounts}
          browserNotifPermission={browserNotifPermission}
          onEnableBrowserNotifications={handleEnableBrowserNotifications}
          onClose={() => setShowProfile(false)}
          onUpdated={(updated) => setUser(updated)}
          onSwitchDemo={handleSwitchDemo}
          onLogout={handleLogout}
          onOpenActivity={(id) => setSelectedActivityId(id)}
          onOpenPerksAndBilling={() => navigatePrimary('profile')}
          onOpenCreditsModal={() => setShowCreditsModal(true)}
        />
      )}

      {showCreditsModal && (
        <CreditsModal
          currentUser={user}
          isOpen={showCreditsModal}
          onClose={() => setShowCreditsModal(false)}
          onUserUpdated={(updated) => setUser(updated)}
          onOpenPerksAndBilling={() => navigatePrimary('profile')}
          onOpenRefundPolicy={() => setLegalTab('refunds')}
        />
      )}

      <MealCallModal
        isOpen={mealCallTarget !== undefined}
        groups={groups}
        students={students}
        connections={connections}
        currentUserId={user.id}
        initialGroupId={mealCallTarget?.groupId ?? null}
        initialFriendIds={mealCallTarget?.friendIds ?? []}
        onClose={() => setMealCallTarget(undefined)}
        onSent={async (alert) => {
          await loadWorkspaceData(true);
          pushSidePopupNotification({
            id: Date.now(),
            type: 'meal_call',
            title: `${alert.emoji} Rang ${alert.groupName} for ${alert.mealLabel}!`,
            body: `When: ${alert.whenText} · ${alert.location}`,
            isRead: false,
            createdAt: new Date().toISOString(),
            linkType: alert.isDirect ? 'dm' : 'group',
            linkId: alert.isDirect ? user.id : alert.groupId,
          });
        }}
      />

      {showPasskeyPrompt && (
        <PasskeyEnrollPromptModal
          user={user}
          onSaved={() => {
            setShowPasskeyPrompt(false);
            pushSidePopupNotification({
              id: Date.now(),
              type: 'activity_invite',
              title: 'Face ID / Fingerprint Saved ✓',
              body: 'Next time you can sign in with 1 tap using your passkey.',
              isRead: false,
              createdAt: new Date().toISOString(),
              linkType: 'connect',
              linkId: null,
            });
          }}
          onDismiss={() => {
            markSkippedPasskeyPromptThisSession(user.id);
            setShowPasskeyPrompt(false);
          }}
        />
      )}

      {showNotifications && (
        <NotificationsDrawer
          notifications={combinedNotifications}
          browserNotifPermission={browserNotifPermission}
          onEnableBrowserNotifications={handleEnableBrowserNotifications}
          onClose={() => setShowNotifications(false)}
          onMarkAllRead={handleMarkAllRead}
          onMarkNotificationRead={handleMarkNotificationRead}
          onDismissNotification={handleDismissNotification}
          onClearAllNotifications={handleClearAllNotifications}
          onSelectNotification={handleSelectNotification}
        />
      )}

      <InstagramChatDrawer
        isOpen={showChatDrawer}
        currentUser={user}
        groups={groups}
        initialThreadKey={chatInitialThreadKey}
        latestDmMessage={latestDmMessage}
        latestGroupMessage={latestGroupMessage}
        onClose={() => {
          setShowChatDrawer(false);
          setChatInitialThreadKey(null);
        }}
        onOpenGroupSpace={(groupId) => openGroupSpace(groupId)}
        onOpenActivity={(actId) => {
          setShowChatDrawer(false);
          setSelectedActivityId(actId);
        }}
        onInviteFriendToPlan={(peerId, peerName) => {
          setShowChatDrawer(false);
          openQuickPlan({
            title: `Coffee & Catch-up with ${peerName.split(' ')[0]}`,
            category: 'Cafes',
            location: activeLocation.locality || activeLocation.city || 'Nearby Cafe',
            budgetPerPerson: 150,
            inviteeIds: [peerId],
            startNow: true,
            description: 'Planned via SOCIALISE Direct Chat.',
          });
        }}
        onDmUnreadChange={setDmUnreadCount}
        onRefreshWorkspace={() => loadWorkspaceData(true)}
      />

      <SquadSpaceModal
        isOpen={showSquadSpaceModal}
        currentUser={user}
        myGroups={groups}
        discoverGroups={discoverGroups}
        invitations={groupInvitations}
        students={students}
        connections={connections}
        groupMemories={groupMemories}
        activeGroupId={activeGroupId}
        onSelectGroup={(id) => setActiveGroupId(id)}
        onClose={() => {
          setShowSquadSpaceModal(false);
        }}
        onRefresh={() => loadWorkspaceData(true)}
        onOpenActivity={(id) => {
          setShowSquadSpaceModal(false);
          setShowChatDrawer(false);
          setSelectedActivityId(id);
        }}
        onCreatePlanInGroup={(gId, suggestion) => {
          setShowSquadSpaceModal(false);
          setShowChatDrawer(false);
          openQuickPlan({
            groupId: gId,
            title: suggestion?.title,
            category: suggestion?.category,
            location:
              suggestion?.locationPreference ||
              activeLocation.locality ||
              activeLocation.city ||
              'Nearby',
            budgetPerPerson: suggestion?.estimatedBudget,
            description: suggestion?.description,
          });
        }}
        onRunGroupEngine={(gId) => {
          setShowSquadSpaceModal(false);
          setShowChatDrawer(false);
          setPreselectedGroupIdForAi(gId);
          navigatePrimary('home');
        }}
        onPlayGroupGame={(gId) => {
          setShowSquadSpaceModal(false);
          setShowChatDrawer(false);
          setGamesGroupId(gId);
          navigatePrimary('play');
        }}
        onOpenMealCall={(gId) => {
          setMealCallTarget({ groupId: gId });
        }}
        onOpenMeetingPoint={() => {
          setShowSquadSpaceModal(false);
          setShowChatDrawer(false);
          setMeetingPointGroupId(activeGroupId);
          setShowMeetingPointModal(true);
        }}
      />

      <QuickPlanModal
        isOpen={showQuickPlan}
        currentUser={user}
        activeLocation={activeLocation}
        groups={groups}
        connections={connections}
        prefill={quickPlanPrefill}
        activeOngoingPlan={ongoingActivities[0] ?? null}
        onClose={() => {
          setShowQuickPlan(false);
          setQuickPlanPrefill(null);
        }}
        onCreated={async (created) => {
          await loadWorkspaceData(true);
          if (created) {
            pushSidePopupNotification({
              id: Date.now(),
              type: 'activity_invite',
              title: 'Plan is live',
              body: `${created.title} is now live nearby.`,
              isRead: false,
              createdAt: new Date().toISOString(),
              linkType: 'activity',
              linkId: created.id,
            });
          }
        }}
      />

      {/* Profile Inspector with Connections Count */}
      {selectedStudentId !== null && (
        <StudentProfileModal
          studentId={selectedStudentId}
          currentUser={user}
          isOpen={selectedStudentId !== null}
          onClose={() => setSelectedStudentId(null)}
          onInviteToPlan={(personId, personName, prefillSpot) => {
            setSelectedStudentId(null);
            openQuickPlan({
              title: prefillSpot
                ? `${prefillSpot} with ${personName.split(' ')[0]}`
                : `Coffee with ${personName.split(' ')[0]}`,
              category: 'Cafes',
              location: prefillSpot || activeLocation.locality || activeLocation.city || 'Nearby Cafe',
              budgetPerPerson: 150,
              startNow: true,
              inviteeIds: [personId],
            });
          }}
          onShowToast={(msg) =>
            pushSidePopupNotification({
              id: Date.now(),
              type: 'activity_invite',
              title: 'Connection Update',
              body: msg,
              isRead: false,
              createdAt: new Date().toISOString(),
              linkType: 'connect',
              linkId: null,
            })
          }
        />
      )}

      <LegalSupportModal
        isOpen={legalTab !== null}
        initialTab={legalTab ?? 'terms'}
        defaultName={user.name}
        defaultEmail={user.email}
        onClose={() => setLegalTab(null)}
      />

      <PartnerInquiryModal
        isOpen={showPartnerInquiryModal}
        defaultName={user.name}
        defaultEmail={user.email}
        onClose={() => setShowPartnerInquiryModal(false)}
      />

      <LocationPickerModal
        isOpen={showLocationPicker}
        currentLocation={activeLocation}
        onClose={() => setShowLocationPicker(false)}
        onLocationUpdated={(next: ActiveLocationState) => {
          setActiveLocationOverride(next);
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  locationCity: next.city,
                  locationLocality: next.locality,
                  locationLabel: next.label,
                  locationLat: next.lat,
                  locationLng: next.lng,
                  locationSource: next.source,
                  hideExactLocation: next.hideExactLocation,
                  savedLocations: next.savedLocations,
                }
              : prev
          );
          pushSidePopupNotification({
            id: Date.now(),
            type: 'activity_invite',
            title: 'Location Updated',
            body: `Social Radar switched to ${next.locality}, ${next.city}.`,
            isRead: false,
            createdAt: new Date().toISOString(),
            linkType: 'plans',
            linkId: null,
          });
        }}
      />

      <MeetingPointModal
        isOpen={showMeetingPointModal}
        currentUser={user}
        activeLocation={activeLocation}
        groups={groups}
        connections={connections}
        initialGroupId={meetingPointGroupId}
        onClose={() => setShowMeetingPointModal(false)}
        onSelectMidpointLocation={(loc) => {
          const nextState: ActiveLocationState = {
            ...activeLocation,
            city: loc.city,
            locality: loc.locality,
            label: loc.label,
            lat: loc.lat,
            lng: loc.lng,
            source: 'search',
          };
          setActiveLocationOverride(nextState);
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  locationCity: loc.city,
                  locationLocality: loc.locality,
                  locationLabel: loc.label,
                  locationLat: loc.lat,
                  locationLng: loc.lng,
                  locationSource: 'search',
                }
              : prev
          );
          navigatePrimary('home');
        }}
        onLaunchQuickPlan={(prefill) => openQuickPlan(prefill)}
        onShowToast={(msg) =>
          pushSidePopupNotification({
            id: Date.now(),
            type: 'activity_invite',
            title: 'Smart Meeting Point',
            body: msg,
            isRead: false,
            createdAt: new Date().toISOString(),
            linkType: 'plans',
            linkId: null,
          })
        }
      />

      <UpcomingCalendarModal
        isOpen={showCalendarModal}
        activities={activities}
        onClose={() => setShowCalendarModal(false)}
        onOpenActivity={(id) => setSelectedActivityId(id)}
        onCreatePlanOnDate={(prefill) => openQuickPlan(prefill)}
      />
    </div>
  );
}
