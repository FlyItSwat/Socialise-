import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface NotificationPrefs {
  invites: boolean;
  joinRequests: boolean;
  activityUpdates: boolean;
  polls: boolean;
  memories: boolean;
}

export interface SavedLocationEntry {
  id: string;
  label: string;
  city: string;
  locality: string;
  lat: number;
  lng: number;
  kind: 'home' | 'campus' | 'hangout' | 'custom';
}

export const universities = pgTable('universities', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  city: text('city').notNull(),
  slug: text('slug').notNull().unique(),
  domain: text('domain').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    name: text('name').notNull(),
    username: text('username').notNull().unique(),
    avatarUrl: text('avatar_url'),
    universityId: integer('university_id').references(() => universities.id),
    batch: text('batch').default('Class of 2027').notNull(),
    bio: text('bio').default('').notNull(),
    preferredCategories: jsonb('preferred_categories').$type<string[]>().default([]).notNull(),
    budgetPreference: integer('budget_preference').default(400).notNull(),
    privacyVisibility: text('privacy_visibility').default('campus').notNull(), // 'campus' | 'friends' | 'open'
    hideExactLocation: boolean('hide_exact_location').default(true).notNull(),
    notificationPrefs: jsonb('notification_prefs')
      .$type<NotificationPrefs>()
      .default({
        invites: true,
        joinRequests: true,
        activityUpdates: true,
        polls: true,
        memories: true,
      })
      .notNull(),
    onboardingCompleted: boolean('onboarding_completed').default(false).notNull(),
    isDemo: boolean('is_demo').default(false).notNull(),
    subscriptionTier: text('subscription_tier').default('free').notNull(), // 'free' | 'plus' | 'pro'
    creditsBalance: integer('credits_balance').default(30).notNull(),
    datingOptIn: boolean('dating_opt_in').default(false).notNull(),
    datingGender: text('dating_gender').default('guy').notNull(), // 'guy' | 'girl' | 'non_binary' | 'prefer_not_say'
    datingPreference: text('dating_preference').default('everyone').notNull(), // 'guys' | 'girls' | 'non_binary' | 'everyone'
    datingBio: text('dating_bio').default('').notNull(),
    datingIntent: text('dating_intent').default('coffee_first').notNull(), // 'coffee_first' | 'serious' | 'open_to_see'
    datingShowCampusOnly: boolean('dating_show_campus_only').default(true).notNull(),
    availabilitySlots: jsonb('availability_slots')
      .$type<string[]>()
      .default(['evening', 'weekend'])
      .notNull(),
    locationCity: text('location_city').default('Delhi NCR').notNull(),
    locationLocality: text('location_locality').default('Connaught Place').notNull(),
    locationLabel: text('location_label').default('Connaught Place, Delhi NCR').notNull(),
    locationLat: doublePrecision('location_lat').default(28.6315).notNull(),
    locationLng: doublePrecision('location_lng').default(77.2167).notNull(),
    locationSource: text('location_source').default('manual').notNull(), // 'manual' | 'preset' | 'gps' | 'map_pin'
    savedLocationsJson: jsonb('saved_locations_json').$type<SavedLocationEntry[]>().default([]).notNull(),
    pushToken: text('push_token'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('users_university_idx').on(table.universityId)]
);

export const userInterests = pgTable(
  'user_interests',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    interest: text('interest').notNull(),
  },
  (table) => [uniqueIndex('user_interests_user_interest_uq').on(table.userId, table.interest)]
);

export interface GroupSavedIdea {
  id: string;
  title: string;
  category: string;
  note?: string;
  authorName: string;
}

export const groups = pgTable(
  'groups',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    tagline: text('tagline').default('').notNull(),
    description: text('description').default('').notNull(),
    groupType: text('group_type').default('private').notNull(), // 'private' | 'open' | 'temporary'
    joinPolicy: text('join_policy').default('direct').notNull(), // 'direct' | 'approval'
    avatarUrl: text('avatar_url'),
    coverUrl: text('cover_url'),
    accentColor: text('accent_color').default('#FF4D29').notNull(),
    sharedInterests: jsonb('shared_interests').$type<string[]>().default([]).notNull(),
    savedIdeas: jsonb('saved_ideas').$type<GroupSavedIdea[]>().default([]).notNull(),
    defaultMood: text('default_mood').default('Social').notNull(),
    expiresAt: timestamp('expires_at'),
    isArchived: boolean('is_archived').default(false).notNull(),
    universityId: integer('university_id').references(() => universities.id),
    creatorId: integer('creator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('groups_creator_idx').on(table.creatorId)]
);

export const groupMemberships = pgTable(
  'group_memberships',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').default('member').notNull(), // 'admin' | 'member'
    status: text('status').default('active').notNull(), // 'active' | 'invited' | 'requested'
    mutedNotifications: boolean('muted_notifications').default(false).notNull(),
    lastReadAt: timestamp('last_read_at').defaultNow().notNull(),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('group_memberships_group_user_uq').on(table.groupId, table.userId)]
);

export const groupMessages = pgTable(
  'group_messages',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    content: text('content').notNull(),
    messageType: text('message_type').default('text').notNull(), // 'text' | 'photo' | 'plan_link' | 'poll_share' | 'meal_call'
    imageUrl: text('image_url'),
    linkedActivityId: integer('linked_activity_id'),
    linkedPollId: integer('linked_poll_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('group_messages_group_idx').on(table.groupId)]
);

export const directMessages = pgTable(
  'direct_messages',
  {
    id: serial('id').primaryKey(),
    senderId: integer('sender_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    recipientId: integer('recipient_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    content: text('content').notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('direct_messages_pair_idx').on(table.senderId, table.recipientId),
    index('direct_messages_recipient_unread_idx').on(table.recipientId, table.isRead),
  ]
);

export const activities = pgTable(
  'activities',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull(),
    moodTags: jsonb('mood_tags').$type<string[]>().default([]).notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    time: text('time').notNull(), // HH:MM
    timeSlot: text('time_slot').default('evening').notNull(), // 'morning' | 'afternoon' | 'evening' | 'night'
    location: text('location').notNull(),
    city: text('city'),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    placeId: text('place_id'),
    universityId: integer('university_id').references(() => universities.id),
    budgetPerPerson: integer('budget_per_person').default(0).notNull(),
    maxParticipants: integer('max_participants').default(6).notNull(),
    visibility: text('visibility').default('open_everyone').notNull(), // 'friends_only' | 'open_everyone' | 'friends_and_new'
    joinPolicy: text('join_policy').default('direct').notNull(), // 'direct' | 'approval'
    openToNewPeople: boolean('open_to_new_people').default(true).notNull(),
    isOffCampus: boolean('is_off_campus').default(false).notNull(),
    proposedDates: jsonb('proposed_dates').$type<string[]>().default([]).notNull(),
    status: text('status').default('upcoming').notNull(), // 'ongoing' | 'upcoming' | 'completed' | 'cancelled'
    activityType: text('activity_type').default('hangout').notNull(), // 'hangout' | 'sports' | 'event' | 'game_night'
    skillLevel: text('skill_level'), // 'casual' | 'intermediate' | 'competitive' | null
    partnerOfferId: integer('partner_offer_id'),
    imageUrl: text('image_url'),
    funKitJson: jsonb('fun_kit_json').$type<{
      ashokaSpotDetail: string;
      carryItems: string[];
      makeItFunTips: string[];
    } | null>(),
    organiserId: integer('organiser_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'set null' }),
    startedAt: timestamp('started_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    index('activities_status_idx').on(table.status),
    index('activities_organiser_idx').on(table.organiserId),
    index('activities_university_idx').on(table.universityId),
  ]
);

export const activityParticipants = pgTable(
  'activity_participants',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id')
      .references(() => activities.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').default('participant').notNull(), // 'organiser' | 'participant'
    attendanceStatus: text('attendance_status').default('going').notNull(), // 'going' | 'checked_in' | 'cant_make_it'
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('activity_participants_activity_user_uq').on(table.activityId, table.userId)]
);

export const activityAvailability = pgTable(
  'activity_availability',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id')
      .references(() => activities.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').default('available').notNull(), // 'available' | 'maybe' | 'unavailable'
    selectedDates: jsonb('selected_dates').$type<string[]>().default([]).notNull(),
    note: text('note').default('').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('activity_availability_activity_user_uq').on(table.activityId, table.userId)]
);

export const activityInvitations = pgTable(
  'activity_invitations',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id')
      .references(() => activities.id, { onDelete: 'cascade' })
      .notNull(),
    inviterId: integer('inviter_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    inviteeId: integer('invitee_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').default('pending').notNull(), // 'pending' | 'accepted' | 'declined'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('activity_invitations_activity_invitee_uq').on(table.activityId, table.inviteeId)]
);

export const joinRequests = pgTable(
  'join_requests',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id')
      .references(() => activities.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    message: text('message').default('').notNull(),
    status: text('status').default('pending').notNull(), // 'pending' | 'accepted' | 'rejected'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('join_requests_activity_user_uq').on(table.activityId, table.userId)]
);

export const polls = pgTable(
  'polls',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id').references(() => activities.id, { onDelete: 'cascade' }),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'cascade' }),
    question: text('question').notNull(),
    creatorId: integer('creator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    isConfirmed: boolean('is_confirmed').default(false).notNull(),
    confirmedOptionId: integer('confirmed_option_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('polls_activity_idx').on(table.activityId),
    index('polls_group_idx').on(table.groupId),
  ]
);

export const pollOptions = pgTable(
  'poll_options',
  {
    id: serial('id').primaryKey(),
    pollId: integer('poll_id')
      .references(() => polls.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').notNull(),
  },
  (table) => [index('poll_options_poll_idx').on(table.pollId)]
);

export const pollVotes = pgTable(
  'poll_votes',
  {
    id: serial('id').primaryKey(),
    pollId: integer('poll_id')
      .references(() => polls.id, { onDelete: 'cascade' })
      .notNull(),
    optionId: integer('option_id')
      .references(() => pollOptions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('poll_votes_poll_user_uq').on(table.pollId, table.userId)]
);

export const memories = pgTable(
  'memories',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id')
      .references(() => activities.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    activityDate: text('activity_date').notNull(),
    caption: text('caption').default('').notNull(),
    storyVisibility: text('story_visibility').default('private').notNull(), // 'private' | 'friends' | 'campus'
    storySharedAt: timestamp('story_shared_at'),
    storyExpiresAt: timestamp('story_expires_at'),
    createdById: integer('created_by_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('memories_group_idx').on(table.groupId)]
);

export const memoryPhotos = pgTable(
  'memory_photos',
  {
    id: serial('id').primaryKey(),
    memoryId: integer('memory_id')
      .references(() => memories.id, { onDelete: 'cascade' })
      .notNull(),
    uploaderId: integer('uploader_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    imageUrl: text('image_url').notNull(),
    caption: text('caption').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('memory_photos_memory_idx').on(table.memoryId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    linkType: text('link_type').default('activity').notNull(), // 'activity' | 'group' | 'memory'
    linkId: integer('link_id'),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)]
);

export const userBlocks = pgTable(
  'user_blocks',
  {
    id: serial('id').primaryKey(),
    blockerId: integer('blocker_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    blockedUserId: integer('blocked_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_blocks_pair_uq').on(table.blockerId, table.blockedUserId)]
);

export const contentReports = pgTable('content_reports', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  targetType: text('target_type').notNull(), // 'user' | 'activity' | 'memory_photo'
  targetId: integer('target_id').notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const uploadedImages = pgTable(
  'uploaded_images',
  {
    id: serial('id').primaryKey(),
    ownerUserId: integer('owner_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    scope: text('scope').notNull(), // 'avatar' | 'activity' | 'memory'
    scopeRefId: integer('scope_ref_id'),
    mimeType: text('mime_type').notNull(),
    dataBase64: text('data_base64').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('uploaded_images_owner_idx').on(table.ownerUserId)]
);

export const creditTransactions = pgTable(
  'credit_transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    amount: integer('amount').notNull(),
    kind: text('kind').notNull(), // 'monthly_grant' | 'engine_run' | 'perk_claim' | 'top_up' | 'subscription' | 'activity_reward' | 'dating_boost'
    description: text('description').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('credit_tx_user_idx').on(table.userId)]
);

export const partnerOffers = pgTable('partner_offers', {
  id: serial('id').primaryKey(),
  partnerName: text('partner_name').notNull(),
  category: text('category').notNull(),
  location: text('location').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  discountText: text('discount_text').notNull(),
  creditCost: integer('credit_cost').default(2).notNull(),
  tierRequired: text('tier_required').default('free').notNull(), // 'free' | 'plus' | 'pro'
  promoCodePrefix: text('promo_code_prefix').default('SOCIAL').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const perkRedemptions = pgTable(
  'perk_redemptions',
  {
    id: serial('id').primaryKey(),
    offerId: integer('offer_id')
      .references(() => partnerOffers.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    voucherCode: text('voucher_code').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('perk_redemptions_user_idx').on(table.userId)]
);

export const groupRecommendations = pgTable(
  'group_recommendations',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'cascade' }),
    requesterId: integer('requester_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mood: text('mood').notNull(),
    timeSlot: text('time_slot').notNull(),
    maxBudget: integer('max_budget'),
    memberNames: jsonb('member_names').$type<string[]>().default([]).notNull(),
    recommendationsJson: jsonb('recommendations_json').$type<unknown[]>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('group_recs_requester_idx').on(table.requesterId)]
);

export const socialConnections = pgTable(
  'social_connections',
  {
    id: serial('id').primaryKey(),
    requesterId: integer('requester_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    targetUserId: integer('target_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').default('pending').notNull(), // 'pending' | 'connected'
    note: text('note').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('social_connections_pair_uq').on(table.requesterId, table.targetUserId)]
);

export const datingSwipes = pgTable(
  'dating_swipes',
  {
    id: serial('id').primaryKey(),
    fromUserId: integer('from_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    toUserId: integer('to_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    decision: text('decision').notNull(), // 'like' | 'pass' | 'super_like'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('dating_swipes_pair_uq').on(table.fromUserId, table.toUserId)]
);

export const gameScores = pgTable(
  'game_scores',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    gameKey: text('game_key').notNull(), // 'trivia' | 'pattern_blitz' | 'hot_takes'
    score: integer('score').notNull(),
    detailLabel: text('detail_label').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('game_scores_game_idx').on(table.gameKey, table.score)]
);

export const hotTakeVotes = pgTable(
  'hot_take_votes',
  {
    id: serial('id').primaryKey(),
    promptKey: text('prompt_key').notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    stance: text('stance').notNull(), // 'agree' | 'disagree' | 'spicy'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('hot_take_votes_prompt_user_uq').on(table.promptKey, table.userId)]
);

export const memoryStoryViews = pgTable(
  'memory_story_views',
  {
    id: serial('id').primaryKey(),
    memoryId: integer('memory_id')
      .references(() => memories.id, { onDelete: 'cascade' })
      .notNull(),
    viewerId: integer('viewer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    viewedAt: timestamp('viewed_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('memory_story_views_mem_viewer_uq').on(table.memoryId, table.viewerId)]
);

export const memoryReactions = pgTable(
  'memory_reactions',
  {
    id: serial('id').primaryKey(),
    memoryId: integer('memory_id')
      .references(() => memories.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    emoji: text('emoji').notNull(), // '🔥' | '❤️' | '😂' | '🙌'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('memory_reactions_mem_user_uq').on(table.memoryId, table.userId)]
);

export const groupDecisionFeedback = pgTable(
  'group_decision_feedback',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    suggestionKey: text('suggestion_key').notNull(),
    category: text('category').notNull(),
    isOffCampus: boolean('is_off_campus').default(false).notNull(),
    signal: text('signal').notNull(), // 'launched' | 'planned' | 'completed' | 'skipped'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('group_decision_feedback_group_idx').on(table.groupId),
    index('group_decision_feedback_user_idx').on(table.userId),
  ]
);

export const userPasskeys = pgTable(
  'user_passkeys',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    credentialId: text('credential_id').notNull().unique(),
    publicKeySpki: text('public_key_spki').notNull(),
    alg: integer('alg').notNull(),
    counter: integer('counter').default(0).notNull(),
    transports: jsonb('transports').$type<string[]>().default([]).notNull(),
    deviceLabel: text('device_label').default('Biometric Passkey').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('user_passkeys_user_idx').on(table.userId)]
);

export const billingOrders = pgTable(
  'billing_orders',
  {
    id: serial('id').primaryKey(),
    receiptCode: text('receipt_code').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    orderKind: text('order_kind').notNull(), // 'subscription' | 'credit_pack'
    itemCode: text('item_code').notNull(),
    itemLabel: text('item_label').notNull(),
    subtotalInr: integer('subtotal_inr').default(0).notNull(),
    gstInr: integer('gst_inr').default(0).notNull(),
    totalInr: integer('total_inr').default(0).notNull(),
    creditsGranted: integer('credits_granted').default(0).notNull(),
    paymentMethod: text('payment_method').default('upi').notNull(),
    status: text('status').default('paid').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('billing_orders_user_idx').on(table.userId)]
);

export const businessInquiries = pgTable(
  'business_inquiries',
  {
    id: serial('id').primaryKey(),
    referenceCode: text('reference_code').notNull().unique(),
    inquiryType: text('inquiry_type').notNull(), // 'partner_venue' | 'sponsor_event' | 'campus_launch' | 'support'
    organizationName: text('organization_name').notNull(),
    contactName: text('contact_name').notNull(),
    contactEmail: text('contact_email').notNull(),
    contactPhone: text('contact_phone').default('').notNull(),
    cityOrCampus: text('city_or_campus').default('').notNull(),
    message: text('message').notNull(),
    status: text('status').default('new').notNull(), // 'new' | 'contacted' | 'approved' | 'archived'
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('business_inquiries_status_idx').on(table.status)]
);

export interface DecideSessionConstraints {
  timeSlot: 'morning' | 'afternoon' | 'evening' | 'night' | 'any';
  durationMaxMinutes?: number | null;
  maxBudget: number;
  allowOffCampus: boolean;
  travelScope?: 'campus_only' | 'sonipat_nearby' | 'delhi_ncr' | 'any';
  indoorOutdoor?: 'any' | 'indoor' | 'outdoor';
  energyPreference?: 'any' | 'low' | 'medium' | 'high';
  groupSize?: number;
}

export interface DecideSessionOptionSnapshot {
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
}

export const decideSessions = pgTable(
  'decide_sessions',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'cascade' }),
    creatorId: integer('creator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').default('Squad Decide').notNull(),
    status: text('status').default('collecting').notNull(), // 'collecting' | 'voting' | 'locked' | 'cancelled'
    votingMode: text('voting_mode').default('vote').notNull(), // 'vote' | 'elimination' | 'spin' | 'organiser'
    constraintsJson: jsonb('constraints_json')
      .$type<DecideSessionConstraints>()
      .default({
        timeSlot: 'evening',
        durationMaxMinutes: 120,
        maxBudget: 350,
        allowOffCampus: true,
        travelScope: 'any',
        indoorOutdoor: 'any',
        energyPreference: 'any',
        groupSize: 4,
      })
      .notNull(),
    shortlistJson: jsonb('shortlist_json').$type<DecideSessionOptionSnapshot[]>().default([]).notNull(),
    lockedSuggestionKey: text('locked_suggestion_key'),
    lockedActivityId: integer('locked_activity_id').references(() => activities.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('decide_sessions_group_idx').on(table.groupId),
    index('decide_sessions_creator_idx').on(table.creatorId),
  ]
);

export const decideSessionResponses = pgTable(
  'decide_session_responses',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .references(() => decideSessions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mood: text('mood').default('social').notNull(),
    budgetCap: integer('budget_cap'),
    votedOptionKey: text('voted_option_key'),
    eliminatedOptionKeys: jsonb('eliminated_option_keys').$type<string[]>().default([]).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('decide_session_responses_session_user_uq').on(table.sessionId, table.userId)]
);

export const usersRelations = relations(users, ({ one, many }) => ({
  university: one(universities, {
    fields: [users.universityId],
    references: [universities.id],
  }),
  interests: many(userInterests),
}));

export const userSocialProfiles = pgTable(
  'user_social_profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    favouriteActivities: jsonb('favourite_activities').$type<string[]>().default([]).notNull(),
    preferredSpendingMin: integer('preferred_spending_min').default(0).notNull(),
    preferredSpendingMax: integer('preferred_spending_max').default(400).notNull(),
    preferredGroupSizeMin: integer('preferred_group_size_min').default(2).notNull(),
    preferredGroupSizeMax: integer('preferred_group_size_max').default(6).notNull(),
    socialEnergy: text('social_energy').default('balanced').notNull(), // 'introverted' | 'balanced' | 'extroverted'
    preferredEnvironments: jsonb('preferred_environments').$type<string[]>().default(['outdoors', 'indoors']).notNull(),
    foodPreferences: jsonb('food_preferences').$type<string[]>().default(['cafes', 'street_food']).notNull(),
    competitiveVsRelaxed: text('competitive_vs_relaxed').default('balanced').notNull(), // 'competitive' | 'balanced' | 'relaxed'
    spontaneousVsPlanned: text('spontaneous_vs_planned').default('spontaneous').notNull(), // 'spontaneous' | 'balanced' | 'planned'
    preferredTimes: jsonb('preferred_times').$type<string[]>().default(['evening', 'night']).notNull(),
    opennessToNewPeople: text('openness_to_new_people').default('medium').notNull(), // 'low' | 'medium' | 'high'
    triedActivities: jsonb('tried_activities').$type<string[]>().default([]).notNull(),
    rejectedActivities: jsonb('rejected_activities').$type<string[]>().default([]).notNull(),
    favouriteExperiences: jsonb('favourite_experiences').$type<string[]>().default([]).notNull(),
    personalityTraits: jsonb('personality_traits').$type<string[]>().default([]).notNull(),
    learnedWeightsJson: jsonb('learned_weights_json').$type<Record<string, number>>().default({}).notNull(),
    quietHoursStart: integer('quiet_hours_start').default(1).notNull(), // 0..23
    quietHoursEnd: integer('quiet_hours_end').default(8).notNull(), // 0..23
    nudgeFrequency: text('nudge_frequency').default('balanced').notNull(), // 'off' | 'light' | 'balanced'
    allowMoodSharing: boolean('allow_mood_sharing').default(true).notNull(),
    allowPreferenceMatching: boolean('allow_preference_matching').default(true).notNull(),
    dismissedNudgeKeys: jsonb('dismissed_nudge_keys').$type<string[]>().default([]).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('user_social_profiles_user_idx').on(table.userId)]
);

export const recommendationFeedback = pgTable(
  'recommendation_feedback',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'set null' }),
    suggestionKey: text('suggestion_key').notNull(),
    title: text('title').notNull(),
    category: text('category').notNull(),
    estimatedBudget: integer('estimated_budget').default(0).notNull(),
    isOffCampus: boolean('is_off_campus').default(false).notNull(),
    entryMode: text('entry_mode').default('just_me').notNull(), // 'with_people' | 'meet_people' | 'just_me'
    reason: text('reason').notNull(), // 'loved' | 'not_interested' | 'too_expensive' | 'too_far' | 'not_my_vibe' | 'already_done' | 'suggest_different'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('rec_feedback_user_idx').on(table.userId),
    index('rec_feedback_created_idx').on(table.createdAt),
  ]
);

export const gameRooms = pgTable(
  'game_rooms',
  {
    id: serial('id').primaryKey(),
    roomCode: text('room_code').notNull().unique(),
    hostUserId: integer('host_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'set null' }),
    gameId: text('game_id').notNull(),
    title: text('title').notNull(),
    playersJson: jsonb('players_json').$type<string[]>().default([]).notNull(),
    stateJson: jsonb('state_json').$type<Record<string, unknown>>().default({}).notNull(),
    aiPackJson: jsonb('ai_pack_json').$type<Record<string, unknown> | null>(),
    isAiGenerated: boolean('is_ai_generated').default(false).notNull(),
    status: text('status').default('active').notNull(), // 'active' | 'completed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('game_rooms_host_idx').on(table.hostUserId),
    index('game_rooms_group_idx').on(table.groupId),
  ]
);

export const temporaryActivityGroups = pgTable(
  'temporary_activity_groups',
  {
    id: serial('id').primaryKey(),
    creatorId: integer('creator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    universityId: integer('university_id').references(() => universities.id),
    title: text('title').notNull(),
    activityType: text('activity_type').default('sports').notNull(), // 'sports' | 'games' | 'food' | 'explore' | 'study' | 'music'
    interestTag: text('interest_tag').notNull(),
    skillLevel: text('skill_level').default('beginner').notNull(), // 'beginner' | 'casual' | 'intermediate' | 'any'
    dateTimeLabel: text('date_time_label').notNull(),
    location: text('location').notNull(),
    maxMembers: integer('max_members').default(4).notNull(),
    description: text('description').default('').notNull(),
    openToNewcomers: boolean('open_to_newcomers').default(true).notNull(),
    status: text('status').default('open').notNull(), // 'open' | 'full' | 'closed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('temp_groups_creator_idx').on(table.creatorId),
    index('temp_groups_status_idx').on(table.status),
  ]
);

export const temporaryGroupRequests = pgTable(
  'temporary_group_requests',
  {
    id: serial('id').primaryKey(),
    tempGroupId: integer('temp_group_id')
      .references(() => temporaryActivityGroups.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    note: text('note').default('').notNull(),
    status: text('status').default('pending').notNull(), // 'pending' | 'approved' | 'declined'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('temp_group_requests_group_user_uq').on(table.tempGroupId, table.userId)]
);

export {
  campusPosts,
  campusStories,
  birthdays,
  dailyMoodCheckins,
  campusConfessions,
  partnerRequests,
  campusQuestionAnswers,
  campusPolls,
  campusPollVotes,
  campusChallengeCompletions,
} from './campusExtraSchema.ts';


