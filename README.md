# HomeWork

Turn your syllabus into a house, then clear it room by room before the exams wake up.

**Play it now: https://sudipking.github.io/HomeWork-Game/**

![Title screen](docs/title.jpg)

## How it works

1. Walk up to a ruin and upload your syllabus, homework and readings. Each file only counts once, so the same syllabus cannot build two houses.
2. Check the dates it found, fix anything that is wrong, and build the house.
3. Every week is a room. Every assignment hangs on the wall with its due date and how long it should take.
4. Exams are monsters. Get 7 of 10 questions right to beat one.
5. Finish everything to score 100/100 and turn the house gold.

New homework during the term? Press `T`, then **Add**, to drop in more files or type it in. You can edit or remove any assignment later.

Watch out for the clock. It carries your most urgent deadline, and it gets bigger and faster as you run out of time.

| Your house | Your plan | An exam |
|---|---|---|
| ![A class house at night](docs/house.jpg) | ![The Today screen](docs/today.jpg) | ![A monster fight](docs/fight.jpg) |

## Run it on your computer

You need [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org) 22.13 or newer. Check with `node -v`.

**1. Clone it**

```bash
git clone https://github.com/SudipKing/HomeWork-Game.git
```

**2. Go into the folder**

```bash
cd HomeWork-Game
```

**3. Install what it needs** (only the first time)

```bash
npm install
```

**4. Start it**

```bash
npm run dev
```

**5. Open http://localhost:5173 in your browser.** If that port is busy, use the address shown in the terminal.

Press `Ctrl + C` in the terminal to stop it.

## Controls

| Key | What it does |
|---|---|
| `W` `A` `S` `D` or arrows | Walk |
| `Shift` | Run |
| `Space` | Hop, which also gets you over a fence |
| Drag | Look around |
| `E` | Use a door, note or monster |
| `T` | Today's plan |
| `L` | Quest log |
| `Esc` | Close a panel |

On a phone, use the joystick and tap things.

## Good to know

- **It saves by itself**, in the browser you are using. Clearing your browser data deletes it.
- **Keep a backup.** Press **Save a backup** on the title screen or at the bottom of the quest log. To move to another browser or device, press **Restore a backup** on the title screen there. The file holds the text of your course files, so keep it private.
- **Your files stay in your browser.** Nothing is uploaded to a server.
- **On a shared computer,** press **Start over** on the title screen when you are done. It deletes everything.
- **It reads** PDF, Word (.docx), text, Markdown, CSV and HTML. Scanned PDFs, slides and old .doc files do not work.
- **Always check the dates** against your syllabus. It can misread unusual layouts.

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Run the quick tests |
| `npm run checks` | Play the game in a real browser, 3D and phone sizes included. Needs Chrome and takes several minutes |
| `npm run check` | Check the types |
| `npm run build` | Build the site into `dist` |
| `npm run preview` | Try the built site |

Every push to `main` runs all of these and publishes the site only if they pass.

## Where things are in the code

`index.html` only loads the page. Everything else is in `src`, one job per file.

| To check or change | Look in |
|---|---|
| What stops you, and how you slide along it | `src/world/physics/` |
| The solid shape of each piece of furniture | `src/world/physics/footprints.ts` |
| Walking, running and hopping | `src/world/movement.ts` and `src/world/player.ts` |
| Which door or note you can use | `src/world/targeting.ts` |
| Trees, rocks, fences, lamps and the rest of the valley | `src/world/scenery/`, one file each |
| Houses and ruins | `src/world/buildings/` |
| The hall, a week's room, an exam | `src/world/hall.ts`, `room.ts`, `arena.ts` |
| The clock that chases you | `src/world/chase.ts` |
| Panels and buttons | `src/ui/` |
| Reading files and finding dates | `src/engine/` |
| The study plan | `src/plan/` |
| Saving and backups | `src/state/` |
| The browser checks | `checks/` |

## License

[MIT](LICENSE)
