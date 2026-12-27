# UNO 3D & UNO No Mercy — SVG Asset Pack para Godot 4

Extrae la carpeta `assets/` dentro de la raíz de tu proyecto de Godot (`res://assets/`).
Godot 4 importa automáticamente todos los archivos `.svg` como texturas nítidas y escalables (`CompressedTexture2D`).

## Estructura de Archivos
- `assets/cards/classic/`:
  - `card_back.svg` (300x440)
  - `{color}_{0..9}.svg` (`red`, `blue`, `green`, `yellow` — 40 cartas)
  - `{color}_skip.svg`, `{color}_reverse.svg`, `{color}_draw_2.svg` (12 cartas)
  - `wild.svg`, `wild_draw_4.svg` (2 cartas)
- `assets/cards/no_mercy/`:
  - `{color}_discard_all.svg` (4 cartas — Descarta todas las cartas de ese color)
  - `{color}_skip_everyone.svg` (4 cartas — Salta a todos los demás jugadores)
  - `wild_draw_6.svg` (Comodín Toma 6)
  - `wild_draw_10.svg` (Comodín Toma 10)
  - `wild_reverse_draw_4.svg` (Comodín Reversa +4)
  - `wild_color_roulette.svg` (Comodín Ruleta de Color)
- `assets/environment/`:
  - `table_surface_albedo.svg` (1024x1024 — Textura circular de mesa de madera, borde dorado, fieltro azul-petróleo con circuitos y arena central violeta)
  - `turn_ring_arrows.svg` (1024x1024 — Aro de flechas de neón blanco con transparencia para teñir dinámicamente con el color activo)
- `assets/ui/`:
  - `color_wheel_selector.svg` (512x512 — Rueda radial de 4 colores con borde dorado y estrella central)
  - `uno_button.svg` (512x512 — Botón esférico dorado "¡UNO!")
  - `turn_banner.svg` (600x120 — Banner redondeado dorado para turnos y avisos)
  - `avatar_frame.svg` (256x256 — Marco circular dorado para retratos)
  - `card_glow_border.svg` (340x480 — Resplandor dorado para cartas jugables en la mano)
