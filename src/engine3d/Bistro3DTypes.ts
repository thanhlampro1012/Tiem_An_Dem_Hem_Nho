import type * as THREE from 'three';
import type { CustomerOrder, PreparedDish, RequestedDish, SaveDataV1, StationId } from '../types/game.ts';
import type { Customer3DRig } from './Characters3D.ts';
import type { Station3DRig, Table3DRig } from './KitchenAndProps3D.ts';

export interface HeldDishItem {
  station: StationId;
  dishLabel: string;
  prepared: PreparedDish;
  isGolden: boolean;
  isBurnt: boolean;
  variantColor: number;
}

export interface ActionPromptState {
  canChoose?: boolean;
  visible: boolean;
  label: string;
  kind: 'idle' | 'station' | 'serve' | 'clean' | 'talk' | 'trash' | 'cat';
  ready: boolean;
}

export interface CounterPrepState {
  canChoose: boolean;
  stationId: StationId;
  stationName: string;
  dishLabel: string;
  step: number;
  totalSteps: number;
  progressPct: number;
  status: 'prep' | 'raw' | 'golden' | 'burnt';
  flipped: boolean;
  autoHeld: boolean;
  primaryLabel: string;
  hint: string;
  barCustomerName: string | null;
}

export interface TableOutcomeEvent {
  order: CustomerOrder;
  worldX: number;
  isPass: boolean;
  accuracyScore: number;
  goldenZoneHits: number;
  patienceRatio01: number;
  earnedCoins: number;
  tipCoins: number;
  comboBonusCoins: number;
  vipBonusCoins: number;
  earnedXp: number;
}

export interface TalkStartEvent {
  customerId: string;
  talkIndex: number;
  worldX: number;
}

export interface OrderTicketItemSummary {
  station: StationId;
  shortName: string;
  done: boolean;
  note: string;
}

export interface OrderTicketSummary {
  tableIndex: number;
  orderId: string;
  tableLabel: string;
  customerName: string;
  isVip: boolean;
  patiencePct: number;
  zenMode: boolean;
  urgent: boolean;
  items: OrderTicketItemSummary[];
}

export interface StationHudStatus {
  id: StationId;
  pendingCount: number;
  state: 'idle' | 'cooking' | 'golden' | 'burnt' | 'refill';
  progressPct: number;
}

export interface StationRuntimeState {
  id: StationId;
  rig: Station3DRig;
  pos: THREE.Vector3;
  unlocked: boolean;
  progress: number;
  cooking: boolean;
  recipe: RequestedDish;
  cookingDishLabel: string;
  cookingColor: number;
  goldenNotified: boolean;
  burntVisualApplied: boolean;
  autoHeld: boolean;
  prepStep: 0 | 1 | 2 | 3;
  flipped: boolean;
  flipAnimT: number;
  scoopKind: 'none' | 'strainer' | 'ladle' | 'tongs' | 'brush' | 'shake_fryer' | 'ice' | 'pour_drink' | 'seal';
  scoopT: number;
  pendingFinish: boolean;
  sideAHeat: number;
  sideBHeat: number;
  fuel: number;
  refillAnimT: number;
  pourBonusClaimed?: boolean;
  searedStage?: 0 | 1 | 2 | 3;
  labelEl: HTMLElement | null;
  lastHtmlSig: string;
}

export type TablePhase = 'empty' | 'walking_in' | 'seated' | 'eating' | 'needs_clean';

export interface TableRuntimeState {
  index: number;
  rig: Table3DRig;
  pos: THREE.Vector3;
  phase: TablePhase;
  order: CustomerOrder | null;
  fulfilledSlots: boolean[];
  delivered: PreparedDish[];
  customerRig: Customer3DRig | null;
  companion?: Customer3DRig;
  reminded?: boolean;
  customerPos: THREE.Vector3;
  waypoints: THREE.Vector3[];
  eatTimer: number;
  talkState: 'none' | 'wants' | 'talking' | 'done';
  talkIndex: number;
  pendingOutcome: TableOutcomeEvent | null;
  cleanProgress: number;
  waveTimer: number;
  umbrellaShakeT?: number;
  mood: 'neutral' | 'happy' | 'impatient' | 'upset';
  bubbleEl: HTMLElement | null;
  lastHtmlSig: string;
}

export interface LeavingGuest {
  rig: Customer3DRig;
  companion?: Customer3DRig;
  pos: THREE.Vector3;
  waypoints: THREE.Vector3[];
  life: number;
}

export interface FlyingDishFx {
  mesh: THREE.Group;
  start: THREE.Vector3;
  end: THREE.Vector3;
  t: number;
  duration: number;
  arcHeight: number;
  onArrive?: () => void;
}

export interface PooledSpriteParticle {
  sprite: THREE.Sprite;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  maxOpacity: number;
  life: number;
  maxLife: number;
}

export interface PuddleRipple {
  x: number;
  z: number;
  life: number;
  maxLife: number;
  maxScale: number;
}

export interface Bistro3DCallbacks {
  getSave: () => SaveDataV1;
  isPaused: () => boolean;
  isRainstormRush: () => boolean;
  isEndlessMode?: () => boolean;
  isAlleyFeastActive?: () => boolean;
  onRequestOpenRecipePicker?: () => void;
  getOrdersCompletedInShift: () => number;
  getOrdersPerShift: () => number;
  getShiftStreak?: () => number;
  getDailySpecialStation?: () => StationId;
  onOrderOutcome: (evt: TableOutcomeEvent) => void;
  onDishServedToTable?: () => void;
  /** Chuyện tiếp theo khách muốn kể tối nay; -1 là không có. */
  getPendingTalk?: (customerId: string) => number;
  onTalkStart?: (evt: TalkStartEvent) => void;
  onWalkOut: (customerId: string) => void;
  onToast: (msg: string) => void;
  onHeldChanged: (held: readonly HeldDishItem[], maxCarry: number) => void;
  onFirstInteract: () => void;
  onCustomerWhisper?: (speaker: string, role: string, line: string) => void;
  onActionPromptChanged?: (prompt: ActionPromptState) => void;
  onCounterPrepChanged?: (prep: CounterPrepState | null) => void;
  onPointerLockChanged?: (locked: boolean) => void;
  onOrderTicketsChanged?: (tickets: readonly OrderTicketSummary[]) => void;
  onStationStatusChanged?: (statuses: readonly StationHudStatus[]) => void;
  onKitchenBonus?: (coins: number, xp: number, reason: string) => void;
}

export const MAX_PARTICLES = 220;
export const MAX_STEAM_SPRITES = 48;
export const MAX_SPARK_SPRITES = 34;
export const MAX_PUDDLE_RIPPLES = 22;
export const MAX_RAIN_DROPS = MAX_PARTICLES - MAX_STEAM_SPRITES - MAX_SPARK_SPRITES - MAX_PUDDLE_RIPPLES;

export const TABLE_COLLIDE_HALF_W = 1.15;
export const TABLE_COLLIDE_HALF_D = 0.84;

export const STATION_NAMES: Record<StationId, string> = {
  noodle: 'Bếp mì',
  grill: 'Vỉ nướng',
  fryer: 'Chảo chiên',
  drink: 'Quầy nước'
};

export const STATION_SVGS: Record<StationId, string> = {
  noodle:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16a8 8 0 0 1-16 0Z"/><path d="M8 12V6"/><path d="M12 12V5"/><path d="M16 12V7"/><path d="M7 20h10"/></svg>',
  grill:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c2 3 5 5.2 5 9a5 5 0 1 1-10 0c0-2.5 1.5-4.8 3-6.5 0 2 1 3 2 3.5Z"/><path d="M5 20h14"/></svg>',
  fryer:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h16l-2 9H6l-2-9Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/></svg>',
  drink:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8h10l-1.3 12H8.3L7 8Z"/><path d="M6 8h12"/><path d="M13 8l2-5h3"/></svg>'
};
