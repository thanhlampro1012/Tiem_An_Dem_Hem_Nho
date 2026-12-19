import type { CustomerOrder, CustomerProfileDef } from '../types/game.ts';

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

export function regularGreeting(order: CustomerOrder, visits: number, rain: boolean): string {
  if (order.customerId === 'guard_minh') {
    if (visits === 9) return 'Mai con gái chú về. Chú dẫn nó qua nha.';
    if (visits === 10) return 'Con gái chú đây. Nó cứ đòi xem cái quán ba hay kể.';
    if (visits === 11) return 'Con bé lên trường rồi, còn nhắn hỏi thăm cháu.';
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
  if (profile.id === 'guard_minh' && visits === 10) return 'Con bé bảo lần tới để nó mời ba.';
  const favorite = profile.favoriteDishLabel.split('•').map((s) => s.trim());
  if (visits >= 2 && order.items.some((it) => favorite.every((part) => it.label.includes(part)))) {
    return 'Vẫn nhớ món ruột của tôi à?';
  }
  const index = order.items.some((it) => it.station === profile.favoriteStation) ? visits % profile.happyLines.length : 1;
  return profile.happyLines[index] ?? 'Cảm ơn nhé!';
}
