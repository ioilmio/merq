export interface Booking {
  id: string;
  roomId: string;
  start: number;
  end: number;
}

export interface Room {
  id: string;
  capacity: number;
}

export interface BookingInput {
  id?: string;
  roomId: string;
  start: number;
  end: number;
}

export type BookingResult =
  | { success: true; booking: Booking }
  | { success: false; reason: string };

export type SetCapacityResult =
  | { success: true }
  | { success: false; reason: string };

export interface Snapshot {
  bookings: Booking[];
  rooms: Room[];
  nextId: number;
}

export interface Store {
  load(): Snapshot;
  save(snapshot: Snapshot): void;
}
