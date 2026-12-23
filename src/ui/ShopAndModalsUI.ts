import { createAssetThumbImg } from '../data/AssetManifest.ts';
import { getTalkBeat, getTalkCount, getTalkText, hasKeepsake, KEEPSAKES } from '../data/Conversations.ts';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { ALLEY_FEAST_COST, DECOR_UPGRADES_CONFIG, HELPER_UPGRADE_COSTS } from '../data/DecorUpgradesConfig.ts';
import { getShortGuestName, writeDiaryLines } from '../data/Diary.ts';
import { formatMoney } from '../data/DishNames.ts';
import {
  localizeAchievement,
  localizeCustomer,
  localizeDecor,
  localizeIngredient,
  t
} from '../data/I18n.ts';
import {
  DRINK_LIQUIDS,
  DRINK_TOPPINGS,
  FRYER_BASES,
  FRYER_COATS,
  GRILL_BASES,
  GRILL_GLAZES,
  NOODLE_BASES,
  NOODLE_BROTHS,
  NOODLE_TOPPINGS
} from '../data/RecipesConfig.ts';
import { ACHIEVEMENTS_CONFIG } from '../state/GameCore.ts';
import type { DiaryNight, LanguageId, SaveDataV1 } from '../types/game.ts';

export interface ShopModalRenderDeps {
  save: SaveDataV1;
  listEl: HTMLElement;
  memListEl: HTMLElement;
  achListEl: HTMLElement | null;
  diaryEl?: HTMLElement | null;
  helperBoxEl?: HTMLElement | null;
  feastBoxEl?: HTMLElement | null;
  alleyFeastActive?: boolean;
  isEndless?: boolean;
  catalogListEl?: HTMLElement | null;
  onBuyUpgrade: (upgradeId: string, upgradeName: string, cost: number) => void;
  onBuyHelperUpgrade?: (cost: number, nextLevel: number) => void;
  onActivateAlleyFeast?: (cost: number) => void;
  onInsufficientCoins: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

interface BuyRow {
  name: string;
  desc: string;
  thumb?: HTMLElement | null;
  buttonText: string;
  state: 'buy' | 'poor' | 'owned' | 'locked';
  onBuy?: () => void;
}

function renderBuyRow(row: BuyRow): HTMLElement {
  const card = el('div', `buy-row is-${row.state}`);
  if (row.thumb) card.appendChild(row.thumb);
  const info = el('div', 'buy-info');
  info.appendChild(el('strong', '', row.name));
  info.appendChild(el('p', '', row.desc));
  card.appendChild(info);
  const btn = el('button', `shop-buy-btn${row.state === 'owned' ? ' owned' : ''}${row.state === 'poor' ? ' unaffordable' : ''}`, row.buttonText);
  btn.type = 'button';
  btn.disabled = row.state === 'owned' || row.state === 'locked';
  if (row.onBuy) btn.addEventListener('click', row.onBuy);
  card.appendChild(btn);
  return card;
}

export function renderHelperUpgradeCard(
  boxEl: HTMLElement,
  save: SaveDataV1,
  onBuy: (cost: number, nextLevel: number) => void,
  onInsufficientCoins: () => void
): void {
  boxEl.innerHTML = '';
  const unlocked = save.level >= 6 || save.ownedUpgrades.length >= 3;
  const curLv = Math.min(3, Math.max(0, save.helperLevel));
  const base = { name: t(save.language, 'helper_title'), desc: t(save.language, 'helper_desc') };
  if (!unlocked) {
    boxEl.appendChild(renderBuyRow({ ...base, buttonText: t(save.language, 'helper_locked'), state: 'locked' }));
    return;
  }
  if (curLv >= 3) {
    boxEl.appendChild(renderBuyRow({ ...base, buttonText: t(save.language, 'helper_max'), state: 'owned' }));
    return;
  }
  const cost = HELPER_UPGRADE_COSTS[curLv] ?? 560;
  boxEl.appendChild(
    renderBuyRow({
      ...base,
      buttonText: formatMoney(cost),
      state: save.coins < cost ? 'poor' : 'buy',
      onBuy: () => (save.coins < cost ? onInsufficientCoins() : onBuy(cost, curLv + 1))
    })
  );
}

/** Thực đơn viết như bảng giá dán tường: tên món bên trái, giá bên phải. */
export function renderMenuCatalog(containerEl: HTMLElement, lang: LanguageId): void {
  containerEl.innerHTML = '';
  const isEn = lang === 'en';
  const groups: readonly { title: string; items: readonly { id: string; name: string; price?: number }[] }[] = [
    { title: isEn ? 'Noodles' : 'Bếp mì', items: [...NOODLE_BASES, ...NOODLE_BROTHS, ...NOODLE_TOPPINGS] },
    {
      title: isEn ? 'Grill' : 'Vỉ nướng',
      items: [...GRILL_BASES, ...GRILL_GLAZES, { id: 'sesame', name: 'Mè', price: 3 }]
    },
    { title: isEn ? 'Fryer' : 'Chảo chiên', items: [...FRYER_BASES, ...FRYER_COATS] },
    { title: isEn ? 'Drinks' : 'Quầy nước', items: [...DRINK_LIQUIDS, ...DRINK_TOPPINGS] }
  ];
  for (const grp of groups) {
    const section = el('section', 'menu-board');
    section.appendChild(el('h4', '', grp.title));
    const list = el('ul');
    for (const item of grp.items) {
      const displayName = localizeIngredient(item.id, item.name, lang);
      const li = el('li');
      li.appendChild(el('span', 'menu-name', displayName));
      if (typeof item.price === 'number') li.appendChild(el('span', 'menu-price', formatMoney(item.price)));
      list.appendChild(li);
    }
    section.appendChild(list);
    containerEl.appendChild(section);
  }
}

export function renderAlleyFeastCard(
  boxEl: HTMLElement,
  save: SaveDataV1,
  active: boolean,
  onActivate: (cost: number) => void,
  onInsufficientCoins: () => void,
  isEndless = false
): void {
  boxEl.innerHTML = '';
  const unlocked = save.ownedUpgrades.length >= 4 || save.level >= 8;
  const base = { name: t(save.language, 'feast_title'), desc: t(save.language, 'feast_desc') };
  if (active) {
    boxEl.appendChild(renderBuyRow({ ...base, buttonText: t(save.language, 'feast_active'), state: 'owned' }));
  } else if (isEndless) {
    const text = save.language === 'en' ? 'Not while open till morning' : 'Đêm bán tới sáng thì không đãi';
    boxEl.appendChild(renderBuyRow({ ...base, buttonText: text, state: 'locked' }));
  } else if (!unlocked) {
    boxEl.appendChild(renderBuyRow({ ...base, buttonText: t(save.language, 'feast_locked'), state: 'locked' }));
  } else {
    boxEl.appendChild(
      renderBuyRow({
        ...base,
        buttonText: formatMoney(ALLEY_FEAST_COST),
        state: save.coins < ALLEY_FEAST_COST ? 'poor' : 'buy',
        onBuy: () => (save.coins < ALLEY_FEAST_COST ? onInsufficientCoins() : onActivate(ALLEY_FEAST_COST))
      })
    );
  }
}

/** Một trang nhật ký: ngày, lời kể, rồi tiền ở góc dưới. */
export function renderDiaryPage(target: HTMLElement, entry: DiaryNight, lang: LanguageId): void {
  target.innerHTML = '';
  target.appendChild(el('h3', 'diary-date', `${t(lang, 'shutter_day')} ${entry.n}`));
  for (const line of writeDiaryLines(entry, lang)) target.appendChild(el('p', 'diary-line', line));
  if (entry.me) target.appendChild(el('p', 'diary-line diary-mine', entry.me));
  const sum = el('p', 'diary-sum');
  sum.appendChild(el('span', '', `${t(lang, 'diary_income')} ${formatMoney(entry.c)}`));
  if (entry.tip > 0) sum.appendChild(el('span', '', `${t(lang, 'diary_tips')} ${formatMoney(entry.tip)}`));
  target.appendChild(sum);
}

function renderDiaryBook(target: HTMLElement, save: SaveDataV1): void {
  target.innerHTML = '';
  if (save.diary.length === 0) {
    target.appendChild(el('p', 'page-empty', t(save.language, 'diary_empty')));
    return;
  }
  for (let i = save.diary.length - 1; i >= 0; i--) {
    const page = el('article', 'diary-page');
    renderDiaryPage(page, save.diary[i]!, save.language);
    target.appendChild(page);
  }
}

function renderRegulars(target: HTMLElement, save: SaveDataV1): void {
  target.innerHTML = '';
  const lang = save.language;
  const isEn = lang === 'en';
  for (const cust of CUSTOMERS_STORY_CONFIG) {
    const visits = save.customerVisits[cust.id] ?? 0;
    const row = el('article', `regular${visits === 0 ? ' unknown' : ''}`);
    const name = localizeCustomer(cust.id, 'name', cust.name, lang);
    const portrait = createAssetThumbImg(cust.assetKey, '', 'regular-photo');
    if (portrait) row.appendChild(portrait);
    const info = el('div', 'regular-info');
    info.appendChild(el('h4', '', name));
    if (visits === 0) {
      info.appendChild(el('p', 'regular-role', t(lang, 'regular_unknown')));
      row.appendChild(info);
      target.appendChild(row);
      continue;
    }
    const role = localizeCustomer(cust.id, 'role', cust.roleTitle, lang);
    const count = isEn ? `${visits} ${visits === 1 ? 'visit' : 'visits'}` : `ghé ${visits} lần`;
    info.appendChild(el('p', 'regular-role', `${role}, ${count}.`));
    const fav = localizeCustomer(cust.id, 'fav', cust.favoriteDishLabel, lang);
    info.appendChild(el('p', 'regular-fav', `${t(lang, 'regular_fav')} ${fav.charAt(0).toLowerCase()}${fav.slice(1)}.`));

    const notes = el('ul', 'regular-notes');
    cust.storyMilestones.forEach((m, i) => {
      if (visits < m.visitsRequired) return;
      notes.appendChild(el('li', '', localizeCustomer(cust.id, i === 0 ? 'm3' : 'm8', m.memoryNote, lang)));
    });
    const told = getTalkCount(save.talkLog, cust.id);
    for (let i = 0; i < told; i++) {
      const beat = getTalkBeat(cust.id, i);
      if (beat) notes.appendChild(el('li', '', getTalkText(beat, lang).diary));
    }
    if (notes.children.length > 0) info.appendChild(notes);
    if (hasKeepsake(save.talkLog, cust.id)) {
      const k = KEEPSAKES.find((x) => x.customerId === cust.id);
      if (k) {
        const text = isEn ? k.en : k.vi;
        info.appendChild(el('p', 'regular-keepsake', `${text.name}. ${text.note}`));
      }
    } else if (told > 0) {
      const who = getShortGuestName(cust.id, lang);
      info.appendChild(el('p', 'regular-more', isEn ? `${who} still has something to tell.` : `Còn chuyện ${who} chưa kể.`));
    }
    row.appendChild(info);
    target.appendChild(row);
  }
}

export function renderShopModalContent(deps: ShopModalRenderDeps): void {
  const { save, listEl, memListEl, achListEl, diaryEl, helperBoxEl, feastBoxEl, catalogListEl } = deps;
  const isEn = save.language === 'en';

  listEl.innerHTML = '';
  for (const upg of DECOR_UPGRADES_CONFIG) {
    const owned = save.ownedUpgrades.includes(upg.id);
    // Chế độ thử không được mua vĩnh viễn đồ vượt cấp vào bản lưu chính
    const unlocked = save.level >= upg.unlockLevel;
    const name = localizeDecor(upg.id, 'name', upg.name, save.language);
    const state = owned ? 'owned' : !unlocked ? 'locked' : save.coins < upg.cost ? 'poor' : 'buy';
    listEl.appendChild(
      renderBuyRow({
        name,
        desc: localizeDecor(upg.id, 'desc', upg.description, save.language),
        thumb: createAssetThumbImg(upg.assetKey, '', 'buy-thumb'),
        buttonText: owned
          ? isEn ? 'Bought' : 'Có rồi'
          : !unlocked
            ? isEn ? `Skill ${upg.unlockLevel}` : `Bậc ${upg.unlockLevel}`
            : formatMoney(upg.cost),
        state,
        onBuy: () => (save.coins < upg.cost ? deps.onInsufficientCoins() : deps.onBuyUpgrade(upg.id, name, upg.cost))
      })
    );
  }

  if (achListEl) {
    achListEl.innerHTML = '';
    const done = new Set(save.unlockedAchievements);
    for (const ach of ACHIEVEMENTS_CONFIG) {
      const item = el('div', `deed${done.has(ach.id) ? ' done' : ''}`);
      const text = el('div');
      text.appendChild(el('strong', '', localizeAchievement(ach.id, 'title', ach.title, save.language)));
      text.appendChild(el('p', '', localizeAchievement(ach.id, 'desc', ach.description, save.language)));
      item.appendChild(text);
      item.appendChild(
        el('span', 'deed-reward', done.has(ach.id) ? (isEn ? 'Done' : 'Xong') : `+${formatMoney(ach.rewardCoins)}`)
      );
      achListEl.appendChild(item);
    }
  }

  if (diaryEl) renderDiaryBook(diaryEl, save);
  renderRegulars(memListEl, save);

  if (helperBoxEl && deps.onBuyHelperUpgrade) {
    renderHelperUpgradeCard(helperBoxEl, save, deps.onBuyHelperUpgrade, deps.onInsufficientCoins);
  }
  if (feastBoxEl && deps.onActivateAlleyFeast) {
    renderAlleyFeastCard(
      feastBoxEl,
      save,
      Boolean(deps.alleyFeastActive),
      deps.onActivateAlleyFeast,
      deps.onInsufficientCoins,
      Boolean(deps.isEndless)
    );
  }
  if (catalogListEl && catalogListEl.getAttribute?.('data-rendered-lang') !== save.language) {
    renderMenuCatalog(catalogListEl, save.language);
    catalogListEl.setAttribute?.('data-rendered-lang', save.language);
  }
}
