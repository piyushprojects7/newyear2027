import { useMemo, useState } from 'react';
import { Check, Copy, Eye, Send, Share2 } from 'lucide-react';
import {
  buildShareMessage,
  buildShareUrl,
  DEFAULT_NOTES,
  getNewYearNumber,
  type GreetingData,
} from '../utils/chain';

interface ShareBuilderProps {
  greeting: GreetingData;
  onPreviewGreeting: (url: string) => void;
  onSparkPulse: () => void;
}

export function ShareBuilder({ greeting, onPreviewGreeting, onSparkPulse }: ShareBuilderProps) {
  const year = getNewYearNumber();
  const [friendName, setFriendName] = useState('');
  const [senderName, setSenderName] = useState(greeting.to || '');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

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
    onSparkPulse();
    window.setTimeout(() => setCopied(false), 2200);
  };

  const handleWhatsApp = () => {
    if (!shareUrl) return;
    onSparkPulse();
    const text = buildShareMessage(trimmedFriend, trimmedSender, shareUrl);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = async () => {
    if (!shareUrl) return;
    const text = buildShareMessage(trimmedFriend, trimmedSender, shareUrl);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Happy New Year ${year}, ${trimmedFriend}`,
          text,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled — fall back to copy
      }
    }
    await handleCopy();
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
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="personal-note" className="field-label">
                Short wish <span className="field-optional">(optional)</span>
              </label>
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
              />
              <div className="chip-row" role="group" aria-label="Quick wish suggestions">
                {DEFAULT_NOTES.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    aria-pressed={note === suggestion}
                    className={`chip-btn ${note === suggestion ? 'chip-btn--active' : ''}`}
                    onClick={() => setNote(suggestion)}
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

        {/* Physical Postcard Live Preview */}
        <div className="postcard-column studio-reveal">
          <div className="postcard" aria-live="polite">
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

          {isReady && (
            <button
              type="button"
              className="preview-jump-btn"
              onClick={() => {
                onSparkPulse();
                onPreviewGreeting(shareUrl);
              }}
            >
              <Eye size={16} aria-hidden="true" />
              <span>Preview {trimmedFriend}’s full view</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
