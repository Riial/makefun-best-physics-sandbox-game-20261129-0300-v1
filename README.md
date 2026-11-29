# SKYHAUL — Canyon Ferry Works

[![best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Riial/makefun-best-physics-sandbox-game-20261129-0300-v1/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Riial/makefun-best-physics-sandbox-game-20261129-0300-v1/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A physics sandbox game: build a balloon airship from 10 parts, fly cargo
across a windy canyon, land it soft on the far pad. 6 contracts, a stress
system that breaks weak beams and tells you exactly what failed, and a
repair loop that lets you fix it and fly again.

**How it plays:** build on the dockyard grid (snap, rotate, undo, copy,
mirror) — watch the live LIFT vs MASS meter — then launch with SPACE,
throttle with ↑/↓, tilt with ←/→, drop ballast with B. Deliver the crate
intact for stars and scrap; break a beam and the STRESS REPORT shows the
first failure and the peak load so you can reinforce it.

**Tech:** hand-rolled Verlet physics (no engine), seeded RNG, fixed
1/60 s timestep, canvas 2D, WebAudio synth sounds, no network, no
dependencies. Play it with `node serve.ts` → http://localhost:8080.

## License

MIT — see [LICENSE](LICENSE).
