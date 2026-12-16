import { MAX_TRAIL_LENGTH } from '../constants';

interface TrailRing {
  coords: Float32Array; // Interleaved [x0, y0, z0, x1, y1, z1, ...]
  head: number; // Next write index (0..capacity-1)
  count: number; // Valid points stored (0..capacity)
}

/**
 * Zero-GC Float32Array ring-buffer pool for celestial body orbital trails (2D & 3D).
 * Eliminates per-frame array cloning ([...trail, pos]) and .shift() allocations.
 */
export class TrailRingPool {
  private readonly capacity: number;
  private readonly rings = new Map<string, TrailRing>();

  constructor(capacity: number = MAX_TRAIL_LENGTH) {
    this.capacity = capacity;
  }

  push(id: string, x: number, y: number, z: number = 0): void {
    let ring = this.rings.get(id);
    if (!ring) {
      ring = {
        coords: new Float32Array(this.capacity * 3),
        head: 0,
        count: 0,
      };
      this.rings.set(id, ring);
    }

    const offset = ring.head * 3;
    ring.coords[offset] = x;
    ring.coords[offset + 1] = y;
    ring.coords[offset + 2] = z;
    ring.head = (ring.head + 1) % this.capacity;
    if (ring.count < this.capacity) {
      ring.count += 1;
    }
  }

  /**
   * Iterates stored trail points in chronological order (oldest -> newest)
   * without allocating intermediate arrays or objects (2D projection).
   */
  forEachPoint(
    id: string,
    cb: (x: number, y: number, index: number, total: number) => void
  ): void {
    const ring = this.rings.get(id);
    if (!ring || ring.count < 2) return;
    const total = ring.count;
    const start = (ring.head - total + this.capacity) % this.capacity;
    for (let i = 0; i < total; i++) {
      const idx = ((start + i) % this.capacity) * 3;
      cb(ring.coords[idx], ring.coords[idx + 1], i, total);
    }
  }

  /**
   * Iterates stored 3D trail points in chronological order (oldest -> newest).
   */
  forEachPoint3D(
    id: string,
    cb: (x: number, y: number, z: number, index: number, total: number) => void
  ): void {
    const ring = this.rings.get(id);
    if (!ring || ring.count < 2) return;
    const total = ring.count;
    const start = (ring.head - total + this.capacity) % this.capacity;
    for (let i = 0; i < total; i++) {
      const idx = ((start + i) % this.capacity) * 3;
      cb(ring.coords[idx], ring.coords[idx + 1], ring.coords[idx + 2], i, total);
    }
  }

  getCount(id: string): number {
    return this.rings.get(id)?.count ?? 0;
  }

  prune(activeIds: Set<string>): void {
    for (const id of this.rings.keys()) {
      if (!activeIds.has(id)) {
        this.rings.delete(id);
      }
    }
  }

  clear(): void {
    this.rings.clear();
  }
}
