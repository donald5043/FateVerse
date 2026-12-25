import { wrapByWidth } from './share-card';
import { drawShareFooter, shareFooterTop } from './share-footer';

/**
 * 年度運勢分享圖（1080×1350，IG／Threads 直式）。
 *
 * 個資：型別上就不收出生日期、時間或姓名。生肖會讓人推回出生年份，
 * 所以 `zodiac` 是選填，只有使用者在頁面上勾選才會傳進來。
 */
export interface YearShareData {
  year: number;
  ganZhi: string;
  animal: string;
  /** 兩個字的年度關鍵字，例如「扛起」。 */
  keyword: string;
  /** 例如「丁火 · 我的官殺」。 */
  categoryLabel: string;
  /** 紫微流年命宮，例如「遷移宮」。沒有紫微盤時不畫。 */
  ziweiPalace?: string;
  /** 八字與紫微對上的那一塊，例如「工作和責任」。沒對上時不畫。 */
  sharedDomain?: string;
  /** 年度反思問題。 */
  question: string;
  /** 使用者勾選後才有。 */
  zodiac?: { animal: string; taiSui: string };
}

const WIDTH = 1080;
const HEIGHT = 1350;
const SANS = '-apple-system, "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
const SERIF = '"Songti TC", "Noto Serif TC", "PingFang TC", "Microsoft JhengHei", serif';

export async function renderYearShareImage(data: YearShareData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('這個瀏覽器不支援產生分享圖。');

  // 年節的底：深紅到墨色，金色收邊。和站上的深色系同一家，但一眼看得出是過年。
  const background = context.createLinearGradient(0, 0, 0, HEIGHT);
  background.addColorStop(0, '#3a0d12');
  background.addColorStop(0.5, '#1a0a14');
  background.addColorStop(1, '#0b0f20');
  context.fillStyle = background;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const glow = context.createRadialGradient(WIDTH / 2, 430, 40, WIDTH / 2, 430, 460);
  glow.addColorStop(0, 'rgba(216, 184, 117, 0.22)');
  glow.addColorStop(1, 'rgba(216, 184, 117, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  context.strokeStyle = 'rgba(216, 184, 117, 0.45)';
  context.lineWidth = 3;
  context.strokeRect(40, 40, WIDTH - 80, HEIGHT - 80);

  const center = WIDTH / 2;
  const contentWidth = WIDTH - 200;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';

  context.font = `600 32px ${SANS}`;
  context.fillStyle = '#d8b875';
  context.fillText(`${data.year} ${data.ganZhi}${data.animal}年`, center, 150);

  context.font = `400 28px ${SANS}`;
  context.fillStyle = 'rgba(242, 230, 207, 0.75)';
  context.fillText('我這一年的關鍵字', center, 250);

  // 關鍵字：整張圖唯一的大字，縮圖時也要讀得到。
  context.font = `900 210px ${SERIF}`;
  context.fillStyle = '#f2e6cf';
  context.fillText(data.keyword, center, 500);

  context.font = `600 36px ${SERIF}`;
  context.fillStyle = '#e8a27a';
  context.fillText(data.categoryLabel, center, 590);

  const labels = [
    data.ziweiPalace ? `紫微流年 · ${data.ziweiPalace}` : '',
    data.zodiac ? `生肖${data.zodiac.animal} · ${data.zodiac.taiSui}` : '',
  ].filter(Boolean);
  context.font = `500 30px ${SANS}`;
  context.fillStyle = 'rgba(226, 232, 240, 0.85)';
  wrapByWidth(context, labels.join('　·　'), contentWidth, 2).forEach((line, index) => {
    context.fillText(line, center, 660 + index * 44);
  });

  let y = 790;
  if (data.sharedDomain) {
    context.font = `500 30px ${SANS}`;
    context.fillStyle = '#d8b875';
    wrapByWidth(context, `八字和紫微都指向：${data.sharedDomain}`, contentWidth, 2).forEach((line) => {
      context.fillText(line, center, y);
      y += 44;
    });
    y += 30;
  }

  // 問題放最後：看到圖的人會先在心裡回答一次，那一下就是點進來的理由。
  const bottom = shareFooterTop(HEIGHT) - 40;
  context.font = `600 40px ${SERIF}`;
  context.fillStyle = '#f2e6cf';
  const questionLines = wrapByWidth(context, data.question, contentWidth, 2);
  const lineHeight = 58;
  const questionTop = Math.min(y + 20, bottom - questionLines.length * lineHeight);
  questionLines.forEach((line, index) => {
    context.fillText(line, center, questionTop + lineHeight * (index + 1) - 14);
  });

  drawShareFooter(context, { height: HEIGHT, callToAction: `掃碼看你的 ${data.year}` });

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('產生分享圖失敗，請再試一次。'))), 'image/png');
  });
}
