# furrukhtanveer.net

Personal portfolio, served by GitHub Pages. Plain HTML/CSS/JS, no build step for the page itself.

- `index.html`, `styles.css`, `script.js`: content, terminal theme, typing intro and scroll reveals.
- `assets/js/hero.js`: the Three.js particle scene (circuit chip → binary column → torus knot → galaxy as you scroll), bundled and minified from `src/hero.js`.
- `assets/Resume.pdf`: linked resume.

The crypto wallet at `/crypto-wallet` is served from the separate `crypto-wallet` repo; don't add a `crypto-wallet/` folder here.

## Rebuilding the hero animation

After editing `src/hero.js`:

```sh
npm i --no-save three@0.187.0 esbuild
npx esbuild src/hero.js --bundle --minify --format=esm --target=es2019 --legal-comments=eof --outfile=assets/js/hero.js
```

The scene pauses when the tab is hidden and renders a single still frame of the chip when the visitor prefers reduced motion. If WebGL is unavailable the page works as plain HTML.
