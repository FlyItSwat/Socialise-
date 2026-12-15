import React, { useState } from 'react';
import { Check, ChevronLeft, Loader2, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { University, UserProfile } from '../types.ts';
import {
  PERSONALITY_MCQ_QUESTIONS,
  computeBaselinePersonalityFromMcq,
  type PersonalityQuizAssessment,
} from '../utils/personalityQuiz.ts';
import { SocialiseWordmark } from './BrandMark.tsx';

interface OnboardingFlowProps {
  user: UserProfile;
  universities: University[];
  onComplete: (updated: UserProfile) => void;
}

export function OnboardingFlow({ user, universities, onComplete }: OnboardingFlowProps) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [phase, setPhase] = useState<'quiz' | 'analyzing' | 'reveal'>('quiz');
  const [assessment, setAssessment] = useState<PersonalityQuizAssessment | null>(null);
  const [assessmentSource, setAssessmentSource] = useState<'gemini' | 'mcq_profile'>('mcq_profile');

  const [universityId, setUniversityId] = useState<number>(
    user.universityId || universities[0]?.id || 1
  );
  const [budgetPreference, setBudgetPreference] = useState<number>(user.budgetPreference || 350);
  const [hideExactLocation, setHideExactLocation] = useState<boolean>(user.hideExactLocation ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalQuestions = PERSONALITY_MCQ_QUESTIONS.length;
  const currentQuestion = PERSONALITY_MCQ_QUESTIONS[questionIndex];

  const runAiAssessment = async (finalAnswers: Record<string, string>) => {
    setPhase('analyzing');
    setError(null);
    const baseline = computeBaselinePersonalityFromMcq(finalAnswers);
    try {
      const data = await apiFetch<{
        assessment: PersonalityQuizAssessment;
        source: 'gemini' | 'mcq_profile';
      }>('/api/auth/onboarding/analyze-personality', {
        method: 'POST',
        body: JSON.stringify({ answers: finalAnswers }),
      });
      const resolved = data?.assessment || baseline;
      setAssessment(resolved);
      setAssessmentSource(data?.source || 'mcq_profile');
      setBudgetPreference(resolved.budgetPreference ?? baseline.budgetPreference);
      setPhase('reveal');
    } catch {
      setAssessment(baseline);
      setAssessmentSource('mcq_profile');
      setBudgetPreference(baseline.budgetPreference);
      setPhase('reveal');
    }
  };

  const handleSelectOption = (optionId: string) => {
    const updatedAnswers = { ...answers, [currentQuestion.id]: optionId };
    setAnswers(updatedAnswers);
    setError(null);

    if (questionIndex + 1 < totalQuestions) {
      setQuestionIndex((prev) => prev + 1);
    } else {
      void runAiAssessment(updatedAnswers);
    }
  };

  const handleFinish = async () => {
    const resolved = assessment || computeBaselinePersonalityFromMcq(answers);
    setSaving(true);
    setError(null);
    try {
      const data = await apiFetch<{ user: UserProfile }>('/api/auth/onboarding', {
        method: 'PUT',
        body: JSON.stringify({
          universityId,
          batch: resolved.archetype,
          bio: user.bio?.trim() ? user.bio : resolved.tagline,
          personalityTraits: resolved.personalityTraits,
          interests: resolved.interests,
          preferredCategories: resolved.preferredCategories,
          budgetPreference,
          privacyVisibility: 'campus',
          hideExactLocation,
          socialEnergy: resolved.socialEnergy,
          competitiveVsRelaxed: resolved.competitiveVsRelaxed,
          spontaneousVsPlanned: resolved.spontaneousVsPlanned,
          opennessToNewPeople: resolved.opennessToNewPeople,
          preferredEnvironments: resolved.preferredEnvironments,
        }),
      });
      onComplete(data.user);
    } catch (err: any) {
      setError(err.message || 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900 flex flex-col">
      <header className="w-full max-w-2xl mx-auto px-5 py-6 flex items-center justify-between">
        <SocialiseWordmark size="md" />
        <span className="text-xs font-semibold text-slate-500 tabular-nums">
          {phase === 'quiz'
            ? `Question ${questionIndex + 1} of ${totalQuestions}`
            : phase === 'analyzing'
            ? 'Reading your vibe'
            : 'Profile ready'}
        </span>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-5 pb-12 flex flex-col justify-center">
        <div className="bg-white border border-slate-200/90 rounded-[2rem] p-6 sm:p-9 shadow-sm">
          {/* Progress Bar */}
          <div className="flex gap-1.5 mb-7" aria-hidden="true">
            {PERSONALITY_MCQ_QUESTIONS.map((q, idx) => {
              const filled =
                phase !== 'quiz' || idx < questionIndex || (idx === questionIndex && Boolean(answers[q.id]));
              return (
                <div
                  key={q.id}
                  className={`h-1.5 flex-1 transition-colors ${
                    filled ? 'bg-[#FF4D29]' : idx === questionIndex ? 'bg-slate-900' : 'bg-slate-100'
                  }`}
                />
              );
            })}
          </div>

          {error && (
            <div role="alert" className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {phase === 'quiz' && currentQuestion && (
            <div className="space-y-6">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FF4D29]">
                  Quick Vibe Check · Tap one
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
                  {currentQuestion.question}
                </h1>
              </div>

              <div className="grid grid-cols-1 gap-3.5">
                {currentQuestion.options.map((opt, idx) => {
                  const selected = answers[currentQuestion.id] === opt.id;
                  const letter = String.fromCharCode(65 + idx);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`mcq-option-${opt.id}`}
                      onClick={() => handleSelectOption(opt.id)}
                      className={`w-full min-h-[68px] text-left rounded-2xl border px-5 py-4 transition-all flex items-center justify-between gap-3.5 press-scale ${
                        selected
                          ? 'border-[#FF4D29] bg-[#FFF5F2]'
                          : 'border-slate-200 bg-[#FAF9F6]/60 hover:border-slate-900 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <span
                          className={`mt-0.5 w-8 h-8 rounded-xl text-xs font-bold flex items-center justify-center shrink-0 border ${
                            selected
                              ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          {letter}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                            {opt.label}
                          </p>
                          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{opt.sublabel}</p>
                        </div>
                      </div>
                      {selected && <Check className="h-5 w-5 text-[#FF4D29] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 flex items-center justify-between">
                {questionIndex > 0 ? (
                  <button
                    type="button"
                    onClick={() => setQuestionIndex((q) => Math.max(0, q - 1))}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Previous</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Takes 15 seconds · AI calibrates your plans</span>
                )}
              </div>
            </div>
          )}

          {phase === 'analyzing' && (
            <div className="py-12 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0B132B] text-white flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-[#FF4D29]" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  Sizing up your social style...
                </h2>
                <p className="text-sm text-slate-500">
                  Mapping your vibe, ideal spots, and hangout tempo.
                </p>
              </div>
            </div>
          )}

          {phase === 'reveal' && assessment && (
            <div className="space-y-6">
              <div className="space-y-2 border-b border-slate-100 pb-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FF4D29] flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {assessmentSource === 'gemini' ? 'AI Personality Read' : 'Your Social Profile'}
                  </span>
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                  {assessment.archetype}
                </h1>
                <p className="text-sm sm:text-base font-medium text-slate-700 leading-snug">
                  {assessment.tagline}
                </p>
                <p className="text-xs sm:text-sm text-slate-500">{assessment.whyItFitsYou}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-200/80 bg-[#FAF9F6] p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Your Traits
                  </p>
                  <p className="text-sm font-semibold text-slate-900">
                    {assessment.personalityTraits.join(' · ')}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-[#FAF9F6] p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Top Categories
                  </p>
                  <p className="text-sm font-semibold text-slate-900">
                    {assessment.preferredCategories.join(' · ')}
                  </p>
                </div>
              </div>

              <div className="space-y-4 pt-1">
                {universities.length > 0 && (
                  <div>
                    <label htmlFor="onb-uni" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      City / Network hub
                    </label>
                    <select
                      id="onb-uni"
                      value={universityId}
                      onChange={(e) => setUniversityId(Number(e.target.value))}
                      className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25"
                    >
                      {universities.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.city})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="onb-budget" className="text-xs font-semibold text-slate-700">
                      Typical spend cap per outing
                    </label>
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {budgetPreference === 0 ? 'Free' : `₹${budgetPreference}`}
                    </span>
                  </div>
                  <input
                    id="onb-budget"
                    type="range"
                    min={0}
                    max={1500}
                    step={50}
                    value={budgetPreference}
                    onChange={(e) => setBudgetPreference(Number(e.target.value))}
                    className="w-full accent-[#FF4D29] h-2.5"
                  />
                </div>

                <label className="min-h-[56px] flex items-start gap-3.5 p-4 rounded-2xl border border-slate-200 bg-[#FAF9F6]/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideExactLocation}
                    onChange={(e) => setHideExactLocation(e.target.checked)}
                    className="mt-0.5 h-5 w-5 accent-[#FF4D29] rounded"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      Keep my exact GPS private
                    </span>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      Only general neighborhood zones and meetup spots are shared.
                    </span>
                  </span>
                </label>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPhase('quiz');
                    setQuestionIndex(0);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Retake answers
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleFinish}
                  className="min-h-[48px] px-6 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors disabled:opacity-60 press-scale"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>See My Plans</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
