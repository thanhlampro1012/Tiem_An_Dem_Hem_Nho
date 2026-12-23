export interface AssetEntry {
  key: string;
  relativePath: string;
  category: 'environment' | 'customers' | 'ingredients';
  width: number;
  height: number;
  tintHex: string;
}

/**
 * Danh mục 55 tệp .webp tách nền chuẩn khớp 1-1 với ASSET_PIPELINE_55_WEBP_PROMPTS.md
 */
export const ASSET_MANIFEST: readonly AssetEntry[] = [
  // A. Environment & Decor (12 files)
  { key: 'bg_rainy_alley', relativePath: 'assets/environment/bg_rainy_alley.webp', category: 'environment', width: 1280, height: 720, tintHex: '#182238' },
  { key: 'mid_wooden_stall', relativePath: 'assets/environment/mid_wooden_stall.webp', category: 'environment', width: 1280, height: 720, tintHex: '#4a2e1b' },
  { key: 'fg_wood_counter', relativePath: 'assets/environment/fg_wood_counter.webp', category: 'environment', width: 1280, height: 320, tintHex: '#6e4226' },
  { key: 'decor_lantern_silk', relativePath: 'assets/environment/decor_lantern_silk.webp', category: 'environment', width: 256, height: 256, tintHex: '#ef4444' },
  { key: 'decor_noren_curtain', relativePath: 'assets/environment/decor_noren_curtain.webp', category: 'environment', width: 512, height: 192, tintHex: '#1e3a8a' },
  { key: 'decor_calico_cat', relativePath: 'assets/environment/decor_calico_cat.webp', category: 'environment', width: 256, height: 256, tintHex: '#f59e0b' },
  { key: 'decor_lofi_radio', relativePath: 'assets/environment/decor_lofi_radio.webp', category: 'environment', width: 256, height: 256, tintHex: '#92400e' },
  { key: 'decor_bonsai_pine', relativePath: 'assets/environment/decor_bonsai_pine.webp', category: 'environment', width: 256, height: 256, tintHex: '#15803d' },
  { key: 'decor_spice_shelf', relativePath: 'assets/environment/decor_spice_shelf.webp', category: 'environment', width: 320, height: 256, tintHex: '#b45309' },
  { key: 'decor_brass_fan', relativePath: 'assets/environment/decor_brass_fan.webp', category: 'environment', width: 256, height: 256, tintHex: '#d97706' },
  { key: 'decor_lucky_cat', relativePath: 'assets/environment/decor_lucky_cat.webp', category: 'environment', width: 256, height: 256, tintHex: '#fef3c7' },
  { key: 'prop_combo_tray', relativePath: 'assets/environment/prop_combo_tray.webp', category: 'environment', width: 512, height: 220, tintHex: '#a16207' },

  // B. Customers (8 files)
  { key: 'cust_guard_minh', relativePath: 'assets/customers/cust_guard_minh.webp', category: 'customers', width: 384, height: 448, tintHex: '#1e293b' },
  { key: 'cust_student_linh', relativePath: 'assets/customers/cust_student_linh.webp', category: 'customers', width: 384, height: 448, tintHex: '#d6c7b2' },
  { key: 'cust_driver_tuan', relativePath: 'assets/customers/cust_driver_tuan.webp', category: 'customers', width: 384, height: 448, tintHex: '#059669' },
  { key: 'cust_musician_khoa', relativePath: 'assets/customers/cust_musician_khoa.webp', category: 'customers', width: 384, height: 448, tintHex: '#312e81' },
  { key: 'cust_grandma_sau', relativePath: 'assets/customers/cust_grandma_sau.webp', category: 'customers', width: 384, height: 448, tintHex: '#7c2d12' },
  { key: 'cust_office_ha', relativePath: 'assets/customers/cust_office_ha.webp', category: 'customers', width: 384, height: 448, tintHex: '#9a3412' },
  { key: 'cust_chef_kenji', relativePath: 'assets/customers/cust_chef_kenji.webp', category: 'customers', width: 384, height: 448, tintHex: '#374151' },
  { key: 'cust_streamer_miu', relativePath: 'assets/customers/cust_streamer_miu.webp', category: 'customers', width: 384, height: 448, tintHex: '#ec4899' },

  // C. Ingredients across 4 Stations (35 files)
  { key: 'noodle_bowl_ceramic', relativePath: 'assets/ingredients/noodle_bowl_ceramic.webp', category: 'ingredients', width: 320, height: 320, tintHex: '#292524' },
  { key: 'noodle_base_ramen', relativePath: 'assets/ingredients/noodle_base_ramen.webp', category: 'ingredients', width: 280, height: 280, tintHex: '#facc15' },
  { key: 'noodle_base_pho', relativePath: 'assets/ingredients/noodle_base_pho.webp', category: 'ingredients', width: 280, height: 280, tintHex: '#f8fafc' },
  { key: 'noodle_base_glass', relativePath: 'assets/ingredients/noodle_base_glass.webp', category: 'ingredients', width: 280, height: 280, tintHex: '#fde047' },
  { key: 'broth_bone_clear', relativePath: 'assets/ingredients/broth_bone_clear.webp', category: 'ingredients', width: 290, height: 290, tintHex: '#eab308' },
  { key: 'broth_spicy_red', relativePath: 'assets/ingredients/broth_spicy_red.webp', category: 'ingredients', width: 290, height: 290, tintHex: '#dc2626' },
  { key: 'broth_miso_cream', relativePath: 'assets/ingredients/broth_miso_cream.webp', category: 'ingredients', width: 290, height: 290, tintHex: '#d97706' },
  { key: 'top_chashu_pork', relativePath: 'assets/ingredients/top_chashu_pork.webp', category: 'ingredients', width: 180, height: 180, tintHex: '#b45309' },
  { key: 'top_soft_egg', relativePath: 'assets/ingredients/top_soft_egg.webp', category: 'ingredients', width: 160, height: 160, tintHex: '#f97316' },
  { key: 'top_red_shrimp', relativePath: 'assets/ingredients/top_red_shrimp.webp', category: 'ingredients', width: 160, height: 160, tintHex: '#fb7185' },
  { key: 'top_scallion_herbs', relativePath: 'assets/ingredients/top_scallion_herbs.webp', category: 'ingredients', width: 180, height: 180, tintHex: '#22c55e' },

  { key: 'grill_grate_charcoal', relativePath: 'assets/ingredients/grill_grate_charcoal.webp', category: 'ingredients', width: 360, height: 260, tintHex: '#7f1d1d' },
  { key: 'grill_pork_skewer', relativePath: 'assets/ingredients/grill_pork_skewer.webp', category: 'ingredients', width: 240, height: 140, tintHex: '#c2410c' },
  { key: 'grill_beef_mushroom', relativePath: 'assets/ingredients/grill_beef_mushroom.webp', category: 'ingredients', width: 240, height: 140, tintHex: '#7c2d12' },
  { key: 'grill_garlic_bread', relativePath: 'assets/ingredients/grill_garlic_bread.webp', category: 'ingredients', width: 240, height: 150, tintHex: '#eab308' },
  { key: 'glaze_honey_smoke', relativePath: 'assets/ingredients/glaze_honey_smoke.webp', category: 'ingredients', width: 240, height: 140, tintHex: '#d97706' },
  { key: 'glaze_spicy_gochu', relativePath: 'assets/ingredients/glaze_spicy_gochu.webp', category: 'ingredients', width: 240, height: 140, tintHex: '#dc2626' },
  { key: 'glaze_garlic_herb', relativePath: 'assets/ingredients/glaze_garlic_herb.webp', category: 'ingredients', width: 240, height: 140, tintHex: '#84cc16' },
  { key: 'top_toasted_sesame', relativePath: 'assets/ingredients/top_toasted_sesame.webp', category: 'ingredients', width: 200, height: 120, tintHex: '#fef08a' },

  { key: 'fryer_oil_vat', relativePath: 'assets/ingredients/fryer_oil_vat.webp', category: 'ingredients', width: 340, height: 260, tintHex: '#ca8a04' },
  { key: 'fry_crispy_chicken', relativePath: 'assets/ingredients/fry_crispy_chicken.webp', category: 'ingredients', width: 240, height: 200, tintHex: '#d97706' },
  { key: 'fry_golden_gyoza', relativePath: 'assets/ingredients/fry_golden_gyoza.webp', category: 'ingredients', width: 240, height: 200, tintHex: '#eab308' },
  { key: 'fry_potato_wedges', relativePath: 'assets/ingredients/fry_potato_wedges.webp', category: 'ingredients', width: 240, height: 200, tintHex: '#facc15' },
  { key: 'coat_sweet_chili', relativePath: 'assets/ingredients/coat_sweet_chili.webp', category: 'ingredients', width: 220, height: 180, tintHex: '#ef4444' },
  { key: 'coat_cheese_powder', relativePath: 'assets/ingredients/coat_cheese_powder.webp', category: 'ingredients', width: 220, height: 180, tintHex: '#f59e0b' },
  { key: 'coat_garlic_chili_salt', relativePath: 'assets/ingredients/coat_garlic_chili_salt.webp', category: 'ingredients', width: 220, height: 180, tintHex: '#fb923c' },

  { key: 'drink_clear_cup', relativePath: 'assets/ingredients/drink_clear_cup.webp', category: 'ingredients', width: 220, height: 320, tintHex: '#e0f2fe' },
  { key: 'drink_ice_cubes', relativePath: 'assets/ingredients/drink_ice_cubes.webp', category: 'ingredients', width: 180, height: 220, tintHex: '#bae6fd' },
  { key: 'liquid_peach_tea', relativePath: 'assets/ingredients/liquid_peach_tea.webp', category: 'ingredients', width: 200, height: 280, tintHex: '#f97316' },
  { key: 'liquid_brown_sugar_milk', relativePath: 'assets/ingredients/liquid_brown_sugar_milk.webp', category: 'ingredients', width: 200, height: 280, tintHex: '#a16207' },
  { key: 'liquid_berry_mint_soda', relativePath: 'assets/ingredients/liquid_berry_mint_soda.webp', category: 'ingredients', width: 200, height: 280, tintHex: '#6366f1' },
  { key: 'liquid_kumquat_honey', relativePath: 'assets/ingredients/liquid_kumquat_honey.webp', category: 'ingredients', width: 200, height: 280, tintHex: '#eab308' },
  { key: 'dtop_peach_slices', relativePath: 'assets/ingredients/dtop_peach_slices.webp', category: 'ingredients', width: 160, height: 140, tintHex: '#fb923c' },
  { key: 'dtop_boba_pearls', relativePath: 'assets/ingredients/dtop_boba_pearls.webp', category: 'ingredients', width: 170, height: 120, tintHex: '#451a03' },
  { key: 'drink_sealed_lid', relativePath: 'assets/ingredients/drink_sealed_lid.webp', category: 'ingredients', width: 220, height: 110, tintHex: '#f8fafc' }
];

export const INGREDIENT_ASSET_KEYS: Record<string, string> = {
  // Noodle
  bowl: 'noodle_bowl_ceramic',
  ramen: 'noodle_base_ramen',
  pho: 'noodle_base_pho',
  glass: 'noodle_base_glass',
  bone_clear: 'broth_bone_clear',
  spicy_red: 'broth_spicy_red',
  miso_cream: 'broth_miso_cream',
  chashu_pork: 'top_chashu_pork',
  soft_egg: 'top_soft_egg',
  red_shrimp: 'top_red_shrimp',
  scallion_herbs: 'top_scallion_herbs',
  // Grill
  grate: 'grill_grate_charcoal',
  pork_skewer: 'grill_pork_skewer',
  beef_mushroom: 'grill_beef_mushroom',
  garlic_bread: 'grill_garlic_bread',
  honey_smoke: 'glaze_honey_smoke',
  spicy_gochu: 'glaze_spicy_gochu',
  garlic_herb: 'glaze_garlic_herb',
  sesame: 'top_toasted_sesame',
  // Fryer
  vat: 'fryer_oil_vat',
  crispy_chicken: 'fry_crispy_chicken',
  golden_gyoza: 'fry_golden_gyoza',
  potato_wedges: 'fry_potato_wedges',
  sweet_chili: 'coat_sweet_chili',
  cheese_powder: 'coat_cheese_powder',
  garlic_chili_salt: 'coat_garlic_chili_salt',
  // Drink
  cup: 'drink_clear_cup',
  ice: 'drink_ice_cubes',
  peach_tea: 'liquid_peach_tea',
  brown_sugar_milk: 'liquid_brown_sugar_milk',
  berry_mint_soda: 'liquid_berry_mint_soda',
  kumquat_honey: 'liquid_kumquat_honey',
  peach_slices: 'dtop_peach_slices',
  boba_pearls: 'dtop_boba_pearls',
  coconut_jelly: 'drink_ice_cubes',
  lid: 'drink_sealed_lid'
};

export function getAssetEntry(key: string): AssetEntry | undefined {
  return ASSET_MANIFEST.find((entry) => entry.key === key);
}

/**
 * Tạo thẻ <img> thumbnail .webp cho UI Cửa Hàng & Sổ Ký Ức, có fallback sang ./public/ và tự ẩn nếu offline file://.
 */
export function createAssetThumbImg(
  assetKey: string,
  alt: string,
  className: string,
  onFallback?: () => void
): HTMLImageElement | null {
  if (typeof document === 'undefined') return null;
  const entry = getAssetEntry(assetKey);
  if (!entry) return null;

  const img = document.createElement('img');
  img.className = className;
  img.alt = alt;
  img.loading = 'lazy';
  img.decoding = 'async';

  const isPortal =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { PokiSDK?: unknown; CrazyGames?: unknown }).PokiSDK ||
      (window as unknown as { CrazyGames?: unknown }).CrazyGames);
  const canTryPublicFallback =
    !isPortal &&
    typeof window !== 'undefined' &&
    (window.location?.protocol === 'file:' ||
      window.location?.hostname === 'localhost' ||
      window.location?.hostname === '127.0.0.1');

  let retriedPublicPrefix = false;
  img.addEventListener('error', () => {
    if (canTryPublicFallback && !retriedPublicPrefix) {
      retriedPublicPrefix = true;
      img.src = `./public/${entry.relativePath}`;
      return;
    }
    img.style.display = 'none';
    onFallback?.();
  });
  img.src = `./${entry.relativePath}`;
  return img;
}

export interface AssetLoadStatus {
  total: number;
  settled: number;
  loaded: number;
  progress01: number;
  done: boolean;
}

/**
 * Bộ nạp bất đồng bộ 55 tệp .webp kèm cơ chế Fallback tuyệt đối về vẽ Canvas thủ tục
 * khi chạy file:// độc lập hoặc tệp ảnh đang được cập nhật.
 */
export class AssetLoader {
  private images: Map<string, HTMLImageElement> = new Map();
  private settled = 0;
  private loaded = 0;
  private started = false;

  public getImage(key: string): HTMLImageElement | null {
    return this.images.get(key) ?? null;
  }

  public getStatus(): AssetLoadStatus {
    const total = ASSET_MANIFEST.length;
    const progress01 = total > 0 ? Math.min(1, this.settled / total) : 1;
    return {
      total,
      settled: this.settled,
      loaded: this.loaded,
      progress01,
      done: this.settled >= total
    };
  }

  public preloadAll(
    enabled: boolean,
    onProgress?: (status: AssetLoadStatus) => void
  ): void {
    if (this.started) {
      onProgress?.(this.getStatus());
      return;
    }
    this.started = true;
    const total = ASSET_MANIFEST.length;

    if (!enabled || typeof window === 'undefined' || window.location.protocol === 'file:') {
      this.settled = total;
      onProgress?.(this.getStatus());
      return;
    }

    const notify = (): void => {
      onProgress?.(this.getStatus());
    };
    notify();

    const isPortalIframe = Boolean(
      (window as unknown as { PokiSDK?: unknown; CrazyGames?: unknown }).PokiSDK ||
        (window as unknown as { PokiSDK?: unknown; CrazyGames?: unknown }).CrazyGames
    );

    for (const entry of ASSET_MANIFEST) {
      const img = new Image();
      let retriedPublicPrefix = false;
      let settledThis = false;
      const finalize = (ok: boolean): void => {
        if (settledThis) return;
        settledThis = true;
        if (ok && img.naturalWidth > 0) {
          this.images.set(entry.key, img);
          this.loaded += 1;
        }
        this.settled += 1;
        notify();
      };
      img.onload = () => finalize(true);
      img.onerror = () => {
        if (!retriedPublicPrefix && !isPortalIframe) {
          retriedPublicPrefix = true;
          img.src = `./public/${entry.relativePath}`;
          return;
        }
        finalize(false);
      };
      img.src = `./${entry.relativePath}`;
    }
  }
}
