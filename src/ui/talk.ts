import type { Character } from '../characters';
import type { InputManager, MenuInput } from '../input/input';
import type { Line } from '../textos/tipos';
import { el } from './dom';

/** Lo que tarda en hacer caso: quien viene de pelear aún está pulsando. */
const GUARD = 0.3;

/** Conversación al pie de la pantalla. La partida espera; se pasa renglón a renglón o de una vez. */
export class TalkBox {
  private readonly root = el('section', 'charla');
  private readonly who = el('b');
  private readonly text = el('p');
  private readonly foot = el('small');
  private lines: readonly Line[] = [];
  private index = 0;
  private speaker = '';
  private age = 0;
  open = false;
  onClose: () => void = () => {};
  onLine: (who: string) => void = () => {};

  constructor(parent: HTMLElement, private readonly input: InputManager) {
    this.root.hidden = true;
    this.root.setAttribute('aria-live', 'polite');
    this.root.append(this.who, this.text, this.foot);
    this.root.addEventListener('click', () => this.next());
    parent.append(this.root);
  }

  show(lines: readonly Line[], who: Character): void {
    if (!lines.length) return;
    this.lines = lines;
    this.index = 0;
    this.open = true;
    this.root.hidden = false;
    this.speaker = who.def.name;
    this.root.style.setProperty('--acento', who.accent.light);
    this.draw();
  }
  private draw(): void {
    const [who, text] = this.lines[this.index]!;
    this.age = 0;
    this.who.textContent = who;
    this.text.textContent = text;
    this.root.classList.toggle('suya', who === this.speaker);
    this.foot.textContent = this.input.device === 'mando' ? 'A sigue. B se la salta entera.' : 'Intro o clic sigue. X se la salta entera.';
    this.onLine(who);
  }
  next(): void {
    if (!this.open || this.age < GUARD) return;
    if (++this.index < this.lines.length) this.draw();
    else this.close();
  }
  skip(): void {
    if (this.open && this.age >= GUARD) this.close();
  }
  /** Sin avisar: se ha salido de la partida. */
  hide(): void {
    this.open = false;
    this.root.hidden = true;
  }
  private close(): void {
    this.hide();
    this.onClose();
  }

  update(dt: number): void {
    this.age += dt;
  }
  key(code: string): void {
    if (/^(Enter|NumpadEnter|Space|KeyE|KeyJ|ArrowRight)$/.test(code)) this.next();
    else if (/^(KeyX|Escape|Backspace)$/.test(code)) this.skip();
  }
  pad(n: MenuInput): void {
    if (n.ok) this.next();
    else if (n.back || n.start) this.skip();
  }
}
