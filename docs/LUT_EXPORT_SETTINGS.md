# Obtura 3D LUT Export Settings

Settings used in **Dehancer Film Pro 7.4.0 (DaVinci Resolve)**, Input **Rec.709**, LUT **33x33x33**, **Disable Input Transform off**.

Each `.cube` bundled in `modules/camera-native/ios/Resources/luts/` embeds its characteristic emulsion print curve directly inside the 3D LUT. Do **not** add a synthetic `CIToneCurve` S-curve in `FilmRenderer.swift`, as that would double-apply contrast on top of the print stage.

## Per-Stock Export Configuration (21 Films)

| Obtura Stock | Reference Emulsion | Print Medium | Tonal Contrast | Color Density | Analogue Range Limiter |
| --- | --- | --- | --- | --- | --- |
| **Aurum 200** (`aurum-200`) | Kodak Gold 200 | Kodak Endura Glossy | +5 to +10 | +15 | Off |
| **Atelier 160** (`atelier-160`) | Kodak Portra 160 | Kodak Endura Glossy | -15 | 0 | Off |
| **Atelier 400** (`atelier-400`) | Kodak Portra 400 | Kodak Endura Glossy | -10 | +5 | Off |
| **Amber 800** (`amber-800`) | Kodak Portra 800 | Kodak Endura Glossy | +5 to +10 | +15 | Off |
| **Chroma 100** (`chroma-100`) | Kodak Ektar 100 | Kodak Endura Glossy | +15 to +20 | +25 | Off |
| **Solstice 400** (`solstice-400`) | Kodak Ultramax 400 | Kodak Endura Glossy | +15 | +15 | Off |
| **Cinema 250D** (`cinema-250d`) | Kodak Vision3 250D | Kodak 2383 Print Film | 0 | +10 | Off (Print Exposure ~+0.25 Ev) |
| **Ember 500T** (`ember-500t`) | Kodak Vision3 500T | Kodak 2383 Print Film | +5 | +15 | Off (Print Exposure ~+0.25 Ev) |
| **Halogen 800T** (`halogen-800t`) | CineStill 800T | Kodak 2383 Print Film | +10 | +15 | Off |
| **Verdant 400** (`verdant-400`) | Fujicolor Pro 400H | Kodak Endura Glossy | -10 | 0 to +5 | Off |
| **Yoru 1600** (`yoru-1600`) | Fujicolor Natura 1600 | Kodak Endura Glossy | +5 | +10 | Off |
| **Eterna 500** (`eterna-500`) | Fuji Eterna Vivid 500 | Fujifilm 3513 Print Film | -5 to 0 | +15 | Off |
| **Archive 64** (`archive-64`) | Kodak Kodachrome 64 | Linear | +10 | +15 | Off |
| **Velvet 50** (`velvet-50`) | Fujichrome Velvia 50 | Linear | +15 | +20 | Off |
| **Lumen 100F** (`lumen-100f`) | Fujichrome Provia 100F | Linear | +5 | +5 | Off |
| **Opal 100** (`opal-100`) | Fujifilm FP-100C | Linear | +5 | +10 | Off (to confirm) |
| **Noir 5222** (`noir-5222`) | Kodak Double-X 5222 | Kodak 2383 (Saturation 0.0) | +10 | 0 | Off |
| **Obsidian 100** (`obsidian-100`) | Fujifilm Neopan Acros 100 | Linear | +10 to +15 | 0 | Off |
| **Velour 400** (`velour-400`) | Ilford XP2 Super 400 | Linear | -5 | 0 | Off |
| **Ortho 25** (`ortho-25`) | Rollei Ortho 25 | Linear | +20 | 0 | Off |
| **Metropolis 200** (`metropolis-200`) | LomoChrome Metropolis XR 100-400 | Kodak Endura Glossy | -5 | 0 | On (optional) |

## Header & Print Curve Notes

- **Expected `# Print Media Profile: -` header:** Dehancer Film Pro only writes a named `# Print Media Profile:` comment for motion-picture print films (`Kodak 2383 Print Film`, `Fujifilm 3513 Print Film`). For **Kodak Endura Glossy Paper** and **Linear** print configurations, the exporter outputs `# Print Media Profile: -` even when the Print module is active. This header is informational only and is **not** an error condition.
- **Expected lifted black floors:** Active print media curves naturally lift the black floor (typically `0.03–0.06` along the neutral gray axis). Do not assume deep digital Dmax (`0.000`) and do not add compensating curves in Swift.
- **Low-contrast portrait emulsions:** Stocks exported with negative Tonal Contrast (`Atelier 160`, `Atelier 400`, `Verdant 400`) intentionally show subtle tonal differences compared to unprinted LUTs to preserve delicate skin-tone roll-off.
