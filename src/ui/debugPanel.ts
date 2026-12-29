import { MAX_RANK, RANK_STEP } from '../sim/combat/resonance';
import { WAVES } from '../sim/waves';
import type { Simulation } from '../sim/sim';
import type { SoundRoom } from './soundRoom';

export interface DebugState {
  on: boolean;
  hitboxes: boolean;
  timeScale: number;
  paused: boolean;
  stepOnce: boolean;
}

const SPEEDS = [1, 0.5, 0.25, 0.1];

/** Panel de depuración: F1 lo abre; cada acción tiene tecla y botón. */
export class DebugPanel {
  readonly state: DebugState = { on: false, hitboxes: false, timeScale: 1, paused: false, stepOnce: false };
  private readonly root = document.createElement('aside');
  private readonly text = document.createElement('pre');
  private readonly items: { key: string; node: HTMLButtonElement; run: () => void; on?: () => boolean }[] = [];

  constructor(parent: HTMLElement, private readonly sim: () => Simulation, private readonly room: SoundRoom) {
    this.root.id = 'debug';
    this.root.hidden = true;
    this.root.append(this.text);
    const s = this.state;
    this.add('Digit1', '1', 'Llamar 1 Pábilo', () => sim().callEnemies(1));
    this.add('Digit2', '2', 'Llamar 6', () => sim().callEnemies(6));
    this.add('Digit3', '3', 'Llamar 20', () => sim().callEnemies(20));
    this.add('Digit4', '4', 'Llamar Celador', () => sim().summon({ celador: 1 }));
    this.add('Digit5', '5', 'Llamar Goterón', () => sim().summon({ goteron: 1 }));
    this.add('Digit6', '6', 'Llamar Polilla', () => sim().summon({ polilla: 1 }));
    this.add('Digit7', '7', 'Llamar Sacristán', () => sim().summon({ sacristan: 1 }));
    this.add('Digit8', '8', 'Llamar 20 mezclados', () => sim().summon(WAVES[WAVES.length - 1]!));
    this.add('Digit9', '9', 'Llamar al Campanero', () => sim().summon({ campanero: 1 }));
    this.add('KeyJ', 'J', 'Llamar a la Madre de Cera', () => sim().summon({ madre: 1 }));
    this.add('KeyM', 'M', 'Ir al siguiente punto de reunión', () => sim().region?.skip());
    this.add('Digit0', '0', 'Eliminar llamados', () => sim().clearHostiles());
    this.add('KeyB', 'B', 'Volúmenes de golpe', () => (s.hitboxes = !s.hitboxes), () => s.hitboxes);
    this.add('KeyI', 'I', 'Invencible', () => (sim().debug.invincible = !sim().debug.invincible), () => sim().debug.invincible);
    this.add('KeyG', 'G', 'Congelar IA', () => (sim().debug.freezeAi = !sim().debug.freezeAi), () => sim().debug.freezeAi);
    this.add('KeyT', 'T', 'Cámara lenta', () => (s.timeScale = SPEEDS[(SPEEDS.indexOf(s.timeScale) + 1) % SPEEDS.length]!), () => s.timeScale !== 1);
    this.add('KeyP', 'P', 'Detener simulación', () => (s.paused = !s.paused), () => s.paused);
    this.add('KeyN', 'N', 'Avanzar un tick', () => (s.paused = s.stepOnce = true));
    this.add('KeyL', 'L', 'Vida y Repique al máximo', () => {
      sim().player.hp = sim().player.maxHp;
      sim().repique.charge = 1;
    });
    this.add('KeyK', 'K', 'Subir un rango', () => (sim().style.value = Math.min(MAX_RANK, sim().style.rank + 1) * RANK_STEP + 40));
    // El juego se queda quieto mientras se escucha.
    this.add('KeyU', 'U', 'Sala de sonido', () => (s.paused = room.toggle()), () => room.open);
    room.onClose = () => (s.paused = false);
    parent.append(this.root);
  }

  private add(key: string, cap: string, label: string, run: () => void, on?: () => boolean): void {
    const node = document.createElement('button');
    node.type = 'button';
    node.append(label, Object.assign(document.createElement('kbd'), { textContent: cap }));
    node.addEventListener('click', () => {
      run();
      node.blur();
    });
    this.items.push({ key, node, run, on });
    this.root.append(node);
  }

  toggle(): void {
    this.state.on = !this.state.on;
    this.root.hidden = !this.state.on;
    if (!this.state.on && this.room.open) this.room.toggle();
    if (!this.state.on) Object.assign(this.state, { hitboxes: false, timeScale: 1, paused: false });
  }

  key(code: string): void {
    if (this.state.on) this.items.find((i) => i.key === code)?.run();
  }

  update(perf: { fps: number; simMs: number; frameMs: number; draws: number; tris: number; ratio: number }): void {
    if (!this.state.on) return;
    const sim = this.sim();
    const p = sim.player;
    this.text.textContent = [
      `${perf.fps.toFixed(0)} fps · cuadro ${perf.frameMs.toFixed(1)} ms · sim ${perf.simMs.toFixed(2)} ms`,
      `${perf.draws} llamadas · ${(perf.tris / 1000).toFixed(0)}k tri · res ×${perf.ratio.toFixed(2)}`,
      `tick ${sim.tick} · ×${this.state.timeScale}`,
      `${sim.character.name}: ${p.state}${p.attack ? ` ${p.attack.id}` : ''} t${p.fsm.t}${p.freeze ? ` [parón ${p.freeze}]` : ''}`,
      `vel ${p.speed.toFixed(1)} / ${p.vel.y.toFixed(1)} · vida ${p.hp.toFixed(0)}${p.counter ? ` · contra ${p.counter}` : ''}`,
      `resonancia ${sim.style.value.toFixed(0)} · repique ${(sim.repique.charge * 100).toFixed(0)} %`,
      ...(sim.region ? [`región: ${sim.region.checkpoint.id} · ${sim.region.fight ? `${sim.region.fight.def.id} ${sim.region.fight.wave + 1}` : 'sin pelea'} · jefe ${sim.region.boss.stage} ${sim.region.progress.boss}`] : []),
      `enemigos ${sim.hostiles} · turnos ${sim.director.active}/${sim.director.rules.maxAttackers}`,
    ].join('\n');
    for (const i of this.items) i.node.classList.toggle('on', i.on?.() ?? false);
  }
}
