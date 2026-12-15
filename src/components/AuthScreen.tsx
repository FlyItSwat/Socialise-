import React, { useEffect, useRef, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Fingerprint,
  Handshake,
  Loader2,
  MapPin,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { apiFetch, setInMemoryToken } from '../lib/api.ts';
import type { DemoAccount, PublicBusinessOverview, UserProfile } from '../types.ts';
import { validateEmail } from '../utils/validation.ts';
import {
  checkPasskeySupport,
  getSavedPasskeyHints,
  loginWithPasskey,
  type SavedPasskeyHint,
} from '../utils/passkeyClient.ts';
import { Avatar, SafeImage, SocialiseWordmark } from './BrandMark.tsx';
import { PartnerInquiryForm } from './PartnerInquiryModal.tsx';
import { BusinessFooter } from './BusinessFooter.tsx';
import { LegalSupportModal, type LegalSupportTab } from './LegalSupportModal.tsx';
import campusLawnImg from '../assets/images/place_lodhi_gardens_arch_1797248539998.jpg';
import foodHeroImg from '../assets/images/place_murthal_night_dhaba_1797248541684.jpg';
import memoriesImg from '../assets/images/memories_polaroid_spread_1795780160595.jpg';

export type AuthMethod = 'password' | 'google' | 'demo' | 'passkey';

interface AuthScreenProps {
  demoAccounts: DemoAccount[];
  onAuthenticated: (user: UserProfile, token: string | null, method?: AuthMethod) => void;
}

const PREVIEW_SCENARIOS = [
  {
    id: 'squad',
    label: 'Kabir + Meera · Hungry',
    summary: 'Late street snacks + chill chai under ₹250 near Indiranagar.',
    cards: [
      {
        role: 'Best fit',
        meta: 'Food · 45m · ~₹160',
        venue: 'Bob’s Bar & Corner Chaat',
        pocket: '100ft Rd, Indiranagar',
        steps: [
          '7:30 PM · Grab counter stools at 100ft Rd entrance',
          'Split 2 crispy bar plates + masala peanut bowls',
          '8:15 PM · Walk 3m to Corner House for sundae',
        ],
      },
      {
        role: 'Budget friendly',
        meta: 'Cafes · 40m · ~₹140',
        venue: 'Umesh Refreshments & Walk',
        pocket: '12th Main, Indiranagar',
        steps: [
          'Meet outside 12th Main corner counter by 7:30 PM',
          'Order ghee podi masala dosa + filter coffee each',
          'Stroll 10 mins through quiet 13th Main lane',
        ],
      },
      {
        role: 'Unexpected pick',
        meta: 'Outdoors · 50m · Free',
        venue: 'Side-Lane Night Book & Chai Drift',
        pocket: 'CMH Rd to Defence Colony',
        steps: [
          'Start at Blossom corner stall · zero spend required',
          'Pick 1 wildcard book cover for each other in 10m',
          'Wrap on Defence Colony park bench with cutting chai',
        ],
      },
    ],
  },
  {
    id: 'date',
    label: '1-on-1 Coffee',
    summary: 'Zero-awkwardness walk & pour-over pairing for two.',
    cards: [
      {
        role: 'Best fit',
        meta: 'Cafes · 55m · ~₹240',
        venue: 'Blue Tokai Roasters',
        pocket: 'Khan Market Middle Lane',
        steps: [
          '5:00 PM · Take courtyard two-top near the roaster',
          'Get iced pour-over + cardamom bun · phones away',
          '5:45 PM · Cross into Lodhi Gardens South Gate',
        ],
      },
      {
        role: 'Budget friendly',
        meta: 'Outdoors · 40m · Free',
        venue: 'Golden Hour Park Loop',
        pocket: 'Lodhi Gardens Gate 1',
        steps: [
          'Meet inside Gate 1 stone arch right at 5:30 PM',
          'Take the lakeside footpath past Bara Gumbad',
          'Grab fresh coconut water outside before wrapping',
        ],
      },
      {
        role: 'Unexpected pick',
        meta: 'Culture · 60m · ~₹180',
        venue: 'Indie Bookstore Clue Swap',
        pocket: 'Bahrisons Lane, Khan Market',
        steps: [
          'Set a 12-minute timer to find 1 weird postcard each',
          'Swap reasons why it matches the other person',
          'Finish with cold coffee outside Perch corner',
        ],
      },
    ],
  },
  {
    id: 'break',
    label: '45m Break',
    summary: 'Fast walk-in energy reset between classes or work.',
    cards: [
      {
        role: 'Best fit',
        meta: 'Sports · 40m · Free',
        venue: 'Quick 3-Frame Pool & Lime Soda',
        pocket: 'Main High St Club',
        steps: [
          'Drop straight onto Table 2 at 4:15 PM',
          'Play best-of-3 rapid rounds — loser covers sodas',
          'Walk out cleanly by 4:55 PM before rush hour',
        ],
      },
      {
        role: 'Budget friendly',
        meta: 'Outdoors · 30m · Free',
        venue: 'Lawn Frisbee Blitz',
        pocket: 'Central Lawn South',
        steps: [
          'Grab a disc and 4 markers by 4:15 PM',
          'First squad to 7 catches wins dinner song control',
          'Cool down by the main fountain steps',
        ],
      },
      {
        role: 'Unexpected pick',
        meta: 'Cafes · 35m · ~₹90',
        venue: 'Espresso Tasting & Hot Takes',
        pocket: 'Courtyard Brew Bar',
        steps: [
          'Grab standing counter shots at Courtyard Bar',
          'Run 5 rapid-fire Would-You-Rather prompts',
          'Vote on tonight’s dinner lane before parting',
        ],
      },
    ],
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: '60-second AI vibe read',
    detail: 'Answer 6 fast questions on first login. AI maps your social energy, budget comfort, and hangout style automatically.',
  },
  {
    step: '02',
    title: 'Pick mood, crowd & spot',
    detail: 'Going solo, catching up with your crew, or open to meeting people nearby—choose how long you have and where you are.',
  },
  {
    step: '03',
    title: 'Walk straight out',
    detail: 'No essays. Get 3 direct, location-specific routes with exact streets, orders, and a backup venue ready to lock in.',
  },
];

const FAQS = [
  {
    q: 'How does the AI personality quiz work on first login?',
    a: 'Instead of filling long profile forms, you answer 6 quick scenario questions right after signing up. AI reads your choices to tailor your social tempo, spot preferences, and hangout ideas from day one.',
  },
  {
    q: 'Why are plan cards short and step-based?',
    a: 'Nobody wants to read paragraphs before stepping outside. Every card gives exact time cues, streets, concrete orders or moves, and a verified backup spot nearby.',
  },
  {
    q: 'Are plans private or open to others?',
    a: 'Solo and friend crew plans stay strictly private by default. Open Mixer mode is opt-in whenever you want to join or host tables nearby.',
  },
  {
    q: 'How can our venue, cafe, or club partner with SOCIALISE?',
    a: 'Submit a real collaboration note in the Partner section below and our team will reach out directly.',
  },
];

export function AuthScreen({ demoAccounts, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [savedPasskeys, setSavedPasskeys] = useState<SavedPasskeyHint[]>([]);

  const [overview, setOverview] = useState<PublicBusinessOverview | null>(null);
  const [previewScenarioIdx, setPreviewScenarioIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [legalTab, setLegalTab] = useState<LegalSupportTab | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let mounted = true;
    checkPasskeySupport().then((res) => {
      if (mounted) {
        setPasskeySupported(res.supported);
        if (res.supported) {
          setSavedPasskeys(getSavedPasskeyHints());
        }
      }
    });
    apiFetch<PublicBusinessOverview>('/api/public/business-overview')
      .then((res) => {
        if (mounted) setOverview(res);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const focusAuthPortal = (targetMode: 'login' | 'register' = 'register') => {
    setMode(targetMode);
    setError(null);
    document.getElementById('student-portal')?.scrollIntoView({ behavior: 'smooth' });
    window.setTimeout(() => {
      if (targetMode === 'register') {
        nameInputRef.current?.focus();
      } else {
        emailInputRef.current?.focus();
      }
    }, 280);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.toLowerCase().trim();
    if (!validateEmail(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your name.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { name: name.trim(), email: cleanEmail, password }
          : { email: cleanEmail, password };
      const data = await apiFetch<{ token: string; user: UserProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInMemoryToken(data.token);
      onAuthenticated(data.user, data.token, 'password');
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please check your details.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const userEmail = (result.user.email || '').toLowerCase().trim();
      if (!validateEmail(userEmail)) {
        await auth.signOut();
        throw new Error('Please use a valid Google account.');
      }
      const idToken = await result.user.getIdToken();
      setInMemoryToken(null);
      const data = await apiFetch<{ user: UserProfile }>('/api/auth/me', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      onAuthenticated(data.user, null, 'google');
    } catch (err: any) {
      setError(err.message || 'Google sign-in was cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasskeySignIn = async (hint?: SavedPasskeyHint) => {
    setError(null);
    const cleanEmail = email.toLowerCase().trim();
    if (!hint && !cleanEmail && savedPasskeys.length === 0) {
      setError('Enter your email first, or sign in once to save Face ID / Fingerprint.');
      return;
    }
    setLoading(true);
    try {
      const data = await loginWithPasskey(
        hint
          ? { email: hint.email, credentialIds: [hint.credentialId] }
          : cleanEmail
          ? { email: cleanEmail }
          : { credentialIds: savedPasskeys.map((h) => h.credentialId) }
      );
      onAuthenticated(data.user, data.token, 'passkey');
    } catch (err: any) {
      setError(err.message || 'Passkey sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSignIn = async (demoId: number) => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ userId: demoId }),
      });
      setInMemoryToken(data.token);
      onAuthenticated(data.user, data.token, 'demo');
    } catch (err: any) {
      setError(err.message || 'Could not load demo profile.');
    } finally {
      setLoading(false);
    }
  };

  const realPartners = overview?.partnerOffers ?? [];
  const activeScenario = PREVIEW_SCENARIOS[previewScenarioIdx] || PREVIEW_SCENARIOS[0];

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900 flex flex-col selection:bg-[#FF4D29] selection:text-white">
      {/* 3-Zone Editorial Sticky Header */}
      <header className="sticky top-0 z-30 h-[72px] bg-[#FAF9F6]/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="h-full max-w-7xl mx-auto px-5 sm:px-10 flex items-center justify-between gap-4">
          <a href="#student-portal" className="shrink-0 focus:outline-none">
            <SocialiseWordmark size="md" />
          </a>

          <nav aria-label="Landing sections" className="hidden md:flex items-center gap-8 text-sm font-semibold text-slate-600">
            <a href="#how-it-works" className="min-h-[44px] inline-flex items-center hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#faq" className="min-h-[44px] inline-flex items-center hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => focusAuthPortal('login')}
              className="min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-200/60 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => focusAuthPortal('register')}
              className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 press-scale"
            >
              <span>Get Started</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Asymmetric Editorial Hero + Frictionless Sign-Up Card */}
        <section
          id="student-portal"
          className="border-b border-slate-200/80 bg-[#FAF9F6]"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-10 py-10 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left Editorial Proposition & Photographic Stack */}
            <div className="lg:col-span-7 space-y-8">
              <div className="space-y-4">
               
                <h1
                  className="font-display font-black tracking-[-0.04em] text-[#0B132B] [text-wrap:balance]"
                  style={{ fontSize: 'clamp(2.65rem, 5.4vw, 4.85rem)', lineHeight: 0.98 }}
                >
                  Stop debating.
                  <span className="block text-[#FF4D29]">Go somewhere good.</span>
                </h1>
                <p className="max-w-xl text-base sm:text-lg text-slate-600 leading-relaxed">
                  Pick who you’re with, where you are, and your mood. Walk out with 3 concise, street-level plans in under ten seconds.
                </p>
              </div>

              {/* Clean Architectural Photo Strip (Zero pill overlays) */}
              <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-2xl">
                <div className="group relative aspect-[4/5] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200">
                  <SafeImage
                    src={campusLawnImg}
                    alt="Friends hanging out outdoors"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    fallbackTitle="Outdoors"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B132B]/80 via-transparent to-transparent" />
                  <p className="absolute bottom-3 left-3 right-3 text-xs font-bold text-white">
                    Open-air resets
                  </p>
                </div>

                <div className="group relative aspect-[4/5] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 translate-y-2 sm:translate-y-4">
                  <SafeImage
                    src={foodHeroImg}
                    alt="Late night street food outing"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    fallbackTitle="Food runs"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B132B]/80 via-transparent to-transparent" />
                  <p className="absolute bottom-3 left-3 right-3 text-xs font-bold text-white">
                    Street food runs
                  </p>
                </div>

                <div className="group relative aspect-[4/5] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200">
                  <SafeImage
                    src={memoriesImg}
                    alt="Printed memories from real outings"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    fallbackTitle="Memory lane"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B132B]/80 via-transparent to-transparent" />
                  <p className="absolute bottom-3 left-3 right-3 text-xs font-bold text-white">
                    Saved memories
                  </p>
                </div>
              </div>
            </div>

            {/* Right Minimalist 3-Field Sign-Up / Sign-In Card */}
            <div className="lg:col-span-5 rounded-[2rem] border border-slate-200 bg-white p-7 sm:p-9 shadow-[0_24px_60px_-24px_rgba(11,19,43,0.16)]">
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-full mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`flex-1 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`flex-1 min-h-[44px] px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
              </div>

              <h2 className="font-display text-2xl font-bold text-slate-900">
                {mode === 'register' ? 'Join in 15 seconds' : 'Welcome back'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                {mode === 'register'
                  ? '30 free monthly credits included.'
                  : 'Sign in with email, Google, or Face ID.'}
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs sm:text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      Your name
                    </label>
                    <input
                      ref={nameInputRef}
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Mehta"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#FAF9F6] px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20 focus:border-[#FF4D29]"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    ref={emailInputRef}
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#FAF9F6] px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20 focus:border-[#FF4D29]"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? '6+ characters' : 'Enter password'}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#FAF9F6] px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20 focus:border-[#FF4D29]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] px-5 text-sm font-bold text-white transition-colors flex items-center justify-center gap-2 press-scale disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <span>{mode === 'register' ? 'Create Account' : 'Sign In'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">or</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 text-sm font-bold text-slate-800 transition-colors flex items-center justify-center gap-2.5 press-scale"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              {passkeySupported && (savedPasskeys.length > 0 || (mode === 'login' && email.trim().length > 0)) && (
                <div className="space-y-2 mt-2.5">
                  {savedPasskeys.length > 0 ? (
                    savedPasskeys.slice(0, 1).map((hint) => (
                      <button
                        key={hint.credentialId}
                        type="button"
                        onClick={() => handlePasskeySignIn(hint)}
                        disabled={loading}
                        className="w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 px-4 text-xs font-bold text-white transition-colors flex items-center justify-center gap-2"
                      >
                        <Fingerprint className="h-4 w-4 text-teal-400 shrink-0" />
                        <span>Passkey (@{hint.username})</span>
                      </button>
                    ))
                  ) : (
                    <button
                      type="button"
                      onClick={() => handlePasskeySignIn()}
                      disabled={loading}
                      className="w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 px-4 text-xs font-bold text-white transition-colors flex items-center justify-center gap-2"
                    >
                      <Fingerprint className="h-4 w-4 text-teal-400 shrink-0" />
                      <span>Sign in with Passkey</span>
                    </button>
                  )}
                </div>
              )}

              {/* Direct 1-Tap Preview Accounts */}
              {demoAccounts.length > 0 && (
                <div className="mt-6 pt-5 border-t border-slate-100 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Try Instant Preview
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    {demoAccounts.slice(0, 3).map((demo) => (
                      <button
                        key={demo.id}
                        type="button"
                        disabled={loading}
                        onClick={() => handleDemoSignIn(demo.id)}
                        className="min-h-[76px] flex flex-col items-center justify-center text-center gap-1.5 p-2.5 rounded-2xl border border-slate-200 bg-[#FAF9F6] hover:border-[#FF4D29] hover:bg-white transition-all press-scale"
                      >
                        <Avatar name={demo.name} src={demo.avatarUrl} size="sm" />
                        <span className="text-xs font-bold text-slate-900 truncate w-full">
                          {demo.name.split(' ')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        
        {/* Minimalist 3-Step Flow */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-5 sm:px-10 py-20 sm:py-24 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#FF4D29]">
                How It Works
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
                From bored to outside in three taps
              </h2>
            </div>
            <button
              type="button"
              onClick={() => focusAuthPortal('register')}
              className="min-h-[44px] px-5 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center gap-2 self-start md:self-auto whitespace-nowrap"
            >
              <Compass className="h-4 w-4 text-[#FF4D29]" />
              <span>Start free</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {HOW_IT_WORKS.map((item) => (
              <div
                key={item.step}
                className="rounded-3xl border border-slate-200 bg-white p-7 space-y-3"
              >
                <p className="font-display text-2xl font-black text-[#FF4D29] tabular-nums">
                  {item.step}
                </p>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        
        {/* FAQ */}
        <section id="faq" className="max-w-4xl mx-auto px-5 sm:px-10 py-20 sm:py-24 space-y-10">
          <div className="text-center space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#FF4D29]">
              Clarity &amp; Privacy
            </p>
            <h2 className="font-display text-3xl font-bold text-slate-900">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {FAQS.map((item, idx) => {
              const open = openFaqIdx === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenFaqIdx(open ? null : idx)}
                    className="w-full py-5 text-left flex items-center justify-between gap-6 hover:bg-slate-100/50 transition-colors"
                  >
                    <span className="font-display text-base font-bold text-slate-900">{item.q}</span>
                    {open ? (
                      <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
                    )}
                  </button>
                  {open && (
                    <div className="pb-5 pr-8 text-sm text-slate-600 leading-relaxed">{item.a}</div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <BusinessFooter onOpenLegal={(tab) => setLegalTab(tab)} />
      {legalTab && (
        <LegalSupportModal isOpen={true} initialTab={legalTab} onClose={() => setLegalTab(null)} />
      )}
    </div>
  );
}
