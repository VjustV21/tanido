import type { AudioEngine } from '../audio/audio';
import { FORCES, MATERIALS, STEPS, type Floor, type Material } from '../audio/blows';
import { LAYER_NAMES } from '../audio/layers';
import { SOUNDS, type SoundName } from '../audio/synth';
import { CAST } from '../characters';
import { WEAPONS } from '../sim/combat/arsenal';
import type { WeaponId } from '../sim/combat/types';
import type { EnemyId } from '../sim/enemies/defs';
import type { SimEvent } from '../sim/events';
import { el } from './dom';

/** Dónde se pone lo que suena, en metros respecto a quien escucha. */
const SPOTS = { 'Delante, cerca': [0, 2], 'A la izquierda': [6, 3], 'A la derecha': [-6, 3], Detrás: [0, -8], 'Lejos, a 25 m': [0, 25] } as const;
type Spot = keyof typeof SPOTS;
const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/** Sala de sonido: cada sonido, por separado. Se abre desde el panel de pruebas y el juego espera quieto. */
export class SoundRoom {
  private readonly root = el('section', 'sala-sonido');
  private readonly body = el('div', 'cuerpo');
  private material: Material = 'cera';
  private spot: Spot = 'Delante, cerca';
  private built = false;
  private readonly timers = new Set<number>();
  onClose: () => void = () => {};

  constructor(parent: HTMLElement, private readonly audio: AudioEngine) {
    this.root.hidden = true;
    this.root.setAttribute('aria-label', 'Sala de sonido');
    parent.append(this.root);
  }
  get open(): boolean {
    return !this.root.hidden;
  }
  toggle(): boolean {
    this.root.hidden = this.open;
    this.audio.reset();
    this.quiet();
    this.setMusic(false);
    if (this.open) {
      this.audio.start();
      if (!this.built) this.build();
    } else this.onClose();
    return this.open;
  }

  /** Calla lo que quedara por sonar de una comparación. */
  private quiet(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }
  private setMusic(on: boolean): void {
    this.audio.rehearsal = on;
    this.audio.setCombat(0, false, false);
  }
  private get at(): { x: number; y: number; z: number } {
    return this.audio.around(SPOTS[this.spot][0], SPOTS[this.spot][1]);
  }
  private later(ms: number, f: () => void): void {
    const t = window.setTimeout(() => (this.timers.delete(t), f()), ms);
    this.timers.add(t);
  }

  private build(): void {
    this.built = true;
    const head = el('header');
    const close = this.button('Cerrar', () => this.toggle());
    head.append(el('h2', '', 'Sala de sonido'), close);
    const tools = el('div', 'mandos-sonido');
    tools.append(
      this.choice('Golpear', MATERIALS, () => this.material, (m) => (this.material = m)),
      this.choice('Sitio', Object.keys(SPOTS) as Spot[], () => this.spot, (s) => (this.spot = s)),
      this.check('Con música de combate', (on) => this.setMusic(on)),
      this.button('Callar', () => (this.quiet(), this.audio.hush())),
    );
    this.root.append(head, tools, this.body);

    const strike = (who: WeaponId | 'oso', force: (typeof FORCES)[number]) => (): void => this.audio.rehearse(who, { force }, this.material, this.at);
    const materials = (who: WeaponId | 'oso') => (): void => {
      this.quiet();
      MATERIALS.forEach((m, i) => this.later(i * 1100, () => this.audio.rehearse(who, { force: 'ligero' }, m, this.at)));
    };
    const row = (who: WeaponId | 'oso', all: readonly (typeof FORCES)[number][]): HTMLElement[] => [
      ...all.map((f) => this.button(cap(f), strike(who, f))),
      this.button('Comparar en fila', () => {
        this.quiet();
        all.forEach((f, i) => this.later(i * 1500, strike(who, f)));
      }),
      this.button('Seis veces seguidas', () => {
        this.quiet();
        for (let i = 0; i < 6; i++) this.later(i * 420, strike(who, all[0]!));
      }),
    ];
    const three = FORCES.slice(0, 3);
    for (const c of Object.values(CAST)) {
      const [a, b] = c.def.weapons;
      this.chapter(c.def.name);
      this.group('Definitiva', [this.button(c.text.ultimate ?? 'Repique', strike(a, 'definitiva'))]);
      for (const w of [a, b]) {
        this.group(`${WEAPONS[w].name}: fuerza y material`, [...row(w, three), this.button('Los cinco materiales en fila', materials(w))]);
        this.group(`${WEAPONS[w].name}: sus ataques`, Object.values(WEAPONS[w].attacks).map((x) => this.button(x.name, () => this.audio.rehearse(w, { id: x.id }, this.material, this.at))));
      }
      if (c.def.id === 'pano') this.group('Con el aura de Oso', [...row('oso', three), this.button('Los cinco materiales en fila', materials('oso'))]);
    }
    this.chapter('De todos');
    const pos = (): { x: number; y: number; z: number } => this.at;
    const say = (...all: SimEvent[]) => (): void => {
      for (const e of all) this.audio.onEvent(e);
      this.audio.flush();
    };
    this.group('Pasos', (Object.keys(STEPS) as Floor[]).filter((f) => f !== 'muro' && f !== 'columna').map((f) => this.button({ losa: 'Losa', roca: 'Roca', madera: 'Madera', teja: 'Teja', bronce: 'Bronce', cera: 'Cera' }[f as 'losa'], () => {
      this.quiet();
      for (let i = 0; i < 4; i++) this.later(i * 300, () => this.audio.stepOn(f));
    })));
    this.group('Defensa', [
      this.button('Esquiva', () => say({ type: 'dodge', pos: pos(), yaw: 0, air: false })()),
      this.button('Esquiva perfecta', () => say({ type: 'perfect', pos: pos() })()),
      this.button('Parada perfecta', () => say({ type: 'parry', pos: pos() })()),
      this.button('Daño recibido', () => say({ type: 'playerHit', pos: pos(), yaw: 0, damage: 10, staggered: false })()),
      this.button('Daño que tambalea', () => say({ type: 'playerHit', pos: pos(), yaw: 0, damage: 30, staggered: true })()),
    ]);
    const fall = (kind: EnemyId): SimEvent => ({ type: 'death', enemyId: 0, kind, pos: this.at, yaw: 0, last: false });
    this.group('Muerte de enemigos', [
      this.button('De cera', () => say(fall('pabilo'))()), this.button('De bronce', () => say(fall('celador'))()), this.button('De tela', () => say(fall('polilla'))()),
      this.button('Diez a la vez', () => say(...Array.from({ length: 10 }, (_, i) => fall((['pabilo', 'celador', 'polilla'] as const)[i % 3]!)))()),
    ]);
    this.group('Capas sueltas', LAYER_NAMES.map((n) => this.button(n, () => this.audio.solo(n, this.at))));
    this.group('Los demás sonidos', (Object.keys(SOUNDS) as SoundName[]).sort((a, b) => a.localeCompare(b, 'es')).map((n) => this.button(n, () => this.audio.play(n, { at: this.at }))));
  }

  private chapter(title: string): void {
    this.body.append(el('h2', 'capitulo', title));
  }
  private group(title: string, items: readonly HTMLElement[]): void {
    const g = el('div', 'grupo');
    g.append(el('h3', '', title), ...items);
    this.body.append(g);
  }
  private button(label: string, run: () => void): HTMLButtonElement {
    const b = el('button', '', label);
    b.type = 'button';
    b.addEventListener('click', () => (this.audio.start(), run()));
    return b;
  }
  private choice<T extends string>(label: string, all: readonly T[], now: () => T, set: (v: T) => void): HTMLElement {
    const [box, pick] = [el('label', '', `${label} `), el('select')];
    pick.append(...all.map((v) => Object.assign(el('option', '', cap(v)), { value: v })));
    pick.value = now();
    pick.addEventListener('change', () => set(pick.value as T));
    box.append(pick);
    return box;
  }
  private check(label: string, set: (on: boolean) => void): HTMLElement {
    const [box, c] = [el('label'), el('input')];
    c.type = 'checkbox';
    c.addEventListener('change', () => (this.audio.start(), set(c.checked)));
    box.append(c, ` ${label}`);
    return box;
  }
}
