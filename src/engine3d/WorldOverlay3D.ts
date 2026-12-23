import * as THREE from 'three';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { localizeCustomer } from '../data/I18n.ts';
import { evaluateHeatQuality } from '../state/GameCore.ts';
import type { RequestedDish, SaveDataV1, StationId } from '../types/game.ts';
import {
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
  describeExtras: (item: RequestedDish) => string;
  onOrderTicketsChanged?: (tickets: readonly OrderTicketSummary[]) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CUSTOMER_NAME_BY_ID: Record<string, string> = Object.fromEntries(
  CUSTOMERS_STORY_CONFIG.map((c) => [c.id, c.name])
);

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
      describeExtras,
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
      el.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0) translate(-50%, -100%)`;
      // Dùng cùng hệ quy chiếu chiều sâu z với bàn ăn để nhãn bếp phía sau không đè lên phiếu bàn phía trước
      const zi = String(Math.max(1, Math.round(120 + st.pos.z * 5)));
      if (el.dataset['zi'] !== zi) {
        el.dataset['zi'] = zi;
        el.style.zIndex = zi;
      }

      const pct = Math.min(100, Math.round(st.progress));
      const needsRefill = (st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15;
      const isEn = save.language === 'en';
      let cls = 'world-station-label';
      let sig = '';
      let html = '';

      if (needsRefill) {
        cls += ' refill-needed';
        const refillLabel =
          st.id === 'noodle'
            ? isEn ? 'Out of broth' : 'Hết nước lèo'
            : isEn ? 'Coals are dying' : 'Than sắp tàn';
        sig = `refill_${st.id}_${save.language}`;
        html = `<span>${escapeHtml(refillLabel)}</span>`;
      } else if (st.cooking) {
        if (st.id === 'grill' || st.id === 'fryer') {
          const idealMin = st.id === 'grill' ? 68 : 70;
          const idealMax = st.id === 'grill' ? 88 : 90;
          const halfBonus = goldenZoneBonus * 0.5;
          const gLeft = Math.max(40, Math.round(idealMin - halfBonus));
          const gWidth = Math.min(100 - gLeft, Math.round(idealMax - idealMin + goldenZoneBonus));
          const q = evaluateHeatQuality(st.progress, idealMin, idealMax, goldenZoneBonus);
          cls += ` ${q.status}`;
          const sideTag = st.flipped ? (isEn ? 'Second side' : 'Mặt sau') : (isEn ? 'First side' : 'Mặt đầu');
          const labelText =
            st.id === 'grill'
              ? q.status === 'burnt'
                ? (isEn ? 'Burnt' : 'Cháy rồi')
                : !st.flipped && q.status === 'golden'
                  ? (isEn ? 'Flip now' : 'Lật liền')
                  : st.flipped && q.status === 'golden'
                    ? (isEn ? 'Take it off' : 'Gắp ra')
                    : sideTag
              : q.status === 'golden'
                ? (isEn ? 'Lift it' : 'Vớt lên')
                : q.status === 'burnt'
                  ? (isEn ? 'Burnt' : 'Cháy rồi')
                  : (isEn ? 'Frying' : 'Đang chiên');
          sig = `heat_${q.status}_${pct}_${gLeft}_${gWidth}_${st.flipped ? 1 : 0}_${save.language}`;
          html =
            `<span>${escapeHtml(labelText)}</span>` +
            `<span class="wl-bar"><span class="wl-golden-zone" style="left:${gLeft}%;width:${gWidth}%"></span><span class="wl-bar-fill" style="width:${pct}%"></span></span>`;
        } else {
          cls += ' cooking';
          sig = `cook_${pct}`;
          html =
            '' +
            `<span class="wl-bar"><span class="wl-bar-fill" style="width:${pct}%"></span></span>`;
        }
      } else {
        // Bếp đang nghỉ thì không cần nhãn, bảng nút phía dưới đã có tên bếp.
        el.classList.add('hidden');
        continue;
      }

      if (el.className !== cls) el.className = cls;
      if (sig !== st.lastHtmlSig) {
        st.lastHtmlSig = sig;
        el.innerHTML = html;
      }
    }

    // 2. Phiếu gọi món giấy thủ công chiếu trên 6 bàn ăn + thu thập chữ ký Kẹp Phiếu Order trước (tránh cấp phát thừa)
    const sigParts: string[] = [];
    const seatedTablesForTickets: TableRuntimeState[] = [];
    const isEn = save.language === 'en';

    for (const tb of tables) {
      if (tb.phase === 'seated' && tb.order) {
        const pct =
          tb.order.maxPatienceSec > 0
            ? Math.max(0, Math.min(100, Math.round((tb.order.remainingPatienceSec / tb.order.maxPatienceSec) * 100)))
            : 100;
        const bucketPct = Math.round(pct / 5) * 5;
        let mask = 0;
        for (let i = 0; i < tb.fulfilledSlots.length; i++) {
          if (tb.fulfilledSlots[i]) mask |= 1 << i;
        }
        sigParts.push(`${tb.index}:${tb.order.orderId}:${bucketPct}:${save.zenMode ? 1 : 0}:${mask}:${save.language}`);
        seatedTablesForTickets.push(tb);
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
      el.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0) translate(-50%, -100%)`;
      const zi = String(Math.max(1, Math.round(120 + tb.pos.z * 5)));
      if (el.dataset['zi'] !== zi) {
        el.dataset['zi'] = zi;
        el.style.zIndex = zi;
      }

      let cls = 'world-order-bubble';
      let sig = '';
      let html = '';

      if (tb.phase === 'needs_clean') {
        cls += ' coin-ready';
        const cPct = Math.min(100, Math.round(tb.cleanProgress * 100));
        sig = `clean_${Math.round(cPct / 10) * 10}_${save.language}`;
        const cleanText = isEn ? 'Clear and collect' : 'Dọn bàn';
        html =
          `<span class="ticket-pill-text">${cleanText}</span>` +
          (cPct > 0
            ? `<div class="ticket-patience-track"><div class="ticket-patience-fill" style="width:${cPct}%"></div></div>`
            : '');
      } else if (tb.phase === 'eating') {
        if (tb.talkState !== 'wants') {
          el.classList.add('hidden');
          continue;
        }
        cls += ' wants-talk';
        sig = `talk_${save.language}`;
        html = `<span class="ticket-pill-text">${isEn ? 'Wants to talk' : 'Muốn nói chuyện'}</span>`;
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
        sig = `ord_${tb.order.orderId}_${tb.order.isVip ? 1 : 0}_${save.zenMode ? 'z' : bucketPct}_${slotsSig}_${save.language}`;

        if (sig === tb.lastHtmlSig && el.className === cls) continue;
        const itemsHtml = tb.order.items
          .map((it, i) => {
            const done = tb.fulfilledSlots[i] ? ' done' : '';
            return `<span class="tag-dish${done}">${escapeHtml(formatShortOrderItem(it))}</span>`;
          })
          .join('');
        const barWidth = save.zenMode ? 100 : pct;
        html = `${itemsHtml}<span class="tag-wait" style="width:${barWidth}%"></span>`;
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
        const tickets: OrderTicketSummary[] = seatedTablesForTickets.map((tb) => {
          const order = tb.order!;
          const pct =
            order.maxPatienceSec > 0
              ? Math.max(0, Math.min(100, Math.round((order.remainingPatienceSec / order.maxPatienceSec) * 100)))
              : 100;
          const items = order.items.map((it, i) => ({
            station: it.station,
            shortName: formatShortOrderItem(it),
            done: Boolean(tb.fulfilledSlots[i]),
            note: describeExtras(it)
          }));
          const tableLabel =
            tb.index < 2
              ? `${isEn ? 'Counter' : 'Quầy'} ${tb.index + 1}`
              : `${isEn ? 'Table' : 'Bàn'} ${tb.index + 1}`;
          return {
            tableIndex: tb.index,
            orderId: order.orderId,
            tableLabel,
            customerName: localizeCustomer(
              order.customerId,
              'name',
              CUSTOMER_NAME_BY_ID[order.customerId] ?? (isEn ? 'Guest' : 'Khách'),
              save.language
            ),
            isVip: Boolean(order.isVip),
            patiencePct: save.zenMode ? 100 : pct,
            zenMode: save.zenMode,
            urgent: !save.zenMode && pct < 30,
            items
          };
        });
        onOrderTicketsChanged(tickets);
      }
    }
  }
}
