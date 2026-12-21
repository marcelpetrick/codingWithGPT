# Orbit

Open [orbit.fanzine](orbit.fanzine) in the editor. This independent schema 2 sample was assembled from a single text box and the original font binaries below. Its manifest omits the app identifier.

- [Space Mono Bold and Regular](https://github.com/google/fonts/tree/main/ofl/spacemono) by the Space Mono Project Authors, copyright 2016.
- [Source Code Pro Regular](https://github.com/adobe-fonts/source-code-pro/tree/release/OTF) by Adobe, copyright 2023.

The full SIL Open Font License 1.1 and copyright notices are included in each font record in `zine.json`. Both Regular faces are available to add to new text. A download of the unmodified design should retain only Bold.

The ZIP container remains at version 1. Both JSON entries use schema 2. A text box references a face through `fontFamily: "fz-<sha256>"` with `fontStyle: "normal"`. The file already contains the chosen style. Each key in `fonts` is the lowercase SHA-256 digest of the complete file at `fonts/<sha256>.ttf` or `fonts/<sha256>.otf`. Its record holds the path, byte length, family, style, numeric weight and an array of notice strings. Built-in fonts keep their existing names. Documents without custom references export with schema 1.
