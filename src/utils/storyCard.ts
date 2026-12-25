/**
 * Generates a crisp 1080×1920 vertical Instagram Story / WhatsApp Status PNG
 * purely with the HTML5 Canvas API (zero external dependencies).
 */
export function downloadStoryCard(params: {
  recipientName: string;
  senderName: string;
  note: string;
  year: number;
}): void {
  const { recipientName, senderName, note, year } = params;
  const W = 1080;
  const H = 1920;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Deep midnight gradient background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#050712');
  bg.addColorStop(0.55, '#0b1228');
  bg.addColorStop(1, '#080b18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle gold radial glow behind card
  const glow = ctx.createRadialGradient(W / 2, H * 0.48, 40, W / 2, H * 0.48, 620);
  glow.addColorStop(0, 'rgba(244, 208, 130, 0.22)');
  glow.addColorStop(1, 'rgba(244, 208, 130, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Delicate star dots
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(244, 208, 130, 0.65)' : 'rgba(255, 248, 232, 0.45)';
    ctx.beginPath();
    ctx.arc(Math.random() * W, Math.random() * H, 1.5 + Math.random() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Luxury ivory keepsake card
  const cardX = 96;
  const cardY = 420;
  const cardW = W - 192;
  const cardH = 1040;
  const r = 48;

  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, r);
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardGrad.addColorStop(0, '#fbf7ee');
  cardGrad.addColorStop(1, '#efe1c4');
  ctx.fillStyle = cardGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(217, 164, 65, 0.72)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Top year stamp
  ctx.fillStyle = '#8f6212';
  ctx.font = '600 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`NEW YEAR ${year}`, W / 2, cardY + 130);

  // Hairline rule
  ctx.strokeStyle = 'rgba(15, 18, 25, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 120, cardY + 185);
  ctx.lineTo(cardX + cardW - 120, cardY + 185);
  ctx.stroke();

  // Greeting
  ctx.fillStyle = '#181a24';
  ctx.font = '400 74px Georgia, serif';
  ctx.fillText('Happy New Year,', W / 2, cardY + 370);

  // Personalized name
  ctx.fillStyle = '#9e6b12';
  ctx.font = 'italic 600 112px Georgia, serif';
  const safeName = recipientName.trim() || 'Friend';
  ctx.fillText(safeName.slice(0, 18), W / 2, cardY + 505);

  // Wrapped personal note
  ctx.fillStyle = 'rgba(24, 26, 36, 0.8)';
  ctx.font = '400 42px system-ui, -apple-system, sans-serif';
  const wish = `“${note.trim() || `Here’s to an unforgettable ${year} ahead.`}”`;
  const words = wish.split(' ');
  let line = '';
  let y = cardY + 650;
  const maxWidth = cardW - 150;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, W / 2, y);
      line = word;
      y += 60;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, W / 2, y);

  // Sender signature
  if (senderName.trim()) {
    ctx.fillStyle = '#181a24';
    ctx.font = 'italic 500 46px Georgia, serif';
    ctx.fillText(`— From ${senderName.trim()}`, W / 2, cardY + cardH - 120);
  }

  // Subtle bottom credit
  ctx.fillStyle = 'rgba(250, 248, 244, 0.45)';
  ctx.font = '500 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Piyush Projects · ${year}`, W / 2, H - 120);

  const link = document.createElement('a');
  link.download = `happy-new-year-${year}-${safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
