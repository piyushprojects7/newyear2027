export interface GreetingData {
  to: string;
  from: string;
  note: string;
  isPersonalized: boolean;
}

const MAX_NAME_LENGTH = 28;
const MAX_NOTE_LENGTH = 90;

export const DEFAULT_NOTES = [
  'More laughs & late-night plans.',
  'Proud of everything you built.',
  'Let’s make 2027 unforgettable.',
];

export const DEFAULT_WISH =
  'Here’s to louder laughs, lighter days, and the kind of memories we’ll still talk about years from now.';

function cleanText(raw: string | null, maxLen: number): string {
  if (!raw) return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function getGreetingFromUrl(search: string = window.location.search): GreetingData {
  const params = new URLSearchParams(search);
  const to = cleanText(params.get('to'), MAX_NAME_LENGTH);
  const from = cleanText(params.get('from'), MAX_NAME_LENGTH);
  const note = cleanText(params.get('n'), MAX_NOTE_LENGTH);

  return {
    to,
    from,
    note,
    isPersonalized: Boolean(to),
  };
}

export function buildShareUrl(params: {
  friendName: string;
  senderName: string;
  note?: string;
}): string {
  const friend = cleanText(params.friendName, MAX_NAME_LENGTH);
  const sender = cleanText(params.senderName, MAX_NAME_LENGTH);
  const note = cleanText(params.note ?? '', MAX_NOTE_LENGTH);

  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('to', friend);
  if (sender) url.searchParams.set('from', sender);
  if (note) url.searchParams.set('n', note);

  return url.toString();
}

export function buildShareMessage(friendName: string, senderName: string, url: string): string {
  const fromLine = senderName ? ` from ${senderName}` : '';
  return `Hey ${friendName}, I made a personal 3D New Year greeting for you${fromLine} ✨\nOpen it and pass it to a friend:\n${url}`;
}

export function getNewYearNumber(): number {
  const now = new Date();
  // From July onward, greet for the upcoming New Year (e.g., Dec 2026 -> 2027)
  return now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
}
