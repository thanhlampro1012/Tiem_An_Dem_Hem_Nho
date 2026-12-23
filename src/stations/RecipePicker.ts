import { INGREDIENT_ASSET_KEYS, createAssetThumbImg } from '../data/AssetManifest.ts';
import { dishFullName } from '../data/DishNames.ts';
import { localizeIngredient } from '../data/I18n.ts';
import {
  DRINK_LIQUIDS, DRINK_TOPPINGS, FRYER_BASES, FRYER_COATS, GRILL_BASES, GRILL_GLAZES,
  NOODLE_BASES, NOODLE_BROTHS, NOODLE_TOPPINGS
} from '../data/RecipesConfig.ts';
import type { LanguageId, RequestedDish } from '../types/game.ts';

interface ChipOption<T extends string> {
  id: T;
  name: string;
  color?: string;
}

export function openRecipePicker(
  choices: RequestedDish[],
  start: (recipe: RequestedDish) => void,
  onClose?: () => void,
  manualMode = false,
  lang: LanguageId = 'vi'
): boolean {
  const panel = document.getElementById('recipe-picker') as HTMLDialogElement | null;
  const fields = document.getElementById('recipe-fields');
  const tickets = document.getElementById('recipe-tickets') as HTMLSelectElement | null;
  const confirm = document.getElementById('recipe-start');
  if (!panel || !fields || !tickets || !confirm || !choices.length) return false;
  if (panel.open) return false;
  const isEn = lang === 'en';
  let closed = false;
  const notifyClosed = (): void => {
    if (closed) return;
    closed = true;
    onClose?.();
  };

  tickets.replaceChildren();
  for (const recipe of choices) tickets.add(new Option(dishFullName(recipe, lang)));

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
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = opt.id === value;
      btn.className = `recipe-chip-btn${isSelected ? ' active' : ''}`;
      btn.setAttribute('aria-pressed', String(isSelected));
      const assetKey = INGREDIENT_ASSET_KEYS[opt.id];
      const dot = opt.color ? document.createElement('span') : null;
      if (dot && opt.color) {
        dot.className = 'recipe-chip-dot';
        dot.style.background = opt.color;
      }
      const thumb = assetKey
        ? createAssetThumbImg(assetKey, opt.name, 'recipe-chip-thumb', () => {
            if (dot) dot.style.display = 'inline-block';
          })
        : null;
      if (thumb) {
        btn.appendChild(thumb);
        if (dot) {
          dot.style.display = 'none';
          btn.appendChild(dot);
        }
      } else if (dot) {
        btn.appendChild(dot);
      }
      const lbl = document.createElement('span');
      lbl.textContent = opt.name;
      btn.appendChild(lbl);
      btn.addEventListener('click', () => {
        change(opt.id);
        for (const b of btns) {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        }
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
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
    btn.setAttribute('aria-pressed', String(active));
    const assetKey = INGREDIENT_ASSET_KEYS[ingredientId];
    const thumb = assetKey ? createAssetThumbImg(assetKey, title, 'recipe-chip-thumb') : null;
    const labelSpan = document.createElement('span');
    labelSpan.textContent = title;
    if (thumb) btn.appendChild(thumb);
    btn.appendChild(labelSpan);
    btn.addEventListener('click', () => {
      active = !active;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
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
    note.className = 'recipe-order';
    note.textContent = isEn ? `They asked for: ${dishFullName(ticketDish, lang)}.` : `Khách dặn: ${dishFullName(ticketDish, lang)}.`;
    fields.appendChild(note);

    const mapOpts = <T extends string>(arr: readonly ChipOption<T>[]): ChipOption<T>[] =>
      arr.map((o) => ({ ...o, name: localizeIngredient(o.id, o.name, lang) }));

    switch (dish.station) {
      case 'noodle': {
        dish.toppings = [...dish.toppings];
        singleChips(isEn ? 'Noodles' : 'Sợi', mapOpts(NOODLE_BASES), dish.base, (v) => (dish.base = v));
        singleChips(isEn ? 'Broth' : 'Nước', mapOpts(NOODLE_BROTHS), dish.broth, (v) => (dish.broth = v));
        const tRow = appendGroupLabel(isEn ? 'Toppings' : 'Bỏ thêm');
        for (const { id, name } of NOODLE_TOPPINGS) {
          toggleChip(tRow, id, localizeIngredient(id, name, lang), dish.toppings.includes(id), (on) => {
            dish.toppings = on ? [...dish.toppings, id] : dish.toppings.filter((t) => t !== id);
          });
        }
        break;
      }
      case 'grill': {
        singleChips(isEn ? 'On the grill' : 'Nướng gì', mapOpts(GRILL_BASES), dish.base, (v) => (dish.base = v));
        singleChips(isEn ? 'Glaze' : 'Quét sốt', mapOpts(GRILL_GLAZES), dish.glaze, (v) => (dish.glaze = v));
        const sRow = appendGroupLabel(isEn ? 'Finish' : 'Sau cùng');
        toggleChip(sRow, 'sesame', isEn ? 'Sesame' : 'Rắc mè', dish.sesame, (v) => (dish.sesame = v));
        break;
      }
      case 'fryer':
        singleChips(isEn ? 'In the oil' : 'Chiên gì', mapOpts(FRYER_BASES), dish.base, (v) => (dish.base = v));
        singleChips(isEn ? 'Seasoning' : 'Nêm', mapOpts(FRYER_COATS), dish.coat, (v) => (dish.coat = v));
        break;
      case 'drink': {
        singleChips(
          isEn ? 'Drink' : 'Nước gì',
          DRINK_LIQUIDS.map((l) => ({ id: l.id, name: localizeIngredient(l.id, l.name, lang), color: l.topColor })),
          dish.liquid,
          (v) => (dish.liquid = v)
        );
        singleChips(
          isEn ? 'Add' : 'Bỏ thêm',
          [{ id: 'none' as const, name: isEn ? 'Nothing' : 'Không' }, ...mapOpts(DRINK_TOPPINGS)],
          dish.topping ?? 'none',
          (v) => (dish.topping = v === 'none' ? null : v)
        );
        const iRow = appendGroupLabel(isEn ? 'Ice' : 'Đá');
        toggleChip(iRow, 'ice', isEn ? 'With ice' : 'Có đá', dish.hasIce, (v) => (dish.hasIce = v));
        break;
      }
    }

    confirm.onclick = () => {
      if (typeof panel.close === 'function') panel.close();
      else panel.removeAttribute('open');
      notifyClosed();
      start(dish);
    };
  };

  panel.addEventListener('close', () => notifyClosed(), { once: true });
  const closeBtn = document.getElementById('btn-recipe-close');
  if (closeBtn) {
    closeBtn.onclick = () => {
      if (typeof panel.close !== 'function') {
        panel.removeAttribute('open');
        notifyClosed();
      }
    };
  }
  tickets.onchange = loadTicket;
  loadTicket();
  if (typeof panel.showModal === 'function') {
    panel.showModal();
  } else {
    panel.setAttribute('open', '');
  }
  return true;
}
