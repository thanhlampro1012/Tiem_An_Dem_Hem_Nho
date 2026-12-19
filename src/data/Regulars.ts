import type { CustomerOrder, CustomerProfileDef } from '../types/game.ts';

export interface Visit10BonusDef {
  coins: number;
  spawnCompanion: boolean;
  companionCoat: string;
  companionHair: string;
  playGuitar: boolean;
  rushNextGuest: boolean;
  toastVi: string;
  toastEn: string;
}

// Một câu khi mưa lớn, một câu khi quay lại, một câu khi phải chờ lâu.
const lines: Record<string, readonly [string, string, string]> = {
  guard_minh: ['Chú để áo mưa ngoài cửa nghen.', 'Ca chú đổi giờ rồi. Vẫn kịp ghé cháu.', 'Chú còn mười phút nữa mới giao ca.'],
  student_linh: ['May quá, tập vẽ chưa ướt.', 'Bữa nay cho em ngồi chỗ có đèn nha.', 'Em phác xong cái mái hiên rồi nè.'],
  driver_tuan: ['Nước ngập tới nửa bánh xe rồi!', 'Anh lại chạy cuốc cuối ngang đây.', 'Anh còn một cuốc đón khách ở đầu hẻm.'],
  musician_khoa: ['Cây đàn này sợ mưa hơn anh.', 'Anh sửa được đoạn điệp khúc rồi.', 'Chờ chút cũng được, anh đang nhẩm lời.'],
  grandma_sau: ['Mưa vậy chắc ngoài chợ dẹp hết rồi.', 'Bữa nay bà đi bộ qua cho giãn chân.', 'Bà ngồi nghỉ chút, con cứ làm từ từ.'],
  office_ha: ['Cả phòng kẹt mưa, mỗi chị liều đi về.', 'Tan sớm được nửa tiếng, chị ghé luôn.', 'Chị vừa trả lời xong ba cái mail rồi đó.'],
  chef_kenji: ['Cho tôi hong cái khăn ở đây nhé.', 'Tôi lại ghé xem bếp than của bạn.', 'Tôi ngồi xem bạn nấu thêm chút nữa.'],
  streamer_miu: ['Mưa to quá, mic thu toàn tiếng mái tôn.', 'Nay em cất máy, chỉ ngồi ăn thôi.', 'Em đói tới mức quên bấm quay rồi.']
};

const VISIT_9_LINES: Record<string, string> = {
  guard_minh: 'Mai con gái chú về. Chú dẫn nó qua nha.',
  student_linh: 'Tuần sau em tặng quán bức tranh ký họa mái hiên!',
  driver_tuan: 'Lần tới anh rủ cậu bạn chạy đêm qua ăn thử.',
  musician_khoa: 'Bữa sau anh mang đàn ra gảy tặng quán một bài.',
  grandma_sau: 'Lần tới bà chỉ con bí quyết nêm hành nướng gia truyền.',
  office_ha: 'Thứ Sáu này chị dẫn nhỏ bạn cùng phòng qua ăn khuya.',
  chef_kenji: 'Lần sau tôi sẽ chấm điểm độ lửa đặc biệt của bạn.',
  streamer_miu: 'Tập 10 em sẽ quay góc bếp ấm nhất hẻm mình!'
};

const VISIT_10_LINES: Record<string, string> = {
  guard_minh: 'Con gái chú đây. Nó cứ đòi xem cái quán ba hay kể.',
  student_linh: 'Em vẽ xong tranh tiệm rồi nè — treo góc quán cho ấm nha!',
  driver_tuan: 'Giới thiệu với quán, bạn chạy cuốc đêm chung tổ anh đó!',
  musician_khoa: 'Hôm nay anh gảy tặng quán bài Đèn Vàng Cuối Hẻm!',
  grandma_sau: 'Nồi nước hầm thêm nhánh hành nướng là ngọt thanh lắm con.',
  office_ha: 'Bạn chị đây, nghe chị kể mãi mới chịu nghỉ tăng ca ghé quán.',
  chef_kenji: 'Bếp than của bạn đã đạt chuẩn bậc thầy rồi. Giỏi lắm!',
  streamer_miu: 'Em đang phát trực tiếp tập đặc biệt Đêm Mưa Ấm Bụng!'
};

const VISIT_10_HAPPY_LINES: Record<string, string> = {
  guard_minh: 'Con bé bảo lần tới để nó mời ba.',
  student_linh: 'Tranh treo bên đèn vàng hợp ghê luôn!',
  driver_tuan: 'Bạn anh khen nức nở rồi, mai lại ghé nữa!',
  musician_khoa: 'Hợp âm đêm nay ấm đúng bằng tô nóng này.',
  grandma_sau: 'Con giữ tay nghề này là cả hẻm nhớ mãi.',
  office_ha: 'Hai đứa chị quyết định tuần nào cũng ghé quán.',
  chef_kenji: 'Cảm ơn bữa tối tuyệt vời nhất tháng của tôi.',
  streamer_miu: 'Khán giả khen quán mình nhìn ấm áp quá trời!'
};

const VISIT_10_BONUSES: Record<string, Visit10BonusDef> = {
  guard_minh: {
    coins: 50,
    spawnCompanion: true,
    companionCoat: '#31796a',
    companionHair: '#2b1f21',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Kỷ niệm 10 lần: Chú Minh dẫn con gái ghé thăm (+50 Xu)!',
    toastEn: '10th Visit: Guard Minh brought his daughter (+50 Coins)!'
  },
  student_linh: {
    coins: 55,
    spawnCompanion: false,
    companionCoat: '#b48a64',
    companionHair: '#292524',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Kỷ niệm 10 lần: Linh tặng tranh ký họa tiệm (+55 Xu)!',
    toastEn: '10th Visit: Linh gifted a framed sketch (+55 Coins)!'
  },
  driver_tuan: {
    coins: 55,
    spawnCompanion: true,
    companionCoat: '#0f766e',
    companionHair: '#1f2937',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Kỷ niệm 10 lần: Tuấn rủ đồng nghiệp ghé ăn (+55 Xu)!',
    toastEn: '10th Visit: Driver Tuan brought a colleague (+55 Coins)!'
  },
  musician_khoa: {
    coins: 60,
    spawnCompanion: false,
    companionCoat: '#312e81',
    companionHair: '#1e1b4b',
    playGuitar: true,
    rushNextGuest: false,
    toastVi: 'Kỷ niệm 10 lần: Khoa gảy tặng quán bản guitar ấm áp (+60 Xu)!',
    toastEn: '10th Visit: Khoa played a warm guitar serenade (+60 Coins)!'
  },
  grandma_sau: {
    coins: 60,
    spawnCompanion: false,
    companionCoat: '#7c2d12',
    companionHair: '#cbd5e1',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Kỷ niệm 10 lần: Bà Sáu truyền bí quyết nước dùng (+60 Xu)!',
    toastEn: '10th Visit: Grandma Sau shared her broth secret (+60 Coins)!'
  },
  office_ha: {
    coins: 55,
    spawnCompanion: true,
    companionCoat: '#7c3aed',
    companionHair: '#1f2937',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Kỷ niệm 10 lần: Chị Hà dẫn bạn cùng phòng ghé quán (+55 Xu)!',
    toastEn: '10th Visit: Ms. Ha brought a coworker (+55 Coins)!'
  },
  chef_kenji: {
    coins: 75,
    spawnCompanion: false,
    companionCoat: '#374151',
    companionHair: '#6b7280',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Kỷ niệm 10 lần: Ông Kenji trao huy hiệu Bếp Than (+75 Xu)!',
    toastEn: '10th Visit: Chef Kenji praised your grill mastery (+75 Coins)!'
  },
  streamer_miu: {
    coins: 65,
    spawnCompanion: false,
    companionCoat: '#be185d',
    companionHair: '#4c1d95',
    playGuitar: false,
    rushNextGuest: true,
    toastVi: 'Kỷ niệm 10 lần: Miu livestream kéo khách ghé đông (+65 Xu)!',
    toastEn: '10th Visit: Miu livestream brought extra guests (+65 Coins)!'
  }
};

export function regularGreeting(order: CustomerOrder, visits: number, rain: boolean): string {
  if (visits === 9 && VISIT_9_LINES[order.customerId]) {
    return VISIT_9_LINES[order.customerId]!;
  }
  if (visits === 10 && VISIT_10_LINES[order.customerId]) {
    return VISIT_10_LINES[order.customerId]!;
  }
  if (order.customerId === 'guard_minh' && visits === 11) {
    return 'Con bé lên trường rồi, còn nhắn hỏi thăm cháu.';
  }
  const voice = lines[order.customerId];
  if (voice && rain) return voice[0];
  if (voice && visits >= 2 && visits % 2 === 0) return voice[1];
  return order.greetingLine;
}

export function waitingLine(id: string): string {
  return lines[id]?.[2] ?? 'Món của mình sắp xong chưa?';
}

export function happyLine(profile: CustomerProfileDef, order: CustomerOrder, visits: number): string {
  if (visits === 10 && VISIT_10_HAPPY_LINES[profile.id]) {
    return VISIT_10_HAPPY_LINES[profile.id]!;
  }
  const favorite = profile.favoriteDishLabel.split('•').map((s) => s.trim());
  if (visits >= 2 && order.items.some((it) => favorite.every((part) => it.label.includes(part)))) {
    return 'Vẫn nhớ món ruột của tôi à?';
  }
  const index = order.items.some((it) => it.station === profile.favoriteStation) ? visits % profile.happyLines.length : 1;
  return profile.happyLines[index] ?? 'Cảm ơn nhé!';
}

export function getVisit10Bonus(customerId: string): Visit10BonusDef | null {
  return VISIT_10_BONUSES[customerId] ?? null;
}

export function getAmbientGuestReaction(hasCat: boolean, nearDawn: boolean): string | null {
  if (nearDawn) return 'Trời sắp hửng sáng rồi, không khí hẻm dễ chịu quá.';
  if (hasCat) return 'Chú mèo tam thể nằm ngủ nhìn ấm cả góc quán!';
  return null;
}
