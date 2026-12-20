import { INGREDIENT_ASSET_KEYS, createAssetThumbImg } from '../data/AssetManifest.ts';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { ALLEY_FEAST_COST, DECOR_UPGRADES_CONFIG, HELPER_UPGRADE_COSTS } from '../data/DecorUpgradesConfig.ts';
import { t } from '../data/I18n.ts';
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
import type { LanguageId, SaveDataV1 } from '../types/game.ts';

export interface ShopModalRenderDeps {
  save: SaveDataV1;
  listEl: HTMLElement;
  memListEl: HTMLElement;
  achHeadingEl: HTMLElement | null;
  achListEl: HTMLElement | null;
  helperBoxEl?: HTMLElement | null;
  feastBoxEl?: HTMLElement | null;
  alleyFeastActive?: boolean;
  catalogListEl?: HTMLElement | null;
  onBuyUpgrade: (upgradeId: string, upgradeName: string, cost: number) => void;
  onBuyHelperUpgrade?: (cost: number, nextLevel: number) => void;
  onActivateAlleyFeast?: (cost: number) => void;
  onInsufficientCoins: () => void;
}

export function renderHelperUpgradeCard(
  boxEl: HTMLElement,
  save: SaveDataV1,
  onBuy: (cost: number, nextLevel: number) => void,
  onInsufficientCoins: () => void
): void {
  boxEl.innerHTML = '';
  const unlocked = save.level >= 6 || save.ownedUpgrades.length >= 3 || save.sandboxUnlockAll;
  const curLv = Math.min(3, Math.max(0, save.helperLevel));
  const card = document.createElement('div');
  card.className = 'helper-upgrade-card';

  const info = document.createElement('div');
  const titleEl = document.createElement('strong');
  titleEl.textContent = `${t(save.language, 'helper_title')} (Lv.${curLv}/3)`;
  const descEl = document.createElement('p');
  descEl.textContent = t(save.language, 'helper_desc');
  info.appendChild(titleEl);
  info.appendChild(descEl);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'shop-buy-btn';
  if (!unlocked) {
    btn.textContent = t(save.language, 'helper_locked');
    btn.disabled = true;
  } else if (curLv >= 3) {
    btn.textContent = t(save.language, 'helper_max');
    btn.className += ' owned';
    btn.disabled = true;
  } else {
    const cost = HELPER_UPGRADE_COSTS[curLv] ?? 560;
    btn.textContent = save.language === 'en' ? `Upgrade ${cost}` : `Nâng ${cost} Xu`;
    if (save.coins < cost) btn.className += ' unaffordable';
    btn.addEventListener('click', () => {
      if (save.coins < cost) {
        onInsufficientCoins();
        return;
      }
      onBuy(cost, curLv + 1);
    });
  }

  card.appendChild(info);
  card.appendChild(btn);
  boxEl.appendChild(card);
}

export function renderMenuCatalog(containerEl: HTMLElement, lang: LanguageId): void {
  containerEl.innerHTML = '';
  const groups: readonly { title: string; items: readonly { id: string; name: string; price?: number }[] }[] = [
    {
      title: lang === 'en' ? 'Station 1: Noodle & Broth' : 'Trạm 1: Mì / Phở & Nước dùng',
      items: [
        { id: 'bowl', name: lang === 'en' ? 'Ceramic Bowl' : 'Tô gốm nóng' },
        ...NOODLE_BASES,
        ...NOODLE_BROTHS,
        ...NOODLE_TOPPINGS
      ]
    },
    {
      title: lang === 'en' ? 'Station 2: Charcoal Grill' : 'Trạm 2: Vỉ Nướng Than Hồng',
      items: [
        { id: 'grate', name: lang === 'en' ? 'Charcoal Grate' : 'Vỉ than hoa' },
        ...GRILL_BASES,
        ...GRILL_GLAZES,
        { id: 'sesame', name: lang === 'en' ? 'Toasted Sesame' : 'Mè rang thơm', price: 3 }
      ]
    },
    {
      title: lang === 'en' ? 'Station 3: Crispy Fryer' : 'Trạm 3: Chảo Chiên Giòn',
      items: [
        { id: 'vat', name: lang === 'en' ? 'Oil Fryer Vat' : 'Chảo dầu sôi' },
        ...FRYER_BASES,
        ...FRYER_COATS
      ]
    },
    {
      title: lang === 'en' ? 'Station 4: Cold Drinks' : 'Trạm 4: Quầy Pha Nước',
      items: [
        { id: 'cup', name: lang === 'en' ? 'Clear Cup' : 'Ly nhựa trong' },
        { id: 'ice', name: lang === 'en' ? 'Ice Cubes' : 'Đá viên mát' },
        ...DRINK_LIQUIDS,
        ...DRINK_TOPPINGS,
        { id: 'lid', name: lang === 'en' ? 'Sealed Lid' : 'Nắp dập kín' }
      ]
    }
  ];

  for (const grp of groups) {
    const title = document.createElement('div');
    title.className = 'menu-catalog-section-title';
    title.textContent = grp.title;
    containerEl.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'menu-catalog-grid';
    for (const item of grp.items) {
      const card = document.createElement('div');
      card.className = 'menu-catalog-item';
      const assetKey = INGREDIENT_ASSET_KEYS[item.id];
      const img = assetKey ? createAssetThumbImg(assetKey, item.name, '') : null;
      if (img) card.appendChild(img);
      const wrap = document.createElement('span');
      const nameEl = document.createElement('strong');
      nameEl.textContent = item.name;
      wrap.appendChild(nameEl);
      if (typeof item.price === 'number') {
        const priceEl = document.createElement('small');
        priceEl.textContent = lang === 'en' ? `+${item.price} Coins` : `+${item.price} Xu`;
        wrap.appendChild(priceEl);
      }
      card.appendChild(wrap);
      grid.appendChild(card);
    }
    containerEl.appendChild(grid);
  }
}

export function renderAlleyFeastCard(
  boxEl: HTMLElement,
  save: SaveDataV1,
  active: boolean,
  onActivate: (cost: number) => void,
  onInsufficientCoins: () => void
): void {
  boxEl.innerHTML = '';
  const unlocked = save.ownedUpgrades.length >= 4 || save.level >= 8 || save.sandboxUnlockAll;
  const card = document.createElement('div');
  card.className = 'helper-upgrade-card';

  const info = document.createElement('div');
  const titleEl = document.createElement('strong');
  titleEl.textContent = t(save.language, 'feast_title');
  const descEl = document.createElement('p');
  descEl.textContent = t(save.language, 'feast_desc');
  info.appendChild(titleEl);
  info.appendChild(descEl);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'shop-buy-btn';
  if (active) {
    btn.textContent = t(save.language, 'feast_active');
    btn.className += ' owned';
    btn.disabled = true;
  } else if (!unlocked) {
    btn.textContent = t(save.language, 'feast_locked');
    btn.disabled = true;
  } else {
    btn.textContent = save.language === 'en' ? `Host ${ALLEY_FEAST_COST}` : `Mở tiệc ${ALLEY_FEAST_COST} Xu`;
    if (save.coins < ALLEY_FEAST_COST) btn.className += ' unaffordable';
    btn.addEventListener('click', () => {
      if (save.coins < ALLEY_FEAST_COST) {
        onInsufficientCoins();
        return;
      }
      onActivate(ALLEY_FEAST_COST);
    });
  }

  card.appendChild(info);
  card.appendChild(btn);
  boxEl.appendChild(card);
}

export function renderShopModalContent(deps: ShopModalRenderDeps): void {
  const {
    save,
    listEl,
    memListEl,
    achHeadingEl,
    achListEl,
    helperBoxEl,
    feastBoxEl,
    alleyFeastActive,
    catalogListEl,
    onBuyUpgrade,
    onBuyHelperUpgrade,
    onActivateAlleyFeast,
    onInsufficientCoins
  } = deps;

  listEl.innerHTML = '';

  for (const upg of DECOR_UPGRADES_CONFIG) {
    const owned = save.ownedUpgrades.includes(upg.id);
    const unlocked = save.level >= upg.unlockLevel || save.sandboxUnlockAll;
    const card = document.createElement('div');
    card.className = 'shop-card';

    const main = document.createElement('div');
    main.className = 'shop-card-main';
    const thumb = createAssetThumbImg(upg.assetKey, upg.name, 'shop-card-thumb');
    if (thumb) {
      main.appendChild(thumb);
    }

    const info = document.createElement('div');
    const titleEl = document.createElement('strong');
    titleEl.textContent = upg.name;
    const tagEl = document.createElement('span');
    tagEl.className = 'shop-tag';
    tagEl.textContent = upg.category === 'decor' ? 'Decor 3D' : 'Thiết bị bếp';
    const descEl = document.createElement('p');
    descEl.textContent = upg.description;
    info.appendChild(titleEl);
    info.appendChild(document.createTextNode(' '));
    info.appendChild(tagEl);
    info.appendChild(descEl);
    main.appendChild(info);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `shop-buy-btn${owned ? ' owned' : ''}`;
    if (owned) {
      btn.textContent = 'Đã trang bị';
      btn.disabled = true;
    } else if (!unlocked) {
      btn.textContent = `Mở ở Cấp ${upg.unlockLevel}`;
      btn.disabled = true;
    } else {
      btn.textContent = `Mua ${upg.cost} Xu`;
      if (save.coins < upg.cost) {
        btn.className += ' unaffordable';
      }
      btn.addEventListener('click', () => {
        if (save.coins < upg.cost) {
          onInsufficientCoins();
          return;
        }
        onBuyUpgrade(upg.id, upg.name, upg.cost);
      });
    }

    card.appendChild(main);
    card.appendChild(btn);
    listEl.appendChild(card);
  }

  if (achHeadingEl) {
    achHeadingEl.textContent = `Thành Tựu Hẻm Nhỏ (${save.unlockedAchievements.length}/${ACHIEVEMENTS_CONFIG.length})`;
  }
  if (achListEl) {
    achListEl.innerHTML = '';
    const unlockedAchSet = new Set(save.unlockedAchievements);
    for (const ach of ACHIEVEMENTS_CONFIG) {
      const isUnlocked = unlockedAchSet.has(ach.id);
      const card = document.createElement('div');
      card.className = `achievement-card${isUnlocked ? ' unlocked' : ''}`;
      const title = document.createElement('strong');
      title.textContent = `${ach.title} ${isUnlocked ? '· Đã mở' : `(+${ach.rewardCoins} Xu)`}`;
      const desc = document.createElement('div');
      desc.textContent = ach.description;
      card.appendChild(title);
      card.appendChild(desc);
      achListEl.appendChild(card);
    }
  }

  memListEl.innerHTML = '';
  let totalMilestones = 0;
  let unlockedMilestonesCount = 0;
  for (const cust of CUSTOMERS_STORY_CONFIG) {
    const visits = save.customerVisits[cust.id] ?? 0;
    totalMilestones += cust.storyMilestones.length;
    unlockedMilestonesCount += cust.storyMilestones.filter((m) => visits >= m.visitsRequired).length;
  }
  const summaryEl = document.createElement('div');
  summaryEl.className = 'memory-summary-badge';
  summaryEl.textContent = `Tiến độ Ký Ức Hẻm Đêm: ${unlockedMilestonesCount}/${totalMilestones} câu chuyện đã mở`;
  memListEl.appendChild(summaryEl);

  for (const cust of CUSTOMERS_STORY_CONFIG) {
    const visits = save.customerVisits[cust.id] ?? 0;
    const perfects = save.customerPerfects[cust.id] ?? 0;
    const maxReq = cust.storyMilestones[cust.storyMilestones.length - 1]?.visitsRequired ?? 8;
    const pct = Math.min(100, Math.round((visits / maxReq) * 100));

    const row = document.createElement('div');
    row.className = 'memory-card';

    const topRow = document.createElement('div');
    topRow.className = 'memory-card-top';
    const portrait = createAssetThumbImg(cust.assetKey, cust.name, 'memory-portrait');
    if (portrait) {
      portrait.style.borderColor = cust.accentColor;
      topRow.appendChild(portrait);
    }

    const headMeta = document.createElement('div');
    const headLine = document.createElement('div');
    const nameStrong = document.createElement('strong');
    nameStrong.textContent = cust.name;
    headLine.appendChild(nameStrong);
    headLine.appendChild(
      document.createTextNode(` (${cust.roleTitle}) — Ghé: ${visits} · Hoàn hảo: ${perfects}`)
    );

    const favLine = document.createElement('div');
    favLine.style.fontSize = '11.5px';
    favLine.style.color = '#b8aa98';
    favLine.style.marginTop = '2px';
    favLine.textContent = `Món tủ: ${cust.favoriteDishLabel}`;

    headMeta.appendChild(headLine);
    headMeta.appendChild(favLine);
    topRow.appendChild(headMeta);

    const barTrack = document.createElement('div');
    barTrack.className = 'memory-progress-track';
    const barFill = document.createElement('div');
    barFill.className = 'memory-progress-fill';
    barFill.style.width = `${pct}%`;
    barTrack.appendChild(barFill);

    const noteBox = document.createElement('div');
    noteBox.className = 'memory-note';
    const unlockedList = cust.storyMilestones.filter((m) => visits >= m.visitsRequired);
    for (const m of unlockedList) {
      const p = document.createElement('div');
      p.textContent = `• [Mốc ${m.visitsRequired} lần] ${m.memoryNote}`;
      noteBox.appendChild(p);
    }
    const nextMilestone = cust.storyMilestones.find((m) => visits < m.visitsRequired);
    const hintLine = document.createElement('div');
    hintLine.textContent = nextMilestone
      ? `Còn ${nextMilestone.visitsRequired - visits} lần phục vụ đạt chuẩn để mở tâm sự mới...`
      : 'Đã mở trọn vẹn ký ức thân thiết.';
    noteBox.appendChild(hintLine);

    row.appendChild(topRow);
    row.appendChild(barTrack);
    row.appendChild(noteBox);
    memListEl.appendChild(row);
  }

  if (helperBoxEl && onBuyHelperUpgrade) {
    renderHelperUpgradeCard(helperBoxEl, save, onBuyHelperUpgrade, onInsufficientCoins);
  }
  if (feastBoxEl && onActivateAlleyFeast) {
    renderAlleyFeastCard(feastBoxEl, save, Boolean(alleyFeastActive), onActivateAlleyFeast, onInsufficientCoins);
  }
  if (catalogListEl) {
    renderMenuCatalog(catalogListEl, save.language);
  }
}

export interface ShiftSummaryStatsDeps {
  servedPassInShift: number;
  ordersPerShift: number;
  perfectInShift: number;
  tipsInShift: number;
  bestStreak: number;
  comboBonusInShift: number;
  bestShiftCoins: number;
  isEndless?: boolean;
}

export function renderShiftSummaryStats(statsGrid: HTMLElement, deps: ShiftSummaryStatsDeps): void {
  statsGrid.innerHTML = '';
  const servedLabel = deps.isEndless
    ? `${deps.servedPassInShift} lượt (Vô tận · ${deps.perfectInShift} hoàn hảo)`
    : `${deps.servedPassInShift}/${deps.ordersPerShift} lượt (${deps.perfectInShift} hoàn hảo)`;
  const statCards: readonly [string, string][] = [
    ['Khách hài lòng', servedLabel],
    ['Tip & Chuỗi nóng', `+${deps.tipsInShift} Xu (Chuỗi max: x${deps.bestStreak})`],
    ['Thưởng Combo & VIP', `+${deps.comboBonusInShift} Xu`],
    ['Kỷ lục doanh thu ca', `${deps.bestShiftCoins} Xu`]
  ];
  for (const [k, v] of statCards) {
    const box = document.createElement('div');
    box.className = 'shift-stat-card';
    box.appendChild(document.createTextNode(k));
    const val = document.createElement('strong');
    val.textContent = v;
    box.appendChild(val);
    statsGrid.appendChild(box);
  }
}
