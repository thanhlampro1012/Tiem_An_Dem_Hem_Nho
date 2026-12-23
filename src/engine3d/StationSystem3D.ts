import * as THREE from 'three';
import type { ProceduralAsmrAudio } from '../audio/ProceduralAsmrAudio.ts';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { localizeCustomer, localizeStationName } from '../data/I18n.ts';
import type { PlatformBridge } from '../platform/PlatformBridge.ts';
import {
  evaluateHeatQuality,
  scoreSingleDish,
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

export function resetPrepToolVisuals3D(st: StationRuntimeState): void {
  st.scoopKind = 'none';
  st.scoopT = 0;
  if (st.rig.pourStreamMesh) st.rig.pourStreamMesh.visible = false;
  if (st.rig.tongsRig && st.id === 'noodle') st.rig.tongsRig.visible = false;
  if (st.rig.iceScoopRig) st.rig.iceScoopRig.visible = false;
  if (st.rig.sealerLeverRig) st.rig.sealerLeverRig.rotation.x = 0;
  if (st.rig.strainerRig) {
    st.rig.strainerRig.position.set(-0.24, 1.46, -0.1);
    st.rig.strainerRig.rotation.set(0, 0, 0);
  }
  if (st.rig.ladleRig) {
    st.rig.ladleRig.position.set(0.54, 1.48, -0.12);
    st.rig.ladleRig.rotation.set(0, 0, 0);
  }
}

export function canDirectBarDeliver3D(
  ctx: StationSystemContext,
  st: StationRuntimeState,
  prepared: ReturnType<typeof finishRecipe>
): boolean {
  return ctx.tables.slice(0, 2).some(
    (tb) =>
      tb.phase === 'seated' &&
      Math.abs(tb.pos.x - st.pos.x) < 5.5 &&
      tb.order?.items.some(
        (item, i) => !tb.fulfilledSlots[i] && scoreSingleDish(prepared, item, ctx.bonuses.goldenZoneBonus) === 100
      )
  );
}

function completePrepDish3D(
  ctx: StationSystemContext,
  st: StationRuntimeState,
  save: SaveDataV1
): void {
  const prepared = finishRecipe(st.recipe, st.progress, st.flipped);
  const canBarDeliver = canDirectBarDeliver3D(ctx, st, prepared);
  if (ctx.getHeldCount() >= ctx.getMaxCarry() && !canBarDeliver) {
    st.pendingFinish = true;
    if (ctx.getHeatHintCooldown() === 0) {
      ctx.setHeatHintCooldown(1.5);
      ctx.callbacks.onToast(
        save.language === 'en'
          ? 'Your hands are full. Serve something first.'
          : 'Hết tay cầm rồi. Mang bớt ra bàn đã.'
      );
    }
    ctx.emitCounterPrepState();
    return;
  }
  st.pendingFinish = false;
  const finished: HeldDishItem = {
    station: st.id,
    dishLabel: st.cookingDishLabel,
    prepared,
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
  ctx.emitCounterPrepState();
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
      st.scoopKind = 'ice';
      st.scoopT = ice ? 0.01 : 0.42;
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
  const effectiveId = activeId ?? (ctx.getFirstPersonMode() ? ctx.getNearbyStationId() : null);
  if (!effectiveId) return;
  if (action === 'exit') {
    ctx.exitCounterMode();
    return;
  }
  const st = ctx.stations.find((s) => s.id === effectiveId);
  if (!st) {
    ctx.exitCounterMode();
    return;
  }
  const bonuses = ctx.bonuses;
  const pan = panFromX(st.pos.x);
  const save = ctx.getSave();
  const isEn = save.language === 'en';
  const isHeatStation = st.id === 'grill' || st.id === 'fryer';

  if ((st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15) {
    st.fuel = 100;
    st.refillAnimT = 0.8;
    ctx.fpRig.triggerSwing();
    if (st.id === 'noodle') {
      ctx.audio.playBrothPour(pan);
      ctx.spawnSteamPuff(st.pos.x - 0.35, 1.56, st.pos.z - 0.05, false);
      ctx.spawnSteamPuff(st.pos.x + 0.35, 1.56, st.pos.z - 0.05, false);
      ctx.spawnFloatingPopupAt(st.pos, isEn ? 'Full pot' : 'Đầy nồi', '#fde68a');
      ctx.callbacks.onKitchenBonus?.(3, 4, '');
    } else {
      ctx.audio.playCharcoalSizzle(pan);
      ctx.spawnSparkBurst(st.pos.x, 1.45, st.pos.z, 10, 0xfb923c);
      ctx.spawnFloatingPopupAt(st.pos, isEn ? 'Glowing' : 'Than hồng', '#fdba74');
      ctx.callbacks.onKitchenBonus?.(3, 4, '');
    }
    ctx.platform.triggerHaptic('medium');
    ctx.emitCounterPrepState();
    return;
  }

  if (!isHeatStation) {
    const maxCarry = ctx.getMaxCarry();
    const pendingBarReady =
      st.cooking && canDirectBarDeliver3D(ctx, st, finishRecipe(st.recipe, st.progress, st.flipped));
    if (ctx.getHeldCount() >= maxCarry && !pendingBarReady) {
      const nextRecipe = st.cooking ? st.recipe : ctx.getRequestedDishVisual(st.id).recipe;
      if (!canDirectBarDeliver3D(ctx, st, finishRecipe(nextRecipe, 0, false))) {
        ctx.callbacks.onToast(
          isEn ? 'Your hands are full. Serve something first.' : 'Hết tay cầm rồi. Mang bớt ra bàn đã.'
        );
        ctx.exitCounterMode();
        return;
      }
    }
    if (!st.cooking) {
      st.cooking = true;
      st.progress = 0;
      st.prepStep = 0;
      st.pourBonusClaimed = false;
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
    // Cửa sổ Tactile Golden Pour tùy chọn: bấm đúng nhịp giữa dòng rót [0.25..0.85] (~0.54s) nhận +5 Xu & +3 XP
    const inGoldenPour =
      st.prepStep === 2 &&
      !st.pourBonusClaimed &&
      (st.scoopKind === 'ladle' || st.scoopKind === 'pour_drink') &&
      st.scoopT >= 0.25 &&
      st.scoopT <= 0.85;
    if (inGoldenPour) {
      st.pourBonusClaimed = true;
      ctx.audio.playGoldenDing(pan);
      ctx.spawnSparkBurst(st.pos.x, 1.58, st.pos.z + 0.3, 9, 0xfbbf24);
      ctx.spawnFloatingPopupAt(st.pos, isEn ? 'Steady hand, +5k' : 'Khéo tay, +5k', '#fde68a');
      ctx.callbacks.onKitchenBonus?.(
        5,
        3,
        ''
      );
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
    st.searedStage = st.id === 'grill' ? 1 : 3;
    const visual = ctx.getRequestedDishVisual(st.id);
    st.recipe = visual.recipe;
    st.cookingDishLabel = visual.label;
    st.cookingColor = visual.color;
    clearGroup(st.rig.activeFoodAnchor);
    st.rig.activeFoodAnchor.add(
      createDish3D(st.id, ctx.pbr, visual.color, false, st.id === 'grill' ? 1 : 3, st.recipe)
    );
    ctx.setFoodBounceTimer(0.24);
    ctx.fpRig.triggerSwing();
    if (st.id === 'grill') ctx.audio.playCharcoalSizzle(pan);
    else ctx.audio.playDeepFryCrackle(pan);
    ctx.platform.triggerHaptic('medium');
    ctx.emitCounterPrepState();
    return;
  }

  const idealMin = st.id === 'grill' ? 68 : 70;
  const idealMax = st.id === 'grill' ? 88 : 90;
  const isGrill = st.id === 'grill';
  const sideAEval = isGrill ? evaluateHeatQuality(st.sideAHeat, idealMin, idealMax, bonuses.goldenZoneBonus) : null;
  const sideBEval = isGrill ? evaluateHeatQuality(st.sideBHeat, idealMin, idealMax, bonuses.goldenZoneBonus) : null;

  // Nếu Mặt 1 đã cháy thì cho gắp bỏ ngay thay vì ép lật sang Mặt 2
  if (
    isGrill &&
    !st.flipped &&
    sideAEval!.status !== 'burnt' &&
    (action === 'flip' || st.sideAHeat >= 20)
  ) {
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
      sideAEval!.status === 'golden'
        ? isEn ? 'Golden!' : 'Vàng đẹp!'
        : isEn ? 'A little early' : 'Hơi sớm';
    const flipColor = sideAEval!.status === 'golden' ? '#86efac' : '#fde68a';
    ctx.spawnFloatingPopupAt(st.pos, flipMsg, flipColor);
    ctx.platform.triggerHaptic('medium');
    ctx.emitCounterPrepState();
    return;
  }

  const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, bonuses.goldenZoneBonus);
  const canGrab = isGrill
    ? (st.flipped && (sideBEval!.status === 'golden' || sideBEval!.status === 'burnt' || st.sideBHeat >= 55)) ||
      (!st.flipped && sideAEval!.status === 'burnt')
    : heatEval.status === 'golden' || heatEval.status === 'burnt' || st.autoHeld || st.progress >= 55;
  if (!canGrab && ctx.getHeatHintCooldown() === 0) {
    ctx.setHeatHintCooldown(1.2);
    ctx.callbacks.onToast(
      isEn
        ? isGrill && !st.flipped
          ? 'Not yet. Wait for the yellow part, then flip.'
          : isGrill
            ? 'Not yet. Wait for the yellow part.'
            : 'Not yet. Wait for the bell.'
        : isGrill && !st.flipped
          ? 'Khoan. Tới vạch vàng hãy lật.'
          : isGrill
            ? 'Khoan. Tới vạch vàng hãy gắp.'
            : 'Khoan. Nghe chuông hãy vớt.'
    );
  }
  if (canGrab) {
    const isGolden = isGrill
      ? sideAEval!.status === 'golden' && sideBEval!.status === 'golden'
      : heatEval.status === 'golden';
    const isBurnt = isGrill
      ? sideAEval!.status === 'burnt' || sideBEval!.status === 'burnt'
      : heatEval.status === 'burnt';
    const prepared = finishRecipe(
      st.recipe,
      isGrill ? st.sideAHeat : st.progress,
      st.flipped,
      isGrill ? st.sideBHeat : undefined
    );
    const canBarDeliver = !isBurnt && canDirectBarDeliver3D(ctx, st, prepared);
    if (ctx.getHeldCount() >= ctx.getMaxCarry() && !canBarDeliver) {
      ctx.callbacks.onToast(isEn ? 'Your hands are full. Serve something first.' : 'Hết tay cầm rồi. Mang bớt ra bàn đã.');
      return;
    }
    const finished: HeldDishItem = {
      station: st.id,
      dishLabel: st.cookingDishLabel,
      prepared,
      isGolden,
      isBurnt,
      variantColor: st.cookingColor
    };
    st.cooking = false;
    st.progress = 0;
    st.sideAHeat = 0;
    st.sideBHeat = 0;
    st.flipped = false;
    st.flipAnimT = 0;
    st.autoHeld = false;
    resetPrepToolVisuals3D(st);
    st.rig.activeFoodAnchor.rotation.set(0, 0, 0);
    if (st.id === 'grill' && !save.zenMode) {
      st.fuel = Math.max(0, st.fuel - 25);
    }
    ctx.fpRig.triggerSwing();
    clearGroup(st.rig.activeFoodAnchor);
    ctx.audio.playTapPlop(isBurnt ? 220 : 720, pan);
    ctx.platform.triggerHaptic(isGolden ? 'success' : 'light');
    ctx.deliverOrCarryFinishedDish(st, finished);
    ctx.exitCounterMode();
    ctx.emitCounterPrepState();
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
    const needsRefillRing = (st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15;
    if (needsRefillRing) {
      ringMat.color.setHex(0xfb923c);
      ringMat.opacity = 0.45 + Math.sin(timeSec * 6.5) * 0.18;
    } else if (st.cooking) {
      if (st.id === 'grill' || st.id === 'fryer') {
        const qRing = evaluateHeatQuality(
          st.progress,
          st.id === 'grill' ? 68 : 70,
          st.id === 'grill' ? 88 : 90,
          bonuses.goldenZoneBonus
        );
        if (qRing.status === 'burnt') {
          ringMat.color.setHex(0xef4444);
          ringMat.opacity = 0.68;
        } else if (qRing.status === 'golden') {
          ringMat.color.setHex(0x4ade80);
          ringMat.opacity = 0.6 + Math.sin(timeSec * 8) * 0.16;
        } else {
          ringMat.color.setHex(0xfbbf24);
          ringMat.opacity = 0.4 + Math.sin(timeSec * 4.5) * 0.12;
        }
      } else {
        const inGoldPourRing =
          st.prepStep === 2 &&
          !st.pourBonusClaimed &&
          (st.scoopKind === 'ladle' || st.scoopKind === 'pour_drink') &&
          st.scoopT >= 0.25 &&
          st.scoopT <= 0.85;
        ringMat.color.setHex(inGoldPourRing ? 0x4ade80 : 0xfbbf24);
        ringMat.opacity = inGoldPourRing ? 0.68 : 0.4 + Math.sin(timeSec * 4.5) * 0.12;
      }
    } else {
      ringMat.color.setHex(0xf5c869);
      ringMat.opacity = isNear ? 0.56 : 0.16;
    }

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
      const flipNode = st.rig.activeFoodAnchor.getObjectByName('grill-food-flip');
      if (flipNode) {
        flipNode.rotation.z = (1 - st.flipAnimT) * Math.PI;
        flipNode.position.y = 0.095 + Math.sin(st.flipAnimT * Math.PI) * 0.28;
      } else {
        st.rig.activeFoodAnchor.rotation.z = (1 - st.flipAnimT) * Math.PI;
        st.rig.activeFoodAnchor.position.y = 1.35 + Math.sin(st.flipAnimT * Math.PI) * 0.32;
      }
    } else if (st.id === 'grill') {
      const flipNode = st.rig.activeFoodAnchor.getObjectByName('grill-food-flip');
      if (flipNode) {
        flipNode.rotation.z = st.flipped ? Math.PI : 0;
        flipNode.position.y = 0.095;
      }
      st.rig.activeFoodAnchor.rotation.z = 0;
      st.rig.activeFoodAnchor.position.y = 1.35;
    }

    if (st.scoopKind !== 'none') {
      const speed = st.scoopKind === 'ladle' || st.scoopKind === 'pour_drink' ? 1.12 : st.scoopKind === 'strainer' ? 1.75 : 2.15;
      st.scoopT += dt * speed;
      const u = Math.min(1, st.scoopT);

      if (st.scoopKind === 'strainer' && st.rig.strainerRig) {
        const noodleMesh = st.rig.strainerRig.getObjectByName('strainer-noodle');
        if (noodleMesh) noodleMesh.visible = u < 0.78;
        if (u < 0.35) {
          const k = u / 0.35;
          st.rig.strainerRig.position.set(-0.24, 1.46 + k * 0.42, -0.1 + k * 0.16);
          st.rig.strainerRig.rotation.set(0, 0, Math.sin(u * 40) * 0.12);
        } else if (u < 0.78) {
          const k = (u - 0.35) / 0.43;
          st.rig.strainerRig.position.set(-0.24 + k * 0.42, 1.88 - k * 0.16, 0.06 + k * 0.38);
          st.rig.strainerRig.rotation.set(0, 0, -k * 1.15);
        } else {
          const k = (u - 0.78) / 0.22;
          st.rig.strainerRig.position.set(0.18 - k * 0.42, 1.72 - k * 0.26, 0.44 - k * 0.54);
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
        const nearStation = Math.hypot(ctx.chefPos.x - st.pos.x, ctx.chefPos.z - st.pos.z) < 2.8;
        const inCounter = ctx.getActiveCounterStation() === st.id;
        if ((nearStation || inCounter) && ctx.getHeldCount() < ctx.getMaxCarry()) {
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
            ctx.spawnFloatingPopupAt(st.pos, save.language === 'en' ? 'Lifted' : 'Tự nhấc rồi', '#86efac');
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
        } else if (st.id === 'grill' && !st.burntVisualApplied) {
          const maxGrillHeat = Math.max(st.sideAHeat, st.sideBHeat);
          const targetSear: 1 | 2 | 3 = maxGrillHeat >= 66 ? 3 : maxGrillHeat >= 32 ? 2 : 1;
          if (st.searedStage !== targetSear) {
            st.searedStage = targetSear;
            clearGroup(st.rig.activeFoodAnchor);
            st.rig.activeFoodAnchor.add(createDish3D('grill', ctx.pbr, st.cookingColor, false, targetSear, st.recipe));
          }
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

  const save = ctx.getSave();
  const isEn = save.language === 'en';
  const bonuses = ctx.bonuses;
  const barTb = findWaitingBarTableFor3D(ctx.tables, st.id);
  const barProf = barTb?.order
    ? CUSTOMERS_STORY_CONFIG.find((c) => c.id === barTb.order?.customerId)
    : null;
  const barCustName = barProf ? localizeCustomer(barProf.id, 'name', barProf.name, save.language) : null;
  const stName = localizeStationName(st.id, STATION_NAMES[st.id], save.language);

  if (st.id === 'noodle' || st.id === 'drink') {
    const nextLabels =
      st.id === 'noodle'
        ? isEn
          ? ['Noodles in', 'Pour the broth', 'Toppings on']
          : ['Trụng mì', 'Chan nước', 'Bày đồ ăn kèm']
        : isEn
          ? ['Take a cup', 'Pour', 'Lid on']
          : ['Lấy ly', 'Rót nước', 'Đậy nắp'];
    const hintText = isEn
      ? st.prepStep === 0
        ? 'Tap once and it cooks. Tap again to go faster.'
        : st.prepStep === 1
          ? 'Cooking. Tap to go faster.'
          : 'Almost there.'
      : st.prepStep === 0
        ? 'Bấm một cái là nấu. Bấm thêm thì nhanh hơn.'
        : st.prepStep === 1
          ? 'Đang nấu. Bấm thêm thì nhanh hơn.'
          : 'Sắp xong rồi.';
    const isPourAnim =
      st.prepStep === 2 &&
      !st.pourBonusClaimed &&
      (st.scoopKind === 'ladle' || st.scoopKind === 'pour_drink');
    const inGoldenPour = isPourAnim && st.scoopT >= 0.25 && st.scoopT <= 0.85;
    const label = st.cooking ? st.cookingDishLabel : ctx.getRequestedDishVisual(st.id).label;
    const finalHint = inGoldenPour
      ? isEn
        ? 'Now! Tap while it’s in the yellow.'
        : 'Bấm liền, đang đúng vạch vàng!'
      : isPourAnim
        ? isEn
          ? 'Pouring. Tap in the yellow for a small tip.'
          : 'Đang chan. Bấm đúng vạch vàng được thêm ít tiền.'
        : hintText;
    return {
      canChoose: !st.cooking,
      stationId: st.id,
      stationName: stName,
      dishLabel: label,
      step: st.prepStep,
      totalSteps: 3,
      progressPct: isPourAnim ? Math.min(100, Math.round(st.scoopT * 100)) : Math.round((st.prepStep / 3) * 100),
      status: inGoldenPour ? 'golden' : 'prep',
      flipped: false,
      autoHeld: false,
      primaryLabel: inGoldenPour
        ? isEn
          ? 'Stop here!'
          : 'Dừng ở đây!'
        : nextLabels[Math.min(2, st.prepStep)]!,
      hint: barCustName
        ? isEn
          ? `${finalHint} ${barCustName} is waiting at the counter.`
          : `${finalHint} ${barCustName} ngồi quầy đang đợi.`
        : finalHint,
      barCustomerName: barCustName
    };
  }

  const idealMin = st.id === 'grill' ? 68 : 70;
  const idealMax = st.id === 'grill' ? 88 : 90;
  const pct = Math.min(100, Math.round(st.progress));
  const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, bonuses.goldenZoneBonus);
  const isGrill = st.id === 'grill';
  let primaryLabel = isEn
    ? isGrill ? 'Onto the grill' : 'Basket in'
    : isGrill ? 'Đặt lên vỉ' : 'Thả giỏ vô chảo';
  let hint = isEn
    ? isGrill
      ? 'Flip in the yellow, then do the other side.'
      : 'Lift it at the bell. You can walk away meanwhile.'
    : isGrill
      ? 'Tới vạch vàng thì lật, rồi nướng mặt kia.'
      : 'Nghe chuông thì vớt. Trong lúc đợi cứ đi giao món.';
  if (st.cooking) {
    if (isGrill && !st.flipped) {
      if (heatEval.status === 'burnt') {
        primaryLabel = isEn ? 'Take it off, it’s burnt' : 'Gắp ra, cháy rồi';
        hint = isEn ? 'Too late for this one. Throw it away and start again.' : 'Miếng này hỏng rồi. Bỏ đi, làm miếng khác.';
      } else {
        primaryLabel = isEn
          ? heatEval.status === 'golden' ? 'Flip now' : 'Flip'
          : heatEval.status === 'golden' ? 'Lật liền' : 'Lật';
        hint = isEn
          ? heatEval.status === 'golden' ? 'Golden. Flip it now.' : 'Wait for the yellow part.'
          : heatEval.status === 'golden' ? 'Vàng rồi, lật đi.' : 'Khoan, đợi tới vạch vàng.';
      }
    } else if (heatEval.status === 'golden') {
      primaryLabel = isEn
        ? isGrill ? 'Take it off' : 'Lift it'
        : isGrill ? 'Gắp ra' : 'Vớt lên';
      hint = isEn ? 'Just right. Now.' : 'Vừa tới. Lấy ra liền.';
    } else if (heatEval.status === 'burnt') {
      primaryLabel = isEn ? 'Take it out' : 'Lấy ra';
      hint = isEn ? 'Burnt. Throw it away and cook again.' : 'Cháy rồi. Bỏ đi, nấu lại nha.';
    } else {
      primaryLabel = isEn
        ? isGrill ? 'Other side' : 'Frying'
        : isGrill ? 'Đang nướng mặt kia' : 'Đang chiên';
    }
  }
  const label = st.cooking ? st.cookingDishLabel : ctx.getRequestedDishVisual(st.id).label;
  return {
    canChoose: !st.cooking,
    stationId: st.id,
    stationName: stName,
    dishLabel: label,
    step: st.cooking ? 1 : 0,
    totalSteps: 2,
    progressPct: pct,
    status: st.cooking ? heatEval.status : 'prep',
    flipped: st.flipped,
    autoHeld: st.autoHeld,
    primaryLabel,
    hint,
    barCustomerName: barCustName
  };
}
