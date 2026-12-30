import { Vector3, type PerspectiveCamera } from 'three';
import { damp } from '../core/math';
import { keyName, padName, type Bindings, type Control } from '../input/bindings';
import type { Device } from '../input/input';
import type { RegionRun } from '../sim/region';
import { el } from './dom';

/** Lo que la región añade a la interfaz: destino, consejo, ecos y jefe. En combate se queda en lo justo. */
export class RegionHud {
  readonly root = el('div', 'region');
  private readonly goal = el('div', 'destino');
  private readonly tip = el('div', 'consejo');
  private readonly echo = el('div', 'eco');
  private readonly boss = el('div', 'jefe');
  private readonly card = el('div', 'tarjeta');
  private readonly life: HTMLElement;
  private readonly rest: HTMLElement;
  private readonly guard: HTMLElement;
  private ghost = 1;
  private echoLeft = 0;
  private cardLeft = 0;
  private tipText = '';
  private readonly v = new Vector3();

  constructor(private readonly bindings: () => Bindings) {
    this.boss.innerHTML = '<b></b><div class="pista"><i class="resto"></i><i class="llena"></i></div><div class="guardia"><i></i></div>';
    this.life = this.boss.querySelector('.llena')!;
    this.rest = this.boss.querySelector('.resto')!;
    this.guard = this.boss.querySelector('.guardia i')!;
    this.root.append(this.goal, this.boss, this.card, this.echo, this.tip);
  }

  /** Un fragmento de lo que pasó aquí. */
  hear(text: string): void {
    this.echo.textContent = text;
    this.echoLeft = 3.5 + text.length * 0.055;
  }
  present(name: string, title: string, seconds: number): void {
    this.card.replaceChildren(el('b', '', name), el('span', '', title));
    this.cardLeft = seconds;
  }
  clear(): void {
    this.echoLeft = this.cardLeft = 0;
    this.ghost = 1;
  }

  /** Cambia `{jump}` por la tecla o el botón de quien juega. */
  private write(text: string, device: Device): void {
    const key = `${device}|${text}|${JSON.stringify(this.bindings())}`;
    if (key === this.tipText) return;
    this.tipText = key;
    const pad = device === 'mando';
    const b = this.bindings();
    const name = (c: string): string => {
      if (c === 'move') return pad ? 'Stick izq.' : (['up', 'left', 'down', 'right'] as const).map((k) => keyName(b[k].key)).join(' ');
      if (c === 'look') return pad ? 'Stick der.' : 'Ratón';
      return pad ? padName(b[c as Control].pad) : keyName(b[c as Control].key);
    };
    this.tip.replaceChildren(...text.split(/(\{\w+\})/).filter(Boolean).map((s) => (s.startsWith('{') ? el('kbd', '', name(s.slice(1, -1))) : document.createTextNode(s))));
  }

  update(run: RegionRun, device: Device, dt: number): void {
    const { boss } = run;
    const e = boss.enemy;
    const fighting = run.busy;
    const text = fighting ? '' : (run.goal?.text ?? '');
    if (text && this.goal.textContent !== text) this.goal.textContent = text;
    this.goal.style.opacity = text ? '1' : '0';

    const tip = boss.stage === 'rendido' ? boss.def.mercy : (run.lesson?.own?.[run.sim.character.id] ?? run.lesson?.text ?? '');
    if (tip) this.write(tip, device);
    this.tip.style.opacity = tip && this.echoLeft <= 0 ? '1' : '0';

    this.echoLeft -= dt;
    this.echo.style.opacity = this.echoLeft > 0 ? '1' : '0';
    this.cardLeft -= dt;
    this.card.style.opacity = this.cardLeft > 0 ? '1' : '0';

    const on = e !== null && boss.stage !== 'entrada' && boss.stage !== 'remate';
    this.boss.style.opacity = on ? '1' : '0';
    if (!e) return;
    const name = this.boss.querySelector('b')!;
    if (name.textContent !== boss.def.name) name.textContent = boss.def.name;
    const k = boss.stage === 'rendido' ? 0 : e.hp / e.def.hp;
    this.ghost = k > this.ghost ? k : damp(this.ghost, k, 3, dt);
    this.life.style.transform = `scaleX(${k.toFixed(4)})`;
    this.rest.style.transform = `scaleX(${this.ghost.toFixed(4)})`;
    this.guard.style.transform = `scaleX(${(e.guard / e.def.guard).toFixed(4)})`;
    this.boss.dataset['fase'] = String(Math.min(boss.last, boss.phase));
    this.boss.classList.toggle('dos', boss.last === 2);
    this.boss.classList.toggle('abierto', e.state === 'aturdido');
  }

  /** Marca del destino en el mundo; en el borde si queda fuera de plano. */
  mark(g: CanvasRenderingContext2D, run: RegionRun, cam: PerspectiveCamera, w: number, h: number): void {
    const { goal } = run;
    const p = run.sim.player.pos;
    // Aquí no hay flecha: solo se sabe por dónde queda mientras dura el maullido.
    if (!goal || run.busy || (run.cat && run.cat.heard <= 0)) return;
    const dist = Math.hypot(goal.at.x - p.x, goal.at.y - p.y, goal.at.z - p.z);
    if (dist < 5) return;
    const u = h / 1080;
    this.v.set(goal.at.x, goal.at.y + 2.2, goal.at.z).project(cam);
    let { x, y } = this.v;
    const behind = this.v.z >= 1;
    if (behind) [x, y] = [-x, -1];
    const edge = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.8);
    if (edge > 1 || behind) [x, y] = [x / Math.max(edge, 1), y / Math.max(edge, 1)];
    const sx = (x * 0.5 + 0.5) * w;
    const sy = (0.5 - y * 0.5) * h;
    const r = 9 * u;
    g.save();
    g.globalAlpha = Math.min(1, (dist - 5) / 4) * 0.92;
    g.translate(sx, sy);
    // Un badajo colgando: punto y péndulo.
    g.beginPath();
    g.moveTo(0, r * 1.5);
    g.lineTo(r, 0);
    g.lineTo(0, -r * 1.5);
    g.lineTo(-r, 0);
    g.closePath();
    g.lineWidth = 5 * u;
    g.strokeStyle = 'rgba(10,11,31,.75)';
    g.stroke();
    g.fillStyle = run.cat?.other ? '#9aa0b8' : '#ffc46b';
    g.fill();
    g.font = `700 ${Math.max(13, 17 * u)}px "Alegreya Sans", sans-serif`;
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeText(`${Math.round(dist)} m`, 0, 34 * u);
    g.fillStyle = '#f1ecf6';
    g.fillText(`${Math.round(dist)} m`, 0, 34 * u);
    g.restore();
  }
}
