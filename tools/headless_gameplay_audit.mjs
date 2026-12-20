/**
 * Bộ kiểm thử giả lập chuyên sâu (Node.js Headless Audit):
 * - Kiểm tra tổ hợp thực đơn 4 Trạm (194 món đơn phân lớp, hàng trăm nghìn khay Combo)
 * - Giả lập 1.500 đơn hàng khách gọi xuyên suốt Cấp 1 -> Cấp 15 + Sandbox
 * - Kiểm tra chống gian lận khớp trùng món trong Khay Combo (Multiset Matching)
 * - Kiểm tra kẹp trần nhiệt học dt (lag tab 5s, NaN, Infinity, âm) & Giỏ chiên tự nảy 82%
 * - Kiểm tra đường cong kinh tế thực tế từ Lv.1 -> Lv.12
 * - Tra tấn SaveManager với dữ liệu hỏng, NaN, Infinity, sửa checksum, phục hồi từ Backup
 */
import assert from 'node:assert/strict';
import { ASSET_MANIFEST, AssetLoader, INGREDIENT_ASSET_KEYS } from './.compiled_esm/data/AssetManifest.mjs';
import { getAllI18nKeys, t } from './.compiled_esm/data/I18n.mjs';
import {
  NIGHT_EVENTS_CONFIG,
  computeDailySpecialBonus,
  getNightEventForNight,
  pickDailySpecialStation
} from './.compiled_esm/data/NightEventsConfig.mjs';
import { getAmbientGuestReaction, getVisit10Bonus, regularGreeting } from './.compiled_esm/data/Regulars.mjs';
import { countTotalUniqueDishVariants } from './.compiled_esm/data/RecipesConfig.mjs';
import {
  ACHIEVEMENTS_CONFIG,
  advanceNightQuests,
  clampDeltaTime,
  computeLevelFromXp,
  computeUpgradeBonuses,
  evaluateHeatQuality,
  evaluateNewAchievements,
  evaluateTrayAgainstOrder,
  generateCustomerOrder,
  generateNightQuests,
  getUnlockedStations,
  stepFryerHeat,
  stepGrillHeat
} from './.compiled_esm/state/GameCore.mjs';
import {
  SAVE_BACKUP_KEY,
  SAVE_STORAGE_KEY,
  SaveManager,
  computeLegacySaveChecksum,
  createDefaultSave,
  exportSaveCode,
  importSaveCode,
  sanitizeSaveData
} from './.compiled_esm/state/SaveManager.mjs';

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

function createSeededRng(seed = 20261219) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function craftPerfectDishFromRequest(req) {
  if (req.station === 'noodle') {
    return {
      station: 'noodle',
      base: req.base,
      broth: req.broth,
      toppings: [...req.toppings]
    };
  }
  if (req.station === 'grill') {
    return {
      station: 'grill',
      base: req.base,
      glaze: req.glaze,
      sesame: req.sesame,
      sideAHeat: 78,
      sideBHeat: 78
    };
  }
  if (req.station === 'fryer') {
    return {
      station: 'fryer',
      base: req.base,
      coat: req.coat,
      fryHeat: 80
    };
  }
  return {
    station: 'drink',
    hasIce: req.hasIce,
    liquid: req.liquid,
    topping: req.topping,
    sealed: true
  };
}

function runHeadlessAudit() {
  const rng = createSeededRng(987654321);

  // 1. Kiểm tra toán học tổ hợp món ăn phân lớp
  const variants = countTotalUniqueDishVariants();
  assert.equal(variants.noodleVariants, 135, 'Trạm 1 phải có đúng 135 biến thể tô mì/phở');
  assert.equal(variants.grillVariants, 18, 'Trạm 2 phải có đúng 18 biến thể nướng');
  assert.equal(variants.fryerVariants, 9, 'Trạm 3 phải có đúng 9 biến thể chiên');
  assert.equal(variants.drinkVariants, 32, 'Trạm 4 phải có đúng 32 biến thể đồ uống');
  assert.equal(variants.totalSingleDishes, 194, 'Tổng món đơn phân lớp phải đạt 194 món');

  // 2. Kiểm tra kẹp trần thời gian dt chống nhảy nhiệt khi lag tab hoặc số không hữu hạn
  assert.equal(clampDeltaTime(5.5), 0.1);
  assert.equal(clampDeltaTime(999), 0.1);
  assert.equal(clampDeltaTime(-3.0), 0);
  assert.equal(clampDeltaTime(Number.NaN), 0);
  assert.equal(clampDeltaTime(Number.POSITIVE_INFINITY), 0);

  const grillAfterLag = stepGrillHeat(10, 8.0, 24);
  assert.ok(grillAfterLag <= 12.5, 'Lag 8s không được làm xiên thịt nhảy quá 0.1s nhiệt');

  const autoFry = stepFryerHeat(80.5, 0.1, true, 26);
  assert.equal(autoFry.shouldAutoLift, true);
  assert.equal(autoFry.nextHeat, 82);

  // 3. Kiểm tra chống khớp trùng phần tử trên Khay Combo (Multiset Duplicate Guard)
  const twinSkewerOrder = {
    orderId: 'test_twin_skewers',
    customerId: 'driver_tuan',
    isCombo: true,
    maxPatienceSec: 60,
    remainingPatienceSec: 50,
    greetingLine: 'Cho 2 xiên thịt nướng y hệt nhau!',
    items: [
      {
        station: 'grill',
        base: 'pork_skewer',
        glaze: 'honey_smoke',
        sesame: true,
        label: 'Xiên Thịt 1',
        basePrice: 33
      },
      {
        station: 'grill',
        base: 'pork_skewer',
        glaze: 'honey_smoke',
        sesame: true,
        label: 'Xiên Thịt 2',
        basePrice: 33
      }
    ]
  };
  const singleSkewerTray = [craftPerfectDishFromRequest(twinSkewerOrder.items[0])];
  const halfEval = evaluateTrayAgainstOrder(singleSkewerTray, twinSkewerOrder, []);
  assert.equal(halfEval.isPass, false, '1 xiên trên khay tuyệt đối không được pass đơn 2 xiên');
  assert.equal(halfEval.matchedCount, 1);
  assert.equal(halfEval.matchedRequestedIndices.length, 1, 'Chỉ được đánh dấu đúng 1 slot khớp khi khay có 1 xiên');

  const fullSkewerTray = [
    craftPerfectDishFromRequest(twinSkewerOrder.items[0]),
    craftPerfectDishFromRequest(twinSkewerOrder.items[1])
  ];
  const fullEval = evaluateTrayAgainstOrder(fullSkewerTray, twinSkewerOrder, []);
  assert.equal(fullEval.isPass, true);
  assert.equal(fullEval.accuracyScore, 100);
  assert.equal(fullEval.matchedRequestedIndices.length, 2);
  assert.equal(fullEval.goldenZoneHits, 2, '2 xiên chín đúng Golden Zone phải tính đúng 2 goldenZoneHits');
  assert.ok(fullEval.comboBonusCoins > 0, 'Đơn Combo >=2 món đạt chuẩn phải nhận thưởng +25% Combo');

  // 4. Giả lập 1.500 đơn hàng xuyên suốt Cấp 1 -> Cấp 15 & kiểm tra khóa trạm, 4 topping mì, chống lặp khách & tính bất biến thứ tự khay
  let comboCount = 0;
  let seen4Toppings = false;
  let prevCustId = '';
  for (let i = 0; i < 1500; i++) {
    const level = (i % 15) + 1;
    const sandbox = i >= 1350;
    const allowed = new Set(getUnlockedStations(level, sandbox));
    const order = generateCustomerOrder(level, sandbox, ['lantern_silk'], rng, prevCustId || undefined);
    if (prevCustId) {
      assert.notEqual(order.customerId, prevCustId, 'Không được lặp lại cùng 1 vị khách 2 lượt liền kề');
    }
    prevCustId = order.customerId;

    assert.ok(order.items.length >= 1 && order.items.length <= 4);
    if (order.items.length >= 2) comboCount++;

    for (const req of order.items) {
      assert.ok(
        allowed.has(req.station),
        `Ở Cấp ${level} (sandbox=${sandbox}) không được sinh món thuộc trạm khóa: ${req.station}`
      );
      if (req.station === 'noodle' && req.toppings.length === 4) {
        seen4Toppings = true;
      }
    }

    const forwardTray = order.items.map(craftPerfectDishFromRequest);
    const reverseTray = [...forwardTray].reverse();
    const resA = evaluateTrayAgainstOrder(forwardTray, order, ['lantern_silk']);
    const resB = evaluateTrayAgainstOrder(reverseTray, order, ['lantern_silk']);
    assert.equal(resA.isPass, true);
    assert.equal(resA.accuracyScore, 100);
    assert.equal(resA.accuracyScore, resB.accuracyScore, 'Thứ tự đặt món trên khay không được làm lệch điểm');
    assert.equal(resA.earnedCoins, resB.earnedCoins);
  }
  assert.ok(comboCount >= 400, 'Phải sinh đủ tỷ lệ đơn Khay Combo đa trạm ở các cấp cao');
  assert.equal(seen4Toppings, true, 'Trạm 1 phải sinh được đầy đủ biến thể tới 4 topping');

  // 5. Kiểm thử nâng cấp mở rộng vùng vàng Golden Zone trong GameCore
  const upgBonus = computeUpgradeBonuses(['charcoal_regulator', 'smart_fryer_timer']);
  assert.equal(upgBonus.goldenZoneBonus, 10, 'Tổng nâng cấp vùng vàng phải cộng đúng +10%');
  const widenedQ = evaluateHeatQuality(64, 68, 88, upgBonus.goldenZoneBonus);
  assert.equal(widenedQ.status, 'golden', 'Có nâng cấp +10% Golden Zone thì 64% phải đạt chuẩn Vàng Giòn');

  // 6. Kiểm tra đường cong cày cấp thực tế từ Lv.1 -> Lv.12 (mở đủ 4 trạm)
  let simXp = 0;
  let simCoins = 60;
  let simOrders = 0;
  let ordersToLv4 = 0;
  let ordersToLv8 = 0;
  let ordersToLv12 = 0;
  while (computeLevelFromXp(simXp) < 12 && simOrders < 500) {
    const curLv = computeLevelFromXp(simXp);
    const ord = generateCustomerOrder(curLv, false, [], rng);
    const tray = ord.items.map(craftPerfectDishFromRequest);
    const ev = evaluateTrayAgainstOrder(tray, ord, []);
    simXp += ev.earnedXp;
    simCoins += ev.earnedCoins + ev.tipCoins + ev.comboBonusCoins;
    simOrders += 1;
    const nextLv = computeLevelFromXp(simXp);
    if (ordersToLv4 === 0 && nextLv >= 4) ordersToLv4 = simOrders;
    if (ordersToLv8 === 0 && nextLv >= 8) ordersToLv8 = simOrders;
    if (ordersToLv12 === 0 && nextLv >= 12) ordersToLv12 = simOrders;
  }
  assert.ok(ordersToLv4 >= 4 && ordersToLv4 <= 15, `Mở Trạm 2 (Lv.4) mất ${ordersToLv4} đơn (chuẩn 1-2 ca đêm)`);
  assert.ok(ordersToLv8 >= 15 && ordersToLv8 <= 45, `Mở Trạm 3 (Lv.8) mất ${ordersToLv8} đơn`);
  assert.ok(ordersToLv12 >= 35 && ordersToLv12 <= 95, `Mở Trạm 4 (Lv.12) mất ${ordersToLv12} đơn`);
  assert.ok(simCoins > 1800, 'Tổng Xu kiếm được tới Lv.12 đủ sức mua sắm Decor nâng cấp quán');

  // 7. Tra tấn SaveManager (NaN, JSON vỡ, sửa trộm tiền không khớp checksum, phục hồi từ Backup)
  const mem = new MemoryStorage();
  const sm = new SaveManager(mem);
  const s0 = sm.load();
  assert.equal(s0.coins, 60);

  s0.coins = 500;
  s0.xp = 200;
  s0.ownedUpgrades = ['lantern_silk'];
  sm.save(s0);

  mem.setItem(SAVE_STORAGE_KEY, '{"version":1,"coins":999999,"checksum":123}');
  const recovered = sm.load();
  assert.equal(recovered.coins, 500, 'Phải khôi phục đúng 500 Xu từ bản Backup khi bản chính sai checksum');

  mem.setItem(SAVE_STORAGE_KEY, '{corrupted_json');
  mem.setItem(SAVE_BACKUP_KEY, 'null');
  const fallback = sm.load();
  assert.equal(fallback.coins, createDefaultSave().coins);

  // Kiểm tra tương thích ngược bản lưu Legacy v1.3 (không có bestShiftCoins trong checksum cũ)
  const legacyBase = {
    ...createDefaultSave(),
    coins: 777,
    xp: 400,
    level: 4,
    nightNumber: 3,
    totalServed: 15,
    perfectServed: 12,
    ownedUpgrades: ['lantern_silk', 'broth_kettle']
  };
  const legacyPayload = { ...legacyBase, checksum: computeLegacySaveChecksum(legacyBase) };
  mem.setItem(SAVE_STORAGE_KEY, JSON.stringify(legacyPayload));
  const upgraded = sm.load();
  assert.equal(upgraded.coins, 777, 'Phải nâng cấp mượt bản lưu v1.3 giữ nguyên 777 Xu');
  assert.equal(upgraded.ownedUpgrades.length, 2);

  // Kiểm tra sanitizeSaveData lọc triệt để NaN, Infinity, số âm, upgrade giả & perfects > visits
  const dirty = sanitizeSaveData({
    coins: Number.NaN,
    xp: Number.POSITIVE_INFINITY,
    nightNumber: -5,
    totalServed: 4,
    perfectServed: 99,
    ownedUpgrades: ['lantern_silk', 'lantern_silk', 'hacked_item'],
    customerVisits: { guard_minh: 2, ghost_user: 99 },
    customerPerfects: { guard_minh: 50 }
  });
  assert.equal(dirty.coins, 60);
  assert.equal(dirty.nightNumber, 1);
  assert.equal(dirty.perfectServed, 4);
  assert.deepEqual(dirty.ownedUpgrades, ['lantern_silk']);
  assert.equal(dirty.customerPerfects.guard_minh, 2);
  assert.equal('ghost_user' in dirty.customerVisits, false);
  assert.equal(dirty.sfxVolume, 100);
  assert.equal(dirty.ambienceVolume, 100);

  // Kiểm tra Xuất / Nhập Mã Lưu MAB1 (chống sửa trộm & chịu khoảng trắng/xuống dòng khi dán từ chat)
  const sampleSave = sanitizeSaveData({
    ...createDefaultSave(),
    coins: 1234,
    xp: 600,
    nightNumber: 5,
    sfxVolume: 65,
    ambienceVolume: 40,
    useWebpSprites: false,
    ownedUpgrades: ['lantern_silk', 'lofi_radio']
  });
  const exported = exportSaveCode(sampleSave);
  assert.ok(exported.startsWith('MAB1:'), 'Mã lưu xuất ra phải có tiền tố MAB1:');
  const wrappedCode = exported.slice(0, 20) + '\n  ' + exported.slice(20);
  const restored = importSaveCode(wrappedCode);
  assert.ok(restored !== null, 'Phải khôi phục thành công mã lưu kể cả khi bị ngắt dòng');
  assert.equal(restored.coins, 1234);
  assert.equal(restored.sfxVolume, 65);
  assert.equal(restored.ambienceVolume, 40);
  assert.equal(restored.useWebpSprites, false);
  assert.equal(importSaveCode('MAB1:invalid_base64!!!'), null, 'Mã lưu hỏng phải bị từ chối');
  assert.equal(importSaveCode('WRONG:abc'), null, 'Mã lưu sai tiền tố phải bị từ chối');

  // 8. Kiểm tra AssetLoader 55 ảnh hoàn tất an toàn trong môi trường không có trình duyệt
  const loader = new AssetLoader();
  let lastProgress = 0;
  loader.preloadAll(true, (st) => {
    lastProgress = st.progress01;
  });
  assert.equal(loader.getStatus().total, 55);
  assert.equal(loader.getStatus().done, true);
  assert.equal(lastProgress, 1);

  // 9. Kiểm tra Nhiệm Vụ Ca Đêm (khóa đúng theo cấp Trạm) & 6 Thành Tựu Hẻm Nhỏ
  for (let i = 0; i < 200; i++) {
    const lv1Quests = generateNightQuests(1, false, i + 1, rng);
    assert.equal(lv1Quests.length, 2);
    assert.notEqual(lv1Quests[0].kind, lv1Quests[1].kind, '2 nhiệm vụ trong cùng 1 ca đêm không được trùng loại');
    for (const q of lv1Quests) {
      assert.notEqual(q.kind, 'combo_orders', 'Cấp 1 chỉ có 1 trạm không được sinh nhiệm vụ Combo');
      assert.notEqual(q.kind, 'golden_heat', 'Cấp 1 chưa mở Nướng/Chiên không được sinh nhiệm vụ Golden Zone');
    }
  }
  const lv12Quests = generateNightQuests(12, false, 5, rng);
  assert.equal(lv12Quests.length, 2);
  const testQuest = [{ id: 'q_test', kind: 'golden_heat', title: 'Test', target: 2, progress: 0, rewardCoins: 46, rewardXp: 26, claimed: false }];
  const done1 = advanceNightQuests(testQuest, { isPass: true, accuracyScore: 95, isCombo: true, goldenZoneHits: 1, patienceRatio01: 0.8, currentStreak: 2 });
  assert.equal(done1.length, 0);
  const done2 = advanceNightQuests(testQuest, { isPass: true, accuracyScore: 95, isCombo: true, goldenZoneHits: 1, patienceRatio01: 0.8, currentStreak: 3 });
  assert.equal(done2.length, 1, 'Đạt đủ tiến độ 2/2 phải hoàn thành và trả thưởng đúng 1 lần');
  const done3 = advanceNightQuests(testQuest, { isPass: true, accuracyScore: 95, isCombo: true, goldenZoneHits: 2, patienceRatio01: 0.8, currentStreak: 4 });
  assert.equal(done3.length, 0, 'Nhiệm vụ đã nhận thưởng tuyệt đối không được trả thưởng lần 2');

  const maxSave = sanitizeSaveData({
    ...createDefaultSave(),
    totalServed: 15,
    perfectServed: 12,
    nightNumber: 4,
    bestStreak: 6,
    xp: 2600,
    ownedUpgrades: ['lantern_silk', 'noren_curtain', 'broth_kettle', 'calico_cat'],
    unlockedAchievements: ['first_bowl', 'first_bowl', 'fake_ach']
  });
  assert.deepEqual(maxSave.unlockedAchievements, ['first_bowl'], 'sanitizeSaveData phải lọc sạch thành tựu giả & trùng');
  const newlyUnlockedAch = evaluateNewAchievements(maxSave);
  assert.equal(newlyUnlockedAch.length, ACHIEVEMENTS_CONFIG.length - 1, 'Phải mở đúng 5 thành tựu còn lại không lặp first_bowl');

  // 10. Kiểm tra Khách VIP Cuối Ca Đêm (x1.5 thưởng khi >=90%, 0 thưởng VIP khi <90%)
  const vipOrder = generateCustomerOrder(8, false, [], rng, undefined, true);
  assert.equal(vipOrder.isVip, true, 'Đơn VIP phải gắn cờ isVip=true');
  const vipPerfectTray = vipOrder.items.map(craftPerfectDishFromRequest);
  const vipPerfectRes = evaluateTrayAgainstOrder(vipPerfectTray, vipOrder, []);
  assert.equal(vipPerfectRes.isPass, true);
  assert.equal(vipPerfectRes.vipBonusCoins, Math.round(vipPerfectRes.earnedCoins * 0.5), 'Đơn VIP >=90% phải thưởng đúng +50% VIP Bonus');

  // Kiểm tra đơn VIP đạt điểm trung bình (~70% không topping) không nhận thưởng VIP
  const vipMedOrder = {
    orderId: 'vip_med_test',
    customerId: 'chef_kenji',
    isCombo: false,
    isVip: true,
    maxPatienceSec: 50,
    remainingPatienceSec: 40,
    greetingLine: 'Thử độ chuẩn!',
    items: [
      {
        station: 'noodle',
        base: 'ramen',
        broth: 'bone_clear',
        toppings: ['chashu_pork', 'soft_egg'],
        label: 'Ramen',
        basePrice: 50
      }
    ]
  };
  const vipMedRes = evaluateTrayAgainstOrder(
    [{ station: 'noodle', base: 'ramen', broth: 'bone_clear', toppings: [] }],
    vipMedOrder,
    []
  );
  assert.equal(vipMedRes.isPass, true);
  assert.ok(vipMedRes.accuracyScore < 90);
  assert.equal(vipMedRes.vipBonusCoins, 0, 'Đơn VIP dưới 90% không được nhận thưởng VIP x1.5');

  // 11. Kiểm tra lọc an toàn toàn bộ 7 tùy chọn tối ưu Máy Yếu & Chế Độ Thư Giãn + MAB1 roundtrip
  const badPerfSave = sanitizeSaveData({
    perfPreset: 'ultra_hacked',
    fpsCap: 144,
    dprCap: 8,
    shadows3d: 'invalid',
    weatherFx: 123,
    showFpsHud: 'yes',
    zenMode: null
  });
  assert.equal(badPerfSave.perfPreset, 'balanced', 'perfPreset lạ phải rơi về balanced');
  assert.equal(badPerfSave.fpsCap, 60, 'fpsCap ngoài 30/60 phải rơi về 60');
  assert.equal(badPerfSave.dprCap, 1.5, 'dprCap ngoài danh sách hợp lệ phải rơi về 1.5');
  assert.equal(badPerfSave.shadows3d, true);
  assert.equal(badPerfSave.weatherFx, true);
  assert.equal(badPerfSave.showFpsHud, false);
  assert.equal(badPerfSave.zenMode, false);

  const lowEndSave = sanitizeSaveData({
    ...createDefaultSave(),
    perfPreset: 'low',
    fpsCap: 30,
    dprCap: 0.75,
    shadows3d: false,
    weatherFx: false,
    showFpsHud: true,
    zenMode: true
  });
  const lowEndRestored = importSaveCode(exportSaveCode(lowEndSave));
  assert.ok(lowEndRestored !== null, 'Mã lưu MAB1 cấu hình Máy Yếu + Thư Giãn phải khôi phục thành công');
  assert.equal(lowEndRestored.perfPreset, 'low');
  assert.equal(lowEndRestored.fpsCap, 30);
  assert.equal(lowEndRestored.dprCap, 0.75);
  assert.equal(lowEndRestored.shadows3d, false);
  assert.equal(lowEndRestored.weatherFx, false);
  assert.equal(lowEndRestored.showFpsHud, true);
  assert.equal(lowEndRestored.zenMode, true);

  // 12. Kiểm định Pha 1-4: 35 WebP nguyên liệu, Sự kiện đêm, 8 khách mốc 10, i18n VI/EN & 7 trường Save mới
  const manifestKeySet = new Set(ASSET_MANIFEST.map((e) => e.key));
  for (const [ingId, assetKey] of Object.entries(INGREDIENT_ASSET_KEYS)) {
    assert.ok(manifestKeySet.has(assetKey), `INGREDIENT_ASSET_KEYS.${ingId} trỏ tới key không tồn tại: ${assetKey}`);
  }

  assert.equal(NIGHT_EVENTS_CONFIG.length, 4, 'Phải có đủ 4 Sự kiện Đêm');
  for (let n = 1; n <= 16; n++) {
    const ev = getNightEventForNight(n);
    assert.ok(ev.titleVi && ev.titleEn);
    const unlockedLv1 = getUnlockedStations(1, false);
    assert.equal(pickDailySpecialStation(n, unlockedLv1), 'noodle', 'Cấp 1 Món Tủ chỉ được chọn trạm noodle');
  }
  const specialBonus = computeDailySpecialBonus(vipOrder, vipOrder.items[0].station, true, 100);
  assert.equal(specialBonus, 30, 'Món Tủ đạt chuẩn phải thưởng +30% earnedCoins');

  const regularIds = [
    'guard_minh', 'student_linh', 'driver_tuan', 'musician_khoa',
    'grandma_sau', 'office_ha', 'chef_kenji', 'streamer_miu'
  ];
  for (const cid of regularIds) {
    const b = getVisit10Bonus(cid);
    assert.ok(b && b.coins > 0 && b.toastVi && b.toastEn, `Khách ${cid} thiếu phần thưởng mốc 10`);
    const g10 = regularGreeting({ ...vipOrder, customerId: cid }, 10, false);
    assert.ok(g10 && g10 !== vipOrder.greetingLine, `Khách ${cid} thiếu lời chào mốc 10 riêng`);
  }
  assert.ok(getAmbientGuestReaction(true, false));
  assert.ok(getAmbientGuestReaction(false, true));

  const i18nKeys = getAllI18nKeys();
  assert.ok(i18nKeys.length >= 40, 'Từ điển i18n phải phủ đủ nhãn HUD & Modal');
  for (const k of i18nKeys) {
    assert.ok(t('vi', k).trim().length > 0, `Thiếu bản dịch VI cho key ${k}`);
    assert.ok(t('en', k).trim().length > 0, `Thiếu bản dịch EN cho key ${k}`);
  }

  const p4Save = sanitizeSaveData({
    ...createDefaultSave(),
    onboardingDone: true,
    helperLevel: 2,
    endlessBestServed: 24,
    endlessBestCoins: 1850,
    radioChannel: 'acoustic_wood',
    bistroTheme: 'indigo_rain',
    language: 'en'
  });
  const p4Restored = importSaveCode(exportSaveCode(p4Save));
  assert.ok(p4Restored !== null, 'Mã lưu MAB1 với 7 trường Pha 1-4 phải giải mã thành công');
  assert.equal(p4Restored.onboardingDone, true);
  assert.equal(p4Restored.helperLevel, 2);
  assert.equal(p4Restored.endlessBestServed, 24);
  assert.equal(p4Restored.endlessBestCoins, 1850);
  assert.equal(p4Restored.radioChannel, 'acoustic_wood');
  assert.equal(p4Restored.bistroTheme, 'indigo_rain');
  assert.equal(p4Restored.language, 'en');

  const dirtyP4 = sanitizeSaveData({
    helperLevel: 99,
    radioChannel: 'hacker_fm',
    bistroTheme: 'neon_fake',
    language: 'jp'
  });
  assert.equal(dirtyP4.helperLevel, 3);
  assert.equal(dirtyP4.radioChannel, 'rain_night');
  assert.equal(dirtyP4.bistroTheme, 'warm_alley');
  assert.equal(dirtyP4.language, 'vi');
  assert.equal(dirtyP4.manualRecipeMode, false);

  const manualSave = sanitizeSaveData({ ...createDefaultSave(), manualRecipeMode: true });
  const manualRestored = importSaveCode(exportSaveCode(manualSave));
  assert.ok(manualRestored !== null && manualRestored.manualRecipeMode === true, 'Mã lưu MAB1 phải bảo toàn manualRecipeMode');

  let biasCombos = 0;
  let normalCombos = 0;
  for (let i = 0; i < 200; i++) {
    if (generateCustomerOrder(8, false, [], rng, undefined, false, true).isCombo) biasCombos++;
    if (generateCustomerOrder(8, false, [], rng, undefined, false, false).isCombo) normalCombos++;
  }
  assert.ok(biasCombos > 140 && biasCombos > normalCombos, `comboBias phải tăng mạnh tỷ lệ Combo (got ${biasCombos} vs ${normalCombos})`);

  console.log(
    `[OK] Headless Gameplay Audit PASSED: 1500 orders, 194 layered variants, Lv4@${ordersToLv4} orders, Lv8@${ordersToLv8} orders, Lv12@${ordersToLv12} orders, Phases1-4+VIP+Quests+Achievements+LowEnd+Zen+Save+AssetLoader 100%.`
  );
}

runHeadlessAudit();
