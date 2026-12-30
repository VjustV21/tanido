import { Vector3, type PerspectiveCamera } from 'three';
import type { Character } from '../characters';
import type { Settings } from '../core/settings';
import { damp, distXZ } from '../core/math';
import { ticks } from '../core/time';
import { keyName, padName, type Control } from '../input/bindings';
import type { Device } from '../input/input';
import { COUNTER_MS } from '../sim/combat/defense';
import { glintAt } from '../sim/enemies/defs';
import type { Enemy } from '../sim/enemies/enemy';
import { WEAPONS } from '../sim/combat/arsenal';
import { TAMBOR } from '../sim/combat/tambor';
import { MAX_RANK, RANKS } from '../sim/combat/resonance';
import { ENEMIES, type HostileId } from '../sim/enemies/defs';
import { hookCandidate } from '../sim/player/targeting';
import type { Simulation } from '../sim/sim';
import { EndlessHud } from './endlessHud';
import { RegionHud } from './regionHud';

/** Sin nombre, la definitiva: lo pone cada personaje. */
const HINTS: readonly [string, readonly Control[]][] = [
  ['Ligero', ['light']], ['Pesado', ['heavy']], ['Lanzador', ['launcher']], ['Saltar', ['jump']],
  ['Esquivar', ['dodge']], ['Parar', ['parry']],
  ['Cambiar de arma', ['swap']], ['Gancho', ['hook']], ['', ['burst']], ['Fijar', ['lock']],
];

/** Lo que dura en pantalla el nombre de una definitiva. */
const CRY_MS = 1000;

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
  /** El nombre de la definitiva al soltarla: grande, arriba y un segundo. */
  private readonly cry = div('grito');
  private ultimate = '';
  private readonly charge: HTMLElement;
  private readonly call: HTMLElement;
  private readonly arms: readonly HTMLElement[];
  /** Las seis balas de Última: cada una se apaga al salir. */
  private readonly drum: HTMLElement;
  private drumWas = -1;
  private readonly style = div('resonancia');
  private readonly rankName: HTMLElement;
  private readonly rankBar: HTMLElement;
  private readonly wave = div('oleada');
  private readonly gold = div('velo-oro', 'velo');
  private goldK = 0;
  private rank = -1;
  private device: Device = 'teclado';
  private ghost = 1;
  private hurtK = 0;
  private coldK = 0;
  private noticeLeft = 0;
  private w = 0;
  private h = 0;
  private readonly v = new Vector3();
  debugLabels = false;
  readonly region: RegionHud;
  readonly endless = new EndlessHud();
  /** La región enseña con consejos: allí la lista de controles solo sale si se pide. */
  regionHelp = false;
  private crowded = false;

  constructor(parent: HTMLElement, private readonly s: Settings) {
    this.canvas.id = 'capa';
    this.region = new RegionHud(() => this.s.bindings);
    this.g = this.canvas.getContext('2d')!;
    this.life.innerHTML =
      '<div class="armas"><b></b><b></b></div>' +
      '<div class="pista"><i class="resto"></i><i class="llena"></i><i class="horas"></i></div>' +
      '<div class="repique"><i></i></div><span class="llamada"></span>';
    this.drum = div('', 'tambor');
    this.drum.append(...Array.from({ length: TAMBOR.size }, () => document.createElement('i')));
    this.life.querySelector('.armas')!.append(this.drum);
    this.arms = [...this.life.querySelectorAll<HTMLElement>('.armas b')];
    this.charge = this.life.querySelector('.repique i')!;
    this.call = this.life.querySelector('.llamada')!;
    this.style.innerHTML = '<b></b><div><i></i></div>';
    this.rankName = this.style.querySelector('b')!;
    this.rankBar = this.style.querySelector('i')!;
    this.rest = this.life.querySelector('.resto')!;
    this.full = this.life.querySelector('.llena')!;
    this.hints.id = 'ayuda';
    this.dead.textContent = 'Todo vuelve a callar';
    parent.append(this.canvas, this.hurt, this.cold, this.gold, this.life, this.style, this.wave, this.region.root, this.endless.root, this.hints, this.notice, this.cry, this.dead);
  }

  /** Nombres y color de quien juega. */
  setCharacter({ def, accent, text }: Character): void {
    this.ultimate = text.ultimate;
    this.cry.style.setProperty('--acento-claro', accent.light);
    def.weapons.forEach((w, i) => (this.arms[i]!.textContent = WEAPONS[w].name));
    this.drawHints(this.device);
    this.drum.hidden = !def.weapons.includes('ultima');
    this.life.style.setProperty('--acento', accent.base);
    this.life.style.setProperty('--acento-claro', accent.light);
  }
  resize(w: number, h: number): void {
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
  }
  setVisible(on: boolean): void {
    this.dead.style.display = this.life.style.display = this.notice.style.display = this.style.style.display = this.wave.style.display = this.cry.style.display = this.region.root.style.display = this.endless.root.style.display = this.canvas.style.display = on ? '' : 'none';
    // Con un grupo encima, la esquina de la ayuda hace falta para ver enemigos.
    const wanted = this.region.root.hidden && this.endless.root.hidden ? this.s.hints : this.regionHelp;
    this.hints.hidden = !on || !wanted || this.crowded;
  }

  drawHints(device: Device): void {
    this.device = device;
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
    for (const [name, [c]] of HINTS) row(pad ? padName(b[c!].pad) : keyName(b[c!].key), name || this.ultimate);
    row(pad ? 'Start' : 'Esc', 'Pausa y lista de golpes');
    if (!pad) row('H', 'Ocultar esta ayuda');
  }

  flash(kind: 'daño' | 'parada' | 'perfecta' | 'repique', n: number): void {
    if (kind === 'repique') {
      this.goldK = Math.max(this.goldK, n);
      return;
    }
    if (kind === 'daño') this.hurtK = Math.max(this.hurtK, n);
    else this.coldK = Math.max(this.coldK, n * (kind === 'parada' ? 0.6 : 0.8));
  }
  say(text: string, seconds: number): void {
    this.notice.textContent = text;
    this.notice.style.opacity = '1';
    this.noticeLeft = seconds;
  }

  /** Arriba, donde solo hay cielo: la acción queda libre. Lo que se avisara en ese sitio espera debajo. */
  shoutUltimate(): void {
    this.cry.textContent = this.ultimate;
    for (const a of this.cry.getAnimations()) a.cancel();
    this.cry.animate(
      [
        { opacity: 0, transform: 'translateX(-50%) scale(1.5)', easing: 'cubic-bezier(.15,.8,.3,1)' },
        { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.14 },
        { opacity: 1, transform: 'translateX(-50%) scale(1.03)', offset: 0.8 },
        { opacity: 0, transform: 'translateX(-50%) scale(1.06)' },
      ],
      { duration: CRY_MS },
    );
    this.notice.animate([{ opacity: 0 }, { opacity: 0 }], { duration: CRY_MS });
  }

  /** Resonancia, Repique, arma y oleada. */
  private meters(sim: Simulation, dt: number): void {
    const { style, repique, waves } = sim;
    const p = sim.player;
    this.arms.forEach((a, i) => a.classList.toggle('activa', sim.character.weapons[i] === p.weapon));
    if (!this.drum.hidden && p.ammo !== this.drumWas) {
      this.drumWas = p.ammo;
      [...this.drum.children].forEach((b, i) => b.classList.toggle('gastada', i >= p.ammo));
    }
    this.charge.style.transform = `scaleX(${repique.charge.toFixed(4)})`;
    this.life.classList.toggle('suena', repique.active || sim.bear.on || sim.oni.out || sim.rain.out);
    const b = this.s.bindings.burst;
    const key = this.device === 'mando' ? padName(b.pad) : keyName(b.key);
    const own = sim.region?.own?.button;
    const text = own !== undefined ? own && `${own}: ${key}` : repique.active || sim.bear.on || sim.oni.out || sim.rain.out || p.state === 'frenetismo' || p.state === 'solo' ? this.ultimate : repique.ready ? `${this.ultimate}: ${key}` : '';
    if (this.call.textContent !== text) this.call.textContent = text;
    this.call.classList.toggle('lleno', repique.charge >= 1);
    this.goldK = damp(this.goldK, repique.active ? 0.55 : 0, 5, dt);
    this.gold.style.opacity = (this.goldK * (0.3 + 0.7 * this.s.flash)).toFixed(3);

    const { rank } = style;
    if (rank !== this.rank) {
      const up = rank > this.rank;
      this.rank = rank;
      this.style.dataset['rango'] = String(rank);
      this.rankName.textContent = RANKS[rank]!;
      if (up && rank > 0) this.rankName.animate([{ transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
    this.style.style.opacity = style.value > 4 ? '1' : '0';
    this.rankBar.style.transform = `scaleX(${(rank >= MAX_RANK ? 1 : style.progress).toFixed(4)})`;
    const w = waves.active ? `Oleada ${waves.index + 1} de ${waves.total} · quedan ${sim.hostiles}` : '';
    if (this.wave.textContent !== w) this.wave.textContent = w;
  }

  /** Nombre de lo que llama una campana, al acercarse. */
  private bellLabel(e: Enemy, x: number, y: number, u: number): void {
    const names = Object.entries(e.squad ?? {}).map(([k, n]) => (n > 1 ? `${n} ${ENEMIES[k as HostileId].name}s` : ENEMIES[k as HostileId].name));
    const { g } = this;
    g.font = `${Math.max(15, 23 * u)}px Marcellus, serif`;
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(10,11,31,.85)';
    g.fillStyle = '#f1ecf6';
    const t = e.waves ? 'Seis oleadas' : names.join(' y ');
    g.strokeText(t, x, y);
    g.fillText(t, x, y);
  }

  /** A qué morderá el gancho si se lanza ahora. */
  private hookMark(sim: Simulation, cam: PerspectiveCamera, drawn: ReadonlyMap<number, Vector3>, u: number): void {
    const p = sim.player;
    if (!p.alive || p.state === 'gancho') return;
    const { enemy, anchor } = hookCandidate(sim, p);
    if (enemy && (enemy === p.lock || distXZ(enemy.pos, p.pos) < 4.5)) return;
    const at = enemy ? drawn.get(enemy.id) : anchor;
    if (!at) return;
    this.v.set(at.x, at.y + (enemy ? enemy.height * 0.55 : 0), at.z).project(cam);
    if (this.v.z >= 1) return;
    const { g } = this;
    const x = (this.v.x * 0.5 + 0.5) * this.w;
    const y = (0.5 - this.v.y * 0.5) * this.h;
    const r = (enemy ? 9 : 14) * u;
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI / 4);
    g.lineWidth = 5 * u;
    g.strokeStyle = 'rgba(10,11,31,.7)';
    g.strokeRect(-r, -r, r * 2, r * 2);
    g.lineWidth = 2.5 * u;
    g.strokeStyle = '#ffc46b';
    g.strokeRect(-r, -r, r * 2, r * 2);
    g.restore();
  }

  update(sim: Simulation, cam: PerspectiveCamera, drawn: ReadonlyMap<number, Vector3>, dt: number): void {
    const p = sim.player;
    this.crowded = sim.hostiles >= 3;
    this.meters(sim, dt);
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
    this.hookMark(sim, cam, drawn, u);
    this.region.root.hidden = !sim.region;
    this.endless.root.hidden = !sim.endless;
    if (sim.endless) this.endless.update(sim.endless, dt);
    if (sim.region) {
      this.region.update(sim.region, this.device, dt);
      this.region.mark(g, sim.region, cam, this.w, this.h);
    }
    for (const d of sim.projectiles.items) {
      if (d.friendly) continue;
      this.v.set(d.pos.x, d.pos.y, d.pos.z).project(cam);
      const k = this.v.z < 1 ? 1 : -1;
      if (k < 0 || Math.abs(this.v.x) > 1 || Math.abs(this.v.y) > 1) this.threat(this.v.x * k, this.v.y * k, u, d.glinted);
    }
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
      if (e.def.brain === 'campana' && !e.chime && distXZ(e.pos, p.pos) < 6.5 && sim.hostiles < 3) this.bellLabel(e, x, y, u);
      if (e.def.brain !== 'campana' && e !== sim.region?.boss.enemy && !(sim.endless && e.def.rank === 'jefe') && (e.sinceHit < 240 || p.lock === e)) this.bar(e, x, y, u);
      if (e.poison) this.poison(x, y, e.poison.left, e.poison.total, u);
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
    const w = (e.def.hp > 400 ? 170 : 84) * u;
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

  /** Una pompa con los segundos de veneno que quedan, y su cuenta atrás alrededor. */
  private poison(x: number, y: number, left: number, total: number, u: number): void {
    const { g } = this;
    const r = Math.max(9, 14 * u);
    const cy = y - r - 9 * u;
    g.beginPath();
    g.arc(x, cy, r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(38,38,8,.82)';
    g.fill();
    g.lineWidth = Math.max(2, 3.5 * u);
    g.strokeStyle = 'rgba(200,192,60,.28)';
    g.stroke();
    g.beginPath();
    g.arc(x, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (left / total));
    g.strokeStyle = '#d8cc3c';
    g.stroke();
    g.beginPath();
    g.arc(x, cy, r * 0.68, Math.PI * 1.08, Math.PI * 1.42);
    g.lineWidth = Math.max(1, 2 * u);
    g.strokeStyle = 'rgba(255,252,190,.75)';
    g.stroke();
    g.font = `700 ${Math.round(r * 1.15)}px "Alegreya Sans", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fbf6b4';
    g.fillText(String(Math.ceil(left / 60)), x, cy + r * 0.08);
    g.textBaseline = 'alphabetic';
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
