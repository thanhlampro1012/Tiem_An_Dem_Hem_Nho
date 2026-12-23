// Node 22.18+ chạy TypeScript trực tiếp, không cần WebGL.
import assert from 'node:assert/strict';
import { bestSlot, finishRecipe } from '../src/state/KitchenRecipes.ts';
import { buildRequestedDishForStation, evaluateTrayAgainstOrder, generateCustomerOrder, scoreSingleDish } from '../src/state/GameCore.ts';
import { regularGreeting, waitingLine } from '../src/data/Regulars.ts';
import { CUSTOMERS_STORY_CONFIG } from '../src/data/CustomersStoryConfig.ts';

let seed = 731;
const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const stations = ['noodle', 'grill', 'fryer', 'drink'];
const order = generateCustomerOrder(1, false, [], rng);
for (const station of stations) {
  const a = buildRequestedDishForStation(station, () => 0);
  const b = buildRequestedDishForStation(station, () => 0.99);
  const ready = finishRecipe(a, 80, true);
  assert.equal(scoreSingleDish(ready, a), 100);
  assert.ok(scoreSingleDish(ready, b) < 65);
  assert.equal(bestSlot(ready, [b, a], [false, false]), 1);
  assert.equal(bestSlot(ready, [a, a], [true, false]), 1);
  assert.equal(bestSlot(ready, [a], [true]), -1);
  const combo = { ...order, items: [b, a, a], isCombo: true };
  const partial = evaluateTrayAgainstOrder([ready, finishRecipe(b, 80, true)], combo);
  assert.equal(partial.isPass, false);
  assert.equal(partial.matchedCount, 2);
  const full = evaluateTrayAgainstOrder([ready, finishRecipe(b, 80, true), finishRecipe(a, 80, true)], combo);
  assert.equal(full.accuracyScore, 100);
  assert.equal(full.isPass, true);
  const wrong = evaluateTrayAgainstOrder([ready], { ...order, items: [b] });
  assert.equal(wrong.isPass, false);
  assert.equal(wrong.tipCoins, 0);
  assert.equal(wrong.comboBonusCoins, 0);
  if (station === 'grill') {
    assert.ok(scoreSingleDish(finishRecipe(a, 80, false), a) < 90);
    assert.ok(scoreSingleDish(finishRecipe(a, 78, true, 15), a) < 90, 'Mặt 2 mới nướng 15% không được chấm Golden');
    assert.equal(scoreSingleDish(finishRecipe(a, 78, true, 78), a), 100, 'Cả 2 mặt đều đạt vùng vàng phải đạt 100 điểm');
    assert.ok(scoreSingleDish(finishRecipe(a, 110, true, 110), a) < 65, 'Nướng cháy cả 2 mặt phải rớt chuẩn <65');
    assert.equal(bestSlot(finishRecipe(a, 64, true, 64), [b, a], [false, false], 10), 1, 'bestSlot phải nhận goldenZoneBonus');
  }
  if (station === 'noodle') {
    a.toppings.length = 0;
    assert.equal(ready.toppings.length, 1);
  }
}
for (const profile of CUSTOMERS_STORY_CONFIG) {
  const ticket = { ...order, customerId: profile.id };
  assert.notEqual(regularGreeting(ticket, 2, true), regularGreeting(ticket, 2, false));
  assert.notEqual(waitingLine(profile.id), waitingLine('unknown'));
}
assert.match(regularGreeting({ ...order, customerId: 'guard_minh' }, 10, true), /Con gái/);
let perfectCoins = 0;
let imperfectCoins = 0;
for (let i = 0; i < 600; i++) {
  const ticket = generateCustomerOrder(1 + (i % 15), false, [], rng, undefined, i % 8 === 7);
  const tray = ticket.items.map((item) => finishRecipe(item, 80, true)).reverse();
  const perfect = evaluateTrayAgainstOrder(tray, ticket);
  assert.equal(perfect.accuracyScore, 100);
  const wrong = ticket.items.map((item) => finishRecipe(buildRequestedDishForStation(item.station, rng), 110, false));
  const other = evaluateTrayAgainstOrder(wrong, ticket);
  const payout = (r) => r.earnedCoins + r.tipCoins + r.comboBonusCoins + r.vipBonusCoins;
  assert.ok(payout(other) <= payout(perfect));
  perfectCoins += payout(perfect);
  imperfectCoins += payout(other);
}
assert.ok(imperfectCoins < perfectCoins);
console.log('PASS | 4 stations, duplicate slots, 8 regulars, 600 orders | perfect vs random coins:', perfectCoins, imperfectCoins);
