import * as THREE from 'three';
import type { ProceduralAsmrAudio } from '../audio/ProceduralAsmrAudio.ts';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { getNightEventForNight } from '../data/NightEventsConfig.ts';
import { getVisit10Bonus, regularGreeting, waitingLine } from '../data/Regulars.ts';
import { generateCustomerOrder } from '../state/GameCore.ts';
import type { SaveDataV1, StationId } from '../types/game.ts';
import {
  HELPER_HOME_POS,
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
  lastSpawnedCustomerId: string;
  spawnedThisShift: number;
  helperPos: THREE.Vector3;
  helperYaw: number;
  helperWalkTime: number;
  tmpExitGoal: THREE.Vector3;
}

export function createInitialCustomerState(): CustomerSystemState {
  return {
    leavingGuests: [],
    spawnCooldownSec: 0,
    lastSpawnedCustomerId: '',
    spawnedThisShift: 0,
    helperPos: HELPER_HOME_POS.clone(),
    helperYaw: -0.35,
    helperWalkTime: 0,
    tmpExitGoal: new THREE.Vector3()
  };
}

export interface CustomerSystemContext {
  scene: THREE.Scene;
  tables: readonly TableRuntimeState[];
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
  startPos: THREE.Vector3
): void {
  rig.bodyGroup.position.y = 0;
  rig.headGroup.rotation.set(0, 0, 0);
  rig.leftArmPivot.rotation.set(0, 0, 0.14);
  rig.rightArmPivot.rotation.set(0, 0, 0);
  rig.leftLegPivot.rotation.set(0, 0, 0);
  rig.rightLegPivot.rotation.set(0, 0, 0);
  rig.chopsticksGroup.visible = false;
  state.leavingGuests.push({
    rig,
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
    const total =
      outcome.earnedCoins + outcome.tipCoins + outcome.comboBonusCoins + outcome.vipBonusCoins;
    ctx.spawnFloatingPopupAt(tb.pos, `+${total} Xu`, '#f6d186');
    ctx.callbacks.onOrderOutcome(outcome);
    const visits = ctx.callbacks.getSave().customerVisits[outcome.order.customerId] ?? 0;
    const visitBonus = visits === 10 ? getVisit10Bonus(outcome.order.customerId) : null;
    if (visitBonus) {
      const save = ctx.callbacks.getSave();
      ctx.spawnSparkBurst(tb.pos.x, 1.45, tb.pos.z, 14, 0xfbbf24);
      ctx.callbacks.onKitchenBonus?.(
        visitBonus.coins,
        15,
        save.language === 'en' ? visitBonus.toastEn : visitBonus.toastVi
      );
    }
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
      const order = generateCustomerOrder(
        save.level,
        save.sandboxUnlockAll,
        save.ownedUpgrades,
        Math.random,
        state.lastSpawnedCustomerId || undefined,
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
      const cRig = createCustomer3D(profile, ctx.pbr, isVip);
      emptyTable.customerRig = cRig;
      emptyTable.reminded = false;
      const completedVisits = save.customerVisits[profile.id] ?? 0;
      const upcomingVisit = completedVisits + 1;
      order.greetingLine = regularGreeting(order, upcomingVisit, ctx.callbacks.isRainstormRush());
      emptyTable.companion = undefined;
      const visit10 = upcomingVisit === 10 ? getVisit10Bonus(profile.id) : null;
      if (visit10?.spawnCompanion) {
        const student = CUSTOMERS_STORY_CONFIG.find((c) => c.id === 'student_linh')!;
        const companion = createCustomer3D(
          { ...student, coatColor: visit10.companionCoat, hairColor: visit10.companionHair },
          ctx.pbr,
          false
        );
        companion.root.scale.setScalar(0.94);
        companion.root.position.set(0.82, 0, 0.18);
        companion.root.rotation.y = -0.26;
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
        ctx.callbacks.onToast('Khách VIP cuối ca đêm đang bước vào quán — phục vụ chuẩn nhận x1.5 Xu.');
      }
      if (visit10?.rushNextGuest) {
        state.spawnCooldownSec = 1.2;
      } else if (isEndless) {
        const paceDrop = Math.min(2.0, completed * 0.08);
        state.spawnCooldownSec = Math.max(1.8, (ctx.callbacks.isRainstormRush() ? 3.0 : 4.2) - paceDrop);
      } else {
        const baseDelay = save.level < 4 ? 6.5 : ctx.callbacks.isRainstormRush() ? 3.2 : 4.8;
        state.spawnCooldownSec = nightEvent.comboBias ? baseDelay * 0.85 : baseDelay;
      }
    }
  }

  for (const tb of ctx.tables) {
    tb.rig.candleFlame.scale.y = 1.4 + Math.sin(timeSec * 11 + tb.index * 1.9) * 0.22;

    const distToChef = Math.hypot(ctx.chefPos.x - tb.pos.x, ctx.chefPos.z - tb.pos.z);
    const isChefNear = distToChef < 2.05;
    const ringMat = tb.rig.highlightRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = isChefNear && tb.phase !== 'empty' ? 0.54 : 0.1;

    if (tb.customerRig && tb.companion) {
      const step = tb.phase === 'walking_in' ? Math.sin(timeSec * 10) : 0;
      tb.companion.leftLegPivot.rotation.x = step * 0.45;
      tb.companion.rightLegPivot.rotation.x = -step * 0.45;
      tb.companion.headGroup.rotation.y = -0.24 + Math.sin(timeSec * 1.5) * 0.14;
      tb.companion.eyesGroup.scale.y = (timeSec + 0.4) % 3.6 > 3.47 ? 0.12 : 1;
    }
    if (tb.customerRig) {
      const blink = (timeSec + tb.index * 1.1) % 3.8;
      tb.customerRig.eyesGroup.scale.y = blink > 3.68 ? 0.12 : 1.0;
    }

    if (tb.phase === 'walking_in' && tb.customerRig) {
      tb.customerRig.umbrellaGroup.visible = tb.customerPos.z > 7.45;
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
              ctx.callbacks.onCustomerWhisper(prof.name, prof.roleTitle, tb.order.greetingLine);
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
        if (profile) ctx.callbacks.onCustomerWhisper?.(profile.name, profile.roleTitle, waitingLine(profile.id));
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
        sendCustomerLeaving3D(state, tb.customerRig, tb.customerPos);
        tb.customerRig = null;
        tb.order = null;
        tb.phase = 'empty';
        clearGroup(tb.rig.dishAnchor);
        ctx.audio.playTapPlop(175);
        ctx.callbacks.onWalkOut(cid);
      }
    } else if (tb.phase === 'eating' && tb.order && tb.customerRig) {
      tb.eatTimer -= dt;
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
        sendCustomerLeaving3D(state, tb.customerRig, tb.customerPos);
        tb.customerRig = null;
        tb.order = null;
        clearGroup(tb.rig.dishAnchor);
        tb.rig.dirtyAnchor.add(createDish3D('dirty', ctx.pbr));
        tb.rig.coinAnchor.add(createCoinStack3D(ctx.pbr));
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
    const stride = Math.sin(timeSec * 9 + i);
    lg.rig.bodyGroup.position.y = Math.abs(stride) * 0.065;
    lg.rig.leftLegPivot.rotation.x = stride * 0.5;
    lg.rig.rightLegPivot.rotation.x = -stride * 0.5;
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

  const dirtyTable = ctx.tables.find((t) => t.phase === 'needs_clean') ?? null;
  const targetX = dirtyTable
    ? dirtyTable.pos.x > 0
      ? dirtyTable.pos.x - 1.32
      : dirtyTable.pos.x + 1.32
    : HELPER_HOME_POS.x;
  const targetZ = dirtyTable ? dirtyTable.pos.z - 0.1 : HELPER_HOME_POS.z;

  const dx = targetX - state.helperPos.x;
  const dz = targetZ - state.helperPos.z;
  const dist = Math.hypot(dx, dz);

  if (dist > 0.22) {
    let navX = targetX;
    let navZ = targetZ;
    if (Math.abs(state.helperPos.x) > 2.85 && Math.abs(targetZ - state.helperPos.z) > 1.55) {
      navX = state.helperPos.x > 0 ? 2.15 : -2.15;
      navZ = state.helperPos.z;
    }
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
    const helperLv = Math.min(3, Math.max(0, ctx.callbacks.getSave().helperLevel));
    dirtyTable.cleanProgress += dt * (1.65 * (1 + helperLv * 0.32));
    if (dirtyTable.cleanProgress >= 1) {
      completeTableCleanup3D(ctx, dirtyTable);
      if (helperLv >= 2) {
        const bonus = helperLv === 3 ? 10 : 5;
        ctx.callbacks.onKitchenBonus?.(bonus, 4, `Bé Phụ Bếp Lv.${helperLv} dọn nhanh (+${bonus} Xu)`);
      }
    }
  } else {
    ctx.helperRig.bodyGroup.position.y = Math.sin(timeSec * 2.4 + 1.2) * 0.012;
    ctx.helperRig.leftLegPivot.rotation.x *= 0.85;
    ctx.helperRig.rightLegPivot.rotation.x *= 0.85;
    ctx.helperRig.rightArmPivot.rotation.x *= 0.85;
    ctx.helperRig.rightArmPivot.rotation.z *= 0.85;
  }
}
