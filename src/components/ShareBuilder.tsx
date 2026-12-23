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
        // User cancelled or browser rejected — fall back to copy
      }
    }
    await handleCopy();
  };

  return (
    <section id="share" className="story-section share-section" aria-labelledby="share-heading">
      <div style={{ textAlign: 'center' }}>
        <h2 id="share-heading" className="section-heading">
          Pass it to a friend
        </h2>
        <p className="section-lead">
          Enter their name to build a personal link they can open and pass forward.
        </p>
      </div>

      <div className="share-card">
        <div className="field-grid">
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

        <div className="field-group" style={{ marginTop: 16 }}>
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
          <div className="note-chips" role="group" aria-label="Quick wish suggestions">
            {DEFAULT_NOTES.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                aria-pressed={note === suggestion}
                className={`note-chip ${note === suggestion ? 'note-chip--active' : ''}`}
                onClick={() => setNote(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>

        <div className="preview-box" aria-live="polite">
          <p className="preview-label">Live preview</p>
          <p className="preview-title">
            Happy New Year, <span>{trimmedFriend || 'your friend'}</span>
          </p>
          <p className="preview-note">
            {trimmedNote || `Here’s to a bright ${year} together.`}
            {trimmedSender ? ` — from ${trimmedSender}` : ''}
          </p>
        </div>

        <div className="share-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={!isReady}
            onClick={handleWhatsApp}
          >
            <Send size={18} aria-hidden="true" />
            <span>Share on WhatsApp</span>
          </button>

          <div className="share-actions-row">
            <button
              type="button"
              className="btn-secondary"
              disabled={!isReady}
              onClick={handleNativeShare}
            >
              <Share2 size={16} aria-hidden="true" />
              <span>Share</span>
            </button>

            <button
              type="button"
              className="btn-secondary"
              disabled={!isReady}
              onClick={handleCopy}
            >
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        {!isReady && (
          <p className="share-hint">Enter a friend’s name above to unlock their personal link.</p>
        )}

        {isReady && (
          <>
            <div className="generated-link-bar">
              <span className="generated-link-text" title={shareUrl}>
                {shareUrl}
              </span>
              <button
                type="button"
                className="generated-link-copy"
                onClick={handleCopy}
                aria-label={copied ? 'Link copied' : 'Copy personal link'}
              >
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              </button>
            </div>

            <button
              type="button"
              className="preview-open-link"
              onClick={() => {
                onSparkPulse();
                onPreviewGreeting(shareUrl);
              }}
            >
              <Eye size={16} aria-hidden="true" />
              <span>Preview {trimmedFriend}’s link</span>
            </button>
          </>
        )}
      </div>
    </section>
  );
}
