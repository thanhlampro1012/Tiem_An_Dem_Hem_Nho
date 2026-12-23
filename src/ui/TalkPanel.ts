import { buildTalkOpening, getTalkBeat, getTalkText, type TalkSound } from '../data/Conversations.ts';
import { getShortGuestName } from '../data/Diary.ts';
import { t } from '../data/I18n.ts';
import type { LanguageId } from '../types/game.ts';

export interface TalkRequest {
  customerId: string;
  talkIndex: number;
  talkLog: Record<string, string>;
  lang: LanguageId;
  /** Khách nói xong một chuyện, kèm câu mình đã trả lời. */
  onFinished: (pick: 0 | 1) => void;
  onClosed: () => void;
  onSound: (sound: TalkSound) => void;
}

type Phase = 'lines' | 'picks' | 'reply';

/** Khung trò chuyện: chữ như phụ đề, câu trả lời là hai mẩu giấy viết tay. */
export class TalkPanel {
  private readonly root = document.getElementById('talk-panel');
  private readonly nameEl = document.getElementById('talk-name');
  private readonly linesEl = document.getElementById('talk-lines');
  private readonly picksEl = document.getElementById('talk-picks');
  private readonly nextBtn = document.getElementById('btn-talk-next');
  private readonly leaveBtn = document.getElementById('btn-talk-leave');
  private req: TalkRequest | null = null;
  private queue: string[] = [];
  private phase: Phase = 'lines';
  private picked: 0 | 1 | null = null;

  constructor() {
    this.nextBtn?.addEventListener('click', () => this.advance());
    this.leaveBtn?.addEventListener('click', () => this.close());
  }

  public isOpen(): boolean {
    return this.req !== null;
  }

  public open(req: TalkRequest): boolean {
    const beat = getTalkBeat(req.customerId, req.talkIndex);
    if (!beat || !this.root) return false;
    this.req = req;
    this.picked = null;
    this.phase = 'lines';
    this.queue = [...buildTalkOpening(req.talkLog, req.customerId, req.talkIndex, req.lang)];
    if (this.nameEl) {
      const name = getShortGuestName(req.customerId, req.lang);
      this.nameEl.textContent = name.charAt(0).toUpperCase() + name.slice(1);
    }
    this.picksEl?.replaceChildren();
    this.root.classList.remove('hidden');
    document.body.classList.add('talking');
    if (beat.sound === 'clap') req.onSound('clap');
    this.showNextLine();
    return true;
  }

  public advance(): void {
    if (!this.req || this.phase === 'picks') return;
    if (this.queue.length > 0) {
      this.showNextLine();
      return;
    }
    if (this.phase === 'lines') this.showPicks();
    else this.close();
  }

  /** Phím 1 và 2 để chọn câu trả lời. */
  public choose(pick: 0 | 1): void {
    const req = this.req;
    if (!req || this.phase !== 'picks') return;
    const beat = getTalkBeat(req.customerId, req.talkIndex);
    if (!beat) return;
    const text = getTalkText(beat, req.lang);
    const chosen = text.picks[pick];
    if (!chosen) return;
    this.picked = pick;
    this.phase = 'reply';
    this.picksEl?.replaceChildren();
    this.linesEl?.replaceChildren();
    const mine = document.createElement('p');
    mine.className = 'talk-mine';
    mine.textContent = chosen.say;
    this.linesEl?.appendChild(mine);
    this.queue = [chosen.reply];
    if (beat.sound === 'guitar') req.onSound('guitar');
    req.onFinished(pick);
    this.showNextLine(false);
  }

  public close(): void {
    const req = this.req;
    if (!req) return;
    this.req = null;
    this.root?.classList.add('hidden');
    document.body.classList.remove('talking');
    req.onClosed();
  }

  private showNextLine(clear = true): void {
    const req = this.req;
    const line = this.queue.shift();
    if (!req || line === undefined || !this.linesEl) return;
    if (clear) this.linesEl.replaceChildren();
    const p = document.createElement('p');
    p.className = 'talk-line';
    p.textContent = line;
    this.linesEl.appendChild(p);
    this.syncFoot();
    this.nextBtn?.focus({ preventScroll: true });
  }

  private showPicks(): void {
    const req = this.req;
    const beat = req ? getTalkBeat(req.customerId, req.talkIndex) : null;
    if (!req || !beat || !this.picksEl) return;
    this.phase = 'picks';
    const text = getTalkText(beat, req.lang);
    text.picks.forEach((pick, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'talk-pick';
      btn.textContent = pick.say;
      btn.addEventListener('click', () => this.choose(i === 0 ? 0 : 1));
      this.picksEl!.appendChild(btn);
    });
    this.syncFoot();
    (this.picksEl.firstElementChild as HTMLElement | null)?.focus({ preventScroll: true });
  }

  private syncFoot(): void {
    const lang = this.req?.lang ?? 'vi';
    const last = this.phase === 'reply' && this.queue.length === 0;
    if (this.nextBtn) {
      this.nextBtn.hidden = this.phase === 'picks';
      this.nextBtn.textContent = t(lang, last ? 'talk_done' : 'talk_next');
    }
    if (this.leaveBtn) this.leaveBtn.hidden = this.picked !== null;
  }
}
