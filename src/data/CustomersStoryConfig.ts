import type { CustomerProfileDef } from '../types/game.ts';

export const CUSTOMERS_STORY_CONFIG: readonly CustomerProfileDef[] = [
  {
    id: 'guard_minh',
    name: 'Chú Minh',
    roleTitle: 'Bảo vệ chung cư cuối hẻm',
    assetKey: 'cust_guard_minh',
    coatColor: '#1e3a5f',
    accentColor: '#93c5fd',
    hairColor: '#475569',
    basePatienceSec: 54,
    favoriteStation: 'noodle',
    favoriteDishLabel: 'Phở nước trong',
    greetings: [
      'Cho chú ngồi nhờ tới giờ giao ca nhé.',
      'Chú gửi cái nón ở đây một chút.'
    ],
    happyLines: [
      'Ăn miếng đầu là người ấm hẳn.',
      'Rồi, chú đủ sức trực tới sáng.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Có con gái học trên thành phố.' },
      { visitsRequired: 8, memoryNote: 'Áo mưa luôn để ngoài cửa cho sàn khỏi ướt.' }
    ]
  },
  {
    id: 'student_linh',
    name: 'Linh',
    roleTitle: 'Sinh viên mỹ thuật',
    assetKey: 'cust_student_linh',
    coatColor: '#b48a64',
    accentColor: '#fde68a',
    hairColor: '#292524',
    basePatienceSec: 50,
    favoriteStation: 'noodle',
    favoriteDishLabel: 'Ramen nước miso',
    greetings: [
      'Em để ống tranh dưới ghế được không?',
      'Góc này nhìn ra hẻm đẹp ghê.'
    ],
    happyLines: [
      'Em vẽ cái tô này vào sổ được không?',
      'No rồi, giờ mới nghĩ ra màu để tô.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Lần nào cũng ngồi chỗ sáng nhất.' },
      { visitsRequired: 8, memoryNote: 'Góc bàn có vết chì. Chắc chắn của Linh.' }
    ]
  },
  {
    id: 'driver_tuan',
    name: 'Anh Tuấn',
    roleTitle: 'Chạy xe giao hàng đêm',
    assetKey: 'cust_driver_tuan',
    coatColor: '#047857',
    accentColor: '#6ee7b7',
    hairColor: '#1c1917',
    basePatienceSec: 45,
    favoriteStation: 'grill',
    favoriteDishLabel: 'Thịt xiên mật ong',
    greetings: [
      'Anh vừa giao xong chuyến cuối.',
      'Cho anh ngồi chỗ nhìn được xe nha.'
    ],
    happyLines: [
      'Đúng cái vị hồi nhỏ anh hay ăn.',
      'Bữa nào anh dẫn thằng nhỏ lên ăn.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Phải ngồi chỗ nhìn thấy xe.' },
      { visitsRequired: 8, memoryNote: 'Hay chỉ đường cho khách lạc vô hẻm mình.' }
    ]
  },
  {
    id: 'musician_khoa',
    name: 'Anh Khoa',
    roleTitle: 'Đàn ở phòng trà',
    assetKey: 'cust_musician_khoa',
    coatColor: '#312e81',
    accentColor: '#c7d2fe',
    hairColor: '#1e1b4b',
    basePatienceSec: 52,
    favoriteStation: 'drink',
    favoriteDishLabel: 'Trà đào thêm đào miếng',
    greetings: [
      'Anh mới đàn xong suất cuối.',
      'Gửi cây đàn sát vách giùm anh nha.'
    ],
    happyLines: [
      'Anh ăn hết lúc nào không hay.',
      'Bữa sau anh đàn tặng quán một bài.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Cây đàn được ngồi riêng một ghế.' },
      { visitsRequired: 8, memoryNote: 'Đợi món là gõ nhịp xuống bàn.' }
    ]
  },
  {
    id: 'grandma_sau',
    name: 'Bà Sáu',
    roleTitle: 'Nhà trong hẻm',
    assetKey: 'cust_grandma_sau',
    coatColor: '#7c2d12',
    accentColor: '#fed7aa',
    hairColor: '#cbd5e1',
    basePatienceSec: 58,
    favoriteStation: 'noodle',
    favoriteDishLabel: 'Miến nước trong',
    greetings: [
      'Bà chưa buồn ngủ, ghé coi con bán.',
      'Ngồi đây nghe mưa cũng vui.'
    ],
    happyLines: [
      'Nêm vừa lắm, khỏi thêm gì nữa.',
      'Bà về nha, lát nhớ đóng cửa sau.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Ăn xong tự xếp tô rồi mới về.' },
      { visitsRequired: 8, memoryNote: 'Ai đi ngang bà cũng biết tên.' }
    ]
  },
  {
    id: 'office_ha',
    name: 'Chị Hà',
    roleTitle: 'Kiểm toán, hay về trễ',
    assetKey: 'cust_office_ha',
    coatColor: '#9a3412',
    accentColor: '#fdba74',
    hairColor: '#27272a',
    basePatienceSec: 44,
    favoriteStation: 'fryer',
    favoriteDishLabel: 'Há cảo chua ngọt',
    greetings: [
      'Chị còn nguyên cái laptop trong túi đây.',
      'Đói từ sáu giờ tới giờ.'
    ],
    happyLines: [
      'Giờ chị mới thấy hết nhức đầu.',
      'Ăn xong mới nhớ là mình đói.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Coi hóa đơn hai lần. Quen nghề.' },
      { visitsRequired: 8, memoryNote: 'Dạo này cười nhiều hơn hồi mới tới.' }
    ]
  },
  {
    id: 'chef_kenji',
    name: 'Ông Kenji',
    roleTitle: 'Đầu bếp về hưu',
    assetKey: 'cust_chef_kenji',
    coatColor: '#374151',
    accentColor: '#e5e7eb',
    hairColor: '#6b7280',
    basePatienceSec: 42,
    favoriteStation: 'grill',
    favoriteDishLabel: 'Bò cuộn nấm bơ tỏi',
    greetings: [
      'Tôi ngồi gần bếp được không?',
      'Mùi thơm bay ra tận đầu hẻm.'
    ],
    happyLines: [
      'Lửa vừa đẹp.',
      'Tôi nghe tiếng chảo là biết ngon rồi.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Thích ngồi gần bếp nhất.' },
      { visitsRequired: 8, memoryNote: 'Gật đầu một cái là khen dữ lắm rồi.' }
    ]
  },
  {
    id: 'streamer_miu',
    name: 'Miu',
    roleTitle: 'Quay video đồ ăn đêm',
    assetKey: 'cust_streamer_miu',
    coatColor: '#be185d',
    accentColor: '#fbcfe8',
    hairColor: '#4c1d95',
    basePatienceSec: 46,
    favoriteStation: 'drink',
    favoriteDishLabel: 'Soda việt quất trân châu',
    greetings: [
      'Em quay mỗi cái bàn thôi nha.',
      'Em vừa đi bộ hết con hẻm luôn.'
    ],
    happyLines: [
      'Khoan, để em chụp một tấm đã.',
      'Ăn hết rồi mới nhớ chưa chụp hình.'
    ],
    storyMilestones: [
      { visitsRequired: 3, memoryNote: 'Món còn nóng là quên quay.' },
      { visitsRequired: 8, memoryNote: 'Hỏi từng người coi có ngại lên hình không.' }
    ]
  }
];
