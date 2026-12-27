import { useEffect, useRef, useState } from 'react';
import { OrnamentalDivider } from './VttOrnaments.jsx';

/**
 * Cinematic scene-change fade veil + RPG title plaque.
 * Skips the initial mount so opening the VTT does not flash unnecessarily.
 */
export default function VttSceneTransition({
  sceneKey,
  title = '',
  subtitle = '',
  active = true,
}) {
  const prevKeyRef = useRef(null);
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    if (!sceneKey) return undefined;
    if (prevKeyRef.current === null) {
      prevKeyRef.current = sceneKey;
      return undefined;
    }
    if (prevKeyRef.current !== sceneKey) {
      prevKeyRef.current = sceneKey;
      if (!active) return undefined;
      setBanner({
        id: Date.now(),
        title: title || 'Nueva Escena',
        subtitle: subtitle || '',
      });
      const timer = window.setTimeout(() => setBanner(null), 2350);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [sceneKey, title, subtitle, active]);

  if (!banner || !active) return null;

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-[49] pointer-events-none flex items-center justify-center overflow-hidden"
    >
      <div
        key={`veil-${banner.id}`}
        className="absolute inset-0 bg-[#080503] vtt-scene-veil"
      />
      <div
        key={`title-${banner.id}`}
        className="vtt-scene-banner relative px-8 py-4 text-center max-w-[85%]"
      >
        <OrnamentalDivider className="mb-2" />

        <div
          className="font-cinzel font-black text-2xl sm:text-3xl tracking-[0.14em] uppercase text-[#fde68a]"
          style={{
            textShadow: '0 2px 10px rgba(0,0,0,0.95), 0 0 24px rgba(212,168,75,0.45)',
          }}
        >
          {banner.title}
        </div>

        {banner.subtitle && (
          <div
            className="font-cinzel font-bold text-xs sm:text-sm tracking-[0.22em] uppercase text-[#d8c39e] mt-1"
            style={{ textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}
          >
            {banner.subtitle}
          </div>
        )}

        <OrnamentalDivider className="mt-2" />
      </div>
    </div>
  );
}
