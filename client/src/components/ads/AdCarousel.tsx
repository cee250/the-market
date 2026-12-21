import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PublicAdvertisement } from '../../services/advertisements';
import { cx } from '../../lib/utils';

const SLIDE_MS = 6000;

/** Advertisers may paste a bare domain (e.g. example.com); make it absolute. */
function resolveLink(url: string) {
  if (/^(https?:)?\/\//i.test(url) || url.startsWith('#')) return url;
  if (url.startsWith('/')) return url;
  return `https://${url}`;
}

/**
 * Advertiser slideshow shown above the vendor products on the homepage.
 * Slides advance every 6 seconds (pausing on hover/focus or manual
 * navigation), wrap around, and link out when the advertiser gave a URL.
 * Renders nothing when there are no live advertisements, so the product
 * grid below is never displaced by empty space.
 */
export function AdCarousel({ ads }: { ads: PublicAdvertisement[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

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

  return (
    <section
      className="mx-auto max-w-7xl px-4 pt-8 sm:px-6"
      aria-label="Advertisements"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="relative h-48 overflow-hidden rounded-2xl bg-slate-100 sm:h-64 lg:h-80">
        {ads.map((ad, adIndex) => {
          const active = adIndex === index;
          const slide = (
            <img
              src={ad.imageUrl}
              alt={ad.title}
              className="h-full w-full object-cover"
              loading={adIndex === 0 ? 'eager' : 'lazy'}
            />
          );
          const classes = cx(
            'absolute inset-0 transition-opacity duration-700',
            active ? 'opacity-100' : 'pointer-events-none opacity-0',
          );
          return ad.linkUrl ? (
            <a key={ad.id} href={resolveLink(ad.linkUrl)} target="_blank" rel="noreferrer" className={classes} aria-hidden={!active} tabIndex={active ? 0 : -1}>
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
