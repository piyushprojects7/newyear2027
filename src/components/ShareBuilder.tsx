import { useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Eye, Send, Share2, Shuffle } from 'lucide-react';
import { downloadStoryCard } from '../utils/storyCard';
import {
  buildShareMessage,
  buildShareUrl,
  DEFAULT_NOTES,
  getNewYearNumber,
  type GreetingData,
} from '../utils/chain';
import { sound } from '../utils/sound';
import { vibrate } from '../utils/haptics';

interface ShareBuilderProps {
  greeting: GreetingData;
  onPreviewGreeting: (url: string) => void;
  onCelebrate: () => void;
}

export function ShareBuilder({ greeting, onPreviewGreeting, onCelebrate }: ShareBuilderProps) {
  const year = getNewYearNumber();
  const [friendName, setFriendName] = useState('');
  const [senderName, setSenderName] = useState(greeting.to || '');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [shuffling, setShuffling] = useState(false);
  const postcardRef = useRef<HTMLDivElement | null>(null);

  const handleSurprise = () => {
    const pool = DEFAULT_NOTES.filter((item) => item !== note);
    const next = pool[Math.floor(Math.random() * pool.length)] ?? DEFAULT_NOTES[0];
    setNote(next);
    setCopied(false);
    sound.playShuffle();
    vibrate(8);
    setShuffling(true);
    window.setTimeout(() => setShuffling(false), 480);
  };

  // Direct style write (zero React re-renders!) & desktop fine-pointer only
  const handleCardMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !postcardRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 9;
    const ry = (px - 0.5) * 11;
    postcardRef.current.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    postcardRef.current.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
    postcardRef.current.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
  };

  const resetCardTilt = () => {
    if (!postcardRef.current) return;
    postcardRef.current.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg)';
    postcardRef.current.style.setProperty('--glare-x', '82%');
    postcardRef.current.style.setProperty('--glare-y', '18%');
  };

  const trimmedFriend = friendName.trim();
  const trimmedSender = senderName.trim();
  const trimmedNote = note.trim();
  const isReady = trimmedFriend.length > 0;

  const shareUrl = useMemo(() => {
    if (!isReady) return '';
    return buildShareUrl({
      friendName: trimmedFriend,
      senderName: trimmedSender,
      note: trimmedNote,
    });
  }, [isReady, trimmedFriend, trimmedSender, trimmedNote]);

  // Replayable postcard pop so mobile users get visible feedback near the form
  const popPostcard = () => {
    const card = postcardRef.current;
    if (!card) return;
    card.classList.remove('postcard--celebrate');
    void card.offsetWidth;
    card.classList.add('postcard--celebrate');
    window.setTimeout(() => card.classList.remove('postcard--celebrate'), 750);
  };

  const celebrate = () => {
    popPostcard();
    vibrate(18);
    onCelebrate();
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const input = document.createElement('input');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopied(true);
    sound.playSuccess();
    celebrate();
    window.setTimeout(() => setCopied(false), 2200);
  };

  const handleWhatsApp = () => {
    if (!shareUrl) return;
    const text = buildShareMessage(trimmedFriend, shareUrl);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    sound.playShare();
    celebrate();
  };

  const handleNativeShare = async () => {
    if (!shareUrl) return;
    const text = buildShareMessage(trimmedFriend, shareUrl);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Happy New Year ${year}, ${trimmedFriend}`,
          text,
          url: shareUrl,
        });
        sound.playSuccess();
        celebrate();
        return;
      } catch {
        // User cancelled — fall back to copy
      }
    }
    await handleCopy();
  };

  // Mobile keyboard "Next" flow between the three fields
  const handleEnterAdvance = (
    e: React.KeyboardEvent<HTMLInputElement>,
    nextId: string
  ) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (nextId) {
      document.getElementById(nextId)?.focus();
    } else {
      e.currentTarget.blur();
    }
  };

  return (
    <section id="share" className="share-band" aria-labelledby="share-heading">
      <div className="container share-studio">
        <div className="share-form-sheet studio-reveal">
          <p className="section-index">Personalize</p>
          <h2 id="share-heading" className="share-heading">
            Send a card to a friend
          </h2>
          <p className="share-lead">
            Add their name below to generate a short, personalized link in seconds.
          </p>

          <div className="field-stack">
            <div className="field-row">
              <div className="field-group">
                <label htmlFor="friend-name" className="field-label">
                  Friend’s name
                </label>
                <input
                  id="friend-name"
                  type="text"
                  className="field-input"
                  placeholder="e.g. Riya"
                  maxLength={28}
                  value={friendName}
                  onChange={(e) => {
                    setFriendName(e.target.value);
                    setCopied(false);
                  }}
                  autoComplete="off"
                  autoCapitalize="words"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  onKeyDown={(e) => handleEnterAdvance(e, 'sender-name')}
                />
              </div>

              <div className="field-group">
                <label htmlFor="sender-name" className="field-label">
                  Your name <span className="field-optional">(optional)</span>
                </label>
                <input
                  id="sender-name"
                  type="text"
                  className="field-input"
                  placeholder="e.g. Aarav"
                  maxLength={28}
                  value={senderName}
                  onChange={(e) => {
                    setSenderName(e.target.value);
                    setCopied(false);
                  }}
                  autoComplete="name"
                  autoCapitalize="words"
                  enterKeyHint="next"
                  onKeyDown={(e) => handleEnterAdvance(e, 'personal-note')}
                />
              </div>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <label htmlFor="personal-note" className="field-label">
                  Short wish <span className="field-optional">(optional)</span>
                </label>
                <span
                  className={`field-counter ${note.length >= 78 ? 'field-counter--near' : ''}`}
                  aria-hidden="true"
                >
                  {note.length}/90
                </span>
              </div>
              <input
                id="personal-note"
                type="text"
                className="field-input"
                placeholder="Write one line for them..."
                maxLength={90}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setCopied(false);
                }}
                autoCapitalize="sentences"
                enterKeyHint="done"
                onKeyDown={(e) => handleEnterAdvance(e, '')}
              />
              <div className="chip-row" role="group" aria-label="Quick wish suggestions">
                <button
                  type="button"
                  className={`chip-btn chip-btn--surprise ${shuffling ? 'chip-btn--shuffling' : ''}`}
                  onClick={handleSurprise}
                  aria-label="Pick a random wish suggestion"
                >
                  <Shuffle size={13} aria-hidden="true" />
                  <span>Surprise me</span>
                </button>
                {DEFAULT_NOTES.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    aria-pressed={note === suggestion}
                    className={`chip-btn ${note === suggestion ? 'chip-btn--active' : ''}`}
                    onClick={() => {
                      setNote(suggestion);
                      sound.playChip();
                      vibrate(8);
                    }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="action-stack">
            <button
              type="button"
              className="btn-cobalt btn-shimmer"
              disabled={!isReady}
              onClick={handleWhatsApp}
            >
              <Send size={17} aria-hidden="true" />
              <span>Share on WhatsApp</span>
            </button>

            <div className="action-pair">
              <button
                type="button"
                className="btn-outline"
                disabled={!isReady}
                onClick={handleNativeShare}
              >
                <Share2 size={16} aria-hidden="true" />
                <span>Share</span>
              </button>
              <button
                type="button"
                className="btn-outline"
                disabled={!isReady}
                onClick={handleCopy}
              >
                {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                <span>{copied ? 'Copied' : 'Copy link'}</span>
              </button>
            </div>
          </div>

          {!isReady && (
            <p className="share-hint">Type a friend’s name to unlock your personal link.</p>
          )}

          <button
            type="button"
            className="btn-outline"
            onClick={() => {
              sound.unlock();
              sound.playSuccess();
              vibrate(10);
              downloadStoryCard({
                recipientName: trimmedFriend || greeting.to || 'Friend',
                senderName: trimmedSender || greeting.from,
                note: trimmedNote || greeting.note,
                year,
              });
            }}
          >
            <Download size={16} aria-hidden="true" />
            <span>Save Story Card</span>
          </button>

          {isReady && (
            <div className="link-strip">
              <span className="link-strip-url" title={shareUrl}>
                {shareUrl}
              </span>
              <button
                type="button"
                className="link-strip-btn"
                onClick={handleCopy}
                aria-label={copied ? 'Link copied' : 'Copy personal link'}
              >
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>

        {/* Physical 3D-Tilt Postcard Live Preview */}
        <div className="postcard-column studio-reveal">
          <div
            ref={postcardRef}
            className="postcard"
            aria-live="polite"
            onPointerMove={handleCardMove}
            onPointerLeave={resetCardTilt}
          >
            <div className="postcard-top">
              <span className="postcard-stamp">{year}</span>
              <span className="postcard-tag">Personal greeting</span>
            </div>

            <div className="postcard-body">
              <p className="postcard-salutation">Happy New Year,</p>
              <p className="postcard-name">{trimmedFriend || 'your friend'}</p>
              <p className="postcard-note">
                “{trimmedNote || `Wishing you a bright, unforgettable ${year}.`}”
              </p>
            </div>

            <div className="postcard-footer">
              <span className="postcard-from">
                {trimmedSender ? `From ${trimmedSender}` : 'Add your name'}
              </span>
              <span className="postcard-dot" aria-hidden="true" />
            </div>
          </div>

          <button
            type="button"
            className="btn-outline"
            onClick={() => {
              sound.unlock();
              sound.playSuccess();
              vibrate(10);
              downloadStoryCard({
                recipientName: trimmedFriend || greeting.to || 'Friend',
                senderName: trimmedSender || greeting.from,
                note: trimmedNote || greeting.note,
                year,
              });
            }}
          >
            <Download size={16} aria-hidden="true" />
            <span>Save Story Card</span>
          </button>

          {isReady && (
            <button
              type="button"
              className="preview-jump-btn"
              onClick={() => {
                sound.playNav();
                onPreviewGreeting(shareUrl);
              }}
            >
              <Eye size={16} aria-hidden="true" />
              <span>Preview {trimmedFriend}’s full view</span>
            </button>
          )}
        </div>
      </div>

      {copied && (
        <div className="copy-toast" role="status" aria-live="polite">
          <Check size={15} aria-hidden="true" />
          <span>Link copied — ready to send</span>
        </div>
      )}
    </section>
  );
}
