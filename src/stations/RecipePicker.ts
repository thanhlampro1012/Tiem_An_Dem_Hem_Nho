import { INGREDIENT_ASSET_KEYS, createAssetThumbImg } from '../data/AssetManifest.ts';
import {
  DRINK_LIQUIDS, DRINK_TOPPINGS, FRYER_BASES, FRYER_COATS, GRILL_BASES, GRILL_GLAZES,
  NOODLE_BASES, NOODLE_BROTHS, NOODLE_TOPPINGS
} from '../data/RecipesConfig.ts';
import { extractDishSpecialNote } from '../state/KitchenRecipes.ts';
import type { RequestedDish } from '../types/game.ts';

interface ChipOption<T extends string> {
  id: T;
  name: string;
  color?: string;
}

export function openRecipePicker(
  choices: RequestedDish[],
  start: (recipe: RequestedDish) => void,
  onClose?: () => void,
  manualMode = false
): void {
  const panel = document.getElementById('recipe-picker') as HTMLDialogElement | null;
  const fields = document.getElementById('recipe-fields');
  const tickets = document.getElementById('recipe-tickets') as HTMLSelectElement | null;
  const confirm = document.getElementById('recipe-start');
  if (!panel || !fields || !tickets || !confirm || !choices.length) return;

  tickets.replaceChildren();
  for (const [i, recipe] of choices.entries()) {
    const title = recipe.label.split(' (')[0]!;
    const note = extractDishSpecialNote(recipe);
    tickets.add(new Option(`${i + 1}. ${title} — ${note}`));
  }

  function appendGroupLabel(text: string): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.className = 'recipe-chip-group';
    const heading = document.createElement('div');
    heading.className = 'recipe-chip-heading';
    heading.textContent = text;
    wrap.appendChild(heading);
    const row = document.createElement('div');
    row.className = 'recipe-chip-row';
    wrap.appendChild(row);
    fields!.appendChild(wrap);
    return row;
  }

  function singleChips<T extends string>(
    title: string,
    options: readonly ChipOption<T>[],
    value: T,
    change: (id: T) => void
  ): void {
    const row = appendGroupLabel(title);
    const btns: HTMLButtonElement[] = [];
    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `recipe-chip-btn${opt.id === value ? ' active' : ''}`;
      const assetKey = INGREDIENT_ASSET_KEYS[opt.id];
      const thumb = assetKey ? createAssetThumbImg(assetKey, opt.name, 'recipe-chip-thumb') : null;
      if (thumb) {
        btn.appendChild(thumb);
      } else if (opt.color) {
        const dot = document.createElement('span');
        dot.className = 'recipe-chip-dot';
        dot.style.background = opt.color;
        btn.appendChild(dot);
      }
      const lbl = document.createElement('span');
      lbl.textContent = `${idx + 1}. ${opt.name}`;
      btn.appendChild(lbl);
      btn.addEventListener('click', () => {
        change(opt.id);
        for (const b of btns) b.classList.remove('active');
        btn.classList.add('active');
      });
      btns.push(btn);
      row.appendChild(btn);
    });
  }

  function toggleChip(row: HTMLDivElement, ingredientId: string, title: string, enabled: boolean, change: (checked: boolean) => void): void {
    let active = enabled;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `recipe-chip-btn${active ? ' active' : ''}`;
    const assetKey = INGREDIENT_ASSET_KEYS[ingredientId];
    const thumb = assetKey ? createAssetThumbImg(assetKey, title, 'recipe-chip-thumb') : null;
    const labelSpan = document.createElement('span');
    labelSpan.textContent = active ? `✓ ${title}` : title;
    if (thumb) btn.appendChild(thumb);
    btn.appendChild(labelSpan);
    btn.addEventListener('click', () => {
      active = !active;
      btn.classList.toggle('active', active);
      labelSpan.textContent = active ? `✓ ${title}` : title;
      change(active);
    });
    row.appendChild(btn);
  }

  const loadTicket = () => {
    fields.replaceChildren();
    const ticketDish = choices[Math.max(0, tickets.selectedIndex)]!;
    const dish: RequestedDish = manualMode
      ? ticketDish.station === 'noodle'
        ? {
            ...ticketDish,
            base: NOODLE_BASES[0]!.id,
            broth: NOODLE_BROTHS[0]!.id,
            toppings: []
          }
        : ticketDish.station === 'grill'
          ? {
              ...ticketDish,
              base: GRILL_BASES[0]!.id,
              glaze: GRILL_GLAZES[0]!.id,
              sesame: false
            }
          : ticketDish.station === 'fryer'
            ? {
                ...ticketDish,
                base: FRYER_BASES[0]!.id,
                coat: FRYER_COATS[0]!.id
              }
            : {
                ...ticketDish,
                liquid: DRINK_LIQUIDS[0]!.id,
                topping: null,
                hasIce: true
              }
      : ticketDish.station === 'noodle'
        ? { ...ticketDish, toppings: [...ticketDish.toppings] }
        : { ...ticketDish };
    const note = document.createElement('p');
    note.textContent = manualMode
      ? `Phiếu khách: ${ticketDish.label} · ${extractDishSpecialNote(ticketDish)} (tự chọn đúng nguyên liệu!)`
      : `${ticketDish.label} · Ghi chú: ${extractDishSpecialNote(ticketDish)}`;
    fields.appendChild(note);

    switch (dish.station) {
      case 'noodle': {
        dish.toppings = [...dish.toppings];
        singleChips('Sợi mì / phở', NOODLE_BASES, dish.base, (v) => (dish.base = v));
        singleChips('Nước dùng', NOODLE_BROTHS, dish.broth, (v) => (dish.broth = v));
        const tRow = appendGroupLabel('Topping (chạm để bật / tắt)');
        for (const { id, name } of NOODLE_TOPPINGS) {
          toggleChip(tRow, id, name, dish.toppings.includes(id), (on) => {
            dish.toppings = on ? [...dish.toppings, id] : dish.toppings.filter((t) => t !== id);
          });
        }
        break;
      }
      case 'grill': {
        singleChips('Món nướng', GRILL_BASES, dish.base, (v) => (dish.base = v));
        singleChips('Sốt quét', GRILL_GLAZES, dish.glaze, (v) => (dish.glaze = v));
        const sRow = appendGroupLabel('Hoàn thiện');
        toggleChip(sRow, 'sesame', 'Rắc mè rang', dish.sesame, (v) => (dish.sesame = v));
        break;
      }
      case 'fryer':
        singleChips('Món chiên', FRYER_BASES, dish.base, (v) => (dish.base = v));
        singleChips('Gia vị lắc', FRYER_COATS, dish.coat, (v) => (dish.coat = v));
        break;
      case 'drink': {
        singleChips('Nền nước', DRINK_LIQUIDS.map((l) => ({ id: l.id, name: l.name, color: l.topColor })), dish.liquid, (v) => (dish.liquid = v));
        singleChips(
          'Ăn kèm',
          [{ id: 'none' as const, name: 'Không thêm' }, ...DRINK_TOPPINGS],
          dish.topping ?? 'none',
          (v) => (dish.topping = v === 'none' ? null : v)
        );
        const iRow = appendGroupLabel('Nhiệt độ');
        toggleChip(iRow, 'ice', 'Thêm đá viên', dish.hasIce, (v) => (dish.hasIce = v));
        break;
      }
    }

    confirm.onclick = () => {
      if (typeof panel.close === 'function') panel.close();
      else panel.removeAttribute('open');
      start(dish);
    };
  };

  if (onClose) {
    panel.addEventListener('close', () => onClose(), { once: true });
  }
  tickets.onchange = loadTicket;
  loadTicket();
  if (typeof panel.showModal === 'function') {
    panel.showModal();
  } else {
    panel.setAttribute('open', '');
  }
}
