import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Snapshot, Store } from './types.js';

export class JsonFileStore implements Store {
  constructor(private readonly filePath: string) {}

  load(): Snapshot {
    if (!existsSync(this.filePath)) {
      return { bookings: [], rooms: [], nextId: 1 };
    }
    const raw = readFileSync(this.filePath, 'utf-8');
    return JSON.parse(raw) as Snapshot;
  }

  save(snapshot: Snapshot): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(snapshot, null, 2));
  }
}
