import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildReportFromProfile } from '../src/engines/build-report';
import { yearGanZhi } from '../src/engines/bazi-analysis-engine';
import {
  buildYearAhead, FEATURED_YEAR, isNewYearSeason, lunarYearFacts, TAI_SUI_LABELS, taiSuiForAnimal, taiSuiReading, yearAheadTexts, ZODIAC_ORDER,
  type TaiSuiKind,
} from '../src/engines/year-ahead-engine';
import { renderYearShareImage, type YearShareData } from '../src/utils/year-share-image';
import { shareFooterTop } from '../src/utils/share-footer';
import { buildSyntheticCharts } from './specificity/synthetic-charts';
import { checkFieldRules, HEDGES } from './specificity/voice-rules';
import { checkPlainness } from './specificity/plainness';

describe('2027 丁未年的曆法事實', () => {
  it('和香港天文台的 2027 年曆一致', () => {
    // 對照：香港天文台《2027 (丁未 - 肖羊) 年公曆與農曆日期對照表》
    expect(lunarYearFacts(2027)).toEqual({
      year: 2027,
      ganZhi: '丁未',
      animal: '羊',
      lunarNewYear: '2027-02-06',
      liChun: '2027-02-04',
      lantern: '2027-02-20',
      nextLunarNewYear: '2028-01-26',
    });
  });

  it('文案是照丁火寫的，主打年份換掉時這裡會先紅', () => {
    expect(yearGanZhi(FEATURED_YEAR)[0]).toBe('丁');
  });

  it('首頁入口只在年前到元宵之間出現', () => {
    expect(isNewYearSeason(new Date(2026, 10, 30))).toBe(false);
    expect(isNewYearSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isNewYearSeason(new Date(2027, 1, 20, 23, 59))).toBe(true);
    expect(isNewYearSeason(new Date(2027, 1, 21))).toBe(false);
  });
});

describe('十二生肖和流年未土', () => {
  it('依站上的刑沖合害規則判定', () => {
    const result = Object.fromEntries(ZODIAC_ORDER.map((animal) => [animal, taiSuiForAnimal(animal, 2027)]));
    expect(result).toEqual({
      鼠: 'harm', 牛: 'clash', 虎: 'none', 兔: 'none', 龍: 'none', 蛇: 'none',
      馬: 'harmony', 羊: 'same', 猴: 'none', 雞: 'none', 狗: 'break', 豬: 'none',
    });
  });
});

describe('個人年度運勢', () => {
  const charts = buildSyntheticCharts(120);
  const readings = charts.map(({ profile }) => {
    const { reportInput } = buildReportFromProfile(profile);
    return { profile, input: reportInput, reading: buildYearAhead(reportInput, profile, 2027) };
  });

  it('同一張盤、同一年永遠得到同一份結果', () => {
    const { profile, input, reading } = readings[7];
    expect(buildYearAhead(input, profile, 2027)).toEqual(reading);
  });

  it('五種關鍵字都排得出來', () => {
    expect(new Set(readings.map(({ reading }) => reading.keyword))).toEqual(new Set(['並肩', '扎根', '出手', '收成', '扛起']));
  });

  it('所有解讀句都守 docs/voice.md 的 R1–R4 與 R7–R9', () => {
    const problems: string[] = [];
    const taiSuiTexts = (Object.keys(TAI_SUI_LABELS) as TaiSuiKind[]).map(taiSuiReading);
    for (const texts of [taiSuiTexts, ...readings.map(({ reading }) => yearAheadTexts(reading))]) {
      for (const text of texts) {
        for (const violation of checkFieldRules(text)) problems.push(`${violation.rule}：${text}`);
        for (const hedge of HEDGES) if (text.includes(hedge)) problems.push(`R4 ${hedge}：${text}`);
        for (const hit of checkPlainness(text)) problems.push(`${hit.rule}：${text}`);
      }
    }
    expect([...new Set(problems)]).toEqual([]);
  });

  it('四柱牽動只列和流年真的有關係的本命柱', () => {
    for (const { input, reading } of readings) {
      for (const hit of reading.hits) {
        expect(hit.pillars.length).toBeGreaterThan(0);
        expect(hit.pillars).not.toEqual(['年柱']);
        if (hit.kind === 'same-branch' || hit.kind === 'stem-combination') continue;
        for (const label of hit.pillars) {
          // 和流年同一個「未」的柱不是在跟流年起作用，不能算進來。
          expect(input.bazi.pillars.find((pillar) => pillar.label === label)?.branch).not.toBe('未');
        }
      }
    }
  });

  it('有紫微盤時，流年四化是丁年的太陰、天同、天機、巨門', () => {
    const withZiwei = readings.filter(({ reading }) => reading.ziwei);
    expect(withZiwei.length).toBeGreaterThan(40);
    for (const { reading } of withZiwei) {
      expect(reading.ziwei!.mutagens.map((item) => `${item.star}${item.type}`)).toEqual(['太陰祿', '天同權', '天機科', '巨門忌']);
      expect(reading.cross).toBeDefined();
    }
    // 交叉比對兩種結果都要出現，否則這一段就成了每個人都一樣的套話。
    expect(new Set(withZiwei.map(({ reading }) => reading.cross!.agrees))).toEqual(new Set([true, false]));
  });

  it('性別選「其他」排不出紫微，頁面要照樣能用', () => {
    const other = readings.find(({ profile }) => profile.gender === 'other');
    expect(other?.reading.ziwei).toBeUndefined();
    expect(other?.reading.cross).toBeUndefined();
    expect(other?.reading.keyword).toBeTruthy();
  });
});

describe('年度分享圖', () => {
  afterEach(() => vi.restoreAllMocks());

  function stubCanvas() {
    const placed: { text: string; y: number }[] = [];
    const context = {
      fillStyle: '', strokeStyle: '', lineWidth: 0, font: '', textAlign: '', textBaseline: '',
      createLinearGradient: () => ({ addColorStop: () => undefined }),
      createRadialGradient: () => ({ addColorStop: () => undefined }),
      fillRect: () => undefined, strokeRect: () => undefined,
      beginPath: () => undefined, closePath: () => undefined, moveTo: () => undefined, lineTo: () => undefined,
      arc: () => undefined, arcTo: () => undefined, rect: () => undefined, fill: () => undefined, stroke: () => undefined,
      save: () => undefined, restore: () => undefined, translate: () => undefined, scale: () => undefined,
      measureText: (text: string) => ({ width: [...text].length * 30 }),
      fillText: (text: string, _x: number, y: number) => { placed.push({ text, y }); },
    };
    const canvas = {
      width: 0, height: 0, getContext: () => context,
      toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(['x'], { type: 'image/png' })),
    } as unknown as HTMLCanvasElement;
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => (
      tag === 'canvas' ? canvas : ({ style: {} } as unknown as HTMLElement)
    )) as typeof document.createElement);
    return placed;
  }

  const base: YearShareData = {
    year: 2027, ganZhi: '丁未', animal: '羊', keyword: '扛起', categoryLabel: '丁火 · 我的官殺',
    ziweiPalace: '遷移宮', sharedDomain: '工作和責任', question: '這一年，你願意為哪一件事被綁住？',
  };

  it('沒勾選時圖上不出現使用者的生肖', async () => {
    const placed = stubCanvas();
    await renderYearShareImage(base);
    const all = placed.map((item) => item.text).join('|');
    expect(all).toContain('扛起');
    expect(all).not.toMatch(/太歲/);
  });

  it('勾選後才畫生肖與太歲', async () => {
    const placed = stubCanvas();
    await renderYearShareImage({ ...base, zodiac: { animal: '牛', taiSui: '沖太歲' } });
    expect(placed.map((item) => item.text).join('|')).toContain('生肖牛 · 沖太歲');
  });

  it('內容都排在頁腳之上', async () => {
    const placed = stubCanvas();
    await renderYearShareImage({ ...base, zodiac: { animal: '牛', taiSui: '沖太歲' } });
    const footerTop = shareFooterTop(1350);
    const brandIndex = placed.findIndex((item) => item.text === '萬象命書 FateVerse');
    const content = placed.slice(0, brandIndex);
    for (const item of content) expect(item.y, item.text).toBeLessThan(footerTop);
  });
});
