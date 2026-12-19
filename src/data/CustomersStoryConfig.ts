import type { CustomerProfileDef } from '../types/game.ts';

export const CUSTOMERS_STORY_CONFIG: readonly CustomerProfileDef[] = [
  {
    id: 'guard_minh',
    name: 'Chú Minh Bảo Vệ',
    roleTitle: 'Trực đêm chung cư cuối hẻm',
    assetKey: 'cust_guard_minh',
    coatColor: '#1e3a5f',
    accentColor: '#93c5fd',
    hairColor: '#475569',
    basePatienceSec: 54,
    favoriteStation: 'noodle',
    favoriteDishLabel: 'Bánh Phở Tươi • Nước Hầm Xương Trong',
    greetings: [
      'Ngoài trời mưa lạnh quá cháu ơi, cho chú bát gì nóng ấm bụng nhé!',
      'Ca trực đêm nay yên ắng, ghé làm bữa khuya rồi chú về gác tiếp.'
    ],
    happyLines: [
      'Nước hầm ngọt thanh đúng vị chú mê, ấm cả người!',
      'Tay nghề ngày càng lên đấy, mai chú lại ghé!'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Chú Minh kể con gái chú vừa đỗ học bổng đại học trên thành phố.' },
      { visitsRequired: 8, memoryNote: 'Chú tặng quán chiếc đèn pin dự phòng phòng hôm mưa bão cúp điện.' }
    ]
  },
  {
    id: 'student_linh',
    name: 'Linh Mỹ Thuật',
    roleTitle: 'Sinh viên thức đêm vẽ đồ án',
    assetKey: 'cust_student_linh',
    coatColor: '#b48a64',
    accentColor: '#fde68a',
    hairColor: '#292524',
    basePatienceSec: 50,
    favoriteStation: 'noodle',
    favoriteDishLabel: 'Mì Ramen Vàng • Nước Miso Kem Béo',
    greetings: [
      'Em vừa chạy deadline bài ký họa xong, đói hoa cả mắt luôn ạ!',
      'Ánh đèn quán mình lên màu ấm đẹp y như cảnh phim hoạt hình ấy!'
    ],
    happyLines: [
      'Ngon xỉu luôn! Để em vẽ tặng quán một bức tranh treo tường nha!',
      'Có sức về thức trắng vẽ nốt bản phối cảnh rồi ạ!'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Linh ngồi góc bàn ký họa lại chú mèo tam thể của quán vào sổ tay.' },
      { visitsRequired: 8, memoryNote: 'Đồ án lấy cảm hứng từ con hẻm đêm của Linh đạt điểm A cao nhất khoa.' }
    ]
  },
  {
    id: 'driver_tuan',
    name: 'Tuấn Tài Xế Đêm',
    roleTitle: 'Shipper chạy chuyến cuối ngày',
    assetKey: 'cust_driver_tuan',
    coatColor: '#047857',
    accentColor: '#6ee7b7',
    hairColor: '#1c1917',
    basePatienceSec: 45,
    favoriteStation: 'grill',
    favoriteDishLabel: 'Xiên Thịt Nướng Than • Sốt Mật Ong Khói',
    greetings: [
      'Vừa trả xong cuốc khách sân bay, làm nhanh giúp mình bữa khuya nạp pin nhé!',
      'Đi ngang đầu hẻm ngửi mùi thơm chịu không nổi phải tấp xe vào liền!'
    ],
    happyLines: [
      'Nhanh gọn mà nóng giòn quá đỉnh, chấm quán 5 sao luôn!',
      'Ăn xong cuốc này là đủ tiền mua quà sinh nhật cho nhóc ở nhà rồi!'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Tuấn thường chỉ đường cho nhiều khách du lịch lạc đường tìm tới quán.' },
      { visitsRequired: 8, memoryNote: 'Tuấn khoe vừa tích góp mở được tiệm sửa xe nhỏ cho vợ ở quê.' }
    ]
  },
  {
    id: 'musician_khoa',
    name: 'Khoa Guitar Độc Lập',
    roleTitle: 'Nhạc sĩ phòng trà tan ca muộn',
    assetKey: 'cust_musician_khoa',
    coatColor: '#312e81',
    accentColor: '#c7d2fe',
    hairColor: '#1e1b4b',
    basePatienceSec: 52,
    favoriteStation: 'drink',
    favoriteDishLabel: 'Trà Đào Cam Sả • Đào Miếng Vàng',
    greetings: [
      'Tiếng mưa rơi trên mái tôn quán mình nghe đúng nhịp điệu Lo-fi thật...',
      'Vừa diễn xong set acoustic cuối, cho mình phần ăn nhâm nhi nhé.'
    ],
    happyLines: [
      'Hương vị tròn trịa như một bản hòa âm ấm áp giữa đêm mưa.',
      'Hôm nào rảnh mình gửi tặng băng cassette nhạc Lo-fi mới thu cho đài radio quán nhé!'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Khoa viết giai điệu bài "Đèn Vàng Cuối Hẻm" ngay trên chiếc bàn gỗ góc quán.' },
      { visitsRequired: 8, memoryNote: 'Bản nhạc viết tại quán của Khoa đạt nửa triệu lượt nghe trực tuyến.' }
    ]
  },
  {
    id: 'grandma_sau',
    name: 'Bà Sáu Xóm Trong',
    roleTitle: 'Khách quen hiền hậu đầu ngõ',
    assetKey: 'cust_grandma_sau',
    coatColor: '#7c2d12',
    accentColor: '#fed7aa',
    hairColor: '#cbd5e1',
    basePatienceSec: 58,
    favoriteStation: 'noodle',
    favoriteDishLabel: 'Miến Dong Dai • Nước Hầm Xương Trong',
    greetings: [
      'Đêm mưa bà khó ngủ, ra làm món nhẹ ấm lòng rồi về nghỉ.',
      'Nhìn quán con đông khách sáng đèn ấm áp cả con hẻm, bà mừng lắm.'
    ],
    happyLines: [
      'Vừa miệng lắm con ạ, nêm nếm khéo chẳng kém đầu bếp xưa!',
      'Giữ gìn sức khỏe nhé, thức khuya bán hàng nhớ uống nước ấm.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Bà Sáu chỉ bí quyết hầm xương thêm một nhánh hành nướng cho nước trong veo.' },
      { visitsRequired: 8, memoryNote: 'Chú mèo tam thể trên kệ thực ra là mèo con nhà bà Sáu sang nằm chơi mỗi tối.' }
    ]
  },
  {
    id: 'office_ha',
    name: 'Chị Hà Tăng Ca',
    roleTitle: 'Trưởng nhóm kiểm toán cuối quý',
    assetKey: 'cust_office_ha',
    coatColor: '#9a3412',
    accentColor: '#fdba74',
    hairColor: '#27272a',
    basePatienceSec: 44,
    favoriteStation: 'fryer',
    favoriteDishLabel: 'Há Cảo Vàng Ruộm • Sốt Chua Ngọt',
    greetings: [
      'Cả ngày họp hành chưa kịp ăn bữa tử tế, cứu đói chị với!',
      'Bước qua tấm rèm vải vào quán thấy mọi mệt mỏi công sở tan biến hết.'
    ],
    happyLines: [
      'Đúng món chị thèm từ chiều tới giờ, xứng đáng điểm mười!',
      'Mai chị rủ mấy bạn cùng phòng ghé ủng hộ Combo lớn luôn!'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Chị Hà bảo chính bát đồ nóng ở quán giúp chị quyết định sống chậm lại.' },
      { visitsRequired: 8, memoryNote: 'Chị Hà rủ cả nhóm kiểm toán lập hội ăn khuya mỗi tối thứ Sáu tại quán.' }
    ]
  },
  {
    id: 'chef_kenji',
    name: 'Ông Kenji Ẩm Thực',
    roleTitle: 'Đầu bếp nghỉ hưu sành ăn',
    assetKey: 'cust_chef_kenji',
    coatColor: '#374151',
    accentColor: '#e5e7eb',
    hairColor: '#6b7280',
    basePatienceSec: 42,
    favoriteStation: 'grill',
    favoriteDishLabel: 'Xiên Bò Cuộn Nấm • Bơ Tỏi Thảo Mộc',
    greetings: [
      'Tôi nghe đồn trong hẻm có tiệm đêm canh nhiệt bếp rất chuẩn, để tôi thử xem.',
      'Độ nóng của nước dùng và độ vàng giòn của món nướng là thước đo người đứng bếp.'
    ],
    happyLines: [
      'Tuyệt hảo! Canh đúng điểm chín vàng giòn không sai một nhịp!',
      'Tiệm nhỏ mà tâm huyết lớn, tôi nhất định sẽ giới thiệu trên tạp chí ẩm thực đêm.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Ông Kenji ghi tên quán vào sổ tay "10 Quán Đêm Đáng Ghé Nhất Châu Á".' },
      { visitsRequired: 8, memoryNote: 'Ông Kenji truyền lại bí quyết canh độ lửa vỉ than hồng giữ trọn vị ngọt thịt.' }
    ]
  },
  {
    id: 'streamer_miu',
    name: 'Miu Food Vlogger',
    roleTitle: 'Nhà sáng tạo video ASMR đêm',
    assetKey: 'cust_streamer_miu',
    coatColor: '#be185d',
    accentColor: '#fbcfe8',
    hairColor: '#4c1d95',
    basePatienceSec: 46,
    favoriteStation: 'drink',
    favoriteDishLabel: 'Soda Việt Quất Hai Tầng • Trân Châu Đen',
    greetings: [
      'Mọi người trên kênh khen quán mình lên hình lung linh lắm, cho Miu gọi Combo quay clip nha!',
      'Tiếng xèo xèo với khói bay lên nhìn mê chữ ê kéo dài luôn á!'
    ],
    happyLines: [
      'Trời ơi lên hình đẹp xuất sắc mà vị còn đỉnh hơn! Clip này chắc chắn triệu view!',
      'Cảm ơn chủ quán nha, fan của Miu đang hỏi địa chỉ ầm ầm kìa!'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Video ASMR quay góc bếp quán bạn của Miu thu hút hàng nghìn khách mới.' },
      { visitsRequired: 8, memoryNote: 'Miu quay hẳn tập đặc biệt "Đêm Mưa Ấm Bụng" tôn vinh 4 trạm bếp của tiệm.' }
    ]
  }
];
