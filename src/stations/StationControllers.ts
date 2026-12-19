import type {
  BrothId,
  DrinkDishSpec,
  DrinkLiquidId,
  DrinkToppingId,
  FryerBaseId,
  FryerCoatId,
  FryerDishSpec,
  GrillBaseId,
  GrillDishSpec,
  GrillGlazeId,
  NoodleBaseId,
  NoodleDishSpec,
  NoodleToppingId,
  PreparedDish
} from '../types/game.ts';
import { clampDeltaTime, stepFryerHeat, stepGrillHeat } from '../state/GameCore.ts';

export interface NoodleDraftState {
  base: NoodleBaseId | null;
  broth: BrothId | null;
  toppings: NoodleToppingId[];
  springScale: number;
  springTimerSec: number;
  brothFill01: number;
  rippleAnim: number;
}

export interface GrillDraftState {
  base: GrillBaseId | null;
  activeSide: 'A' | 'B';
  isOnGrill: boolean;
  sideAHeat: number;
  sideBHeat: number;
  glaze: GrillGlazeId | null;
  sesame: boolean;
  flipAnim: number;
  glazeAnim: number;
  sideAGoldenHit: boolean;
  sideBGoldenHit: boolean;
}

export interface FryerDraftState {
  base: FryerBaseId | null;
  basketSubmerged: boolean;
  basketDepth01: number;
  fryHeat: number;
  coat: FryerCoatId | null;
  coatBurstAnim: number;
  fryerGoldenHit: boolean;
}

export interface DrinkDraftState {
  hasIce: boolean;
  iceDropAnim: number;
  liquid: DrinkLiquidId | null;
  liquidFill01: number;
  topping: DrinkToppingId | null;
  toppingDropAnim: number;
  sealed: boolean;
  leverPressAnim: number;
}

export interface WorkspaceStepEvents {
  autoLiftedFryer: boolean;
  grillEnteredGolden: boolean;
  fryerEnteredGolden: boolean;
}

export class StationWorkspace {
  public noodle: NoodleDraftState = {
    base: null,
    broth: null,
    toppings: [],
    springScale: 1,
    springTimerSec: 0,
    brothFill01: 0,
    rippleAnim: 0
  };

  public grill: GrillDraftState = {
    base: null,
    activeSide: 'A',
    isOnGrill: false,
    sideAHeat: 0,
    sideBHeat: 0,
    glaze: null,
    sesame: false,
    flipAnim: 0,
    glazeAnim: 0,
    sideAGoldenHit: false,
    sideBGoldenHit: false
  };

  public fryer: FryerDraftState = {
    base: null,
    basketSubmerged: false,
    basketDepth01: 0,
    fryHeat: 0,
    coat: null,
    coatBurstAnim: 0,
    fryerGoldenHit: false
  };

  public drink: DrinkDraftState = {
    hasIce: false,
    iceDropAnim: 0,
    liquid: null,
    liquidFill01: 0,
    topping: null,
    toppingDropAnim: 0,
    sealed: false,
    leverPressAnim: 0
  };

  public resetNoodle(): void {
    this.noodle = {
      base: null,
      broth: null,
      toppings: [],
      springScale: 1,
      springTimerSec: 0,
      brothFill01: 0,
      rippleAnim: 0
    };
  }

  public resetGrill(): void {
    this.grill = {
      base: null,
      activeSide: 'A',
      isOnGrill: false,
      sideAHeat: 0,
      sideBHeat: 0,
      glaze: null,
      sesame: false,
      flipAnim: 0,
      glazeAnim: 0,
      sideAGoldenHit: false,
      sideBGoldenHit: false
    };
  }

  public resetFryer(): void {
    this.fryer = {
      base: null,
      basketSubmerged: false,
      basketDepth01: 0,
      fryHeat: 0,
      coat: null,
      coatBurstAnim: 0,
      fryerGoldenHit: false
    };
  }

  public resetDrink(): void {
    this.drink = {
      hasIce: false,
      iceDropAnim: 0,
      liquid: null,
      liquidFill01: 0,
      topping: null,
      toppingDropAnim: 0,
      sealed: false,
      leverPressAnim: 0
    };
  }

  public triggerNoodleSpring(): void {
    this.noodle.springTimerSec = 0.18;
    this.noodle.springScale = 0.82;
  }

  public triggerBrothPour(): void {
    this.noodle.brothFill01 = 0.08;
    this.noodle.rippleAnim = 1.0;
  }

  public toggleNoodleTopping(topId: NoodleToppingId): void {
    const idx = this.noodle.toppings.indexOf(topId);
    if (idx >= 0) {
      this.noodle.toppings.splice(idx, 1);
    } else {
      this.noodle.toppings.push(topId);
    }
    this.triggerNoodleSpring();
  }

  public flipGrillItem(): void {
    if (!this.grill.base) return;
    this.grill.activeSide = this.grill.activeSide === 'A' ? 'B' : 'A';
    this.grill.flipAnim = 1.0;
  }

  public stepAnimationsAndHeatWithEvents(
    rawDtSec: number,
    autoLiftFryer: boolean,
    goldenZoneBonus = 0
  ): WorkspaceStepEvents {
    const dt = clampDeltaTime(rawDtSec);
    let autoLiftedFryer = false;
    let grillEnteredGolden = false;
    let fryerEnteredGolden = false;

    // Spring Scale 0.82 -> 1.06 -> 1.0 chuẩn 180ms cho Trạm 1
    if (this.noodle.springTimerSec > 0) {
      this.noodle.springTimerSec = Math.max(0, this.noodle.springTimerSec - dt);
      const u = 1 - this.noodle.springTimerSec / 0.18;
      if (u < 0.55) {
        const k = u / 0.55;
        this.noodle.springScale = 0.82 + (1.06 - 0.82) * k;
      } else {
        const k = (u - 0.55) / 0.45;
        this.noodle.springScale = 1.06 - 0.06 * k;
      }
      if (this.noodle.springTimerSec <= 0) {
        this.noodle.springScale = 1;
      }
    }

    if (this.noodle.broth && this.noodle.brothFill01 < 1) {
      this.noodle.brothFill01 = Math.min(1, this.noodle.brothFill01 + dt * 2.8);
    }
    if (this.noodle.rippleAnim > 0) {
      this.noodle.rippleAnim = Math.max(0, this.noodle.rippleAnim - dt * 1.35);
    }

    if (this.grill.flipAnim > 0) {
      this.grill.flipAnim = Math.max(0, this.grill.flipAnim - dt * 4.0);
    }
    if (this.grill.glazeAnim > 0) {
      this.grill.glazeAnim = Math.max(0, this.grill.glazeAnim - dt * 2.6);
    }

    const targetDepth = this.fryer.basketSubmerged ? 1 : 0;
    this.fryer.basketDepth01 += (targetDepth - this.fryer.basketDepth01) * Math.min(1, dt * 10);
    if (this.fryer.coatBurstAnim > 0) {
      this.fryer.coatBurstAnim = Math.max(0, this.fryer.coatBurstAnim - dt * 2.4);
    }

    if (this.drink.iceDropAnim > 0) {
      this.drink.iceDropAnim = Math.max(0, this.drink.iceDropAnim - dt * 3.8);
    }
    if (this.drink.liquid && this.drink.liquidFill01 < 1) {
      this.drink.liquidFill01 = Math.min(1, this.drink.liquidFill01 + dt * 2.9);
    }
    if (this.drink.toppingDropAnim > 0) {
      this.drink.toppingDropAnim = Math.max(0, this.drink.toppingDropAnim - dt * 3.2);
    }
    if (this.drink.leverPressAnim > 0) {
      this.drink.leverPressAnim = Math.max(0, this.drink.leverPressAnim - dt * 3.4);
    }

    const grillGoldMin = Math.max(40, 68 - goldenZoneBonus * 0.5);
    if (this.grill.base && this.grill.isOnGrill) {
      if (this.grill.activeSide === 'A') {
        this.grill.sideAHeat = stepGrillHeat(this.grill.sideAHeat, dt);
        if (!this.grill.sideAGoldenHit && this.grill.sideAHeat >= grillGoldMin) {
          this.grill.sideAGoldenHit = true;
          grillEnteredGolden = true;
        }
      } else {
        this.grill.sideBHeat = stepGrillHeat(this.grill.sideBHeat, dt);
        if (!this.grill.sideBGoldenHit && this.grill.sideBHeat >= grillGoldMin) {
          this.grill.sideBGoldenHit = true;
          grillEnteredGolden = true;
        }
      }
    }

    const fryerGoldMin = Math.max(40, 70 - goldenZoneBonus * 0.5);
    if (this.fryer.base && this.fryer.basketSubmerged) {
      const res = stepFryerHeat(this.fryer.fryHeat, dt, autoLiftFryer);
      this.fryer.fryHeat = res.nextHeat;
      if (!this.fryer.fryerGoldenHit && this.fryer.fryHeat >= fryerGoldMin) {
        this.fryer.fryerGoldenHit = true;
        fryerEnteredGolden = true;
      }
      if (res.shouldAutoLift) {
        this.fryer.basketSubmerged = false;
        autoLiftedFryer = true;
      }
    }

    return { autoLiftedFryer, grillEnteredGolden, fryerEnteredGolden };
  }

  public stepAnimationsAndHeat(rawDtSec: number, autoLiftFryer: boolean): boolean {
    return this.stepAnimationsAndHeatWithEvents(rawDtSec, autoLiftFryer, 0).autoLiftedFryer;
  }

  public exportNoodleDish(): NoodleDishSpec | null {
    if (!this.noodle.base || !this.noodle.broth) {
      return null;
    }
    const dish: NoodleDishSpec = {
      station: 'noodle',
      base: this.noodle.base,
      broth: this.noodle.broth,
      toppings: [...this.noodle.toppings]
    };
    this.resetNoodle();
    return dish;
  }

  public exportGrillDish(): GrillDishSpec | null {
    if (!this.grill.base || !this.grill.glaze) {
      return null;
    }
    const dish: GrillDishSpec = {
      station: 'grill',
      base: this.grill.base,
      glaze: this.grill.glaze,
      sesame: this.grill.sesame,
      sideAHeat: Math.round(this.grill.sideAHeat),
      sideBHeat: Math.round(this.grill.sideBHeat)
    };
    this.resetGrill();
    return dish;
  }

  public exportFryerDish(): FryerDishSpec | null {
    if (!this.fryer.base || !this.fryer.coat || this.fryer.basketSubmerged) {
      return null;
    }
    const dish: FryerDishSpec = {
      station: 'fryer',
      base: this.fryer.base,
      coat: this.fryer.coat,
      fryHeat: Math.round(this.fryer.fryHeat)
    };
    this.resetFryer();
    return dish;
  }

  public exportDrinkDish(): DrinkDishSpec | null {
    if (!this.drink.liquid || !this.drink.sealed) {
      return null;
    }
    const dish: DrinkDishSpec = {
      station: 'drink',
      hasIce: this.drink.hasIce,
      liquid: this.drink.liquid,
      topping: this.drink.topping,
      sealed: this.drink.sealed
    };
    this.resetDrink();
    return dish;
  }

  public describePreparedDish(d: PreparedDish): string {
    if (d.station === 'noodle') {
      const bMap = { ramen: 'Mì Ramen', pho: 'Phở', glass: 'Miến' };
      const brMap = { bone_clear: 'Hầm xương', spicy_red: 'Cay đỏ', miso_cream: 'Miso kem' };
      return `🍜 ${bMap[d.base]} ${brMap[d.broth]} (${d.toppings.length} topping)`;
    }
    if (d.station === 'grill') {
      const gMap = { pork_skewer: 'Xiên Thịt', beef_mushroom: 'Bò Cuộn Nấm', garlic_bread: 'Bánh Mì Nướng' };
      return `🍢 ${gMap[d.base]} (${d.sideAHeat}%/${d.sideBHeat}%${d.sesame ? ' +Mè' : ''})`;
    }
    if (d.station === 'fryer') {
      const fMap = { crispy_chicken: 'Gà Rán', golden_gyoza: 'Há Cảo Chiên', potato_wedges: 'Khoai Chiên' };
      return `🍤 ${fMap[d.base]} (${d.fryHeat}%)`;
    }
    const lMap = {
      peach_tea: 'Trà Đào',
      brown_sugar_milk: 'Trà Sữa ĐĐ',
      berry_mint_soda: 'Soda Việt Quất',
      kumquat_honey: 'Trà Tắc'
    };
    return `🧋 ${lMap[d.liquid]}${d.hasIce ? ' Đá' : ''}`;
  }
}
