try {
  process.loadEnvFile?.();
} catch {
  // Ignore if .env is missing or already loaded in container
}
import express from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { createPool, db } from './src/db/index.ts';
import {
  activities,
  activityAvailability,
  activityInvitations,
  activityParticipants,
  contentReports,
  creditTransactions,
  datingSwipes,
  decideSessionResponses,
  decideSessions,
  type DecideSessionConstraints,
  type DecideSessionOptionSnapshot,
  directMessages,
  gameScores,
  groupDecisionFeedback,
  groupMemberships,
  groupMessages,
  groupRecommendations,
  groups,
  hotTakeVotes,
  joinRequests,
  memories,
  memoryPhotos,
  memoryReactions,
  memoryStoryViews,
  type NotificationPrefs,
  notifications,
  partnerOffers,
  perkRedemptions,
  pollOptions,
  polls,
  pollVotes,
  socialConnections,
  universities,
  uploadedImages,
  userBlocks,
  userInterests,
  userPasskeys,
  users,
  billingOrders,
  businessInquiries,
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
  userSocialProfiles,
  recommendationFeedback,
  gameRooms,
  temporaryActivityGroups,
  temporaryGroupRequests,
  type SavedLocationEntry,
} from './src/db/schema.ts';
import { ensureSeeded, resetTestData } from './src/db/seed.ts';
import { type AuthRequest, type DbUser, requireAuth, resolveUserFromBearerToken } from './src/middleware/auth.ts';
import {
  hashPassword,
  signImageAccessToken,
  signSessionToken,
  verifyImageAccessToken,
  verifyPassword,
} from './src/lib/auth-security.ts';
import {
  issueWebAuthnChallenge,
  resolveRpContextFromHeaders,
  verifyAssertionResponse,
  verifyRegistrationResponse,
} from './src/lib/webauthn.ts';
import {
  deriveTimeSlot,
  validateEmail,
  validateImageDataUrl,
  validateUsername,
} from './src/utils/validation.ts';
import { CATEGORY_DEFAULT_IMAGES, HOT_TAKE_PROMPTS, SOCIAL_CHALLENGES } from './src/shared/constants.ts';
import { countUnreadGroupMessages } from './src/utils/discoverFeeds.ts';
import {
  computeGroupRecommendations,
  type GroupMemberPreference,
} from './src/utils/groupRecommendations.ts';
import {
  ACTION_CREDIT_COSTS,
  buildReferralLink,
  calculateInviteCredits,
  canAffordCreditAction,
  CREDIT_PACKS,
  formatVoucherCode,
  getActivityCreditCost,
  getGroupEngineCreditCost,
  getTierDetails,
  SUBSCRIPTION_PLANS,
} from './src/utils/credits.ts';
import {
  calculateOrderBreakdown,
  computeBusinessMrrInr,
  generateReferenceCode,
  isAdminEmail,
  validateBusinessInquiryInput,
} from './src/utils/business.ts';
import {
  ALL_ACTIVITIES,
  getSmartRecommendations,
  READY_MADE_COMBOS,
} from './src/shared/activityLibrary.ts';
import {
  CAMPUS_CHALLENGES,
  computeWeeklySocialHighlights,
  getDailyCampusQuestionForDate,
  getMealCallPreset,
  isPeerVisibleToViewer,
  normalizeDailyMood,
} from './src/utils/campusHelpers.ts';
import {
  PERSONALITY_MCQ_QUESTIONS,
  computeBaselinePersonalityFromMcq,
} from './src/utils/personalityQuiz.ts';
import { rankSpontaneousOptions } from './src/utils/spontaneousEngine.ts';
import {
  buildPersonalizedFallbackCards,
  formatConciergeBestWindow,
  selectAdaptiveConciergeModel,
  type ConciergeCardOption,
  type ConciergeFilters,
  type ConciergeMemberTrait,
} from './src/utils/conciergeFlow.ts';
import {
  applyRecommendationFeedback,
  buildAdaptiveContextGreeting,
  computeSocialMomentum,
  computeSquadChemistry,
  createDefaultSocialProfile,
  rankAdaptiveRecommendations,
  resetLearnedSocialPreferences,
} from './src/utils/socialIntelligence.ts';
import { buildBehaviouralNudges } from './src/utils/behaviouralNudges.ts';
import {
  CITY_PRESETS,
  calculateHaversineKm,
  formatWeatherConditionLabel,
  maskExactLocationLabel,
  matchPresetLocalities,
  resolveDefaultUserLocation,
  upsertSavedLocations,
  type SavedLocationItem,
} from './src/utils/locationEngine.ts';
import {
  estimateFallbackTravelMinutes,
  generateCandidateHubs,
  scoreMeetingHubs,
  type MeetingHubCandidate,
  type MeetingParticipantOrigin,
  type MeetingPreferenceBias,
  type MeetingRankingStrategy,
  type ParticipantLegMetric,
} from './src/utils/meetingPointEngine.ts';
import type {
  AdaptiveRecommendationCard,
  ExperienceFormat,
  GroupCompromiseMember,
  GroupCompromiseReport,
  LocationAutocompleteItem,
  NearbyPlaceItem,
  ParsedPlanningIntent,
  RecommendationFeedbackReason,
  RegenerateRefinement,
  SocialIntelligenceProfile,
  TemporaryActivityGroupItem,
  WeatherSnapshot,
} from './src/types.ts';

import {
  isRateLimitOrQuotaError,
  ModelQuotaGuard,
  TimedLruCache,
} from './src/utils/aiQuotaGuard.ts';
import { partitionFriendOnlySelection } from './src/utils/friendsGuard.ts';
import {
  buildPersonalizedComboCards,
  type ExperienceLens,
  recommendMultiplayerGamesForUser,
} from './src/utils/comboEngine.ts';
import {
  applyNegotiationSwap,
  applyRegenerateRefinement,
  enforceConstraintsAndRank,
  parsePlanningIntent,
  resolveGroupCompromise,
} from './src/utils/planningEngine.ts';
import {
  dedupeByNormalizedKey,
  dedupePeopleList,
  dedupeVenues,
  isCleanRealVenueName,
} from './src/utils/dedupe.ts';
import {
  CURATED_SIDE_QUESTS,
  generateRealWorldExperiences,
  type ExperienceGenerationParams,
  type RealWorldExperience,
} from './src/utils/experienceEngine.ts';
import {
  computeScheduleWindow,
  getLocalTodayDateStr,
  isActivityUpcoming,
  synthesizeAiCuratorReason,
  type ScheduleMode,
} from './src/utils/scheduleExperience.ts';

const MAPS_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

const geminiQuotaGuard = new ModelQuotaGuard();
const adaptiveAiRecsCache = new TimedLruCache<{
  cards: AdaptiveRecommendationCard[];
  summaryLine: string;
  source: 'gemini';
  limitationNotice?: string | null;
  webSources?: Array<{ title: string; url: string }>;
}>(5 * 60 * 1000, 80);

function logGeminiFailureOnce(context: string, modelName: string, err: unknown): void {
  if (isRateLimitOrQuotaError(err)) {
    const { enteredCooldown, cooldownMs } = geminiQuotaGuard.markCooldown(modelName, err);
    if (enteredCooldown) {
      console.info(
        `[AI Quota] ${modelName} paused for ${Math.max(1, Math.round(cooldownMs / 60000))}m due to API quota limit (${context}). Serving grounded local places.`
      );
    }
    return;
  }
  const msg = err instanceof Error ? err.message : String(err);
  console.warn(`Gemini ${context} notice (${modelName}): ${msg.slice(0, 180)}`);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '4mb' }));

async function ensureReady() {
  await ensureSeeded();
}

const wsClientsByUser = new Map<number, Set<WebSocket>>();

function pushRealtimeEvent(userId: number, payload: Record<string, unknown>) {
  const clients = wsClientsByUser.get(userId);
  if (!clients || clients.size === 0) return;
  const serialized = JSON.stringify(payload);
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function broadcastRealtimeEvent(payload: Record<string, unknown>) {
  const serialized = JSON.stringify(payload);
  for (const bucket of wsClientsByUser.values()) {
    for (const ws of bucket) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(serialized);
      }
    }
  }
}

function sanitizeUserPublic(u: DbUser, uniName?: string | null, interests?: string[]) {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    avatarUrl: u.avatarUrl,
    universityId: u.universityId,
    universityName: uniName ?? null,
    batch: u.batch,
    bio: u.bio,
    preferredCategories: u.preferredCategories,
    budgetPreference: u.budgetPreference,
    privacyVisibility: u.privacyVisibility,
    hideExactLocation: u.hideExactLocation,
    notificationPrefs: u.notificationPrefs,
    onboardingCompleted: u.onboardingCompleted,
    isDemo: u.isDemo,
    interests: interests ?? [],
    subscriptionTier: (u.subscriptionTier as 'free' | 'plus' | 'pro') || 'free',
    creditsBalance: u.creditsBalance ?? 30,
    datingOptIn: Boolean(u.datingOptIn),
    datingGender: (u.datingGender as any) || 'guy',
    datingPreference: (u.datingPreference as any) || 'everyone',
    datingBio: u.datingBio ?? '',
    datingIntent: (u.datingIntent as 'coffee_first' | 'serious' | 'open_to_see') || 'coffee_first',
    datingShowCampusOnly: u.datingShowCampusOnly !== false,
    availabilitySlots: u.availabilitySlots ?? ['evening', 'weekend'],
    locationCity: u.locationCity ?? 'Delhi NCR',
    locationLocality: u.locationLocality ?? 'Connaught Place',
    locationLabel: u.locationLabel ?? 'Connaught Place, Delhi NCR',
    locationLat: typeof u.locationLat === 'number' ? u.locationLat : 28.6315,
    locationLng: typeof u.locationLng === 'number' ? u.locationLng : 77.2167,
    locationSource: ((u.locationSource as any) || 'preset') as 'manual' | 'preset' | 'gps' | 'map_pin',
    savedLocations: Array.isArray(u.savedLocationsJson) ? u.savedLocationsJson : [],
  };
}

async function getUserWithDetails(userId: number) {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return null;
  let uniName: string | null = null;
  if (u.universityId) {
    const [uni] = await db
      .select()
      .from(universities)
      .where(eq(universities.id, u.universityId))
      .limit(1);
    uniName = uni?.name ?? null;
  }
  const ints = await db
    .select()
    .from(userInterests)
    .where(eq(userInterests.userId, u.id));
  return {
    ...sanitizeUserPublic(
      u,
      uniName,
      ints.map((i) => i.interest)
    ),
    email: u.email,
    isAdmin: isAdminEmail(u.email, process.env.ADMIN_EMAIL),
  };
}

const requireAdmin = (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
  const email = req.dbUser?.email;
  if (!isAdminEmail(email, process.env.ADMIN_EMAIL)) {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  return next();
};

async function getBlockedUserIds(userId: number): Promise<Set<number>> {
  const rows = await db
    .select()
    .from(userBlocks)
    .where(or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedUserId, userId)));
  const blocked = new Set<number>();
  for (const r of rows) {
    if (r.blockerId === userId) blocked.add(r.blockedUserId);
    if (r.blockedUserId === userId) blocked.add(r.blockerId);
  }
  return blocked;
}

async function getAcceptedFriendIdsSet(userId: number): Promise<Set<number>> {
  const rows = await db
    .select()
    .from(socialConnections)
    .where(
      and(
        eq(socialConnections.status, 'connected'),
        or(eq(socialConnections.requesterId, userId), eq(socialConnections.targetUserId, userId))
      )
    );
  const friendIds = new Set<number>();
  for (const r of rows) {
    friendIds.add(r.requesterId === userId ? r.targetUserId : r.requesterId);
  }
  return friendIds;
}

async function createNotificationIfEnabled(
  targetUserId: number,
  prefKey: keyof NotificationPrefs,
  payload: {
    type: string;
    title: string;
    body: string;
    linkType?: string;
    linkId?: number | null;
  }
) {
  const [target] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
  if (!target) return;
  if (target.notificationPrefs && target.notificationPrefs[prefKey] === false) {
    return;
  }
  const [inserted] = await db
    .insert(notifications)
    .values({
      userId: targetUserId,
      type: payload.type,
      title: payload.title,
      body: payload.body,
      linkType: payload.linkType ?? 'activity',
      linkId: payload.linkId ?? null,
      isRead: false,
    })
    .returning();

  if (inserted) {
    pushRealtimeEvent(targetUserId, {
      type: 'notification:new',
      notification: {
        ...inserted,
        createdAt: inserted.createdAt.toISOString(),
      },
    });
  }
}

async function saveUploadedImage(
  ownerUserId: number,
  scope: 'avatar' | 'activity' | 'memory',
  dataUrl: string,
  scopeRefId?: number | null
): Promise<string> {
  const parsed = validateImageDataUrl(dataUrl);
  if (!parsed.valid || !parsed.mimeType || !parsed.base64Data || !parsed.sizeBytes) {
    throw new Error(parsed.error || 'Invalid image upload');
  }
  const [inserted] = await db
    .insert(uploadedImages)
    .values({
      ownerUserId,
      scope,
      scopeRefId: scopeRefId ?? null,
      mimeType: parsed.mimeType,
      dataBase64: parsed.base64Data,
      sizeBytes: parsed.sizeBytes,
    })
    .returning();
  return `/api/images/${inserted.id}`;
}

function attachImageAccessToken(url: string, viewerUserId: number): string {
  const match = /^\/api\/images\/(\d+)$/.exec(url);
  if (!match) return url;
  const imgId = Number(match[1]);
  const token = signImageAccessToken(imgId, viewerUserId);
  return `/api/images/${imgId}?token=${encodeURIComponent(token)}`;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Bootstrap universities & demo profiles list
app.get('/api/bootstrap', async (_req, res) => {
  try {
    await ensureReady();
    const uniRows = await db.select().from(universities).orderBy(universities.id);
    const demoRows = await db
      .select()
      .from(users)
      .where(eq(users.isDemo, true))
      .orderBy(users.id);

    const uniMap = new Map(uniRows.map((u) => [u.id, u.shortName]));
    res.json({
      universities: uniRows,
      demoAccounts: demoRows.map((d) => ({
        id: d.id,
        name: d.name,
        username: d.username,
        universityName: d.universityId ? uniMap.get(d.universityId) ?? 'Campus' : 'Campus',
        batch: d.batch,
        bio: d.bio,
        avatarUrl: d.avatarUrl,
      })),
    });
  } catch (error) {
    console.error('Bootstrap error:', error);
    res.status(500).json({ error: 'Failed to load campus data' });
  }
});

// Email & password registration
app.post('/api/auth/register', async (req, res) => {
  try {
    await ensureReady();
    const { email, password, name, username } = req.body ?? {};
    if (typeof email !== 'string' || !validateEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }
    if (typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    if (!validateEmail(cleanEmail)) {
      return res.status(403).json({ error: 'Please enter a valid email address.' });
    }
    const existingEmail = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existingEmail.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const nameSlug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 16);
    let cleanUsername =
      typeof username === 'string' && username.trim()
        ? username.trim().toLowerCase()
        : nameSlug.length >= 3
        ? nameSlug
        : cleanEmail
            .split('@')[0]
            .replace(/[^a-z0-9_]/g, '_')
            .slice(0, 18);
    if (!validateUsername(cleanUsername)) {
      cleanUsername = `user_${Date.now().toString(36).slice(-5)}`;
    }
    const existingUsername = await db
      .select()
      .from(users)
      .where(eq(users.username, cleanUsername))
      .limit(1);
    if (existingUsername.length > 0) {
      cleanUsername = `${cleanUsername.slice(0, 16)}_${Math.floor(100 + Math.random() * 899)}`;
    }

    const rawReferralCode = typeof req.body?.referralCode === 'string' ? req.body.referralCode.trim().toLowerCase() : '';
    let startingCredits = 30;
    let referringUser: any = null;
    if (rawReferralCode) {
      const [ref] = await db.select().from(users).where(eq(users.username, rawReferralCode)).limit(1);
      if (ref) {
        referringUser = ref;
        startingCredits = 40; // +10 welcome bonus credits for new student
      }
    }

    const uid = `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const passwordHash = hashPassword(password);

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        passwordHash,
        name: name.trim(),
        username: cleanUsername,
        creditsBalance: startingCredits,
        onboardingCompleted: false,
        isDemo: false,
      })
      .returning();

    if (referringUser) {
      // Award +15 credits to referrer
      const referrerNextBal = (referringUser.creditsBalance ?? 0) + 15;
      await db.update(users).set({ creditsBalance: referrerNextBal }).where(eq(users.id, referringUser.id));
      await db.insert(creditTransactions).values({
        userId: referringUser.id,
        amount: 15,
        kind: 'referral_bonus',
        description: `${created.name} signed up with your invite link (+15 credits)`,
      });

      // Log welcome bonus for the new user
      await db.insert(creditTransactions).values({
        userId: created.id,
        amount: 10,
        kind: 'referral_welcome',
        description: `Welcome bonus: invited by @${referringUser.username} (+10 credits)`,
      });

      await createNotificationIfEnabled(referringUser.id, 'invites', {
        type: 'referral_reward',
        title: `${created.name} joined via your invite! 🎁`,
        body: 'You earned +15 credits! Plan a hangout or Dhaba run together.',
        linkType: 'connect',
        linkId: created.id,
      });
    }

    const token = signSessionToken(created.uid, created.id);
    const fullUser = await getUserWithDetails(created.id);
    res.status(201).json({ token, user: fullUser });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

// Email & password login (strict password + institutional domain verification)
app.post('/api/auth/login', async (req, res) => {
  try {
    await ensureReady();
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const cleanEmail = email.toLowerCase().trim();
    if (!validateEmail(cleanEmail)) {
      return res.status(403).json({
        error: 'Please enter a valid student or institutional email address.',
      });
    }

    const [user] = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (!user) {
      return res.status(401).json({
        error: 'No account found with that email. Create a free student account first.',
      });
    }
    if (!user.passwordHash) {
      return res.status(401).json({
        error: 'This account uses Google Student Sign-In or Passkey rather than a password.',
      });
    }
    if (!verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signSessionToken(user.uid, user.id);
    const fullUser = await getUserWithDetails(user.id);
    res.json({ token, user: fullUser });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

// Demo account quick login (strictly restricted to seeded isDemo=true accounts)
app.post('/api/auth/demo', async (req, res) => {
  try {
    await ensureReady();
    const userId = Number(req.body?.userId);
    if (!userId) {
      return res.status(400).json({ error: 'Demo user ID is required.' });
    }
    const [demoUser] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, userId), eq(users.isDemo, true)))
      .limit(1);
    if (!demoUser) {
      return res.status(404).json({ error: 'Demo profile not found.' });
    }
    const token = signSessionToken(demoUser.uid, demoUser.id);
    const fullUser = await getUserWithDetails(demoUser.id);
    res.json({ token, user: fullUser });
  } catch (error) {
    console.error('Demo login error:', error);
    res.status(500).json({ error: 'Could not open demo profile.' });
  }
});

// Current authenticated user
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const fullUser = await getUserWithDetails(req.dbUser!.id);
    res.json({ user: fullUser });
  } catch (error) {
    console.error('Me error:', error);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

function getRequestRpContext(req: express.Request) {
  return resolveRpContextFromHeaders({
    host: req.get('host'),
    forwardedHost: req.get('x-forwarded-host'),
    forwardedProto: req.get('x-forwarded-proto'),
    origin: req.get('origin'),
    protocol: req.protocol,
  });
}

// Passkey (WebAuthn Face ID / Fingerprint) status & management
app.get('/api/auth/passkey/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: userPasskeys.id,
        credentialId: userPasskeys.credentialId,
        deviceLabel: userPasskeys.deviceLabel,
        createdAt: userPasskeys.createdAt,
      })
      .from(userPasskeys)
      .where(eq(userPasskeys.userId, req.dbUser!.id))
      .orderBy(desc(userPasskeys.createdAt));

    res.json({
      hasPasskey: rows.length > 0,
      passkeys: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Passkey status error:', error);
    res.status(500).json({ error: 'Failed to check passkey status' });
  }
});

app.post('/api/auth/passkey/register-options', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const { rpId, expectedOrigin } = getRequestRpContext(req);
    const existing = await db
      .select({ credentialId: userPasskeys.credentialId, transports: userPasskeys.transports })
      .from(userPasskeys)
      .where(eq(userPasskeys.userId, me.id));

    const challenge = issueWebAuthnChallenge({
      kind: 'register',
      userId: me.id,
      rpId,
      origin: expectedOrigin,
    });

    res.json({
      challenge,
      rp: { name: 'SOCIALISE', id: rpId },
      user: {
        id: Buffer.from(me.uid, 'utf8').toString('base64url'),
        name: me.email,
        displayName: me.name,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      timeout: 60000,
      attestation: 'none',
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
      excludeCredentials: existing.map((k) => ({
        type: 'public-key',
        id: k.credentialId,
        transports: Array.isArray(k.transports) ? k.transports : [],
      })),
    });
  } catch (error) {
    console.error('Passkey register-options error:', error);
    res.status(500).json({ error: 'Could not start passkey setup' });
  }
});

app.post('/api/auth/passkey/register-verify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const { clientDataJSON, attestationObject, transports, deviceLabel } = req.body ?? {};
    if (typeof clientDataJSON !== 'string' || typeof attestationObject !== 'string') {
      return res.status(400).json({ error: 'Missing passkey attestation payload.' });
    }

    const verified = verifyRegistrationResponse({
      clientDataJSON,
      attestationObject,
      expectedUserId: me.id,
    });

    const cleanLabel =
      typeof deviceLabel === 'string' && deviceLabel.trim()
        ? deviceLabel.trim().slice(0, 60)
        : 'Face ID / Fingerprint';
    const cleanTransports = Array.isArray(transports)
      ? transports.filter((t): t is string => typeof t === 'string').slice(0, 6)
      : [];

    const existing = await db
      .select()
      .from(userPasskeys)
      .where(eq(userPasskeys.credentialId, verified.credentialId))
      .limit(1);

    let saved = existing[0];
    if (!saved) {
      const [inserted] = await db
        .insert(userPasskeys)
        .values({
          userId: me.id,
          credentialId: verified.credentialId,
          publicKeySpki: verified.publicKeySpki,
          alg: verified.alg,
          counter: verified.counter,
          transports: cleanTransports,
          deviceLabel: cleanLabel,
        })
        .returning();
      saved = inserted;
    }

    res.status(201).json({
      ok: true,
      passkey: {
        id: saved.id,
        credentialId: saved.credentialId,
        deviceLabel: saved.deviceLabel,
        createdAt: saved.createdAt.toISOString(),
      },
    });
  } catch (error: any) {
    console.error('Passkey register-verify error:', error);
    res.status(400).json({ error: error?.message || 'Could not save Face ID / Fingerprint.' });
  }
});

app.post('/api/auth/passkey/login-options', async (req, res) => {
  try {
    await ensureSeeded();
    const { rpId, expectedOrigin } = getRequestRpContext(req);
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
    const rawCredIds = Array.isArray(req.body?.credentialIds)
      ? req.body.credentialIds.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
      : [];

    let allowCredentials: Array<{ type: 'public-key'; id: string; transports?: string[] }> = [];
    if (rawEmail) {
      if (!validateEmail(rawEmail)) {
        return res.status(403).json({
          error: 'Please enter a valid student or institutional email address.',
        });
      }
      const [user] = await db.select().from(users).where(eq(users.email, rawEmail)).limit(1);
      if (user) {
        const keys = await db
          .select()
          .from(userPasskeys)
          .where(eq(userPasskeys.userId, user.id));
        allowCredentials = keys.map((k) => ({
          type: 'public-key',
          id: k.credentialId,
          transports: Array.isArray(k.transports) ? k.transports : [],
        }));
      }
      if (allowCredentials.length === 0) {
        return res.status(404).json({
          error: 'No Face ID / Fingerprint passkey saved yet for this email. Sign in once to save it.',
        });
      }
    } else if (rawCredIds.length > 0) {
      const keys = await db
        .select()
        .from(userPasskeys)
        .where(inArray(userPasskeys.credentialId, rawCredIds.slice(0, 8)));
      allowCredentials = keys.map((k) => ({
        type: 'public-key',
        id: k.credentialId,
        transports: Array.isArray(k.transports) ? k.transports : [],
      }));
    }

    const challenge = issueWebAuthnChallenge({
      kind: 'login',
      rpId,
      origin: expectedOrigin,
    });

    res.json({
      challenge,
      rpId,
      allowCredentials,
      userVerification: 'preferred',
      timeout: 60000,
    });
  } catch (error) {
    console.error('Passkey login-options error:', error);
    res.status(500).json({ error: 'Could not start passkey login' });
  }
});

app.post('/api/auth/passkey/login-verify', async (req, res) => {
  try {
    await ensureSeeded();
    const { credentialId, clientDataJSON, authenticatorData, signature } = req.body ?? {};
    if (
      typeof credentialId !== 'string' ||
      typeof clientDataJSON !== 'string' ||
      typeof authenticatorData !== 'string' ||
      typeof signature !== 'string'
    ) {
      return res.status(400).json({ error: 'Incomplete passkey assertion payload.' });
    }

    const [passkeyRow] = await db
      .select()
      .from(userPasskeys)
      .where(eq(userPasskeys.credentialId, credentialId))
      .limit(1);
    if (!passkeyRow) {
      return res.status(401).json({
        error: 'This passkey is not linked to an account yet. Sign in with password or Google first to save it.',
      });
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, passkeyRow.userId))
      .limit(1);
    if (!user || !validateEmail(user.email)) {
      return res.status(403).json({
        error: 'Please enter a valid student or institutional email address.',
      });
    }

    const { newCounter } = verifyAssertionResponse({
      clientDataJSON,
      authenticatorData,
      signature,
      storedPublicKeySpki: passkeyRow.publicKeySpki,
      storedAlg: passkeyRow.alg,
      storedCounter: passkeyRow.counter,
    });

    await db
      .update(userPasskeys)
      .set({ counter: newCounter })
      .where(eq(userPasskeys.id, passkeyRow.id));

    const token = signSessionToken(user.uid, user.id);
    const fullUser = await getUserWithDetails(user.id);
    res.json({ token, user: fullUser });
  } catch (error: any) {
    console.error('Passkey login-verify error:', error);
    res.status(401).json({ error: error?.message || 'Passkey sign-in failed.' });
  }
});

app.delete('/api/auth/passkey/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(userPasskeys)
      .where(and(eq(userPasskeys.id, id), eq(userPasskeys.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete passkey error:', error);
    res.status(500).json({ error: 'Could not remove passkey' });
  }
});

// Onboarding & profile update
async function handleProfileUpdate(req: AuthRequest, res: express.Response, markOnboarded: boolean) {
  const currentUser = req.dbUser!;
  const {
    name,
    username,
    universityId,
    batch,
    bio,
    preferredCategories,
    budgetPreference,
    privacyVisibility,
    hideExactLocation,
    notificationPrefs,
    interests,
    avatarDataUrl,
    datingOptIn,
    datingGender,
    datingPreference,
    datingBio,
    datingIntent,
    datingShowCampusOnly,
    availabilitySlots,
    personalityTraits,
  } = req.body ?? {};

  const updates: Partial<typeof users.$inferInsert> = {};

  if (typeof name === 'string') {
    if (name.trim().length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    updates.name = name.trim();
  }
  if (typeof username === 'string' && username.trim() !== currentUser.username) {
    const clean = username.trim().toLowerCase();
    if (!validateUsername(clean)) {
      return res
        .status(400)
        .json({ error: 'Username must be 3-24 characters (letters, numbers, underscore).' });
    }
    const clash = await db
      .select()
      .from(users)
      .where(and(eq(users.username, clean), ne(users.id, currentUser.id)))
      .limit(1);
    if (clash.length > 0) {
      return res.status(409).json({ error: 'That username is already taken.' });
    }
    updates.username = clean;
  }
  if (universityId !== undefined) {
    const uniIdNum = Number(universityId);
    if (uniIdNum) {
      const [uni] = await db.select().from(universities).where(eq(universities.id, uniIdNum)).limit(1);
      if (!uni) return res.status(400).json({ error: 'Selected university not found.' });
      updates.universityId = uniIdNum;
    }
  }
  if (typeof batch === 'string' && batch.trim()) {
    updates.batch = batch.trim().slice(0, 40);
  }
  if (typeof bio === 'string' || Array.isArray(personalityTraits)) {
    const cleanBio = typeof bio === 'string' ? bio.trim().slice(0, 220) : currentUser.bio;
    const traits = Array.isArray(personalityTraits)
      ? personalityTraits.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 4)
      : [];
    if (traits.length > 0) {
      const vibePrefix = `Vibe: ${traits.join(', ')}`;
      updates.bio = cleanBio && !cleanBio.startsWith('Vibe:')
        ? `${vibePrefix} · ${cleanBio}`.slice(0, 280)
        : cleanBio && cleanBio.includes(' · ')
        ? `${vibePrefix} · ${cleanBio.split(' · ').slice(1).join(' · ')}`.slice(0, 280)
        : vibePrefix.slice(0, 280);
    } else if (typeof bio === 'string') {
      updates.bio = cleanBio.slice(0, 280);
    }
  }
  if (Array.isArray(preferredCategories)) {
    updates.preferredCategories = preferredCategories.filter((c) => typeof c === 'string').slice(0, 8);
  }
  if (budgetPreference !== undefined) {
    const budgetNum = Number(budgetPreference);
    if (!Number.isNaN(budgetNum) && budgetNum >= 0 && budgetNum <= 10000) {
      updates.budgetPreference = Math.round(budgetNum);
    }
  }
  if (privacyVisibility === 'campus' || privacyVisibility === 'friends' || privacyVisibility === 'open') {
    updates.privacyVisibility = privacyVisibility;
  }
  if (typeof hideExactLocation === 'boolean') {
    updates.hideExactLocation = hideExactLocation;
  }
  if (notificationPrefs && typeof notificationPrefs === 'object') {
    updates.notificationPrefs = {
      invites: notificationPrefs.invites !== false,
      joinRequests: notificationPrefs.joinRequests !== false,
      activityUpdates: notificationPrefs.activityUpdates !== false,
      polls: notificationPrefs.polls !== false,
      memories: notificationPrefs.memories !== false,
    };
  }
  if (typeof avatarDataUrl === 'string' && avatarDataUrl.startsWith('data:image/')) {
    updates.avatarUrl = await saveUploadedImage(currentUser.id, 'avatar', avatarDataUrl, currentUser.id);
  }
  if (typeof datingOptIn === 'boolean') {
    updates.datingOptIn = datingOptIn;
  }
  if (datingGender === 'guy' || datingGender === 'girl' || datingGender === 'non_binary' || datingGender === 'prefer_not_say') {
    updates.datingGender = datingGender;
  }
  if (datingPreference === 'guys' || datingPreference === 'girls' || datingPreference === 'non_binary' || datingPreference === 'everyone') {
    updates.datingPreference = datingPreference;
  }
  if (typeof datingBio === 'string') {
    updates.datingBio = datingBio.trim().slice(0, 280);
  }
  if (datingIntent === 'coffee_first' || datingIntent === 'serious' || datingIntent === 'open_to_see') {
    updates.datingIntent = datingIntent;
  }
  if (typeof datingShowCampusOnly === 'boolean') {
    updates.datingShowCampusOnly = datingShowCampusOnly;
  }
  if (Array.isArray(availabilitySlots)) {
    updates.availabilitySlots = availabilitySlots
      .filter((s): s is string => typeof s === 'string')
      .slice(0, 6);
  }
  if (markOnboarded) {
    updates.onboardingCompleted = true;
  }

  if (Object.keys(updates).length > 0) {
    await db.update(users).set(updates).where(eq(users.id, currentUser.id));
  }

  if (Array.isArray(interests)) {
    const cleanInterests = Array.from(
      new Set(interests.filter((i): i is string => typeof i === 'string' && i.trim().length > 0))
    ).slice(0, 12);
    await db.delete(userInterests).where(eq(userInterests.userId, currentUser.id));
    if (cleanInterests.length > 0) {
      await db.insert(userInterests).values(
        cleanInterests.map((interest) => ({
          userId: currentUser.id,
          interest,
        }))
      );
    }
  }

  // Sync optional adaptive social intelligence dimensions into user_social_profiles
  const {
    socialEnergy,
    preferredEnvironments,
    foodPreferences,
    competitiveVsRelaxed,
    spontaneousVsPlanned,
    preferredTimes,
    opennessToNewPeople,
    preferredSpendingMin,
    preferredSpendingMax,
    preferredGroupSizeMin,
    preferredGroupSizeMax,
  } = req.body ?? {};
  const existingProfileRows = await db
    .select()
    .from(userSocialProfiles)
    .where(eq(userSocialProfiles.userId, currentUser.id))
    .limit(1);
  const socialSet: Partial<typeof userSocialProfiles.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (socialEnergy === 'introverted' || socialEnergy === 'balanced' || socialEnergy === 'extroverted') {
    socialSet.socialEnergy = socialEnergy;
  }
  if (Array.isArray(preferredEnvironments)) {
    socialSet.preferredEnvironments = preferredEnvironments.filter((e): e is string => typeof e === 'string').slice(0, 6);
  }
  if (Array.isArray(foodPreferences)) {
    socialSet.foodPreferences = foodPreferences.filter((e): e is string => typeof e === 'string').slice(0, 8);
  }
  if (competitiveVsRelaxed === 'competitive' || competitiveVsRelaxed === 'balanced' || competitiveVsRelaxed === 'relaxed') {
    socialSet.competitiveVsRelaxed = competitiveVsRelaxed;
  }
  if (spontaneousVsPlanned === 'spontaneous' || spontaneousVsPlanned === 'balanced' || spontaneousVsPlanned === 'planned') {
    socialSet.spontaneousVsPlanned = spontaneousVsPlanned;
  }
  if (Array.isArray(preferredTimes)) {
    socialSet.preferredTimes = preferredTimes.filter((e): e is string => typeof e === 'string').slice(0, 5);
  }
  if (opennessToNewPeople === 'low' || opennessToNewPeople === 'medium' || opennessToNewPeople === 'high') {
    socialSet.opennessToNewPeople = opennessToNewPeople;
  }
  if (typeof preferredSpendingMin === 'number' && preferredSpendingMin >= 0) {
    socialSet.preferredSpendingMin = Math.round(preferredSpendingMin);
  }
  if (typeof preferredSpendingMax === 'number' && preferredSpendingMax >= 0) {
    socialSet.preferredSpendingMax = Math.round(preferredSpendingMax);
  } else if (updates.budgetPreference !== undefined) {
    socialSet.preferredSpendingMax = updates.budgetPreference;
  }
  if (typeof preferredGroupSizeMin === 'number' && preferredGroupSizeMin >= 1) {
    socialSet.preferredGroupSizeMin = Math.min(20, Math.round(preferredGroupSizeMin));
  }
  if (typeof preferredGroupSizeMax === 'number' && preferredGroupSizeMax >= 1) {
    socialSet.preferredGroupSizeMax = Math.min(30, Math.round(preferredGroupSizeMax));
  }
  if (Array.isArray(personalityTraits)) {
    socialSet.personalityTraits = personalityTraits
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .slice(0, 6);
  }

  if (existingProfileRows.length > 0) {
    await db
      .update(userSocialProfiles)
      .set(socialSet)
      .where(eq(userSocialProfiles.userId, currentUser.id));
  } else {
    await db.insert(userSocialProfiles).values({
      userId: currentUser.id,
      ...socialSet,
    });
  }

  const fullUser = await getUserWithDetails(currentUser.id);
  res.json({ user: fullUser });
}

app.post('/api/auth/onboarding/analyze-personality', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawAnswers =
      req.body?.answers && typeof req.body.answers === 'object' ? (req.body.answers as Record<string, string>) : {};
    const baseline = computeBaselinePersonalityFromMcq(rawAnswers);
    const ai = getGeminiClient();
    const modelName = 'gemini-4-hydrogen';

    if (ai && !geminiQuotaGuard.isOnCooldown(modelName)) {
      const answeredLines = PERSONALITY_MCQ_QUESTIONS.map((q) => {
        const chosenId = rawAnswers[q.id];
        const chosenOpt = q.options.find((o) => o.id === chosenId) || q.options[0];
        return `Q: ${q.question}\nChoice: ${chosenOpt.label} (${chosenOpt.sublabel})`;
      }).join('\n\n');

      try {
        const resp = await Promise.race([
          ai.models.generateContent({
            model: modelName,
            contents: `You are profiling a new user ("${req.dbUser?.name || 'Guest'}") on SOCIALISE, a real-world hangout app, from their 6 quick multiple-choice answers.
Judge their authentic social personality cleanly and concisely (people scan fast—keep copy punchy!).

${answeredLines}

Return JSON with:
- "archetype": crisp 2-3 word social persona title (e.g. "Midnight Street Scout", "Quiet Corner Curator")
- "tagline": 1 sharp playful sentence (max 14 words) reading how they tick socially
- "whyItFitsYou": 1 direct sentence (max 16 words) on what real-world plans SOCIALISE will pick for them
- "socialEnergy": "introverted" | "balanced" | "extroverted"
- "competitiveVsRelaxed": "competitive" | "balanced" | "relaxed"
- "spontaneousVsPlanned": "spontaneous" | "balanced" | "planned"
- "opennessToNewPeople": "low" | "medium" | "high"
- "personalityTraits": 3 concise trait labels
- "preferredCategories": 2-3 categories from ["Food", "Sports", "Cafes", "Music & Arts", "Movies", "Outdoors & Travel", "Gaming", "Nightlife & Social"]
- "interests": 3-4 interests from ["Food", "Sports", "Music", "Movies", "Gaming", "Travel", "Fitness", "Outdoor activities", "Parties and nightlife", "Cafes and conversations", "Arts and culture"]
- "preferredEnvironments": 1-3 from ["indoors", "outdoors", "quiet", "energetic"]`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  archetype: { type: Type.STRING },
                  tagline: { type: Type.STRING },
                  whyItFitsYou: { type: Type.STRING },
                  socialEnergy: { type: Type.STRING },
                  competitiveVsRelaxed: { type: Type.STRING },
                  spontaneousVsPlanned: { type: Type.STRING },
                  opennessToNewPeople: { type: Type.STRING },
                  personalityTraits: { type: Type.ARRAY, items: { type: Type.STRING } },
                  preferredCategories: { type: Type.ARRAY, items: { type: Type.STRING } },
                  interests: { type: Type.ARRAY, items: { type: Type.STRING } },
                  preferredEnvironments: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'archetype',
                  'tagline',
                  'whyItFitsYou',
                  'socialEnergy',
                  'competitiveVsRelaxed',
                  'spontaneousVsPlanned',
                  'opennessToNewPeople',
                  'personalityTraits',
                  'preferredCategories',
                  'interests',
                  'preferredEnvironments',
                ],
              },
            },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 6500)),
        ]);

        if (resp && resp.text) {
          const parsed = JSON.parse(resp.text);
          const validEnergy = ['introverted', 'balanced', 'extroverted'];
          const validComp = ['competitive', 'balanced', 'relaxed'];
          const validSpont = ['spontaneous', 'balanced', 'planned'];
          const validOpen = ['low', 'medium', 'high'];

          return res.json({
            assessment: {
              archetype:
                typeof parsed.archetype === 'string' && parsed.archetype.trim()
                  ? parsed.archetype.trim().slice(0, 48)
                  : baseline.archetype,
              tagline:
                typeof parsed.tagline === 'string' && parsed.tagline.trim()
                  ? parsed.tagline.trim().slice(0, 120)
                  : baseline.tagline,
              whyItFitsYou:
                typeof parsed.whyItFitsYou === 'string' && parsed.whyItFitsYou.trim()
                  ? parsed.whyItFitsYou.trim().slice(0, 140)
                  : baseline.whyItFitsYou,
              socialEnergy: validEnergy.includes(parsed.socialEnergy)
                ? parsed.socialEnergy
                : baseline.socialEnergy,
              competitiveVsRelaxed: validComp.includes(parsed.competitiveVsRelaxed)
                ? parsed.competitiveVsRelaxed
                : baseline.competitiveVsRelaxed,
              spontaneousVsPlanned: validSpont.includes(parsed.spontaneousVsPlanned)
                ? parsed.spontaneousVsPlanned
                : baseline.spontaneousVsPlanned,
              opennessToNewPeople: validOpen.includes(parsed.opennessToNewPeople)
                ? parsed.opennessToNewPeople
                : baseline.opennessToNewPeople,
              personalityTraits:
                Array.isArray(parsed.personalityTraits) && parsed.personalityTraits.length > 0
                  ? parsed.personalityTraits.map(String).slice(0, 3)
                  : baseline.personalityTraits,
              preferredCategories:
                Array.isArray(parsed.preferredCategories) && parsed.preferredCategories.length > 0
                  ? parsed.preferredCategories.map(String).slice(0, 3)
                  : baseline.preferredCategories,
              interests:
                Array.isArray(parsed.interests) && parsed.interests.length > 0
                  ? parsed.interests.map(String).slice(0, 4)
                  : baseline.interests,
              preferredEnvironments:
                Array.isArray(parsed.preferredEnvironments) && parsed.preferredEnvironments.length > 0
                  ? parsed.preferredEnvironments.map(String).slice(0, 3)
                  : baseline.preferredEnvironments,
              budgetPreference: baseline.budgetPreference,
            },
            source: 'gemini',
          });
        }
      } catch (geminiErr) {
        logGeminiFailureOnce('onboarding-personality', modelName, geminiErr);
      }
    }

    return res.json({ assessment: baseline, source: 'mcq_profile' });
  } catch (error: any) {
    console.error('Personality analyze error:', error);
    res.status(500).json({ error: error?.message || 'Could not analyze personality.' });
  }
});

app.put('/api/auth/onboarding', requireAuth, async (req: AuthRequest, res) => {
  try {
    await handleProfileUpdate(req, res, true);
  } catch (error: any) {
    console.error('Onboarding update error:', error);
    res.status(400).json({ error: error.message || 'Could not save onboarding profile.' });
  }
});

app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    await handleProfileUpdate(req, res, false);
  } catch (error: any) {
    console.error('Profile update error:', error);
    res.status(400).json({ error: error.message || 'Could not update profile.' });
  }
});

// Persistent image upload & retrieval
app.post('/api/images/upload', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { dataUrl, scope } = req.body ?? {};
    if (typeof dataUrl !== 'string') {
      return res.status(400).json({ error: 'Image payload is required.' });
    }
    const cleanScope = scope === 'avatar' || scope === 'activity' ? scope : 'memory';
    const url = await saveUploadedImage(req.dbUser!.id, cleanScope, dataUrl, null);
    res.status(201).json({ url });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Image upload failed.' });
  }
});

app.get('/api/images/:id', async (req, res) => {
  try {
    const imgId = Number(req.params.id);
    if (!imgId) return res.status(400).send('Invalid image ID');

    const [img] = await db.select().from(uploadedImages).where(eq(uploadedImages.id, imgId)).limit(1);
    if (!img) return res.status(404).send('Image not found');

    if (img.scope === 'memory') {
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      const verified = token ? verifyImageAccessToken(token, imgId) : null;
      if (!verified) {
        return res.status(403).send('Access denied');
      }
      // Verify viewer is authorised on the memory
      if (img.scopeRefId) {
        const [mem] = await db.select().from(memories).where(eq(memories.id, img.scopeRefId)).limit(1);
        if (mem) {
          const isPart = await db
            .select()
            .from(activityParticipants)
            .where(
              and(
                eq(activityParticipants.activityId, mem.activityId),
                eq(activityParticipants.userId, verified.userId)
              )
            )
            .limit(1);
          let isGroupMember = false;
          if (mem.groupId) {
            const gm = await db
              .select()
              .from(groupMemberships)
              .where(
                and(
                  eq(groupMemberships.groupId, mem.groupId),
                  eq(groupMemberships.userId, verified.userId),
                  eq(groupMemberships.status, 'active')
                )
              )
              .limit(1);
            isGroupMember = gm.length > 0;
          }
          if (isPart.length === 0 && !isGroupMember && img.ownerUserId !== verified.userId) {
            return res.status(403).send('Access denied');
          }
        }
      }
    }

    const buffer = Buffer.from(img.dataBase64, 'base64');
    res.setHeader('Content-Type', img.mimeType);
    res.setHeader('Cache-Control', img.scope === 'memory' ? 'private, max-age=3600' : 'public, max-age=86400');
    res.send(buffer);
  } catch (error) {
    console.error('Image serve error:', error);
    res.status(500).send('Error loading image');
  }
});

// Discoverable students (for invites & adding to groups; respects privacy & blocks)
app.get('/api/students', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const blocked = await getBlockedUserIds(me.id);
    const allUsers = await db.select().from(users).where(ne(users.id, me.id));
    const uniRows = await db.select().from(universities);
    const uniMap = new Map(uniRows.map((u) => [u.id, u.name]));
    const interestRows = await db.select().from(userInterests);
    const interestsByUser = new Map<number, string[]>();
    for (const row of interestRows) {
      const list = interestsByUser.get(row.userId) ?? [];
      list.push(row.interest);
      interestsByUser.set(row.userId, list);
    }

    const visible = allUsers
      .filter((u) => !blocked.has(u.id))
      .filter((u) => {
        if (u.privacyVisibility === 'friends') return u.universityId === me.universityId;
        if (u.privacyVisibility === 'campus') return !me.universityId || u.universityId === me.universityId;
        return true;
      })
      .map((u) => ({
        id: u.id,
        name: u.name,
        username: u.username,
        avatarUrl: u.avatarUrl,
        universityId: u.universityId,
        universityName: u.universityId ? uniMap.get(u.universityId) ?? null : null,
        batch: u.batch,
        bio: u.bio,
        interests: interestsByUser.get(u.id) ?? [],
        isDemo: u.isDemo,
      }));

    res.json({ students: dedupePeopleList(visible) });
  } catch (error) {
    console.error('Students fetch error:', error);
    res.status(500).json({ error: 'Could not load campus students' });
  }
});

// Instagram-style student profile inspect endpoint
app.get('/api/students/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const targetId = Number(req.params.id);
    if (!targetId) return res.status(400).json({ error: 'Invalid student ID' });

    const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!target) return res.status(404).json({ error: 'Student not found' });

    const [uni] = target.universityId
      ? await db.select().from(universities).where(eq(universities.id, target.universityId)).limit(1)
      : [null];
    const userInts = await db.select().from(userInterests).where(eq(userInterests.userId, target.id));

    // Calculate friends count (accepted socialConnections)
    const targetConns = await db
      .select()
      .from(socialConnections)
      .where(
        and(
          or(eq(socialConnections.requesterId, target.id), eq(socialConnections.targetUserId, target.id)),
          eq(socialConnections.status, 'connected')
        )
      );

    const targetFriendIds = new Set(
      targetConns.map((c) => (c.requesterId === target.id ? c.targetUserId : c.requesterId))
    );

    const myConns = await db
      .select()
      .from(socialConnections)
      .where(
        and(
          or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id)),
          eq(socialConnections.status, 'connected')
        )
      );

    const myFriendIds = new Set(
      myConns.map((c) => (c.requesterId === me.id ? c.targetUserId : c.requesterId))
    );

    const mutualIds = Array.from(targetFriendIds).filter((id) => myFriendIds.has(id));
    const mutualUsers = mutualIds.length > 0
      ? await db.select({ id: users.id, name: users.name, avatarUrl: users.avatarUrl }).from(users).where(inArray(users.id, mutualIds))
      : [];

    let connectionStatus: 'connected' | 'pending_sent' | 'pending_received' | 'none' = 'none';
    let activeConnId: number | undefined;

    for (const c of [...targetConns, ...myConns]) {
      const isPart = (c.requesterId === me.id && c.targetUserId === target.id) || (c.requesterId === target.id && c.targetUserId === me.id);
      if (isPart) {
        if (c.status === 'connected') {
          connectionStatus = 'connected';
          activeConnId = c.id;
        } else if (c.status === 'pending') {
          if (c.requesterId === me.id) {
            connectionStatus = 'pending_sent';
          } else {
            connectionStatus = 'pending_received';
            activeConnId = c.id;
          }
        }
        break;
      }
    }

    if (target.id === me.id) {
      connectionStatus = 'connected';
    }

    res.json({
      id: target.id,
      name: target.name,
      username: target.username,
      avatarUrl: target.avatarUrl,
      universityName: uni?.name ?? null,
      batch: target.batch,
      bio: target.bio,
      interests: userInts.map((i) => i.interest),
      friendsCount: targetFriendIds.size,
      mutualFriendsCount: mutualIds.length,
      mutualFriends: mutualUsers,
      connectionStatus,
      connectionId: activeConnId,
    });
  } catch (error) {
    console.error('Student profile detail error:', error);
    res.status(500).json({ error: 'Could not load student profile' });
  }
});


// Blocks & Reports
app.get('/api/blocks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const rows = await db.select().from(userBlocks).where(eq(userBlocks.blockerId, me.id));
    if (rows.length === 0) return res.json({ blockedUsers: [] });
    const blockedUsers = await db
      .select({ id: users.id, name: users.name, username: users.username })
      .from(users)
      .where(inArray(users.id, rows.map((r) => r.blockedUserId)));
    res.json({ blockedUsers });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load blocked list' });
  }
});

app.post('/api/users/:id/block', requireAuth, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    if (!targetId || targetId === req.dbUser!.id) {
      return res.status(400).json({ error: 'Invalid user to block' });
    }
    await db
      .insert(userBlocks)
      .values({ blockerId: req.dbUser!.id, blockedUserId: targetId })
      .onConflictDoNothing();
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not block user' });
  }
});

app.delete('/api/users/:id/block', requireAuth, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    await db
      .delete(userBlocks)
      .where(and(eq(userBlocks.blockerId, req.dbUser!.id), eq(userBlocks.blockedUserId, targetId)));
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not unblock user' });
  }
});

app.post('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { targetType, targetId, reason } = req.body ?? {};
    if (
      (targetType !== 'user' && targetType !== 'activity' && targetType !== 'memory_photo') ||
      !Number(targetId) ||
      typeof reason !== 'string' ||
      reason.trim().length < 3
    ) {
      return res.status(400).json({ error: 'Please provide a brief reason for your report.' });
    }
    await db.insert(contentReports).values({
      reporterId: req.dbUser!.id,
      targetType,
      targetId: Number(targetId),
      reason: reason.trim().slice(0, 400),
    });
    res.status(201).json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not submit report' });
  }
});

// Helper: check if viewer can access an activity
async function canViewActivity(act: typeof activities.$inferSelect, viewerId: number, blockedIds: Set<number>): Promise<boolean> {
  if (blockedIds.has(act.organiserId)) return false;
  if (act.organiserId === viewerId) return true;
  if (act.visibility === 'open_everyone' || act.visibility === 'friends_and_new') return true;

  const part = await db
    .select()
    .from(activityParticipants)
    .where(and(eq(activityParticipants.activityId, act.id), eq(activityParticipants.userId, viewerId)))
    .limit(1);
  if (part.length > 0) return true;

  const inv = await db
    .select()
    .from(activityInvitations)
    .where(and(eq(activityInvitations.activityId, act.id), eq(activityInvitations.inviteeId, viewerId)))
    .limit(1);
  if (inv.length > 0) return true;

  if (act.groupId) {
    const gm = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, act.groupId),
          eq(groupMemberships.userId, viewerId),
          eq(groupMemberships.status, 'active')
        )
      )
      .limit(1);
    if (gm.length > 0) return true;
  }

  return false;
}

function buildAvailabilitySummary(
  rows: Array<typeof activityAvailability.$inferSelect>,
  currentUserId: number,
  userMap: Map<number, DbUser>,
  proposedDates: string[]
) {
  let availableCount = 0;
  let maybeCount = 0;
  let unavailableCount = 0;
  let myStatus: 'available' | 'maybe' | 'unavailable' | null = null;
  let mySelectedDates: string[] = [];
  const dateCounts: Record<string, number> = {};
  for (const d of proposedDates) {
    dateCounts[d] = 0;
  }

  const responses = rows.map((r) => {
    if (r.status === 'available') availableCount++;
    else if (r.status === 'maybe') maybeCount++;
    else unavailableCount++;

    if (r.userId === currentUserId) {
      myStatus = (r.status as 'available' | 'maybe' | 'unavailable') || 'available';
      mySelectedDates = Array.isArray(r.selectedDates) ? r.selectedDates : [];
    }

    if (r.status !== 'unavailable' && Array.isArray(r.selectedDates)) {
      for (const d of r.selectedDates) {
        dateCounts[d] = (dateCounts[d] ?? 0) + 1;
      }
    }

    const u = userMap.get(r.userId);
    return {
      userId: r.userId,
      name: u?.name ?? 'Student',
      avatarUrl: u?.avatarUrl ?? null,
      status: (r.status as 'available' | 'maybe' | 'unavailable') || 'available',
      selectedDates: Array.isArray(r.selectedDates) ? r.selectedDates : [],
      note: r.note || '',
    };
  });

  return {
    availableCount,
    maybeCount,
    unavailableCount,
    myStatus,
    mySelectedDates,
    dateCounts,
    responses,
  };
}

// List activities visible to current user
app.get('/api/activities', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const blocked = await getBlockedUserIds(me.id);

    // Plans are permanently saved for all accounts (no automatic deletion)
    const allActivities = await db.select().from(activities).orderBy(desc(activities.createdAt));
    const allUsers = await db.select().from(users);
    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const uniRows = await db.select().from(universities);
    const uniMap = new Map(uniRows.map((u) => [u.id, u.name]));
    const groupRows = await db.select().from(groups);
    const groupNameMap = new Map(groupRows.map((g) => [g.id, g.name]));

    const allParts = await db.select().from(activityParticipants);
    const allAvail = await db.select().from(activityAvailability);
    const allReqs = await db.select().from(joinRequests).where(eq(joinRequests.userId, me.id));
    const allInvs = await db
      .select()
      .from(activityInvitations)
      .where(eq(activityInvitations.inviteeId, me.id));

    const myGroupRows = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active')));
    const myGroupIds = new Set(myGroupRows.map((g) => g.groupId));

    const partsByAct = new Map<number, number[]>();
    const attendanceByActUser = new Map<string, string>();
    const checkedInCountByAct = new Map<number, number>();
    for (const p of allParts) {
      const list = partsByAct.get(p.activityId) ?? [];
      list.push(p.userId);
      partsByAct.set(p.activityId, list);
      const att = (p.attendanceStatus as string) || 'going';
      attendanceByActUser.set(`${p.activityId}:${p.userId}`, att);
      if (att === 'checked_in') {
        checkedInCountByAct.set(p.activityId, (checkedInCountByAct.get(p.activityId) ?? 0) + 1);
      }
    }

    const availByAct = new Map<number, Array<typeof activityAvailability.$inferSelect>>();
    for (const a of allAvail) {
      const list = availByAct.get(a.activityId) ?? [];
      list.push(a);
      availByAct.set(a.activityId, list);
    }

    const reqSet = new Set(allReqs.filter((r) => r.status === 'pending').map((r) => r.activityId));
    const invMap = new Map(allInvs.filter((i) => i.status === 'pending').map((i) => [i.activityId, i.id]));

    const myFriendConns = await db
      .select()
      .from(socialConnections)
      .where(
        and(
          eq(socialConnections.status, 'connected'),
          or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id))
        )
      );
    const connectedFriendIds = new Set(
      myFriendConns.map((c) => (c.requesterId === me.id ? c.targetUserId : c.requesterId))
    );

    const visibleActivities = allActivities
      .filter((act) => {
        if (blocked.has(act.organiserId)) return false;
        const pList = partsByAct.get(act.id) ?? [];
        if (act.organiserId === me.id || pList.includes(me.id) || invMap.has(act.id)) return true;
        if (act.groupId && myGroupIds.has(act.groupId)) return true;
        if (act.visibility === 'friends_only') {
          return connectedFriendIds.has(act.organiserId);
        }
        return true;
      })
      .map((act) => {
        const org = userMap.get(act.organiserId);
        const pList = partsByAct.get(act.id) ?? [];
        const isPart = pList.includes(me.id);
        const proposedDates =
          Array.isArray(act.proposedDates) && act.proposedDates.length > 0
            ? act.proposedDates
            : [act.date];
        return {
          id: act.id,
          title: act.title,
          description: act.description,
          category: act.category,
          moodTags: act.moodTags,
          date: act.date,
          time: act.time,
          timeSlot: act.timeSlot,
          location: act.location,
          city: act.city ?? null,
          lat: act.lat ?? null,
          lng: act.lng ?? null,
          placeId: act.placeId ?? null,
          distanceKm:
            typeof act.lat === 'number' &&
            typeof act.lng === 'number' &&
            typeof me.locationLat === 'number' &&
            typeof me.locationLng === 'number'
              ? Number(
                  calculateHaversineKm(
                    { lat: me.locationLat, lng: me.locationLng },
                    { lat: act.lat, lng: act.lng }
                  ).toFixed(1)
                )
              : null,
          universityId: act.universityId,
          universityName: act.universityId ? uniMap.get(act.universityId) ?? null : null,
          budgetPerPerson: act.budgetPerPerson,
          maxParticipants: act.maxParticipants,
          participantCount: pList.length,
          visibility: act.visibility,
          joinPolicy: act.joinPolicy,
          openToNewPeople: act.openToNewPeople,
          isOffCampus: Boolean(act.isOffCampus),
          proposedDates,
          availabilitySummary: buildAvailabilitySummary(
            availByAct.get(act.id) ?? [],
            me.id,
            userMap,
            proposedDates
          ),
          status: act.status,
          activityType: act.activityType || 'hangout',
          skillLevel: act.skillLevel ?? null,
          partnerOfferId: act.partnerOfferId ?? null,
          imageUrl: act.imageUrl || CATEGORY_DEFAULT_IMAGES[act.category] || null,
          funKit: act.funKitJson ?? null,
          planCardSnapshot: (act.funKitJson as any)?.planCardSnapshot ?? null,
          startedAt: act.startedAt ? act.startedAt.toISOString() : null,
          participantsPreview: pList.slice(0, 6).map((uid) => {
            const pu = userMap.get(uid);
            return {
              userId: uid,
              name: pu?.name ?? 'Student',
              avatarUrl: pu?.avatarUrl ? attachImageAccessToken(pu.avatarUrl, me.id) : null,
            };
          }),
          organiserId: act.organiserId,
          organiserName: org?.name ?? 'Student',
          organiserUsername: org?.username ?? 'student',
          organiserAvatar: org?.avatarUrl ?? null,
          groupId: act.groupId,
          groupName: act.groupId ? groupNameMap.get(act.groupId) ?? null : null,
          isParticipant: isPart,
          myAttendanceStatus: isPart
            ? ((attendanceByActUser.get(`${act.id}:${me.id}`) as 'going' | 'checked_in' | 'cant_make_it') || 'going')
            : null,
          checkedInCount: checkedInCountByAct.get(act.id) ?? 0,
          hasPendingRequest: reqSet.has(act.id),
          hasPendingInvite: invMap.has(act.id),
          pendingInviteId: invMap.get(act.id) ?? null,
        };
      });

    const dedupedActivities = dedupeByNormalizedKey(
      visibleActivities,
      (act) => `${act.title}|${act.date}|${act.location}`
    );

    res.json({ activities: dedupedActivities });
  } catch (error) {
    console.error('List activities error:', error);
    res.status(500).json({ error: 'Could not load activities' });
  }
});

// Get single activity detail (participants, join requests, invitations, polls)
app.get('/api/activities/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    if (!actId) return res.status(400).json({ error: 'Invalid activity ID' });

    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });

    const me = req.dbUser!;
    const blocked = await getBlockedUserIds(me.id);
    if (!(await canViewActivity(act, me.id, blocked))) {
      return res.status(403).json({ error: 'You do not have permission to view this private activity' });
    }

    const partRows = await db
      .select()
      .from(activityParticipants)
      .where(eq(activityParticipants.activityId, act.id));
    const userIds = Array.from(new Set([act.organiserId, ...partRows.map((p) => p.userId)]));
    const userRows = await db.select().from(users).where(inArray(users.id, userIds));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    let uniName: string | null = null;
    if (act.universityId) {
      const [uni] = await db.select().from(universities).where(eq(universities.id, act.universityId)).limit(1);
      uniName = uni?.name ?? null;
    }

    let groupName: string | null = null;
    if (act.groupId) {
      const [grp] = await db.select().from(groups).where(eq(groups.id, act.groupId)).limit(1);
      groupName = grp?.name ?? null;
    }

    const participants = partRows.map((p) => {
      const u = userMap.get(p.userId);
      return {
        userId: p.userId,
        role: p.role,
        attendanceStatus: (p.attendanceStatus as string) || 'going',
        name: u?.name ?? 'Student',
        username: u?.username ?? 'student',
        avatarUrl: u?.avatarUrl ?? null,
        batch: u?.batch ?? '',
      };
    });

    const isOrganiser = act.organiserId === me.id;
    const isParticipant = participants.some((p) => p.userId === me.id);
    const myPart = partRows.find((p) => p.userId === me.id);
    const myAttendanceStatus = myPart ? ((myPart.attendanceStatus as string) || 'going') : null;
    const checkedInCount = partRows.filter((p) => p.attendanceStatus === 'checked_in').length;

    // Join requests (organiser sees all pending; user sees their own)
    const reqRows = await db
      .select()
      .from(joinRequests)
      .where(eq(joinRequests.activityId, act.id));
    const reqUserIds = reqRows.map((r) => r.userId);
    const reqUsers = reqUserIds.length
      ? await db.select().from(users).where(inArray(users.id, reqUserIds))
      : [];
    const reqUserMap = new Map(reqUsers.map((u) => [u.id, u]));

    const pendingRequests = isOrganiser
      ? reqRows
          .filter((r) => r.status === 'pending')
          .map((r) => {
            const u = reqUserMap.get(r.userId);
            return {
              id: r.id,
              userId: r.userId,
              name: u?.name ?? 'Student',
              username: u?.username ?? 'student',
              batch: u?.batch ?? '',
              message: r.message,
              createdAt: r.createdAt,
            };
          })
      : [];

    const myPendingRequest = reqRows.find((r) => r.userId === me.id && r.status === 'pending') || null;
    const [myInvite] = await db
      .select()
      .from(activityInvitations)
      .where(
        and(
          eq(activityInvitations.activityId, act.id),
          eq(activityInvitations.inviteeId, me.id),
          eq(activityInvitations.status, 'pending')
        )
      )
      .limit(1);

    // Polls
    const pollRows = await db
      .select()
      .from(polls)
      .where(eq(polls.activityId, act.id))
      .orderBy(desc(polls.createdAt));

    const enrichedPolls = await Promise.all(
      pollRows.map(async (p) => {
        const opts = await db.select().from(pollOptions).where(eq(pollOptions.pollId, p.id)).orderBy(pollOptions.id);
        const votes = await db.select().from(pollVotes).where(eq(pollVotes.pollId, p.id));
        const myVote = votes.find((v) => v.userId === me.id)?.optionId ?? null;
        return {
          id: p.id,
          question: p.question,
          creatorId: p.creatorId,
          isConfirmed: p.isConfirmed,
          confirmedOptionId: p.confirmedOptionId,
          totalVotes: votes.length,
          myVoteOptionId: myVote,
          options: opts.map((o) => ({
            id: o.id,
            label: o.label,
            voteCount: votes.filter((v) => v.optionId === o.id).length,
          })),
        };
      })
    );

    const availRows = await db
      .select()
      .from(activityAvailability)
      .where(eq(activityAvailability.activityId, act.id));
    const availUserIds = Array.from(new Set([...userIds, ...availRows.map((a) => a.userId)]));
    const allAvailUsers =
      availUserIds.length > userRows.length
        ? await db.select().from(users).where(inArray(users.id, availUserIds))
        : userRows;
    const availUserMap = new Map(allAvailUsers.map((u) => [u.id, u]));
    const proposedDates =
      Array.isArray(act.proposedDates) && act.proposedDates.length > 0 ? act.proposedDates : [act.date];
    const availabilitySummary = buildAvailabilitySummary(availRows, me.id, availUserMap, proposedDates);

    const org = userMap.get(act.organiserId);

    res.json({
      activity: {
        ...act,
        isOffCampus: Boolean(act.isOffCampus),
        proposedDates,
        availabilitySummary,
        funKit: act.funKitJson ?? null,
        planCardSnapshot: (act.funKitJson as any)?.planCardSnapshot ?? null,
        startedAt: act.startedAt ? act.startedAt.toISOString() : null,
        imageUrl: act.imageUrl || CATEGORY_DEFAULT_IMAGES[act.category] || null,
        universityName: uniName,
        groupName,
        organiserName: org?.name ?? 'Student',
        organiserUsername: org?.username ?? 'student',
        organiserAvatar: org?.avatarUrl ?? null,
        organiserBatch: org?.batch ?? '',
        participantCount: participants.length,
        checkedInCount,
        myAttendanceStatus,
        isOrganiser,
        isParticipant,
        hasPendingRequest: Boolean(myPendingRequest),
        pendingInviteId: myInvite?.id ?? null,
        participants,
        pendingRequests,
        polls: enrichedPolls,
      },
    });
  } catch (error) {
    console.error('Activity detail error:', error);
    res.status(500).json({ error: 'Could not load activity details' });
  }
});

// Participant attendance / check-in for DO execution stage
app.post('/api/activities/:id/attendance', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const rawStatus = req.body?.attendanceStatus;
    const attendanceStatus: 'going' | 'checked_in' | 'cant_make_it' =
      rawStatus === 'checked_in' || rawStatus === 'cant_make_it' ? rawStatus : 'going';

    const [part] = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, actId), eq(activityParticipants.userId, me.id)))
      .limit(1);
    if (!part) {
      return res.status(403).json({ error: 'Join this plan first to update your check-in status.' });
    }

    await db
      .update(activityParticipants)
      .set({ attendanceStatus })
      .where(eq(activityParticipants.id, part.id));

    res.json({ ok: true, attendanceStatus });
  } catch (error) {
    console.error('Attendance update error:', error);
    res.status(500).json({ error: 'Could not update attendance status' });
  }
});

// Confirm / update user's availability & preferred dates on a proper plan
app.post('/api/activities/:id/availability', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    if (!actId) return res.status(400).json({ error: 'Invalid activity ID' });

    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });

    const blocked = await getBlockedUserIds(me.id);
    if (!(await canViewActivity(act, me.id, blocked))) {
      return res.status(403).json({ error: 'You cannot respond to this private plan' });
    }

    const { status, selectedDates, note } = req.body ?? {};
    const cleanStatus: 'available' | 'maybe' | 'unavailable' =
      status === 'maybe' || status === 'unavailable' ? status : 'available';

    const cleanDates = Array.isArray(selectedDates)
      ? Array.from(
          new Set(
            selectedDates
              .filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
              .slice(0, 6)
          )
        )
      : cleanStatus === 'unavailable'
      ? []
      : [act.date];

    await db
      .insert(activityAvailability)
      .values({
        activityId: act.id,
        userId: me.id,
        status: cleanStatus,
        selectedDates: cleanDates,
        note: typeof note === 'string' ? note.trim().slice(0, 140) : '',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [activityAvailability.activityId, activityAvailability.userId],
        set: {
          status: cleanStatus,
          selectedDates: cleanDates,
          note: typeof note === 'string' ? note.trim().slice(0, 140) : '',
          updatedAt: new Date(),
        },
      });

    const availRows = await db
      .select()
      .from(activityAvailability)
      .where(eq(activityAvailability.activityId, act.id));
    const uIds = Array.from(new Set(availRows.map((a) => a.userId)));
    const uRows = uIds.length ? await db.select().from(users).where(inArray(users.id, uIds)) : [];
    const uMap = new Map(uRows.map((u) => [u.id, u]));
    const proposedDates =
      Array.isArray(act.proposedDates) && act.proposedDates.length > 0 ? act.proposedDates : [act.date];

    res.json({
      availabilitySummary: buildAvailabilitySummary(availRows, me.id, uMap, proposedDates),
    });
  } catch (error) {
    console.error('Availability update error:', error);
    res.status(500).json({ error: 'Could not save availability' });
  }
});

// Create activity
app.post('/api/activities', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const {
      title,
      description,
      category,
      moodTags,
      date,
      time,
      location,
      budgetPerPerson,
      maxParticipants,
      visibility,
      joinPolicy,
      openToNewPeople,
      groupId,
      inviteeIds,
      imageDataUrl,
      imageUrl,
      activityType,
      skillLevel,
      partnerOfferId,
      isOffCampus,
      proposedDates,
      initialPollQuestion,
      initialPollOptions,
      status: requestedStatus,
      funKit,
      extraFriendIds,
      suggestionKey,
      isSolo,
      cardSnapshot,
      city: requestedCity,
      lat: requestedLat,
      lng: requestedLng,
      placeId: requestedPlaceId,
    } = req.body ?? {};

    if (typeof title !== 'string' || title.trim().length < 3) {
      return res.status(400).json({ error: 'Please provide an activity title (min 3 characters).' });
    }
    if (typeof description !== 'string' || description.trim().length < 5) {
      return res.status(400).json({ error: 'Please provide a short description.' });
    }
    if (typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ error: 'Please choose an activity category.' });
    }
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Please select a valid date.' });
    }
    if (typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) {
      return res.status(400).json({ error: 'Please select a valid time.' });
    }
    if (typeof location !== 'string' || location.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a campus area or location.' });
    }

    const soloFlag = Boolean(isSolo);
    const cleanVisibility = soloFlag
      ? 'friends_only'
      : visibility === 'friends_only' || visibility === 'friends_and_new'
      ? visibility
      : 'open_everyone';
    const cleanJoinPolicy = joinPolicy === 'approval' ? 'approval' : 'direct';
    const cleanOpenToNew =
      soloFlag || cleanVisibility === 'friends_only' ? false : openToNewPeople !== false;
    const budget = Math.max(0, Math.min(20000, Number(budgetPerPerson) || 0));
    const cleanStatus = requestedStatus === 'ongoing' ? 'ongoing' : 'upcoming';

    let cleanGroupId: number | null = null;
    let groupNameForNotif: string | null = null;
    let activeGroupMemberIds: number[] = [];
    if (groupId && !soloFlag) {
      const gId = Number(groupId);
      const [gm] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, gId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active')
          )
        )
        .limit(1);
      if (!gm) {
        return res.status(403).json({ error: 'You must be an active member of the selected group.' });
      }
      cleanGroupId = gId;
      const [grp] = await db.select().from(groups).where(eq(groups.id, gId)).limit(1);
      groupNameForNotif = grp?.name ?? null;
      const allGroupMems = await db
        .select()
        .from(groupMemberships)
        .where(and(eq(groupMemberships.groupId, gId), eq(groupMemberships.status, 'active')));
      activeGroupMemberIds = allGroupMems.map((m) => m.userId).filter((id) => id !== me.id);
    }

    const rawExtraFriends =
      !soloFlag && Array.isArray(extraFriendIds)
        ? Array.from(new Set(extraFriendIds.map(Number).filter((id) => id > 0 && id !== me.id))).slice(0, 20)
        : [];
    const rawInviteeIds =
      !soloFlag && Array.isArray(inviteeIds)
        ? Array.from(new Set(inviteeIds.map(Number).filter((id) => id > 0 && id !== me.id))).slice(0, 20)
        : [];

    let cleanExtraFriends = rawExtraFriends;
    let cleanActivityInviteeIds = rawInviteeIds;
    if (rawExtraFriends.length > 0 || rawInviteeIds.length > 0) {
      const acceptedFriends = await getAcceptedFriendIdsSet(me.id);
      const extraCheck = partitionFriendOnlySelection(rawExtraFriends, acceptedFriends, me.id);
      const inviteCheck = partitionFriendOnlySelection(rawInviteeIds, acceptedFriends, me.id);
      if (extraCheck.rejectedIds.length > 0 || inviteCheck.rejectedIds.length > 0) {
        return res.status(403).json({
          error: 'You can only invite or add accepted friends. Connect with people on Discover first.',
        });
      }
      cleanExtraFriends = extraCheck.allowedIds;
      cleanActivityInviteeIds = inviteCheck.allowedIds;
    }

    const explicitMax = Number(maxParticipants) || 0;
    const exactCrewCount = 1 + activeGroupMemberIds.length + cleanExtraFriends.length;
    const maxPart = soloFlag
      ? 1
      : Math.max(
          explicitMax === 1 ? 1 : 2,
          Math.min(
            50,
            cleanVisibility === 'friends_only'
              ? Math.max(explicitMax || exactCrewCount, exactCrewCount)
              : Math.max(explicitMax || 6, cleanStatus === 'ongoing' ? exactCrewCount + 2 : 2)
          )
        );

    let finalImageUrl: string | null =
      typeof imageUrl === 'string' && imageUrl.startsWith('/src/assets/')
        ? imageUrl
        : CATEGORY_DEFAULT_IMAGES[category] || null;
    if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
      finalImageUrl = await saveUploadedImage(me.id, 'activity', imageDataUrl);
    }

    const cleanMoods = Array.isArray(moodTags)
      ? moodTags.filter((m): m is string => typeof m === 'string').slice(0, 5)
      : [];

    const cleanActivityType =
      activityType === 'sports' || activityType === 'event' || activityType === 'game_night'
        ? activityType
        : category === 'Sports'
        ? 'sports'
        : 'hangout';
    const cleanSkillLevel =
      skillLevel === 'casual' || skillLevel === 'intermediate' || skillLevel === 'competitive'
        ? skillLevel
        : null;
    const cleanPartnerOfferId = partnerOfferId ? Number(partnerOfferId) : null;
    const cleanProposedDates = Array.isArray(proposedDates)
      ? Array.from(
          new Set([
            date,
            ...proposedDates.filter(
              (d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
            ),
          ])
        ).slice(0, 4)
      : [date];

    const cleanCardSnapshot =
      cardSnapshot && typeof cardSnapshot === 'object' && typeof (cardSnapshot as any).title === 'string'
        ? (cardSnapshot as Record<string, unknown>)
        : null;

    const cleanFunKit =
      funKit &&
      typeof funKit === 'object' &&
      typeof funKit.ashokaSpotDetail === 'string' &&
      Array.isArray(funKit.carryItems) &&
      Array.isArray(funKit.makeItFunTips)
        ? {
            ashokaSpotDetail: funKit.ashokaSpotDetail.slice(0, 240),
            carryItems: funKit.carryItems.filter((c: unknown) => typeof c === 'string').slice(0, 8),
            makeItFunTips: funKit.makeItFunTips.filter((t: unknown) => typeof t === 'string').slice(0, 8),
            ...(cleanCardSnapshot ? { planCardSnapshot: cleanCardSnapshot } : {}),
          }
        : cleanCardSnapshot
        ? {
            ashokaSpotDetail: String(cleanCardSnapshot.placeOverview || cleanCardSnapshot.location || location.trim()).slice(0, 240),
            carryItems: [],
            makeItFunTips: Array.isArray(cleanCardSnapshot.actionPointers)
              ? (cleanCardSnapshot.actionPointers as unknown[]).filter((t): t is string => typeof t === 'string').slice(0, 6)
              : [],
            planCardSnapshot: cleanCardSnapshot,
          }
        : null;

    // Enforce strict single-live-plan rule: two plans cannot be simultaneously ongoing for a user
    let myActiveOngoing: Array<typeof activities.$inferSelect> = [];
    if (cleanStatus === 'ongoing') {
      const existingOngoingActs = await db
        .select()
        .from(activities)
        .where(eq(activities.status, 'ongoing'));
      const ongoingPartRows = existingOngoingActs.length
        ? await db
            .select()
            .from(activityParticipants)
            .where(
              and(
                eq(activityParticipants.userId, me.id),
                inArray(
                  activityParticipants.activityId,
                  existingOngoingActs.map((a) => a.id)
                )
              )
            )
        : [];
      const partActIds = new Set(ongoingPartRows.map((p) => p.activityId));
      myActiveOngoing = existingOngoingActs.filter(
        (a) => a.organiserId === me.id || partActIds.has(a.id)
      );
      if (myActiveOngoing.length > 0 && req.body?.replaceExistingLive !== true) {
        return res.status(409).json({
          error: `You already have a live plan running: "${myActiveOngoing[0].title}". Wrap it up first or confirm replacing it before going live with another.`,
          activeOngoingId: myActiveOngoing[0].id,
          activeOngoingTitle: myActiveOngoing[0].title,
          code: 'ALREADY_LIVE_PLAN',
        });
      }
    }

    // Claude-style credit deduction depending on activity scale & location
    const creditCost = getActivityCreditCost({
      isOffCampus: Boolean(isOffCampus),
      category: category.trim(),
      minimumBudget: budget,
    });
    if (me.subscriptionTier === 'free' && !canAffordCreditAction(me.creditsBalance, creditCost)) {
      return res.status(402).json({
        error: `Launching "${title}" requires ${creditCost} credits. Your current balance is ${me.creditsBalance} credits. Tap Refill to top up.`,
      });
    }

    const [created] = await db
      .insert(activities)
      .values({
        title: title.trim().slice(0, 120),
        description: description.trim().slice(0, 600),
        category: category.trim(),
        moodTags: cleanMoods,
        date,
        time,
        timeSlot: deriveTimeSlot(time),
        location: location.trim().slice(0, 160),
        city:
          typeof requestedCity === 'string' && requestedCity.trim()
            ? requestedCity.trim().slice(0, 80)
            : me.locationCity ?? null,
        lat: typeof requestedLat === 'number' && Number.isFinite(requestedLat) ? requestedLat : null,
        lng: typeof requestedLng === 'number' && Number.isFinite(requestedLng) ? requestedLng : null,
        placeId:
          typeof requestedPlaceId === 'string' && requestedPlaceId.trim()
            ? requestedPlaceId.trim().slice(0, 140)
            : null,
        universityId: me.universityId,
        budgetPerPerson: budget,
        maxParticipants: maxPart,
        visibility: cleanVisibility,
        joinPolicy: cleanJoinPolicy,
        openToNewPeople: cleanOpenToNew,
        isOffCampus: Boolean(isOffCampus),
        proposedDates: cleanProposedDates,
        status: cleanStatus,
        activityType: cleanActivityType,
        skillLevel: cleanSkillLevel,
        partnerOfferId: cleanPartnerOfferId,
        imageUrl: finalImageUrl,
        funKitJson: cleanFunKit,
        organiserId: me.id,
        groupId: cleanGroupId,
        startedAt: cleanStatus === 'ongoing' ? new Date() : null,
      })
      .returning();

    let nextBalance = me.creditsBalance;
    if (creditCost > 0) {
      nextBalance = Math.max(0, me.creditsBalance - creditCost);
      await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
      await db.insert(creditTransactions).values({
        userId: me.id,
        amount: -creditCost,
        kind: 'activity_launch',
        description: `Launched ${cleanStatus === 'ongoing' ? 'live hangout' : 'planned activity'}: "${created.title}"`,
      });
    }

    await db.insert(activityAvailability).values({
      activityId: created.id,
      userId: me.id,
      status: 'available',
      selectedDates: cleanProposedDates,
    });

    await db.insert(activityParticipants).values({
      activityId: created.id,
      userId: me.id,
      role: 'organiser',
    });

    // When launching "Do this now" as ongoing, ensure no other plan stays ongoing for this user
    if (cleanStatus === 'ongoing') {
      for (const otherAct of myActiveOngoing) {
        if (otherAct.id === created.id) continue;
        if (otherAct.organiserId === me.id) {
          await db
            .update(activities)
            .set({ status: 'completed', completedAt: new Date() })
            .where(eq(activities.id, otherAct.id));
        } else {
          await db
            .delete(activityParticipants)
            .where(
              and(
                eq(activityParticipants.activityId, otherAct.id),
                eq(activityParticipants.userId, me.id)
              )
            );
        }
      }

      const blocked = await getBlockedUserIds(me.id);
      const enrollIds = Array.from(
        new Set([...activeGroupMemberIds, ...cleanExtraFriends])
      ).filter((uid) => !blocked.has(uid));

      for (const uid of enrollIds) {
        await db
          .insert(activityParticipants)
          .values({
            activityId: created.id,
            userId: uid,
            role: 'participant',
          })
          .onConflictDoNothing();
        await createNotificationIfEnabled(uid, 'activityUpdates', {
          type: 'activity_ongoing',
          title: groupNameForNotif
            ? `${me.name} started "${created.title}" for ${groupNameForNotif}`
            : `${me.name} added you to "${created.title}" right now`,
          body: `Live now at ${created.location}. Open SOCIALISE to join in or view the fun kit.`,
          linkType: 'activity',
          linkId: created.id,
        });
      }
    } else if (cleanGroupId && activeGroupMemberIds.length > 0) {
      const blocked = await getBlockedUserIds(me.id);
      for (const uid of activeGroupMemberIds) {
        if (blocked.has(uid)) continue;
        await createNotificationIfEnabled(uid, 'activityUpdates', {
          type: 'invite',
          title: `${me.name} proposed "${created.title}" for ${groupNameForNotif || 'your squad'}`,
          body: `${created.date} at ${created.time} · ${created.location}`,
          linkType: 'activity',
          linkId: created.id,
        });
      }
    }

    if (cleanGroupId && req.body?.postToGroupChat !== false) {
      await db.insert(groupMessages).values({
        groupId: cleanGroupId,
        userId: me.id,
        content: `Created plan "${created.title}" at ${created.location}`,
        messageType: 'plan_link',
        linkedActivityId: created.id,
      });
    }

    // Record adaptive feedback signal when launched or planned from Decide
    if (typeof suggestionKey === 'string' && suggestionKey.trim()) {
      await db.insert(groupDecisionFeedback).values({
        groupId: cleanGroupId,
        userId: me.id,
        suggestionKey: suggestionKey.trim().slice(0, 120),
        category: created.category,
        isOffCampus: Boolean(isOffCampus),
        signal: cleanStatus === 'ongoing' ? 'launched' : 'planned',
      });
    }

    // Auto-create initial poll if supplied from Plan studio
    if (
      typeof initialPollQuestion === 'string' &&
      initialPollQuestion.trim().length >= 3 &&
      Array.isArray(initialPollOptions)
    ) {
      const cleanOpts = initialPollOptions
        .map((o) => (typeof o === 'string' ? o.trim() : ''))
        .filter(Boolean)
        .slice(0, 6);
      if (cleanOpts.length >= 2) {
        const [createdPoll] = await db
          .insert(polls)
          .values({
            activityId: created.id,
            groupId: cleanGroupId,
            question: initialPollQuestion.trim().slice(0, 160),
            creatorId: me.id,
          })
          .returning();
        await db.insert(pollOptions).values(
          cleanOpts.map((label) => ({
            pollId: createdPoll.id,
            label: label.slice(0, 100),
          }))
        );
      }
    }

    if (cleanActivityInviteeIds.length > 0) {
      const uniqueInvitees = cleanActivityInviteeIds;
      for (const invId of uniqueInvitees) {
        await db
          .insert(activityInvitations)
          .values({
            activityId: created.id,
            inviterId: me.id,
            inviteeId: invId,
            status: 'pending',
          })
          .onConflictDoNothing();
        await createNotificationIfEnabled(invId, 'invites', {
          type: 'invite',
          title: `${me.name} invited you to "${created.title}"`,
          body: `${created.date} at ${created.time} · ${created.location}`,
          linkType: 'activity',
          linkId: created.id,
        });
      }
    }

    // Automatically settle open Decide votes for this creator/group once a plan is finalized
    const openCreatorSessions = await db
      .select()
      .from(decideSessions)
      .where(
        and(
          eq(decideSessions.creatorId, me.id),
          ne(decideSessions.status, 'locked'),
          ne(decideSessions.status, 'cancelled'),
          cleanGroupId ? eq(decideSessions.groupId, cleanGroupId) : isNull(decideSessions.groupId)
        )
      );
    for (const sess of openCreatorSessions) {
      const [updatedSess] = await db
        .update(decideSessions)
        .set({
          status: 'locked',
          lockedActivityId: created.id,
          updatedAt: new Date(),
        })
        .where(eq(decideSessions.id, sess.id))
        .returning();
      if (updatedSess) {
        await notifyDecideSessionParticipants(updatedSess);
      }
    }

    res.status(201).json({
      activity: {
        ...created,
        funKit: created.funKitJson ?? null,
        planCardSnapshot: (created.funKitJson as any)?.planCardSnapshot ?? null,
      },
      creditsBalance: nextBalance,
      creditCost,
    });

  } catch (error: any) {
    console.error('Create activity error:', error);
    res.status(400).json({ error: error.message || 'Could not create activity' });
  }
});

// Edit activity (organiser only)
app.put('/api/activities/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });
    if (act.organiserId !== me.id) {
      return res.status(403).json({ error: 'Only the organiser can edit this activity' });
    }

    const { title, description, date, time, location, budgetPerPerson, maxParticipants, visibility, joinPolicy } =
      req.body ?? {};
    const updates: Partial<typeof activities.$inferInsert> = {};
    if (typeof title === 'string' && title.trim().length >= 3) updates.title = title.trim().slice(0, 120);
    if (typeof description === 'string' && description.trim().length >= 5) {
      updates.description = description.trim().slice(0, 600);
    }
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) updates.date = date;
    if (typeof time === 'string' && /^\d{2}:\d{2}$/.test(time)) {
      updates.time = time;
      updates.timeSlot = deriveTimeSlot(time);
    }
    if (typeof location === 'string' && location.trim().length >= 2) {
      updates.location = location.trim().slice(0, 160);
    }
    if (budgetPerPerson !== undefined) updates.budgetPerPerson = Math.max(0, Number(budgetPerPerson) || 0);
    if (maxParticipants !== undefined) updates.maxParticipants = Math.max(2, Number(maxParticipants) || 6);
    if (visibility === 'friends_only' || visibility === 'open_everyone' || visibility === 'friends_and_new') {
      updates.visibility = visibility;
      updates.openToNewPeople = visibility !== 'friends_only';
    }
    if (joinPolicy === 'direct' || joinPolicy === 'approval') updates.joinPolicy = joinPolicy;

    const [updated] = await db
      .update(activities)
      .set(updates)
      .where(eq(activities.id, act.id))
      .returning();

    const parts = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), ne(activityParticipants.userId, me.id)));
    for (const p of parts) {
      await createNotificationIfEnabled(p.userId, 'activityUpdates', {
        type: 'activity_updated',
        title: `${updated.title} was updated`,
        body: `${updated.date} at ${updated.time} · ${updated.location}`,
        linkType: 'activity',
        linkId: updated.id,
      });
    }

    res.json({ activity: updated });
  } catch (error) {
    console.error('Update activity error:', error);
    res.status(500).json({ error: 'Could not update activity' });
  }
});

// Cancel activity (organiser only)
app.post('/api/activities/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });
    if (act.organiserId !== me.id) {
      return res.status(403).json({ error: 'Only the organiser can cancel this activity' });
    }

    await db.update(activities).set({ status: 'cancelled' }).where(eq(activities.id, act.id));

    const parts = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), ne(activityParticipants.userId, me.id)));
    for (const p of parts) {
      await createNotificationIfEnabled(p.userId, 'activityUpdates', {
        type: 'activity_cancelled',
        title: `${act.title} was cancelled`,
        body: `${me.name} cancelled this plan.`,
        linkType: 'activity',
        linkId: act.id,
      });
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not cancel activity' });
  }
});

// Complete activity & optionally create Memory + Photo (organiser only)
app.post('/api/activities/:id/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });
    if (act.organiserId !== me.id) {
      return res.status(403).json({ error: 'Only the organiser can mark this activity completed' });
    }

    const { caption, photoDataUrl, photoCaption, photos, requirePhotos } = req.body ?? {};
    const incomingPhotos: Array<{ photoDataUrl: string; caption: string }> = [];
    if (Array.isArray(photos)) {
      for (const item of photos.slice(0, 6)) {
        if (item && typeof item.photoDataUrl === 'string' && item.photoDataUrl.startsWith('data:image/')) {
          incomingPhotos.push({
            photoDataUrl: item.photoDataUrl,
            caption: typeof item.caption === 'string' ? item.caption.trim().slice(0, 240) : '',
          });
        }
      }
    }
    if (
      incomingPhotos.length === 0 &&
      typeof photoDataUrl === 'string' &&
      photoDataUrl.startsWith('data:image/')
    ) {
      incomingPhotos.push({
        photoDataUrl,
        caption: typeof photoCaption === 'string' ? photoCaption.trim().slice(0, 240) : '',
      });
    }

    // Photos are optional when completing any hangout or plan.
    await db
      .update(activities)
      .set({ status: 'completed', completedAt: new Date() })
      .where(eq(activities.id, act.id));

    let [mem] = await db.select().from(memories).where(eq(memories.activityId, act.id)).limit(1);
    if (!mem) {
      [mem] = await db
        .insert(memories)
        .values({
          activityId: act.id,
          groupId: act.groupId,
          title: act.title,
          activityDate: act.date,
          caption: typeof caption === 'string' ? caption.trim().slice(0, 400) : '',
          createdById: me.id,
        })
        .returning();
    }

    for (const p of incomingPhotos) {
      const imageUrl = await saveUploadedImage(me.id, 'memory', p.photoDataUrl, mem.id);
      await db.insert(memoryPhotos).values({
        memoryId: mem.id,
        uploaderId: me.id,
        imageUrl,
        caption: p.caption,
      });
    }

    const parts = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), ne(activityParticipants.userId, me.id)));
    for (const p of parts) {
      await createNotificationIfEnabled(p.userId, 'memories', {
        type: 'memory_ready',
        title: `${act.title} wrapped up!`,
        body: 'Add your favourite photos to SOCIALISE Memories.',
        linkType: 'memory',
        linkId: mem.id,
      });
    }

    // Reward organiser +2 credits for completing an activity
    if (act.status !== 'completed') {
      await db
        .update(users)
        .set({ creditsBalance: (me.creditsBalance ?? 15) + 2 })
        .where(eq(users.id, me.id));
      await db.insert(creditTransactions).values({
        userId: me.id,
        amount: 2,
        kind: 'activity_reward',
        description: `Completed "${act.title}"`,
      });
    }

    res.json({ ok: true, memoryId: mem.id });
  } catch (error: any) {
    console.error('Complete activity error:', error);
    res.status(400).json({ error: error.message || 'Could not complete activity' });
  }
});

// Add friends directly into an ongoing or upcoming activity
app.post('/api/activities/:id/add-friends', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });

    const [myPart] = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), eq(activityParticipants.userId, me.id)))
      .limit(1);
    if (!myPart && act.organiserId !== me.id) {
      return res.status(403).json({ error: 'Only participants can add friends to this activity.' });
    }

    const friendIds: number[] = Array.isArray(req.body?.friendIds)
      ? Array.from(
          new Set(
            (req.body.friendIds as unknown[])
              .map((v) => Number(v))
              .filter((id: number) => Number.isFinite(id) && id > 0 && id !== me.id)
          )
        ).slice(0, 20)
      : [];
    if (friendIds.length === 0) {
      return res.status(400).json({ error: 'Select at least 1 friend to add.' });
    }

    const acceptedFriends = await getAcceptedFriendIdsSet(me.id);
    const friendCheck = partitionFriendOnlySelection(friendIds, acceptedFriends, me.id);
    if (friendCheck.rejectedIds.length > 0) {
      return res.status(403).json({
        error: 'You can only add accepted friends to a plan. Send a friend request on Discover first.',
      });
    }

    const blocked = await getBlockedUserIds(me.id);
    const existingParts = await db
      .select()
      .from(activityParticipants)
      .where(eq(activityParticipants.activityId, act.id));
    const existingSet = new Set(existingParts.map((p) => p.userId));

    const toAdd = friendIds.filter((fid) => !blocked.has(fid) && !existingSet.has(fid));
    if (toAdd.length > 0) {
      const nextMax = Math.max(act.maxParticipants, existingParts.length + toAdd.length + 1);
      if (nextMax > act.maxParticipants) {
        await db.update(activities).set({ maxParticipants: nextMax }).where(eq(activities.id, act.id));
      }
      for (const fid of toAdd) {
        await db
          .insert(activityParticipants)
          .values({
            activityId: act.id,
            userId: fid,
            role: 'participant',
          })
          .onConflictDoNothing();
        await createNotificationIfEnabled(fid, 'activityUpdates', {
          type: 'activity_ongoing',
          title: `${me.name} added you to "${act.title}"`,
          body: `${act.status === 'ongoing' ? 'Happening live right now' : `${act.date} · ${act.time}`} at ${act.location}`,
          linkType: 'activity',
          linkId: act.id,
        });
      }
    }

    res.json({ ok: true, addedCount: toAdd.length });
  } catch (error) {
    console.error('Add friends to activity error:', error);
    res.status(500).json({ error: 'Could not add friends to activity' });
  }
});

// Continuous live photo capture during an ongoing activity
app.get('/api/activities/:id/snaps', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });

    const blocked = await getBlockedUserIds(me.id);
    if (!(await canViewActivity(act, me.id, blocked))) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const [mem] = await db.select().from(memories).where(eq(memories.activityId, act.id)).limit(1);
    if (!mem) {
      return res.json({ snaps: [], memoryId: null });
    }

    const photoRows = await db
      .select()
      .from(memoryPhotos)
      .where(eq(memoryPhotos.memoryId, mem.id))
      .orderBy(memoryPhotos.id);

    const uploaderIds = Array.from(new Set(photoRows.map((p) => p.uploaderId)));
    const uploaderRows = uploaderIds.length
      ? await db.select().from(users).where(inArray(users.id, uploaderIds))
      : [];
    const uploaderMap = new Map(uploaderRows.map((u) => [u.id, u]));

    const snaps = photoRows.map((ph) => ({
      id: ph.id,
      uploaderId: ph.uploaderId,
      uploaderName: uploaderMap.get(ph.uploaderId)?.name ?? 'Student',
      imageUrl: attachImageAccessToken(ph.imageUrl, me.id),
      caption: ph.caption,
      canDelete: ph.uploaderId === me.id || act.organiserId === me.id,
      createdAt: ph.createdAt.toISOString(),
    }));

    res.json({ snaps, memoryId: mem.id });
  } catch (error) {
    console.error('Get live activity snaps error:', error);
    res.status(500).json({ error: 'Could not load live photos' });
  }
});

app.post('/api/activities/:id/snap-photo', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });

    const [myPart] = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), eq(activityParticipants.userId, me.id)))
      .limit(1);
    let isGroupMem = false;
    if (act.groupId) {
      const [gm] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, act.groupId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active')
          )
        )
        .limit(1);
      isGroupMem = Boolean(gm);
    }

    if (act.organiserId !== me.id && !myPart && !isGroupMem) {
      return res.status(403).json({ error: 'Only participants can snap live photos for this plan.' });
    }

    const { photoDataUrl, caption } = req.body ?? {};
    if (typeof photoDataUrl !== 'string' || !photoDataUrl.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Valid image data URL is required.' });
    }

    let [mem] = await db.select().from(memories).where(eq(memories.activityId, act.id)).limit(1);
    if (!mem) {
      [mem] = await db
        .insert(memories)
        .values({
          activityId: act.id,
          groupId: act.groupId,
          title: act.title,
          activityDate: act.date,
          caption: '',
          createdById: act.organiserId,
        })
        .returning();
    }

    const existingPhotos = await db
      .select({ total: count() })
      .from(memoryPhotos)
      .where(eq(memoryPhotos.memoryId, mem.id));
    if (Number(existingPhotos[0]?.total ?? 0) >= 12) {
      return res.status(400).json({ error: 'Maximum of 12 photos reached for this hangout.' });
    }

    const imageUrl = await saveUploadedImage(me.id, 'memory', photoDataUrl, mem.id);
    const [insertedPhoto] = await db
      .insert(memoryPhotos)
      .values({
        memoryId: mem.id,
        uploaderId: me.id,
        imageUrl,
        caption: typeof caption === 'string' ? caption.trim().slice(0, 240) : '',
      })
      .returning();

    res.status(201).json({
      snap: {
        id: insertedPhoto.id,
        uploaderId: insertedPhoto.uploaderId,
        uploaderName: me.name,
        imageUrl: attachImageAccessToken(insertedPhoto.imageUrl, me.id),
        caption: insertedPhoto.caption,
        canDelete: true,
        createdAt: insertedPhoto.createdAt.toISOString(),
      },
      memoryId: mem.id,
    });
  } catch (error: any) {
    console.error('Snap live photo error:', error);
    res.status(400).json({ error: error?.message || 'Could not save photo' });
  }
});

app.delete('/api/activities/:id/snaps/:photoId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const photoId = Number(req.params.photoId);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });

    const [mem] = await db.select().from(memories).where(eq(memories.activityId, act.id)).limit(1);
    if (!mem) return res.status(404).json({ error: 'Photo not found' });

    const [photo] = await db
      .select()
      .from(memoryPhotos)
      .where(and(eq(memoryPhotos.id, photoId), eq(memoryPhotos.memoryId, mem.id)))
      .limit(1);
    if (!photo) return res.status(404).json({ error: 'Photo not found' });

    if (photo.uploaderId !== me.id && act.organiserId !== me.id) {
      return res.status(403).json({ error: 'You cannot remove this photo.' });
    }

    await db.delete(memoryPhotos).where(eq(memoryPhotos.id, photo.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete live snap error:', error);
    res.status(500).json({ error: 'Could not delete photo' });
  }
});

// End an ongoing activity & prepare its Memory page entry so user can snap 1..6 mandatory photos
app.post('/api/activities/:id/end', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });

    const [myPart] = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), eq(activityParticipants.userId, me.id)))
      .limit(1);
    let isGroupMem = false;
    if (act.groupId) {
      const [gm] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, act.groupId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active')
          )
        )
        .limit(1);
      isGroupMem = Boolean(gm);
    }

    if (act.organiserId !== me.id && !myPart && !isGroupMem) {
      return res.status(403).json({ error: 'Only participants or group members can end this activity.' });
    }

    const wasCompleted = act.status === 'completed';
    await db
      .update(activities)
      .set({ status: 'completed', completedAt: new Date() })
      .where(eq(activities.id, act.id));

    let [mem] = await db.select().from(memories).where(eq(memories.activityId, act.id)).limit(1);
    if (!mem) {
      [mem] = await db
        .insert(memories)
        .values({
          activityId: act.id,
          groupId: act.groupId,
          title: act.title,
          activityDate: act.date,
          caption: '',
          createdById: me.id,
        })
        .returning();
    }

    const { photos } = req.body || {};
    if (Array.isArray(photos) && photos.length > 0) {
      for (const p of photos) {
        if (p?.photoDataUrl) {
          const imageUrl = await saveUploadedImage(me.id, 'memory', p.photoDataUrl, mem.id);
          await db.insert(memoryPhotos).values({
            memoryId: mem.id,
            uploaderId: me.id,
            imageUrl,
            caption: p.caption || '',
          });
        }
      }
    }

    if (!wasCompleted) {
      await db.insert(groupDecisionFeedback).values({
        groupId: act.groupId,
        userId: me.id,
        suggestionKey: `act-${act.id}`,
        category: act.category,
        isOffCampus: Boolean(act.isOffCampus),
        signal: 'completed',
      });

      const [org] = await db.select().from(users).where(eq(users.id, act.organiserId)).limit(1);
      if (org) {
        await db
          .update(users)
          .set({ creditsBalance: (org.creditsBalance ?? 15) + 2 })
          .where(eq(users.id, org.id));
        await db.insert(creditTransactions).values({
          userId: org.id,
          amount: 2,
          kind: 'activity_reward',
          description: `Completed "${act.title}"`,
        });
      }
    }

    const parts = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), ne(activityParticipants.userId, me.id)));
    for (const p of parts) {
      await createNotificationIfEnabled(p.userId, 'memories', {
        type: 'memory_ready',
        title: `${me.name} wrapped up "${act.title}"`,
        body: 'Snap 1–6 photos in Memories and share to Stories!',
        linkType: 'memory',
        linkId: mem.id,
      });
    }

    res.json({ ok: true, memoryId: mem.id });
  } catch (error) {
    console.error('End ongoing activity error:', error);
    res.status(500).json({ error: 'Could not end activity' });
  }
});

// Join or request to join activity
app.post('/api/activities/:id/join', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });
    if (act.status !== 'upcoming') {
      return res.status(400).json({ error: 'This activity is no longer open for joining.' });
    }

    const blocked = await getBlockedUserIds(me.id);
    if (!(await canViewActivity(act, me.id, blocked))) {
      return res.status(403).json({ error: 'You cannot join this private activity.' });
    }

    const existingPart = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), eq(activityParticipants.userId, me.id)))
      .limit(1);
    if (existingPart.length > 0) {
      return res.json({ status: 'joined' });
    }

    const currentParts = await db
      .select()
      .from(activityParticipants)
      .where(eq(activityParticipants.activityId, act.id));
    if (currentParts.length >= act.maxParticipants) {
      return res.status(400).json({ error: 'All spots for this activity are full.' });
    }

    const [invite] = await db
      .select()
      .from(activityInvitations)
      .where(
        and(
          eq(activityInvitations.activityId, act.id),
          eq(activityInvitations.inviteeId, me.id),
          eq(activityInvitations.status, 'pending')
        )
      )
      .limit(1);

    if (act.joinPolicy === 'direct' || invite) {
      await db.insert(activityParticipants).values({
        activityId: act.id,
        userId: me.id,
        role: 'participant',
      });
      if (invite) {
        await db
          .update(activityInvitations)
          .set({ status: 'accepted' })
          .where(eq(activityInvitations.id, invite.id));
      }
      await createNotificationIfEnabled(act.organiserId, 'activityUpdates', {
        type: 'joined',
        title: `${me.name} joined ${act.title}`,
        body: `${currentParts.length + 1}/${act.maxParticipants} spots filled.`,
        linkType: 'activity',
        linkId: act.id,
      });
      return res.json({ status: 'joined' });
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 240) : '';
    await db
      .insert(joinRequests)
      .values({
        activityId: act.id,
        userId: me.id,
        message,
        status: 'pending',
      })
      .onConflictDoUpdate({
        target: [joinRequests.activityId, joinRequests.userId],
        set: { message, status: 'pending' },
      });

    await createNotificationIfEnabled(act.organiserId, 'joinRequests', {
      type: 'join_request',
      title: `${me.name} requested to join ${act.title}`,
      body: message ? `Message: "${message}"` : 'Tap to review and accept or decline.',
      linkType: 'activity',
      linkId: act.id,
    });

    res.json({ status: 'requested' });
  } catch (error) {
    console.error('Join activity error:', error);
    res.status(500).json({ error: 'Could not join activity' });
  }
});

// Leave activity
app.post('/api/activities/:id/leave', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });
    if (act.organiserId === me.id) {
      return res.status(400).json({ error: 'Organisers cannot leave their own plan—cancel it instead.' });
    }
    await db
      .delete(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), eq(activityParticipants.userId, me.id)));
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not leave activity' });
  }
});

// Invite friends to an activity
app.post('/api/activities/:id/invite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });

    const [part] = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), eq(activityParticipants.userId, me.id)))
      .limit(1);
    if (!part && act.organiserId !== me.id) {
      return res.status(403).json({ error: 'Only participants can invite others to this plan.' });
    }

    const inviteeIds: number[] = Array.isArray(req.body?.inviteeIds)
      ? req.body.inviteeIds.map(Number).filter((id: number) => id > 0 && id !== me.id)
      : [];
    if (inviteeIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one accepted friend to invite.' });
    }

    const acceptedFriends = await getAcceptedFriendIdsSet(me.id);
    const inviteCheck = partitionFriendOnlySelection(inviteeIds, acceptedFriends, me.id);
    if (inviteCheck.rejectedIds.length > 0) {
      return res.status(403).json({
        error: 'You can only invite accepted friends. Connect on Discover first.',
      });
    }
    const validInvitees = inviteCheck.allowedIds;

    for (const invId of validInvitees.slice(0, 15)) {
      await db
        .insert(activityInvitations)
        .values({
          activityId: act.id,
          inviterId: me.id,
          inviteeId: invId,
          status: 'pending',
        })
        .onConflictDoNothing();

      await createNotificationIfEnabled(invId, 'invites', {
        type: 'invite',
        title: `${me.name} invited you to ${act.title}`,
        body: `${act.date} at ${act.time} · ${act.location}`,
        linkType: 'activity',
        linkId: act.id,
      });
    }

    const creditsEarned = calculateInviteCredits(inviteeIds.length);
    const nextBalance = (me.creditsBalance ?? 0) + creditsEarned;
    if (creditsEarned > 0) {
      await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
      await db.insert(creditTransactions).values({
        userId: me.id,
        amount: creditsEarned,
        kind: 'invite_reward',
        description: `Invited ${inviteeIds.length} friend${inviteeIds.length > 1 ? 's' : ''} to "${act.title}" (+${creditsEarned} credits)`,
      });
    }

    res.json({ ok: true, creditsEarned, creditsBalance: nextBalance });
  } catch (error) {
    res.status(500).json({ error: 'Could not send invitations' });
  }
});

// Accept / decline invitation
app.post('/api/invitations/:id/respond', requireAuth, async (req: AuthRequest, res) => {
  try {
    const invId = Number(req.params.id);
    const me = req.dbUser!;
    const action = req.body?.action;
    if (action !== 'accept' && action !== 'decline') {
      return res.status(400).json({ error: 'Action must be accept or decline.' });
    }

    const [inv] = await db
      .select()
      .from(activityInvitations)
      .where(eq(activityInvitations.id, invId))
      .limit(1);
    if (!inv || inv.inviteeId !== me.id) {
      return res.status(404).json({ error: 'Invitation not found' });
    }

    if (action === 'decline') {
      await db
        .update(activityInvitations)
        .set({ status: 'declined' })
        .where(eq(activityInvitations.id, inv.id));
      return res.json({ status: 'declined' });
    }

    const [act] = await db.select().from(activities).where(eq(activities.id, inv.activityId)).limit(1);
    if (!act || act.status !== 'upcoming') {
      return res.status(400).json({ error: 'Activity is no longer available.' });
    }

    const parts = await db
      .select()
      .from(activityParticipants)
      .where(eq(activityParticipants.activityId, act.id));
    if (parts.length >= act.maxParticipants) {
      return res.status(400).json({ error: 'This activity is already full.' });
    }

    await db
      .insert(activityParticipants)
      .values({ activityId: act.id, userId: me.id, role: 'participant' })
      .onConflictDoNothing();
    await db
      .update(activityInvitations)
      .set({ status: 'accepted' })
      .where(eq(activityInvitations.id, inv.id));

    await createNotificationIfEnabled(act.organiserId, 'activityUpdates', {
      type: 'invite_accepted',
      title: `${me.name} accepted your invite to ${act.title}`,
      body: 'They are in the participant list now.',
      linkType: 'activity',
      linkId: act.id,
    });

    res.json({ status: 'accepted' });
  } catch (error) {
    res.status(500).json({ error: 'Could not respond to invitation' });
  }
});

// Accept / reject join request (organiser only)
app.post('/api/join-requests/:id/respond', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reqId = Number(req.params.id);
    const me = req.dbUser!;
    const action = req.body?.action;
    if (action !== 'accept' && action !== 'reject') {
      return res.status(400).json({ error: 'Action must be accept or reject.' });
    }

    const [jr] = await db.select().from(joinRequests).where(eq(joinRequests.id, reqId)).limit(1);
    if (!jr) return res.status(404).json({ error: 'Join request not found' });

    const [act] = await db.select().from(activities).where(eq(activities.id, jr.activityId)).limit(1);
    if (!act || act.organiserId !== me.id) {
      return res.status(403).json({ error: 'Only the organiser can review join requests.' });
    }

    if (action === 'reject') {
      await db.update(joinRequests).set({ status: 'rejected' }).where(eq(joinRequests.id, jr.id));
      return res.json({ status: 'rejected' });
    }

    const parts = await db
      .select()
      .from(activityParticipants)
      .where(eq(activityParticipants.activityId, act.id));
    if (parts.length >= act.maxParticipants) {
      return res.status(400).json({ error: 'Activity is already at maximum capacity.' });
    }

    await db
      .insert(activityParticipants)
      .values({ activityId: act.id, userId: jr.userId, role: 'participant' })
      .onConflictDoNothing();
    await db.update(joinRequests).set({ status: 'accepted' }).where(eq(joinRequests.id, jr.id));

    await createNotificationIfEnabled(jr.userId, 'joinRequests', {
      type: 'request_accepted',
      title: `You're in! ${act.title}`,
      body: `${me.name} accepted your request to join.`,
      linkType: 'activity',
      linkId: act.id,
    });

    res.json({ status: 'accepted' });
  } catch (error) {
    res.status(500).json({ error: 'Could not review join request' });
  }
});

// Create poll on activity
app.post('/api/activities/:id/polls', requireAuth, async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    const me = req.dbUser!;
    const [act] = await db.select().from(activities).where(eq(activities.id, actId)).limit(1);
    if (!act) return res.status(404).json({ error: 'Activity not found' });

    const [part] = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), eq(activityParticipants.userId, me.id)))
      .limit(1);
    if (!part && act.organiserId !== me.id) {
      return res.status(403).json({ error: 'Join the activity before creating a poll.' });
    }

    const { question, options } = req.body ?? {};
    if (typeof question !== 'string' || question.trim().length < 3) {
      return res.status(400).json({ error: 'Please enter a poll question.' });
    }
    const cleanOptions: string[] = Array.isArray(options)
      ? options.map((o) => (typeof o === 'string' ? o.trim() : '')).filter(Boolean).slice(0, 6)
      : [];
    if (cleanOptions.length < 2) {
      return res.status(400).json({ error: 'Provide at least 2 options for the poll.' });
    }

    const [createdPoll] = await db
      .insert(polls)
      .values({
        activityId: act.id,
        question: question.trim().slice(0, 160),
        creatorId: me.id,
      })
      .returning();

    await db.insert(pollOptions).values(
      cleanOptions.map((label) => ({
        pollId: createdPoll.id,
        label: label.slice(0, 100),
      }))
    );

    const parts = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, act.id), ne(activityParticipants.userId, me.id)));
    for (const p of parts) {
      await createNotificationIfEnabled(p.userId, 'polls', {
        type: 'poll_created',
        title: `New poll in ${act.title}`,
        body: createdPoll.question,
        linkType: 'activity',
        linkId: act.id,
      });
    }

    res.status(201).json({ poll: createdPoll });
  } catch (error) {
    res.status(500).json({ error: 'Could not create poll' });
  }
});

// Vote in poll (supports activity polls & dedicated group polls)
app.post('/api/polls/:id/vote', requireAuth, async (req: AuthRequest, res) => {
  try {
    const pollId = Number(req.params.id);
    const optionId = Number(req.body?.optionId);
    const me = req.dbUser!;

    const [poll] = await db.select().from(polls).where(eq(polls.id, pollId)).limit(1);
    if (!poll) return res.status(404).json({ error: 'Poll not found' });
    if (poll.isConfirmed) return res.status(400).json({ error: 'This poll has already been confirmed.' });

    let authorised = false;
    if (poll.activityId) {
      const [part] = await db
        .select()
        .from(activityParticipants)
        .where(and(eq(activityParticipants.activityId, poll.activityId), eq(activityParticipants.userId, me.id)))
        .limit(1);
      authorised = Boolean(part);
    }
    if (!authorised && poll.groupId) {
      const [gm] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, poll.groupId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active')
          )
        )
        .limit(1);
      authorised = Boolean(gm);
    }

    if (!authorised) {
      return res.status(403).json({ error: 'Join the group or activity to vote in this poll.' });
    }

    const [opt] = await db
      .select()
      .from(pollOptions)
      .where(and(eq(pollOptions.id, optionId), eq(pollOptions.pollId, poll.id)))
      .limit(1);
    if (!opt) return res.status(400).json({ error: 'Invalid poll option.' });

    await db
      .insert(pollVotes)
      .values({ pollId: poll.id, optionId: opt.id, userId: me.id })
      .onConflictDoUpdate({
        target: [pollVotes.pollId, pollVotes.userId],
        set: { optionId: opt.id },
      });

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not record vote' });
  }
});

// Confirm poll decision (organiser, poll creator, or group admin)
app.post('/api/polls/:id/confirm', requireAuth, async (req: AuthRequest, res) => {
  try {
    const pollId = Number(req.params.id);
    const optionId = Number(req.body?.optionId);
    const me = req.dbUser!;

    const [poll] = await db.select().from(polls).where(eq(polls.id, pollId)).limit(1);
    if (!poll) return res.status(404).json({ error: 'Poll not found' });

    let canConfirm = poll.creatorId === me.id;
    let actTitle = 'Group Plan';
    if (poll.activityId) {
      const [act] = await db.select().from(activities).where(eq(activities.id, poll.activityId)).limit(1);
      if (act) {
        actTitle = act.title;
        if (act.organiserId === me.id) canConfirm = true;
      }
    }
    if (!canConfirm && poll.groupId) {
      const [gm] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, poll.groupId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active'),
            eq(groupMemberships.role, 'admin')
          )
        )
        .limit(1);
      if (gm) canConfirm = true;
    }

    if (!canConfirm) {
      return res.status(403).json({ error: 'Only the organiser or group admin can confirm the final choice.' });
    }

    const [opt] = await db
      .select()
      .from(pollOptions)
      .where(and(eq(pollOptions.id, optionId), eq(pollOptions.pollId, poll.id)))
      .limit(1);
    if (!opt) return res.status(400).json({ error: 'Invalid option selected.' });

    await db
      .update(polls)
      .set({ isConfirmed: true, confirmedOptionId: opt.id })
      .where(eq(polls.id, poll.id));

    if (poll.activityId) {
      const parts = await db
        .select()
        .from(activityParticipants)
        .where(and(eq(activityParticipants.activityId, poll.activityId), ne(activityParticipants.userId, me.id)));
      for (const p of parts) {
        await createNotificationIfEnabled(p.userId, 'polls', {
          type: 'poll_finalised',
          title: `Plan locked for ${actTitle}`,
          body: `Final choice: ${opt.label}`,
          linkType: 'activity',
          linkId: poll.activityId,
        });
      }
    } else if (poll.groupId) {
      const members = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, poll.groupId),
            eq(groupMemberships.status, 'active'),
            ne(groupMemberships.userId, me.id)
          )
        );
      for (const m of members) {
        await createNotificationIfEnabled(m.userId, 'polls', {
          type: 'poll_finalised',
          title: `Group decision locked`,
          body: `${poll.question} → ${opt.label}`,
          linkType: 'group',
          linkId: poll.groupId,
        });
      }
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not confirm poll decision' });
  }
});

// ============================================================================
// Groups Space Endpoints (My Groups, Discover Open Groups, Invitations, Admin)
// ============================================================================
app.get('/api/groups', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const unis = await db.select().from(universities);
    const uniMap = new Map(unis.map((u) => [u.id, u.shortName || u.name]));

    const myMemberships = await db
      .select()
      .from(groupMemberships)
      .where(eq(groupMemberships.userId, me.id));

    const allGroups = await db
      .select()
      .from(groups)
      .where(eq(groups.isArchived, false))
      .orderBy(desc(groups.createdAt));

    const allMembers = await db.select().from(groupMemberships);
    const allUsers = await db.select().from(users);
    const userMap = new Map(allUsers.map((u) => [u.id, u]));

    const interestRows = await db.select().from(userInterests);
    const interestsByUser = new Map<number, string[]>();
    for (const row of interestRows) {
      const list = interestsByUser.get(row.userId) ?? [];
      list.push(row.interest);
      interestsByUser.set(row.userId, list);
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayMoodRows = await db
      .select()
      .from(dailyMoodCheckins)
      .where(eq(dailyMoodCheckins.date, todayStr));
    const memberMoodByUser = new Map<number, string>();
    for (const row of todayMoodRows) {
      memberMoodByUser.set(row.userId, row.mood);
    }

    const myActiveOrInvitedGroupIds = myMemberships
      .filter((m) => m.status === 'active' || m.status === 'invited')
      .map((m) => m.groupId);

    const activeGroupSet = new Set(
      myMemberships.filter((m) => m.status === 'active').map((m) => m.groupId)
    );
    const invitedGroupSet = new Set(
      myMemberships.filter((m) => m.status === 'invited').map((m) => m.groupId)
    );
    const requestedGroupSet = new Set(
      myMemberships.filter((m) => m.status === 'requested').map((m) => m.groupId)
    );

    const allMessages = myActiveOrInvitedGroupIds.length
      ? await db
          .select()
          .from(groupMessages)
          .where(inArray(groupMessages.groupId, myActiveOrInvitedGroupIds))
          .orderBy(groupMessages.createdAt)
      : [];

    const allGroupActs = await db
      .select()
      .from(activities)
      .orderBy(desc(activities.createdAt));
    const actIds = allGroupActs.map((a) => a.id);
    const allParticipants = actIds.length
      ? await db.select().from(activityParticipants).where(inArray(activityParticipants.activityId, actIds))
      : [];

    // Polls for active groups (either direct groupId or attached to a group activity)
    const activeGroupIds = Array.from(activeGroupSet);
    const activeGroupActIds = allGroupActs
      .filter((a) => a.groupId !== null && activeGroupSet.has(a.groupId))
      .map((a) => a.id);

    const relevantPolls =
      activeGroupIds.length > 0 || activeGroupActIds.length > 0
        ? await db
            .select()
            .from(polls)
            .where(
              activeGroupIds.length > 0 && activeGroupActIds.length > 0
                ? or(inArray(polls.groupId, activeGroupIds), inArray(polls.activityId, activeGroupActIds))
                : activeGroupIds.length > 0
                ? inArray(polls.groupId, activeGroupIds)
                : inArray(polls.activityId, activeGroupActIds)
            )
            .orderBy(desc(polls.createdAt))
        : [];

    const relevantPollIds = relevantPolls.map((p) => p.id);
    const relevantPollOptions = relevantPollIds.length
      ? await db.select().from(pollOptions).where(inArray(pollOptions.pollId, relevantPollIds))
      : [];
    const relevantPollVotes = relevantPollIds.length
      ? await db.select().from(pollVotes).where(inArray(pollVotes.pollId, relevantPollIds))
      : [];

    const actToGroupMap = new Map<number, number>();
    for (const a of allGroupActs) {
      if (a.groupId) actToGroupMap.set(a.id, a.groupId);
    }

    const formatPoll = (p: (typeof relevantPolls)[number]) => {
      const opts = relevantPollOptions.filter((o) => o.pollId === p.id);
      const votes = relevantPollVotes.filter((v) => v.pollId === p.id);
      const myVote = votes.find((v) => v.userId === me.id);
      return {
        id: p.id,
        activityId: p.activityId,
        groupId: p.groupId ?? (p.activityId ? actToGroupMap.get(p.activityId) ?? null : null),
        question: p.question,
        creatorId: p.creatorId,
        isConfirmed: p.isConfirmed,
        confirmedOptionId: p.confirmedOptionId,
        totalVotes: votes.length,
        myVoteOptionId: myVote?.optionId ?? null,
        options: opts.map((o) => ({
          id: o.id,
          label: o.label,
          voteCount: votes.filter((v) => v.optionId === o.id).length,
        })),
      };
    };

    const enrichMyGroup = (g: (typeof allGroups)[number]) => {
      const myMem = myMemberships.find((m) => m.groupId === g.id);
      const isActiveMember = myMem?.status === 'active';
      const activeMembers = allMembers
        .filter((m) => m.groupId === g.id && m.status === 'active')
        .map((m) => {
          const u = userMap.get(m.userId);
          return {
            userId: m.userId,
            role: m.role,
            status: m.status,
            name: u?.name ?? 'Student',
            username: u?.username ?? 'student',
            avatarUrl: u?.avatarUrl ? attachImageAccessToken(u.avatarUrl, me.id) : null,
            batch: u?.batch ?? '',
            bio: u?.bio ?? '',
            interests: interestsByUser.get(m.userId) ?? [],
            todayMood: memberMoodByUser.get(m.userId) ?? null,
          };
        });

      const pendingRequests =
        myMem?.role === 'admin' && isActiveMember
          ? allMembers
              .filter((m) => m.groupId === g.id && m.status === 'requested')
              .map((m) => {
                const u = userMap.get(m.userId);
                return {
                  userId: m.userId,
                  role: m.role,
                  status: m.status,
                  name: u?.name ?? 'Student',
                  username: u?.username ?? 'student',
                  avatarUrl: u?.avatarUrl ? attachImageAccessToken(u.avatarUrl, me.id) : null,
                  batch: u?.batch ?? '',
                  bio: u?.bio ?? '',
                  interests: interestsByUser.get(m.userId) ?? [],
                };
              })
          : [];

      const rawMsgs = isActiveMember
        ? allMessages.filter((msg) => msg.groupId === g.id)
        : [];
      const unreadCount = isActiveMember
        ? countUnreadGroupMessages(rawMsgs, me.id, myMem?.lastReadAt)
        : 0;

      const messages = rawMsgs.slice(-40).map((msg) => {
        const u = userMap.get(msg.userId);
        return {
          id: msg.id,
          userId: msg.userId,
          senderName: u?.name ?? 'Student',
          senderAvatar: u?.avatarUrl ? attachImageAccessToken(u.avatarUrl, me.id) : null,
          content: msg.content,
          messageType: (msg.messageType as 'text' | 'photo' | 'plan_link' | 'poll_share') || 'text',
          imageUrl: msg.imageUrl ? attachImageAccessToken(msg.imageUrl, me.id) : null,
          linkedActivityId: msg.linkedActivityId,
          linkedPollId: msg.linkedPollId,
          createdAt: msg.createdAt,
        };
      });

      const history = allGroupActs
        .filter((a) => a.groupId === g.id)
        .map((a) => {
          const org = userMap.get(a.organiserId);
          const parts = allParticipants.filter((p) => p.activityId === a.id);
          return {
            id: a.id,
            title: a.title,
            description: a.description,
            date: a.date,
            time: a.time,
            timeSlot: a.timeSlot,
            location: a.location,
            budgetPerPerson: a.budgetPerPerson,
            maxParticipants: a.maxParticipants,
            participantCount: parts.length,
            status: a.status,
            category: a.category,
            activityType: a.activityType,
            imageUrl: a.imageUrl ? attachImageAccessToken(a.imageUrl, me.id) : null,
            organiserId: a.organiserId,
            organiserName: org?.name ?? 'Host',
            isParticipant: parts.some((p) => p.userId === me.id),
          };
        });

      const groupPolls = isActiveMember
        ? relevantPolls
            .filter((p) => p.groupId === g.id || (p.activityId && actToGroupMap.get(p.activityId) === g.id))
            .map(formatPoll)
        : [];

      const latestMsg = messages[messages.length - 1];
      const latestAct = history[0];
      const latestUpdate = latestMsg
        ? `${latestMsg.senderName.split(' ')[0]}: ${latestMsg.content}`
        : latestAct
        ? `Plan: ${latestAct.title}`
        : null;

      return {
        ...g,
        defaultMood: g.defaultMood || 'Social',
        mutedNotifications: Boolean(myMem?.mutedNotifications),
        avatarUrl: g.avatarUrl ? attachImageAccessToken(g.avatarUrl, me.id) : null,
        coverUrl: g.coverUrl ? attachImageAccessToken(g.coverUrl, me.id) : null,
        universityName: g.universityId ? uniMap.get(g.universityId) ?? null : null,
        myStatus: myMem?.status ?? 'active',
        myRole: myMem?.role ?? 'member',
        unreadCount,
        latestUpdate,
        members: activeMembers,
        pendingRequests,
        messages,
        activities: history,
        groupPolls,
      };
    };

    const myGroups = allGroups
      .filter((g) => activeGroupSet.has(g.id))
      .map(enrichMyGroup);

    const invitations = allGroups
      .filter((g) => invitedGroupSet.has(g.id))
      .map(enrichMyGroup);

    // Discoverable open groups strictly exclude 'private' groups and groups user already belongs to
    const discoverGroups = allGroups
      .filter(
        (g) =>
          (g.groupType === 'open' || g.groupType === 'temporary') &&
          !activeGroupSet.has(g.id) &&
          !invitedGroupSet.has(g.id)
      )
      .map((g) => {
        const gMembers = allMembers.filter((m) => m.groupId === g.id && m.status === 'active');
        const gUpcoming = allGroupActs.filter((a) => a.groupId === g.id && isActivityUpcoming(a));
        return {
          id: g.id,
          name: g.name,
          tagline: g.tagline,
          description: g.description,
          groupType: g.groupType as 'open' | 'temporary',
          joinPolicy: (g.joinPolicy === 'approval' ? 'approval' : 'direct') as 'direct' | 'approval',
          avatarUrl: g.avatarUrl ? attachImageAccessToken(g.avatarUrl, me.id) : null,
          coverUrl: g.coverUrl ? attachImageAccessToken(g.coverUrl, me.id) : null,
          accentColor: g.accentColor,
          sharedInterests: g.sharedInterests,
          universityId: g.universityId,
          universityName: g.universityId ? uniMap.get(g.universityId) ?? null : null,
          memberCount: gMembers.length,
          upcomingCount: gUpcoming.length,
          myRequestStatus: requestedGroupSet.has(g.id) ? ('requested' as const) : ('none' as const),
          sampleMembers: gMembers.slice(0, 4).map((m) => {
            const u = userMap.get(m.userId);
            return {
              userId: m.userId,
              name: u?.name ?? 'Student',
              avatarUrl: u?.avatarUrl ? attachImageAccessToken(u.avatarUrl, me.id) : null,
            };
          }),
        };
      });

    res.json({ groups: myGroups, myGroups, discoverGroups, invitations });
  } catch (error) {
    console.error('Groups error:', error);
    res.status(500).json({ error: 'Could not load groups' });
  }
});

app.post('/api/groups', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const {
      name,
      tagline,
      description,
      groupType,
      joinPolicy,
      accentColor,
      coverUrl,
      coverDataUrl,
      avatarDataUrl,
      sharedInterests,
      memberIds,
      directAddFriends,
      expiresAt,
    } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a group name.' });
    }

    const cleanType =
      groupType === 'open' || groupType === 'temporary' ? groupType : 'private';
    const cleanJoin = joinPolicy === 'approval' ? 'approval' : 'direct';
    const cleanAccent =
      typeof accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(accentColor)
        ? accentColor
        : '#FF4D29';

    let finalCoverUrl: string | null =
      typeof coverUrl === 'string' && coverUrl.startsWith('/src/assets/')
        ? coverUrl
        : '/src/assets/images/activity_food_dhaba_1795626478366.jpg';
    if (typeof coverDataUrl === 'string' && coverDataUrl.startsWith('data:image/')) {
      finalCoverUrl = await saveUploadedImage(me.id, 'activity', coverDataUrl);
    }

    let finalAvatarUrl: string | null = null;
    if (typeof avatarDataUrl === 'string' && avatarDataUrl.startsWith('data:image/')) {
      finalAvatarUrl = await saveUploadedImage(me.id, 'avatar', avatarDataUrl);
    }

    const cleanInterests = Array.isArray(sharedInterests)
      ? sharedInterests.filter((i): i is string => typeof i === 'string').slice(0, 8)
      : [];

    const parsedExpiry =
      cleanType === 'temporary' && typeof expiresAt === 'string' && expiresAt
        ? new Date(expiresAt)
        : null;

    const [created] = await db
      .insert(groups)
      .values({
        name: name.trim().slice(0, 80),
        tagline: typeof tagline === 'string' ? tagline.trim().slice(0, 100) : '',
        description: typeof description === 'string' ? description.trim().slice(0, 280) : '',
        groupType: cleanType,
        joinPolicy: cleanJoin,
        accentColor: cleanAccent,
        coverUrl: finalCoverUrl,
        avatarUrl: finalAvatarUrl,
        sharedInterests: cleanInterests,
        expiresAt: parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null,
        universityId: me.universityId,
        creatorId: me.id,
      })
      .returning();

    await db.insert(groupMemberships).values({
      groupId: created.id,
      userId: me.id,
      role: 'admin',
      status: 'active',
    });

    if (Array.isArray(memberIds)) {
      const cleanIds = Array.from(
        new Set(memberIds.map(Number).filter((id) => id > 0 && id !== me.id))
      ).slice(0, 20);

      const connectedFriendIds = await getAcceptedFriendIdsSet(me.id);
      const memberCheck = partitionFriendOnlySelection(cleanIds, connectedFriendIds, me.id);
      if (memberCheck.rejectedIds.length > 0) {
        return res.status(403).json({
          error: 'Squads can only add or invite accepted friends. Connect with them on Discover first.',
        });
      }

      for (const uid of cleanIds) {
        const addDirectly = directAddFriends === true && connectedFriendIds.has(uid);
        await db
          .insert(groupMemberships)
          .values({
            groupId: created.id,
            userId: uid,
            role: 'member',
            status: addDirectly ? 'active' : 'invited',
          })
          .onConflictDoNothing();
        await createNotificationIfEnabled(uid, 'invites', {
          type: addDirectly ? 'group_added' : 'group_invited',
          title: addDirectly
            ? `${me.name} created "${created.name}" with you`
            : `${me.name} invited you to "${created.name}"`,
          body: created.tagline || created.description || 'Open Groups to chat and plan together.',
          linkType: 'group',
          linkId: created.id,
        });
      }
    }

    res.status(201).json({ group: created });
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({ error: 'Could not create group' });
  }
});

// Update group settings (active admins only)
app.patch('/api/groups/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    const [myMem] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active'),
          eq(groupMemberships.role, 'admin')
        )
      )
      .limit(1);
    if (!myMem) {
      return res.status(403).json({ error: 'Only group admins can update group settings.' });
    }

    const {
      name,
      tagline,
      description,
      groupType,
      joinPolicy,
      accentColor,
      coverUrl,
      coverDataUrl,
      avatarDataUrl,
      sharedInterests,
      isArchived,
    } = req.body ?? {};

    const updates: Partial<typeof groups.$inferInsert> = {};
    if (typeof name === 'string' && name.trim().length >= 2) updates.name = name.trim().slice(0, 80);
    if (typeof tagline === 'string') updates.tagline = tagline.trim().slice(0, 100);
    if (typeof description === 'string') updates.description = description.trim().slice(0, 280);
    if (groupType === 'private' || groupType === 'open' || groupType === 'temporary') {
      updates.groupType = groupType;
    }
    if (joinPolicy === 'direct' || joinPolicy === 'approval') updates.joinPolicy = joinPolicy;
    if (typeof accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(accentColor)) {
      updates.accentColor = accentColor;
    }
    if (typeof coverUrl === 'string' && coverUrl.startsWith('/src/assets/')) {
      updates.coverUrl = coverUrl;
    }
    if (typeof coverDataUrl === 'string' && coverDataUrl.startsWith('data:image/')) {
      updates.coverUrl = await saveUploadedImage(me.id, 'activity', coverDataUrl, groupId);
    }
    if (typeof avatarDataUrl === 'string' && avatarDataUrl.startsWith('data:image/')) {
      updates.avatarUrl = await saveUploadedImage(me.id, 'avatar', avatarDataUrl, groupId);
    }
    if (Array.isArray(sharedInterests)) {
      updates.sharedInterests = sharedInterests.filter((i): i is string => typeof i === 'string').slice(0, 8);
    }
    if (typeof isArchived === 'boolean') updates.isArchived = isArchived;

    const [updated] = await db
      .update(groups)
      .set(updates)
      .where(eq(groups.id, groupId))
      .returning();

    res.json({ group: updated });
  } catch (error) {
    res.status(500).json({ error: 'Could not update group settings' });
  }
});

// Member-level group notification preference & default vibe update
app.patch('/api/groups/:id/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    const [myMem] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active')
        )
      )
      .limit(1);
    if (!myMem) {
      return res.status(403).json({ error: 'Join this group to customize group preferences.' });
    }

    const { mutedNotifications, defaultMood } = req.body ?? {};
    if (typeof mutedNotifications === 'boolean') {
      await db
        .update(groupMemberships)
        .set({ mutedNotifications })
        .where(eq(groupMemberships.id, myMem.id));
    }
    if (typeof defaultMood === 'string' && defaultMood.trim()) {
      await db
        .update(groups)
        .set({ defaultMood: defaultMood.trim().slice(0, 40) })
        .where(eq(groups.id, groupId));
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Group preferences error:', error);
    res.status(500).json({ error: 'Could not update group preferences' });
  }
});

// Delete group (creator or active admin only)
app.delete('/api/groups/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    const [grp] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
    if (!grp) return res.status(404).json({ error: 'Group not found' });

    const [myMem] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active'),
          eq(groupMemberships.role, 'admin')
        )
      )
      .limit(1);
    if (!myMem && grp.creatorId !== me.id) {
      return res.status(403).json({ error: 'Only an admin can delete this group.' });
    }

    await db.delete(groups).where(eq(groups.id, groupId));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete group' });
  }
});

// Leave group
app.post('/api/groups/:id/leave', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    const activeMembers = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.groupId, groupId), eq(groupMemberships.status, 'active')));
    const myMem = activeMembers.find((m) => m.userId === me.id);
    if (!myMem) return res.status(404).json({ error: 'You are not a member of this group.' });

    const otherAdmins = activeMembers.filter((m) => m.userId !== me.id && m.role === 'admin');
    if (myMem.role === 'admin' && activeMembers.length > 1 && otherAdmins.length === 0) {
      return res.status(400).json({
        error: 'Promote another member to admin in Settings before leaving, or delete the group.',
      });
    }

    await db
      .delete(groupMemberships)
      .where(and(eq(groupMemberships.groupId, groupId), eq(groupMemberships.userId, me.id)));

    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not leave group' });
  }
});

// Mark group chat read
app.post('/api/groups/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    await db
      .update(groupMemberships)
      .set({ lastReadAt: new Date() })
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active')
        )
      );
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not mark group read' });
  }
});

// Join or request to join an open group (strictly blocks private groups)
app.post('/api/groups/:id/join', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    const [grp] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
    if (!grp || grp.isArchived) return res.status(404).json({ error: 'Group not found' });

    if (grp.groupType === 'private') {
      return res.status(403).json({ error: 'Private groups require an invitation to join.' });
    }

    const [existing] = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.groupId, groupId), eq(groupMemberships.userId, me.id)))
      .limit(1);
    if (existing?.status === 'active') {
      return res.json({ status: 'active' });
    }

    const nextStatus = grp.joinPolicy === 'approval' ? 'requested' : 'active';
    await db
      .insert(groupMemberships)
      .values({ groupId, userId: me.id, role: 'member', status: nextStatus })
      .onConflictDoUpdate({
        target: [groupMemberships.groupId, groupMemberships.userId],
        set: { status: nextStatus },
      });

    if (nextStatus === 'requested') {
      const admins = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, groupId),
            eq(groupMemberships.status, 'active'),
            eq(groupMemberships.role, 'admin')
          )
        );
      for (const a of admins) {
        await createNotificationIfEnabled(a.userId, 'joinRequests', {
          type: 'group_join_request',
          title: `${me.name} requested to join ${grp.name}`,
          body: 'Review pending requests inside the Members tab.',
          linkType: 'group',
          linkId: groupId,
        });
      }
    }

    res.json({ status: nextStatus });
  } catch {
    res.status(500).json({ error: 'Could not process group join' });
  }
});

// Respond to a pending group invitation
app.post('/api/groups/:id/invite-respond', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const action = req.body?.action === 'decline' ? 'decline' : 'accept';
    const me = req.dbUser!;

    const [inv] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'invited')
        )
      )
      .limit(1);
    if (!inv) return res.status(404).json({ error: 'Invitation not found.' });

    if (action === 'decline') {
      await db.delete(groupMemberships).where(eq(groupMemberships.id, inv.id));
    } else {
      await db
        .update(groupMemberships)
        .set({ status: 'active', lastReadAt: new Date() })
        .where(eq(groupMemberships.id, inv.id));
    }

    res.json({ ok: true, action });
  } catch {
    res.status(500).json({ error: 'Could not respond to group invitation' });
  }
});

// Invite member to group (active members in private/open groups, or admins)
app.post('/api/groups/:id/members', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const targetUserId = Number(req.body?.userId);
    const mode = req.body?.mode === 'direct' ? 'direct' : 'invite';
    const me = req.dbUser!;

    const [myMem] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active')
        )
      )
      .limit(1);
    if (!myMem) return res.status(403).json({ error: 'You are not an active member of this group.' });

    const [grp] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
    if (!grp) return res.status(404).json({ error: 'Group not found' });

    const acceptedFriends = await getAcceptedFriendIdsSet(me.id);
    if (!acceptedFriends.has(targetUserId)) {
      return res.status(403).json({
        error: 'You can only invite or add accepted friends to a squad.',
      });
    }

    const status = mode === 'direct' && myMem.role === 'admin' ? 'active' : 'invited';
    await db
      .insert(groupMemberships)
      .values({ groupId, userId: targetUserId, role: 'member', status })
      .onConflictDoNothing();

    await createNotificationIfEnabled(targetUserId, 'invites', {
      type: 'group_invited',
      title: status === 'active' ? `Added to "${grp.name}"` : `${me.name} invited you to "${grp.name}"`,
      body: grp.tagline || `${me.name} invited you to join ${grp.name}.`,
      linkType: 'group',
      linkId: groupId,
    });

    res.json({ ok: true, status });
  } catch (error) {
    res.status(500).json({ error: 'Could not add member' });
  }
});

// Admin member management (approve/decline request, promote, demote, remove)
app.post('/api/groups/:id/members/:targetUserId/manage', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const targetUserId = Number(req.params.targetUserId);
    const action = req.body?.action;
    const me = req.dbUser!;

    const [myMem] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active'),
          eq(groupMemberships.role, 'admin')
        )
      )
      .limit(1);
    if (!myMem) return res.status(403).json({ error: 'Admin permission required.' });

    const [target] = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.groupId, groupId), eq(groupMemberships.userId, targetUserId)))
      .limit(1);
    if (!target) return res.status(404).json({ error: 'Member or request not found.' });

    if (action === 'approve_request') {
      await db
        .update(groupMemberships)
        .set({ status: 'active', lastReadAt: new Date() })
        .where(eq(groupMemberships.id, target.id));
    } else if (action === 'decline_request' || action === 'remove') {
      if (targetUserId === me.id) {
        return res.status(400).json({ error: 'Use Leave group instead of removing yourself.' });
      }
      await db.delete(groupMemberships).where(eq(groupMemberships.id, target.id));
    } else if (action === 'promote') {
      await db.update(groupMemberships).set({ role: 'admin' }).where(eq(groupMemberships.id, target.id));
    } else if (action === 'demote') {
      await db.update(groupMemberships).set({ role: 'member' }).where(eq(groupMemberships.id, target.id));
    } else {
      return res.status(400).json({ error: 'Invalid member management action.' });
    }

    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not manage group member' });
  }
});

// Add or remove saved places & activity ideas inside a group
app.post('/api/groups/:id/ideas', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    const [myMem] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active')
        )
      )
      .limit(1);
    if (!myMem) return res.status(403).json({ error: 'Only group members can update saved ideas.' });

    const [grp] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
    if (!grp) return res.status(404).json({ error: 'Group not found' });

    const currentIdeas = Array.isArray(grp.savedIdeas) ? grp.savedIdeas : [];
    const { action, ideaId, title, category, note } = req.body ?? {};

    let nextIdeas = currentIdeas;
    if (action === 'remove' && typeof ideaId === 'string') {
      nextIdeas = currentIdeas.filter((i) => i.id !== ideaId);
    } else {
      if (typeof title !== 'string' || title.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter a place or idea title.' });
      }
      nextIdeas = [
        {
          id: `idea-${Date.now()}`,
          title: title.trim().slice(0, 80),
          category: typeof category === 'string' && category.trim() ? category.trim() : 'Food',
          note: typeof note === 'string' ? note.trim().slice(0, 120) : undefined,
          authorName: me.name.split(' ')[0],
        },
        ...currentIdeas,
      ].slice(0, 20);
    }

    await db.update(groups).set({ savedIdeas: nextIdeas }).where(eq(groups.id, groupId));
    res.json({ savedIdeas: nextIdeas });
  } catch {
    res.status(500).json({ error: 'Could not update saved ideas' });
  }
});

// Create poll directly inside a group (and optionally share to chat)
app.post('/api/groups/:id/polls', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    const [myMem] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active')
        )
      )
      .limit(1);
    if (!myMem) return res.status(403).json({ error: 'Only group members can create a group poll.' });

    const { question, options, shareToChat } = req.body ?? {};
    if (typeof question !== 'string' || question.trim().length < 3) {
      return res.status(400).json({ error: 'Please enter a poll question.' });
    }
    const cleanOptions: string[] = Array.isArray(options)
      ? options.map((o) => (typeof o === 'string' ? o.trim() : '')).filter(Boolean).slice(0, 6)
      : [];
    if (cleanOptions.length < 2) {
      return res.status(400).json({ error: 'Provide at least 2 poll options.' });
    }

    const [createdPoll] = await db
      .insert(polls)
      .values({
        groupId,
        activityId: null,
        question: question.trim().slice(0, 160),
        creatorId: me.id,
      })
      .returning();

    await db.insert(pollOptions).values(
      cleanOptions.map((label) => ({
        pollId: createdPoll.id,
        label: label.slice(0, 100),
      }))
    );

    if (shareToChat !== false) {
      await db.insert(groupMessages).values({
        groupId,
        userId: me.id,
        content: createdPoll.question,
        messageType: 'poll_share',
        linkedPollId: createdPoll.id,
      });
    }

    res.status(201).json({ poll: createdPoll });
  } catch (error) {
    console.error('Create group poll error:', error);
    res.status(500).json({ error: 'Could not create group poll' });
  }
});

// Send rich group message (text, photo, plan link, or poll share)
app.post('/api/groups/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    const { content, messageType, imageDataUrl, linkedActivityId, linkedPollId } = req.body ?? {};

    const [myMem] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active')
        )
      )
      .limit(1);
    if (!myMem) return res.status(403).json({ error: 'Join this group to send messages.' });

    const cleanType =
      messageType === 'photo' || messageType === 'plan_link' || messageType === 'poll_share'
        ? messageType
        : 'text';

    let savedImageUrl: string | null = null;
    if (cleanType === 'photo') {
      if (typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:image/')) {
        return res.status(400).json({ error: 'Please select a valid photo to share.' });
      }
      savedImageUrl = await saveUploadedImage(me.id, 'memory', imageDataUrl, groupId);
    }

    const cleanContent =
      typeof content === 'string' && content.trim()
        ? content.trim().slice(0, 500)
        : cleanType === 'photo'
        ? 'Shared a photograph'
        : cleanType === 'plan_link'
        ? 'Shared a plan in chat'
        : cleanType === 'poll_share'
        ? 'Shared a poll in chat'
        : '';

    if (!cleanContent && !savedImageUrl) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const [msg] = await db
      .insert(groupMessages)
      .values({
        groupId,
        userId: me.id,
        content: cleanContent,
        messageType: cleanType,
        imageUrl: savedImageUrl,
        linkedActivityId: linkedActivityId ? Number(linkedActivityId) : null,
        linkedPollId: linkedPollId ? Number(linkedPollId) : null,
      })
      .returning();

    await db
      .update(groupMemberships)
      .set({ lastReadAt: new Date() })
      .where(eq(groupMemberships.id, myMem.id));

    const serializedMessage = {
      ...msg,
      senderName: me.name,
      senderAvatar: me.avatarUrl,
      imageUrl: msg.imageUrl ? attachImageAccessToken(msg.imageUrl, me.id) : null,
      createdAt: msg.createdAt.toISOString(),
    };

    const [grpRow] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
    const activeMembers = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.groupId, groupId), eq(groupMemberships.status, 'active')));

    for (const m of activeMembers) {
      pushRealtimeEvent(m.userId, {
        type: 'group:message',
        groupId,
        groupName: grpRow?.name ?? 'Squad Chat',
        message: {
          ...serializedMessage,
          imageUrl: msg.imageUrl ? attachImageAccessToken(msg.imageUrl, m.userId) : null,
        },
      });
      if (m.userId !== me.id && !m.mutedNotifications) {
        await createNotificationIfEnabled(m.userId, 'invites', {
          type: 'group_message',
          title: `${me.name.split(' ')[0]} in ${grpRow?.name ?? 'Squad Chat'}`,
          body: cleanContent.length > 85 ? `${cleanContent.slice(0, 82)}...` : cleanContent,
          linkType: 'group',
          linkId: groupId,
        });
      }
    }

    res.status(201).json({
      message: serializedMessage,
    });
  } catch (error) {
    console.error('Group message error:', error);
    res.status(500).json({ error: 'Could not send message' });
  }
});

// Ring/Call group for Breakfast, Lunch, Snacks, Dinner, or Late-Night Maggi with time + message
app.post('/api/groups/:id/meal-call', requireAuth, async (req: AuthRequest, res) => {
  try {
    const groupId = Number(req.params.id);
    const me = req.dbUser!;
    const { mealType, whenText, location, message } = req.body ?? {};

    const [myMem] = await db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, groupId),
          eq(groupMemberships.userId, me.id),
          eq(groupMemberships.status, 'active')
        )
      )
      .limit(1);
    if (!myMem) {
      return res.status(403).json({ error: 'Join this group to call members for a meal.' });
    }

    const preset = getMealCallPreset(typeof mealType === 'string' ? mealType : 'lunch');
    const cleanWhen =
      typeof whenText === 'string' && whenText.trim()
        ? whenText.trim().slice(0, 80)
        : 'Right now';
    const cleanSpot =
      typeof location === 'string' && location.trim()
        ? location.trim().slice(0, 120)
        : preset.defaultSpot;
    const cleanMsg =
      typeof message === 'string' && message.trim()
        ? message.trim().slice(0, 240)
        : preset.defaultMessage;

    const chatText = `${preset.emoji} ${preset.label} Call · When: ${cleanWhen} · Where: ${cleanSpot}${
      cleanMsg ? ` — "${cleanMsg}"` : ''
    }`;

    const [msg] = await db
      .insert(groupMessages)
      .values({
        groupId,
        userId: me.id,
        content: chatText,
        messageType: 'meal_call',
      })
      .returning();

    await db
      .update(groupMemberships)
      .set({ lastReadAt: new Date() })
      .where(eq(groupMemberships.id, myMem.id));

    const [grpRow] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
    const groupName = grpRow?.name ?? 'Squad';

    const serializedMessage = {
      ...msg,
      senderName: me.name,
      senderAvatar: me.avatarUrl,
      imageUrl: null,
      createdAt: msg.createdAt.toISOString(),
    };

    const mealCallPayload = {
      id: msg.id,
      groupId,
      groupName,
      callerId: me.id,
      callerName: me.name,
      callerAvatar: me.avatarUrl,
      mealType: preset.mealType,
      mealLabel: preset.label,
      emoji: preset.emoji,
      whenText: cleanWhen,
      location: cleanSpot,
      message: cleanMsg,
      createdAt: msg.createdAt.toISOString(),
    };

    const activeMembers = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.groupId, groupId), eq(groupMemberships.status, 'active')));

    for (const m of activeMembers) {
      pushRealtimeEvent(m.userId, {
        type: 'group:message',
        groupId,
        groupName,
        message: serializedMessage,
      });

      if (m.userId !== me.id && !m.mutedNotifications) {
        pushRealtimeEvent(m.userId, {
          type: 'group:meal_call',
          mealCall: mealCallPayload,
        });

        await createNotificationIfEnabled(m.userId, 'invites', {
          type: 'meal_call',
          title: `${preset.emoji} ${me.name.split(' ')[0]} called ${groupName} for ${preset.label}`,
          body: `When: ${cleanWhen} · ${cleanSpot} — ${cleanMsg}`,
          linkType: 'group',
          linkId: groupId,
        });
      }
    }

    res.status(201).json({
      ok: true,
      mealCall: mealCallPayload,
      message: serializedMessage,
    });
  } catch (error) {
    console.error('Group meal call error:', error);
    res.status(500).json({ error: 'Could not send meal call alert.' });
  }
});

// Unified Meal Ring endpoint: ring either a Squad (groupId) OR individual Friend(s) (friendIds)
app.post('/api/meal-call', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const {
      targetType,
      groupId,
      friendIds,
      mealType,
      whenText,
      location,
      message,
    } = req.body ?? {};

    const preset = getMealCallPreset(typeof mealType === 'string' ? mealType : 'lunch');
    const cleanWhen =
      typeof whenText === 'string' && whenText.trim()
        ? whenText.trim().slice(0, 80)
        : 'Right now';
    const cleanSpot =
      typeof location === 'string' && location.trim()
        ? location.trim().slice(0, 120)
        : preset.defaultSpot;
    const cleanMsg =
      typeof message === 'string' && message.trim()
        ? message.trim().slice(0, 240)
        : preset.defaultMessage;

    if (targetType === 'group' || (groupId && Number(groupId) > 0 && !Array.isArray(friendIds))) {
      const gId = Number(groupId);
      const [myMem] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, gId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active')
          )
        )
        .limit(1);
      if (!myMem) {
        return res.status(403).json({ error: 'Join this squad to ring members for a meal.' });
      }

      const chatText = `${preset.emoji} ${preset.label} Call · When: ${cleanWhen} · Where: ${cleanSpot}${
        cleanMsg ? ` — "${cleanMsg}"` : ''
      }`;
      const [msg] = await db
        .insert(groupMessages)
        .values({
          groupId: gId,
          userId: me.id,
          content: chatText,
          messageType: 'meal_call',
        })
        .returning();

      const [grpRow] = await db.select().from(groups).where(eq(groups.id, gId)).limit(1);
      const groupName = grpRow?.name ?? 'Squad';

      const mealCallPayload = {
        id: msg.id,
        groupId: gId,
        groupName,
        isDirect: false,
        callerId: me.id,
        callerName: me.name,
        callerAvatar: me.avatarUrl,
        mealType: preset.mealType,
        mealLabel: preset.label,
        emoji: preset.emoji,
        whenText: cleanWhen,
        location: cleanSpot,
        message: cleanMsg,
        createdAt: msg.createdAt.toISOString(),
      };

      const activeMembers = await db
        .select()
        .from(groupMemberships)
        .where(and(eq(groupMemberships.groupId, gId), eq(groupMemberships.status, 'active')));

      for (const m of activeMembers) {
        pushRealtimeEvent(m.userId, {
          type: 'group:message',
          groupId: gId,
          groupName,
          message: {
            ...msg,
            senderName: me.name,
            senderAvatar: me.avatarUrl,
            imageUrl: null,
            createdAt: msg.createdAt.toISOString(),
          },
        });
        if (m.userId !== me.id && !m.mutedNotifications) {
          pushRealtimeEvent(m.userId, { type: 'group:meal_call', mealCall: mealCallPayload });
          await createNotificationIfEnabled(m.userId, 'invites', {
            type: 'meal_call',
            title: `${preset.emoji} ${me.name.split(' ')[0]} called ${groupName} for ${preset.label}`,
            body: `When: ${cleanWhen} · ${cleanSpot} — ${cleanMsg}`,
            linkType: 'group',
            linkId: gId,
          });
        }
      }

      return res.status(201).json({ ok: true, mealCall: mealCallPayload });
    }

    const cleanFriendIds: number[] = Array.isArray(friendIds)
      ? Array.from(new Set(friendIds.map(Number).filter((id) => Number.isFinite(id) && id > 0 && id !== me.id))).slice(0, 12)
      : [];
    if (cleanFriendIds.length === 0) {
      return res.status(400).json({ error: 'Choose a squad or at least one accepted friend to ring.' });
    }

    const acceptedFriends = await getAcceptedFriendIdsSet(me.id);
    const ringCheck = partitionFriendOnlySelection(cleanFriendIds, acceptedFriends, me.id);
    if (ringCheck.rejectedIds.length > 0) {
      return res.status(403).json({
        error: 'You can only send meal calls to accepted friends.',
      });
    }

    const targetFriends = await db.select().from(users).where(inArray(users.id, ringCheck.allowedIds));
    if (targetFriends.length === 0) {
      return res.status(404).json({ error: 'Selected friends were not found.' });
    }

    const targetLabel =
      targetFriends.length === 1
        ? targetFriends[0].name
        : `${targetFriends[0].name.split(' ')[0]} + ${targetFriends.length - 1}`;
    const dmBody = `${preset.emoji} ${preset.label} Call · When: ${cleanWhen} · Where: ${cleanSpot}${
      cleanMsg ? ` — "${cleanMsg}"` : ''
    }`;

    const mealCallId = Date.now();
    const mealCallPayload = {
      id: mealCallId,
      groupId: 0,
      groupName: targetLabel,
      isDirect: true,
      callerId: me.id,
      callerName: me.name,
      callerAvatar: me.avatarUrl,
      mealType: preset.mealType,
      mealLabel: preset.label,
      emoji: preset.emoji,
      whenText: cleanWhen,
      location: cleanSpot,
      message: cleanMsg,
      createdAt: new Date().toISOString(),
    };

    for (const friend of targetFriends) {
      const [insertedDm] = await db
        .insert(directMessages)
        .values({
          senderId: me.id,
          recipientId: friend.id,
          content: dmBody,
          isRead: false,
        })
        .returning();

      const serializedDm = {
        ...insertedDm,
        createdAt: insertedDm.createdAt.toISOString(),
      };

      pushRealtimeEvent(friend.id, {
        type: 'dm:message',
        senderName: me.name,
        senderAvatar: me.avatarUrl,
        message: serializedDm,
      });
      pushRealtimeEvent(me.id, {
        type: 'dm:message',
        message: serializedDm,
      });
      pushRealtimeEvent(friend.id, { type: 'group:meal_call', mealCall: mealCallPayload });

      await createNotificationIfEnabled(friend.id, 'invites', {
        type: 'meal_call',
        title: `${preset.emoji} ${me.name.split(' ')[0]} is ringing you for ${preset.label}`,
        body: `When: ${cleanWhen} · ${cleanSpot} — ${cleanMsg}`,
        linkType: 'dm',
        linkId: me.id,
      });
    }

    res.status(201).json({ ok: true, mealCall: mealCallPayload });
  } catch (error) {
    console.error('Unified meal call error:', error);
    res.status(500).json({ error: 'Could not ring selected friends or squad.' });
  }
});

// Memories & Instagram-Style Stories (Personal, Group, Friends & Campus Stories)
app.get('/api/memories', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const blocked = await getBlockedUserIds(me.id);

    const myPartRows = await db
      .select()
      .from(activityParticipants)
      .where(eq(activityParticipants.userId, me.id));
    const myActivityIds = new Set(myPartRows.map((p) => p.activityId));

    const myGroupRows = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active')));
    const myGroupIds = new Set(myGroupRows.map((g) => g.groupId));

    const connRows = await db
      .select()
      .from(socialConnections)
      .where(
        and(
          eq(socialConnections.status, 'connected'),
          or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id))
        )
      );
    const friendUserIds = new Set<number>(
      connRows.map((c) => (c.requesterId === me.id ? c.targetUserId : c.requesterId))
    );

    const allMemories = await db.select().from(memories).orderBy(desc(memories.activityDate), desc(memories.id));
    const actIdsAll = allMemories.map((m) => m.activityId);
    const actRowsAll = actIdsAll.length
      ? await db.select().from(activities).where(inArray(activities.id, actIdsAll))
      : [];
    const actMap = new Map(actRowsAll.map((a) => [a.id, a]));

    const now = new Date();
    const isStoryCurrentlyActive = (m: typeof memories.$inferSelect) =>
      m.storyVisibility !== 'private' &&
      (m.storyExpiresAt === null || new Date(m.storyExpiresAt) > now);

    const authorisedMemories = allMemories.filter((m) => {
      if (blocked.has(m.createdById)) return false;
      const linkedAct = actMap.get(m.activityId);
      if (linkedAct && linkedAct.status === 'ongoing') return false;
      if (myActivityIds.has(m.activityId) || (m.groupId !== null && myGroupIds.has(m.groupId))) {
        return true;
      }
      if (!isStoryCurrentlyActive(m)) return false;
      if (m.storyVisibility === 'friends' && friendUserIds.has(m.createdById)) return true;
      if (m.storyVisibility === 'campus') {
        if (!linkedAct?.universityId || !me.universityId || linkedAct.universityId === me.universityId) {
          return true;
        }
      }
      return false;
    });

    if (authorisedMemories.length === 0) {
      return res.json({ myMemories: [], groupMemories: [], storyMemories: [] });
    }

    const memIds = authorisedMemories.map((m) => m.id);
    const actIds = authorisedMemories.map((m) => m.activityId);

    const photos = await db
      .select()
      .from(memoryPhotos)
      .where(inArray(memoryPhotos.memoryId, memIds))
      .orderBy(memoryPhotos.id);

    const participants = await db
      .select()
      .from(activityParticipants)
      .where(inArray(activityParticipants.activityId, actIds));

    const viewRows = await db
      .select()
      .from(memoryStoryViews)
      .where(inArray(memoryStoryViews.memoryId, memIds));

    const reactionRows = await db
      .select()
      .from(memoryReactions)
      .where(inArray(memoryReactions.memoryId, memIds));

    const groupRows = myGroupIds.size
      ? await db.select().from(groups).where(inArray(groups.id, Array.from(myGroupIds)))
      : [];
    const groupMap = new Map(groupRows.map((g) => [g.id, g]));

    const userIds = Array.from(
      new Set([
        ...authorisedMemories.map((m) => m.createdById),
        ...participants.map((p) => p.userId),
        ...photos.map((ph) => ph.uploaderId),
        ...viewRows.map((v) => v.viewerId),
      ])
    );
    const userRows = userIds.length
      ? await db.select().from(users).where(inArray(users.id, userIds))
      : [];
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    const formatted = authorisedMemories.map((m) => {
      const mParts = participants
        .filter((p) => p.activityId === m.activityId)
        .map((p) => {
          const u = userMap.get(p.userId);
          return {
            userId: p.userId,
            name: u?.name ?? 'Student',
            username: u?.username ?? 'student',
            avatarUrl: u?.avatarUrl ? attachImageAccessToken(u.avatarUrl, me.id) : null,
          };
        });
      const mPhotos = photos
        .filter((ph) => ph.memoryId === m.id)
        .map((ph) => {
          const u = userMap.get(ph.uploaderId);
          return {
            id: ph.id,
            uploaderId: ph.uploaderId,
            uploaderName: u?.name ?? 'Student',
            imageUrl: attachImageAccessToken(ph.imageUrl, me.id),
            caption: ph.caption,
            canDelete: ph.uploaderId === me.id,
            createdAt: ph.createdAt,
          };
        });

      const mViews = viewRows
        .filter((v) => v.memoryId === m.id)
        .map((v) => {
          const vu = userMap.get(v.viewerId);
          return {
            userId: v.viewerId,
            name: vu?.name ?? 'Student',
            username: vu?.username ?? 'student',
            avatarUrl: vu?.avatarUrl ? attachImageAccessToken(vu.avatarUrl, me.id) : null,
            viewedAt: v.viewedAt.toISOString(),
          };
        });

      const mReacts = reactionRows.filter((r) => r.memoryId === m.id);
      const countByEmoji = new Map<string, number>();
      let myReaction: string | null = null;
      for (const r of mReacts) {
        countByEmoji.set(r.emoji, (countByEmoji.get(r.emoji) ?? 0) + 1);
        if (r.userId === me.id) myReaction = r.emoji;
      }
      const reactionCounts = Array.from(countByEmoji.entries()).map(([emoji, count]) => ({
        emoji,
        count,
      }));

      const creator = userMap.get(m.createdById);
      const grp = m.groupId ? groupMap.get(m.groupId) : null;
      const act = actMap.get(m.activityId);
      const activeStory = isStoryCurrentlyActive(m) && mPhotos.length > 0;
      const isPrivateMember =
        myActivityIds.has(m.activityId) || (m.groupId !== null && myGroupIds.has(m.groupId));

      return {
        id: m.id,
        activityId: m.activityId,
        groupId: m.groupId,
        groupName: grp?.name ?? null,
        groupAccentColor: grp?.accentColor ?? null,
        category: act?.category ?? undefined,
        location: act?.location ?? undefined,
        budgetPerPerson: act?.budgetPerPerson ?? undefined,
        time: act?.time ?? undefined,
        title: m.title,
        activityDate: m.activityDate,
        caption: m.caption,
        participants: mParts,
        photos: mPhotos,
        isMyActivity: isPrivateMember,
        storyVisibility: (m.storyVisibility || 'private') as 'private' | 'friends' | 'campus',
        storySharedAt: m.storySharedAt ? m.storySharedAt.toISOString() : null,
        storyExpiresAt: m.storyExpiresAt ? m.storyExpiresAt.toISOString() : null,
        isStoryActive: activeStory,
        hasViewedStory: mViews.some((v) => v.userId === me.id) || m.createdById === me.id,
        storyCreatorId: m.createdById,
        storyCreatorName: creator?.name ?? 'Student',
        storyCreatorUsername: creator?.username ?? 'student',
        storyCreatorAvatar: creator?.avatarUrl ? attachImageAccessToken(creator.avatarUrl, me.id) : null,
        reactionCounts,
        myReaction,
        storyViews: isPrivateMember || m.createdById === me.id ? mViews : [],
        storyViewCount: mViews.length,
      };
    });

    const myMemories = formatted.filter((m) => m.isMyActivity);
    const groupMemories = Array.from(myGroupIds).map((gId) => {
      const grp = groupMap.get(gId);
      return {
        groupId: gId,
        groupName: grp?.name ?? 'Group',
        description: grp?.description ?? '',
        accentColor: grp?.accentColor ?? '#FF4D29',
        memories: formatted.filter((m) => m.groupId === gId),
      };
    });
    const storyMemories = formatted
      .filter((m) => m.isStoryActive)
      .sort((a, b) => {
        if (a.hasViewedStory !== b.hasViewedStory) return a.hasViewedStory ? 1 : -1;
        return (b.storySharedAt || b.activityDate).localeCompare(a.storySharedAt || a.activityDate);
      });

    res.json({ myMemories, groupMemories, storyMemories });
  } catch (error) {
    console.error('Memories error:', error);
    res.status(500).json({ error: 'Could not load memories' });
  }
});

// Create a brand new Memory straight from camera (requires 1..6 photographs)
app.post('/api/memories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const {
      title,
      caption,
      location,
      activityDate,
      groupId,
      participantIds,
      photos,
      storyVisibility,
    } = req.body ?? {};

    if (typeof title !== 'string' || title.trim().length < 2) {
      return res.status(400).json({ error: 'Give this memory a short title.' });
    }

    const validPhotos: Array<{ photoDataUrl: string; caption: string }> = [];
    if (Array.isArray(photos)) {
      for (const item of photos.slice(0, 6)) {
        if (item && typeof item.photoDataUrl === 'string' && item.photoDataUrl.startsWith('data:image/')) {
          validPhotos.push({
            photoDataUrl: item.photoDataUrl,
            caption: typeof item.caption === 'string' ? item.caption.trim().slice(0, 240) : '',
          });
        }
      }
    }

    if (validPhotos.length === 0) {
      return res.status(400).json({
        error: 'Photographs are mandatory — snap at least 1 photo (up to 6) to save a memory.',
      });
    }

    let validGroupId: number | null = null;
    if (groupId !== null && groupId !== undefined && Number(groupId) > 0) {
      const gId = Number(groupId);
      const [gm] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, gId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active')
          )
        )
        .limit(1);
      if (gm) {
        validGroupId = gId;
      }
    }

    const cleanStoryVis =
      storyVisibility === 'friends' || storyVisibility === 'campus' ? storyVisibility : 'private';
    const storyNow = cleanStoryVis !== 'private' ? new Date() : null;
    const storyExp = cleanStoryVis !== 'private' ? new Date(Date.now() + 24 * 3600 * 1000) : null;

    const cleanDate =
      typeof activityDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(activityDate)
        ? activityDate
        : new Date().toISOString().slice(0, 10);
    const cleanLocation =
      typeof location === 'string' && location.trim().length > 0
        ? location.trim().slice(0, 120)
        : me.locationLabel || 'Selected Spot';
    const cleanCaption = typeof caption === 'string' ? caption.trim().slice(0, 400) : '';
    const nowTime = `${String(new Date().getHours()).padStart(2, '0')}:${String(
      new Date().getMinutes()
    ).padStart(2, '0')}`;

    const [act] = await db
      .insert(activities)
      .values({
        title: title.trim().slice(0, 120),
        description: cleanCaption || `Captured live at ${cleanLocation}`,
        category: 'Social',
        moodTags: ['chill', 'outgoing'],
        date: cleanDate,
        time: nowTime,
        timeSlot: deriveTimeSlot(nowTime),
        location: cleanLocation,
        universityId: me.universityId,
        budgetPerPerson: 0,
        maxParticipants: 10,
        visibility: validGroupId ? 'friends_only' : 'friends_and_new',
        joinPolicy: 'direct',
        openToNewPeople: false,
        status: 'completed',
        activityType: 'hangout',
        organiserId: me.id,
        groupId: validGroupId,
        completedAt: new Date(),
      })
      .returning();

    const extraPartIds = Array.isArray(participantIds)
      ? Array.from(new Set(participantIds.map(Number).filter((id) => id > 0 && id !== me.id))).slice(0, 12)
      : [];

    await db.insert(activityParticipants).values([
      { activityId: act.id, userId: me.id, role: 'organiser' },
      ...extraPartIds.map((uid) => ({ activityId: act.id, userId: uid, role: 'participant' })),
    ]);

    const [mem] = await db
      .insert(memories)
      .values({
        activityId: act.id,
        groupId: validGroupId,
        title: act.title,
        activityDate: cleanDate,
        caption: cleanCaption,
        storyVisibility: cleanStoryVis,
        storySharedAt: storyNow,
        storyExpiresAt: storyExp,
        createdById: me.id,
      })
      .returning();

    for (const p of validPhotos) {
      const imageUrl = await saveUploadedImage(me.id, 'memory', p.photoDataUrl, mem.id);
      await db.insert(memoryPhotos).values({
        memoryId: mem.id,
        uploaderId: me.id,
        imageUrl,
        caption: p.caption,
      });
    }

    if (validGroupId) {
      const members = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, validGroupId),
            eq(groupMemberships.status, 'active'),
            ne(groupMemberships.userId, me.id)
          )
        );
      for (const m of members) {
        await createNotificationIfEnabled(m.userId, 'memories', {
          type: 'memory_ready',
          title: `${me.name} captured "${mem.title}"`,
          body: `${validPhotos.length} new ${validPhotos.length === 1 ? 'photo' : 'photos'} added to your group memories.`,
          linkType: 'memory',
          linkId: mem.id,
        });
      }
    }

    res.status(201).json({ memoryId: mem.id });
  } catch (error: any) {
    console.error('Create memory error:', error);
    res.status(400).json({ error: error.message || 'Could not create memory' });
  }
});

// Share / unshare a memory as an Instagram-style 24h Story
app.post('/api/memories/:id/share-story', requireAuth, async (req: AuthRequest, res) => {
  try {
    const memoryId = Number(req.params.id);
    const me = req.dbUser!;
    const visibility = req.body?.visibility;
    if (visibility !== 'private' && visibility !== 'friends' && visibility !== 'campus') {
      return res.status(400).json({ error: 'Visibility must be private, friends, or campus.' });
    }

    const [mem] = await db.select().from(memories).where(eq(memories.id, memoryId)).limit(1);
    if (!mem) return res.status(404).json({ error: 'Memory not found' });

    const [part] = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, mem.activityId), eq(activityParticipants.userId, me.id)))
      .limit(1);
    if (mem.createdById !== me.id && !part) {
      return res.status(403).json({ error: 'Only participants can share this memory as a story.' });
    }

    if (visibility !== 'private') {
      const existingPhotos = await db
        .select()
        .from(memoryPhotos)
        .where(eq(memoryPhotos.memoryId, mem.id));
      if (existingPhotos.length === 0) {
        return res.status(400).json({
          error: 'Snap at least 1 photo in this memory before sharing it as a story.',
        });
      }
    }

    const now = new Date();
    const expires = new Date(now.getTime() + 24 * 3600 * 1000);
    await db
      .update(memories)
      .set({
        storyVisibility: visibility,
        storySharedAt: visibility === 'private' ? null : now,
        storyExpiresAt: visibility === 'private' ? null : expires,
      })
      .where(eq(memories.id, mem.id));

    res.json({ ok: true, storyVisibility: visibility });
  } catch (error) {
    console.error('Share story error:', error);
    res.status(500).json({ error: 'Could not update story visibility' });
  }
});

// Record Story view
app.post('/api/memories/:id/view', requireAuth, async (req: AuthRequest, res) => {
  try {
    const memoryId = Number(req.params.id);
    const me = req.dbUser!;
    if (!memoryId) return res.status(400).json({ error: 'Invalid memory ID' });
    await db
      .insert(memoryStoryViews)
      .values({ memoryId, viewerId: me.id })
      .onConflictDoNothing();
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not record story view' });
  }
});

// React to a shared Story / Memory
app.post('/api/memories/:id/react', requireAuth, async (req: AuthRequest, res) => {
  try {
    const memoryId = Number(req.params.id);
    const me = req.dbUser!;
    const emoji = req.body?.emoji;
    const allowed = ['🔥', '❤️', '😂', '🙌'];
    if (!allowed.includes(emoji)) {
      return res.status(400).json({ error: 'Choose 🔥, ❤️, 😂, or 🙌.' });
    }
    const [mem] = await db.select().from(memories).where(eq(memories.id, memoryId)).limit(1);
    if (!mem) return res.status(404).json({ error: 'Memory not found' });

    const [existing] = await db
      .select()
      .from(memoryReactions)
      .where(and(eq(memoryReactions.memoryId, memoryId), eq(memoryReactions.userId, me.id)))
      .limit(1);

    if (existing && existing.emoji === emoji) {
      await db.delete(memoryReactions).where(eq(memoryReactions.id, existing.id));
      return res.json({ myReaction: null });
    } else if (existing) {
      await db
        .update(memoryReactions)
        .set({ emoji })
        .where(eq(memoryReactions.id, existing.id));
    } else {
      await db.insert(memoryReactions).values({ memoryId, userId: me.id, emoji });
      if (mem.createdById !== me.id) {
        await createNotificationIfEnabled(mem.createdById, 'memories', {
          type: 'story_reaction',
          title: `${me.name} reacted ${emoji} to "${mem.title}"`,
          body: 'Tap to view your shared story & reactions.',
          linkType: 'memory',
          linkId: mem.id,
        });
      }
    }

    res.json({ myReaction: emoji });
  } catch {
    res.status(500).json({ error: 'Could not save reaction' });
  }
});

// Upload photo to a memory
app.post('/api/memories/:id/photos', requireAuth, async (req: AuthRequest, res) => {
  try {
    const memoryId = Number(req.params.id);
    const me = req.dbUser!;
    const [mem] = await db.select().from(memories).where(eq(memories.id, memoryId)).limit(1);
    if (!mem) return res.status(404).json({ error: 'Memory not found' });

    const [part] = await db
      .select()
      .from(activityParticipants)
      .where(and(eq(activityParticipants.activityId, mem.activityId), eq(activityParticipants.userId, me.id)))
      .limit(1);
    let isGroupMem = false;
    if (mem.groupId) {
      const [gm] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, mem.groupId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active')
          )
        )
        .limit(1);
      isGroupMem = Boolean(gm);
    }

    if (!part && !isGroupMem) {
      return res.status(403).json({ error: 'Only participants or group members can add photos here.' });
    }

    const { photoDataUrl, caption } = req.body ?? {};
    if (typeof photoDataUrl !== 'string' || !photoDataUrl.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Please choose a valid JPEG, PNG, or WebP photograph.' });
    }

    const imageUrl = await saveUploadedImage(me.id, 'memory', photoDataUrl, mem.id);
    const [createdPhoto] = await db
      .insert(memoryPhotos)
      .values({
        memoryId: mem.id,
        uploaderId: me.id,
        imageUrl,
        caption: typeof caption === 'string' ? caption.trim().slice(0, 240) : '',
      })
      .returning();

    if (mem.groupId) {
      const members = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, mem.groupId),
            eq(groupMemberships.status, 'active'),
            ne(groupMemberships.userId, me.id)
          )
        );
      for (const m of members) {
        await createNotificationIfEnabled(m.userId, 'memories', {
          type: 'memory_photo',
          title: `New photo added to ${mem.title}`,
          body: `${me.name} uploaded a new memory photograph.`,
          linkType: 'memory',
          linkId: mem.id,
        });
      }
    }

    res.status(201).json({
      photo: {
        ...createdPhoto,
        imageUrl: attachImageAccessToken(createdPhoto.imageUrl, me.id),
      },
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Could not upload memory photograph' });
  }
});

// Delete own memory photo
app.delete('/api/memory-photos/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const photoId = Number(req.params.id);
    const me = req.dbUser!;
    const [photo] = await db.select().from(memoryPhotos).where(eq(memoryPhotos.id, photoId)).limit(1);
    if (!photo) return res.status(404).json({ error: 'Photo not found' });
    if (photo.uploaderId !== me.id) {
      return res.status(403).json({ error: 'You can only delete photographs you uploaded.' });
    }
    await db.delete(memoryPhotos).where(eq(memoryPhotos.id, photo.id));
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not delete photograph' });
  }
});

// Notifications
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, me.id))
      .orderBy(desc(notifications.createdAt))
      .limit(40);
    res.json({ notifications: rows });
  } catch (error) {
    res.status(500).json({ error: 'Could not load notifications' });
  }
});

app.post('/api/notifications/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const notificationId = req.body?.notificationId ? Number(req.body.notificationId) : null;
    if (notificationId) {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, notificationId), eq(notifications.userId, me.id)));
    } else {
      await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, me.id));
    }
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not update notifications' });
  }
});

app.delete('/api/notifications/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const notificationId = Number(req.params.id);
    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({ error: 'Invalid notification id' });
    }
    await db
      .delete(notifications)
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, me.id)));
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not delete notification' });
  }
});

app.delete('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    await db.delete(notifications).where(eq(notifications.userId, me.id));
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Could not clear notifications' });
  }
});

// Save client Web Push / FCM device token and report server push capability truthfully
app.post('/api/notifications/push-token', requireAuth, async (req: AuthRequest, res) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim().slice(0, 512) : null;
    await db
      .update(users)
      .set({ pushToken: token || null })
      .where(eq(users.id, req.dbUser!.id));
    res.json({
      ok: true,
      backgroundPushConfigured: Boolean(process.env.FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY),
    });
  } catch (error) {
    console.error('Push token update error:', error);
    res.status(500).json({ error: 'Could not save notification token' });
  }
});

// ============================================================================
// Central Feature: Intelligent Group-Based Recommendation Engine
// ============================================================================
app.post('/api/group-recommendations', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const { groupId, memberIds, mood, timeSlot, maxBudget } = req.body ?? {};

    const creditCost = getGroupEngineCreditCost(me.subscriptionTier);
    if (!canAffordCreditAction(me.creditsBalance, creditCost)) {
      return res.status(402).json({
        error: 'You are out of monthly credits. Top up credits or upgrade to Plus for unlimited group recommendations.',
      });
    }

    const targetUserIds = new Set<number>([me.id]);
    let resolvedGroupId: number | null = null;

    if (groupId) {
      const gId = Number(groupId);
      const [myMem] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, gId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active')
          )
        )
        .limit(1);
      if (!myMem) {
        return res.status(403).json({ error: 'You must belong to that group to run its recommendation engine.' });
      }
      resolvedGroupId = gId;
      const members = await db
        .select()
        .from(groupMemberships)
        .where(and(eq(groupMemberships.groupId, gId), eq(groupMemberships.status, 'active')));
      for (const m of members) targetUserIds.add(m.userId);
    }

    if (Array.isArray(memberIds)) {
      for (const id of memberIds) {
        const num = Number(id);
        if (num > 0) targetUserIds.add(num);
      }
    }

    const userList = await db
      .select()
      .from(users)
      .where(inArray(users.id, Array.from(targetUserIds)));
    const intRows = await db
      .select()
      .from(userInterests)
      .where(inArray(userInterests.userId, Array.from(targetUserIds)));

    const intByUser = new Map<number, string[]>();
    for (const r of intRows) {
      const arr = intByUser.get(r.userId) ?? [];
      arr.push(r.interest);
      intByUser.set(r.userId, arr);
    }

    const memberProfiles: GroupMemberPreference[] = userList.map((u) => ({
      userId: u.id,
      name: u.name,
      interests: intByUser.get(u.id) ?? [],
      preferredCategories: u.preferredCategories ?? [],
      budgetPreference: u.budgetPreference ?? 350,
      availabilitySlots: u.availabilitySlots ?? ['evening', 'weekend'],
      universityId: u.universityId,
    }));

    // Load upcoming open/group activities for live matching
    const liveActRows = await db
      .select()
      .from(activities)
      .where(eq(activities.status, 'upcoming'))
      .orderBy(desc(activities.createdAt));

    const allParts = await db.select().from(activityParticipants);
    const partsByAct = new Map<number, number[]>();
    for (const p of allParts) {
      const list = partsByAct.get(p.activityId) ?? [];
      list.push(p.userId);
      partsByAct.set(p.activityId, list);
    }

    const liveInputs = liveActRows.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      category: a.category,
      moodTags: a.moodTags,
      date: a.date,
      time: a.time,
      timeSlot: a.timeSlot,
      location: a.location,
      universityId: a.universityId,
      budgetPerPerson: a.budgetPerPerson,
      maxParticipants: a.maxParticipants,
      participantCount: (partsByAct.get(a.id) ?? []).length,
      visibility: a.visibility,
      joinPolicy: a.joinPolicy,
      openToNewPeople: a.openToNewPeople,
      status: a.status,
      imageUrl: a.imageUrl || CATEGORY_DEFAULT_IMAGES[a.category] || null,
      organiserId: a.organiserId,
      organiserName: 'Host',
      organiserUsername: 'host',
      organiserAvatar: null,
      universityName: null,
      groupId: a.groupId,
      isParticipant: false,
      hasPendingRequest: false,
      hasPendingInvite: false,
    }));

    const cleanMood = typeof mood === 'string' && mood.trim() ? mood.trim() : 'any';
    const cleanTimeSlot =
      timeSlot === 'morning' || timeSlot === 'afternoon' || timeSlot === 'evening' || timeSlot === 'night'
        ? timeSlot
        : 'any';
    const cleanBudget =
      maxBudget !== undefined && maxBudget !== null && !Number.isNaN(Number(maxBudget))
        ? Math.max(0, Number(maxBudget))
        : null;

    const computed = computeGroupRecommendations(
      {
        members: memberProfiles,
        mood: cleanMood,
        timeSlot: cleanTimeSlot,
        maxBudgetOverride: cleanBudget,
      },
      liveInputs
    );

    let nextBalance = me.creditsBalance;
    if (creditCost > 0) {
      nextBalance = Math.max(0, me.creditsBalance - creditCost);
      await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
      await db.insert(creditTransactions).values({
        userId: me.id,
        amount: -creditCost,
        kind: 'engine_run',
        description: `Group Recommendation Engine (${memberProfiles.length} people)`,
      });
    }

    await db.insert(groupRecommendations).values({
      groupId: resolvedGroupId,
      requesterId: me.id,
      mood: cleanMood,
      timeSlot: cleanTimeSlot,
      maxBudget: cleanBudget,
      memberNames: memberProfiles.map((m) => m.name),
      recommendationsJson: computed.recommendations,
    });

    res.json({
      ...computed,
      memberNames: memberProfiles.map((m) => m.name),
      creditsBalance: nextBalance,
      creditCost,
    });
  } catch (error) {
    console.error('Group recommendation error:', error);
    res.status(500).json({ error: 'Could not run group recommendation engine' });
  }
});

app.get('/api/group-recommendations/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(groupRecommendations)
      .where(eq(groupRecommendations.requesterId, req.dbUser!.id))
      .orderBy(desc(groupRecommendations.createdAt))
      .limit(5);
    res.json({ history: rows });
  } catch {
    res.status(500).json({ error: 'Failed to load recommendation history' });
  }
});

// Adaptive Decide signals (for group & user preference learning)
app.get('/api/decide/signals', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const myGroupRows = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active')));
    const myGroupIds = myGroupRows.map((g) => g.groupId);

    const rows = await db
      .select()
      .from(groupDecisionFeedback)
      .where(
        myGroupIds.length > 0
          ? or(
              eq(groupDecisionFeedback.userId, me.id),
              inArray(groupDecisionFeedback.groupId, myGroupIds)
            )
          : eq(groupDecisionFeedback.userId, me.id)
      )
      .orderBy(desc(groupDecisionFeedback.createdAt))
      .limit(60);

    res.json({ signals: rows });
  } catch (error) {
    console.error('Load decide signals error:', error);
    res.status(500).json({ error: 'Could not load adaptive signals' });
  }
});

app.post('/api/decide/feedback', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const { groupId, suggestionKey, category, isOffCampus, signal } = req.body ?? {};
    if (
      typeof suggestionKey !== 'string' ||
      typeof category !== 'string' ||
      (signal !== 'launched' && signal !== 'planned' && signal !== 'completed' && signal !== 'skipped')
    ) {
      return res.status(400).json({ error: 'Invalid adaptive feedback payload.' });
    }

    let validGroupId: number | null = null;
    if (groupId && Number(groupId) > 0) {
      validGroupId = Number(groupId);
    }

    const [created] = await db
      .insert(groupDecisionFeedback)
      .values({
        groupId: validGroupId,
        userId: me.id,
        suggestionKey: suggestionKey.trim().slice(0, 120),
        category: category.trim().slice(0, 60),
        isOffCampus: Boolean(isOffCampus),
        signal,
      })
      .returning();

    res.status(201).json({ signal: created });
  } catch (error) {
    console.error('Save decide feedback error:', error);
    res.status(500).json({ error: 'Could not save adaptive feedback' });
  }
});

// ============================================================================
// Collaborative Multi-Member Squad Decide Sessions (Live Collective Mood + Vote/Elimination/Spin)
// ============================================================================
async function serializeDecideSession(sessionId: number) {
  const [sess] = await db.select().from(decideSessions).where(eq(decideSessions.id, sessionId)).limit(1);
  if (!sess) return null;

  const [creator] = await db.select().from(users).where(eq(users.id, sess.creatorId)).limit(1);
  let groupName: string | null = null;
  if (sess.groupId) {
    const [grp] = await db.select().from(groups).where(eq(groups.id, sess.groupId)).limit(1);
    groupName = grp?.name ?? null;
  }

  const respRows = await db
    .select()
    .from(decideSessionResponses)
    .where(eq(decideSessionResponses.sessionId, sess.id));
  const respUserIds = respRows.map((r) => r.userId);
  const respUsers = respUserIds.length
    ? await db.select().from(users).where(inArray(users.id, respUserIds))
    : [];
  const respUserMap = new Map(respUsers.map((u) => [u.id, u]));

  const voteCounts = new Map<string, number>();
  const eliminatedCounts = new Map<string, number>();
  for (const r of respRows) {
    if (r.votedOptionKey) {
      voteCounts.set(r.votedOptionKey, (voteCounts.get(r.votedOptionKey) ?? 0) + 1);
    }
    if (Array.isArray(r.eliminatedOptionKeys)) {
      for (const ek of r.eliminatedOptionKeys) {
        eliminatedCounts.set(ek, (eliminatedCounts.get(ek) ?? 0) + 1);
      }
    }
  }

  return {
    id: sess.id,
    groupId: sess.groupId,
    groupName,
    creatorId: sess.creatorId,
    creatorName: creator?.name ?? 'Student',
    title: sess.title,
    status: sess.status as 'collecting' | 'voting' | 'locked' | 'cancelled',
    votingMode: sess.votingMode as 'vote' | 'elimination' | 'spin' | 'organiser',
    constraints: sess.constraintsJson,
    shortlist: (sess.shortlistJson || []).map((opt) => ({
      ...opt,
      voteCount: voteCounts.get(opt.key) ?? 0,
      eliminatedCount: eliminatedCounts.get(opt.key) ?? 0,
    })),
    responses: respRows.map((r) => {
      const u = respUserMap.get(r.userId);
      return {
        userId: r.userId,
        name: u?.name ?? 'Student',
        avatarUrl: u?.avatarUrl ?? null,
        mood: r.mood,
        budgetCap: r.budgetCap,
        votedOptionKey: r.votedOptionKey,
        eliminatedOptionKeys: Array.isArray(r.eliminatedOptionKeys) ? r.eliminatedOptionKeys : [],
        updatedAt: r.updatedAt.toISOString(),
      };
    }),
    lockedSuggestionKey: sess.lockedSuggestionKey,
    lockedActivityId: sess.lockedActivityId,
    createdAt: sess.createdAt.toISOString(),
    updatedAt: sess.updatedAt.toISOString(),
  };
}

async function notifyDecideSessionParticipants(sess: typeof decideSessions.$inferSelect) {
  const audience = new Set<number>([sess.creatorId]);
  if (sess.groupId) {
    const members = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.groupId, sess.groupId), eq(groupMemberships.status, 'active')));
    for (const m of members) audience.add(m.userId);
  }
  const resps = await db
    .select()
    .from(decideSessionResponses)
    .where(eq(decideSessionResponses.sessionId, sess.id));
  for (const r of resps) audience.add(r.userId);

  for (const uid of audience) {
    pushRealtimeEvent(uid, {
      type: 'decide:updated',
      sessionId: sess.id,
      groupId: sess.groupId,
    });
  }
}

app.get('/api/decide/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const [myGroupRows, myRespRows] = await Promise.all([
      db
        .select()
        .from(groupMemberships)
        .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active'))),
      db
        .select({ sessionId: decideSessionResponses.sessionId })
        .from(decideSessionResponses)
        .where(eq(decideSessionResponses.userId, me.id)),
    ]);
    const myGroupIds = myGroupRows.map((g) => g.groupId);
    const myRespSessionIds = myRespRows.map((r) => r.sessionId);

    const ownershipPreds = [eq(decideSessions.creatorId, me.id)];
    if (myGroupIds.length > 0) ownershipPreds.push(inArray(decideSessions.groupId, myGroupIds));
    if (myRespSessionIds.length > 0) ownershipPreds.push(inArray(decideSessions.id, myRespSessionIds));

    const rows = await db
      .select()
      .from(decideSessions)
      .where(and(ne(decideSessions.status, 'cancelled'), or(...ownershipPreds)))
      .orderBy(desc(decideSessions.updatedAt))
      .limit(12);

    const sessions = await Promise.all(rows.map((r) => serializeDecideSession(r.id)));
    res.json({ sessions: sessions.filter(Boolean) });
  } catch (error) {
    console.error('List decide sessions error:', error);
    res.status(500).json({ error: 'Could not load squad decide sessions' });
  }
});

app.post('/api/decide/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const { groupId, inviteeIds, title, votingMode, constraints, shortlist, initialMood } = req.body ?? {};
    const cleanGroupId = groupId && Number(groupId) > 0 ? Number(groupId) : null;
    const rawDecideInviteeIds = Array.isArray(inviteeIds)
      ? Array.from(new Set(inviteeIds.map(Number).filter((id) => Number.isFinite(id) && id > 0 && id !== me.id))).slice(0, 20)
      : [];
    let cleanInviteeIds = rawDecideInviteeIds;
    if (rawDecideInviteeIds.length > 0) {
      const acceptedFriends = await getAcceptedFriendIdsSet(me.id);
      const decideCheck = partitionFriendOnlySelection(rawDecideInviteeIds, acceptedFriends, me.id);
      if (decideCheck.rejectedIds.length > 0) {
        return res.status(403).json({
          error: 'Squad votes can only invite accepted friends.',
        });
      }
      cleanInviteeIds = decideCheck.allowedIds;
    }

    if (cleanGroupId) {
      const [mem] = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, cleanGroupId),
            eq(groupMemberships.userId, me.id),
            eq(groupMemberships.status, 'active')
          )
        )
        .limit(1);
      if (!mem) {
        return res.status(403).json({ error: 'You must be an active member of this group.' });
      }
    }

    const cleanConstraints: DecideSessionConstraints = {
      timeSlot:
        constraints?.timeSlot === 'morning' ||
        constraints?.timeSlot === 'afternoon' ||
        constraints?.timeSlot === 'evening' ||
        constraints?.timeSlot === 'night'
          ? constraints.timeSlot
          : 'any',
      durationMaxMinutes:
        constraints?.durationMaxMinutes !== undefined && constraints?.durationMaxMinutes !== null
          ? Number(constraints.durationMaxMinutes)
          : null,
      maxBudget: Math.max(0, Number(constraints?.maxBudget ?? 350) || 350),
      allowOffCampus: constraints?.allowOffCampus !== false,
      travelScope:
        constraints?.travelScope === 'campus_only' ||
        constraints?.travelScope === 'sonipat_nearby' ||
        constraints?.travelScope === 'delhi_ncr'
          ? constraints.travelScope
          : 'any',
      indoorOutdoor:
        constraints?.indoorOutdoor === 'indoor' || constraints?.indoorOutdoor === 'outdoor'
          ? constraints.indoorOutdoor
          : 'any',
      energyPreference:
        constraints?.energyPreference === 'low' ||
        constraints?.energyPreference === 'medium' ||
        constraints?.energyPreference === 'high'
          ? constraints.energyPreference
          : 'any',
      groupSize: Math.max(2, Math.min(30, Number(constraints?.groupSize ?? 4) || 4)),
    };

    const cleanShortlist: DecideSessionOptionSnapshot[] = Array.isArray(shortlist)
      ? shortlist
          .slice(0, 8)
          .filter((o: any) => o && typeof o.key === 'string' && typeof o.title === 'string')
          .map((o: any) => ({
            key: String(o.key).slice(0, 120),
            title: String(o.title).slice(0, 120),
            category: String(o.category || 'Hangout').slice(0, 50),
            location: String(o.location || 'Nearby Spot').slice(0, 160),
            estimatedBudget: Math.max(0, Number(o.estimatedBudget) || 0),
            durationMinutes: Number(o.durationMinutes) || 60,
            energyLevel: typeof o.energyLevel === 'string' ? o.energyLevel : undefined,
            indoorOrOutdoor: typeof o.indoorOrOutdoor === 'string' ? o.indoorOrOutdoor : undefined,
            requiresBooking: Boolean(o.requiresBooking),
            isOffCampus: Boolean(o.isOffCampus),
            reasons: Array.isArray(o.reasons) ? o.reasons.slice(0, 4).map(String) : [],
            practicalNotes: typeof o.practicalNotes === 'string' ? o.practicalNotes.slice(0, 240) : undefined,
          }))
      : [];

    const cleanMode =
      votingMode === 'elimination' || votingMode === 'spin' || votingMode === 'organiser'
        ? votingMode
        : 'vote';

    const [created] = await db
      .insert(decideSessions)
      .values({
        groupId: cleanGroupId,
        creatorId: me.id,
        title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : 'Squad Decide',
        status: cleanShortlist.length > 0 ? 'voting' : 'collecting',
        votingMode: cleanMode,
        constraintsJson: cleanConstraints,
        shortlistJson: cleanShortlist,
      })
      .returning();

    if (typeof initialMood === 'string' && initialMood.trim()) {
      await db.insert(decideSessionResponses).values({
        sessionId: created.id,
        userId: me.id,
        mood: initialMood.trim().slice(0, 40),
        budgetCap: cleanConstraints.maxBudget,
      });
    }

    if (cleanGroupId) {
      const members = await db
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, cleanGroupId),
            eq(groupMemberships.status, 'active'),
            ne(groupMemberships.userId, me.id)
          )
        );
      for (const m of members) {
        if (!m.mutedNotifications) {
          await createNotificationIfEnabled(m.userId, 'polls', {
            type: 'decide_session',
            title: `${me.name.split(' ')[0]} started a live Squad Vote`,
            body: 'Tap to vote on the 3 options right inside Concierge.',
            linkType: 'group',
            linkId: cleanGroupId,
          });
        }
      }
    } else if (cleanInviteeIds.length > 0) {
      const blocked = await getBlockedUserIds(me.id);
      for (const invId of cleanInviteeIds) {
        if (blocked.has(invId)) continue;
        await db
          .insert(decideSessionResponses)
          .values({
            sessionId: created.id,
            userId: invId,
            mood: 'invited',
            budgetCap: cleanConstraints.maxBudget,
            votedOptionKey: null,
          })
          .onConflictDoNothing();
        await createNotificationIfEnabled(invId, 'polls', {
          type: 'decide_session',
          title: `${me.name.split(' ')[0]} asked you to vote on a hangout`,
          body: `"${created.title}" · Tap to pick your favourite option.`,
          linkType: 'dm',
          linkId: me.id,
        });
      }
    }

    await notifyDecideSessionParticipants(created);
    const serialized = await serializeDecideSession(created.id);
    res.status(201).json({ session: serialized });
  } catch (error) {
    console.error('Create decide session error:', error);
    res.status(500).json({ error: 'Could not start live Squad Decide session' });
  }
});

app.post('/api/decide/sessions/:id/respond', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params.id);
    const me = req.dbUser!;
    const [sess] = await db.select().from(decideSessions).where(eq(decideSessions.id, sessionId)).limit(1);
    if (!sess) return res.status(404).json({ error: 'Decide session not found' });

    const { mood, budgetCap, votedOptionKey, toggleEliminateKey, shortlist, votingMode, constraints } =
      req.body ?? {};

    const [existingResp] = await db
      .select()
      .from(decideSessionResponses)
      .where(
        and(
          eq(decideSessionResponses.sessionId, sessionId),
          eq(decideSessionResponses.userId, me.id)
        )
      )
      .limit(1);

    let nextEliminated: string[] = Array.isArray(existingResp?.eliminatedOptionKeys)
      ? [...existingResp.eliminatedOptionKeys]
      : [];
    if (typeof toggleEliminateKey === 'string' && toggleEliminateKey) {
      nextEliminated = nextEliminated.includes(toggleEliminateKey)
        ? nextEliminated.filter((k) => k !== toggleEliminateKey)
        : [...nextEliminated, toggleEliminateKey];
    }

    const cleanMood =
      typeof mood === 'string' && mood.trim()
        ? mood.trim().slice(0, 40)
        : existingResp?.mood || 'social';
    const cleanVote =
      votedOptionKey !== undefined
        ? typeof votedOptionKey === 'string' && votedOptionKey.trim()
          ? votedOptionKey.trim()
          : null
        : existingResp?.votedOptionKey ?? null;
    const cleanBudgetCap =
      budgetCap !== undefined && budgetCap !== null && !Number.isNaN(Number(budgetCap))
        ? Math.max(0, Number(budgetCap))
        : existingResp?.budgetCap ?? null;

    await db
      .insert(decideSessionResponses)
      .values({
        sessionId,
        userId: me.id,
        mood: cleanMood,
        budgetCap: cleanBudgetCap,
        votedOptionKey: cleanVote,
        eliminatedOptionKeys: nextEliminated,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [decideSessionResponses.sessionId, decideSessionResponses.userId],
        set: {
          mood: cleanMood,
          budgetCap: cleanBudgetCap,
          votedOptionKey: cleanVote,
          eliminatedOptionKeys: nextEliminated,
          updatedAt: new Date(),
        },
      });

    const sessionUpdates: Partial<typeof decideSessions.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (Array.isArray(shortlist) && shortlist.length > 0 && sess.creatorId === me.id) {
      sessionUpdates.shortlistJson = shortlist.slice(0, 8);
      if (sess.status === 'collecting') sessionUpdates.status = 'voting';
    }
    if (
      (votingMode === 'vote' ||
        votingMode === 'elimination' ||
        votingMode === 'spin' ||
        votingMode === 'organiser') &&
      sess.creatorId === me.id
    ) {
      sessionUpdates.votingMode = votingMode;
    }
    if (constraints && typeof constraints === 'object' && sess.creatorId === me.id) {
      sessionUpdates.constraintsJson = {
        ...sess.constraintsJson,
        ...constraints,
      };
    }

    const [updatedSess] = await db
      .update(decideSessions)
      .set(sessionUpdates)
      .where(eq(decideSessions.id, sessionId))
      .returning();

    await notifyDecideSessionParticipants(updatedSess);
    const serialized = await serializeDecideSession(sessionId);
    res.json({ session: serialized });
  } catch (error) {
    console.error('Decide session respond error:', error);
    res.status(500).json({ error: 'Could not save response to Squad Decide session' });
  }
});

app.post('/api/decide/sessions/:id/lock', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params.id);
    const me = req.dbUser!;
    const [sess] = await db.select().from(decideSessions).where(eq(decideSessions.id, sessionId)).limit(1);
    if (!sess) return res.status(404).json({ error: 'Decide session not found' });

    const { lockedSuggestionKey, lockedActivityId } = req.body ?? {};
    if (typeof lockedSuggestionKey !== 'string' || !lockedSuggestionKey.trim()) {
      return res.status(400).json({ error: 'Choose an option to lock in.' });
    }

    const [updatedSess] = await db
      .update(decideSessions)
      .set({
        status: 'locked',
        lockedSuggestionKey: lockedSuggestionKey.trim(),
        lockedActivityId: lockedActivityId ? Number(lockedActivityId) : sess.lockedActivityId,
        updatedAt: new Date(),
      })
      .where(eq(decideSessions.id, sessionId))
      .returning();

    await notifyDecideSessionParticipants(updatedSess);
    const serialized = await serializeDecideSession(sessionId);
    res.json({ session: serialized });
  } catch (error) {
    console.error('Lock decide session error:', error);
    res.status(500).json({ error: 'Could not lock Squad Decide plan' });
  }
});

app.post('/api/decide/sessions/:id/dismiss', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params.id);
    const me = req.dbUser!;
    const [sess] = await db.select().from(decideSessions).where(eq(decideSessions.id, sessionId)).limit(1);
    if (!sess) return res.status(404).json({ error: 'Decide session not found' });
    if (sess.creatorId !== me.id) {
      // If a group member/invitee dismisses, ensure only creator cancels for everyone, others just hide locally
      return res.json({ ok: true, sessionId, cancelled: false });
    }
    const [updatedSess] = await db
      .update(decideSessions)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(eq(decideSessions.id, sessionId))
      .returning();
    await notifyDecideSessionParticipants(updatedSess);
    res.json({ ok: true, sessionId, cancelled: true });
  } catch (error) {
    console.error('Dismiss decide session error:', error);
    res.status(500).json({ error: 'Could not dismiss Decide session' });
  }
});

// ============================================================================
// New Social Connections & Optional Dating Experience
// ============================================================================
app.get('/api/connections', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const blocked = await getBlockedUserIds(me.id);
    const allUsers = await db.select().from(users).where(ne(users.id, me.id));
    const uniRows = await db.select().from(universities);
    const uniMap = new Map(uniRows.map((u) => [u.id, u.name]));

    const allInterests = await db.select().from(userInterests);
    const intMap = new Map<number, string[]>();
    for (const row of allInterests) {
      const list = intMap.get(row.userId) ?? [];
      list.push(row.interest);
      intMap.set(row.userId, list);
    }
    const myInterestSet = new Set((intMap.get(me.id) ?? []).map((i) => i.toLowerCase()));

    const allConnRows = await db
      .select()
      .from(socialConnections)
      .where(eq(socialConnections.status, 'connected'));
    const connRows = await db
      .select()
      .from(socialConnections)
      .where(or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id)));

    const friendsByUserId = new Map<number, Set<number>>();
    for (const row of allConnRows) {
      if (!friendsByUserId.has(row.requesterId)) friendsByUserId.set(row.requesterId, new Set());
      if (!friendsByUserId.has(row.targetUserId)) friendsByUserId.set(row.targetUserId, new Set());
      friendsByUserId.get(row.requesterId)!.add(row.targetUserId);
      friendsByUserId.get(row.targetUserId)!.add(row.requesterId);
    }
    const myFriendSet = friendsByUserId.get(me.id) ?? new Set<number>();

    // Group memberships for shared-circle matching
    const activeMemberships = await db
      .select()
      .from(groupMemberships)
      .where(eq(groupMemberships.status, 'active'));
    const allGroupRows = await db.select().from(groups);
    const groupNameById = new Map(allGroupRows.map((g) => [g.id, g.name]));
    const myGroupSet = new Set(
      activeMemberships.filter((m) => m.userId === me.id).map((m) => m.groupId)
    );
    const groupsByUser = new Map<number, number[]>();
    for (const m of activeMemberships) {
      const list = groupsByUser.get(m.userId) ?? [];
      list.push(m.groupId);
      groupsByUser.set(m.userId, list);
    }

    // Today's mood & active plans (strictly privacy-aware)
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayMoodRows = await db
      .select()
      .from(dailyMoodCheckins)
      .where(eq(dailyMoodCheckins.date, todayStr));
    const moodByUser = new Map(todayMoodRows.map((m) => [m.userId, m]));

    const openActs = await db
      .select()
      .from(activities)
      .where(inArray(activities.status, ['ongoing', 'upcoming']))
      .orderBy(desc(activities.createdAt));
    const openActMap = new Map(openActs.map((a) => [a.id, a]));
    const openPartRows = openActs.length
      ? await db
          .select()
          .from(activityParticipants)
          .where(inArray(activityParticipants.activityId, openActs.map((a) => a.id)))
      : [];
    const livePlanByUser = new Map<number, { id: number; title: string }>();
    for (const p of openPartRows) {
      const act = openActMap.get(p.activityId);
      if (!act) continue;
      if (act.visibility === 'friends_only' && !myFriendSet.has(act.organiserId) && act.organiserId !== me.id) {
        continue;
      }
      if (!livePlanByUser.has(p.userId)) {
        livePlanByUser.set(p.userId, { id: act.id, title: act.title });
      }
    }

    const allSocialProfiles = await db.select().from(userSocialProfiles);
    const socialPrefByUser = new Map(allSocialProfiles.map((sp) => [sp.userId, sp]));

    const candidates = allUsers
      .filter((u) => !blocked.has(u.id))
      .filter((u) =>
        isPeerVisibleToViewer({
          peerPrivacy: u.privacyVisibility,
          sameUniversity: u.universityId === me.universityId,
          isConnected: myFriendSet.has(u.id),
        })
      )
      .map((u) => {
        const sp = socialPrefByUser.get(u.id);
        const allowPref = sp ? sp.allowPreferenceMatching : true;
        const allowMood = sp ? sp.allowMoodSharing : true;
        const uInts = intMap.get(u.id) ?? [];
        const shared = allowPref ? uInts.filter((i) => myInterestSet.has(i.toLowerCase())) : [];
        const conn = connRows.find(
          (c) =>
            (c.requesterId === me.id && c.targetUserId === u.id) ||
            (c.requesterId === u.id && c.targetUserId === me.id)
        );
        let connectionStatus: 'none' | 'pending_sent' | 'pending_received' | 'connected' = 'none';
        if (conn) {
          if (conn.status === 'connected') connectionStatus = 'connected';
          else if (conn.requesterId === me.id) connectionStatus = 'pending_sent';
          else connectionStatus = 'pending_received';
        }
        const theirFriends = friendsByUserId.get(u.id) ?? new Set<number>();
        let mutualCount = 0;
        for (const fid of myFriendSet) {
          if (theirFriends.has(fid)) mutualCount++;
        }
        const sharedGroupNames = (groupsByUser.get(u.id) ?? [])
          .filter((gid) => myGroupSet.has(gid))
          .map((gid) => groupNameById.get(gid) || '')
          .filter(Boolean);
        const moodRow = allowMood ? moodByUser.get(u.id) : undefined;
        const livePlan = livePlanByUser.get(u.id);

        return {
          id: u.id,
          name: u.name,
          username: u.username,
          avatarUrl: u.avatarUrl,
          universityId: u.universityId,
          universityName: u.universityId ? uniMap.get(u.universityId) ?? null : null,
          batch: u.batch,
          bio: u.bio,
          interests: uInts,
          sharedInterests: shared,
          connectionStatus,
          connectionId: conn?.id ?? null,
          mutualCount,
          sharedGroups: sharedGroupNames,
          todayMood: moodRow ? normalizeDailyMood(moodRow.mood) : null,
          todayMoodNote: moodRow?.note || '',
          liveActivityId: livePlan?.id ?? null,
          liveActivityTitle: livePlan?.title ?? null,
          privacyVisibility: (u.privacyVisibility as 'open' | 'campus' | 'friends') || 'campus',
        };
      });

    res.json({ candidates: dedupePeopleList(candidates) });
  } catch (error) {
    console.error('Connections error:', error);
    res.status(500).json({ error: 'Could not load campus connections' });
  }
});

app.post('/api/connections/request', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const targetUserId = Number(req.body?.targetUserId);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 200) : '';
    if (!targetUserId || targetUserId === me.id) {
      return res.status(400).json({ error: 'Invalid student selected.' });
    }

    const existing = await db
      .select()
      .from(socialConnections)
      .where(
        or(
          and(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, targetUserId)),
          and(eq(socialConnections.requesterId, targetUserId), eq(socialConnections.targetUserId, me.id))
        )
      )
      .limit(1);

    if (existing.length > 0) {
      if (existing[0].targetUserId === me.id && existing[0].status === 'pending') {
        await db
          .update(socialConnections)
          .set({ status: 'connected' })
          .where(eq(socialConnections.id, existing[0].id));
        return res.json({ status: 'connected' });
      }
      return res.json({ status: existing[0].status });
    }

    await db.insert(socialConnections).values({
      requesterId: me.id,
      targetUserId,
      status: 'pending',
      note,
    });

    const creditsEarned = ACTION_CREDIT_COSTS.reward_connection_request; // +2 credits
    const nextBalance = (me.creditsBalance ?? 0) + creditsEarned;
    await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
    await db.insert(creditTransactions).values({
      userId: me.id,
      amount: creditsEarned,
      kind: 'connection_reward',
      description: 'Expanded campus circle: sent connection invite (+2 credits)',
    });

    await createNotificationIfEnabled(targetUserId, 'invites', {
      type: 'connection_request',
      title: `${me.name} wants to connect on SOCIALISE`,
      body: note || 'Say hi and plan a campus hangout together.',
      linkType: 'connect',
      linkId: me.id,
    });

    res.status(201).json({ status: 'pending', creditsEarned, creditsBalance: nextBalance });
  } catch {
    res.status(500).json({ error: 'Could not send connection request' });
  }
});

app.post('/api/connections/:id/respond', requireAuth, async (req: AuthRequest, res) => {
  try {
    const connId = Number(req.params.id);
    const action = req.body?.action;
    const me = req.dbUser!;
    if (action !== 'accept' && action !== 'decline') {
      return res.status(400).json({ error: 'Action must be accept or decline.' });
    }
    const [conn] = await db
      .select()
      .from(socialConnections)
      .where(eq(socialConnections.id, connId))
      .limit(1);
    if (!conn || conn.targetUserId !== me.id) {
      return res.status(404).json({ error: 'Connection request not found.' });
    }
    if (action === 'decline') {
      await db.delete(socialConnections).where(eq(socialConnections.id, conn.id));
      return res.json({ status: 'declined' });
    }
    await db
      .update(socialConnections)
      .set({ status: 'connected' })
      .where(eq(socialConnections.id, conn.id));

    // Award +3 credits to both students for becoming connected
    const meNextBal = (me.creditsBalance ?? 0) + 3;
    await db.update(users).set({ creditsBalance: meNextBal }).where(eq(users.id, me.id));
    await db.insert(creditTransactions).values({
      userId: me.id,
      amount: 3,
      kind: 'connection_reward',
      description: 'Connected with a campus classmate (+3 credits)',
    });

    const [requester] = await db.select().from(users).where(eq(users.id, conn.requesterId)).limit(1);
    if (requester) {
      const reqNextBal = (requester.creditsBalance ?? 0) + 3;
      await db.update(users).set({ creditsBalance: reqNextBal }).where(eq(users.id, requester.id));
      await db.insert(creditTransactions).values({
        userId: requester.id,
        amount: 3,
        kind: 'connection_reward',
        description: `Connected with ${me.name} (+3 credits)`,
      });
    }

    await createNotificationIfEnabled(conn.requesterId, 'invites', {
      type: 'connection_accepted',
      title: `${me.name} accepted your connection (+3 cr)`,
      body: 'You can now invite each other to plans directly.',
      linkType: 'connect',
      linkId: me.id,
    });
    res.json({ status: 'connected', creditsBalance: meNextBal });
  } catch {
    res.status(500).json({ error: 'Could not respond to connection request' });
  }
});

// ============================================================================
// Personal 1-on-1 Direct Messaging (REST + Real-Time WebSocket Broadcast)
// ============================================================================
app.get('/api/dm/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const blocked = await getBlockedUserIds(me.id);
    const otherUsers = await db.select().from(users).where(ne(users.id, me.id));
    const uniRows = await db.select().from(universities);
    const uniMap = new Map(uniRows.map((u) => [u.id, u.shortName]));

    const connRows = await db
      .select()
      .from(socialConnections)
      .where(or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id)));

    const myMessages = await db
      .select()
      .from(directMessages)
      .where(or(eq(directMessages.senderId, me.id), eq(directMessages.recipientId, me.id)))
      .orderBy(desc(directMessages.createdAt), desc(directMessages.id));

    const latestByPeer = new Map<number, typeof directMessages.$inferSelect>();
    const unreadByPeer = new Map<number, number>();
    for (const msg of myMessages) {
      const peerId = msg.senderId === me.id ? msg.recipientId : msg.senderId;
      if (!latestByPeer.has(peerId)) {
        latestByPeer.set(peerId, msg);
      }
      if (msg.recipientId === me.id && !msg.isRead) {
        unreadByPeer.set(peerId, (unreadByPeer.get(peerId) ?? 0) + 1);
      }
    }

    const conversations = otherUsers
      .filter((u) => !blocked.has(u.id))
      .map((u) => {
        const conn = connRows.find(
          (c) =>
            (c.requesterId === me.id && c.targetUserId === u.id) ||
            (c.requesterId === u.id && c.targetUserId === me.id)
        );
        let connectionStatus: 'none' | 'pending_sent' | 'pending_received' | 'connected' = 'none';
        if (conn) {
          if (conn.status === 'connected') connectionStatus = 'connected';
          else if (conn.requesterId === me.id) connectionStatus = 'pending_sent';
          else connectionStatus = 'pending_received';
        }
        const latest = latestByPeer.get(u.id);
        return {
          peerId: u.id,
          name: u.name,
          username: u.username,
          avatarUrl: u.avatarUrl,
          batch: u.batch,
          universityName: u.universityId ? uniMap.get(u.universityId) ?? null : null,
          connectionStatus,
          lastMessage: latest ? latest.content : null,
          lastMessageAt: latest ? latest.createdAt.toISOString() : null,
          lastMessageSenderId: latest ? latest.senderId : null,
          unreadCount: unreadByPeer.get(u.id) ?? 0,
        };
      })
      .sort((a, b) => {
        if (a.lastMessageAt && b.lastMessageAt) {
          return b.lastMessageAt.localeCompare(a.lastMessageAt);
        }
        if (a.lastMessageAt) return -1;
        if (b.lastMessageAt) return 1;
        if (a.connectionStatus === 'connected' && b.connectionStatus !== 'connected') return -1;
        if (b.connectionStatus === 'connected' && a.connectionStatus !== 'connected') return 1;
        return a.name.localeCompare(b.name);
      });

    res.json({ conversations });
  } catch (error) {
    console.error('DM conversations error:', error);
    res.status(500).json({ error: 'Could not load messages' });
  }
});

app.get('/api/dm/:peerId/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const peerId = Number(req.params.peerId);
    if (!Number.isInteger(peerId) || peerId <= 0 || peerId === me.id) {
      return res.status(400).json({ error: 'Invalid recipient selected.' });
    }
    const blocked = await getBlockedUserIds(me.id);
    if (blocked.has(peerId)) {
      return res.status(403).json({ error: 'Cannot message this user.' });
    }
    const [peer] = await db.select().from(users).where(eq(users.id, peerId)).limit(1);
    if (!peer) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    await db
      .update(directMessages)
      .set({ isRead: true })
      .where(
        and(
          eq(directMessages.senderId, peerId),
          eq(directMessages.recipientId, me.id),
          eq(directMessages.isRead, false)
        )
      );

    const rows = await db
      .select()
      .from(directMessages)
      .where(
        or(
          and(eq(directMessages.senderId, me.id), eq(directMessages.recipientId, peerId)),
          and(eq(directMessages.senderId, peerId), eq(directMessages.recipientId, me.id))
        )
      )
      .orderBy(asc(directMessages.createdAt), asc(directMessages.id));

    res.json({
      messages: rows.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('DM history error:', error);
    res.status(500).json({ error: 'Could not load conversation history' });
  }
});

app.post('/api/dm/:peerId/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const peerId = Number(req.params.peerId);
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

    if (!Number.isInteger(peerId) || peerId <= 0 || peerId === me.id) {
      return res.status(400).json({ error: 'Invalid recipient selected.' });
    }
    if (content.length < 1 || content.length > 1000) {
      return res.status(400).json({ error: 'Message must be between 1 and 1000 characters.' });
    }
    const blocked = await getBlockedUserIds(me.id);
    if (blocked.has(peerId)) {
      return res.status(403).json({ error: 'Cannot message this user.' });
    }
    const [peer] = await db.select().from(users).where(eq(users.id, peerId)).limit(1);
    if (!peer) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const [inserted] = await db
      .insert(directMessages)
      .values({
        senderId: me.id,
        recipientId: peerId,
        content,
        isRead: false,
      })
      .returning();

    const serializedMsg = {
      ...inserted,
      createdAt: inserted.createdAt.toISOString(),
    };

    pushRealtimeEvent(peerId, {
      type: 'dm:message',
      message: serializedMsg,
      senderName: me.name,
      senderAvatar: me.avatarUrl,
    });
    pushRealtimeEvent(me.id, {
      type: 'dm:message',
      message: serializedMsg,
    });

    await createNotificationIfEnabled(peerId, 'invites', {
      type: 'direct_message',
      title: `${me.name.split(' ')[0]} sent you a message`,
      body: content.length > 85 ? `${content.slice(0, 82)}...` : content,
      linkType: 'dm',
      linkId: me.id,
    });

    res.status(201).json({ message: serializedMsg });
  } catch (error) {
    console.error('Send DM error:', error);
    res.status(500).json({ error: 'Could not send personal message' });
  }
});

app.post('/api/dm/:peerId/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const peerId = Number(req.params.peerId);
    if (!Number.isInteger(peerId) || peerId <= 0) {
      return res.status(400).json({ error: 'Invalid peer id.' });
    }
    await db
      .update(directMessages)
      .set({ isRead: true })
      .where(
        and(
          eq(directMessages.senderId, peerId),
          eq(directMessages.recipientId, me.id),
          eq(directMessages.isRead, false)
        )
      );
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not mark messages read' });
  }
});

app.get('/api/dating', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    if (!me.datingOptIn) {
      return res.json({
        optIn: false,
        datingBio: me.datingBio,
        datingIntent: me.datingIntent,
        datingShowCampusOnly: me.datingShowCampusOnly,
        candidates: [],
        matches: [],
      });
    }

    const blocked = await getBlockedUserIds(me.id);
    const optInUsers = await db
      .select()
      .from(users)
      .where(and(eq(users.datingOptIn, true), ne(users.id, me.id)));

    const uniRows = await db.select().from(universities);
    const uniMap = new Map(uniRows.map((u) => [u.id, u.name]));
    const intRows = await db.select().from(userInterests);
    const intMap = new Map<number, string[]>();
    for (const r of intRows) {
      const list = intMap.get(r.userId) ?? [];
      list.push(r.interest);
      intMap.set(r.userId, list);
    }
    const myInterestSet = new Set((intMap.get(me.id) ?? []).map((i) => i.toLowerCase()));

    const mySwipes = await db
      .select()
      .from(datingSwipes)
      .where(eq(datingSwipes.fromUserId, me.id));
    const incomingLikes = await db
      .select()
      .from(datingSwipes)
      .where(eq(datingSwipes.toUserId, me.id));

    const mySwipeMap = new Map(mySwipes.map((s) => [s.toUserId, s.decision]));
    const incomingLikeSet = new Set(
      incomingLikes
        .filter((s) => s.decision === 'like' || s.decision === 'super_like')
        .map((s) => s.fromUserId)
    );

    const visibleCandidates = optInUsers
      .filter((u) => !blocked.has(u.id))
      .filter((u) => !me.datingShowCampusOnly || u.universityId === me.universityId)
      .filter((u) => {
        // Preference check for me
        const myPref = me.datingPreference || 'everyone';
        const targetGender = u.datingGender || 'guy';
        if (myPref === 'guys' && targetGender !== 'guy') return false;
        if (myPref === 'girls' && targetGender !== 'girl') return false;
        if (myPref === 'non_binary' && targetGender !== 'non_binary') return false;

        // Preference check for target user
        const targetPref = u.datingPreference || 'everyone';
        const myGender = me.datingGender || 'guy';
        if (targetPref === 'guys' && myGender !== 'guy') return false;
        if (targetPref === 'girls' && myGender !== 'girl') return false;
        if (targetPref === 'non_binary' && myGender !== 'non_binary') return false;

        return true;
      })
      .map((u) => {
        const uInts = intMap.get(u.id) ?? [];
        const shared = uInts.filter((i) => myInterestSet.has(i.toLowerCase()));
        const myDec = mySwipeMap.get(u.id) as 'like' | 'pass' | 'super_like' | undefined;
        const isMutualMatch =
          (myDec === 'like' || myDec === 'super_like') && incomingLikeSet.has(u.id);
        return {
          id: u.id,
          name: u.name,
          username: u.username,
          avatarUrl: u.avatarUrl,
          universityName: u.universityId ? uniMap.get(u.universityId) ?? null : null,
          batch: u.batch,
          datingBio: u.datingBio || u.bio,
          datingIntent: u.datingIntent,
          interests: uInts,
          sharedInterests: shared,
          myDecision: myDec ?? null,
          isMutualMatch,
        };
      });

    const remainingCandidates = visibleCandidates.filter((c) => c.myDecision === null);
    const mutualMatches = visibleCandidates.filter((c) => c.isMutualMatch);

    const spotArea = me.locationLocality || me.locationCity || 'Neighborhood Hub';
    const cityArea = me.locationCity || 'City Center';
    const curatedDateSpots = [
      {
        id: 'date-artisan-coffee',
        title: `Artisan Coffee & Pastry Chat in ${spotArea}`,
        location: `${spotArea} Coffee House`,
        category: 'Cafes',
        budget: '₹150–300',
        vibe: 'Low-pressure espresso, pastry & easy banter',
      },
      {
        id: 'date-golden-hour-walk',
        title: `Golden Hour Walk & Milkshake Stop`,
        location: `${spotArea} Park / Promenade`,
        category: 'Wellness',
        budget: '₹80–180',
        vibe: 'Spontaneous sunset walk & shared playlist',
      },
      {
        id: 'date-board-game-table',
        title: `2-Player Board Game & Mocktails`,
        location: `${spotArea} Lounge Cafe`,
        category: 'Gaming',
        budget: '₹180–350',
        vibe: 'Playful Codenames or Uno without awkward silences',
      },
      {
        id: 'date-street-food-trail',
        title: `Evening Street Food & Dessert Tasting`,
        location: `${spotArea}, ${cityArea}`,
        category: 'Food',
        budget: '₹150–320',
        vibe: 'Fun, casual food tasting side-by-side',
      },
      {
        id: 'date-bookstore-brew',
        title: `Bookstore / Indie Market Browse & Chai`,
        location: `${spotArea} High Street`,
        category: 'Cafes',
        budget: '₹100–250',
        vibe: 'Pick a weird book or vinyl for each other',
      },
    ];

    res.json({
      optIn: true,
      datingBio: me.datingBio,
      datingIntent: me.datingIntent,
      datingShowCampusOnly: me.datingShowCampusOnly,
      candidates: remainingCandidates,
      matches: mutualMatches,
      hasSwipedAll: remainingCandidates.length === 0 && mySwipes.length > 0,
      curatedDateSpots,
    });
  } catch (error) {
    console.error('Dating fetch error:', error);
    res.status(500).json({ error: 'Could not load dating mode' });
  }
});

// Reset dating swipes so demo user can re-test the swipe deck cleanly
app.post('/api/dating/reset-swipes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    await db.delete(datingSwipes).where(eq(datingSwipes.fromUserId, me.id));

    // Ensure at least one incoming like exists so swiping right triggers celebration
    const allUsers = await db.select().from(users).where(ne(users.id, me.id));
    const peer = allUsers.find((u) => u.uid === 'ashoka_diya') || allUsers[0];
    if (peer) {
      await db
        .insert(datingSwipes)
        .values({ fromUserId: peer.id, toUserId: me.id, decision: 'like' })
        .onConflictDoNothing();
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Reset swipes error:', error);
    res.status(500).json({ error: 'Could not reset swipes' });
  }
});

app.put('/api/dating/settings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const { optIn, datingGender, datingPreference, datingBio, datingIntent, datingShowCampusOnly } = req.body ?? {};
    const updates: Partial<typeof users.$inferInsert> = {};
    if (typeof optIn === 'boolean') updates.datingOptIn = optIn;
    if (datingGender === 'guy' || datingGender === 'girl' || datingGender === 'non_binary' || datingGender === 'prefer_not_say') {
      updates.datingGender = datingGender;
    }
    if (datingPreference === 'guys' || datingPreference === 'girls' || datingPreference === 'non_binary' || datingPreference === 'everyone') {
      updates.datingPreference = datingPreference;
    }
    if (typeof datingBio === 'string') updates.datingBio = datingBio.trim().slice(0, 280);
    if (datingIntent === 'coffee_first' || datingIntent === 'serious' || datingIntent === 'open_to_see') {
      updates.datingIntent = datingIntent;
    }
    if (typeof datingShowCampusOnly === 'boolean') {
      updates.datingShowCampusOnly = datingShowCampusOnly;
    }
    if (Object.keys(updates).length > 0) {
      await db.update(users).set(updates).where(eq(users.id, me.id));
    }
    const fullUser = await getUserWithDetails(me.id);
    res.json({ user: fullUser });
  } catch {
    res.status(500).json({ error: 'Could not update dating preferences' });
  }
});

app.post('/api/dating/swipe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    if (!me.datingOptIn) {
      return res.status(403).json({ error: 'Opt in to Socialise Dating first.' });
    }
    const targetUserId = Number(req.body?.targetUserId);
    const decision = req.body?.decision;
    if (
      !targetUserId ||
      targetUserId === me.id ||
      (decision !== 'like' && decision !== 'pass' && decision !== 'super_like')
    ) {
      return res.status(400).json({ error: 'Invalid dating choice.' });
    }

    let nextBalance = me.creditsBalance;
    if (decision === 'super_like' && me.subscriptionTier === 'free') {
      const waveCost = ACTION_CREDIT_COSTS.dating_priority_wave;
      if (!canAffordCreditAction(me.creditsBalance, waveCost)) {
        return res.status(402).json({ error: `Priority wave requires ${waveCost} credit on Free tier.` });
      }
      nextBalance = Math.max(0, me.creditsBalance - waveCost);
      await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
      await db.insert(creditTransactions).values({
        userId: me.id,
        amount: -waveCost,
        kind: 'dating_boost',
        description: `Sent a Priority Wave in Optional Dating (-${waveCost} cr)`,
      });
    }

    await db
      .insert(datingSwipes)
      .values({ fromUserId: me.id, toUserId: targetUserId, decision })
      .onConflictDoUpdate({
        target: [datingSwipes.fromUserId, datingSwipes.toUserId],
        set: { decision },
      });

    let isMutualMatch = false;
    let matchUser: { id: number; name: string; avatarUrl: string | null } | null = null;
    if (decision === 'like' || decision === 'super_like') {
      const [reverse] = await db
        .select()
        .from(datingSwipes)
        .where(
          and(
            eq(datingSwipes.fromUserId, targetUserId),
            eq(datingSwipes.toUserId, me.id),
            or(eq(datingSwipes.decision, 'like'), eq(datingSwipes.decision, 'super_like'))
          )
        )
        .limit(1);
      if (reverse) {
        isMutualMatch = true;
        const [targetUserRow] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
        if (targetUserRow) {
          matchUser = {
            id: targetUserRow.id,
            name: targetUserRow.name,
            avatarUrl: targetUserRow.avatarUrl,
          };
        }
        await createNotificationIfEnabled(targetUserId, 'invites', {
          type: 'dating_match',
          title: `It's a mutual match with ${me.name}!`,
          body: 'Plan a campus coffee walk or hangout together.',
          linkType: 'connect',
          linkId: me.id,
        });
      }
    }

    res.json({ ok: true, isMutualMatch, matchUser, creditsBalance: nextBalance });
  } catch (error) {
    console.error('Swipe error:', error);
    res.status(500).json({ error: 'Could not save choice' });
  }
});

// Reset Test Data endpoint (restricted to operations admins or explicit test environments)
app.post('/api/admin/reset-data', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    if (
      !isAdminEmail(me.email, process.env.ADMIN_EMAIL) &&
      process.env.ALLOW_TEST_ENDPOINTS !== 'true'
    ) {
      return res.status(403).json({ error: 'Administrator privileges required to reset platform data.' });
    }
    await resetTestData();
    const freshUser = await getUserWithDetails(me.id);
    res.json({ ok: true, message: 'All stories, posts, activities, and test history cleared.', user: freshUser });
  } catch (error) {
    console.error('Reset test data error:', error);
    res.status(500).json({ error: 'Could not reset test data' });
  }
});

// Credits Ledger & Refill (Claude-Style Credit Meter)
app.get('/api/credits', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const transactions = await db
      .select()
      .from(creditTransactions)
      .where(eq(creditTransactions.userId, me.id))
      .orderBy(desc(creditTransactions.createdAt))
      .limit(20);

    res.json({
      creditsBalance: me.creditsBalance,
      subscriptionTier: me.subscriptionTier,
      transactions,
      actionCosts: ACTION_CREDIT_COSTS,
      referralCode: me.username,
      referralLink: buildReferralLink(me.username),
    });
  } catch (error) {
    console.error('Get credits error:', error);
    res.status(500).json({ error: 'Could not load credit info' });
  }
});

app.post('/api/credits/refill', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    if (
      !isAdminEmail(me.email, process.env.ADMIN_EMAIL) &&
      process.env.ALLOW_TEST_ENDPOINTS !== 'true'
    ) {
      return res.status(403).json({ error: 'Please top up credits via Billing & Partner Perks.' });
    }
    const amount = Math.max(1, Math.min(250, Number(req.body?.amount) || 50));
    const nextBalance = (me.creditsBalance ?? 0) + amount;
    await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
    await db.insert(creditTransactions).values({
      userId: me.id,
      amount,
      kind: 'monthly_grant',
      description: `Admin credit grant (+${amount} cr)`,
    });
    const freshUser = await getUserWithDetails(me.id);
    res.json({ ok: true, creditsBalance: nextBalance, user: freshUser });
  } catch (error) {
    console.error('Refill error:', error);
    res.status(500).json({ error: 'Could not refill credits' });
  }
});

// Reward users for inviting friends via email / contact / referral link
app.post('/api/credits/invite-friend', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const rawContact = typeof req.body?.contact === 'string' ? req.body.contact.trim() : '';
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const label = rawName || rawContact || 'Campus Friend';

    const creditsEarned = ACTION_CREDIT_COSTS.reward_invite_referral; // 10 credits
    const nextBalance = (me.creditsBalance ?? 0) + creditsEarned;
    await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));

    await db.insert(creditTransactions).values({
      userId: me.id,
      amount: creditsEarned,
      kind: 'referral_invite',
      description: `Invited ${label} to Socialise (+${creditsEarned} credits)`,
    });

    // Check if the invited email exists on campus and send them a friendly in-app invite
    if (rawContact && rawContact.includes('@')) {
      const cleanTargetEmail = rawContact.toLowerCase();
      const [peer] = await db.select().from(users).where(eq(users.email, cleanTargetEmail)).limit(1);
      if (peer) {
        await createNotificationIfEnabled(peer.id, 'invites', {
          type: 'invite',
          title: `${me.name} invited you to connect on SOCIALISE! 🎁`,
          body: 'Plan spontaneous hangouts, find meals, and explore local spots together.',
          linkType: 'connect',
          linkId: me.id,
        });
      }
    }

    const freshUser = await getUserWithDetails(me.id);
    res.json({
      ok: true,
      creditsEarned,
      creditsBalance: nextBalance,
      referralCode: me.username,
      referralLink: buildReferralLink(me.username),
      user: freshUser,
    });
  } catch (error) {
    console.error('Invite friend credit reward error:', error);
    res.status(500).json({ error: 'Could not process friend invite' });
  }
});

// Comprehensive Activity Recommendations & Library Endpoints
app.get('/api/activities/recommendations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const {
      mood,
      maxBudget,
      allowOffCampus,
      timeOfDay,
      groupSize,
      isSpontaneous,
      energyLevel,
      indoorOutdoor,
    } = req.query;

    const result = getSmartRecommendations(
      {
        mood: typeof mood === 'string' ? mood : undefined,
        maxBudget: maxBudget ? Number(maxBudget) : undefined,
        allowOffCampus: allowOffCampus === 'true' || allowOffCampus === '1',
        timeOfDay: typeof timeOfDay === 'string' ? (timeOfDay as any) : undefined,
        groupSize: groupSize ? Number(groupSize) : undefined,
        isSpontaneousNow: isSpontaneous === 'true' || isSpontaneous === '1',
        energyLevel: typeof energyLevel === 'string' ? (energyLevel as any) : undefined,
        indoorOutdoor: typeof indoorOutdoor === 'string' ? (indoorOutdoor as any) : undefined,
      },
      12
    );

    res.json(result);
  } catch (error) {
    console.error('Recommendations error:', error);
    res.status(500).json({ error: 'Could not compute recommendations' });
  }
});

app.get('/api/activities/combos', requireAuth, async (_req: AuthRequest, res) => {
  res.json({ combos: READY_MADE_COMBOS });
});

// Community / Student Suggested Activity
app.post('/api/activities/suggest', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const { activityName, description, location, minimumBudget, maximumBudget, category, moods } =
      req.body ?? {};

    if (!activityName || typeof activityName !== 'string' || activityName.trim().length < 3) {
      return res.status(400).json({ error: 'Please enter a valid activity name.' });
    }

    // Award +2 credits for contributing a community idea
    const nextBal = (me.creditsBalance ?? 0) + 2;
    await db.update(users).set({ creditsBalance: nextBal }).where(eq(users.id, me.id));
    await db.insert(creditTransactions).values({
      userId: me.id,
      amount: 2,
      kind: 'activity_reward',
      description: `Contributed suggestion: "${activityName.slice(0, 30)}" (+2 cr)`,
    });

    res.status(201).json({
      ok: true,
      message: 'Thank you! Your idea has been submitted for campus review.',
      creditsBalance: nextBal,
    });
  } catch (error) {
    console.error('Suggest activity error:', error);
    res.status(500).json({ error: 'Could not submit suggestion' });
  }
});


// ============================================================================
// Interactive Campus Games & Hot Takes
// ============================================================================
app.get('/api/games/recommendations', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const [profile, myInterestRows, friendSet, membershipRows] = await Promise.all([
      getOrCreateSocialProfile(me.id),
      db.select().from(userInterests).where(eq(userInterests.userId, me.id)),
      getAcceptedFriendIdsSet(me.id),
      db
        .select()
        .from(groupMemberships)
        .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active'))),
    ]);

    const friendIdList = Array.from(friendSet).slice(0, 20);
    const [friendUsers, friendIntRows] = await Promise.all([
      friendIdList.length ? db.select().from(users).where(inArray(users.id, friendIdList)) : Promise.resolve([]),
      friendIdList.length
        ? db.select().from(userInterests).where(inArray(userInterests.userId, friendIdList))
        : Promise.resolve([]),
    ]);

    const myGroupIds = membershipRows.map((m) => m.groupId);
    const [groupRows, groupMemRows] = await Promise.all([
      myGroupIds.length ? db.select().from(groups).where(inArray(groups.id, myGroupIds)) : Promise.resolve([]),
      myGroupIds.length
        ? db
            .select()
            .from(groupMemberships)
            .where(and(inArray(groupMemberships.groupId, myGroupIds), eq(groupMemberships.status, 'active')))
        : Promise.resolve([]),
    ]);

    const memberIds = Array.from(new Set(groupMemRows.map((m) => m.userId)));
    const memberUsers = memberIds.length ? await db.select().from(users).where(inArray(users.id, memberIds)) : [];
    const memberMap = new Map(memberUsers.map((u) => [u.id, u.name.split(' ')[0]]));

    const friendsInput = friendUsers.map((fu) => ({
      id: fu.id,
      name: fu.name,
      interests: friendIntRows.filter((i) => i.userId === fu.id).map((i) => i.interest),
    }));

    const groupsInput = groupRows.map((g) => ({
      id: g.id,
      name: g.name,
      memberFirstNames: groupMemRows
        .filter((m) => m.groupId === g.id)
        .map((m) => memberMap.get(m.userId))
        .filter((n): n is string => Boolean(n)),
    }));

    const recommendations = recommendMultiplayerGamesForUser({
      userId: me.id,
      userName: me.name,
      userInterests: Array.from(new Set([...profile.interests, ...myInterestRows.map((r) => r.interest)])),
      socialEnergy: profile.socialEnergy,
      friends: friendsInput,
      groups: groupsInput,
    });

    res.json({
      recommendations,
      acceptedFriendsCount: friendsInput.length,
    });
  } catch (error) {
    console.error('Game recommendations error:', error);
    res.status(500).json({ error: 'Could not load multiplayer game recommendations' });
  }
});

app.get('/api/games', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const scoreRows = await db
      .select()
      .from(gameScores)
      .orderBy(desc(gameScores.score), desc(gameScores.createdAt))
      .limit(20);

    const userIds = Array.from(new Set(scoreRows.map((s) => s.userId)));
    const userRows = userIds.length
      ? await db.select().from(users).where(inArray(users.id, userIds))
      : [];
    const uniRows = await db.select().from(universities);
    const uniMap = new Map(uniRows.map((u) => [u.id, u.shortName]));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    const leaderboard = scoreRows.map((s) => {
      const u = userMap.get(s.userId);
      return {
        id: s.id,
        userId: s.userId,
        userName: u?.name ?? 'Student',
        universityName: u?.universityId ? uniMap.get(u.universityId) ?? null : null,
        gameKey: s.gameKey,
        score: s.score,
        detailLabel: s.detailLabel,
        createdAt: s.createdAt,
      };
    });

    const voteRows = await db.select().from(hotTakeVotes);
    const hotTakes = HOT_TAKE_PROMPTS.map((p) => {
      const rows = voteRows.filter((v) => v.promptKey === p.key);
      const myRow = rows.find((v) => v.userId === me.id);
      return {
        ...p,
        counts: {
          agree: rows.filter((r) => r.stance === 'agree').length,
          disagree: rows.filter((r) => r.stance === 'disagree').length,
          spicy: rows.filter((r) => r.stance === 'spicy').length,
        },
        myStance: (myRow?.stance as 'agree' | 'disagree' | 'spicy') ?? null,
      };
    });

    res.json({ leaderboard, hotTakes });
  } catch (error) {
    console.error('Games fetch error:', error);
    res.status(500).json({ error: 'Could not load interactive games' });
  }
});

app.post('/api/games/score', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const { gameKey, score, detailLabel } = req.body ?? {};
    if (gameKey !== 'trivia' && gameKey !== 'pattern_blitz' && gameKey !== 'hot_takes') {
      return res.status(400).json({ error: 'Unknown game mode.' });
    }
    const cleanScore = Math.max(0, Math.min(5000, Math.round(Number(score) || 0)));
    const cleanDetail = typeof detailLabel === 'string' ? detailLabel.trim().slice(0, 80) : '';

    await db.insert(gameScores).values({
      userId: me.id,
      gameKey,
      score: cleanScore,
      detailLabel: cleanDetail,
    });

    let nextBalance = me.creditsBalance;
    if (cleanScore >= 200) {
      nextBalance = me.creditsBalance + 1;
      await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
      await db.insert(creditTransactions).values({
        userId: me.id,
        amount: 1,
        kind: 'activity_reward',
        description: `High score reward in ${gameKey === 'trivia' ? 'Campus Trivia' : 'Pattern Blitz'}`,
      });
    }

    res.status(201).json({ ok: true, creditsBalance: nextBalance });
  } catch {
    res.status(500).json({ error: 'Could not save game score' });
  }
});

app.post('/api/games/hot-takes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const { promptKey, stance } = req.body ?? {};
    if (
      typeof promptKey !== 'string' ||
      !HOT_TAKE_PROMPTS.some((p) => p.key === promptKey) ||
      (stance !== 'agree' && stance !== 'disagree' && stance !== 'spicy')
    ) {
      return res.status(400).json({ error: 'Invalid hot take vote.' });
    }

    await db
      .insert(hotTakeVotes)
      .values({ promptKey, userId: me.id, stance })
      .onConflictDoUpdate({
        target: [hotTakeVotes.promptKey, hotTakeVotes.userId],
        set: { stance },
      });

    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not record hot take vote' });
  }
});

// ============================================================================
// Public Business Overview, Partner Inquiries & Founder Operations
// ============================================================================
app.get('/api/public/business-overview', async (_req, res) => {
  try {
    await ensureReady();
    const [studentCountRows, planCountRows, groupCountRows, activePartners] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(users),
      db.select({ count: sql<number>`count(*)::int` }).from(activities),
      db.select({ count: sql<number>`count(*)::int` }).from(groups),
      db
        .select()
        .from(partnerOffers)
        .where(eq(partnerOffers.isActive, true))
        .orderBy(partnerOffers.id),
    ]);

    res.json({
      stats: {
        verifiedStudents: studentCountRows[0]?.count ?? 0,
        activePlans: planCountRows[0]?.count ?? 0,
        activeGroups: groupCountRows[0]?.count ?? 0,
        activePartners: activePartners.length,
      },
      partnerOffers: activePartners.map((o) => ({
        id: o.id,
        partnerName: o.partnerName,
        category: o.category,
        location: o.location,
        title: o.title,
        description: o.description,
        discountText: o.discountText,
        creditCost: o.creditCost,
        tierRequired: o.tierRequired as 'free' | 'plus' | 'pro',
        promoCodePrefix: o.promoCodePrefix,
      })),
      plans: SUBSCRIPTION_PLANS,
      creditPacks: CREDIT_PACKS,
    });
  } catch (error) {
    console.error('Public business overview error:', error);
    res.status(500).json({ error: 'Could not load platform overview.' });
  }
});

app.post('/api/public/inquiries', async (req, res) => {
  try {
    const validated = validateBusinessInquiryInput(req.body ?? {});
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    let userId: number | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      const resolved = await resolveUserFromBearerToken(token).catch(() => null);
      if (resolved) userId = resolved.id;
    }

    const referenceCode = generateReferenceCode('SOC-INQ');
    const [created] = await db
      .insert(businessInquiries)
      .values({
        referenceCode,
        inquiryType: validated.value.inquiryType,
        organizationName: validated.value.organizationName,
        contactName: validated.value.contactName,
        contactEmail: validated.value.contactEmail,
        contactPhone: validated.value.contactPhone,
        cityOrCampus: validated.value.cityOrCampus,
        message: validated.value.message,
        status: 'new',
        userId,
      })
      .returning();

    res.status(201).json({
      ok: true,
      referenceCode: created.referenceCode,
      inquiry: {
        ...created,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Business inquiry submission error:', error);
    res.status(500).json({ error: 'Could not submit inquiry right now. Please try again.' });
  }
});

app.get('/api/admin/business-overview', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [allUsers, allOrders, allRedemptions, allInquiries, allPartners] = await Promise.all([
      db.select().from(users),
      db.select().from(billingOrders).orderBy(desc(billingOrders.createdAt)).limit(40),
      db.select().from(perkRedemptions),
      db.select().from(businessInquiries).orderBy(desc(businessInquiries.createdAt)).limit(60),
      db.select().from(partnerOffers).orderBy(asc(partnerOffers.id)),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const plusSubscribers = allUsers.filter((u) => u.subscriptionTier === 'plus').length;
    const proSubscribers = allUsers.filter((u) => u.subscriptionTier === 'pro').length;
    const totalRevenueInr = allOrders.reduce((sum, o) => sum + (o.totalInr || 0), 0);
    const openInquiries = allInquiries.filter((inq) => inq.status === 'new' || inq.status === 'contacted').length;

    res.json({
      metrics: {
        totalStudents: allUsers.length,
        plusSubscribers,
        proSubscribers,
        mrrInr: computeBusinessMrrInr({ plusSubscribers, proSubscribers }),
        totalRevenueInr,
        totalRedemptions: allRedemptions.length,
        openInquiries,
      },
      inquiries: allInquiries.map((inq) => ({
        ...inq,
        createdAt: inq.createdAt.toISOString(),
      })),
      recentOrders: allOrders.map((ord) => {
        const cust = userMap.get(ord.userId);
        return {
          ...ord,
          createdAt: ord.createdAt.toISOString(),
          customerName: cust?.name ?? 'Student',
          customerEmail: cust?.email ?? '',
        };
      }),
      partnerOffers: allPartners,
    });
  } catch (error) {
    console.error('Admin business overview error:', error);
    res.status(500).json({ error: 'Could not load founder business operations.' });
  }
});

app.patch('/api/admin/inquiries/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const inquiryId = Number(req.params.id);
    const status = req.body?.status;
    if (
      !Number.isInteger(inquiryId) ||
      inquiryId <= 0 ||
      (status !== 'new' && status !== 'contacted' && status !== 'approved' && status !== 'archived')
    ) {
      return res.status(400).json({ error: 'Valid inquiry id and status required.' });
    }

    const [updated] = await db
      .update(businessInquiries)
      .set({ status })
      .where(eq(businessInquiries.id, inquiryId))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Inquiry not found.' });
    }

    res.json({
      ok: true,
      inquiry: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Update inquiry status error:', error);
    res.status(500).json({ error: 'Could not update inquiry status.' });
  }
});

app.post('/api/admin/partners', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const {
      partnerName,
      category,
      location,
      title,
      description,
      discountText,
      creditCost,
      tierRequired,
      promoCodePrefix,
    } = req.body ?? {};

    const cleanName = typeof partnerName === 'string' ? partnerName.trim() : '';
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanDiscount = typeof discountText === 'string' ? discountText.trim() : '';
    if (cleanName.length < 2 || cleanTitle.length < 3 || cleanDiscount.length < 2) {
      return res.status(400).json({ error: 'Partner name, offer title, and discount text are required.' });
    }

    const cleanTier =
      tierRequired === 'plus' || tierRequired === 'pro' ? tierRequired : 'free';
    const cleanCost = Math.max(0, Math.min(50, Math.round(Number(creditCost) || 2)));
    const cleanPrefix =
      (typeof promoCodePrefix === 'string' ? promoCodePrefix : cleanName)
        .replace(/[^A-Z0-9]/gi, '')
        .toUpperCase()
        .slice(0, 6) || 'SOC';

    const [created] = await db
      .insert(partnerOffers)
      .values({
        partnerName: cleanName.slice(0, 80),
        category: (typeof category === 'string' && category.trim()) || 'Food & Cafes',
        location: (typeof location === 'string' && location.trim()) || 'Central District / City Hub',
        title: cleanTitle.slice(0, 120),
        description:
          (typeof description === 'string' && description.trim()) ||
          `Verified student perk with ${cleanName}.`,
        discountText: cleanDiscount.slice(0, 40),
        creditCost: cleanCost,
        tierRequired: cleanTier,
        promoCodePrefix: cleanPrefix,
        isActive: true,
      })
      .returning();

    res.status(201).json({ ok: true, partner: created });
  } catch (error) {
    console.error('Create partner offer error:', error);
    res.status(500).json({ error: 'Could not create partner offer.' });
  }
});

app.patch('/api/admin/partners/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const partnerId = Number(req.params.id);
    if (!Number.isInteger(partnerId) || partnerId <= 0) {
      return res.status(400).json({ error: 'Invalid partner id.' });
    }
    const isActive = Boolean(req.body?.isActive);
    const [updated] = await db
      .update(partnerOffers)
      .set({ isActive })
      .where(eq(partnerOffers.id, partnerId))
      .returning();
    if (!updated) {
      return res.status(404).json({ error: 'Partner offer not found.' });
    }
    res.json({ ok: true, partner: updated });
  } catch (error) {
    console.error('Toggle partner offer error:', error);
    res.status(500).json({ error: 'Could not update partner offer.' });
  }
});

// ============================================================================
// Freemium Model: Usage-Based Credits, Subscriptions, GST Invoices & Commercial Partnerships
// ============================================================================
app.get('/api/billing', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const [txRows, orderRows, offers, redemptions] = await Promise.all([
      db
        .select()
        .from(creditTransactions)
        .where(eq(creditTransactions.userId, me.id))
        .orderBy(desc(creditTransactions.createdAt))
        .limit(20),
      db
        .select()
        .from(billingOrders)
        .where(eq(billingOrders.userId, me.id))
        .orderBy(desc(billingOrders.createdAt))
        .limit(20),
      db
        .select()
        .from(partnerOffers)
        .where(eq(partnerOffers.isActive, true))
        .orderBy(partnerOffers.id),
      db
        .select()
        .from(perkRedemptions)
        .where(eq(perkRedemptions.userId, me.id)),
    ]);

    const redemptionMap = new Map(redemptions.map((r) => [r.offerId, r.voucherCode]));

    res.json({
      subscriptionTier: me.subscriptionTier,
      creditsBalance: me.creditsBalance,
      transactions: txRows.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() })),
      orders: orderRows.map((o) => ({ ...o, createdAt: o.createdAt.toISOString() })),
      partnerOffers: offers.map((o) => ({
        ...o,
        claimedCode: redemptionMap.get(o.id) ?? null,
      })),
    });
  } catch (error) {
    console.error('Billing fetch error:', error);
    res.status(500).json({ error: 'Could not load credits and partner offers' });
  }
});

app.post('/api/billing/subscribe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const tier = req.body?.tier;
    if (tier !== 'free' && tier !== 'plus' && tier !== 'pro') {
      return res.status(400).json({ error: 'Invalid subscription tier.' });
    }
    const rawMethod = req.body?.paymentMethod;
    const paymentMethod =
      rawMethod === 'card' || rawMethod === 'netbanking' || rawMethod === 'campus_wallet'
        ? rawMethod
        : 'upi';

    const tierInfo = getTierDetails(tier);
    const oldTierInfo = getTierDetails(me.subscriptionTier);
    const bonusCredits = Math.max(0, tierInfo.monthlyCredits - oldTierInfo.monthlyCredits);
    const nextBalance = me.creditsBalance + bonusCredits;
    const breakdown = calculateOrderBreakdown(tierInfo.monthlyPriceInr);
    const receiptCode = generateReferenceCode('INV-SOC', me.id);

    await db
      .update(users)
      .set({ subscriptionTier: tier, creditsBalance: nextBalance })
      .where(eq(users.id, me.id));

    await db.insert(creditTransactions).values({
      userId: me.id,
      amount: bonusCredits,
      kind: 'subscription',
      description: `Switched plan to ${tierInfo.name} (${receiptCode})`,
    });

    const [createdOrder] = await db
      .insert(billingOrders)
      .values({
        receiptCode,
        userId: me.id,
        orderKind: 'subscription',
        itemCode: tierInfo.id,
        itemLabel: `${tierInfo.name} Monthly Membership`,
        subtotalInr: breakdown.subtotalInr,
        gstInr: breakdown.gstInr,
        totalInr: breakdown.totalInr,
        creditsGranted: bonusCredits,
        paymentMethod,
        status: 'paid',
      })
      .returning();

    const fullUser = await getUserWithDetails(me.id);
    res.json({
      user: fullUser,
      creditsBalance: nextBalance,
      subscriptionTier: tier,
      orderReceipt: {
        ...createdOrder,
        createdAt: createdOrder.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Subscribe error:', error);
    res.status(500).json({ error: 'Could not update subscription plan' });
  }
});

app.post('/api/billing/top-up', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const packId = req.body?.packId;
    const pack = CREDIT_PACKS.find((p) => p.id === packId);
    if (!pack) {
      return res.status(400).json({ error: 'Selected credit pack not found.' });
    }
    const rawMethod = req.body?.paymentMethod;
    const paymentMethod =
      rawMethod === 'card' || rawMethod === 'netbanking' || rawMethod === 'campus_wallet'
        ? rawMethod
        : 'upi';

    const nextBalance = me.creditsBalance + pack.credits;
    const breakdown = calculateOrderBreakdown(pack.priceInr);
    const receiptCode = generateReferenceCode('INV-SOC', me.id);

    await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
    await db.insert(creditTransactions).values({
      userId: me.id,
      amount: pack.credits,
      kind: 'top_up',
      description: `Added ${pack.label} (+${pack.credits} cr · ${receiptCode})`,
    });

    const [createdOrder] = await db
      .insert(billingOrders)
      .values({
        receiptCode,
        userId: me.id,
        orderKind: 'credit_pack',
        itemCode: pack.id,
        itemLabel: `${pack.label} (+${pack.credits} Credits)`,
        subtotalInr: breakdown.subtotalInr,
        gstInr: breakdown.gstInr,
        totalInr: breakdown.totalInr,
        creditsGranted: pack.credits,
        paymentMethod,
        status: 'paid',
      })
      .returning();

    const fullUser = await getUserWithDetails(me.id);
    res.json({
      user: fullUser,
      creditsBalance: nextBalance,
      orderReceipt: {
        ...createdOrder,
        createdAt: createdOrder.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Top-up error:', error);
    res.status(500).json({ error: 'Could not process credit pack' });
  }
});

app.post('/api/partners/:id/claim', requireAuth, async (req: AuthRequest, res) => {
  try {
    const offerId = Number(req.params.id);
    const me = req.dbUser!;
    const [offer] = await db
      .select()
      .from(partnerOffers)
      .where(eq(partnerOffers.id, offerId))
      .limit(1);
    if (!offer || !offer.isActive) {
      return res.status(404).json({ error: 'Partner offer not found.' });
    }

    const [existing] = await db
      .select()
      .from(perkRedemptions)
      .where(and(eq(perkRedemptions.offerId, offer.id), eq(perkRedemptions.userId, me.id)))
      .limit(1);
    if (existing) {
      return res.json({ voucherCode: existing.voucherCode, creditsBalance: me.creditsBalance });
    }

    if (offer.tierRequired === 'plus' && me.subscriptionTier === 'free') {
      return res.status(403).json({
        error: 'This partner perk requires Socialise Plus or Campus Pro.',
      });
    }
    if (offer.tierRequired === 'pro' && me.subscriptionTier !== 'pro') {
      return res.status(403).json({
        error: 'This partner perk requires Campus Pro.',
      });
    }
    if (!canAffordCreditAction(me.creditsBalance, offer.creditCost)) {
      return res.status(402).json({
        error: `Requires ${offer.creditCost} credits to unlock this partner perk.`,
      });
    }

    const nextBalance = Math.max(0, me.creditsBalance - offer.creditCost);
    await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));

    const [inserted] = await db
      .insert(perkRedemptions)
      .values({
        offerId: offer.id,
        userId: me.id,
        voucherCode: 'PENDING',
      })
      .returning();

    const code = formatVoucherCode(offer.promoCodePrefix, me.id, inserted.id);
    await db
      .update(perkRedemptions)
      .set({ voucherCode: code })
      .where(eq(perkRedemptions.id, inserted.id));

    await db.insert(creditTransactions).values({
      userId: me.id,
      amount: -offer.creditCost,
      kind: 'perk_claim',
      description: `Unlocked ${offer.partnerName}: ${offer.discountText}`,
    });

    res.status(201).json({ voucherCode: code, creditsBalance: nextBalance });
  } catch (error) {
    console.error('Claim partner offer error:', error);
    res.status(500).json({ error: 'Could not claim partner offer' });
  }
});

// ==========================================
// AI Concierge & Plan Assistant
// ==========================================
const SOCIAL_CONCIERGE_SYSTEM_INSTRUCTION = `You are the AI Concierge & Social Plan Assistant on the SOCIALISE app.
You help people discover the best realistic things to do right where they are—whether at a university, cafe strip, park, mall, neighborhood, or city—to plan hangouts, find great food, games, study/coworking tables, sports, and chill spots.

Guidelines:
- Give friendly, conversational, concise, and helpful advice (3-5 sentences max).
- Tailor every idea to the user's current area, estimated budget per person, social energy, and who they are with.
- Explain clearly what two or more people can actually do together at the spot.`;

app.post('/api/ai/concierge', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 600) : '';
    const prompt = rawPrompt || 'Suggest 3 spontaneous hangout ideas right now';
    const mode: 'solo' | 'group' | 'friend' =
      req.body?.mode === 'group' || req.body?.mode === 'friend' ? req.body.mode : 'solo';
    const groupId = req.body?.groupId && Number(req.body.groupId) > 0 ? Number(req.body.groupId) : null;
    const friendIds: number[] = Array.isArray(req.body?.friendIds)
      ? Array.from(
          new Set(
            (req.body.friendIds as unknown[])
              .map((v) => Number(v))
              .filter((id: number) => Number.isFinite(id) && id > 0 && id !== me.id)
          )
        ).slice(0, 12)
      : [];
    const personalityNotes: Record<string, string> =
      req.body?.personalityNotes && typeof req.body.personalityNotes === 'object'
        ? req.body.personalityNotes
        : {};
    const filters: Partial<ConciergeFilters> =
      req.body?.filters && typeof req.body.filters === 'object' ? req.body.filters : {};
    const historyText = Array.isArray(req.body?.history)
      ? (req.body.history as Array<{ sender?: string; text?: string }>)
          .slice(-4)
          .map((h) => `${h.sender === 'user' ? 'U' : 'AI'}: ${String(h.text || '').slice(0, 120)}`)
          .join(' | ')
      : '';
    const excludeTitles: string[] = Array.isArray(req.body?.excludeTitles)
      ? Array.from(
          new Set(
            (req.body.excludeTitles as unknown[])
              .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
              .map((t) => t.trim().slice(0, 90))
          )
        ).slice(0, 15)
      : [];
    const remixTarget =
      typeof req.body?.remixTarget === 'string' ? req.body.remixTarget.trim().slice(0, 90) : '';

    const todayStr = new Date().toISOString().slice(0, 10);
    const [myInterestRows, myMoodRow] = await Promise.all([
      db.select().from(userInterests).where(eq(userInterests.userId, me.id)),
      db
        .select()
        .from(dailyMoodCheckins)
        .where(and(eq(dailyMoodCheckins.userId, me.id), eq(dailyMoodCheckins.date, todayStr)))
        .limit(1),
    ]);
    const myInterests = myInterestRows.map((i) => i.interest);
    const myTodayMood = myMoodRow[0]?.mood || null;

    let targetName = 'Solo / Open Campus';
    let targetContextLines: string[] = [];
    let memberTraits: ConciergeMemberTrait[] = [];
    let sharedInterests: string[] = myInterests.slice(0, 4);
    let personalityNotesText = '';
    let groupSize = 4;

    if (mode === 'group' && groupId) {
      const [grp] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
      if (grp) {
        targetName = grp.name;
        const memRows = await db
          .select()
          .from(groupMemberships)
          .where(and(eq(groupMemberships.groupId, grp.id), eq(groupMemberships.status, 'active')));
        const memberIds = memRows.map((m) => m.userId);
        groupSize = Math.max(2, memberIds.length || 4);
        const [memberUsers, memberInterests, memberMoods] = await Promise.all([
          memberIds.length ? db.select().from(users).where(inArray(users.id, memberIds)) : Promise.resolve([]),
          memberIds.length ? db.select().from(userInterests).where(inArray(userInterests.userId, memberIds)) : Promise.resolve([]),
          memberIds.length
            ? db
                .select()
                .from(dailyMoodCheckins)
                .where(and(inArray(dailyMoodCheckins.userId, memberIds), eq(dailyMoodCheckins.date, todayStr)))
            : Promise.resolve([]),
        ]);
        const interestCounts = new Map<string, number>();
        for (const ui of memberInterests) {
          interestCounts.set(ui.interest, (interestCounts.get(ui.interest) ?? 0) + 1);
        }
        sharedInterests = Array.from(interestCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([k]) => k);

        const groupNote = typeof personalityNotes[`group:${grp.id}`] === 'string' ? personalityNotes[`group:${grp.id}`].trim() : '';
        const memberNotes = memberIds
          .map((uid) => {
            const note = personalityNotes[`friend:${uid}`];
            const mName = memberUsers.find((u) => u.id === uid)?.name?.split(' ')[0];
            return note && mName ? `${mName}: ${note}` : '';
          })
          .filter(Boolean);
        personalityNotesText = [groupNote, ...memberNotes].filter(Boolean).join('; ');
        const moodMap = new Map(memberMoods.map((m) => [m.userId, m.mood]));
        memberTraits = memberUsers
          .filter((u) => u.id !== me.id)
          .map((u) => {
            const uInts = memberInterests.filter((x) => x.userId === u.id).map((x) => x.interest).slice(0, 3);
            const note = personalityNotes[`friend:${u.id}`] || (u.bio ? u.bio.slice(0, 60) : '');
            return {
              name: u.name,
              likes: uInts,
              vibeNote: moodMap.get(u.id) || note || undefined,
            };
          });
        targetContextLines = memberUsers.map((u) => {
          const uInts = memberInterests.filter((x) => x.userId === u.id).map((x) => x.interest).slice(0, 3);
          const mNote = personalityNotes[`friend:${u.id}`];
          return `- ${u.name}: likes [${uInts.join(', ')}]${moodMap.get(u.id) ? `, mood: ${moodMap.get(u.id)}` : ''}${mNote ? `, note: ${mNote}` : u.bio ? `, vibe: ${u.bio.slice(0, 80)}` : ''}`;
        });
      }
    } else if (mode === 'friend' && friendIds.length > 0) {
      const [friendUsers, friendInterests, friendMoods] = await Promise.all([
        db.select().from(users).where(inArray(users.id, friendIds)),
        db.select().from(userInterests).where(inArray(userInterests.userId, friendIds)),
        db
          .select()
          .from(dailyMoodCheckins)
          .where(and(inArray(dailyMoodCheckins.userId, friendIds), eq(dailyMoodCheckins.date, todayStr))),
      ]);
      groupSize = 1 + friendUsers.length;
      if (friendUsers.length === 1) {
        targetName = friendUsers[0].name;
      } else if (friendUsers.length > 1) {
        targetName = `${friendUsers[0].name.split(' ')[0]} + ${friendUsers.length - 1} more`;
      }
      const myIntSet = new Set(myInterests.map((s) => s.toLowerCase()));
      const sharedSet = new Set<string>();
      for (const fi of friendInterests) {
        if (myIntSet.has(fi.interest.toLowerCase())) sharedSet.add(fi.interest);
      }
      sharedInterests =
        sharedSet.size > 0
          ? Array.from(sharedSet).slice(0, 5)
          : friendInterests.map((f) => f.interest).slice(0, 4);

      const friendNotes = friendUsers
        .map((fu) => {
          const n = personalityNotes[`friend:${fu.id}`];
          return typeof n === 'string' && n.trim() ? `${fu.name.split(' ')[0]} note: ${n.trim()}` : '';
        })
        .filter(Boolean);
      personalityNotesText = friendNotes.join('; ');

      const moodMap = new Map(friendMoods.map((m) => [m.userId, m.mood]));
      memberTraits = friendUsers.map((u) => {
        const uInts = friendInterests.filter((x) => x.userId === u.id).map((x) => x.interest).slice(0, 3);
        const note = personalityNotes[`friend:${u.id}`] || (u.bio ? u.bio.slice(0, 60) : '');
        return {
          name: u.name,
          likes: uInts,
          vibeNote: moodMap.get(u.id) || note || undefined,
        };
      });
      targetContextLines = friendUsers.map((u) => {
        const uInts = friendInterests.filter((x) => x.userId === u.id).map((x) => x.interest).slice(0, 3);
        const fNote = personalityNotes[`friend:${u.id}`];
        return `- ${u.name}: likes [${uInts.join(', ')}]${moodMap.get(u.id) ? `, mood: ${moodMap.get(u.id)}` : ''}${fNote ? `, note: ${fNote}` : u.bio ? `, vibe: ${u.bio.slice(0, 80)}` : ''}`;
      });
    }

    const nowHour = new Date().getHours();
    const timeContext = `${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} ${new Date().toLocaleDateString('en-IN', { weekday: 'short' })}`;

    const modelSelection = selectAdaptiveConciergeModel({
      prompt,
      mode,
      memberCount: groupSize,
      filters,
      hasPersonalityNotes: Boolean(personalityNotesText),
    });

    const reqLoc = req.body?.locationContext && typeof req.body.locationContext === 'object' ? req.body.locationContext : {};
    const locCity = typeof reqLoc.city === 'string' && reqLoc.city.trim() ? reqLoc.city.trim() : me.locationCity || 'Your City';
    const locLocality = typeof reqLoc.locality === 'string' && reqLoc.locality.trim() ? reqLoc.locality.trim() : me.locationLocality || locCity;
    const locLabel = `${locLocality}, ${locCity}`;

    let answer = '';
    let clarifyingQuestion = '';
    let quickReplies: string[] = [];
    let cards: ConciergeCardOption[] = [];
    let engine: 'gemini' | 'smart_matcher' = 'smart_matcher';

    const ai = getGeminiClient();
    if (ai && !geminiQuotaGuard.isOnCooldown(modelSelection.model)) {
      try {
        const fastSystemPrompt = `Universal SOCIALISE Real-World Concierge. The user is currently at "${locLabel}". Suggest realistic, specific, spontaneous things they can do right at or near "${locLocality}" (${locCity}) with friends, a date, or solo. Never force unrelated college campuses unless the location itself is that campus. Keep answer crisp (2 short sentences) naming companions and why each spot fits.`;

        const geminiPrompt = `Location: ${locLabel} | Time: ${timeContext} | Me: ${me.name} (likes: ${myInterests.slice(0, 4).join(', ')}${me.bio ? `; ${me.bio.slice(0, 60)}` : ''}${myTodayMood ? `; mood: ${myTodayMood}` : ''}; budget ₹${me.budgetPreference})
Target (${mode}, ${groupSize}p): ${targetName}
${targetContextLines.length > 0 ? targetContextLines.join('\n') : ''}
${personalityNotesText ? `Notes: ${personalityNotesText}` : ''}
${excludeTitles.length > 0 ? `Do NOT repeat these titles: ${excludeTitles.join(' | ')}` : ''}
${remixTarget ? `User is remixing "${remixTarget}" — offer noticeably different vibes/spots around ${locLocality}.` : ''}
Filters: ${JSON.stringify(filters)}${historyText ? ` | Recent: ${historyText}` : ''}
Request: "${prompt}"
Return 2-sentence answer naming who likes what + why these 3 spots at ${locLocality} fit, 1 short clarifyingQuestion, 3 quickReplies, and 3 distinct actionable cards tailored specifically to ${locLabel}.`;

        const aiPromise = ai.models.generateContent({
          model: modelSelection.model,
          contents: geminiPrompt,
          config: {
            systemInstruction: fastSystemPrompt,
            ...(modelSelection.model.includes('flash')
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: { type: Type.STRING },
                clarifyingQuestion: { type: Type.STRING },
                quickReplies: { type: Type.ARRAY, items: { type: Type.STRING } },
                cards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      title: { type: Type.STRING },
                      description: { type: Type.STRING },
                      category: { type: Type.STRING },
                      location: { type: Type.STRING },
                      estimatedBudget: { type: Type.NUMBER },
                      durationMinutes: { type: Type.NUMBER },
                      suggestedTimeSlot: { type: Type.STRING },
                      isOffCampus: { type: Type.BOOLEAN },
                      moodTags: { type: Type.ARRAY, items: { type: Type.STRING } },
                      whyItFits: { type: Type.STRING },
                      starterTip: { type: Type.STRING },
                      bestWindow: { type: Type.STRING },
                    },
                    required: [
                      'title',
                      'description',
                      'category',
                      'location',
                      'estimatedBudget',
                      'whyItFits',
                    ],
                  },
                },
              },
              required: ['answer', 'cards'],
            },
          },
        });

        const timeoutPromise = new Promise<null>((resolve) =>
          setTimeout(() => resolve(null), 12000)
        );
        const geminiRes = await Promise.race([aiPromise, timeoutPromise]);

        if (geminiRes) {
          const parsed = JSON.parse(geminiRes.text || '{}');
          if (typeof parsed.answer === 'string' && parsed.answer.trim()) {
            answer = parsed.answer.trim();
          }
          if (typeof parsed.clarifyingQuestion === 'string') {
            clarifyingQuestion = parsed.clarifyingQuestion.trim();
          }
          if (Array.isArray(parsed.quickReplies)) {
            quickReplies = parsed.quickReplies
              .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
              .slice(0, 4);
          }
          if (Array.isArray(parsed.cards) && parsed.cards.length > 0) {
            cards = parsed.cards.slice(0, 3).map((c: any, idx: number) => {
              const durationMinutes = Math.max(20, Math.min(360, Number(c.durationMinutes) || 60));
              const slot =
                c.suggestedTimeSlot === 'morning' ||
                c.suggestedTimeSlot === 'afternoon' ||
                c.suggestedTimeSlot === 'evening' ||
                c.suggestedTimeSlot === 'night'
                  ? c.suggestedTimeSlot
                  : nowHour >= 21 || nowHour < 5
                  ? 'night'
                  : nowHour >= 16
                  ? 'evening'
                  : 'afternoon';
              const isOffCampus = Boolean(c.isOffCampus);
              return {
                id: typeof c.id === 'string' && c.id ? c.id : `ai-${Date.now()}-${idx}`,
                title: String(c.title || 'Spontaneous Plan').slice(0, 90),
                description: String(c.description || 'Great spontaneous hangout option.').slice(0, 220),
                category: String(c.category || 'Hangout').slice(0, 40),
                location: String(c.location || locLocality).slice(0, 120),
                estimatedBudget: Math.max(0, Math.round(Number(c.estimatedBudget) || 0)),
                durationMinutes,
                suggestedTimeSlot: slot,
                isOffCampus,
                moodTags: Array.isArray(c.moodTags) ? c.moodTags.slice(0, 4).map(String) : ['spontaneous'],
                whyItFits: String(c.whyItFits || `Fits ${targetName} right now`).slice(0, 160),
                starterTip: String(c.starterTip || 'Show up together and keep it relaxed.').slice(0, 120),
                bestWindow:
                  typeof c.bestWindow === 'string' && c.bestWindow.trim()
                    ? c.bestWindow.trim().slice(0, 60)
                    : formatConciergeBestWindow(slot, durationMinutes, isOffCampus),
              };
            });
            engine = 'gemini';
          }
        }
      } catch (geminiErr) {
        logGeminiFailureOnce('concierge', modelSelection.model, geminiErr);
      }
    }

    if (cards.length < 3 || !answer) {
      const smart = buildPersonalizedFallbackCards({
        prompt,
        me: {
          name: me.name,
          interests: myInterests,
          preferredCategories: [],
          budgetPreference: me.budgetPreference,
        },
        targetName,
        sharedInterests,
        personalityNotesText,
        memberTraits,
        groupSize,
        filters,
        hour: nowHour,
        excludeTitles: [...excludeTitles, ...cards.map((c) => c.title)],
      });
      if (!answer) answer = smart.answer;
      if (!clarifyingQuestion) clarifyingQuestion = smart.clarifyingQuestion;
      if (quickReplies.length === 0) quickReplies = smart.quickReplies;
      if (cards.length < 3) {
        cards = [...cards, ...smart.cards].slice(0, 3);
      }
    }

    res.json({
      answer,
      clarifyingQuestion,
      quickReplies,
      cards,
      suggestedAction: cards[0] ?? null,
      quickQuestions: quickReplies,
      engine,
      modelUsed: engine === 'gemini' ? modelSelection.model : 'smart_matcher',
      targetName,
    });
  } catch (error) {
    console.error('AI Concierge error:', error);
    res.status(500).json({ error: 'AI Concierge could not process your query' });
  }
});

app.get('/api/experiences/quests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const situation = (typeof req.query.situation === 'string' ? req.query.situation : undefined) as
      | 'alone'
      | 'together'
      | 'meet_people'
      | undefined;
    const vibe = typeof req.query.vibe === 'string' ? req.query.vibe : undefined;

    let quests = [...CURATED_SIDE_QUESTS];
    if (situation) {
      quests = quests.filter((q) => q.situation === situation || q.situation === 'together');
    }
    if (vibe) {
      quests = quests.filter((q) => q.vibe === vibe);
    }
    res.json({ quests });
  } catch (error) {
    console.error('Error fetching quests:', error);
    res.status(500).json({ error: 'Failed to fetch quests' });
  }
});

app.post('/api/experiences/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const body = req.body || {};
    const situation: 'alone' | 'together' | 'meet_people' =
      body.situation === 'alone' || body.situation === 'together' || body.situation === 'meet_people'
        ? body.situation
        : 'together';
    const partySize = Math.max(1, Math.min(20, Number(body.partySize) || (situation === 'alone' ? 1 : 3)));
    const locality =
      typeof body.locality === 'string' && body.locality.trim()
        ? body.locality.trim()
        : me.locationLocality || me.locationCity || 'Current Area';
    const city =
      typeof body.city === 'string' && body.city.trim()
        ? body.city.trim()
        : me.locationCity || 'City';
    const availableMinutes = Math.max(30, Math.min(360, Number(body.availableMinutes) || 90));
    const budgetPerPerson = Math.max(0, Math.min(10000, Number(body.budgetPerPerson) ?? 200));
    const travelDistance: 'walk' | 'nearby' | 'city' =
      body.travelDistance === 'walk' || body.travelDistance === 'nearby' || body.travelDistance === 'city'
        ? body.travelDistance
        : 'walk';
    const vibe = typeof body.vibe === 'string' ? body.vibe : undefined;
    const unexpectedOnly = Boolean(body.unexpectedOnly);
    const companionNames: string[] = Array.isArray(body.companionNames)
      ? body.companionNames.filter((n: unknown): n is string => typeof n === 'string').slice(0, 8)
      : [];
    const customPrompt = typeof body.customPrompt === 'string' ? body.customPrompt.slice(0, 300) : undefined;

    const baseParams: ExperienceGenerationParams = {
      situation,
      partySize,
      locality,
      city,
      availableMinutes,
      budgetPerPerson,
      travelDistance,
      vibe,
      unexpectedOnly,
      companionNames,
      customPrompt,
    };

    let experiences = generateRealWorldExperiences(baseParams);

    // Optional Gemini enrichment if available and not on cooldown
    const ai = getGeminiClient();
    if (ai && !geminiQuotaGuard.isOnCooldown('gemini-4-hydrogen')) {
      try {
        const enrichmentPrompt = `For an experience generation platform called SOCIALISE with positioning "Make something happen":
Location: ${locality}, ${city}. Situation: ${situation} with ${partySize} people (${companionNames.join(', ') || 'crew'}).
Budget: ₹${budgetPerPerson}/person. Time: ${availableMinutes} mins. Distance: ${travelDistance}.
Tone: ${unexpectedOnly ? 'Unexpected, quirky, hidden gem' : 'Authentic, vibrant, actionable'}.
Vibe: ${vibe || 'Food & Neighborhood Scavenger'}.
Provide 1 creative, hyper-specific local tip for each of these 3 stops at ${locality}:
1. ${experiences[0].title}
2. ${experiences[1].title}
3. ${experiences[2].title}
Return JSON: { "tips": ["tip 1", "tip 2", "tip 3"] }`;

        const aiRes = await Promise.race([
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: enrichmentPrompt,
            config: {
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
        ]);
        if (aiRes && 'text' in aiRes && typeof aiRes.text === 'string') {
          const parsed = JSON.parse(aiRes.text);
          if (Array.isArray(parsed.tips) && parsed.tips.length >= 3) {
            experiences = experiences.map((exp, idx) => ({
              ...exp,
              whyInteresting: `${exp.whyInteresting} • Local Gem: ${parsed.tips[idx]}`,
            }));
          }
        }
      } catch {
        // Fallback gracefully to base generated experiences
      }
    }

    res.json({
      experiences,
      situation,
      locality,
      city,
      partySize,
    });
  } catch (error) {
    console.error('Error generating experiences:', error);
    res.status(500).json({ error: 'Failed to generate experiences' });
  }
});

app.get('/api/friends/live-locations', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const myLat = typeof me.locationLat === 'number' && Number.isFinite(me.locationLat) ? me.locationLat : 28.6315;
    const myLng = typeof me.locationLng === 'number' && Number.isFinite(me.locationLng) ? me.locationLng : 77.2167;

    const connRows = await db
      .select()
      .from(socialConnections)
      .where(
        and(
          eq(socialConnections.status, 'connected'),
          or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id))
        )
      );
    const friendIdSet = new Set(connRows.map((c) => (c.requesterId === me.id ? c.targetUserId : c.requesterId)));

    const otherUsers = await db.select().from(users).where(ne(users.id, me.id));

    const moodRows = await db.select().from(dailyMoodCheckins);
    const moodByUser = new Map(moodRows.map((m) => [m.userId, m]));

    const ongoingActivities = await db
      .select()
      .from(activities)
      .where(eq(activities.status, 'ongoing'));
    const actMap = new Map<number, { id: number; title: string; category: string; status: string }>();
    const actParts = await db.select().from(activityParticipants);
    for (const ap of actParts) {
      const act = ongoingActivities.find((a) => a.id === ap.activityId);
      if (act) {
        actMap.set(ap.userId, {
          id: act.id,
          title: act.title,
          category: act.category,
          status: act.status,
        });
      }
    }

    function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
      const R = 6371;
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLon = ((lon2 - lon1) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) *
          Math.cos((lat2 * Math.PI) / 180) *
          Math.sin(dLon / 2) *
          Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return Math.round(R * c * 10) / 10;
    }

    const friendsList = otherUsers.map((u, index) => {
      let lat = typeof u.locationLat === 'number' && Number.isFinite(u.locationLat) ? u.locationLat : myLat;
      let lng = typeof u.locationLng === 'number' && Number.isFinite(u.locationLng) ? u.locationLng : myLng;
      let locality = u.locationLocality || 'Downtown';
      let city = u.locationCity || me.locationCity || 'Current City';

      if (Math.abs(lat - myLat) < 0.0001 && Math.abs(lng - myLng) < 0.0001) {
        const angle = (index * 2 * Math.PI) / Math.max(otherUsers.length, 1);
        const radiusDeg = 0.007 + (index % 4) * 0.004;
        lat = myLat + Math.cos(angle) * radiusDeg;
        lng = myLng + Math.sin(angle) * radiusDeg;
      }

      const dist = calculateDistanceKm(myLat, myLng, lat, lng);
      const mood = moodByUser.get(u.id);

      return {
        id: u.id,
        name: u.name,
        username: u.username,
        avatarUrl: u.avatarUrl,
        batch: u.batch,
        locationCity: city,
        locationLocality: locality,
        locationLabel: u.locationLabel || `${locality}, ${city}`,
        locationLat: lat,
        locationLng: lng,
        locationSource: u.locationSource || 'manual',
        todayMood: mood?.mood ?? null,
        todayMoodNote: mood?.note ?? null,
        currentActivity: actMap.get(u.id) ?? null,
        isFriend: friendIdSet.has(u.id),
        distanceKm: dist,
        lastActiveMinutesAgo: Math.floor(Math.random() * 25) + 2,
      };
    });

    friendsList.sort((a, b) => {
      if (a.isFriend && !b.isFriend) return -1;
      if (!a.isFriend && b.isFriend) return 1;
      return a.distanceKm - b.distanceKm;
    });

    const dedupedFriends = dedupePeopleList(friendsList);

    res.json({
      myLocation: {
        city: me.locationCity,
        locality: me.locationLocality,
        lat: myLat,
        lng: myLng,
      },
      friends: dedupedFriends,
    });
  } catch (error) {
    console.error('Error fetching friends live locations:', error);
    res.status(500).json({ error: 'Failed to fetch friends live locations' });
  }
});

app.post('/api/ai/spontaneous', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 240) : '';
    const moodOverride = typeof req.body?.mood === 'string' ? req.body.mood.trim() : undefined;
    const groupId = req.body?.groupId ? Number(req.body.groupId) : null;
    const groupSizeOverride =
      typeof req.body?.groupSize === 'number' && req.body.groupSize > 0
        ? Math.min(20, Math.round(req.body.groupSize))
        : undefined;
    const excludeIds = Array.isArray(req.body?.excludeIds)
      ? req.body.excludeIds.filter((x: unknown): x is string => typeof x === 'string').slice(0, 30)
      : [];

    const [interestRows, signalRows] = await Promise.all([
      db.select().from(userInterests).where(eq(userInterests.userId, me.id)),
      db
        .select()
        .from(groupDecisionFeedback)
        .where(
          groupId
            ? or(eq(groupDecisionFeedback.userId, me.id), eq(groupDecisionFeedback.groupId, groupId))
            : eq(groupDecisionFeedback.userId, me.id)
        )
        .orderBy(desc(groupDecisionFeedback.createdAt))
        .limit(60),
    ]);

    const mappedSignals = signalRows.map((s) => ({
      id: s.id,
      groupId: s.groupId,
      userId: s.userId,
      suggestionKey: s.suggestionKey,
      category: s.category,
      isOffCampus: s.isOffCampus,
      signal: s.signal as 'launched' | 'planned' | 'completed' | 'skipped',
      createdAt: s.createdAt.toISOString(),
    }));

    const mlRanked = rankSpontaneousOptions({
      user: {
        name: me.name,
        interests: interestRows.map((i) => i.interest),
        preferredCategories: me.preferredCategories ?? [],
        budgetPreference: me.budgetPreference ?? 'medium',
      },
      prompt: rawPrompt,
      moodOverride,
      groupSizeOverride,
      signals: mappedSignals,
      excludeIds,
    });

    const ai = getGeminiClient();
    if (ai && !geminiQuotaGuard.isOnCooldown('gemini-4-hydrogen')) {
      try {
        const candidateLines = mlRanked.candidatesForAi
          .map(
            (c, idx) =>
              `${idx + 1}. id="${c.id}" | title="${c.title}" | category="${c.category}" | spot="${c.location}" | cost=₹${c.estimatedBudget} | duration="${c.durationLabel}"`
          )
          .join('\n');

        const aiResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `User request: "${rawPrompt || `Surprise me for a ${mlRanked.parsedIntent.mood} hangout right now`}". Group size: ${mlRanked.parsedIntent.groupSize}. Context: ${mlRanked.contextSummary}.\nCandidates:\n${candidateLines}`,
          config: {
            systemInstruction:
              'You are SOCIALISE Instant Planner. Pick the #1 best spontaneous hangout right now plus 2 distinct backup ids strictly from the provided candidate list based on budget math, time feasibility, and mood fit. Write punchy 1-sentence reasons tailored to the request.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                topId: { type: Type.STRING },
                topWhyItFits: { type: Type.STRING },
                topSpotTip: { type: Type.STRING },
                backupIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                contextLine: { type: Type.STRING },
              },
            },
          },
        });

        const parsed = JSON.parse((aiResp.text ?? '{}').trim()) as {
          topId?: string;
          topWhyItFits?: string;
          topSpotTip?: string;
          backupIds?: string[];
          contextLine?: string;
        };

        const byId = new Map(mlRanked.candidatesForAi.map((c) => [c.id, c]));
        const aiTop = parsed.topId && byId.get(parsed.topId) ? { ...byId.get(parsed.topId)! } : { ...mlRanked.topPick };
        if (parsed.topWhyItFits) aiTop.whyItFits = parsed.topWhyItFits;
        if (parsed.topSpotTip) aiTop.spotTip = parsed.topSpotTip;

        const backups = (parsed.backupIds ?? [])
          .map((id) => byId.get(id))
          .filter((item): item is NonNullable<typeof item> => Boolean(item) && item!.id !== aiTop.id)
          .slice(0, 2);

        const finalAlternatives =
          backups.length >= 2
            ? backups
            : mlRanked.candidatesForAi.filter((c) => c.id !== aiTop.id).slice(0, 2);

        return res.json({
          engine: 'gemini',
          contextSummary: parsed.contextLine || mlRanked.contextSummary,
          topPick: aiTop,
          alternatives: finalAlternatives,
          parsedIntent: {
            mood: mlRanked.parsedIntent.mood,
            budgetCap: mlRanked.parsedIntent.budgetCap,
            groupSize: mlRanked.parsedIntent.groupSize,
            travelScope: mlRanked.parsedIntent.travelScope,
          },
        });
      } catch (err) {
        logGeminiFailureOnce('spontaneous-picker', 'gemini-4-hydrogen', err);
      }
    }

    return res.json({
      engine: 'ml_signals',
      contextSummary: mlRanked.contextSummary,
      topPick: mlRanked.topPick,
      alternatives: mlRanked.alternatives,
      parsedIntent: {
        mood: mlRanked.parsedIntent.mood,
        budgetCap: mlRanked.parsedIntent.budgetCap,
        groupSize: mlRanked.parsedIntent.groupSize,
        travelScope: mlRanked.parsedIntent.travelScope,
      },
    });
  } catch (error) {
    console.error('Spontaneous ML error:', error);
    res.status(500).json({ error: 'Could not compute spontaneous pick' });
  }
});

// ==========================================
// Instagram-Style Campus Posts & Feed
// ==========================================
interface InternalCampusPost {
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
  likedUserIds: Set<number>;
  comments: Array<{
    id: string;
    userId: number;
    userName: string;
    userAvatarUrl: string | null;
    content: string;
    createdAt: string;
  }>;
  createdAt: string;
}

app.get('/api/campus-stories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;

    // Stories are permanently saved in database
    const allStories = await db.select().from(campusStories).orderBy(desc(campusStories.createdAt));
    const active = allStories.map((s) => {
      const viewedIds = (s.viewedUserIds as number[]) || [];
      return {
        id: String(s.id),
        authorId: s.authorId,
        authorName: 'Student', // resolved below
        authorUsername: 'student',
        authorAvatarUrl: null as string | null,
        authorBatch: "UG '27",
        imageUrl: s.imageUrl,
        caption: s.caption,
        location: s.location,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        viewCount: viewedIds.length,
        hasViewed: viewedIds.includes(me.id),
      };
    });

    // Enrich author details
    for (const st of active) {
      const [u] = await db.select().from(users).where(eq(users.id, st.authorId)).limit(1);
      if (u) {
        st.authorName = u.name;
        st.authorUsername = u.username;
        st.authorAvatarUrl = u.avatarUrl;
        st.authorBatch = u.batch;
      }
    }

    res.json({ stories: active });
  } catch (error) {
    console.error('Get campus stories error:', error);
    res.status(500).json({ error: 'Could not load 24h campus stories' });
  }
});

app.post('/api/campus-stories', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
    const rawLoc = typeof req.body?.location === 'string' ? req.body.location.trim() : '';
    const location = rawLoc ? (rawLoc.startsWith('📍') ? rawLoc : `📍 ${rawLoc}`) : `📍 ${me.locationLocality || 'Selected Spot'}`;

    if (!imageUrl) {
      return res.status(400).json({ error: 'Please capture or upload a photo for your 24h story' });
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const [created] = await db
      .insert(campusStories)
      .values({
        authorId: me.id,
        imageUrl,
        caption,
        location,
        viewedUserIds: [me.id],
        expiresAt,
      })
      .returning();

    res.status(201).json({
      story: {
        id: String(created.id),
        authorId: created.authorId,
        authorName: me.name,
        authorUsername: me.username,
        authorAvatarUrl: me.avatarUrl,
        authorBatch: me.batch || "UG '27",
        imageUrl: created.imageUrl,
        caption: created.caption,
        location: created.location,
        createdAt: created.createdAt.toISOString(),
        expiresAt: created.expiresAt.toISOString(),
        viewCount: 1,
        hasViewed: true,
      },
    });
  } catch (error) {
    console.error('Create campus story error:', error);
    res.status(500).json({ error: 'Could not post 24h campus story' });
  }
});

app.post('/api/campus-stories/:id/view', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const storyId = Number(req.params.id);
    const [story] = await db.select().from(campusStories).where(eq(campusStories.id, storyId)).limit(1);
    if (!story) {
      return res.status(404).json({ error: 'Story not found' });
    }

    const viewedIds = (story.viewedUserIds as number[]) || [];
    if (!viewedIds.includes(me.id)) {
      viewedIds.push(me.id);
      await db
        .update(campusStories)
        .set({ viewedUserIds: viewedIds })
        .where(eq(campusStories.id, storyId));
    }

    res.json({ viewCount: viewedIds.length, hasViewed: true });
  } catch (error) {
    console.error('View campus story error:', error);
    res.status(500).json({ error: 'Could not mark story viewed' });
  }
});

app.get('/api/posts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.max(1, Math.min(20, Number(req.query.limit) || 6));
    const offset = (page - 1) * limit;

    const allPosts = await db.select().from(campusPosts).orderBy(desc(campusPosts.createdAt));
    const total = allPosts.length;
    const slice = allPosts.slice(offset, offset + limit);

    const formatted = [];
    for (const p of slice) {
      const [u] = await db.select().from(users).where(eq(users.id, p.authorId)).limit(1);
      const likedIds = (p.likedUserIds as number[]) || [];
      const hasLiked = likedIds.includes(me.id);

      const likedNames = likedIds.slice(0, 3).map((uid) => {
        if (uid === me.id) return 'You';
        return 'Student';
      });

      formatted.push({
        id: String(p.id),
        authorId: p.authorId,
        authorName: u?.name || 'Student',
        authorUsername: u?.username || 'student',
        authorAvatarUrl: u?.avatarUrl || null,
        authorBatch: u?.batch || "UG '27",
        location: p.location,
        imageUrl: p.imageUrl,
        caption: p.caption,
        hashtags: p.hashtags,
        likesCount: likedIds.length,
        hasLiked,
        likedByPreview: likedNames,
        commentsCount: (p.commentsJson as Array<unknown>)?.length || 0,
        comments: p.commentsJson || [],
        createdAt: p.createdAt.toISOString(),
      });
    }

    const hasMore = offset + limit < total;
    res.json({ posts: formatted, hasMore, total });
  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({ error: 'Could not load campus posts' });
  }
});

app.post('/api/posts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
    const location = typeof req.body?.location === 'string' && req.body.location ? req.body.location.trim() : `📍 ${me.locationLocality || 'Selected Spot'}`;
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    const hashtags: string[] = Array.isArray(req.body?.hashtags) ? req.body.hashtags : ['#Socialise', '#GoodVibes'];

    if (!caption && !imageUrl) {
      return res.status(400).json({ error: 'Please capture/upload a photo or write a caption' });
    }

    const [created] = await db
      .insert(campusPosts)
      .values({
        authorId: me.id,
        location: location.startsWith('📍') ? location : `📍 ${location}`,
        imageUrl,
        caption,
        hashtags,
        likedUserIds: [me.id],
        commentsJson: [],
      })
      .returning();

    // Reward with 5 credits
    const nextBalance = me.creditsBalance + 5;
    await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
    await db.insert(creditTransactions).values({
      userId: me.id,
      amount: 5,
      kind: 'post_share',
      description: 'Shared campus moment on Feed (+5 credits)',
    });

    res.status(201).json({
      post: {
        id: String(created.id),
        authorId: created.authorId,
        authorName: me.name,
        authorUsername: me.username,
        authorAvatarUrl: me.avatarUrl,
        authorBatch: me.batch || "UG '27",
        location: created.location,
        imageUrl: created.imageUrl,
        caption: created.caption,
        hashtags: created.hashtags,
        likesCount: 1,
        hasLiked: true,
        likedByPreview: ['You'],
        commentsCount: 0,
        comments: [],
        createdAt: created.createdAt.toISOString(),
      },
      creditsBalance: nextBalance,
    });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ error: 'Could not create post' });
  }
});

app.post('/api/posts/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const postId = Number(req.params.id);
    const [post] = await db.select().from(campusPosts).where(eq(campusPosts.id, postId)).limit(1);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const likedIds = (post.likedUserIds as number[]) || [];
    let hasLiked = false;
    const idx = likedIds.indexOf(me.id);
    if (idx !== -1) {
      likedIds.splice(idx, 1);
      hasLiked = false;
    } else {
      likedIds.push(me.id);
      hasLiked = true;
    }

    await db.update(campusPosts).set({ likedUserIds: likedIds }).where(eq(campusPosts.id, postId));
    res.json({ hasLiked, likesCount: likedIds.length });
  } catch (error) {
    console.error('Like post error:', error);
    res.status(500).json({ error: 'Could not toggle like' });
  }
});

app.post('/api/posts/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const postId = Number(req.params.id);
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!content) {
      return res.status(400).json({ error: 'Comment content cannot be empty' });
    }

    const [post] = await db.select().from(campusPosts).where(eq(campusPosts.id, postId)).limit(1);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const comments = (post.commentsJson as Array<any>) || [];
    const comment = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: me.id,
      userName: me.name,
      userAvatarUrl: me.avatarUrl,
      content,
      createdAt: new Date().toISOString(),
    };

    comments.push(comment);
    await db.update(campusPosts).set({ commentsJson: comments }).where(eq(campusPosts.id, postId));
    res.status(201).json({ comment, commentsCount: comments.length });
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ error: 'Could not add comment' });
  }
});

// ==========================================
// Plan Reminders Endpoint
// ==========================================
app.post('/api/activities/:id/reminder', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const activityId = Number(req.params.id);
    const minutesBefore = Math.max(0, Number(req.body?.minutesBefore) || 15);

    const [act] = await db.select().from(activities).where(eq(activities.id, activityId)).limit(1);
    if (!act) {
      return res.status(404).json({ error: 'Activity not found' });
    }

    await db.insert(notifications).values({
      userId: me.id,
      type: 'activity_reminder',
      title: `Reminder: ${act.title} ⏰`,
      body: `Starts soon at ${act.location}. Tap to view meetup details!`,
      linkType: 'activity',
      linkId: act.id,
      isRead: false,
    });

    res.json({
      ok: true,
      message: `Reminder set for ${minutesBefore}m before "${act.title}"!`,
      activityId: act.id,
      minutesBefore,
    });
  } catch (error) {
    console.error('Plan reminder error:', error);
    res.status(500).json({ error: 'Could not schedule reminder' });
  }
});

// ==========================================
// Special Occasions & Birthdays Tracker (Persistent)
// ==========================================
app.get('/api/birthdays', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const rows = await db.select().from(birthdays).where(eq(birthdays.userId, me.id)).orderBy(asc(birthdays.birthDate));
    const formatted = rows.map((b) => ({
      id: String(b.id),
      userId: b.userId,
      personName: b.personName,
      birthDate: b.birthDate,
      relation: b.relation,
      giftNote: b.giftNote,
      createdAt: b.createdAt.toISOString(),
    }));
    res.json({ birthdays: formatted });
  } catch (error) {
    console.error('Get birthdays error:', error);
    res.status(500).json({ error: 'Could not load birthdays' });
  }
});

app.post('/api/birthdays', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const personName = typeof req.body?.personName === 'string' ? req.body.personName.trim() : '';
    const birthDate = typeof req.body?.birthDate === 'string' ? req.body.birthDate.trim() : '';
    const relation = typeof req.body?.relation === 'string' && req.body.relation.trim()
      ? req.body.relation.trim()
      : 'Close Friend';
    const giftNote = typeof req.body?.giftNote === 'string' ? req.body.giftNote.trim() : '';

    if (personName.length < 2) {
      return res.status(400).json({ error: 'Enter the friend’s name (at least 2 characters).' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      return res.status(400).json({ error: 'Choose a valid birthday date.' });
    }

    const [created] = await db
      .insert(birthdays)
      .values({
        userId: me.id,
        personName,
        birthDate,
        relation,
        giftNote,
      })
      .returning();

    res.status(201).json({
      birthday: {
        id: String(created.id),
        userId: created.userId,
        personName: created.personName,
        birthDate: created.birthDate,
        relation: created.relation,
        giftNote: created.giftNote,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Create birthday error:', error);
    res.status(500).json({ error: 'Could not save birthday' });
  }
});

app.delete('/api/birthdays/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const bdayId = Number(req.params.id);
    await db.delete(birthdays).where(and(eq(birthdays.id, bdayId), eq(birthdays.userId, me.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete birthday error:', error);
    res.status(500).json({ error: 'Could not remove birthday' });
  }
});

// ============================================================================
// DAILY MOOD CHECK-IN (What's your vibe today? Bored, Hungry, Social, etc.)
// ============================================================================

const VIBE_SUGGESTIONS: Record<
  string,
  Array<{
    id: string;
    title: string;
    category: string;
    location: string;
    timeSlot: string;
    description: string;
    estimatedBudget: number;
    imageUrl: string;
  }>
> = {
  Bored: [
    {
      id: 'sugg-bored-1',
      title: 'Catan & Card Games at a Nearby Cafe',
      category: 'Gaming',
      location: 'Neighborhood Board-Game Lounge',
      timeSlot: 'Right Now',
      description: 'Break the scroll loop with fast card games, Catan, and light table banter.',
      estimatedBudget: 150,
      imageUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
    },
    {
      id: 'sugg-bored-2',
      title: 'Table Tennis & Pool Mini-Bracket',
      category: 'Sports',
      location: 'Local Indoor Rec Hall',
      timeSlot: 'This Evening',
      description: 'Quick table tennis doubles or a spontaneous 8-ball pool challenge.',
      estimatedBudget: 120,
      imageUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
    },
    {
      id: 'sugg-bored-3',
      title: 'Neighborhood Walk & Iced Coffee Detour',
      category: 'Cafes',
      location: 'Closest Corner Espresso Bar',
      timeSlot: 'Next 30 mins',
      description: 'Step out for 25 minutes of fresh air, iced drinks, and an easy catch-up.',
      estimatedBudget: 180,
      imageUrl: '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
    },
  ],
  Hungry: [
    {
      id: 'sugg-hungry-1',
      title: 'Late-Night Chai, Noodles & Shareable Plates',
      category: 'Food',
      location: 'Open-Late Street Food Strip',
      timeSlot: 'Late Night',
      description: 'Split sizzling plates, toasties, and piping hot tea or coffee with a crew.',
      estimatedBudget: 220,
      imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
    },
    {
      id: 'sugg-hungry-2',
      title: 'Cold Coffee & Bakery Wrap Run',
      category: 'Food',
      location: 'Nearby Cafe & Bakery',
      timeSlot: 'Right Now',
      description: 'Quick caffeine recharge and warm wraps with whoever is free nearby.',
      estimatedBudget: 180,
      imageUrl: '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
    },
    {
      id: 'sugg-hungry-3',
      title: 'Big Table Group Dinner Hop',
      category: 'Food',
      location: 'Local Market Square',
      timeSlot: '8:00 PM Tonight',
      description: 'Pull chairs together and order family-style so nobody eats solo tonight.',
      estimatedBudget: 350,
      imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
    },
  ],
  Adventurous: [
    {
      id: 'sugg-adv-1',
      title: 'Spontaneous Midnight Dessert & Drive',
      category: 'Outdoors & Travel',
      location: '24/7 Diner / Ice-Cream Spot',
      timeSlot: 'Tonight 11:00 PM',
      description: 'Hop in a cab or carpool for late-night waffles, gelato, and music.',
      estimatedBudget: 300,
      imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
    },
    {
      id: 'sugg-adv-2',
      title: 'Morning Park Loop & Breakfast Stop',
      category: 'Outdoors & Travel',
      location: 'Nearest City Park / Trailhead',
      timeSlot: '6:30 AM Tomorrow',
      description: 'Brisk morning walk or cycle followed by hot chai and fresh breakfast.',
      estimatedBudget: 120,
      imageUrl: '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
    },
    {
      id: 'sugg-adv-3',
      title: '2-Stop Street Food & Gelato Crawl',
      category: 'Food',
      location: 'Bustling Local Market',
      timeSlot: 'Evening',
      description: 'Explore a lively food street and rate hidden gems with an open crew.',
      estimatedBudget: 250,
      imageUrl: '/src/assets/images/delhi_street_explore_1795778716382.jpg',
    },
  ],
  Social: [
    {
      id: 'sugg-social-1',
      title: 'Acoustic Playlist & Park Chill Session',
      category: 'Music & Arts',
      location: 'Local Green Park / Plaza',
      timeSlot: 'Tonight 9:00 PM',
      description: 'Bring snacks, queue a shared playlist, or drop in on the lawn.',
      estimatedBudget: 0,
      imageUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
    },
    {
      id: 'sugg-social-2',
      title: 'Lounge Mafia & Hot Takes Circle',
      category: 'Gaming',
      location: 'Cozy Hangout Lounge',
      timeSlot: 'Tonight',
      description: 'Play fast rounds of Mafia or debate fun hypotheticals with a group.',
      estimatedBudget: 100,
      imageUrl: '/src/assets/images/games_night_arcade_1795780159674.jpg',
    },
    {
      id: 'sugg-social-3',
      title: 'Open Chai & Stories Table',
      category: 'Cafes',
      location: 'Outdoor Patio Cafe',
      timeSlot: 'Evening',
      description: 'Pull up a chair — open to close friends and new local faces.',
      estimatedBudget: 120,
      imageUrl: '/src/assets/images/connect_campus_courtyard_1795780160149.jpg',
    },
  ],
  Lazy: [
    {
      id: 'sugg-lazy-1',
      title: 'Stargazing & Lo-Fi Beats Outdoors',
      category: 'Music & Arts',
      location: 'Neighborhood Park / Terrace',
      timeSlot: 'Tonight 10:00 PM',
      description: 'Zero-effort chill: sit back, share headphones or acoustic tunes, and unwind.',
      estimatedBudget: 0,
      imageUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
    },
    {
      id: 'sugg-lazy-2',
      title: 'Comfort Movie & Popcorn Night',
      category: 'Movies',
      location: 'Living Room / Lounge Screen',
      timeSlot: 'Night',
      description: 'Vote on a comfort rewatch with zero small-talk pressure.',
      estimatedBudget: 100,
      imageUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
    },
    {
      id: 'sugg-lazy-3',
      title: 'Iced Peach Tea & Slow Sunset Bench',
      category: 'Cafes',
      location: 'Quiet Patio Bakery',
      timeSlot: '5:30 PM',
      description: 'Quiet drinks, evening breeze, and catching up at low volume.',
      estimatedBudget: 180,
      imageUrl: '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
    },
  ],
  Competitive: [
    {
      id: 'sugg-comp-1',
      title: 'Floodlight 5-a-Side Turf Winner-Stays-On',
      category: 'Sports',
      location: 'Nearest Floodlit Turf',
      timeSlot: '7:00 PM Tonight',
      description: 'Fast 7-minute rotations — losing side treats the table to cold drinks.',
      estimatedBudget: 200,
      imageUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
    },
    {
      id: 'sugg-comp-2',
      title: 'Indoor Badminton Doubles Ladder',
      category: 'Sports',
      location: 'Local Badminton Courts',
      timeSlot: 'This Evening',
      description: '21-point rally sets — bring your racquet or split court fees.',
      estimatedBudget: 180,
      imageUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
    },
    {
      id: 'sugg-comp-3',
      title: 'High-Stakes Catan & Chess Blitz',
      category: 'Gaming',
      location: 'Board-Game Cafe Table',
      timeSlot: 'Tonight 9:30 PM',
      description: '5-minute chess clocks, bold Catan trades, and pure bragging rights.',
      estimatedBudget: 150,
      imageUrl: '/src/assets/images/games_night_arcade_1795780159674.jpg',
    },
  ],
  'Want to meet people': [
    {
      id: 'sugg-meet-1',
      title: 'Open Coffee & New Faces Table',
      category: 'Cafes',
      location: 'Lively Neighborhood Cafe',
      timeSlot: '5:00 PM Today',
      description: 'Zero cliques — pull up with an iced coffee and meet new people nearby.',
      estimatedBudget: 180,
      imageUrl: '/src/assets/images/connect_campus_courtyard_1795780160149.jpg',
    },
    {
      id: 'sugg-meet-2',
      title: 'Co-Work Pomodoro Sprint + Post-Work Chai',
      category: 'Cafes',
      location: 'Wi-Fi Study / Work Cafe',
      timeSlot: 'Afternoon / Evening',
      description: 'Focus alongside new faces for 90 mins, then grab chai or snacks together.',
      estimatedBudget: 150,
      imageUrl: '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
    },
    {
      id: 'sugg-meet-3',
      title: 'Beginner-Friendly Pickup Frisbee',
      category: 'Sports',
      location: 'Open Neighborhood Park Lawn',
      timeSlot: '6:00 PM Today',
      description: 'No experience needed — easiest way to meet a friendly outdoor squad.',
      estimatedBudget: 0,
      imageUrl: '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
    },
  ],
};

app.get('/api/daily-mood', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const todayStr = new Date().toISOString().slice(0, 10);
    const requestedMood = typeof req.query.mood === 'string' && req.query.mood.trim()
      ? normalizeDailyMood(req.query.mood)
      : null;

    const allTodayCheckins = await db
      .select()
      .from(dailyMoodCheckins)
      .where(eq(dailyMoodCheckins.date, todayStr))
      .orderBy(desc(dailyMoodCheckins.createdAt));

    const myCheckinRecord = allTodayCheckins.find((c) => c.userId === me.id);
    const blocked = await getBlockedUserIds(me.id);

    const connRows = await db
      .select()
      .from(socialConnections)
      .where(or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id)));
    const friendIdSet = new Set<number>();
    const connStatusByUser = new Map<number, 'none' | 'pending_sent' | 'pending_received' | 'connected'>();
    for (const c of connRows) {
      const otherId = c.requesterId === me.id ? c.targetUserId : c.requesterId;
      if (c.status === 'connected') {
        friendIdSet.add(otherId);
        connStatusByUser.set(otherId, 'connected');
      } else if (c.requesterId === me.id) {
        connStatusByUser.set(otherId, 'pending_sent');
      } else {
        connStatusByUser.set(otherId, 'pending_received');
      }
    }

    const peerUserIds = allTodayCheckins.map((c) => c.userId);
    const peerUsers = peerUserIds.length > 0
      ? await db.select().from(users).where(inArray(users.id, peerUserIds))
      : [];
    const peerMap = new Map(peerUsers.map((u) => [u.id, u]));

    const allInterests = await db.select().from(userInterests);
    const intMap = new Map<number, string[]>();
    for (const row of allInterests) {
      const list = intMap.get(row.userId) ?? [];
      list.push(row.interest);
      intMap.set(row.userId, list);
    }
    const myInterestSet = new Set((intMap.get(me.id) ?? []).map((i) => i.toLowerCase()));

    const peerSocialProfiles = peerUserIds.length > 0
      ? await db.select().from(userSocialProfiles).where(inArray(userSocialProfiles.userId, peerUserIds))
      : [];
    const peerSocialMap = new Map(peerSocialProfiles.map((sp) => [sp.userId, sp]));

    const allPeersToday = allTodayCheckins
      .filter((c) => c.userId !== me.id && !blocked.has(c.userId))
      .filter((c) => {
        const u = peerMap.get(c.userId);
        if (!u) return false;
        const sp = peerSocialMap.get(c.userId);
        if (sp && sp.allowMoodSharing === false) return false;
        return isPeerVisibleToViewer({
          peerPrivacy: u.privacyVisibility,
          sameUniversity: u.universityId === me.universityId,
          isConnected: friendIdSet.has(u.id),
        });
      })
      .map((c) => {
        const u = peerMap.get(c.userId)!;
        const sp = peerSocialMap.get(c.userId);
        const allowPref = sp ? sp.allowPreferenceMatching : true;
        const shared = allowPref ? (intMap.get(u.id) ?? []).filter((i) => myInterestSet.has(i.toLowerCase())) : [];
        return {
          userId: c.userId,
          name: u.name || 'Student',
          username: u.username || 'student',
          avatarUrl: u.avatarUrl || null,
          batch: u.batch || "UG '27",
          mood: normalizeDailyMood(c.mood),
          note: c.note || '',
          sharedInterests: shared,
          connectionStatus: connStatusByUser.get(u.id) ?? 'none',
          createdAt: c.createdAt.toISOString(),
        };
      });

    const activeMood = requestedMood || (myCheckinRecord ? normalizeDailyMood(myCheckinRecord.mood) : 'Social');
    const peersWithVibe = allPeersToday.filter((p) => p.mood === activeMood);

    const suggestions = (VIBE_SUGGESTIONS[activeMood] || VIBE_SUGGESTIONS['Social']).map((s) => ({
      ...s,
      mood: activeMood,
    }));

    // Also include live matching plans & open partner requests for the active mood
    const openPlans = await db
      .select()
      .from(activities)
      .where(inArray(activities.status, ['ongoing', 'upcoming']))
      .orderBy(desc(activities.createdAt));
    const allParts = openPlans.length
      ? await db
          .select()
          .from(activityParticipants)
          .where(inArray(activityParticipants.activityId, openPlans.map((a) => a.id)))
      : [];
    const partsByAct = new Map<number, number[]>();
    for (const p of allParts) {
      const l = partsByAct.get(p.activityId) ?? [];
      l.push(p.userId);
      partsByAct.set(p.activityId, l);
    }

    const actCreatorIds = Array.from(new Set(openPlans.map((a) => a.organiserId)));
    const actCreators = actCreatorIds.length
      ? await db.select().from(users).where(inArray(users.id, actCreatorIds))
      : [];
    const actCreatorMap = new Map(actCreators.map((u) => [u.id, u]));

    const matchingPlans = openPlans
      .filter((a) => {
        if (blocked.has(a.organiserId)) return false;
        const pList = partsByAct.get(a.id) ?? [];
        if (a.organiserId === me.id || pList.includes(me.id)) return true;
        if (a.visibility === 'friends_only') return friendIdSet.has(a.organiserId);
        return true;
      })
      .slice(0, 12)
      .map((act) => {
        const org = actCreatorMap.get(act.organiserId);
        const pList = partsByAct.get(act.id) ?? [];
        return {
          id: act.id,
          title: act.title,
          description: act.description,
          category: act.category,
          moodTags: act.moodTags,
          date: act.date,
          time: act.time,
          timeSlot: act.timeSlot,
          location: act.location,
          universityId: act.universityId,
          universityName: null,
          budgetPerPerson: act.budgetPerPerson,
          maxParticipants: act.maxParticipants,
          participantCount: pList.length,
          visibility: act.visibility,
          joinPolicy: act.joinPolicy,
          openToNewPeople: act.openToNewPeople,
          isOffCampus: Boolean(act.isOffCampus),
          status: act.status,
          activityType: (act.activityType as any) || 'hangout',
          imageUrl: act.imageUrl || CATEGORY_DEFAULT_IMAGES[act.category] || null,
          organiserId: act.organiserId,
          organiserName: org?.name || 'Student',
          organiserUsername: org?.username || 'student',
          organiserAvatar: org?.avatarUrl || null,
          groupId: act.groupId,
          isParticipant: pList.includes(me.id),
          hasPendingRequest: false,
          hasPendingInvite: false,
        };
      });

    const openPartnerRows = await db
      .select()
      .from(partnerRequests)
      .where(eq(partnerRequests.status, 'open'))
      .orderBy(desc(partnerRequests.createdAt))
      .limit(10);
    const prCreators = openPartnerRows.length
      ? await db
          .select()
          .from(users)
          .where(inArray(users.id, Array.from(new Set(openPartnerRows.map((r) => r.creatorId)))))
      : [];
    const prCreatorMap = new Map(prCreators.map((u) => [u.id, u]));

    const matchingPartnerRequests = openPartnerRows
      .filter((r) => !blocked.has(r.creatorId))
      .map((r) => {
        const u = prCreatorMap.get(r.creatorId);
        const joined = (r.joinedUserIds as number[]) || [];
        return {
          id: r.id,
          creatorId: r.creatorId,
          creatorName: u?.name || 'Student',
          creatorUsername: u?.username || 'student',
          creatorAvatarUrl: u?.avatarUrl || null,
          creatorBatch: u?.batch || "UG '27",
          activityCategory: r.activityCategory,
          title: r.title,
          description: r.description,
          location: r.location,
          timeSlot: r.timeSlot,
          date: r.date,
          spotsTotal: r.spotsTotal,
          spotsTaken: joined.length,
          hasJoined: joined.includes(me.id),
          isCreator: r.creatorId === me.id,
          joinedUsers: [],
          status: r.status,
          createdAt: r.createdAt.toISOString(),
        };
      });

    res.json({
      myCheckin: myCheckinRecord
        ? {
            id: myCheckinRecord.id,
            userId: myCheckinRecord.userId,
            mood: normalizeDailyMood(myCheckinRecord.mood),
            note: myCheckinRecord.note,
            date: myCheckinRecord.date,
            createdAt: myCheckinRecord.createdAt.toISOString(),
          }
        : null,
      todayDate: todayStr,
      selectedMood: activeMood,
      peersWithVibe,
      allPeersToday,
      suggestions,
      matchingPlans,
      matchingPartnerRequests,
    });
  } catch (error) {
    console.error('Get daily mood error:', error);
    res.status(500).json({ error: 'Could not load mood check-in' });
  }
});

app.post('/api/daily-mood', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const rawMood = String(req.body?.mood || '').trim();
    const note = String(req.body?.note || '').trim().slice(0, 160);
    const validMoods = [
      'Bored',
      'Hungry',
      'Adventurous',
      'Social',
      'Lazy',
      'Competitive',
      'Want to meet people',
      'Productive',
      'Chill',
    ];
    if (!validMoods.includes(rawMood)) {
      return res.status(400).json({ error: 'Invalid vibe selected' });
    }
    const mood = normalizeDailyMood(rawMood);
    const todayStr = new Date().toISOString().slice(0, 10);

    const [existing] = await db
      .select()
      .from(dailyMoodCheckins)
      .where(and(eq(dailyMoodCheckins.userId, me.id), eq(dailyMoodCheckins.date, todayStr)))
      .limit(1);

    let record;
    if (existing) {
      const [updated] = await db
        .update(dailyMoodCheckins)
        .set({ mood, note })
        .where(eq(dailyMoodCheckins.id, existing.id))
        .returning();
      record = updated;
    } else {
      const [created] = await db
        .insert(dailyMoodCheckins)
        .values({
          userId: me.id,
          mood,
          note,
          date: todayStr,
        })
        .returning();
      record = created;
    }

    broadcastRealtimeEvent({
      type: 'mood:update',
      userId: me.id,
      userName: me.name,
      mood,
      date: todayStr,
    });

    res.json({
      ok: true,
      checkin: {
        id: record.id,
        userId: record.userId,
        mood: normalizeDailyMood(record.mood),
        note: record.note,
        date: record.date,
        createdAt: record.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Post daily mood error:', error);
    res.status(500).json({ error: 'Could not update daily mood' });
  }
});

// ============================================================================
// FIND A PARTNER (Gym, Football, Studying, Eating, etc.)
// ============================================================================

app.get('/api/partner-requests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';

    let requests = await db
      .select()
      .from(partnerRequests)
      .where(eq(partnerRequests.status, 'open'))
      .orderBy(desc(partnerRequests.createdAt));

    if (category !== 'all') {
      requests = requests.filter((r) => r.activityCategory === category);
    }

    const allUserIds = new Set<number>();
    for (const r of requests) {
      allUserIds.add(r.creatorId);
      const joined = (r.joinedUserIds as number[]) || [];
      joined.forEach((uid) => allUserIds.add(uid));
    }

    let userDetails: typeof users.$inferSelect[] = [];
    if (allUserIds.size > 0) {
      userDetails = await db.select().from(users).where(inArray(users.id, Array.from(allUserIds)));
    }
    const userMap = new Map(userDetails.map((u) => [u.id, u]));

    const formatted = requests.map((r) => {
      const creator = userMap.get(r.creatorId);
      const joinedIds = (r.joinedUserIds as number[]) || [];
      const joinedUsers = joinedIds.map((uid) => {
        const u = userMap.get(uid);
        return {
          userId: uid,
          name: u?.name || 'Student',
          avatarUrl: u?.avatarUrl || null,
          batch: u?.batch || "UG '27",
        };
      });

      return {
        id: r.id,
        creatorId: r.creatorId,
        creatorName: creator?.name || 'Student',
        creatorUsername: creator?.username || 'student',
        creatorAvatarUrl: creator?.avatarUrl || null,
        creatorBatch: creator?.batch || "UG '27",
        activityCategory: r.activityCategory,
        title: r.title,
        description: r.description,
        location: r.location,
        timeSlot: r.timeSlot,
        date: r.date,
        spotsTotal: r.spotsTotal,
        spotsTaken: joinedIds.length,
        hasJoined: joinedIds.includes(me.id),
        isCreator: r.creatorId === me.id,
        joinedUsers,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      };
    });

    res.json({ requests: formatted });
  } catch (error) {
    console.error('Get partner requests error:', error);
    res.status(500).json({ error: 'Could not load partner requests' });
  }
});

app.post('/api/partner-requests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const activityCategory = typeof req.body?.activityCategory === 'string' ? req.body.activityCategory.trim() : 'gym';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const location = typeof req.body?.location === 'string' && req.body.location.trim()
      ? req.body.location.trim()
      : `📍 ${me.locationLocality || 'Selected Spot'}`;
    const timeSlot = typeof req.body?.timeSlot === 'string' && req.body.timeSlot.trim()
      ? req.body.timeSlot.trim()
      : 'Today';
    const spotsTotal = Math.max(1, Math.min(10, Number(req.body?.spotsTotal) || 1));
    const todayStr = new Date().toISOString().slice(0, 10);

    if (title.length < 3) {
      return res.status(400).json({ error: 'Please enter a title for your partner request.' });
    }

    const [created] = await db
      .insert(partnerRequests)
      .values({
        creatorId: me.id,
        activityCategory,
        title,
        description,
        location,
        timeSlot,
        date: todayStr,
        spotsTotal,
        joinedUserIds: [],
        status: 'open',
      })
      .returning();

    broadcastRealtimeEvent({
      type: 'partner:new',
      requestId: created.id,
      activityCategory: created.activityCategory,
      title: created.title,
    });

    res.status(201).json({
      request: {
        id: created.id,
        creatorId: created.creatorId,
        creatorName: me.name,
        creatorUsername: me.username,
        creatorAvatarUrl: me.avatarUrl,
        creatorBatch: me.batch,
        activityCategory: created.activityCategory,
        title: created.title,
        description: created.description,
        location: created.location,
        timeSlot: created.timeSlot,
        date: created.date,
        spotsTotal: created.spotsTotal,
        spotsTaken: 0,
        hasJoined: false,
        isCreator: true,
        joinedUsers: [],
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Create partner request error:', error);
    res.status(500).json({ error: 'Could not create partner request' });
  }
});

app.post('/api/partner-requests/:id/join', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const id = Number(req.params.id);

    const [reqItem] = await db.select().from(partnerRequests).where(eq(partnerRequests.id, id)).limit(1);
    if (!reqItem) {
      return res.status(404).json({ error: 'Partner request not found' });
    }
    if (reqItem.creatorId === me.id) {
      return res.status(400).json({ error: 'You are the creator of this request' });
    }

    let joined = (reqItem.joinedUserIds as number[]) || [];
    if (!joined.includes(me.id)) {
      if (joined.length >= reqItem.spotsTotal) {
        return res.status(400).json({ error: 'This partner request is already full!' });
      }
      joined = [...joined, me.id];
    }

    const newStatus = joined.length >= reqItem.spotsTotal ? 'matched' : 'open';

    await db
      .update(partnerRequests)
      .set({
        joinedUserIds: joined,
        status: newStatus,
      })
      .where(eq(partnerRequests.id, id));

    await db.insert(notifications).values({
      userId: reqItem.creatorId,
      type: 'partner:joined',
      title: 'Partner Match!',
      body: `${me.name} teamed up for "${reqItem.title}".`,
      linkType: 'partner',
      linkId: reqItem.id,
      isRead: false,
    });

    pushRealtimeEvent(reqItem.creatorId, {
      type: 'notification:new',
      notification: {
        id: Date.now(),
        type: 'partner:joined',
        title: 'Partner Match!',
        body: `${me.name} teamed up for "${reqItem.title}".`,
        linkType: 'partner',
        linkId: reqItem.id,
        isRead: false,
        createdAt: new Date().toISOString(),
      },
    });

    await db.insert(directMessages).values({
      senderId: me.id,
      recipientId: reqItem.creatorId,
      content: `Hey! I just teamed up with you for "${reqItem.title}" (${reqItem.activityCategory}) at ${reqItem.location}. Let's coordinate!`,
      isRead: false,
    });

    res.json({ ok: true, spotsTaken: joined.length, status: newStatus, creatorId: reqItem.creatorId });
  } catch (error) {
    console.error('Join partner request error:', error);
    res.status(500).json({ error: 'Could not join partner request' });
  }
});

app.post('/api/partner-requests/:id/leave', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const id = Number(req.params.id);

    const [reqItem] = await db.select().from(partnerRequests).where(eq(partnerRequests.id, id)).limit(1);
    if (!reqItem) {
      return res.status(404).json({ error: 'Partner request not found' });
    }

    let joined = (reqItem.joinedUserIds as number[]) || [];
    joined = joined.filter((uid) => uid !== me.id);

    await db
      .update(partnerRequests)
      .set({
        joinedUserIds: joined,
        status: 'open',
      })
      .where(eq(partnerRequests.id, id));

    res.json({ ok: true, spotsTaken: joined.length });
  } catch (error) {
    console.error('Leave partner request error:', error);
    res.status(500).json({ error: 'Could not leave partner request' });
  }
});

// ============================================================================
// CAMPUS PULSE HOME, DAILY QUESTION, INTERACTIVE POLLS & GROUP CHALLENGES
// ============================================================================

async function loadDailyQuestionState(meId: number, todayStr: string) {
  const dailyQ = getDailyCampusQuestionForDate(todayStr);
  const rows = await db
    .select()
    .from(campusQuestionAnswers)
    .where(and(eq(campusQuestionAnswers.date, todayStr), eq(campusQuestionAnswers.questionKey, dailyQ.key)))
    .orderBy(desc(campusQuestionAnswers.createdAt));

  const authorIds = Array.from(new Set(rows.map((r) => r.userId)));
  const authorRows = authorIds.length
    ? await db.select().from(users).where(inArray(users.id, authorIds))
    : [];
  const authorMap = new Map(authorRows.map((u) => [u.id, u]));

  const answers = rows.map((r) => {
    const u = authorMap.get(r.userId);
    const likedIds = (r.likedUserIds as number[]) || [];
    return {
      id: r.id,
      userId: r.isAnonymous ? null : r.userId,
      authorName: r.isAnonymous ? 'Anonymous student' : u?.name || 'Student',
      authorAvatarUrl: r.isAnonymous ? null : u?.avatarUrl || null,
      authorBatch: r.isAnonymous ? null : u?.batch || null,
      isAnonymous: r.isAnonymous,
      answerText: r.answerText,
      likesCount: likedIds.length,
      hasLiked: likedIds.includes(meId),
      isMine: r.userId === meId,
      createdAt: r.createdAt.toISOString(),
    };
  });

  return {
    questionKey: dailyQ.key,
    questionText: dailyQ.question,
    date: todayStr,
    answers,
    myAnswer: answers.find((a) => a.isMine) ?? null,
  };
}

async function loadCampusPollsState(meId: number) {
  const pollRows = await db.select().from(campusPolls).orderBy(desc(campusPolls.createdAt)).limit(10);
  const voteRows = pollRows.length
    ? await db
        .select()
        .from(campusPollVotes)
        .where(inArray(campusPollVotes.pollId, pollRows.map((p) => p.id)))
    : [];
  const creatorIds = Array.from(new Set(pollRows.map((p) => p.creatorId)));
  const creatorRows = creatorIds.length
    ? await db.select().from(users).where(inArray(users.id, creatorIds))
    : [];
  const creatorMap = new Map(creatorRows.map((u) => [u.id, u]));

  return pollRows.map((p) => {
    const pVotes = voteRows.filter((v) => v.pollId === p.id);
    const myVote = pVotes.find((v) => v.userId === meId);
    const options = (p.optionsJson || []).map((opt) => ({
      id: opt.id,
      label: opt.label,
      voteCount: pVotes.filter((v) => v.optionId === opt.id).length,
    }));
    return {
      id: p.id,
      creatorName: creatorMap.get(p.creatorId)?.name || 'Campus Student',
      question: p.question,
      category: p.category,
      options,
      totalVotes: pVotes.length,
      myOptionId: myVote?.optionId ?? null,
      createdAt: p.createdAt.toISOString(),
    };
  });
}

async function loadChallengesState(meId: number) {
  const rows = await db
    .select()
    .from(campusChallengeCompletions)
    .orderBy(desc(campusChallengeCompletions.createdAt))
    .limit(80);
  const uIds = Array.from(new Set(rows.map((r) => r.userId)));
  const uRows = uIds.length ? await db.select().from(users).where(inArray(users.id, uIds)) : [];
  const uMap = new Map(uRows.map((u) => [u.id, u]));

  const combinedDefs = [
    ...SOCIAL_CHALLENGES.map((sc) => ({
      key: sc.key,
      title: sc.title,
      description: sc.description,
      spot: sc.spot,
      category: sc.category,
      cadence: sc.cadence,
      rewardCredits: sc.rewardCredits,
    })),
    ...CAMPUS_CHALLENGES.map((cc) => ({
      ...cc,
      cadence: 'weekly' as const,
      rewardCredits: 2,
    })),
  ];

  return combinedDefs.map((ch) => {
    const matching = rows.filter((r) => r.challengeKey === ch.key);
    return {
      ...ch,
      completionsCount: matching.length,
      completedByMe: matching.some((r) => r.userId === meId),
      recentCompletions: matching.slice(0, 4).map((r) => {
        const u = uMap.get(r.userId);
        return {
          id: r.id,
          userId: r.userId,
          userName: u?.name || 'Student',
          userAvatarUrl: u?.avatarUrl || null,
          note: r.note,
          withNames: r.withNames,
          createdAt: r.createdAt.toISOString(),
        };
      }),
    };
  });
}

app.get('/api/pulse/home', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const me = req.dbUser!;
    const todayStr = new Date().toISOString().slice(0, 10);
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const blocked = await getBlockedUserIds(me.id);

    const connRows = await db
      .select()
      .from(socialConnections)
      .where(
        and(
          eq(socialConnections.status, 'connected'),
          or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id))
        )
      );
    const friendIds = connRows.map((c) => (c.requesterId === me.id ? c.targetUserId : c.requesterId));
    const friendIdSet = new Set(friendIds);

    const allActs = await db.select().from(activities).orderBy(desc(activities.createdAt));
    const allUsers = await db.select().from(users);
    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const allParts = await db.select().from(activityParticipants);
    const partsByAct = new Map<number, number[]>();
    for (const p of allParts) {
      const list = partsByAct.get(p.activityId) ?? [];
      list.push(p.userId);
      partsByAct.set(p.activityId, list);
    }

    const myGroupRows = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active')));
    const myGroupIds = new Set(myGroupRows.map((g) => g.groupId));

    const visibleActs = allActs
      .filter((act) => {
        if (blocked.has(act.organiserId)) return false;
        const pList = partsByAct.get(act.id) ?? [];
        if (act.organiserId === me.id || pList.includes(me.id)) return true;
        if (act.groupId && myGroupIds.has(act.groupId)) return true;
        if (act.visibility === 'friends_only') return friendIdSet.has(act.organiserId);
        return true;
      })
      .map((act) => {
        const org = userMap.get(act.organiserId);
        const pList = partsByAct.get(act.id) ?? [];
        return {
          id: act.id,
          title: act.title,
          description: act.description,
          category: act.category,
          moodTags: act.moodTags,
          date: act.date,
          time: act.time,
          timeSlot: act.timeSlot,
          location: act.location,
          universityId: act.universityId,
          universityName: null,
          budgetPerPerson: act.budgetPerPerson,
          maxParticipants: act.maxParticipants,
          participantCount: pList.length,
          visibility: act.visibility,
          joinPolicy: act.joinPolicy,
          openToNewPeople: act.openToNewPeople,
          isOffCampus: Boolean(act.isOffCampus),
          status: act.status,
          activityType: (act.activityType as any) || 'hangout',
          imageUrl: act.imageUrl || CATEGORY_DEFAULT_IMAGES[act.category] || null,
          participantsPreview: pList.slice(0, 5).map((uid) => {
            const pu = userMap.get(uid);
            return { userId: uid, name: pu?.name || 'Student', avatarUrl: pu?.avatarUrl || null };
          }),
          organiserId: act.organiserId,
          organiserName: org?.name || 'Student',
          organiserUsername: org?.username || 'student',
          organiserAvatar: org?.avatarUrl || null,
          groupId: act.groupId,
          isParticipant: pList.includes(me.id),
          hasPendingRequest: false,
          hasPendingInvite: false,
        };
      });

    const happeningNow = visibleActs.filter((a) => a.status === 'ongoing');
    const comingUpSoon = visibleActs
      .filter((a) => isActivityUpcoming(a, todayStr))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .slice(0, 6);

    // Friends' live vibes & active plans (strictly privacy-aware)
    const todayMoodRows = await db
      .select()
      .from(dailyMoodCheckins)
      .where(eq(dailyMoodCheckins.date, todayStr));
    const moodByUser = new Map(todayMoodRows.map((m) => [m.userId, m]));

    const peerPoolIds = Array.from(
      new Set([
        ...friendIds,
        ...todayMoodRows.map((m) => m.userId).filter((uid) => uid !== me.id),
      ])
    ).filter((uid) => !blocked.has(uid));

    const friendsActivity = peerPoolIds
      .filter((uid) => {
        const u = userMap.get(uid);
        if (!u) return false;
        return isPeerVisibleToViewer({
          peerPrivacy: u.privacyVisibility,
          sameUniversity: u.universityId === me.universityId,
          isConnected: friendIdSet.has(uid),
        });
      })
      .map((uid) => {
        const u = userMap.get(uid)!;
        const moodRow = moodByUser.get(uid);
        const activePlan = visibleActs.find(
          (a) =>
            (a.status === 'ongoing' || isActivityUpcoming(a, todayStr)) &&
            (a.organiserId === uid || (partsByAct.get(a.id) ?? []).includes(uid))
        );
        return {
          userId: uid,
          name: u.name,
          username: u.username,
          avatarUrl: u.avatarUrl,
          batch: u.batch,
          mood: moodRow ? normalizeDailyMood(moodRow.mood) : null,
          moodNote: moodRow?.note || '',
          activePlanId: activePlan?.id ?? null,
          activePlanTitle: activePlan?.title ?? null,
          activePlanTime: activePlan ? `${activePlan.date === todayStr ? 'Today' : activePlan.date} · ${activePlan.time}` : null,
          activePlanStatus: activePlan?.status ?? null,
        };
      })
      .filter((item) => item.mood !== null || item.activePlanId !== null)
      .slice(0, 10);

    const dailyQuestion = await loadDailyQuestionState(me.id, todayStr);
    const campusPollsList = await loadCampusPollsState(me.id);

    const voteRows = await db.select().from(hotTakeVotes);
    const firstTake = HOT_TAKE_PROMPTS[0];
    const takeRows = voteRows.filter((v) => v.promptKey === firstTake.key);
    const myTake = takeRows.find((v) => v.userId === me.id);
    const featuredHotTake = {
      ...firstTake,
      counts: {
        agree: takeRows.filter((r) => r.stance === 'agree').length,
        disagree: takeRows.filter((r) => r.stance === 'disagree').length,
        spicy: takeRows.filter((r) => r.stance === 'spicy').length,
      },
      myStance: (myTake?.stance as 'agree' | 'disagree' | 'spicy') ?? null,
    };

    const openPartnerRows = await db
      .select()
      .from(partnerRequests)
      .where(eq(partnerRequests.status, 'open'))
      .orderBy(desc(partnerRequests.createdAt))
      .limit(4);
    const openPartnerRequests = openPartnerRows
      .filter((r) => !blocked.has(r.creatorId))
      .map((r) => {
        const u = userMap.get(r.creatorId);
        const joined = (r.joinedUserIds as number[]) || [];
        return {
          id: r.id,
          creatorId: r.creatorId,
          creatorName: u?.name || 'Student',
          creatorUsername: u?.username || 'student',
          creatorAvatarUrl: u?.avatarUrl || null,
          creatorBatch: u?.batch || "UG '27",
          activityCategory: r.activityCategory,
          title: r.title,
          description: r.description,
          location: r.location,
          timeSlot: r.timeSlot,
          date: r.date,
          spotsTotal: r.spotsTotal,
          spotsTaken: joined.length,
          hasJoined: joined.includes(me.id),
          isCreator: r.creatorId === me.id,
          joinedUsers: [],
          status: r.status,
          createdAt: r.createdAt.toISOString(),
        };
      });

    // Weekly highlights strictly computed from real PostgreSQL rows
    const recentActs = allActs.filter((a) => a.createdAt >= weekAgo && a.status !== 'cancelled');
    const spotCountsMap = new Map<string, number>();
    const recentParticipantSet = new Set<number>();
    for (const a of recentActs) {
      spotCountsMap.set(a.location, (spotCountsMap.get(a.location) ?? 0) + 1);
      for (const uid of partsByAct.get(a.id) ?? []) {
        recentParticipantSet.add(uid);
      }
    }
    const allPollVotes = await db.select().from(campusPollVotes);
    const allChallengeRows = await db.select().from(campusChallengeCompletions);
    const recentChallenges = allChallengeRows.filter((c) => c.createdAt >= weekAgo);

    const moodCounts: Record<string, number> = {};
    for (const row of todayMoodRows) {
      const m = normalizeDailyMood(row.mood);
      moodCounts[m] = (moodCounts[m] ?? 0) + 1;
    }

    const weeklyHighlights = computeWeeklySocialHighlights({
      plansCreatedThisWeek: recentActs.length,
      activeParticipantsThisWeek: recentParticipantSet.size,
      spotCounts: Array.from(spotCountsMap.entries()).map(([location, count]) => ({
        location,
        count,
      })),
      hotTakeVotesThisWeek: voteRows.filter((v) => v.createdAt >= weekAgo).length,
      pollVotesThisWeek: allPollVotes.filter((v) => v.createdAt >= weekAgo).length,
      challengesCompletedThisWeek: recentChallenges.length,
      moodCheckinsToday: todayMoodRows.length,
    });

    res.json({
      todayDate: todayStr,
      happeningNow,
      comingUpSoon,
      friendsActivity,
      dailyQuestion,
      featuredHotTake,
      campusPolls: campusPollsList.slice(0, 3),
      openPartnerRequests,
      weeklyHighlights,
      moodCounts,
    });
  } catch (error) {
    console.error('Pulse home error:', error);
    res.status(500).json({ error: 'Could not load campus pulse' });
  }
});

function computeRadarStatus(act: typeof activities.$inferSelect, participantCount: number): string {
  if (act.status === 'completed') return 'completed';
  if (act.status === 'ongoing') return 'happening_now';
  if (participantCount < Math.min(2, act.maxParticipants)) return 'looking_for_people';
  if (participantCount >= 2) return 'confirmed';
  return 'planning';
}

function maskLocationIfPrivate(
  location: string,
  organiser: DbUser | undefined,
  viewerIsParticipant: boolean,
  isOffCampus: boolean
): string {
  if (viewerIsParticipant || !organiser?.hideExactLocation) return location;
  return isOffCampus ? 'Nearby City Hub' : 'Local Neighborhood Hub';
}

// Top-level Live Campus Activity Radar Endpoint (real DB data, privacy-filtered)
app.get('/api/pulse/radar', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const blocked = await getBlockedUserIds(me.id);

    const connRows = await db
      .select()
      .from(socialConnections)
      .where(
        and(
          eq(socialConnections.status, 'connected'),
          or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id))
        )
      );
    const friendIdSet = new Set(connRows.map((c) => (c.requesterId === me.id ? c.targetUserId : c.requesterId)));

    const myGroupRows = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active')));
    const myGroupIds = new Set(myGroupRows.map((g) => g.groupId));

    const activeActs = await db
      .select()
      .from(activities)
      .where(or(eq(activities.status, 'ongoing'), eq(activities.status, 'upcoming')))
      .orderBy(desc(activities.createdAt));

    const allParts = await db.select().from(activityParticipants);
    const partsByAct = new Map<number, number[]>();
    for (const p of allParts) {
      const list = partsByAct.get(p.activityId) ?? [];
      list.push(p.userId);
      partsByAct.set(p.activityId, list);
    }

    const allUsers = await db.select().from(users);
    const userMap = new Map(allUsers.map((u) => [u.id, u]));

    const openReqs = await db
      .select()
      .from(partnerRequests)
      .where(eq(partnerRequests.status, 'open'))
      .orderBy(desc(partnerRequests.createdAt));

    const spotMap = new Map<
      string,
      {
        name: string;
        category: string;
        activeCount: number;
        status: string;
        isOffCampus: boolean;
        activities: Array<{ id: number; title: string; time: string; category: string; status: string }>;
        students: Array<{ id: number; name: string; avatarUrl: string | null }>;
      }
    >();

    for (const act of activeActs) {
      if (blocked.has(act.organiserId)) continue;
      const pList = partsByAct.get(act.id) ?? [act.organiserId];
      const viewerIsPart = pList.includes(me.id) || act.organiserId === me.id;
      if (!viewerIsPart) {
        if (act.groupId && !myGroupIds.has(act.groupId) && act.visibility === 'friends_only') continue;
        if (act.visibility === 'friends_only' && !friendIdSet.has(act.organiserId)) continue;
      }

      const org = userMap.get(act.organiserId);
      const loc = maskLocationIfPrivate(
        act.location || 'Campus Hub',
        org,
        viewerIsPart,
        Boolean(act.isOffCampus)
      );
      const radarStatus = computeRadarStatus(act, pList.length);
      const existing = spotMap.get(loc) || {
        name: loc,
        category: act.category || 'Hangout',
        activeCount: 0,
        status: radarStatus,
        isOffCampus: Boolean(act.isOffCampus),
        activities: [],
        students: [],
      };
      existing.activeCount += pList.length;
      if (radarStatus === 'happening_now') existing.status = 'happening_now';
      existing.activities.push({
        id: act.id,
        title: act.title,
        time: act.time,
        category: act.category,
        status: radarStatus,
      });
      for (const uid of pList) {
        if (blocked.has(uid)) continue;
        const u = userMap.get(uid);
        if (
          u &&
          !existing.students.some((s) => s.id === uid) &&
          isPeerVisibleToViewer({
            peerPrivacy: u.privacyVisibility,
            sameUniversity: u.universityId === me.universityId,
            isConnected: friendIdSet.has(uid),
          })
        ) {
          existing.students.push({ id: u.id, name: u.name, avatarUrl: u.avatarUrl });
        }
      }
      spotMap.set(loc, existing);
    }

    for (const pr of openReqs) {
      if (blocked.has(pr.creatorId)) continue;
      const org = userMap.get(pr.creatorId);
      const joined = (pr.joinedUserIds as number[]) || [];
      const allIds = Array.from(new Set([pr.creatorId, ...joined]));
      const viewerIsPart = allIds.includes(me.id);
      const loc = maskLocationIfPrivate(pr.location || 'Campus Hub', org, viewerIsPart, false);
      const existing = spotMap.get(loc) || {
        name: loc,
        category: pr.activityCategory || 'Looking for People',
        activeCount: 0,
        status: 'looking_for_people',
        isOffCampus: false,
        activities: [],
        students: [],
      };
      existing.activeCount += allIds.length;
      existing.activities.push({
        id: pr.id,
        title: pr.title,
        time: pr.timeSlot,
        category: pr.activityCategory,
        status: 'looking_for_people',
      });
      for (const uid of allIds) {
        const u = userMap.get(uid);
        if (u && !existing.students.some((s) => s.id === uid)) {
          existing.students.push({ id: u.id, name: u.name, avatarUrl: u.avatarUrl });
        }
      }
      spotMap.set(loc, existing);
    }

    // Deterministic non-random grid coordinates derived from spot name
    const hashSpot = (str: string) => {
      let h = 0;
      for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 1000;
      return h;
    };

    const hotspots = Array.from(spotMap.values()).map((spot, idx) => {
      const h = hashSpot(spot.name);
      return {
        id: `spot_${idx + 1}`,
        name: spot.name,
        category: spot.category,
        status: spot.status,
        activeCount: spot.activeCount,
        isOffCampus: spot.isOffCampus,
        vibe: spot.activities[0]?.title
          ? `${spot.status === 'happening_now' ? 'Happening now' : 'Active plan'}: ${spot.activities[0].title}`
          : 'Campus hangout spot',
        currentActivity: spot.activities[0]?.title ?? null,
        coords: {
          x: 18 + ((h + idx * 19) % 64),
          y: 22 + ((Math.floor(h / 7) + idx * 23) % 56),
        },
        activities: spot.activities,
        students: spot.students,
      };
    });

    res.json({ hotspots, updatedAt: new Date().toISOString() });
  } catch (error) {
    console.error('Radar error:', error);
    res.status(500).json({ error: 'Failed to load radar data' });
  }
});

// Ping active squad or friends from Live Campus Radar
app.post('/api/pulse/radar/ping', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const spotName =
      typeof req.body?.spotName === 'string' && req.body.spotName.trim()
        ? req.body.spotName.trim().slice(0, 120)
        : 'Campus Hub';
    const note =
      typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim().slice(0, 160)
        : `Heading to ${spotName} — anyone around?`;

    const myConns = await db
      .select()
      .from(socialConnections)
      .where(
        and(
          eq(socialConnections.status, 'connected'),
          or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id))
        )
      );
    const friendIds = myConns.map((c) => (c.requesterId === me.id ? c.targetUserId : c.requesterId));

    const myMemberships = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active')));
    const groupIds = myMemberships.map((m) => m.groupId);
    const squadMembers = groupIds.length
      ? await db
          .select()
          .from(groupMemberships)
          .where(and(inArray(groupMemberships.groupId, groupIds), eq(groupMemberships.status, 'active')))
      : [];

    const recipients = new Set<number>([
      ...friendIds,
      ...squadMembers.filter((m) => !m.mutedNotifications).map((m) => m.userId),
    ]);
    recipients.delete(me.id);

    const blocked = await getBlockedUserIds(me.id);
    let notifiedCount = 0;
    for (const targetId of recipients) {
      if (blocked.has(targetId)) continue;
      await createNotificationIfEnabled(targetId, 'invites', {
        type: 'radar_ping',
        title: `${me.name.split(' ')[0]} pinged from ${spotName}`,
        body: note,
        linkType: 'activity',
        linkId: null,
      });
      notifiedCount += 1;
    }

    res.json({ ok: true, notifiedCount, spotName });
  } catch (error) {
    console.error('Radar ping error:', error);
    res.status(500).json({ error: 'Could not ping your squad right now.' });
  }
});

app.get('/api/campus-question', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const todayStr = new Date().toISOString().slice(0, 10);
    const state = await loadDailyQuestionState(req.dbUser!.id, todayStr);
    res.json(state);
  } catch (error) {
    console.error('Get campus question error:', error);
    res.status(500).json({ error: 'Could not load daily question' });
  }
});

app.post('/api/campus-question/answer', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const answerText = typeof req.body?.answerText === 'string' ? req.body.answerText.trim() : '';
    const isAnonymous = Boolean(req.body?.isAnonymous);
    if (answerText.length < 3 || answerText.length > 260) {
      return res.status(400).json({ error: 'Answer must be between 3 and 260 characters.' });
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const dailyQ = getDailyCampusQuestionForDate(todayStr);

    const [existing] = await db
      .select()
      .from(campusQuestionAnswers)
      .where(
        and(
          eq(campusQuestionAnswers.date, todayStr),
          eq(campusQuestionAnswers.questionKey, dailyQ.key),
          eq(campusQuestionAnswers.userId, me.id)
        )
      )
      .limit(1);

    if (existing) {
      await db
        .update(campusQuestionAnswers)
        .set({ answerText, isAnonymous })
        .where(eq(campusQuestionAnswers.id, existing.id));
    } else {
      await db.insert(campusQuestionAnswers).values({
        questionKey: dailyQ.key,
        questionText: dailyQ.question,
        date: todayStr,
        userId: me.id,
        answerText,
        isAnonymous,
        likedUserIds: [],
      });
    }

    const updated = await loadDailyQuestionState(me.id, todayStr);
    res.status(201).json(updated);
  } catch (error) {
    console.error('Post campus question answer error:', error);
    res.status(500).json({ error: 'Could not save answer' });
  }
});

app.post('/api/campus-question/answers/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const answerId = Number(req.params.id);
    const [row] = await db
      .select()
      .from(campusQuestionAnswers)
      .where(eq(campusQuestionAnswers.id, answerId))
      .limit(1);
    if (!row) return res.status(404).json({ error: 'Answer not found' });

    const current = (row.likedUserIds as number[]) || [];
    const next = current.includes(me.id)
      ? current.filter((uid) => uid !== me.id)
      : [...current, me.id];

    await db
      .update(campusQuestionAnswers)
      .set({ likedUserIds: next })
      .where(eq(campusQuestionAnswers.id, answerId));

    res.json({ ok: true, likesCount: next.length, hasLiked: next.includes(me.id) });
  } catch (error) {
    console.error('Like question answer error:', error);
    res.status(500).json({ error: 'Could not update like' });
  }
});

app.get('/api/campus-polls', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const pollsList = await loadCampusPollsState(req.dbUser!.id);
    res.json({ polls: pollsList });
  } catch (error) {
    console.error('Get campus polls error:', error);
    res.status(500).json({ error: 'Could not load campus polls' });
  }
});

app.post('/api/campus-polls', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const category = typeof req.body?.category === 'string' && req.body.category.trim()
      ? req.body.category.trim().slice(0, 40)
      : 'Campus Life';
    const rawOptions = Array.isArray(req.body?.options) ? req.body.options : [];
    const cleanOptions = rawOptions
      .filter((o: unknown): o is string => typeof o === 'string' && o.trim().length > 0)
      .map((label: string, idx: number) => ({
        id: `opt-${idx + 1}`,
        label: label.trim().slice(0, 80),
      }))
      .slice(0, 4);

    if (question.length < 5 || question.length > 140) {
      return res.status(400).json({ error: 'Poll question must be 5 to 140 characters.' });
    }
    if (cleanOptions.length < 2) {
      return res.status(400).json({ error: 'Please include at least 2 options.' });
    }

    const [created] = await db
      .insert(campusPolls)
      .values({
        creatorId: me.id,
        question,
        category,
        optionsJson: cleanOptions,
      })
      .returning();

    const pollsList = await loadCampusPollsState(me.id);
    res.status(201).json({ poll: pollsList.find((p) => p.id === created.id), polls: pollsList });
  } catch (error) {
    console.error('Create campus poll error:', error);
    res.status(500).json({ error: 'Could not create campus poll' });
  }
});

app.post('/api/campus-polls/:id/vote', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const pollId = Number(req.params.id);
    const optionId = typeof req.body?.optionId === 'string' ? req.body.optionId.trim() : '';

    const [poll] = await db.select().from(campusPolls).where(eq(campusPolls.id, pollId)).limit(1);
    if (!poll) return res.status(404).json({ error: 'Poll not found' });

    const validOpt = (poll.optionsJson || []).some((o) => o.id === optionId);
    if (!validOpt) return res.status(400).json({ error: 'Invalid poll option' });

    await db
      .insert(campusPollVotes)
      .values({ pollId, userId: me.id, optionId })
      .onConflictDoUpdate({
        target: [campusPollVotes.pollId, campusPollVotes.userId],
        set: { optionId },
      });

    const pollsList = await loadCampusPollsState(me.id);
    res.json({ ok: true, poll: pollsList.find((p) => p.id === pollId), polls: pollsList });
  } catch (error) {
    console.error('Vote campus poll error:', error);
    res.status(500).json({ error: 'Could not record vote' });
  }
});

app.get('/api/challenges', requireAuth, async (req: AuthRequest, res) => {
  try {
    const challenges = await loadChallengesState(req.dbUser!.id);
    res.json({ challenges });
  } catch (error) {
    console.error('Get challenges error:', error);
    res.status(500).json({ error: 'Could not load group challenges' });
  }
});

app.post('/api/challenges/:key/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const key = String(req.params.key || '').trim();
    const socialCh = SOCIAL_CHALLENGES.find((c) => c.key === key);
    const campusCh = CAMPUS_CHALLENGES.find((c) => c.key === key);
    if (!socialCh && !campusCh) {
      return res.status(400).json({ error: 'Unknown challenge' });
    }
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 160) : '';
    const withNames = typeof req.body?.withNames === 'string' ? req.body.withNames.trim().slice(0, 100) : '';

    const priorMine = await db
      .select()
      .from(campusChallengeCompletions)
      .where(and(eq(campusChallengeCompletions.challengeKey, key), eq(campusChallengeCompletions.userId, me.id)))
      .limit(1);

    await db.insert(campusChallengeCompletions).values({
      challengeKey: key,
      userId: me.id,
      note,
      withNames,
    });

    let nextBalance = me.creditsBalance;
    if (priorMine.length === 0) {
      const reward = socialCh?.rewardCredits ?? 2;
      nextBalance = me.creditsBalance + reward;
      await db.update(users).set({ creditsBalance: nextBalance }).where(eq(users.id, me.id));
      await db.insert(creditTransactions).values({
        userId: me.id,
        amount: reward,
        kind: 'activity_reward',
        description: `Challenge completed: ${socialCh?.title || campusCh?.title || key}`,
      });
    }

    const challenges = await loadChallengesState(me.id);
    res.status(201).json({ ok: true, challenges, creditsBalance: nextBalance });
  } catch (error) {
    console.error('Complete challenge error:', error);
    res.status(500).json({ error: 'Could not log challenge completion' });
  }
});

// ============================================================================
// Adaptive Social Intelligence, Nudges, Temporary Activity Groups, AI Games, Momentum
// ============================================================================

async function getOrCreateSocialProfile(userId: number): Promise<SocialIntelligenceProfile> {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const ints = await db.select().from(userInterests).where(eq(userInterests.userId, userId));
  const [existing] = await db
    .select()
    .from(userSocialProfiles)
    .where(eq(userSocialProfiles.userId, userId))
    .limit(1);

  if (!existing) {
    const [inserted] = await db
      .insert(userSocialProfiles)
      .values({
        userId,
        preferredSpendingMax: u?.budgetPreference ?? 400,
        favouriteActivities: u?.preferredCategories ?? [],
      })
      .returning();
    return createDefaultSocialProfile(userId, {
      interests: ints.map((i) => i.interest),
      favouriteActivities: inserted.favouriteActivities ?? [],
      preferredSpendingMin: inserted.preferredSpendingMin,
      preferredSpendingMax: inserted.preferredSpendingMax,
      preferredGroupSizeMin: inserted.preferredGroupSizeMin,
      preferredGroupSizeMax: inserted.preferredGroupSizeMax,
      socialEnergy: inserted.socialEnergy as SocialIntelligenceProfile['socialEnergy'],
      preferredEnvironments: inserted.preferredEnvironments ?? ['outdoors', 'indoors'],
      foodPreferences: inserted.foodPreferences ?? ['cafes', 'street_food'],
      competitiveVsRelaxed: inserted.competitiveVsRelaxed as SocialIntelligenceProfile['competitiveVsRelaxed'],
      spontaneousVsPlanned: inserted.spontaneousVsPlanned as SocialIntelligenceProfile['spontaneousVsPlanned'],
      preferredTimes: inserted.preferredTimes ?? ['evening', 'night'],
      opennessToNewPeople: inserted.opennessToNewPeople as SocialIntelligenceProfile['opennessToNewPeople'],
      triedActivities: inserted.triedActivities ?? [],
      rejectedActivities: inserted.rejectedActivities ?? [],
      favouriteExperiences: inserted.favouriteExperiences ?? [],
      personalityTraits: inserted.personalityTraits ?? [],
      learnedWeights: inserted.learnedWeightsJson ?? {},
      quietHoursStart: inserted.quietHoursStart,
      quietHoursEnd: inserted.quietHoursEnd,
      nudgeFrequency: inserted.nudgeFrequency as SocialIntelligenceProfile['nudgeFrequency'],
      allowMoodSharing: inserted.allowMoodSharing,
      allowPreferenceMatching: inserted.allowPreferenceMatching,
      dismissedNudgeKeys: inserted.dismissedNudgeKeys ?? [],
      updatedAt: inserted.updatedAt.toISOString(),
    });
  }

  return createDefaultSocialProfile(userId, {
    interests: ints.map((i) => i.interest),
    favouriteActivities: existing.favouriteActivities ?? [],
    preferredSpendingMin: existing.preferredSpendingMin,
    preferredSpendingMax: existing.preferredSpendingMax,
    preferredGroupSizeMin: existing.preferredGroupSizeMin,
    preferredGroupSizeMax: existing.preferredGroupSizeMax,
    socialEnergy: existing.socialEnergy as SocialIntelligenceProfile['socialEnergy'],
    preferredEnvironments: existing.preferredEnvironments ?? ['outdoors', 'indoors'],
    foodPreferences: existing.foodPreferences ?? ['cafes', 'street_food'],
    competitiveVsRelaxed: existing.competitiveVsRelaxed as SocialIntelligenceProfile['competitiveVsRelaxed'],
    spontaneousVsPlanned: existing.spontaneousVsPlanned as SocialIntelligenceProfile['spontaneousVsPlanned'],
    preferredTimes: existing.preferredTimes ?? ['evening', 'night'],
    opennessToNewPeople: existing.opennessToNewPeople as SocialIntelligenceProfile['opennessToNewPeople'],
    triedActivities: existing.triedActivities ?? [],
    rejectedActivities: existing.rejectedActivities ?? [],
    favouriteExperiences: existing.favouriteExperiences ?? [],
    personalityTraits: existing.personalityTraits ?? [],
    learnedWeights: existing.learnedWeightsJson ?? {},
    quietHoursStart: existing.quietHoursStart,
    quietHoursEnd: existing.quietHoursEnd,
    nudgeFrequency: existing.nudgeFrequency as SocialIntelligenceProfile['nudgeFrequency'],
    allowMoodSharing: existing.allowMoodSharing,
    allowPreferenceMatching: existing.allowPreferenceMatching,
    dismissedNudgeKeys: existing.dismissedNudgeKeys ?? [],
    updatedAt: existing.updatedAt.toISOString(),
  });
}

async function saveSocialProfileRow(profile: SocialIntelligenceProfile): Promise<void> {
  await db
    .update(userSocialProfiles)
    .set({
      favouriteActivities: profile.favouriteActivities,
      preferredSpendingMin: profile.preferredSpendingMin,
      preferredSpendingMax: profile.preferredSpendingMax,
      preferredGroupSizeMin: profile.preferredGroupSizeMin,
      preferredGroupSizeMax: profile.preferredGroupSizeMax,
      socialEnergy: profile.socialEnergy,
      preferredEnvironments: profile.preferredEnvironments,
      foodPreferences: profile.foodPreferences,
      competitiveVsRelaxed: profile.competitiveVsRelaxed,
      spontaneousVsPlanned: profile.spontaneousVsPlanned,
      preferredTimes: profile.preferredTimes,
      opennessToNewPeople: profile.opennessToNewPeople,
      triedActivities: profile.triedActivities,
      rejectedActivities: profile.rejectedActivities,
      favouriteExperiences: profile.favouriteExperiences,
      personalityTraits: profile.personalityTraits,
      learnedWeightsJson: profile.learnedWeights,
      quietHoursStart: profile.quietHoursStart,
      quietHoursEnd: profile.quietHoursEnd,
      nudgeFrequency: profile.nudgeFrequency,
      allowMoodSharing: profile.allowMoodSharing,
      allowPreferenceMatching: profile.allowPreferenceMatching,
      dismissedNudgeKeys: profile.dismissedNudgeKeys,
      updatedAt: new Date(),
    })
    .where(eq(userSocialProfiles.userId, profile.userId));
}

async function loadTemporaryGroupsState(
  viewerId: number,
  blocked: Set<number>
): Promise<TemporaryActivityGroupItem[]> {
  const rows = await db
    .select()
    .from(temporaryActivityGroups)
    .orderBy(desc(temporaryActivityGroups.createdAt))
    .limit(40);
  if (rows.length === 0) return [];

  const reqRows = await db
    .select()
    .from(temporaryGroupRequests)
    .where(inArray(temporaryGroupRequests.tempGroupId, rows.map((r) => r.id)));
  const userIds = Array.from(
    new Set([...rows.map((r) => r.creatorId), ...reqRows.map((r) => r.userId)])
  );
  const uRows = userIds.length ? await db.select().from(users).where(inArray(users.id, userIds)) : [];
  const uMap = new Map(uRows.map((u) => [u.id, u]));

  return rows
    .filter((r) => !blocked.has(r.creatorId))
    .map((r) => {
      const creator = uMap.get(r.creatorId);
      const groupReqs = reqRows.filter((rq) => rq.tempGroupId === r.id);
      const myReq = groupReqs.find((rq) => rq.userId === viewerId);
      const approved = groupReqs
        .filter((rq) => rq.status === 'approved')
        .map((rq) => {
          const u = uMap.get(rq.userId);
          return {
            userId: rq.userId,
            name: u?.name || 'Student',
            avatarUrl: u?.avatarUrl || null,
            batch: u?.batch || "UG '27",
            note: rq.note,
            status: 'approved' as const,
          };
        });
      const pending =
        r.creatorId === viewerId
          ? groupReqs
              .filter((rq) => rq.status === 'pending')
              .map((rq) => {
                const u = uMap.get(rq.userId);
                return {
                  userId: rq.userId,
                  name: u?.name || 'Student',
                  avatarUrl: u?.avatarUrl || null,
                  batch: u?.batch || "UG '27",
                  note: rq.note,
                  status: 'pending' as const,
                };
              })
          : [];
      return {
        id: r.id,
        creatorId: r.creatorId,
        creatorName: creator?.name || 'Student',
        creatorAvatarUrl: creator?.avatarUrl || null,
        creatorBatch: creator?.batch || "UG '27",
        title: r.title,
        activityType: r.activityType,
        interestTag: r.interestTag,
        skillLevel: (r.skillLevel as TemporaryActivityGroupItem['skillLevel']) || 'beginner',
        dateTimeLabel: r.dateTimeLabel,
        location: r.location,
        maxMembers: r.maxMembers,
        approvedCount: approved.length,
        description: r.description,
        openToNewcomers: r.openToNewcomers,
        status:
          approved.length + 1 >= r.maxMembers && r.status === 'open'
            ? 'full'
            : ((r.status as 'open' | 'full' | 'closed') || 'open'),
        isCreator: r.creatorId === viewerId,
        myRequestStatus: (myReq?.status as 'pending' | 'approved' | 'declined') ?? 'none',
        approvedMembers: approved,
        pendingRequests: pending,
        createdAt: r.createdAt.toISOString(),
      };
    });
}

app.get('/api/social-profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const profile = await getOrCreateSocialProfile(req.dbUser!.id);
    const feedbackRows = await db
      .select()
      .from(recommendationFeedback)
      .where(eq(recommendationFeedback.userId, req.dbUser!.id))
      .orderBy(desc(recommendationFeedback.createdAt))
      .limit(20);
    res.json({ profile, recentFeedback: feedbackRows });
  } catch (err) {
    console.error('Get social profile error:', err);
    res.status(500).json({ error: 'Could not load adaptive social profile' });
  }
});

app.put('/api/social-profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const current = await getOrCreateSocialProfile(me.id);
    const body = req.body ?? {};
    const updated: SocialIntelligenceProfile = {
      ...current,
      favouriteActivities: Array.isArray(body.favouriteActivities)
        ? body.favouriteActivities.filter((x: unknown): x is string => typeof x === 'string').slice(0, 15)
        : current.favouriteActivities,
      preferredSpendingMin:
        typeof body.preferredSpendingMin === 'number'
          ? Math.max(0, Math.min(5000, Math.round(body.preferredSpendingMin)))
          : current.preferredSpendingMin,
      preferredSpendingMax:
        typeof body.preferredSpendingMax === 'number'
          ? Math.max(0, Math.min(10000, Math.round(body.preferredSpendingMax)))
          : current.preferredSpendingMax,
      preferredGroupSizeMin:
        typeof body.preferredGroupSizeMin === 'number'
          ? Math.max(1, Math.min(20, Math.round(body.preferredGroupSizeMin)))
          : current.preferredGroupSizeMin,
      preferredGroupSizeMax:
        typeof body.preferredGroupSizeMax === 'number'
          ? Math.max(1, Math.min(30, Math.round(body.preferredGroupSizeMax)))
          : current.preferredGroupSizeMax,
      socialEnergy:
        body.socialEnergy === 'introverted' || body.socialEnergy === 'balanced' || body.socialEnergy === 'extroverted'
          ? body.socialEnergy
          : current.socialEnergy,
      preferredEnvironments: Array.isArray(body.preferredEnvironments)
        ? body.preferredEnvironments.filter((x: unknown): x is string => typeof x === 'string').slice(0, 6)
        : current.preferredEnvironments,
      foodPreferences: Array.isArray(body.foodPreferences)
        ? body.foodPreferences.filter((x: unknown): x is string => typeof x === 'string').slice(0, 8)
        : current.foodPreferences,
      competitiveVsRelaxed:
        body.competitiveVsRelaxed === 'competitive' ||
        body.competitiveVsRelaxed === 'balanced' ||
        body.competitiveVsRelaxed === 'relaxed'
          ? body.competitiveVsRelaxed
          : current.competitiveVsRelaxed,
      spontaneousVsPlanned:
        body.spontaneousVsPlanned === 'spontaneous' ||
        body.spontaneousVsPlanned === 'balanced' ||
        body.spontaneousVsPlanned === 'planned'
          ? body.spontaneousVsPlanned
          : current.spontaneousVsPlanned,
      preferredTimes: Array.isArray(body.preferredTimes)
        ? body.preferredTimes.filter((x: unknown): x is string => typeof x === 'string').slice(0, 5)
        : current.preferredTimes,
      opennessToNewPeople:
        body.opennessToNewPeople === 'low' ||
        body.opennessToNewPeople === 'medium' ||
        body.opennessToNewPeople === 'high'
          ? body.opennessToNewPeople
          : current.opennessToNewPeople,
      personalityTraits: Array.isArray(body.personalityTraits)
        ? body.personalityTraits.filter((x: unknown): x is string => typeof x === 'string').slice(0, 8)
        : current.personalityTraits,
      quietHoursStart:
        typeof body.quietHoursStart === 'number'
          ? ((Math.round(body.quietHoursStart) % 24) + 24) % 24
          : current.quietHoursStart,
      quietHoursEnd:
        typeof body.quietHoursEnd === 'number'
          ? ((Math.round(body.quietHoursEnd) % 24) + 24) % 24
          : current.quietHoursEnd,
      nudgeFrequency:
        body.nudgeFrequency === 'off' || body.nudgeFrequency === 'light' || body.nudgeFrequency === 'balanced'
          ? body.nudgeFrequency
          : current.nudgeFrequency,
      allowMoodSharing:
        typeof body.allowMoodSharing === 'boolean' ? body.allowMoodSharing : current.allowMoodSharing,
      allowPreferenceMatching:
        typeof body.allowPreferenceMatching === 'boolean'
          ? body.allowPreferenceMatching
          : current.allowPreferenceMatching,
      updatedAt: new Date().toISOString(),
    };

    if (Array.isArray(body.interests)) {
      const cleanInts: string[] = Array.from(
        new Set(
          (body.interests as unknown[]).filter(
            (i): i is string => typeof i === 'string' && i.trim().length > 0
          )
        )
      ).slice(0, 12);
      await db.delete(userInterests).where(eq(userInterests.userId, me.id));
      if (cleanInts.length > 0) {
        await db.insert(userInterests).values(cleanInts.map((interest) => ({ userId: me.id, interest })));
      }
      updated.interests = cleanInts;
    }

    await saveSocialProfileRow(updated);
    await db
      .update(users)
      .set({ budgetPreference: updated.preferredSpendingMax })
      .where(eq(users.id, me.id));

    res.json({ profile: updated });
  } catch (err) {
    console.error('Update social profile error:', err);
    res.status(500).json({ error: 'Could not save adaptive social profile' });
  }
});

app.delete('/api/social-profile/learned', requireAuth, async (req: AuthRequest, res) => {
  try {
    const current = await getOrCreateSocialProfile(req.dbUser!.id);
    const reset = resetLearnedSocialPreferences(current);
    await saveSocialProfileRow(reset);
    await db
      .delete(recommendationFeedback)
      .where(eq(recommendationFeedback.userId, req.dbUser!.id));
    res.json({ profile: reset });
  } catch (err) {
    console.error('Reset learned preferences error:', err);
    res.status(500).json({ error: 'Could not reset learned preferences' });
  }
});

app.post('/api/social-profile/dismiss-nudge', requireAuth, async (req: AuthRequest, res) => {
  try {
    const key = typeof req.body?.key === 'string' ? req.body.key.trim().slice(0, 100) : '';
    if (!key) return res.status(400).json({ error: 'Nudge key is required' });
    const current = await getOrCreateSocialProfile(req.dbUser!.id);
    const nextKeys = Array.from(new Set([key, ...(current.dismissedNudgeKeys ?? [])])).slice(0, 50);
    const nextProfile = { ...current, dismissedNudgeKeys: nextKeys };
    await saveSocialProfileRow(nextProfile);
    res.json({ ok: true, dismissedNudgeKeys: nextKeys });
  } catch (err) {
    console.error('Dismiss nudge error:', err);
    res.status(500).json({ error: 'Could not dismiss nudge' });
  }
});

interface LiveOsmVenue {
  name: string;
  category: string;
  address: string;
  lat: number;
  lng: number;
  amenity: string;
  distanceKm?: number;
  sourceLabel?: string;
  imageUrl?: string | null;
  rating?: number | null;
  openNow?: boolean | null;
}

const osmVenueCache = new Map<string, { expiresAt: number; items: LiveOsmVenue[] }>();
const geocodeCache = new Map<string, { expiresAt: number; result: { lat: number; lng: number; city: string; locality: string; label: string } }>();
const venuePhotoCache = new Map<string, { expiresAt: number; url: string | null }>();

async function resolveOnlineVenuePhoto(
  venueName: string,
  cityName: string,
  existingUrl?: string | null,
  lat?: number,
  lng?: number,
  excludeUrls?: Set<string>
): Promise<string | null> {
  if (existingUrl && existingUrl.trim()) {
    if (
      (existingUrl.startsWith('/api/places/photo') ||
        existingUrl.includes('googleusercontent.com')) &&
      (!excludeUrls || !excludeUrls.has(existingUrl))
    ) {
      excludeUrls?.add(existingUrl);
      return existingUrl;
    }
  }
  const cleanName = venueName.trim();
  if (!cleanName || cleanName.length < 3) return existingUrl || null;
  const cacheKey = `${cleanName.toLowerCase()}::${(cityName || '').toLowerCase()}`;
  const cached = venuePhotoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() && (!cached.url || !excludeUrls?.has(cached.url))) {
    if (cached.url) excludeUrls?.add(cached.url);
    return cached.url || existingUrl || null;
  }

  // 1. Try Google Places API (New) searchText for high-res authentic business photos
  const mapsKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (mapsKey && mapsKey.length > 10) {
    try {
      const textQuery = cityName && !cleanName.toLowerCase().includes(cityName.toLowerCase())
        ? `${cleanName} ${cityName}`
        : cleanName;
      const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': 'places.photos.name',
          'X-Goog-Maps-Solution-ID': MAPS_ATTRIBUTION_ID,
        },
        body: JSON.stringify({
          textQuery,
          maxResultCount: 3,
          ...(typeof lat === 'number' && typeof lng === 'number'
            ? {
                locationBias: {
                  circle: {
                    center: { latitude: lat, longitude: lng },
                    radius: 5000,
                  },
                },
              }
            : {}),
        }),
        signal: AbortSignal.timeout(2800),
      });
      if (resp.ok) {
        const data: any = await resp.json();
        const photos: string[] = (data?.places || [])
          .flatMap((pl: any) => (pl?.photos || []).map((ph: any) => ph?.name))
          .filter((n: any): n is string => typeof n === 'string' && n.startsWith('places/'));
        for (const photoName of photos) {
          const proxyUrl = `/api/places/photo?name=${encodeURIComponent(photoName)}`;
          if (!excludeUrls || !excludeUrls.has(proxyUrl)) {
            excludeUrls?.add(proxyUrl);
            venuePhotoCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 60 * 24, url: proxyUrl });
            return proxyUrl;
          }
        }
      }
    } catch {
      // Fall through to Wikipedia
    }
  }

  const bannedThumbWords = [
    'logo',
    'wordmark',
    'seal',
    'coat_of_arms',
    'flag',
    'manuscript',
    'document',
    'letter',
    'portrait',
    'signature',
    'map',
    'icon',
    'diagram',
    'chart',
    'emblem',
    'locator',
  ];

  const normalizeThumbUrl = (url: unknown): string => {
    if (typeof url !== 'string') return '';
    return url.replace(/^https?:\/\/thumb\.wikimedia\.org\//i, 'https://upload.wikimedia.org/');
  };

  const isSafePlaceThumb = (thumb: unknown): thumb is string => {
    if (typeof thumb !== 'string' || !thumb.startsWith('https://')) return false;
    const low = thumb.toLowerCase();
    if (low.endsWith('.svg') || low.endsWith('.gif')) return false;
    return !bannedThumbWords.some((bw) => low.includes(bw));
  };

  // 2. Strict Wikipedia place-article image search for the venue/area itself
  try {
    const query = cityName && !cleanName.toLowerCase().includes(cityName.toLowerCase())
      ? `${cleanName} ${cityName}`
      : cleanName;
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      query
    )}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=900&format=json`;
    const resp = await fetch(wikiUrl, {
      headers: { 'User-Agent': 'SocialiseApp/1.0 (hello@socialise.app)' },
      signal: AbortSignal.timeout(2200),
    });
    if (resp.ok) {
      const json: any = await resp.json();
      const pages = json?.query?.pages ? Object.values(json.query.pages) : [];
      const sigWords = cleanName
        .toLowerCase()
        .split(/\s+/)
        .map((w) => w.replace(/[^a-z0-9]/g, ''))
        .filter((w) => w.length >= 3);
      if (sigWords.length > 0) {
        for (const p of pages as any[]) {
          const thumb = normalizeThumbUrl(p?.thumbnail?.source);
          const pageTitle = String(p?.title || '').toLowerCase();
          const matchedWords = sigWords.filter((w) => pageTitle.includes(w));
          const minNeeded = sigWords.length >= 2 ? 2 : 1;
          if (
            isSafePlaceThumb(thumb) &&
            (!excludeUrls || !excludeUrls.has(thumb)) &&
            matchedWords.length >= minNeeded &&
            (sigWords[0].length >= 4 || matchedWords.length >= 2)
          ) {
            excludeUrls?.add(thumb);
            venuePhotoCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 60 * 6, url: thumb });
            return thumb;
          }
        }
      }
    }
  } catch {
    // Fall through to coordinate landmark lookup
  }

  // 3. Wikipedia Geosearch Landmark / Neighborhood Image near exact venue coordinates
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    try {
      const geoPhotoUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat.toFixed(
        4
      )}|${lng.toFixed(4)}&ggsradius=3500&ggslimit=8&prop=pageimages&piprop=thumbnail&pithumbsize=900&format=json`;
      const resp = await fetch(geoPhotoUrl, {
        headers: { 'User-Agent': 'SocialiseApp/1.0 (hello@socialise.app)' },
        signal: AbortSignal.timeout(2200),
      });
      if (resp.ok) {
        const json: any = await resp.json();
        const pages = json?.query?.pages ? Object.values(json.query.pages) : [];
        const PLACE_TITLE_ALLOW =
          /\b(market|park|garden|lake|road|street|circle|place|fort|gate|temple|church|museum|gallery|mall|metro|station|complex|hub|bazaar|chowk|colony|nagar|bridge|beach|hill|ghat|hall|centre|center|theatre|theater|cafe|club|palace|tomb|memorial)\b/i;
        for (const p of pages as any[]) {
          const thumb = normalizeThumbUrl(p?.thumbnail?.source);
          const title = String(p?.title || '');
          if (
            PLACE_TITLE_ALLOW.test(title) &&
            isSafePlaceThumb(thumb) &&
            (!excludeUrls || !excludeUrls.has(thumb))
          ) {
            excludeUrls?.add(thumb);
            venuePhotoCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 60 * 6, url: thumb });
            return thumb;
          }
        }
      }
    } catch {
      // Cleanly fall back to curated venue imagery on the client
    }
  }

  venuePhotoCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 30, url: null });
  return existingUrl && existingUrl.startsWith('/api/places/photo') ? existingUrl : null;
}

const GENERIC_PLACE_WORDS = new Set([
  'cafe',
  'coffee',
  'restaurant',
  'park',
  'garden',
  'bakery',
  'hotel',
  'shop',
  'bar',
  'pub',
  'mall',
  'cinema',
  'market',
  'unknown',
]);

async function geocodePlaceViaOsm(query: string): Promise<{ lat: number; lng: number; city: string; locality: string; label: string } | null> {
  const clean = query.trim();
  if (!clean || clean.length < 2) return null;
  const cacheKey = clean.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }
  // Try Photon first (fast, no strict 1req/sec rate limit) then Nominatim fallback
  try {
    const pUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=1`;
    const pResp = await fetch(pUrl, {
      headers: { 'User-Agent': 'aistudio-build' },
      signal: AbortSignal.timeout(2200),
    });
    if (pResp.ok) {
      const pData: any = await pResp.json();
      const feat = Array.isArray(pData?.features) ? pData.features[0] : null;
      const coords = feat?.geometry?.coordinates;
      const props = feat?.properties || {};
      if (Array.isArray(coords) && coords.length >= 2 && Number.isFinite(coords[1]) && Number.isFinite(coords[0])) {
        const locality = props.name || props.district || props.locality || clean;
        const city = props.city || props.county || props.state || locality;
        const resObj = {
          lat: Number(coords[1]),
          lng: Number(coords[0]),
          city: String(city),
          locality: String(locality),
          label: [props.name, props.street, props.district, props.city].filter(Boolean).join(', ') || clean,
        };
        geocodeCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 30, result: resObj });
        return resObj;
      }
    }
  } catch {
    // Fallback to Nominatim below
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(clean)}&limit=1&addressdetails=1`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'SocialiseApp/1.0 (support@socialise.app)' },
      signal: AbortSignal.timeout(2400),
    });
    if (!resp.ok) return null;
    const data: any = await resp.json();
    const first = Array.isArray(data) ? data[0] : null;
    if (!first || !first.lat || !first.lon) return null;
    const parts = String(first.display_name || clean).split(',').map((s: string) => s.trim()).filter(Boolean);
    const addr = first.address || {};
    const locality = addr.suburb || addr.neighbourhood || addr.quarter || parts[0] || clean;
    const city = addr.city || addr.town || addr.state_district || (parts.length > 1 ? parts[parts.length - 2] : clean);
    const resObj = {
      lat: Number(first.lat),
      lng: Number(first.lon),
      city: String(city),
      locality: String(locality),
      label: String(first.display_name || `${locality}, ${city}`).slice(0, 140),
    };
    geocodeCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 30, result: resObj });
    return resObj;
  } catch {
    return null;
  }
}

async function fetchNominatimBoundedCategory(params: {
  query: string;
  categoryLabel: string;
  lat: number;
  lng: number;
  deltaDeg: number;
  placeName?: string;
}): Promise<LiveOsmVenue[]> {
  const { query, categoryLabel, lat, lng, deltaDeg, placeName } = params;
  const vb = `${(lng - deltaDeg).toFixed(4)},${(lat + deltaDeg).toFixed(4)},${(lng + deltaDeg).toFixed(4)},${(lat - deltaDeg).toFixed(4)}`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&viewbox=${vb}&bounded=1&limit=6&addressdetails=1`;
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'SocialiseApp/1.0 (support@socialise.app)' },
      signal: AbortSignal.timeout(3200),
    });
    if (!resp.ok) return [];
    const data: any = await resp.json();
    if (!Array.isArray(data)) return [];
    const ALLOWED_POI_CLASSES = new Set([
      'amenity',
      'leisure',
      'tourism',
      'shop',
      'historic',
      'craft',
      'sport',
    ]);
    const out: LiveOsmVenue[] = [];
    for (const item of data) {
      const cls = String(item?.class || '').toLowerCase();
      const osmType = String(item?.type || '').toLowerCase();
      if (!ALLOWED_POI_CLASSES.has(cls)) {
        continue;
      }
      if (
        osmType === 'suburb' ||
        osmType === 'neighbourhood' ||
        osmType === 'city' ||
        osmType === 'town' ||
        osmType === 'village' ||
        osmType === 'administrative'
      ) {
        continue;
      }
      const rawName = String(item?.name || String(item?.display_name || '').split(',')[0] || '').trim();
      if (!isCleanRealVenueName(rawName, placeName)) {
        continue;
      }
      const pLat = Number(item?.lat);
      const pLng = Number(item?.lon);
      if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
      const distKm = Number(calculateHaversineKm({ lat, lng }, { lat: pLat, lng: pLng }).toFixed(2));
      if (distKm > 25) continue;
      const addrObj = item?.address || {};
      const addrParts = [
        addrObj.road || addrObj.pedestrian,
        addrObj.suburb || addrObj.neighbourhood || placeName,
        addrObj.city || addrObj.town,
      ].filter(Boolean);
      out.push({
        name: rawName,
        category: categoryLabel,
        address: addrParts.length > 0 ? addrParts.join(', ') : `Near ${placeName || 'city center'}`,
        lat: pLat,
        lng: pLng,
        amenity: osmType || query,
        distanceKm: distKm,
        sourceLabel: 'Real Venue Pin',
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchPhotonPoiCategory(params: {
  query: string;
  categoryLabel: string;
  lat: number;
  lng: number;
  placeName?: string;
  cityName?: string;
}): Promise<LiveOsmVenue[]> {
  const { query, categoryLabel, lat, lng, placeName, cityName } = params;
  const ALLOWED_PHOTON_KEYS = new Set(['amenity', 'leisure', 'tourism', 'shop', 'historic', 'craft', 'sport']);
  const fullQuery = placeName ? `${query} ${placeName}` : query;
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(fullQuery)}&lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}&limit=7`;
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'SocialiseApp/1.0 (hello@socialise.app)' },
      signal: AbortSignal.timeout(2200),
    });
    if (!resp.ok) return [];
    const data: any = await resp.json();
    const features = Array.isArray(data?.features) ? data.features : [];
    const out: LiveOsmVenue[] = [];
    for (const feat of features) {
      const props = feat?.properties || {};
      const osmKey = String(props.osm_key || '').toLowerCase();
      if (osmKey && !ALLOWED_PHOTON_KEYS.has(osmKey)) {
        continue;
      }
      const coords = feat?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const pLng = Number(coords[0]);
      const pLat = Number(coords[1]);
      if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
      const rawName = String(props.name || '').trim();
      if (!isCleanRealVenueName(rawName, placeName, cityName)) continue;
      const distKm = Number(calculateHaversineKm({ lat, lng }, { lat: pLat, lng: pLng }).toFixed(2));
      if (distKm > 18) continue;
      const addrParts = [props.street, props.district || props.locality || placeName, props.city]
        .filter(Boolean);
      out.push({
        name: rawName,
        category: categoryLabel,
        address: addrParts.length > 0 ? addrParts.join(', ') : `Near ${placeName || 'city center'}`,
        lat: pLat,
        lng: pLng,
        amenity: String(props.osm_value || query),
        distanceKm: distKm,
        sourceLabel: 'Live Map Pin',
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchWikipediaGeoLandmarks(params: {
  lat: number;
  lng: number;
  placeName?: string;
  cityName?: string;
}): Promise<LiveOsmVenue[]> {
  const { lat, lng, placeName, cityName } = params;
  const LANDMARK_ALLOW_REGEX =
    /\b(lake|talao|garden|park|mall|fort|beach|museum|gallery|observatory|planetarium|stadium|zoo|sanctuary|hill|waterfall|temple|mandir|church|bazaar|market|club|theatre|theater|cinema|ghat|promenade|complex)\b/i;
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat.toFixed(4)}|${lng.toFixed(4)}&gsradius=6500&gslimit=18&format=json`;
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'SocialiseApp/1.0 (hello@socialise.app)' },
      signal: AbortSignal.timeout(2600),
    });
    if (!resp.ok) return [];
    const data: any = await resp.json();
    const list = Array.isArray(data?.query?.geosearch) ? data.query.geosearch : [];
    const out: LiveOsmVenue[] = [];
    for (const item of list) {
      const title = String(item?.title || '').trim();
      if (!isCleanRealVenueName(title, placeName, cityName)) continue;
      if (!LANDMARK_ALLOW_REGEX.test(title)) {
        continue;
      }
      const pLat = Number(item?.lat);
      const pLng = Number(item?.lon);
      if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
      const distKm = Number(calculateHaversineKm({ lat, lng }, { lat: pLat, lng: pLng }).toFixed(2));
      if (distKm > 12) continue;
      const lower = title.toLowerCase();
      const cat = /\b(mall|arcade|plex|stadium|club)\b/.test(lower)
        ? 'Sports'
        : /\b(lake|talao|park|garden|hill|fort|beach|sanctuary|waterfall)\b/.test(lower)
        ? 'Outdoors & Travel'
        : 'Social';
      out.push({
        name: title,
        category: cat,
        address: `Near ${placeName || 'city center'}`,
        lat: pLat,
        lng: pLng,
        amenity: 'landmark',
        distanceKm: distKm,
        sourceLabel: 'Notable Local Landmark',
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchLiveOsmLocalSpots(
  lat?: number,
  lng?: number,
  placeName?: string,
  scheduleMode?: ScheduleMode,
  mood?: string,
  cityName?: string,
  radiusKm = 8
): Promise<LiveOsmVenue[]> {
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return [];
  }
  const safeRadiusKm = Math.max(1, Math.min(35, Math.round(radiusKm || 8)));
  const moodKey = (mood || 'any').trim().toLowerCase().slice(0, 20);
  const cacheKey = `${lat.toFixed(3)}:${lng.toFixed(3)}:${safeRadiusKm}km:${scheduleMode || 'any'}:${moodKey}`;
  const cached = osmVenueCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const results: LiveOsmVenue[] = [];

  // Layer 1: Google Places API (New) if GOOGLE_MAPS_API_KEY is configured
  const googleRes = await fetchGooglePlacesNearbyOrText({
    lat,
    lng,
    radiusMeters: Math.min(25000, Math.max(1500, safeRadiusKm * 1000)),
    openNowOnly: scheduleMode === 'now',
    maxResultCount: 18,
  });
  if (googleRes.configured && googleRes.places.length > 0) {
    for (const gp of googleRes.places) {
      results.push({
        name: gp.name,
        category: gp.categoryLabel || 'Social',
        address: gp.shortAddress || gp.formattedAddress || `Near ${placeName || 'city center'}`,
        lat: gp.lat,
        lng: gp.lng,
        amenity: gp.types?.[0] || 'place',
        distanceKm: gp.distanceKm ?? Number(calculateHaversineKm({ lat, lng }, { lat: gp.lat, lng: gp.lng }).toFixed(2)),
        sourceLabel: gp.openNow ? 'Open Now' : 'Local Guide',
        imageUrl: gp.imageUrl ?? null,
        rating: gp.rating ?? null,
        openNow: gp.openNow ?? null,
      });
    }
  }

  // Layer 2: Wikipedia Landmarks + Photon + Staggered Polite Nominatim Queries (1.1s spacing avoids 429)
  if (results.length < 10) {
    const moodLow = moodKey;
    const nominatimQueries: Array<{ query: string; categoryLabel: string }> = moodLow.includes('hungry')
      ? [
          { query: 'restaurant', categoryLabel: 'Food' },
          { query: 'cafe', categoryLabel: 'Cafes' },
          { query: 'bakery', categoryLabel: 'Cafes' },
        ]
      : moodLow.includes('competitive')
      ? [
          { query: 'mall', categoryLabel: 'Sports' },
          { query: 'cafe', categoryLabel: 'Cafes' },
          { query: 'stadium', categoryLabel: 'Sports' },
        ]
      : moodLow.includes('adventur')
      ? [
          { query: 'park', categoryLabel: 'Outdoors & Travel' },
          { query: 'cafe', categoryLabel: 'Cafes' },
          { query: 'restaurant', categoryLabel: 'Food' },
        ]
      : [
          { query: 'cafe', categoryLabel: 'Cafes' },
          { query: 'mall', categoryLabel: 'Sports' },
          { query: 'restaurant', categoryLabel: 'Food' },
        ];

    const deltaDeg = Math.min(0.22, Math.max(0.025, safeRadiusKm / 111));
    const runStaggeredNominatim = async () => {
      const acc: LiveOsmVenue[] = [];
      for (let i = 0; i < Math.min(2, nominatimQueries.length); i++) {
        if (i > 0) {
          if (acc.length >= 6) break;
          await new Promise((r) => setTimeout(r, 1100));
        }
        const batch = await fetchNominatimBoundedCategory({
          query: nominatimQueries[i].query,
          categoryLabel: nominatimQueries[i].categoryLabel,
          lat,
          lng,
          deltaDeg,
          placeName,
        });
        acc.push(...batch);
      }
      return acc;
    };

    const [wikiLandmarks, photonCafes, nomVenues] = await Promise.all([
      fetchWikipediaGeoLandmarks({ lat, lng, placeName, cityName }),
      fetchPhotonPoiCategory({
        query: nominatimQueries[0].query,
        categoryLabel: nominatimQueries[0].categoryLabel,
        lat,
        lng,
        placeName,
        cityName,
      }),
      runStaggeredNominatim(),
    ]);

    results.push(...wikiLandmarks, ...photonCafes, ...nomVenues);
  }

  const dedupedAll = dedupeVenues(results, placeName, cityName);
  const withinRadius = dedupedAll.filter((v) => typeof v.distanceKm !== 'number' || v.distanceKm <= safeRadiusKm * 1.25);
  const deduped = withinRadius.length >= 3 ? withinRadius : dedupedAll;
  deduped.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));

  if (deduped.length > 0) {
    osmVenueCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 20, items: deduped.slice(0, 30) });
  }
  return deduped.slice(0, 30);
}

async function enrichCardsWithOsrmRouting(
  originLat: number | undefined,
  originLng: number | undefined,
  originLabel: string,
  cards: AdaptiveRecommendationCard[]
): Promise<AdaptiveRecommendationCard[]> {
  if (
    typeof originLat !== 'number' ||
    typeof originLng !== 'number' ||
    !Number.isFinite(originLat) ||
    !Number.isFinite(originLng) ||
    cards.length === 0
  ) {
    return cards;
  }

  const routed = await Promise.resolve(cards).then(async (list) => {
    const withCoords = list
      .map((card, idx) => ({ card, idx }))
      .filter(({ card }) => typeof card.lat === 'number' && typeof card.lng === 'number' && Number.isFinite(card.lat) && Number.isFinite(card.lng));

    const osrmMetrics = new Map<number, { durationMinutes: number; distanceKm: number }>();
    if (withCoords.length > 0) {
      try {
        const coords = [
          `${originLng},${originLat}`,
          ...withCoords.map(({ card }) => `${card.lng},${card.lat}`),
        ].join(';');
        const destinations = withCoords.map((_, i) => i + 1).join(';');
        const osrmUrl = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&destinations=${destinations}&annotations=duration,distance`;
        const resp = await fetch(osrmUrl, { signal: AbortSignal.timeout(3000) });
        if (resp.ok) {
          const json: any = await resp.json();
          if (json?.code === 'Ok' && Array.isArray(json.durations?.[0]) && Array.isArray(json.distances?.[0])) {
            withCoords.forEach(({ idx }, pos) => {
              const durSec = json.durations[0][pos];
              const distMeters = json.distances[0][pos];
              if (typeof durSec === 'number' && Number.isFinite(durSec) && durSec >= 0) {
                const distKm =
                  typeof distMeters === 'number' && Number.isFinite(distMeters)
                    ? Number((distMeters / 1000).toFixed(1))
                    : Number((list[idx].distanceKm ?? 1.2).toFixed(1));
                const mins = distKm <= 0.8 ? Math.max(3, Math.round((distKm / 4.5) * 60)) : Math.max(3, Math.round(durSec / 60));
                osrmMetrics.set(idx, { durationMinutes: mins, distanceKm: distKm });
              }
            });
          }
        }
      } catch {
        // Fall back smoothly to distance-based estimation
      }
    }

    return list.map((card, idx) => {
      const live = osrmMetrics.get(idx);
      const km =
        live?.distanceKm ??
        (typeof card.distanceKm === 'number'
          ? card.distanceKm
          : typeof card.lat === 'number' && typeof card.lng === 'number'
          ? Number(calculateHaversineKm({ lat: originLat, lng: originLng }, { lat: card.lat, lng: card.lng }).toFixed(1))
          : null);
      const mins =
        live?.durationMinutes ??
        (typeof km === 'number' ? Math.max(3, km <= 0.9 ? Math.round((km / 4.5) * 60) : Math.round((km / 22) * 60) + 2) : null);
      const modeVerb = typeof km === 'number' && km <= 1.0 ? 'walk' : 'ride';
      const travelSummary =
        typeof mins === 'number' && typeof km === 'number'
          ? `~${mins} min ${modeVerb} (${km} km) from ${originLabel}`
          : card.transitTips;

      return {
        ...card,
        distanceKm: km,
        travelMinutes: mins,
        travelRequirement: travelSummary || card.travelRequirement,
        transitTips: card.transitTips && !card.transitTips.includes('Accessible via') ? `${card.transitTips} · ${travelSummary}` : travelSummary || card.transitTips,
      };
    });
  });

  return routed;
}

async function generateLocationAiRecommendations(params: {
  userId: number;
  meName: string;
  myInterests: string[];
  myEnergy: string;
  myFoodPrefs?: string[];
  myCompetitiveStyle?: string;
  mySpontaneousStyle?: string;
  myPersonalityTraits?: string[];
  budgetCap: number;
  mode: 'with_people' | 'meet_people' | 'just_me';
  mood?: string;
  intentPrompt: string;
  vibe?: string;
  craving?: string;
  experienceLens?: ExperienceLens;
  experienceFormat?: ExperienceFormat;
  excludedCategories?: string[];
  groupCompromiseSummary?: string;
  groupCountOverride?: number | null;
  unexpectedOnly?: boolean;
  scheduleMode?: ScheduleMode;
  localHour?: number;
  localMinute?: number;
  durationMinutes?: number;
  radiusKm?: number;
  indoorOutdoor?: 'any' | 'indoor' | 'outdoor';
  city: string;
  locality: string;
  lat?: number;
  lng?: number;
  spotName?: string;
  companionSummary: string;
  companionNames: string[];
  companionMoods?: string[];
  lovedTitles?: string[];
  rejectedTitles?: string[];
  pastActivities?: string[];
  excludeTitles: string[];
  variationSeed?: number;
  isRainy?: boolean;
  weatherLabel?: string;
  partnerPerkHint?: string;
}): Promise<{
  cards: AdaptiveRecommendationCard[];
  summaryLine: string;
  aiReasoning: string;
  source: 'gemini' | 'live_places' | 'fallback';
  limitationNotice?: string | null;
  aiNotice?: string;
  webSources?: Array<{ title: string; url: string }>;
}> {
  const {
    userId,
    meName,
    myInterests,
    myEnergy,
    myFoodPrefs = [],
    myCompetitiveStyle = 'balanced',
    mySpontaneousStyle = 'spontaneous',
    myPersonalityTraits = [],
    budgetCap,
    mode,
    mood = 'Bored',
    intentPrompt,
    vibe = 'food_crawl',
    craving = '',
    experienceLens = 'curated',
    experienceFormat = (experienceLens as ExperienceFormat) || 'curated',
    excludedCategories = [],
    groupCompromiseSummary = '',
    groupCountOverride = null,
    unexpectedOnly = true,
    scheduleMode = 'now',
    localHour = new Date().getHours(),
    localMinute = new Date().getMinutes(),
    durationMinutes = 90,
    radiusKm = 8,
    indoorOutdoor = 'any',
    city,
    locality,
    lat: rawLat,
    lng: rawLng,
    spotName,
    companionSummary,
    companionNames,
    companionMoods = [],
    lovedTitles = [],
    rejectedTitles = [],
    pastActivities = [],
    excludeTitles,
    variationSeed = 0,
    isRainy,
    weatherLabel,
    partnerPerkHint,
  } = params;

  const targetPlace = spotName?.trim() || locality || city;
  const fullArea = `${targetPlace}${city && !targetPlace.toLowerCase().includes(city.toLowerCase()) ? `, ${city}` : ''}`;
  const groupCount =
    typeof groupCountOverride === 'number' && groupCountOverride >= 1
      ? groupCountOverride
      : mode === 'just_me'
      ? 1
      : Math.max(2, companionNames.length + 1);
  const scheduleWin = computeScheduleWindow({
    mode: scheduleMode,
    localHour,
    localMinute,
    durationMinutes,
  });

  let resolvedLat = rawLat;
  let resolvedLng = rawLng;
  if (typeof resolvedLat !== 'number' || typeof resolvedLng !== 'number' || !Number.isFinite(resolvedLat)) {
    const geo = await geocodePlaceViaOsm(fullArea);
    if (geo) {
      resolvedLat = geo.lat;
      resolvedLng = geo.lng;
    }
  }

  const effectiveMood = mood || intentPrompt || 'Bored';
  const combinedExcludes = Array.from(new Set([...excludeTitles, ...rejectedTitles])).slice(0, 24);
  const normalizedExCats = Array.from(new Set(excludedCategories.map((c) => c.trim().toLowerCase()).filter(Boolean))).sort();
  const cacheKey = [
    String(userId),
    myInterests.slice(0, 4).join(',').toLowerCase(),
    myEnergy.toLowerCase(),
    myCompetitiveStyle.toLowerCase(),
    myFoodPrefs.slice(0, 3).join(',').toLowerCase(),
    myPersonalityTraits.slice(0, 3).join(',').toLowerCase(),
    city.toLowerCase(),
    targetPlace.toLowerCase(),
    mode,
    effectiveMood.toLowerCase(),
    companionMoods.join(',').toLowerCase(),
    vibe,
    craving.toLowerCase(),
    experienceLens,
    experienceFormat,
    normalizedExCats.join(','),
    groupCompromiseSummary.slice(0, 80).toLowerCase(),
    scheduleMode,
    String(durationMinutes),
    String(radiusKm),
    indoorOutdoor,
    intentPrompt.toLowerCase(),
    companionSummary.toLowerCase(),
    combinedExcludes.slice().sort().join('|').toLowerCase(),
    `v:${variationSeed}`,
    isRainy ? 'rain' : 'clear',
    String(budgetCap),
    String(groupCount),
    unexpectedOnly ? 'unexp' : 'std',
  ].join('::');

  const cachedAi = adaptiveAiRecsCache.get(cacheKey);
  if (cachedAi) {
    return { ...cachedAi, aiReasoning: cachedAi.summaryLine };
  }

  const companyLabel =
    mode === 'just_me' || groupCount === 1
      ? `${meName.split(' ')[0]} (solo)`
      : mode === 'meet_people'
      ? `${meName.split(' ')[0]} meeting new locals`
      : companionNames.length > 0
      ? `${meName.split(' ')[0]} + ${companionNames.join(' & ')}`
      : `${meName.split(' ')[0]} + ${groupCount} friends`;

  const personalityProfileText = [
    `Energy: ${myEnergy}`,
    `Style: ${myCompetitiveStyle} / ${mySpontaneousStyle}`,
    myInterests.length ? `Interests: ${myInterests.join(', ')}` : '',
    myFoodPrefs.length ? `Food taste: ${myFoodPrefs.join(', ')}` : '',
    myPersonalityTraits.length ? `Traits: ${myPersonalityTraits.join(', ')}` : '',
    companionMoods.length ? `Group current moods: ${companionMoods.join(', ')}` : '',
    companionSummary ? `Crew traits: ${companionSummary}` : '',
    groupCompromiseSummary ? `Group Compromise Rules: ${groupCompromiseSummary}` : '',
    lovedTitles.length ? `Previously loved: ${lovedTitles.slice(0, 5).join(', ')}` : '',
    pastActivities.length ? `Recent outings (do not repeat): ${pastActivities.slice(0, 5).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const ai = getGeminiClient();
  const candidateModels = ['gemini-4-hydrogen'] as const;
  const modelsToTry = ai ? geminiQuotaGuard.filterAvailableModels(candidateModels) : [];

  const runLiveWebSearch = async (): Promise<{
    liveWebResearchText: string;
    webSources: Array<{ title: string; url: string }>;
  }> => {
    const sources: Array<{ title: string; url: string }> = [];
    if (!ai || modelsToTry.length === 0) return { liveWebResearchText: '', webSources: sources };
    try {
      const lensInstruction =
        experienceFormat === 'anti_plan' || experienceLens === 'anti_plan'
          ? 'Focus on UNEXPECTED anti-routine experiences totally different from normal hangouts.'
          : experienceFormat === 'local_secrets' || experienceLens === 'local_secrets'
          ? 'Focus strictly on lesser-known local secrets, hidden lanes, indie shops, and non-chain neighborhood spots.'
          : experienceFormat === 'city_quest'
          ? 'Focus on walkable clue-based stops, street landmarks, and playful photo/discovery challenges.'
          : experienceFormat === 'break_the_ice'
          ? 'Focus on communal tables, board game cafes, social mixers, and easy shared activities.'
          : 'Focus on memorable authentic local spots with real character.';
      const exclusionLine =
        normalizedExCats.length > 0 ? ` STRICTLY EXCLUDE: ${normalizedExCats.join(', ')}.` : '';
      const searchPrompt = `Search the web for the best, most interesting, real currently open places and fun things to do within ${radiusKm}km of "${fullArea}" for someone feeling "${effectiveMood}"${craving ? ` craving "${craving.replace(/_/g, ' ')}"` : ''} (${companyLabel}, setting: ${indoorOutdoor}, budget ${
        budgetCap === 0 ? 'Free' : `under ₹${budgetCap}/person`
      }, ${durationMinutes} mins during ${scheduleWin.windowLabel}). ${lensInstruction}${exclusionLine}
User personality: ${personalityProfileText}.
${intentPrompt ? `Specific request: "${intentPrompt}".` : ''}
Give 4 diverse, authentic local recommendations matching the time of day ("${scheduleWin.slotType}"). Name exact real venues, what each place actually is/does, and neighborhood streets.`;

      const searchResp = await Promise.race([
        ai.models.generateContent({
          model: modelsToTry[0],
          contents: searchPrompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 6500)),
      ]);

      if (searchResp && searchResp.text) {
        const rawChunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const seenUris = new Set<string>();
        for (const chunk of rawChunks) {
          const uri = chunk?.web?.uri;
          const title = chunk?.web?.title;
          if (typeof uri === 'string' && uri.startsWith('http') && !seenUris.has(uri)) {
            seenUris.add(uri);
            sources.push({
              title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 60) : 'Local Web Guide',
              url: uri,
            });
          }
          if (sources.length >= 4) break;
        }
        return { liveWebResearchText: searchResp.text.trim().slice(0, 1800), webSources: sources };
      }
    } catch (err) {
      logGeminiFailureOnce('location-web-search', modelsToTry[0], err);
    }
    return { liveWebResearchText: '', webSources: sources };
  };

  // Run venue intelligence (Google Places / OSM / Wikipedia) AND Gemini Web Search Grounding in parallel
  const [liveOsmSpots, webSearchOut] = await Promise.all([
    fetchLiveOsmLocalSpots(resolvedLat, resolvedLng, targetPlace, scheduleMode, effectiveMood, city, radiusKm),
    runLiveWebSearch(),
  ]);

  const liveWebResearchText = webSearchOut.liveWebResearchText;
  const webSources = webSearchOut.webSources;
  const osmContextText = liveOsmSpots.length > 0
    ? `\nVERIFIED LOCAL VENUES IN "${fullArea}" (within ~${radiusKm}km):\n${liveOsmSpots
        .slice(0, 14)
        .map(
          (s, i) =>
            `${i + 1}. "${s.name}" (${s.category} · ${s.address}${
              typeof s.distanceKm === 'number' ? ` · ${s.distanceKm}km away` : ''
            }${typeof s.rating === 'number' ? ` · rated ${s.rating}★` : ''}${
              s.openNow === true ? ' · OPEN NOW' : s.openNow === false ? ' · CURRENTLY CLOSED (DO NOT USE)' : ''
            })`
        )
        .join('\n')}`
    : '';

  const fallbackPoolSeeds = liveOsmSpots.map((s) => ({
    name: s.name,
    category: s.category,
    area: s.address,
    lat: s.lat,
    lng: s.lng,
    distanceKm: s.distanceKm,
    sourceLabel: s.sourceLabel,
    imageUrl: s.imageUrl,
    rating: s.rating,
    openNow: s.openNow,
  }));

  if (ai && modelsToTry.length > 0) {
    const modeGoal =
      mode === 'with_people'
        ? `Unique 2-part real-world experiences for ${companyLabel} in "${fullArea}"`
        : mode === 'meet_people'
        ? `Interactive 2-part outings in "${fullArea}" designed for meeting curious locals cleanly`
        : `Distinctive solo 2-part adventures in "${fullArea}"`;

    const socialModeDirective =
      mode === 'just_me' || groupCount === 1
        ? `SOCIAL CONTEXT — SOLO / JUST ME: The user is heading out ALONE for personal recharge, curiosity, or quiet focus. Tailor the plan for 1 person: quiet nooks, counter seating, observation challenges, self-paced sensory tasting, or peaceful neighborhood walks. "idealGroupSize" MUST be "1 person (Solo)".`
        : mode === 'meet_people'
        ? `SOCIAL CONTEXT — SEEKING TO MEET NEW PEOPLE: Choose social communal venues (board game cafes, communal tables, active parks, trivia, workshops) with natural zero-awkwardness openers. "idealGroupSize" MUST be "Open mixer · Solo or with friends".`
        : `SOCIAL CONTEXT — WITH FRIENDS / SQUAD: Hanging out with ${groupCount} friends (${companyLabel}). Design for group camaraderie, shared rounds, playful challenges, and clear pacing. "idealGroupSize" MUST reflect group size (${groupCount} people).`;

    const formatDirectiveMap: Record<ExperienceFormat, string> = {
      curated: `EXPERIENCE FORMAT — CURATED COMBO: Invent distinctive 2-part experiences blending activity + atmosphere + playful challenge.`,
      mystery_meetup: `EXPERIENCE FORMAT — MYSTERY MEETUP: Hide full surprise reveals in surpriseClues; build anticipation on arrival with shared reveal prompts.`,
      city_quest: `EXPERIENCE FORMAT — CITY QUEST: Design a walkable route across quirky streets/landmarks with photo/observation clues and mini side-missions.`,
      random_roulette: `EXPERIENCE FORMAT — RANDOM ROULETTE: High-contrast unexpected spin across distinct neighborhood pockets (creative/active/sweet).`,
      break_the_ice: `EXPERIENCE FORMAT — BREAK THE ICE: Low-awkwardness social connectors, shared games, tasting swaps, and playful icebreakers.`,
      anti_plan: `EXPERIENCE FORMAT — ANTI-PLAN: Deliberately invert the user's routine interests and past outings (${pastActivities.join(', ') || 'ordinary cafes'}).`,
      local_secrets: `EXPERIENCE FORMAT — LOCAL SECRETS: Strictly avoid chains and malls. Spotlight indie lanes, hidden workshops, and street gems.`,
      surprise: `EXPERIENCE FORMAT — SURPRISE MODE: Obey budget (${budgetCap === 0 ? 'Free' : `₹${budgetCap}/person`}) and time (${durationMinutes}m), filling surpriseClues cleanly.`,
    };
    const lensDesignDirective = formatDirectiveMap[experienceFormat] || formatDirectiveMap.curated;

    const aiPrompt = `You are SOCIALISE — an elite real-world experience strategist and spatial hangout architect. Your job is NOT to return generic venue blurbs, but to synthesize multi-factor logic into 3 sharp, zero-fluff, executable experiences in "${fullArea}".

CONTEXT MATRIX:
- Target Goal: ${modeGoal}
- ${socialModeDirective}
- ${lensDesignDirective}
- Mood & Energy: Mood "${effectiveMood}"${craving ? ` | Craving "${craving.replace(/_/g, ' ')}"` : ''}${companionMoods.length ? ` | Crew vibes: ${companionMoods.join(', ')}` : ''}
- Temporal & Weather Feasibility: ${scheduleWin.windowLabel} (Slot: ${scheduleWin.slotType}) | Duration Cap: ${durationMinutes} mins | Max Radius: ${radiusKm} km around "${fullArea}" | Weather: ${weatherLabel || 'Clear'}${isRainy ? ' (RAIN ALERT: indoor/sheltered venues only)' : ''}
- Environment Filter: ${indoorOutdoor === 'indoor' ? 'Strictly indoor/covered venues' : indoorOutdoor === 'outdoor' ? 'Outdoor/open-air routes favored' : 'Smart indoor/outdoor balance matching local hour'}
- Budget Constraint: ${budgetCap === 0 ? 'STRICTLY ₹0 / Free only' : `STRICT MAX ₹${budgetCap} per person`} | Group size: ${groupCount} ${groupCount === 1 ? 'person' : 'people'}
${normalizedExCats.length > 0 ? `- HARD EXCLUSIONS (NEVER USE): ${normalizedExCats.join(', ')}` : ''}
- Personality & History Profile: ${personalityProfileText}
${intentPrompt ? `- Explicit User Intent: "${intentPrompt}"` : ''}

MULTI-STAGE REASONING ENGINE (THINK BEFORE WRITING):
Stage 1 — Spatial & Time Feasibility Gate: Reject spots closed during "${scheduleWin.slotType}", reject open parks at late night or during rain, and ensure total commute never consumes >35% of ${durationMinutes} mins.
Stage 2 — 2-Stop Walkable Geometry: Pair a verified anchor spot (Part A) with a concrete <=10 min walking contrast pivot (Part B: e.g. espresso counter -> indie bookstore, turf shootout -> kulhad chai stall, sunset garden loop -> dessert window). Name exact lanes/blocks.
Stage 3 — Explicit Budget Math: Split the per-person budget across Part A + Part B cleanly inside ${budgetCap === 0 ? '₹0' : `₹${budgetCap}/person`} and reflect the honest breakdown in "costNote" and "logicReasons".
Stage 4 — Crowd & Personality Calibration: Match "${myEnergy}" / "${myCompetitiveStyle}" / "${mySpontaneousStyle}" and crew compromises. Give concrete interactive micro-missions ("sideQuestChallenge") — solo observation missions when 1 person, social icebreakers when meeting locals, friendly wager/split missions when with a squad.
Stage 5 — Portfolio Diversity & Fresh Wording (Shuffle #${variationSeed}):
  * Card 1 (Best fit): Tightest alignment of mood, personality, budget, and neighborhood pulse.
  * Card 2 (Budget smart): Lowest spend (often Free or <=50% of budget cap) with high hangout payoff.
  * Card 3 (Wildcard detour): Unexpected cultural, active, or offbeat pocket that breaks autopilot.
  * All 3 cards MUST use DIFFERENT primary venues, DIFFERENT mechanics, and DIFFERENT sentence starters (never copy "Start:/Do:/Next:" boilerplate across cards).

COPY & BREVITY DISCIPLINE:
- People scan quickly — keep copy punchy, specific, and immediately executable:
  * "actionPointers": 4 crisp tactical commands (max 11 words each) combining time/corner, exact dish/game/move, 2nd stop walk, and budget/backup.
  * "description", "whatMakesItDifferent", "placeOverview": 1 vivid factual sentence max 16 words.
  * "detailedItinerary[*].stepDescription": 1 sharp action sentence naming the exact corner, dish, or mission.
  * "logicReasons": 3 crisp transparent logic proofs with factor names like "Route Geometry", "Budget Split", "Crowd Chemistry", or "Time & Weather Fit".
  * "backupVenueName" & "backupVenueReason": A real nearby plan-B spot within 5 minutes if Stop 1 is packed.
${combinedExcludes.length > 0 ? `- DO NOT REPEAT ANY OF THESE: ${combinedExcludes.join(' | ')}` : ''}
${liveWebResearchText ? `\nLIVE WEB SEARCH FINDINGS FOR "${fullArea}":\n${liveWebResearchText}\n` : ''}${osmContextText}

Return strictly 3 authentic, high-craft, location-grounded experiences for "${fullArea}".`;

    const schemaConfig = {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryLine: { type: Type.STRING },
          cards: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                comboSummary: { type: Type.STRING },
                comboPartA: { type: Type.STRING },
                comboPartB: { type: Type.STRING },
                placeOverview: { type: Type.STRING },
                whatMakesItDifferent: { type: Type.STRING },
                description: { type: Type.STRING },
                actionPointers: { type: Type.ARRAY, items: { type: Type.STRING } },
                category: { type: Type.STRING },
                location: { type: Type.STRING },
                exactVenue: { type: Type.STRING },
                exactAddress: { type: Type.STRING },
                backupVenueName: { type: Type.STRING },
                backupVenueReason: { type: Type.STRING },
                lat: { type: Type.NUMBER },
                lng: { type: Type.NUMBER },
                estimatedBudget: { type: Type.NUMBER },
                durationMinutes: { type: Type.NUMBER },
                isOffCampus: { type: Type.BOOLEAN },
                moodTags: { type: Type.ARRAY, items: { type: Type.STRING } },
                suggestedGameId: { type: Type.STRING },
                whyItFits: { type: Type.STRING },
                whatToDo: { type: Type.STRING },
                whatToOrder: { type: Type.STRING },
                insiderTip: { type: Type.STRING },
                transitTips: { type: Type.STRING },
                perPersonCost: { type: Type.NUMBER },
                groupTotalCost: { type: Type.NUMBER },
                costNote: { type: Type.STRING },
                surpriseClues: {
                  type: Type.OBJECT,
                  properties: {
                    directionHint: { type: Type.STRING },
                    neighborhoodHint: { type: Type.STRING },
                    commuteWarmup: { type: Type.STRING },
                    unlockPrompt: { type: Type.STRING },
                    encoreTwist: { type: Type.STRING },
                  },
                },
                detailedItinerary: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      time: { type: Type.STRING },
                      stepTitle: { type: Type.STRING },
                      stepDescription: { type: Type.STRING },
                    },
                    required: ['time', 'stepTitle', 'stepDescription'],
                  },
                },
                sideQuestChallenge: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    missions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    secretTask: { type: Type.STRING },
                  },
                  required: ['title', 'description', 'missions'],
                },
                starterTip: { type: Type.STRING },
                bestWindow: { type: Type.STRING },
                idealGroupSize: { type: Type.STRING },
                logicReasons: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      factor: { type: Type.STRING },
                      detail: { type: Type.STRING },
                    },
                    required: ['factor', 'detail'],
                  },
                },
              },
              required: [
                'title',
                'comboPartA',
                'comboPartB',
                'placeOverview',
                'whatMakesItDifferent',
                'description',
                'actionPointers',
                'category',
                'location',
                'exactVenue',
                'exactAddress',
                'estimatedBudget',
                'durationMinutes',
                'whyItFits',
                'whatToDo',
                'insiderTip',
                'detailedItinerary',
                'logicReasons',
              ],
            },
          },
        },
        required: ['summaryLine', 'cards'],
      },
    };

    for (const modelName of modelsToTry) {
      try {
        const resp = await Promise.race([
          ai.models.generateContent({
            model: modelName,
            contents: aiPrompt,
            config: schemaConfig,
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 14500)),
        ]);

        if (resp && resp.text) {
          const parsed = JSON.parse(resp.text);
          if (Array.isArray(parsed?.cards) && parsed.cards.length > 0) {
            const rawCards = parsed.cards.slice(0, 4);
            const usedPhotoUrls = new Set<string>();
            const mapped: AdaptiveRecommendationCard[] = [];
            for (let idx = 0; idx < rawCards.length; idx += 1) {
              const c = rawCards[idx];
              const cat = String(c.category || 'Social');
              const img = CATEGORY_DEFAULT_IMAGES[cat] || CATEGORY_DEFAULT_IMAGES.Cafes;
              const venueName = String(c.exactVenue || c.title || 'Selected Venue').slice(0, 95);
              const matchedSpot = liveOsmSpots.find(
                (s) =>
                  s.name.toLowerCase() === venueName.toLowerCase() ||
                  venueName.toLowerCase().includes(s.name.toLowerCase()) ||
                  s.name.toLowerCase().includes(venueName.toLowerCase())
              );

              let realLat: number | undefined = matchedSpot?.lat;
              let realLng: number | undefined = matchedSpot?.lng;
              let realAddr = matchedSpot?.address;

              if (typeof realLat !== 'number' || typeof realLng !== 'number') {
                const geoSpot = await geocodePlaceViaOsm(`${venueName} ${targetPlace} ${city}`);
                if (geoSpot) {
                  realLat = geoSpot.lat;
                  realLng = geoSpot.lng;
                  if (!realAddr) realAddr = geoSpot.label;
                }
              }
              if (typeof realLat !== 'number') {
                realLat =
                  typeof c.lat === 'number' && Number.isFinite(c.lat) && Math.abs(c.lat - (resolvedLat ?? 0)) < 0.25
                    ? c.lat
                    : resolvedLat;
              }
              if (typeof realLng !== 'number') {
                realLng =
                  typeof c.lng === 'number' && Number.isFinite(c.lng) && Math.abs(c.lng - (resolvedLng ?? 0)) < 0.25
                    ? c.lng
                    : resolvedLng;
              }

              const distKm =
                typeof resolvedLat === 'number' &&
                typeof resolvedLng === 'number' &&
                typeof realLat === 'number' &&
                typeof realLng === 'number'
                  ? Number(
                      calculateHaversineKm(
                        { lat: resolvedLat, lng: resolvedLng },
                        { lat: realLat, lng: realLng }
                      ).toFixed(2)
                    )
                  : null;

              const finalVenueName = matchedSpot ? matchedSpot.name : venueName;
              const venueAddr = realAddr || String(c.exactAddress || `${targetPlace}, ${city}`).slice(0, 140);
              const resolvedPhoto =
                (await resolveOnlineVenuePhoto(
                  finalVenueName,
                  city,
                  matchedSpot?.imageUrl,
                  realLat,
                  realLng,
                  usedPhotoUrls
                )) || img;
              const slug = String(finalVenueName || `idea-${idx}`)
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .slice(0, 48);
              const budgetNum =
                budgetCap === 0
                  ? 0
                  : Math.max(0, Math.min(budgetCap, Math.round(Number(c.estimatedBudget || c.perPersonCost) || 0)));

                const rawOverview =
                  typeof c.placeOverview === 'string' && c.placeOverview.trim()
                    ? c.placeOverview.trim().slice(0, 320)
                    : `${finalVenueName} is a local ${cat.toLowerCase()} spot in ${venueAddr}${
                        matchedSpot?.rating ? ` (${matchedSpot.rating.toFixed(1)}★)` : ''
                      } well suited for group outings and shared challenges.`;

                const rawClues =
                  c.surpriseClues && typeof c.surpriseClues === 'object'
                    ? {
                        directionHint: String(
                          c.surpriseClues.directionHint ||
                            `Head ~${distKm ?? 1.5} km from ${targetPlace} towards ${cat.toLowerCase()} terrain.`
                        ).slice(0, 180),
                        neighborhoodHint: String(
                          c.surpriseClues.neighborhoodHint ||
                            `Tucked around ${targetPlace} (${budgetNum === 0 ? 'Free entry' : `capped under ₹${budgetNum}/person`}).`
                        ).slice(0, 180),
                        commuteWarmup: String(
                          c.surpriseClues.commuteWarmup ||
                            'Everyone guesses the mystery spot type before stepping out!'
                        ).slice(0, 180),
                        unlockPrompt: String(
                          c.surpriseClues.unlockPrompt || `Tap when you arrive near ${targetPlace} to reveal the exact place.`
                        ).slice(0, 160),
                        encoreTwist: String(
                          c.surpriseClues.encoreTwist || String(c.comboPartB || 'Unlock the Part 2 surprise trail once you finish Part 1!')
                        ).slice(0, 180),
                      }
                    : {
                        directionHint: `Head ~${distKm ?? 1.5} km from ${targetPlace} toward a lively ${cat.toLowerCase()} pocket.`,
                        neighborhoodHint: `Curated around ${targetPlace} within ₹${budgetNum}/person and ${durationMinutes} mins.`,
                        commuteWarmup: 'Place bets on the mystery vibe while heading there — keep navigation hidden.',
                        unlockPrompt: `Tap on arrival near ${targetPlace} to unveil the exact spot & missions.`,
                        encoreTwist: String(c.comboPartB || 'Follow a hidden side-lane detour after Part 1 wraps up.'),
                      };

                mapped.push({
                  id: `ai-loc-${Date.now()}-${idx}`,
                  suggestionKey: `ai-${experienceFormat}-${slug}-${idx}`,
                  title: String(c.title || finalVenueName).slice(0, 95),
                  comboSummary: String(c.comboSummary || `${cat} · ${finalVenueName}`).slice(0, 90),
                  comboPartA: String(c.comboPartA || finalVenueName).slice(0, 120),
                  comboPartB: String(c.comboPartB || 'Paired with an interactive local twist').slice(0, 120),
                  venuePerkLabel: idx === 0 && partnerPerkHint ? partnerPerkHint : undefined,
                  placeOverview: rawOverview,
                  whatMakesItDifferent:
                    typeof c.whatMakesItDifferent === 'string' && c.whatMakesItDifferent.trim()
                      ? c.whatMakesItDifferent.trim().slice(0, 200)
                      : undefined,
                  experienceLens,
                  experienceFormat,
                  priceConfidence: 'estimated',
                  bookingStatus: 'suggested_unconfirmed',
                  backupVenue:
                    typeof c.backupVenueName === 'string' && c.backupVenueName.trim()
                      ? {
                          name: c.backupVenueName.trim().slice(0, 80),
                          address: venueAddr,
                          category: cat,
                          reason:
                            typeof c.backupVenueReason === 'string' && c.backupVenueReason.trim()
                              ? c.backupVenueReason.trim().slice(0, 180)
                              : `Reliable nearby alternative if ${finalVenueName} has a wait.`,
                          estimatedBudget: budgetNum,
                          openNow: null,
                        }
                      : undefined,
                  surpriseClues: rawClues,
                  description: String(c.description || '').slice(0, 320),
                  category: cat,
                  location: venueAddr,
                  exactVenue: finalVenueName,
                  exactAddress: venueAddr,
                  lat: realLat,
                  lng: realLng,
                  distanceKm: distKm,
                  verifiedSourceLabel: matchedSpot?.sourceLabel || (webSources.length > 0 ? 'Web Grounded' : 'Live Map'),
                  venueRating: matchedSpot?.rating ?? null,
                  openNow: matchedSpot?.openNow ?? null,
                  suggestedGameId: typeof c.suggestedGameId === 'string' && c.suggestedGameId.trim() ? c.suggestedGameId.trim() : 'imposter',
                  webSources: webSources.length > 0 ? webSources : undefined,
                  estimatedBudget: budgetNum,
                  durationMinutes: Math.max(20, Math.min(240, Number(c.durationMinutes) || durationMinutes)),
                  suggestedTimeSlot: scheduleWin.slotType,
                  scheduleMode: scheduleWin.mode,
                  isOffCampus: Boolean(c.isOffCampus),
                  moodTags: Array.isArray(c.moodTags) ? c.moodTags.slice(0, 4).map(String) : ['this-plus-that', 'social'],
                  whyItFits: String(c.whyItFits || `Tailored for ${fullArea}`).slice(0, 200),
                  whatToDo: String(c.whatToDo || 'Meet up, complete Part 1, then pivot smoothly into Part 2 together.').slice(0, 300),
                  whatToOrder: c.whatToOrder ? String(c.whatToOrder).slice(0, 160) : undefined,
                  insiderTip: String(c.insiderTip || c.starterTip || 'Arrive 10 minutes early to grab the best spot.').slice(0, 160),
                  transitTips: String(c.transitTips || 'Accessible via local transit, cab or short walk.').slice(0, 140),
                  travelRequirement: String(c.transitTips || 'Walk or 5-min local commute').slice(0, 140),
                  sideQuestChallenge:
                    c.sideQuestChallenge && typeof c.sideQuestChallenge.title === 'string'
                      ? {
                          title: String(c.sideQuestChallenge.title).slice(0, 90),
                          description: String(c.sideQuestChallenge.description || '').slice(0, 220),
                          missions: Array.isArray(c.sideQuestChallenge.missions)
                            ? c.sideQuestChallenge.missions.slice(0, 4).map(String)
                            : ['Explore together', 'Complete the twist', 'Snap a memory'],
                          secretTask: c.sideQuestChallenge.secretTask ? String(c.sideQuestChallenge.secretTask).slice(0, 160) : undefined,
                        }
                      : mode === 'just_me' || groupCount === 1
                      ? {
                          title: `${finalVenueName} Solo Observation`,
                          description: 'A mindful sensory challenge for your solo recharge.',
                          missions: [
                            'Find a cozy counter or corner nook with great natural light',
                            'Keep phone tucked away for the first 15 minutes of people-watching',
                            'Capture 1 unexpected design or menu detail',
                          ],
                          secretTask: 'Listen to one new album track while heading back.',
                        }
                      : mode === 'meet_people'
                      ? {
                          title: `${finalVenueName} Social Connector Challenge`,
                          description: 'Zero-pressure icebreakers to connect with like-minded locals.',
                          missions: [
                            'Ask someone nearby for their favorite recommendation',
                            'Join a communal table, board, or open seating section',
                            'Learn one surprising hobby or project someone in the room is into',
                          ],
                          secretTask: 'Compliment the host or barista on the playlist.',
                        }
                      : {
                          title: `${finalVenueName} Squad Mission`,
                          description: 'Turn this spot into a playful real-world challenge.',
                          missions: [
                            `Spot one hidden detail or signature pick at ${finalVenueName}`,
                            'Keep phones pocketed for the first 15 minutes',
                            'Capture a group memory photo before wrapping up',
                          ],
                          secretTask: 'Swap playlists or recommendations on the walk back.',
                        },
                  costBreakdown: {
                    perPerson: budgetNum,
                    groupTotal: Math.max(budgetNum, Math.round(Number(c.groupTotalCost) || budgetNum * groupCount)),
                    note: c.costNote ? String(c.costNote).slice(0, 120) : `Estimated ~₹${budgetNum} per person`,
                  },
                  detailedItinerary:
                    Array.isArray(c.detailedItinerary) && c.detailedItinerary.length > 0
                      ? c.detailedItinerary.slice(0, 5).map((step: any) => ({
                          time: String(step.time || scheduleWin.windowLabel),
                          stepTitle: String(step.stepTitle || 'Activity'),
                          stepDescription: String(step.stepDescription || ''),
                        }))
                      : [
                          {
                            time: scheduleWin.windowLabel.split('·')[1]?.trim() || 'Start',
                            stepTitle: `Part 1 · ${String(c.comboPartA || finalVenueName)}`,
                            stepDescription: `Meet at ${finalVenueName} and dive straight into the first activity.`,
                          },
                        ],
                  actionPointers:
                    Array.isArray(c.actionPointers) && c.actionPointers.length > 0
                      ? c.actionPointers
                          .filter((p: unknown): p is string => typeof p === 'string' && p.trim().length > 0)
                          .slice(0, 4)
                          .map((p: string) => p.trim().slice(0, 120))
                      : [
                          `Start: ${scheduleWin.windowLabel.split('·')[1]?.trim() || 'Meet'} at ${finalVenueName}`,
                          c.whatToOrder
                            ? `Do/Order: ${String(c.whatToOrder).slice(0, 80)}`
                            : `Do: ${String(c.comboPartA || finalVenueName).slice(0, 80)}`,
                          `Next: ${String(c.comboPartB || 'Wrap up nearby').slice(0, 80)}`,
                          `Spend: ${budgetNum === 0 ? 'Free' : `~₹${budgetNum}/person`}`,
                        ],
                  googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${finalVenueName}, ${venueAddr}`
                  )}`,
                  logicReasons:
                    Array.isArray(c.logicReasons) && c.logicReasons.length > 0
                      ? c.logicReasons.slice(0, 3).map((lr: any) => ({
                          factor: String(lr.factor || 'Fit'),
                          detail: String(lr.detail || ''),
                        }))
                      : [
                          { factor: 'Real Venue', detail: `${finalVenueName} (${venueAddr})` },
                          { factor: 'Time & Pacing', detail: `${scheduleWin.windowLabel} · ${durationMinutes}m` },
                          { factor: 'Budget Transparency', detail: budgetNum === 0 ? 'Free route' : `Estimated ₹${budgetNum}/person` },
                        ],
                  imageUrl: resolvedPhoto,
                  starterTip: String(c.starterTip || c.insiderTip || 'Show up together and keep it light.').slice(0, 140),
                  bestWindow: scheduleWin.windowLabel,
                  idealGroupSize: String(
                    c.idealGroupSize ||
                      (mode === 'just_me' || groupCount === 1
                        ? '1 person (Solo)'
                        : mode === 'meet_people'
                        ? 'Open mixer · 1-4'
                        : `${groupCount} people`)
                  ),
                  source: matchedSpot ? 'google_place' : 'ai_custom',
                });
            }

            // Supplement with grounded local combo candidates if fewer than 3 feasible cards remain after constraint validation
            let candidatePool = dedupeByNormalizedKey(mapped, (item) => item.exactVenue || item.title);
            if (candidatePool.length < 3) {
              const supplement = buildPersonalizedComboCards({
                userId,
                userName: meName,
                locality: targetPlace,
                city,
                originLat: resolvedLat,
                originLng: resolvedLng,
                mode,
                mood: effectiveMood,
                vibe,
                craving,
                experienceLens,
                experienceFormat,
                unexpectedOnly,
                scheduleMode,
                localHour,
                localMinute,
                durationMinutes,
                interests: myInterests,
                foodPreferences: myFoodPrefs,
                personalityTraits: myPersonalityTraits,
                socialEnergy: myEnergy === 'introverted' || myEnergy === 'extroverted' ? myEnergy : 'balanced',
                competitiveVsRelaxed:
                  myCompetitiveStyle === 'competitive' || myCompetitiveStyle === 'relaxed' ? myCompetitiveStyle : 'balanced',
                spontaneousVsPlanned:
                  mySpontaneousStyle === 'spontaneous' || mySpontaneousStyle === 'planned' ? mySpontaneousStyle : 'balanced',
                budgetMax: budgetCap,
                companionNames,
                companionTraitsSummary: companionSummary,
                promptText: intentPrompt,
                isRainy,
                radiusKm,
                companionMoods,
                lovedTitles,
                rejectedTitles,
                excludedCategories: normalizedExCats,
                pastActivities,
                liveSpots: fallbackPoolSeeds,
                partnerPerkHint,
                seedOffset: combinedExcludes.length,
                variationSeed,
                excludeTitles: combinedExcludes,
              });
              candidatePool = dedupeByNormalizedKey([...candidatePool, ...supplement], (item) => item.exactVenue || item.title);
            }

            const validated = enforceConstraintsAndRank(
              candidatePool,
              {
                budgetMax: budgetCap,
                durationMaxMinutes: durationMinutes,
                radiusKm,
                excludedCategories: normalizedExCats,
                indoorOutdoor,
                groupSize: groupCount,
                interests: myInterests,
                mood: effectiveMood,
                recentlyShownOrRejected: [...pastActivities, ...combinedExcludes],
              },
              fallbackPoolSeeds,
              experienceFormat
            );

            const cleanMapped = await enrichCardsWithOsrmRouting(resolvedLat, resolvedLng, targetPlace, validated.cards.slice(0, 3));

            const summaryText =
              typeof parsed.summaryLine === 'string' && parsed.summaryLine.trim()
                ? parsed.summaryLine.trim()
                : synthesizeAiCuratorReason({
                    locality: targetPlace,
                    scheduleWindow: scheduleWin,
                    budgetPerPerson: budgetCap,
                    durationMinutes,
                    vibeLabel: effectiveMood,
                    companyLabel,
                    realVenueNames: cleanMapped.map((m) => m.exactVenue || m.title),
                    isRainy,
                  });

            const aiPayload = {
              cards: cleanMapped,
              summaryLine: summaryText,
              source: 'gemini' as const,
              limitationNotice: validated.limitationNotice,
              webSources: webSources.length > 0 ? webSources : undefined,
            };
            adaptiveAiRecsCache.set(cacheKey, aiPayload);
            return { ...aiPayload, aiReasoning: summaryText };
          }
        }
      } catch (err) {
        logGeminiFailureOnce('location-recs', modelName, err);
      }
    }
  }

  const quotaLimited = geminiQuotaGuard.isAnyModelOnCooldown(candidateModels);
  const personalizedFallbackCards = buildPersonalizedComboCards({
    userId,
    userName: meName,
    locality: targetPlace,
    city,
    originLat: resolvedLat,
    originLng: resolvedLng,
    mode,
    mood: effectiveMood,
    vibe,
    craving,
    experienceLens,
    experienceFormat,
    unexpectedOnly,
    scheduleMode,
    localHour,
    localMinute,
    durationMinutes,
    interests: myInterests,
    foodPreferences: myFoodPrefs,
    personalityTraits: myPersonalityTraits,
    socialEnergy: myEnergy === 'introverted' || myEnergy === 'extroverted' ? myEnergy : 'balanced',
    competitiveVsRelaxed:
      myCompetitiveStyle === 'competitive' || myCompetitiveStyle === 'relaxed' ? myCompetitiveStyle : 'balanced',
    spontaneousVsPlanned:
      mySpontaneousStyle === 'spontaneous' || mySpontaneousStyle === 'planned' ? mySpontaneousStyle : 'balanced',
    budgetMax: budgetCap,
    companionNames,
    companionTraitsSummary: companionSummary,
    promptText: intentPrompt,
    isRainy,
    radiusKm,
    companionMoods,
    lovedTitles,
    rejectedTitles,
    excludedCategories: normalizedExCats,
    pastActivities,
    liveSpots: fallbackPoolSeeds,
    partnerPerkHint,
    seedOffset: combinedExcludes.length,
    variationSeed,
    excludeTitles: combinedExcludes,
  });

  const validatedFallback = enforceConstraintsAndRank(
    dedupeByNormalizedKey(personalizedFallbackCards, (c) => c.exactVenue || c.title),
    {
      budgetMax: budgetCap,
      durationMaxMinutes: durationMinutes,
      radiusKm,
      excludedCategories: normalizedExCats,
      indoorOutdoor,
      groupSize: groupCount,
      interests: myInterests,
      mood: effectiveMood,
      recentlyShownOrRejected: [...pastActivities, ...combinedExcludes],
    },
    fallbackPoolSeeds,
    experienceFormat
  );

  const baseThree = validatedFallback.cards.slice(0, 3);
  const usedFallbackPhotos = new Set<string>();
  const photoCards = [];
  for (const card of baseThree) {
    const online = await resolveOnlineVenuePhoto(
      card.exactVenue || card.title,
      city,
      card.imageUrl,
      card.lat,
      card.lng,
      usedFallbackPhotos
    );
    photoCards.push(online ? { ...card, imageUrl: online } : card);
  }
  const finalCards = await enrichCardsWithOsrmRouting(resolvedLat, resolvedLng, targetPlace, photoCards);
  const aiReasoning = synthesizeAiCuratorReason({
    locality: targetPlace,
    scheduleWindow: scheduleWin,
    budgetPerPerson: budgetCap,
    durationMinutes,
    vibeLabel: effectiveMood || vibe.replace(/_/g, ' '),
    companyLabel,
    realVenueNames: finalCards.map((c) => c.exactVenue || c.title),
    isRainy,
  });

  return {
    cards: finalCards,
    summaryLine: aiReasoning,
    aiReasoning,
    source: liveOsmSpots.length > 0 ? 'live_places' : 'fallback',
    limitationNotice: validatedFallback.limitationNotice,
    aiNotice: quotaLimited
      ? `Showing grounded local spots around ${fullArea} tailored to "${effectiveMood}".`
      : undefined,
  };
}

app.post('/api/recommendations/adaptive', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const profile = await getOrCreateSocialProfile(me.id);
    const rawMode =
      req.body?.mode === 'with_people' || req.body?.mode === 'meet_people'
        ? req.body.mode
        : 'just_me';
    const rawMood = typeof req.body?.mood === 'string' && req.body.mood.trim() ? req.body.mood.trim().slice(0, 40) : 'Bored';
    const intentPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 240) : '';
    let vibe = typeof req.body?.vibe === 'string' && req.body.vibe.trim() ? req.body.vibe.trim().slice(0, 50) : 'food_crawl';
    const craving = typeof req.body?.craving === 'string' ? req.body.craving.trim().slice(0, 60) : '';
    const experienceLens: ExperienceLens =
      req.body?.experienceLens === 'anti_plan' ||
      req.body?.experienceLens === 'local_secrets' ||
      req.body?.experienceLens === 'surprise'
        ? req.body.experienceLens
        : 'curated';
    const validFormats: ExperienceFormat[] = [
      'curated',
      'mystery_meetup',
      'city_quest',
      'random_roulette',
      'break_the_ice',
      'anti_plan',
      'local_secrets',
      'surprise',
    ];
    let experienceFormat: ExperienceFormat = validFormats.includes(req.body?.experienceFormat)
      ? req.body.experienceFormat
      : (experienceLens as ExperienceFormat);
    const unexpectedOnly = req.body?.unexpectedOnly !== false;
    let scheduleMode: ScheduleMode =
      req.body?.scheduleMode === 'later_today' ||
      req.body?.scheduleMode === 'tonight' ||
      req.body?.scheduleMode === 'weekend'
        ? req.body.scheduleMode
        : 'now';
    const localHour =
      typeof req.body?.localHour === 'number' && Number.isFinite(req.body.localHour)
        ? Math.max(0, Math.min(23, Math.floor(req.body.localHour)))
        : new Date().getHours();
    const localMinute =
      typeof req.body?.localMinute === 'number' && Number.isFinite(req.body.localMinute)
        ? Math.max(0, Math.min(59, Math.floor(req.body.localMinute)))
        : new Date().getMinutes();
    let durationMinutes =
      typeof req.body?.durationMinutes === 'number' && Number.isFinite(req.body.durationMinutes)
        ? Math.max(30, Math.min(360, Math.round(req.body.durationMinutes)))
        : 90;
    let requestedBudget =
      typeof req.body?.budgetMax === 'number' && Number.isFinite(req.body.budgetMax)
        ? Math.max(0, Math.min(5000, Math.round(req.body.budgetMax)))
        : profile.preferredSpendingMax || me.budgetPreference || 300;

    const groupId = req.body?.groupId ? Number(req.body.groupId) : null;
    const friendIds = Array.isArray(req.body?.friendIds)
      ? req.body.friendIds.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
      : [];
    let excludeTitles = Array.isArray(req.body?.excludeTitles)
      ? req.body.excludeTitles.filter((t: unknown): t is string => typeof t === 'string').slice(0, 24)
      : [];
    let excludedCategories = Array.isArray(req.body?.excludedCategories)
      ? req.body.excludedCategories.filter((t: unknown): t is string => typeof t === 'string').slice(0, 12)
      : [];
    const variationSeed =
      typeof req.body?.variationSeed === 'number' && Number.isFinite(req.body.variationSeed)
        ? Math.max(0, Math.min(1000000, Math.floor(req.body.variationSeed)))
        : 0;

    const reqLoc =
      req.body?.locationContext && typeof req.body.locationContext === 'object'
        ? req.body.locationContext
        : {};
    let city =
      typeof reqLoc.city === 'string' && reqLoc.city.trim()
        ? reqLoc.city.trim().slice(0, 80)
        : me.locationCity || 'Delhi NCR';
    let locality =
      typeof reqLoc.locality === 'string' && reqLoc.locality.trim()
        ? reqLoc.locality.trim().slice(0, 90)
        : me.locationLocality || city;
    const spotName =
      typeof reqLoc.spotName === 'string' && reqLoc.spotName.trim()
        ? reqLoc.spotName.trim().slice(0, 90)
        : undefined;

    const acceptedFriendIds = await getAcceptedFriendIdsSet(me.id);
    const safeFriendIds = friendIds.filter((fid: number) => acceptedFriendIds.has(fid));
    const todayStr = new Date().toISOString().slice(0, 10);
    let radiusKm =
      typeof reqLoc.radiusKm === 'number' && Number.isFinite(reqLoc.radiusKm)
        ? Math.max(1, Math.min(35, Math.round(reqLoc.radiusKm)))
        : 8;
    let indoorOutdoor: 'any' | 'indoor' | 'outdoor' =
      req.body?.indoorOutdoor === 'indoor' || req.body?.indoorOutdoor === 'outdoor'
        ? req.body.indoorOutdoor
        : 'any';

    let reqLat = typeof reqLoc.lat === 'number' && Number.isFinite(reqLoc.lat) ? reqLoc.lat : me.locationLat ?? undefined;
    let reqLng = typeof reqLoc.lng === 'number' && Number.isFinite(reqLoc.lng) ? reqLoc.lng : me.locationLng ?? undefined;

    // Parse natural language intent if prompt supplied
    const parsedIntent: ParsedPlanningIntent = parsePlanningIntent(intentPrompt, {
      budgetMax: typeof req.body?.budgetMax === 'number' ? req.body.budgetMax : null,
      durationMinutes: typeof req.body?.durationMinutes === 'number' ? req.body.durationMinutes : null,
      scheduleMode,
      mood: rawMood,
    });

    // Smart Gemini + Geocode Location Auto-Switch when user's prompt names a place/area
    let targetLocQuery = parsedIntent.targetLocationQuery || null;
    if (!targetLocQuery && intentPrompt.trim().length >= 6) {
      const aiLocClient = getGeminiClient();
      const locModels = aiLocClient ? geminiQuotaGuard.filterAvailableModels(['gemini-4-hydrogen']) : [];
      if (aiLocClient && locModels.length > 0 && /\b(go|went|plan|visit|meet|head|explore|near|around|in|at|to)\b/i.test(intentPrompt)) {
        try {
          const locResp = await Promise.race([
            aiLocClient.models.generateContent({
              model: locModels[0],
              contents: `Extract ONLY a real neighborhood, area, landmark, or city explicitly mentioned in this user text, or empty string if none: "${intentPrompt}"`,
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    placeQuery: { type: Type.STRING },
                  },
                  required: ['placeQuery'],
                },
              },
            }),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 2200)),
          ]);
          if (locResp && locResp.text) {
            const parsedLoc = JSON.parse(locResp.text);
            if (typeof parsedLoc?.placeQuery === 'string' && parsedLoc.placeQuery.trim().length >= 3) {
              targetLocQuery = parsedLoc.placeQuery.trim().slice(0, 60);
              parsedIntent.targetLocationQuery = targetLocQuery;
              if (!parsedIntent.understoodChips.some((c) => c.startsWith('Area:'))) {
                parsedIntent.understoodChips.push(`Area: ${targetLocQuery}`);
              }
            }
          }
        } catch {
          // Deterministic regex fallback remains active
        }
      }
    }

    if (
      targetLocQuery &&
      targetLocQuery.toLowerCase() !== locality.toLowerCase() &&
      targetLocQuery.toLowerCase() !== city.toLowerCase()
    ) {
      const geo = await geocodePlaceViaOsm(targetLocQuery);
      if (geo) {
        city = geo.city || geo.locality;
        locality = geo.locality || targetLocQuery;
        reqLat = geo.lat;
        reqLng = geo.lng;
        const resolvedObj = {
          city,
          locality,
          label: geo.label || `${locality}, ${city}`,
          lat: geo.lat,
          lng: geo.lng,
          source: 'search' as const,
        };
        parsedIntent.resolvedLocation = resolvedObj;
        await db
          .update(users)
          .set({
            locationCity: city,
            locationLocality: locality,
            locationLabel: resolvedObj.label.slice(0, 140),
            locationLat: geo.lat,
            locationLng: geo.lng,
            locationSource: 'search',
          })
          .where(eq(users.id, me.id))
          .catch(() => {});
      }
    }

    if (parsedIntent.budgetMax !== null) requestedBudget = parsedIntent.budgetMax;
    if (parsedIntent.durationMinutes !== null) durationMinutes = parsedIntent.durationMinutes;
    if (parsedIntent.scheduleMode !== null) scheduleMode = parsedIntent.scheduleMode;
    if (parsedIntent.indoorOutdoor !== null) indoorOutdoor = parsedIntent.indoorOutdoor;
    if (parsedIntent.desiredVibe) vibe = parsedIntent.desiredVibe;
    if (parsedIntent.desiredFormat && !req.body?.experienceFormat) {
      experienceFormat = parsedIntent.desiredFormat;
    }
    if (parsedIntent.excludedCategories.length > 0) {
      excludedCategories = Array.from(new Set([...excludedCategories, ...parsedIntent.excludedCategories]));
    }

    // Apply guided regeneration modifier if present
    const validRefinements: RegenerateRefinement[] = [
      'less_expensive',
      'more_adventurous',
      'closer_to_us',
      'no_restaurants',
      'never_done',
    ];
    const refinement = validRefinements.includes(req.body?.refinement) ? (req.body.refinement as RegenerateRefinement) : null;
    if (refinement) {
      const refined = applyRegenerateRefinement(
        {
          budgetMax: requestedBudget,
          radiusKm,
          durationMinutes,
          excludedCategories,
          experienceFormat,
          excludeTitles,
        },
        Array.isArray(req.body?.shownTitles) ? req.body.shownTitles.map(String) : [],
        refinement
      );
      requestedBudget = refined.budgetMax;
      radiusKm = refined.radiusKm;
      excludedCategories = refined.excludedCategories;
      experienceFormat = refined.experienceFormat;
      excludeTitles = refined.excludeTitles;
    }

    let mode: 'with_people' | 'meet_people' | 'just_me' = rawMode;
    if (parsedIntent.groupSize === 1 && !groupId && safeFriendIds.length === 0) {
      mode = 'just_me';
    } else if (parsedIntent.groupSize !== null && parsedIntent.groupSize >= 2 && mode === 'just_me') {
      mode = 'with_people';
    }

    const [
      friendUsers,
      friendIntRows,
      friendProfilesRows,
      activePartners,
      feedbackRows,
      recentActRows,
    ] = await Promise.all([
      safeFriendIds.length ? db.select().from(users).where(inArray(users.id, safeFriendIds)) : Promise.resolve([]),
      safeFriendIds.length
        ? db.select().from(userInterests).where(inArray(userInterests.userId, safeFriendIds))
        : Promise.resolve([]),
      safeFriendIds.length
        ? db.select().from(userSocialProfiles).where(inArray(userSocialProfiles.userId, safeFriendIds))
        : Promise.resolve([]),
      db.select().from(partnerOffers).where(eq(partnerOffers.isActive, true)).limit(6),
      db
        .select()
        .from(recommendationFeedback)
        .where(eq(recommendationFeedback.userId, me.id))
        .orderBy(desc(recommendationFeedback.createdAt))
        .limit(24),
      db.select().from(activities).orderBy(desc(activities.createdAt)).limit(15),
    ]);

    const lovedTitles = feedbackRows
      .filter((f) => f.reason === 'loved')
      .map((f) => f.title)
      .slice(0, 6);
    const rejectedTitles = feedbackRows
      .filter((f) => f.reason !== 'loved')
      .map((f) => f.title)
      .slice(0, 10);
    const pastActivities = recentActRows
      .filter((a) => a.organiserId === me.id || (groupId && a.groupId === groupId))
      .map((a) => a.title)
      .slice(0, 6);

    const friendProfMap = new Map(friendProfilesRows.map((fp) => [fp.userId, fp]));

    const matchedOffer = activePartners.find(
      (p) =>
        p.location.toLowerCase().includes(city.toLowerCase()) ||
        p.location.toLowerCase().includes(locality.toLowerCase())
    ) || activePartners[0];
    const partnerPerkHint = matchedOffer ? `${matchedOffer.partnerName}: ${matchedOffer.discountText}` : undefined;

    const companionNames: string[] = [];
    const companionDetails: string[] = [];
    const companionMoods: string[] = [];
    const compromiseMembers: GroupCompromiseMember[] = [
      {
        userId: me.id,
        name: me.name.split(' ')[0],
        mood: rawMood,
        budgetMax: requestedBudget,
        interests: profile.interests,
        dislikes: rejectedTitles.slice(0, 4),
        dealbreakers: excludedCategories,
        indoorOutdoor,
      },
    ];

    const moodUserIds = new Set<number>([me.id, ...safeFriendIds]);
    let groupRowForAi: any = null;
    let groupMemUserIds: number[] = [];
    if (groupId) {
      const [gRow] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
      if (gRow) {
        groupRowForAi = gRow;
        const gMemRows = await db
          .select()
          .from(groupMemberships)
          .where(and(eq(groupMemberships.groupId, gRow.id), eq(groupMemberships.status, 'active')));
        groupMemUserIds = gMemRows.map((m) => m.userId).filter((id) => id !== me.id);
        for (const gid of groupMemUserIds) moodUserIds.add(gid);
      }
    }

    const moodRows = moodUserIds.size
      ? await db
          .select()
          .from(dailyMoodCheckins)
          .where(and(eq(dailyMoodCheckins.date, todayStr), inArray(dailyMoodCheckins.userId, Array.from(moodUserIds))))
      : [];
    const todayMoodMap = new Map<number, string>(moodRows.map((r) => [r.userId, r.mood]));

    for (const fu of friendUsers) {
      const first = fu.name.split(' ')[0];
      if (!companionNames.includes(first)) companionNames.push(first);
      const fInts = friendIntRows
        .filter((i) => i.userId === fu.id)
        .map((i) => i.interest)
        .slice(0, 4);
      const fp = friendProfMap.get(fu.id);
      const fMood = todayMoodMap.get(fu.id);
      if (fMood && !companionMoods.includes(fMood)) companionMoods.push(fMood);
      compromiseMembers.push({
        userId: fu.id,
        name: first,
        mood: fMood,
        budgetMax: fp?.preferredSpendingMax ?? fu.budgetPreference ?? null,
        interests: fInts,
        dislikes: fp?.rejectedActivities?.slice(0, 3) ?? [],
      });
      const traitDesc = [
        fMood ? `mood: ${fMood}` : '',
        fInts.length ? `likes ${fInts.join(', ')}` : 'open to spontaneous spots',
        fp?.socialEnergy ? `${fp.socialEnergy} energy` : '',
        fp?.competitiveVsRelaxed && fp.competitiveVsRelaxed !== 'balanced' ? `${fp.competitiveVsRelaxed}` : '',
        fp?.foodPreferences?.length ? `eats ${fp.foodPreferences.slice(0, 2).join('/')}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      companionDetails.push(`${first} (${traitDesc})`);
    }

    if (groupRowForAi) {
      if (groupMemUserIds.length > 0) {
        const [gUsers, gInts, gProfs] = await Promise.all([
          db.select().from(users).where(inArray(users.id, groupMemUserIds)),
          db.select().from(userInterests).where(inArray(userInterests.userId, groupMemUserIds)),
          db.select().from(userSocialProfiles).where(inArray(userSocialProfiles.userId, groupMemUserIds)),
        ]);
        const gProfMap = new Map(gProfs.map((p) => [p.userId, p]));
        for (const gu of gUsers.slice(0, 6)) {
          const first = gu.name.split(' ')[0];
          if (!companionNames.includes(first)) companionNames.push(first);
          const uInts = gInts
            .filter((i) => i.userId === gu.id)
            .map((i) => i.interest)
            .slice(0, 3);
          const gp = gProfMap.get(gu.id);
          const gMood = todayMoodMap.get(gu.id);
          if (gMood && !companionMoods.includes(gMood)) companionMoods.push(gMood);
          compromiseMembers.push({
            userId: gu.id,
            name: first,
            mood: gMood,
            budgetMax: gp?.preferredSpendingMax ?? gu.budgetPreference ?? null,
            interests: uInts,
          });
          const traitDesc = [
            gMood ? `feeling ${gMood}` : '',
            uInts.length ? `likes ${uInts.join(', ')}` : 'open vibe',
            gp?.socialEnergy ? `${gp.socialEnergy}` : '',
            gp?.competitiveVsRelaxed && gp.competitiveVsRelaxed !== 'balanced' ? `${gp.competitiveVsRelaxed}` : '',
          ]
            .filter(Boolean)
            .join(', ');
          companionDetails.push(`${first} (${traitDesc})`);
        }
      }
      if (groupRowForAi.defaultMood && !companionMoods.includes(groupRowForAi.defaultMood)) {
        companionMoods.push(groupRowForAi.defaultMood);
      }
      if (groupRowForAi.sharedInterests?.length) {
        companionDetails.unshift(`Squad "${groupRowForAi.name}" shared vibe: ${groupRowForAi.sharedInterests.join(', ')}`);
      }
    }

    // Merge explicit consensus member constraints passed from "Let's decide together"
    if (Array.isArray(req.body?.groupMembers)) {
      for (const gm of req.body.groupMembers.slice(0, 8)) {
        if (!gm || typeof gm.name !== 'string') continue;
        compromiseMembers.push({
          userId: typeof gm.userId === 'number' ? gm.userId : undefined,
          name: gm.name.trim().slice(0, 40),
          mood: typeof gm.mood === 'string' ? gm.mood.trim().slice(0, 40) : undefined,
          budgetMax: typeof gm.budgetMax === 'number' && Number.isFinite(gm.budgetMax) ? gm.budgetMax : null,
          interests: Array.isArray(gm.interests) ? gm.interests.map(String).slice(0, 5) : [],
          dealbreakers: Array.isArray(gm.dealbreakers) ? gm.dealbreakers.map(String).slice(0, 5) : [],
          indoorOutdoor: gm.indoorOutdoor === 'indoor' || gm.indoorOutdoor === 'outdoor' ? gm.indoorOutdoor : 'any',
        });
      }
    }

    let groupCompromise: GroupCompromiseReport | null = null;
    if (compromiseMembers.length >= 2 || mode === 'with_people') {
      groupCompromise = resolveGroupCompromise(compromiseMembers);
      if (groupCompromise.effectiveBudgetCap !== null) {
        requestedBudget = Math.min(requestedBudget, groupCompromise.effectiveBudgetCap);
      }
      if (groupCompromise.hardExclusions.length > 0) {
        excludedCategories = Array.from(new Set([...excludedCategories, ...groupCompromise.hardExclusions]));
      }
      if (groupCompromise.requiredSetting !== 'any' && indoorOutdoor === 'any') {
        indoorOutdoor = groupCompromise.requiredSetting;
      }
    }

    const weatherSnap =
      typeof reqLat === 'number' && typeof reqLng === 'number'
        ? weatherCache.get(`${reqLat.toFixed(2)},${reqLng.toFixed(2)}`)?.data ?? null
        : null;

    const aiResult = await generateLocationAiRecommendations({
      userId: me.id,
      meName: me.name,
      myInterests: profile.interests,
      myEnergy: profile.socialEnergy,
      myFoodPrefs: profile.foodPreferences,
      myCompetitiveStyle: profile.competitiveVsRelaxed,
      mySpontaneousStyle: profile.spontaneousVsPlanned,
      myPersonalityTraits: profile.personalityTraits,
      budgetCap: requestedBudget,
      mode,
      mood: rawMood,
      intentPrompt,
      vibe,
      craving,
      experienceLens,
      experienceFormat,
      excludedCategories,
      groupCompromiseSummary: groupCompromise ? `${groupCompromise.conflictSummary} ${groupCompromise.compromiseStrategy}` : '',
      groupCountOverride: parsedIntent.groupSize,
      unexpectedOnly,
      scheduleMode,
      localHour,
      localMinute,
      durationMinutes,
      radiusKm,
      indoorOutdoor,
      city,
      locality,
      lat: reqLat,
      lng: reqLng,
      spotName,
      companionSummary: companionDetails.join(' | '),
      companionNames,
      companionMoods,
      lovedTitles,
      rejectedTitles,
      pastActivities,
      excludeTitles,
      variationSeed,
      isRainy: weatherSnap?.isRainy,
      weatherLabel: weatherSnap ? `${weatherSnap.conditionLabel}, ${weatherSnap.temperatureC}°C` : undefined,
      partnerPerkHint,
    });

    res.json({
      cards: aiResult.cards.slice(0, 3),
      summaryLine: aiResult.summaryLine,
      aiReasoning: aiResult.aiReasoning,
      mode,
      source: aiResult.source,
      parsedIntent,
      resolvedLocation: parsedIntent.resolvedLocation ?? null,
      groupCompromise,
      limitationNotice: aiResult.limitationNotice ?? null,
      aiNotice: aiResult.aiNotice,
      webSources: aiResult.webSources,
    });
  } catch (err) {
    console.error('Adaptive recommendations error:', err);
    res.status(500).json({ error: 'Could not compute adaptive recommendations' });
  }
});

// ============================================================================
// THE SOCIALISE NEGOTIATOR — Swap only the conflicted part of an itinerary
// ============================================================================
app.post('/api/ai/negotiate-plan', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const card = req.body?.card as AdaptiveRecommendationCard | undefined;
    const objection = typeof req.body?.objection === 'string' ? req.body.objection.trim().slice(0, 200) : '';
    const locality = typeof req.body?.locality === 'string' && req.body.locality.trim()
      ? req.body.locality.trim().slice(0, 80)
      : card?.location?.split(',')[0]?.trim() || 'Delhi NCR';
    const city = typeof req.body?.city === 'string' && req.body.city.trim() ? req.body.city.trim().slice(0, 80) : locality;

    if (!card || !card.title || !objection) {
      return res.status(400).json({ error: 'Both card and objection text are required.' });
    }

    const lat = typeof req.body?.lat === 'number' ? req.body.lat : card.lat;
    const lng = typeof req.body?.lng === 'number' ? req.body.lng : card.lng;
    const liveSpots = await fetchLiveOsmLocalSpots(lat, lng, locality, 'now', card.category || 'social', city, 8);
    const currentVenueLow = (card.exactVenue || card.title).toLowerCase();
    const altSpots = liveSpots.filter(
      (s) => s.openNow !== false && s.name.toLowerCase() !== currentVenueLow
    );

    const ai = getGeminiClient();
    if (ai && !geminiQuotaGuard.isOnCooldown('gemini-4-hydrogen')) {
      try {
        const prompt = `You are The Socialise Negotiator. A group likes most of this plan, EXCEPT one objection: "${objection}".
Current Plan:
- Title: ${card.title}
- Primary Venue: ${card.exactVenue || card.title} (${card.location})
- Part 1: ${card.comboPartA || ''}
- Part 2: ${card.comboPartB || ''}
- Itinerary: ${JSON.stringify(card.detailedItinerary || [])}
Nearby open alternatives: ${altSpots.slice(0, 8).map((s) => `${s.name} (${s.category} · ${s.address})`).join(' | ') || 'none listed'}

RULES:
1. Replace ONLY the objected venue/stop/element. Preserve the unobjected half of the plan.
2. Anchor any new venue strictly to a real nearby alternative above or a well-known local park/street in ${locality}.
3. Keep estimatedBudget within ₹${typeof req.body?.budgetMax === 'number' ? req.body.budgetMax : card.estimatedBudget}/person unless budget wasn't capped.`;

        const resp = await Promise.race([
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  negotiationSummary: { type: Type.STRING },
                  newTitle: { type: Type.STRING },
                  newVenueName: { type: Type.STRING },
                  newVenueAddress: { type: Type.STRING },
                  newCategory: { type: Type.STRING },
                  newPartA: { type: Type.STRING },
                  newPartB: { type: Type.STRING },
                  newWhatToOrder: { type: Type.STRING },
                  newEstimatedBudget: { type: Type.NUMBER },
                  detailedItinerary: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        time: { type: Type.STRING },
                        stepTitle: { type: Type.STRING },
                        stepDescription: { type: Type.STRING },
                      },
                      required: ['time', 'stepTitle', 'stepDescription'],
                    },
                  },
                },
                required: ['negotiationSummary', 'newVenueName', 'newPartA', 'newPartB', 'detailedItinerary'],
              },
            },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 9000)),
        ]);

        if (resp && resp.text) {
          const parsed = JSON.parse(resp.text);
          const matchedAlt = altSpots.find(
            (s) => s.name.toLowerCase() === String(parsed.newVenueName || '').toLowerCase()
          );
          const updatedCard: AdaptiveRecommendationCard = {
            ...card,
            title: String(parsed.newTitle || card.title).slice(0, 95),
            exactVenue: String(parsed.newVenueName || card.exactVenue || card.title).slice(0, 95),
            exactAddress: String(parsed.newVenueAddress || matchedAlt?.address || card.exactAddress || card.location).slice(0, 140),
            location: String(parsed.newVenueAddress || matchedAlt?.address || card.location).slice(0, 140),
            category: String(parsed.newCategory || matchedAlt?.category || card.category).slice(0, 40),
            lat: matchedAlt?.lat ?? card.lat,
            lng: matchedAlt?.lng ?? card.lng,
            comboPartA: String(parsed.newPartA || card.comboPartA || '').slice(0, 130),
            comboPartB: String(parsed.newPartB || card.comboPartB || '').slice(0, 130),
            whatToOrder: parsed.newWhatToOrder ? String(parsed.newWhatToOrder).slice(0, 160) : card.whatToOrder,
            estimatedBudget:
              typeof parsed.newEstimatedBudget === 'number' && Number.isFinite(parsed.newEstimatedBudget)
                ? Math.max(0, Math.round(parsed.newEstimatedBudget))
                : card.estimatedBudget,
            detailedItinerary:
              Array.isArray(parsed.detailedItinerary) && parsed.detailedItinerary.length > 0
                ? parsed.detailedItinerary.slice(0, 5)
                : card.detailedItinerary,
            negotiationNote: String(parsed.negotiationSummary).slice(0, 220),
          };
          return res.json({
            updatedCard,
            negotiationSummary: String(parsed.negotiationSummary).slice(0, 220),
          });
        }
      } catch (err) {
        logGeminiFailureOnce('negotiate-plan', 'gemini-4-hydrogen', err);
      }
    }

    const bestSpot = altSpots[0]
      ? {
          name: altSpots[0].name,
          category: altSpots[0].category,
          area: altSpots[0].address,
          lat: altSpots[0].lat,
          lng: altSpots[0].lng,
          openNow: altSpots[0].openNow,
        }
      : null;
    const swapped = applyNegotiationSwap(card, objection, bestSpot);
    res.json(swapped);
  } catch (err) {
    console.error('Negotiate plan error:', err);
    res.status(500).json({ error: 'Could not negotiate plan adjustment.' });
  }
});

// ============================================================================
// POST-EXPERIENCE FEEDBACK, VENUE RATING & LEARNING SUMMARY
// ============================================================================
app.post('/api/experiences/rate', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim().slice(0, 140) : 'Outing';
    const venueName = typeof req.body?.venueName === 'string' && req.body.venueName.trim() ? req.body.venueName.trim().slice(0, 120) : title;
    const category = typeof req.body?.category === 'string' && req.body.category.trim() ? req.body.category.trim().slice(0, 60) : 'Social';
    const overallRating = Math.max(1, Math.min(5, Math.round(Number(req.body?.overallRating) || 4)));
    const venueRating = Math.max(1, Math.min(5, Math.round(Number(req.body?.venueRating) || overallRating)));
    const enjoyedTags = Array.isArray(req.body?.enjoyedTags) ? req.body.enjoyedTags.map(String).slice(0, 6) : [];
    const avoidTags = Array.isArray(req.body?.avoidTags) ? req.body.avoidTags.map(String).slice(0, 6) : [];
    const estimatedBudget = Math.max(0, Math.round(Number(req.body?.estimatedBudget) || 0));

    const feedbackReason: RecommendationFeedbackReason = overallRating >= 4 ? 'loved' : 'not_my_vibe';
    await db.insert(recommendationFeedback).values({
      userId: me.id,
      groupId: req.body?.groupId ? Number(req.body.groupId) : null,
      suggestionKey: `exp-rate-${venueName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}`,
      title: `${venueName} · ${overallRating}★`,
      category,
      estimatedBudget,
      isOffCampus: true,
      entryMode: 'with_people',
      reason: feedbackReason,
    });

    const currentProfile = await getOrCreateSocialProfile(me.id);
    let nextProfile = applyRecommendationFeedback(currentProfile, {
      suggestionKey: `exp-${venueName}`,
      title: venueName,
      category,
      estimatedBudget,
      isOffCampus: true,
      reason: feedbackReason,
    });

    const nextWeights = { ...nextProfile.learnedWeights };
    for (const tag of enjoyedTags) {
      nextWeights[`pref:${tag}`] = (nextWeights[`pref:${tag}`] ?? 0) + 2;
    }
    for (const tag of avoidTags) {
      nextWeights[`avoid:${tag}`] = (nextWeights[`avoid:${tag}`] ?? 0) + 2;
    }
    nextWeights[`venue:${venueName}`] = venueRating;

    nextProfile = {
      ...nextProfile,
      learnedWeights: nextWeights,
      favouriteExperiences:
        overallRating >= 4
          ? Array.from(new Set([title, ...nextProfile.favouriteExperiences])).slice(0, 10)
          : nextProfile.favouriteExperiences,
      rejectedActivities:
        overallRating <= 2
          ? Array.from(new Set([venueName, ...nextProfile.rejectedActivities])).slice(0, 12)
          : nextProfile.rejectedActivities,
    };

    await saveSocialProfileRow(nextProfile);
    res.json({
      ok: true,
      profile: nextProfile,
      insightText:
        overallRating >= 4
          ? `Saved ${venueName} (${overallRating}★) to your Socialise taste memory.`
          : `Noted your feedback on ${venueName} so future outings steer clear of what fell flat.`,
    });
  } catch (err) {
    console.error('Rate experience error:', err);
    res.status(500).json({ error: 'Could not save experience rating.' });
  }
});

app.get('/api/experiences/learning-summary', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const [profile, feedbackRows, recentMemories] = await Promise.all([
      getOrCreateSocialProfile(me.id),
      db
        .select()
        .from(recommendationFeedback)
        .where(eq(recommendationFeedback.userId, me.id))
        .orderBy(desc(recommendationFeedback.createdAt))
        .limit(18),
      db
        .select()
        .from(memories)
        .orderBy(desc(memories.createdAt))
        .limit(8),
    ]);

    const lovedItems = feedbackRows
      .filter((f) => f.reason === 'loved')
      .map((f) => ({
        title: f.title,
        category: f.category,
        estimatedBudget: f.estimatedBudget,
      }))
      .slice(0, 4);

    const recentTitles = Array.from(
      new Set([
        ...lovedItems.map((i) => i.title),
        ...profile.favouriteExperiences,
        ...recentMemories.map((m) => m.title),
      ])
    ).slice(0, 4);

    const positiveWeightTags = Object.entries(profile.learnedWeights || {})
      .filter(([k, v]) => k.startsWith('pref:') && Number(v) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .map(([k]) => k.replace('pref:', ''))
      .slice(0, 3);

    const avoidWeightTags = Object.entries(profile.learnedWeights || {})
      .filter(([k, v]) => k.startsWith('avoid:') && Number(v) > 0)
      .map(([k]) => k.replace('avoid:', ''))
      .slice(0, 2);

    const learningInsightParts: string[] = [];
    if (positiveWeightTags.length > 0) {
      learningInsightParts.push(`Leans toward ${positiveWeightTags.join(', ')}`);
    } else if (profile.interests.length > 0) {
      learningInsightParts.push(`Tuned for ${profile.interests.slice(0, 3).join(', ')}`);
    }
    learningInsightParts.push(`typically stays within ₹${profile.preferredSpendingMax}/person`);
    if (avoidWeightTags.length > 0) {
      learningInsightParts.push(`avoids ${avoidWeightTags.join(', ')}`);
    }

    res.json({
      recentlyEnjoyed: recentTitles,
      preferredBudgetMax: profile.preferredSpendingMax,
      learnedHighlights: positiveWeightTags,
      avoidedHighlights: avoidWeightTags,
      learningSummary: learningInsightParts.join(' · '),
    });
  } catch (err) {
    console.error('Learning summary error:', err);
    res.status(500).json({ error: 'Could not load learning summary.' });
  }
});

app.post('/api/recommendations/feedback', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const {
      suggestionKey,
      title,
      category,
      estimatedBudget,
      isOffCampus,
      entryMode,
      reason,
      groupId,
    } = req.body ?? {};
    const validReasons: RecommendationFeedbackReason[] = [
      'loved',
      'not_interested',
      'too_expensive',
      'too_far',
      'not_my_vibe',
      'already_done',
      'suggest_different',
    ];
    if (typeof suggestionKey !== 'string' || !validReasons.includes(reason)) {
      return res.status(400).json({ error: 'Valid suggestionKey and reason are required' });
    }

    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 140) : suggestionKey;
    const cleanCat = typeof category === 'string' && category.trim() ? category.trim().slice(0, 60) : 'Social';
    const budgetNum = Math.max(0, Math.round(Number(estimatedBudget) || 0));

    await db.insert(recommendationFeedback).values({
      userId: me.id,
      groupId: groupId ? Number(groupId) : null,
      suggestionKey: suggestionKey.slice(0, 120),
      title: cleanTitle,
      category: cleanCat,
      estimatedBudget: budgetNum,
      isOffCampus: Boolean(isOffCampus),
      entryMode: entryMode === 'with_people' || entryMode === 'meet_people' ? entryMode : 'just_me',
      reason,
    });

    const currentProfile = await getOrCreateSocialProfile(me.id);
    const updatedProfile = applyRecommendationFeedback(currentProfile, {
      suggestionKey,
      title: cleanTitle,
      category: cleanCat,
      estimatedBudget: budgetNum,
      isOffCampus: Boolean(isOffCampus),
      reason,
    });
    await saveSocialProfileRow(updatedProfile);

    if (updatedProfile.preferredSpendingMax !== currentProfile.preferredSpendingMax) {
      await db
        .update(users)
        .set({ budgetPreference: updatedProfile.preferredSpendingMax })
        .where(eq(users.id, me.id));
    }

    res.json({ ok: true, profile: updatedProfile });
  } catch (err) {
    console.error('Recommendation feedback error:', err);
    res.status(500).json({ error: 'Could not record feedback' });
  }
});

app.post('/api/recommendations/ask-spot', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const venue = typeof req.body?.venue === 'string' ? req.body.venue.trim().slice(0, 100) : '';
    const location = typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 100) : '';
    const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 300) : '';
    const context = typeof req.body?.context === 'string' ? req.body.context.trim().slice(0, 300) : '';

    if (!question) {
      return res.status(400).json({ error: 'Question is required.' });
    }

    const ai = getGeminiClient();
    if (ai && !geminiQuotaGuard.isOnCooldown('gemini-4-hydrogen')) {
      try {
        const prompt = `You are SOCIALISE Spot Concierge. A user (${me.name.split(' ')[0]}) is inquiring about an outing to "${venue || 'this spot'}" in "${location || 'the city'}".
Context: ${context || 'Social outing with friends'}
User's Question: "${question}"

Search the web if helpful and provide a concise, practical, direct, and conversational answer (2-4 sentences max). Give real insider advice, recommendations on what to order, best timing, parking, or vibe details.`;
        const resp = await Promise.race([
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              tools: [{ googleSearch: {} }],
            },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 6500)),
        ]);
        if (resp && resp.text) {
          return res.json({ answer: resp.text.trim() });
        }
      } catch (err) {
        logGeminiFailureOnce('ask-spot', 'gemini-4-hydrogen', err);
      }
    }

    // High quality contextual fallback
    return res.json({
      answer: `For ${venue || 'this spot'} in ${location || 'the area'}, we recommend visiting around 6:00 PM for the best table availability. Try their signature drinks or split their popular appetizers, and enjoy the relaxed outdoor vibe!`,
    });
  } catch (err) {
    console.error('Ask spot error:', err);
    res.status(500).json({ error: 'Could not get AI advice for this spot.' });
  }
});

app.get('/api/nudges', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const profile = await getOrCreateSocialProfile(me.id);
    const todayStr = new Date().toISOString().slice(0, 10);

    const [todayMoodRow, myActPartRows, allActs, myGroupMems, allConns, activeDecides] =
      await Promise.all([
        db
          .select()
          .from(dailyMoodCheckins)
          .where(and(eq(dailyMoodCheckins.userId, me.id), eq(dailyMoodCheckins.date, todayStr)))
          .limit(1),
        db.select().from(activityParticipants).where(eq(activityParticipants.userId, me.id)),
        db.select().from(activities).orderBy(desc(activities.createdAt)).limit(40),
        db
          .select()
          .from(groupMemberships)
          .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active'))),
        db
          .select()
          .from(socialConnections)
          .where(
            and(
              eq(socialConnections.status, 'connected'),
              or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id))
            )
          ),
        db
          .select()
          .from(decideSessions)
          .where(inArray(decideSessions.status, ['collecting', 'voting']))
          .orderBy(desc(decideSessions.updatedAt))
          .limit(10),
      ]);

    const myActIdSet = new Set(myActPartRows.map((p) => p.activityId));
    const localTodayStr = getLocalTodayDateStr();
    const myUpcoming = allActs.filter(
      (a) => isActivityUpcoming(a, localTodayStr) && (myActIdSet.has(a.id) || a.organiserId === me.id)
    );
    const latestCompleted = allActs.find(
      (a) => a.status === 'completed' && (myActIdSet.has(a.id) || a.organiserId === me.id)
    );
    const recentCompletedDaysAgo = latestCompleted?.completedAt
      ? Math.floor((Date.now() - latestCompleted.completedAt.getTime()) / (24 * 60 * 60 * 1000))
      : latestCompleted
      ? Math.floor((Date.now() - Date.parse(latestCompleted.date)) / (24 * 60 * 60 * 1000))
      : null;

    const greeting = buildAdaptiveContextGreeting({
      userName: me.name,
      todayMood: todayMoodRow[0]?.mood ?? null,
      upcomingCount: myUpcoming.length,
      recentCompletedDaysAgo:
        recentCompletedDaysAgo !== null && Number.isFinite(recentCompletedDaysAgo)
          ? recentCompletedDaysAgo
          : null,
      topInterests: profile.interests,
    });

    const myGroupIds = myGroupMems.map((m) => m.groupId);
    const [groupRows, allGroupMemRows] = myGroupIds.length
      ? await Promise.all([
          db.select().from(groups).where(inArray(groups.id, myGroupIds)),
          db
            .select()
            .from(groupMemberships)
            .where(and(inArray(groupMemberships.groupId, myGroupIds), eq(groupMemberships.status, 'active'))),
        ])
      : [[], []];

    const groupsFormatted = groupRows.map((g) => ({
      id: g.id,
      name: g.name,
      tagline: g.tagline,
      description: g.description,
      groupType: (g.groupType as any) || 'private',
      joinPolicy: (g.joinPolicy as any) || 'direct',
      avatarUrl: g.avatarUrl,
      coverUrl: g.coverUrl,
      accentColor: g.accentColor,
      sharedInterests: g.sharedInterests ?? [],
      savedIdeas: [],
      expiresAt: null,
      isArchived: g.isArchived,
      universityId: g.universityId,
      universityName: null,
      creatorId: g.creatorId,
      myStatus: 'active',
      myRole: 'member',
      unreadCount: 0,
      latestUpdate: null,
      members: allGroupMemRows
        .filter((m) => m.groupId === g.id)
        .map((m) => ({
          userId: m.userId,
          role: m.role,
          status: m.status,
          name: 'Member',
          username: 'member',
          avatarUrl: null,
          batch: "UG '27",
          bio: '',
          interests: [],
        })),
      pendingRequests: [],
      messages: [],
      activities: allActs
        .filter((a) => a.groupId === g.id)
        .map((a) => ({
          id: a.id,
          title: a.title,
          description: a.description,
          date: a.date,
          time: a.time,
          timeSlot: a.timeSlot,
          location: a.location,
          budgetPerPerson: a.budgetPerPerson,
          maxParticipants: a.maxParticipants,
          participantCount: 1,
          status: a.status,
          category: a.category,
          activityType: a.activityType,
          imageUrl: a.imageUrl,
          organiserId: a.organiserId,
          organiserName: 'Organiser',
          isParticipant: myActIdSet.has(a.id),
        })),
      groupPolls: [],
    }));

    const friendIds = allConns.map((c) => (c.requesterId === me.id ? c.targetUserId : c.requesterId));
    const [friendUsers, friendInts] = friendIds.length
      ? await Promise.all([
          db.select().from(users).where(inArray(users.id, friendIds)),
          db.select().from(userInterests).where(inArray(userInterests.userId, friendIds)),
        ])
      : [[], []];
    const myIntLower = new Set(profile.interests.map((x) => x.toLowerCase()));
    const connFormatted = friendUsers.map((fu) => {
      const fInts = friendInts.filter((i) => i.userId === fu.id).map((i) => i.interest);
      return {
        id: fu.id,
        name: fu.name,
        username: fu.username,
        avatarUrl: fu.avatarUrl,
        universityId: fu.universityId,
        universityName: null,
        batch: fu.batch,
        bio: fu.bio,
        interests: fInts,
        sharedInterests: fInts.filter((i) => myIntLower.has(i.toLowerCase())),
        connectionStatus: 'connected' as const,
      };
    });

    const actFormatted = allActs.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      category: a.category,
      moodTags: a.moodTags,
      date: a.date,
      time: a.time,
      timeSlot: a.timeSlot,
      location: a.location,
      universityId: a.universityId,
      universityName: null,
      budgetPerPerson: a.budgetPerPerson,
      maxParticipants: a.maxParticipants,
      participantCount: 1,
      visibility: a.visibility,
      joinPolicy: a.joinPolicy,
      openToNewPeople: a.openToNewPeople,
      status: a.status,
      activityType: (a.activityType as any) || 'hangout',
      imageUrl: a.imageUrl,
      organiserId: a.organiserId,
      organiserName: 'Organiser',
      organiserUsername: 'organiser',
      organiserAvatar: null,
      groupId: a.groupId,
      isParticipant: myActIdSet.has(a.id) || a.organiserId === me.id,
      hasPendingRequest: false,
      hasPendingInvite: false,
    }));

    const decideFormatted = activeDecides
      .filter((d) => d.creatorId === me.id || (d.groupId !== null && myGroupIds.includes(d.groupId)))
      .map((d) => ({
        id: d.id,
        groupId: d.groupId,
        groupName: groupRows.find((g) => g.id === d.groupId)?.name ?? null,
        creatorId: d.creatorId,
        creatorName: 'Member',
        title: d.title,
        status: (d.status as any) || 'voting',
        votingMode: (d.votingMode as any) || 'vote',
        constraints: d.constraintsJson,
        shortlist: [],
        responses: [],
        lockedSuggestionKey: d.lockedSuggestionKey,
        lockedActivityId: d.lockedActivityId,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      }));

    const nudges = buildBehaviouralNudges({
      profile,
      groups: groupsFormatted,
      connections: connFormatted,
      activities: actFormatted,
      activeDecideSessions: decideFormatted,
    });

    res.json({ greeting, nudges });
  } catch (err) {
    console.error('Nudges error:', err);
    res.status(500).json({ error: 'Could not compute contextual nudges' });
  }
});

// Temporary Activity Groups (Explore Discovery)
app.get('/api/explore/temp-groups', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const blocked = await getBlockedUserIds(req.dbUser!.id);
    const tempGroups = await loadTemporaryGroupsState(req.dbUser!.id, blocked);
    res.json({ tempGroups });
  } catch (err) {
    console.error('Get temp groups error:', err);
    res.status(500).json({ error: 'Could not load temporary activity groups' });
  }
});

app.post('/api/explore/temp-groups', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 90) : '';
    const activityType =
      typeof req.body?.activityType === 'string' && req.body.activityType.trim()
        ? req.body.activityType.trim().slice(0, 30)
        : 'sports';
    const interestTag =
      typeof req.body?.interestTag === 'string' && req.body.interestTag.trim()
        ? req.body.interestTag.trim().slice(0, 40)
        : 'Sports';
    const skillLevel =
      req.body?.skillLevel === 'beginner' ||
      req.body?.skillLevel === 'casual' ||
      req.body?.skillLevel === 'intermediate' ||
      req.body?.skillLevel === 'any'
        ? req.body.skillLevel
        : 'beginner';
    const dateTimeLabel =
      typeof req.body?.dateTimeLabel === 'string' && req.body.dateTimeLabel.trim()
        ? req.body.dateTimeLabel.trim().slice(0, 60)
        : 'Tonight · 8:00 PM';
    const location =
      typeof req.body?.location === 'string' && req.body.location.trim()
        ? req.body.location.trim().slice(0, 90)
        : 'Campus Courtyard';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 240) : '';
    const maxMembers = Math.max(2, Math.min(16, Math.round(Number(req.body?.maxMembers) || 4)));

    if (title.length < 4) {
      return res.status(400).json({ error: 'Title must be at least 4 characters.' });
    }

    const [created] = await db
      .insert(temporaryActivityGroups)
      .values({
        creatorId: me.id,
        universityId: me.universityId,
        title,
        activityType,
        interestTag,
        skillLevel,
        dateTimeLabel,
        location,
        maxMembers,
        description,
        openToNewcomers: req.body?.openToNewcomers !== false,
        status: 'open',
      })
      .returning();

    const blocked = await getBlockedUserIds(me.id);
    const tempGroups = await loadTemporaryGroupsState(me.id, blocked);
    res.status(201).json({
      tempGroup: tempGroups.find((t) => t.id === created.id),
      tempGroups,
    });
  } catch (err) {
    console.error('Create temp group error:', err);
    res.status(500).json({ error: 'Could not create activity group' });
  }
});

app.post('/api/explore/temp-groups/:id/request', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const tempGroupId = Number(req.params.id);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 140) : '';

    const [tg] = await db
      .select()
      .from(temporaryActivityGroups)
      .where(eq(temporaryActivityGroups.id, tempGroupId))
      .limit(1);
    if (!tg) return res.status(404).json({ error: 'Activity group not found' });
    if (tg.creatorId === me.id) {
      return res.status(400).json({ error: 'You are hosting this group.' });
    }

    await db
      .insert(temporaryGroupRequests)
      .values({
        tempGroupId,
        userId: me.id,
        note,
        status: 'pending',
      })
      .onConflictDoUpdate({
        target: [temporaryGroupRequests.tempGroupId, temporaryGroupRequests.userId],
        set: { note, status: 'pending' },
      });

    await createNotificationIfEnabled(tg.creatorId, 'joinRequests', {
      type: 'temp_group_request',
      title: `${me.name.split(' ')[0]} asked to join ${tg.title}`,
      body: note || 'Tap Explore to approve or decline in 1 tap.',
      linkType: 'explore',
      linkId: tg.id,
    });

    const blocked = await getBlockedUserIds(me.id);
    const tempGroups = await loadTemporaryGroupsState(me.id, blocked);
    res.status(201).json({ ok: true, tempGroups });
  } catch (err) {
    console.error('Request temp group error:', err);
    res.status(500).json({ error: 'Could not send join request' });
  }
});

app.post('/api/explore/temp-groups/:id/respond', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const tempGroupId = Number(req.params.id);
    const targetUserId = Number(req.body?.userId);
    const decision = req.body?.decision === 'approved' ? 'approved' : 'declined';

    const [tg] = await db
      .select()
      .from(temporaryActivityGroups)
      .where(eq(temporaryActivityGroups.id, tempGroupId))
      .limit(1);
    if (!tg) return res.status(404).json({ error: 'Activity group not found' });
    if (tg.creatorId !== me.id) {
      return res.status(403).json({ error: 'Only the host can approve or decline requests.' });
    }

    await db
      .update(temporaryGroupRequests)
      .set({ status: decision })
      .where(
        and(
          eq(temporaryGroupRequests.tempGroupId, tempGroupId),
          eq(temporaryGroupRequests.userId, targetUserId)
        )
      );

    if (decision === 'approved') {
      await createNotificationIfEnabled(targetUserId, 'activityUpdates', {
        type: 'temp_group_approved',
        title: `You're in for ${tg.title}`,
        body: `${tg.dateTimeLabel} at ${tg.location}`,
        linkType: 'explore',
        linkId: tg.id,
      });
    }

    const blocked = await getBlockedUserIds(me.id);
    const tempGroups = await loadTemporaryGroupsState(me.id, blocked);
    res.json({ ok: true, tempGroups });
  } catch (err) {
    console.error('Respond temp group error:', err);
    res.status(500).json({ error: 'Could not update request status' });
  }
});

app.delete('/api/explore/temp-groups/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const tempGroupId = Number(req.params.id);
    const [tg] = await db
      .select()
      .from(temporaryActivityGroups)
      .where(eq(temporaryActivityGroups.id, tempGroupId))
      .limit(1);
    if (!tg) return res.status(404).json({ error: 'Not found' });
    if (tg.creatorId !== me.id) return res.status(403).json({ error: 'Forbidden' });
    await db.delete(temporaryActivityGroups).where(eq(temporaryActivityGroups.id, tempGroupId));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete temp group error:', err);
    res.status(500).json({ error: 'Could not delete group' });
  }
});

// Game Rooms & AI Custom Game Generator
app.get('/api/games/rooms', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const rows = await db
      .select()
      .from(gameRooms)
      .orderBy(desc(gameRooms.updatedAt))
      .limit(20);
    const hostIds = Array.from(new Set(rows.map((r) => r.hostUserId)));
    const hosts = hostIds.length ? await db.select().from(users).where(inArray(users.id, hostIds)) : [];
    const hostMap = new Map(hosts.map((u) => [u.id, u]));

    const myGroupRows = await db
      .select({ groupId: groupMemberships.groupId })
      .from(groupMemberships)
      .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active')));
    const myGroupSet = new Set(myGroupRows.map((g) => g.groupId));

    const visibleRooms = rows
      .filter((r) => r.hostUserId === me.id || (r.groupId !== null && myGroupSet.has(r.groupId)))
      .map((r) => ({
        id: r.id,
        roomCode: r.roomCode,
        hostUserId: r.hostUserId,
        hostName: hostMap.get(r.hostUserId)?.name || 'Host',
        groupId: r.groupId,
        gameId: r.gameId,
        title: r.title,
        players: r.playersJson ?? [],
        state: r.stateJson ?? {},
        aiPack: r.aiPackJson ?? null,
        isAiGenerated: r.isAiGenerated,
        status: (r.status as 'active' | 'completed') || 'active',
        createdAt: r.createdAt.toISOString(),
      }));

    res.json({ rooms: visibleRooms });
  } catch (err) {
    console.error('Get game rooms error:', err);
    res.status(500).json({ error: 'Could not load game rooms' });
  }
});

app.post('/api/games/rooms', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const gameId = typeof req.body?.gameId === 'string' ? req.body.gameId.trim().slice(0, 40) : 'imposter';
    const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim().slice(0, 90) : 'Squad Game';
    const players = Array.isArray(req.body?.players)
      ? req.body.players.filter((p: unknown): p is string => typeof p === 'string' && p.trim().length > 0).slice(0, 16)
      : [me.name.split(' ')[0]];
    const groupId = req.body?.groupId ? Number(req.body.groupId) : null;
    const roomCode = `SOC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const [created] = await db
      .insert(gameRooms)
      .values({
        roomCode,
        hostUserId: me.id,
        groupId,
        gameId,
        title,
        playersJson: players,
        stateJson: typeof req.body?.state === 'object' && req.body.state ? req.body.state : {},
        aiPackJson: typeof req.body?.aiPack === 'object' && req.body.aiPack ? req.body.aiPack : null,
        isAiGenerated: Boolean(req.body?.isAiGenerated),
        status: req.body?.status === 'completed' ? 'completed' : 'active',
      })
      .returning();

    res.status(201).json({
      room: {
        id: created.id,
        roomCode: created.roomCode,
        hostUserId: created.hostUserId,
        hostName: me.name,
        groupId: created.groupId,
        gameId: created.gameId,
        title: created.title,
        players: created.playersJson ?? [],
        state: created.stateJson ?? {},
        aiPack: created.aiPackJson ?? null,
        isAiGenerated: created.isAiGenerated,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Create game room error:', err);
    res.status(500).json({ error: 'Could not save game room' });
  }
});

app.put('/api/games/rooms/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const roomId = Number(req.params.id);
    const [existing] = await db.select().from(gameRooms).where(eq(gameRooms.id, roomId)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Game room not found' });
    if (existing.hostUserId !== me.id) return res.status(403).json({ error: 'Forbidden' });

    const [updated] = await db
      .update(gameRooms)
      .set({
        stateJson: typeof req.body?.state === 'object' && req.body.state ? req.body.state : existing.stateJson,
        status: req.body?.status === 'completed' ? 'completed' : existing.status,
        updatedAt: new Date(),
      })
      .where(eq(gameRooms.id, roomId))
      .returning();

    res.json({ ok: true, room: updated });
  } catch (err) {
    console.error('Update game room error:', err);
    res.status(500).json({ error: 'Could not update game room' });
  }
});

app.post('/api/games/ai-generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 220) : '';
    const gameType =
      req.body?.gameType === 'would_you_rather' ||
      req.body?.gameType === 'imposter' ||
      req.body?.gameType === 'icebreaker'
        ? req.body.gameType
        : 'quiz';
    const groupId = req.body?.groupId ? Number(req.body.groupId) : null;
    if (prompt.length < 3) {
      return res.status(400).json({ error: 'Enter a topic or prompt for your custom game.' });
    }

    let generatedTitle = `AI ${gameType === 'quiz' ? 'Trivia' : gameType === 'would_you_rather' ? 'Would You Rather' : gameType === 'imposter' ? 'Imposter Pack' : 'Icebreaker'}: ${prompt.slice(0, 42)}`;
    let items: unknown[] = [];
    let engine: 'gemini' | 'fallback' = 'fallback';

    const ai = getGeminiClient();
    if (ai && !geminiQuotaGuard.isOnCooldown('gemini-4-hydrogen')) {
      try {
        const schema =
          gameType === 'quiz'
            ? {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        question: { type: Type.STRING },
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
                        correctIndex: { type: Type.NUMBER },
                      },
                      required: ['question', 'options', 'correctIndex'],
                    },
                  },
                },
                required: ['title', 'questions'],
              }
            : gameType === 'would_you_rather'
            ? {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  prompts: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        optionA: { type: Type.STRING },
                        optionB: { type: Type.STRING },
                      },
                      required: ['optionA', 'optionB'],
                    },
                  },
                },
                required: ['title', 'prompts'],
              }
            : gameType === 'imposter'
            ? {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  pairs: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        category: { type: Type.STRING },
                        citizenWord: { type: Type.STRING },
                        imposterWord: { type: Type.STRING },
                      },
                      required: ['category', 'citizenWord', 'imposterWord'],
                    },
                  },
                },
                required: ['title', 'pairs'],
              }
            : {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  prompts: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['title', 'prompts'],
              };

        const instruction =
          gameType === 'quiz'
            ? `Create a 6-question multiple choice quiz (exactly 4 options per question, correctIndex 0..3) about: "${prompt}". Keep questions fun, crisp, and accurate.`
            : gameType === 'would_you_rather'
            ? `Create 6 fun "Would You Rather" dilemmas tailored to: "${prompt}".`
            : gameType === 'imposter'
            ? `Create 5 closely-related secret word pairs (citizenWord vs imposterWord, same category) for the Imposter social deduction game themed around: "${prompt}".`
            : `Create 6 warm, creative conversation icebreakers for a meetup themed: "${prompt}".`;

        const aiResp = await Promise.race([
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: instruction,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              responseMimeType: 'application/json',
              responseSchema: schema as any,
            },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 5500)),
        ]);

        const rawText = aiResp && typeof (aiResp as any).text === 'string' ? (aiResp as any).text.trim() : '';
        if (rawText) {
          const parsed = JSON.parse(rawText);
          if (typeof parsed.title === 'string' && parsed.title.trim()) {
            generatedTitle = parsed.title.trim().slice(0, 80);
          }
          if (gameType === 'quiz' && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
            items = parsed.questions;
            engine = 'gemini';
          } else if (Array.isArray(parsed.prompts) && parsed.prompts.length > 0) {
            items = parsed.prompts;
            engine = 'gemini';
          } else if (Array.isArray(parsed.pairs) && parsed.pairs.length > 0) {
            items = parsed.pairs;
            engine = 'gemini';
          }
        }
      } catch (err) {
        logGeminiFailureOnce('play-ai-generate', 'gemini-4-hydrogen', err);
      }
    }

    if (items.length === 0) {
      if (gameType === 'quiz') {
        items = [
          {
            question: `In "${prompt}", what usually sparks the best group discussion first?`,
            options: ['A surprising paradox', 'A quick warm-up debate', 'Real campus stories', 'All of the above'],
            correctIndex: 3,
          },
          {
            question: `Which game format keeps a ${prompt} crew engaged fastest?`,
            options: ['60-second lightning rounds', 'Rotating teams', 'Vote & reveal', 'All three together'],
            correctIndex: 3,
          },
          {
            question: `What is the golden rule of a great "${prompt}" hangout round?`,
            options: ['Zero phones on the table', 'Skip complicated rules', 'Include newcomers immediately', 'Keep turns under 30s'],
            correctIndex: 2,
          },
        ];
      } else if (gameType === 'would_you_rather') {
        items = [
          { optionA: `Host a spontaneous ${prompt} session tonight`, optionB: `Save ${prompt} for a massive Friday finale` },
          { optionA: 'Team up randomly with new faces', optionB: 'Play strictly with your closest duo' },
          { optionA: 'High-stakes winner-takes-chai round', optionB: 'Zero-score chill storytelling round' },
        ];
      } else if (gameType === 'imposter') {
        items = [
          { category: prompt.slice(0, 24), citizenWord: 'Kulhad Chai', imposterWord: 'Iced Latte' },
          { category: prompt.slice(0, 24), citizenWord: 'Badminton Rally', imposterWord: 'Squash Match' },
          { category: prompt.slice(0, 24), citizenWord: 'OAT Sunset', imposterWord: 'Main Gate Walk' },
        ];
      } else {
        items = [
          `What got you curious about "${prompt}" in the first place?`,
          `If our group tried a 15-minute "${prompt}" challenge right now, what role would you pick?`,
          `Share one unexpected story or favourite memory loosely connected to "${prompt}".`,
          `Pick two words that describe your energy going into "${prompt}" today.`,
        ];
      }
    }

    const roomCode = `AI-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const aiPack = { gameType, prompt, items, engine };
    const [created] = await db
      .insert(gameRooms)
      .values({
        roomCode,
        hostUserId: me.id,
        groupId,
        gameId: gameType === 'quiz' ? 'group_quiz' : gameType,
        title: generatedTitle,
        playersJson: [me.name.split(' ')[0]],
        stateJson: {},
        aiPackJson: aiPack,
        isAiGenerated: true,
        status: 'active',
      })
      .returning();

    res.status(201).json({
      room: {
        id: created.id,
        roomCode: created.roomCode,
        hostUserId: created.hostUserId,
        hostName: me.name,
        groupId: created.groupId,
        gameId: created.gameId,
        title: created.title,
        players: created.playersJson ?? [],
        state: created.stateJson ?? {},
        aiPack,
        isAiGenerated: true,
        status: 'active',
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('AI game generation error:', err);
    res.status(500).json({ error: 'Could not generate custom AI game' });
  }
});

// Social Momentum: Badges & Personal Social Wrapped
app.get('/api/momentum/wrapped', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const profile = await getOrCreateSocialProfile(me.id);

    const [myParts, allActs, myConns, myScores, myRooms, myChals, myMemPhotos, myGroupMems] =
      await Promise.all([
        db.select().from(activityParticipants).where(eq(activityParticipants.userId, me.id)),
        db.select().from(activities),
        db
          .select()
          .from(socialConnections)
          .where(
            and(
              eq(socialConnections.status, 'connected'),
              or(eq(socialConnections.requesterId, me.id), eq(socialConnections.targetUserId, me.id))
            )
          ),
        db.select().from(gameScores).where(eq(gameScores.userId, me.id)),
        db.select().from(gameRooms).where(eq(gameRooms.hostUserId, me.id)),
        db
          .select()
          .from(campusChallengeCompletions)
          .where(eq(campusChallengeCompletions.userId, me.id)),
        db.select().from(memoryPhotos).where(eq(memoryPhotos.uploaderId, me.id)),
        db
          .select()
          .from(groupMemberships)
          .where(and(eq(groupMemberships.userId, me.id), eq(groupMemberships.status, 'active'))),
      ]);

    const myActIds = new Set(myParts.map((p) => p.activityId));
    const participatedActs = allActs.filter((a) => myActIds.has(a.id) || a.organiserId === me.id);
    const completedActs = participatedActs.filter((a) => a.status === 'completed');
    const distinctCategories = Array.from(new Set(participatedActs.map((a) => a.category)));

    let topSquadName: string | null = null;
    if (myGroupMems.length > 0) {
      const myGroupRows = await db
        .select()
        .from(groups)
        .where(inArray(groups.id, myGroupMems.map((m) => m.groupId)));
      let bestCount = -1;
      for (const g of myGroupRows) {
        const cnt = participatedActs.filter((a) => a.groupId === g.id).length;
        if (cnt > bestCount) {
          bestCount = cnt;
          topSquadName = g.name;
        }
      }
    }

    const wrapped = computeSocialMomentum({
      activitiesCompleted: completedActs.length,
      activitiesTotal: participatedActs.length,
      connectedFriendsCount: myConns.length,
      gamesPlayedCount: myScores.length + myRooms.length,
      challengesCompletedCount: myChals.length,
      memoriesCount: myMemPhotos.length,
      distinctCategoriesCount: distinctCategories.length,
      topSquadName,
      favouriteExperiences:
        profile.favouriteExperiences.length > 0
          ? profile.favouriteExperiences
          : participatedActs.slice(0, 3).map((a) => a.title),
      newInterestsDiscovered: distinctCategories.filter(
        (c) => !profile.interests.some((i) => i.toLowerCase() === c.toLowerCase())
      ),
      userInterests: profile.interests,
    });

    res.json({ wrapped });
  } catch (err) {
    console.error('Momentum wrapped error:', err);
    res.status(500).json({ error: 'Could not compute social momentum summary' });
  }
});

// Squad Chemistry Layer
app.get('/api/squads/:id/chemistry', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const groupId = Number(req.params.id);
    const [gRow] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
    if (!gRow) return res.status(404).json({ error: 'Squad not found' });

    const memRows = await db
      .select()
      .from(groupMemberships)
      .where(and(eq(groupMemberships.groupId, groupId), eq(groupMemberships.status, 'active')));
    if (!memRows.some((m) => m.userId === me.id)) {
      return res.status(403).json({ error: 'Join this squad to view chemistry insights' });
    }

    const memberIds = memRows.map((m) => m.userId);
    const [memberUsers, memberInts, memberSocials, groupActs, groupRooms, groupMemsCount, fbRows] =
      await Promise.all([
        db.select().from(users).where(inArray(users.id, memberIds)),
        db.select().from(userInterests).where(inArray(userInterests.userId, memberIds)),
        db.select().from(userSocialProfiles).where(inArray(userSocialProfiles.userId, memberIds)),
        db.select().from(activities).where(eq(activities.groupId, groupId)),
        db.select().from(gameRooms).where(eq(gameRooms.groupId, groupId)),
        db.select().from(memories).where(eq(memories.groupId, groupId)),
        db.select().from(groupDecisionFeedback).where(eq(groupDecisionFeedback.groupId, groupId)),
      ]);

    const userMap = new Map(memberUsers.map((u) => [u.id, u]));
    const rejectedCats = fbRows.filter((f) => f.signal === 'skipped').map((f) => f.category);

    const groupObj = {
      id: gRow.id,
      name: gRow.name,
      tagline: gRow.tagline,
      description: gRow.description,
      groupType: (gRow.groupType as any) || 'private',
      joinPolicy: (gRow.joinPolicy as any) || 'direct',
      avatarUrl: gRow.avatarUrl,
      coverUrl: gRow.coverUrl,
      accentColor: gRow.accentColor,
      sharedInterests: gRow.sharedInterests ?? [],
      savedIdeas: [],
      defaultMood: gRow.defaultMood,
      expiresAt: null,
      isArchived: gRow.isArchived,
      universityId: gRow.universityId,
      universityName: null,
      creatorId: gRow.creatorId,
      myStatus: 'active',
      myRole: 'member',
      unreadCount: 0,
      latestUpdate: null,
      members: memRows.map((m) => {
        const u = userMap.get(m.userId);
        return {
          userId: m.userId,
          role: m.role,
          status: m.status,
          name: u?.name || 'Member',
          username: u?.username || 'member',
          avatarUrl: u?.avatarUrl || null,
          batch: u?.batch || "UG '27",
          bio: u?.bio || '',
          interests: memberInts.filter((i) => i.userId === m.userId).map((i) => i.interest),
        };
      }),
      pendingRequests: [],
      messages: [],
      activities: groupActs.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        date: a.date,
        time: a.time,
        timeSlot: a.timeSlot,
        location: a.location,
        budgetPerPerson: a.budgetPerPerson,
        maxParticipants: a.maxParticipants,
        participantCount: memRows.length,
        status: a.status,
        category: a.category,
        activityType: a.activityType,
        imageUrl: a.imageUrl,
        organiserId: a.organiserId,
        organiserName: userMap.get(a.organiserId)?.name || 'Organiser',
        isParticipant: true,
      })),
      groupPolls: [],
    };

    const chemistry = computeSquadChemistry({
      group: groupObj,
      memberBudgets: memberUsers.map((u) => u.budgetPreference),
      memberEnergies: memberSocials.map((s) => s.socialEnergy),
      gamesPlayed: groupRooms.length,
      challengesCompleted: 0,
      memoriesCount: groupMemsCount.length,
      rejectedCategories: rejectedCats,
    });

    res.json({ chemistry });
  } catch (err) {
    console.error('Squad chemistry error:', err);
    res.status(500).json({ error: 'Could not compute squad chemistry' });
  }
});

// =========================================================================
// LOCATION MANAGEMENT, WEATHER, GOOGLE MAPS PROXIES & SMART MEETING POINT
// =========================================================================

const weatherCache = new Map<string, { expiresAt: number; data: WeatherSnapshot | null }>();
const nearbyPlacesCache = new Map<string, { expiresAt: number; places: NearbyPlaceItem[] }>();
const routeMatrixCache = new Map<string, { expiresAt: number; rows: Array<{ originIndex: number; destinationIndex: number; durationMinutes: number; distanceKm: number; ok: boolean }> }>();

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T, maxSize = 180) {
  if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, value);
}

function getGoogleMapsServerKey(): string | null {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  return key && key.length > 10 ? key : null;
}

const PRICE_LEVEL_MAP: Record<string, string> = {
  PRICE_LEVEL_FREE: 'Free',
  PRICE_LEVEL_INEXPENSIVE: '₹',
  PRICE_LEVEL_MODERATE: '₹₹',
  PRICE_LEVEL_EXPENSIVE: '₹₹₹',
  PRICE_LEVEL_VERY_EXPENSIVE: '₹₹₹₹',
};

function mapGooglePlaceToNearbyItem(
  p: any,
  origin: { lat: number; lng: number }
): NearbyPlaceItem | null {
  const lat = p?.location?.latitude;
  const lng = p?.location?.longitude;
  const name = p?.displayName?.text;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !name) return null;
  const distKm = Number(calculateHaversineKm(origin, { lat, lng }).toFixed(1));
  const id = typeof p.id === 'string' && p.id ? p.id : `${name}-${lat.toFixed(4)}-${lng.toFixed(4)}`;
  const shortAddr = p.shortFormattedAddress || p.formattedAddress || 'Nearby area';
  const queryAddr = encodeURIComponent(`${name}, ${p.formattedAddress || shortAddr}`);
  const googleMapsUri =
    typeof p?.googleMapsLinks?.placeUri === 'string' && p.googleMapsLinks.placeUri
      ? p.googleMapsLinks.placeUri
      : typeof p?.googleMapsUri === 'string' && p.googleMapsUri
      ? p.googleMapsUri
      : `https://www.google.com/maps/search/?api=1&query=${queryAddr}`;
  const directionsUri =
    typeof p?.googleMapsLinks?.directionsUri === 'string' && p.googleMapsLinks.directionsUri
      ? p.googleMapsLinks.directionsUri
      : `https://www.google.com/maps/dir/?api=1&destination=${queryAddr}`;
  const photoName =
    Array.isArray(p.photos) && typeof p.photos[0]?.name === 'string' && p.photos[0].name
      ? p.photos[0].name
      : null;

  return {
    id,
    name,
    shortAddress: shortAddr,
    formattedAddress: p.formattedAddress || undefined,
    categoryLabel: p.primaryTypeDisplayName?.text || (Array.isArray(p.types) && p.types[0] ? String(p.types[0]).replace(/_/g, ' ') : 'Spot'),
    types: Array.isArray(p.types) ? p.types.slice(0, 6) : [],
    lat,
    lng,
    distanceKm: distKm,
    rating: typeof p.rating === 'number' ? Number(p.rating.toFixed(1)) : null,
    userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
    priceLevel: p.priceLevel && PRICE_LEVEL_MAP[p.priceLevel] ? PRICE_LEVEL_MAP[p.priceLevel] : null,
    openNow: typeof p?.currentOpeningHours?.openNow === 'boolean' ? p.currentOpeningHours.openNow : null,
    googleMapsUri,
    directionsUri,
    imageUrl: photoName ? `/api/places/photo?name=${encodeURIComponent(photoName)}` : null,
    source: 'google_places',
  };
}

async function fetchGooglePlacesNearbyOrText(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  query?: string;
  includedTypes?: string[];
  maxResultCount?: number;
  openNowOnly?: boolean;
  priceLevels?: string[];
}): Promise<{ configured: boolean; places: NearbyPlaceItem[]; error?: string }> {
  const apiKey = getGoogleMapsServerKey();
  if (!apiKey) {
    return { configured: false, places: [] };
  }

  const cacheKey = JSON.stringify({
    lat: Number(params.lat.toFixed(3)),
    lng: Number(params.lng.toFixed(3)),
    r: params.radiusMeters,
    q: params.query || '',
    t: params.includedTypes || [],
    open: Boolean(params.openNowOnly),
    p: params.priceLevels || [],
  });
  const cached = nearbyPlacesCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { configured: true, places: cached.places };
  }

  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.shortFormattedAddress',
    'places.location',
    'places.primaryTypeDisplayName',
    'places.types',
    'places.rating',
    'places.userRatingCount',
    'places.priceLevel',
    'places.currentOpeningHours.openNow',
    'places.photos.name',
    'places.googleMapsUri',
    'places.googleMapsLinks',
  ].join(',');

  const radius = Math.min(45000, Math.max(500, Math.round(params.radiusMeters || 5000)));
  const maxResultCount = Math.min(18, Math.max(4, params.maxResultCount ?? 12));

  try {
    const useTextSearch = Boolean(params.query && params.query.trim().length > 0);
    const endpoint = useTextSearch
      ? 'https://places.googleapis.com/v1/places:searchText'
      : 'https://places.googleapis.com/v1/places:searchNearby';

    const body: Record<string, unknown> = useTextSearch
      ? {
          textQuery: params.query!.trim(),
          maxResultCount,
          locationBias: {
            circle: {
              center: { latitude: params.lat, longitude: params.lng },
              radius,
            },
          },
          ...(params.openNowOnly ? { openNow: true } : {}),
          ...(params.priceLevels?.length ? { priceLevels: params.priceLevels } : {}),
        }
      : {
          includedTypes:
            params.includedTypes && params.includedTypes.length > 0
              ? params.includedTypes
              : ['cafe', 'restaurant', 'park', 'bowling_alley', 'movie_theater', 'amusement_center'],
          maxResultCount,
          rankPreference: 'POPULARITY',
          locationRestriction: {
            circle: {
              center: { latitude: params.lat, longitude: params.lng },
              radius,
            },
          },
        };

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': MAPS_ATTRIBUTION_ID,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5500),
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      return { configured: true, places: [], error: `Places API returned ${resp.status}: ${text.slice(0, 120)}` };
    }

    const data: any = await resp.json();
    const rawPlaces = Array.isArray(data?.places) ? data.places : [];
    const mapped = rawPlaces
      .map((p: any) => mapGooglePlaceToNearbyItem(p, { lat: params.lat, lng: params.lng }))
      .filter((item: NearbyPlaceItem | null): item is NearbyPlaceItem => {
        if (!item) return false;
        if (params.openNowOnly && item.openNow === false) return false;
        return true;
      });

    setBoundedCache(nearbyPlacesCache, cacheKey, {
      expiresAt: Date.now() + 5 * 60 * 1000,
      places: mapped,
    });
    return { configured: true, places: mapped };
  } catch (err: any) {
    return { configured: true, places: [], error: err?.message || 'Places lookup timed out' };
  }
}

app.get('/api/places/photo', async (req, res) => {
  try {
    const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    if (!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(rawName)) {
      return res.status(400).end();
    }
    const apiKey = getGoogleMapsServerKey();
    if (!apiKey) {
      return res.status(404).end();
    }
    const url = `https://places.googleapis.com/v1/${rawName}/media?maxWidthPx=900`;
    const upstream = await fetch(url, {
      headers: { 'X-Goog-Api-Key': apiKey },
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
    });
    if (!upstream.ok) {
      return res.status(404).end();
    }
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buf);
  } catch {
    return res.status(404).end();
  }
});

app.get('/api/location', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    let uniShort: string | null = null;
    if (me.universityId) {
      const [uni] = await db.select().from(universities).where(eq(universities.id, me.universityId)).limit(1);
      uniShort = uni?.shortName ?? uni?.name ?? null;
    }
    const fallback = resolveDefaultUserLocation({ universityName: uniShort });
    const city = me.locationCity || fallback.city;
    const locality = me.locationLocality || fallback.locality;
    const hideExact = me.hideExactLocation !== false;
    const rawLabel = me.locationLabel || `${locality}, ${city}`;
    res.json({
      location: {
        city,
        locality,
        label: maskExactLocationLabel({ city, locality, label: rawLabel }, hideExact),
        lat: typeof me.locationLat === 'number' ? me.locationLat : fallback.lat,
        lng: typeof me.locationLng === 'number' ? me.locationLng : fallback.lng,
        source: me.locationSource || fallback.source,
        hideExactLocation: hideExact,
        savedLocations: Array.isArray(me.savedLocationsJson) ? me.savedLocationsJson : [],
      },
      presets: CITY_PRESETS,
    });
  } catch (err) {
    console.error('Get location error:', err);
    res.status(500).json({ error: 'Could not load location preferences' });
  }
});

app.put('/api/location', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const { city, locality, label, lat, lng, source, hideExactLocation } = req.body ?? {};
    const cleanCity = typeof city === 'string' && city.trim() ? city.trim().slice(0, 80) : me.locationCity || 'Delhi NCR';
    const cleanLocality =
      typeof locality === 'string' && locality.trim() ? locality.trim().slice(0, 90) : me.locationLocality || cleanCity;
    const nextHideExact =
      typeof hideExactLocation === 'boolean' ? hideExactLocation : me.hideExactLocation !== false;
    const rawLabel =
      typeof label === 'string' && label.trim() ? label.trim().slice(0, 140) : `${cleanLocality}, ${cleanCity}`;
    const maskedLabel = maskExactLocationLabel({ city: cleanCity, locality: cleanLocality, label: rawLabel }, nextHideExact);
    let cleanLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : me.locationLat ?? 28.9472;
    let cleanLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : me.locationLng ?? 77.1025;
    let resolvedCity = cleanCity;
    let resolvedLocality = cleanLocality;
    if (source === 'manual' && cleanCity === cleanLocality) {
      const geo = await geocodePlaceViaOsm(cleanLocality);
      if (geo) {
        cleanLat = geo.lat;
        cleanLng = geo.lng;
        resolvedCity = geo.city || cleanCity;
        resolvedLocality = geo.locality || cleanLocality;
      }
    }
    const cleanSource =
      source === 'gps' || source === 'preset' || source === 'map_pin' ? source : 'manual';

    await db
      .update(users)
      .set({
        locationCity: resolvedCity,
        locationLocality: resolvedLocality,
        locationLabel: maskedLabel,
        locationLat: cleanLat,
        locationLng: cleanLng,
        locationSource: cleanSource,
        hideExactLocation: nextHideExact,
      })
      .where(eq(users.id, me.id));

    res.json({
      location: {
        city: resolvedCity,
        locality: resolvedLocality,
        label: maskedLabel,
        lat: cleanLat,
        lng: cleanLng,
        source: cleanSource,
        hideExactLocation: nextHideExact,
        savedLocations: Array.isArray(me.savedLocationsJson) ? me.savedLocationsJson : [],
      },
    });
  } catch (err) {
    console.error('Update location error:', err);
    res.status(500).json({ error: 'Could not update active location' });
  }
});

app.post('/api/location/saved', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const { label, city, locality, lat, lng, kind } = req.body ?? {};
    if (typeof label !== 'string' || !label.trim() || typeof lat !== 'number' || typeof lng !== 'number') {
      return res.status(400).json({ error: 'Valid place label and coordinates are required.' });
    }
    const existing = (Array.isArray(me.savedLocationsJson) ? me.savedLocationsJson : []) as unknown as SavedLocationItem[];
    const nextKind =
      kind === 'home' || kind === 'campus' || kind === 'hangout' ? kind : 'custom';
    const nextList = upsertSavedLocations(existing, {
      id: `${Date.now()}`,
      label: label.trim().slice(0, 80),
      city: typeof city === 'string' && city.trim() ? city.trim().slice(0, 80) : me.locationCity || 'Delhi NCR',
      locality:
        typeof locality === 'string' && locality.trim()
          ? locality.trim().slice(0, 80)
          : label.trim().slice(0, 80),
      lat,
      lng,
      kind: nextKind,
      savedAt: new Date().toISOString(),
    } as any);

    await db
      .update(users)
      .set({ savedLocationsJson: nextList as unknown as SavedLocationEntry[] })
      .where(eq(users.id, me.id));

    res.json({ savedLocations: nextList });
  } catch (err) {
    console.error('Save location error:', err);
    res.status(500).json({ error: 'Could not save location' });
  }
});

app.delete('/api/location/saved/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const targetId = String(req.params.id || '');
    const existing: SavedLocationEntry[] = Array.isArray(me.savedLocationsJson) ? me.savedLocationsJson : [];
    const nextList = existing.filter((item) => item.id !== targetId);
    await db
      .update(users)
      .set({ savedLocationsJson: nextList })
      .where(eq(users.id, me.id));
    res.json({ savedLocations: nextList });
  } catch (err) {
    console.error('Delete saved location error:', err);
    res.status(500).json({ error: 'Could not delete saved location' });
  }
});

app.get('/api/location/weather', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const lat = Number(req.query.lat ?? me.locationLat ?? 28.9472);
    const lng = Number(req.query.lng ?? me.locationLng ?? 77.1025);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.json({ weather: null });
    }
    const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json({ weather: cached.data });
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&current=temperature_2m,weather_code&timezone=auto`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!resp.ok) {
      setBoundedCache(weatherCache, cacheKey, { expiresAt: Date.now() + 2 * 60 * 1000, data: null });
      return res.json({ weather: null });
    }
    const json: any = await resp.json();
    const temp = json?.current?.temperature_2m;
    const code = json?.current?.weather_code;
    if (typeof temp !== 'number' || typeof code !== 'number') {
      return res.json({ weather: null });
    }
    const mapped = formatWeatherConditionLabel(code);
    const weather: WeatherSnapshot = {
      temperatureC: Math.round(temp),
      weatherCode: code,
      conditionLabel: mapped.label,
      isRainy: mapped.isRainOrStorm,
      isOutdoorFriendly: !mapped.isRainOrStorm && !mapped.isHotOutdoor,
      observedAt: new Date().toISOString(),
    };
    setBoundedCache(weatherCache, cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data: weather });
    res.json({ weather });
  } catch {
    res.json({ weather: null });
  }
});

app.get('/api/maps/config', requireAuth, async (_req: AuthRequest, res) => {
  res.json({
    serverPlacesConfigured: true,
    clientMapConfigured: true,
    attributionId: 'osm_free_v1',
  });
});

app.post('/api/maps/autocomplete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 120) : '';
    if (!query || query.length < 2) {
      return res.json({ suggestions: [] });
    }

    const presetMatches: LocationAutocompleteItem[] = matchPresetLocalities(query).map((m) => ({
      id: `preset-${m.city}-${m.locality}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      label: `${m.locality}, ${m.city}`,
      city: m.city,
      locality: m.locality,
      lat: m.lat,
      lng: m.lng,
      source: 'preset',
    }));

    try {
      const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=6&addressdetails=1`;
      const resp = await fetch(nominatimUrl, {
        headers: { 'User-Agent': 'SocialiseApp/1.0 (support@socialise.app)' },
        signal: AbortSignal.timeout(4500),
      });
      if (resp.ok) {
        const data: any = await resp.json();
        const osmItems: LocationAutocompleteItem[] = (Array.isArray(data) ? data : [])
          .filter((item: any) => item?.lat && item?.lon && item?.display_name)
          .map((item: any) => {
            const displayName = String(item.display_name);
            const parts = displayName.split(',').map((p) => p.trim()).filter(Boolean);
            return {
              id: `osm-${item.place_id}`,
              label: displayName,
              locality: parts[0] || displayName,
              city: parts.length > 1 ? parts[parts.length - 2] || parts[parts.length - 1] : 'India',
              lat: Number(item.lat),
              lng: Number(item.lon),
              source: 'google_places' as const,
            };
          });
        const combined = [...osmItems, ...presetMatches].slice(0, 8);
        return res.json({ suggestions: combined, configured: true });
      }
    } catch {
      // Fall through to presets
    }

    return res.json({ suggestions: presetMatches, configured: true });
  } catch (err) {
    console.error('Autocomplete error:', err);
    res.status(500).json({ error: 'Autocomplete failed' });
  }
});

app.post('/api/maps/place-details', requireAuth, async (req: AuthRequest, res) => {
  try {
    const placeId = typeof req.body?.placeId === 'string' ? req.body.placeId.trim() : '';
    if (!placeId) return res.status(400).json({ error: 'placeId is required' });
    res.json({
      place: {
        placeId,
        label: 'Selected Area',
        city: req.dbUser?.locationCity || 'Delhi NCR',
        locality: req.dbUser?.locationLocality || 'Selected Hub',
        lat: req.dbUser?.locationLat ?? 28.6315,
        lng: req.dbUser?.locationLng ?? 77.2167,
      },
    });
  } catch (err) {
    console.error('Place details error:', err);
    res.status(500).json({ error: 'Failed to resolve place details' });
  }
});

app.post('/api/maps/reverse-geocode', requireAuth, async (req: AuthRequest, res) => {
  try {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Valid lat/lng coordinates are required' });
    }

    try {
      const revUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14`;
      const resp = await fetch(revUrl, {
        headers: { 'User-Agent': 'SocialiseApp/1.0 (support@socialise.app)' },
        signal: AbortSignal.timeout(4500),
      });
      if (resp.ok) {
        const data: any = await resp.json();
        if (data && data.address) {
          const city = data.address.city || data.address.town || data.address.state_district || 'Delhi NCR';
          const locality = data.address.suburb || data.address.neighbourhood || data.address.road || city;
          const label = data.display_name || `${locality}, ${city}`;
          return res.json({
            city,
            locality,
            label,
            lat,
            lng,
            source: 'osm_nominatim',
          });
        }
      }
    } catch {
      // Fall through to nearest preset lookup
    }

    let bestCity = 'Delhi NCR';
    let bestLocality = 'Pinned Area';
    let bestDist = Infinity;
    for (const preset of CITY_PRESETS) {
      for (const loc of preset.localities) {
        const d = calculateHaversineKm({ lat, lng }, { lat: loc.lat, lng: loc.lng });
        if (d < bestDist) {
          bestDist = d;
          bestCity = preset.city;
          bestLocality = d <= 18 ? loc.locality : `Near ${loc.locality}`;
        }
      }
    }
    return res.json({
      city: bestCity,
      locality: bestLocality,
      label: `${bestLocality}, ${bestCity}`,
      lat,
      lng,
      source: 'preset_nearest',
    });
  } catch (err) {
    console.error('Reverse geocode error:', err);
    res.status(500).json({ error: 'Reverse geocoding failed' });
  }
});

app.post('/api/maps/nearby', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const lat = typeof req.body?.lat === 'number' ? req.body.lat : me.locationLat ?? 28.9472;
    const lng = typeof req.body?.lng === 'number' ? req.body.lng : me.locationLng ?? 77.1025;
    const radiusMeters = typeof req.body?.radiusMeters === 'number' ? req.body.radiusMeters : 5000;
    const query = typeof req.body?.query === 'string' ? req.body.query.trim().toLowerCase() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim().toLowerCase() : 'all';

    const candidateLocalities: Array<{
      name: string;
      shortAddress: string;
      categoryLabel: string;
      types: string[];
      lat: number;
      lng: number;
      rating: number;
      userRatingCount: number;
    }> = [];

    for (const preset of CITY_PRESETS) {
      for (const loc of preset.localities) {
        const distKm = calculateHaversineKm({ lat, lng }, { lat: loc.lat, lng: loc.lng });
        if (distKm * 1000 <= radiusMeters * 1.5) {
          candidateLocalities.push({
            name: loc.locality,
            shortAddress: loc.label,
            categoryLabel: loc.vibeTags[0] || 'Hangout',
            types: loc.vibeTags,
            lat: loc.lat,
            lng: loc.lng,
            rating: 4.5,
            userRatingCount: 120,
          });
          candidateLocalities.push({
            name: `${loc.locality} Cafe & Social`,
            shortAddress: `Near ${loc.locality}, ${preset.city}`,
            categoryLabel: 'Cafe',
            types: ['cafe', 'restaurant'],
            lat: loc.lat + 0.003,
            lng: loc.lng + 0.003,
            rating: 4.6,
            userRatingCount: 88,
          });
          candidateLocalities.push({
            name: `${loc.locality} Arena & Games`,
            shortAddress: `Entertainment Zone, ${preset.city}`,
            categoryLabel: 'Gaming',
            types: ['bowling_alley', 'amusement_center'],
            lat: loc.lat - 0.003,
            lng: loc.lng + 0.002,
            rating: 4.7,
            userRatingCount: 210,
          });
        }
      }
    }

    let filtered = candidateLocalities.filter((p) => {
      if (query && !p.name.toLowerCase().includes(query) && !p.shortAddress.toLowerCase().includes(query)) {
        return false;
      }
      if (category !== 'all') {
        const matchesCategory = p.types.some((t) => t.includes(category)) || p.categoryLabel.toLowerCase().includes(category);
        if (!matchesCategory) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      filtered = candidateLocalities.slice(0, 8);
    }

    const places: NearbyPlaceItem[] = filtered.slice(0, 12).map((p, idx) => {
      const dist = calculateHaversineKm({ lat, lng }, { lat: p.lat, lng: p.lng });
      return {
        id: `osm-place-${idx}-${Math.round(p.lat * 1000)}`,
        name: p.name,
        shortAddress: p.shortAddress,
        formattedAddress: p.shortAddress,
        categoryLabel: p.categoryLabel,
        types: p.types,
        lat: p.lat,
        lng: p.lng,
        distanceKm: Number(dist.toFixed(1)),
        rating: p.rating,
        userRatingCount: p.userRatingCount,
        priceLevel: '₹₹ · Moderate',
        openNow: true,
        googleMapsUri: `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=16/${p.lat}/${p.lng}`,
        directionsUri: `https://www.openstreetmap.org/directions?route=${lat}%2C${lng}%3B${p.lat}%2C${p.lng}`,
        source: 'google_places',
      };
    });

    res.json({ configured: true, places });
  } catch (err) {
    console.error('Nearby places error:', err);
    res.status(500).json({ error: 'Failed to load nearby places' });
  }
});

app.post('/api/meeting-point/calculate', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const rawOrigins = Array.isArray(req.body?.origins) ? req.body.origins : [];
    const origins: MeetingParticipantOrigin[] = rawOrigins
      .filter(
        (o: any) =>
          o &&
          typeof o.id === 'string' &&
          typeof o.name === 'string' &&
          typeof o.lat === 'number' &&
          typeof o.lng === 'number'
      )
      .slice(0, 6)
      .map((o: any) => ({
        id: String(o.id),
        name: String(o.name).trim().slice(0, 40),
        localityLabel:
          typeof o.localityLabel === 'string' && o.localityLabel.trim()
            ? o.localityLabel.trim().slice(0, 60)
            : 'Selected area',
        lat: Number(o.lat),
        lng: Number(o.lng),
        travelMode:
          o.travelMode === 'DRIVE' ||
          o.travelMode === 'WALK' ||
          o.travelMode === 'TWO_WHEELER'
            ? o.travelMode
            : 'TRANSIT',
        maxTravelMinutes: typeof o.maxTravelMinutes === 'number' ? Math.max(10, Math.min(120, o.maxTravelMinutes)) : 45,
      }));

    if (origins.length < 2) {
      return res.status(400).json({ error: 'Please select at least 2 participants with starting areas.' });
    }

    const strategy: MeetingRankingStrategy =
      req.body?.strategy === 'fastest' ||
      req.body?.strategy === 'experience' ||
      req.body?.strategy === 'budget'
        ? req.body.strategy
        : 'fair';
    const preference: MeetingPreferenceBias =
      req.body?.preference === 'near_transit' ||
      req.body?.preference === 'near_participant' ||
      req.body?.preference === 'easiest_transit'
        ? req.body.preference
        : 'central';
    const nearParticipantId =
      typeof req.body?.nearParticipantId === 'string' ? req.body.nearParticipantId : null;
    const venueTypeHint =
      typeof req.body?.venueTypeHint === 'string' ? req.body.venueTypeHint.trim() : '';

    // Limit to 4 hubs if 6 origins so origin*dest <= 24 (Routes Matrix 25-element cap on TRANSIT)
    const maxHubs = origins.length >= 5 ? 4 : 6;
    const hubs: MeetingHubCandidate[] = generateCandidateHubs(
      origins,
      preference,
      nearParticipantId
    ).slice(0, maxHubs);

    const legMatrix = new Map<string, { durationMinutes: number; distanceKm: number; dataSource: 'osrm_free_routes' | 'estimated_fallback' }>();

    // Use free OSRM public table API or haversine estimation when free
    try {
      const coords = [
        ...origins.map((o) => `${o.lng},${o.lat}`),
        ...hubs.map((h) => `${h.lng},${h.lat}`),
      ].join(';');
      const sources = origins.map((_, i) => i).join(';');
      const destinations = hubs.map((_, i) => origins.length + i).join(';');
      const osrmUrl = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=${sources}&destinations=${destinations}&annotations=duration,distance`;

      const resp = await fetch(osrmUrl, { signal: AbortSignal.timeout(4500) });
      if (resp.ok) {
        const json: any = await resp.json();
        if (json && json.code === 'Ok' && Array.isArray(json.durations) && Array.isArray(json.distances)) {
          origins.forEach((origin, oIdx) => {
            hubs.forEach((hub, hIdx) => {
              const durSec = json.durations[oIdx]?.[hIdx];
              const distMeters = json.distances[oIdx]?.[hIdx];
              if (typeof durSec === 'number' && Number.isFinite(durSec) && durSec >= 0) {
                const durationMinutes = Math.max(2, Math.round(durSec / 60));
                const distanceKm = typeof distMeters === 'number' && Number.isFinite(distMeters)
                  ? Number((distMeters / 1000).toFixed(1))
                  : Number(calculateHaversineKm(origin, hub).toFixed(1));
                legMatrix.set(`${origin.id}::${hub.id}`, {
                  durationMinutes,
                  distanceKm,
                  dataSource: 'osrm_free_routes',
                });
              }
            });
          });
        }
      }
    } catch {
      // Fallback to haversine estimation
    }

    const hubsWithLegs = hubs.map((hub) => {
      const legs: ParticipantLegMetric[] = origins.map((o) => {
        const live = legMatrix.get(`${o.id}::${hub.id}`);
        const km = live?.distanceKm ?? Number(calculateHaversineKm(o, hub).toFixed(1));
        const durationMinutes = live?.durationMinutes ?? estimateFallbackTravelMinutes(km, o.travelMode);
        const dataSource = live?.dataSource ?? 'estimated_fallback';
        return {
          participantId: o.id,
          participantName: o.name,
          originLocality: o.localityLabel,
          travelMode: o.travelMode,
          durationMinutes,
          distanceKm: km,
          withinCap: durationMinutes <= (o.maxTravelMinutes ?? 45),
          dataSource,
        };
      });
      return { hub, legs };
    });

    const ranked = scoreMeetingHubs({
      origins,
      hubsWithLegs,
      strategy,
      preference,
      nearParticipantId,
    });

    let topHubPlaces: NearbyPlaceItem[] = [];
    if (ranked.length > 0) {
      const topHub = ranked[0].hub;
      if (topHub.id === 'balanced-midpoint') {
        const avgLat = origins.reduce((s, o) => s + o.lat, 0) / origins.length;
        const avgLng = origins.reduce((s, o) => s + o.lng, 0) / origins.length;
        try {
          const revUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${avgLat}&lon=${avgLng}&zoom=14`;
          const revResp = await fetch(revUrl, {
            headers: { 'User-Agent': 'SocialiseApp/1.0' },
            signal: AbortSignal.timeout(3000),
          });
          if (revResp.ok) {
            const revJson: any = await revResp.json();
            const sub = revJson?.address?.suburb || revJson?.address?.neighbourhood || revJson?.address?.city;
            const cty = revJson?.address?.city || revJson?.address?.town || topHub.city;
            if (sub) {
              topHub.name = `${sub} Midpoint`;
              topHub.locality = sub;
              topHub.city = cty || 'Local Area';
            }
          }
        } catch {
          // Keep balanced-midpoint fallback
        }
      }

      const liveSpots = await fetchLiveOsmLocalSpots(topHub.lat, topHub.lng, topHub.name);
      if (liveSpots.length > 0) {
        topHubPlaces = liveSpots.slice(0, 6).map((p, idx) => {
          const dist = calculateHaversineKm(topHub, { lat: p.lat, lng: p.lng });
          return {
            id: `top-hub-place-${idx}-${Math.round(p.lat * 1000)}`,
            name: p.name,
            shortAddress: `${p.address}, ${topHub.city}`,
            formattedAddress: `${p.address}, ${topHub.name}, ${topHub.city}`,
            categoryLabel: p.category,
            types: [p.amenity],
            lat: p.lat,
            lng: p.lng,
            distanceKm: Number(dist.toFixed(1)),
            rating: 4.5,
            userRatingCount: 110,
            priceLevel: '₹₹ · Moderate',
            openNow: true,
            googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${topHub.name} ${topHub.city}`)}`,
            directionsUri: `https://www.openstreetmap.org/directions?route=${topHub.lat}%2C${topHub.lng}%3B${p.lat}%2C${p.lng}`,
            source: 'google_places',
          };
        });
      } else {
        const candidateLocalities = [
          { name: `${topHub.name} Hangout Cafes`, shortAddress: `Central ${topHub.name}, ${topHub.city}`, categoryLabel: 'Cafe', types: ['cafe', 'restaurant'], lat: topHub.lat + 0.002, lng: topHub.lng + 0.002, rating: 4.5, userRatingCount: 94 },
          { name: `${topHub.name} Promenade & Food`, shortAddress: `${topHub.name}, ${topHub.city}`, categoryLabel: 'Food', types: ['restaurant', 'park'], lat: topHub.lat - 0.002, lng: topHub.lng + 0.001, rating: 4.6, userRatingCount: 112 },
        ];
        topHubPlaces = candidateLocalities.map((p, idx) => {
          const dist = calculateHaversineKm(topHub, { lat: p.lat, lng: p.lng });
          return {
            id: `top-hub-place-${idx}-${Math.round(p.lat * 1000)}`,
            name: p.name,
            shortAddress: p.shortAddress,
            formattedAddress: p.shortAddress,
            categoryLabel: p.categoryLabel,
            types: p.types,
            lat: p.lat,
            lng: p.lng,
            distanceKm: Number(dist.toFixed(1)),
            rating: p.rating,
            userRatingCount: p.userRatingCount,
            priceLevel: '₹₹ · Moderate',
            openNow: true,
            googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${topHub.city}`)}`,
            directionsUri: `https://www.openstreetmap.org/directions?route=${topHub.lat}%2C${topHub.lng}%3B${p.lat}%2C${p.lng}`,
            source: 'google_places',
          };
        });
      }
    }

    res.json({
      hubs: ranked,
      topHubPlaces,
      routesConfigured: true,
      placesConfigured: true,
      dataSource: ranked[0]?.dataSource ?? 'osrm_free_routes',
    });
  } catch (err) {
    console.error('Meeting point calculate error:', err);
    res.status(500).json({ error: 'Could not calculate meeting points' });
  }
});

app.post('/api/recommendations/refine', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const profile = await getOrCreateSocialProfile(me.id);

    const mode =
      req.body?.mode === 'with_people' || req.body?.mode === 'meet_people'
        ? req.body.mode
        : 'just_me';
    const refinement = typeof req.body?.refinement === 'string' ? req.body.refinement.trim() : '';
    const basePrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 180) : '';
    const city =
      typeof req.body?.city === 'string' && req.body.city.trim()
        ? req.body.city.trim()
        : me.locationCity || 'Delhi NCR';
    const locality =
      typeof req.body?.locality === 'string' && req.body.locality.trim()
        ? req.body.locality.trim()
        : me.locationLocality || city;
    const isRainy = Boolean(req.body?.isRainy);
    const excludeTitles = Array.isArray(req.body?.excludeTitles)
      ? req.body.excludeTitles.filter((t: unknown): t is string => typeof t === 'string')
      : [];

    let budgetCap = profile.preferredSpendingMax || me.budgetPreference || 350;
    let combinedPrompt = [basePrompt, refinement].filter(Boolean).join(' · ');

    if (refinement === 'cheaper') {
      budgetCap = Math.max(0, Math.min(200, Math.round(budgetCap * 0.6)));
      combinedPrompt = `${basePrompt} under ₹${budgetCap}, budget-friendly or free`.trim();
    } else if (refinement === 'closer') {
      combinedPrompt = `${basePrompt} within short walking distance right inside ${locality}`.trim();
    } else if (refinement === 'indoors') {
      combinedPrompt = `${basePrompt} cozy indoor cafes, lounges, board games, or sheltered spots`.trim();
    } else if (refinement === 'more_social') {
      combinedPrompt = `${basePrompt} lively social group games, conversations, or bustling spots`.trim();
    } else if (refinement === 'more_energetic') {
      combinedPrompt = `${basePrompt} active sports, challenges, or high-energy outdoors`.trim();
    }

    const aiResult = await generateLocationAiRecommendations({
      userId: me.id,
      meName: me.name,
      myInterests: profile.interests,
      myEnergy: profile.socialEnergy,
      budgetCap,
      mode,
      intentPrompt: combinedPrompt,
      city,
      locality,
      companionSummary: '',
      companionNames: [],
      excludeTitles,
      isRainy: isRainy || refinement === 'indoors',
    });

    res.json({
      cards: aiResult.cards,
      summaryLine: aiResult.summaryLine,
      mode,
      appliedRefinement: refinement || 'custom',
      source: aiResult.source,
    });
  } catch (err) {
    console.error('Refine recommendations error:', err);
    res.status(500).json({ error: 'Could not refine recommendations' });
  }
});

// Dedicated AI Spot Activity Engine: Wherever someone is, AI immediately suggests what to do there with another person / crew / solo
app.post('/api/ai/spot-activities', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReady();
    const me = req.dbUser!;
    const place =
      typeof req.body?.place === 'string' && req.body.place.trim()
        ? req.body.place.trim().slice(0, 120)
        : me.locationLocality || 'Your Current Spot';
    const city =
      typeof req.body?.city === 'string' && req.body.city.trim()
        ? req.body.city.trim().slice(0, 80)
        : me.locationCity || '';
    const placeWithCity =
      city && !place.toLowerCase().includes(city.toLowerCase()) ? `${place} (${city})` : place;
    const mode =
      req.body?.mode === 'with_people' || req.body?.mode === 'meet_people'
        ? req.body.mode
        : 'just_me';
    const withWhom =
      typeof req.body?.withWhom === 'string' && req.body.withWhom.trim()
        ? req.body.withWhom.trim().slice(0, 80)
        : '';
    const mood =
      typeof req.body?.mood === 'string' && req.body.mood.trim()
        ? req.body.mood.trim().slice(0, 40)
        : 'Social';
    const timeSlot =
      typeof req.body?.timeSlot === 'string' && req.body.timeSlot.trim()
        ? req.body.timeSlot.trim().slice(0, 40)
        : 'Now';

    const prompt = `You are the SOCIALISE Pure-AI Spot Engine. You work ANYWHERE on Earth—universities, cafes, parks, neighborhoods, malls, hostels, beaches, or cities—without relying on any predetermined venue database.

"${me.name.split(' ')[0]}" is currently at: "${placeWithCity}".
Social context: "${
      mode === 'with_people'
        ? `with ${withWhom || 'another person / friend / squad'}`
        : mode === 'meet_people'
        ? 'wants to do something interactive with another person or open table nearby'
        : 'solo or easy 1-on-1 spontaneous idea'
    }".
Mood: "${mood}" | Local time: "${timeSlot}"
Interests: ${(me.preferredCategories || []).slice(0, 4).join(', ') || 'food, games, music, outdoors'}.

Suggest exactly 3 concrete, fun, spontaneous things you can do RIGHT AT OR IMMEDIATELY AROUND "${placeWithCity}" (always showing what you can do together with another person or solo).
NEVER assume or mention Ashoka University, Sonipat, Murthal, or Chai Shai unless the user's location explicitly asks for them.`;

    const ai = getGeminiClient();
    if (ai && !geminiQuotaGuard.isOnCooldown('gemini-4-hydrogen')) {
      try {
        const resp = await Promise.race([
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  spotHeadline: { type: Type.STRING },
                  activities: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        title: { type: Type.STRING },
                        category: { type: Type.STRING },
                        whatToDo: { type: Type.STRING },
                        whyHere: { type: Type.STRING },
                        gameOrIcebreaker: { type: Type.STRING },
                        durationMinutes: { type: Type.NUMBER },
                        costEstimate: { type: Type.NUMBER },
                        energyLevel: { type: Type.STRING },
                        actionPill: { type: Type.STRING },
                      },
                      required: [
                        'title',
                        'category',
                        'whatToDo',
                        'whyHere',
                        'gameOrIcebreaker',
                        'durationMinutes',
                        'costEstimate',
                        'energyLevel',
                      ],
                    },
                  },
                },
                required: ['spotHeadline', 'activities'],
              },
            },
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 12000)),
        ]);
        if (resp && resp.text) {
          const parsed = JSON.parse(resp.text);
          if (parsed && Array.isArray(parsed.activities) && parsed.activities.length > 0) {
            return res.json({
              place,
              spotHeadline:
                parsed.spotHeadline || `AI Spot Spotlight: 3 things to do right at ${place}.`,
              activities: parsed.activities.slice(0, 3).map((a: any, idx: number) => ({
                id: String(a.id || `spot-ai-${Date.now()}-${idx}`),
                title: String(a.title || 'Spontaneous Hangout'),
                category: String(a.category || 'Chill & Talk'),
                whatToDo: String(a.whatToDo || ''),
                whyHere: String(a.whyHere || ''),
                gameOrIcebreaker: String(a.gameOrIcebreaker || ''),
                durationMinutes: Math.max(15, Math.min(180, Number(a.durationMinutes) || 35)),
                costEstimate: Math.max(0, Math.round(Number(a.costEstimate) || 0)),
                energyLevel: String(a.energyLevel || 'Chill'),
                actionPill: String(a.actionPill || 'Start Hangout'),
              })),
              source: 'gemini',
            });
          }
        }
      } catch (geminiErr) {
        logGeminiFailureOnce('spot-activities', 'gemini-4-hydrogen', geminiErr);
      }
    }

    const fallbackActivities = [
      {
        id: 'spot-fb-1',
        title: `${place} Tasting & Rapid Table Game`,
        category: 'Food & Drink',
        whatToDo: `Grab snacks or drinks for two at ${place} under ₹150, then challenge each other to a fast 15-minute trivia or card round.`,
        whyHere: `Relaxed seating and bustling energy around ${place} make low-pressure banter easy.`,
        gameOrIcebreaker: 'Hot Take Showdown: Share your wildest unpopular opinion on music or food in 20 seconds.',
        durationMinutes: 40,
        costEstimate: 120,
        energyLevel: 'Chill',
        actionPill: 'Grab Food',
      },
      {
        id: 'spot-fb-2',
        title: 'Two-Person Photo & Song Swap Walk',
        category: 'Creative & Music',
        whatToDo: `Walk a 20-minute loop through ${place}, trade earbuds to play one underrated track each, and spot the funniest street detail.`,
        whyHere: `Easy to do anywhere around ${place} with zero booking or setup.`,
        gameOrIcebreaker: 'AUX Roulette: Hit shuffle on your liked songs and defend the first song that plays.',
        durationMinutes: 30,
        costEstimate: 0,
        energyLevel: 'Moderate',
        actionPill: 'Start Hangout',
      },
      {
        id: 'spot-fb-3',
        title: 'Best-of-3 Skill Dare Challenge',
        category: 'Games & Challenges',
        whatToDo: `Pick any table game, arcade, ping-pong, or 5-question bluffing duel at ${place}—loser treats the next drink.`,
        whyHere: `${place} gives you instant playful stakes to turn an ordinary hangout memorable.`,
        gameOrIcebreaker: '2 Truths and a Lie: Rapid 30-second rounds to test how well you read each other.',
        durationMinutes: 25,
        costEstimate: 0,
        energyLevel: 'Moderate',
        actionPill: 'Start Hangout',
      },
    ];

    return res.json({
      place,
      spotHeadline: `AI Spot Spotlight: 3 spontaneous things to do at ${place} right now.`,
      activities: fallbackActivities,
      source: 'curated_engine',
    });
  } catch (err) {
    console.error('Spot activities error:', err);
    res.status(500).json({ error: 'Could not generate spot recommendations' });
  }
});

// Start Vite middleware (dev) or static dist serving (prod) + WebSocket hub
async function startServer() {
  try {
    await ensureReady();
  } catch (err) {
    console.error('Initial schema/seed prep warning:', err);
  }
  const PORT = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws, request) => {
    let authedUserId: number | null = null;
    let authTimeout: NodeJS.Timeout | null = null;

    let isAppWs = true;
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      isAppWs = reqUrl.pathname === '/ws';
    } catch {
      isAppWs = false;
    }

    if (isAppWs) {
      authTimeout = setTimeout(() => {
        if (authedUserId === null) {
          try {
            ws.close(4001, 'Auth timeout');
          } catch {
            // Socket already closed
          }
        }
      }, 10000);
    }

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.type === 'auth' && typeof msg.token === 'string') {
          const user = await resolveUserFromBearerToken(msg.token);
          if (!user) {
            ws.close(4003, 'Unauthorized');
            return;
          }
          if (authTimeout) clearTimeout(authTimeout);
          authedUserId = user.id;
          let bucket = wsClientsByUser.get(user.id);
          if (!bucket) {
            bucket = new Set();
            wsClientsByUser.set(user.id, bucket);
          }
          bucket.add(ws);
          ws.send(JSON.stringify({ type: 'auth:ok', userId: user.id }));
        } else if (msg?.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed or non-JSON client frames (e.g. dev client pings)
      }
    });

    ws.on('close', () => {
      if (authTimeout) clearTimeout(authTimeout);
      if (authedUserId !== null) {
        const bucket = wsClientsByUser.get(authedUserId);
        if (bucket) {
          bucket.delete(ws);
          if (bucket.size === 0) {
            wsClientsByUser.delete(authedUserId);
          }
        }
      }
    });

    ws.on('error', () => {
      if (authTimeout) clearTimeout(authTimeout);
    });
  });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else if (process.env.ENABLE_HMR !== 'true') {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.ENABLE_HMR === 'true' ? { server: httpServer } : false,
        ws: process.env.ENABLE_HMR === 'true' ? { server: httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SOCIALISE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

