import { Lunar } from 'lunar-javascript';

/**
 * 農曆年的曆法事實，和首頁的春節入口。
 *
 * 從 year-ahead-engine 拆出來，是因為首頁只需要「現在是不是年節檔期」：
 * 那支引擎會帶進紫微（iztro），首頁不該為了一條入口去載它。
 */

/** 這次上線主打的年份。頁面與分享圖都從這裡取，換年時只改這一行。 */
export const FEATURED_YEAR = 2027;

export interface LunarYearFacts {
  year: number;
  ganZhi: string;
  animal: string;
  /** 正月初一（YYYY-MM-DD）。生肖從這天換。 */
  lunarNewYear: string;
  /** 立春（YYYY-MM-DD）。八字的年柱從這天換。 */
  liChun: string;
  /** 正月十五。 */
  lantern: string;
  /** 下一個正月初一，也就是這個生肖年的最後一天的隔天。 */
  nextLunarNewYear: string;
}

export function lunarYearFacts(year: number): LunarYearFacts {
  const first = Lunar.fromYmd(year, 1, 1);
  return {
    year,
    ganZhi: first.getYearInGanZhi(),
    animal: first.getYearShengXiao(),
    lunarNewYear: first.getSolar().toYmd(),
    liChun: first.getJieQiTable()['立春'].toYmd(),
    lantern: Lunar.fromYmd(year, 1, 15).getSolar().toYmd(),
    nextLunarNewYear: Lunar.fromYmd(year + 1, 1, 1).getSolar().toYmd(),
  };
}

/**
 * 首頁要不要掛年度入口：前一年 12 月 1 日起到元宵（含）為止。
 * 過了元宵入口收回實驗室，頁面本身一直都在。
 */
export function isNewYearSeason(now: Date, year = FEATURED_YEAR): boolean {
  const [ly, lm, ld] = lunarYearFacts(year).lantern.split('-').map(Number);
  const start = new Date(year - 1, 11, 1);
  const end = new Date(ly, lm - 1, ld + 1);
  return now >= start && now < end;
}

