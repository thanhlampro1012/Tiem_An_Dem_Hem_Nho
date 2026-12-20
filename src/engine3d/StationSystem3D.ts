import * as THREE from 'three';
import type { ProceduralAsmrAudio } from '../audio/ProceduralAsmrAudio.ts';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import type { PlatformBridge } from '../platform/PlatformBridge.ts';
import {
  evaluateHeatQuality,
  stepFryerHeat,
  stepGrillHeat,
  type UpgradeBonuses
} from '../state/GameCore.ts';
import { finishRecipe } from '../state/KitchenRecipes.ts';
import type { RequestedDish, SaveDataV1, StationId } from '../types/game.ts';
import { clearGroup, panFromX } from './Bistro3DConstants.ts';
import {
  STATION_NAMES,
  type Bistro3DCallbacks,
  type CounterPrepState,
  type HeldDishItem,
  type StationRuntimeState,
  type TableRuntimeState
} from './Bistro3DTypes.ts';
import type { FirstPersonRig3D } from './FirstPersonRig3D.ts';
import { createDish3D } from './KitchenAndProps3D.ts';
import type { BistroPBRBundle } from './ProceduralPBR.ts';

export interface StationSystemContext {
  stations: readonly StationRuntimeState[];
  tables: readonly TableRuntimeState[];
  chefPos: THREE.Vector3;
  pbr: BistroPBRBundle;
  audio: ProceduralAsmrAudio;
  platform: PlatformBridge;
  fpRig: FirstPersonRig3D;
  callbacks: Bistro3DCallbacks;
  bonuses: UpgradeBonuses;
  tmpOneVec: THREE.Vector3;
  getSave: () => SaveDataV1;
  getTimeSec: () => number;
  getFirstPersonMode: () => boolean;
  getActiveCounterStation: () => StationId | null;
  getNearbyStationId: () => StationId | null;
  getFoodBounceTimer: () => number;
  setFoodBounceTimer: (val: number) => void;
  getHeatHintCooldown: () => number;
  setHeatHintCooldown: (val: number) => void;
  getAmbientSteamClock: () => number;
  setAmbientSteamClock: (val: number) => void;
  getMaxCarry: () => number;
  getHeldCount: () => number;
  getRequestedDishVisual: (stationId: StationId) => { recipe: RequestedDish; color: number; label: string };
  spawnSteamPuff: (x: number, y: number, z: number, darkSmoke?: boolean) => void;
  spawnSparkBurst: (x: number, y: number, z: number, count: number, colorHex?: number) => void;
  spawnFloatingPopupAt: (worldPos: THREE.Vector3, text: string, color?: string) => void;
  deliverOrCarryFinishedDish: (st: StationRuntimeState, dish: HeldDishItem) => void;
  exitCounterMode: () => void;
  emitCounterPrepState: () => void;
}

export function findWaitingBarTableFor3D(
  tables: readonly TableRuntimeState[],
  stationId: StationId
): TableRuntimeState | null {
  for (let i = 0; i < Math.min(2, tables.length); i++) {
    const tb = tables[i]!;
    if (tb.phase !== 'seated' || !tb.order) continue;
    const hasSlot = tb.order.items.some(
      (it, idx) => !tb.fulfilledSlots[idx] && it.station === stationId
    );
    if (hasSlot) return tb;
  }
  return null;
}

function resetPrepToolVisuals3D(st: StationRuntimeState): void {
  st.scoopKind = 'none';
  st.scoopT = 0;
  if (st.rig.pourStreamMesh) st.rig.pourStreamMesh.visible = false;
  if (st.rig.tongsRig && st.id === 'noodle') st.rig.tongsRig.visible = false;
  if (st.rig.iceScoopRig) st.rig.iceScoopRig.visible = false;
  if (st.rig.sealerLeverRig) st.rig.sealerLeverRig.rotation.x = 0;
  if (st.rig.strainerRig) {
    st.rig.strainerRig.position.set(-0.46, 1.46, -0.08);
    st.rig.strainerRig.rotation.set(0, 0, 0);
  }
  if (st.rig.ladleRig) {
    st.rig.ladleRig.position.set(0.46, 1.48, -0.1);
    st.rig.ladleRig.rotation.set(0, 0, 0);
  }
}

function completePrepDish3D(
  ctx: StationSystemContext,
  st: StationRuntimeState,
  save: SaveDataV1
): void {
  if (ctx.getHeldCount() >= ctx.getMaxCarry()) {
    st.pendingFinish = true;
    if (ctx.getHeatHintCooldown() === 0) {
      ctx.setHeatHintCooldown(1.5);
      ctx.callbacks.onToast('Khay trên tay đã đầy — giao bớt món rồi lấy nhé.');
    }
    ctx.emitCounterPrepState();
    return;
  }
  st.pendingFinish = false;
  const finished: HeldDishItem = {
    station: st.id,
    dishLabel: st.cookingDishLabel,
    prepared: finishRecipe(st.recipe, st.progress, st.flipped),
    isGolden: false,
    isBurnt: false,
    variantColor: st.cookingColor
  };
  st.cooking = false;
  st.progress = 0;
  st.prepStep = 0;
  if (st.id === 'noodle' && !save.zenMode) {
    st.fuel = Math.max(0, st.fuel - 22);
  }
  clearGroup(st.rig.activeFoodAnchor);
  ctx.deliverOrCarryFinishedDish(st, finished);
  if (ctx.getActiveCounterStation() === st.id) ctx.exitCounterMode();
}

function advancePrepStep3D(
  ctx: StationSystemContext,
  st: StationRuntimeState,
  pan: number
): void {
  const nextStep = Math.min(3, st.prepStep + 1) as 1 | 2 | 3;
  st.prepStep = nextStep;
  st.progress = Math.round((nextStep / 3) * 100);
  ctx.setFoodBounceTimer(0.28);
  ctx.fpRig.triggerSwing();
  clearGroup(st.rig.activeFoodAnchor);
  st.rig.activeFoodAnchor.add(createDish3D(st.id, ctx.pbr, st.cookingColor, false, nextStep, st.recipe));

  if (st.id === 'noodle') {
    if (nextStep === 1) {
      st.scoopKind = 'strainer';
      st.scoopT = 0.01;
      ctx.audio.playTapPlop(440, pan);
    } else if (nextStep === 2) {
      st.scoopKind = 'ladle';
      st.scoopT = 0.01;
      if (st.rig.ladleRig) {
        const liq = st.rig.ladleRig.getObjectByName('ladle-liquid') as THREE.Mesh | undefined;
        if (liq) {
          (liq.material as THREE.MeshStandardMaterial).color.setHex(st.cookingColor);
          liq.visible = true;
        }
      }
      if (st.rig.pourStreamMesh) {
        (st.rig.pourStreamMesh.material as THREE.MeshBasicMaterial).color.setHex(st.cookingColor);
      }
      ctx.audio.playBrothPour(pan);
      ctx.spawnSteamPuff(st.pos.x + 0.18, 1.48, st.pos.z + 0.44, false);
    } else {
      st.scoopKind = 'tongs';
      st.scoopT = 0.01;
      st.pendingFinish = true;
      ctx.audio.playBowlClink(pan);
    }
  } else {
    if (nextStep === 1) {
      const ice = st.recipe.station === 'drink' && st.recipe.hasIce;
      st.scoopKind = ice ? 'ice' : 'none';
      st.scoopT = ice ? 0.01 : 0;
      if (ice) ctx.audio.playIceClink(pan);
      else ctx.audio.playTapPlop(420, pan);
    } else if (nextStep === 2) {
      st.scoopKind = 'pour_drink';
      st.scoopT = 0.01;
      if (st.rig.pourStreamMesh) {
        (st.rig.pourStreamMesh.material as THREE.MeshBasicMaterial).color.setHex(st.cookingColor);
      }
      ctx.audio.playBrothPour(pan);
    } else {
      st.scoopKind = 'seal';
      st.scoopT = 0.01;
      st.pendingFinish = true;
      ctx.audio.playCupSealClack(pan);
    }
  }
  ctx.platform.triggerHaptic(nextStep === 3 ? 'success' : 'light');
  ctx.emitCounterPrepState();
}

export function triggerCounterStep3D(
  ctx: StationSystemContext,
  action: 'primary' | 'flip' | 'exit' = 'primary'
): void {
  const activeId = ctx.getActiveCounterStation();
  if (!activeId) return;
  if (action === 'exit') {
    ctx.exitCounterMode();
    return;
  }
  const st = ctx.stations.find((s) => s.id === activeId);
  if (!st) {
    ctx.exitCounterMode();
    return;
  }
  const bonuses = ctx.bonuses;
  const pan = panFromX(st.pos.x);
  const save = ctx.getSave();
  const isHeatStation = st.id === 'grill' || st.id === 'fryer';

  if ((st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15) {
    st.fuel = 100;
    st.refillAnimT = 0.8;
    ctx.fpRig.triggerSwing();
    if (st.id === 'noodle') {
      ctx.audio.playBrothPour(pan);
      ctx.spawnSteamPuff(st.pos.x - 0.35, 1.56, st.pos.z - 0.05, false);
      ctx.spawnSteamPuff(st.pos.x + 0.35, 1.56, st.pos.z - 0.05, false);
      ctx.spawnFloatingPopupAt(st.pos, '+3 Xu · Đầy nồi', '#fde68a');
      ctx.callbacks.onKitchenBonus?.(3, 4, 'Đã châm đầy nồi nước dùng nóng hổi!');
    } else {
      ctx.audio.playCharcoalSizzle(pan);
      ctx.spawnSparkBurst(st.pos.x, 1.45, st.pos.z, 10, 0xfb923c);
      ctx.spawnFloatingPopupAt(st.pos, '+3 Xu · Than rực', '#fdba74');
      ctx.callbacks.onKitchenBonus?.(3, 4, 'Đã thêm than hồng — vỉ nướng lại rực lửa!');
    }
    ctx.platform.triggerHaptic('medium');
    ctx.emitCounterPrepState();
    return;
  }

  if (!isHeatStation) {
    const maxCarry = ctx.getMaxCarry();
    if (ctx.getHeldCount() >= maxCarry) {
      ctx.callbacks.onToast('Khay trên tay đã đầy — hãy giao bớt món trước.');
      ctx.exitCounterMode();
      return;
    }
    if (!st.cooking) {
      st.cooking = true;
      st.progress = 0;
      st.prepStep = 0;
      const visual = ctx.getRequestedDishVisual(st.id);
      st.recipe = visual.recipe;
      st.cookingDishLabel = visual.label;
      st.cookingColor = visual.color;
    }
    if (st.pendingFinish) {
      resetPrepToolVisuals3D(st);
      completePrepDish3D(ctx, st, save);
      return;
    }
    if (st.scoopKind !== 'none' && st.scoopT > 0 && st.scoopT < 1) {
      resetPrepToolVisuals3D(st);
    }
    advancePrepStep3D(ctx, st, pan);
    return;
  }

  if (!st.cooking) {
    st.cooking = true;
    st.progress = 0;
    st.sideAHeat = 0;
    st.sideBHeat = 0;
    st.flipped = false;
    st.flipAnimT = 0;
    st.goldenNotified = false;
    st.burntVisualApplied = false;
    st.autoHeld = false;
    const visual = ctx.getRequestedDishVisual(st.id);
    st.recipe = visual.recipe;
    st.cookingDishLabel = visual.label;
    st.cookingColor = visual.color;
    clearGroup(st.rig.activeFoodAnchor);
    st.rig.activeFoodAnchor.add(createDish3D(st.id, ctx.pbr, visual.color, false, 3, st.recipe));
    ctx.setFoodBounceTimer(0.24);
    ctx.fpRig.triggerSwing();
    if (st.id === 'grill') ctx.audio.playCharcoalSizzle(pan);
    else ctx.audio.playDeepFryCrackle(pan);
    ctx.platform.triggerHaptic('medium');
    ctx.emitCounterPrepState();
    return;
  }

  if (
    st.id === 'grill' &&
    !st.flipped &&
    (action === 'flip' || st.sideAHeat >= 20)
  ) {
    const sideAEval = evaluateHeatQuality(st.sideAHeat, 68, 88, bonuses.goldenZoneBonus);
    st.flipped = true;
    st.flipAnimT = 1.0;
    st.goldenNotified = false;
    st.progress = st.sideBHeat;
    st.scoopKind = 'brush';
    st.scoopT = 0.01;
    ctx.setFoodBounceTimer(0.3);
    ctx.fpRig.triggerSwing();
    ctx.audio.playSauceBrush(pan);
    ctx.spawnSparkBurst(st.pos.x, 1.5, st.pos.z, 7, 0xfbbf24);
    const flipMsg =
      sideAEval.status === 'golden'
        ? 'Mặt 1 vàng giòn!'
        : sideAEval.status === 'burnt'
          ? 'Mặt 1 hơi cháy!'
          : `Đã lật (Mặt 1 ${Math.round(st.sideAHeat)}%)`;
    const flipColor =
      sideAEval.status === 'golden' ? '#86efac' : sideAEval.status === 'burnt' ? '#fca5a5' : '#fde68a';
    ctx.spawnFloatingPopupAt(st.pos, flipMsg, flipColor);
    ctx.platform.triggerHaptic('medium');
    ctx.emitCounterPrepState();
    return;
  }

  const idealMin = st.id === 'grill' ? 68 : 70;
  const idealMax = st.id === 'grill' ? 88 : 90;
  const isGrill = st.id === 'grill';
  const sideAEval = isGrill ? evaluateHeatQuality(st.sideAHeat, idealMin, idealMax, bonuses.goldenZoneBonus) : null;
  const sideBEval = isGrill ? evaluateHeatQuality(st.sideBHeat, idealMin, idealMax, bonuses.goldenZoneBonus) : null;
  const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, bonuses.goldenZoneBonus);
  const canGrab = isGrill
    ? (st.flipped && (sideBEval!.status === 'golden' || sideBEval!.status === 'burnt' || st.sideBHeat >= 55)) ||
      (!st.flipped && sideAEval!.status === 'burnt')
    : heatEval.status === 'golden' || heatEval.status === 'burnt' || st.autoHeld || st.progress >= 55;
  if (!canGrab && ctx.getHeatHintCooldown() === 0) {
    ctx.setHeatHintCooldown(1.2);
    ctx.callbacks.onToast(
      isGrill && !st.flipped
        ? 'Nướng mặt 1 tới vùng vàng rồi lật nhé.'
        : isGrill
          ? 'Chờ mặt 2 chín vàng rồi gắp nhé.'
          : 'Chờ thêm chút, nghe tiếng chuông rồi lấy món.'
    );
  }
  if (canGrab && ctx.getHeldCount() >= ctx.getMaxCarry()) {
    ctx.callbacks.onToast('Khay đầy rồi, giao bớt món nhé.');
    return;
  }
  if (canGrab) {
    const isGolden = isGrill
      ? sideAEval!.status === 'golden' && sideBEval!.status === 'golden'
      : heatEval.status === 'golden';
    const isBurnt = isGrill
      ? sideAEval!.status === 'burnt' || sideBEval!.status === 'burnt'
      : heatEval.status === 'burnt';
    const finished: HeldDishItem = {
      station: st.id,
      dishLabel: st.cookingDishLabel,
      prepared: finishRecipe(
        st.recipe,
        isGrill ? st.sideAHeat : st.progress,
        st.flipped,
        isGrill ? st.sideBHeat : undefined
      ),
      isGolden,
      isBurnt,
      variantColor: st.cookingColor
    };
    st.cooking = false;
    st.progress = 0;
    st.sideAHeat = 0;
    st.sideBHeat = 0;
    st.flipped = false;
    st.autoHeld = false;
    if (st.id === 'grill' && !save.zenMode) {
      st.fuel = Math.max(0, st.fuel - 25);
    }
    ctx.fpRig.triggerSwing();
    clearGroup(st.rig.activeFoodAnchor);
    ctx.audio.playTapPlop(isBurnt ? 220 : 720, pan);
    ctx.platform.triggerHaptic(isGolden ? 'success' : 'light');
    ctx.deliverOrCarryFinishedDish(st, finished);
    ctx.exitCounterMode();
  }
}

export function updateStations3D(ctx: StationSystemContext, dt: number, save: SaveDataV1): void {
  const bonuses = ctx.bonuses;
  const timeSec = ctx.getTimeSec();
  ctx.setHeatHintCooldown(Math.max(0, ctx.getHeatHintCooldown() - dt));

  const nextSteamClock = ctx.getAmbientSteamClock() + dt;
  if (nextSteamClock >= 0.45) {
    ctx.setAmbientSteamClock(0);
    const noodleSt = ctx.stations[0];
    if (noodleSt && noodleSt.unlocked) {
      ctx.spawnSteamPuff(noodleSt.pos.x - 0.42, 1.56, noodleSt.pos.z - 0.12, false);
    }
    const grillSt = ctx.stations[1];
    if (grillSt && grillSt.unlocked && save.perfPreset !== 'low') {
      ctx.spawnSparkBurst(grillSt.pos.x, 1.38, grillSt.pos.z, 1, 0xff7b29);
    }
  } else {
    ctx.setAmbientSteamClock(nextSteamClock);
  }

  const activeCounter = ctx.getActiveCounterStation();
  const foodBounceTimer = ctx.getFoodBounceTimer();

  for (const st of ctx.stations) {
    if (!st.unlocked) continue;
    const dist = Math.hypot(ctx.chefPos.x - st.pos.x, ctx.chefPos.z - (st.pos.z + 1.15));
    const isNear = dist < 1.45;
    const ringMat = st.rig.highlightRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = isNear ? 0.56 : 0.16;

    if (st.refillAnimT > 0) {
      st.refillAnimT = Math.max(0, st.refillAnimT - dt);
    }
    if (st.rig.coalMesh) {
      const cm = st.rig.coalMesh.material as THREE.MeshStandardMaterial;
      const lowFuel = !save.zenMode && st.fuel <= 15;
      const baseGlow = lowFuel ? 0.42 : st.cooking ? 1.85 : 1.25;
      cm.emissiveIntensity = baseGlow + Math.sin(timeSec * 6.5) * (lowFuel ? 0.08 : 0.25);
    }

    const isHeatStation = st.id === 'grill' || st.id === 'fryer';

    if (st.id === activeCounter && foodBounceTimer > 0) {
      const bounce = 1 + Math.sin((foodBounceTimer / 0.28) * Math.PI) * 0.24;
      st.rig.activeFoodAnchor.scale.set(bounce, 1 / Math.sqrt(bounce), bounce);
    } else {
      st.rig.activeFoodAnchor.scale.lerp(ctx.tmpOneVec, Math.min(1, dt * 12));
    }
    if (st.flipAnimT > 0) {
      st.flipAnimT = Math.max(0, st.flipAnimT - dt * 3.4);
      st.rig.activeFoodAnchor.rotation.z = (1 - st.flipAnimT) * Math.PI;
      st.rig.activeFoodAnchor.position.y = 1.35 + Math.sin(st.flipAnimT * Math.PI) * 0.32;
    } else if (st.id === 'grill') {
      st.rig.activeFoodAnchor.rotation.z = st.flipped ? Math.PI : 0;
      st.rig.activeFoodAnchor.position.y = 1.35;
    }

    if (st.scoopKind !== 'none') {
      const speed = st.scoopKind === 'ladle' || st.scoopKind === 'pour_drink' ? 1.55 : st.scoopKind === 'strainer' ? 1.75 : 2.15;
      st.scoopT += dt * speed;
      const u = Math.min(1, st.scoopT);

      if (st.scoopKind === 'strainer' && st.rig.strainerRig) {
        const noodleMesh = st.rig.strainerRig.getObjectByName('strainer-noodle');
        if (noodleMesh) noodleMesh.visible = u < 0.78;
        if (u < 0.35) {
          const k = u / 0.35;
          st.rig.strainerRig.position.set(-0.46, 1.46 + k * 0.42, -0.08 + k * 0.14);
          st.rig.strainerRig.rotation.set(0, 0, Math.sin(u * 40) * 0.12);
        } else if (u < 0.78) {
          const k = (u - 0.35) / 0.43;
          st.rig.strainerRig.position.set(-0.46 + k * 0.64, 1.88 - k * 0.16, 0.06 + k * 0.38);
          st.rig.strainerRig.rotation.set(0, 0, -k * 1.15);
        } else {
          const k = (u - 0.78) / 0.22;
          st.rig.strainerRig.position.set(0.18 - k * 0.64, 1.72 - k * 0.26, 0.44 - k * 0.52);
          st.rig.strainerRig.rotation.set(0, 0, -1.15 * (1 - k));
        }
      } else if (st.scoopKind === 'ladle' && st.rig.ladleRig) {
        const pouring = u > 0.34 && u < 0.82;
        if (st.rig.pourStreamMesh) {
          st.rig.pourStreamMesh.visible = pouring;
          if (pouring) {
            const pOsc = 0.88 + Math.sin(timeSec * 36) * 0.16;
            st.rig.pourStreamMesh.scale.set(pOsc, 1, pOsc);
          }
        }
        const brothSurf = st.rig.activeFoodAnchor.getObjectByName('dish-broth-surface');
        if (brothSurf && pouring) {
          const fillK = Math.min(1, (u - 0.34) / 0.46);
          brothSurf.scale.setScalar(0.35 + fillK * 0.65);
        }
        if (u < 0.34) {
          const k = u / 0.34;
          st.rig.ladleRig.position.set(0.46 - k * 0.28, 1.48 + k * 0.32, -0.1 + k * 0.54);
          st.rig.ladleRig.rotation.set(0, 0, 0);
        } else if (u < 0.82) {
          const k = Math.min(1, (u - 0.34) / 0.18);
          st.rig.ladleRig.position.set(0.18, 1.8, 0.44);
          st.rig.ladleRig.rotation.set(0, 0, k * 0.92);
        } else {
          const k = (u - 0.82) / 0.18;
          st.rig.ladleRig.position.set(0.18 + k * 0.28, 1.8 - k * 0.32, 0.44 - k * 0.54);
          st.rig.ladleRig.rotation.set(0, 0, 0.92 * (1 - k));
          const liq = st.rig.ladleRig.getObjectByName('ladle-liquid');
          if (liq && k > 0.2) liq.visible = false;
        }
      } else if (st.scoopKind === 'tongs' && st.rig.tongsRig) {
        st.rig.tongsRig.visible = u < 0.96;
        st.rig.tongsRig.position.set(0.68 - Math.sin(u * Math.PI) * 0.5, 1.54 - Math.sin(u * Math.PI) * 0.22, 0.34 + Math.sin(u * Math.PI) * 0.1);
        st.rig.tongsRig.rotation.z = Math.sin(u * Math.PI * 2) * 0.32;
      } else if (st.scoopKind === 'brush' && st.rig.tongsRig) {
        const swing = Math.sin(u * Math.PI);
        st.rig.tongsRig.position.set(0.95 - swing * 1.15, 1.44 + swing * 0.08, 0.2 - swing * 0.24);
        st.rig.tongsRig.rotation.z = Math.sin(u * Math.PI * 4) * 0.45;
      } else if (st.scoopKind === 'ice' && st.rig.iceScoopRig) {
        st.rig.iceScoopRig.visible = u < 0.95;
        const k = Math.sin(u * Math.PI);
        st.rig.iceScoopRig.position.set(-0.62 + k * 0.88, 1.48 + k * 0.24, 0.36);
        st.rig.iceScoopRig.rotation.z = -k * 0.95;
      } else if (st.scoopKind === 'pour_drink') {
        if (st.rig.pourStreamMesh) {
          st.rig.pourStreamMesh.visible = u < 0.85;
          const osc = 0.85 + Math.sin(timeSec * 38) * 0.18;
          st.rig.pourStreamMesh.scale.set(osc, 1, osc);
        }
        const fillScale = Math.min(1, u / 0.82);
        st.rig.activeFoodAnchor.traverse((child) => {
          if (child.name === 'dish-drink-fill') {
            child.scale.y = 0.2 + fillScale * 0.8;
          }
        });
      } else if (st.scoopKind === 'seal' && st.rig.sealerLeverRig) {
        st.rig.sealerLeverRig.rotation.x = Math.sin(u * Math.PI) * 1.25;
      }

      if (u >= 1) {
        resetPrepToolVisuals3D(st);
        if (st.pendingFinish) {
          completePrepDish3D(ctx, st, save);
        } else if (st.cooking && !isHeatStation && st.prepStep > 0 && st.prepStep < 3) {
          advancePrepStep3D(ctx, st, panFromX(st.pos.x));
        }
      }
    } else if (!isHeatStation && st.cooking) {
      if (st.pendingFinish) {
        if (ctx.getHeldCount() < ctx.getMaxCarry()) {
          completePrepDish3D(ctx, st, save);
        }
      } else if (st.prepStep > 0 && st.prepStep < 3) {
        advancePrepStep3D(ctx, st, panFromX(st.pos.x));
      }
    }

    if (!isHeatStation) {
      if (st.cooking && st.id === 'noodle' && Math.random() < dt * 4) {
        ctx.spawnSteamPuff(st.pos.x, 1.56, st.pos.z + 0.25, false);
      }
    } else {
      const idealMin = st.id === 'grill' ? 68 : 70;
      const idealMax = st.id === 'grill' ? 88 : 90;

      if (st.cooking) {
        if (st.id === 'grill') {
          if (!st.flipped) {
            st.sideAHeat = stepGrillHeat(st.sideAHeat, dt, 18);
            st.progress = st.sideAHeat;
          } else {
            st.sideBHeat = stepGrillHeat(st.sideBHeat, dt, 18);
            st.progress = st.sideBHeat;
          }
        } else if (!st.autoHeld) {
          const res = stepFryerHeat(st.progress, dt, bonuses.autoLiftFryer, 15.5);
          st.progress = res.nextHeat;
          if (res.shouldAutoLift) {
            st.autoHeld = true;
            ctx.audio.playGoldenDing(panFromX(st.pos.x));
            ctx.spawnFloatingPopupAt(st.pos, 'Đã nhấc giỏ', '#86efac');
          }
        }

        const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, bonuses.goldenZoneBonus);
        const anyBurnt =
          st.id === 'grill'
            ? evaluateHeatQuality(st.sideAHeat, idealMin, idealMax, bonuses.goldenZoneBonus).status === 'burnt' ||
              evaluateHeatQuality(st.sideBHeat, idealMin, idealMax, bonuses.goldenZoneBonus).status === 'burnt'
            : heatEval.status === 'burnt';
        if (!st.goldenNotified && heatEval.status === 'golden') {
          st.goldenNotified = true;
          ctx.audio.playGoldenDing(panFromX(st.pos.x));
          ctx.spawnSparkBurst(st.pos.x, 1.5, st.pos.z, 6, 0x86efac);
        }
        if (!st.burntVisualApplied && anyBurnt) {
          st.burntVisualApplied = true;
          clearGroup(st.rig.activeFoodAnchor);
          st.rig.activeFoodAnchor.add(createDish3D(st.id, ctx.pbr, 0x3f1d0b, true, 3, st.recipe));
        }
        if (Math.random() < dt * 4.5) {
          ctx.spawnSteamPuff(st.pos.x, 1.52, st.pos.z, anyBurnt);
        }

        if (st.rig.oilFoamMesh) {
          st.rig.oilFoamMesh.visible = !st.autoHeld;
          if (!st.autoHeld) {
            const fScale = 0.94 + Math.sin(timeSec * 18) * 0.08;
            st.rig.oilFoamMesh.scale.set(fScale, fScale, 1);
          }
        }
        if (st.rig.fryerBasket) {
          const shakeY = st.autoHeld ? Math.sin(timeSec * 24) * 0.035 : 0;
          const targetY = (st.autoHeld ? 1.58 : 1.24) + shakeY;
          st.rig.fryerBasket.position.y += (targetY - st.rig.fryerBasket.position.y) * Math.min(1, dt * 8);
        }
      } else {
        if (st.rig.oilFoamMesh) st.rig.oilFoamMesh.visible = false;
        if (st.rig.fryerBasket) {
          st.rig.fryerBasket.position.y += (1.54 - st.rig.fryerBasket.position.y) * Math.min(1, dt * 6);
        }
      }
    }
  }
}

export function buildCounterPrepState3D(ctx: StationSystemContext): CounterPrepState | null {
  const activeId = ctx.getActiveCounterStation();
  const isFps = ctx.getFirstPersonMode();
  const effectiveId = activeId ?? (isFps ? ctx.getNearbyStationId() : null);
  if (!effectiveId) return null;
  const st = ctx.stations.find((s) => s.id === effectiveId);
  if (!st) return null;
  if (isFps && !activeId && !st.cooking) return null;

  const bonuses = ctx.bonuses;
  const barTb = findWaitingBarTableFor3D(ctx.tables, st.id);
  const barProf = barTb?.order
    ? CUSTOMERS_STORY_CONFIG.find((c) => c.id === barTb.order?.customerId)
    : null;

  if (st.id === 'noodle' || st.id === 'drink') {
    const nextLabels =
      st.id === 'noodle'
        ? ['Cho sợi vào tô', 'Chan nước dùng', 'Thêm đồ ăn kèm']
        : ['Chuẩn bị ly', 'Rót nước', 'Dập nắp'];
    const hintText =
      st.prepStep === 0
        ? 'Bấm 1 lần để tự nấu (hoặc bấm thêm để làm nhanh hơn).'
        : st.prepStep === 1
          ? 'Đang tự hoàn thiện… Bấm thêm để làm nhanh hơn.'
          : 'Bước cuối — sắp xong món nóng!';
    const label = st.cooking ? st.cookingDishLabel : ctx.getRequestedDishVisual(st.id).label;
    return {
      canChoose: !st.cooking,
      stationId: st.id,
      stationName: STATION_NAMES[st.id],
      dishLabel: label,
      step: st.prepStep,
      totalSteps: 3,
      progressPct: Math.round((st.prepStep / 3) * 100),
      status: 'prep',
      flipped: false,
      autoHeld: false,
      primaryLabel: nextLabels[Math.min(2, st.prepStep)]!,
      hint: barProf ? `${hintText} (Khách Bar ${barProf.name} đang chờ!)` : hintText,
      barCustomerName: barProf?.name ?? null
    };
  }

  const idealMin = st.id === 'grill' ? 68 : 70;
  const idealMax = st.id === 'grill' ? 88 : 90;
  const pct = Math.min(100, Math.round(st.progress));
  const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, bonuses.goldenZoneBonus);
  const isGrill = st.id === 'grill';
  let primaryLabel = isGrill ? 'Đặt lên vỉ' : 'Nhúng giỏ chiên';
  let hint = isGrill
    ? 'Nướng mặt 1 tới vùng vàng (68–88%), lật rồi nướng mặt 2.'
    : 'Chờ chuông rồi nhấc giỏ. Bạn có thể rời bếp để giao món.';
  if (st.cooking) {
    if (isGrill && !st.flipped) {
      primaryLabel = heatEval.status === 'golden' ? `Lật mặt vàng (${pct}%)` : `Lật mặt 1 (${pct}%)`;
      hint = heatEval.status === 'golden' ? 'Mặt 1 vàng giòn rồi — lật ngay!' : 'Chờ mặt 1 tới vùng vàng rồi lật nhé.';
    } else if (heatEval.status === 'golden') {
      primaryLabel = isGrill ? `Gắp mặt 2 (${pct}%)` : `Vớt vàng giòn (${pct}%)`;
      hint = 'Vừa chín tới, gắp ngay!';
    } else if (heatEval.status === 'burnt') {
      primaryLabel = `Lấy ra ngay (${pct}%)`;
      hint = 'Hơi quá lửa — nhớ bỏ thùng rác nếu cháy!';
    } else {
      primaryLabel = isGrill ? `Mặt 2 đang chín (${pct}%)` : `Đang chín (${pct}%)`;
    }
  }
  const label = st.cooking ? st.cookingDishLabel : ctx.getRequestedDishVisual(st.id).label;
  return {
    canChoose: !st.cooking,
    stationId: st.id,
    stationName: STATION_NAMES[st.id],
    dishLabel: label,
    step: st.cooking ? 1 : 0,
    totalSteps: 2,
    progressPct: pct,
    status: st.cooking ? heatEval.status : 'prep',
    flipped: st.flipped,
    autoHeld: st.autoHeld,
    primaryLabel,
    hint,
    barCustomerName: barProf?.name ?? null
  };
}
