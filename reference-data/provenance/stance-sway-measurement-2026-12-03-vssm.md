# VSSM stance and mounted sway, 3 December 2026

Question: does the VSSM have a bipod sway bug? The Frozen Aces community update (8 December
2026 patch) says it restores "proper Bipod sway reduction on weapons such as the MSW4 and VSSM".
The game files hold no bipod-specific sway setting: the `_WeaponModifiers/Sway` folder has no
bipod or grip-pod entry, and the bipod selector in the gun-sway files binds only recoil, hip
dispersion and ADS per-shot increase (bug 25). Any sway difference would have to come from
native code, so the VSSM was measured the same way as the M433
([26 October note](stance-sway-measurement-2026-10-26.md)).

Operator recordings, firing range, ADS, not firing, 2560x1440 at about 53 fps (variable),
5 to 7 s each, client current on 3 December 2026. VSSM with a holographic red-dot sight;
grip `None` or `Bipod`. Stances Standing, Crouched, Crouch Mounted (rested on the range
counter). The clips are kept locally only (`C:\Users\royal\Videos\NVIDIA\Battlefield 6\VSSM *.mp4`);
the evidence stills and per-frame tracks are in
`reference-data/Recordings/12032026/Stance Sway/` (local only).

Script: `scripts/stance-sway-track.py`, run as is (first 120 frames skipped) and with the skip
cut to 30 frames because the clips are shorter than the M433 ones. The sight window, scene and
weapon regions fit this sight unchanged. The table uses the 30-frame run; the 120-frame run
agrees within 1.4 px horizontally and 0.4 px vertically.

## Results

Aim sway is the red dot against the scene (dot screen position minus scene shift). Cells:
total horizontal × vertical range in px (RMS radius about the clip's mean).

| Stance | None | Bipod |
|---|---|---|
| Standing | 4.9 × 9.6 (2.9) | 4.0 × 9.8 (3.0) |
| Crouched | 6.8 × 10.2 (3.6) | 7.0 × 11.0 (4.1) |
| Crouch Mounted | 0.5 × 0.5 (0.4) | 0.5 × 0.9 (0.5) |

- Unmounted, with or without the bipod: the scene moves about 4–5 × 7 px, the dot a further
  2.3–3.3 × 3–3.6 px on screen, and the weapon model stays fixed (under 0.2 px). The vertical
  ranges are close to the M433's (about 10 against 11 px); the clips cover one to two vertical
  cycles, so horizontal ranges are partial swings.
- Mounted, with or without the bipod (deployed): no sway. Scene and weapon shifts are under
  0.02 px over the clip; the 0.5 px dot range is the red-dot centroid flicker. The bipod clip
  has one 0.9 px scene step at frame 188 (the camera settling onto the bipod), then nothing for
  the remaining 188 frames. Phase-correlation peaks: 0.74–0.81 mounted against 0.34–0.37
  unmounted.

## Conclusions

- The VSSM's deployed bipod removes all weapon and camera sway, like the M433's and like
  mounting without a bipod. No sway bug on the VSSM in this test.
- A fitted but undeployed bipod changes nothing, as on the M433.
- EA's "Bipod sway reduction" for the VSSM is most likely bug 25 (the missing per-shot spread
  bindings in the VSSM's gun-sway file), not aim sway. The 8 December files will show it.

Not covered: prone and prone-mounted, magnified optics, the NSW4 (grip pods, no bipod) and
the other bug-25 weapons.

## Evidence

![VSSM stance sway evidence sheet](stance-sway-measurement-2026-12-03-vssm.jpg)

Rows, top to bottom: None Standing, Bipod Standing, None Crouched, Bipod Crouched, None Crouch
Mounted, Bipod Crouch Mounted. Columns: the frame with the aim point lowest, the frame with it
highest (for mounted clips, the first frame after the scene settles and the last frame), and
their pixel difference ×8. Moving clips light up along every edge; mounted clips stay dark.
Crop: x 1030–1530, y 400–840 of the full frame, shown at half size.
