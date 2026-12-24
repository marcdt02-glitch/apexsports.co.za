import jsPDF from 'jspdf';
import type { SpatSubscaleScores } from '../lib/supabase';

export interface SpatExportMeta {
  athleteName: string;
  dateLabel?: string;
  tier?: string;
  scores: SpatSubscaleScores;
  totalScore: number;
}

const SUBSCALES: Array<{ key: keyof SpatSubscaleScores; label: string }> = [
  { key: 'FCW', label: 'Freedom From Worry' },
  { key: 'GS', label: 'Goal Setting' },
  { key: 'V', label: 'Visualization' },
  { key: 'CCF', label: 'Confidence' },
  { key: 'CCN', label: 'Concentration' },
];

const safeFilename = (name: string) =>
  name
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Athlete';

/**
 * Captures the rendered Recharts spider diagram <svg> directly into a crisp high-DPI PNG data URL.
 * Avoids html2canvas DOM cloning glitches and preserves exact aspect ratio on mobile and desktop.
 */
const captureSpiderSvgToCanvas = async (
  container: HTMLElement,
  scale = 3
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> => {
  const svgEl =
    (container.querySelector('svg.recharts-surface') as SVGSVGElement | null) ||
    (container.querySelector('svg') as SVGSVGElement | null);

  if (!svgEl) {
    throw new Error('Spider diagram SVG not found.');
  }

  const rect = svgEl.getBoundingClientRect();
  const width = Math.max(Math.round(rect.width), 360);
  const height = Math.max(Math.round(rect.height), 320);

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }

  // Ensure crisp readable typography inside serialized SVG across all browsers
  clone.querySelectorAll('text').forEach((textEl) => {
    textEl.setAttribute(
      'font-family',
      'Inter, -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif'
    );
    if (!textEl.getAttribute('fill')) {
      textEl.setAttribute('fill', '#ffffff');
    }
  });

  const serialized = new XMLSerializer().serializeToString(clone);
  const svgDataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to render spider diagram image.'));
    img.src = svgDataUri;
  });

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);

  return { canvas, width, height };
};

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

/**
 * Downloads a crisp standalone PNG screenshot card of the spider diagram + scores.
 */
export const downloadSpatDiagramPng = async (
  container: HTMLElement,
  meta: SpatExportMeta
): Promise<void> => {
  const { canvas: svgCanvas, width: svgW, height: svgH } = await captureSpiderSvgToCanvas(
    container,
    3
  );

  const outW = 1200;
  const outH = 1260;
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Pure monochrome black card background
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, outW, outH);

  // Outer subtle border
  drawRoundedRect(ctx, 28, 28, outW - 56, outH - 56, 36);
  ctx.fillStyle = '#0a0a0a';
  ctx.fill();
  ctx.strokeStyle = '#262626';
  ctx.lineWidth = 2;
  ctx.stroke();

  const fontSans = 'Inter, -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif';
  const dateText =
    meta.dateLabel ||
    new Date().toLocaleDateString('en-ZA', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  // Header
  ctx.fillStyle = '#737373';
  ctx.font = `700 18px ${fontSans}`;
  ctx.fillText('APEX SPORTS  ·  SPAT PROFILE', 76, 98);

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 40px ${fontSans}`;
  ctx.fillText(meta.athleteName || 'Athlete', 76, 148);

  ctx.fillStyle = '#a3a3a3';
  ctx.font = `500 20px ${fontSans}`;
  ctx.fillText(dateText, 76, 182);

  // Total Score Pill (top right)
  drawRoundedRect(ctx, outW - 296, 84, 220, 88, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.fillStyle = '#525252';
  ctx.font = `700 14px ${fontSans}`;
  ctx.textAlign = 'center';
  ctx.fillText('TOTAL SCORE', outW - 186, 114);
  ctx.fillStyle = '#000000';
  ctx.font = `900 34px ${fontSans}`;
  ctx.fillText(`${meta.totalScore} / 240`, outW - 186, 154);
  ctx.textAlign = 'left';

  // Spider Diagram Panel
  const panelX = 76;
  const panelY = 224;
  const panelW = outW - 152;
  const panelH = 690;
  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 28);
  ctx.fillStyle = '#000000';
  ctx.fill();
  ctx.strokeStyle = '#262626';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Fit spider diagram preserving exact aspect ratio
  const pad = 32;
  const maxW = panelW - pad * 2;
  const maxH = panelH - pad * 2;
  const ratio = Math.min(maxW / svgW, maxH / svgH);
  const drawW = svgW * ratio;
  const drawH = svgH * ratio;
  const drawX = panelX + (panelW - drawW) / 2;
  const drawY = panelY + (panelH - drawH) / 2;
  ctx.drawImage(svgCanvas, drawX, drawY, drawW, drawH);

  // 5 Subscale Cards
  const cardsY = 950;
  const gap = 18;
  const cardW = (panelW - gap * 4) / 5;
  const cardH = 186;

  SUBSCALES.forEach((item, idx) => {
    const cx = panelX + idx * (cardW + gap);
    const val = Number(meta.scores[item.key]) || 0;

    drawRoundedRect(ctx, cx, cardsY, cardW, cardH, 20);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.strokeStyle = '#262626';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#737373';
    ctx.font = `700 15px ${fontSans}`;
    ctx.fillText(item.key, cx + cardW / 2, cardsY + 42);

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 44px ${fontSans}`;
    ctx.fillText(String(val), cx + cardW / 2, cardsY + 104);

    ctx.fillStyle = '#737373';
    ctx.font = `600 16px ${fontSans}`;
    ctx.fillText('/ 48', cx + cardW / 2, cardsY + 134);

    // Subtle progress bar
    const barW = cardW - 36;
    const barX = cx + 18;
    const barY = cardsY + 154;
    drawRoundedRect(ctx, barX, barY, barW, 8, 4);
    ctx.fillStyle = '#262626';
    ctx.fill();

    const fillW = Math.max(8, Math.min(1, val / 48) * barW);
    drawRoundedRect(ctx, barX, barY, fillW, 8, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#525252';
  ctx.font = `600 15px ${fontSans}`;
  ctx.fillText('apexsports.co.za  ·  Sport Psychology Assessment Tool', outW / 2, outH - 58);

  const link = document.createElement('a');
  link.download = `${safeFilename(meta.athleteName)}_SPAT_Diagram.png`;
  link.href = out.toDataURL('image/png');
  link.click();
};

/**
 * Downloads a clean single-page A4 PDF embedding the exact crisp spider diagram screenshot.
 */
export const downloadSpatReportPdf = async (
  container: HTMLElement,
  meta: SpatExportMeta
): Promise<void> => {
  const { canvas: svgCanvas, width: svgW, height: svgH } = await captureSpiderSvgToCanvas(
    container,
    3
  );
  const diagramImg = svgCanvas.toDataURL('image/png');

  const pdf = new jsPDF('p', 'mm', 'a4');
  const pageW = pdf.internal.pageSize.getWidth(); // 210mm
  const pageH = pdf.internal.pageSize.getHeight(); // 297mm
  const margin = 16;
  const contentW = pageW - margin * 2;

  const dateText =
    meta.dateLabel ||
    new Date().toLocaleDateString('en-ZA', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  // Clean dark page background (matches monochrome Apex aesthetic)
  pdf.setFillColor(5, 5, 5);
  pdf.rect(0, 0, pageW, pageH, 'F');

  // Header Bar
  pdf.setFillColor(14, 14, 14);
  pdf.setDrawColor(38, 38, 38);
  pdf.roundedRect(margin, margin, contentW, 34, 5, 5, 'FD');

  pdf.setTextColor(140, 140, 140);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text('APEX SPORTS  ·  MENTAL PERFORMANCE PROFILE', margin + 7, margin + 10);

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text(meta.athleteName || 'Athlete', margin + 7, margin + 21);

  pdf.setTextColor(163, 163, 163);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text(`Date: ${dateText}`, margin + 7, margin + 28.5);

  // Total Score Badge (right side of header)
  const badgeW = 42;
  const badgeH = 20;
  const badgeX = pageW - margin - badgeW - 7;
  const badgeY = margin + 7;
  pdf.setFillColor(255, 255, 255);
  pdf.roundedRect(badgeX, badgeY, badgeW, badgeH, 4, 4, 'F');

  pdf.setTextColor(80, 80, 80);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7);
  pdf.text('TOTAL SCORE', badgeX + badgeW / 2, badgeY + 6.5, { align: 'center' });

  pdf.setTextColor(0, 0, 0);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(`${meta.totalScore} / 240`, badgeX + badgeW / 2, badgeY + 15.5, { align: 'center' });

  // Spider Diagram Card
  const cardY = margin + 42;
  const cardH = 142;
  pdf.setFillColor(10, 10, 10);
  pdf.setDrawColor(38, 38, 38);
  pdf.roundedRect(margin, cardY, contentW, cardH, 6, 6, 'FD');

  const pad = 8;
  const maxImgW = contentW - pad * 2;
  const maxImgH = cardH - pad * 2;
  const ratio = Math.min(maxImgW / svgW, maxImgH / svgH);
  const imgW = svgW * ratio;
  const imgH = svgH * ratio;
  const imgX = margin + (contentW - imgW) / 2;
  const imgY = cardY + (cardH - imgH) / 2;

  pdf.addImage(diagramImg, 'PNG', imgX, imgY, imgW, imgH, undefined, 'FAST');

  // Subscale Breakdown Cards
  const gridY = cardY + cardH + 10;
  const colGap = 3.5;
  const colW = (contentW - colGap * 4) / 5;
  const colH = 38;

  SUBSCALES.forEach((item, idx) => {
    const x = margin + idx * (colW + colGap);
    const val = Number(meta.scores[item.key]) || 0;
    const pct = Math.round((val / 48) * 100);

    pdf.setFillColor(14, 14, 14);
    pdf.setDrawColor(38, 38, 38);
    pdf.roundedRect(x, gridY, colW, colH, 4, 4, 'FD');

    pdf.setTextColor(140, 140, 140);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.text(item.key, x + colW / 2, gridY + 8, { align: 'center' });

    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    pdf.text(String(val), x + colW / 2, gridY + 19, { align: 'center' });

    pdf.setTextColor(130, 130, 130);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.text(`/ 48 (${pct}%)`, x + colW / 2, gridY + 25.5, { align: 'center' });

    // Progress bar
    const barX = x + 4;
    const barY = gridY + 30.5;
    const barW = colW - 8;
    pdf.setFillColor(38, 38, 38);
    pdf.roundedRect(barX, barY, barW, 2.2, 1, 1, 'F');
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(barX, barY, Math.max(2, (val / 48) * barW), 2.2, 1, 1, 'F');
  });

  // Subscale Legend Table
  const legendY = gridY + colH + 10;
  pdf.setFillColor(14, 14, 14);
  pdf.setDrawColor(38, 38, 38);
  pdf.roundedRect(margin, legendY, contentW, 28, 4, 4, 'FD');

  pdf.setTextColor(163, 163, 163);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text('SUBSCALE KEY', margin + 6, legendY + 7.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(220, 220, 220);
  pdf.text(
    'FCW: Freedom From Worry    ·    GS: Goal Setting    ·    V: Visualization',
    margin + 6,
    legendY + 15.5
  );
  pdf.text(
    'CCF: Confidence    ·    CCN: Concentration    ·    Max Score: 48 per subscale (240 total)',
    margin + 6,
    legendY + 22.5
  );

  // Footer
  pdf.setTextColor(115, 115, 115);
  pdf.setFontSize(8);
  pdf.text('apexsports.co.za  ·  PRG HP Camp Portal', pageW / 2, pageH - 10, { align: 'center' });

  pdf.save(`${safeFilename(meta.athleteName)}_SPAT_Report.pdf`);
};
