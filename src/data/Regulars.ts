import type { CustomerOrder, CustomerProfileDef, LanguageId, RequestedDish } from '../types/game.ts';

/**
 * Tạo đúng Món Quen (Regular's Usual) khớp 100% với CustomersStoryConfig & isCustomerFavoriteDish.
 */
export function buildFavoriteDishForCustomer(customerId: string): RequestedDish | null {
  switch (customerId) {
    case 'guard_minh':
      return {
        station: 'noodle',
        base: 'pho',
        broth: 'bone_clear',
        toppings: ['chashu_pork', 'scallion_herbs'],
        label: 'Phở nước trong, thịt lát, hành ngò',
        basePrice: 45
      };
    case 'student_linh':
      return {
        station: 'noodle',
        base: 'ramen',
        broth: 'miso_cream',
        toppings: ['soft_egg', 'scallion_herbs'],
        label: 'Ramen nước miso, trứng, hành ngò',
        basePrice: 47
      };
    case 'driver_tuan':
      return {
        station: 'grill',
        base: 'pork_skewer',
        glaze: 'honey_smoke',
        sesame: true,
        label: 'Thịt xiên mật ong, rắc mè',
        basePrice: 33
      };
    case 'musician_khoa':
      return {
        station: 'drink',
        hasIce: true,
        liquid: 'peach_tea',
        topping: 'peach_slices',
        label: 'Trà đào, có đá, đào miếng',
        basePrice: 33
      };
    case 'grandma_sau':
      return {
        station: 'noodle',
        base: 'glass',
        broth: 'bone_clear',
        toppings: ['scallion_herbs'],
        label: 'Miến nước trong, hành ngò',
        basePrice: 35
      };
    case 'office_ha':
      return {
        station: 'fryer',
        base: 'golden_gyoza',
        coat: 'sweet_chili',
        label: 'Há cảo chua ngọt',
        basePrice: 32
      };
    case 'chef_kenji':
      return {
        station: 'grill',
        base: 'beef_mushroom',
        glaze: 'garlic_herb',
        sesame: false,
        label: 'Bò cuộn nấm bơ tỏi, không mè',
        basePrice: 34
      };
    case 'streamer_miu':
      return {
        station: 'drink',
        hasIce: true,
        liquid: 'berry_mint_soda',
        topping: 'boba_pearls',
        label: 'Soda việt quất, có đá, trân châu',
        basePrice: 36
      };
    default:
      return null;
  }
}

/**
 * So khớp món tủ của khách theo ID nguyên liệu thật (không phụ thuộc chuỗi tiếng Việt, an toàn khi dịch EN).
 */
export function isCustomerFavoriteDish(customerId: string, item: RequestedDish): boolean {
  switch (customerId) {
    case 'guard_minh':
      return item.station === 'noodle' && item.base === 'pho' && item.broth === 'bone_clear';
    case 'student_linh':
      return item.station === 'noodle' && item.base === 'ramen' && item.broth === 'miso_cream';
    case 'driver_tuan':
      return item.station === 'grill' && item.base === 'pork_skewer' && item.glaze === 'honey_smoke';
    case 'musician_khoa':
      return item.station === 'drink' && item.liquid === 'peach_tea' && item.topping === 'peach_slices';
    case 'grandma_sau':
      return item.station === 'noodle' && item.base === 'glass' && item.broth === 'bone_clear';
    case 'office_ha':
      return item.station === 'fryer' && item.base === 'golden_gyoza' && item.coat === 'sweet_chili';
    case 'chef_kenji':
      return item.station === 'grill' && item.base === 'beef_mushroom' && item.glaze === 'garlic_herb';
    case 'streamer_miu':
      return item.station === 'drink' && item.liquid === 'berry_mint_soda' && item.topping === 'boba_pearls';
    default:
      return false;
  }
}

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
  driver_tuan: ['Nước ngập tới nửa bánh xe rồi!', 'Anh lại chạy cuốc cuối ngang đây.', 'Anh còn một đơn ở đầu hẻm nữa.'],
  musician_khoa: ['Cây đàn này sợ mưa hơn anh.', 'Anh sửa được hai câu rồi.', 'Chờ chút cũng được, anh đang nhẩm lời.'],
  grandma_sau: ['Mưa vậy chắc ngoài chợ dẹp hết rồi.', 'Bữa nay bà đi bộ qua cho giãn chân.', 'Bà ngồi nghỉ chút, con cứ làm từ từ.'],
  office_ha: ['Cả phòng kẹt mưa, mỗi chị liều đi về.', 'Tan sớm được nửa tiếng, chị ghé luôn.', 'Chị vừa trả lời xong ba cái mail rồi đó.'],
  chef_kenji: ['Cho tôi hong cái khăn ở đây nhé.', 'Tôi lại ghé xem bếp than của bạn.', 'Tôi ngồi xem bạn nấu thêm chút nữa.'],
  streamer_miu: ['Mưa to quá, mic thu toàn tiếng mái tôn.', 'Nay em cất máy, chỉ ngồi ăn thôi.', 'Em đói tới mức quên bấm quay rồi.']
};

const VISIT_9_LINES: Record<string, string> = {
  guard_minh: 'Mai con gái chú về. Chú dẫn nó qua nha.',
  student_linh: 'Bữa sau em đem cái này cho quán coi.',
  driver_tuan: 'Lần tới anh rủ thằng bạn chạy đêm qua ăn thử.',
  musician_khoa: 'Bữa sau anh mang đàn theo. Đàn thiệt.',
  grandma_sau: 'Bữa nào vắng, bà nêm thử cho con một nồi.',
  office_ha: 'Thứ Sáu này chị dẫn nhỏ bạn cùng phòng qua.',
  chef_kenji: 'Lần sau tôi ngồi đúng ghế này nhé.',
  streamer_miu: 'Tập sau em quay ở đây được không?'
};

const VISIT_10_LINES: Record<string, string> = {
  guard_minh: 'Con gái chú đây. Nó cứ đòi xem cái quán ba hay kể.',
  student_linh: 'Em vẽ con mèo của quán nè. Nó ngồi yên được hai phút.',
  driver_tuan: 'Bạn chạy đêm chung với anh nè. Nó đói từ chiều.',
  musician_khoa: 'Anh hứa rồi. Nghe nha.',
  grandma_sau: 'Nồi này bà nêm. Con nếm đi.',
  office_ha: 'Nhỏ bạn chị đây. Chị kể hoài nó mới chịu đi.',
  chef_kenji: 'Tôi mang theo ít than ở nhà. Loại tôi hay dùng.',
  streamer_miu: 'Em đang quay đó, mà anh chị cứ ăn tự nhiên nha!'
};

const VISIT_10_HAPPY_LINES: Record<string, string> = {
  guard_minh: 'Con bé bảo lần tới để nó mời ba.',
  student_linh: 'Con mèo giống không? Em vẽ thiếu một cái râu.',
  driver_tuan: 'Nó ăn hai phần luôn kìa.',
  musician_khoa: 'Lâu rồi anh mới đàn cho người đang ăn.',
  grandma_sau: 'Được. Vậy là con nấu được rồi.',
  office_ha: 'Hai đứa chị hẹn tuần sau rồi đó.',
  chef_kenji: 'Than này hợp với tay bạn.',
  streamer_miu: 'Người ta hỏi quán ở đâu quá trời.'
};

const VISIT_10_BONUSES: Record<string, Visit10BonusDef> = {
  guard_minh: {
    coins: 50,
    spawnCompanion: true,
    companionCoat: '#31796a',
    companionHair: '#2b1f21',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Chú Minh dẫn con gái tới. Chú gửi thêm 50k, không chịu lấy lại.',
    toastEn: 'Minh brought his daughter, and left an extra 50k.'
  },
  student_linh: {
    coins: 55,
    spawnCompanion: false,
    companionCoat: '#b48a64',
    companionHair: '#292524',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Linh trả tiền rồi nhét thêm 55k dưới tô.',
    toastEn: 'Linh paid, then hid an extra 55k under the bowl.'
  },
  driver_tuan: {
    coins: 55,
    spawnCompanion: true,
    companionCoat: '#0f766e',
    companionHair: '#1f2937',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Anh Tuấn dẫn bạn tới. Hai người gửi thêm 55k.',
    toastEn: 'Tuấn brought a friend. They left an extra 55k.'
  },
  musician_khoa: {
    coins: 60,
    spawnCompanion: false,
    companionCoat: '#312e81',
    companionHair: '#1e1b4b',
    playGuitar: true,
    rushNextGuest: false,
    toastVi: 'Anh Khoa đàn cho cả quán nghe. Khách bỏ hộp 60k.',
    toastEn: 'Khoa played for the whole shop. Guests left 60k in the box.'
  },
  grandma_sau: {
    coins: 60,
    spawnCompanion: false,
    companionCoat: '#7c2d12',
    companionHair: '#cbd5e1',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Bà Sáu nêm giúp một nồi. Bán thêm được 60k.',
    toastEn: 'Mrs Sáu seasoned a pot. It sold for an extra 60k.'
  },
  office_ha: {
    coins: 55,
    spawnCompanion: true,
    companionCoat: '#7c3aed',
    companionHair: '#1f2937',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Chị Hà dẫn bạn cùng phòng. Hai chị gửi thêm 55k.',
    toastEn: 'Hà brought her roommate. They left an extra 55k.'
  },
  chef_kenji: {
    coins: 75,
    spawnCompanion: false,
    companionCoat: '#374151',
    companionHair: '#6b7280',
    playGuitar: false,
    rushNextGuest: false,
    toastVi: 'Ông Kenji để lại túi than ngon và 75k.',
    toastEn: 'Kenji left a bag of good charcoal and 75k.'
  },
  streamer_miu: {
    coins: 65,
    spawnCompanion: false,
    companionCoat: '#be185d',
    companionHair: '#4c1d95',
    playGuitar: false,
    rushNextGuest: true,
    toastVi: 'Miu quay ở quán. Có người xem tới liền, bán thêm được 65k.',
    toastEn: 'Miu filmed here. A viewer came right over. An extra 65k.'
  }
};

const USUAL_LINES_VI: Record<string, string> = {
  guard_minh: 'Cho chú tô phở như mọi bữa.',
  student_linh: 'Ramen miso như cũ nha. Em vẽ tới giờ chưa ăn.',
  driver_tuan: 'Xiên mật ong nha em, khỏi hỏi.',
  musician_khoa: 'Trà đào, nhiều đào. Như cũ.',
  grandma_sau: 'Bà ăn miến. Con biết rồi đó.',
  office_ha: 'Há cảo chua ngọt. Chị nghĩ tới nó từ chiều.',
  chef_kenji: 'Bò cuộn nấm, bơ tỏi. Cảm ơn bạn.',
  streamer_miu: 'Soda việt quất nha, trân châu bỏ nhiều nhiều!'
};

const USUAL_LINES_EN: Record<string, string> = {
  guard_minh: 'The pho, same as always.',
  student_linh: 'Miso ramen, the usual. I’ve been drawing since noon.',
  driver_tuan: 'Honey skewer. You know the one.',
  musician_khoa: 'Peach tea, lots of peach. As usual.',
  grandma_sau: 'Glass noodles for me. You know already.',
  office_ha: 'Dumplings, sweet chili. I’ve wanted them all day.',
  chef_kenji: 'Beef and mushroom, garlic butter. Thank you.',
  streamer_miu: 'Blueberry soda please, heaps of pearls!'
};

const EN_LINES: Record<string, readonly [string, string, string]> = {
  guard_minh: ['I’ll leave my raincoat outside.', 'They moved my shift. Still made it.', 'Ten minutes before I’m back on.'],
  student_linh: ['Phew. My sketchbook stayed dry.', 'Can I have the seat by the lamp?', 'I just finished drawing your awning.'],
  driver_tuan: ['Water’s halfway up my wheels out there!', 'Last run goes right past you again.', 'One more drop-off down the lane.'],
  musician_khoa: ['This guitar hates rain more than I do.', 'I fixed two lines of it.', 'No rush. I’m humming the words.'],
  grandma_sau: ['The market must have packed up in this.', 'I walked over to stretch my legs.', 'I’ll sit a while. Take your time, dear.'],
  office_ha: ['Everyone’s stuck at work. I made a run for it.', 'Out half an hour early, so here I am.', 'Just answered three emails while waiting.'],
  chef_kenji: ['May I dry my towel here?', 'I came to look at your coals again.', 'I’ll watch you cook a little longer.'],
  streamer_miu: ['All my mic picks up is the tin roof.', 'Camera’s away tonight. Just eating.', 'So hungry I forgot to hit record.']
};

export function regularGreeting(
  order: CustomerOrder,
  visits: number,
  rain: boolean,
  lang: LanguageId = 'vi'
): string {
  if (lang === 'en') {
    if (visits === 9) {
      return 'Next time I’m bringing something.';
    }
    if (order.isUsualOrder && USUAL_LINES_EN[order.customerId]) {
      return USUAL_LINES_EN[order.customerId]!;
    }
    const enV = EN_LINES[order.customerId];
    if (enV && rain) return enV[0];
    if (enV && visits >= 2 && visits % 2 === 0) return enV[1];
    return enV?.[1] ?? 'Evening. Something warm, please.';
  }
  if (visits === 9 && VISIT_9_LINES[order.customerId]) {
    return VISIT_9_LINES[order.customerId]!;
  }
  if (visits === 10 && VISIT_10_LINES[order.customerId]) {
    return VISIT_10_LINES[order.customerId]!;
  }
  if (order.isUsualOrder && USUAL_LINES_VI[order.customerId]) {
    return USUAL_LINES_VI[order.customerId]!;
  }
  if (order.customerId === 'guard_minh' && visits === 11) {
    return 'Con bé lên trường rồi, còn nhắn hỏi thăm cháu.';
  }
  const voice = lines[order.customerId];
  if (voice && rain) return voice[0];
  if (voice && visits >= 2 && visits % 2 === 0) return voice[1];
  return order.greetingLine;
}

export function waitingLine(id: string, lang: LanguageId = 'vi'): string {
  if (lang === 'en') {
    return EN_LINES[id]?.[2] ?? 'Is my order almost ready?';
  }
  return lines[id]?.[2] ?? 'Món của mình tới đâu rồi?';
}

export function happyLine(
  profile: CustomerProfileDef,
  order: CustomerOrder,
  visits: number,
  lang: LanguageId = 'vi'
): string {
  if (lang === 'en') {
    if (visits === 10) return 'Good night. A really good one.';
    if (order.isUsualOrder || (visits >= 2 && order.items.some((it) => isCustomerFavoriteDish(profile.id, it)))) {
      return 'You remembered.';
    }
    return 'That hit the spot. Thank you.';
  }
  if (visits === 10 && VISIT_10_HAPPY_LINES[profile.id]) {
    return VISIT_10_HAPPY_LINES[profile.id]!;
  }
  if (order.isUsualOrder || (visits >= 2 && order.items.some((it) => isCustomerFavoriteDish(profile.id, it)))) {
    return 'Còn nhớ món này luôn hả?';
  }
  const index = Math.abs(visits) % Math.max(1, profile.happyLines.length);
  return profile.happyLines[index] ?? 'Cảm ơn nhé!';
}

export function getVisit10Bonus(customerId: string): Visit10BonusDef | null {
  return VISIT_10_BONUSES[customerId] ?? null;
}

export function getAmbientGuestReaction(
  hasCat: boolean,
  nearDawn: boolean,
  lang: LanguageId = 'vi'
): string | null {
  if (nearDawn) {
    return lang === 'en'
      ? 'It’ll be light soon.'
      : 'Sắp sáng rồi ha.';
  }
  if (hasCat) {
    return lang === 'en'
      ? 'Is that cat asleep or pretending?'
      : 'Con mèo ngủ thiệt hay giả bộ vậy?';
  }
  return null;
}
