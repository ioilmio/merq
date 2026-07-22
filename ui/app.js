import { BookingEngine, normalizeRoomId } from '../dist/src/engine.js';
import { UI_CONFIG } from './env.js';

const engine = new BookingEngine();
const API_URL = '/api/data';

async function loadData() {
  try {
    const res = await fetch(API_URL);
    if (res.ok) {
      const snapshot = await res.json();
      engine.loadFromSnapshot(snapshot);
    }
  } catch (err) {
    // Keep the default empty engine state.
  }
}

async function saveData() {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(engine.toSnapshot()),
    });
    if (!res.ok) {
      setStatus('error', 'Errore nel salvataggio dei dati');
    }
  } catch (err) {
    setStatus('error', 'Errore nel salvataggio dei dati');
  }
}

const statusEl = document.getElementById('status');
const emptyEl = document.getElementById('empty');
const slotsListEl = document.getElementById('available-slots');
const form = document.getElementById('book-form');
const roomGrid = document.getElementById('room-grid');
const roomCountEl = document.getElementById('room-count');
const slotSuggestionEl = document.getElementById('slot-suggestion');
const selectedRoomInput = document.getElementById('selected-room');
const startInput = document.getElementById('start');
const endInput = document.getElementById('end');
const capacityInput = document.getElementById('capacity');

function setStatus(type, message) {
  statusEl.className = `status ${type}`;
  statusEl.textContent = message;
}

function clearStatus() {
  statusEl.className = 'status';
  statusEl.textContent = '';
}

let selectedRoomId = '';

function formatSlot(start, end) {
  return `${String(start).padStart(2, '0')}:00 - ${String(end).padStart(2, '0')}:00`;
}

function getAvailableSlots(roomId, duration) {
  const slots = [];
  let after = 9;
  while (after <= 23 - duration) {
    const slot = engine.nextFreeSlot(roomId, duration, after);
    if (slot === null) break;
    slots.push(slot);
    after = slot + 1;
  }
  return slots;
}

function getDurationFromInputs() {
  const start = Number(startInput.value);
  const end = Number(endInput.value);
  if (Number.isInteger(start) && Number.isInteger(end) && end > start) {
    return end - start;
  }
  return 1;
}

function renderSuggestion() {
  slotSuggestionEl.style.display = 'none';
  slotSuggestionEl.innerHTML = '';

  if (!selectedRoomId) return;

  const duration = getDurationFromInputs();
  const slot = engine.nextFreeSlot(selectedRoomId, duration, 9);

  if (slot === null) {
    slotSuggestionEl.style.display = 'block';
    slotSuggestionEl.innerHTML = '<span class="slot-empty">Nessuno slot libero disponibile</span>';
    return;
  }

  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'slot-pill';
  pill.textContent = `Prenota subito: ${formatSlot(slot, slot + duration)}`;
  pill.addEventListener('click', () => {
    startInput.value = slot;
    endInput.value = slot + duration;
    updateSlots();
  });

  slotSuggestionEl.style.display = 'block';
  slotSuggestionEl.appendChild(pill);
}

function renderSlots() {
  slotsListEl.innerHTML = '';

  if (!selectedRoomId) {
    emptyEl.style.display = 'block';
    emptyEl.textContent = 'Seleziona una sala per visualizzare gli slot disponibili';
    return;
  }

  const duration = getDurationFromInputs();
  const slots = getAvailableSlots(selectedRoomId, duration);

  if (slots.length === 0) {
    emptyEl.style.display = 'block';
    emptyEl.textContent = 'Nessuno slot libero per questa sala';
  } else {
    emptyEl.style.display = 'none';
    for (const start of slots) {
      const li = document.createElement('li');
      li.textContent = formatSlot(start, start + duration);
      li.addEventListener('click', () => {
        startInput.value = start;
        endInput.value = start + duration;
        updateSlots();
      });
      slotsListEl.appendChild(li);
    }
  }
}

function updateSlots() {
  renderSlots();
  renderSuggestion();
}

function renderRooms() {
  const allRooms = engine.getRooms().slice().sort((a, b) => a.id.localeCompare(b.id));
  const total = allRooms.length;
  const rooms = allRooms.slice(0, 20);

  roomGrid.innerHTML = '';

  if (rooms.length === 0) {
    roomGrid.innerHTML = '<p class="slot-empty">Nessuna sala disponibile. Crea sale via CLI.</p>';
    roomCountEl.textContent = '';
    return;
  }

  for (const room of rooms) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'room-btn';
    if (room.id === selectedRoomId) {
      btn.classList.add('selected');
    }
    btn.innerHTML = `<span>${room.id}</span><span class="capacity">K=${room.capacity}</span>`;
    btn.addEventListener('click', () => {
      selectedRoomId = room.id;
      selectedRoomInput.value = room.id;
      updateSlots();
      renderRooms();
    });
    roomGrid.appendChild(btn);
  }

  if (total > 20) {
    roomCountEl.textContent = `Visualizzate 20 di ${total} sale`;
  } else {
    roomCountEl.textContent = '';
  }

  if (selectedRoomId && !rooms.some((r) => r.id === selectedRoomId)) {
    selectedRoomId = '';
    selectedRoomInput.value = '';
  }
}

function initUi() {
  if (UI_CONFIG.userFacing) {
    capacityInput.style.display = 'none';
    capacityInput.disabled = true;
  } else {
    capacityInput.style.display = 'block';
    capacityInput.disabled = false;
  }
}

function render() {
  updateSlots();
  renderRooms();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  clearStatus();

  const roomId = normalizeRoomId(selectedRoomId);
  const start = Number(startInput.value);
  const end = Number(endInput.value);
  const capacityValue = UI_CONFIG.userFacing ? '' : capacityInput.value.trim();
  const capacity = capacityValue ? Number(capacityValue) : undefined;

  if (roomId === '') {
    setStatus('error', 'Seleziona una sala dalla griglia');
    return;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < 0 || start > 23 || end > 23) {
    setStatus('error', 'Orari devono essere interi compresi tra 0 e 23');
    return;
  }
  if (start >= end) {
    setStatus('error', 'L\'inizio deve essere minore della fine');
    return;
  }
  if (capacity !== undefined && (!Number.isInteger(capacity) || capacity < 1)) {
    setStatus('error', 'La capacità deve essere un intero >= 1');
    return;
  }

  if (UI_CONFIG.userFacing && !engine.getRooms().some((r) => r.id === roomId)) {
    setStatus('error', 'Sala non disponibile');
    return;
  }

  setStatus('loading', 'Verifica in corso...');

  // small artificial delay to show the loading state
  setTimeout(async () => {
    if (capacity !== undefined) {
      const capResult = engine.setCapacity(roomId, capacity);
      if (!capResult.success) {
        setStatus('error', `Capacità non impostata: ${capResult.reason}`);
        return;
      }
      await saveData();
    }

    const result = engine.book({ roomId, start, end });
    if (result.success) {
      setStatus('success', `Accettata: ${result.booking.id}`);
    } else {
      const duration = end - start;
      const next = engine.nextFreeSlot(roomId, duration, start);
      let message = `Rifiutata: ${result.reason}`;
      if (next !== null) {
        message += `. Prossimo slot libero: [${next}, ${next + duration})`;
      } else {
        message += `. Nessuno slot libero a partire da ${start}`;
      }
      setStatus('error', message);
    }

    await saveData();
    if (result.success) {
      startInput.value = '';
      endInput.value = '';
    }
    render();
  }, 250);
});

startInput.addEventListener('input', updateSlots);
endInput.addEventListener('input', updateSlots);

async function bootstrap() {
  await loadData();
  initUi();
  render();
}

bootstrap();
