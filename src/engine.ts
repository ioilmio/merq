import type {
  Booking,
  BookingInput,
  BookingResult,
  Room,
  SetCapacityResult,
  Snapshot,
  Store,
} from './types.js';

const MAX_HOUR = 23;

export function normalizeRoomId(roomId: unknown): string {
  if (typeof roomId !== 'string') return '';
  return roomId.trim().replace(/\s+/g, ' ');
}

export class BookingEngine {
  private bookingsById = new Map<string, Booking>();
  private bookingsByRoom = new Map<string, Booking[]>();
  private rooms = new Map<string, Room>();
  private nextId = 1;

  constructor(private readonly store?: Store) {
    if (this.store) {
      const snapshot = this.store.load();
      this.loadFromSnapshot(snapshot);
    }
  }

  /**
   * Replace the in-memory state with a snapshot and persist it.
   * Used by the UI when importing a JSON file.
   */
  loadFromSnapshot(snapshot: Snapshot): void {
    this.bookingsById.clear();
    this.bookingsByRoom.clear();
    this.rooms.clear();

    for (const booking of snapshot.bookings) {
      const roomId = normalizeRoomId(booking.roomId);
      const normalized = { ...booking, roomId };
      this.bookingsById.set(normalized.id, normalized);
      const list = this.bookingsByRoom.get(roomId) ?? [];
      list.push(normalized);
      this.bookingsByRoom.set(roomId, list);
    }

    for (const room of snapshot.rooms) {
      const normalized = { ...room, id: normalizeRoomId(room.id) };
      this.rooms.set(normalized.id, normalized);
    }

    this.nextId =
      typeof snapshot.nextId === 'number' && snapshot.nextId >= 1
        ? snapshot.nextId
        : this.inferNextId();

    for (const list of this.bookingsByRoom.values()) {
      list.sort((a, b) => a.start - b.start || a.end - b.end);
    }

    this.save();
  }

  toSnapshot(): Snapshot {
    return {
      bookings: [...this.bookingsById.values()],
      rooms: [...this.rooms.values()],
      nextId: this.nextId,
    };
  }

  private inferNextId(): number {
    let max = 0;
    for (const id of this.bookingsById.keys()) {
      if (id.startsWith('b-')) {
        const n = Number(id.slice(2));
        if (!Number.isNaN(n) && n > max) max = n;
      }
    }
    return max + 1;
  }

  private save(): void {
    this.store?.save(this.toSnapshot());
  }

  private generateId(): string {
    let id: string;
    do {
      id = `b-${this.nextId++}`;
    } while (this.bookingsById.has(id));
    return id;
  }

  private getRoom(rawRoomId: string): Room | undefined {
    const roomId = normalizeRoomId(rawRoomId);
    if (!roomId) return undefined;
    const existing = this.rooms.get(roomId);
    if (existing) return existing;
    const room: Room = { id: roomId, capacity: 1 };
    this.rooms.set(roomId, room);
    return room;
  }

  getCapacity(roomId: string): number {
    return this.getRoom(roomId)?.capacity ?? 1;
  }

  setCapacity(rawRoomId: string, capacity: number): SetCapacityResult {
    const roomId = normalizeRoomId(rawRoomId);
    if (!roomId) {
      return { success: false, reason: 'missing-room' };
    }
    if (!Number.isInteger(capacity) || capacity < 1) {
      return { success: false, reason: 'invalid-capacity' };
    }

    const currentMax = this.maxConcurrency(this.getRoomBookings(roomId));
    if (currentMax > capacity) {
      return {
        success: false,
        reason: `capacity-too-low: current-max-concurrency=${currentMax}`,
      };
    }

    this.rooms.set(roomId, { id: roomId, capacity });
    // ensure the room key exists even if it was empty before
    this.getRoom(roomId);
    this.save();
    return { success: true };
  }

  book(input: BookingInput): BookingResult {
    if (!Number.isInteger(input.start) || !Number.isInteger(input.end)) {
      return { success: false, reason: 'invalid-integers' };
    }
    if (input.start < 0 || input.end < 0) {
      return { success: false, reason: 'negative-time' };
    }
    if (input.start > MAX_HOUR || input.end > MAX_HOUR) {
      return { success: false, reason: 'out-of-range' };
    }
    if (input.start >= input.end) {
      return { success: false, reason: 'invalid-interval' };
    }
    const roomId = normalizeRoomId(input.roomId);
    if (!roomId) {
      return { success: false, reason: 'missing-room' };
    }

    if (input.id && this.bookingsById.has(input.id)) {
      return { success: false, reason: 'duplicate-id' };
    }

    const room = this.getRoom(roomId);
    if (!room) {
      return { success: false, reason: 'missing-room' };
    }

    const candidate: Booking = {
      id: input.id ?? 'tmp',
      roomId,
      start: input.start,
      end: input.end,
    };

    if (this.exceedsCapacity(room, candidate)) {
      return { success: false, reason: 'capacity' };
    }

    const id = input.id ?? this.generateId();
    candidate.id = id;

    this.bookingsById.set(id, candidate);
    const list = this.bookingsByRoom.get(roomId) ?? [];
    list.push(candidate);
    list.sort((a, b) => a.start - b.start || a.end - b.end);
    this.bookingsByRoom.set(roomId, list);

    this.save();
    return { success: true, booking: candidate };
  }

  getBooking(id: string): Booking | undefined {
    return this.bookingsById.get(id);
  }

  getBookingsByRoom(rawRoomId: string): Booking[] {
    const roomId = normalizeRoomId(rawRoomId);
    if (!roomId) return [];
    return this.getRoomBookings(roomId).slice();
  }

  getRooms(): Room[] {
    return [...this.rooms.values()];
  }

  /**
   * True if no existing booking in the room overlaps [start, end).
   * This is the Fase 2 overlap check and does not consider capacity.
   */
  isAvailable(rawRoomId: string, start: number, end: number): boolean {
    const roomId = normalizeRoomId(rawRoomId);
    if (!roomId) return false;
    if (!Number.isInteger(start) || !Number.isInteger(end)) return false;
    if (start >= end || start < 0 || end < 0 || start > MAX_HOUR || end > MAX_HOUR) return false;

    for (const b of this.getRoomBookings(roomId)) {
      if (b.start < end && start < b.end) return false;
    }
    return true;
  }

  /**
   * Earliest start >= `after` where a new booking of length `duration`
   * would not exceed the room capacity. Respects capacity K.
   */
  nextFreeSlot(rawRoomId: string, duration: number, after = 0): number | null {
    const roomId = normalizeRoomId(rawRoomId);
    if (!roomId) return null;
    if (!Number.isInteger(duration) || duration < 1) return null;
    if (!Number.isInteger(after) || after < 0 || after > MAX_HOUR) return null;

    const room = this.getRoom(roomId);
    if (!room) return null;
    const events = this.buildEvents(this.getRoomBookings(roomId));
    const capacity = room.capacity;

    let current = 0;
    let prev = Number.NEGATIVE_INFINITY;
    let i = 0;
    while (i < events.length) {
      const t = events[i].time;

      if (current < capacity) {
        const start = Math.max(after, prev);
        if (start < t && t - start >= duration && start + duration <= MAX_HOUR) {
          return start;
        }
      }

      // process all events at this time; ends (-1) come before starts (+1)
      // because -1 < +1, so touching intervals do not count as overlapping.
      while (i < events.length && events[i].time === t) {
        current += events[i].delta;
        i++;
      }
      prev = t;
    }

    if (current < capacity) {
      const start = Math.max(after, prev);
      if (start + duration <= MAX_HOUR) {
        return start;
      }
    }

    return null;
  }

  private getRoomBookings(rawRoomId: string): Booking[] {
    const roomId = normalizeRoomId(rawRoomId);
    if (!roomId) return [];
    return this.bookingsByRoom.get(roomId) ?? [];
  }

  private exceedsCapacity(room: Room, extra: Booking): boolean {
    const bookings = this.getRoomBookings(room.id);
    return this.maxConcurrency([...bookings, extra]) > room.capacity;
  }

  private maxConcurrency(bookings: Booking[]): number {
    const events = this.buildEvents(bookings);
    let current = 0;
    let max = 0;
    for (const event of events) {
      current += event.delta;
      if (current > max) max = current;
    }
    return max;
  }

  private buildEvents(
    bookings: Booking[],
  ): Array<{ time: number; delta: number }> {
    const events: Array<{ time: number; delta: number }> = [];
    for (const b of bookings) {
      events.push({ time: b.start, delta: 1 });
      events.push({ time: b.end, delta: -1 });
    }
    events.sort((a, b) => a.time - b.time || a.delta - b.delta);
    return events;
  }
}
