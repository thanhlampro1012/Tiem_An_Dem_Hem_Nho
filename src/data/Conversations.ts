import type { LanguageId } from '../types/game.ts';

/**
 * Trò chuyện với khách quen. Mỗi người có 4 lần kể, mở dần theo số lần ghé quán.
 * `recall[i]` là câu mở đầu nhắc lại lựa chọn i mà người chơi đã nói ở lần trước.
 */
export interface TalkPick {
  say: string;
  reply: string;
}

export interface TalkText {
  recall?: readonly string[];
  lines: readonly string[];
  picks: readonly TalkPick[];
  diary: string;
}

export type TalkSound = 'clap' | 'guitar' | 'none';

export interface TalkBeat {
  visit: number;
  sound: TalkSound;
  vi: TalkText;
  en: TalkText;
}

export interface KeepsakeDef {
  customerId: string;
  vi: { name: string; note: string };
  en: { name: string; note: string };
}

export const TALK_BEATS_PER_GUEST = 4;
export const MAX_TALKS_PER_NIGHT = 3;

export const CONVERSATIONS: Record<string, readonly TalkBeat[]> = {
  guard_minh: [
    {
      visit: 1,
      sound: 'none',
      vi: {
        lines: [
          'Chú gác cái chung cư cuối hẻm. Một giờ sáng là im ru, nghe được cả tiếng tủ lạnh nhà người ta.',
          'Có cái quán sáng đèn, chú đỡ thấy mình thức một mình.'
        ],
        picks: [
          { say: 'Chú cứ ghé, cháu thức tới hai giờ.', reply: 'Vậy là hai chú cháu mình canh cái hẻm này.' },
          { say: 'Chú gác một mình có sợ không?', reply: 'Sợ gì. Sợ nhất là buồn ngủ.' }
        ],
        diary: 'Chú Minh gác chung cư cuối hẻm. Chú nói quán còn sáng đèn thì đỡ thấy thức một mình.'
      },
      en: {
        lines: [
          'I guard the apartment block at the end of the alley. By one in the morning it is so quiet I can hear other people’s fridges.',
          'With your place still lit, I feel less like the only one awake.'
        ],
        picks: [
          { say: 'Come by any time. I’m up till two.', reply: 'Then it’s the two of us keeping an eye on this alley.' },
          { say: 'Isn’t it scary, being on your own?', reply: 'Scary? The only thing I’m scared of is falling asleep.' }
        ],
        diary: 'Minh guards the block at the end of the alley. He says a lit shop makes the night less lonely.'
      }
    },
    {
      visit: 3,
      sound: 'none',
      vi: {
        lines: [
          'Con gái chú học trên thành phố. Nó mới nhắn là được học bổng.',
          'Chú đọc tin nhắn mấy lần rồi, mà chưa biết trả lời sao cho hay.'
        ],
        picks: [
          { say: 'Chú nhắn “Ba mừng lắm” là được rồi.', reply: 'Ba chữ thôi hả? Ừ… chắc vậy là đủ.' },
          { say: 'Chú gọi luôn đi, sinh viên giờ này còn thức.', reply: 'Gọi hả? Chú ngại. Thôi, lát ra đầu hẻm chú gọi.' }
        ],
        diary: 'Con gái chú Minh được học bổng. Chú cầm điện thoại cả buổi mà chưa biết nhắn gì.'
      },
      en: {
        lines: [
          'My daughter studies in the city. She just texted that she got a scholarship.',
          'I’ve read it five times and still don’t know what to write back.'
        ],
        picks: [
          { say: 'Just write “Dad is so happy.”', reply: 'That’s all? …Yes. I suppose that is enough.' },
          { say: 'Call her. Students are still up at this hour.', reply: 'Call? I’m shy. All right, I’ll do it from the end of the alley.' }
        ],
        diary: 'Minh’s daughter got a scholarship. He held his phone all evening, not knowing what to write.'
      }
    },
    {
      visit: 6,
      sound: 'none',
      vi: {
        recall: [
          'Bữa trước chú nhắn đúng ba chữ đó. Nó thả tim liền.',
          'Bữa trước chú gọi thiệt. Hai cha con nói chuyện gần một tiếng.'
        ],
        lines: [
          'Nó hỏi ba ăn tối chưa. Chú nói ăn rồi, ăn ở quán cháu.',
          'Nó dặn chú bớt ăn mì gói. Nó la y như má nó.'
        ],
        picks: [
          { say: 'Vậy là chú bị la rồi đó.', reply: 'Ừ. Mà nghe la cũng vui.' },
          { say: 'Bạn ấy về thì chú dẫn qua đây nha.', reply: 'Nó về là chú dẫn qua liền. Cháu để dành cho chú một cái bàn.' }
        ],
        diary: 'Con gái chú Minh dặn ba bớt ăn mì gói. Chú kể mà cười suốt.'
      },
      en: {
        recall: [
          'I sent exactly those words. She put a heart on it right away.',
          'I really did call her. We talked for almost an hour.'
        ],
        lines: [
          'She asked if I’d had dinner. I said yes, at your place.',
          'She told me to stop living on instant noodles. She scolds just like her mother.'
        ],
        picks: [
          { say: 'So you got told off.', reply: 'I did. It was nice to hear.' },
          { say: 'Bring her here when she visits.', reply: 'The day she’s back, I will. Save us a table.' }
        ],
        diary: 'Minh’s daughter told him off for eating instant noodles. He couldn’t stop smiling about it.'
      }
    },
    {
      visit: 11,
      sound: 'none',
      vi: {
        lines: [
          'Chú sắp đổi qua ca ngày. Mắt chú kém rồi, con nhỏ nó bắt.',
          'Cái đèn pin này chú xài chín năm. Cháu giữ đi, bữa nào cúp điện còn có mà soi.'
        ],
        picks: [
          { say: 'Cháu treo ngay chỗ cửa.', reply: 'Ừ. Chú đi ngang, ngó vô thấy nó là được.' },
          { say: 'Đổi ca rồi chú còn ghé không?', reply: 'Ghé chứ. Lâu lâu chú cũng phải thức khuya một bữa.' }
        ],
        diary: 'Chú Minh để lại cho quán cái đèn pin chú xài chín năm nay.'
      },
      en: {
        lines: [
          'I’m moving to the day shift. My eyes aren’t what they were, and my girl insists.',
          'I’ve carried this torch for nine years. You keep it, for when the power goes out.'
        ],
        picks: [
          { say: 'I’ll hang it right by the door.', reply: 'Good. I’ll walk past, look in, and see it there.' },
          { say: 'Will you still come by?', reply: 'Of course. A man has to stay up late once in a while.' }
        ],
        diary: 'Minh left us the torch he has carried for nine years.'
      }
    }
  ],
  student_linh: [
    {
      visit: 1,
      sound: 'none',
      vi: {
        lines: [
          'Em học mỹ thuật, năm ba. Đồ án của em vẽ mấy con hẻm ban đêm.',
          'Phòng trọ em ở bốn người. Một giờ sáng mà bật đèn là bị liếc liền.'
        ],
        picks: [
          { say: 'Ngồi đây mà vẽ, mình không liếc đâu.', reply: 'Nói rồi nha. Em ngồi lì thiệt đó.' },
          { say: 'Vậy vẽ quán này chưa?', reply: 'Đang rình nè. Đừng đứng thẳng quá, nhìn mất tự nhiên.' }
        ],
        diary: 'Linh vẽ đồ án về mấy con hẻm ban đêm. Phòng trọ không cho bật đèn nên ra quán ngồi.'
      },
      en: {
        lines: [
          'I’m third year in art school. My project is about alleys at night.',
          'Four of us share one room. Turn on a lamp at one in the morning and you get glared at.'
        ],
        picks: [
          { say: 'Draw here. I won’t glare.', reply: 'You said it. I’m going to sit here for hours.' },
          { say: 'Have you drawn this place yet?', reply: 'I’m stalking it. Don’t stand so straight, it looks fake.' }
        ],
        diary: 'Linh is drawing alleys at night for school. No lights allowed in her room, so she sits here.'
      }
    },
    {
      visit: 3,
      sound: 'none',
      vi: {
        lines: [
          'Thầy coi bản phác rồi. Thầy nói đẹp, mà vắng như tranh bán nhà.',
          'Em tức quá trời. Đi bộ ba cây số mới chịu là thầy nói đúng.'
        ],
        picks: [
          { say: 'Vẽ mấy người ngồi đây đi.', reply: 'Vẽ lén được không? Nói ra là ai cũng hóp bụng lại.' },
          { say: 'Vắng cũng đẹp mà.', reply: 'Đẹp chứ. Mà hẻm này có bao giờ vắng đâu.' }
        ],
        diary: 'Thầy của Linh chê tranh vắng như tranh bán nhà. Linh giận, rồi chịu.'
      },
      en: {
        lines: [
          'My teacher saw the sketches. He said they’re pretty, and as empty as a property ad.',
          'I was furious. It took me three kilometres of walking to admit he’s right.'
        ],
        picks: [
          { say: 'Draw the people who sit here.', reply: 'Can I do it in secret? If I tell them, they all suck in their stomachs.' },
          { say: 'Empty can be beautiful too.', reply: 'It can. But this alley is never empty.' }
        ],
        diary: 'Linh’s teacher said her drawings look like property ads. She was angry, then agreed.'
      }
    },
    {
      visit: 6,
      sound: 'none',
      vi: {
        recall: [
          'Em vẽ lén được sáu người rồi. Chú Minh khó nhất, chú cứ nhúc nhích hoài.',
          'Em thêm người vô tranh rồi. Bắt đầu từ bà Sáu, bà ngồi yên nhất.'
        ],
        lines: ['Mai em nộp bài. Tay em run nãy giờ.'],
        picks: [
          { say: 'Tranh xong rồi mà. Ăn xong về ngủ đi.', reply: 'Ừ ha. Vẽ thêm nữa là hư.' },
          { say: 'Cho mình coi trước một tấm được không?', reply: 'Nè. Cái người đứng sau nồi nước là ai thì tự đoán nha.' }
        ],
        diary: 'Mai Linh nộp đồ án. Trong tranh có cả người đứng sau nồi nước lèo.'
      },
      en: {
        recall: [
          'I’ve secretly drawn six people. Minh is the hardest, he won’t keep still.',
          'I put people in. I started with Mrs Sáu, she sits the stillest.'
        ],
        lines: ['I hand it in tomorrow. My hands have been shaking all evening.'],
        picks: [
          { say: 'It’s finished. Eat, then go to sleep.', reply: 'You’re right. One more line and I’ll ruin it.' },
          { say: 'Can I see one first?', reply: 'Here. Guess who’s standing behind the stock pot.' }
        ],
        diary: 'Linh hands in her project tomorrow. The person behind the stock pot looks familiar.'
      }
    },
    {
      visit: 11,
      sound: 'none',
      vi: {
        lines: [
          'Em được điểm cao nhất lớp! Thầy đứng coi lâu lắm, rồi hỏi quán này ở đâu.',
          'Tấm này em vẽ riêng cho quán. Khung em xin của tiệm ảnh đầu hẻm.'
        ],
        picks: [
          { say: 'Treo chỗ nào giờ ta?', reply: 'Chỗ nào có đèn. Tranh đêm mà không có đèn thì uổng.' },
          { say: 'Ký tên đi, sau này có giá.', reply: 'Ký rồi, góc dưới đó. Mà đem bán là em giận.' }
        ],
        diary: 'Linh tặng quán bức tranh vẽ mái hiên. Điểm cao nhất lớp.'
      },
      en: {
        lines: [
          'I got the top mark in my class! My teacher looked for a long time, then asked where this shop is.',
          'This one I drew just for you. The frame is from the photo studio up the alley.'
        ],
        picks: [
          { say: 'Where should it go?', reply: 'Under a light. A night drawing without a lamp is a waste.' },
          { say: 'Sign it. It’ll be worth something one day.', reply: 'Already did, bottom corner. Sell it and I’ll be cross.' }
        ],
        diary: 'Linh gave us her drawing of our awning. Top mark in her class.'
      }
    }
  ],
  driver_tuan: [
    {
      visit: 1,
      sound: 'none',
      vi: {
        lines: [
          'Nay anh chạy hai mươi bảy cuốc. Cuốc cuối giao cái bánh sinh nhật, run tay muốn chết.',
          'Vợ con anh ở quê. Tối nào cũng gọi, mà toàn trúng lúc anh đang chạy.'
        ],
        picks: [
          { say: 'Mai anh ghé sớm, ngồi đây gọi cho yên.', reply: 'Ờ. Để mai anh canh trước giờ nó ngủ.' },
          { say: 'Bé nhà anh mấy tuổi rồi?', reply: 'Sáu tuổi. Mê xe hơn mê ba nó.' }
        ],
        diary: 'Anh Tuấn chạy hai mươi bảy cuốc một ngày. Vợ con anh ở quê.'
      },
      en: {
        lines: [
          'Twenty-seven deliveries today. The last one was a birthday cake. My hands were shaking.',
          'My wife and boy live back home. They call every night, always while I’m riding.'
        ],
        picks: [
          { say: 'Come early tomorrow and call from here.', reply: 'Good idea. I’ll catch him before bedtime.' },
          { say: 'How old is your boy?', reply: 'Six. He loves motorbikes more than his dad.' }
        ],
        diary: 'Tuấn does twenty-seven deliveries a day. His wife and son live back home.'
      }
    },
    {
      visit: 3,
      sound: 'none',
      vi: {
        lines: [
          'Anh đang để dành tiền. Vợ anh biết sửa xe, sửa giỏi hơn anh.',
          'Có cái mặt bằng gần chợ quê, người ta cho thuê rẻ. Mà bỏ chạy xe thì anh sợ.'
        ],
        picks: [
          { say: 'Anh sợ gì vậy?', reply: 'Sợ mở ra không ai tới. Chạy xe thì bữa nào có tiền bữa đó.' },
          { say: 'Chị giỏi thì chị làm chủ, anh phụ.', reply: 'Nghe em nói anh thấy mình hơi thừa. Mà đúng.' }
        ],
        diary: 'Anh Tuấn muốn mở tiệm sửa xe ở quê cho vợ. Anh vẫn còn sợ.'
      },
      en: {
        lines: [
          'I’m saving up. My wife fixes motorbikes, and she’s better at it than me.',
          'There’s a cheap spot near the market back home. But giving up the road scares me.'
        ],
        picks: [
          { say: 'What are you afraid of?', reply: 'That we open and nobody comes. On the bike, a day’s work is a day’s pay.' },
          { say: 'If she’s better, let her be the boss.', reply: 'You make me sound useless. You’re also right.' }
        ],
        diary: 'Tuấn wants to open a repair shop back home for his wife. He’s still scared.'
      }
    },
    {
      visit: 6,
      sound: 'none',
      vi: {
        recall: [
          'Bữa em hỏi anh sợ gì, anh đem hỏi lại vợ. Bả nói sợ thì mở nhỏ thôi.',
          'Anh kể vợ nghe câu của em. Bả cười quá trời, nói để bả làm chủ.'
        ],
        lines: ['Đặt cọc mặt bằng rồi. Giờ còn thiếu cái bảng hiệu.', 'Em đặt tên giùm anh coi.'],
        picks: [
          { say: '“Sửa Xe Chị Tuấn”.', reply: 'Ha ha! Vợ anh tên Hoa. Mà để vậy cho người ta tò mò.' },
          { say: 'Lấy tên thằng nhỏ đi anh.', reply: '“Sửa Xe Bin”. Ờ, ngắn, dễ sơn. Chốt.' }
        ],
        diary: 'Anh Tuấn đặt cọc mặt bằng rồi. Mình được đặt tên tiệm.'
      },
      en: {
        recall: [
          'You asked what I was afraid of, so I asked my wife. She said, then start small.',
          'I told my wife what you said. She laughed and said fine, she’ll be the boss.'
        ],
        lines: ['The deposit is paid. All we need now is a sign.', 'You name it for me.'],
        picks: [
          { say: '“Mrs Tuấn’s Repairs.”', reply: 'Ha! Her name is Hoa. Let’s keep it, people will wonder.' },
          { say: 'Use your boy’s name.', reply: '“Bin’s Repairs.” Short, easy to paint. Done.' }
        ],
        diary: 'Tuấn paid the deposit. I got to name the shop.'
      }
    },
    {
      visit: 11,
      sound: 'none',
      vi: {
        recall: [
          'Bảng hiệu sơn xong rồi. “Sửa Xe Chị Tuấn” thiệt. Cả chợ hỏi Tuấn là ai.',
          'Bảng hiệu sơn xong rồi. “Sửa Xe Bin”. Thằng nhỏ đứng canh, không cho ai dựa vô.'
        ],
        lines: [
          'Giờ anh chạy nửa tháng trên này, nửa tháng về phụ vợ.',
          'Thằng nhỏ gửi quán cái xe này. Nó nói để ở chỗ ba hay ăn cho ba đỡ nhớ.'
        ],
        picks: [
          { say: 'Cảm ơn bé giùm em. Em để trên kệ.', reply: 'Nó mà biết là nó khoe cả xóm.' },
          { say: 'Bữa nào dẫn bé lên đây nha anh.', reply: 'Hè này. Nó đòi ngồi đúng cái ghế ba ngồi.' }
        ],
        diary: 'Tiệm sửa xe của nhà anh Tuấn mở rồi. Bé gửi quán chiếc xe máy đồ chơi.'
      },
      en: {
        recall: [
          'The sign is up. It really says “Mrs Tuấn’s Repairs.” The whole market asks who Tuấn is.',
          'The sign is up. “Bin’s Repairs.” He stands guard so nobody leans on it.'
        ],
        lines: [
          'I ride here half the month now, and help her the other half.',
          'My boy sent you this bike. He said to keep it where Dad eats, so Dad won’t miss him so much.'
        ],
        picks: [
          { say: 'Thank him for me. It’s going on the shelf.', reply: 'When he hears that, the whole street will know.' },
          { say: 'Bring him here some time.', reply: 'This summer. He wants to sit on the exact stool I sit on.' }
        ],
        diary: 'The repair shop is open. Tuấn’s boy sent us his toy motorbike.'
      }
    }
  ],
  musician_khoa: [
    {
      visit: 1,
      sound: 'none',
      vi: {
        lines: [
          'Tối nay phòng trà có chín người. Hai người là nhân viên.',
          'Anh đàn toàn bài người ta yêu cầu. Bài của anh thì chưa ai yêu cầu.'
        ],
        picks: [
          { say: 'Vậy em yêu cầu. Bữa nào đàn ở đây nha.', reply: 'Chưa nghe mà dám yêu cầu hả? Gan đó.' },
          { say: 'Chín người cũng là chín người.', reply: 'Ừ. Có một ông ngủ gật, mà ngủ đúng nhịp.' }
        ],
        diary: 'Anh Khoa đàn ở phòng trà, tối nay có chín người nghe. Chưa ai xin bài của anh.'
      },
      en: {
        lines: [
          'Nine people at the lounge tonight. Two of them were staff.',
          'I play whatever people request. Nobody has ever requested one of mine.'
        ],
        picks: [
          { say: 'Then I’m requesting one. Play it here some night.', reply: 'You haven’t even heard it. Brave.' },
          { say: 'Nine people is still nine people.', reply: 'True. One man dozed off, but he nodded in time.' }
        ],
        diary: 'Khoa plays at a lounge. Nine people tonight. No one has asked for his own songs yet.'
      }
    },
    {
      visit: 3,
      sound: 'none',
      vi: {
        lines: [
          'Anh đang viết một bài. Kẹt đúng chỗ điệp khúc cả tuần nay.',
          'Mở đầu là cái hẻm, mưa, rồi cái đèn vàng. Rồi… hết.'
        ],
        picks: [
          { say: 'Rồi có người bước vô quán.', reply: 'Khoan. Để anh ghi lại. Có khăn giấy không?' },
          { say: 'Rồi tắt đèn, đi ngủ.', reply: 'Ha. Vậy thành bài hát ru. Mà… cũng được đó chứ.' }
        ],
        diary: 'Anh Khoa viết bài hát kẹt chỗ điệp khúc. Mình góp một câu.'
      },
      en: {
        lines: [
          'I’m writing a song. Stuck on the chorus for a week.',
          'It starts with the alley, the rain, the yellow lamp. And then… nothing.'
        ],
        picks: [
          { say: 'Then someone walks into the shop.', reply: 'Wait. Let me write that down. Do you have a napkin?' },
          { say: 'Then the light goes off and everyone sleeps.', reply: 'Ha. That makes it a lullaby. Actually… not bad.' }
        ],
        diary: 'Khoa is stuck on a chorus. I gave him a line.'
      }
    },
    {
      visit: 6,
      sound: 'none',
      vi: {
        recall: [
          'Bài đó có người bước vô quán rồi. Nhờ tờ khăn giấy bữa trước.',
          'Anh giữ câu tắt đèn của em. Để ở cuối bài.'
        ],
        lines: ['Hôm qua anh hát thử. Có cô kia hỏi bài này của ai.', 'Anh nói của anh, mà cô không tin.'],
        picks: [
          { say: 'Không tin tức là hay đó anh.', reply: 'Ừ. Lần đầu có người khen anh kiểu đó.' },
          { say: 'Rồi anh có hát lại không?', reply: 'Hát lại hai lần. Lần ba người ta đóng cửa.' }
        ],
        diary: 'Anh Khoa hát thử bài mới. Có người không tin là của anh, vậy là hay rồi.'
      },
      en: {
        recall: [
          'Someone walks into the shop now. Thanks to that napkin.',
          'I kept your line about the light going off. It ends the song.'
        ],
        lines: ['I tried it out last night. A woman asked whose song it was.', 'I said mine. She didn’t believe me.'],
        picks: [
          { say: 'If she didn’t believe it, it must be good.', reply: 'I suppose so. Nobody has praised me like that before.' },
          { say: 'Did you play it again?', reply: 'Twice. The third time they were closing up.' }
        ],
        diary: 'Khoa tried out the new song. Someone didn’t believe it was his, so it must be good.'
      }
    },
    {
      visit: 11,
      sound: 'guitar',
      vi: {
        lines: [
          'Bài đó nửa triệu người nghe rồi. Anh đọc bình luận cả đêm, gặp câu chê thì cất máy.',
          'Tờ này là bản chép tay đầu tiên. Chỗ điệp khúc dính nước lèo, nước lèo quán em đó.'
        ],
        picks: [
          { say: 'Để em đóng khung.', reply: 'Đừng lau vết nước lèo nha. Chỗ đó là chỗ hay nhất.' },
          { say: 'Nổi rồi anh còn ghé không?', reply: 'Nổi thì cũng phải ăn. Với lại chỗ khác không có cái bàn này.' }
        ],
        diary: 'Anh Khoa tặng quán tờ chép tay bài “Đèn Vàng Cuối Hẻm”, còn dính nước lèo.'
      },
      en: {
        lines: [
          'Half a million people have heard it now. I read comments all night, until I hit a mean one.',
          'This is the first handwritten copy. There’s broth on the chorus. Your broth.'
        ],
        picks: [
          { say: 'I’ll have it framed.', reply: 'Don’t clean the stain. That’s the best part.' },
          { say: 'You’re famous now. Will you still come?', reply: 'Famous people eat too. And nowhere else has this table.' }
        ],
        diary: 'Khoa gave us the handwritten sheet of “Yellow Lamp at the End of the Alley”, broth stain and all.'
      }
    }
  ],
  grandma_sau: [
    {
      visit: 1,
      sound: 'none',
      vi: {
        lines: [
          'Hồi trước, ngay chỗ này là xe hủ tiếu gõ của ông nhà bà.',
          'Ổng đẩy xe, bà đi trước gõ. Cốc cốc, cốc. Cả xóm nghe là biết ổng tới.'
        ],
        picks: [
          { say: 'Vậy bà là tiền bối của con rồi.', reply: 'Tiền bối gì. Bà gõ thôi, ổng nấu.' },
          { say: 'Hủ tiếu ông nấu ngon không bà?', reply: 'Mặn. Mà bà không có nói cho ổng biết.' }
        ],
        diary: 'Bà Sáu kể ngay chỗ quán này hồi xưa là xe hủ tiếu gõ của ông.'
      },
      en: {
        lines: [
          'Years ago, my husband’s noodle cart stood right here.',
          'He pushed, I walked ahead and tapped. Tock tock, tock. The whole lane knew he was coming.'
        ],
        picks: [
          { say: 'So you were here long before me.', reply: 'I only did the tapping, dear. He did the cooking.' },
          { say: 'Were his noodles good?', reply: 'Too salty. I never told him.' }
        ],
        diary: 'Mrs Sáu says her husband’s noodle cart used to stand right where our shop is.'
      }
    },
    {
      visit: 3,
      sound: 'none',
      vi: {
        lines: [
          'Nước lèo con trong, mà thiếu chút hậu.',
          'Nướng củ hành cho cháy sém rồi thả vô. Đừng lột vỏ, vỏ nó mới thơm.'
        ],
        picks: [
          { say: 'Con làm thử liền.', reply: 'Từ từ. Lửa nhỏ thôi. Nấu ăn mà hấp tấp là đổ hết.' },
          { say: 'Bí quyết của ông hả bà?', reply: 'Của bà. Ổng mà có bí quyết thì đâu có mặn.' }
        ],
        diary: 'Bà Sáu dạy nướng củ hành còn vỏ rồi thả vô nồi nước lèo.'
      },
      en: {
        lines: [
          'Your broth is clear, but it ends too soon.',
          'Char an onion and drop it in. Leave the skin on, that’s where the smell is.'
        ],
        picks: [
          { say: 'I’ll try it right now.', reply: 'Slowly. Low fire. Cook in a hurry and you’ll pour it all away.' },
          { say: 'Was that your husband’s secret?', reply: 'Mine. If he’d had secrets it wouldn’t have been so salty.' }
        ],
        diary: 'Mrs Sáu taught me to char an onion, skin on, for the broth.'
      }
    },
    {
      visit: 6,
      sound: 'none',
      vi: {
        recall: [
          'Bữa nay nước lèo khác rồi. Con có bỏ hành nướng.',
          'Bữa nay nước lèo được rồi đó. Ổng mà nếm chắc ổng ganh.'
        ],
        lines: [
          'Con mèo tam thể hay lảng vảng chỗ này là mèo nhà bà.',
          'Nó đi tối, sáng về. Bà biết nó ở đâu nên bà không kiếm.'
        ],
        picks: [
          { say: 'Bà cho con nuôi chung nha.', reply: 'Nó chọn rồi, bà đâu có cho.' },
          { say: 'Nó tên gì vậy bà?', reply: 'Tên Mướp. Mèo tam thể mà tên Mướp, ai nghe cũng cười. Ổng đặt đó.' }
        ],
        diary: 'Con mèo tam thể trước quán là mèo nhà bà Sáu.'
      },
      en: {
        recall: [
          'The broth is different tonight. You used the onion.',
          'The broth is right tonight. He would have been jealous.'
        ],
        lines: [
          'That calico cat hanging around here is mine.',
          'Out in the evening, home by morning. I know where she goes, so I don’t go looking.'
        ],
        picks: [
          { say: 'Can we share her?', reply: 'She’s already decided. It was never up to me.' },
          { say: 'What’s her name?', reply: 'Tabby. A calico called Tabby. He named her, and people still laugh.' }
        ],
        diary: 'The calico cat outside belongs to Mrs Sáu.'
      }
    },
    {
      visit: 11,
      sound: 'clap',
      vi: {
        lines: [
          'Bà dọn tủ, thấy cái này. Hai thanh tre, tiếng còn giòn lắm.',
          'Cất trong tủ thì nó im luôn. Để ở đây, bữa nào vắng khách con gõ thử.'
        ],
        picks: [
          { say: 'Con sợ con gõ sai nhịp.', reply: 'Cốc cốc, cốc. Sai thì gõ lại. Có ai bắt bẻ đâu.' },
          { say: 'Bà gõ cho con nghe một lần đi.', reply: 'Cốc cốc… cốc. Đó. Nghe là thấy ổng đẩy xe tới.' }
        ],
        diary: 'Bà Sáu đưa quán hai thanh tre gõ hủ tiếu của ông bà. Nghe một lần mà nhớ hoài.'
      },
      en: {
        lines: [
          'I was clearing a cupboard and found these. Two bamboo sticks. Still crisp.',
          'In a cupboard they’d stay silent for good. Keep them here, and tap when it’s quiet.'
        ],
        picks: [
          { say: 'I’m afraid I’ll get the rhythm wrong.', reply: 'Tock tock, tock. If it’s wrong, do it again. Who’s going to complain?' },
          { say: 'Would you play it once for me?', reply: 'Tock tock… tock. There. I can see him pushing the cart.' }
        ],
        diary: 'Mrs Sáu gave us the bamboo sticks from their noodle cart. I heard them once and can’t forget.'
      }
    }
  ],
  office_ha: [
    {
      visit: 1,
      sound: 'none',
      vi: {
        lines: [
          'Em biết chị ăn tối lúc mấy giờ không? Giờ này nè. Ba tháng nay.',
          'Chị nói hết quý này sẽ nghỉ. Nói được bốn quý rồi.'
        ],
        picks: [
          { say: 'Ít nhất thì bữa này nóng.', reply: 'Ừ. Bữa nóng đầu tiên trong tuần.' },
          { say: 'Vậy quý này nghỉ thiệt đi chị.', reply: 'Nghe giống đứa nhân viên của chị. Nó nói xong là nó nghỉ thiệt.' }
        ],
        diary: 'Chị Hà ăn tối lúc nửa đêm, ba tháng nay rồi.'
      },
      en: {
        lines: [
          'Do you know what time I have dinner? Now. For three months.',
          'I keep saying I’ll take leave after this quarter. That’s four quarters.'
        ],
        picks: [
          { say: 'At least this one is hot.', reply: 'It is. First hot meal this week.' },
          { say: 'Then really do it this time.', reply: 'You sound like someone on my team. She said that, and then she quit.' }
        ],
        diary: 'Hà has been eating dinner at midnight for three months.'
      }
    },
    {
      visit: 3,
      sound: 'none',
      vi: {
        lines: [
          'Nay chị tắt máy rồi mới qua đây. Tắt hẳn, không phải gập màn hình.',
          'Ngồi mà không biết làm gì với hai bàn tay luôn.'
        ],
        picks: [
          { say: 'Cầm đũa nè chị.', reply: 'Ờ ha. Đũa. Quên mất.' },
          { say: 'Vậy ngồi nghe mưa đi chị.', reply: '…Lâu rồi chị không để ý là mưa có tiếng.' }
        ],
        diary: 'Chị Hà tắt máy tính trước khi qua quán. Lần đầu tiên.'
      },
      en: {
        lines: [
          'I shut my laptop down before coming. Properly, not just closed the lid.',
          'Now I’m sitting here with no idea what to do with my hands.'
        ],
        picks: [
          { say: 'Chopsticks. Right there.', reply: 'Oh. Chopsticks. I forgot.' },
          { say: 'Then just listen to the rain.', reply: '…It’s been a while since I noticed rain makes a sound.' }
        ],
        diary: 'Hà shut down her laptop before coming here. A first.'
      }
    },
    {
      visit: 6,
      sound: 'none',
      vi: {
        recall: [
          'Từ bữa cầm đũa tới giờ, chị tập được là đang ăn thì không coi mail.',
          'Từ bữa nghe mưa tới giờ, tối nào chị cũng mở cửa sổ một chút.'
        ],
        lines: ['Hôm nay sếp gọi lúc chín giờ tối. Chị không bắt máy.', 'Rồi… không có chuyện gì xảy ra hết. Em tin nổi không?'],
        picks: [
          { say: 'Tin chứ. Công ty vẫn còn đó mà.', reply: 'Còn nguyên. Chị thấy hơi quê.' },
          { say: 'Mai sếp hỏi thì sao chị?', reply: 'Thì chị nói đang ăn há cảo. Lý do chính đáng.' }
        ],
        diary: 'Sếp gọi lúc chín giờ tối, chị Hà không bắt máy. Trời không sập.'
      },
      en: {
        recall: [
          'Since the chopsticks, I’ve stopped reading email while I eat.',
          'Since that night with the rain, I leave the window open a little.'
        ],
        lines: ['My boss called at nine tonight. I didn’t pick up.', 'And then… nothing happened. Can you believe it?'],
        picks: [
          { say: 'I can. The company is still there.', reply: 'Completely intact. I feel a bit silly.' },
          { say: 'What will you say tomorrow?', reply: 'That I was eating dumplings. A valid reason.' }
        ],
        diary: 'Hà’s boss called at nine and she let it ring. The sky did not fall.'
      }
    },
    {
      visit: 11,
      sound: 'none',
      vi: {
        lines: [
          'Chị xin qua nhóm khác rồi. Năm giờ rưỡi về, lương ít hơn một chút.',
          'Dọn bàn làm việc, chị chỉ thấy có một thứ muốn giữ. Cái ly này. Cho quán đó.'
        ],
        picks: [
          { say: 'Chị giữ mà uống chứ.', reply: 'Chị mua ly mới rồi. Ly này quen thức khuya, để đây hợp hơn.' },
          { say: 'Hết tăng ca rồi chị còn ghé không?', reply: 'Còn. Mà từ giờ chị ghé vì đói, không phải vì mệt.' }
        ],
        diary: 'Chị Hà hết tăng ca rồi. Chị cho quán cái ly uống cà phê của chị.'
      },
      en: {
        lines: [
          'I moved to another team. Home by half past five, slightly less pay.',
          'Clearing my desk, I found one thing worth keeping. This mug. It’s yours.'
        ],
        picks: [
          { say: 'You should keep it.', reply: 'I bought a new one. This one is used to late nights. It belongs here.' },
          { say: 'No more overtime. Will you still come?', reply: 'Yes. But from now on because I’m hungry, not because I’m tired.' }
        ],
        diary: 'Hà is done with overtime. She gave us her old coffee mug.'
      }
    }
  ],
  chef_kenji: [
    {
      visit: 1,
      sound: 'none',
      vi: {
        lines: ['Tôi đứng bếp bốn mươi năm. Giờ tôi chỉ ngồi. Lạ lắm.', 'Đừng để ý tôi. Bạn cứ nấu, tôi nghe thôi.'],
        picks: [
          { say: 'Ông nghe được gì ạ?', reply: 'Nghe nước sôi. Bạn vớt sớm hai giây.' },
          { say: 'Có ông ngồi coi, run tay quá.', reply: 'Tốt. Hết run là bắt đầu làm ẩu.' }
        ],
        diary: 'Ông Kenji đứng bếp bốn mươi năm. Ông ngồi nghe mình nấu, nói mình vớt sớm hai giây.'
      },
      en: {
        lines: ['Forty years I stood in a kitchen. Now I only sit. It feels strange.', 'Don’t mind me. You cook, I’ll listen.'],
        picks: [
          { say: 'What do you hear?', reply: 'The water boiling. You lifted them two seconds early.' },
          { say: 'You’re making me nervous.', reply: 'Good. When you stop being nervous, you get careless.' }
        ],
        diary: 'Kenji cooked for forty years. He listened to me and said I was two seconds early.'
      }
    },
    {
      visit: 3,
      sound: 'none',
      vi: {
        lines: [
          'Tôi nghỉ không phải vì già. Một sáng thức dậy, tôi nếm không ra vị mặn nữa.',
          'Bác sĩ nói chuyện thường. Với người nấu ăn thì không thường.'
        ],
        picks: [
          { say: 'Vậy ông tới đây ăn gì ạ?', reply: 'Ăn cái nóng, cái giòn, cái mùi. Còn nhiều thứ lắm.' },
          { say: 'Để quán nêm, ông khỏi lo.', reply: 'Tôi không lo. Tôi ganh tỵ.' }
        ],
        diary: 'Ông Kenji nghỉ bếp vì không nếm ra vị mặn nữa. Ông nói nhẹ tênh.'
      },
      en: {
        lines: [
          'I didn’t stop because I got old. One morning I woke up and couldn’t taste salt.',
          'The doctor said it’s common. For a cook, it is not common.'
        ],
        picks: [
          { say: 'Then what do you come here to eat?', reply: 'The heat. The crunch. The smell. There’s a lot left.' },
          { say: 'I’ll do the seasoning. Don’t worry.', reply: 'I’m not worried. I’m jealous.' }
        ],
        diary: 'Kenji stopped cooking because he can no longer taste salt. He said it very lightly.'
      }
    },
    {
      visit: 6,
      sound: 'none',
      vi: {
        recall: [
          'Bạn hỏi tôi tới đây ăn gì. Tôi về nghĩ, viết ra được hai trang.',
          'Bữa trước tôi nói tôi ganh tỵ. Về nhà tôi cười mình cả buổi.'
        ],
        lines: [
          'Tôi dạy lại rồi. Ba đứa học trò, dạy ở bếp nhà tôi.',
          'Tôi bảo tụi nó nhắm mắt, nghe cái chảo. Tụi nó tưởng tôi điên.'
        ],
        picks: [
          { say: 'Bữa nào ông dẫn học trò qua đây.', reply: 'Cho tụi nó thấy một cái bếp đang sống hả? Được.' },
          { say: 'Mà nghe riết có ra không ông?', reply: 'Đứa nhỏ nhất nghe ra rồi. Nó khóc. Tôi giả bộ không thấy.' }
        ],
        diary: 'Ông Kenji nhận ba học trò. Bài đầu tiên là nhắm mắt nghe cái chảo.'
      },
      en: {
        recall: [
          'You asked what I come here to eat. I thought about it and filled two pages.',
          'Last time I said I was jealous. I laughed at myself all the way home.'
        ],
        lines: [
          'I’m teaching again. Three students, in my kitchen at home.',
          'I told them to close their eyes and listen to the pan. They think I’m mad.'
        ],
        picks: [
          { say: 'Bring them here some night.', reply: 'To see a kitchen that’s alive? All right.' },
          { say: 'Do they ever hear it?', reply: 'The youngest did. She cried. I pretended not to see.' }
        ],
        diary: 'Kenji has three students now. Lesson one: close your eyes and listen to the pan.'
      }
    },
    {
      visit: 11,
      sound: 'none',
      vi: {
        lines: [
          'Cây gắp than này tôi dùng từ hồi học nghề. Thầy tôi đưa, tôi chê nặng.',
          'Tôi định cho học trò. Nghĩ lại, nó nên ở chỗ nào đêm nào cũng có lửa.'
        ],
        picks: [
          { say: 'Nặng thiệt ông ơi.', reply: 'Ừ. Bốn mươi năm nữa bạn sẽ thấy nó nhẹ.' },
          { say: 'Cảm ơn thầy.', reply: 'Đừng gọi thầy. Gọi vậy là tôi phải chấm điểm.' }
        ],
        diary: 'Ông Kenji giao lại cây gắp than của thầy ông. Nặng thiệt.'
      },
      en: {
        lines: [
          'I’ve had these charcoal tongs since I was an apprentice. My teacher gave them to me. I complained they were heavy.',
          'I meant them for my students. Then I thought, they should be where there’s a fire every night.'
        ],
        picks: [
          { say: 'They really are heavy.', reply: 'Yes. In forty years they’ll feel light.' },
          { say: 'Thank you, teacher.', reply: 'Don’t call me that. Then I’d have to grade you.' }
        ],
        diary: 'Kenji passed on his teacher’s charcoal tongs. They really are heavy.'
      }
    }
  ],
  streamer_miu: [
    {
      visit: 1,
      sound: 'none',
      vi: {
        lines: ['Kênh em có hai trăm người coi. Má em chiếm ba tài khoản.', 'Em quay đồ ăn đêm. Người ta nói nghe em nhai dễ ngủ.'],
        picks: [
          { say: 'Đó là lời khen hả?', reply: 'Em cũng không biết nữa. Em nhận đại.' },
          { say: 'Sao chưa quay quán này?', reply: 'Chưa dám. Chỗ nào em thích em cũng sợ đông.' }
        ],
        diary: 'Kênh của Miu có hai trăm người coi, tính luôn ba tài khoản của má.'
      },
      en: {
        lines: ['My channel has two hundred viewers. Three of them are my mum.', 'I film late-night food. People say my chewing puts them to sleep.'],
        picks: [
          { say: 'Is that a compliment?', reply: 'I honestly don’t know. I’m taking it.' },
          { say: 'Why haven’t you filmed here?', reply: 'I don’t dare. When I love a place I’m scared it’ll get crowded.' }
        ],
        diary: 'Miu’s channel has two hundred viewers, counting her mum’s three accounts.'
      }
    },
    {
      visit: 3,
      sound: 'none',
      vi: {
        lines: ['Video bữa trước em lỡ quay dính tiếng mưa với tiếng chú Minh ngáp.', 'Vậy mà người ta coi lại đúng đoạn đó nhiều nhất.'],
        picks: [
          { say: 'Trả tiền bản quyền cho chú Minh đi.', reply: 'Em trả bằng trà đá rồi. Chú nói ngáp thêm được.' },
          { say: 'Chắc người ta cũng đang thức một mình.', reply: '…Ừ. Em chưa nghĩ tới chuyện đó.' }
        ],
        diary: 'Đoạn chú Minh ngáp là đoạn được coi nhiều nhất trên kênh của Miu.'
      },
      en: {
        lines: ['Last time my mic caught the rain, and Minh yawning.', 'That’s the part people replay the most.'],
        picks: [
          { say: 'You owe Minh royalties.', reply: 'I paid in iced tea. He offered to yawn some more.' },
          { say: 'Maybe they’re awake on their own too.', reply: '…Oh. I never thought of that.' }
        ],
        diary: 'The most replayed moment on Miu’s channel is Minh yawning.'
      }
    },
    {
      visit: 6,
      sound: 'none',
      vi: {
        recall: [
          'Chú Minh giờ có người hâm mộ rồi đó. Chú hỏi em fan là cái gì.',
          'Câu bữa trước em ghi ra, dán lên bàn. Giờ em nói nhỏ lại, chậm lại.'
        ],
        lines: ['Có người nhắn em, nói từ hồi chia tay tối nào cũng bật video em để ngủ.', 'Em không biết trả lời sao, nên em quay một tập dài hơn.'],
        picks: [
          { say: 'Trả lời vậy là hay nhất rồi.', reply: 'Ba tiếng toàn tiếng mưa với tiếng chén. Em ngủ gục trước người ta.' },
          { say: 'Em có mệt không?', reply: 'Có. Mà mệt kiểu no bụng, không phải kiểu kia.' }
        ],
        diary: 'Có người nhờ video của Miu mà ngủ được. Miu quay một tập dài ba tiếng.'
      },
      en: {
        recall: [
          'Minh has fans now. He asked me what a fan is.',
          'I wrote down what you said and stuck it on my desk. I talk softer now, and slower.'
        ],
        lines: ['Someone wrote that since their breakup they play my videos every night to fall asleep.', 'I didn’t know what to reply, so I filmed a longer one.'],
        picks: [
          { say: 'That’s the best reply there is.', reply: 'Three hours of rain and bowls. I fell asleep before they did.' },
          { say: 'Are you tired?', reply: 'Yes. But full-stomach tired, not the other kind.' }
        ],
        diary: 'Someone can sleep thanks to Miu’s videos. She made a three-hour one.'
      }
    },
    {
      visit: 11,
      sound: 'none',
      vi: {
        lines: [
          'Em làm xong tập về hẻm mình rồi. Không có tên đường, không có số nhà.',
          'Tấm này em in ra. Chụp lúc quán đang dọn, không ai nhìn máy hết.'
        ],
        picks: [
          { say: 'Sao không chọn tấm đẹp hơn?', reply: 'Tấm này đẹp nhất đó. Đang dọn là lúc quán giống nhà nhất.' },
          { say: 'Có mình trong hình luôn hả?', reply: 'Có. Cái lưng thôi. Cái lưng nhìn rất đáng tin.' }
        ],
        diary: 'Miu tặng quán tấm hình chụp lúc đang dọn. Có cái lưng của mình.'
      },
      en: {
        lines: [
          'I finished the episode about our alley. No street name, no number.',
          'I printed this one. You were cleaning up and nobody was looking at the camera.'
        ],
        picks: [
          { say: 'Why not pick a nicer one?', reply: 'This is the nicest one. Closing time is when it feels most like home.' },
          { say: 'Am I in it?', reply: 'Your back is. It’s a very trustworthy back.' }
        ],
        diary: 'Miu gave us a photo from closing time. My back is in it.'
      }
    }
  ]
};

export const KEEPSAKES: readonly KeepsakeDef[] = [
  {
    customerId: 'guard_minh',
    vi: { name: 'Đèn pin của chú Minh', note: 'Chín năm đi tuần. Bấm vẫn sáng.' },
    en: { name: 'Minh’s torch', note: 'Nine years of rounds. Still works.' }
  },
  {
    customerId: 'student_linh',
    vi: { name: 'Tranh mái hiên của Linh', note: 'Ký tên ở góc dưới.' },
    en: { name: 'Linh’s drawing of the awning', note: 'Signed in the bottom corner.' }
  },
  {
    customerId: 'driver_tuan',
    vi: { name: 'Xe máy đồ chơi của con anh Tuấn', note: 'Bánh trước hơi lắc.' },
    en: { name: 'Toy motorbike from Tuấn’s boy', note: 'The front wheel wobbles a bit.' }
  },
  {
    customerId: 'musician_khoa',
    vi: { name: 'Tờ nhạc “Đèn Vàng Cuối Hẻm”', note: 'Dính nước lèo chỗ điệp khúc.' },
    en: { name: 'Sheet of “Yellow Lamp at the End of the Alley”', note: 'Broth stain on the chorus.' }
  },
  {
    customerId: 'grandma_sau',
    vi: { name: 'Hai thanh tre gõ hủ tiếu', note: 'Cốc cốc, cốc.' },
    en: { name: 'Noodle cart bamboo sticks', note: 'Tock tock, tock.' }
  },
  {
    customerId: 'office_ha',
    vi: { name: 'Ly cà phê của chị Hà', note: 'Quen thức khuya.' },
    en: { name: 'Hà’s coffee mug', note: 'Used to late nights.' }
  },
  {
    customerId: 'chef_kenji',
    vi: { name: 'Cây gắp than của ông Kenji', note: 'Nặng. Bốn mươi năm nữa sẽ nhẹ.' },
    en: { name: 'Kenji’s charcoal tongs', note: 'Heavy. Light in forty years.' }
  },
  {
    customerId: 'streamer_miu',
    vi: { name: 'Tấm hình Miu chụp', note: 'Đang dọn quán. Không ai nhìn máy.' },
    en: { name: 'Photo by Miu', note: 'Closing time. Nobody looking.' }
  }
];

export function getTalkBeat(customerId: string, index: number): TalkBeat | null {
  const list = CONVERSATIONS[customerId];
  return list ? (list[index] ?? null) : null;
}

/** Số lần đã trò chuyện = độ dài chuỗi lựa chọn đã lưu (ví dụ "01" là hai lần). */
export function getTalkCount(talkLog: Record<string, string>, customerId: string): number {
  return (talkLog[customerId] ?? '').length;
}

/** Lần kể tiếp theo của khách này, hoặc null nếu chưa tới lúc. `visits` tính cả lượt đang ngồi. */
export function getNextTalkIndex(
  talkLog: Record<string, string>,
  customerId: string,
  visits: number
): number | null {
  const next = getTalkCount(talkLog, customerId);
  const beat = getTalkBeat(customerId, next);
  if (!beat || visits < beat.visit) return null;
  return next;
}

export function getTalkText(beat: TalkBeat, lang: LanguageId): TalkText {
  return lang === 'en' ? beat.en : beat.vi;
}

/** Toàn bộ câu khách nói trước khi người chơi trả lời, có nhắc lại lựa chọn lần trước nếu có. */
export function buildTalkOpening(
  talkLog: Record<string, string>,
  customerId: string,
  index: number,
  lang: LanguageId
): string[] {
  const beat = getTalkBeat(customerId, index);
  if (!beat) return [];
  const text = getTalkText(beat, lang);
  const out: string[] = [];
  if (text.recall && index > 0) {
    const prev = Number((talkLog[customerId] ?? '').charAt(index - 1));
    const remembered = Number.isFinite(prev) ? text.recall[prev] : undefined;
    if (remembered) out.push(remembered);
  }
  for (const line of text.lines) out.push(line);
  return out;
}

export function hasKeepsake(talkLog: Record<string, string>, customerId: string): boolean {
  return getTalkCount(talkLog, customerId) >= TALK_BEATS_PER_GUEST;
}

export function isValidTalkLog(customerId: string, value: string): boolean {
  if (!/^[01]{0,4}$/.test(value)) return false;
  return Boolean(CONVERSATIONS[customerId]);
}
