import { ArrowRight, CalendarHeart, Compass, Hourglass, Layers, Share2, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import BackToReportLink from '../components/common/BackToReportLink';
import Disclaimer from '../components/common/Disclaimer';
import {
  buildYearAhead, DOMAIN_LABELS, FEATURED_YEAR, lunarYearFacts, TAI_SUI_LABELS, taiSuiForAnimal, taiSuiReading, ZODIAC_ORDER,
} from '../engines/year-ahead-engine';
import { useFateStore } from '../store/useFateStore';
import { shareOrDownload } from '../utils/share-file';
import { renderYearShareImage } from '../utils/year-share-image';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** 「2027-02-06」→「2 月 6 日（六）」。用 UTC 解讀，避免時區把日期往前推一天。 */
function dayLabel(ymd: string): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${month} 月 ${day} 日（${WEEKDAYS[weekday]}）`;
}

/**
 * 年度運勢：農曆新年前後最多人想看命書的時候，給一頁「這一年」的說法。
 *
 * 沒有命盤也能用：十二生肖的太歲關係不需要任何資料，先讓人拿到東西。
 * 有命盤時才把八字流年、紫微流年和大運疊上去，再看三邊在哪裡對得上。
 */
export default function YearAheadPage() {
  const input = useFateStore((state) => state.reportInput);
  const profile = useFateStore((state) => state.profileInput);
  const facts = useMemo(() => lunarYearFacts(FEATURED_YEAR), []);
  const reading = useMemo(() => (input && profile ? buildYearAhead(input, profile, FEATURED_YEAR) : undefined), [input, profile]);
  const [picked, setPicked] = useState<string>(reading?.animal ?? facts.animal);
  const [includeZodiac, setIncludeZodiac] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState('');
  // 產生過的圖留一張預覽在頁面上：桌機走的是下載，沒有預覽就不知道存了什麼。
  const [previewUrl, setPreviewUrl] = useState('');
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const pickedKind = taiSuiForAnimal(picked, FEATURED_YEAR);
  const nextYear = facts.nextLunarNewYear.split('-').map(Number);

  const share = async () => {
    if (!reading || sharing) return;
    setSharing(true);
    setShareError('');
    try {
      const blob = await renderYearShareImage({
        year: facts.year,
        ganZhi: facts.ganZhi,
        animal: facts.animal,
        keyword: reading.keyword,
        categoryLabel: reading.categoryLabel.replace('你的', '我的'),
        ziweiPalace: reading.ziwei?.palace,
        sharedDomain: reading.cross?.agrees ? DOMAIN_LABELS[reading.domain] : undefined,
        question: reading.question,
        zodiac: includeZodiac ? { animal: reading.animal, taiSui: TAI_SUI_LABELS[reading.taiSui] } : undefined,
      });
      setPreviewUrl(URL.createObjectURL(blob));
      await shareOrDownload(blob, `fateverse-${facts.year}-${Date.now()}.png`, `我的 ${facts.year} ${facts.ganZhi}年｜萬象命書`);
    } catch (reason) {
      setShareError(reason instanceof Error ? reason.message : '產生分享圖失敗，請再試一次。');
    } finally {
      setSharing(false);
    }
  };

  return (
    <section className="page-container page-section">
      <BackToReportLink />
      <div className="mx-auto max-w-2xl text-center">
        <p className="eyebrow text-vermilion">Year of the Goat · {facts.year}</p>
        <h1 className="display-title mt-3">{facts.year} {facts.ganZhi}{facts.animal}年</h1>
        <p className="mx-auto mt-5 max-w-xl muted">
          把八字、紫微和生肖對這一年的說法放在一起看，看它們在哪裡碰在一起。這是看自己的一個角度，不是預言。
        </p>
      </div>

      {/* 曆法事實：一月、二月初出生的人最常被「到底算哪一年」搞混。 */}
      <div className="mx-auto mt-8 grid max-w-3xl grid-cols-3 gap-2 sm:gap-3">
        {[
          { label: '立春', value: dayLabel(facts.liChun), note: '八字從這天換成丁未年' },
          { label: '春節', value: dayLabel(facts.lunarNewYear), note: '生肖從這天換成羊' },
          { label: '元宵', value: dayLabel(facts.lantern), note: '正月十五' },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-gold/[0.16] bg-white/[0.03] px-2 py-3 text-center sm:px-4">
            <p className="text-xs text-mist">{item.label}</p>
            <p className="mt-1 font-serif text-[15px] font-semibold text-cream sm:text-lg">{item.value}</p>
            <p className="mt-0.5 text-[11px] leading-4 text-mist/80">{item.note}</p>
          </div>
        ))}
      </div>

      {reading ? (
        <>
          <article className="relative mx-auto mt-10 max-w-3xl overflow-hidden rounded-[2rem] border border-vermilion/40 bg-gradient-to-br from-[#3a0d12] via-[#1a0a14] to-[#0b1020] px-6 py-9 text-center sm:px-12 sm:py-12" aria-labelledby="year-keyword">
            <p className="text-sm text-mist">你的 {facts.year} 關鍵字</p>
            <h2 id="year-keyword" className="mt-2 font-serif text-7xl font-black text-cream sm:text-8xl">{reading.keyword}</h2>
            <span className="mt-4 inline-block rounded-full border border-gold/30 bg-gold/[0.08] px-3 py-1 text-xs text-gold">{reading.categoryLabel}</span>
            <p className="mx-auto mt-6 max-w-xl leading-8 text-cream">{reading.reading}</p>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-mist">{reading.matchReading}</p>
            <div className="mt-8 grid gap-4 text-left sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-5">
                <span className="text-xs font-semibold tracking-wider text-gold">這一年的一件事</span>
                <p className="mt-2 leading-7 text-cream">{reading.action}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-5">
                <span className="text-xs font-semibold tracking-wider text-gold">留給自己的問題</span>
                <p className="mt-2 leading-7 text-cream">{reading.question}</p>
              </div>
            </div>
          </article>

          <div className="mx-auto mt-6 grid max-w-3xl gap-6 lg:grid-cols-2">
            <article className="glass-card p-6">
              <h2 className="flex items-center gap-2.5 font-serif text-lg font-semibold text-cream"><Compass className="text-gold" size={19} />八字：流年碰到你的哪一柱</h2>
              <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-sm leading-7 text-mist">
                <span className="mr-2 rounded-full bg-gold/10 px-2 py-0.5 text-[11px] text-gold">年柱 · 屬{reading.animal} · {TAI_SUI_LABELS[reading.taiSui]}</span>{reading.taiSuiReading}
              </p>
              {reading.hits.length ? (
                <ul className="mt-3 space-y-3">
                  {reading.hits.map((hit) => (
                    <li key={`${hit.kind}-${hit.pillars.join('')}`} className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-sm leading-7 text-mist">
                      <span className="mr-2 rounded-full bg-gold/10 px-2 py-0.5 text-[11px] text-gold">{hit.label}</span>{hit.reading}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm leading-7 text-mist">流年和你的月柱、日柱、時柱之間沒有刑沖合害。八字這邊的重點在上面那個關鍵字。</p>
              )}
              {reading.luck && <p className="mt-4 border-t border-white/[0.06] pt-4 text-sm leading-7 text-mist">{reading.luck.reading}</p>}
            </article>

            <article className="glass-card p-6">
              <h2 className="flex items-center gap-2.5 font-serif text-lg font-semibold text-cream"><Sparkles className="text-gold" size={19} />紫微：流年命宮與四化</h2>
              {reading.ziwei ? (
                <div className="mt-4 space-y-3 text-sm leading-7 text-mist">
                  <p className="text-cream">{reading.ziwei.reading}</p>
                  {reading.ziwei.luReading && <p>{reading.ziwei.luReading}</p>}
                  {reading.ziwei.jiReading && <p>{reading.ziwei.jiReading}</p>}
                  <p className="text-xs text-mist/70">丁年四化：{reading.ziwei.mutagens.map((item) => `${item.star}化${item.type}`).join('、')}</p>
                </div>
              ) : (
                <p className="mt-4 text-sm leading-7 text-mist">紫微斗數要選男或女才排得出來。到「換一組資料」補上性別，這裡就會出現流年命宮。</p>
              )}
            </article>
          </div>

          {reading.cross && (
            <article className={`mx-auto mt-6 max-w-3xl rounded-3xl border p-6 ${reading.cross.agrees ? 'border-gold/40 bg-gold/[0.07]' : 'border-white/10 bg-white/[0.03]'}`}>
              <h2 className="flex items-center gap-2.5 font-serif text-lg font-semibold text-cream"><Layers className="text-gold" size={19} />{reading.cross.agrees ? '兩套系統對上了' : '兩套系統各說一邊'}</h2>
              <p className="mt-3 leading-7 text-mist">{reading.cross.reading}</p>
            </article>
          )}

          {shareError && <p className="mx-auto mt-6 max-w-md rounded-xl border border-rose-200/20 bg-rose-200/[0.08] p-3 text-sm text-rose-100" role="alert">{shareError}</p>}
          <div className="mx-auto mt-8 max-w-md rounded-2xl border border-gold/[0.16] bg-white/[0.03] p-4">
            <label className="flex items-start gap-2.5 text-sm leading-6 text-cream">
              <input type="checkbox" className="mt-1 size-4 shrink-0 accent-gold" checked={includeZodiac} onChange={(event) => setIncludeZodiac(event.target.checked)} />
              <span>也把生肖和太歲放進圖裡</span>
            </label>
            <p className="mt-1.5 pl-6.5 text-[11px] leading-5 text-mist/80">生肖加上你的長相，別人大概猜得出你幾年次。不勾的話，圖上只有關鍵字、紫微流年和那個問題。</p>
          </div>
          <div className="mx-auto mt-4 flex max-w-3xl flex-wrap justify-center gap-3">
            <button className="btn-primary" type="button" disabled={sharing} onClick={() => void share()}><Share2 size={17} />{sharing ? '產生中…' : `分享我的 ${facts.year}`}</button>
            <Link className="btn-secondary" to="/capsule"><Hourglass size={17} />寫一顆一年後打開的時間膠囊</Link>
          </div>
          {previewUrl && (
            <figure className="mx-auto mt-5 max-w-[16rem]">
              <img src={previewUrl} alt={`我的 ${facts.year} 分享圖預覽`} className="w-full rounded-2xl border border-gold/20" />
              <figcaption className="mt-2 text-center text-[11px] text-mist/70">剛剛產生的圖。手機上可以長按存下來。</figcaption>
            </figure>
          )}
          <p className="mx-auto mt-3 max-w-md text-center text-xs leading-6 text-mist/80">
            把「{reading.question}」的答案寫進去，{nextYear[0]} 年 {nextYear[1]} 月 {nextYear[2]} 日春節前後打開，對照這一年過得怎樣。
          </p>
        </>
      ) : (
        <div className="mx-auto mt-10 max-w-2xl rounded-3xl border border-vermilion/40 bg-gradient-to-br from-[#3a0d12]/80 to-transparent p-7 text-center">
          <CalendarHeart className="mx-auto text-gold" size={28} />
          <h2 className="mt-3 font-serif text-2xl font-bold text-cream">看你自己的 {facts.year}</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-mist">輸入生日之後，這裡會用你的八字和紫微排出這一年的關鍵字，再看兩套系統有沒有指向同一件事，還能存成一張圖分享。</p>
          <Link className="btn-primary mt-6" to="/profile">輸入生日開始 <ArrowRight size={17} /></Link>
        </div>
      )}

      {/* 太歲：不用任何資料就能看，也能幫家人看。 */}
      <section className="mx-auto mt-12 max-w-3xl" aria-labelledby="tai-sui-title">
        <h2 id="tai-sui-title" className="font-serif text-xl font-bold text-cream">十二生肖和{facts.ganZhi}年</h2>
        <p className="mt-2 text-sm leading-7 text-mist">點一個生肖，看它和今年的未土是什麼關係。{reading ? '也可以幫家人看。' : '不用輸入任何資料。'}</p>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="選擇生肖">
          {ZODIAC_ORDER.map((animal) => {
            const kind = taiSuiForAnimal(animal, FEATURED_YEAR);
            return (
              <button key={animal} type="button" onClick={() => setPicked(animal)} className={`chip ${picked === animal ? 'chip-active' : ''}`} aria-pressed={picked === animal}>
                {animal}
                {kind !== 'none' && <span className="text-[11px] text-gold">{TAI_SUI_LABELS[kind].replace('太歲', '')}</span>}
              </button>
            );
          })}
        </div>
        <div className="mt-4 rounded-2xl border border-gold/20 bg-white/[0.03] p-5" aria-live="polite">
          <p className="font-serif text-lg font-semibold text-cream">屬{picked}：{TAI_SUI_LABELS[pickedKind]}</p>
          <p className="mt-2 text-sm leading-7 text-mist">{taiSuiReading(pickedKind)}</p>
        </div>
        <p className="mt-3 text-xs leading-6 text-mist/70">
          生肖以春節換年，一月和二月初出生的人先確認自己屬哪一年。各家對「刑太歲」的算法不同，這裡的三刑要丑、未、戌三支湊齊才算，所以屬狗的只列相破。
        </p>
      </section>

      <div className="mx-auto mt-10 max-w-3xl"><Disclaimer /></div>
    </section>
  );
}
