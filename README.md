# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jthrslm/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jthrslm/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

**Ashen Banner** — a complete turn-based tactics campaign in the browser. Six companions
(banner knight, cavalier, archer, ember mage, cleric, reformed brigand) fight three
chapters with different objectives: rout the raiders at a river ford, seize a mountain
gate guarded by wyverns, and defend a wayfort through the night against reinforcements.

- Grid battles with terrain that changes the plan: forests and forts grant avoid,
  forts heal and cure poison, hills steady archers, rivers block everyone but flyers.
- Exact combat forecasts (damage / hit / crit / counterattack) before you commit,
  weapon triangle, follow-up doubles, crits, venom-arrow poison, healing and tonics.
- Enemy AI that scores every reachable attack — kill shots, soft targets, counter
  risk and terrain cover — with guard / aggro-radius / hunter behaviours.
- XP, level-ups with growth rolls, permadeath, and campaign progress (unlocked
  chapters, levels, losses) saved in `localStorage`.
- Danger-zone overlay (R), turn-order chips, battle log, phase banners, animated
  movement/combat, and fully synthesized WebAudio sound. No assets, no network.
- Mouse and keyboard (arrows/WASD + Enter, Tab cycles units, E ends turn).

Source is split by job under `game/js/`: `data` (tables/maps), `pathfinding`
(Dijkstra ranges, danger zone), `combat` (forecasts, strike order, XP), `ai`
(enemy decisions), `state` (campaign save), `render` (all canvas art), `ui`
(DOM panels), `audio` (synthesized SFX), `main` (flow and input).

## Run it

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080 — click a blue unit, a blue tile to move,
# hover a foe for the forecast, click to strike. E ends the turn, R shows danger.
```
