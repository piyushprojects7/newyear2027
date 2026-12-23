import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { MidnightScene } from './components/MidnightScene';
import { ShareBuilder } from './components/ShareBuilder';
import { Footer } from './components/Footer';
import {
  DEFAULT_WISH,
  getGreetingFromUrl,
  getNewYearNumber,
  type GreetingData,
} from './utils/chain';

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const scrollProgressRef = useRef(0);
  const pulseRef = useRef(0);

  const [greeting, setGreeting] = useState<GreetingData>(() => getGreetingFromUrl());
  const year = getNewYearNumber();

  // Keep greeting synced with browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      setGreeting(getGreetingFromUrl());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Update tab title dynamically
  useEffect(() => {
    document.title = greeting.isPersonalized
      ? `Happy New Year ${year}, ${greeting.to}`
      : `Happy New Year ${year} — Pass the Spark`;
  }, [greeting, year]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Track total scroll progress for the 3D scene and top rail
      ScrollTrigger.create({
        trigger: rootRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.2,
        onUpdate: (self) => {
          scrollProgressRef.current = self.progress;
          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${self.progress})`;
          }
        },
      });

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // One crisp orchestrated hero entrance
        gsap.from('.hero-anim', {
          y: 26,
          opacity: 0,
          duration: 0.9,
          stagger: 0.1,
          ease: 'power3.out',
          clearProps: 'transform',
        });

        // Scroll-scrubbed word reveal inside the short wish card
        gsap.fromTo(
          '.wish-word',
          { opacity: 0.22 },
          {
            opacity: 1,
            stagger: 0.06,
            ease: 'none',
            scrollTrigger: {
              trigger: '.wish-card',
              start: 'top 86%',
              end: 'center 60%',
              scrub: 0.45,
            },
          }
        );

        // Snap-ready reveal for share section
        gsap.from('.share-card', {
          y: 20,
          opacity: 0,
          duration: 0.55,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.share-card',
            start: 'top 92%',
            once: true,
          },
        });
      });

      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [greeting.to, greeting.note], revertOnUpdate: true }
  );

  const wishText = greeting.note || DEFAULT_WISH;
  const wishWords = wishText.split(' ');

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePreviewGreeting = (url: string) => {
    const parsed = new URL(url);
    window.history.pushState({}, '', `${parsed.pathname}${parsed.search}`);
    setGreeting(getGreetingFromUrl(parsed.search));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const triggerSparkPulse = () => {
    pulseRef.current = 1.0;
  };

  return (
    <div ref={rootRef}>
      <MidnightScene scrollProgressRef={scrollProgressRef} pulseRef={pulseRef} />

      <div className="scroll-rail" aria-hidden="true">
        <div ref={progressBarRef} className="scroll-rail-fill" />
      </div>

      <header className="topbar">
        <a
          href="#top"
          className="topbar-brand"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <span className="topbar-dot" aria-hidden="true" />
          <span>{year}</span>
        </a>

        <button
          type="button"
          className="topbar-action"
          onClick={() => scrollToSection('share')}
        >
          <Sparkles size={14} aria-hidden="true" />
          <span>Pass it on</span>
        </button>
      </header>

      <main id="top" className="story-shell">
        <section className="story-section hero">
          <div className="hero-copy">
            <p className="hero-year hero-anim">NEW YEAR {year}</p>

            <h1 className="hero-title hero-anim">
              {greeting.isPersonalized ? (
                <>
                  Happy New Year,
                  <span className="hero-name">{greeting.to}</span>
                </>
              ) : (
                <>
                  Happy New Year
                  <span className="hero-name">Friend</span>
                </>
              )}
            </h1>

            <p className="hero-from hero-anim">
              {greeting.isPersonalized && greeting.from ? (
                <>
                  A personal spark passed from <strong>{greeting.from}</strong>
                </>
              ) : greeting.isPersonalized ? (
                <>A short personal wish, made just for you</>
              ) : (
                <>Make it personal and send it to a friend</>
              )}
            </p>

            <div className="hero-cta-row hero-anim">
              <button
                type="button"
                className="btn-primary"
                onClick={() => scrollToSection('share')}
              >
                <Sparkles size={17} aria-hidden="true" />
                <span>Send to a friend</span>
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => scrollToSection('wish')}
              >
                <span>Read your wish</span>
              </button>
            </div>
          </div>

          <a
            href="#wish"
            className="scroll-cue hero-anim"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('wish');
            }}
          >
            <span>Scroll to open</span>
            <ChevronDown size={18} className="scroll-cue-icon" aria-hidden="true" />
          </a>
        </section>

        <section id="wish" className="story-section wish-section" aria-label="Personal wish">
          <div className="wish-card">
            <p className="wish-quote">
              {wishWords.map((word, index) => (
                <span key={`${word}-${index}`} className="wish-word">
                  {word}
                </span>
              ))}
            </p>

            <p className="wish-subline">
              {greeting.isPersonalized
                ? `${greeting.to}, may ${year} bring you quiet confidence, loud celebrations, and the right people around you.`
                : `May ${year} bring louder laughs, lighter days, and the right people around you.`}
            </p>

            <p className="wish-signature">
              {greeting.from ? `With warmth, ${greeting.from}` : `Here’s to ${year}`}
            </p>
          </div>
        </section>

        <ShareBuilder
          key={`${greeting.to}-${greeting.from}`}
          greeting={greeting}
          onPreviewGreeting={handlePreviewGreeting}
          onSparkPulse={triggerSparkPulse}
        />
      </main>

      <Footer />
    </div>
  );
}

export default App;
