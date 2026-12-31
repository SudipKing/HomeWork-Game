# HomeWork

Turn your syllabus into a house, then clear it room by room before the exams wake up.

Based on [Student Helper](https://github.com/aliarsalanwafaee-41/student-helper-extension) by aliarsalanwafaee-41.

![Title screen](docs/title.jpg)

## How it works

1. Walk up to a ruin and upload your syllabus, homework and readings.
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
| `npm test` | Run the tests |
| `npm run check` | Check the types |
| `npm run build` | Build the site into `dist` |
| `npm run preview` | Try the built site |

Every push to `main` publishes the site, once GitHub Pages is turned on for the repo (Settings > Pages > Source: GitHub Actions).

## License

[MIT](LICENSE)
