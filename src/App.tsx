import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ArrowDownRight, ArrowRight } from 'lucide-react';
import { FireworksSky } from './components/FireworksSky';
import { SparklesText } from './components/SparklesText';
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
  const [scrolled, setScrolled] = useState(false);
  const year = getNewYearNumber();

  useEffect(() => {
    const handlePopState = () => setGreeting(getGreetingFromUrl());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.title = greeting.isPersonalized
      ? `Happy New Year ${year}, ${greeting.to}`
      : `Happy New Year ${year} — Pass the Wish`;
  }, [greeting, year]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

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
        gsap.from('.hero-stagger', {
          y: 28,
          opacity: 0,
          duration: 0.85,
          stagger: 0.09,
          ease: 'power3.out',
          clearProps: 'transform',
        });

        gsap.from('.wish-reveal', {
          y: 24,
          opacity: 0,
          duration: 0.65,
          stagger: 0.1,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.wish-spread',
            start: 'top 86%',
            once: true,
          },
        });

        gsap.from('.studio-reveal', {
          y: 22,
          opacity: 0,
          duration: 0.6,
          stagger: 0.1,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.share-studio',
            start: 'top 88%',
            once: true,
          },
        });
      });

      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [greeting.to, greeting.note], revertOnUpdate: true }
  );

  const wishText = greeting.note || DEFAULT_WISH;
  const recipientDisplay = greeting.isPersonalized ? greeting.to : 'Friend';

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const marqueeText = greeting.isPersonalized
    ? `Happy New Year ${year} ✦ Made for ${greeting.to} ✦ Pass the wish forward ✦ `
    : `Happy New Year ${year} ✦ Personalize it for a friend ✦ Made to share ✦ `;

  return (
    <div ref={rootRef} className="page-root">
      <FireworksSky scrollProgressRef={scrollProgressRef} pulseRef={pulseRef} year={year} />

      <div className="scroll-rail" aria-hidden="true">
        <div ref={progressBarRef} className="scroll-rail-fill" />
      </div>

      <header className={`topbar ${scrolled ? 'topbar--scrolled' : ''}`}>
        <div className="topbar-inner">
          <a
            href="#top"
            className="topbar-brand"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span className="brand-dot" aria-hidden="true" />
            <span>Keepsake {year}</span>
          </a>

          <button
            type="button"
            className="topbar-btn"
            onClick={() => scrollToSection('share')}
          >
            <span>Send a wish</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main id="top" className="editorial-main">
        {/* Asymmetric Editorial Hero */}
        <section className="hero-band">
          <div className="container hero-layout">
            <div className="hero-text">
              <p className="hero-kicker hero-stagger">
                {greeting.isPersonalized
                  ? `A personal note for ${greeting.to}`
                  : `New Year ${year} edition`}
              </p>

              <h1 className="hero-display hero-stagger">
                Happy New Year,
                <span className="hero-display-name">
                  <SparklesText count={9} colors={['#f4d082', '#fb7185']}>
                    {recipientDisplay}
                  </SparklesText>
                </span>
              </h1>
              <p className="hero-tap-hint hero-stagger">Tap anywhere to light up the sky ✨</p>
            </div>

            <div className="hero-bottom-row hero-stagger">
              <div className="hero-meta">
                {greeting.from ? (
                  <p className="hero-from">
                    Sent with warmth by <strong>{greeting.from}</strong>
                  </p>
                ) : (
                  <p className="hero-from">
                    Write a friend’s name and send them their own 3D greeting.
                  </p>
                )}
              </div>

              <div className="hero-actions">
                <button
                  type="button"
                  className="btn-ink btn-shimmer"
                  onClick={() => scrollToSection('share')}
                >
                  <span>Personalize & send</span>
                  <ArrowRight size={17} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="btn-text-link"
                  onClick={() => scrollToSection('wish')}
                >
                  <span>Read note</span>
                  <ArrowDownRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Full-bleed Kinetic Marquee Strip */}
        <div className="marquee-band" aria-hidden="true">
          <div className="marquee-track">
            <span>{marqueeText.repeat(4)}</span>
            <span>{marqueeText.repeat(4)}</span>
          </div>
        </div>

        {/* Asymmetric Split Wish Spread */}
        <section id="wish" className="wish-band" aria-label="Personal wish">
          <div className="container wish-spread">
            <div className="wish-left wish-reveal">
              <p className="section-index">The wish</p>
              <h2 className="wish-quote">“{wishText}”</h2>
            </div>

            <div className="wish-right wish-reveal">
              <p className="wish-body">
                {greeting.isPersonalized
                  ? `${greeting.to}, may ${year} bring you quieter mornings, louder laughs, brave plans, and the people who make every ordinary day feel worth remembering.`
                  : `May ${year} bring quieter mornings, louder laughs, brave plans, and the people who make every ordinary day feel worth remembering.`}
              </p>

              <p className="wish-signoff">
                {greeting.from ? `— ${greeting.from}` : `— Here’s to ${year}`}
              </p>

              <button
                type="button"
                className="wish-pass-btn"
                onClick={() => scrollToSection('share')}
              >
                <span>Pass a wish to your next friend</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Split Form + Live Physical Postcard Studio */}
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
