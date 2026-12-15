import React, { useEffect, useRef, useState } from 'react';
import {
  computeParallaxOffset,
  computeScrollProgress,
  staggerDelayMs,
} from '../utils/motion.ts';
import { SafeImage } from './BrandMark.tsx';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Ultra-crisp top reading/scroll indicator bound strictly to compositor scaleX.
 */
export function ScrollProgressBar() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      if (!barRef.current) return;
      const ratio = computeScrollProgress(
        window.scrollY,
        document.documentElement.scrollHeight,
        window.innerHeight
      );
      barRef.current.style.transform = `scaleX(${Math.max(0.02, ratio)})`;
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed top-[56px] md:top-[68px] left-0 right-0 h-[2.5px] z-30 pointer-events-none bg-transparent overflow-hidden"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-[#FF4D29] via-amber-500 to-teal-500 will-change-transform"
        style={{ transform: 'scaleX(0.02)' }}
      />
    </div>
  );
}

/**
 * Full-page ambient architectural shapes drifting subtly on scroll using
 * GPU-composited translate3d transforms. Zero pointer capture or layout cost.
 */
export function ParallaxBackdrop() {
  const layerOneRef = useRef<HTMLDivElement | null>(null);
  const layerTwoRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const y = window.scrollY;
      if (layerOneRef.current) {
        const dy1 = Math.max(-90, Math.min(90, -y * 0.08));
        layerOneRef.current.style.transform = `translate3d(0, ${dy1.toFixed(1)}px, 0)`;
      }
      if (layerTwoRef.current) {
        const dy2 = Math.max(-110, Math.min(110, y * 0.06));
        layerTwoRef.current.style.transform = `translate3d(0, ${dy2.toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden -z-0"
    >
      <div
        ref={layerOneRef}
        className="absolute -top-28 -right-24 w-[420px] h-[420px] rounded-full bg-gradient-to-br from-[#FF4D29]/[0.07] via-amber-400/[0.04] to-transparent blur-3xl will-change-transform"
      />
      <div
        ref={layerTwoRef}
        className="absolute top-[42%] -left-28 w-[380px] h-[380px] rounded-full bg-gradient-to-tr from-teal-500/[0.07] via-sky-400/[0.04] to-transparent blur-3xl will-change-transform"
      />
    </div>
  );
}

/**
 * Scroll-linked parallax media container. Wraps cover photos so scrolling past cards
 * creates smooth vertical depth inside overflow-hidden frames without layout reflow.
 */
interface ParallaxMediaProps {
  src?: string | null;
  alt: string;
  fallbackTitle: string;
  className?: string;
  imgClassName?: string;
  speed?: number;
  maxShiftPx?: number;
  children?: React.ReactNode;
}

export function ParallaxMedia({
  src,
  alt,
  fallbackTitle,
  className = '',
  imgClassName = '',
  speed = 0.16,
  maxShiftPx = 22,
  children,
}: ParallaxMediaProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const box = containerRef.current;
      const inner = innerRef.current;
      if (!box || !inner) return;
      const rect = box.getBoundingClientRect();
      // Only compute for nearby/visible items
      if (rect.bottom < -120 || rect.top > window.innerHeight + 120) return;
      const sample = computeParallaxOffset(
        rect.top,
        rect.height,
        window.innerHeight,
        speed,
        maxShiftPx
      );
      inner.style.transform = `translate3d(0, ${sample.translateY}px, 0) scale(${sample.scale})`;
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [speed, maxShiftPx]);

  return (
    <div ref={containerRef} className={`relative overflow-hidden ${className}`}>
      <div
        ref={innerRef}
        className="w-full h-full will-change-transform transition-transform duration-75 ease-out"
        style={{ transform: 'translate3d(0, 0px, 0) scale(1.1)' }}
      >
        <SafeImage
          src={src}
          alt={alt}
          fallbackTitle={fallbackTitle}
          className={`w-full h-full object-cover ${imgClassName}`}
        />
      </div>
      {children}
    </div>
  );
}

/**
 * Scroll-triggered stagger reveal wrapper. Items above or at the fold render immediately;
 * lower cards smoothly glide into place via opacity + translate3d when approaching viewport.
 */
interface RevealOnScrollProps {
  children: React.ReactNode;
  index?: number;
  immediate?: boolean;
  className?: string;
}

export function RevealOnScroll({
  children,
  index = 0,
  immediate = false,
  className = '',
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => immediate || index < 2 || prefersReducedMotion());

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.04, rootMargin: '60px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  const delay = staggerDelayMs(index, 32, 160);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 14px, 0)',
        transition: `opacity 0.36s cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms, transform 0.4s cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}
