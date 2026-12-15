import type { NotificationPrefs } from './db/schema.ts';

export interface University {
  id: number;
  name: string;
  shortName: string;
  city: string;
  slug: string;
  domain: string;
}

export interface DemoAccount {
  id: number;
  name: string;
  username: string;
  universityName: string;
  batch: string;
  bio: string;
  avatarUrl: string | null;
}

export interface UserProfile {
  id: number;
  email: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  universityId: number | null;
  universityName: string | null;
  batch: string;
  bio: string;
  preferredCategories: string[];
  budgetPreference: number;
  privacyVisibility: 'campus' | 'friends' | 'open';
  hideExactLocation: boolean;
  notificationPrefs: NotificationPrefs;
  onboardingCompleted: boolean;
  isDemo: boolean;
  interests: string[];
  subscriptionTier: 'free' | 'plus' | 'pro';
  creditsBalance: number;
  datingOptIn: boolean;
  datingGender: 'guy' | 'girl' | 'non_binary' | 'prefer_not_say';
  datingPreference: 'guys' | 'girls' | 'non_binary' | 'everyone';
  datingBio: string;
  datingIntent: 'coffee_first' | 'serious' | 'open_to_see';
  datingShowCampusOnly: boolean;
  availabilitySlots: string[];
  locationCity?: string;
  locationLocality?: string;
  locationLabel?: string;
  locationLat?: number;
  locationLng?: number;
  locationSource?: 'manual' | 'preset' | 'gps' | 'map_pin' | 'search';
  savedLocations?: SavedLocationItem[];
  isAdmin?: boolean;
}

export interface SavedLocationItem {
  id: string;
  label: string;
  city: string;
  locality: string;
  lat: number;
  lng: number;
  kind?: 'home' | 'campus' | 'hangout' | 'custom';
  tag?: 'Campus' | 'Home' | 'Hangout' | 'Custom';
  isDefault?: boolean;
  savedAt?: string;
  source?: 'manual' | 'preset' | 'gps' | 'map_pin' | 'search';
}

export interface ActiveLocationState {
  city: string;
  locality: string;
  label: string;
  lat: number;
  lng: number;
  source: 'manual' | 'preset' | 'gps' | 'map_pin' | 'search';
  hideExactLocation: boolean;
  savedLocations: SavedLocationItem[];
}

export interface WeatherSnapshot {
  temperatureC: number;
  weatherCode: number;
  conditionLabel: string;
  isRainy: boolean;
  isOutdoorFriendly: boolean;
  observedAt: string;
}

export interface NearbyPlaceItem {
  id: string;
  name: string;
  shortAddress: string;
  formattedAddress?: string;
  categoryLabel: string;
  types: string[];
  lat: number;
  lng: number;
  distanceKm: number | null;
  rating: number | null;
  userRatingCount: number | null;
  priceLevel: string | null;
  openNow: boolean | null;
  googleMapsUri: string;
  directionsUri?: string;
  imageUrl?: string | null;
  source: 'google_places';
}

export interface LocationAutocompleteItem {
  id: string;
  label: string;
  city: string;
  locality: string;
  lat?: number;
  lng?: number;
  placeId?: string;
  source: 'google_places' | 'preset';
}

export interface StudentSummary {
  id: number;
  name: string;
  username: string;
  avatarUrl: string | null;
  universityId: number | null;
  universityName: string | null;
  batch: string;
  bio: string;
  interests: string[];
  isDemo: boolean;
}

export interface ActivitySummary {
  id: number;
  title: string;
  description: string;
  category: string;
  moodTags: string[];
  date: string;
  time: string;
  timeSlot: string;
  location: string;
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
  placeId?: string | null;
  distanceKm?: number | null;
  universityId: number | null;
  universityName: string | null;
  budgetPerPerson: number;
  maxParticipants: number;
  participantCount: number;
  visibility: string;
  joinPolicy: string;
  openToNewPeople: boolean;
  isOffCampus?: boolean;
  proposedDates?: string[];
  availabilitySummary?: AvailabilitySummary;
  status: string;
  activityType: 'hangout' | 'sports' | 'event' | 'game_night';
  skillLevel?: string | null;
  partnerOfferId?: number | null;
  imageUrl: string | null;
  funKit?: {
    ashokaSpotDetail: string;
    carryItems: string[];
    makeItFunTips: string[];
    planCardSnapshot?: AdaptiveRecommendationCard | null;
  } | null;
  planCardSnapshot?: AdaptiveRecommendationCard | null;
  startedAt?: string | null;
  participantsPreview?: Array<{
    userId: number;
    name: string;
    avatarUrl: string | null;
  }>;
  organiserId: number;
  organiserName: string;
  organiserUsername: string;
  organiserAvatar: string | null;
  groupId: number | null;
  groupName?: string | null;
  isParticipant: boolean;
  myAttendanceStatus?: 'going' | 'checked_in' | 'cant_make_it' | null;
  checkedInCount?: number;
  hasPendingRequest: boolean;
  hasPendingInvite: boolean;
  pendingInviteId?: number | null;
}

export interface AvailabilityResponseItem {
  userId: number;
  name: string;
  avatarUrl: string | null;
  status: 'available' | 'maybe' | 'unavailable';
  selectedDates: string[];
  note?: string;
}

export interface AvailabilitySummary {
  availableCount: number;
  maybeCount: number;
  unavailableCount: number;
  myStatus: 'available' | 'maybe' | 'unavailable' | null;
  mySelectedDates: string[];
  dateCounts: Record<string, number>;
  responses: AvailabilityResponseItem[];
}

export interface PollOptionItem {
  id: number;
  label: string;
  voteCount: number;
}

export interface PollItem {
  id: number;
  activityId?: number | null;
  groupId?: number | null;
  question: string;
  creatorId: number;
  isConfirmed: boolean;
  confirmedOptionId: number | null;
  totalVotes: number;
  myVoteOptionId: number | null;
  options: PollOptionItem[];
}

export interface ActivityDetail extends ActivitySummary {
  groupName: string | null;
  organiserBatch: string;
  isOrganiser: boolean;
  participants: Array<{
    userId: number;
    role: string;
    attendanceStatus?: 'going' | 'checked_in' | 'cant_make_it' | string;
    name: string;
    username: string;
    avatarUrl: string | null;
    batch: string;
  }>;
  pendingRequests: Array<{
    id: number;
    userId: number;
    name: string;
    username: string;
    batch: string;
    message: string;
    createdAt: string;
  }>;
  polls: PollItem[];
}

export interface GroupSavedIdeaItem {
  id: string;
  title: string;
  category: string;
  note?: string;
  authorName: string;
}

export interface GroupMemberItem {
  userId: number;
  role: 'admin' | 'member' | string;
  status: 'active' | 'invited' | 'requested' | string;
  name: string;
  username: string;
  avatarUrl: string | null;
  batch: string;
  bio: string;
  interests: string[];
  todayMood?: string | null;
}

export interface GroupMessageItem {
  id: number;
  userId: number;
  senderName: string;
  senderAvatar: string | null;
  content: string;
  messageType: 'text' | 'photo' | 'plan_link' | 'poll_share' | 'meal_call';
  imageUrl?: string | null;
  linkedActivityId?: number | null;
  linkedPollId?: number | null;
  createdAt: string;
}

export interface MealCallAlert {
  id: number;
  groupId: number;
  groupName: string;
  isDirect?: boolean;
  callerId: number;
  callerName: string;
  callerAvatar: string | null;
  mealType: 'breakfast' | 'lunch' | 'snacks' | 'dinner' | 'maggi';
  mealLabel: string;
  emoji: string;
  whenText: string;
  location: string;
  message: string;
  createdAt: string;
}

export interface PasskeySummary {
  id: number;
  credentialId: string;
  deviceLabel: string;
  createdAt: string;
}

export interface GroupActivityItem {
  id: number;
  title: string;
  description: string;
  date: string;
  time: string;
  timeSlot: string;
  location: string;
  budgetPerPerson: number;
  maxParticipants: number;
  participantCount: number;
  status: string;
  category: string;
  activityType: string;
  imageUrl: string | null;
  organiserId: number;
  organiserName: string;
  isParticipant: boolean;
}

export interface GroupItem {
  id: number;
  name: string;
  tagline: string;
  description: string;
  groupType: 'private' | 'open' | 'temporary';
  joinPolicy: 'direct' | 'approval';
  avatarUrl: string | null;
  coverUrl: string | null;
  accentColor: string;
  sharedInterests: string[];
  savedIdeas: GroupSavedIdeaItem[];
  defaultMood?: string;
  mutedNotifications?: boolean;
  expiresAt: string | null;
  isArchived: boolean;
  universityId: number | null;
  universityName: string | null;
  creatorId: number;
  myStatus: string;
  myRole: string;
  unreadCount: number;
  latestUpdate: string | null;
  members: GroupMemberItem[];
  pendingRequests: GroupMemberItem[];
  messages: GroupMessageItem[];
  activities: GroupActivityItem[];
  groupPolls: PollItem[];
}

export interface DiscoverGroupItem {
  id: number;
  name: string;
  tagline: string;
  description: string;
  groupType: 'open' | 'temporary';
  joinPolicy: 'direct' | 'approval';
  avatarUrl: string | null;
  coverUrl: string | null;
  accentColor: string;
  sharedInterests: string[];
  universityId: number | null;
  universityName: string | null;
  memberCount: number;
  upcomingCount: number;
  myRequestStatus: 'none' | 'requested' | 'invited';
  sampleMembers: Array<{ userId: number; name: string; avatarUrl: string | null }>;
}

export interface MemoryPhotoItem {
  id: number;
  uploaderId: number;
  uploaderName: string;
  imageUrl: string;
  caption: string;
  canDelete: boolean;
  createdAt: string;
}

export interface LiveActivitySnap {
  id: number;
  uploaderId: number;
  uploaderName: string;
  imageUrl: string;
  caption: string;
  canDelete: boolean;
  createdAt: string;
}

export interface MemoryStoryReactionSummary {
  emoji: string;
  count: number;
}

export interface MemoryStoryViewerItem {
  userId: number;
  name: string;
  username: string;
  avatarUrl: string | null;
  viewedAt: string;
}

export interface MemoryItem {
  id: number;
  activityId: number;
  groupId: number | null;
  groupName: string | null;
  groupAccentColor?: string | null;
  category?: string;
  location?: string;
  budgetPerPerson?: number;
  time?: string;
  title: string;
  activityDate: string;
  caption: string;
  participants: Array<{
    userId: number;
    name: string;
    username: string;
    avatarUrl: string | null;
  }>;
  photos: MemoryPhotoItem[];
  isMyActivity: boolean;
  storyVisibility?: 'private' | 'friends' | 'campus';
  storySharedAt?: string | null;
  storyExpiresAt?: string | null;
  isStoryActive?: boolean;
  hasViewedStory?: boolean;
  storyCreatorId?: number;
  storyCreatorName?: string;
  storyCreatorUsername?: string;
  storyCreatorAvatar?: string | null;
  reactionCounts?: MemoryStoryReactionSummary[];
  myReaction?: string | null;
  storyViews?: MemoryStoryViewerItem[];
  storyViewCount?: number;
}

export interface GroupDecisionSignalItem {
  id?: number;
  groupId: number | null;
  suggestionKey: string;
  category: string;
  isOffCampus: boolean;
  signal: 'launched' | 'planned' | 'completed' | 'skipped';
  createdAt?: string;
}

export interface GroupMemoriesBundle {
  groupId: number;
  groupName: string;
  description: string;
  accentColor?: string;
  memories: MemoryItem[];
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  body: string;
  linkType: string;
  linkId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface PartnerOfferItem {
  id: number;
  partnerName: string;
  category: string;
  location: string;
  title: string;
  description: string;
  discountText: string;
  creditCost: number;
  tierRequired: 'free' | 'plus' | 'pro';
  promoCodePrefix: string;
  claimedCode?: string | null;
}

export interface CreditTransactionItem {
  id: number;
  amount: number;
  kind: string;
  description: string;
  createdAt: string;
}

export interface BillingOrderItem {
  id: number;
  receiptCode: string;
  userId: number;
  orderKind: 'subscription' | 'credit_pack' | string;
  itemCode: string;
  itemLabel: string;
  subtotalInr: number;
  gstInr: number;
  totalInr: number;
  creditsGranted: number;
  paymentMethod: 'upi' | 'card' | 'netbanking' | 'campus_wallet' | string;
  status: string;
  createdAt: string;
}

export interface BusinessInquiryItem {
  id: number;
  referenceCode: string;
  inquiryType: 'partner_venue' | 'sponsor_event' | 'campus_launch' | 'support' | string;
  organizationName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  cityOrCampus: string;
  message: string;
  status: 'new' | 'contacted' | 'approved' | 'archived' | string;
  userId: number | null;
  createdAt: string;
}

export interface PublicBusinessOverview {
  stats: {
    verifiedStudents: number;
    activePlans: number;
    activeGroups: number;
    activePartners: number;
  };
  partnerOffers: PartnerOfferItem[];
  plans: Array<{
    id: 'free' | 'plus' | 'pro';
    name: string;
    monthlyPriceInr: number;
    monthlyCredits: number;
    groupEngineCost: number;
    tagline: string;
    perks: string[];
  }>;
  creditPacks: Array<{
    id: string;
    credits: number;
    priceInr: number;
    label: string;
  }>;
}

export interface AdminBusinessOverview {
  metrics: {
    totalStudents: number;
    plusSubscribers: number;
    proSubscribers: number;
    mrrInr: number;
    totalRevenueInr: number;
    totalRedemptions: number;
    openInquiries: number;
  };
  inquiries: BusinessInquiryItem[];
  recentOrders: Array<BillingOrderItem & { customerName?: string; customerEmail?: string }>;
  partnerOffers: Array<PartnerOfferItem & { isActive: boolean }>;
}

export interface ConnectionCandidate {
  id: number;
  name: string;
  username: string;
  avatarUrl: string | null;
  universityId: number | null;
  universityName: string | null;
  batch: string;
  bio: string;
  interests: string[];
  sharedInterests: string[];
  connectionStatus: 'none' | 'pending_sent' | 'pending_received' | 'connected';
  connectionId?: number | null;
  mutualCount?: number;
  sharedGroups?: string[];
  todayMood?: DailyVibeType | null;
  todayMoodNote?: string;
  liveActivityId?: number | null;
  liveActivityTitle?: string | null;
  privacyVisibility?: 'open' | 'campus' | 'friends';
}

export interface FriendLiveLocationItem {
  id: number;
  name: string;
  username: string;
  avatarUrl: string | null;
  batch: string;
  locationCity: string;
  locationLocality: string;
  locationLabel: string;
  locationLat: number;
  locationLng: number;
  locationSource: string;
  todayMood?: DailyVibeType | null;
  todayMoodNote?: string | null;
  currentActivity?: {
    id: number;
    title: string;
    category: string;
    status: string;
  } | null;
  isFriend: boolean;
  distanceKm: number;
  lastActiveMinutesAgo: number;
}

export interface DatingCandidate {
  id: number;
  name: string;
  username: string;
  avatarUrl: string | null;
  universityName: string | null;
  batch: string;
  datingBio: string;
  datingIntent: string;
  interests: string[];
  sharedInterests: string[];
  myDecision: 'like' | 'pass' | 'super_like' | null;
  isMutualMatch: boolean;
}

export interface GameLeaderboardEntry {
  id: number;
  userId: number;
  userName: string;
  universityName: string | null;
  gameKey: string;
  score: number;
  detailLabel: string;
  createdAt: string;
}

export interface HotTakeSummary {
  key: string;
  category: string;
  statement: string;
  counts: { agree: number; disagree: number; spicy: number };
  myStance: 'agree' | 'disagree' | 'spicy' | null;
}

export interface DirectMessageItem {
  id: number;
  senderId: number;
  recipientId: number;
  content: string;
  isRead: boolean;
  createdAt: string;
}

export interface DirectConversationSummary {
  peerId: number;
  name: string;
  username: string;
  avatarUrl: string | null;
  batch: string;
  universityName: string | null;
  connectionStatus: 'none' | 'pending_sent' | 'pending_received' | 'connected';
  lastMessage: string | null;
  lastMessageAt: string | null;
  lastMessageSenderId: number | null;
  unreadCount: number;
}

export interface CampusPostComment {
  id: string;
  userId: number;
  userName: string;
  userAvatarUrl: string | null;
  content: string;
  createdAt: string;
}

export interface CampusPostItem {
  id: string;
  authorId: number;
  authorName: string;
  authorUsername: string;
  authorAvatarUrl: string | null;
  authorBatch: string;
  location: string;
  imageUrl: string;
  caption: string;
  hashtags: string[];
  likesCount: number;
  hasLiked: boolean;
  likedByPreview: string[];
  commentsCount: number;
  comments: CampusPostComment[];
  createdAt: string;
}

export interface GeneralStoryItem {
  id: string;
  authorId: number;
  authorName: string;
  authorUsername: string;
  authorAvatarUrl: string | null;
  authorBatch: string;
  imageUrl: string;
  caption: string;
  location: string;
  createdAt: string;
  expiresAt: string;
  viewCount: number;
  hasViewed: boolean;
}

export interface BirthdayItem {
  id: string;
  userId: number;
  personName: string;
  birthDate: string; // YYYY-MM-DD
  relation: string;
  giftNote: string;
  createdAt: string;
}

export type DailyVibeType =
  | 'Bored'
  | 'Hungry'
  | 'Adventurous'
  | 'Social'
  | 'Lazy'
  | 'Competitive'
  | 'Want to meet people';

export interface DailyMoodItem {
  id: number;
  userId: number;
  mood: DailyVibeType;
  note: string;
  date: string;
  createdAt: string;
}

export interface DailyMoodPeerItem {
  userId: number;
  name: string;
  username: string;
  avatarUrl: string | null;
  batch: string;
  mood: DailyVibeType;
  note: string;
  sharedInterests?: string[];
  connectionStatus?: 'none' | 'pending_sent' | 'pending_received' | 'connected';
  createdAt: string;
}

export interface VibeActivitySuggestion {
  id: string;
  title: string;
  category: string;
  location: string;
  timeSlot: string;
  description: string;
  mood: DailyVibeType;
  estimatedBudget?: number;
  imageUrl?: string;
}

export interface DailyMoodState {
  myCheckin: DailyMoodItem | null;
  todayDate: string;
  selectedMood?: DailyVibeType;
  peersWithVibe: DailyMoodPeerItem[];
  allPeersToday: DailyMoodPeerItem[];
  suggestions: VibeActivitySuggestion[];
  matchingPlans?: ActivitySummary[];
  matchingPartnerRequests?: PartnerRequestItem[];
}

export interface CampusConfessionComment {
  id: string;
  alias: string;
  content: string;
  createdAt: string;
}

export interface CampusConfessionItem {
  id: number;
  content: string;
  alias: string;
  category: 'Crush' | 'Academics' | 'Mess Food' | 'Hostel' | 'Campus Life' | 'Random';
  targetUserId: number | null;
  targetUserName?: string | null;
  targetUserAvatarUrl?: string | null;
  isPrivate: boolean;
  likesCount: number;
  hasLiked: boolean;
  reactions: Record<string, number>;
  myReaction: string | null;
  commentsCount: number;
  comments: CampusConfessionComment[];
  createdAt: string;
  isMine: boolean;
}

export type PartnerCategory = 'gym' | 'football' | 'studying' | 'eating' | 'badminton' | 'gaming' | 'other';

export interface PartnerRequestItem {
  id: number;
  creatorId: number;
  creatorName: string;
  creatorUsername: string;
  creatorAvatarUrl: string | null;
  creatorBatch: string;
  activityCategory: PartnerCategory;
  title: string;
  description: string;
  location: string;
  timeSlot: string;
  date: string;
  spotsTotal: number;
  spotsTaken: number;
  hasJoined: boolean;
  isCreator: boolean;
  joinedUsers: Array<{
    userId: number;
    name: string;
    avatarUrl: string | null;
    batch: string;
  }>;
  status: 'open' | 'matched' | 'completed';
  createdAt: string;
}

export interface CampusQuestionAnswerItem {
  id: number;
  userId: number | null;
  authorName: string;
  authorAvatarUrl: string | null;
  authorBatch: string | null;
  isAnonymous: boolean;
  answerText: string;
  likesCount: number;
  hasLiked: boolean;
  isMine: boolean;
  createdAt: string;
}

export interface CampusDailyQuestionState {
  questionKey: string;
  questionText: string;
  date: string;
  answers: CampusQuestionAnswerItem[];
  myAnswer: CampusQuestionAnswerItem | null;
}

export interface CampusPollOptionItem {
  id: string;
  label: string;
  voteCount: number;
}

export interface CampusPollItem {
  id: number;
  creatorName: string;
  question: string;
  category: string;
  options: CampusPollOptionItem[];
  totalVotes: number;
  myOptionId: string | null;
  createdAt: string;
}

export interface CampusChallengeCompletionItem {
  id: number;
  userId: number;
  userName: string;
  userAvatarUrl: string | null;
  note: string;
  withNames: string;
  createdAt: string;
}

export interface CampusChallengeItem {
  key: string;
  title: string;
  description: string;
  spot: string;
  category: string;
  completionsCount: number;
  completedByMe: boolean;
  recentCompletions: CampusChallengeCompletionItem[];
}

export interface WeeklyHighlightsSummary {
  plansCreatedThisWeek: number;
  activeParticipantsThisWeek: number;
  topCampusSpot: string | null;
  hotTakeVotesThisWeek: number;
  pollVotesThisWeek: number;
  challengesCompletedThisWeek: number;
  moodCheckinsToday: number;
  hasRealActivity: boolean;
}

export interface FriendLiveActivityItem {
  userId: number;
  name: string;
  username: string;
  avatarUrl: string | null;
  batch: string;
  mood: DailyVibeType | null;
  moodNote: string;
  activePlanId: number | null;
  activePlanTitle: string | null;
  activePlanTime: string | null;
  activePlanStatus: string | null;
}

export interface PulseHomeData {
  todayDate: string;
  happeningNow: ActivitySummary[];
  comingUpSoon: ActivitySummary[];
  friendsActivity: FriendLiveActivityItem[];
  dailyQuestion: CampusDailyQuestionState;
  featuredHotTake: HotTakeSummary | null;
  campusPolls: CampusPollItem[];
  openPartnerRequests: PartnerRequestItem[];
  weeklyHighlights: WeeklyHighlightsSummary;
  moodCounts: Record<string, number>;
}

export interface DecideSessionResponseItem {
  userId: number;
  name: string;
  avatarUrl: string | null;
  mood: string;
  budgetCap: number | null;
  votedOptionKey: string | null;
  eliminatedOptionKeys: string[];
  updatedAt: string;
}

export interface DecideSessionOptionItem {
  key: string;
  title: string;
  category: string;
  location: string;
  estimatedBudget: number;
  durationMinutes?: number;
  energyLevel?: string;
  indoorOrOutdoor?: string;
  requiresBooking?: boolean;
  isOffCampus: boolean;
  reasons?: string[];
  practicalNotes?: string;
  voteCount?: number;
  eliminatedCount?: number;
}

export interface DecideSessionItem {
  id: number;
  groupId: number | null;
  groupName: string | null;
  creatorId: number;
  creatorName: string;
  title: string;
  status: 'collecting' | 'voting' | 'locked' | 'cancelled';
  votingMode: 'vote' | 'elimination' | 'spin' | 'organiser';
  constraints: {
    timeSlot: 'morning' | 'afternoon' | 'evening' | 'night' | 'any';
    durationMaxMinutes?: number | null;
    maxBudget: number;
    allowOffCampus: boolean;
    travelScope?: 'campus_only' | 'sonipat_nearby' | 'delhi_ncr' | 'any';
    indoorOutdoor?: 'any' | 'indoor' | 'outdoor';
    energyPreference?: 'any' | 'low' | 'medium' | 'high';
    groupSize?: number;
  };
  shortlist: DecideSessionOptionItem[];
  responses: DecideSessionResponseItem[];
  lockedSuggestionKey: string | null;
  lockedActivityId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SpontaneousPickItem {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string;
  estimatedBudget: number;
  durationLabel: string;
  durationMinutes: number;
  idealGroupSize: string;
  isOffCampus: boolean;
  imageUrl: string;
  whyItFits: string;
  spotTip: string;
  carryItems: string[];
  makeItFunTips: string[];
  moodTags: string[];
}

export interface SpontaneousResponse {
  engine: 'gemini' | 'ml_signals';
  contextSummary: string;
  topPick: SpontaneousPickItem;
  alternatives: SpontaneousPickItem[];
  parsedIntent?: {
    mood: string;
    budgetCap: number | null;
    groupSize: number;
    travelScope: 'campus_only' | 'sonipat_nearby' | 'delhi_ncr' | 'any';
  };
}

export type HomeEntryMode = 'with_people' | 'meet_people' | 'just_me';

export type RecommendationFeedbackReason =
  | 'loved'
  | 'not_interested'
  | 'too_expensive'
  | 'too_far'
  | 'not_my_vibe'
  | 'already_done'
  | 'suggest_different';

export type SocialEnergyType = 'introverted' | 'balanced' | 'extroverted';
export type CompetitiveStyleType = 'competitive' | 'balanced' | 'relaxed';
export type SpontaneousStyleType = 'spontaneous' | 'balanced' | 'planned';
export type OpennessLevel = 'low' | 'medium' | 'high';
export type NudgeFrequency = 'off' | 'light' | 'balanced';

export interface SocialIntelligenceProfile {
  userId: number;
  interests: string[];
  favouriteActivities: string[];
  preferredSpendingMin: number;
  preferredSpendingMax: number;
  preferredGroupSizeMin: number;
  preferredGroupSizeMax: number;
  socialEnergy: SocialEnergyType;
  preferredEnvironments: string[];
  foodPreferences: string[];
  competitiveVsRelaxed: CompetitiveStyleType;
  spontaneousVsPlanned: SpontaneousStyleType;
  preferredTimes: string[];
  opennessToNewPeople: OpennessLevel;
  triedActivities: string[];
  rejectedActivities: string[];
  favouriteExperiences: string[];
  personalityTraits: string[];
  learnedWeights: Record<string, number>;
  quietHoursStart: number;
  quietHoursEnd: number;
  nudgeFrequency: NudgeFrequency;
  allowMoodSharing: boolean;
  allowPreferenceMatching: boolean;
  dismissedNudgeKeys: string[];
  updatedAt?: string;
}

export interface RecommendationLogicReason {
  factor: string;
  detail: string;
}

export interface ItineraryStep {
  time: string;
  stepTitle: string;
  stepDescription: string;
}

export interface CostBreakdown {
  perPerson: number;
  groupTotal: number;
  note?: string;
}

export type ExperienceFormat =
  | 'curated'
  | 'mystery_meetup'
  | 'city_quest'
  | 'random_roulette'
  | 'break_the_ice'
  | 'anti_plan'
  | 'local_secrets'
  | 'surprise';

export type ExperienceCardRole = 'best_fit' | 'budget_friendly' | 'unexpected_pick';

export type RegenerateRefinement =
  | 'less_expensive'
  | 'more_adventurous'
  | 'closer_to_us'
  | 'no_restaurants'
  | 'never_done';

export interface BackupVenueInfo {
  name: string;
  address: string;
  category?: string;
  reason: string;
  estimatedBudget?: number;
  openNow?: boolean | null;
}

export interface ParsedPlanningIntent {
  rawPrompt: string;
  groupSize: number | null;
  budgetMax: number | null;
  durationMinutes: number | null;
  scheduleMode: 'now' | 'later_today' | 'tonight' | 'weekend' | null;
  indoorOutdoor: 'any' | 'indoor' | 'outdoor' | null;
  excludedCategories: string[];
  desiredVibe: string | null;
  desiredFormat: ExperienceFormat | null;
  targetLocationQuery?: string | null;
  resolvedLocation?: {
    city: string;
    locality: string;
    label: string;
    lat: number;
    lng: number;
    source: 'search';
  } | null;
  understoodChips: string[];
  clarifyingQuestion: string | null;
  quickReplies: string[];
}

export interface GroupCompromiseMember {
  userId?: number;
  name: string;
  mood?: string;
  budgetMax?: number | null;
  interests?: string[];
  dislikes?: string[];
  dealbreakers?: string[];
  indoorOutdoor?: 'any' | 'indoor' | 'outdoor';
}

export interface GroupCompromiseReport {
  effectiveBudgetCap: number | null;
  sharedInterests: string[];
  hardExclusions: string[];
  requiredSetting: 'any' | 'indoor' | 'outdoor';
  conflictSummary: string;
  compromiseStrategy: string;
}

export interface FitScoreBreakdown {
  overall: number;
  groupMatch: number;
  budget: number;
  time: number;
  travel: number;
  novelty: number;
  reliability: number;
}

export interface AdaptiveRecommendationCard {
  id: string;
  suggestionKey: string;
  title: string;
  description: string;
  category: string;
  location: string;
  estimatedBudget: number;
  durationMinutes: number;
  suggestedTimeSlot: 'morning' | 'afternoon' | 'evening' | 'night';
  isOffCampus: boolean;
  moodTags: string[];
  whyItFits: string;
  whatMakesItDifferent?: string;
  cardRole?: ExperienceCardRole;
  roleLabel?: string;
  backupVenue?: BackupVenueInfo;
  priceConfidence?: 'estimated' | 'confirmed';
  bookingStatus?: 'suggested_unconfirmed' | 'reservation_recommended' | 'walk_in';
  contactOrBookingUri?: string;
  experienceFormat?: ExperienceFormat;
  fitScoreBreakdown?: FitScoreBreakdown;
  negotiationNote?: string;
  logicReasons?: RecommendationLogicReason[];
  imageUrl?: string | null;
  starterTip: string;
  bestWindow: string;
  idealGroupSize: string;
  source: 'curated' | 'live_activity' | 'temp_group' | 'ai_custom' | 'google_place';
  liveActivityId?: number;
  tempGroupId?: number;
  placeId?: string;
  lat?: number;
  lng?: number;
  distanceKm?: number | null;
  travelMinutes?: number | null;
  googleMapsUri?: string;
  directionsUri?: string;
  myFeedback?: RecommendationFeedbackReason | null;
  exactVenue?: string;
  exactAddress?: string;
  comboSummary?: string;
  comboPartA?: string;
  comboPartB?: string;
  venuePerkLabel?: string;
  detailedItinerary?: ItineraryStep[];
  actionPointers?: string[];
  whatToDo?: string;
  whatToOrder?: string;
  insiderTip?: string;
  transitTips?: string;
  costBreakdown?: CostBreakdown;
  verifiedSourceLabel?: string;
  scheduleMode?: 'now' | 'later_today' | 'tonight' | 'weekend';
  travelRequirement?: string;
  involveOthersOption?: string;
  sideQuestChallenge?: {
    title: string;
    description: string;
    missions: string[];
    secretTask?: string;
  };
  suggestedGameId?: string;
  venueRating?: number | null;
  openNow?: boolean | null;
  webSources?: Array<{ title: string; url: string }>;
  placeOverview?: string;
  experienceLens?: 'curated' | 'anti_plan' | 'local_secrets' | 'surprise';
  surpriseClues?: {
    directionHint: string;
    neighborhoodHint: string;
    commuteWarmup: string;
    unlockPrompt: string;
    encoreTwist: string;
  };
}

export interface MultiplayerGameRecommendation {
  gameId: string;
  title: string;
  tagline: string;
  playersLabel: string;
  durationLabel: string;
  category: 'party' | 'deduction_quiz' | 'arcade';
  matchReason: string;
  suggestedRoster: string[];
  suggestedGroupId: number | null;
  suggestedGroupName: string | null;
  comboTwist: string;
  score: number;
}

export interface BehaviouralNudgeItem {
  key: string;
  kind:
    | 'decision_paralysis'
    | 'inactive_squad'
    | 'shared_interest'
    | 'newcomer_welcome'
    | 'group_compromise'
    | 'novelty'
    | 'free_window';
  title: string;
  body: string;
  ctaLabel: string;
  ctaMode: HomeEntryMode;
  ctaPrompt?: string;
  targetGroupId?: number | null;
  targetFriendId?: number | null;
}

export interface FriendCompatibilityInsight {
  friendId: number;
  friendName: string;
  sharedInterests: string[];
  sharedHangoutsCount: number;
  compatibilityScore: number;
  summaryLine: string;
}

export interface SquadChemistrySummary {
  groupId: number;
  groupName: string;
  sharedInterests: string[];
  favouriteActivities: string[];
  averageBudget: number;
  typicalGroupSize: number;
  preferredEnergy: string;
  hangoutsCompleted: number;
  gamesPlayed: number;
  challengesCompleted: number;
  memoriesCreated: number;
  topPastHangouts: string[];
  avoidedCategories: string[];
  nextNewSuggestion: {
    title: string;
    category: string;
    reason: string;
  };
}

export interface TemporaryGroupMemberPreview {
  userId: number;
  name: string;
  avatarUrl: string | null;
  batch: string;
  note?: string;
  status: 'pending' | 'approved' | 'declined';
}

export interface TemporaryActivityGroupItem {
  id: number;
  creatorId: number;
  creatorName: string;
  creatorAvatarUrl: string | null;
  creatorBatch: string;
  title: string;
  activityType: string;
  interestTag: string;
  skillLevel: 'beginner' | 'casual' | 'intermediate' | 'any';
  dateTimeLabel: string;
  location: string;
  maxMembers: number;
  approvedCount: number;
  description: string;
  openToNewcomers: boolean;
  status: 'open' | 'full' | 'closed';
  isCreator: boolean;
  myRequestStatus: 'none' | 'pending' | 'approved' | 'declined';
  approvedMembers: TemporaryGroupMemberPreview[];
  pendingRequests: TemporaryGroupMemberPreview[];
  createdAt: string;
}

export interface GameRoomItem {
  id: number;
  roomCode: string;
  hostUserId: number;
  hostName: string;
  groupId: number | null;
  gameId: string;
  title: string;
  players: string[];
  state: Record<string, unknown>;
  aiPack: Record<string, unknown> | null;
  isAiGenerated: boolean;
  status: 'active' | 'completed';
  createdAt: string;
}

export interface SocialAchievementBadge {
  key: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressCurrent: number;
  progressTarget: number;
}

export interface SocialWrappedSummary {
  periodLabel: string;
  activitiesTriedCount: number;
  newPeopleMetCount: number;
  gamesPlayedCount: number;
  challengesCompletedCount: number;
  memoriesCreatedCount: number;
  topSquadName: string | null;
  newInterestsDiscovered: string[];
  favouriteExperiences: string[];
  recommendedNextWeek: Array<{
    title: string;
    category: string;
    whyItFits: string;
  }>;
  badges: SocialAchievementBadge[];
}

