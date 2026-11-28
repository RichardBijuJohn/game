# Drift Legends

Drift Legends is a browser-based 2D arcade racing game built with JavaScript,
Phaser 3, and Vite. Its refreshed garage lets you tune your ride, then choose
from ten distinct circuits in a dedicated course preview before racing solo
or creating/joining a multiplayer room. All
visuals and audio are generated locally; no game asset downloads are required.

## Run locally

From the project folder, install dependencies and start the game:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. To use
global time-trial records locally, start the leaderboard API in a second
terminal:

```powershell
npm run api
```

The Vite development server proxies `/api` requests to the API on
`http://127.0.0.1:3001`. If the API is stopped, time trials still run and keep
local best laps, while the global leaderboard reports that it is unavailable.

To verify a production build:

```powershell
npm run build
npm run preview
```

## Global time trials

The track-selection screen links to a solo time-trial page with all ten
circuits and each circuit's global fastest laps. Time-trial races are one lap;
completed laps are submitted to the Node API, which keeps each driver's best
time per track and returns the top 50. Local best laps are stored separately in
the browser.

For production, build the client and run the API/static server together:

```powershell
npm run build
npm start
```

The server listens on port `3001` by default (override with `PORT`) and serves
the production `dist` directory as well as `/api`. Records are stored in
`server/data/lap-records.json`; set `LEADERBOARD_FILE` to a path on persistent
mounted storage when deploying, otherwise records may be lost when the
deployment is replaced.

The public leaderboard accepts anonymous lap submissions without account
verification or anti-cheat validation. It validates input and limits request
rates, but submitted times and driver names are not authenticated and should
not be treated as verified competition results.

## Controls

- **A / Left Arrow**: turn left
- **D / Right Arrow**: turn right
- **Space**: handbrake and drift
- Acceleration is automatic; steer and drift to stay on the racing line
- **R**: reset the car
- **Escape**: pause and resume
- **Enter / Space**: confirm the selected car and start a solo race
- **M**: open multiplayer from the garage

## Audio

Race sounds are generated locally with the browser Web Audio API, so the game
does not depend on external audio URLs. The first keyboard or pointer
interaction unlocks the audio context as required by browser autoplay rules.
Engine pitch follows speed, while drift, handbrake, collision, countdown, and
UI feedback use short synthesized effects. The race HUD includes mute and
volume controls; the settings persist in LocalStorage.

Touch controls are available as translucent on-screen buttons on touch-capable
devices. Desktop keyboard controls remain unchanged.

## Multiplayer

Creating and joining rooms requires an internet connection to reach the PeerJS
signaling service; race data is exchanged peer-to-peer after players connect.
Room creation retries code collisions and reports signaling timeouts so players
can retry if the matchmaking service or network is unavailable.

Transient smoke, dust, sparks, nitro flames, and skid marks are capped and
cleaned up automatically. Motion and collision timers use the frame delta with
a small upper bound, keeping the arcade handling responsive when the browser
temporarily drops frames.

## Project structure

```text
drift-legends/
├── public/assets/              # Reserved for original game assets
├── src/
│   ├── main.js                 # Phaser entry point
│   ├── game/
│   │   ├── config.js           # Phaser and fixed-aspect canvas settings
│   │   ├── scenes/
│   │   │   ├── BootScene.js    # Starts the menu
│   │   │   ├── MenuScene.js    # Home screen
│   │   │   ├── GarageScene.js  # Car and paint selection
│   │   │   ├── TrackSelectScene.js # Ten course previews and solo selection
│   │   │   ├── TimeTrialScene.js # Solo time trials and global records
│   │   │   ├── LobbyScene.js   # Multiplayer room and race settings
│   │   │   ├── RaceScene.js    # Solo and multiplayer racing
│   │   │   └── ResultsScene.js # Post-race standings
│   │   ├── objects/Car.js      # Car visuals and driving physics
│   │   ├── systems/            # Audio, networking, tracks, and leaderboard
│   │   └── ui/HUD.js           # Speed, drift score, and control hints
├── server/index.js             # Leaderboard API and production static server
│   └── styles/main.css         # Full-window page styling
├── index.html
└── package.json
```

The fixed 16:9 game canvas scales to fit the browser, keeping scene layouts and
race controls consistent across window sizes. In the garage, pick a car, paint,
and circuit before starting a solo race; multiplayer rooms have configurable
lap counts and all ten track selections. Personal best drift scores and audio settings
are saved in LocalStorage.

The race uses arcade physics rather than direct sprite movement. The car
accelerates automatically to a modest top speed; steer with A/D or the arrow
keys and hold Space to drift. Cars stay on the road and lose speed smoothly
when pushed toward the edge. Each lap has a live timer; the HUD compares your
last lap with the previous one and marks a new personal best. Personal best
lap times are saved separately for each circuit. Results include every lap
split with the fastest highlighted. Each race also has bronze, silver, and gold
drift-score targets that scale with the lap count; medal progress is shown
during the race, and the results screen records the earned medal and best score
for that circuit.

The car keeps
separate forward and lateral velocity, applies rolling friction and configurable
tire grip, and reduces lateral grip while the handbrake is held. Steering
response changes with speed, allowing momentum-based drifts where the car
heading differs from its travel direction. Drift angle, speed, duration, and
combo multiplier produce frame-rate-independent score; completed drifts show
feedback and leave tire smoke and rear-tire skid marks. AI rivals complete
laps and report actual finish times; unfinished racers are marked DNF.
