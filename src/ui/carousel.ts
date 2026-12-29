import { clamp } from '../core/math';

/** Cifras de la lista de caras. Segundos y caras. */
export const CAROUSEL = {
  /** Lo que tarda en encajar. */
  time: 0.2,
  /** Muelle: llega frenando y se pasa un 4 % antes de quedarse. */
  freq: 22.4,
  damp: 23.3,
  /** Ni pulsando sin parar corre más: así el rebote sigue siendo leve. */
  fastest: 30,
  /** Al mantener: espera, y luego una cada tanto. */
  wait: 0.35,
  every: 0.12,
} as const;

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Lista circular con un muelle: se mueve la lista, no el marcador. No sabe nada de caras ni de pantallas. */
export class Carousel {
  /** Señalada, sin dar la vuelta: crece sin fin en cualquiera de los dos sentidos. */
  private target = 0;
  /** Lo que falta para llegar, en caras, y a qué velocidad va. */
  private gap = 0;
  private speed = 0;
  private clock: number = CAROUSEL.time;
  moving = false;

  constructor(readonly size: number) {}

  get index(): number {
    return mod(this.target, this.size);
  }
  /** Se planta en una sin moverse. */
  set(i: number): void {
    this.target = i;
    this.gap = this.speed = 0;
    this.moving = false;
  }
  /** Se puede pedir en cualquier momento: sigue desde donde esté y con la velocidad que lleve. */
  step(d: number): void {
    this.target += d;
    // Una vuelta entera de más no se ve: se descuenta.
    this.gap = (this.gap - d) % this.size;
    this.clock = 0;
    this.moving = true;
  }
  /** Cuántas hay hasta una, por el camino corto. */
  way(i: number): number {
    const d = mod(i - this.target, this.size);
    return d > this.size / 2 ? d - this.size : d;
  }
  /** Avanza y dice si acaba de encajar. Exacto con cualquier `dt`. */
  update(dt: number): boolean {
    if (!this.moving) return false;
    const { freq: w, damp: a } = CAROUSEL;
    const { gap: x, speed: v } = this;
    const [c, s, e] = [Math.cos(w * dt), Math.sin(w * dt), Math.exp(-a * dt)];
    this.gap = e * (x * c + ((v + a * x) / w) * s);
    this.speed = clamp(e * (v * c - ((a * v + (a * a + w * w) * x) / w) * s), -CAROUSEL.fastest, CAROUSEL.fastest);
    this.clock += dt;
    if (this.clock < CAROUSEL.time - 1e-6 || Math.abs(this.gap) > 0.02) return false;
    this.gap = this.speed = 0;
    this.moving = false;
    return true;
  }
  /** A cuántas caras del centro está una: 0 en medio, negativo por encima. */
  offset(i: number): number {
    const n = this.size;
    return mod(i - this.target - this.gap + n / 2, n) - n / 2;
  }
}

/** Una dirección mantenida: espera y repite. Devuelve cuántas veces toca en este cuadro. */
export class Repeater {
  private dir = 0;
  private left = 0;

  /** Vuelve a esperar desde el principio. */
  reset(): void {
    this.dir = 0;
  }
  update(dir: number, dt: number): number {
    if (dir !== this.dir) {
      this.dir = dir;
      this.left = CAROUSEL.wait;
      return 0;
    }
    if (!dir) return 0;
    let n = 0;
    for (this.left -= dt; this.left <= 1e-6; this.left += CAROUSEL.every) n++;
    return n;
  }
}
