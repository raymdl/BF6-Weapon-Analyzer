# DMR recoil recovery between shots

Simulator figures (site model, 2.1.3.0 data), 11 Dec 2026. ADS, standing, default attachments, single shots, averaged over 20 kick directions. "Left at next shot" is the share of one shot's kick still on the view when the next shot fires at max fire rate. "Recovered" means under 1% (or 5%) of the kick left. Hipfire percentages and times are the same; only the Mk 1 Mod 0's kick differs (2.55° hip).

## No muzzle

| DMR | Max fire rate | Kick per shot | Left at next shot | Recover to 1% | Recover to 5% |
|---|---|---|---|---|---|
| SVK-8.6 | 150 RPM<br>400 ms | 3.01° | 39% (≈1.17°) | ~75 RPM<br>790 ms | ~91 RPM<br>657 ms |
| M39 EMR | 257 RPM<br>233 ms | 3.37° | 54% (≈1.82°) | ~81 RPM<br>735 ms | ~104 RPM<br>575 ms |
| Mk 1 Mod 0 | 257 RPM<br>233 ms | 2.71° | 54% (≈1.46°) | ~81 RPM<br>735 ms | ~104 RPM<br>575 ms |
| SVDM | 300 RPM<br>200 ms | 2.65° | 62.5% (≈1.66°) | ~81 RPM<br>735 ms | ~104 RPM<br>575 ms |
| GRT-CPS | 360 RPM<br>167 ms | 1.06° | 63% (≈0.67°) | ~82 RPM<br>724 ms | ~109 RPM<br>550 ms |
| LMR27 | 450 RPM<br>133 ms | 0.92° | 72% (≈0.66°) | ~82 RPM<br>724 ms | ~109 RPM<br>550 ms |
| VSSM | 450 RPM<br>133 ms | 0.85° | 72% (≈0.62°) | ~82 RPM<br>724 ms | ~109 RPM<br>550 ms |

## With a recoil-smoothing muzzle

Every DMR smoothing muzzle applies the same package: 50 ms kick duration (instead of 25 ms) and 1.2× recovery speed.

| DMR | Max fire rate | Left at next shot: none → smoothing | Recover to 1%: none → smoothing | Recover to 5%: none → smoothing |
|---|---|---|---|---|
| SVK-8.6 | 150 RPM<br>400 ms | 39% → **32%** | ~82 RPM<br>790 → **731 ms** | ~98 RPM<br>657 → **608 ms** |
| M39 EMR | 257 RPM<br>233 ms | 54% → **48%** | ~90 RPM<br>735 → **663 ms** | ~115 RPM<br>575 → **519 ms** |
| Mk 1 Mod 0 | 257 RPM<br>233 ms | 54% → **48%** | ~90 RPM<br>735 → **663 ms** | ~115 RPM<br>575 → **519 ms** |
| SVDM | 300 RPM<br>200 ms | 62.5% → **58%** | ~90 RPM<br>735 → **663 ms** | ~115 RPM<br>575 → **519 ms** |
| GRT-CPS | 360 RPM<br>167 ms | 63% → **59%** | ~92 RPM<br>724 → **647 ms** | ~122 RPM<br>550 → **492 ms** |
| LMR27 | 450 RPM<br>133 ms | 72% → **69%** | ~92 RPM<br>724 → **647 ms** | ~122 RPM<br>550 → **492 ms** |
| VSSM | 450 RPM<br>133 ms | 72% (no smoothing muzzle) | ~82 RPM<br>724 ms | ~109 RPM<br>550 ms |

Smoothing muzzles:

- **Compensated Brake and Hybrid Suppressors L, K and S** also cut the kick about 6%, so they leave the fewest degrees behind.
- **Long Suppressor and Lightened Suppressor** smooth without changing the kick.
- **Flash Comp and Compensator** smooth on the M39 EMR, LMR27, GRT-CPS and Mk 1 Mod 0, and are not smoothing options on the SVK-8.6 or SVDM.


## M39 EMR and SVDM: before and after 2.1.3.0

Site data before the 2.1.3.0 update (commit `11af179`) against the current data, same settings as above. 2.1.3.0 raised both rifles' kick (source amount M39 EMR 1.45 → 2.8, SVDM 1.3 → 2.2) and set both recovery time exponents to 0.75 (from 1 on the M39 EMR, 1.1 on the SVDM), which starts recovery sooner after each shot. Neither change was in the patch notes. Smoothing rows use a muzzle that does not change the kick; the Compensated Brake and Hybrid Suppressors give the smaller kick in brackets.

**M39 EMR** (257 RPM<br>233 ms between shots)

| | Kick per shot | Left at next shot | Recover to 1% | Recover to 5% |
|---|---|---|---|---|
| No muzzle, before | 1.75° | 69% (≈1.20°) | ~73 RPM<br>816 ms | ~91 RPM<br>658 ms |
| **No muzzle, after** | **3.37°** | **54% (≈1.82°)** | **~81 RPM<br>735 ms** | **~104 RPM<br>575 ms** |
| Smoothing, before | 1.75° (1.64°) | 64% (≈1.12°) | ~80 RPM<br>745 ms | ~99 RPM<br>601 ms |
| **Smoothing, after** | **3.37° (3.17°)** | **48% (≈1.63°)** | **~90 RPM<br>663 ms** | **~115 RPM<br>519 ms** |

**SVDM** (300 RPM<br>200 ms between shots)

| | Kick per shot | Left at next shot | Recover to 1% | Recover to 5% |
|---|---|---|---|---|
| No muzzle, before | 1.56° | 80% (≈1.25°) | ~71 RPM<br>843 ms | ~87 RPM<br>687 ms |
| **No muzzle, after** | **2.65°** | **62.5% (≈1.65°)** | **~81 RPM<br>735 ms** | **~104 RPM<br>575 ms** |
| Smoothing, before | 1.56° (1.47°) | 77% (≈1.20°) | ~78 RPM<br>773 ms | ~95 RPM<br>630 ms |
| **Smoothing, after** | **2.65° (2.49°)** | **58% (≈1.53°)** | **~90 RPM<br>663 ms** | **~115 RPM<br>519 ms** |

On both rifles more degrees of recoil remain at the next shot after the patch (about 50% more on the M39 EMR, about 30% more on the SVDM), even though a smaller share of each kick remains and full recovery comes about 80–110 ms sooner.

## Recoil buildup over a 10-shot string

Vertical recoil still on the view just before shots 2, 5 and 10 when you click at a fixed delay and do not pull down. Current (2.1.3.0) data, ADS, standing, default attachments, mean of 40 kick-direction samples. Smoothing is the Long Suppressor (no kick change); the Compensated Brake and Hybrid Suppressors come out about 5–7% lower.

**M39 EMR** (kick 3.37°; 3.37° with Long Suppressor)

| Delay between shots | No muzzle: before shot 2 / 5 / 10 | Smoothing: before shot 2 / 5 / 10 |
|---|---|---|
| 257 RPM<br>233 ms (max) | 1.78° / 3.53° / 3.83° | 1.59° / 2.88° / 3.03° |
| 240 RPM<br>250 ms | 1.64° / 3.07° / 3.25° | 1.45° / 2.46° / 2.55° |
| 200 RPM<br>300 ms | 1.26° / 2.00° / 2.04° | 1.06° / 1.53° / 1.54° |
| 171 RPM<br>350 ms | 0.94° / 1.30° / 1.31° | 0.74° / 0.95° / 0.95° |
| 150 RPM<br>400 ms | 0.67° / 0.84° / 0.84° | 0.50° / 0.58° / 0.58° |
| 120 RPM<br>500 ms | 0.31° / 0.35° / 0.35° | 0.20° / 0.21° / 0.21° |

**SVDM** (kick 2.65°; 2.65° with Long Suppressor)

| Delay between shots | No muzzle: before shot 2 / 5 / 10 | Smoothing: before shot 2 / 5 / 10 |
|---|---|---|
| 300 RPM<br>200 ms (max) | 1.55° / 3.50° / 4.05° | 1.43° / 2.97° / 3.27° |
| 240 RPM<br>250 ms | 1.24° / 2.31° / 2.45° | 1.09° / 1.86° / 1.91° |
| 200 RPM<br>300 ms | 0.95° / 1.51° / 1.54° | 0.79° / 1.15° / 1.16° |
| 171 RPM<br>350 ms | 0.71° / 0.98° / 0.98° | 0.56° / 0.71° / 0.71° |
| 150 RPM<br>400 ms | 0.51° / 0.64° / 0.63° | 0.37° / 0.44° / 0.44° |
| 120 RPM<br>500 ms | 0.24° / 0.26° / 0.26° | 0.15° / 0.16° / 0.16° |

The buildup levels off: by about the fifth shot each shot's new kick is matched by what recovers before the next one, so shot 10 sits barely above shot 5. At max fire rate it levels off at a little over one full kick (M39 EMR about 3.8°, SVDM about 4.0° with no muzzle). From 250 ms on, each extra 50 ms between clicks cuts that level by about a third; from 400 ms on, under 1° stays on the view even with no muzzle. Sideways drift (mean, not shown above) stays well under 1° at every delay except the SVDM at max rate (about 1.5°).

Recovery runs on a clock that restarts at every shot, so in a string the leftovers add up beyond these single-shot figures. The recovery law is fitted to recordings on four weapons; the RPM figures are approximate.
