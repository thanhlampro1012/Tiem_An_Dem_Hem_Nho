import { hasKeepsake, KEEPSAKES } from '../data/Conversations.ts';
import { happyLine } from '../data/Regulars.ts';
import { dishExtras, dishShortName } from '../data/DishNames.ts';
import { getShortGuestName } from '../data/Diary.ts';
import { localizeCustomer, localizeStationName } from '../data/I18n.ts';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { ProceduralAsmrAudio } from '../audio/ProceduralAsmrAudio.ts';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { getNightEventForNight } from '../data/NightEventsConfig.ts';
import { STATIONS_META } from '../data/RecipesConfig.ts';
import type { PlatformBridge } from '../platform/PlatformBridge.ts';
import {
  buildRequestedDishForStation,
  clampDeltaTime,
  computeUpgradeBonuses,
  evaluateHeatQuality,
  evaluateTrayAgainstOrder,
  getUnlockedStations,
  scoreSingleDish
} from '../state/GameCore.ts';
import { bestSlot, finishRecipe, recipeColor } from '../state/KitchenRecipes.ts';
import type { CustomerOrder, RequestedDish, SaveDataV1, StationId } from '../types/game.ts';
import { createAlleyWorld3D } from './AlleyWorld3D.ts';
import {
  CAT_FLOOR_POS,
  CAT_SHELF_POS,
  HELPER_HOME_POS,
  STATION_POSITIONS,
  TABLE_POSITIONS,
  TRASH_POS,
  buildSafeFloorWaypoints,
  clearGroup,
  disposeObject3D,
  panFromX,
  resolveTableCollision
} from './Bistro3DConstants.ts';
import {
  STATION_NAMES,
  type ActionPromptState,
  type Bistro3DCallbacks,
  type FlyingDishFx,
  type HeldDishItem,
  type StationHudStatus,
  type StationRuntimeState,
  type TableRuntimeState
} from './Bistro3DTypes.ts';
import { createBusserHelper3D, createChef3D, disposeCharacterCaches } from './Characters3D.ts';
import type { BusserHelper3DRig, Chef3DRig } from './Characters3D.ts';
import {
  completeTableCleanup3D,
  createInitialCustomerState,
  updateBusserHelper3D,
  updateCustomersAndTables3D,
  type CustomerSystemContext
} from './CustomerSystem3D.ts';
import { EnvironmentFx3D } from './EnvironmentFx3D.ts';
import { FirstPersonRig3D } from './FirstPersonRig3D.ts';
import {
  bindInputEvents3D,
  createInitialCameraInputState,
  updateCameraFollow3D,
  type InputCameraHost
} from './InputCamera3D.ts';
import {
  createCookingStation3D,
  createDecor3DMap,
  createDiningTable3D,
  createDish3D,
  createTrashBin3D,
  disposeDishCaches
} from './KitchenAndProps3D.ts';
import { createKeepsakeShelf3D, type KeepsakeShelf3D } from './Keepsakes3D.ts';
import { createBistroPBRBundle, createNightAlleyEnvMap } from './ProceduralPBR.ts';
import type { BistroPBRBundle } from './ProceduralPBR.ts';
import {
  buildCounterPrepState3D,
  resetPrepToolVisuals3D,
  triggerCounterStep3D,
  updateStations3D,
  type StationSystemContext
} from './StationSystem3D.ts';
import { WorldOverlay3D } from './WorldOverlay3D.ts';

export type {
  TalkStartEvent,
  ActionPromptState,
  Bistro3DCallbacks,
  CounterPrepState,
  HeldDishItem,
  OrderTicketItemSummary,
  OrderTicketSummary,
  StationHudStatus,
  TableOutcomeEvent
} from './Bistro3DTypes.ts';

/** Khách chờ tối đa chừng này giây để được hỏi chuyện, rồi tự về. */
const TALK_WAIT_SEC = 22;

const GRILL_LIGHT_POS = new THREE.Vector3(-1.75, 1.85, -3.4);

export class Bistro3DGame {
  private container: HTMLElement;
  private overlayLayer: HTMLElement;
  private audio: ProceduralAsmrAudio;
  private platform: PlatformBridge;
  private callbacks: Bistro3DCallbacks;

  private pbr: BistroPBRBundle;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private popupTimers = new Set<number>();
  private usePostFx = true;
  private contextLost = false;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private ambientLight: THREE.HemisphereLight;
  private hoodLight: THREE.PointLight;
  private grillLight: THREE.PointLight;
  private lanternLightL: THREE.PointLight;
  private lanternLightR: THREE.PointLight;
  private alleyNeonLightL: THREE.PointLight;
  private alleyNeonLightR: THREE.PointLight;
  private passingHeadlight: THREE.PointLight;
  private abortController = new AbortController();
  private chefWorkPose: 'idle' | 'cooking' | 'cleaning' = 'idle';
  private chefMoving = false;

  private floorMesh: THREE.Mesh;
  private backWallGroup: THREE.Group;
  private leftWallGroup: THREE.Group;
  private rightWallGroup: THREE.Group;
  private decorMap: Record<string, THREE.Group> = {};
  private keepsakeShelf: KeepsakeShelf3D;
  private envFx: EnvironmentFx3D;
  private fpRig: FirstPersonRig3D;
  private overlayHud: WorldOverlay3D;

  private chef: Chef3DRig;
  private helperRig: BusserHelper3DRig;
  private helperUnlockedAnnounced = false;
  private chefPos = new THREE.Vector3(0, 0, -0.8);
  private chefYaw = 0;
  private heldDishes: HeldDishItem[] = [];
  private talkTable: TableRuntimeState | null = null;
  private talkBlendHold = 0;
  private readonly talkHead = new THREE.Vector3();
  private readonly talkCam = new THREE.Vector3();
  private readonly talkLook = new THREE.Vector3();
  private readonly talkLookNow = new THREE.Vector3();
  private walkTarget: THREE.Vector3 | null = null;
  private walkWaypoints: THREE.Vector3[] = [];
  private pendingAutoInteract:
    | { kind: 'station'; id: StationId }
    | { kind: 'table'; index: number }
    | { kind: 'trash' }
    | { kind: 'cat' }
    | null = null;
  private walkTargetRing: THREE.Mesh;
  private walkAnimTime = 0;
  private footstepCooldown = 0;
  private catPetCooldown = 0;
  private catPatienceBuffCooldown = 0;
  private ambientSteamClock = 0;
  private pausedFrameRendered = false;

  private activeCounterStation: StationId | null = null;
  private dismissedFpsCounterStation: StationId | null = null;
  private counterBlend = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirZ = 1;
  private chefSquashY = 1;
  private prevChefVelX = 0;
  private prevChefVelZ = 0;
  private traySwayX = 0;
  private traySwayZ = 0;
  private cameraShake = 0;
  private foodBounceTimer = 0;
  private flyingDishes: FlyingDishFx[] = [];
  private lastPromptSig = '';
  private lastCounterSig = '';
  private lastStationStatusSig = '';
  private nearbyTarget:
    | { kind: 'station'; st: StationRuntimeState; label: string; ready: boolean }
    | { kind: 'serve'; tb: TableRuntimeState; label: string; ready: boolean }
    | { kind: 'clean'; tb: TableRuntimeState; label: string; ready: boolean }
    | { kind: 'talk'; tb: TableRuntimeState; label: string; ready: boolean }
    | { kind: 'trash'; label: string; ready: boolean }
    | { kind: 'cat'; label: string; ready: boolean }
    | null = null;

  private stations: StationRuntimeState[] = [];
  private tables: TableRuntimeState[] = [];
  private readonly camState = createInitialCameraInputState();
  private readonly custState = createInitialCustomerState();
  private readonly stationCtx: StationSystemContext;
  private readonly custCtx: CustomerSystemContext;
  private readonly camHost: InputCameraHost;

  private tmpOneVec = new THREE.Vector3(1, 1, 1);
  private chosenRecipe: RequestedDish | null = null;
  private pendingAutoCookRecipe: RequestedDish | null = null;

  private timeSec = 0;
  private lastRafMs = 0;
  private nextFrameMs = 0;
  private overlayDueMs = 0;
  private viewWidth = 1;
  private viewHeight = 1;
  private baseCameraFov = 42;
  private bonuses = computeUpgradeBonuses([]);
  private unlockedCount = 1;
  private readonly nextFrame = (now: number) => this.loop(now);
  private heatHintCooldown = 0;
  private readonly reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private fpsSamples = 0;
  private fpsClockSec = 0;
  private currentFps = 60;
  private lowFpsStreakSec = 0;
  private adaptiveDowngraded = false;
  private disposed = false;

  constructor(
    container: HTMLElement,
    overlayLayer: HTMLElement,
    audio: ProceduralAsmrAudio,
    platform: PlatformBridge,
    callbacks: Bistro3DCallbacks
  ) {
    this.container = container;
    this.overlayLayer = overlayLayer;
    this.audio = audio;
    this.platform = platform;
    this.callbacks = callbacks;

    const save = callbacks.getSave();
    if (!save.totalServed && save.nightNumber === 1 && !this.reducedMotion) this.camState.openingSec = 3.2;
    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;

    // 1. Khởi tạo WebGLRenderer chuẩn điện ảnh (ACESFilmic + SRGB + PCFShadowMap)
    this.renderer = new THREE.WebGLRenderer({
      antialias: save.perfPreset !== 'low',
      powerPreference: save.perfPreset === 'low' ? 'low-power' : 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = save.shadows3d;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, save.dprCap));
    this.renderer.setSize(initW, initH, false);
    container.appendChild(this.renderer.domElement);

    // 2. Tạo vật liệu PBR thủ tục (giảm 50% độ phân giải khi preset Máy Yếu) & bản đồ phản xạ IBL
    this.pbr = createBistroPBRBundle(save.perfPreset === 'low');
    this.envRenderTarget = createNightAlleyEnvMap(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1222);
    this.scene.fog = new THREE.FogExp2(0x0b1222, 0.019);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.76;

    this.chefPos.set(STATION_POSITIONS[0].pos.x, 0, -1.65);
    this.camera = new THREE.PerspectiveCamera(64, initW / Math.max(1, initH), 0.08, 95);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.fpRig = new FirstPersonRig3D(this.camera, this.scene, this.pbr);
    this.overlayHud = new WorldOverlay3D();
    this.camera.position.set(0, 18.2, 20.4);
    this.camera.lookAt(0, 0.6, 1.1);

    // 3. Hệ thống ánh sáng điện ảnh đa lớp (Orange-Teal contrast, đã tối ưu giảm PointLight thừa)
    this.ambientLight = new THREE.HemisphereLight(0x88b4e8, 0x3b2110, 0.72);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(0xffe1ad, 1.42);
    this.keyLight.position.set(6.8, 16.5, 8.2);
    this.keyLight.castShadow = save.shadows3d;
    const shadowRes = save.perfPreset === 'high' ? 2048 : 1024;
    this.keyLight.shadow.mapSize.width = shadowRes;
    this.keyLight.shadow.mapSize.height = shadowRes;
    this.keyLight.shadow.camera.near = 3;
    this.keyLight.shadow.camera.far = 32;
    this.keyLight.shadow.camera.left = -9.8;
    this.keyLight.shadow.camera.right = 9.8;
    this.keyLight.shadow.camera.top = 9.2;
    this.keyLight.shadow.camera.bottom = -9.8;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.hoodLight = new THREE.PointLight(0xffd796, 4.9, 18, 1.45);
    this.hoodLight.position.set(0, 2.75, -3.1);
    this.grillLight = new THREE.PointLight(0xf97316, 3.1, 9, 1.5);
    this.grillLight.position.copy(GRILL_LIGHT_POS);
    this.lanternLightL = new THREE.PointLight(0xf59e0b, 4.2, 14, 1.45);
    this.lanternLightL.position.set(-7.6, 2.6, 5.8);
    this.lanternLightR = new THREE.PointLight(0xf59e0b, 4.2, 14, 1.45);
    this.lanternLightR.position.set(7.6, 2.6, 5.8);
    this.alleyNeonLightL = new THREE.PointLight(0x38bdf8, 4.0, 16, 1.5);
    this.alleyNeonLightL.position.set(-8.2, 3.6, 9.0);
    this.alleyNeonLightR = new THREE.PointLight(0xfb7185, 3.6, 16, 1.5);
    this.alleyNeonLightR.position.set(8.2, 3.6, 9.2);
    this.passingHeadlight = new THREE.PointLight(0xfff1c9, 0, 18, 1.35);
    this.passingHeadlight.position.set(-24, 1.25, 12.2);
    this.scene.add(
      this.hoodLight,
      this.grillLight,
      this.lanternLightL,
      this.lanternLightR,
      this.alleyNeonLightL,
      this.alleyNeonLightR,
      this.passingHeadlight
    );

    // 4. Hậu kỳ Selective HDR Bloom (khởi tạo lười để không tốn 13 RenderTarget VRAM ở Máy Yếu)
    if (save.perfPreset !== 'low') {
      this.ensurePostFxComposer(initW, initH);
    }

    // 5. Dựng không gian hẻm đêm & quán ăn PBR
    const world = createAlleyWorld3D(this.pbr);
    this.floorMesh = world.floorMesh;
    this.backWallGroup = world.backWallGroup;
    this.leftWallGroup = world.leftWallGroup;
    this.rightWallGroup = world.rightWallGroup;
    this.scene.add(world.group);

    this.scene.add(createTrashBin3D(TRASH_POS, this.pbr));

    this.keepsakeShelf = createKeepsakeShelf3D(KEEPSAKES.map((k) => k.customerId), this.pbr);
    this.rightWallGroup.add(this.keepsakeShelf.root);
    this.decorMap = createDecor3DMap(this.pbr);
    for (const grp of Object.values(this.decorMap)) {
      this.scene.add(grp);
    }

    this.envFx = new EnvironmentFx3D(
      this.scene,
      world,
      this.pbr,
      {
        ambientLight: this.ambientLight,
        keyLight: this.keyLight,
        hoodLight: this.hoodLight,
        grillLight: this.grillLight,
        lanternLightL: this.lanternLightL,
        lanternLightR: this.lanternLightR,
        alleyNeonLightL: this.alleyNeonLightL,
        alleyNeonLightR: this.alleyNeonLightR,
        passingHeadlight: this.passingHeadlight
      },
      this.decorMap,
      this.audio,
      CAT_SHELF_POS,
      CAT_FLOOR_POS
    );

    // 6. 4 Trạm chế biến 3D + nhãn trạng thái có thể chạm trực tiếp
    for (const cfg of STATION_POSITIONS) {
      const rig = createCookingStation3D(cfg.id, cfg.pos, this.pbr);
      this.scene.add(rig.root);
      const labelEl = this.createWorldLabel('world-station-label');
      labelEl.addEventListener(
        'pointerdown',
        (evt) => {
          evt.stopPropagation();
          if (this.callbacks.isPaused()) return;
          this.callbacks.onFirstInteract();
          this.commandWalkToStation(cfg.id);
        },
        { signal: this.abortController.signal }
      );
      this.stations.push({
        id: cfg.id,
        rig,
        pos: cfg.pos.clone(),
        unlocked: cfg.id === 'noodle',
        progress: 0,
        cooking: false,
        recipe: buildRequestedDishForStation(cfg.id, () => 0),
        cookingDishLabel: STATION_NAMES[cfg.id],
        cookingColor: 0xd97706,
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
        labelEl,
        lastHtmlSig: ''
      });
    }

    // 7. 6 Bàn ăn (2 Quầy Bar + 2 trong nhà + 2 sân hiên) + phiếu gọi món nổi
    TABLE_POSITIONS.forEach((tPos, idx) => {
      const rig = createDiningTable3D(idx, tPos, this.pbr, idx < 2);
      this.scene.add(rig.root);
      const bubbleEl = this.createWorldLabel('world-order-bubble hidden');
      bubbleEl.addEventListener(
        'pointerdown',
        (evt) => {
          evt.stopPropagation();
          if (this.callbacks.isPaused()) return;
          this.callbacks.onFirstInteract();
          this.commandWalkToTable(idx);
        },
        { signal: this.abortController.signal }
      );
      this.tables.push({
        index: idx,
        rig,
        pos: tPos.clone(),
        phase: 'empty',
        order: null,
        fulfilledSlots: [],
        delivered: [],
        customerRig: null,
        customerPos: new THREE.Vector3(0, -0.06, 11.4),
        waypoints: [],
        eatTimer: 0,
        talkState: 'none',
        talkIndex: -1,
        pendingOutcome: null,
        cleanProgress: 0,
        waveTimer: 0,
        mood: 'neutral',
        bubbleEl,
        lastHtmlSig: ''
      });
    });

    // 8. Đầu bếp 3D & Bé Phụ Bếp 3D
    this.chef = createChef3D(this.pbr);
    this.chef.root.position.copy(this.chefPos);
    this.scene.add(this.chef.root);

    this.helperRig = createBusserHelper3D(this.pbr);
    this.helperRig.root.position.copy(this.custState.helperPos);
    this.helperRig.root.rotation.y = this.custState.helperYaw;
    this.helperRig.root.visible = false;
    this.scene.add(this.helperRig.root);

    this.walkTargetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.42, 24),
      new THREE.MeshBasicMaterial({ color: 0xf3c278, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    this.walkTargetRing.rotation.x = -Math.PI / 2;
    this.walkTargetRing.position.set(0, 0.03, 0);
    this.walkTargetRing.visible = false;
    this.scene.add(this.walkTargetRing);

    // 9. Kết nối ngữ cảnh cho 3 hệ thống tách rời
    this.stationCtx = {
      stations: this.stations,
      tables: this.tables,
      chefPos: this.chefPos,
      pbr: this.pbr,
      audio: this.audio,
      platform: this.platform,
      fpRig: this.fpRig,
      callbacks: this.callbacks,
      bonuses: this.bonuses,
      tmpOneVec: this.tmpOneVec,
      getSave: () => this.callbacks.getSave(),
      getTimeSec: () => this.timeSec,
      getFirstPersonMode: () => this.camState.firstPersonMode,
      getActiveCounterStation: () => this.activeCounterStation,
      getNearbyStationId: () => (this.nearbyTarget?.kind === 'station' ? this.nearbyTarget.st.id : null),
      getFoodBounceTimer: () => this.foodBounceTimer,
      setFoodBounceTimer: (val) => { this.foodBounceTimer = val; },
      getHeatHintCooldown: () => this.heatHintCooldown,
      setHeatHintCooldown: (val) => { this.heatHintCooldown = val; },
      getAmbientSteamClock: () => this.ambientSteamClock,
      setAmbientSteamClock: (val) => { this.ambientSteamClock = val; },
      getMaxCarry: () => this.getMaxCarry(),
      getHeldCount: () => this.heldDishes.length,
      getRequestedDishVisual: (id) => this.getRequestedDishVisual(id),
      spawnSteamPuff: (x, y, z, darkSmoke) => this.spawnSteamPuff(x, y, z, darkSmoke),
      spawnSparkBurst: (x, y, z, count, colorHex) => this.spawnSparkBurst(x, y, z, count, colorHex),
      spawnFloatingPopupAt: (pos, text, color) => this.spawnFloatingPopupAt(pos, text, color),
      deliverOrCarryFinishedDish: (st, dish) => this.deliverOrCarryFinishedDish(st, dish),
      exitCounterMode: () => this.exitCounterMode(),
      emitCounterPrepState: () => this.emitCounterPrepState()
    };

    this.custCtx = {
      scene: this.scene,
      tables: this.tables,
      stations: this.stations,
      chefPos: this.chefPos,
      helperRig: this.helperRig,
      pbr: this.pbr,
      audio: this.audio,
      callbacks: this.callbacks,
      getTimeSec: () => this.timeSec,
      getUnlockedCount: () => this.unlockedCount,
      getActiveCounterStation: () => this.activeCounterStation,
      setChefWorkPose: (pose) => { this.chefWorkPose = pose; },
      spawnSteamPuff: (x, y, z, darkSmoke) => this.spawnSteamPuff(x, y, z, darkSmoke),
      spawnSparkBurst: (x, y, z, count, colorHex) => this.spawnSparkBurst(x, y, z, count, colorHex),
      spawnFloatingPopupAt: (pos, text, color) => this.spawnFloatingPopupAt(pos, text, color)
    };

    this.camHost = {
      domElement: this.renderer.domElement,
      camera: this.camera,
      chef: this.chef,
      chefPos: this.chefPos,
      fpRig: this.fpRig,
      backWallGroup: this.backWallGroup,
      leftWallGroup: this.leftWallGroup,
      rightWallGroup: this.rightWallGroup,
      stations: this.stations,
      tables: this.tables,
      callbacks: this.callbacks,
      reducedMotion: this.reducedMotion,
      getSave: () => this.callbacks.getSave(),
      getTimeSec: () => this.timeSec,
      getChefMoving: () => this.chefMoving,
      getHeldCount: () => this.heldDishes.length,
      getDashTimer: () => this.dashTimer,
      getCameraShake: () => this.cameraShake,
      getTraySwayZ: () => this.traySwayZ,
      getNearbyStationId: () => (this.nearbyTarget?.kind === 'station' ? this.nearbyTarget.st.id : null),
      getActiveCounterStation: () => this.activeCounterStation,
      getCounterBlend: () => this.counterBlend,
      getBaseFov: () => this.baseCameraFov,
      getCatLivePos: () => this.envFx.catLivePos,
      handleResize: () => this.handleResize(),
      clearWalkIntent: () => {
        this.walkTarget = null;
        this.walkWaypoints = [];
        this.pendingAutoInteract = null;
        this.walkTargetRing.visible = false;
      },
      setPendingInteract: (pending) => { this.pendingAutoInteract = pending; },
      setWalkTarget: (x, z) => this.setWalkTarget(x, z),
      commandWalkToStation: (id) => this.commandWalkToStation(id),
      commandWalkToTable: (idx) => this.commandWalkToTable(idx),
      triggerPrimaryAction: () => this.triggerPrimaryAction(),
      onWebglContextLost: () => this.handleContextLost(),
      onWebglContextRestored: () => this.handleContextRestored()
    };

    this.syncUpgradesAndUnlocks();
    this.chef.root.visible = !this.camState.firstPersonMode;
    this.applyPerformanceSettings(save);
    this.handleResize();
    bindInputEvents3D(this.camHost, this.camState, this.abortController.signal);

    this.lastRafMs = performance.now();
    requestAnimationFrame(this.nextFrame);
  }

  private ensurePostFxComposer(w: number, h: number): void {
    if (this.composer) return;
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.36, 0.54, 1.05);
    const outputPass = new OutputPass();
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    this.composer = composer;
    this.bloomPass = bloomPass;
    this.outputPass = outputPass;
  }

  private disposePostFxComposer(): void {
    this.bloomPass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
    this.bloomPass = null;
    this.outputPass = null;
    this.composer = null;
  }

  private handleContextLost(): void {
    this.contextLost = true;
    this.camState.keysPressed.clear();
    this.camState.joyVecX = 0;
    this.camState.joyVecZ = 0;
    this.camState.leftDragActive = false;
    this.camState.leftDragMoved = false;
    this.camState.touchDragMoved = false;
    this.camState.isOrbitDragging = false;
    this.camState.activeTouches.clear();
    if (this.camState.isPointerLocked && typeof document !== 'undefined') {
      document.exitPointerLock?.();
    }
    this.callbacks.onToast(
      this.callbacks.getSave().language === 'en'
        ? 'Paused briefly to recover 3D graphics…'
        : 'Hình bị đứng. Đang mở lại, chờ chút nha.'
    );
  }

  private handleContextRestored(): void {
    this.contextLost = false;
    const wasDowngraded = this.adaptiveDowngraded;
    this.envRenderTarget.dispose();
    this.envRenderTarget = createNightAlleyEnvMap(this.renderer);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) m.needsUpdate = true;
        } else if (obj.material instanceof THREE.Material) {
          obj.material.needsUpdate = true;
        }
      }
    });
    this.applyPerformanceSettings(this.callbacks.getSave());
    if (wasDowngraded) {
      this.adaptiveDowngraded = true;
      this.usePostFx = false;
      const capDpr = Math.min(window.devicePixelRatio || 1, 1.0);
      this.renderer.setPixelRatio(capDpr);
      this.composer?.setPixelRatio(capDpr);
    }
    this.callbacks.onToast(
      this.callbacks.getSave().language === 'en'
        ? '3D graphics restored.'
        : 'Hình chạy lại rồi.'
    );
  }

  private createWorldLabel(className: string): HTMLElement {
    const el = document.createElement('div');
    el.className = className;
    el.style.left = '0px';
    el.style.top = '0px';
    this.overlayLayer.appendChild(el);
    return el;
  }

  public setJoystickVector(nx: number, nz: number): void {
    this.camState.joyVecX = Math.max(-1, Math.min(1, nx));
    this.camState.joyVecZ = Math.max(-1, Math.min(1, nz));
    if (Math.hypot(this.camState.joyVecX, this.camState.joyVecZ) > 0.12) {
      if (this.activeCounterStation) this.exitCounterMode();
      this.walkTarget = null;
      this.walkWaypoints = [];
      this.pendingAutoInteract = null;
      this.walkTargetRing.visible = false;
    }
  }

  public resetCameraAngle(): void {
    this.exitCounterMode();
    this.camState.cameraZoom = 0.92;
    this.camState.cameraYawOffset = 0;
    this.camState.targetCameraYaw = 0;
    this.camState.cameraPitch = 0.68;
    this.camState.targetCameraPitch = 0.68;
    this.camState.firstPersonMode = false;
    if (this.camState.isPointerLocked && typeof document !== 'undefined') {
      document.exitPointerLock?.();
    }
    this.camState.fpYaw = 0;
    this.camState.targetFpYaw = 0;
    this.camState.fpPitch = -0.14;
    this.camState.targetFpPitch = -0.14;
    this.chef.root.visible = true;
    this.fpRig.trayGroup.visible = false;
    this.fpRig.toolGroup.visible = false;
    this.handleResize();
  }

  public setFirstPersonMode(active: boolean): void {
    if (this.activeCounterStation) this.exitCounterMode();
    this.camState.firstPersonMode = active;
    if (!active && this.camState.isPointerLocked && typeof document !== 'undefined') {
      document.exitPointerLock?.();
    }
    this.camState.targetCameraPitch = active ? 0.72 : 0.68;
    this.chef.root.visible = !active;
    if (!active) {
      this.fpRig.trayGroup.visible = false;
      this.fpRig.toolGroup.visible = false;
    }
    this.handleResize();
  }

  public setStreetView(active: boolean): void {
    this.setFirstPersonMode(!active);
  }

  public togglePointerLock(): void {
    if (!this.camState.firstPersonMode) {
      this.setFirstPersonMode(true);
    }
    if (typeof document === 'undefined') return;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    } else {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Bỏ qua êm ái nếu trình duyệt chặn Pointer Lock
      }
    }
  }

  public captureSnapshotDataUrl(): string | null {
    try {
      if (this.usePostFx && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private formatShortOrderItem(item: CustomerOrder['items'][number]): string {
    return dishShortName(item, this.callbacks.getSave().language);
  }

  public recipeChoices(): RequestedDish[] {
    const id = this.activeCounterStation ?? (this.nearbyTarget?.kind === 'station' ? this.nearbyTarget.st.id : null);
    if (!id || this.stations.some((s) => s.id === id && s.cooking)) return [];
    const choices = this.waitingRecipes(id);
    return choices.length ? choices : [buildRequestedDishForStation(id, () => 0)];
  }

  public startRecipe(recipe: RequestedDish): void {
    if (this.recipeChoices()[0]?.station !== recipe.station) return;
    this.chosenRecipe = recipe;
    if (!this.camState.firstPersonMode && !this.activeCounterStation && this.nearbyTarget?.kind === 'station') {
      this.openCounterMode(this.nearbyTarget.st);
    }
    this.triggerPrimaryAction();
    this.chosenRecipe = null;
  }

  private findServeTarget(): TableRuntimeState | null {
    return (
      this.tables.find(
        (t) =>
          t.phase === 'seated' &&
          t.order?.items.some((it, i) => !t.fulfilledSlots[i] && this.heldDishes.some((h) => this.isSafeMatchForSlot(h, it)))
      ) ?? null
    );
  }

  /** Bếp này còn phiếu nào chưa nấu không (trừ những món đã cầm sẵn trên tay). */
  private hasUncookedOrder(id: StationId): boolean {
    const held = [...this.heldDishes];
    for (const recipe of this.waitingRecipes(id)) {
      const at = held.findIndex((h) => this.isSafeMatchForSlot(h, recipe));
      if (at < 0) return true;
      held.splice(at, 1);
    }
    return false;
  }

  /** Việc nên làm trước khi không đứng gần gì: mang món đang cầm, dọn bàn, nghe chuyện, rồi tới phiếu sắp hết giờ nhất. */
  private findNextTask(): TableRuntimeState | null {
    const serve = this.findServeTarget();
    if (serve) return serve;
    const dirty = this.tables.find((t) => t.phase === 'needs_clean');
    if (dirty) return dirty;
    const talker = this.tables.find((t) => t.phase === 'eating' && t.talkState === 'wants');
    if (talker) return talker;
    let best: TableRuntimeState | null = null;
    for (const t of this.tables) {
      if (t.phase !== 'seated' || !t.order) continue;
      if (!best || t.order.remainingPatienceSec < best.order!.remainingPatienceSec) best = t;
    }
    return best;
  }

  private describeTask(tb: TableRuntimeState, isEn: boolean): string {
    const who = tb.order ? getShortGuestName(tb.order.customerId, isEn ? 'en' : 'vi') : '';
    if (tb.phase === 'needs_clean') return isEn ? 'Go clear the table' : 'Ra dọn bàn';
    if (tb.phase === 'eating') return isEn ? `Go sit with ${who}` : `Ra ngồi với ${who}`;
    if (this.findServeTarget() === tb) return isEn ? `Take it to ${who}` : `Mang ra cho ${who}`;
    return isEn ? `Make ${who}’s order` : `Làm món cho ${who}`;
  }

  private waitingRecipes(id: StationId): RequestedDish[] {
    const choices: RequestedDish[] = [];
    const line = this.tables
      .filter((t) => t.order && (t.phase === 'seated' || t.phase === 'walking_in'))
      .sort((a, b) => a.order!.remainingPatienceSec - b.order!.remainingPatienceSec);
    for (const table of line) {
      table.order!.items.forEach((item, i) => {
        if (!table.fulfilledSlots[i] && item.station === id) choices.push(item);
      });
    }
    return choices;
  }

  private getRequestedDishVisual(stationId: StationId) {
    const waiting = this.waitingRecipes(stationId);
    const reserved = waiting.map(() => false);
    for (const held of this.heldDishes) {
      const slot = bestSlot(held.prepared, waiting, reserved, this.bonuses.goldenZoneBonus);
      if (slot >= 0 && scoreSingleDish(held.prepared, waiting[slot]!, this.bonuses.goldenZoneBonus) >= 65) {
        reserved[slot] = true;
      }
    }
    const recipe =
      this.chosenRecipe ??
      waiting.find((_, i) => !reserved[i]) ??
      waiting[0] ??
      buildRequestedDishForStation(stationId, () => 0);
    return { recipe, color: recipeColor(recipe), label: this.formatShortOrderItem(recipe) };
  }

  public walkToBestTable(): void {
    let table: TableRuntimeState | undefined;
    let highest = -1;
    for (const tb of this.tables) {
      if (tb.phase === 'needs_clean' && highest < 1) {
        highest = 1;
        table = tb;
      } else if (tb.phase === 'seated' && tb.order) {
        for (const held of this.heldDishes) {
          if (held.isBurnt) continue;
          const slot = bestSlot(held.prepared, tb.order.items, tb.fulfilledSlots, this.bonuses.goldenZoneBonus);
          if (slot < 0) continue;
          const rank = scoreSingleDish(held.prepared, tb.order.items[slot]!, this.bonuses.goldenZoneBonus);
          if (rank >= 65 && rank > highest) {
            highest = rank;
            table = tb;
          }
        }
      }
    }
    if (table) this.commandWalkToTable(table.index);
  }

  public getMaxCarry(): number {
    const lvl = this.callbacks.getSave().level;
    return lvl >= 8 || this.callbacks.getSave().sandboxUnlockAll ? 4 : lvl >= 4 ? 3 : 2;
  }

  public applyPerformanceSettings(save: SaveDataV1): void {
    this.pausedFrameRendered = false;
    const prevShadows = this.renderer.shadowMap.enabled;
    const dpr = Math.min(window.devicePixelRatio || 1, save.dprCap);
    this.renderer.setPixelRatio(dpr);

    this.renderer.shadowMap.enabled = save.shadows3d;
    this.keyLight.castShadow = save.shadows3d;
    this.floorMesh.receiveShadow = save.shadows3d;
    this.renderer.shadowMap.needsUpdate = true;

    if (prevShadows !== save.shadows3d) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) m.needsUpdate = true;
          } else if (obj.material instanceof THREE.Material) {
            obj.material.needsUpdate = true;
          }
        }
      });
    }

    this.usePostFx = save.perfPreset !== 'low';
    if (this.usePostFx) {
      this.ensurePostFxComposer(this.viewWidth || window.innerWidth, this.viewHeight || window.innerHeight);
      if (this.composer) this.composer.setPixelRatio(dpr);
      if (this.bloomPass) this.bloomPass.strength = save.perfPreset === 'high' ? 0.36 : 0.24;
    } else {
      this.disposePostFxComposer();
    }
    this.pbr.applyQualityTier(save.perfPreset === 'low');
    this.adaptiveDowngraded = false;
    this.lowFpsStreakSec = 0;
    const isLow = save.perfPreset === 'low';
    this.alleyNeonLightL.visible = !isLow;
    this.alleyNeonLightR.visible = !isLow;
    this.passingHeadlight.visible = !isLow && save.weatherFx;
    this.alleyNeonLightL.intensity = isLow ? 0 : 4.0;
    this.alleyNeonLightR.intensity = isLow ? 0 : 3.6;
    this.audio.setRadioChannel(save.radioChannel);
    this.envFx.applyPerformanceSettings(save);
    this.handleResize();
  }

  public syncUpgradesAndUnlocks(): void {
    const save = this.callbacks.getSave();
    this.bonuses = computeUpgradeBonuses(save.ownedUpgrades);
    this.stationCtx.bonuses = this.bonuses;
    const owned = new Set(save.ownedUpgrades);
    const unlocked = new Set(getUnlockedStations(save.level, save.sandboxUnlockAll));

    this.unlockedCount = unlocked.size;
    for (const [id, grp] of Object.entries(this.decorMap)) {
      grp.visible = owned.has(id);
    }
    let anyKeepsake = false;
    for (const [id, item] of Object.entries(this.keepsakeShelf.items)) {
      item.visible = hasKeepsake(save.talkLog, id);
      anyKeepsake = anyKeepsake || item.visible;
    }
    this.keepsakeShelf.root.visible = anyKeepsake;
    for (const st of this.stations) {
      st.unlocked = unlocked.has(st.id);
      st.rig.lockOverlay.visible = !st.unlocked;
    }
    const helperActive = save.level >= 6 || save.ownedUpgrades.length >= 3;
    const wasVisible = this.helperRig.root.visible;
    this.helperRig.root.visible = helperActive;
    if (helperActive && !wasVisible && this.helperUnlockedAnnounced) {
      this.callbacks.onToast(
        save.language === 'en'
          ? 'A kid from the lane now helps clear the tables.'
          : 'Có đứa nhỏ trong hẻm qua phụ dọn bàn rồi.'
      );
    }
    this.helperUnlockedAnnounced = true;
    this.lastStationStatusSig = '';
    this.emitStationStatuses(save);
    this.callbacks.onHeldChanged(this.heldDishes, this.getMaxCarry());
  }

  public resetForNewShift(): void {
    this.talkTable = null;
    this.heldDishes = [];
    this.rebuildHeldMeshes();
    this.exitCounterMode();
    this.walkTarget = null;
    this.walkWaypoints = [];
    this.pendingAutoInteract = null;
    this.walkTargetRing.visible = false;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.chefPos.set(STATION_POSITIONS[0].pos.x, 0, -1.65);
    this.chef.root.position.copy(this.chefPos);
    this.chef.root.visible = !this.camState.firstPersonMode;
    this.camState.fpYaw = 0;
    this.camState.targetFpYaw = 0;
    this.camState.fpPitch = -0.14;
    this.camState.targetFpPitch = -0.14;
    this.custState.helperPos.copy(HELPER_HOME_POS);
    this.helperRig.root.position.copy(this.custState.helperPos);
    this.custState.helperYaw = -0.35;
    this.helperRig.root.rotation.y = this.custState.helperYaw;
    this.custState.helperWaypoints = [];
    this.custState.helperTargetKey = '';
    this.custState.spawnedThisShift = 0;
    this.custState.spawnCooldownSec = 0;
    this.custState.ambientReactionCooldown = 16;
    this.custState.lastSpawnedCustomerId = '';
    this.pendingAutoCookRecipe = null;
    this.chosenRecipe = null;
    this.nearbyTarget = null;
    this.lastPromptSig = '';
    this.catPetCooldown = 0;

    for (const fx of this.flyingDishes) {
      this.scene.remove(fx.mesh);
      disposeObject3D(fx.mesh);
    }
    this.flyingDishes = [];

    for (const st of this.stations) {
      st.progress = 0;
      st.cooking = false;
      st.goldenNotified = false;
      st.burntVisualApplied = false;
      st.autoHeld = false;
      st.prepStep = 0;
      st.flipped = false;
      st.flipAnimT = 0;
      st.scoopKind = 'none';
      st.scoopT = 0;
      st.pendingFinish = false;
      st.sideAHeat = 0;
      st.sideBHeat = 0;
      st.fuel = 100;
      st.refillAnimT = 0;
      st.pourBonusClaimed = false;
      st.searedStage = 0;
      st.lastHtmlSig = '';
      resetPrepToolVisuals3D(st);
      st.rig.activeFoodAnchor.rotation.set(0, 0, 0);
      if (st.rig.oilFoamMesh) st.rig.oilFoamMesh.visible = false;
      clearGroup(st.rig.activeFoodAnchor);
    }
    this.catPatienceBuffCooldown = 0;

    for (const tb of this.tables) {
      if (tb.customerRig) {
        this.scene.remove(tb.customerRig.root);
        disposeObject3D(tb.customerRig.root);
        tb.customerRig = null;
      }
      tb.companion = undefined;
      tb.reminded = false;
      tb.talkState = 'none';
      clearGroup(tb.rig.dishAnchor);
      clearGroup(tb.rig.coinAnchor);
      clearGroup(tb.rig.dirtyAnchor);
      tb.phase = 'empty';
      tb.order = null;
      tb.fulfilledSlots = [];
      tb.delivered = [];
      tb.waypoints = [];
      tb.pendingOutcome = null;
      tb.cleanProgress = 0;
      tb.waveTimer = 0;
      tb.umbrellaShakeT = 0;
      tb.mood = 'neutral';
      tb.lastHtmlSig = '';
      if (tb.bubbleEl) tb.bubbleEl.classList.add('hidden');
    }

    for (const lg of this.custState.leavingGuests) {
      this.scene.remove(lg.rig.root);
      disposeObject3D(lg.rig.root);
    }
    this.custState.leavingGuests = [];
    this.overlayHud.resetSignature();
    this.callbacks.onOrderTicketsChanged?.([]);
    this.syncUpgradesAndUnlocks();
  }

  public tossHeldDish(): void {
    if (this.heldDishes.length === 0) return;
    this.heldDishes.pop();
    this.rebuildHeldMeshes();
    this.audio.playTapPlop(230);
    this.callbacks.onToast(
      this.callbacks.getSave().language === 'en'
        ? 'Threw one dish away.'
        : 'Bỏ một món rồi.'
    );
  }

  public handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.viewWidth = w;
    this.viewHeight = h;
    this.camera.aspect = w / Math.max(1, h);
    const aspect = w / Math.max(1, h);
    const isPortrait = h > w * 1.15;
    const isUltrawide = aspect > 2.05;
    this.baseCameraFov = this.camState.firstPersonMode
      ? isPortrait
        ? 74
        : isUltrawide
          ? 58
          : 64
      : isPortrait
        ? 60
        : isUltrawide
          ? 38
          : 42;
    this.camera.fov = this.baseCameraFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.usePostFx && this.composer) {
      this.composer.setSize(w, h);
    }
    this.pausedFrameRendered = false;
  }

  private facePointInFirstPerson(tx: number, tz: number): void {
    if (!this.camState.firstPersonMode) return;
    const dx = tx - this.chefPos.x;
    const dz = tz - this.chefPos.z;
    if (Math.hypot(dx, dz) <= 0.05) return;
    const desired = Math.atan2(-dx, -dz);
    let diff = desired - this.camState.fpYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.camState.targetFpYaw = this.camState.fpYaw + diff;
    this.camState.targetFpPitch = -0.16;
  }

  private isSafeMatchForSlot(dish: HeldDishItem, req: RequestedDish): boolean {
    return (
      !dish.isBurnt &&
      dish.station === req.station &&
      scoreSingleDish(dish.prepared, req, this.bonuses.goldenZoneBonus) >= 65
    );
  }

  public handleOrderTicketClick(tableIndex: number): void {
    if (this.talkTable) return;
    const tb = this.tables[tableIndex];
    if (!tb) return;
    if (tb.phase === 'needs_clean') {
      this.pendingAutoCookRecipe = null;
      this.commandWalkToTable(tableIndex);
      return;
    }
    if (tb.phase === 'seated' && tb.order) {
      const hasMatchingHeld = tb.order.items.some(
        (it, i) => !tb.fulfilledSlots[i] && this.heldDishes.some((h) => this.isSafeMatchForSlot(h, it))
      );
      if (hasMatchingHeld) {
        this.pendingAutoCookRecipe = null;
        this.commandWalkToTable(tableIndex);
        return;
      }
      const missingItem = tb.order.items.find((it, i) => {
        if (tb.fulfilledSlots[i]) return false;
        const st = this.stations.find((s) => s.id === it.station);
        return Boolean(st?.unlocked);
      });
      if (missingItem) {
        const st = this.stations.find((s) => s.id === missingItem.station);
        const manualMode = this.callbacks.getSave().manualRecipeMode;
        this.pendingAutoCookRecipe = !manualMode && st && !st.cooking ? missingItem : null;
        this.commandWalkToStation(missingItem.station);
        return;
      }
    }
    this.pendingAutoCookRecipe = null;
    this.commandWalkToTable(tableIndex);
  }

  public commandWalkToStation(stationId: StationId): void {
    if (this.talkTable) return;
    const st = this.stations.find((s) => s.id === stationId);
    if (!st) return;
    if (!st.unlocked) {
      const meta = STATIONS_META.find((m) => m.id === stationId);
      if (meta) {
        const isEn = this.callbacks.getSave().language === 'en';
        const stLocal = localizeStationName(stationId, meta.name, this.callbacks.getSave().language);
        this.callbacks.onToast(
          isEn
            ? `${stLocal} opens at skill ${meta.unlockLevel}.`
            : `Tay nghề bậc ${meta.unlockLevel} mới dùng được ${meta.name.toLowerCase()}.`
        );
      }
      this.pendingAutoCookRecipe = null;
      return;
    }
    this.exitCounterMode();
    const targetX = st.pos.x;
    const targetZ = st.pos.z + 1.35;
    if (Math.hypot(this.chefPos.x - targetX, this.chefPos.z - targetZ) < 0.72) {
      this.pendingAutoInteract = null;
      this.facePointInFirstPerson(st.pos.x, st.pos.z);
      this.interactWithStation(st);
      return;
    }
    this.pendingAutoInteract = { kind: 'station', id: stationId };
    this.setWalkTarget(targetX, targetZ);
  }

  public commandWalkToTable(tableIndex: number): void {
    if (this.talkTable) return;
    const tb = this.tables[tableIndex];
    if (!tb) return;
    this.pendingAutoCookRecipe = null;
    this.exitCounterMode();
    const standX = tb.pos.x > 0 ? tb.pos.x - 1.68 : tb.pos.x + 1.68;
    const standZ = tb.pos.z - 0.58;
    if (Math.hypot(this.chefPos.x - standX, this.chefPos.z - standZ) < 0.85) {
      this.pendingAutoInteract = null;
      this.facePointInFirstPerson(tb.pos.x, tb.pos.z);
      this.interactWithTable(tb);
      return;
    }
    this.pendingAutoInteract = { kind: 'table', index: tableIndex };
    this.setWalkTarget(standX, standZ);
  }

  public exitCounterMode(): void {
    if (!this.activeCounterStation) {
      if (this.camState.firstPersonMode && this.nearbyTarget?.kind === 'station') {
        this.dismissedFpsCounterStation = this.nearbyTarget.st.id;
      }
      if (this.lastCounterSig !== '') {
        this.lastCounterSig = '';
        this.callbacks.onCounterPrepChanged?.(null);
      }
      return;
    }
    const prev = this.stations.find((s) => s.id === this.activeCounterStation);
    if (prev) {
      resetPrepToolVisuals3D(prev);
    }
    this.activeCounterStation = null;
    this.chef.root.visible = !this.camState.firstPersonMode;
    this.lastCounterSig = '';
    this.callbacks.onCounterPrepChanged?.(null);
  }

  public triggerDash(): void {
    if (this.callbacks.isPaused() || this.activeCounterStation || this.talkTable) return;
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;

    let dx = 0;
    let dz = 0;
    if (this.camState.firstPersonMode) {
      let moveFwd = -this.camState.joyVecZ;
      let moveRight = this.camState.joyVecX;
      if (this.camState.keysPressed.has('w') || this.camState.keysPressed.has('arrowup')) moveFwd += 1;
      if (this.camState.keysPressed.has('s') || this.camState.keysPressed.has('arrowdown')) moveFwd -= 1;
      if (this.camState.keysPressed.has('a')) moveRight -= 1;
      if (this.camState.keysPressed.has('d')) moveRight += 1;
      const fx = -Math.sin(this.camState.fpYaw);
      const fz = -Math.cos(this.camState.fpYaw);
      const rx = Math.cos(this.camState.fpYaw);
      const rz = -Math.sin(this.camState.fpYaw);
      dx = rx * moveRight + fx * moveFwd;
      dz = rz * moveRight + fz * moveFwd;
      if (Math.hypot(dx, dz) < 0.05) {
        dx = fx;
        dz = fz;
      }
    } else {
      dx = this.camState.joyVecX;
      dz = this.camState.joyVecZ;
      if (this.camState.keysPressed.has('w') || this.camState.keysPressed.has('arrowup')) dz -= 1;
      if (this.camState.keysPressed.has('s') || this.camState.keysPressed.has('arrowdown')) dz += 1;
      if (this.camState.keysPressed.has('a') || this.camState.keysPressed.has('arrowleft')) dx -= 1;
      if (this.camState.keysPressed.has('d') || this.camState.keysPressed.has('arrowright')) dx += 1;
      if (Math.hypot(dx, dz) > 0.05 && Math.abs(this.camState.cameraYawOffset) > 0.001) {
        const cosY = Math.cos(this.camState.cameraYawOffset);
        const sinY = Math.sin(this.camState.cameraYawOffset);
        const rx = dx * cosY + dz * sinY;
        const rz = -dx * sinY + dz * cosY;
        dx = rx;
        dz = rz;
      }
    }
    const mag = Math.hypot(dx, dz);
    if (mag > 0.05) {
      this.dashDirX = dx / mag;
      this.dashDirZ = dz / mag;
    } else {
      this.dashDirX = this.camState.firstPersonMode ? -Math.sin(this.camState.fpYaw) : Math.sin(this.chefYaw);
      this.dashDirZ = this.camState.firstPersonMode ? -Math.cos(this.camState.fpYaw) : Math.cos(this.chefYaw);
    }

    this.dashTimer = 0.2;
    this.dashCooldown = 0.85;
    this.walkTarget = null;
    this.walkWaypoints = [];
    this.pendingAutoInteract = null;
    this.walkTargetRing.visible = false;
    this.chefSquashY = 0.8;
    this.audio.playTapPlop(320, panFromX(this.chefPos.x));
    this.platform.triggerHaptic('light');
    for (let i = 0; i < 4; i++) {
      this.spawnSteamPuff(
        this.chefPos.x + (Math.random() - 0.5) * 0.4,
        0.18,
        this.chefPos.z + (Math.random() - 0.5) * 0.4,
        false
      );
    }
  }

  public triggerPrimaryAction(): void {
    if (this.callbacks.isPaused() || this.talkTable) return;
    this.callbacks.onFirstInteract();
    if (this.activeCounterStation) {
      this.triggerCounterStep('primary');
      return;
    }
    const near = this.nearbyTarget;
    if (!near) {
      const next = this.camState.firstPersonMode ? null : this.findNextTask();
      if (next) this.handleOrderTicketClick(next.index);
      return;
    }
    if (near.kind === 'station') {
      this.interactWithStation(near.st);
    } else if (near.kind === 'serve' || near.kind === 'clean' || near.kind === 'talk') {
      this.interactWithTable(near.tb);
    } else if (near.kind === 'trash') {
      const burntIdx = this.heldDishes.findIndex((d) => d.isBurnt);
      if (burntIdx >= 0) {
        this.heldDishes.splice(burntIdx, 1);
        this.rebuildHeldMeshes();
        this.audio.playTapPlop(210, panFromX(TRASH_POS.x));
        this.spawnFloatingPopupAt(
          TRASH_POS,
          this.callbacks.getSave().language === 'en' ? 'Thrown away' : 'Bỏ rồi',
          '#fca5a5'
        );
      }
    } else if (near.kind === 'cat') {
      this.petCalicoCat();
    }
  }

  public triggerCounterStep(action: 'primary' | 'flip' | 'exit' = 'primary'): void {
    triggerCounterStep3D(this.stationCtx, action);
  }

  private deliverOrCarryFinishedDish(st: StationRuntimeState, dish: HeldDishItem): void {
    // Kiểm tra khoảng cách < 5.5 NGAY TRONG .find() để không bỏ sót bàn Bar gần khi bàn Bar xa hơn cũng gọi trùng món
    const barTb = !dish.isBurnt
      ? this.tables.slice(0, 2).find(
          (tb) =>
            tb.phase === 'seated' &&
            Math.abs(tb.pos.x - st.pos.x) < 5.5 &&
            tb.order?.items.some(
              (item, i) => !tb.fulfilledSlots[i] && scoreSingleDish(dish.prepared, item, this.bonuses.goldenZoneBonus) === 100
            )
        )
      : null;
    if (barTb) {
      const startWorld = new THREE.Vector3(st.pos.x, 1.38, st.pos.z + 0.35);
      const placedMesh = this.applyDishToTable(barTb, dish, true);
      this.spawnFlyingDish(dish, startWorld, new THREE.Vector3(barTb.pos.x, 1.05, barTb.pos.z), 0.32, 0.36, () => {
        if (placedMesh) placedMesh.visible = true;
      });
      return;
    }

    if (this.heldDishes.length < this.getMaxCarry()) {
      this.heldDishes.push(dish);
      this.rebuildHeldMeshes();
      this.chefSquashY = 1.15;
      const isEn = this.callbacks.getSave().language === 'en';
      this.spawnFloatingPopupAt(
        st.pos,
        dish.isGolden
          ? isEn ? 'Golden!' : 'Vàng đẹp!'
          : dish.isBurnt
            ? isEn ? 'Burnt' : 'Cháy rồi'
            : isEn ? dish.dishLabel : dish.dishLabel,
        dish.isBurnt ? '#fca5a5' : '#86efac'
      );
    } else {
      this.callbacks.onToast(
        this.callbacks.getSave().language === 'en'
          ? 'Your hands are full. Serve something first.'
          : 'Hết tay cầm rồi. Mang bớt ra bàn đã.'
      );
    }
  }

  private openCounterMode(st: StationRuntimeState): void {
    this.walkTarget = null;
    this.walkWaypoints = [];
    this.pendingAutoInteract = null;
    this.walkTargetRing.visible = false;
    this.activeCounterStation = st.id;
    this.chefPos.set(st.pos.x, 0, st.pos.z + 1.35);
    this.chef.root.position.copy(this.chefPos);
    this.chefYaw = Math.PI;
    this.chef.root.rotation.y = this.chefYaw;
    this.emitCounterPrepState();
  }

  private interactWithStation(st: StationRuntimeState): void {
    if (!st.unlocked) return;
    const save = this.callbacks.getSave();
    const needsRefill =
      (st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15;
    if (needsRefill) {
      this.pendingAutoCookRecipe = null;
      this.triggerCounterStepForStation(st, 'primary');
      return;
    }

    if (this.pendingAutoCookRecipe && this.pendingAutoCookRecipe.station === st.id && !st.cooking) {
      this.chosenRecipe = this.pendingAutoCookRecipe;
      this.pendingAutoCookRecipe = null;
      if (!this.camState.firstPersonMode) {
        this.openCounterMode(st);
      }
      this.triggerCounterStepForStation(st, 'primary');
      this.chosenRecipe = null;
      return;
    }
    this.pendingAutoCookRecipe = null;

    if (save.manualRecipeMode && !st.cooking && !this.chosenRecipe) {
      if (this.heldDishes.length >= this.getMaxCarry()) {
        this.callbacks.onToast(
          save.language === 'en'
            ? 'Your hands are full. Serve something first.'
            : 'Hết tay cầm rồi. Mang bớt ra bàn đã.'
        );
        return;
      }
      this.callbacks.onRequestOpenRecipePicker?.();
      return;
    }

    const isHeatStation = st.id === 'grill' || st.id === 'fryer';
    if (isHeatStation && st.cooking && !this.camState.firstPersonMode) {
      const idealMin = st.id === 'grill' ? 68 : 70;
      const idealMax = st.id === 'grill' ? 88 : 90;
      const isGrill = st.id === 'grill';
      const sideAEval = isGrill ? evaluateHeatQuality(st.sideAHeat, idealMin, idealMax, this.bonuses.goldenZoneBonus) : null;
      const sideBEval = isGrill ? evaluateHeatQuality(st.sideBHeat, idealMin, idealMax, this.bonuses.goldenZoneBonus) : null;
      if (isGrill && !st.flipped && sideAEval!.status !== 'burnt' && st.sideAHeat >= 20) {
        this.triggerCounterStepForStation(st, 'flip');
        return;
      }
      const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, this.bonuses.goldenZoneBonus);
      const canQuickGrab = isGrill
        ? (st.flipped && (sideBEval!.status === 'golden' || sideBEval!.status === 'burnt')) ||
          (!st.flipped && sideAEval!.status === 'burnt')
        : heatEval.status === 'golden' || heatEval.status === 'burnt' || st.autoHeld;
      if (canQuickGrab && this.heldDishes.length < this.getMaxCarry()) {
        const isGolden = isGrill
          ? sideAEval!.status === 'golden' && sideBEval!.status === 'golden'
          : heatEval.status === 'golden';
        const isBurnt = isGrill
          ? sideAEval!.status === 'burnt' || sideBEval!.status === 'burnt'
          : heatEval.status === 'burnt';
        const dish: HeldDishItem = {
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
        st.flipAnimT = 0;
        st.autoHeld = false;
        resetPrepToolVisuals3D(st);
        st.rig.activeFoodAnchor.rotation.set(0, 0, 0);
        if (st.id === 'grill' && !save.zenMode) {
          st.fuel = Math.max(0, st.fuel - 25);
        }
        clearGroup(st.rig.activeFoodAnchor);
        this.audio.playTapPlop(isBurnt ? 220 : 720, panFromX(st.pos.x));
        this.platform.triggerHaptic(isGolden ? 'success' : 'light');
        this.deliverOrCarryFinishedDish(st, dish);
        return;
      }
    }
    if (this.camState.firstPersonMode) {
      this.triggerCounterStepForStation(st, 'primary');
      return;
    }
    this.openCounterMode(st);
  }

  private triggerCounterStepForStation(
    st: StationRuntimeState,
    action: 'primary' | 'flip' | 'exit' = 'primary'
  ): void {
    this.dismissedFpsCounterStation = null;
    const prevActive = this.activeCounterStation;
    this.activeCounterStation = st.id;
    this.triggerCounterStep(action);
    // Chỉ giữ Counter Mode khi thực sự đã mở Counter Mode trước đó (không kẹt sau châm bếp/lật nhanh ở Overview)
    if (prevActive !== st.id) {
      this.activeCounterStation = prevActive;
      if (!prevActive && !this.camState.firstPersonMode && this.lastCounterSig !== '') {
        this.lastCounterSig = '';
        this.callbacks.onCounterPrepChanged?.(null);
      }
    }
  }

  private applyDishToTable(tb: TableRuntimeState, dish: HeldDishItem, deferMeshVisible = false): THREE.Group | null {
    if (tb.phase !== 'seated' || !tb.order || !tb.customerRig) return null;
    const slotIdx = bestSlot(dish.prepared, tb.order.items, tb.fulfilledSlots, this.bonuses.goldenZoneBonus);
    if (slotIdx < 0) return null;
    tb.fulfilledSlots[slotIdx] = true;
    tb.delivered.push(dish.prepared);
    const dishMesh = createDish3D(dish.station, this.pbr, dish.variantColor, dish.isBurnt, 3, dish.prepared);
    const dCount = tb.rig.dishAnchor.children.length;
    dishMesh.position.set((dCount % 2) * 0.44 - 0.14, 0, Math.floor(dCount / 2) * 0.34 - 0.12);
    dishMesh.scale.setScalar(0.84);
    if (deferMeshVisible) dishMesh.visible = false;
    tb.rig.dishAnchor.add(dishMesh);

    this.audio.playBowlClink(panFromX(tb.pos.x));
    this.platform.triggerHaptic('medium');

    if (dish.station !== 'drink') this.spawnSteamPuff(tb.pos.x, 1.12, tb.pos.z, false);
    if (!this.reducedMotion && this.callbacks.getSave().perfPreset !== 'low') {
      this.cameraShake = 0.055;
    }

    if (tb.fulfilledSlots.every(Boolean)) {
      tb.phase = 'eating';
      tb.eatTimer = 2.4;
      tb.customerRig.chopsticksGroup.visible = true;
      this.callbacks.onDishServedToTable?.();
      const order = tb.order;
      const save = this.callbacks.getSave();
      const result = evaluateTrayAgainstOrder(tb.delivered, order, save.ownedUpgrades);
      tb.pendingOutcome = {
        ...result,
        order,
        worldX: tb.pos.x,
        patienceRatio01: order.remainingPatienceSec / Math.max(1, order.maxPatienceSec)
      };
      const profile = CUSTOMERS_STORY_CONFIG.find((p) => p.id === order.customerId);
      if (profile) {
        const upcomingVisit = (save.customerVisits[profile.id] ?? 0) + 1;
        const isEn = save.language === 'en';
        const line = dish.isBurnt
          ? isEn ? 'It’s a bit burnt. I’ll eat around it.' : 'Hơi khét rồi. Thôi để ăn phần trong.'
          : !result.isPass
            ? isEn ? 'Hm. Did I order this?' : 'Ủa, món này của ai vậy ta?'
            : result.accuracyScore < 90
              ? isEn ? 'A little different tonight.' : 'Bữa nay vị hơi khác.'
              : happyLine(profile, order, upcomingVisit, save.language);
        this.callbacks.onCustomerWhisper?.(
          localizeCustomer(profile.id, 'name', profile.name, save.language),
          localizeCustomer(profile.id, 'role', profile.roleTitle, save.language),
          line
        );
      }
      const talkIndex = result.isPass && !dish.isBurnt ? (this.callbacks.getPendingTalk?.(order.customerId) ?? -1) : -1;
      if (talkIndex >= 0) {
        tb.talkState = 'wants';
        tb.talkIndex = talkIndex;
        tb.eatTimer = TALK_WAIT_SEC;
      }
    }
    return dishMesh;
  }

  /** Ngồi xuống nói chuyện: camera lại gần, cả quán đứng yên cho tới khi nói xong. */
  private startTalk(tb: TableRuntimeState): void {
    if (this.talkTable || tb.talkState !== 'wants' || !tb.order || !tb.customerRig) return;
    tb.talkState = 'talking';
    this.talkTable = tb;
    this.exitCounterMode();
    this.walkTarget = null;
    this.walkWaypoints = [];
    this.pendingAutoInteract = null;
    this.walkTargetRing.visible = false;
    // Ăn xong rồi mới kể: trên bàn còn cái tô không.
    clearGroup(tb.rig.dishAnchor);
    tb.rig.dishAnchor.add(createDish3D('dirty', this.pbr));
    this.grillLight.color.setHex(0xffd9ab);
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.callbacks.onTalkStart?.({ customerId: tb.order.customerId, talkIndex: tb.talkIndex, worldX: tb.pos.x });
  }

  public isTalking(): boolean {
    return this.talkTable !== null;
  }

  /** Nói xong thì khách chào và về; chưa nói hết thì để dành cho lần ghé sau. */
  public endTalk(): void {
    const tb = this.talkTable;
    if (!tb) return;
    this.talkTable = null;
    tb.talkState = 'done';
    tb.eatTimer = 0.9;
    this.talkBlendHold = 0;
    this.grillLight.position.copy(GRILL_LIGHT_POS);
    this.grillLight.color.setHex(0xf97316);
    this.lastPromptSig = '';
    this.overlayDueMs = 0;
  }

  private interactWithTable(tb: TableRuntimeState, autoProximity = false): void {
    if (tb.phase === 'eating' && tb.talkState === 'wants') {
      if (!autoProximity) this.startTalk(tb);
      return;
    }
    if (tb.phase === 'needs_clean') {
      this.chefWorkPose = 'cleaning';
      this.chefSquashY = 0.88;
      tb.cleanProgress = 1;
      completeTableCleanup3D(this.custCtx, tb);
      return;
    }
    if (tb.phase === 'seated' && tb.order && tb.customerRig && this.heldDishes.length > 0) {
      let deliveredAny = false;
      let sawBurntForSlot = false;
      const startPos = new THREE.Vector3(this.chefPos.x, 1.05, this.chefPos.z);
      for (let slotIdx = 0; slotIdx < tb.order.items.length; slotIdx++) {
        if (tb.fulfilledSlots[slotIdx]) continue;
        const req = tb.order.items[slotIdx]!;
        let heldIdx = -1;
        let bestScore = -1;
        for (let hi = 0; hi < this.heldDishes.length; hi++) {
          const cand = this.heldDishes[hi]!;
          if (cand.station !== req.station) continue;
          if (cand.isBurnt) {
            sawBurntForSlot = true;
            continue;
          }
          if (autoProximity && !this.isSafeMatchForSlot(cand, req)) continue;
          const rank = scoreSingleDish(cand.prepared, req, this.bonuses.goldenZoneBonus);
          if (rank > bestScore) {
            bestScore = rank;
            heldIdx = hi;
          }
        }
        if (heldIdx >= 0) {
          const dish = this.heldDishes.splice(heldIdx, 1)[0]!;
          const endPos = new THREE.Vector3(tb.pos.x, 1.02, tb.pos.z);
          const placedMesh = this.applyDishToTable(tb, dish, true);
          this.spawnFlyingDish(dish, startPos, endPos, 0.26, 0.55, () => {
            if (placedMesh) placedMesh.visible = true;
          });
          deliveredAny = true;
        }
      }
      if (deliveredAny) {
        this.rebuildHeldMeshes();
        this.chefSquashY = 0.88;
      } else if (!autoProximity && sawBurntForSlot) {
        this.callbacks.onToast(
          this.callbacks.getSave().language === 'en'
            ? 'That one’s burnt. Throw it away and cook again.'
            : 'Món này cháy rồi. Bỏ đi, nấu lại nha.'
        );
      }
    }
  }

  private petCalicoCat(): void {
    if (this.catPetCooldown > 0) return;
    if (!this.callbacks.getSave().ownedUpgrades.includes('calico_cat')) return;
    const isEn = this.callbacks.getSave().language === 'en';
    this.catPetCooldown = 3.2;
    const catPos = this.envFx.catLivePos;
    this.audio.playCatPurr(panFromX(catPos.x));
    this.platform.triggerHaptic('light');
    this.spawnSparkBurst(catPos.x, catPos.y + 0.45, catPos.z, 5, 0xf9a8d4);
    let buffedCount = 0;
    if (this.catPatienceBuffCooldown <= 0) {
      for (const tb of this.tables) {
        if (tb.phase === 'seated' && tb.order) {
          tb.order.remainingPatienceSec = Math.min(
            tb.order.maxPatienceSec,
            tb.order.remainingPatienceSec + tb.order.maxPatienceSec * 0.08
          );
          buffedCount += 1;
        }
      }
      if (buffedCount > 0) {
        this.catPatienceBuffCooldown = 25;
        this.spawnFloatingPopupAt(catPos, isEn ? 'Purr' : 'Meo', '#f9a8d4');
        this.callbacks.onToast(
          isEn
            ? 'Everyone is watching the cat. Nobody minds waiting now.'
            : 'Cả quán mải nhìn con mèo, quên mất đang đợi món.'
        );
        return;
      }
    }
    this.spawnFloatingPopupAt(catPos, isEn ? 'Purr' : 'Grừ', '#f9a8d4');
  }

  private spawnFlyingDish(
    dish: HeldDishItem,
    start: THREE.Vector3,
    end: THREE.Vector3,
    duration = 0.26,
    arcHeight = 0.52,
    onArrive?: () => void
  ): void {
    const mesh = createDish3D(dish.station, this.pbr, dish.variantColor, dish.isBurnt, 3, dish.prepared);
    mesh.scale.setScalar(0.78);
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.flyingDishes.push({
      mesh,
      start: start.clone(),
      end: end.clone(),
      t: 0,
      duration,
      arcHeight,
      onArrive
    });
  }

  private setWalkTarget(x: number, z: number): void {
    const safe = resolveTableCollision(x, z, this.tables);
    const fy = safe.z > 4.8 ? -0.04 : 0;
    const endVec = new THREE.Vector3(safe.x, fy, safe.z);
    this.walkWaypoints = buildSafeFloorWaypoints(
      this.chefPos.x,
      this.chefPos.z,
      safe.x,
      safe.z,
      this.tables
    );
    this.walkTarget = endVec;
    this.walkTargetRing.position.set(safe.x, fy + 0.03, safe.z);
    this.walkTargetRing.visible = true;
  }

  private spawnSteamPuff(x: number, y: number, z: number, darkSmoke = false): void {
    if (!this.callbacks.getSave().weatherFx) return;
    this.envFx.spawnSteamPuff(x, y, z, darkSmoke);
  }

  private spawnSparkBurst(x: number, y: number, z: number, count: number, colorHex = 0xffcf6e): void {
    this.envFx.spawnSparkBurst(x, y, z, count, colorHex);
  }

  public spawnFloatingPopupAt(worldPos: THREE.Vector3, text: string, color = '#f6d186'): void {
    if (this.disposed) return;
    const screen = this.overlayHud.projectToScreen(
      this.camera,
      this.viewWidth,
      this.viewHeight,
      worldPos.x,
      worldPos.y + 1.65,
      worldPos.z
    );
    if (!screen) return;
    const el = document.createElement('div');
    el.className = 'world-float-popup';
    el.textContent = text;
    el.style.left = `${screen.x}px`;
    el.style.top = `${screen.y}px`;
    el.style.color = color;
    this.overlayLayer.appendChild(el);
    const tid = window.setTimeout(() => {
      this.popupTimers.delete(tid);
      el.remove();
    }, 1250);
    this.popupTimers.add(tid);
  }

  private rebuildHeldMeshes(): void {
    const anchor = this.chef.heldAnchor;
    while (anchor.children.length > 3) {
      const child = anchor.children[3]!;
      anchor.remove(child);
      disposeObject3D(child);
    }
    while (this.fpRig.trayGroup.children.length > 3) {
      const child = this.fpRig.trayGroup.children[3]!;
      this.fpRig.trayGroup.remove(child);
      disposeObject3D(child);
    }
    this.heldDishes.forEach((dish, idx) => {
      const offsetX = this.heldDishes.length === 1 ? 0 : (idx - (this.heldDishes.length - 1) * 0.5) * 0.34;
      const mesh = createDish3D(dish.station, this.pbr, dish.variantColor, dish.isBurnt, 3, dish.prepared);
      mesh.position.set(offsetX, 0.03, 0);
      mesh.scale.setScalar(0.8);
      anchor.add(mesh);

      const fpMesh = createDish3D(dish.station, this.pbr, dish.variantColor, dish.isBurnt, 3, dish.prepared);
      fpMesh.position.set(offsetX, 0.03, 0);
      fpMesh.scale.setScalar(0.82);
      this.fpRig.trayGroup.add(fpMesh);
    });
    this.callbacks.onHeldChanged(this.heldDishes, this.getMaxCarry());
  }

  private loop(nowMs: number): void {
    if (this.disposed) return;
    requestAnimationFrame(this.nextFrame);

    if (this.contextLost || (typeof document !== 'undefined' && document.hidden)) {
      this.lastRafMs = nowMs;
      return;
    }

    const save = this.callbacks.getSave();
    // Chỉ giới hạn khung hình bằng đồng hồ khi người chơi chọn 30 FPS (tránh micro-stutter trên màn 60Hz)
    if (save.fpsCap === 30) {
      const intervalMs = 1000 / 30;
      if (nowMs + 0.5 < this.nextFrameMs) return;
      this.nextFrameMs = Math.max(this.nextFrameMs + intervalMs, nowMs + intervalMs * 0.25);
    }
    const rawDt = Math.max(0, (nowMs - this.lastRafMs) / 1000);
    this.lastRafMs = nowMs;
    const dt = clampDeltaTime(rawDt);
    const paused = this.callbacks.isPaused();

    if (!paused) {
      this.pausedFrameRendered = false;
      this.fpsSamples += 1;
      this.fpsClockSec += rawDt;
      if (this.fpsClockSec >= 0.5) {
        this.currentFps = Math.round(this.fpsSamples / this.fpsClockSec);
        this.fpsSamples = 0;
        this.fpsClockSec = 0;
        const fpsEl = document.getElementById('fps-hud-badge');
        if (fpsEl) {
          fpsEl.style.display = save.showFpsHud ? 'inline-flex' : 'none';
          if (save.showFpsHud) {
            const effDpr = this.adaptiveDowngraded ? Math.min(save.dprCap, 1) : save.dprCap;
            fpsEl.textContent = `${this.currentFps} FPS, ${effDpr}x`;
          }
        }
        if (save.perfPreset !== 'low' && !this.adaptiveDowngraded) {
          if (this.currentFps > 0 && this.currentFps < 26) {
            this.lowFpsStreakSec += 0.5;
          } else {
            this.lowFpsStreakSec = Math.max(0, this.lowFpsStreakSec - 0.5);
          }
          if (this.lowFpsStreakSec >= 4.0) {
            this.adaptiveDowngraded = true;
            this.usePostFx = false;
            const capDpr = Math.min(window.devicePixelRatio || 1, 1.0);
            this.renderer.setPixelRatio(capDpr);
            this.composer?.setPixelRatio(capDpr);
            this.pbr.applyQualityTier(true);
            this.envFx.rainMesh.count = Math.min(this.envFx.rainMesh.count, 45);
            this.callbacks.onToast(
              save.language === 'en'
                ? 'Your device is working hard, so the picture is a bit simpler now.'
                : 'Máy đang nặng nên hình được giảm bớt cho đỡ giật.'
            );
          }
        }
      }

      this.timeSec += dt;
      this.camState.introProgress = Math.min(1, this.camState.introProgress + dt * 0.85);
      const targetCounterBlend = this.activeCounterStation && !this.camState.firstPersonMode ? 1 : 0;
      this.counterBlend += (targetCounterBlend - this.counterBlend) * Math.min(1, dt * 10);

      if (this.talkTable) {
        this.updateTalkScene(dt, save);
        this.updateEnvironmentAndFx(dt, save);
      } else {
      this.chefWorkPose = 'idle';
      this.updateChefMovement(dt);
      updateStations3D(this.stationCtx, dt, save);
      updateCustomersAndTables3D(this.custCtx, this.custState, dt, save);
      updateBusserHelper3D(this.custCtx, this.custState, dt);
      this.updateFlyingDishes(dt);
      this.updateNearbyPrompt();
      this.applyChefWorkGesture();
      if (this.activeCounterStation || this.camState.firstPersonMode) {
        this.emitCounterPrepState();
      }
      this.emitStationStatuses(save);
      this.updateEnvironmentAndFx(dt, save);
      updateCameraFollow3D(this.camHost, this.camState, dt);
      }
    }

    if (!paused || !this.pausedFrameRendered) {
      if (this.usePostFx && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      if (paused) this.pausedFrameRendered = true;
    }
    if (!paused && nowMs >= this.overlayDueMs) {
      this.overlayDueMs = nowMs + (save.perfPreset === 'low' ? 58 : 32);
      this.syncWorldHtmlOverlays(save);
    }
  }

  private updateTalkScene(dt: number, save: SaveDataV1): void {
    const tb = this.talkTable;
    const rig = tb?.customerRig;
    if (!tb || !rig) {
      this.endTalk();
      return;
    }
    const easeIn = this.reducedMotion ? 1 : Math.min(1, dt * 4.2);
    this.talkBlendHold = Math.min(1, this.talkBlendHold + dt);
    // Người kể nhìn về phía mình, thở nhẹ, thỉnh thoảng gật đầu.
    rig.headGroup.rotation.y += (0 - rig.headGroup.rotation.y) * easeIn;
    const nod = this.reducedMotion ? 0 : Math.max(0, Math.sin(this.timeSec * 0.9)) * Math.sin(this.timeSec * 5.4) * 0.035;
    rig.headGroup.rotation.x += (nod - rig.headGroup.rotation.x) * Math.min(1, dt * 6);
    rig.headGroup.rotation.z = this.reducedMotion ? 0 : Math.sin(this.timeSec * 0.7) * 0.035;
    rig.rightArmPivot.rotation.x += (-0.2 - rig.rightArmPivot.rotation.x) * Math.min(1, dt * 4);
    rig.rightArmPivot.rotation.z += (-0.14 - rig.rightArmPivot.rotation.z) * Math.min(1, dt * 4);
    rig.chopsticksGroup.visible = false;
    rig.smileMesh.visible = true;
    rig.frownMesh.visible = false;
    rig.eyesGroup.scale.y = this.timeSec % 3.7 > 3.58 ? 0.12 : 1;
    this.chef.root.visible = false;

    rig.headGroup.getWorldPosition(this.talkHead);
    const yaw = rig.root.rotation.y;
    const isPortrait = this.viewHeight > this.viewWidth * 1.15;
    const dist = isPortrait ? 3.5 : 3.1;
    // Lệch về phía không có khay gia vị, để ống đũa khỏi che mặt khách.
    const side = -0.46;
    this.talkCam.set(
      this.talkHead.x + Math.sin(yaw + side) * dist,
      this.talkHead.y + 0.42,
      this.talkHead.z + Math.cos(yaw + side) * dist
    );
    // Mượn đèn bếp than rọi vào mặt người kể.
    this.grillLight.position.set(this.talkHead.x + Math.sin(yaw + 0.5) * 1.6, this.talkHead.y + 0.7, this.talkHead.z + Math.cos(yaw + 0.5) * 1.6);
    this.talkLook.set(this.talkHead.x, this.talkHead.y - (isPortrait ? 0.62 : 0.34), this.talkHead.z);
    if (this.reducedMotion || this.talkBlendHold <= dt) {
      if (this.reducedMotion) this.camera.position.copy(this.talkCam);
      this.talkLookNow.copy(this.talkLook);
    }
    this.camera.position.lerp(this.talkCam, easeIn);
    this.talkLookNow.lerp(this.talkLook, easeIn);
    this.camera.lookAt(this.talkLookNow);
    const fov = isPortrait ? 46 : 34;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * easeIn;
      this.camera.updateProjectionMatrix();
    }
    this.backWallGroup.visible = this.camera.position.z >= -4.2;
    this.leftWallGroup.visible = this.camera.position.x >= -8.2;
    this.rightWallGroup.visible = this.camera.position.x <= 8.2;
    this.updateEnvironmentAndFx(dt, save);
  }

  private updateChefMovement(dt: number): void {
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 0.28);
    if (this.foodBounceTimer > 0) this.foodBounceTimer = Math.max(0, this.foodBounceTimer - dt);

    this.chefSquashY += (1 - this.chefSquashY) * Math.min(1, dt * 14);
    const invXZ = 1 / Math.sqrt(Math.max(0.6, this.chefSquashY));
    this.chef.bodyGroup.scale.set(invXZ, this.chefSquashY, invXZ);

    if (this.activeCounterStation) {
      const pressedMove =
        this.camState.keysPressed.has('w') ||
        this.camState.keysPressed.has('a') ||
        this.camState.keysPressed.has('s') ||
        this.camState.keysPressed.has('d') ||
        this.camState.keysPressed.has('arrowup') ||
        this.camState.keysPressed.has('arrowdown') ||
        this.camState.keysPressed.has('arrowleft') ||
        this.camState.keysPressed.has('arrowright');
      if (pressedMove) {
        this.exitCounterMode();
      } else {
        this.chefMoving = false;
        this.prevChefVelX = 0;
        this.prevChefVelZ = 0;
        this.traySwayX *= 0.85;
        this.traySwayZ *= 0.85;
        this.chef.heldAnchor.rotation.set(this.traySwayZ, 0, this.traySwayX);
        return;
      }
    }

    let moveX = 0;
    let moveZ = 0;
    if (this.camState.firstPersonMode) {
      let moveFwd = -this.camState.joyVecZ;
      let moveRight = this.camState.joyVecX;
      if (this.camState.keysPressed.has('w') || this.camState.keysPressed.has('arrowup')) moveFwd += 1;
      if (this.camState.keysPressed.has('s') || this.camState.keysPressed.has('arrowdown')) moveFwd -= 1;
      if (this.camState.keysPressed.has('a')) moveRight -= 1;
      if (this.camState.keysPressed.has('d')) moveRight += 1;

      const fwdX = -Math.sin(this.camState.fpYaw);
      const fwdZ = -Math.cos(this.camState.fpYaw);
      const rightX = Math.cos(this.camState.fpYaw);
      const rightZ = -Math.sin(this.camState.fpYaw);
      moveX = rightX * moveRight + fwdX * moveFwd;
      moveZ = rightZ * moveRight + fwdZ * moveFwd;
    } else {
      moveX = this.camState.joyVecX;
      moveZ = this.camState.joyVecZ;
      if (this.camState.keysPressed.has('w') || this.camState.keysPressed.has('arrowup')) moveZ -= 1;
      if (this.camState.keysPressed.has('s') || this.camState.keysPressed.has('arrowdown')) moveZ += 1;
      if (this.camState.keysPressed.has('a') || this.camState.keysPressed.has('arrowleft')) moveX -= 1;
      if (this.camState.keysPressed.has('d') || this.camState.keysPressed.has('arrowright')) moveX += 1;

      if (Math.hypot(moveX, moveZ) > 0.05 && Math.abs(this.camState.cameraYawOffset) > 0.001) {
        const cosY = Math.cos(this.camState.cameraYawOffset);
        const sinY = Math.sin(this.camState.cameraYawOffset);
        const rotX = moveX * cosY + moveZ * sinY;
        const rotZ = -moveX * sinY + moveZ * cosY;
        moveX = rotX;
        moveZ = rotZ;
      }
    }

    const flowBoost = (this.callbacks.getShiftStreak?.() ?? 0) >= 3 ? 1.12 : 1.0;
    let speed = 6.4 * flowBoost;
    if (this.dashTimer > 0) {
      moveX = this.dashDirX;
      moveZ = this.dashDirZ;
      speed = 14.2 * flowBoost;
    } else if (Math.hypot(moveX, moveZ) < 0.05 && (this.walkWaypoints.length > 0 || this.walkTarget)) {
      const activeGoal = this.walkWaypoints.length > 0 ? this.walkWaypoints[0]! : this.walkTarget!;
      const dx = activeGoal.x - this.chefPos.x;
      const dz = activeGoal.z - this.chefPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.18) {
        if (this.walkWaypoints.length > 0) {
          this.walkWaypoints.shift();
        } else {
          this.walkTarget = null;
          this.walkTargetRing.visible = false;
          const pending = this.pendingAutoInteract;
          this.pendingAutoInteract = null;
          if (pending) {
            if (pending.kind === 'station') {
              const st = this.stations.find((s) => s.id === pending.id);
              if (st) {
                this.facePointInFirstPerson(st.pos.x, st.pos.z);
                this.interactWithStation(st);
              }
            } else if (pending.kind === 'table') {
              const tb = this.tables[pending.index];
              if (tb) {
                this.facePointInFirstPerson(tb.pos.x, tb.pos.z);
                this.interactWithTable(tb);
              }
            } else if (pending.kind === 'trash') {
              const burntIdx = this.heldDishes.findIndex((d) => d.isBurnt);
              if (burntIdx >= 0) {
                this.heldDishes.splice(burntIdx, 1);
                this.rebuildHeldMeshes();
                this.audio.playTapPlop(210, panFromX(TRASH_POS.x));
                this.spawnFloatingPopupAt(
          TRASH_POS,
          this.callbacks.getSave().language === 'en' ? 'Thrown away' : 'Bỏ rồi',
          '#fca5a5'
        );
              }
            } else if (pending.kind === 'cat') {
              this.petCalicoCat();
            }
          }
        }
      } else {
        moveX = dx / dist;
        moveZ = dz / dist;
      }
    }

    const blinkCycle = this.timeSec % 4.1;
    this.chef.eyesGroup.scale.y = blinkCycle > 3.98 ? 0.12 : 1.0;

    const mag = Math.hypot(moveX, moveZ);
    this.chefMoving = mag > 0.05;
    let curVx = 0;
    let curVz = 0;
    if (this.chefMoving) {
      const nx = moveX / Math.max(1, mag);
      const nz = moveZ / Math.max(1, mag);
      curVx = nx * speed;
      curVz = nz * speed;
      const resolved = resolveTableCollision(this.chefPos.x + curVx * dt, this.chefPos.z + curVz * dt, this.tables);
      this.chefPos.x = resolved.x;
      this.chefPos.z = resolved.z;
      this.chefPos.y = resolved.z > 4.8 ? -0.04 : 0;
      this.chef.root.position.copy(this.chefPos);

      const targetYaw = Math.atan2(nx, nz);
      let diff = targetYaw - this.chefYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.chefYaw += diff * Math.min(1, dt * 15);
      this.chef.root.rotation.y = this.chefYaw;

      this.walkAnimTime += dt * (this.dashTimer > 0 ? 22 : 13);
      this.chef.bodyGroup.position.y = Math.abs(Math.sin(this.walkAnimTime)) * 0.09;
      this.chef.bodyGroup.rotation.x = this.dashTimer > 0 ? 0.24 : 0.09;
      this.chef.leftLegPivot.rotation.x = Math.sin(this.walkAnimTime) * 0.65;
      this.chef.rightLegPivot.rotation.x = -Math.sin(this.walkAnimTime) * 0.65;
      this.chef.rightArmPivot.rotation.z *= 0.78;

      if (this.heldDishes.length === 0) {
        this.chef.leftArmPivot.rotation.x = Math.sin(this.walkAnimTime) * 0.45;
        this.chef.rightArmPivot.rotation.x = -Math.sin(this.walkAnimTime) * 0.45;
      } else {
        this.chef.leftArmPivot.rotation.x = -1.05;
        this.chef.rightArmPivot.rotation.x = -1.05;
      }

      if (this.dashTimer <= 0) {
        this.footstepCooldown -= dt;
        if (this.footstepCooldown <= 0) {
          this.audio.playFootstep(panFromX(this.chefPos.x));
          this.footstepCooldown = 0.34;
        }
      }
    } else {
      this.chef.bodyGroup.position.y = Math.sin(this.timeSec * 2.5) * 0.014;
      this.chef.bodyGroup.rotation.x *= 0.84;
      this.chef.leftLegPivot.rotation.x *= 0.84;
      this.chef.rightLegPivot.rotation.x *= 0.84;
      const armRest = this.heldDishes.length > 0 ? -1.05 : -0.18;
      this.chef.leftArmPivot.rotation.x += (armRest - this.chef.leftArmPivot.rotation.x) * Math.min(1, dt * 10);
      this.chef.rightArmPivot.rotation.x += (armRest - this.chef.rightArmPivot.rotation.x) * Math.min(1, dt * 10);
    }

    const accX = curVx - this.prevChefVelX;
    const accZ = curVz - this.prevChefVelZ;
    this.prevChefVelX = curVx;
    this.prevChefVelZ = curVz;
    const swayGain = this.heldDishes.length > 0 ? 0.025 : 0.008;
    const targetSwayX = Math.max(-0.18, Math.min(0.18, -accX * swayGain));
    const targetSwayZ = Math.max(-0.14, Math.min(0.14, accZ * swayGain));
    this.traySwayX += (targetSwayX - this.traySwayX) * Math.min(1, dt * 10);
    this.traySwayZ += (targetSwayZ - this.traySwayZ) * Math.min(1, dt * 10);
    this.chef.heldAnchor.rotation.set(this.traySwayZ, 0, this.traySwayX);

    if (this.catPetCooldown > 0) this.catPetCooldown = Math.max(0, this.catPetCooldown - dt);
    if (this.catPatienceBuffCooldown > 0) {
      this.catPatienceBuffCooldown = Math.max(0, this.catPatienceBuffCooldown - dt);
    }
    this.processProximityAutoActions();
  }

  private processProximityAutoActions(): void {
    if (this.activeCounterStation || this.callbacks.isPaused()) return;
    for (const tb of this.tables) {
      const d = Math.hypot(this.chefPos.x - tb.pos.x, this.chefPos.z - tb.pos.z);
      if (d >= 1.95) continue;
      if (tb.phase === 'needs_clean' && d < 1.35) {
        this.interactWithTable(tb, true);
        return;
      }
      if (tb.phase === 'seated' && tb.order && this.heldDishes.length > 0) {
        const hasMatch = tb.order.items.some(
          (it, idx) => !tb.fulfilledSlots[idx] && this.heldDishes.some((h) => this.isSafeMatchForSlot(h, it))
        );
        if (hasMatch) {
          this.interactWithTable(tb, true);
          return;
        }
      }
    }
    const burntIdx = this.heldDishes.findIndex((d) => d.isBurnt);
    if (burntIdx >= 0 && Math.hypot(this.chefPos.x - TRASH_POS.x, this.chefPos.z - TRASH_POS.z) < 1.6) {
      this.heldDishes.splice(burntIdx, 1);
      this.rebuildHeldMeshes();
      this.audio.playTapPlop(210, panFromX(TRASH_POS.x));
      this.spawnFloatingPopupAt(
        TRASH_POS,
        this.callbacks.getSave().language === 'en' ? 'Thrown away' : 'Bỏ rồi',
        '#fca5a5'
      );
    }
  }

  private applyChefWorkGesture(): void {
    if (this.chefMoving || this.heldDishes.length > 0) return;
    if (this.chefWorkPose === 'cooking') {
      this.chef.rightArmPivot.rotation.x = -0.78 + Math.sin(this.timeSec * 11) * 0.24;
      this.chef.rightArmPivot.rotation.z = Math.cos(this.timeSec * 11) * 0.14;
    } else if (this.chefWorkPose === 'cleaning') {
      this.chef.rightArmPivot.rotation.x = -0.82;
      this.chef.rightArmPivot.rotation.z = Math.sin(this.timeSec * 14) * 0.34;
    } else {
      this.chef.rightArmPivot.rotation.z *= 0.85;
    }
  }

  private updateFlyingDishes(dt: number): void {
    for (let i = this.flyingDishes.length - 1; i >= 0; i--) {
      const fx = this.flyingDishes[i]!;
      fx.t += dt / Math.max(0.05, fx.duration);
      const u = Math.min(1, fx.t);
      fx.mesh.position.lerpVectors(fx.start, fx.end, u);
      fx.mesh.position.y += Math.sin(u * Math.PI) * fx.arcHeight;
      fx.mesh.rotation.y += dt * 5.2;
      if (u >= 1) {
        this.scene.remove(fx.mesh);
        disposeObject3D(fx.mesh);
        fx.onArrive?.();
        this.flyingDishes.splice(i, 1);
      }
    }
  }

  private updateNearbyPrompt(): void {
    const save = this.callbacks.getSave();
    if (this.activeCounterStation && !this.camState.firstPersonMode) {
      this.nearbyTarget = null;
      this.fpRig.updateBeacon(false, 0, 0, 0, 'amber', this.timeSec);
      return;
    }
    let best: typeof this.nearbyTarget = null;
    let bestScore = -999;

    const getGazeScore = (tx: number, tz: number, maxDist: number): number | null => {
      const dx = tx - this.chefPos.x;
      const dz = tz - this.chefPos.z;
      const d = Math.hypot(dx, dz);
      if (d > maxDist) return null;
      if (!this.camState.firstPersonMode) return 10 - d;
      const fx = -Math.sin(this.camState.fpYaw);
      const fz = -Math.cos(this.camState.fpYaw);
      const dot = d > 0.05 ? (dx / d) * fx + (dz / d) * fz : 1;
      if (dot < 0.05 && d > 2.0) return null;
      return dot * 3.0 - d * 0.5;
    };

    const isEn = save.language === 'en';
    for (const tb of this.tables) {
      const sc = getGazeScore(tb.pos.x, tb.pos.z, this.camState.firstPersonMode ? 3.3 : 2.25);
      if (sc === null) continue;
      if (tb.phase === 'needs_clean' && sc + 1.0 > bestScore) {
        bestScore = sc + 1.0;
        best = { kind: 'clean', tb, label: isEn ? 'Clear the table' : 'Dọn bàn, lấy tiền', ready: true };
      } else if (tb.phase === 'eating' && tb.talkState === 'wants' && tb.order && sc + 1.1 > bestScore) {
        bestScore = sc + 1.1;
        const who = getShortGuestName(tb.order.customerId, save.language);
        best = { kind: 'talk', tb, label: isEn ? `Sit with ${who}` : `Ngồi với ${who} một chút`, ready: true };
      } else if (tb.phase === 'seated' && tb.order && this.heldDishes.length > 0) {
        const hasMatch = tb.order.items.some(
          (it, idx) => !tb.fulfilledSlots[idx] && this.heldDishes.some((h) => h.station === it.station)
        );
        if (hasMatch && sc + 1.2 > bestScore) {
          bestScore = sc + 1.2;
          best = { kind: 'serve', tb, label: isEn ? 'Serve' : 'Đặt xuống bàn', ready: true };
        }
      }
    }

    for (const st of this.stations) {
      if (!st.unlocked) continue;
      const sc = getGazeScore(st.pos.x, st.pos.z, this.camState.firstPersonMode ? 3.2 : 1.9);
      if (sc === null) continue;
      if (sc > bestScore) {
        bestScore = sc;
        const stLocal = localizeStationName(st.id, STATION_NAMES[st.id], save.language);
        let lbl = isEn ? `Cook at the ${stLocal.toLowerCase()}` : `Đứng vào ${stLocal.toLowerCase()}`;
        const needsRefill = (st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15;
        if (this.camState.firstPersonMode) {
          if (needsRefill) {
            lbl = isEn
              ? st.id === 'noodle' ? 'Top up broth' : 'Add charcoal'
              : st.id === 'noodle' ? 'Châm nước lèo' : 'Thêm than';
          } else if (st.id === 'noodle') {
            lbl = isEn
              ? st.prepStep === 0 ? 'Noodles in' : st.prepStep === 1 ? 'Pour the broth' : 'Toppings on'
              : st.prepStep === 0 ? 'Trụng mì' : st.prepStep === 1 ? 'Chan nước' : 'Bày đồ ăn kèm';
          } else if (st.id === 'drink') {
            lbl = isEn
              ? st.prepStep === 0 ? 'Take a cup' : st.prepStep === 1 ? 'Pour' : 'Lid on'
              : st.prepStep === 0 ? 'Lấy ly' : st.prepStep === 1 ? 'Rót nước' : 'Đậy nắp';
          } else if (st.id === 'grill') {
            if (!st.cooking) {
              lbl = isEn ? 'Onto the grill' : 'Đặt lên vỉ';
            } else if (!st.flipped) {
              const sA = evaluateHeatQuality(st.sideAHeat, 68, 88, this.bonuses.goldenZoneBonus);
              lbl = isEn
                ? sA.status === 'burnt'
                  ? 'Take it off, it’s burnt'
                  : sA.status === 'golden'
                    ? 'Flip now'
                    : 'Flip'
                : sA.status === 'burnt'
                  ? 'Gắp ra, cháy rồi'
                  : sA.status === 'golden'
                    ? 'Lật liền'
                    : 'Lật';
            } else {
              lbl = isEn ? 'Take it off' : 'Gắp ra';
            }
          } else {
            lbl = isEn
              ? !st.cooking ? 'Basket in' : 'Lift it'
              : !st.cooking ? 'Thả giỏ vô chảo' : 'Vớt lên';
          }
        } else if (needsRefill) {
          lbl = isEn
            ? st.id === 'noodle' ? 'Top up broth' : 'Add charcoal'
            : st.id === 'noodle' ? 'Châm nước lèo' : 'Thêm than';
        }
        best = { kind: 'station', st, label: lbl, ready: true };
      }
    }

    if (this.heldDishes.some((d) => d.isBurnt)) {
      const sc = getGazeScore(TRASH_POS.x, TRASH_POS.z, 2.5);
      if (sc !== null && sc > bestScore) {
        bestScore = sc;
        best = { kind: 'trash', label: isEn ? 'Throw it away' : 'Bỏ món cháy', ready: true };
      }
    }

    if (save.ownedUpgrades.includes('calico_cat')) {
      const catPos = this.envFx.catLivePos;
      const sc = getGazeScore(catPos.x, catPos.z, 2.4);
      if (sc !== null && sc > bestScore) {
        bestScore = sc;
        best = { kind: 'cat', label: isEn ? 'Pet the cat' : 'Vuốt con mèo', ready: true };
      }
    }

    this.nearbyTarget = best;

    if (best) {
      if (best.kind === 'station') {
        const needsRefill =
          (best.st.id === 'noodle' || best.st.id === 'grill') && !save.zenMode && !best.st.cooking && best.st.fuel <= 15;
        this.fpRig.updateBeacon(true, best.st.pos.x, 0, best.st.pos.z + 0.15, needsRefill ? 'orange' : 'amber', this.timeSec, 1.32);
      } else if (best.kind === 'serve' || best.kind === 'clean' || best.kind === 'talk') {
        this.fpRig.updateBeacon(true, best.tb.pos.x, best.tb.pos.y, best.tb.pos.z, 'green', this.timeSec, 1.45);
      } else if (best.kind === 'trash') {
        this.fpRig.updateBeacon(true, TRASH_POS.x, 0, TRASH_POS.z, 'orange', this.timeSec, 0.92);
      } else {
        this.fpRig.updateBeacon(true, this.envFx.catLivePos.x, Math.max(0, this.envFx.catLivePos.y - 0.02), this.envFx.catLivePos.z, 'amber', this.timeSec, 0.85);
      }
    } else {
      this.fpRig.updateBeacon(false, 0, 0, 0, 'amber', this.timeSec);
    }

    const canPick =
      best?.kind === 'station' &&
      !best.st.cooking &&
      (save.zenMode || (best.st.id !== 'noodle' && best.st.id !== 'grill') || best.st.fuel > 15);

    // Đứng ở bếp mà bếp này không còn phiếu nào thì chỉ sang việc khác.
    if (
      best?.kind === 'station' &&
      canPick &&
      !this.camState.firstPersonMode &&
      !save.manualRecipeMode &&
      (!this.hasUncookedOrder(best.st.id) || this.heldDishes.length >= this.getMaxCarry()) &&
      this.findNextTask()
    ) {
      best = null;
      this.nearbyTarget = null;
    }
    const nextTask = best || this.camState.firstPersonMode ? null : this.findNextTask();

    const state: ActionPromptState = best
      ? { visible: true, label: best.label, kind: best.kind, ready: best.ready }
      : nextTask
      ? { visible: true, label: this.describeTask(nextTask, isEn), kind: 'idle', ready: true }
      : {
          visible: true,
          label: this.camState.firstPersonMode ? '' : isEn ? 'Walk to a stove or a table' : 'Lại gần bếp hoặc bàn',
          kind: 'idle',
          ready: false
        };
    state.canChoose = Boolean(canPick);
    const sig = `${state.canChoose}_${state.kind}_${state.label}_${state.ready ? 1 : 0}`;
    if (sig !== this.lastPromptSig) {
      this.lastPromptSig = sig;
      this.callbacks.onActionPromptChanged?.(state);
    }
  }

  private emitCounterPrepState(): void {
    const nearId = this.nearbyTarget?.kind === 'station' ? this.nearbyTarget.st.id : null;
    if (this.dismissedFpsCounterStation && nearId !== this.dismissedFpsCounterStation) {
      this.dismissedFpsCounterStation = null;
    }
    const payload =
      this.camState.firstPersonMode && !this.activeCounterStation && nearId && nearId === this.dismissedFpsCounterStation
        ? null
        : buildCounterPrepState3D(this.stationCtx);
    if (!payload) {
      if (this.lastCounterSig !== '') {
        this.lastCounterSig = '';
        this.callbacks.onCounterPrepChanged?.(null);
      }
      return;
    }
    const sig = `${payload.stationId}_${payload.dishLabel}_${payload.canChoose}_${payload.step}_${payload.status}_${payload.progressPct}_${payload.flipped ? 1 : 0}_${payload.barCustomerName ?? ''}`;
    if (sig !== this.lastCounterSig) {
      this.lastCounterSig = sig;
      this.callbacks.onCounterPrepChanged?.(payload);
    }
  }

  private updateEnvironmentAndFx(dt: number, save: SaveDataV1): void {
    const progress01 =
      this.callbacks.getOrdersCompletedInShift() / Math.max(1, this.callbacks.getOrdersPerShift());
    this.envFx.update({
      dt,
      timeSec: this.timeSec,
      progress01,
      save,
      isStorm: this.callbacks.isRainstormRush(),
      isFestivalGlow: getNightEventForNight(save.nightNumber).festivalGlow,
      isPaused: this.callbacks.isPaused(),
      panFromX,
      renderer: this.renderer,
      bloomPass: this.bloomPass ?? undefined
    });
    if (this.walkTargetRing.visible) {
      this.walkTargetRing.scale.setScalar(1 + Math.sin(this.timeSec * 7.5) * 0.1);
    }
  }

  private emitStationStatuses(save: SaveDataV1): void {
    const onChange = this.callbacks.onStationStatusChanged;
    if (!onChange) return;
    const pendingByStation: Record<StationId, number> = {
      noodle: 0,
      grill: 0,
      fryer: 0,
      drink: 0
    };
    for (const tb of this.tables) {
      if ((tb.phase === 'seated' || tb.phase === 'walking_in') && tb.order) {
        for (let i = 0; i < tb.order.items.length; i++) {
          if (!tb.fulfilledSlots[i]) {
            const stId = tb.order.items[i]!.station;
            pendingByStation[stId] += 1;
          }
        }
      }
    }
    const statuses: StationHudStatus[] = [];
    const sigParts: string[] = [];
    for (const st of this.stations) {
      const pendingCount = pendingByStation[st.id];
      let state: StationHudStatus['state'] = 'idle';
      let progressPct = 0;
      if (st.unlocked) {
        const needsRefill =
          (st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15;
        if (needsRefill) {
          state = 'refill';
        } else if (st.cooking) {
          if (st.id === 'grill' || st.id === 'fryer') {
            const idealMin = st.id === 'grill' ? 68 : 70;
            const idealMax = st.id === 'grill' ? 88 : 90;
            const q = evaluateHeatQuality(st.progress, idealMin, idealMax, this.bonuses.goldenZoneBonus);
            const anyBurnt =
              st.id === 'grill'
                ? evaluateHeatQuality(st.sideAHeat, idealMin, idealMax, this.bonuses.goldenZoneBonus).status === 'burnt' ||
                  evaluateHeatQuality(st.sideBHeat, idealMin, idealMax, this.bonuses.goldenZoneBonus).status === 'burnt'
                : q.status === 'burnt';
            state = anyBurnt ? 'burnt' : q.status === 'golden' ? 'golden' : 'cooking';
            progressPct = Math.min(100, Math.round(st.progress));
          } else {
            state = 'cooking';
            progressPct = Math.round((st.prepStep / 3) * 100);
          }
        }
      }
      statuses.push({ id: st.id, pendingCount, state, progressPct });
      sigParts.push(`${st.id}:${pendingCount}:${state}:${Math.round(progressPct / 10)}`);
    }
    const sig = sigParts.join('|');
    if (sig !== this.lastStationStatusSig) {
      this.lastStationStatusSig = sig;
      onChange(statuses);
    }
  }

  private syncWorldHtmlOverlays(save: SaveDataV1): void {
    this.overlayHud.sync({
      camera: this.camera,
      stations: this.stations,
      tables: this.tables,
      viewWidth: this.viewWidth,
      viewHeight: this.viewHeight,
      save,
      goldenZoneBonus: this.bonuses.goldenZoneBonus,
      counterBlend: this.counterBlend,
      activeCounterStation: this.activeCounterStation,
      formatShortOrderItem: (it) => this.formatShortOrderItem(it),
      describeExtras: (it) => dishExtras(it, save.language),
      onOrderTicketsChanged: this.callbacks.onOrderTicketsChanged
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.abortController.abort();
    for (const tid of this.popupTimers) {
      window.clearTimeout(tid);
    }
    this.popupTimers.clear();
    for (const st of this.stations) {
      st.labelEl?.remove();
      st.labelEl = null;
    }
    for (const tb of this.tables) {
      tb.bubbleEl?.remove();
      tb.bubbleEl = null;
    }
    this.overlayLayer.innerHTML = '';
    this.envFx.dispose();
    this.fpRig.dispose();
    disposeObject3D(this.scene);
    disposeDishCaches();
    disposeCharacterCaches();
    this.pbr.dispose();
    this.envRenderTarget.dispose();
    this.bloomPass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
    this.renderer.domElement.remove();
    this.renderer.dispose();
  }
}
