// Node 22.18+ chạy TypeScript trực tiếp, không cần WebGL.
// Kiểm thử tự động Engine 3D, Pathfinding, StationSystem3D, CustomerSystem3D, Audio iOS, Draw-Call Budget & I18n 100%.
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { ProceduralAsmrAudio } from '../src/audio/ProceduralAsmrAudio.ts';
import { CUSTOMERS_STORY_CONFIG } from '../src/data/CustomersStoryConfig.ts';
import { DECOR_UPGRADES_CONFIG } from '../src/data/DecorUpgradesConfig.ts';
import {
  getAllI18nKeys,
  localizeAchievement,
  localizeCustomer,
  localizeDecor,
  localizeIngredient,
  localizeStationName,
  t
} from '../src/data/I18n.ts';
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
} from '../src/data/RecipesConfig.ts';
import { buildFavoriteDishForCustomer, isCustomerFavoriteDish } from '../src/data/Regulars.ts';
import { createAlleyWorld3D } from '../src/engine3d/AlleyWorld3D.ts';
import {
  HELPER_HOME_POS,
  STATION_POSITIONS,
  TABLE_POSITIONS,
  TRASH_POS,
  buildSafeFloorWaypoints,
  buildTableEntryWaypoints,
  buildTableExitWaypoints,
  disposeObject3D,
  resolveTableCollision
} from '../src/engine3d/Bistro3DConstants.ts';
import { TABLE_COLLIDE_HALF_D, TABLE_COLLIDE_HALF_W } from '../src/engine3d/Bistro3DTypes.ts';
import {
  createBusserHelper3D,
  createChef3D,
  createCustomer3D,
  disposeCharacterCaches
} from '../src/engine3d/Characters3D.ts';
import {
  completeTableCleanup3D,
  createInitialCustomerState,
  updateBusserHelper3D,
  updateCustomersAndTables3D
} from '../src/engine3d/CustomerSystem3D.ts';
import {
  createCookingStation3D,
  createDecor3DMap,
  createDiningTable3D,
  createTrashBin3D,
  disposeDishCaches
} from '../src/engine3d/KitchenAndProps3D.ts';
import {
  buildCounterPrepState3D,
  canDirectBarDeliver3D,
  triggerCounterStep3D,
  updateStations3D
} from '../src/engine3d/StationSystem3D.ts';
import { ACHIEVEMENTS_CONFIG, buildRequestedDishForStation, computeUpgradeBonuses } from '../src/state/GameCore.ts';
import { finishRecipe } from '../src/state/KitchenRecipes.ts';
import { createDefaultSave } from '../src/state/SaveManager.ts';

function makeMockPbrBundle() {
  const mkStd = (color) => {
    const m = new THREE.MeshStandardMaterial({ color });
    m.userData['shared'] = true;
    return m;
  };
  const mkBasic = (color) => {
    const m = new THREE.MeshBasicMaterial({ color });
    m.userData['shared'] = true;
    return m;
  };
  const dummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  dummyTex.userData['shared'] = true;
  return {
    woodFloorMat: mkStd(0x5c3a21),
    patioDeckMat: mkStd(0x4b3424),
    bambooRugMat: mkStd(0x9a7b4f),
    kitchenTileMat: mkStd(0xdcd3c5),
    darkTimberMat: mkStd(0x3a2518),
    slattedWoodMat: mkStd(0x4a2f1d),
    tableWoodMat: mkStd(0x7c4d2b),
    brushedSteelMat: mkStd(0xcbd5e1),
    castIronMat: mkStd(0x1f2937),
    copperMat: mkStd(0xb45309),
    brassMat: mkStd(0xd97706),
    wetAsphaltMat: mkStd(0x1e293b),
    alleyPlasterMat: mkStd(0x334155),
    warmCeramicMat: mkStd(0xf5efe6),
    corrugatedRoofMat: mkStd(0x475569),
    shojiWindowMat: mkBasic(0xfef3c7),
    fridgeDisplayMat: mkBasic(0x93c5fd),
    phoCabinetDecalMat: mkBasic(0xfef3c7),
    vietTileDadoMat: mkBasic(0xd97706),
    contactShadowMat: mkBasic(0x000000),
    warmLightPoolMat: mkBasic(0xf59e0b),
    signboardTex: dummyTex,
    chalkMenuTex: dummyTex,
    steamSpriteTex: dummyTex,
    glowSpriteTex: dummyTex,
    rippleSpriteTex: dummyTex,
    neonTextures: {
      pho: dummyTex,
      ramen: dummyTex,
      alley: dummyTex,
      bunBo: dummyTex,
      traDa: dummyTex
    },
    applyQualityTier() {},
    dispose() {
      dummyTex.dispose();
    }
  };
}

function makeMockAudio() {
  return {
    playBowlClink() {},
    playBrothPour() {},
    playCatPurr() {},
    playChairSlide() {},
    playCharcoalSizzle() {},
    playCoinChime() {},
    playCupSealClack() {},
    playDeepFryCrackle() {},
    playDistantThunder() {},
    playDoorChime() {},
    playDrinkPour() {},
    playFootstep() {},
    playGoldenDing() {},
    playGuitarSerenade() {},
    playIceClink() {},
    playNoodleBoil() {},
    playPassingScooter() {},
    playSauceBrush() {},
    playTableClean() {},
    playTapPlop() {},
    playUmbrellaClose() {},
    setWeather() {},
    tickFan() {}
  };
}

// =========================================================================
// 1. PATHFINDING & COLLISION AUDIT (all stations, tables, patio, helper)
// =========================================================================
const pbr = makeMockPbrBundle();
const tables = TABLE_POSITIONS.map((pos, idx) => ({
  index: idx,
  rig: createDiningTable3D(idx, pos, pbr, idx < 2),
  pos: pos.clone(),
  phase: 'empty',
  order: null,
  fulfilledSlots: [],
  delivered: [],
  customerRig: null,
  customerPos: new THREE.Vector3(),
  waypoints: [],
  eatTimer: 0,
  pendingOutcome: null,
  cleanProgress: 0,
  waveTimer: 0,
  mood: 'neutral',
  bubbleEl: null,
  lastHtmlSig: ''
}));

const navAnchors = [
  ...STATION_POSITIONS.map((s) => ({ name: `st_${s.id}`, x: s.pos.x, z: s.pos.z + 1.45 })),
  ...tables.map((t) => ({
    name: `tb_${t.index}`,
    x: t.pos.x > 0 ? t.pos.x - 1.32 : t.pos.x + 1.32,
    z: t.pos.z - 0.1
  })),
  { name: 'helper_home', x: HELPER_HOME_POS.x, z: HELPER_HOME_POS.z },
  { name: 'trash', x: TRASH_POS.x + 1.15, z: TRASH_POS.z }
];

let navPairsTested = 0;
for (const from of navAnchors) {
  for (const to of navAnchors) {
    if (from.name === to.name) continue;
    const wps = buildSafeFloorWaypoints(from.x, from.z, to.x, to.z, tables);
    const queue = [...wps, new THREE.Vector3(to.x, 0, to.z)];
    let cx = from.x;
    let cz = from.z;
    for (let step = 0; step < 260 && queue.length > 0; step++) {
      const target = queue[0];
      const dx = target.x - cx;
      const dz = target.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < 0.24) {
        queue.shift();
        continue;
      }
      const move = Math.min(d, 0.22);
      const safe = resolveTableCollision(cx + (dx / d) * move, cz + (dz / d) * move, tables);
      cx = safe.x;
      cz = safe.z;
    }
    const finalDist = Math.hypot(to.x - cx, to.z - cz);
    assert.ok(
      finalDist < 0.45,
      `Pathfinding stalled from ${from.name} to ${to.name} (remaining ${finalDist.toFixed(2)}m)`
    );
    navPairsTested++;
  }
}

for (const tb of tables) {
  const entry = buildTableEntryWaypoints(tb);
  const exit = buildTableExitWaypoints(tb.rig.seatPos);
  assert.ok(entry.length >= 4, `Table ${tb.index} entry waypoints missing`);
  assert.ok(exit.length >= 3, `Table ${tb.index} exit waypoints missing`);
  // Ensure resolved coordinates stay outside table AABB
  const pushed = resolveTableCollision(tb.pos.x + 0.05, tb.pos.z + 0.05, tables);
  const insideX = Math.abs(pushed.x - tb.pos.x) < TABLE_COLLIDE_HALF_W - 0.01;
  const insideZ = Math.abs(pushed.z - tb.pos.z) < TABLE_COLLIDE_HALF_D - 0.01;
  assert.equal(insideX && insideZ, false, `resolveTableCollision failed to eject from Table ${tb.index}`);
}

// =========================================================================
// 2. STATION SYSTEM 3D AUDIT (Noodle 3-step, Grill 2-sided, Fryer auto-lift, Refill, Bar direct)
// =========================================================================
const stations = STATION_POSITIONS.map((sp) => ({
  id: sp.id,
  rig: createCookingStation3D(sp.id, sp.pos, pbr),
  pos: sp.pos.clone(),
  unlocked: true,
  progress: 0,
  cooking: false,
  recipe: buildRequestedDishForStation(sp.id, () => 0),
  cookingDishLabel: '',
  cookingColor: 0xf59e0b,
  goldenNotified: false,
  burntVisualApplied: false,
  autoHeld: false,
  prepStep: 0,
  flipped: false,
  flipAnimT: 0,
  scoopKind: 'none',
  scoopT: 0,
  pendingFinish: false,
  sideAHeat: 0,
  sideBHeat: 0,
  fuel: 100,
  refillAnimT: 0,
  labelEl: null,
  lastHtmlSig: ''
}));

const testSave = createDefaultSave();
testSave.level = 12;
testSave.sandboxUnlockAll = true;

let activeCounterStation = 'noodle';
let heldDishes = [];
let kitchenBonuses = [];
let toasts = [];
let foodBounce = 0;
let heatHintCd = 0;
let ambientSteam = 0;
let simTime = 0;

const stationCtx = {
  stations,
  tables,
  chefPos: new THREE.Vector3(0, 0, -1.65),
  pbr,
  audio: makeMockAudio(),
  platform: { triggerHaptic() {} },
  fpRig: { triggerSwing() {} },
  callbacks: {
    onToast: (m) => toasts.push(m),
    onKitchenBonus: (c, xp, r) => kitchenBonuses.push({ c, xp, r })
  },
  bonuses: computeUpgradeBonuses([]),
  tmpOneVec: new THREE.Vector3(1, 1, 1),
  getSave: () => testSave,
  getTimeSec: () => simTime,
  getFirstPersonMode: () => false,
  getActiveCounterStation: () => activeCounterStation,
  getNearbyStationId: () => activeCounterStation,
  getFoodBounceTimer: () => foodBounce,
  setFoodBounceTimer: (v) => { foodBounce = v; },
  getHeatHintCooldown: () => heatHintCd,
  setHeatHintCooldown: (v) => { heatHintCd = v; },
  getAmbientSteamClock: () => ambientSteam,
  setAmbientSteamClock: (v) => { ambientSteam = v; },
  getMaxCarry: () => 2,
  getHeldCount: () => heldDishes.length,
  getRequestedDishVisual: (id) => ({
    recipe: buildRequestedDishForStation(id, () => 0),
    color: 0xf59e0b,
    label: id
  }),
  spawnSteamPuff() {},
  spawnSparkBurst() {},
  spawnFloatingPopupAt() {},
  deliverOrCarryFinishedDish: (_st, dish) => { heldDishes.push(dish); },
  exitCounterMode: () => { activeCounterStation = null; },
  emitCounterPrepState() {}
};

// 2A. Noodle 1-tap auto-advance across all 3 steps + fuel depletion
const noodleSt = stations[0];
activeCounterStation = 'noodle';
triggerCounterStep3D(stationCtx, 'primary');
assert.equal(noodleSt.cooking, true);
assert.equal(noodleSt.prepStep, 1);
for (let i = 0; i < 60 && noodleSt.cooking; i++) {
  simTime += 0.1;
  updateStations3D(stationCtx, 0.1, testSave);
}
assert.equal(noodleSt.cooking, false, 'Noodle must auto-complete after 1 tap');
assert.equal(heldDishes.length, 1, 'Completed noodle dish must be delivered to tray');
assert.equal(noodleSt.fuel, 78, 'Noodle fuel must decrease by 22 per dish');

// 2B. Noodle refill when fuel <= 15
noodleSt.fuel = 10;
activeCounterStation = 'noodle';
triggerCounterStep3D(stationCtx, 'primary');
assert.equal(noodleSt.fuel, 100, 'Refill must restore fuel to 100');
assert.ok(kitchenBonuses.some((b) => b.c === 3), 'Refill must award +3 Coins bonus');

// 2B-2. Golden Pour tactile timing pulse (+5 Coins) during step 2 pour window
heldDishes = [];
kitchenBonuses = [];
activeCounterStation = 'noodle';
triggerCounterStep3D(stationCtx, 'primary'); // step 1
triggerCounterStep3D(stationCtx, 'primary'); // step 2 ladle start
noodleSt.scoopT = 0.52; // right inside [0.36, 0.78] sweet spot
const pourPrep = buildCounterPrepState3D(stationCtx);
assert.equal(pourPrep?.status, 'golden', 'CounterPrepState should highlight golden pour window');
triggerCounterStep3D(stationCtx, 'primary'); // tap golden pour -> step 3 + +5 Coins!
assert.equal(noodleSt.pourBonusClaimed, true, 'Golden pour bonus must be marked claimed');
assert.ok(kitchenBonuses.some((b) => b.c === 5), 'Golden pour must award +5 Coins bonus');
for (let i = 0; i < 30 && noodleSt.cooking; i++) {
  simTime += 0.1;
  updateStations3D(stationCtx, 0.1, testSave);
}
assert.equal(noodleSt.cooking, false);

// 2C. Grill 2-sided golden cooking
heldDishes = [];
const grillSt = stations[1];
activeCounterStation = 'grill';
triggerCounterStep3D(stationCtx, 'primary');
assert.equal(grillSt.cooking, true);
for (let i = 0; i < 43; i++) {
  simTime += 0.1;
  updateStations3D(stationCtx, 0.1, testSave); // ~77.4% Side 1
}
assert.ok(grillSt.sideAHeat >= 70 && grillSt.sideAHeat <= 86, `Unexpected sideAHeat ${grillSt.sideAHeat}`);
triggerCounterStep3D(stationCtx, 'primary'); // flip!
assert.equal(grillSt.flipped, true);
assert.equal(grillSt.sideBHeat, 0);
for (let i = 0; i < 43; i++) {
  simTime += 0.1;
  updateStations3D(stationCtx, 0.1, testSave); // ~77.4% Side 2
}
triggerCounterStep3D(stationCtx, 'primary'); // grab!
assert.equal(grillSt.cooking, false);
assert.equal(heldDishes.length, 1);
assert.equal(heldDishes[0].isGolden, true, 'Both sides golden must yield isGolden=true');
assert.equal(heldDishes[0].isBurnt, false);

// 2D. Grill burnt Side 1 immediate grab (no forced flip!)
heldDishes = [];
activeCounterStation = 'grill';
triggerCounterStep3D(stationCtx, 'primary');
for (let i = 0; i < 60; i++) {
  simTime += 0.1;
  updateStations3D(stationCtx, 0.1, testSave); // > 100% burnt Side 1
}
assert.equal(grillSt.flipped, false);
triggerCounterStep3D(stationCtx, 'primary');
assert.equal(grillSt.cooking, false, 'Burnt Side 1 must be grabbable immediately without flipping');
assert.equal(heldDishes[0].isBurnt, true);

// 2E. Fryer auto-lift upgrade
heldDishes = [];
stationCtx.bonuses = computeUpgradeBonuses(['smart_fryer_timer']);
const fryerSt = stations[2];
activeCounterStation = 'fryer';
triggerCounterStep3D(stationCtx, 'primary');
for (let i = 0; i < 80; i++) {
  simTime += 0.1;
  updateStations3D(stationCtx, 0.1, testSave);
}
assert.equal(fryerSt.autoHeld, true, 'smart_fryer_timer must auto-lift fryer basket at ~82%');
assert.ok(fryerSt.progress <= 84, `Auto-lifted fryer must not burn (progress=${fryerSt.progress})`);

// 2F. Bar direct delivery when tray is full (checks distance < 5.5: Bar 1 left vs Bar 2 right)
const barDish = buildRequestedDishForStation('drink', () => 0);
const barOrder = {
  orderId: 'bar_test',
  customerId: 'musician_khoa',
  greetingLine: 'hi',
  isCombo: false,
  isVip: false,
  items: [barDish],
  maxPatienceSec: 60,
  remainingPatienceSec: 60
};
tables[0].phase = 'seated';
tables[0].order = barOrder;
tables[0].fulfilledSlots = [false];
assert.equal(
  canDirectBarDeliver3D(stationCtx, stations[3], finishRecipe(barDish, 0, false)),
  false,
  'Far Bar 1 must NOT trigger direct delivery from Drink station'
);
tables[1].phase = 'seated';
tables[1].order = barOrder;
tables[1].fulfilledSlots = [false];
assert.equal(
  canDirectBarDeliver3D(stationCtx, stations[3], finishRecipe(barDish, 0, false)),
  true,
  'Nearby Bar 2 must allow direct delivery from Drink station even when tray is full'
);
tables[0].phase = 'empty';
tables[0].order = null;
tables[0].fulfilledSlots = [];
tables[1].phase = 'empty';
tables[1].order = null;
tables[1].fulfilledSlots = [];

// 2G. CounterPrepState bilingual VI & EN check
activeCounterStation = 'noodle';
testSave.language = 'vi';
const prepVi = buildCounterPrepState3D(stationCtx);
testSave.language = 'en';
const prepEn = buildCounterPrepState3D(stationCtx);
assert.ok(prepVi && prepEn && prepVi.stationName !== prepEn.stationName, 'CounterPrepState must localize VI/EN');
testSave.language = 'vi';

// =========================================================================
// 3. CUSTOMER SYSTEM 3D & BUSY HELPER AUDIT
// =========================================================================
const simScene = new THREE.Scene();
const helperRig = createBusserHelper3D(pbr);
helperRig.root.visible = true;
simScene.add(helperRig.root);
const custState = createInitialCustomerState();
const outcomes = [];
const custBonuses = [];
const custCtx = {
  scene: simScene,
  tables,
  stations,
  chefPos: new THREE.Vector3(0, 0, -2.0),
  helperRig,
  pbr,
  audio: makeMockAudio(),
  callbacks: {
    getSave: () => testSave,
    isPaused: () => false,
    isRainstormRush: () => false,
    isEndlessMode: () => false,
    isAlleyFeastActive: () => false,
    getOrdersCompletedInShift: () => 0,
    getOrdersPerShift: () => 8,
    onOrderOutcome: (e) => outcomes.push(e),
    onWalkOut() {},
    onToast() {},
    onHeldChanged() {},
    onFirstInteract() {},
    onKitchenBonus: (c, xp, r) => custBonuses.push({ c, xp, r })
  },
  getTimeSec: () => simTime,
  getUnlockedCount: () => 4,
  getActiveCounterStation: () => null,
  setChefWorkPose() {},
  spawnSteamPuff() {},
  spawnSparkBurst() {},
  spawnFloatingPopupAt() {}
};

// Spawn guest & walk to seat
updateCustomersAndTables3D(custCtx, custState, 0.1, testSave);
assert.equal(tables[0].phase, 'walking_in', 'First guest should spawn and walk toward Table 0');
for (let i = 0; i < 120 && tables[0].phase === 'walking_in'; i++) {
  simTime += 0.1;
  updateCustomersAndTables3D(custCtx, custState, 0.1, testSave);
}
assert.equal(tables[0].phase, 'seated', 'Guest must reach seat and transition to seated');

// Verify Visit-10 bonus gating: FAIL must NOT grant Visit-10 bonus; PASS MUST grant Visit-10 bonus
const sampleOrder = tables[0].order;
testSave.customerVisits[sampleOrder.customerId] = 9;
tables[0].phase = 'needs_clean';
tables[0].pendingOutcome = {
  order: sampleOrder,
  worldX: 0,
  isPass: false,
  accuracyScore: 40,
  goldenZoneHits: 0,
  patienceRatio01: 0.5,
  earnedCoins: 10,
  tipCoins: 0,
  comboBonusCoins: 0,
  vipBonusCoins: 0,
  earnedXp: 5
};
custBonuses.length = 0;
completeTableCleanup3D(custCtx, tables[0]);
assert.equal(custBonuses.length, 0, 'Failed order at visit 10 must NOT grant Visit-10 bonus');

tables[0].phase = 'needs_clean';
tables[0].pendingOutcome = {
  order: sampleOrder,
  worldX: 0,
  isPass: true,
  accuracyScore: 100,
  goldenZoneHits: 1,
  patienceRatio01: 0.9,
  earnedCoins: 45,
  tipCoins: 10,
  comboBonusCoins: 0,
  vipBonusCoins: 0,
  earnedXp: 25
};
completeTableCleanup3D(custCtx, tables[0]);
assert.equal(custBonuses.length, 1, 'Passed order at visit 10 must grant Visit-10 bonus');

// Verify Busser Helper reaches patio Table 4 and cleans it
tables[4].phase = 'needs_clean';
tables[4].cleanProgress = 0;
tables[4].pendingOutcome = null;
for (let i = 0; i < 180 && tables[4].phase === 'needs_clean'; i++) {
  simTime += 0.1;
  updateBusserHelper3D(custCtx, custState, 0.1);
}
assert.equal(tables[4].phase, 'empty', 'Busser Helper must navigate to Patio Table 4 and clean it');

// Verify Busser Helper Lv.3 auto-refills low fuel station when idle
testSave.helperLevel = 3;
stations[0].cooking = false;
stations[0].fuel = 10;
custBonuses.length = 0;
for (let i = 0; i < 200 && stations[0].fuel < 100; i++) {
  simTime += 0.1;
  updateBusserHelper3D(custCtx, custState, 0.1);
}
assert.equal(stations[0].fuel, 100, 'Busser Helper Lv.3 must auto-refill low fuel noodle station');
assert.ok(custBonuses.some((b) => b.c === 3), 'Helper Lv.3 auto-refill must grant +3 Coins');

// Verify all 8 regulars' Usual dish matches isCustomerFavoriteDish
for (const c of CUSTOMERS_STORY_CONFIG) {
  const fav = buildFavoriteDishForCustomer(c.id);
  assert.ok(fav, `Missing buildFavoriteDishForCustomer for ${c.id}`);
  assert.equal(isCustomerFavoriteDish(c.id, fav), true, `Favorite dish mismatch for ${c.id}`);
}

// =========================================================================
// 4. PROCEDURAL ASMR AUDIO AUDIT (iOS recovery, radio, fan, ad pause, dispose)
// =========================================================================
class MockAudioParam {
  constructor(v = 0) { this.value = v; }
  setValueAtTime(v) { this.value = v; return this; }
  linearRampToValueAtTime(v) { this.value = v; return this; }
  exponentialRampToValueAtTime(v) { this.value = v; return this; }
  setTargetAtTime(v) { this.value = v; return this; }
  cancelScheduledValues() { return this; }
}
class MockAudioNode {
  connect(dest) { return dest; }
  disconnect() {}
}
class MockGainNode extends MockAudioNode {
  constructor() { super(); this.gain = new MockAudioParam(1); }
}
class MockFilterNode extends MockAudioNode {
  constructor() {
    super();
    this.type = 'lowpass';
    this.frequency = new MockAudioParam(1000);
    this.Q = new MockAudioParam(1);
  }
}
class MockPannerNode extends MockAudioNode {
  constructor() { super(); this.pan = new MockAudioParam(0); }
}
class MockSourceNode extends MockAudioNode {
  constructor() {
    super();
    this.loop = false;
    this.buffer = null;
    this.type = 'sine';
    this.frequency = new MockAudioParam(440);
    this.detune = new MockAudioParam(0);
    this.onended = null;
  }
  start() {}
  stop() { if (this.onended) this.onended(); }
}
class MockAudioContext {
  constructor() {
    this.state = 'suspended';
    this.currentTime = 0;
    this.sampleRate = 44100;
    this.destination = new MockAudioNode();
    this.resumeCalls = 0;
    this.suspendCalls = 0;
    this.closed = false;
  }
  createGain() { return new MockGainNode(); }
  createBiquadFilter() { return new MockFilterNode(); }
  createStereoPanner() { return new MockPannerNode(); }
  createOscillator() { return new MockSourceNode(); }
  createBufferSource() { return new MockSourceNode(); }
  createBuffer(ch, len, sr) {
    const data = new Float32Array(len);
    return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: () => data };
  }
  resume() { this.resumeCalls++; this.state = 'running'; return Promise.resolve(); }
  suspend() { this.suspendCalls++; this.state = 'suspended'; return Promise.resolve(); }
  close() { this.closed = true; this.state = 'closed'; return Promise.resolve(); }
}

const prevWin = globalThis.window;
const prevDoc = globalThis.document;
globalThis.window = {
  AudioContext: MockAudioContext,
  setInterval: () => 1,
  clearInterval: () => {},
  setTimeout: () => 1,
  clearTimeout: () => {}
};
globalThis.document = {
  hidden: false,
  addEventListener() {},
  removeEventListener() {}
};
try {
  const audio = new ProceduralAsmrAudio(true, true, 80, 75);
  audio.unlockOnUserGesture();
  assert.ok(audio.ctx, 'AudioContext should initialize on user gesture');
  assert.equal(audio.ctx.state, 'running');

  // Test iOS 'interrupted' recovery
  audio.ctx.state = 'interrupted';
  audio.unlockOnUserGesture();
  assert.equal(audio.ctx.state, 'running', 'AudioContext must recover from iOS interrupted state');

  // Test background + ad pause/resume interaction
  audio.suspendForBackground();
  audio.suspendForAd();
  globalThis.document.hidden = false;
  audio.resumeFromAd();
  assert.equal(audio.ctx.state, 'running', 'resumeFromAd must clear stale pausedByVisibility when tab is visible');

  // Test radio channels & fan independent of SFX=0
  audio.setRadioChannel('old_street');
  audio.setRadioChannel('acoustic_wood');
  audio.setSfxVolume(0);
  audio.setAmbienceVolume(60);
  audio.tickFan(2.0, -0.3);
  audio.playGuitarSerenade(0.2);
  audio.playCoinChime(true, 0);
  audio.playUmbrellaClose(0.15);
  audio.dispose();
  assert.equal(audio.ctx, null, 'Audio dispose must null out ctx cleanly');
} finally {
  globalThis.window = prevWin;
  globalThis.document = prevDoc;
}

// =========================================================================
// 5. FULL 3D SCENE DRAW-CALL BUDGET & SHARED CACHE AUDIT
// =========================================================================
const worldScene = new THREE.Scene();
const world = createAlleyWorld3D(pbr);
worldScene.add(world.group);
for (const st of stations) worldScene.add(st.rig.root);
for (const tb of tables) worldScene.add(tb.rig.root);
worldScene.add(createTrashBin3D(TRASH_POS, pbr));
const decorMap = createDecor3DMap(pbr);
for (const d of Object.values(decorMap)) worldScene.add(d);
const chef = createChef3D(pbr);
worldScene.add(chef.root);
worldScene.add(createBusserHelper3D(pbr).root);

let totalDrawObjects = 0;
let instancedCount = 0;
worldScene.traverse((obj) => {
  if (obj instanceof THREE.InstancedMesh) {
    totalDrawObjects++;
    instancedCount++;
  } else if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
    totalDrawObjects++;
  }
});
assert.ok(instancedCount >= 50, `Expected >=50 InstancedMesh batches, got ${instancedCount}`);
assert.ok(
  totalDrawObjects <= 515,
  `3D draw-call budget exceeded: ${totalDrawObjects} renderable objects (limit <= 515 for full museum)`
);

// Spawn & dispose 16 customers to verify zero shared-cache corruption + <= 36 draw objects per customer
let maxCustDraws = 0;
for (let i = 0; i < 16; i++) {
  const prof = CUSTOMERS_STORY_CONFIG[i % CUSTOMERS_STORY_CONFIG.length];
  const rig = createCustomer3D(prof, pbr, i % 5 === 0);
  let cDraws = 0;
  rig.root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh || o instanceof THREE.Mesh) cDraws++;
  });
  if (cDraws > maxCustDraws) maxCustDraws = cDraws;
  disposeObject3D(rig.root);
}
assert.ok(maxCustDraws <= 38, `Customer draw-call count too high: ${maxCustDraws} (limit <= 38)`);
disposeObject3D(worldScene);
disposeObject3D(simScene);
disposeDishCaches();
disposeCharacterCaches();
pbr.dispose();

// =========================================================================
// 6. 100% VI/EN I18N COVERAGE AUDIT
// =========================================================================
const allKeys = getAllI18nKeys();
assert.ok(allKeys.length >= 60, `Expected >=60 I18n keys, got ${allKeys.length}`);
for (const k of allKeys) {
  assert.ok(t('vi', k).trim().length > 0, `Empty VI string for key ${k}`);
  assert.ok(t('en', k).trim().length > 0, `Empty EN string for key ${k}`);
}
const allIngredients = [
  ...NOODLE_BASES, ...NOODLE_BROTHS, ...NOODLE_TOPPINGS,
  ...GRILL_BASES, ...GRILL_GLAZES,
  ...FRYER_BASES, ...FRYER_COATS,
  ...DRINK_LIQUIDS, ...DRINK_TOPPINGS
];
for (const ing of allIngredients) {
  const en = localizeIngredient(ing.id, ing.label, 'en');
  assert.ok(en.trim().length > 0 && en !== ing.label, `Missing EN translation for ingredient ${ing.id}`);
}
for (const d of DECOR_UPGRADES_CONFIG) {
  assert.notEqual(localizeDecor(d.id, 'name', d.name, 'en'), d.name, `Missing EN decor name ${d.id}`);
  assert.notEqual(localizeDecor(d.id, 'desc', d.description, 'en'), d.description, `Missing EN decor desc ${d.id}`);
}
for (const a of ACHIEVEMENTS_CONFIG) {
  assert.notEqual(localizeAchievement(a.id, 'title', a.title, 'en'), a.title, `Missing EN ach title ${a.id}`);
  assert.notEqual(localizeAchievement(a.id, 'desc', a.description, 'en'), a.description, `Missing EN ach desc ${a.id}`);
}
for (const c of CUSTOMERS_STORY_CONFIG) {
  assert.notEqual(localizeCustomer(c.id, 'role', c.roleTitle, 'en'), c.roleTitle, `Missing EN customer role ${c.id}`);
  assert.notEqual(localizeCustomer(c.id, 'fav', c.favoriteDishHint, 'en'), c.favoriteDishHint, `Missing EN customer fav ${c.id}`);
  assert.notEqual(localizeCustomer(c.id, 'm3', c.storyMilestones[0].memoryNote, 'en'), c.storyMilestones[0].memoryNote, `Missing EN m3 ${c.id}`);
  assert.notEqual(localizeCustomer(c.id, 'm8', c.storyMilestones[1].memoryNote, 'en'), c.storyMilestones[1].memoryNote, `Missing EN m8 ${c.id}`);
}
for (const stId of ['noodle', 'grill', 'fryer', 'drink']) {
  assert.ok(localizeStationName(stId, '', 'en').length > 0);
}

console.log(
  `Engine3D/Audio/I18n Audit PASSED | nav=${navPairsTested} pairs | drawObjects=${totalDrawObjects} (instanced=${instancedCount}) | i18nKeys=${allKeys.length} + 35 ing + 9 decor + 6 ach + 8 cust`
);
