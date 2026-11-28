# FKZI DROP — demo casino

Informatics project for the **Фаховий коледж зв’язку та інформатизації** (Professional College of Communications and Informatization): a casino website with slots and a **demo (virtual) balance**.
No real money is used anywhere.

Owners: **Nikita Viderskyi** (founder & CEO), **Oleksii Vavilov**, **Nikita Hei**.

## How to run
- **Online (also on a phone):** https://knexxd.github.io/fkzi-drop/
- **Offline:** just open `index.html` in a browser (Chrome / Edge / Firefox). Nothing to install.

## Features
- 24 games from 7 (fictional) providers:
  - 13 video slots 5x3 (10 lines, WILD, SCATTER, free spins x3 with extra wilds, bonus buy)
  - 5 tumble slots 6x5 (pay anywhere 8+, cascades, free spins with multipliers up to x100)
  - 3 classic slots 3x3
  - Originals: Mines, Dice, Crash
- Slot RTP ≈ 94.5% like real casinos (calibrated by simulation): ~half of wins are smaller than the bet, bonus every ~240 (video) / ~450 (tumble) spins; originals 99%
- Sign up / log in, $1000 welcome balance, wallet (demo deposit / withdraw), transactions
- Bet history, statistics, VIP levels with rakeback
- Daily bonus, fortune wheel, promo codes
- Autoplay, turbo, sound, Space = spin
- English / Ukrainian, USD / UAH (1 USD = 41.5 UAH)

## Promo codes
`WELCOME` (+$100), `FKZI2026` (+$250), `LUCKY7` (+$77), `INFORMATIKA` (+$500), `FIDI MIDI` (+$676)

## Files
- `index.html` — page shell
- `css/style.css` — design
- `css/slots-fx.css` — slot animations (lights, paylines, anticipation, big wins)
- `js/data.js` — site name, owners, providers, games, promo codes, VIP
- `js/i18n.js` — EN / UK translations
- `js/engine.js` — slot math (spins, wins, free spins, RTP)
- `js/app.js` — accounts, balance, router, pages
- `js/slots.js` — slot machine UI and animations
- `js/originals.js` — Mines, Dice, Crash

All data is stored in the browser's localStorage (passwords are hashed with a simple demo hash —
this is a learning project, not real security).
