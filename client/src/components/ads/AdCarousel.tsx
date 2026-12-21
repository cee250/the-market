import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import type { PublicAdvertisement } from '../../services/advertisements';
import { cx } from '../../lib/utils';

const SLIDE_MS = 6000;
const FALLBACK_RATIO = 21 / 9;
// Keep very tall/wide posters usable on phones and desktops alike.
const MIN_RATIO = 0.8;
const MAX_RATIO = 3.2;

/** Bare domains ("partner-shop.com") get an https:// prefix; site-relative paths stay internal. */
function resolveLink(linkUrl: string | null): { href: string; external: boolean } | null {
  const value = linkUrl?.trim() ?? '';
  if (!value) return null;
  if (value.startsWith('/') || value.startsWith('#')) return { href: value, external: false };
  return { href: /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`, external: true };
}

/**
 * Advertiser slideshow shown above the vendor products on the homepage.
 * Each slide adopts the picture's own aspect ratio (clamped to sane
 * banner bounds), so posters display exactly as posted without cropping
 * or distortion. Slides advance every 6 seconds (pausing on hover/focus
 * or manual navigation) and wrap around. When the advertiser provided a
 * website link, the whole picture is clickable and opens it; without a
 * link the picture is simply displayed. Renders nothing when there are
 * no live advertisements, so the product grid below is never displaced.
 */
export function AdCarousel({ ads }: { ads: PublicAdvertisement[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ratios, setRatios] = useState<Record<string, number>>({});

  useEffect(() => {
    setIndex(0);
  }, [ads]);

  useEffect(() => {
    if (paused || ads.length <= 1) return undefined;
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % ads.length), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, ads.length]);

  if (ads.length === 0) return null;

  const goTo = (next: number) => setIndex(((next % ads.length) + ads.length) % ads.length);
  const ratio = ratios[ads[index]?.id ?? ''] ?? FALLBACK_RATIO;

  return (
    <section
      className="mx-auto max-w-7xl px-4 pt-8 sm:px-6"
      aria-label="Advertisements"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        className="relative w-full overflow-hidden rounded-2xl bg-slate-100 shadow-sm transition-[aspect-ratio] duration-500"
        style={{ aspectRatio: `${ratio}` }}
      >
        {ads.map((ad, adIndex) => {
          const active = adIndex === index;
          const link = resolveLink(ad.linkUrl);
          const classes = cx(
            'absolute inset-0 transition-opacity duration-700',
            active ? 'opacity-100' : 'pointer-events-none opacity-0',
          );
          const slide = (
            <>
              <img
                src={ad.imageUrl}
                alt={ad.title}
                className="absolute inset-0 h-full w-full object-cover"
                loading={adIndex === 0 ? 'eager' : 'lazy'}
                onLoad={(event) => {
                  const { naturalWidth, naturalHeight } = event.currentTarget;
                  if (!naturalWidth || !naturalHeight) return;
                  const nextRatio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, naturalWidth / naturalHeight));
                  setRatios((current) => (current[ad.id] === nextRatio ? current : { ...current, [ad.id]: nextRatio }));
                }}
              />
              {link && (
                <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
                  <ExternalLink size={13} />
                  Visit advertiser
                </span>
              )}
            </>
          );
          return link ? (
            <a
              key={ad.id}
              href={link.href}
              {...(link.external ? { target: '_blank', rel: 'noreferrer' } : {})}
              className={cx(classes, 'cursor-pointer')}
              aria-hidden={!active}
              tabIndex={active ? 0 : -1}
              title={`Visit ${ad.advertiserName}`}
              aria-label={`Advertisement: ${ad.title} — visit ${ad.advertiserName}`}
            >
              {slide}
            </a>
          ) : (
            <div key={ad.id} className={classes} aria-hidden={!active}>
              {slide}
            </div>
          );
        })}

        <span className="absolute left-3 top-3 rounded-md bg-black/50 px-2 py-0.5 text-[11px] font-semibold text-white">
          Advertisement
        </span>

        {ads.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => goTo(index - 1)}
              aria-label="Previous advertisement"
              className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white transition hover:bg-black/65"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              aria-label="Next advertisement"
              className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white transition hover:bg-black/65"
            >
              <ChevronRight size={20} />
            </button>
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
              {ads.map((ad, adIndex) => (
                <button
                  key={ad.id}
                  type="button"
                  onClick={() => goTo(adIndex)}
                  aria-label={`Show advertisement ${adIndex + 1}: ${ad.title}`}
                  aria-current={adIndex === index}
                  className={cx(
                    'h-2 rounded-full transition-all',
                    adIndex === index ? 'w-6 bg-white' : 'w-2 bg-white/55 hover:bg-white/80',
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
