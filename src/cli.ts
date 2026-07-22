import { BookingEngine } from './engine.js';
import { JsonFileStore } from './store.js';

const DATA_PATH = './data/bookings.json';
const USAGE = `Usage: node dist/src/cli.js <command> [options]

Commands:
  book --room <roomId> --start <n> --end <n> [--id <id>] [--capacity <k>]
  available --room <roomId> --start <n> --end <n>
  next --room <roomId> --duration <n> [--after <n>]
  get --id <id>
  list [--room <roomId>]
  capacity --room <roomId> --capacity <n>
`;

const args = process.argv.slice(2);
const command = args[0];

if (!command || command === '--help' || command === '-h') {
  console.log(USAGE);
  process.exit(0);
}

const flags: Record<string, string | undefined> = {};
for (let i = 1; i < args.length; i++) {
  const arg = args[i];
  if (arg.startsWith('--')) {
    const key = arg.slice(2);
    const next = args[i + 1];
    if (next && !next.startsWith('--')) {
      flags[key] = next;
      i++;
    } else {
      flags[key] = 'true';
    }
  }
}

function fail(message: string): never {
  console.error(`Error: ${message}`);
  console.error(USAGE);
  process.exit(1);
}

function getString(name: string): string {
  const value = flags[name];
  if (!value) fail(`missing --${name}`);
  return value;
}

function getNumber(name: string): number {
  const value = flags[name];
  if (value === undefined) fail(`missing --${name}`);
  const n = Number(value);
  if (!Number.isInteger(n)) fail(`--${name} must be an integer`);
  return n;
}

function optionalNumber(name: string): number | undefined {
  const value = flags[name];
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n)) fail(`--${name} must be an integer`);
  return n;
}

const engine = new BookingEngine(new JsonFileStore(DATA_PATH));

switch (command) {
  case 'book': {
    const roomId = getString('room');
    const start = getNumber('start');
    const end = getNumber('end');
    const id = flags.id;
    const capacity = optionalNumber('capacity');

    if (capacity !== undefined) {
      const capResult = engine.setCapacity(roomId, capacity);
      if (!capResult.success) {
        console.log(`Rejected: ${capResult.reason}`);
        process.exit(0);
      }
    }

    const result = engine.book({ id, roomId, start, end });
    if (result.success) {
      const b = result.booking;
      console.log(`Accepted: ${b.id} ${b.roomId} [${b.start},${b.end})`);
    } else {
      console.log(`Rejected: ${result.reason}`);
    }
    break;
  }

  case 'available': {
    const roomId = getString('room');
    const start = getNumber('start');
    const end = getNumber('end');
    console.log(engine.isAvailable(roomId, start, end));
    break;
  }

  case 'next': {
    const roomId = getString('room');
    const duration = getNumber('duration');
    const after = optionalNumber('after') ?? 0;
    const slot = engine.nextFreeSlot(roomId, duration, after);
    console.log(slot === null ? 'null' : slot);
    break;
  }

  case 'get': {
    const id = getString('id');
    const booking = engine.getBooking(id);
    console.log(booking === undefined ? 'not found' : JSON.stringify(booking));
    break;
  }

  case 'list': {
    const roomId = flags.room;
    const bookings = roomId
      ? engine.getBookingsByRoom(roomId)
      : [...engine.getBookingsByRoom('')]; // fallback if no room
    if (!roomId) {
      const all = [...engine.getRooms().flatMap((r) => engine.getBookingsByRoom(r.id))];
      console.log(JSON.stringify(all, null, 2));
    } else {
      console.log(JSON.stringify(bookings, null, 2));
    }
    break;
  }

  case 'capacity': {
    const roomId = getString('room');
    const capacity = getNumber('capacity');
    const result = engine.setCapacity(roomId, capacity);
    console.log(result.success ? 'Capacity set' : `Failed: ${result.reason}`);
    break;
  }

  default:
    fail(`unknown command: ${command}`);
}
