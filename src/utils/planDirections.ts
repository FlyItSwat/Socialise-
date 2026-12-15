export interface PlanDirectionGuide {
  exactSpot: string;
  howToGetThere: string;
  meetupPoint: string;
  steps: string[];
}

interface GuideInput {
  title: string;
  category: string;
  location: string;
  isOffCampus?: boolean;
  funKit?: {
    ashokaSpotDetail?: string;
    carryItems?: string[];
    makeItFunTips?: string[];
  } | null;
}

export function getPlanDirectionsAndGuide(input: GuideInput): PlanDirectionGuide {
  const loc = (input.location || '').toLowerCase();
  const title = (input.title || '').toLowerCase();
  const cat = (input.category || '').toLowerCase();

  if (loc.includes('sukhdev') || loc.includes('murthal') || title.includes('murthal') || title.includes('paratha')) {
    return {
      exactSpot: input.location || 'Amrik Sukhdev Dhaba, GT Road (NH-44), Murthal',
      howToGetThere:
        'Exit Gate 2 → take a shared auto/cab straight onto NH-44 North (~15 mins, ₹150–₹200 auto one-way split among friends).',
      meetupPoint: 'Ashoka Gate 2 Guard Desk (10 mins before leaving)',
      steps: [
        'Assemble at Gate 2 with Ashoka ID cards and get gate-out clearance if heading late at night.',
        'Share a 4–6 seater auto or Uber/cab straight to Amrik Sukhdev (ask driver for "Sukhdev Main Gate, Murthal").',
        'Grab a courtyard or AC hall table, order 1–2 Aloo-Pyaaz Tandoori Parathas + White Butter + Kulhad Lassi per person.',
        'Split the bill on UPI, grab a group photo near the highway arch, and take a shared return auto to Gate 2.',
      ],
    };
  }

  if (loc.includes('chai shai') || loc.includes('ac04') || title.includes('chai shai')) {
    return {
      exactSpot: input.location || 'Chai Shai Counter & Beanbag Atrium, Ground Floor AC04',
      howToGetThere:
        'Enter Academic Block AC04 main glass doors → walk straight 20 meters past the reception staircase into the open food-court atrium.',
      meetupPoint: 'High wooden tables directly outside Chai Shai counter',
      steps: [
        'Meet at the high tables next to the Chai Shai window so everyone spots the group immediately.',
        'Grab hot kulhad adrak chai, bun maska, or cheese Maggi from the counter (token # called out).',
        'Pull 4–5 beanbags together on the atrium steps and put phones face-down for 20 minutes.',
        'Capture one quick 6-slot camera photo before heading back to dorms or next class.',
      ],
    };
  }

  if (loc.includes('dhaba') && !loc.includes('murthal')) {
    return {
      exactSpot: input.location || 'The Campus Dhaba (Behind Mess & RH Lawns), Ashoka',
      howToGetThere:
        'Walk past the Dining Mess exit toward the back courtyard lawn; follow the warm string lights behind the mess wall (~3 mins from RH blocks).',
      meetupPoint: 'Under the big tree beside the Dhaba ordering window',
      steps: [
        'Meet by the ordering window first and pool all Maggi, egg roll, and chai orders together so they arrive hot together.',
        'Claim one of the outdoor plastic table clusters under the fairy lights.',
        'Play 2 fast rounds of Mafia, UNO, or Campus Hot Takes while food is cooking.',
        'Clear trays into the bin and take a quick flashlight group snap before walking back.',
      ],
    };
  }

  if (
    loc.includes('sports') ||
    loc.includes('turf') ||
    loc.includes('court') ||
    loc.includes('badminton') ||
    cat.includes('sport')
  ) {
    return {
      exactSpot: input.location || 'Ashoka Sports Block (Indoor Courts & Floodlit Football Turf)',
      howToGetThere:
        'Walk past the Mess & Fuel Zone toward the rear campus Sports Complex (~5 mins from RH-1/2). Indoor badminton is on Level 1 after ID scan; Football Turf is right outside.',
      meetupPoint: 'Sports Complex Reception Bench (outside locker rooms)',
      steps: [
        'Arrive 10 mins early in sports shoes (non-marking required for indoor badminton/squash courts).',
        'Scan Ashoka ID at the Sports Desk and confirm court/turf slot + borrow rackets/footballs if needed.',
        'Split into balanced 2v2 or 5v5 teams with quick rock-paper-scissors and run a 5-min warm-up.',
        'Cool down afterwards at Fuel Zone right next door with cold coffee or fresh juice.',
      ],
    };
  }

  if (loc.includes('library') || cat.includes('study')) {
    return {
      exactSpot: input.location || 'Ashoka Central Library (3rd Floor Glass Quiet Zone)',
      howToGetThere:
        'Walk to AC02/Library entrance plaza → take elevator or stairs up to Floor 3 → turn left toward the panoramic green-view booths.',
      meetupPoint: 'Coffee vending machine landing on Floor 2',
      steps: [
        'Meet briefly at Floor 2 coffee corner to grab caffeine and decide your 50-minute focus goal.',
        'Pick adjacent booths or a Glass Discussion Pod (bookable on campus portal for group talk).',
        'Run a strict 50-min deep work timer, then take a synced 10-min stretch break outside.',
        'Wrap up with a quick recap of what everyone finished and reward with a Chai Shai run.',
      ],
    };
  }

  if (loc.includes('lawn') || loc.includes('ac01') || loc.includes('oat') || loc.includes('quad')) {
    return {
      exactSpot: input.location || 'Central Lawn / AC01 Courtyard Steps, Ashoka',
      howToGetThere:
        'Dead center of campus between AC01, AC02, and the Mess walkway — look for the open green grass field or stone amphitheatre steps.',
      meetupPoint: 'Steps facing the main AC01 arch',
      steps: [
        'Meet at the AC01 steps around golden hour (5:30 PM – 6:30 PM) with a mat/bedsheet or frisbee.',
        'Grab iced coffee or snacks from Central Perk / Chai Shai on your way to the grass.',
        'Set up a portable speaker at chill volume and run frisbee throws or a 10-minute sunset photo session.',
        'Stay through twilight for acoustic songs or head straight to dinner mess at 8 PM.',
      ],
    };
  }

  if (loc.includes('common room') || loc.includes('hostel') || loc.includes('rh') || title.includes('birthday') || cat.includes('game')) {
    return {
      exactSpot: input.location || 'RH Common Room Lounge (Ground Floor)',
      howToGetThere:
        'Go to the host’s Residence Hall (RH-1 to RH-5) ground floor common room beside the vending machines and TV lounge.',
      meetupPoint: 'Outside the Ground Floor RH Lift Lobby',
      steps: [
        'Check in at the RH lift lobby so host can tap guests in if coming from another block.',
        'Reserve the lounge table/beanbags and connect speakers or board game boxes.',
        ...(title.includes('birthday')
          ? [
              'Hide cake, candles & Polaroid props in a side corner until the birthday person arrives at the door.',
              'Do the countdown reveal, cut cake, snap 6 scrapbook photos, and launch the birthday party game round!',
            ]
          : [
              'Pick a 15-minute warm-up game from the Games tab (3D Dice, Undercover, or Wavelength).',
              'Order snacks/pizza to Gate 2 and finish with a group memory photo.',
            ]),
      ],
    };
  }

  if (loc.includes('ridge') || loc.includes('asawari') || loc.includes('gate 2')) {
    return {
      exactSpot: input.location || 'Asawari Trail / Gate 2 Courtyard, Ashoka Perimeter',
      howToGetThere:
        'Walk past the Sports Block toward Gate 2 exit road (~7 mins walk from hostels).',
      meetupPoint: 'Shaded bench right before Gate 2 turnstile',
      steps: [
        'Meet at Gate 2 with water bottles, comfy sneakers, and sunglasses.',
        'Walk together at an easy pace along the scenic perimeter trail before sunset.',
        'Stop at the lookout stretch for candid photos and chill conversation.',
        'Walk back before dark for chai or dinner on campus.',
      ],
    };
  }

  const fallbackSpot =
    input.funKit?.ashokaSpotDetail ||
    (input.isOffCampus
      ? `${input.location || 'Local Spot'} (Coordinate a shared pickup point or meet at the entrance)`
      : `${input.location || 'Local Meetup Spot'} (Check exact spot inside plan notes)`);

  return {
    exactSpot: fallbackSpot,
    howToGetThere: input.isOffCampus
      ? 'Meet 10 mins early at a shared pickup point or head straight to the entrance together.'
      : `Head toward ${input.location || 'the meetup point'} and message the chat when you arrive.`,
    meetupPoint: input.isOffCampus
      ? `Main entrance of ${input.location || 'the venue'}`
      : `Main entrance of ${input.location || 'the venue'}`,
    steps: [
      `Arrive at the meetup point 5–10 mins early and ping the plan chat so nobody waits alone.`,
      ...(input.funKit?.carryItems?.length
        ? [`Carry essentials: ${input.funKit.carryItems.slice(0, 3).join(', ')}.`]
        : ['Bring your phone/UPI for splits and water if outdoors.']),
      ...(input.funKit?.makeItFunTips?.length
        ? [input.funKit.makeItFunTips[0]]
        : ['Break the ice with one quick question or bonus round from the Games tab.']),
      'Before wrapping up, snap 1–6 photos and mark the plan complete so it saves to Memories!',
    ],
  };
}
