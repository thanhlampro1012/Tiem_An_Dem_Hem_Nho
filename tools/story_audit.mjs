// Kiểm phần chuyện của khách quen, sổ nhật ký, kỷ vật và cách gọi tên món. Không cần trình duyệt.
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  CONVERSATIONS,
  KEEPSAKES,
  TALK_BEATS_PER_GUEST,
  buildTalkOpening,
  getNextTalkIndex,
  getTalkText,
  hasKeepsake,
  isValidTalkLog
} from '../src/data/Conversations.ts';
import { CUSTOMERS_STORY_CONFIG } from '../src/data/CustomersStoryConfig.ts';
import { DIARY_MAX_NIGHTS, DIARY_NOTE_MAX, cleanDiaryNote, createDiaryNight, sanitizeDiary, writeDiaryLines } from '../src/data/Diary.ts';
import { dishBaseName, dishFullName, formatMoney } from '../src/data/DishNames.ts';
import { createKeepsakeShelf3D } from '../src/engine3d/Keepsakes3D.ts';
import { createDefaultSave, exportSaveCode, importSaveCode, sanitizeSaveData } from '../src/state/SaveManager.ts';

const ids = CUSTOMERS_STORY_CONFIG.map((c) => c.id);
const LANGS = ['vi', 'en'];
let lineCount = 0;

// 1. Mỗi khách quen có đủ bốn lần kể, hai thứ tiếng, hai câu trả lời, và nhớ câu lần trước.
for (const id of ids) {
  const beats = CONVERSATIONS[id];
  assert.equal(beats?.length, TALK_BEATS_PER_GUEST, `${id} phải có ${TALK_BEATS_PER_GUEST} lần kể`);
  let prevVisit = 0;
  beats.forEach((beat, i) => {
    assert.ok(beat.visit > prevVisit, `${id} lần ${i}: số lần ghé phải tăng dần`);
    prevVisit = beat.visit;
    for (const lang of LANGS) {
      const text = getTalkText(beat, lang);
      assert.equal(text.picks.length, 2, `${id} lần ${i} (${lang}) phải có 2 câu trả lời`);
      assert.ok(!text.recall || (i > 0 && text.recall.length === 2), `${id} lần ${i} (${lang}) nhắc chuyện cũ phải đủ cả hai lựa chọn`);
      const all = [...(text.recall ?? []), ...text.lines, text.diary, ...text.picks.flatMap((p) => [p.say, p.reply])];
      for (const line of all) {
        assert.ok(line.trim().length > 0, `${id} lần ${i} (${lang}) có câu rỗng`);
        assert.ok(line.length <= 220, `${id} lần ${i} (${lang}) câu quá dài cho khung thoại: ${line}`);
        assert.doesNotMatch(line, /[—·•→]/, `${id} lần ${i} (${lang}) còn dấu trang trí: ${line}`);
        lineCount++;
      }
    }
    assert.equal(Boolean(beat.vi.recall), Boolean(beat.en.recall), `${id} lần ${i}: hai thứ tiếng phải cùng nhắc chuyện cũ`);
    assert.notEqual(getTalkText(beat, 'vi').lines[0], getTalkText(beat, 'en').lines[0]);
  });
}

// 2. Chọn khác nhau thì lần sau nghe câu mở đầu khác nhau, và không kể lại chuyện đã kể.
for (const id of ids) {
  const at = CONVERSATIONS[id].findIndex((b) => b.vi.recall);
  assert.ok(at > 0, `${id} phải có ít nhất một lần nhớ câu người chơi đã nói`);
  for (const lang of LANGS) {
    const log = (pick) => ({ [id]: '0'.repeat(at - 1) + pick });
    assert.notEqual(buildTalkOpening(log('0'), id, at, lang)[0], buildTalkOpening(log('1'), id, at, lang)[0]);
  }
  assert.equal(getNextTalkIndex({}, id, 0), null, 'Chưa ghé lần nào thì chưa có chuyện');
  assert.equal(getNextTalkIndex({}, id, 99), 0);
  assert.equal(getNextTalkIndex({ [id]: '01' }, id, 99), 2);
  assert.equal(getNextTalkIndex({ [id]: '0101' }, id, 99), null, 'Kể hết rồi thì thôi');
  assert.equal(hasKeepsake({ [id]: '010' }, id), false);
  assert.equal(hasKeepsake({ [id]: '0101' }, id), true);
}
assert.equal(isValidTalkLog('guard_minh', '01012'), false);
assert.equal(isValidTalkLog('khong_co', '01'), false);

// 3. Kỷ vật trong dữ liệu và món đồ trên kệ 3D phải khớp nhau, món nào cũng có hình.
assert.deepEqual(KEEPSAKES.map((k) => k.customerId).sort(), [...ids].sort());
const mat = new THREE.MeshStandardMaterial();
const shelf = createKeepsakeShelf3D(ids, { paintedWoodMat: mat, castIronMat: mat });
assert.equal(shelf.root.visible, false, 'Chưa ai gửi gì thì chưa treo kệ');
for (const id of ids) {
  let meshes = 0;
  shelf.items[id].traverse((o) => { if (o instanceof THREE.Mesh) meshes++; });
  assert.ok(meshes >= 2, `Kỷ vật của ${id} chưa có hình`);
  assert.equal(shelf.items[id].visible, false);
}

// 4. Nhật ký: đọc được cả hai thứ tiếng, chặn dữ liệu bẩn, giữ đúng số trang.
const page = createDiaryNight(3, 'cozy_regular');
for (const lang of LANGS) {
  const lines = writeDiaryLines(page, lang);
  assert.ok(lines.length >= 1 && lines.every((l) => l.trim()), 'Trang nhật ký không được trống');
}
assert.ok(cleanDiaryNote('a'.repeat(999)).length <= DIARY_NOTE_MAX);
assert.deepEqual(sanitizeDiary('rác'), []);
assert.deepEqual(sanitizeDiary([null, 5, { n: 'x' }]), []);
const many = Array.from({ length: 60 }, (_, i) => createDiaryNight(i + 1, 'cozy_regular'));
assert.equal(sanitizeDiary(many).length, DIARY_MAX_NIGHTS);
assert.equal(sanitizeDiary(many).at(-1).n, 60, 'Giữ những đêm gần nhất');

// 5. Lưu, xuất mã, nhập lại không mất chuyện; bản lưu cũ chưa có hai mục này vẫn mở được.
const save = createDefaultSave();
save.talkLog = { grandma_sau: '011' };
save.diary = [createDiaryNight(1, 'cozy_regular')];
const back = importSaveCode(exportSaveCode(save));
assert.deepEqual(back?.talkLog, { grandma_sau: '011' });
assert.equal(back?.diary.length, 1);
const old = createDefaultSave();
delete old.talkLog;
delete old.diary;
assert.deepEqual(sanitizeSaveData(old).talkLog, {});
assert.deepEqual(sanitizeSaveData(old).diary, []);
assert.deepEqual(sanitizeSaveData({ ...save, talkLog: { grandma_sau: '9<b>', x: '0' } }).talkLog, {});

// 6. Tiền và tên món
assert.equal(formatMoney(45), '45k');
assert.equal(formatMoney(1250), '1.250k');
const bowl = { station: 'noodle', base: 'pho', broth: 'bone_clear', toppings: ['soft_egg'] };
assert.equal(dishBaseName(bowl, 'vi'), 'Phở');
assert.equal(dishBaseName(bowl, 'en'), 'Pho');
assert.doesNotMatch(dishFullName(bowl, 'vi'), /undefined|[_·]/);

console.log(`Story audit PASSED | ${ids.length} khách, ${lineCount} câu, ${KEEPSAKES.length} kỷ vật, nhật ký + bản lưu cũ`);
