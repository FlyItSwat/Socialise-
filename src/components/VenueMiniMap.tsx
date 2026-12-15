import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { Crosshair, ExternalLink, Maximize2, X } from 'lucide-react';
import { formatDistanceLabel } from '../utils/scheduleExperience.ts';

interface VenueMiniMapProps {
  venueName: string;
  address?: string;
  lat?: number | null;
  lng?: number | null;
  originLat?: number | null;
  originLng?: number | null;
  distanceKm?: number | null;
  verifiedLabel?: string;
  googleMapsUri?: string;
  heightClass?: string;
  compactSquare?: boolean;
}

export function VenueMiniMap({
  venueName,
  address,
  lat,
  lng,
  originLat,
  originLng,
  distanceKm,
  googleMapsUri,
  heightClass = 'h-48',
  compactSquare = false,
}: VenueMiniMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fullContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const fullMapRef = useRef<L.Map | null>(null);
  const [fullScreenOpen, setFullScreenOpen] = useState(false);

  const hasValidCoords =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng);

  const displayLat = hasValidCoords ? lat! : typeof originLat === 'number' ? originLat : 28.6315;
  const displayLng = hasValidCoords ? lng! : typeof originLng === 'number' ? originLng : 77.2167;

  const initLeafletMap = (el: HTMLDivElement, interactiveZoom: boolean) => {
    const map = L.map(el, {
      center: [displayLat, displayLng],
      zoom: 15,
      zoomControl: interactiveZoom,
      attributionControl: false,
      scrollWheelZoom: interactiveZoom,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const safeLabel = venueName.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeAddr = (address || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const venueIcon = L.divIcon({
      className: 'socialise-venue-pin',
      html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <div style="background:#0B132B;color:#fff;font-family:'Plus Jakarta Sans',sans-serif;font-size:11px;font-weight:700;padding:4px 9px;border-radius:8px;white-space:nowrap;box-shadow:0 4px 12px rgba(11,19,43,0.28);border:1.5px solid #FF4D29;max-width:170px;overflow:hidden;text-overflow:ellipsis;">${safeLabel}</div>
        <div style="width:14px;height:14px;border-radius:9999px;background:#FF4D29;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);margin-top:3px;"></div>
      </div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    const venueMarker = L.marker([displayLat, displayLng], { icon: venueIcon }).addTo(map);
    if (safeLabel) {
      venueMarker.bindPopup(
        `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;"><strong>${safeLabel}</strong>${safeAddr ? `<br/><span style="color:#475569">${safeAddr}</span>` : ''}</div>`
      );
    }

    const hasOrigin =
      typeof originLat === 'number' &&
      typeof originLng === 'number' &&
      Number.isFinite(originLat) &&
      Number.isFinite(originLng) &&
      (Math.abs(originLat - displayLat) > 0.0005 || Math.abs(originLng - displayLng) > 0.0005);

    if (hasOrigin) {
      const originIcon = L.divIcon({
        className: 'socialise-origin-pin',
        html: `<div style="width:12px;height:12px;border-radius:9999px;background:#0B132B;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);transform:translate(-50%,-50%);"></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      L.marker([originLat!, originLng!], { icon: originIcon })
        .addTo(map)
        .bindTooltip('Your area', { direction: 'top', offset: [0, -6] });

      const line = L.polyline(
        [
          [originLat!, originLng!],
          [displayLat, displayLng],
        ],
        {
          color: '#FF4D29',
          weight: 2,
          opacity: 0.65,
          dashArray: '5, 6',
        }
      ).addTo(map);

      map.fitBounds(line.getBounds(), {
        paddingTopLeft: [34, 52],
        paddingBottomRight: [34, 44],
        maxZoom: 15,
      });
    } else {
      map.setView([displayLat, displayLng], 15);
    }

    return map;
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = initLeafletMap(el, false);
    mapRef.current = map;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
  }, [displayLat, displayLng, originLat, originLng, venueName, address]);

  useEffect(() => {
    if (!fullScreenOpen) return;
    const el = fullContainerRef.current;
    if (!el) return;

    if (fullMapRef.current) {
      fullMapRef.current.remove();
      fullMapRef.current = null;
    }

    const fullMap = initLeafletMap(el, true);
    fullMapRef.current = fullMap;

    const timer = window.setTimeout(() => {
      fullMap.invalidateSize();
    }, 140);

    return () => {
      window.clearTimeout(timer);
      fullMap.remove();
      fullMapRef.current = null;
    };
  }, [fullScreenOpen, displayLat, displayLng, originLat, originLng, venueName, address]);

  const cleanQuery = [venueName, address]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(', ');
  const isRawCoordUri = googleMapsUri && /query=[-+]?\d+\.\d+%2C[-+]?\d+|query=[-+]?\d+\.\d+,[-+]?\d+/i.test(googleMapsUri);
  const directionsUrl =
    googleMapsUri && !isRawCoordUri
      ? googleMapsUri
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanQuery || venueName)}`;

  const distLabel = formatDistanceLabel(distanceKm);

  return (
    <>
      <div
        className={`relative rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-100 ${
          compactSquare ? 'aspect-square w-full' : ''
        }`}
      >
        <div
          ref={containerRef}
          className={`w-full ${compactSquare ? 'h-full' : heightClass} z-0`}
          aria-label={`Live map showing ${venueName}`}
        />

        {distLabel && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-[400]">
            <div className="pointer-events-auto bg-[#0B132B]/90 backdrop-blur-sm text-white rounded-lg px-2.5 py-1 text-[11px] font-bold tabular-nums shadow-sm">
              {distLabel}
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-[400] flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => mapRef.current?.setView([displayLat, displayLng], 15, { animate: true })}
              title="Recenter map on venue"
              aria-label={`Recenter map on ${venueName}`}
              className="pointer-events-auto h-8 w-8 rounded-lg bg-white/95 hover:bg-white border border-slate-200 text-slate-700 inline-flex items-center justify-center shadow-sm transition-colors"
            >
              <Crosshair className="h-3.5 w-3.5 text-[#FF4D29]" />
            </button>
            <button
              type="button"
              onClick={() => setFullScreenOpen(true)}
              title="Open full screen map"
              aria-label={`Open full screen map for ${venueName}`}
              className="pointer-events-auto h-8 w-8 rounded-lg bg-white/95 hover:bg-white border border-slate-200 text-slate-700 inline-flex items-center justify-center shadow-sm transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5 text-slate-700" />
            </button>
          </div>

          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto h-8 px-2.5 rounded-lg bg-[#0B132B] hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <span>Maps</span>
            <ExternalLink className="h-3 w-3 text-[#FF4D29]" />
          </a>
        </div>
      </div>

      {fullScreenOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Full screen map for ${venueName}`}
            className="fixed inset-0 z-[150] bg-slate-950/80 backdrop-blur-sm flex flex-col p-3 sm:p-6 animate-fade-in"
            onClick={() => setFullScreenOpen(false)}
          >
            <div
              className="relative flex-1 w-full max-w-5xl mx-auto rounded-3xl overflow-hidden bg-white border border-slate-200 shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#0B132B] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-bold truncate">
                    {venueName}
                  </h3>
                  {address && (
                    <p className="text-xs text-slate-300 truncate">{address}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3.5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Google Maps</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    aria-label="Close full screen map"
                    onClick={() => setFullScreenOpen(false)}
                    className="h-9 w-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div ref={fullContainerRef} className="flex-1 w-full z-0" />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
