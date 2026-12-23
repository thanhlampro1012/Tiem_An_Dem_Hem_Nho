import * as THREE from 'three';
import type { ProceduralAsmrAudio } from '../audio/ProceduralAsmrAudio.ts';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { formatMoney } from '../data/DishNames.ts';
import { localizeCustomer } from '../data/I18n.ts';
import { getNightEventForNight } from '../data/NightEventsConfig.ts';
import {
  buildFavoriteDishForCustomer,
  getAmbientGuestReaction,
  getVisit10Bonus,
  regularGreeting,
  waitingLine
} from '../data/Regulars.ts';
import { buildRequestedDishForStation, generateCustomerOrder, getUnlockedStations } from '../state/GameCore.ts';
import type { SaveDataV1, StationId } from '../types/game.ts';
import {
  HELPER_HOME_POS,
  buildSafeFloorWaypoints,
  buildTableEntryWaypoints,
  buildTableExitWaypoints,
  clearGroup,
  disposeObject3D,
  panFromX,
  resolveTableCollision
} from './Bistro3DConstants.ts';
import type {
  Bistro3DCallbacks,
  LeavingGuest,
  StationRuntimeState,
  TableRuntimeState
} from './Bistro3DTypes.ts';
import {
  createCustomer3D,
  type BusserHelper3DRig,
  type Customer3DRig
} from './Characters3D.ts';
import { createCoinStack3D, createDish3D } from './KitchenAndProps3D.ts';
import type { BistroPBRBundle } from './ProceduralPBR.ts';

export interface CustomerSystemState {
  leavingGuests: LeavingGuest[];
  spawnCooldownSec: number;
  ambientReactionCooldown: number;
  lastSpawnedCustomerId: string;
  spawnedThisShift: number;
  helperPos: THREE.Vector3;
  helperYaw: number;
  helperWalkTime: number;
  helperWaypoints: THREE.Vector3[];
  helperTargetKey: string;
  tmpExitGoal: THREE.Vector3;
}

export function createInitialCustomerState(): CustomerSystemState {
  return {
    leavingGuests: [],
    spawnCooldownSec: 0,
    ambientReactionCooldown: 18,
    lastSpawnedCustomerId: '',
    spawnedThisShift: 0,
    helperPos: HELPER_HOME_POS.clone(),
    helperYaw: -0.35,
    helperWalkTime: 0,
    helperWaypoints: [],
    helperTargetKey: '',
    tmpExitGoal: new THREE.Vector3()
  };
}

export interface CustomerSystemContext {
  scene: THREE.Scene;
  tables: readonly TableRuntimeState[];
  stations?: readonly StationRuntimeState[];
  chefPos: THREE.Vector3;
  helperRig: BusserHelper3DRig;
  pbr: BistroPBRBundle;
  audio: ProceduralAsmrAudio;
  callbacks: Bistro3DCallbacks;
  getTimeSec: () => number;
  getUnlockedCount: () => number;
  getActiveCounterStation: () => StationId | null;
  setChefWorkPose: (pose: 'idle' | 'cooking' | 'cleaning') => void;
  spawnSteamPuff: (x: number, y: number, z: number, darkSmoke?: boolean) => void;
  spawnSparkBurst: (x: number, y: number, z: number, count: number, colorHex?: number) => void;
  spawnFloatingPopupAt: (worldPos: THREE.Vector3, text: string, color?: string) => void;
}

export function sendCustomerLeaving3D(
  state: CustomerSystemState,
  rig: Customer3DRig,
  startPos: THREE.Vector3,
  companion?: Customer3DRig
): void {
  rig.bodyGroup.position.y = 0;
  rig.headGroup.rotation.set(0, 0, 0);
  rig.leftArmPivot.rotation.set(0, 0, 0.14);
  rig.rightArmPivot.rotation.set(0, 0, 0);
  rig.leftLegPivot.rotation.set(0, 0, 0);
  rig.rightLegPivot.rotation.set(0, 0, 0);
  rig.chopsticksGroup.visible = false;
  if (companion) {
    companion.bodyGroup.position.y = 0;
    companion.leftLegPivot.rotation.set(0, 0, 0);
    companion.rightLegPivot.rotation.set(0, 0, 0);
    companion.root.rotation.y = 0;
  }
  state.leavingGuests.push({
    rig,
    companion,
    pos: startPos.clone(),
    waypoints: buildTableExitWaypoints(startPos),
    life: 0
  });
}

export function completeTableCleanup3D(
  ctx: CustomerSystemContext,
  tb: TableRuntimeState
): void {
  if (tb.phase !== 'needs_clean') return;
  const outcome = tb.pendingOutcome;
  tb.pendingOutcome = null;
  clearGroup(tb.rig.coinAnchor);
  clearGroup(tb.rig.dirtyAnchor);
  tb.phase = 'empty';
  tb.cleanProgress = 0;
  ctx.audio.playTableClean(panFromX(tb.pos.x));
  ctx.spawnSparkBurst(tb.pos.x, 1.15, tb.pos.z, 7, 0xf6c96c);
  if (outcome) {
    const saveBefore = ctx.callbacks.getSave();
    const prevVisits = saveBefore.customerVisits[outcome.order.customerId] ?? 0;
    // Trao thưởng kỷ niệm Visit-10 trước onOrderOutcome (và chỉ khi đạt chuẩn) để tổng kết đơn cuối ca không bị thiếu Xu
    const visitBonus = outcome.isPass && prevVisits + 1 === 10 ? getVisit10Bonus(outcome.order.customerId) : null;
    if (visitBonus) {
      ctx.spawnSparkBurst(tb.pos.x, 1.45, tb.pos.z, 14, 0xfbbf24);
      ctx.callbacks.onKitchenBonus?.(
        visitBonus.coins,
        15,
        saveBefore.language === 'en' ? visitBonus.toastEn : visitBonus.toastVi
      );
    }
    const total =
      outcome.earnedCoins + outcome.tipCoins + outcome.comboBonusCoins + outcome.vipBonusCoins;
    ctx.spawnFloatingPopupAt(
      tb.pos,
      `+${formatMoney(total)}`,
      '#f6d186'
    );
    ctx.callbacks.onOrderOutcome(outcome);
  }
}

export function updateCustomersAndTables3D(
  ctx: CustomerSystemContext,
  state: CustomerSystemState,
  dt: number,
  save: SaveDataV1
): void {
  const timeSec = ctx.getTimeSec();
  const ordersPerShift = ctx.callbacks.getOrdersPerShift();
  const completed = ctx.callbacks.getOrdersCompletedInShift();
  let activeSeatedOrWalking = 0;
  for (const table of ctx.tables) {
    if (table.phase !== 'empty' && table.phase !== 'needs_clean') activeSeatedOrWalking++;
  }
  const unlockedCount = ctx.getUnlockedCount();
  const isEndless = Boolean(ctx.callbacks.isEndlessMode?.());
  const maxConcurrent = unlockedCount >= 3 ? 6 : unlockedCount === 2 ? 4 : save.nightNumber === 1 ? 2 : 3;

  state.spawnCooldownSec -= dt;
  const canSpawnMore =
    isEndless ||
    (state.spawnedThisShift < ordersPerShift && completed + activeSeatedOrWalking < ordersPerShift);
  if (state.spawnCooldownSec <= 0 && activeSeatedOrWalking < maxConcurrent && canSpawnMore) {
    const emptyTable = ctx.tables.find((t) => t.phase === 'empty');
    if (emptyTable) {
      const nightEvent = getNightEventForNight(save.nightNumber);
      const isVip = isEndless
        ? state.spawnedThisShift > 0 && (state.spawnedThisShift + 1) % 6 === 0
        : state.spawnedThisShift === ordersPerShift - 1;
      const activeCustomerIds: string[] = [];
      if (state.lastSpawnedCustomerId) activeCustomerIds.push(state.lastSpawnedCustomerId);
      for (const t of ctx.tables) {
        if (t.order && t.phase !== 'empty') {
          activeCustomerIds.push(t.order.customerId);
        }
      }
      const order = generateCustomerOrder(
        save.level,
        save.sandboxUnlockAll,
        save.ownedUpgrades,
        Math.random,
        activeCustomerIds.length > 0 ? activeCustomerIds : undefined,
        isVip,
        nightEvent.comboBias
      );
      if (ctx.callbacks.isAlleyFeastActive?.()) {
        order.maxPatienceSec = Math.round(order.maxPatienceSec * 1.2);
        order.remainingPatienceSec = order.maxPatienceSec;
      }
      state.lastSpawnedCustomerId = order.customerId;
      state.spawnedThisShift += 1;

      const profile =
        CUSTOMERS_STORY_CONFIG.find((c) => c.id === order.customerId) ?? CUSTOMERS_STORY_CONFIG[0]!;
      const completedVisits = save.customerVisits[profile.id] ?? 0;
      const upcomingVisit = completedVisits + 1;
      const unlockedStations = getUnlockedStations(save.level, save.sandboxUnlockAll);
      // Không đè Món Quen lên cột mốc kỷ niệm Visit-9 / Visit-10 để bảo toàn thoại sự kiện 1 lần
      if (
        completedVisits >= 3 &&
        upcomingVisit !== 9 &&
        upcomingVisit !== 10 &&
        unlockedStations.includes(profile.favoriteStation) &&
        Math.random() < 0.3
      ) {
        const favDish = buildFavoriteDishForCustomer(profile.id);
        if (favDish && order.items.length > 0) {
          order.items[0] = favDish;
          order.isUsualOrder = true;
        }
      } else if (order.items.length > 0) {
        // Cá tính hóa sự kiện đêm: Mưa Rào ưu ái món nóng (Mì/Nướng); Đêm Hoa Đăng tăng tỷ lệ Món Tủ
        if (nightEvent.rainBias && Math.random() < 0.35) {
          const hotStations = unlockedStations.filter((st) => st === 'noodle' || st === 'grill');
          if (hotStations.length > 0) {
            const pickSt = hotStations[Math.floor(Math.random() * hotStations.length)]!;
            order.items[0] = buildRequestedDishForStation(pickSt, Math.random);
          }
        } else if (nightEvent.festivalGlow && Math.random() < 0.35) {
          const specialSt = ctx.callbacks.getDailySpecialStation?.();
          if (specialSt && unlockedStations.includes(specialSt)) {
            order.items[0] = buildRequestedDishForStation(specialSt, Math.random);
          }
        }
      }
      const cRig = createCustomer3D(profile, ctx.pbr, isVip);
      emptyTable.customerRig = cRig;
      emptyTable.reminded = false;
      emptyTable.umbrellaShakeT = 0;
      order.greetingLine = regularGreeting(order, upcomingVisit, ctx.callbacks.isRainstormRush(), save.language);
      emptyTable.companion = undefined;
      const visit10 = upcomingVisit === 10 ? getVisit10Bonus(profile.id) : null;
      if (visit10?.spawnCompanion) {
        const student = CUSTOMERS_STORY_CONFIG.find((c) => c.id === 'student_linh')!;
        const companion = createCustomer3D(
          { ...student, coatColor: visit10.companionCoat, hairColor: visit10.companionHair },
          ctx.pbr,
          false
        );
        companion.root.scale.setScalar(0.92);
        companion.root.position.set(0.74, 0, 0.06);
        companion.root.rotation.y = -0.18;
        companion.umbrellaGroup.visible = false;
        cRig.root.add(companion.root);
        emptyTable.companion = companion;
      }
      emptyTable.customerPos.set((Math.random() - 0.5) * 1.4, -0.06, 11.4);
      emptyTable.waypoints = buildTableEntryWaypoints(emptyTable);
      cRig.root.position.copy(emptyTable.customerPos);
      ctx.scene.add(cRig.root);

      emptyTable.order = order;
      emptyTable.fulfilledSlots = order.items.map(() => false);
      emptyTable.delivered = [];
      emptyTable.phase = 'walking_in';
      ctx.audio.playDoorChime();
      if (isVip) {
        ctx.callbacks.onToast(
          save.language === 'en'
            ? 'A generous guest just walked in. Get it right and they’ll pay extra.'
            : 'Khách này rộng rãi lắm. Nấu đúng ý là trả thêm.'
        );
      }
      if (visit10?.rushNextGuest) {
        state.spawnCooldownSec = 1.2;
      } else if (isEndless) {
        const paceDrop = Math.min(2.0, completed * 0.08);
        state.spawnCooldownSec = Math.max(1.8, (ctx.callbacks.isRainstormRush() ? 3.0 : 4.2) - paceDrop);
      } else {
        const baseDelay = save.level < 4 ? 6.5 : ctx.callbacks.isRainstormRush() ? 3.2 : 4.8;
        // Nhịp ca đêm 3 hồi: Hồi 1 Mở hàng (0-2) êm ái -> Hồi 2 Cao điểm 22:00 (3-5) sôi động -> Hồi 3 Đêm muộn (6-7) lắng đọng đón VIP
        const actMult =
          state.spawnedThisShift <= 2 ? 1.12 : state.spawnedThisShift <= 5 ? 0.8 : 1.08;
        state.spawnCooldownSec = (nightEvent.comboBias ? baseDelay * 0.85 : baseDelay) * actMult;
      }
    }
  }

  for (const tb of ctx.tables) {
    tb.rig.candleFlame.scale.y = 1.4 + Math.sin(timeSec * 11 + tb.index * 1.9) * 0.22;

    const distToChef = Math.hypot(ctx.chefPos.x - tb.pos.x, ctx.chefPos.z - tb.pos.z);
    const isChefNear = distToChef < 2.05;
    const ringMat = tb.rig.highlightRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = isChefNear && (tb.phase === 'needs_clean' || tb.phase === 'seated') ? 0.42 : 0;

    if (tb.customerRig && tb.companion) {
      if (tb.phase === 'walking_in') {
        const step = Math.sin(timeSec * 10);
        tb.companion.bodyGroup.position.y = Math.abs(step) * 0.055;
        tb.companion.leftLegPivot.rotation.x = step * 0.45;
        tb.companion.rightLegPivot.rotation.x = -step * 0.45;
      } else {
        tb.companion.bodyGroup.position.y = -0.14 + Math.sin(timeSec * 2.1 + tb.index) * 0.012;
        tb.companion.leftLegPivot.rotation.x = -1.36;
        tb.companion.rightLegPivot.rotation.x = -1.36;
      }
      tb.companion.headGroup.rotation.y = -0.2 + Math.sin(timeSec * 1.5) * 0.14;
      tb.companion.eyesGroup.scale.y = (timeSec + 0.4) % 3.6 > 3.47 ? 0.12 : 1;
    }
    if (tb.customerRig) {
      const blink = (timeSec + tb.index * 1.1) % 3.8;
      tb.customerRig.eyesGroup.scale.y = blink > 3.68 ? 0.12 : 1.0;
    }

    if (tb.phase === 'walking_in' && tb.customerRig) {
      const prevZ = tb.customerPos.z;
      const target = tb.waypoints.length > 0 ? tb.waypoints[0]! : tb.rig.seatPos;
      const dx = target.x - tb.customerPos.x;
      const dz = target.z - tb.customerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.16) {
        if (tb.waypoints.length > 0) {
          tb.waypoints.shift();
        }
        if (tb.waypoints.length === 0 && Math.hypot(tb.rig.seatPos.x - tb.customerPos.x, tb.rig.seatPos.z - tb.customerPos.z) < 0.25) {
          tb.customerPos.copy(tb.rig.seatPos);
          tb.customerRig.root.position.copy(tb.rig.seatPos);
          tb.customerRig.root.rotation.y = Math.PI;
          tb.customerRig.umbrellaGroup.visible = false;
          tb.customerRig.umbrellaGroup.scale.setScalar(1);
          tb.customerRig.umbrellaGroup.rotation.set(0, 0, 0);
          tb.umbrellaShakeT = 0;
          tb.customerRig.bodyGroup.position.y = -0.14;
          tb.customerRig.leftLegPivot.rotation.x = -1.38;
          tb.customerRig.rightLegPivot.rotation.x = -1.38;
          tb.waveTimer = 1.4;
          tb.mood = 'neutral';
          tb.customerRig.smileMesh.visible = true;
          tb.customerRig.frownMesh.visible = false;
          tb.customerRig.browLeft.rotation.z = 0;
          tb.customerRig.browRight.rotation.z = 0;
          tb.phase = 'seated';
          ctx.audio.playChairSlide(panFromX(tb.pos.x));
          if (tb.order) {
            const prof = CUSTOMERS_STORY_CONFIG.find((c) => c.id === tb.order?.customerId);
            const seatedUpcoming = prof ? (save.customerVisits[prof.id] ?? 0) + 1 : 0;
            if (prof && seatedUpcoming === 10 && getVisit10Bonus(prof.id)?.playGuitar) {
              ctx.audio.playGuitarSerenade(panFromX(tb.pos.x));
            }
            if (prof && ctx.callbacks.onCustomerWhisper) {
              ctx.callbacks.onCustomerWhisper(
                localizeCustomer(prof.id, 'name', prof.name, save.language),
                localizeCustomer(prof.id, 'role', prof.roleTitle, save.language),
                tb.order.greetingLine
              );
            }
          }
        }
      } else {
        const step = Math.min(d, dt * 3.65);
        tb.customerPos.x += (dx / d) * step;
        tb.customerPos.z += (dz / d) * step;
        tb.customerPos.y = tb.customerPos.z > 7.9 ? -0.06 : tb.customerPos.z > 4.8 ? -0.04 : 0;
        tb.customerRig.root.position.copy(tb.customerPos);
        tb.customerRig.root.rotation.y = Math.atan2(dx, dz);
        const stride = Math.sin(timeSec * 9 + tb.index);
        tb.customerRig.bodyGroup.position.y = Math.abs(stride) * 0.065;
        tb.customerRig.leftLegPivot.rotation.x = stride * 0.52;
        tb.customerRig.rightLegPivot.rotation.x = -stride * 0.52;

        // Hiệu ứng giũ & gập ô khi khách vừa bước qua mái hiên tránh mưa (kèm giọt nước + tiếng gập ô!)
        if (prevZ > 7.45 && tb.customerPos.z <= 7.45) {
          tb.umbrellaShakeT = 0.45;
          ctx.audio.playUmbrellaClose(panFromX(tb.customerPos.x));
          if (save.perfPreset !== 'low') {
            ctx.spawnSparkBurst(tb.customerPos.x + 0.24, 1.68, tb.customerPos.z, 6, 0xbae6fd);
          }
        }
        if ((tb.umbrellaShakeT ?? 0) > 0) {
          tb.umbrellaShakeT = Math.max(0, (tb.umbrellaShakeT ?? 0) - dt);
          const u = (tb.umbrellaShakeT ?? 0) / 0.45;
          tb.customerRig.umbrellaGroup.visible = u > 0.02;
          tb.customerRig.umbrellaGroup.rotation.z = Math.sin(timeSec * 38) * 0.28 * u;
          tb.customerRig.umbrellaGroup.scale.set(0.22 + u * 0.78, 1, 0.22 + u * 0.78);
        } else {
          tb.customerRig.umbrellaGroup.visible = tb.customerPos.z > 7.45;
          tb.customerRig.umbrellaGroup.rotation.z = 0;
          tb.customerRig.umbrellaGroup.scale.setScalar(1);
        }
      }
    } else if (tb.phase === 'seated' && tb.order && tb.customerRig) {
      tb.customerRig.bodyGroup.position.y = -0.14 + Math.sin(timeSec * 2.2 + tb.index) * 0.015;
      const patRatio = tb.order.maxPatienceSec > 0 ? tb.order.remainingPatienceSec / tb.order.maxPatienceSec : 1;
      const isImpatient = !save.zenMode && patRatio < 0.32;
      tb.mood = isImpatient ? 'impatient' : 'neutral';
      tb.customerRig.smileMesh.visible = !isImpatient;
      tb.customerRig.frownMesh.visible = isImpatient;
      tb.customerRig.browLeft.rotation.z = isImpatient ? -0.22 : 0;
      tb.customerRig.browRight.rotation.z = isImpatient ? 0.22 : 0;

      if (tb.waveTimer > 0) {
        tb.waveTimer = Math.max(0, tb.waveTimer - dt);
        tb.customerRig.leftArmPivot.rotation.z = -2.15 + Math.sin(timeSec * 14) * 0.25;
      } else {
        tb.customerRig.leftArmPivot.rotation.z += (0.14 - tb.customerRig.leftArmPivot.rotation.z) * Math.min(1, dt * 8);
      }

      if (isImpatient && !tb.reminded) {
        tb.reminded = true;
        const profile = CUSTOMERS_STORY_CONFIG.find((c) => c.id === tb.order?.customerId);
        if (profile) {
          ctx.callbacks.onCustomerWhisper?.(
            localizeCustomer(profile.id, 'name', profile.name, save.language),
            localizeCustomer(profile.id, 'role', profile.roleTitle, save.language),
            waitingLine(profile.id, save.language)
          );
        }
      }

      let targetHeadY = Math.sin(timeSec * (isImpatient ? 3.2 : 0.9) + tb.index * 2) * (isImpatient ? 0.24 : 0.16);
      if (distToChef < 3.6) {
        const toChefWorld = Math.atan2(ctx.chefPos.x - tb.customerPos.x, ctx.chefPos.z - tb.customerPos.z);
        let rel = toChefWorld - tb.customerRig.root.rotation.y;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        targetHeadY = Math.max(-0.68, Math.min(0.68, rel));
      }
      tb.customerRig.headGroup.rotation.y += (targetHeadY - tb.customerRig.headGroup.rotation.y) * Math.min(1, dt * 6);
      tb.customerRig.headGroup.rotation.z = isImpatient ? Math.sin(timeSec * 8.5) * 0.08 : 0;
      if (tb.customerRig.vipHalo) {
        tb.customerRig.vipHalo.rotation.z += dt * 1.2;
      }

      if (!save.zenMode) {
        const patFactor = ctx.getActiveCounterStation() ? 0.45 : 1.0;
        tb.order.remainingPatienceSec = Math.max(0, tb.order.remainingPatienceSec - dt * patFactor);
      } else {
        tb.order.remainingPatienceSec = tb.order.maxPatienceSec * 0.85;
      }

      if (!save.zenMode && tb.order.remainingPatienceSec <= 0) {
        const cid = tb.order.customerId;
        sendCustomerLeaving3D(state, tb.customerRig, tb.customerPos, tb.companion);
        tb.customerRig = null;
        tb.companion = undefined;
        tb.order = null;
        tb.phase = 'empty';
        clearGroup(tb.rig.dishAnchor);
        ctx.audio.playTapPlop(175);
        ctx.callbacks.onWalkOut(cid);
      }
    } else if (tb.phase === 'eating' && tb.order && tb.customerRig) {
      if (tb.talkState !== 'talking') tb.eatTimer -= dt;
      const pleased = tb.pendingOutcome?.isPass ?? false;
      tb.mood = pleased ? 'happy' : 'upset';
      tb.customerRig.smileMesh.visible = pleased;
      tb.customerRig.frownMesh.visible = !pleased;
      tb.customerRig.browLeft.rotation.z = pleased ? 0.08 : -0.25;
      tb.customerRig.browRight.rotation.z = pleased ? -0.08 : 0.25;
      tb.customerRig.leftArmPivot.rotation.z += (0.14 - tb.customerRig.leftArmPivot.rotation.z) * Math.min(1, dt * 8);
      tb.customerRig.headGroup.rotation.x = pleased ? 0.14 + Math.sin(timeSec * 6.5) * 0.08 : 0.04;
      tb.customerRig.headGroup.rotation.y = pleased ? Math.sin(timeSec * 1.4) * 0.08 : Math.sin(timeSec * 8) * 0.26;
      tb.customerRig.rightArmPivot.rotation.x = -0.75 + Math.sin(timeSec * 6.2) * 0.34;
      tb.customerRig.rightArmPivot.rotation.z = -0.18 + Math.cos(timeSec * 6.2) * 0.12;
      if (Math.random() < dt * 2.2) {
        ctx.spawnSteamPuff(tb.pos.x, 1.15, tb.pos.z, false);
      }
      if (tb.eatTimer <= 0) {
        sendCustomerLeaving3D(state, tb.customerRig, tb.customerPos, tb.companion);
        tb.customerRig = null;
        tb.companion = undefined;
        tb.order = null;
        clearGroup(tb.rig.dishAnchor);
        tb.rig.dirtyAnchor.add(createDish3D('dirty', ctx.pbr));
        tb.rig.coinAnchor.add(createCoinStack3D(ctx.pbr));
        tb.talkState = 'none';
        tb.phase = 'needs_clean';
        tb.cleanProgress = 0;
      }
    } else if (tb.phase === 'needs_clean') {
      tb.rig.coinAnchor.rotation.y += dt * 2.2;
      if (isChefNear) {
        ctx.setChefWorkPose('cleaning');
        tb.cleanProgress += dt * 2.5;
        if (tb.cleanProgress >= 1) {
          completeTableCleanup3D(ctx, tb);
        }
      }
    }
  }

  state.ambientReactionCooldown -= dt;
  if (state.ambientReactionCooldown <= 0) {
    state.ambientReactionCooldown = 22 + Math.random() * 14;
    const hasCat = save.ownedUpgrades.includes('calico_cat');
    const nearDawn = !isEndless && completed >= Math.max(5, ordersPerShift - 2);
    if (hasCat || nearDawn) {
      const talkative = ctx.tables.find(
        (t) => (t.phase === 'seated' || t.phase === 'eating') && t.order && t.mood !== 'impatient'
      );
      if (talkative?.order) {
        const reactLine = getAmbientGuestReaction(hasCat, nearDawn, save.language);
        const prof = CUSTOMERS_STORY_CONFIG.find((c) => c.id === talkative.order?.customerId);
        if (reactLine && prof) {
          ctx.callbacks.onCustomerWhisper?.(
            localizeCustomer(prof.id, 'name', prof.name, save.language),
            localizeCustomer(prof.id, 'role', prof.roleTitle, save.language),
            reactLine
          );
        }
      }
    }
  }

  for (let i = state.leavingGuests.length - 1; i >= 0; i--) {
    const lg = state.leavingGuests[i]!;
    lg.life += dt;
    const goal =
      lg.waypoints.length > 0
        ? lg.waypoints[0]!
        : state.tmpExitGoal.set(lg.pos.x, -0.06, 13.8);
    const ldx = goal.x - lg.pos.x;
    const ldz = goal.z - lg.pos.z;
    const ld = Math.hypot(ldx, ldz);
    if (ld < 0.22 && lg.waypoints.length > 0) {
      lg.waypoints.shift();
    } else if (ld > 0.01) {
      const lStep = Math.min(ld, dt * 3.55);
      lg.pos.x += (ldx / ld) * lStep;
      lg.pos.z += (ldz / ld) * lStep;
      lg.rig.root.rotation.y = Math.atan2(ldx, ldz);
    }
    lg.pos.y = lg.pos.z > 7.9 ? -0.06 : lg.pos.z > 4.8 ? -0.04 : 0;
    lg.rig.root.position.copy(lg.pos);
    lg.rig.umbrellaGroup.visible = lg.pos.z > 7.45;
    lg.rig.umbrellaGroup.rotation.z = 0;
    lg.rig.umbrellaGroup.scale.setScalar(1);
    const stride = Math.sin(timeSec * 9 + i);
    lg.rig.bodyGroup.position.y = Math.abs(stride) * 0.065;
    lg.rig.leftLegPivot.rotation.x = stride * 0.5;
    lg.rig.rightLegPivot.rotation.x = -stride * 0.5;
    if (lg.companion) {
      lg.companion.bodyGroup.position.y = Math.abs(stride) * 0.055;
      lg.companion.leftLegPivot.rotation.x = -stride * 0.48;
      lg.companion.rightLegPivot.rotation.x = stride * 0.48;
    }
    if (lg.life > 5.8 || lg.pos.z > 13.5) {
      ctx.scene.remove(lg.rig.root);
      disposeObject3D(lg.rig.root);
      state.leavingGuests.splice(i, 1);
    }
  }
}

export function updateBusserHelper3D(
  ctx: CustomerSystemContext,
  state: CustomerSystemState,
  dt: number
): void {
  if (!ctx.helperRig.root.visible) return;
  const timeSec = ctx.getTimeSec();
  const blink = (timeSec + 1.7) % 3.9;
  ctx.helperRig.eyesGroup.scale.y = blink > 3.78 ? 0.12 : 1.0;

  const save = ctx.callbacks.getSave();
  const helperLv = Math.min(3, Math.max(0, save.helperLevel));
  const dirtyTable = ctx.tables.find((t) => t.phase === 'needs_clean') ?? null;
  // Bé Phụ Bếp Lv.3 khi rảnh tự động đi châm nước dùng / thêm than nếu bếp xuống <= 15%
  const lowFuelStation =
    !dirtyTable && helperLv >= 3 && !save.zenMode && ctx.stations
      ? ctx.stations.find(
          (s) => s.unlocked && (s.id === 'noodle' || s.id === 'grill') && !s.cooking && s.fuel <= 15
        ) ?? null
      : null;

  const targetX = dirtyTable
    ? dirtyTable.pos.x > 0
      ? dirtyTable.pos.x - 1.32
      : dirtyTable.pos.x + 1.32
    : lowFuelStation
      ? lowFuelStation.pos.x
      : HELPER_HOME_POS.x;
  const targetZ = dirtyTable
    ? dirtyTable.pos.z - 0.1
    : lowFuelStation
      ? lowFuelStation.pos.z + 1.42
      : HELPER_HOME_POS.z;
  const targetKey = dirtyTable
    ? `table_${dirtyTable.index}`
    : lowFuelStation
      ? `refill_${lowFuelStation.id}`
      : 'home';

  if (state.helperTargetKey !== targetKey) {
    state.helperTargetKey = targetKey;
    state.helperWaypoints = buildSafeFloorWaypoints(
      state.helperPos.x,
      state.helperPos.z,
      targetX,
      targetZ,
      ctx.tables
    );
  }

  const dx = targetX - state.helperPos.x;
  const dz = targetZ - state.helperPos.z;
  const dist = Math.hypot(dx, dz);

  if (dist > 0.22) {
    while (state.helperWaypoints.length > 0) {
      const wp = state.helperWaypoints[0]!;
      if (Math.hypot(wp.x - state.helperPos.x, wp.z - state.helperPos.z) < 0.24) {
        state.helperWaypoints.shift();
      } else {
        break;
      }
    }
    const navPt = state.helperWaypoints.length > 0 ? state.helperWaypoints[0]! : null;
    const navX = navPt ? navPt.x : targetX;
    const navZ = navPt ? navPt.z : targetZ;
    const ndx = navX - state.helperPos.x;
    const ndz = navZ - state.helperPos.z;
    const nDist = Math.max(0.001, Math.hypot(ndx, ndz));
    const helperLv = Math.min(3, Math.max(0, ctx.callbacks.getSave().helperLevel));
    const speed = 4.6 * (1 + helperLv * 0.28);
    const nx = ndx / nDist;
    const nz = ndz / nDist;
    const step = Math.min(nDist, speed * dt);
    const safe = resolveTableCollision(state.helperPos.x + nx * step, state.helperPos.z + nz * step, ctx.tables);
    state.helperPos.x = safe.x;
    state.helperPos.z = safe.z;
    state.helperPos.y = safe.z > 4.8 ? -0.04 : 0;
    ctx.helperRig.root.position.copy(state.helperPos);

    const targetYaw = Math.atan2(nx, nz);
    let diff = targetYaw - state.helperYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    state.helperYaw += diff * Math.min(1, dt * 11);
    ctx.helperRig.root.rotation.y = state.helperYaw;

    state.helperWalkTime += dt * 11;
    ctx.helperRig.bodyGroup.position.y = Math.abs(Math.sin(state.helperWalkTime)) * 0.065;
    ctx.helperRig.leftLegPivot.rotation.x = Math.sin(state.helperWalkTime) * 0.52;
    ctx.helperRig.rightLegPivot.rotation.x = -Math.sin(state.helperWalkTime) * 0.52;
    ctx.helperRig.rightArmPivot.rotation.x = -Math.sin(state.helperWalkTime) * 0.35;
    ctx.helperRig.rightArmPivot.rotation.z *= 0.8;
  } else if (dirtyTable) {
    const lookYaw = Math.atan2(dirtyTable.pos.x - state.helperPos.x, dirtyTable.pos.z - state.helperPos.z);
    let diff = lookYaw - state.helperYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    state.helperYaw += diff * Math.min(1, dt * 10);
    ctx.helperRig.root.rotation.y = state.helperYaw;
    ctx.helperRig.leftLegPivot.rotation.x *= 0.82;
    ctx.helperRig.rightLegPivot.rotation.x *= 0.82;
    ctx.helperRig.rightArmPivot.rotation.x = -0.82;
    ctx.helperRig.rightArmPivot.rotation.z = Math.sin(timeSec * 14) * 0.36;
    const helperLvNow = helperLv;
    dirtyTable.cleanProgress += dt * (1.65 * (1 + helperLvNow * 0.32));
    if (dirtyTable.cleanProgress >= 1) {
      completeTableCleanup3D(ctx, dirtyTable);
      if (helperLvNow >= 2) {
        const bonus = helperLvNow === 3 ? 10 : 5;
        ctx.callbacks.onKitchenBonus?.(
          bonus,
          4,
          ''
        );
      }
    }
  } else if (lowFuelStation) {
    lowFuelStation.fuel = 100;
    lowFuelStation.refillAnimT = 0.8;
    const isEn = save.language === 'en';
    const pan = panFromX(lowFuelStation.pos.x);
    if (lowFuelStation.id === 'noodle') {
      ctx.audio.playBrothPour(pan);
      ctx.spawnSteamPuff(lowFuelStation.pos.x, 1.56, lowFuelStation.pos.z, false);
    } else {
      ctx.audio.playCharcoalSizzle(pan);
      ctx.spawnSparkBurst(lowFuelStation.pos.x, 1.45, lowFuelStation.pos.z, 8, 0xfb923c);
    }
    ctx.spawnFloatingPopupAt(
      lowFuelStation.pos,
      isEn ? 'Topped up' : 'Châm rồi nha',
      '#fde68a'
    );
    ctx.callbacks.onKitchenBonus?.(
      3,
      3,
          ''
    );
  } else {
    ctx.helperRig.bodyGroup.position.y = Math.sin(timeSec * 2.4 + 1.2) * 0.012;
    ctx.helperRig.leftLegPivot.rotation.x *= 0.85;
    ctx.helperRig.rightLegPivot.rotation.x *= 0.85;
    ctx.helperRig.rightArmPivot.rotation.x *= 0.85;
    ctx.helperRig.rightArmPivot.rotation.z *= 0.85;
  }
}
