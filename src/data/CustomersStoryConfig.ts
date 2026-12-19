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
      'Cho chú ngồi nhờ tới giờ giao ca nhé.',
      'Chú gửi cái nón ở đây một chút.'
    ],
    happyLines: [
      'Ăn miếng đầu là người ấm hẳn.',
      'Rồi, chú đủ sức trực tới sáng.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Chú Minh kể con gái chú vừa đỗ học bổng đại học trên thành phố.' },
      { visitsRequired: 8, memoryNote: 'Chú tặng quán chiếc đèn pin dự phòng cho hôm mưa bão cúp điện.' }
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
      'Em để ống tranh dưới ghế được không?',
      'Góc này nhìn ra hẻm đẹp ghê.'
    ],
    happyLines: [
      'Em vẽ cái tô này vào sổ được không?',
      'No rồi, giờ mới nghĩ ra màu để tô.'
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
      'Anh vừa trả khách ở sân bay.',
      'Cho anh ngồi chỗ nhìn được xe nha.'
    ],
    happyLines: [
      'Đúng cái vị hồi nhỏ anh hay ăn.',
      'Anh về kịp chúc sinh nhật thằng nhỏ rồi.'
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
      'Anh mới đàn xong suất cuối.',
      'Gửi cây đàn sát vách giùm anh nha.'
    ],
    happyLines: [
      'Anh ăn hết lúc nào không hay.',
      'Bữa sau anh đàn tặng quán một bài.'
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
      'Bà chưa buồn ngủ, ghé coi con bán.',
      'Ngồi đây nghe mưa cũng vui.'
    ],
    happyLines: [
      'Nêm vừa lắm, khỏi thêm gì nữa.',
      'Bà về nha, lát nhớ đóng cửa sau.'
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
      'Chị còn nguyên cái laptop trong túi đây.',
      'Hôm nay chị được về trước cả sếp.'
    ],
    happyLines: [
      'Giờ chị mới thấy hết nhức đầu.',
      'Thôi, tối nay khỏi mở máy nữa.'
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
      'Tôi ngồi gần bếp được không?',
      'Mùi thơm bay ra tận đầu hẻm.'
    ],
    happyLines: [
      'Độ lửa này vừa đẹp.',
      'Lần sau cho tôi xin chút bí quyết nhé.'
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
      'Em quay mỗi cái bàn thôi nha.',
      'Em vừa đi bộ hết con hẻm luôn.'
    ],
    happyLines: [
      'Khoan, để em chụp một tấm đã.',
      'Ăn hết rồi mới nhớ chưa chụp hình.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Video ASMR quay góc bếp quán bạn của Miu thu hút hàng nghìn khách mới.' },
      { visitsRequired: 8, memoryNote: 'Miu quay hẳn tập đặc biệt "Đêm Mưa Ấm Bụng" tôn vinh 4 trạm bếp của tiệm.' }
    ]
  }
];
