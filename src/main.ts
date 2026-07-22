import { BookingEngine } from './engine.js';

const engine = new BookingEngine();

console.log('=== Fase 2 esempio ===');
const b1 = engine.book({ roomId: 'R1', start: 9, end: 11 });
const b2 = engine.book({ roomId: 'R1', start: 13, end: 14 });
console.log('book [9,11):', b1.success ? b1.booking.id : b1.reason);
console.log('book [13,14):', b2.success ? b2.booking.id : b2.reason);

console.log('isAvailable(R1, 11, 13):', engine.isAvailable('R1', 11, 13)); // true
console.log('isAvailable(R1, 10, 12):', engine.isAvailable('R1', 10, 12)); // false
console.log('nextFreeSlot(R1, 2, 9):', engine.nextFreeSlot('R1', 2, 9)); // 11
console.log('nextFreeSlot(R1, 3, 9):', engine.nextFreeSlot('R1', 3, 9)); // 14

console.assert(engine.isAvailable('R1', 11, 13) === true);
console.assert(engine.isAvailable('R1', 10, 12) === false);
console.assert(engine.nextFreeSlot('R1', 2, 9) === 11);
console.assert(engine.nextFreeSlot('R1', 3, 9) === 14);

console.log('\n=== Fase 3 esempio ===');
const engine2 = new BookingEngine();
engine2.setCapacity('R1', 2);
const r1 = engine2.book({ roomId: 'R1', start: 9, end: 12 });
const r2 = engine2.book({ roomId: 'R1', start: 10, end: 13 });
console.log('K=2 book [9,12):', r1.success ? 'accepted' : r1.reason);
console.log('K=2 book [10,13):', r2.success ? 'accepted' : r2.reason);
console.assert(r1.success === true);
console.assert(r2.success === true);

const rejected = engine2.book({ roomId: 'R1', start: 11, end: 14 });
console.log('K=2 book [11,14):', rejected.success ? 'accepted' : `rejected (${rejected.reason})`); // capacity
console.assert(rejected.success === false);

const accepted = engine2.book({ roomId: 'R1', start: 12, end: 14 });
console.log('K=2 book [12,14):', accepted.success ? 'accepted' : `rejected (${accepted.reason})`);
console.assert(accepted.success === true);

console.log('\n=== Casi limite ===');
const emptyRoom = engine.nextFreeSlot('R2', 2, 0);
console.log('nextFreeSlot su sala vuota R2:', emptyRoom); // 0
console.assert(emptyRoom === 0);

const invalid = engine.book({ roomId: 'R1', start: 15, end: 14 });
console.log('intervallo invalido:', invalid.success ? 'accepted' : invalid.reason);
console.assert(invalid.success === false);

const negative = engine.book({ roomId: 'R1', start: -1, end: 2 });
console.log('orario negativo:', negative.success ? 'accepted' : negative.reason);
console.assert(negative.success === false);

const touching = engine.isAvailable('R1', 14, 15);
console.log('prenotazione che finisce a 14 e query [14,15):', touching); // true
console.assert(touching === true);

const outOfRange = engine.book({ roomId: 'R1', start: 22, end: 24 });
console.log('orario >23:', outOfRange.success ? 'accepted' : outOfRange.reason);
console.assert(outOfRange.success === false);

const endOfDay = engine.book({ roomId: 'R1', start: 22, end: 23 });
console.log('ultima ora del giorno [22,23):', endOfDay.success ? 'accepted' : endOfDay.reason);
console.assert(endOfDay.success === true);

console.log('\n=== Normalizzazione roomId ===');
const normalized = engine.book({ roomId: '  R1  ', start: 11, end: 12 });
console.log('prenotazione con spazi:', normalized.success ? normalized.booking.roomId : normalized.reason);
console.assert(normalized.success === true && normalized.booking.roomId === 'R1');

const whitespaceRoom = engine.book({ roomId: '   ', start: 9, end: 11 });
console.log('sala solo spazi:', whitespaceRoom.success ? 'accepted' : whitespaceRoom.reason);
console.assert(whitespaceRoom.success === false);

console.assert(engine.isAvailable(' R1 ', 12, 13) === true);
