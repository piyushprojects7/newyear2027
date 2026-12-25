import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ArrowRight, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { MidnightAmbient, type FireworksControls } from './components/MidnightAmbient';
import { SparklesText } from './components/SparklesText';
import { DoodleIntro } from './components/DoodleIntro';
import { FortuneScratch } from './components/FortuneScratch';
import { ShareBuilder } from './components/ShareBuilder';
import { Footer } from './components/Footer';
import {
  DEFAULT_WISH,
  getGreetingFromUrl,
  getNewYearNumber,
  type GreetingData,
} from './utils/chain';
import { sound } from './utils/sound';
import { vibrate } from './utils/haptics';

gsap.registerPlugin(useGSAP, ScrollTrigger);

function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const scrollProgressRef = useRef(0);
  const fireworksRef = useRef<FireworksControls | null>(null);

  const [greeting, setGreeting] = useState<GreetingData>(() => getGreetingFromUrl());
  const [showIntro, setShowIntro] = useState(true);
  const [soundOn, setSoundOn] = useState(() => sound.isEnabled());
  const year = getNewYearNumber();

  useEffect(() => {
    const handlePopState = () => setGreeting(getGreetingFromUrl());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Unlock Web Audio on the first user gesture (browser autoplay policy).
  // Covers desktop pointers, touch screens, keyboard and older mobile Safari.
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchend', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
    window.addEventListener('click', unlock, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('touchend', unlock, { capture: true });
      window.removeEventListener('keydown', unlock, { capture: true });
      window.removeEventListener('click', unlock, { capture: true });
    };
  }, []);

  // Zero-re-render passive scroll listener driving header state, progress rail, and canvas parallax
  useEffect(() => {
    let ticking = false;

    const updateScroll = () => {
      ticking = false;
      const scrollY = window.scrollY;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const progress = Math.min(Math.max(scrollY / maxScroll, 0), 1);
      scrollProgressRef.current = progress;

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress})`;
      }
      if (headerRef.current) {
        headerRef.current.classList.toggle('topbar--scrolled', scrollY > 32);
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateScroll);
      }
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  useEffect(() => {
    document.title = greeting.isPersonalized
      ? `Happy New Year ${year}, ${greeting.to}`
      : `Happy New Year ${year} — Pass the Wish`;
  }, [greeting, year]);

  // Lock background page scroll while the full-screen intro is open
  useEffect(() => {
    if (!showIntro) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [showIntro]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.hero-stagger', {
          y: 26,
          opacity: 0,
          duration: 0.78,
          stagger: 0.085,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });

        gsap.from('.wish-reveal > *', {
          y: 24,
          opacity: 0,
          duration: 0.62,
          stagger: 0.085,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.wish-spread',
            start: 'top 92%',
            once: true,
          },
        });

        gsap.from('.studio-reveal', {
          y: 30,
          opacity: 0,
          scale: 0.975,
          duration: 0.72,
          stagger: 0.12,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.share-studio',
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
  const recipientDisplay = greeting.isPersonalized ? greeting.to : 'Friend';

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleNav = (id: string) => {
    sound.playNav();
    scrollToSection(id);
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    sound.setEnabled(next);
    setSoundOn(next);
  };

  const handleLaunchFireworks = () => {
    sound.unlock();
    vibrate([10, 24, 12]);
    fireworksRef.current?.finale();
  };

  const handleCelebrate = () => {
    fireworksRef.current?.finale();
  };

  const handlePreviewGreeting = (url: string) => {
    const parsed = new URL(url);
    window.history.pushState({}, '', `${parsed.pathname}${parsed.search}`);
    setGreeting(getGreetingFromUrl(parsed.search));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => fireworksRef.current?.finale(), 420);
  };

  const marqueeText = greeting.isPersonalized
    ? `Happy New Year ${year} ✦ Made for ${greeting.to} ✦ Pass the wish forward ✦ `
    : `Happy New Year ${year} ✦ Personalize it for a friend ✦ Made to share ✦ `;

  const handleIntroComplete = () => {
    setShowIntro(false);
    sound.playCelebration();
    vibrate([16, 36, 22, 24, 18]);
    fireworksRef.current?.finale();
  };

  return (
    <div ref={rootRef} className="page-root">
      {showIntro && (
        <DoodleIntro
          recipientName={recipientDisplay}
          senderName={greeting.from}
          year={year}
          onEnter={handleIntroComplete}
          onSoundEnabled={() => setSoundOn(true)}
        />
      )}

      <MidnightAmbient
        scrollProgressRef={scrollProgressRef}
        controlsRef={fireworksRef}
        year={year}
      />

      <div className="scroll-rail" aria-hidden="true">
        <div ref={progressBarRef} className="scroll-rail-fill" />
      </div>

      <header ref={headerRef} className="topbar">
        <div className="topbar-inner">
          <a
            href="#top"
            className="topbar-brand"
            onClick={(e) => {
              e.preventDefault();
              handleNav('top');
            }}
            aria-label={`Back to top — Happy New Year ${year}`}
          >
            <span>{year}</span>
          </a>

          <div className="topbar-actions">
            <button
              type="button"
              className={`topbar-btn topbar-btn--sound ${soundOn ? 'topbar-btn--sound-on' : ''}`}
              onClick={handleToggleSound}
              aria-pressed={soundOn}
              aria-label={soundOn ? 'Mute sound effects' : 'Turn on sound effects'}
              title={soundOn ? 'Sound effects on' : 'Sound effects off'}
            >
              {soundOn ? (
                <Volume2 size={15} aria-hidden="true" />
              ) : (
                <VolumeX size={15} aria-hidden="true" />
              )}
              <span>{soundOn ? 'Sound on' : 'Sound off'}</span>
            </button>

            <button
              type="button"
              className="topbar-btn"
              onClick={() => handleNav('share')}
            >
              <span>Send a wish</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="editorial-main">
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

              <p className="hero-tap-hint hero-stagger">
                Tap anywhere to launch fireworks
              </p>
            </div>

            <div className="hero-bottom-row hero-stagger">
              <div className="hero-meta">
                {greeting.from ? (
                  <p className="hero-from">
                    Sent with warmth by <strong>{greeting.from}</strong>
                  </p>
                ) : (
                  <p className="hero-from">
                    Write a friend’s name and send them their own New Year greeting.
                  </p>
                )}
              </div>

              <div className="hero-actions">
                <button
                  type="button"
                  className="btn-ink btn-shimmer"
                  onClick={() => handleNav('share')}
                >
                  <span>Personalize & send</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="btn-fireworks"
                  onClick={handleLaunchFireworks}
                >
                  <Sparkles size={16} aria-hidden="true" />
                  <span>Launch fireworks</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <div className="marquee-band" aria-hidden="true">
          <div className="marquee-track">
            <span>{marqueeText.repeat(4)}</span>
            <span>{marqueeText.repeat(4)}</span>
          </div>
        </div>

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
                onClick={() => handleNav('share')}
              >
                <span>Pass a wish to your next friend</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        <FortuneScratch recipientName={recipientDisplay} year={year} />

        <ShareBuilder
          key={`${greeting.to}-${greeting.from}`}
          greeting={greeting}
          onPreviewGreeting={handlePreviewGreeting}
          onCelebrate={handleCelebrate}
        />
      </main>

      <Footer />
    </div>
  );
}

export default App;
