# Lucemoon brand: logo "Ay lampa"

Chosen by Shahin on 17 Dec 2026 from four concepts (comparison page: https://claude.ai/artifact/QUxuX4MyAHWSrSt1Hp7GPH).
Mark: a line light bulb with an amber crescent moon glowing inside. Wordmark: "Lucemoon" in Onest 700, outlined to paths (no font needed).

## Colours
- Navy #0F2147 (wordmark, bulb on light backgrounds)
- Amber #F59E0B (crescent)
- White #FFFFFF (wordmark and bulb on navy/dark backgrounds)

## Files
- `lucemoon-logo.svg` full logo for light backgrounds; `-dark` for navy/dark backgrounds; `-mono` one colour navy; `-white` one colour white.
- `lucemoon-mark*.svg` bulb mark alone, same four versions.
- `lucemoon-icon.svg` app icon: navy rounded tile, white bulb, amber moon (use for favicon, app and social avatars).
- `png/` PNG exports: logos at 128 px and 512 px high, marks at 512 px, icon at 1024 px (transparent backgrounds except the icon tile).
- `favicon/` favicon.svg, favicon.ico (16/32/48), favicon-16/32/48.png, apple-touch-icon.png (180), icon-192.png, icon-512.png.

## Site use
```html
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
```
Header: `lucemoon-logo.svg` at about 32 to 40 px high; give it alt="Lucemoon". Keep clear space around the logo of at least the crescent's width. Don't recolour, stretch or add effects.

`_concepts/` holds the generator scripts (gen.py makes all concepts, export.py the final files; needs fonttools, brotli, cairosvg).
