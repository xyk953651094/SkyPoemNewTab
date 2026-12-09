import {DayContext, SeasonKey, XunKey} from "./ChineseCalendar";
import phraseData from "./greetPhrases.json";

const SHICHEN_GREETINGS = [
    "子正时", "丑初时", "丑正时", "寅初时", "寅正时", "卯初时",
    "卯正时", "辰初时", "辰正时", "巳初时", "巳正时", "午初时",
    "午正时", "未初时", "未正时", "申初时", "申正时", "酉初时",
    "酉正时", "戌初时", "戌正时", "亥初时", "亥正时", "子初时",
];

// 时间段配置（仅用于图标）
const TIME_PERIODS = [
    { start: 0,  end: 6,  icon: "bi bi-moon-stars" },
    { start: 6,  end: 11, icon: "bi bi-sunrise" },
    { start: 11, end: 13, icon: "bi bi-sun" },
    { start: 13, end: 17, icon: "bi bi-sunset" },
    { start: 17, end: 18, icon: "bi bi-sunset" },
    { start: 18, end: 24, icon: "bi bi-moon-stars" },
];

export interface GreetInfo {
    icon: string;
    greet: string;
}

// 获取当前时间段的问候信息
export function getGreetInfo(): GreetInfo {
    const hour = new Date().getHours();
    const period = TIME_PERIODS.find(p => hour >= p.start && hour < p.end);

    return {
        icon: period?.icon ?? "",
        greet: SHICHEN_GREETINGS[hour] ?? "您好",
    };
}

// 四字词语配置
type PhraseStyle = "daily" | "literary";

// 三个池：季节（当季可用）、通用（全年可用）、旬（当旬十天窗口内可用）
type PhrasePool = "general" | "season" | "xun";

interface GreetPhrase {
    text: string;
    style: PhraseStyle;
    pool: PhrasePool;
    season?: SeasonKey;
    xun?: XunKey;
    source?: string;
}

const PHRASES = phraseData as GreetPhrase[];

// 季节最「懂今天」所以给到一半，旬的窗口最短、给到零头即可
const POOL_WEIGHTS: Record<PhrasePool, number> = {season: 50, general: 30, xun: 20};
const POOL_ORDER: PhrasePool[] = ["season", "general", "xun"];

// 逐日 +1 的日期种子：同一天恒定，且池内下标逐日前移一格，相邻两天绝不撞词
function dateSeed(param: Date): number {
    return param.getFullYear() * 372 + (param.getMonth() + 1) * 31 + param.getDate();
}

// 抽池不能直接用 dateSeed：它每天只加一，会连着几十天落在同一个权重区间，得先把序列打散
function scramble(param: number): number {
    let hash = Math.imul(param, 0x9E3779B1);
    hash ^= hash >>> 15;
    hash = Math.imul(hash, 0x85EBCA6B);
    hash ^= hash >>> 13;
    return hash >>> 0;
}

export function pickGreetPhrase(ctx: DayContext, style: PhraseStyle, param: Date = new Date()): GreetPhrase {
    const seed = dateSeed(param);

    // 限定条件是「入场资格」而非权重：季节词只在当季、旬词只在当旬参与抽签，空池自动退出
    const eligible = POOL_ORDER.map(pool => ({
        pool,
        list: PHRASES.filter(item => item.style === style
            && item.pool === pool
            && (!item.season || item.season === ctx.term.season)
            && (!item.xun || item.xun === ctx.xun)),
    })).filter(group => group.list.length > 0);

    const total = eligible.reduce((sum, group) => sum + POOL_WEIGHTS[group.pool], 0);
    let roll = scramble(seed) % total;
    for (const group of eligible) {
        roll -= POOL_WEIGHTS[group.pool];
        if (roll < 0) return group.list[seed % group.list.length];
    }

    // 通用池永不为空，走到这里说明词库被改坏了
    return {text: style === "literary" ? "此心安处" : "来日可期", style, pool: "general"};
}
