import { getTalkBeat, getTalkText } from './Conversations.ts';
import type { DiaryNight, DiaryVisit, LanguageId, NightEventId, RequestedDish } from '../types/game.ts';

/**
 * Nhật ký của quán: cuối đêm ghi lại ai đã ghé, ăn gì, kể gì.
 * Chỉ lưu số liệu gọn; câu chữ được viết lại theo ngôn ngữ đang chọn.
 */
export const DIARY_MAX_NIGHTS = 24;
export const DIARY_NOTE_MAX = 120;

export const DIARY_GUESTS: readonly string[] = [
  'guard_minh',
  'student_linh',
  'driver_tuan',
  'musician_khoa',
  'grandma_sau',
  'office_ha',
  'chef_kenji',
  'streamer_miu'
];

const SHORT_NAME_VI: readonly string[] = [
  'chú Minh',
  'Linh',
  'anh Tuấn',
  'anh Khoa',
  'bà Sáu',
  'chị Hà',
  'ông Kenji',
  'Miu'
];
const SHORT_NAME_EN: readonly string[] = ['Minh', 'Linh', 'Tuấn', 'Khoa', 'Mrs Sáu', 'Hà', 'Kenji', 'Miu'];

const DISH_IDS: readonly string[] = [
  'pho',
  'ramen',
  'glass',
  'pork_skewer',
  'beef_mushroom',
  'garlic_bread',
  'crispy_chicken',
  'golden_gyoza',
  'potato_wedges',
  'peach_tea',
  'brown_sugar_milk',
  'berry_mint_soda',
  'kumquat_honey'
];
const DISH_VI: readonly string[] = [
  'ăn phở',
  'ăn ramen',
  'ăn miến',
  'ăn thịt xiên',
  'ăn bò cuộn nấm',
  'ăn bánh mì bơ tỏi',
  'ăn gà giòn',
  'ăn há cảo',
  'ăn khoai chiên',
  'uống trà đào',
  'uống trà sữa',
  'uống soda việt quất',
  'uống trà tắc'
];
const DISH_EN: readonly string[] = [
  'had pho',
  'had ramen',
  'had glass noodles',
  'had pork skewers',
  'had beef and mushroom rolls',
  'had garlic bread',
  'had fried chicken',
  'had dumplings',
  'had potato wedges',
  'had peach tea',
  'had milk tea',
  'had a blueberry soda',
  'had kumquat tea'
];

const WEATHER_VI: Record<NightEventId, readonly string[]> = {
  cozy_regular: ['Mưa lất phất, khách vừa đủ.', 'Tối nay yên. Nghe được cả tiếng nước sôi.'],
  rainstorm_special: ['Mưa lớn từ đầu tối, nước ngập tới bậc thềm.', 'Mưa trắng hẻm. Ai vô quán cũng ướt vai.'],
  weekend_crowd: ['Cuối tuần, ai cũng gọi nhiều món.', 'Cuối tuần nên đông, đứng không kịp thở.'],
  lantern_festival: ['Rằm, cả hẻm treo đèn.', 'Đêm rằm. Trước cửa nhà nào cũng có đèn.']
};
const WEATHER_EN: Record<NightEventId, readonly string[]> = {
  cozy_regular: ['Light rain, just enough guests.', 'A quiet one. I could hear the water boil.'],
  rainstorm_special: ['Heavy rain from early on, water up to the step.', 'It poured. Everyone came in with wet shoulders.'],
  weekend_crowd: ['Weekend. Everyone ordered more than one thing.', 'Weekend crowd. No time to breathe.'],
  lantern_festival: ['Full moon. The whole alley put lanterns out.', 'Lantern night. A light at every door.']
};

export function getShortGuestName(customerId: string, lang: LanguageId): string {
  const idx = DIARY_GUESTS.indexOf(customerId);
  const table = lang === 'en' ? SHORT_NAME_EN : SHORT_NAME_VI;
  return table[idx] ?? (lang === 'en' ? 'a guest' : 'khách');
}

export function dishCodeOf(item: RequestedDish | undefined): number {
  if (!item) return 0;
  const id = item.station === 'drink' ? item.liquid : item.base;
  return Math.max(0, DISH_IDS.indexOf(id));
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function joinList(parts: readonly string[], lang: LanguageId): string {
  if (parts.length <= 1) return parts[0] ?? '';
  const head = parts.slice(0, -1).join(', ');
  const last = parts[parts.length - 1]!;
  return lang === 'en' ? `${head} and ${last}` : `${head}, còn ${last}`;
}

/** Viết trang nhật ký. Cùng một đêm luôn cho ra cùng một trang. */
export function writeDiaryLines(entry: DiaryNight, lang: LanguageId): string[] {
  const isEn = lang === 'en';
  const names = isEn ? SHORT_NAME_EN : SHORT_NAME_VI;
  const dishes = isEn ? DISH_EN : DISH_VI;
  const weather = (isEn ? WEATHER_EN : WEATHER_VI)[entry.w] ?? [];
  const out: string[] = [];
  const opening = weather[entry.n % Math.max(1, weather.length)];
  if (opening) out.push(opening);

  // Người có trò chuyện thì viết riêng một câu, còn lại gộp chung.
  const plain: string[] = [];
  const seen = new Set<number>();
  const wrong: string[] = [];
  for (const v of entry.v) {
    const name = names[v.g];
    if (!name) continue;
    if (v.q === 0) {
      if (!wrong.includes(name)) wrong.push(name);
      continue;
    }
    if (v.t > 0 || seen.has(v.g)) continue;
    if (entry.v.some((o) => o.g === v.g && o.t > 0)) continue;
    seen.add(v.g);
    plain.push(`${name} ${dishes[v.d] ?? dishes[0]!}`);
  }
  if (plain.length > 0) out.push(`${capitalize(joinList(plain, lang))}.`);

  for (const v of entry.v) {
    if (v.t <= 0) continue;
    const beat = getTalkBeat(DIARY_GUESTS[v.g] ?? '', v.t - 1);
    if (beat) out.push(getTalkText(beat, lang).diary);
  }

  if (wrong.length > 0) {
    const who = joinList(wrong, lang);
    out.push(
      isEn
        ? `Got the order wrong for ${who}. Nobody complained, which felt worse.`
        : `Làm lộn món của ${who}. Không ai nói gì, mà mình thấy ngại.`
    );
  }
  if (entry.l === 1) {
    out.push(isEn ? 'One person waited too long and left.' : 'Có một người đợi lâu quá nên về trước.');
  } else if (entry.l > 1) {
    out.push(isEn ? `${entry.l} people gave up waiting.` : `${entry.l} người đợi không nổi, về hết.`);
  }
  if (entry.v.length > 0 && entry.l === 0 && wrong.length === 0) {
    const perfect = entry.v.filter((v) => v.q === 2).length;
    if (perfect === entry.v.length) {
      out.push(isEn ? 'Not one bowl went back tonight.' : 'Tối nay không tô nào bị chê.');
    }
  }
  if (entry.v.length === 0 && entry.l === 0) {
    out.push(isEn ? 'Nobody came. I cleaned the pots twice.' : 'Không có ai ghé. Mình rửa nồi hai lần.');
  }
  return out;
}

export function createDiaryNight(n: number, w: NightEventId): DiaryNight {
  return { n, w, c: 0, tip: 0, l: 0, v: [], me: '' };
}

export function cleanDiaryNote(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, DIARY_NOTE_MAX);
}

function toInt(val: unknown, maxVal: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.min(maxVal, Math.max(0, Math.floor(val)));
}

/** Lọc dữ liệu nhật ký đọc từ bản lưu; mục hỏng thì bỏ, không làm hỏng cả bản lưu. */
export function sanitizeDiary(raw: unknown): DiaryNight[] {
  if (!Array.isArray(raw)) return [];
  const out: DiaryNight[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const w = rec['w'];
    if (w !== 'cozy_regular' && w !== 'rainstorm_special' && w !== 'weekend_crowd' && w !== 'lantern_festival') {
      continue;
    }
    const visits: DiaryVisit[] = [];
    if (Array.isArray(rec['v'])) {
      for (const vv of rec['v']) {
        if (!vv || typeof vv !== 'object' || visits.length >= 12) continue;
        const vr = vv as Record<string, unknown>;
        visits.push({
          g: toInt(vr['g'], DIARY_GUESTS.length - 1),
          q: toInt(vr['q'], 2),
          d: toInt(vr['d'], DISH_IDS.length - 1),
          t: toInt(vr['t'], 4)
        });
      }
    }
    out.push({
      n: Math.max(1, toInt(rec['n'], 99_999)),
      w,
      c: toInt(rec['c'], 9_999_999),
      tip: toInt(rec['tip'], 9_999_999),
      l: toInt(rec['l'], 99),
      v: visits,
      me: typeof rec['me'] === 'string' ? cleanDiaryNote(rec['me']) : ''
    });
  }
  return out.slice(-DIARY_MAX_NIGHTS);
}
