import { Vector3, type PerspectiveCamera } from 'three';
import type { Settings } from '../core/settings';
import { damp } from '../core/math';
import { ticks } from '../core/time';
import { keyName, padName, type Control } from '../input/bindings';
import type { Device } from '../input/input';
import { COUNTER_MS } from '../sim/combat/defense';
import { glintAt } from '../sim/enemies/defs';
import type { Enemy } from '../sim/enemies/enemy';
import type { Simulation } from '../sim/sim';

const HINTS: readonly [string, readonly Control[]][] = [
  ['Ligero', ['light']], ['Pesado', ['heavy']], ['Lanzador', ['launcher']], ['Saltar', ['jump']],
  ['Esquivar', ['dodge']], ['Parar', ['parry']], ['Fijar', ['lock']],
];

const div = (id: string, cls = ''): HTMLDivElement => {
  const d = document.createElement('div');
  d.id = id;
  d.className = cls;
  return d;
};

/** Interfaz de combate: poca, legible y pegada a lo que pasa. */
export class Hud {
  private readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private readonly life = div('vida');
  private readonly rest: HTMLElement;
  private readonly full: HTMLElement;
  private readonly hints = document.createElement('dl');
  private readonly hurt = div('velo-dano', 'velo');
  private readonly cold = div('velo-frio', 'velo');
  private readonly dead = div('velo-muerte', 'velo');
  private readonly notice = div('aviso');
  private ghost = 1;
  private hurtK = 0;
  private coldK = 0;
  private noticeLeft = 0;
  private w = 0;
  private h = 0;
  private readonly v = new Vector3();
  debugLabels = false;
  private crowded = false;

  constructor(parent: HTMLElement, private readonly s: Settings) {
    this.canvas.id = 'capa';
    this.g = this.canvas.getContext('2d')!;
    this.life.innerHTML = '<b>Tañedora</b><div class="pista"><i class="resto"></i><i class="llena"></i><i class="horas"></i></div>';
    this.rest = this.life.querySelector('.resto')!;
    this.full = this.life.querySelector('.llena')!;
    this.hints.id = 'ayuda';
    this.dead.textContent = 'Todo vuelve a callar';
    parent.append(this.canvas, this.hurt, this.cold, this.life, this.hints, this.notice, this.dead);
  }

  resize(w: number, h: number): void {
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
  }
  setVisible(on: boolean): void {
    this.life.style.display = this.canvas.style.display = on ? '' : 'none';
    // Con un grupo encima, la esquina de la ayuda hace falta para ver enemigos.
    this.hints.hidden = !on || !this.s.hints || this.crowded;
  }

  drawHints(device: Device): void {
    this.hints.replaceChildren();
    const row = (k: string, v: string): void => {
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = k;
      dd.textContent = v;
      this.hints.append(dt, dd);
    };
    const b = this.s.bindings;
    const pad = device === 'mando';
    row(pad ? 'Stick izq.' : (['up', 'left', 'down', 'right'] as const).map((c) => keyName(b[c].key)).join(' '), 'Moverse');
    for (const [name, [c]] of HINTS) row(pad ? padName(b[c!].pad) : keyName(b[c!].key), name);
    row(pad ? 'Start' : 'Esc', 'Pausa y lista de golpes');
    if (!pad) row('H', 'Ocultar esta ayuda');
  }

  flash(kind: 'daño' | 'parada' | 'perfecta', n: number): void {
    if (kind === 'daño') this.hurtK = Math.max(this.hurtK, n);
    else this.coldK = Math.max(this.coldK, n * (kind === 'parada' ? 0.6 : 0.8));
  }
  say(text: string, seconds: number): void {
    this.notice.textContent = text;
    this.notice.style.opacity = '1';
    this.noticeLeft = seconds;
  }

  update(sim: Simulation, cam: PerspectiveCamera, drawn: ReadonlyMap<number, Vector3>, dt: number): void {
    const p = sim.player;
    this.crowded = sim.enemies.reduce((n, e) => n + (e.def.brain === 'acoso' ? 1 : 0), 0) >= 3;
    const k = p.hp / p.maxHp;
    this.ghost = k > this.ghost ? k : damp(this.ghost, k, 3.2, dt);
    this.full.style.transform = `scaleX(${k.toFixed(4)})`;
    this.rest.style.transform = `scaleX(${this.ghost.toFixed(4)})`;
    this.hurtK = damp(this.hurtK, 0, 5, dt);
    this.coldK = damp(this.coldK, sim.enemySlow > 0 ? 0.34 : 0, 6, dt);
    // Con poca vida queda un borde rojo fijo: se nota sin mirar la barra.
    const low = p.alive && k < 0.3 ? 0.35 : 0;
    this.hurt.style.opacity = (Math.max(this.hurtK * this.s.flash, low) * 0.9).toFixed(3);
    this.cold.style.opacity = (this.coldK * this.s.flash).toFixed(3);
    this.dead.style.opacity = !p.alive && p.fsm.t > 45 ? '1' : '0';
    if (this.noticeLeft > 0 && (this.noticeLeft -= dt) <= 0) this.notice.style.opacity = '0';

    const { g } = this;
    g.clearRect(0, 0, this.w, this.h);
    const u = this.h / 1080;
    for (const e of sim.enemies) {
      const at = drawn.get(e.id);
      if (!at || !e.alive) continue;
      this.v.set(at.x, at.y + e.height + 0.35, at.z).project(cam);
      const front = this.v.z < 1;
      const on = front && Math.abs(this.v.x) < 1 && Math.abs(this.v.y) < 1;
      if (!on) {
        const i = e.state === 'ataque' && e.attack ? e.attack.strikes.findIndex((s) => e.fsm.t < ticks(s.to)) : -1;
        if (i >= 0) this.threat(this.v.x * (front ? 1 : -1), this.v.y * (front ? 1 : -1), u, e.fsm.t >= ticks(glintAt(e.attack!, i)));
        continue;
      }
      const x = (this.v.x * 0.5 + 0.5) * this.w;
      const y = (0.5 - this.v.y * 0.5) * this.h;
      if (e.def.brain !== 'campana' && (e.sinceHit < 240 || p.lock === e)) this.bar(e, x, y, u);
      if (p.lock === e) this.reticle(at, e, cam, u);
      if (p.counter > 0 && e.state === 'aturdido') this.counter(at, e, cam, p.counter / ticks(COUNTER_MS), u);
      if (this.debugLabels) {
        g.font = `${13 * Math.max(1, u)}px ui-monospace, monospace`;
        g.textAlign = 'center';
        g.fillStyle = '#fff';
        g.fillText(`${e.def.name} ${e.state} ${e.fsm.t.toFixed(0)} · ${Math.ceil(e.hp)}${e.def.guard ? ` · g${Math.ceil(e.guard)}` : ''}${sim.director.has(e.id) ? ' · turno' : ''}`, x, y - 16 * u);
      }
    }
  }

  private bar(e: Enemy, x: number, y: number, u: number): void {
    const { g } = this;
    const w = 84 * u;
    const h = Math.max(4, 6 * u);
    g.fillStyle = 'rgba(10,11,31,.75)';
    g.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
    g.fillStyle = e.state === 'aturdido' ? '#bfe9ff' : '#ff6b55';
    g.fillRect(x - w / 2, y, w * Math.max(0, e.hp / e.def.hp), h);
    if (e.def.guard > 0) {
      g.fillStyle = 'rgba(10,11,31,.75)';
      g.fillRect(x - w / 2 - 1, y - h - 2, w + 2, h);
      g.fillStyle = '#c2904f';
      g.fillRect(x - w / 2, y - h - 1, w * (e.guard / e.def.guard), h - 2);
    }
  }

  private screen(at: Vector3, lift: number, cam: PerspectiveCamera): [number, number] {
    this.v.set(at.x, at.y + lift, at.z).project(cam);
    return [(this.v.x * 0.5 + 0.5) * this.w, (0.5 - this.v.y * 0.5) * this.h];
  }

  /** Cuatro cuñas abiertas, como los labios de una campana partida. */
  private reticle(at: Vector3, e: Enemy, cam: PerspectiveCamera, u: number): void {
    const { g } = this;
    const [x, y] = this.screen(at, e.height * 0.6, cam);
    const r = 17 * u;
    g.fillStyle = '#ffe9dc';
    g.strokeStyle = 'rgba(10,11,31,.8)';
    g.lineWidth = 2 * u;
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(x, y);
      g.rotate((i * Math.PI) / 2 + Math.PI / 4);
      g.beginPath();
      g.moveTo(0, -r);
      g.lineTo(5 * u, -r - 11 * u);
      g.lineTo(-5 * u, -r - 11 * u);
      g.closePath();
      g.stroke();
      g.fill();
      g.restore();
    }
  }

  private counter(at: Vector3, e: Enemy, cam: PerspectiveCamera, k: number, u: number): void {
    const { g } = this;
    const [x, y] = this.screen(at, e.height * 0.6, cam);
    g.strokeStyle = '#bfe9ff';
    g.lineWidth = 4 * u;
    g.beginPath();
    g.arc(x, y, 46 * u, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    g.stroke();
  }

  /** Aviso en el borde: alguien ataca desde fuera de plano. `now` = ya ha salido el destello. */
  private threat(nx: number, ny: number, u: number, now: boolean): void {
    const { g } = this;
    const a = Math.atan2(-ny * this.h, nx * this.w);
    const rx = this.w / 2 - 46 * u;
    const ry = this.h / 2 - 46 * u;
    const x = this.w / 2 + Math.cos(a) * rx;
    const y = this.h / 2 + Math.sin(a) * ry;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    if (now) g.scale(1.7, 1.7);
    g.fillStyle = now ? '#bfe9ff' : '#ff6b55';
    g.beginPath();
    g.moveTo(20 * u, 0);
    g.lineTo(-10 * u, -26 * u);
    g.lineTo(-2 * u, 0);
    g.lineTo(-10 * u, 26 * u);
    g.closePath();
    g.fill();
    g.restore();
  }
}
