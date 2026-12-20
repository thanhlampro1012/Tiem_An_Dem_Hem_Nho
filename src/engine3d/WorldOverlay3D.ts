import * as THREE from 'three';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { evaluateHeatQuality } from '../state/GameCore.ts';
import type { RequestedDish, SaveDataV1, StationId } from '../types/game.ts';
import {
  STATION_NAMES,
  STATION_SVGS,
  type OrderTicketSummary,
  type StationRuntimeState,
  type TableRuntimeState
} from './Bistro3DTypes.ts';

export interface WorldOverlaySyncInput {
  camera: THREE.PerspectiveCamera;
  stations: readonly StationRuntimeState[];
  tables: readonly TableRuntimeState[];
  viewWidth: number;
  viewHeight: number;
  save: SaveDataV1;
  goldenZoneBonus: number;
  counterBlend: number;
  activeCounterStation: StationId | null;
  formatShortOrderItem: (item: RequestedDish) => string;
  extractDishSpecialNote: (item: RequestedDish) => string;
  onOrderTicketsChanged?: (tickets: readonly OrderTicketSummary[]) => void;
}

/**
 * Chiếu nhãn trạm bếp, phiếu gọi món trên bàn ăn và đồng bộ dãy Kẹp Phiếu Order cho góc nhìn thứ nhất.
 */
export class WorldOverlay3D {
  private readonly tmpLookDir = new THREE.Vector3();
  private readonly tempVec = new THREE.Vector3();
  private lastTicketsSig = '';

  public resetSignature(): void {
    this.lastTicketsSig = '';
  }

  public projectToScreen(
    camera: THREE.PerspectiveCamera,
    viewWidth: number,
    viewHeight: number,
    wx: number,
    wy: number,
    wz: number
  ): { x: number; y: number } | null {
    // Kiểm tra điểm có thực sự nằm phía trước ống kính (tránh hiện nhãn của bàn sau lưng)
    this.tmpLookDir.set(wx, wy, wz).applyMatrix4(camera.matrixWorldInverse);
    if (this.tmpLookDir.z > -0.25) return null;
    this.tempVec.set(wx, wy, wz).project(camera);
    if (this.tempVec.z > 1 || Math.abs(this.tempVec.x) > 1.08 || Math.abs(this.tempVec.y) > 1.08) return null;
    return {
      x: (this.tempVec.x * 0.5 + 0.5) * viewWidth,
      y: (-this.tempVec.y * 0.5 + 0.5) * viewHeight
    };
  }

  public sync(input: WorldOverlaySyncInput): void {
    const {
      camera,
      stations,
      tables,
      viewWidth,
      viewHeight,
      save,
      goldenZoneBonus,
      counterBlend,
      activeCounterStation,
      formatShortOrderItem,
      extractDishSpecialNote,
      onOrderTicketsChanged
    } = input;

    // 1. Nhãn trạng thái Trạm bếp gọn gàng có SVG, thanh nhiệt mini & cảnh báo châm bếp
    for (const st of stations) {
      const el = st.labelEl;
      if (!el) continue;
      if (!st.unlocked || counterBlend > 0.35) {
        el.classList.add('hidden');
        continue;
      }
      const pos = this.projectToScreen(camera, viewWidth, viewHeight, st.pos.x, 2.08, st.pos.z);
      if (!pos) {
        el.classList.add('hidden');
        continue;
      }
      el.classList.remove('hidden');
      el.style.left = `${Math.round(pos.x)}px`;
      el.style.top = `${Math.round(pos.y)}px`;
      el.style.zIndex = String(Math.max(1, Math.round(120 - st.pos.z * 4)));

      const pct = Math.min(100, Math.round(st.progress));
      const needsRefill = (st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15;
      let cls = 'world-station-label';
      let sig = '';
      let html = '';

      if (needsRefill) {
        cls += ' refill-needed';
        const refillLabel = st.id === 'noodle' ? 'Cạn nước · Châm ngay' : 'Than dịu · Thêm than';
        sig = `refill_${st.id}`;
        html = `<span class="wl-icon">${STATION_SVGS[st.id]}</span><span>${refillLabel}</span>`;
      } else if (st.cooking) {
        if (st.id === 'grill' || st.id === 'fryer') {
          const idealMin = st.id === 'grill' ? 68 : 70;
          const idealMax = st.id === 'grill' ? 88 : 90;
          const halfBonus = goldenZoneBonus * 0.5;
          const gLeft = Math.max(40, Math.round(idealMin - halfBonus));
          const gWidth = Math.min(100 - gLeft, Math.round(idealMax - idealMin + goldenZoneBonus));
          const q = evaluateHeatQuality(st.progress, idealMin, idealMax, goldenZoneBonus);
          cls += ` ${q.status}`;
          const sideTag = st.flipped ? 'Mặt 2' : 'Mặt 1';
          const labelText =
            st.id === 'grill'
              ? q.status === 'burnt'
                ? `Quá lửa · ${pct}%`
                : !st.flipped && q.status === 'golden'
                  ? `Lật ngay · ${pct}%`
                  : st.flipped && q.status === 'golden'
                    ? `Gắp ngay · ${pct}%`
                    : `${sideTag} · ${pct}%`
              : q.status === 'golden'
                ? `Lấy ngay · ${pct}%`
                : q.status === 'burnt'
                  ? `Quá lửa · ${pct}%`
                  : `${pct}%`;
          sig = `heat_${q.status}_${pct}_${gLeft}_${gWidth}_${st.flipped ? 1 : 0}`;
          html =
            `<span class="wl-icon">${STATION_SVGS[st.id]}</span><span>${labelText}</span>` +
            `<span class="wl-bar"><span class="wl-golden-zone" style="left:${gLeft}%;width:${gWidth}%"></span><span class="wl-bar-fill" style="width:${pct}%"></span></span>`;
        } else {
          cls += ' cooking';
          sig = `cook_${pct}`;
          html =
            `<span class="wl-icon">${STATION_SVGS[st.id]}</span><span>${pct}%</span>` +
            `<span class="wl-bar"><span class="wl-bar-fill" style="width:${pct}%"></span></span>`;
        }
      } else {
        sig = `idle_${st.id}`;
        html = `<span class="wl-icon">${STATION_SVGS[st.id]}</span><span>${STATION_NAMES[st.id]}</span>`;
      }

      if (el.className !== cls) el.className = cls;
      if (sig !== st.lastHtmlSig) {
        st.lastHtmlSig = sig;
        el.innerHTML = html;
      }
    }

    // 2. Phiếu gọi món giấy thủ công chiếu trên 6 bàn ăn + thu thập dữ liệu Kẹp Phiếu Order
    const tickets: OrderTicketSummary[] = [];
    const sigParts: string[] = [];

    for (const tb of tables) {
      if (tb.phase === 'seated' && tb.order) {
        const pct =
          tb.order.maxPatienceSec > 0
            ? Math.max(0, Math.min(100, Math.round((tb.order.remainingPatienceSec / tb.order.maxPatienceSec) * 100)))
            : 100;
        const bucketPct = Math.round(pct / 5) * 5;
        const urgent = !save.zenMode && pct < 30;
        const prof = CUSTOMERS_STORY_CONFIG.find((c) => c.id === tb.order?.customerId);
        const items = tb.order.items.map((it, i) => ({
          station: it.station,
          shortName: formatShortOrderItem(it),
          done: Boolean(tb.fulfilledSlots[i]),
          note: extractDishSpecialNote(it)
        }));
        const tableLabel = tb.index < 2 ? `Bar ${tb.index + 1}` : `Bàn ${tb.index + 1}`;
        tickets.push({
          tableIndex: tb.index,
          tableLabel,
          customerName: prof?.name ?? 'Khách',
          isVip: Boolean(tb.order.isVip),
          patiencePct: save.zenMode ? 100 : pct,
          zenMode: save.zenMode,
          urgent,
          items
        });
        const mask = items.reduce((acc, it, i) => (it.done ? acc | (1 << i) : acc), 0);
        sigParts.push(`${tb.index}:${tb.order.orderId}:${bucketPct}:${save.zenMode ? 1 : 0}:${mask}`);
      }

      const el = tb.bubbleEl;
      if (!el) continue;
      if (tb.phase === 'empty' || tb.phase === 'walking_in') {
        el.classList.add('hidden');
        continue;
      }
      if (counterBlend > 0.35 && activeCounterStation) {
        const needsFromHere =
          tb.phase === 'seated' &&
          tb.order &&
          tb.order.items.some((it, idx) => !tb.fulfilledSlots[idx] && it.station === activeCounterStation);
        if (!needsFromHere) {
          el.classList.add('hidden');
          continue;
        }
      }
      const pos = this.projectToScreen(camera, viewWidth, viewHeight, tb.pos.x, 2.28, tb.pos.z + 0.35);
      if (!pos) {
        el.classList.add('hidden');
        continue;
      }
      el.classList.remove('hidden');
      el.style.left = `${Math.round(pos.x)}px`;
      el.style.top = `${Math.round(pos.y)}px`;
      el.style.zIndex = String(Math.max(1, Math.round(120 + tb.pos.z * 5)));

      let cls = 'world-order-bubble';
      let sig = '';
      let html = '';

      if (tb.phase === 'needs_clean') {
        cls += ' coin-ready';
        const cPct = Math.min(100, Math.round(tb.cleanProgress * 100));
        sig = `clean_${Math.round(cPct / 10) * 10}`;
        html =
          '<span class="ticket-pill-text">Thu Xu & Dọn Bàn</span>' +
          (cPct > 0
            ? `<div class="ticket-patience-track"><div class="ticket-patience-fill" style="width:${cPct}%;background:#dfa654"></div></div>`
            : '');
      } else if (tb.phase === 'eating') {
        cls += ' eating';
        sig = 'eating';
        html = '<span class="ticket-pill-text">Đang thưởng thức...</span>';
      } else if (tb.order) {
        const pct =
          tb.order.maxPatienceSec > 0
            ? Math.max(0, Math.min(100, Math.round((tb.order.remainingPatienceSec / tb.order.maxPatienceSec) * 100)))
            : 100;
        const bucketPct = Math.round(pct / 5) * 5;
        if (tb.order.isVip) cls += ' vip';
        if (!save.zenMode && pct < 30) cls += ' urgent';

        let slotsSig = 0;
        for (let i = 0; i < tb.fulfilledSlots.length; i++) {
          if (tb.fulfilledSlots[i]) slotsSig |= 1 << i;
        }
        sig = `ord_${tb.order.orderId}_${tb.order.isVip ? 1 : 0}_${save.zenMode ? 'z' : bucketPct}_${slotsSig}`;

        if (sig === tb.lastHtmlSig && el.className === cls) continue;
        const itemsHtml = tb.order.items
          .map((it, i) => {
            const done = tb.fulfilledSlots[i] ? ' done' : '';
            const shortName = formatShortOrderItem(it);
            return `<span class="ticket-dish-badge${done}" title="${it.label}">${STATION_SVGS[it.station]}<span class="ticket-dish-name">${shortName}</span></span>`;
          })
          .join('');
        const vipBadge = tb.order.isVip ? '<span class="ticket-vip-tag">VIP</span>' : '';
        const barColor = save.zenMode ? '#38bdf8' : pct > 50 ? '#4ade80' : pct > 25 ? '#f59e0b' : '#ef4444';
        const barWidth = save.zenMode ? 100 : pct;
        html =
          `<div class="ticket-items-row">${vipBadge}${itemsHtml}</div>` +
          `<div class="ticket-patience-track"><div class="ticket-patience-fill" style="width:${barWidth}%;background:${barColor}"></div></div>`;
      }

      if (el.className !== cls) el.className = cls;
      if (sig !== tb.lastHtmlSig) {
        tb.lastHtmlSig = sig;
        el.innerHTML = html;
      }
    }

    if (onOrderTicketsChanged) {
      const ticketsSig = sigParts.join('|');
      if (ticketsSig !== this.lastTicketsSig) {
        this.lastTicketsSig = ticketsSig;
        onOrderTicketsChanged(tickets);
      }
    }
  }
}
