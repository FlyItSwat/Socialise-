import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Camera,
  Compass,
  Eye,
  Flame,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { GroupItem, GroupMemoriesBundle, MemoryItem } from '../types.ts';
import { groupMemoriesByMonth } from '../utils/discoverFeeds.ts';
import { Avatar, SafeImage } from './BrandMark.tsx';
import { MemoryDetailModal } from './MemoryDetailModal.tsx';
import { type DraftMemoryPhoto, SixPhotoCameraGrid } from './SixPhotoCameraGrid.tsx';
import { ParallaxMedia, RevealOnScroll } from './MotionPrimitives.tsx';
import { CampusTopoPattern } from './GraphicAccents.tsx';
import { CardGridSkeleton } from './LoadingSkeletons.tsx';
import memoriesHeroImg from '../assets/images/memories_polaroid_spread_1795780160595.jpg';

interface MemoriesViewProps {
  myMemories: MemoryItem[];
  groupMemories: GroupMemoriesBundle[];
  storyMemories?: MemoryItem[];
  groups: GroupItem[];
  loading: boolean;
  initialMemoryId?: number | null;
  endedMemoryBannerId?: number | null;
  onClearInitialMemory?: () => void;
  onOpenStory?: (storyIndex: number) => void;
  onRefresh: () => Promise<void>;
  onOpenActivity: (activityId: number) => void;
  onOpenGroup: (groupId: number) => void;
  onRemixMemory?: (mem: MemoryItem) => void;
}

type MemoryFilterTab = 'all' | 'recent' | 'by_group' | 'by_month';

export function MemoriesView({
  myMemories,
  groupMemories,
  storyMemories = [],
  groups,
  loading,
  initialMemoryId,
  endedMemoryBannerId,
  onClearInitialMemory,
  onOpenStory,
  onRefresh,
  onOpenActivity,
  onOpenGroup,
  onRemixMemory,
}: MemoriesViewProps) {
  const [filterTab, setFilterTab] = useState<MemoryFilterTab>('all');
  const [selectedMemoryId, setSelectedMemoryId] = useState<number | null>(initialMemoryId ?? null);

  // New Camera Memory modal state
  const [showCreateMemory, setShowCreateMemory] = useState(false);
  const [memTitle, setMemTitle] = useState('');
  const [memLocation, setMemLocation] = useState('Local Cafe / Park Meetup');
  const [memDate, setMemDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [memGroupId, setMemGroupId] = useState('');
  const [memCaption, setMemCaption] = useState('');
  const [memStoryVis, setMemStoryVis] = useState<'private' | 'friends' | 'campus'>('friends');
  const [draftPhotos, setDraftPhotos] = useState<DraftMemoryPhoto[]>([]);
  const [savingMem, setSavingMem] = useState(false);
  const [memError, setMemError] = useState<string | null>(null);

  useEffect(() => {
    if (initialMemoryId) {
      setSelectedMemoryId(initialMemoryId);
    }
  }, [initialMemoryId]);

  const handleCreateCameraMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftPhotos.length === 0) {
      setMemError('Taking at least 1 photograph is mandatory to create a memory.');
      return;
    }
    setSavingMem(true);
    setMemError(null);
    try {
      const res = await apiFetch<{ memoryId: number }>('/api/memories', {
        method: 'POST',
        body: JSON.stringify({
          title: memTitle,
          location: memLocation,
          activityDate: memDate,
          groupId: memGroupId ? Number(memGroupId) : null,
          caption: memCaption,
          storyVisibility: memStoryVis,
          photos: draftPhotos.map((p) => ({
            photoDataUrl: p.photoDataUrl,
            caption: p.caption,
          })),
        }),
      });
      setMemTitle('');
      setMemCaption('');
      setDraftPhotos([]);
      setShowCreateMemory(false);
      await onRefresh();
      setSelectedMemoryId(res.memoryId);
    } catch (err: any) {
      setMemError(err.message || 'Could not create memory.');
    } finally {
      setSavingMem(false);
    }
  };

  // Merge unique authorised memories (personal + group memories) so user sees their entire private scrapbook
  const allScrapbookMemories = useMemo(() => {
    const byId = new Map<number, MemoryItem>();
    for (const m of myMemories) {
      byId.set(m.id, m);
    }
    for (const bundle of groupMemories) {
      for (const m of bundle.memories) {
        if (!byId.has(m.id)) {
          byId.set(m.id, m);
        }
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      b.activityDate.localeCompare(a.activityDate)
    );
  }, [myMemories, groupMemories]);

  const recentlyAddedMemories = useMemo(() => {
    return [...allScrapbookMemories].sort((a, b) => {
      const aLatest = a.photos[0]?.createdAt ? new Date(a.photos[0].createdAt).getTime() : 0;
      const bLatest = b.photos[0]?.createdAt ? new Date(b.photos[0].createdAt).getTime() : 0;
      if (bLatest !== aLatest) return bLatest - aLatest;
      return b.activityDate.localeCompare(a.activityDate);
    });
  }, [allScrapbookMemories]);

  const monthBuckets = useMemo(
    () => groupMemoriesByMonth(allScrapbookMemories),
    [allScrapbookMemories]
  );

  const totalPhotosCount = useMemo(
    () => allScrapbookMemories.reduce((sum, m) => sum + m.photos.length, 0),
    [allScrapbookMemories]
  );

  const uniqueLocationsCount = useMemo(() => {
    const locs = new Set(
      allScrapbookMemories
        .map((m) => (m.location || '').trim().toLowerCase())
        .filter(Boolean)
    );
    return locs.size;
  }, [allScrapbookMemories]);

  const spotlightMemory = useMemo(() => {
    if (allScrapbookMemories.length === 0) return null;
    const withPhotos = allScrapbookMemories.find((m) => m.photos.length > 0);
    return withPhotos ?? allScrapbookMemories[0];
  }, [allScrapbookMemories]);

  const selectedMemory = useMemo(
    () => allScrapbookMemories.find((m) => m.id === selectedMemoryId) || null,
    [allScrapbookMemories, selectedMemoryId]
  );

  const renderScrapbookCardContent = (mem: MemoryItem) => {
    const heroPhoto = mem.photos[0];
    const filmstripThumbs = mem.photos.slice(1, 3);
    const extraCount = Math.max(0, mem.photos.length - 1);
    const accent = mem.groupAccentColor || '#FF4D29';

    return (
      <article className="bg-white border border-slate-200/90 rounded-[2.25rem] overflow-hidden flex flex-col h-full shadow-sm hover:shadow-xl transition-all duration-300">
        <button
          type="button"
          onClick={() => setSelectedMemoryId(mem.id)}
          className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D29] group"
        >
          <div className="p-3 pb-0">
            <div
              className={`relative rounded-[1.5rem] ${
                heroPhoto ? 'aspect-[4/3]' : 'h-32 sm:aspect-[4/3] sm:h-auto'
              } bg-slate-100 overflow-hidden`}
            >
              {heroPhoto ? (
                <ParallaxMedia
                  src={heroPhoto.imageUrl}
                  alt={heroPhoto.caption || mem.title}
                  fallbackTitle={mem.title}
                  className="w-full h-full"
                  imgClassName="transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                  speed={0.12}
                  maxShiftPx={14}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-[#F8F9FA] text-slate-400 px-4 py-3 text-center">
                  <Camera className="h-6 w-6 mb-1.5 text-slate-300" />
                  <span className="text-xs font-medium text-slate-500">
                    No photos yet — tap to snap the first frame
                  </span>
                </div>
              )}
              <div
                className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none"
                aria-hidden="true"
              />

              {filmstripThumbs.length > 0 && (
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  {filmstripThumbs.map((thumb) => (
                    <span
                      key={thumb.id}
                      className="h-9 w-9 rounded-xl border-2 border-white/90 overflow-hidden shadow-md bg-slate-900 block"
                    >
                      <SafeImage
                        src={thumb.imageUrl}
                        alt={thumb.caption || mem.title}
                        fallbackTitle={mem.title}
                        className="h-full w-full object-cover"
                      />
                    </span>
                  ))}
                </div>
              )}

              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between text-white text-xs gap-2">
                <span className="font-semibold tabular-nums truncate">
                  {mem.activityDate}
                  {mem.location ? ` · ${mem.location}` : ''}
                </span>
                {mem.photos.length > 0 && (
                  <span className="inline-flex items-center gap-1 font-bold tabular-nums shrink-0">
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>{mem.photos.length}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 truncate">
                <span style={{ color: mem.groupName ? accent : undefined }} className="font-bold">
                  {mem.groupName || 'Personal memory'}
                </span>
                {mem.category ? ` · ${mem.category}` : ''}
                {extraCount > 0 ? ` · ${mem.photos.length} frames` : ''}
              </p>
              {mem.isStoryActive && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF4D29] shrink-0">
                  <Sparkles className="h-3 w-3" />
                  <span>{mem.storyVisibility === 'campus' ? 'Public Story' : 'Friends Story'}</span>
                </span>
              )}
            </div>

            <h3 className="font-display text-lg sm:text-xl font-black text-slate-900 leading-snug line-clamp-1">
              {mem.title}
            </h3>

            {mem.caption && (
              <p className="text-sm text-slate-600 italic leading-relaxed line-clamp-2">
                &ldquo;{mem.caption}&rdquo;
              </p>
            )}
          </div>
        </button>

        <div className="px-5 sm:px-6 pb-5 pt-3 border-t border-slate-100 mt-auto flex items-center justify-between gap-2">
          <div className="flex items-center -space-x-1.5 min-w-0">
            {mem.participants.slice(0, 4).map((p) => (
              <Avatar key={p.userId} name={p.name} src={p.avatarUrl} size="xs" />
            ))}
            {mem.participants.length > 4 && (
              <span className="pl-2.5 text-[11px] font-medium text-slate-500 tabular-nums">
                +{mem.participants.length - 4}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs font-bold">
            {onRemixMemory && (
              <button
                type="button"
                onClick={() => onRemixMemory(mem)}
                className="min-h-[44px] px-2.5 rounded-xl text-slate-700 hover:text-[#FF4D29] hover:bg-[#FF4D29]/5 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Remix</span>
              </button>
            )}
            {mem.groupId && (
              <button
                type="button"
                onClick={() => onOpenGroup(mem.groupId!)}
                className="min-h-[44px] px-2.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 whitespace-nowrap inline-flex items-center transition-colors"
              >
                Group
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedMemoryId(mem.id)}
              className="min-h-[44px] px-2.5 rounded-xl text-[#FF4D29] hover:text-[#E63E1C] hover:bg-[#FF4D29]/5 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
            >
              <span>Open</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </article>
    );
  };

  const renderScrapbookCard = (mem: MemoryItem, idx = 0) => {
    return (
      <RevealOnScroll key={mem.id} index={idx} immediate={idx < 3} className="h-full">
        {renderScrapbookCardContent(mem)}
      </RevealOnScroll>
    );
  };

  const renderMemoryFlowchartTimeline = (memoriesList: MemoryItem[]) => {
    const stepH = 280;
    const svgHeight = Math.max(240, memoriesList.length * stepH);
    const points = memoriesList.map((_, idx) => ({
      x: idx % 2 === 0 ? 250 : 550,
      y: idx * stepH + 120,
    }));

    let curvePath = '';
    if (points.length > 0) {
      curvePath = `M 400 24 C 310 56, ${points[0].x} 76, ${points[0].x} ${points[0].y}`;
      for (let i = 0; i < points.length - 1; i++) {
        const cur = points[i];
        const next = points[i + 1];
        const midY = (cur.y + next.y) / 2;
        curvePath += ` C ${cur.x} ${midY + 28}, ${next.x} ${midY - 28}, ${next.x} ${next.y}`;
      }
      const last = points[points.length - 1];
      curvePath += ` C ${last.x} ${last.y + 70}, 400 ${last.y + 85}, 400 ${last.y + 125}`;
    }

    return (
      <div
        data-testid="memory-treasure-trail"
        className="relative rounded-3xl border border-slate-200/80 bg-[#FAF9F6] px-4 sm:px-8 py-8 sm:py-10 my-4 overflow-hidden"
      >
        <div className="pointer-events-none opacity-45" aria-hidden="true">
          <CampusTopoPattern />
        </div>

        {/* Trail Header */}
        <div className="relative z-10 flex items-center justify-between gap-3 pb-6 mb-4 border-b border-slate-200/70">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-full bg-[#0B132B] text-white flex items-center justify-center shrink-0">
              <Compass className="h-4 w-4 text-[#FF4D29]" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">Treasure Map Trail</p>
              <p className="text-xs text-slate-500 tabular-nums">
                {memoriesList.length} milestone{memoriesList.length === 1 ? '' : 's'} mapped chronologically
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500 hidden sm:inline tabular-nums">
            Tap any stop to open full gallery
          </span>
        </div>

        {/* Desktop Winding S-Curve Treasure Trail */}
        <div className="hidden md:block relative z-10">
          <svg
            aria-hidden="true"
            viewBox={`0 0 800 ${svgHeight}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            <defs>
              <linearGradient id="treasureTrailGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FF4D29" stopOpacity="0.85" />
                <stop offset="55%" stopColor="#D97706" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#0B132B" stopOpacity="0.7" />
              </linearGradient>
            </defs>
            <path
              d={curvePath}
              fill="none"
              stroke="rgba(11,19,43,0.08)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d={curvePath}
              fill="none"
              stroke="url(#treasureTrailGrad)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray="12 10"
            />
          </svg>

          <div className="relative space-y-10 pt-8 pb-12">
            {memoriesList.map((mem, idx) => {
              const isLeft = idx % 2 === 0;
              return (
                <div
                  key={mem.id}
                  className={`relative grid grid-cols-12 items-center gap-6 ${
                    isLeft ? '' : ''
                  }`}
                >
                  {isLeft ? (
                    <>
                      <div className="col-span-5">
                        <RevealOnScroll index={idx} immediate className="w-full">
                          {renderScrapbookCardContent(mem)}
                        </RevealOnScroll>
                      </div>
                      <div className="col-span-2 flex flex-col items-center justify-center relative">
                        <div className="h-11 w-11 rounded-full bg-[#0B132B] text-white border-2 border-[#FF4D29] flex items-center justify-center font-bold text-xs tabular-nums shadow-md ring-4 ring-[#FAF9F6]">
                          {String(idx + 1).padStart(2, '0')}
                        </div>
                        <span className="mt-2 text-[11px] font-medium text-slate-500 tabular-nums bg-[#FAF9F6] px-2 rounded">
                          {mem.activityDate}
                        </span>
                      </div>
                      <div className="col-span-5 pl-4">
                        <div className="max-w-xs space-y-1 text-left">
                          <p className="text-xs font-semibold text-[#FF4D29]">
                            Stop {idx + 1} · {mem.location || 'Outing stop'}
                          </p>
                          <p className="text-sm font-medium text-slate-700 leading-relaxed">
                            {mem.caption || `${mem.photos.length} ${mem.photos.length === 1 ? 'photo' : 'photos'} captured with ${mem.participants.length || 1} crew.`}
                          </p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="col-span-5 pr-4 flex justify-end">
                        <div className="max-w-xs space-y-1 text-right">
                          <p className="text-xs font-semibold text-[#FF4D29]">
                            Stop {idx + 1} · {mem.location || 'Outing stop'}
                          </p>
                          <p className="text-sm font-medium text-slate-700 leading-relaxed">
                            {mem.caption || `${mem.photos.length} ${mem.photos.length === 1 ? 'photo' : 'photos'} captured with ${mem.participants.length || 1} crew.`}
                          </p>
                        </div>
                      </div>
                      <div className="col-span-2 flex flex-col items-center justify-center relative">
                        <div className="h-11 w-11 rounded-full bg-white text-slate-900 border-2 border-[#0B132B] flex items-center justify-center font-bold text-xs tabular-nums shadow-md ring-4 ring-[#FAF9F6]">
                          {String(idx + 1).padStart(2, '0')}
                        </div>
                        <span className="mt-2 text-[11px] font-medium text-slate-500 tabular-nums bg-[#FAF9F6] px-2 rounded">
                          {mem.activityDate}
                        </span>
                      </div>
                      <div className="col-span-5">
                        <RevealOnScroll index={idx} immediate className="w-full">
                          {renderScrapbookCardContent(mem)}
                        </RevealOnScroll>
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            {/* Treasure Destination X Marker */}
            <div className="flex flex-col items-center justify-center pt-2">
              <div className="h-11 w-11 rounded-full bg-[#FF4D29] text-white flex items-center justify-center shadow-md ring-4 ring-[#FAF9F6] font-display font-black text-base">
                ✕
              </div>
              <p className="text-xs font-semibold text-slate-500 mt-2">
                More chapters ahead — snap your next outing
              </p>
            </div>
          </div>
        </div>

        {/* Mobile Curvy Gutter Trail */}
        <div className="md:hidden relative z-10 pl-10 space-y-6">
          <svg
            aria-hidden="true"
            viewBox={`0 0 40 ${Math.max(200, memoriesList.length * 220)}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute left-1 top-3 bottom-3 w-8 h-[calc(100%-24px)]"
          >
            <path
              d={Array.from({ length: Math.max(1, memoriesList.length) }, (_, i) => {
                const y0 = i * 220;
                const y1 = y0 + 220;
                const cx1 = i % 2 === 0 ? 36 : 4;
                const cx2 = i % 2 === 0 ? 4 : 36;
                return i === 0
                  ? `M 20 0 C ${cx1} ${y0 + 75}, ${cx2} ${y0 + 145}, 20 ${y1}`
                  : `C ${cx1} ${y0 + 75}, ${cx2} ${y0 + 145}, 20 ${y1}`;
              }).join(' ')}
              fill="none"
              stroke="#FF4D29"
              strokeOpacity="0.65"
              strokeWidth="3"
              strokeDasharray="7 6"
              strokeLinecap="round"
            />
          </svg>

          {memoriesList.map((mem, idx) => (
            <div key={mem.id} className="relative">
              <div className="absolute -left-9 top-5 h-8 w-8 rounded-full bg-[#0B132B] text-white border-2 border-[#FF4D29] flex items-center justify-center font-bold text-[11px] tabular-nums shadow-sm ring-4 ring-[#FAF9F6]">
                {idx + 1}
              </div>
              <RevealOnScroll index={idx} immediate className="w-full">
                {renderScrapbookCardContent(mem)}
              </RevealOnScroll>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Clean Midnight Navy Memory Scrapbook Hero */}
      <section className="relative rounded-3xl overflow-hidden bg-[#0B132B] text-white border border-slate-800/40">
        <div className="relative min-h-[190px] sm:min-h-[210px] flex flex-col justify-end">
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            <ParallaxMedia
              src={memoriesHeroImg}
              alt="Printed polaroids and memory scrapbook spread"
              fallbackTitle="Your Memories Scrapbook"
              className="w-full h-full opacity-40"
              speed={0.2}
              maxShiftPx={24}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B132B] via-[#0B132B]/75 to-[#0B132B]/35" />
          </div>

          <div className="relative z-10 p-6 sm:p-9 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
            <div className="min-w-0 space-y-1.5">
              <p className="text-xs font-semibold text-[#FF7A59]">
                Time Capsule &amp; Stories
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Memory Lane
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                <Lock className="h-3.5 w-3.5 text-[#FF4D29] shrink-0" />
                <span className="tabular-nums">
                  {allScrapbookMemories.length} {allScrapbookMemories.length === 1 ? 'chapter' : 'chapters'} ·{' '}
                  {totalPhotosCount} {totalPhotosCount === 1 ? 'photo' : 'photos'}
                  {uniqueLocationsCount > 0 ? ` · ${uniqueLocationsCount} spots` : ''} · Private to your crew
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setMemError(null);
                setShowCreateMemory(true);
              }}
              className="min-h-[46px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Camera className="h-4 w-4" />
              <span>Snap new memory</span>
            </button>
          </div>
        </div>
      </section>

      {/* Memory Lane Featured Spotlight Chapter */}
      {!loading && spotlightMemory && (
        <section
          aria-label="Featured Memory Chapter"
          data-testid="memory-lane-spotlight"
          className="rounded-[2.5rem] bg-white border border-slate-200/90 overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12"
        >
          <div className="lg:col-span-5 relative min-h-[220px] sm:min-h-[260px] bg-[#0B132B] overflow-hidden">
            {spotlightMemory.photos[0] ? (
              <ParallaxMedia
                src={spotlightMemory.photos[0].imageUrl}
                alt={spotlightMemory.title}
                fallbackTitle={spotlightMemory.title}
                className="w-full h-full"
                speed={0.14}
                maxShiftPx={18}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                <Camera className="h-10 w-10" />
              </div>
            )}
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#0B132B]/80 via-transparent to-transparent"
              aria-hidden="true"
            />
            <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs text-white font-semibold tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#FF4D29]" />
                <span>{spotlightMemory.location || 'With the crew'}</span>
              </span>
              <span>{spotlightMemory.activityDate}</span>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <p className="text-xs font-black uppercase tracking-wider text-[#FF4D29]">
                Throwback Spotlight · {spotlightMemory.groupName || 'Personal Vault'}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                {spotlightMemory.title}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed italic">
                {spotlightMemory.caption
                  ? `"${spotlightMemory.caption}"`
                  : 'Revisit the photos, inside jokes, and route from this hangout — or remix it for this week.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-3">
                <div className="flex items-center -space-x-2">
                  {spotlightMemory.participants.slice(0, 5).map((p) => (
                    <Avatar key={p.userId} name={p.name} src={p.avatarUrl} size="sm" />
                  ))}
                </div>
                <span className="text-xs font-semibold text-slate-600">
                  {spotlightMemory.participants.length > 0
                    ? `${spotlightMemory.participants.length} crew members`
                    : `${spotlightMemory.photos.length} frames saved`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {onRemixMemory && (
                  <button
                    type="button"
                    onClick={() => onRemixMemory(spotlightMemory)}
                    className="min-h-[44px] px-4 rounded-2xl border border-slate-200 bg-[#F8F9FA] hover:border-slate-900 text-xs sm:text-sm font-bold text-slate-900 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="h-4 w-4 text-[#FF4D29]" />
                    <span>Remix This Plan</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedMemoryId(spotlightMemory.id)}
                  className="min-h-[44px] px-5 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Open Chapter</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Unboxed Clean Filter Switcher */}
      <div
        role="tablist"
        aria-label="Filter memories"
        className="flex items-center gap-2.5 overflow-x-auto no-scrollbar"
      >
        {[
          { id: 'all', label: 'All memories' },
          { id: 'recent', label: 'Recent' },
          { id: 'by_group', label: 'By group' },
          { id: 'by_month', label: 'By month' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={filterTab === t.id}
            onClick={() => setFilterTab(t.id as MemoryFilterTab)}
            className={`min-h-[44px] px-5 rounded-2xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
              filterTab === t.id
                ? 'bg-[#0B132B] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Instagram-Style 24h Stories Strip */}
      <section
        aria-label="Friends and Public Stories"
        data-testid="memories-story-strip"
        className="bg-white border border-slate-200/90 rounded-[2.5rem] p-6 sm:p-7 space-y-4 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#FF4D29]" />
            <h2 className="font-display text-sm font-bold text-slate-900">
              Friends &amp; Community Stories (24h)
            </h2>
          </div>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {storyMemories.length} {storyMemories.length === 1 ? 'story live' : 'stories live'}
          </span>
        </div>

        <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pb-1">
          {/* Your Story + Snap button */}
          <button
            type="button"
            onClick={() => {
              setMemStoryVis('friends');
              setMemError(null);
              setShowCreateMemory(true);
            }}
            className="flex flex-col items-center gap-1.5 w-16 shrink-0 group"
          >
            <span className="relative h-14 w-14 rounded-full border-2 border-dashed border-[#FF4D29] bg-[#FF4D29]/5 group-hover:bg-[#FF4D29]/10 flex items-center justify-center text-[#FF4D29] transition-colors">
              <Plus className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <span className="text-[11px] font-semibold text-slate-800 truncate w-full text-center">
              Add story
            </span>
          </button>

          {storyMemories.map((story, idx) => (
            <button
              key={story.id}
              type="button"
              onClick={() => onOpenStory?.(idx)}
              className="flex flex-col items-center gap-1.5 w-16 shrink-0 group"
            >
              <span
                className={`p-[2.5px] rounded-full transition-transform group-hover:scale-105 ${
                  story.hasViewedStory
                    ? 'bg-slate-300'
                    : 'bg-gradient-to-tr from-[#FF4D29] via-amber-500 to-pink-500'
                }`}
              >
                <span className="block h-13 w-13 rounded-full bg-white p-[2px] overflow-hidden">
                  {story.photos[0]?.imageUrl ? (
                    <SafeImage
                      src={story.photos[0].imageUrl}
                      alt={story.title}
                      className="h-full w-full rounded-full object-cover"
                      fallbackTitle={story.title}
                    />
                  ) : (
                    <Avatar
                      name={story.storyCreatorName || story.title}
                      src={story.storyCreatorAvatar}
                      size="md"
                    />
                  )}
                </span>
              </span>
              <span className="text-[11px] font-medium text-slate-700 truncate w-full text-center">
                {story.storyCreatorName?.split(' ')[0] || story.title}
              </span>
            </button>
          ))}

          {storyMemories.length === 0 && (
            <p className="text-xs text-slate-500 self-center">
              Snap a memory or open an existing memory to share it to your friends&apos; 24h Story feed.
            </p>
          )}
        </div>
      </section>

      {loading ? (
        <CardGridSkeleton count={3} columns={3} />
      ) : allScrapbookMemories.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center">
          <p className="font-display text-lg font-bold text-slate-900">
            No completed memories yet
          </p>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            When your plans finish and get marked completed, they appear here as shared scrapbook stories.
          </p>
        </div>
      ) : filterTab === 'all' ? (
        renderMemoryFlowchartTimeline(allScrapbookMemories)
      ) : filterTab === 'recent' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {recentlyAddedMemories.map((m, idx) => renderScrapbookCard(m, idx))}
        </div>
      ) : filterTab === 'by_group' ? (
        <div className="space-y-9">
          {groupMemories.map((bundle) => (
            <section key={bundle.groupId} className="space-y-4">
              <div className="flex items-end justify-between gap-4 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    {bundle.groupName}
                  </h2>
                  {bundle.description && (
                    <p className="text-xs text-slate-500 mt-0.5">{bundle.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenGroup(bundle.groupId)}
                  className="min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-semibold text-[#FF4D29] hover:text-[#E63E1C] hover:bg-[#FF4D29]/5 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>Open group space</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
              {bundle.memories.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-xs text-slate-500">
                  No completed memories in {bundle.groupName} yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {bundle.memories.map((m, idx) => renderScrapbookCard(m, idx))}
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="space-y-9">
          {monthBuckets.map((bucket) => (
            <section key={bucket.monthKey} className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-2.5">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {bucket.label}
                </h2>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {bucket.memories.length} {bucket.memories.length === 1 ? 'memory' : 'memories'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {bucket.memories.map((m, idx) => renderScrapbookCard(m, idx))}
              </div>
            </section>
          ))}
        </div>
      )}

      {selectedMemory && (
        <MemoryDetailModal
          memory={selectedMemory}
          isEndedFlow={endedMemoryBannerId === selectedMemory.id}
          onClose={() => {
            setSelectedMemoryId(null);
            onClearInitialMemory?.();
          }}
          onRefresh={onRefresh}
          onOpenActivity={onOpenActivity}
          onOpenGroup={onOpenGroup}
        />
      )}

      {showCreateMemory &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Create memory with camera"
          >
            <div className="bg-white w-full sm:max-w-3xl max-h-[90dvh] rounded-[2.5rem] overflow-hidden flex flex-col shadow-2xl border border-slate-200/80 animate-spring-pop">
              <div className="px-6 sm:px-8 py-6 bg-[#0B132B] text-white flex items-center justify-between gap-3 shrink-0">
                <div>
                  <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider">
                    Photo Scrapbook (Up to 6 slots)
                  </p>
                  <h2 className="font-display text-2xl font-black text-white mt-0.5">
                    Capture a Memory
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close new memory modal"
                  onClick={() => setShowCreateMemory(false)}
                  className="min-h-[46px] min-w-[46px] rounded-2xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

            <form onSubmit={handleCreateCameraMemory} className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
              {memError && (
                <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                  {memError}
                </div>
              )}

              <SixPhotoCameraGrid
                photos={draftPhotos}
                onChange={setDraftPhotos}
                maxPhotos={6}
                mandatory
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label htmlFor="mem-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Memory title
                  </label>
                  <input
                    id="mem-title"
                    required
                    type="text"
                    value={memTitle}
                    onChange={(e) => setMemTitle(e.target.value)}
                    placeholder="e.g. Midnight Coffee & Board Games"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="mem-loc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Hangout / outing spot
                  </label>
                  <input
                    id="mem-loc"
                    type="text"
                    value={memLocation}
                    onChange={(e) => setMemLocation(e.target.value)}
                    placeholder="e.g. City Park / Local Roastery"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="mem-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Date
                  </label>
                  <input
                    id="mem-date"
                    type="date"
                    value={memDate}
                    onChange={(e) => setMemDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="mem-group" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Share with group (optional)
                  </label>
                  <select
                    id="mem-group"
                    value={memGroupId}
                    onChange={(e) => setMemGroupId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm"
                  >
                    <option value="">Personal memory</option>
                    {groups.map((g) => (
                      <option key={g.id} value={String(g.id)}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="mem-story" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Story or inside joke
                </label>
                <textarea
                  id="mem-story"
                  rows={2}
                  value={memCaption}
                  onChange={(e) => setMemCaption(e.target.value)}
                  placeholder="What happened after the +4 card dropped..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">Share as 24h Story</p>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: 'private', label: 'Private scrapbook' },
                      { id: 'friends', label: 'Friends Story' },
                      { id: 'campus', label: 'Public Story' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={memStoryVis === opt.id}
                      onClick={() => setMemStoryVis(opt.id)}
                      className={`min-h-[44px] px-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
                        memStoryVis === opt.id
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-[#F8F9FA] border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingMem || draftPhotos.length === 0}
                className="w-full min-h-[46px] rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
              >
                {savingMem ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                <span>
                  {draftPhotos.length === 0
                    ? 'Take at least 1 photo above to save'
                    : `Save memory (${draftPhotos.length}/6 photos)`}
                </span>
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
