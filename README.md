# Booking Engine

Motore di prenotazione sale in TypeScript, eseguibile da terminale con persistenza JSON e con una semplice UI web statica.

## Scelte di design

- Intervalli semi-aperti `[start, end]`: due prenotazioni che toccano in un punto non si sovrappongono.
- Capacità gestita con uno sweep line sugli eventi `+1`/`-1`, ordinando i `-1` prima dei `+1` a parità di tempo per trattare correttamente i confini.
- Persistenza: file JSON condiviso (`data/bookings.json`) usato sia dal CLI che dalla UI; la UI legge e scrive i dati tramite un piccolo server Node (`scripts/server.js`) con endpoint `/api/data`.

## Vincoli

- Gli orari sono ore del giorno: `start` e `end` devono essere interi compresi tra `0` e `23`.
- Gli identificativi sala vengono normalizzati: rimossi spazi iniziali/finali, spazi multipli interni compressi in uno solo, e ID vuoti rifiutati. Funziona sia da CLI che da UI.

## Configurazione UI

La UI è controllata da flag, lette da `.env` o dalle variabili d'ambiente e scritte in `ui/env.js` da `scripts/build-ui-env.js`:

- `UI_USER_FACING=true` — nasconde il campo capacità e impedisce di creare nuove sale o modificare la capacità dalla UI; l'utente può prenotare solo sale già esistenti.
- `UI_ROOM_LIST=true` — esporta la configurazione `roomList` per la UI (attualmente l'app mostra comunque la griglia delle sale).

```bash
# modalità utente con griglia sale attiva
pnpm run ui
# modifica .env o le variabili d'ambiente e riavvia per applicare i cambiamenti
```

## Comportamento UI

La UI carica e salva i dati tramite l'endpoint `/api/data` del server (`data/bookings.json`). Mostra una griglia delle sale esistenti con la relativa capacità (`K=n`); selezionando una sala vengono elencati gli slot liberi di un'ora e proposta la prenotazione più immediata. In caso di rifiuto, viene mostrato il prossimo slot libero disponibile.


## Comandi

```bash
# install
pnpm install

# build
pnpm run build

# demo con scenari di esempio
pnpm run demo

# CLI
node dist/src/cli.js book --room R1 --start 9 --end 11
node dist/src/cli.js book --room R1 --start 9 --end 11 --id my-id --capacity 2
node dist/src/cli.js available --room R1 --start 11 --end 13
node dist/src/cli.js next --room R1 --duration 2 --after 9
node dist/src/cli.js get --id my-id
node dist/src/cli.js list
node dist/src/cli.js list --room R1
node dist/src/cli.js capacity --room R1 --capacity 2

# UI
pnpm run ui
# apri http://127.0.0.1:8080
```

## Struttura

- `src/engine.ts` — core `BookingEngine` con prenotazioni, disponibilità, controllo capacità e prossimo slot libero.
- `src/types.ts` — interfacce e tipi condivisi.
- `src/store.ts` — persistenza JSON su `data/bookings.json`.
- `src/cli.ts` — CLI completo.
- `src/main.ts` — scenari dimostrativi in memoria.
- `scripts/build-ui-env.js` — genera `ui/env.js` da `.env` o variabili d'ambiente.
- `scripts/server.js` — server Node statico + endpoint `/api/data`.
- `ui/index.html`, `ui/style.css`, `ui/app.js`, `ui/env.js` — UI web.

## Scala (Fase 4)

Con 10 milioni di prenotazioni lo sweep line su eventi diventa O(n log n) per chiamata, troppo lento.
Per rendere le operazioni sub-lineari:

- `isAvailable` e `book` → interval tree / albero degli intervalli per trovare sovrapposizioni in O(log n).
- Controllo capacità → segment tree o Fenwick tree con coordinate compression e range-add/range-max per O(log N).
- `nextFreeSlot` → mantenere un albero ordinato degli slot liberi o una struttura degli intervalli vuoti, aggiornata ad ogni inserimento.
