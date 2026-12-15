import { boolean, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './schema.ts';

export const campusPosts = pgTable(
  'campus_posts',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    location: text('location').default('📍 Selected Spot').notNull(),
    imageUrl: text('image_url').default('').notNull(),
    caption: text('caption').default('').notNull(),
    hashtags: jsonb('hashtags').$type<string[]>().default([]).notNull(),
    likedUserIds: jsonb('liked_user_ids').$type<number[]>().default([]).notNull(),
    commentsJson: jsonb('comments_json').$type<Array<{
      id: string;
      userId: number;
      userName: string;
      userAvatarUrl: string | null;
      content: string;
      createdAt: string;
    }>>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('campus_posts_author_idx').on(table.authorId)]
);

export const campusStories = pgTable(
  'campus_stories',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    imageUrl: text('image_url').notNull(),
    caption: text('caption').default('').notNull(),
    location: text('location').default('📍 Selected Spot').notNull(),
    viewedUserIds: jsonb('viewed_user_ids').$type<number[]>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
  },
  (table) => [index('campus_stories_expires_idx').on(table.expiresAt)]
);

export const birthdays = pgTable(
  'birthdays',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    personName: text('person_name').notNull(),
    birthDate: text('birth_date').notNull(), // YYYY-MM-DD
    relation: text('relation').default('Close Friend').notNull(),
    giftNote: text('gift_note').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('birthdays_user_idx').on(table.userId)]
);

export const dailyMoodCheckins = pgTable(
  'daily_mood_checkins',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mood: text('mood').notNull(), // 'Bored' | 'Hungry' | 'Social' | 'Productive' | 'Adventurous' | 'Chill'
    note: text('note').default('').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('daily_mood_user_idx').on(table.userId),
    index('daily_mood_date_idx').on(table.date),
  ]
);

export const campusConfessions = pgTable(
  'campus_confessions',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    targetUserId: integer('target_user_id').references(() => users.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    alias: text('alias').default('Anonymous Peer').notNull(),
    category: text('category').default('Campus Life').notNull(), // 'Crush' | 'Academics' | 'Mess Food' | 'Hostel' | 'Campus Life' | 'Random'
    likesCount: integer('likes_count').default(0).notNull(),
    likedUserIds: jsonb('liked_user_ids').$type<number[]>().default([]).notNull(),
    reactionsJson: jsonb('reactions_json').$type<Record<string, number>>().default({}).notNull(),
    commentsJson: jsonb('comments_json').$type<Array<{
      id: string;
      alias: string;
      content: string;
      createdAt: string;
    }>>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('confessions_category_idx').on(table.category),
    index('confessions_created_idx').on(table.createdAt),
    index('confessions_target_idx').on(table.targetUserId),
  ]
);

export const partnerRequests = pgTable(
  'partner_requests',
  {
    id: serial('id').primaryKey(),
    creatorId: integer('creator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    activityCategory: text('activity_category').notNull(), // 'gym' | 'football' | 'studying' | 'eating' | 'badminton' | 'gaming' | 'other'
    title: text('title').notNull(),
    description: text('description').default('').notNull(),
    location: text('location').default('📍 Selected Spot').notNull(),
    timeSlot: text('time_slot').default('Today').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    spotsTotal: integer('spots_total').default(1).notNull(),
    joinedUserIds: jsonb('joined_user_ids').$type<number[]>().default([]).notNull(),
    status: text('status').default('open').notNull(), // 'open' | 'matched' | 'completed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('partner_category_idx').on(table.activityCategory),
    index('partner_status_idx').on(table.status),
  ]
);

export const campusQuestionAnswers = pgTable(
  'campus_question_answers',
  {
    id: serial('id').primaryKey(),
    questionKey: text('question_key').notNull(),
    questionText: text('question_text').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    answerText: text('answer_text').notNull(),
    isAnonymous: boolean('is_anonymous').default(false).notNull(),
    likedUserIds: jsonb('liked_user_ids').$type<number[]>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('campus_q_date_idx').on(table.date),
    index('campus_q_key_idx').on(table.questionKey),
  ]
);

export const campusPolls = pgTable(
  'campus_polls',
  {
    id: serial('id').primaryKey(),
    creatorId: integer('creator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    question: text('question').notNull(),
    category: text('category').default('Campus Life').notNull(),
    optionsJson: jsonb('options_json').$type<Array<{ id: string; label: string }>>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('campus_polls_created_idx').on(table.createdAt)]
);

export const campusPollVotes = pgTable(
  'campus_poll_votes',
  {
    id: serial('id').primaryKey(),
    pollId: integer('poll_id')
      .references(() => campusPolls.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    optionId: text('option_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('campus_poll_votes_poll_user_uq').on(table.pollId, table.userId)]
);

export const campusChallengeCompletions = pgTable(
  'campus_challenge_completions',
  {
    id: serial('id').primaryKey(),
    challengeKey: text('challenge_key').notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    note: text('note').default('').notNull(),
    withNames: text('with_names').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('campus_challenge_key_idx').on(table.challengeKey)]
);
