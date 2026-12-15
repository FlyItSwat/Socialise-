import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDiscoverSections,
  countUnreadGroupMessages,
  groupMemoriesByMonth,
} from './discoverFeeds';
import { ScoredLiveActivity } from './recommendations';
import { DiscoverGroupItem, GroupItem, MemoryItem, UserProfile } from '../types';

const mockUser: UserProfile = {
  id: 1,
  email: 'ananya@ashoka.edu.in',
  name: 'Ananya',
  username: 'ananya',
  avatarUrl: null,
  universityId: 1,
  universityName: 'Ashoka University',
  batch: 'UG 2027',
  bio: '',
  preferredCategories: ['Food'],
  budgetPreference: 350,
  privacyVisibility: 'open',
  hideExactLocation: true,
  notificationPrefs: {
    invites: true,
    joinRequests: true,
    activityUpdates: true,
    polls: true,
    memories: true,
  },
  onboardingCompleted: true,
  isDemo: true,
  interests: ['Food', 'Sports'],
  subscriptionTier: 'free',
  creditsBalance: 20,
  datingOptIn: false,
  datingGender: 'girl',
  datingPreference: 'everyone',
  datingBio: '',
  datingIntent: 'coffee_first',
  datingShowCampusOnly: true,
  availabilitySlots: ['evening'],
};

test('countUnreadGroupMessages excludes self messages and respects lastReadAt', () => {
  const base = Date.now();
  const unread = countUnreadGroupMessages(
    [
      { userId: 2, createdAt: new Date(base - 60_000) },
      { userId: 1, createdAt: new Date(base + 30_000) }, // own message ignored
      { userId: 3, createdAt: new Date(base + 60_000) }, // unread
    ],
    1,
    new Date(base)
  );
  assert.equal(unread, 1);
});

test('groupMemoriesByMonth buckets memories chronologically by month', () => {
  const mems: MemoryItem[] = [
    {
      id: 1,
      activityId: 10,
      groupId: 1,
      groupName: 'The Roomies',
      title: 'Dhaba Run',
      activityDate: '2026-11-20',
      caption: '',
      participants: [],
      photos: [],
      isMyActivity: true,
    },
    {
      id: 2,
      activityId: 11,
      groupId: 1,
      groupName: 'The Roomies',
      title: 'October Jam',
      activityDate: '2026-10-14',
      caption: '',
      participants: [],
      photos: [],
      isMyActivity: true,
    },
  ];
  const grouped = groupMemoriesByMonth(mems);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].monthKey, '2026-11');
  assert.equal(grouped[1].monthKey, '2026-10');
});

test('buildDiscoverSections segments friendsInterested, openToJoin, and popularCampus', () => {
  const myGroups: GroupItem[] = [
    {
      id: 7,
      name: 'The Roomies',
      tagline: 'Your everyday people.',
      description: '',
      groupType: 'private',
      joinPolicy: 'direct',
      avatarUrl: null,
      coverUrl: null,
      accentColor: '#FF4D29',
      sharedInterests: [],
      savedIdeas: [],
      expiresAt: null,
      isArchived: false,
      universityId: 1,
      universityName: 'Ashoka University',
      creatorId: 1,
      myStatus: 'active',
      myRole: 'admin',
      unreadCount: 0,
      latestUpdate: null,
      members: [
        {
          userId: 2,
          role: 'member',
          status: 'active',
          name: 'Kabir',
          username: 'kabir',
          avatarUrl: null,
          batch: 'UG 2026',
          bio: '',
          interests: [],
        },
      ],
      pendingRequests: [],
      messages: [],
      activities: [],
      groupPolls: [],
    },
  ];

  const acts: ScoredLiveActivity[] = [
    {
      id: 101,
      title: 'Friend Turf Match',
      description: '',
      category: 'Sports',
      moodTags: ['sporty'],
      date: '2026-11-26',
      time: '18:00',
      timeSlot: 'evening',
      location: 'Turf',
      universityId: 1,
      universityName: 'Ashoka University',
      budgetPerPerson: 150,
      maxParticipants: 10,
      participantCount: 6,
      visibility: 'open_everyone',
      joinPolicy: 'direct',
      openToNewPeople: true,
      status: 'upcoming',
      activityType: 'sports',
      imageUrl: null,
      organiserId: 2,
      organiserName: 'Kabir',
      organiserUsername: 'kabir',
      organiserAvatar: null,
      groupId: 7,
      isParticipant: false,
      hasPendingRequest: false,
      hasPendingInvite: false,
      score: 95,
      matchReasons: [],
    },
  ];

  const discoverGroups: DiscoverGroupItem[] = [];
  const res = buildDiscoverSections({
    rankedActivities: acts,
    user: mockUser,
    myGroups,
    discoverGroups,
  });
  assert.equal(res.friendsInterested.length, 1);
  assert.equal(res.openToJoin.length, 1);
  assert.equal(res.popularCampus[0].id, 101);
});
