import { FEATURED_YEAR, lunarYearFacts, type LunarYearFacts } from '../utils/lunar-year';
import { analyzeDayMaster, calculateYearFortunes, yearGanZhi, type TenGodCategory, type YearFortune } from './bazi-analysis-engine';
import { calculateBaziRelations } from './bazi-relations-engine';
import { stemToElement, branchToElement } from './five-elements-engine';
import { calculateZiwei } from './ziwei-engine';
import { getZodiacResult } from './zodiac-engine';
import { ELEMENT_LABELS } from '../utils/constants';
import type { BaziPillar, BaziRelation, FateReportInput, ProfileInput, ZiweiResult } from '../types/fate';

/**
 * 年度運勢：把「同一年」在八字、紫微、生肖三邊的說法放在一起。
 *
 * 這個檔案只做組合，不做任何新的命理計算：
 * - 流年十神與喜忌：calculateYearFortunes（八字分頁本來就在用）
 * - 流年地支和本命四柱的刑沖合害：calculateBaziRelations
 * - 紫微流年命宮與四化：calculateZiwei 換一個目標日期
 * - 春節、立春：lunar-javascript
 *
 * 純函式、決定論，不用亂數；同一張盤、同一年永遠得到同一份結果。
 */

export { FEATURED_YEAR, isNewYearSeason, lunarYearFacts, type LunarYearFacts } from '../utils/lunar-year';

/** 一年裡大家最常拿來對照的那幾件事，用同一組分類，交叉比對才對得上。 */
export type LifeDomain = 'self' | 'peers' | 'partner' | 'output' | 'money' | 'body' | 'travel' | 'work' | 'home' | 'mind' | 'learning';

export const DOMAIN_LABELS: Record<LifeDomain, string> = {
  self: '你自己',
  peers: '同輩和朋友',
  partner: '伴侶和感情',
  output: '作品、表達和子女',
  money: '錢和收入',
  body: '身體和作息',
  travel: '外出和變動',
  work: '工作和責任',
  home: '家和居住',
  mind: '心情和興趣',
  learning: '長輩、學習和文書',
};

const CATEGORY_DOMAIN: Record<TenGodCategory, LifeDomain> = {
  比劫: 'peers',
  印星: 'learning',
  食傷: 'output',
  財星: 'money',
  官殺: 'work',
};

/** 紫微十二宮對到同一組分類。iztro 的宮名除了命宮都不帶「宮」字。 */
const PALACE_DOMAIN: Record<string, LifeDomain> = {
  命宮: 'self',
  兄弟: 'peers',
  夫妻: 'partner',
  子女: 'output',
  財帛: 'money',
  疾厄: 'body',
  遷移: 'travel',
  僕役: 'peers',
  交友: 'peers',
  官祿: 'work',
  田宅: 'home',
  福德: 'mind',
  父母: 'learning',
};

export function palaceLabel(name: string): string {
  return name.endsWith('宮') ? name : `${name}宮`;
}

interface CategoryCopy {
  keyword: string;
  reading: string;
  action: string;
  question: string;
}

/**
 * 依流年天干對日主的十神分類。文案以 2027 丁火寫成，換年時要一起改。
 * 寫法照 docs/voice.md：現在式、不用限定詞、每段至多三句。
 */
const CATEGORY_COPY: Record<TenGodCategory, CategoryCopy> = {
  比劫: {
    keyword: '並肩',
    reading: '丁火和你的日主同屬火，八字叫比劫。這一年的題目是身邊那些跟你做同一件事的人，同一個人是對手還是隊友，看你先伸手還是先防備。',
    action: '挑一件你一直自己扛的事，春節前找一個同輩一起做。',
    question: '這一年，你想跟誰站在同一邊？',
  },
  印星: {
    keyword: '扎根',
    reading: '丁火生你的土日主，八字叫印星。這一年的題目是補底子：課程、證照、長輩給的意見，都落在這一塊。',
    action: '把一門想學很久的課報名下去，開課日寫進行事曆。',
    question: '有哪件事，你一直在等準備好了才做？',
  },
  食傷: {
    keyword: '出手',
    reading: '你的木日主生出流年的丁火，八字叫食傷。這一年的題目是把腦子裡的東西做出來給人看，作品、發表、開口爭取都算。',
    action: '訂一個日期，在那天之前把一件作品拿給至少三個人看。',
    question: '你有什麼東西做好了，卻一直沒拿出來？',
  },
  財星: {
    keyword: '收成',
    reading: '你的水日主剋流年的丁火，八字叫財星。這一年的題目是把力氣換成看得見的成果：報酬、成交、能算進帳本的東西。',
    action: '挑一項你最想換成收入的能力，春節前寫下它的第一個報價。',
    question: '去年做的事裡，哪一件值得收錢卻沒收？',
  },
  官殺: {
    keyword: '扛起',
    reading: '流年的丁火剋你的金日主，八字叫官殺。這一年的題目是責任和規則：新的職位、考核、別人要你交出來的東西。',
    action: '寫下今年非扛不可的那件事，旁邊再寫一件你決定放掉的事。',
    question: '這一年，你願意為哪一件事被綁住？',
  },
};

const MATCH_COPY: Record<YearFortune['match'], string> = {
  favorable: '丁火剛好是你的喜用五行，這個題目做起來比平常順手。',
  unfavorable: '丁火是你命裡用起來吃力的五行，同樣的事要多花一點力氣，行程表記得留白。',
  neutral: '丁火跟你的喜忌沒有直接關係，這個題目走得多遠，看你自己怎麼排。',
};

const PILLAR_AREA: Record<string, string> = {
  年柱: '家族、長輩和大環境',
  月柱: '工作環境和父母',
  日柱: '你自己和伴侶',
  時柱: '子女、晚輩和長期計畫',
};

/** 流年和本命某一柱之間的一組傳統關係。 */
export interface YearPillarHit {
  kind: BaziRelation['kind'] | 'same-branch';
  label: string;
  /** 被牽動的本命柱，例如「日柱」。 */
  pillars: string[];
  reading: string;
}

/** 生肖和流年地支的關係，民間叫「犯太歲」那一套。 */
export type TaiSuiKind = 'same' | 'clash' | 'punishment' | 'harm' | 'break' | 'harmony' | 'none';

export const TAI_SUI_LABELS: Record<TaiSuiKind, string> = {
  same: '值太歲',
  clash: '沖太歲',
  punishment: '刑太歲',
  harm: '害太歲',
  break: '破太歲',
  harmony: '合太歲',
  none: '不犯太歲',
};

const TAI_SUI_READING: Record<TaiSuiKind, string> = {
  same: '今年是你的本命年。傳統講法是這一年的變動直接落在自己身上，重大決定前多找一個人商量。',
  clash: '你的生肖和流年正面相沖。傳統上這叫沖太歲，講的是環境推著你動，搬家、換工作的時程表訂寬一點。',
  punishment: '你的生肖和流年相刑。摩擦點在規則和細節，簽約、談條件時把話寫成文字。',
  harm: '你的生肖和流年相害。不順的地方不在檯面上，是小誤會慢慢累積，覺得哪裡怪就當天問清楚。',
  break: '你的生肖和流年相破。已經談好的事今年會被翻出來重談，先把舊的約定找出來看一遍。',
  harmony: '你的生肖和流年六合。今年有人主動靠過來，對方開口時先聽完再決定。',
  none: '你的生肖和流年之間沒有沖、刑、害、破，也沒有六合。這一年生肖這邊沒有特別的題目，重心看八字和紫微怎麼說。',
};

const RELATION_TO_TAI_SUI: Partial<Record<BaziRelation['kind'], TaiSuiKind>> = {
  'branch-clash': 'clash',
  'branch-punishment': 'punishment',
  'branch-harm': 'harm',
  'branch-break': 'break',
  'branch-six-harmony': 'harmony',
};

/** 同一個生肖同時碰到好幾種關係時，取最常被拿出來講的那一個。 */
const TAI_SUI_PRIORITY: TaiSuiKind[] = ['same', 'clash', 'punishment', 'harm', 'break', 'harmony'];

/** 最小可用的柱：calculateBaziRelations 只看 label、stem、branch。 */
function pseudoPillar(label: string, stem: string, branch: string): BaziPillar {
  return {
    label, value: `${stem}${branch}`, stem, branch,
    stemElement: stemToElement(stem), branchElement: branchToElement(branch),
    naYin: '', tenGod: '', hiddenStems: [], hiddenTenGods: [], hiddenStemWeights: [], lifeStage: '', xunKong: '',
  };
}

const YEAR_LABEL = '流年';

interface YearRelation {
  relation: BaziRelation;
  /** 和流年發生關係的本命柱。和流年同字的柱不算（它是在跟別的柱起作用，不是跟流年）。 */
  natal: BaziPillar[];
}

function hitsAgainst(natal: BaziPillar[], year: number): YearRelation[] {
  const ganZhi = yearGanZhi(year);
  const yearPillar = pseudoPillar(YEAR_LABEL, ganZhi[0], ganZhi[1]);
  return calculateBaziRelations([...natal, yearPillar]).flatMap((relation) => {
    if (!relation.pillarLabels.includes(YEAR_LABEL)) return [];
    const field = relation.kind === 'stem-combination' ? 'stem' : 'branch';
    const own = field === 'stem' ? yearPillar.stem : yearPillar.branch;
    const partners = natal.filter((pillar) => pillar[field] !== own && relation.members.includes(pillar[field]));
    return partners.length ? [{ relation, natal: partners }] : [];
  });
}

/** 只用生肖判斷和流年的關係，不需要出生資料。 */
export function taiSuiForAnimal(animal: string, year = FEATURED_YEAR): TaiSuiKind {
  const branch = getZodiacResult(animal).branch;
  const yearBranch = yearGanZhi(year)[1];
  if (branch === yearBranch) return 'same';
  const kinds = hitsAgainst([pseudoPillar('年柱', '甲', branch)], year)
    .map(({ relation }) => RELATION_TO_TAI_SUI[relation.kind])
    .filter((kind): kind is TaiSuiKind => Boolean(kind));
  return TAI_SUI_PRIORITY.find((kind) => kinds.includes(kind)) ?? 'none';
}

export function taiSuiReading(kind: TaiSuiKind): string {
  return TAI_SUI_READING[kind];
}

export const ZODIAC_ORDER = ['鼠', '牛', '虎', '兔', '龍', '蛇', '馬', '羊', '猴', '雞', '狗', '豬'] as const;

function areaOf(labels: string[]): string {
  return labels.map((label) => PILLAR_AREA[label] ?? label).join('、');
}

function hitReading({ relation, natal }: YearRelation, ganZhi: string): string {
  const pillars = natal.map((pillar) => pillar.label);
  const area = areaOf(pillars);
  const branch = ganZhi[1];
  const where = `你${pillars.join('、')}的${[...new Set(natal.map((pillar) => pillar.branch))].join('、')}`;
  switch (relation.kind) {
    case 'stem-combination':
      return `流年的${ganZhi[0]}和你${pillars.join('、')}的${natal[0].stem}相合。${area}這一塊今年被人拉著走，邀約比平常多，答應之前先排好優先順序。`;
    case 'branch-clash':
      return `流年的${branch}和${where}相沖。${area}這一塊今年被推著動，要在這裡做決定的話，給自己多留一個月的緩衝。`;
    case 'branch-punishment':
      return `流年的${branch}和${where}相刑。${area}這一塊的摩擦點在規則和細節，談條件時把話寫成文字。`;
    case 'branch-harm':
      return `流年的${branch}和${where}相害。${area}這一塊的不順不在檯面上，是小誤會慢慢累積，覺得哪裡怪就當天問清楚。`;
    case 'branch-break':
      return `流年的${branch}和${where}相破。${area}這一塊，談好的事今年會被翻出來重談，先把舊約定找出來看一遍。`;
    case 'branch-six-harmony':
      return `流年的${branch}和${where}六合。${area}這一塊今年有人主動靠過來，對方開口時先聽完再決定。`;
    case 'branch-three-harmony':
    case 'branch-three-meeting':
      return `流年的${branch}補齊了${where}的${relation.label}。${area}在今年連成一線，動其中一塊會牽到另一塊。`;
    default:
      return `流年的${branch}和${where}有${relation.label}。${area}是今年被牽動的地方。`;
  }
}

export interface ZiweiYearReading {
  /** 流年命宮落在本命哪一宮（含「宮」字）。 */
  palace: string;
  domain?: LifeDomain;
  reading: string;
  /** 化祿、化忌各落在本命哪一宮。 */
  mutagens: { type: '祿' | '權' | '科' | '忌'; star: string; palace?: string; domain?: LifeDomain }[];
  luReading?: string;
  jiReading?: string;
}

function findStarPalace(ziwei: ZiweiResult, star: string): string | undefined {
  const palace = ziwei.palaces.find((item) => [...item.majorStars, ...item.minorStars].some((entry) => entry.name === star));
  return palace?.name;
}

function ziweiYear(profile: Pick<ProfileInput, 'birthDate' | 'birthTime' | 'gender'>, natal: ZiweiResult | undefined, year: number): ZiweiYearReading | undefined {
  if (!natal) return undefined;
  // 流年以農曆年為準，取那一年的年中，避開春節前後的邊界。
  const result = calculateZiwei(profile, `${year}-07-01`, natal.settings);
  if (!result) return undefined;
  const yearly = result.currentHoroscope.yearly;
  const palaceName = yearly.palaceName;
  const domain = PALACE_DOMAIN[palaceName];
  const mutagens = yearly.mutagens.map((item) => {
    const palace = findStarPalace(result, item.star);
    return { type: item.type, star: item.star, palace: palace ? palaceLabel(palace) : undefined, domain: palace ? PALACE_DOMAIN[palace] : undefined };
  });
  const lu = mutagens.find((item) => item.type === '祿');
  const ji = mutagens.find((item) => item.type === '忌');
  return {
    palace: palaceLabel(palaceName),
    domain,
    reading: `紫微的流年命宮落在你本命的${palaceLabel(palaceName)}。${domain ? `今年你最常拿出來想的，是${DOMAIN_LABELS[domain]}。` : ''}`,
    mutagens,
    luReading: lu?.palace && lu.domain
      ? `化祿的${lu.star}在你的${lu.palace}，${DOMAIN_LABELS[lu.domain]}是今年資源多、做起來順的地方。`
      : undefined,
    jiReading: ji?.palace && ji.domain
      ? `化忌的${ji.star}在你的${ji.palace}，${DOMAIN_LABELS[ji.domain]}這一塊今年會卡。口頭講好的事，補一則文字訊息。`
      : undefined,
  };
}

export interface LuckCycleNote {
  ganZhi: string;
  reading: string;
  switching: boolean;
}

function luckCycleNote(input: FateReportInput, year: number): LuckCycleNote | undefined {
  const cycles = input.bazi.luckCycles ?? [];
  const index = cycles.findIndex((cycle) => year >= cycle.startYear && year <= cycle.endYear);
  if (index < 0) return undefined;
  const current = cycles[index];
  const previous = cycles[index - 1];
  const next = cycles[index + 1];
  if (current.startYear === year && previous) {
    return { ganZhi: current.ganZhi, switching: true, reading: `${year} 年你剛好換大運，從${previous.ganZhi}換到${current.ganZhi}。換柱那一年，回頭檢查現在的節奏還合不合用。` };
  }
  if (current.endYear === year && next) {
    return { ganZhi: current.ganZhi, switching: true, reading: `${current.ganZhi}大運走到最後一年，${year + 1} 年換成${next.ganZhi}。這十年開的頭，今年收尾。` };
  }
  return { ganZhi: current.ganZhi, switching: false, reading: `你這十年走${current.ganZhi}大運，${year} 年是其中第 ${year - current.startYear + 1} 年。` };
}

export interface CrossCheck {
  agrees: boolean;
  reading: string;
}

function crossCheck(baziDomain: LifeDomain, ziwei: ZiweiYearReading | undefined): CrossCheck | undefined {
  if (!ziwei?.domain) return undefined;
  const ziweiDomains = [ziwei.domain, ...ziwei.mutagens.filter((item) => item.type === '祿' || item.type === '忌').map((item) => item.domain)];
  if (ziweiDomains.includes(baziDomain)) {
    return {
      agrees: true,
      reading: `八字和紫微在這一年指向同一塊：${DOMAIN_LABELS[baziDomain]}。兩套算法用的是不同的規則，碰在同一處的地方最值得多看一眼。`,
    };
  }
  return {
    agrees: false,
    reading: `八字說你這一年的重心在${DOMAIN_LABELS[baziDomain]}，紫微說在${DOMAIN_LABELS[ziwei.domain]}。兩邊沒有對上，就當成同一年的兩條線，各自排一件事。`,
  };
}

export interface YearAheadReading {
  facts: LunarYearFacts;
  keyword: string;
  category: TenGodCategory;
  match: YearFortune['match'];
  /** 例如「丁火 · 你的官殺」。 */
  categoryLabel: string;
  domain: LifeDomain;
  reading: string;
  matchReading: string;
  action: string;
  question: string;
  hits: YearPillarHit[];
  animal: string;
  taiSui: TaiSuiKind;
  taiSuiReading: string;
  luck?: LuckCycleNote;
  ziwei?: ZiweiYearReading;
  cross?: CrossCheck;
}

export function buildYearAhead(
  input: FateReportInput,
  profile: Pick<ProfileInput, 'birthDate' | 'birthTime' | 'gender'>,
  year = FEATURED_YEAR,
): YearAheadReading {
  const facts = lunarYearFacts(year);
  const analysis = analyzeDayMaster(input.bazi);
  const [fortune] = calculateYearFortunes(input.bazi, analysis, year, 1);
  const copy = CATEGORY_COPY[fortune.category];
  const domain = CATEGORY_DOMAIN[fortune.category];
  const natal = input.bazi.pillars;

  // 只牽到年柱的那幾組，下面「太歲」那一段已經講了，不重複。
  const hits: YearPillarHit[] = hitsAgainst(natal, year)
    .filter((item) => item.natal.some((pillar) => pillar.label !== '年柱'))
    .map((item) => ({
      kind: item.relation.kind,
      label: item.relation.label,
      pillars: item.natal.map((pillar) => pillar.label),
      reading: hitReading(item, fortune.ganZhi),
    }));
  // calculateBaziRelations 不處理「同一個地支」（伏吟），本命年要自己補上。
  // 年柱同支就是本命年，太歲那一段會講，這裡只補其他三柱。
  natal.filter((pillar) => pillar.label !== '年柱' && pillar.branch === fortune.ganZhi[1]).forEach((pillar) => {
    hits.unshift({
      kind: 'same-branch',
      label: '同支',
      pillars: [pillar.label],
      reading: `你的${pillar.label}也是${pillar.branch}，和流年同一個地支。${PILLAR_AREA[pillar.label] ?? pillar.label}這一塊的舊題目今年再回來一次，上次怎麼處理的，先回頭想一遍。`,
    });
  });

  const animal = input.zodiac.animal;
  const taiSui = taiSuiForAnimal(animal, year);
  const ziwei = ziweiYear(profile, input.ziwei, year);

  return {
    facts,
    keyword: copy.keyword,
    category: fortune.category,
    match: fortune.match,
    categoryLabel: `${fortune.ganZhi[0]}${ELEMENT_LABELS[fortune.stemElement]} · 你的${fortune.category}`,
    domain,
    reading: copy.reading,
    matchReading: MATCH_COPY[fortune.match],
    action: copy.action,
    question: copy.question,
    hits,
    animal,
    taiSui,
    taiSuiReading: TAI_SUI_READING[taiSui],
    luck: luckCycleNote(input, year),
    ziwei,
    cross: crossCheck(domain, ziwei),
  };
}

/** 給分享圖和測試用：所有會被畫出來或顯示的解讀句。 */
export function yearAheadTexts(reading: YearAheadReading): string[] {
  return [
    reading.reading, reading.matchReading, reading.action, reading.question, reading.taiSuiReading,
    ...reading.hits.map((hit) => hit.reading),
    reading.luck?.reading, reading.ziwei?.reading, reading.ziwei?.luReading, reading.ziwei?.jiReading, reading.cross?.reading,
  ].filter((text): text is string => Boolean(text));
}
