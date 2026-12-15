import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activities,
  activityAvailability,
  activityInvitations,
  activityParticipants,
  birthdays,
  campusPosts,
  campusStories,
  dailyMoodCheckins,
  campusConfessions,
  partnerRequests,
  campusQuestionAnswers,
  campusPolls,
  campusPollVotes,
  campusChallengeCompletions,
  contentReports,
  creditTransactions,
  datingSwipes,
  directMessages,
  gameScores,
  groupDecisionFeedback,
  groupMemberships,
  groupMessages,
  groupRecommendations,
  groups,
  decideSessionResponses,
  decideSessions,
  hotTakeVotes,
  joinRequests,
  memories,
  memoryPhotos,
  memoryReactions,
  memoryStoryViews,
  notifications,
  partnerOffers,
  perkRedemptions,
  pollOptions,
  polls,
  pollVotes,
  socialConnections,
  temporaryActivityGroups,
  temporaryGroupRequests,
  recommendationFeedback,
  gameRooms,
  userSocialProfiles,
  universities,
  uploadedImages,
  userInterests,
  users,
} from './schema.ts';
import { hashPassword } from '../lib/auth-security.ts';
import { getDailyCampusQuestionForDate } from '../utils/campusHelpers.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function seedBusinessPlanExtensions(): Promise<void> {
  // Do not seed made-up partner deals; only real partner offers created via Founder Ops should exist.
  const demoUsers = await db.select().from(users).where(eq(users.isDemo, true));
  const ananya = demoUsers.find((u) => u.uid === 'demo_ananya');
  const kabir = demoUsers.find((u) => u.uid === 'demo_kabir');
  const meera = demoUsers.find((u) => u.uid === 'demo_meera');
  const rohan = demoUsers.find((u) => u.uid === 'demo_rohan');

  if (ananya) {
    await db
      .update(users)
      .set({
        creditsBalance: 30,
        subscriptionTier: 'free',
        datingOptIn: true,
        datingIntent: 'coffee_first',
        datingBio: 'Looking for someone who says yes to late-night iced coffee and acoustic sessions at a cozy lounge.',
        datingShowCampusOnly: false,
      })
      .where(eq(users.id, ananya.id));
  }
  if (kabir) {
    await db
      .update(users)
      .set({
        creditsBalance: 30,
        subscriptionTier: 'free',
        datingOptIn: true,
        datingIntent: 'open_to_see',
        datingBio: '5v5 turf midfielder by 6 PM, Catan negotiator by 9 PM. Always down for an espresso walk.',
        datingShowCampusOnly: false,
      })
      .where(eq(users.id, kabir.id));
  }
  if (meera) {
    await db
      .update(users)
      .set({
        creditsBalance: 30,
        subscriptionTier: 'free',
        datingOptIn: true,
        datingIntent: 'coffee_first',
        datingBio: 'Indie gig hopper, cinema regular, and strict judge of the best momos in town.',
        datingShowCampusOnly: false,
      })
      .where(eq(users.id, meera.id));
  }
  if (rohan) {
    await db
      .update(users)
      .set({
        creditsBalance: 30,
        subscriptionTier: 'free',
        datingOptIn: true,
        datingIntent: 'serious',
        datingBio: 'Sunrise cyclist and weekend trekker. Bonus points if you bring a playlist for the drive.',
        datingShowCampusOnly: false,
      })
      .where(eq(users.id, rohan.id));
  }
}

async function seedGroupsRedesign(): Promise<void> {
  const existingGroups = await db.select().from(groups);
  const alreadyUpgraded = existingGroups.some(
    (g) => g.tagline && g.tagline.trim().length > 0
  );
  if (alreadyUpgraded) {
    return;
  }

  const demoUsers = await db.select().from(users).where(eq(users.isDemo, true));
  const ananya = demoUsers.find((u) => u.uid === 'demo_ananya');
  const kabir = demoUsers.find((u) => u.uid === 'demo_kabir');
  const meera = demoUsers.find((u) => u.uid === 'demo_meera');
  const rohan = demoUsers.find((u) => u.uid === 'demo_rohan');
  if (!ananya || !kabir || !meera || !rohan) return;

  const unis = await db.select().from(universities);
  const ashokaId = unis[0]?.id ?? ananya.universityId;

  // Upgrade the two initial groups if present
  const nightOwls = existingGroups.find((g) => g.name.includes('Night Owls'));
  const turfGroup = existingGroups.find((g) => g.name.includes('Turf'));

  if (nightOwls) {
    await db
      .update(groups)
      .set({
        name: 'The Inner Circle',
        tagline: 'Your everyday people.',
        description: 'Late-night food runs, acoustic hangs, and spontaneous weekend resets.',
        groupType: 'private',
        joinPolicy: 'direct',
        coverUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
        accentColor: '#FF4D29',
        sharedInterests: ['Food', 'Music', 'Cafes and conversations'],
        savedIdeas: [],
      })
      .where(eq(groups.id, nightOwls.id));

    await db
      .insert(groupMemberships)
      .values({ groupId: nightOwls.id, userId: rohan.id, role: 'member', status: 'active' })
      .onConflictDoNothing();
  }

  if (turfGroup) {
    await db
      .update(groups)
      .set({
        name: 'Football Crew',
        tagline: 'Looking for players · 5-a-side rotations.',
        description: 'Floodlight turf matches, friendly mixed-level squads, and post-match cool-downs.',
        groupType: 'open',
        joinPolicy: 'approval',
        coverUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
        accentColor: '#0D9488',
        sharedInterests: ['Sports', 'Fitness', 'Outdoor activities'],
        savedIdeas: [
          {
            id: 'idea-turf-league',
            title: 'Evening 5v5 floodlight friendly',
            category: 'Sports',
            authorName: 'Kabir',
          },
        ],
      })
      .where(eq(groups.id, turfGroup.id));
  }

  // Additional My Groups + Open Discover Groups + Pending Group Invite
  const [foodExplorers, weekendChaos, photoClub, movieNights, travelBuddies, indieCircle] =
    await db
      .insert(groups)
      .values([
        {
          name: 'Food Explorers',
          tagline: 'Next: New cafe hunt & street food crawl.',
          description: 'Chasing the best hidden cafes, momo stalls, and filter coffee spots nearby.',
          groupType: 'open',
          joinPolicy: 'direct',
          coverUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
          accentColor: '#D97706',
          sharedInterests: ['Food', 'Cafes and conversations'],
          savedIdeas: [
            {
              id: 'idea-mkt-momos',
              title: 'Neighborhood street food & dumpling trail',
              category: 'Food',
              authorName: 'Meera',
            },
          ],
          universityId: ashokaId,
          creatorId: meera.id,
        },
        {
          name: 'Weekend Chaos',
          tagline: 'Spontaneous plans after 10 PM.',
          description: 'Zero overthinking—if someone pitches an idea, we are probably leaving in 20 minutes.',
          groupType: 'private',
          joinPolicy: 'direct',
          coverUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
          accentColor: '#4F46E5',
          sharedInterests: ['Parties and nightlife', 'Music', 'Gaming'],
          savedIdeas: [
            {
              id: 'idea-waffle-hop',
              title: 'Midnight waffle & gelato run',
              category: 'Food',
              authorName: 'Ananya',
            },
          ],
          universityId: ashokaId,
          creatorId: ananya.id,
        },
        {
          name: 'Photography Club',
          tagline: 'Golden hour street walks & 35mm swaps.',
          description: 'Open community for street photography walks, film rolls, and weekend photowalks.',
          groupType: 'open',
          joinPolicy: 'direct',
          coverUrl: '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
          accentColor: '#0284C7',
          sharedInterests: ['Arts and culture', 'Travel', 'Outdoor activities'],
          savedIdeas: [
            {
              id: 'idea-lodhi-walk',
              title: 'Golden hour art district photowalk',
              category: 'Music & Arts',
              authorName: 'Meera',
            },
          ],
          universityId: ashokaId,
          creatorId: meera.id,
        },
        {
          name: 'Movie Nights',
          tagline: 'Rooftop screenings & director deep dives.',
          description: 'Weekly screenings with snacks and unfiltered post-credits debates.',
          groupType: 'open',
          joinPolicy: 'approval',
          coverUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
          accentColor: '#7C3AED',
          sharedInterests: ['Movies', 'Arts and culture', 'Cafes and conversations'],
          savedIdeas: [
            {
              id: 'idea-wong-kar-wai',
              title: 'Double feature + midnight noodles',
              category: 'Movies',
              authorName: 'Rohan',
            },
          ],
          universityId: ashokaId,
          creatorId: rohan.id,
        },
        {
          name: 'Travel Buddies',
          tagline: 'Weekend train escapes & sunrise ridges.',
          description: 'Open community organising budget weekend trips, hill trails, and road detours.',
          groupType: 'open',
          joinPolicy: 'direct',
          coverUrl: '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
          accentColor: '#059669',
          sharedInterests: ['Travel', 'Outdoor activities', 'Fitness'],
          savedIdeas: [
            {
              id: 'idea-neemrana-ride',
              title: 'Early morning ridge cycle & coffee',
              category: 'Outdoors & Travel',
              authorName: 'Kabir',
            },
          ],
          universityId: ashokaId,
          creatorId: kabir.id,
        },
        {
          name: 'Indie & Jam Circle',
          tagline: 'Acoustic sets, lyric swaps & park jams.',
          description: 'Intimate circle of singers, guitarists, and listeners hosting Friday evening acoustic sets.',
          groupType: 'private',
          joinPolicy: 'direct',
          coverUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
          accentColor: '#BE185D',
          sharedInterests: ['Music', 'Arts and culture'],
          savedIdeas: [],
          universityId: ashokaId,
          creatorId: meera.id,
        },
      ])
      .returning();

  await db
    .insert(groupMemberships)
    .values([
      // Food Explorers (Ananya, Meera, Kabir)
      { groupId: foodExplorers.id, userId: meera.id, role: 'admin', status: 'active' },
      { groupId: foodExplorers.id, userId: ananya.id, role: 'member', status: 'active' },
      { groupId: foodExplorers.id, userId: kabir.id, role: 'member', status: 'active' },
      // Weekend Chaos (Ananya, Kabir, Rohan)
      { groupId: weekendChaos.id, userId: ananya.id, role: 'admin', status: 'active' },
      { groupId: weekendChaos.id, userId: kabir.id, role: 'member', status: 'active' },
      { groupId: weekendChaos.id, userId: rohan.id, role: 'member', status: 'active' },
      // Photography Club (Meera, Rohan - Ananya can discover & join!)
      { groupId: photoClub.id, userId: meera.id, role: 'admin', status: 'active' },
      { groupId: photoClub.id, userId: rohan.id, role: 'member', status: 'active' },
      // Movie Nights (Rohan, Meera - Ananya can discover & request to join!)
      { groupId: movieNights.id, userId: rohan.id, role: 'admin', status: 'active' },
      { groupId: movieNights.id, userId: meera.id, role: 'member', status: 'active' },
      // Travel Buddies (Kabir, Rohan - Ananya can discover & join!)
      { groupId: travelBuddies.id, userId: kabir.id, role: 'admin', status: 'active' },
      { groupId: travelBuddies.id, userId: rohan.id, role: 'member', status: 'active' },
      // Pending invitation for Ananya
      { groupId: indieCircle.id, userId: meera.id, role: 'admin', status: 'active' },
      { groupId: indieCircle.id, userId: kabir.id, role: 'member', status: 'active' },
      { groupId: indieCircle.id, userId: ananya.id, role: 'member', status: 'invited' },
    ])
    .onConflictDoNothing();
}

async function seedAshokaSpecificUpgrade(): Promise<void> {
  const unis = await db.select().from(universities);
  const defaultHub = unis[0];
  if (!defaultHub) return;

  // Migrate any legacy Sonipat / Ashoka-locked user location rows to universal Connaught Place, Delhi NCR
  const allUsersForLocationFix = await db.select().from(users);
  for (const u of allUsersForLocationFix) {
    const loc = (u.locationLocality || '').toLowerCase();
    const lbl = (u.locationLabel || '').toLowerCase();
    if (
      loc.includes('sonipat') ||
      loc.includes('ashoka') ||
      lbl.includes('sonipat') ||
      lbl.includes('rajiv gandhi education')
    ) {
      await db
        .update(users)
        .set({
          locationCity: 'Delhi NCR',
          locationLocality: 'Connaught Place',
          locationLabel: 'Connaught Place, Delhi NCR',
          locationLat: 28.6315,
          locationLng: 77.2167,
        })
        .where(eq(users.id, u.id));
    }
  }

  const demoProfiles: Array<{
    uid: string;
    email: string;
    name: string;
    username: string;
    batch: string;
    bio: string;
  }> = [
    {
      uid: 'demo_ananya',
      email: 'ananya.demo@ashoka.edu.in',
      name: 'Ananya Sharma',
      username: 'ananya_s',
      batch: "Creative Crew · Central",
      bio: 'Acoustic park jams, late-night coffee walks, Uno sessions & weekend badminton.',
    },
    {
      uid: 'demo_kabir',
      email: 'kabir.demo@ashoka.edu.in',
      name: 'Kabir Mehta',
      username: 'kabir_m',
      batch: "Sports & Food · Central",
      bio: 'Floodlight 5-a-side midfielder, Catan negotiator & midnight street-food explorer.',
    },
    {
      uid: 'demo_meera',
      email: 'meera.demo@ashoka.edu.in',
      name: 'Meera Iyer',
      username: 'meera_iyer',
      batch: "Indie & Film · Downtown",
      bio: 'Indie cinema clubs, iced lemon tea stops, and hidden neighborhood dumpling trails.',
    },
    {
      uid: 'demo_rohan',
      email: 'rohan.demo@ashoka.edu.in',
      name: 'Rohan Kapoor',
      username: 'rohan_k',
      batch: "Outdoors · Midtown",
      bio: 'Pickup frisbee, squash courts, and post-ride noodle stops with friends.',
    },
  ];

  for (const prof of demoProfiles) {
    await db
      .update(users)
      .set({
        universityId: defaultHub.id,
        email: prof.email,
        batch: prof.batch,
        bio: prof.bio,
      })
      .where(eq(users.uid, prof.uid));
  }

  const extraPeers = [
    {
      uid: 'ashoka_diya',
      email: 'diya.nair@ashoka.edu.in',
      name: 'Diya Nair',
      username: 'diya_n',
      batch: "Design & Cafes",
      bio: 'Artisan brownie drops, morning garden walks & 35mm street photowalks.',
      preferredCategories: ['Cafes', 'Music & Arts', 'Food'],
      interests: ['Food', 'Arts and culture', 'Cafes and conversations'],
    },
    {
      uid: 'ashoka_vikram',
      email: 'vikram.sethi@ashoka.edu.in',
      name: 'Vikram Sethi',
      username: 'vikram_s',
      batch: "Sports & Cinema",
      bio: 'Snooker tables, target practice & late evening cinema outings.',
      preferredCategories: ['Sports', 'Movies', 'Gaming'],
      interests: ['Sports', 'Movies', 'Gaming'],
    },
  ];

  for (const peer of extraPeers) {
    const [existing] = await db.select().from(users).where(eq(users.uid, peer.uid)).limit(1);
    if (!existing) {
      const [created] = await db
        .insert(users)
        .values({
          uid: peer.uid,
          email: peer.email,
          name: peer.name,
          username: peer.username,
          universityId: defaultHub.id,
          batch: peer.batch,
          bio: peer.bio,
          preferredCategories: peer.preferredCategories,
          budgetPreference: 300,
          privacyVisibility: 'open',
          hideExactLocation: true,
          onboardingCompleted: true,
          isDemo: false,
          datingOptIn: true,
          datingIntent: 'coffee_first',
          datingBio: `${peer.bio}`,
          datingShowCampusOnly: false,
        })
        .returning();
      await db
        .insert(userInterests)
        .values(peer.interests.map((interest) => ({ userId: created.id, interest })))
        .onConflictDoNothing();
    } else {
      await db
        .update(users)
        .set({
          batch: peer.batch,
          bio: peer.bio,
          datingBio: peer.bio,
          datingShowCampusOnly: false,
        })
        .where(eq(users.id, existing.id));
    }
  }

  // Ensure demo users have mutual friends + 1 incoming request
  const allDemo = await db.select().from(users).where(eq(users.isDemo, true));
  const ananya = allDemo.find((u) => u.uid === 'demo_ananya');
  const kabir = allDemo.find((u) => u.uid === 'demo_kabir');
  const meera = allDemo.find((u) => u.uid === 'demo_meera');
  const rohan = allDemo.find((u) => u.uid === 'demo_rohan');

  if (ananya && kabir) {
    await db
      .insert(socialConnections)
      .values({ requesterId: ananya.id, targetUserId: kabir.id, status: 'connected' })
      .onConflictDoNothing();
  }
  if (ananya && meera) {
    await db
      .insert(socialConnections)
      .values({ requesterId: meera.id, targetUserId: ananya.id, status: 'connected' })
      .onConflictDoNothing();
  }
  if (kabir && meera) {
    await db
      .insert(socialConnections)
      .values({ requesterId: kabir.id, targetUserId: meera.id, status: 'connected' })
      .onConflictDoNothing();
  }
  if (rohan && ananya) {
    await db
      .insert(socialConnections)
      .values({
        requesterId: rohan.id,
        targetUserId: ananya.id,
        status: 'pending',
        note: 'Hey! Down for badminton or a quick coffee hangout sometime?',
      })
      .onConflictDoNothing();
  }
}

async function seedTestAccountsContent(): Promise<void> {
  const demoUsers = await db.select().from(users).where(eq(users.isDemo, true));
  const ananya = demoUsers.find((u) => u.uid === 'demo_ananya');
  const kabir = demoUsers.find((u) => u.uid === 'demo_kabir');
  const meera = demoUsers.find((u) => u.uid === 'demo_meera');
  const rohan = demoUsers.find((u) => u.uid === 'demo_rohan');
  if (!ananya || !kabir || !meera || !rohan) return;

  const postCount = await db.select({ total: count() }).from(campusPosts);
  if (Number(postCount[0]?.total ?? 0) === 0) {
    await db.insert(campusPosts).values([
      {
        authorId: ananya.id,
        location: '📍 Central Lawn',
        imageUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
        caption: 'Lanterns lit, guitars tuned, and the evening weather is perfection. Stop by if you want warm coffee and acoustic jams! 🎸✨',
        hashtags: ['#SocialiseVibes', '#AcousticNights', '#EveningHangout'],
        likedUserIds: [kabir.id, meera.id, rohan.id],
        commentsJson: [
          {
            id: 'c-ananya-1',
            userId: kabir.id,
            userName: 'Kabir Mehta',
            userAvatarUrl: null,
            content: 'Bringing samosas from the corner spot right after 5v5 turf!',
            createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
          },
          {
            id: 'c-ananya-2',
            userId: meera.id,
            userName: 'Meera Iyer',
            userAvatarUrl: null,
            content: 'On my way with fairy lights and warm cups!',
            createdAt: new Date(Date.now() - 1800 * 1000).toISOString(),
          },
        ],
      },
      {
        authorId: kabir.id,
        location: '📍 Floodlight Turf',
        imageUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
        caption: 'Under the floodlights for evening 5-a-side! Need 2 more players for the 7 PM rotation — all skill levels welcome. ⚽🔥',
        hashtags: ['#TurfFootball', '#PickupSports', '#WeekendChaos'],
        likedUserIds: [ananya.id, rohan.id],
        commentsJson: [
          {
            id: 'c-kabir-1',
            userId: rohan.id,
            userName: 'Rohan Kapoor',
            userAvatarUrl: null,
            content: 'Lacing up boots right now!',
            createdAt: new Date(Date.now() - 2400 * 1000).toISOString(),
          },
        ],
      },
      {
        authorId: meera.id,
        location: '📍 Corner Espresso Bar',
        imageUrl: '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
        caption: 'Deep focus reading session fueled by iced pour-overs and chocolate croissants. Who wants to join our table? ☕📖',
        hashtags: ['#CafeSession', '#StudyVibes', '#LocalHangout'],
        likedUserIds: [ananya.id, kabir.id],
        commentsJson: [],
      },
      {
        authorId: rohan.id,
        location: '📍 Night Food Street',
        imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
        caption: 'Midnight parathas & street food run with the crew. Best stress relief ever. 🚗🧈',
        hashtags: ['#MidnightEats', '#FoodRun', '#NightOut'],
        likedUserIds: [kabir.id, meera.id, ananya.id],
        commentsJson: [],
      },
    ]);
  }

  const storyCount = await db.select({ total: count() }).from(campusStories);
  if (Number(storyCount[0]?.total ?? 0) === 0) {
    const now = Date.now();
    await db.insert(campusStories).values([
      {
        authorId: ananya.id,
        imageUrl: '/src/assets/images/ashoka_campus_lawn_1795778715106.jpg',
        caption: 'Golden hour park glow ✨',
        location: '📍 Central Park',
        viewedUserIds: [ananya.id],
        expiresAt: new Date(now + 365 * 24 * 60 * 60 * 1000),
      },
      {
        authorId: kabir.id,
        imageUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
        caption: 'Match ready under lights ⚽',
        location: '📍 Sports Turf',
        viewedUserIds: [kabir.id],
        expiresAt: new Date(now + 365 * 24 * 60 * 60 * 1000),
      },
      {
        authorId: meera.id,
        imageUrl: '/src/assets/images/connect_campus_courtyard_1795780160149.jpg',
        caption: 'Afternoon coffee & talks ☕',
        location: '📍 Courtyard Cafe',
        viewedUserIds: [meera.id],
        expiresAt: new Date(now + 365 * 24 * 60 * 60 * 1000),
      },
    ]);
  }

  const existingActs = await db
    .select({ title: activities.title })
    .from(activities);
  const existingActTitles = new Set(existingActs.map((a) => a.title));

  const d1 = new Date();
  d1.setDate(d1.getDate() + 1);
  const tomorrowStr = d1.toISOString().slice(0, 10);
  const d2 = new Date();
  d2.setDate(d2.getDate() + 2);
  const dayAfterStr = d2.toISOString().slice(0, 10);
  const d5 = new Date();
  d5.setDate(d5.getDate() + 5);
  const d9 = new Date();
  d9.setDate(d9.getDate() + 9);

  if (!existingActTitles.has('Late-Night Street Dinner & Tea')) {
    const [dhabaAct] = await db
      .insert(activities)
      .values({
        title: 'Late-Night Street Dinner & Tea',
        description: 'Splitting platters, comfort bowls, and warm spiced tea. Open to friends and new faces nearby.',
        category: 'Food',
        moodTags: ['hungry', 'outgoing', 'social'],
        date: tomorrowStr,
        time: '21:15',
        timeSlot: 'night',
        location: 'Central Market Food Square',
        universityId: ananya.universityId,
        budgetPerPerson: 260,
        maxParticipants: 8,
        visibility: 'open_everyone',
        joinPolicy: 'direct',
        openToNewPeople: true,
        status: 'upcoming',
        imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
        organiserId: ananya.id,
      })
      .returning();

    await db.insert(activityParticipants).values([
      { activityId: dhabaAct.id, userId: ananya.id, role: 'organiser' },
      { activityId: dhabaAct.id, userId: kabir.id, role: 'participant' },
    ]);
  }

  if (!existingActTitles.has('6 PM Floodlight 5-a-Side Football')) {
    const [turfAct] = await db
      .insert(activities)
      .values({
        title: '6 PM Floodlight 5-a-Side Football',
        description: 'Friendly mixed-level turf match. Need 3 more players to lock two full squads.',
        category: 'Sports',
        moodTags: ['sporty', 'social', 'bored'],
        date: dayAfterStr,
        time: '18:00',
        timeSlot: 'evening',
        location: 'Neighborhood Turf Arena',
        universityId: ananya.universityId,
        budgetPerPerson: 150,
        maxParticipants: 10,
        visibility: 'open_everyone',
        joinPolicy: 'direct',
        openToNewPeople: true,
        status: 'upcoming',
        imageUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
        organiserId: kabir.id,
      })
      .returning();

    await db.insert(activityParticipants).values([
      { activityId: turfAct.id, userId: kabir.id, role: 'organiser' },
      { activityId: turfAct.id, userId: rohan.id, role: 'participant' },
    ]);
  }

  if (!existingActTitles.has('Sunday Pour-Over & Board Games')) {
    const [coffeeAct] = await db
      .insert(activities)
      .values({
        title: 'Sunday Pour-Over & Board Games',
        description: 'Relaxed afternoon Catan, Splendor, and iced pour-overs in the corner cafe.',
        category: 'Cafes',
        moodTags: ['chill', 'creative', 'social'],
        date: d5.toISOString().slice(0, 10),
        time: '16:30',
        timeSlot: 'afternoon',
        location: 'Roastery Corner Cafe',
        universityId: ananya.universityId,
        budgetPerPerson: 220,
        maxParticipants: 6,
        visibility: 'open_everyone',
        joinPolicy: 'direct',
        openToNewPeople: true,
        status: 'upcoming',
        imageUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
        organiserId: meera.id,
      })
      .returning();

    await db.insert(activityParticipants).values([
      { activityId: coffeeAct.id, userId: meera.id, role: 'organiser' },
      { activityId: coffeeAct.id, userId: ananya.id, role: 'participant' },
      { activityId: coffeeAct.id, userId: rohan.id, role: 'participant' },
    ]);
  }

  if (!existingActTitles.has('Early Sunrise Ridge Cycling & Chai')) {
    const [trekAct] = await db
      .insert(activities)
      .values({
        title: 'Early Sunrise Ridge Cycling & Chai',
        description: 'Easy 12km morning ride followed by bun-maska and ginger chai at the base stop.',
        category: 'Outdoors & Travel',
        moodTags: ['adventurous', 'energetic'],
        date: d9.toISOString().slice(0, 10),
        time: '06:30',
        timeSlot: 'morning',
        location: 'Ridge Trail Gate',
        universityId: ananya.universityId,
        budgetPerPerson: 120,
        maxParticipants: 8,
        visibility: 'open_everyone',
        joinPolicy: 'direct',
        openToNewPeople: true,
        status: 'upcoming',
        imageUrl: '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
        organiserId: rohan.id,
      })
      .returning();

    await db.insert(activityParticipants).values([
      { activityId: trekAct.id, userId: rohan.id, role: 'organiser' },
      { activityId: trekAct.id, userId: kabir.id, role: 'participant' },
    ]);
  }

  // Seed Daily Mood Check-ins for demo peers (today)
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMoods = await db.select().from(dailyMoodCheckins).where(eq(dailyMoodCheckins.date, todayStr));
  if (todayMoods.length === 0) {
    await db.insert(dailyMoodCheckins).values([
      {
        userId: kabir.id,
        mood: 'Hungry',
        note: 'Craving late-night street rolls or grilled sandwiches after 5v5!',
        date: todayStr,
      },
      {
        userId: meera.id,
        mood: 'Lazy',
        note: 'Iced pour-over & sunset park chill.',
        date: todayStr,
      },
      {
        userId: rohan.id,
        mood: 'Competitive',
        note: 'Down for Turf 5v5, badminton ladder, or Catan.',
        date: todayStr,
      },
    ]);
  }

  // Seed Daily Question answers for today
  const dailyQ = getDailyCampusQuestionForDate(todayStr);
  const existingQAnswers = await db
    .select()
    .from(campusQuestionAnswers)
    .where(eq(campusQuestionAnswers.date, todayStr));
  if (existingQAnswers.length === 0) {
    await db.insert(campusQuestionAnswers).values([
      {
        questionKey: dailyQ.key,
        questionText: dailyQ.question,
        date: todayStr,
        userId: kabir.id,
        answerText: 'Double shot cold coffee + cheese toastie. Never misses.',
        isAnonymous: false,
        likedUserIds: [meera.id],
      },
      {
        questionKey: dailyQ.key,
        questionText: dailyQ.question,
        date: todayStr,
        userId: meera.id,
        answerText: 'Spiced masala tea & butter bun with friends on the steps.',
        isAnonymous: false,
        likedUserIds: [kabir.id, rohan.id],
      },
      {
        questionKey: dailyQ.key,
        questionText: dailyQ.question,
        date: todayStr,
        userId: rohan.id,
        answerText: 'Honestly whatever someone brings back from the midnight food truck at 1 AM.',
        isAnonymous: true,
        likedUserIds: [],
      },
    ]);
  }

  // Seed Interactive Polls
  const pollCount = await db.select({ total: count() }).from(campusPolls);
  if (Number(pollCount[0]?.total ?? 0) === 0) {
    const insertedPolls = await db
      .insert(campusPolls)
      .values([
        {
          creatorId: ananya.id,
          question: 'Best spot to grab late-night fuel with friends?',
          category: 'Food & Cravings',
          optionsJson: [
            { id: 'opt-1', label: '24/7 Espresso & Midnight Toast' },
            { id: 'opt-2', label: 'Neighborhood Tea & Snacks Stall' },
            { id: 'opt-3', label: 'Late-Night Street Food Drive' },
          ],
        },
        {
          creatorId: kabir.id,
          question: 'Spontaneous evening energy check — what are we doing tonight?',
          category: 'Evening Plans',
          optionsJson: [
            { id: 'opt-1', label: 'Floodlight Turf 5v5' },
            { id: 'opt-2', label: 'Acoustic Park Jam + Tea' },
            { id: 'opt-3', label: 'Catan / Mafia Lounge Night' },
          ],
        },
      ])
      .returning();

    if (insertedPolls[0]) {
      await db.insert(campusPollVotes).values([
        { pollId: insertedPolls[0].id, userId: kabir.id, optionId: 'opt-1' },
        { pollId: insertedPolls[0].id, userId: meera.id, optionId: 'opt-2' },
        { pollId: insertedPolls[0].id, userId: rohan.id, optionId: 'opt-3' },
      ]);
    }
    if (insertedPolls[1]) {
      await db.insert(campusPollVotes).values([
        { pollId: insertedPolls[1].id, userId: kabir.id, optionId: 'opt-1' },
        { pollId: insertedPolls[1].id, userId: meera.id, optionId: 'opt-2' },
        { pollId: insertedPolls[1].id, userId: rohan.id, optionId: 'opt-1' },
      ]);
    }
  }

  // Seed Anonymous Confessions (public wall + 1 private tagged confession)
  const confessionCount = await db.select({ total: count() }).from(campusConfessions);
  if (Number(confessionCount[0]?.total ?? 0) === 0) {
    await db.insert(campusConfessions).values([
      {
        authorId: kabir.id,
        targetUserId: null,
        content: 'The corner cafe iced coffee with an extra espresso shot at 11 PM has single-handedly carried my entire week.',
        alias: 'Caffeine Scholar',
        category: 'Mess Food',
        likesCount: 2,
        likedUserIds: [ananya.id, meera.id],
        reactionsJson: { '🔥': 3, '❤️': 2, '💀': 1, '😭': 0, '🤫': 0 },
        commentsJson: [
          {
            id: 'conf-c-1',
            alias: 'Midnight Regular',
            content: '100% facts, nothing beats late-night coffee runs.',
            createdAt: new Date(Date.now() - 2800 * 1000).toISOString(),
          },
        ],
      },
      {
        authorId: meera.id,
        targetUserId: null,
        content: 'Whoever was playing acoustic guitar near the central lawn yesterday at sunset — your voice made everyone stop and smile.',
        alias: 'Lawn Wanderer',
        category: 'Crush',
        likesCount: 2,
        likedUserIds: [kabir.id, rohan.id],
        reactionsJson: { '🔥': 1, '❤️': 4, '💀': 0, '😭': 1, '🤫': 2 },
        commentsJson: [],
      },
      {
        authorId: rohan.id,
        targetUserId: null,
        content: 'Why do 8:30 AM Monday mornings always feel like waking up in a completely different century?',
        alias: 'Snooze Button Pro',
        category: 'Academics',
        likesCount: 1,
        likedUserIds: [kabir.id],
        reactionsJson: { '🔥': 2, '❤️': 0, '💀': 5, '😭': 3, '🤫': 0 },
        commentsJson: [],
      },
      {
        authorId: meera.id,
        targetUserId: ananya.id,
        content: 'Your acoustic jam sessions always bring the best energy around here. Hope we catch up over iced tea soon!',
        alias: 'Secret Admirer',
        category: 'Crush',
        likesCount: 0,
        likedUserIds: [],
        reactionsJson: { '🔥': 0, '❤️': 1, '💀': 0, '😭': 0, '🤫': 1 },
        commentsJson: [],
      },
    ]);
  }

  // Seed Find a Partner requests (Gym, Football, Studying, Eating)
  const partnerCount = await db.select({ total: count() }).from(partnerRequests);
  if (Number(partnerCount[0]?.total ?? 0) === 0) {
    await db.insert(partnerRequests).values([
      {
        creatorId: kabir.id,
        activityCategory: 'gym',
        title: 'Push Day & Bench Spotter at Local Fitness Club',
        description: 'Doing chest & shoulders for 60 mins. Happy to match pace or share racks.',
        location: 'Neighborhood Fitness Studio',
        timeSlot: '6:30 PM Today',
        date: todayStr,
        spotsTotal: 1,
        joinedUserIds: [],
        status: 'open',
      },
      {
        creatorId: rohan.id,
        activityCategory: 'football',
        title: 'Need 2 more for 5-a-side Floodlight Turf',
        description: 'Casual but energetic rotation on Turf 2. All skill levels welcome!',
        location: 'Downtown Turf Arena',
        timeSlot: '7:30 PM Today',
        date: todayStr,
        spotsTotal: 2,
        joinedUserIds: [],
        status: 'open',
      },
      {
        creatorId: meera.id,
        activityCategory: 'studying',
        title: 'Pomodoro Sprint (50/10) — Deep Work & Co-Study',
        description: 'Sitting at the quiet co-work corner. Silent accountability buddy wanted!',
        location: 'Quiet Work Cafe',
        timeSlot: 'Now · Next 2 Hours',
        date: todayStr,
        spotsTotal: 2,
        joinedUserIds: [],
        status: 'open',
      },
      {
        creatorId: kabir.id,
        activityCategory: 'eating',
        title: 'Late Dinner & Spiced Tea Run Nearby',
        description: 'Grabbing street rolls and cold coffee — looking for company so I do not eat alone.',
        location: 'Corner Diner & Cafe',
        timeSlot: '9:00 PM Tonight',
        date: todayStr,
        spotsTotal: 3,
        joinedUserIds: [],
        status: 'open',
      },
    ]);
  }

  // Seed Temporary Activity Groups (activity-first discovery)
  const tempGroupCount = await db.select({ total: count() }).from(temporaryActivityGroups);
  if (Number(tempGroupCount[0]?.total ?? 0) === 0) {
    await db.insert(temporaryActivityGroups).values([
      {
        creatorId: kabir.id,
        universityId: kabir.universityId,
        title: 'Badminton Doubles Tonight · Beginner Friendly',
        activityType: 'sports',
        interestTag: 'Sports',
        skillLevel: 'beginner',
        dateTimeLabel: 'Tonight · 8:00 PM',
        location: 'Indoor Sports Court 1',
        maxMembers: 4,
        description: 'Casual rotating doubles rallies — extra rackets available if you do not have one.',
        openToNewcomers: true,
        status: 'open',
      },
      {
        creatorId: meera.id,
        universityId: meera.universityId,
        title: 'Casual Catan & Filter Coffee Session',
        activityType: 'games',
        interestTag: 'Gaming',
        skillLevel: 'beginner',
        dateTimeLabel: 'Tomorrow · 5:00 PM',
        location: 'Board Game Cafe',
        maxMembers: 5,
        description: 'Happy to teach rules from scratch! Chill 60-minute board-game table with iced coffee.',
        openToNewcomers: true,
        status: 'open',
      },
    ]);
  }

  // Preload distinct fake Memory Lane chapters for all 4 demo accounts so Memory Lane never opens blank
  const existingMemRows = await db.select({ title: memories.title }).from(memories);
  const existingMemTitles = new Set(existingMemRows.map((m) => m.title.toLowerCase()));
  {
    const allGroups = await db.select().from(groups);
    const nightOwlsGroup = allGroups.find((g) => g.name.toLowerCase().includes('night')) ?? null;
    const turfGroup = allGroups.find((g) => g.name.toLowerCase().includes('turf')) ?? null;

    const daysAgoStr = (days: number) => {
      const dt = new Date();
      dt.setDate(dt.getDate() - days);
      return dt.toISOString().slice(0, 10);
    };

    const demoMemorySeeds: Array<{
      title: string;
      description: string;
      category: string;
      location: string;
      budgetPerPerson: number;
      time: string;
      timeSlot: 'morning' | 'afternoon' | 'evening' | 'night';
      date: string;
      organiserId: number;
      groupId: number | null;
      participantIds: number[];
      caption: string;
      coverImage: string;
      storyVisibility: 'private' | 'friends' | 'campus';
      photos: Array<{ uploaderId: number; imageUrl: string; caption: string }>;
    }> = [
      // Ananya's distinct chapters
      {
        title: 'Acoustic Lantern Jam on Central Lawn',
        description: 'Two guitars, fairy lights, and warm hazelnut coffee before finals week.',
        category: 'Music & Arts',
        location: 'Central Amphitheatre Lawn',
        budgetPerPerson: 120,
        time: '20:30',
        timeSlot: 'night',
        date: daysAgoStr(4),
        organiserId: ananya.id,
        groupId: null,
        participantIds: [ananya.id, meera.id],
        caption: 'Everyone stayed an extra hour singing old indie tracks under the fairy lights.',
        coverImage: '/src/assets/images/activity_campus_music_1795626479790.jpg',
        storyVisibility: 'campus',
        photos: [
          {
            uploaderId: ananya.id,
            imageUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
            caption: 'Warmup chords right as the sun went down.',
          },
          {
            uploaderId: meera.id,
            imageUrl: '/src/assets/images/ashoka_campus_lawn_1795778715106.jpg',
            caption: 'Golden grass & lantern corner setup.',
          },
          {
            uploaderId: ananya.id,
            imageUrl: '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
            caption: 'Cold brews keeping the acoustic set going.',
          },
        ],
      },
      {
        title: 'Solo Morning Iced Matcha & Sketchbook',
        description: 'Quiet Sunday morning journaling and iced pour-overs by the sunny window.',
        category: 'Cafes',
        location: 'Sunlit Roastery',
        budgetPerPerson: 210,
        time: '10:15',
        timeSlot: 'morning',
        date: daysAgoStr(19),
        organiserId: ananya.id,
        groupId: null,
        participantIds: [ananya.id],
        caption: 'Two uninterrupted hours of sketching and zero phone scrolling.',
        coverImage: '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
        storyVisibility: 'private',
        photos: [
          {
            uploaderId: ananya.id,
            imageUrl: '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
            caption: 'First pour of the morning.',
          },
          {
            uploaderId: ananya.id,
            imageUrl: '/src/assets/images/memories_polaroid_spread_1795780160595.jpg',
            caption: 'Desk polaroids from the notebook reset.',
          },
        ],
      },
      {
        title: 'Night Owls Midnight Paratha & Chai Run',
        description: 'Spontaneous midnight drive to the highway dhaba after finishing group presentations.',
        category: 'Food',
        location: 'Highway Dhaba Mile 4',
        budgetPerPerson: 180,
        time: '23:45',
        timeSlot: 'night',
        date: daysAgoStr(36),
        organiserId: ananya.id,
        groupId: nightOwlsGroup?.id ?? null,
        participantIds: [ananya.id, kabir.id, meera.id],
        caption: 'Butter parathas at 1 AM somehow fix every deadline mood.',
        coverImage: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
        storyVisibility: 'friends',
        photos: [
          {
            uploaderId: ananya.id,
            imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
            caption: 'Table full of tandoori rotis & kulhad chai.',
          },
          {
            uploaderId: kabir.id,
            imageUrl: '/src/assets/images/delhi_street_explore_1795778716382.jpg',
            caption: 'Late-night lane walk before heading back.',
          },
        ],
      },
      {
        title: 'Old City Courtyard Polaroid Walk',
        description: 'Golden hour street photography stroll with vintage polaroid frames.',
        category: 'Outdoors & Travel',
        location: 'Heritage Courtyard Walk',
        budgetPerPerson: 240,
        time: '17:00',
        timeSlot: 'evening',
        date: daysAgoStr(64),
        organiserId: ananya.id,
        groupId: null,
        participantIds: [ananya.id, rohan.id],
        caption: 'Left with 11 crisp film shots and mango kulfi.',
        coverImage: '/src/assets/images/memories_polaroid_spread_1795780160595.jpg',
        storyVisibility: 'private',
        photos: [
          {
            uploaderId: ananya.id,
            imageUrl: '/src/assets/images/memories_polaroid_spread_1795780160595.jpg',
            caption: 'Spread out every polaroid on the wooden bench.',
          },
          {
            uploaderId: rohan.id,
            imageUrl: '/src/assets/images/connect_campus_courtyard_1795780160149.jpg',
            caption: 'Courtyard shadows right before dusk.',
          },
        ],
      },

      // Kabir's distinct chapters
      {
        title: 'Floodlight 5v5 Turf Tiebreaker',
        description: 'Goal-for-goal thriller ending 6-5 in golden-goal overtime under floodlights.',
        category: 'Sports',
        location: 'Downtown Floodlight Turf',
        budgetPerPerson: 160,
        time: '20:00',
        timeSlot: 'night',
        date: daysAgoStr(6),
        organiserId: kabir.id,
        groupId: turfGroup?.id ?? null,
        participantIds: [kabir.id, rohan.id],
        caption: 'Scored the winner in minute 49 — whole squad celebrated with cold lime soda.',
        coverImage: '/src/assets/images/activity_football_turf_1795626479117.jpg',
        storyVisibility: 'campus',
        photos: [
          {
            uploaderId: kabir.id,
            imageUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
            caption: 'Kickoff huddle under Turf 2 lights.',
          },
          {
            uploaderId: rohan.id,
            imageUrl: '/src/assets/images/socialise_campus_hero_1795780159435.jpg',
            caption: 'Post-match cooldown walk back.',
          },
        ],
      },
      {
        title: 'Saturday Strike & Bowling Arcade Showdown',
        description: 'Three tight frames of 10-pin bowling + air hockey rematches.',
        category: 'Gaming',
        location: 'StrikeZone Lanes',
        budgetPerPerson: 390,
        time: '19:15',
        timeSlot: 'evening',
        date: daysAgoStr(24),
        organiserId: kabir.id,
        groupId: null,
        participantIds: [kabir.id, meera.id],
        caption: 'Meera bowled three spares in a row on the 10th frame to steal the win.',
        coverImage: '/src/assets/images/bowling_arcade_night_1795780159674.jpg',
        storyVisibility: 'friends',
        photos: [
          {
            uploaderId: kabir.id,
            imageUrl: '/src/assets/images/bowling_arcade_night_1795780159674.jpg',
            caption: 'Lane 4 neon glow.',
          },
          {
            uploaderId: meera.id,
            imageUrl: '/src/assets/images/games_night_arcade_1795780159674.jpg',
            caption: 'Air hockey rematch corner.',
          },
        ],
      },
      {
        title: 'Spicy Ramen & Late Market Walk',
        description: 'Solo reward bowl after clearing mid-semester lab demos.',
        category: 'Food',
        location: 'Night Food Alley',
        budgetPerPerson: 290,
        time: '21:30',
        timeSlot: 'night',
        date: daysAgoStr(52),
        organiserId: kabir.id,
        groupId: null,
        participantIds: [kabir.id],
        caption: 'Extra chili oil and zero regrets.',
        coverImage: '/src/assets/images/delhi_street_explore_1795778716382.jpg',
        storyVisibility: 'private',
        photos: [
          {
            uploaderId: kabir.id,
            imageUrl: '/src/assets/images/delhi_street_explore_1795778716382.jpg',
            caption: 'Neon market signs glowing after rain.',
          },
        ],
      },

      // Meera's distinct chapters
      {
        title: 'Board Game Marathon & Espresso Tonics',
        description: 'Four hours of Catan trades, Codenames bluffs, and iced espresso.',
        category: 'Gaming',
        location: 'Dice & Roast Cafe',
        budgetPerPerson: 240,
        time: '16:00',
        timeSlot: 'afternoon',
        date: daysAgoStr(8),
        organiserId: meera.id,
        groupId: null,
        participantIds: [meera.id, ananya.id],
        caption: 'Ananya monopolized brick for three rounds and still pulled a surprise victory.',
        coverImage: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
        storyVisibility: 'friends',
        photos: [
          {
            uploaderId: meera.id,
            imageUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
            caption: 'Board setup before round one.',
          },
          {
            uploaderId: ananya.id,
            imageUrl: '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
            caption: 'Round two iced tonic refill.',
          },
        ],
      },
      {
        title: 'Old Street Dumpling & Bookshop Crawl',
        description: 'Hunted down three indie bookshops and steamed momos tucked in side alleys.',
        category: 'Food',
        location: 'Downtown Book Alley',
        budgetPerPerson: 270,
        time: '17:30',
        timeSlot: 'evening',
        date: daysAgoStr(44),
        organiserId: meera.id,
        groupId: null,
        participantIds: [meera.id, rohan.id],
        caption: 'Found two vintage film posters and the crispiest pan-fried dumplings.',
        coverImage: '/src/assets/images/delhi_street_explore_1795778716382.jpg',
        storyVisibility: 'private',
        photos: [
          {
            uploaderId: meera.id,
            imageUrl: '/src/assets/images/delhi_street_explore_1795778716382.jpg',
            caption: 'Street spice lane before dusk.',
          },
          {
            uploaderId: rohan.id,
            imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
            caption: 'Evening snack table.',
          },
        ],
      },

      // Rohan's distinct chapters
      {
        title: '5:45 AM Ridge Sunrise Hike & Filter Coffee',
        description: 'Caught golden mist rolling over the ridge overlook before morning classes.',
        category: 'Outdoors & Travel',
        location: 'Eastern Ridge Trail',
        budgetPerPerson: 110,
        time: '05:45',
        timeSlot: 'morning',
        date: daysAgoStr(5),
        organiserId: rohan.id,
        groupId: null,
        participantIds: [rohan.id, kabir.id],
        caption: 'Zero clouds at the summit and hot coffee straight from the thermos.',
        coverImage: '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
        storyVisibility: 'campus',
        photos: [
          {
            uploaderId: rohan.id,
            imageUrl: '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
            caption: 'First light across the ridge valley.',
          },
          {
            uploaderId: kabir.id,
            imageUrl: '/src/assets/images/ashoka_campus_lawn_1795778715106.jpg',
            caption: 'Morning mist clearing on the way down.',
          },
        ],
      },
      {
        title: 'Retro Arcade High-Score Sprint',
        description: 'Beat the house air-hockey streak and unlocked the basketball bonus round.',
        category: 'Gaming',
        location: 'Pixel Lounge Arcade',
        budgetPerPerson: 220,
        time: '18:30',
        timeSlot: 'evening',
        date: daysAgoStr(29),
        organiserId: rohan.id,
        groupId: null,
        participantIds: [rohan.id],
        caption: 'Solo Friday decompression session — finally broke 420 on arcade hoops.',
        coverImage: '/src/assets/images/games_night_arcade_1795780159674.jpg',
        storyVisibility: 'private',
        photos: [
          {
            uploaderId: rohan.id,
            imageUrl: '/src/assets/images/games_night_arcade_1795780159674.jpg',
            caption: 'Arcade row all lit up.',
          },
          {
            uploaderId: rohan.id,
            imageUrl: '/src/assets/images/bowling_arcade_night_1795780159674.jpg',
            caption: 'Last game before closing.',
          },
        ],
      },
    ];

    const nowTs = Date.now();
    for (let idx = 0; idx < demoMemorySeeds.length; idx++) {
      const item = demoMemorySeeds[idx];
      if (existingMemTitles.has(item.title.toLowerCase())) continue;

      const [createdAct] = await db
        .insert(activities)
        .values({
          title: item.title,
          description: item.description,
          category: item.category,
          moodTags: ['memories', 'social'],
          date: item.date,
          time: item.time,
          timeSlot: item.timeSlot,
          location: item.location,
          universityId: ananya.universityId,
          budgetPerPerson: item.budgetPerPerson,
          maxParticipants: Math.max(2, item.participantIds.length + 2),
          visibility: item.groupId ? 'friends_only' : 'open_everyone',
          joinPolicy: 'direct',
          openToNewPeople: false,
          status: 'completed',
          completedAt: new Date(nowTs - (idx + 1) * 86400000),
          imageUrl: item.coverImage,
          organiserId: item.organiserId,
          groupId: item.groupId,
        })
        .returning();

      const uniqueParticipants = Array.from(new Set(item.participantIds));
      await db.insert(activityParticipants).values(
        uniqueParticipants.map((uid) => ({
          activityId: createdAct.id,
          userId: uid,
          role: uid === item.organiserId ? 'organiser' : 'participant',
        }))
      );

      const isActiveStory = item.storyVisibility !== 'private' && idx < 4;
      const [createdMemory] = await db
        .insert(memories)
        .values({
          activityId: createdAct.id,
          groupId: item.groupId,
          title: item.title,
          activityDate: item.date,
          caption: item.caption,
          createdById: item.organiserId,
          storyVisibility: isActiveStory ? item.storyVisibility : 'private',
          storySharedAt: isActiveStory ? new Date(nowTs - 2 * 3600 * 1000) : null,
          storyExpiresAt: isActiveStory ? new Date(nowTs + 24 * 3600 * 1000) : null,
        })
        .returning();

      await db.insert(memoryPhotos).values(
        item.photos.map((ph) => ({
          memoryId: createdMemory.id,
          uploaderId: ph.uploaderId,
          imageUrl: ph.imageUrl,
          caption: ph.caption,
        }))
      );
    }
  }
}

async function ensureFounderAdminAccount(): Promise<void> {
  // Remove deprecated personal account if present
  await db.delete(users).where(eq(users.email, 'padhyeshaunak@gmail.com'));

  const founderEmail = 'founder@ashoka.edu.in';
  const [existingFounder] = await db.select().from(users).where(eq(users.email, founderEmail)).limit(1);
  const initialPassword = (process.env.ADMIN_PASSWORD || '').trim() || 'FounderSocialise#2026';

  if (!existingFounder) {
    const [ashoka] = await db.select().from(universities).limit(1);
    await db
      .insert(users)
      .values({
        uid: 'founder_admin_ashoka',
        email: founderEmail,
        passwordHash: hashPassword(initialPassword),
        name: 'Founder Ops',
        username: 'founder_ops',
        universityId: ashoka?.id ?? null,
        batch: 'Founder Desk',
        bio: 'SOCIALISE operations & campus partnerships.',
        preferredCategories: ['Food', 'Cafes', 'Sports'],
        budgetPreference: 500,
        privacyVisibility: 'campus',
        hideExactLocation: true,
        onboardingCompleted: true,
        isDemo: false,
        subscriptionTier: 'pro',
        creditsBalance: 100,
      })
      .onConflictDoNothing();
  } else if (!existingFounder.passwordHash) {
    await db
      .update(users)
      .set({
        passwordHash: hashPassword(initialPassword),
        onboardingCompleted: true,
      })
      .where(eq(users.id, existingFounder.id));
  }
}

async function runSeed(): Promise<void> {
  const existingUnis = await db.select({ total: count() }).from(universities);
  if (Number(existingUnis[0]?.total ?? 0) > 0) {
    await ensureFounderAdminAccount();
    await seedBusinessPlanExtensions();
    await seedAshokaSpecificUpgrade();
    await seedTestAccountsContent();
    return;
  }

  const insertedUnis = await db
    .insert(universities)
    .values([
      {
        name: 'Ashoka University',
        shortName: 'Ashoka',
        city: 'Sonipat, NCR',
        slug: 'ashoka',
        domain: 'ashoka.edu.in',
      },
      {
        name: 'University of Delhi (North Campus)',
        shortName: 'Delhi Univ',
        city: 'New Delhi',
        slug: 'du-north',
        domain: 'du.ac.in',
      },
      {
        name: 'IIT Delhi',
        shortName: 'IIT Delhi',
        city: 'New Delhi',
        slug: 'iitd',
        domain: 'iitd.ac.in',
      },
      {
        name: 'Christ University',
        shortName: 'Christ',
        city: 'Bengaluru',
        slug: 'christ',
        domain: 'christuniversity.in',
      },
      {
        name: 'BITS Pilani',
        shortName: 'BITS',
        city: 'Pilani',
        slug: 'bits',
        domain: 'pilani.bits-pilani.ac.in',
      },
    ])
    .returning();

  const ashokaId = insertedUnis[0].id;

  const insertedUsers = await db
    .insert(users)
    .values([
      {
        uid: 'demo_ananya',
        email: 'ananya.demo@ashoka.edu.in',
        name: 'Ananya Sharma',
        username: 'ananya_s',
        universityId: ashokaId,
        batch: "Creative Crew · Central",
        bio: 'Acoustic park jams, late-night coffee walks, Uno sessions & weekend badminton.',
        preferredCategories: ['Food', 'Cafes', 'Music & Arts'],
        budgetPreference: 350,
        privacyVisibility: 'open',
        hideExactLocation: true,
        onboardingCompleted: true,
        isDemo: true,
      },
      {
        uid: 'demo_kabir',
        email: 'kabir.demo@ashoka.edu.in',
        name: 'Kabir Mehta',
        username: 'kabir_m',
        universityId: ashokaId,
        batch: "Sports & Food · Central",
        bio: 'Floodlight 5-a-side midfielder, Catan negotiator & midnight street-food explorer.',
        preferredCategories: ['Sports', 'Food', 'Outdoors & Travel'],
        budgetPreference: 300,
        privacyVisibility: 'open',
        hideExactLocation: true,
        onboardingCompleted: true,
        isDemo: true,
      },
      {
        uid: 'demo_meera',
        email: 'meera.demo@ashoka.edu.in',
        name: 'Meera Iyer',
        username: 'meera_iyer',
        universityId: ashokaId,
        batch: "Indie & Film · Downtown",
        bio: 'Indie cinema clubs, iced lemon tea stops, and hidden neighborhood dumpling trails.',
        preferredCategories: ['Music & Arts', 'Food', 'Cafes'],
        budgetPreference: 400,
        privacyVisibility: 'open',
        hideExactLocation: true,
        onboardingCompleted: true,
        isDemo: true,
      },
      {
        uid: 'demo_rohan',
        email: 'rohan.demo@ashoka.edu.in',
        name: 'Rohan Kapoor',
        username: 'rohan_k',
        universityId: ashokaId,
        batch: "Outdoors · Midtown",
        bio: 'Pickup frisbee, squash courts, and post-ride noodle stops with friends.',
        preferredCategories: ['Outdoors & Travel', 'Gaming', 'Sports'],
        budgetPreference: 250,
        privacyVisibility: 'campus',
        hideExactLocation: true,
        onboardingCompleted: true,
        isDemo: true,
      },
    ])
    .returning();

  const [ananya, kabir, meera, rohan] = insertedUsers;

  await db.insert(userInterests).values([
    { userId: ananya.id, interest: 'Food' },
    { userId: ananya.id, interest: 'Music' },
    { userId: ananya.id, interest: 'Cafes and conversations' },
    { userId: ananya.id, interest: 'Sports' },
    { userId: kabir.id, interest: 'Sports' },
    { userId: kabir.id, interest: 'Food' },
    { userId: kabir.id, interest: 'Gaming' },
    { userId: kabir.id, interest: 'Outdoor activities' },
    { userId: meera.id, interest: 'Music' },
    { userId: meera.id, interest: 'Arts and culture' },
    { userId: meera.id, interest: 'Food' },
    { userId: meera.id, interest: 'Travel' },
    { userId: rohan.id, interest: 'Outdoor activities' },
    { userId: rohan.id, interest: 'Gaming' },
    { userId: rohan.id, interest: 'Fitness' },
  ]);

  const insertedGroups = await db
    .insert(groups)
    .values([
      {
        name: 'Night Owls Crew',
        description: 'Late-night food runs, park jams, and spontaneous coffee plans.',
        universityId: ashokaId,
        creatorId: ananya.id,
      },
      {
        name: 'Weekend Turf & Trails',
        description: 'Football pickups, badminton rotations, and Saturday sunrise rides.',
        universityId: ashokaId,
        creatorId: kabir.id,
      },
    ])
    .returning();

  const [nightOwls, turfTrails] = insertedGroups;

  await db.insert(groupMemberships).values([
    { groupId: nightOwls.id, userId: ananya.id, role: 'admin', status: 'active' },
    { groupId: nightOwls.id, userId: kabir.id, role: 'member', status: 'active' },
    { groupId: nightOwls.id, userId: meera.id, role: 'member', status: 'active' },
    { groupId: turfTrails.id, userId: kabir.id, role: 'admin', status: 'active' },
    { groupId: turfTrails.id, userId: ananya.id, role: 'member', status: 'active' },
    { groupId: turfTrails.id, userId: rohan.id, role: 'member', status: 'active' },
  ]);

  await ensureFounderAdminAccount();
  await seedBusinessPlanExtensions();
  await seedGroupsRedesign();
  await seedAshokaSpecificUpgrade();
}

/**
 * Resets all test accounts cleanly as if they are brand new:
 * - Deletes all activities, participants, availability, invitations, join requests
 * - Deletes all memories, memory photos, story views, and story reactions
 * - Deletes all polls, messages, DMs, notifications, game scores, hot takes, swipes, and credit logs
 * - Resets user balances & dating preferences to clean defaults
 */
export async function resetTestData(): Promise<void> {
  await db.delete(memoryReactions);
  await db.delete(memoryStoryViews);
  await db.delete(memoryPhotos);
  await db.delete(memories);
  await db.delete(pollVotes);
  await db.delete(pollOptions);
  await db.delete(polls);
  await db.delete(activityAvailability);
  await db.delete(activityInvitations);
  await db.delete(joinRequests);
  await db.delete(activityParticipants);
  await db.delete(activities);
  await db.delete(groupMessages);
  await db.delete(directMessages);
  await db.delete(notifications);
  await db.delete(datingSwipes);
  await db.delete(gameScores);
  await db.delete(hotTakeVotes);
  await db.delete(creditTransactions);
  await db.delete(perkRedemptions);
  await db.delete(groupDecisionFeedback);
  await db.delete(groupRecommendations);
  await db.delete(uploadedImages);
  await db.delete(contentReports);
  await db.delete(campusPosts);
  await db.delete(campusStories);
  await db.delete(birthdays);
  await db.delete(dailyMoodCheckins);
  await db.delete(campusConfessions);
  await db.delete(partnerRequests);
  await db.delete(campusQuestionAnswers);
  await db.delete(campusPollVotes);
  await db.delete(campusPolls);
  await db.delete(campusChallengeCompletions);
  await db.delete(decideSessionResponses);
  await db.delete(decideSessions);
  await db.delete(temporaryGroupRequests);
  await db.delete(temporaryActivityGroups);
  await db.delete(recommendationFeedback);
  await db.delete(gameRooms);
  await db.delete(userSocialProfiles);

  await db.update(users).set({
    creditsBalance: 30,
    subscriptionTier: 'free',
  });
}

