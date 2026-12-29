# Crucible Spectroscoe G1298

A 2D foundry puzzle-adventure game built with HTML5 Canvas, CSS3, and Vanilla JavaScript. Step into the smelting hall, approach the molten slag spectroscope, align rotating spectral rings and coupled mechanical gears, match element absorption line signatures, and avoid cooling slag hazards before time runs out.

## Objectives

- **Inspect the Spectroscope**: Approach the central crucible station and press `E` to interact.
- **Align Spectral Rings**: Rotate the concentric puzzle rings so their alignment notches line up with the top target marker.
- **Match Elemental Absorption Lines**: Compare the live slag spectrum against the target element's reference pattern (`Fe`, `Cu`, `Na`, `Ti`) and press `Enter` or `Space` to unlock each elemental lock.
- **Avoid Cooling Slag Crust**: Watch for `! COOLING SLAG !` warnings and move onto green `SAFE` pads before molten areas harden into solid obstacles.

## Controls

| Action | Control |
| --- | --- |
| Move Character | `W A S D` or `Arrow Keys` |
| Interact with Spectroscope | `E` (near central crucible) |
| Rotate Rings | Click rings or press `1`, `2`, `3`, `4` |
| Rotate Coupled Gears | Click gears or press `Q`, `E`, `R` |
| Cycle Target Element | `Tab` or click element lock box |
| Unlock Element / Continue | `Enter` or `Space` |
| Mute / Unmute Audio | `M` |
| Pause / Resume / Restart | `ESC` |

## Levels

- **Level 1 — Guided Foundry Stage**: A calm introductory stage with 3 spectroscope rings, 2 coupled gears (`Q`, `E`), 2 elemental locks (`Fe`, `Cu`), a 90-second timer, and a live step-by-step tutorial panel.
- **Level 2 — Cross-Coupled Gears**: Increases complexity with 4 spectroscope rings, 3 cross-coupled gears (`Q`, `E`, `R`), all 4 elemental locks (`Fe`, `Cu`, `Na`, `Ti`), faster cooling slag cycles, and a 120-second timer.

## Technologies

- **HTML5 Canvas** (`960x540` fixed-resolution rendering)
- **CSS3** (responsive centered layout)
- **Vanilla JavaScript** (`requestAnimationFrame` delta-time game loop, AABB collision resolution, Web Audio API synthesized foundry ambience & SFX)

## Deployment

This is a static web project ready for **GitHub Pages** or **Vercel**:
- Open `index.html` directly in any modern browser, or deploy the repository root to Vercel using the included `vercel.json`.
