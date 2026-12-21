import { execFile } from 'node:child_process'
import { readFile, rename, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { chromium } from 'playwright'

const execFileAsync = promisify(execFile)

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const WIDTH = 1200
const HEIGHT = 630

const SCISSORS_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/></svg>`

const LOCALE_CONFIGS = [
  {
    code: 'es',
    output: 'public/images/og-fanzines.png',
    headline: 'Crea tu fanzine en una hoja A4.',
    subtitle: '8 páginas desde el navegador. Exporta el PDF, dobla y corta.',
    specBadge: 'PDF · 8 PÁGINAS',
  },
  {
    code: 'en',
    output: 'public/images/og-fanzines-en.png',
    headline: 'Make a zine on one A4 sheet.',
    subtitle: '8 pages right in your browser. Export the PDF, fold, and cut.',
    specBadge: 'PDF · 8 PAGES',
  },
  {
    code: 'fr',
    output: 'public/images/og-fanzines-fr.png',
    headline: 'Créez un fanzine sur une feuille A4.',
    subtitle: '8 pages dans votre navigateur. Exportez le PDF, pliez et coupez.',
    specBadge: 'PDF · 8 PAGES',
  },
  {
    code: 'pt-br',
    output: 'public/images/og-fanzines-pt-br.png',
    headline: 'Crie seu fanzine em uma folha A4.',
    subtitle: '8 páginas direto no navegador. Baixe o PDF, dobre e corte.',
    specBadge: 'PDF · 8 PÁGINAS',
  },
]

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

async function toDataUri(relativePath, mimeType) {
  const buffer = await readFile(path.join(ROOT, relativePath))
  return `data:${mimeType};base64,${buffer.toString('base64')}`
}

async function loadAssets() {
  const [fontDisplay, fontUi, fontMono400, fontMono500, coverImg, marketImg, barImg, archImg] =
    await Promise.all([
      toDataUri(
        'node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2',
        'font/woff2'
      ),
      toDataUri(
        'node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2',
        'font/woff2'
      ),
      toDataUri(
        'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2',
        'font/woff2'
      ),
      toDataUri(
        'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2',
        'font/woff2'
      ),
      toDataUri('public/images/house/cover-720.webp', 'image/webp'),
      toDataUri('public/images/house/market-760.webp', 'image/webp'),
      toDataUri('public/images/house/bar-720.webp', 'image/webp'),
      toDataUri('public/images/house/arch-240.webp', 'image/webp'),
    ])

  return {
    fonts: { fontDisplay, fontUi, fontMono400, fontMono500 },
    images: { coverImg, marketImg, barImg, archImg },
  }
}

async function loadLocaleCopy(code) {
  const [homeRaw, pagesRaw] = await Promise.all([
    readFile(path.join(ROOT, `resources/lang/${code}/home.json`), 'utf8'),
    readFile(path.join(ROOT, `resources/lang/${code}/pages.json`), 'utf8'),
  ])

  return {
    home: JSON.parse(homeRaw),
    pages: JSON.parse(pagesRaw),
  }
}

function renderImpositionDiagram(shortPages) {
  const panels = [
    { label: '6', flipped: true },
    { label: '5', flipped: true },
    { label: '4', flipped: true },
    { label: '3', flipped: true },
    { label: shortPages.backCover, word: true },
    { label: shortPages.frontCover, word: true, cover: true },
    { label: '1' },
    { label: '2' },
  ]

  const cells = panels
    .map((panel) => {
      const classes = [
        'imposition-panel',
        panel.flipped ? 'is-flipped' : '',
        panel.word ? 'is-word' : '',
        panel.cover ? 'is-cover' : '',
      ]
        .filter(Boolean)
        .join(' ')
      return `<span class="${classes}"><span class="imposition-label">${escapeHtml(panel.label)}</span></span>`
    })
    .join('')

  return `
    <div class="imposition-grid">
      ${cells}
      <span class="imposition-cut-line"></span>
      <span class="imposition-cut-badge">${SCISSORS_SVG}</span>
    </div>
  `
}

// shortcut: keeps a standalone copy of the house zine markup and cutting-mat styles so
// `npm run og:generate` runs without booting AdonisJS/Vite. Sync changes from
// inertia/components/house_zine_page.vue, sheet_imposition_diagram.vue, and inertia/css/fanzines.css.
function renderHousePage(pageNumber, hz, shortPages, images, flipped = false) {
  const classes = [
    'hz-page',
    flipped ? 'is-flipped' : '',
    pageNumber === 6 ? 'is-orange' : '',
    pageNumber === 8 ? 'is-back' : '',
  ]
    .filter(Boolean)
    .join(' ')

  if (pageNumber === 1) {
    return `
      <article class="${classes}">
        <div class="hz-photo-wrap"><img src="${images.coverImg}" alt="" /></div>
        <div class="hz-band">
          <p class="hz-title hz-title-cover">${escapeHtml(hz.p1Title)}</p>
          <p class="hz-meta">${escapeHtml(hz.p1Footer)}</p>
        </div>
      </article>
    `
  }

  if (pageNumber === 2) {
    return `
      <article class="${classes}">
        <div class="hz-padded">
          <span class="hz-folio">02</span>
          <p class="hz-title hz-title-lg">${escapeHtml(hz.p2Title)}</p>
          <p class="hz-body">${escapeHtml(hz.p2Body)}</p>
          <span class="hz-spacer"></span>
          <span class="hz-meta">${escapeHtml(hz.p2Spec)}</span>
        </div>
      </article>
    `
  }

  if (pageNumber === 3) {
    return `
      <article class="${classes}">
        <div class="hz-padded">
          <span class="hz-folio">03</span>
          <p class="hz-title hz-title-lg">${escapeHtml(hz.p3Title)}</p>
          <p class="hz-body">${escapeHtml(hz.p3Body)}</p>
          <span class="hz-spacer"></span>
          <div class="hz-mini-covers">
            <span class="hz-mini-cover is-accent"></span>
            <span class="hz-mini-cover is-photo"><img src="${images.archImg}" alt="" /></span>
            <span class="hz-mini-cover is-mat"></span>
          </div>
        </div>
      </article>
    `
  }

  if (pageNumber === 4) {
    return `
      <article class="${classes}">
        <div class="hz-photo-wrap"><img src="${images.marketImg}" alt="" /></div>
        <div class="hz-band">
          <p class="hz-title hz-title-sm">${escapeHtml(hz.p4Title)}</p>
          <p class="hz-body">${escapeHtml(hz.p4Body)}</p>
        </div>
      </article>
    `
  }

  if (pageNumber === 5) {
    return `
      <article class="${classes}">
        <div class="hz-padded">
          <span class="hz-folio">05</span>
          <p class="hz-title hz-title-md">${escapeHtml(hz.p5Title)}</p>
          <p class="hz-body">${escapeHtml(hz.p5Body)}</p>
          <span class="hz-spacer"></span>
          ${renderImpositionDiagram(shortPages)}
        </div>
      </article>
    `
  }

  if (pageNumber === 6) {
    return `
      <article class="${classes}">
        <div class="hz-padded">
          <span class="hz-folio is-dark">06</span>
          <p class="hz-title hz-title-lg">${escapeHtml(hz.p6Title)}</p>
          <span class="hz-spacer"></span>
          <ol class="hz-steps">
            <li class="hz-step"><span class="hz-step-letter">a</span><span class="hz-step-label">${escapeHtml(hz.p6StepA)}</span></li>
            <li class="hz-step"><span class="hz-step-letter">b</span><span class="hz-step-label">${escapeHtml(hz.p6StepB)}</span></li>
            <li class="hz-step"><span class="hz-step-letter">c</span><span class="hz-step-label">${escapeHtml(hz.p6StepC)}</span></li>
          </ol>
        </div>
      </article>
    `
  }

  if (pageNumber === 7) {
    return `
      <article class="${classes}">
        <div class="hz-photo-wrap"><img src="${images.barImg}" alt="" /></div>
        <div class="hz-band">
          <p class="hz-title hz-title-sm">${escapeHtml(hz.p7Title)}</p>
          <p class="hz-body">${escapeHtml(hz.p7Body)}</p>
        </div>
      </article>
    `
  }

  return `
    <article class="${classes}">
      <div class="hz-padded">
        <span class="hz-folio is-on-dark">08</span>
        <span class="hz-spacer"></span>
        <p class="hz-title hz-title-xl">${escapeHtml(hz.p8Title)}</p>
        <p class="hz-url">fanzines.app</p>
        <p class="hz-body is-on-dark">${escapeHtml(hz.p8Body)}</p>
      </div>
    </article>
  `
}

function buildHtml(config, copy, assets) {
  const { home, pages } = copy
  const hz = home.houseZine
  const steps = home.stage.steps

  const topRow = [7, 6, 5, 4]
    .map(
      (num) =>
        `<div class="pliego-cell">${renderHousePage(num, hz, pages.short, assets.images, true)}</div>`
    )
    .join('')
  const bottomRow = [8, 1, 2, 3]
    .map(
      (num) =>
        `<div class="pliego-cell">${renderHousePage(num, hz, pages.short, assets.images, false)}</div>`
    )
    .join('')

  return `<!DOCTYPE html>
<html lang="${escapeHtml(config.code)}">
<head>
<meta charset="utf-8" />
<style>
  @font-face {
    font-family: 'Bricolage Grotesque';
    font-style: normal;
    font-weight: 700;
    src: url('${assets.fonts.fontDisplay}') format('woff2');
  }
  @font-face {
    font-family: 'Instrument Sans';
    font-style: normal;
    font-weight: 400 700;
    src: url('${assets.fonts.fontUi}') format('woff2');
  }
  @font-face {
    font-family: 'IBM Plex Mono';
    font-style: normal;
    font-weight: 400;
    src: url('${assets.fonts.fontMono400}') format('woff2');
  }
  @font-face {
    font-family: 'IBM Plex Mono';
    font-style: normal;
    font-weight: 500;
    src: url('${assets.fonts.fontMono500}') format('woff2');
  }

  :root {
    --mc-surface: #f3f4f2;
    --mc-ink: #151716;
    --mc-muted: #6c706d;
    --mc-accent: #e8612f;
    --mc-accent-hover: #d35223;
    --mc-accent-on-mat: #ff9468;
    --mc-mat: #1d3f36;
    --mc-mat-line: #4e7f70;
    --mc-mat-text: #eaf1ed;
    --mc-mat-muted: #a7bdb4;
    --mc-guide: #00a3ff;
    --mc-font-display: 'Bricolage Grotesque', sans-serif;
    --mc-font-ui: 'Instrument Sans', sans-serif;
    --mc-font-mono: 'IBM Plex Mono', monospace;
  }

  *, *::before, *::after {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  html, body {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    background: var(--mc-mat);
    font-family: var(--mc-font-ui);
    -webkit-font-smoothing: antialiased;
  }

  .card {
    position: relative;
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    background-color: var(--mc-mat);
    background-image:
      radial-gradient(ellipse 68% 82% at 72% 48%, rgb(46 98 83 / 32%) 0%, rgb(15 36 30 / 48%) 100%),
      linear-gradient(to right, rgb(255 255 255 / 5%) 1px, transparent 1px),
      linear-gradient(to bottom, rgb(255 255 255 / 5%) 1px, transparent 1px);
    background-size: 100% 100%, 48px 48px, 48px 48px;
    color: var(--mc-mat-text);
  }

  /* Subtle cutting mat registration border */
  .mat-frame {
    position: absolute;
    inset: 18px;
    border: 1px solid rgb(167 189 180 / 15%);
    pointer-events: none;
  }

  .mat-tick {
    position: absolute;
    width: 10px;
    height: 10px;
    border-color: rgb(167 189 180 / 38%);
    border-style: solid;
    border-width: 0;
  }
  .mat-tick.tl { top: -1px; left: -1px; border-top-width: 1.5px; border-left-width: 1.5px; }
  .mat-tick.tr { top: -1px; right: -1px; border-top-width: 1.5px; border-right-width: 1.5px; }
  .mat-tick.bl { bottom: -1px; left: -1px; border-bottom-width: 1.5px; border-left-width: 1.5px; }
  .mat-tick.br { bottom: -1px; right: -1px; border-bottom-width: 1.5px; border-right-width: 1.5px; }

  .layout {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: 454px minmax(0, 1fr);
    gap: 38px;
    width: 100%;
    height: 100%;
    padding: 52px 54px 48px;
  }

  /* Left editorial column */
  .copy-col {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-width: 0;
  }

  .brand-row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .brand-mark {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 7px;
    background: var(--mc-accent);
    box-shadow: 2px 2px 0 #8e3a22;
    color: var(--mc-ink);
  }

  .brand-mark svg {
    width: 19px;
    height: 19px;
  }

  .brand-name {
    font-family: var(--mc-font-display);
    font-size: 25px;
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1;
    color: var(--mc-mat-text);
  }

  .hero-block {
    display: flex;
    flex-direction: column;
    gap: 18px;
    margin-block: auto;
    padding-block: 10px;
  }

  .eyebrow {
    font-family: var(--mc-font-mono);
    font-size: 13px;
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--mc-accent-on-mat);
  }

  .headline {
    font-family: var(--mc-font-display);
    font-size: 52px;
    font-weight: 700;
    line-height: 1.02;
    letter-spacing: -0.032em;
    color: var(--mc-mat-text);
    text-wrap: balance;
  }

  .subtitle {
    font-family: var(--mc-font-ui);
    font-size: 20px;
    font-weight: 400;
    line-height: 1.42;
    color: rgb(234 241 237 / 86%);
    max-width: 420px;
  }

  .steps-bar {
    display: grid;
    grid-template-columns: repeat(4, auto);
    justify-content: space-between;
    gap: 16px;
  }

  .step-pill {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    padding-top: 14px;
    border-top: 1.5px solid var(--mc-mat-line);
    font-size: 14.5px;
    font-weight: 500;
    line-height: 1;
    color: var(--mc-mat-muted);
  }

  .step-pill.is-active {
    border-top-color: var(--mc-accent-on-mat);
    color: var(--mc-mat-text);
    font-weight: 600;
  }

  .step-num {
    font-family: var(--mc-font-mono);
    font-size: 12px;
    font-weight: 500;
    color: var(--mc-mat-muted);
  }

  .step-pill.is-active .step-num {
    color: var(--mc-accent-on-mat);
  }

  /* Right pliego stage */
  .stage-col {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 18px;
    min-width: 0;
  }

  .pliego-sheet {
    position: relative;
    width: 100%;
    aspect-ratio: 297 / 210;
    overflow: hidden;
    margin-block: auto 0;
    background: #ffffff;
    box-shadow:
      0 28px 60px rgb(8 20 16 / 54%),
      0 4px 14px rgb(8 20 16 / 28%);
  }

  .pliego-grid {
    display: grid;
    width: 100%;
    height: 100%;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-template-rows: repeat(2, minmax(0, 1fr));
  }

  .pliego-cell {
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  /* Fold & cut guides */
  .guide-v {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 0;
    border-left: 1.5px dashed var(--mc-guide);
    opacity: 0.88;
  }
  .guide-v.is-v1 { left: 25%; }
  .guide-v.is-v2 { left: 50%; }
  .guide-v.is-v3 { left: 75%; }

  .guide-h {
    position: absolute;
    top: 50%;
    height: 0;
    border-top: 1.5px dashed var(--mc-guide);
    opacity: 0.88;
  }
  .guide-h.is-h-left { left: 0; width: 25%; }
  .guide-h.is-h-right { right: 0; width: 25%; }

  .guide-cut {
    position: absolute;
    top: 50%;
    left: 25%;
    width: 50%;
    height: 0;
    border-top: 2.25px dashed var(--mc-accent);
  }

  .cut-badge {
    position: absolute;
    top: 50%;
    left: 25%;
    display: grid;
    width: 28px;
    height: 28px;
    place-items: center;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 3px 10px rgb(21 23 22 / 34%);
    color: var(--mc-accent);
    transform: translate(-50%, -50%);
  }

  .cut-badge svg {
    width: 15px;
    height: 15px;
  }

  .stage-caption-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-family: var(--mc-font-mono);
    font-size: 12px;
    color: var(--mc-mat-muted);
  }

  .stage-badge {
    color: var(--mc-accent-on-mat);
    font-weight: 500;
    letter-spacing: 0.04em;
  }

  /* House Zine Page (faithful to inertia/components/house_zine_page.vue) */
  .hz-page {
    position: relative;
    container-type: inline-size;
    display: flex;
    width: 100%;
    height: 100%;
    flex-direction: column;
    overflow: hidden;
    background: #f8f6f1;
    color: var(--mc-ink);
    font-family: var(--mc-font-ui);
  }

  .hz-page.is-flipped { transform: rotate(180deg); }
  .hz-page.is-orange { background: var(--mc-accent); color: var(--mc-ink); }
  .hz-page.is-back { background: var(--mc-ink); color: #f5f6f4; }

  .hz-padded {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
    gap: 4.5cqi;
    padding: 7.5cqi;
  }

  .hz-photo-wrap {
    position: relative;
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden;
    background: var(--mc-surface);
  }

  .hz-photo-wrap img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .hz-band {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 2.5cqi;
    padding: 5.8cqi 7.5cqi;
    background: #f8f6f1;
  }

  .hz-folio {
    color: var(--mc-muted);
    font-family: var(--mc-font-mono);
    font-size: 3.8cqi;
    line-height: 1.1;
  }
  .hz-folio.is-dark { color: var(--mc-ink); }
  .hz-folio.is-on-dark { color: #9ca39f; }

  .hz-title {
    font-family: var(--mc-font-display);
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1.03;
  }
  .hz-title-cover { font-size: 9cqi; }
  .hz-title-sm { font-size: 8.4cqi; }
  .hz-title-md { font-size: 9.2cqi; }
  .hz-title-lg { font-size: 10.4cqi; }
  .hz-title-xl { font-size: 12.6cqi; color: #f5f6f4; }

  .hz-body {
    color: var(--mc-ink);
    font-size: 4.65cqi;
    line-height: 1.42;
  }
  .hz-body.is-on-dark { color: #b4bab6; }

  .hz-meta {
    color: var(--mc-muted);
    font-family: var(--mc-font-mono);
    font-size: 3.6cqi;
    line-height: 1.2;
  }

  .hz-url {
    color: var(--mc-accent-on-mat);
    font-family: var(--mc-font-mono);
    font-size: 4.6cqi;
    line-height: 1.2;
  }

  .hz-spacer {
    flex: 1;
    min-height: 2cqi;
  }

  .hz-mini-covers {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 3cqi;
  }

  .hz-mini-cover {
    position: relative;
    display: block;
    aspect-ratio: 74.25 / 105;
    overflow: hidden;
    border-radius: 1px;
  }
  .hz-mini-cover.is-accent { background: var(--mc-accent); }
  .hz-mini-cover.is-mat { background: var(--mc-mat); }
  .hz-mini-cover.is-photo img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .hz-steps {
    display: flex;
    flex-direction: column;
    list-style: none;
  }

  .hz-step {
    display: flex;
    align-items: baseline;
    gap: 3.5cqi;
    padding-block: 2.6cqi;
    border-top: 1px solid rgb(21 23 22 / 35%);
  }

  .hz-step-letter {
    flex: none;
    font-family: var(--mc-font-mono);
    font-size: 4.1cqi;
    color: var(--mc-ink);
  }

  .hz-step-label {
    font-size: 5cqi;
    font-weight: 600;
    line-height: 1.25;
    color: var(--mc-ink);
  }

  /* Mini imposition diagram (faithful to inertia/components/sheet_imposition_diagram.vue) */
  .imposition-grid {
    container-type: inline-size;
    position: relative;
    display: grid;
    width: 100%;
    aspect-ratio: 297 / 210;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-template-rows: repeat(2, minmax(0, 1fr));
    border: 1px solid var(--mc-ink);
    background: #ffffff;
  }

  .imposition-panel {
    display: grid;
    place-items: center;
    padding: 1.5cqi;
    border-right: 1px dashed var(--mc-guide);
    border-bottom: 1px dashed var(--mc-guide);
    color: var(--mc-ink);
    font-family: var(--mc-font-display);
    font-size: 5.2cqi;
    font-weight: 700;
    text-align: center;
  }
  .imposition-panel:nth-child(4n) { border-right: 0; }
  .imposition-panel:nth-child(n + 5) { border-bottom: 0; }
  .imposition-panel.is-flipped { color: var(--mc-muted); }
  .imposition-panel.is-flipped .imposition-label {
    display: inline-block;
    transform: rotate(180deg);
  }
  .imposition-panel.is-word {
    font-family: var(--mc-font-mono);
    font-size: 2.8cqi;
    font-weight: 600;
    letter-spacing: -0.02em;
    text-transform: uppercase;
  }
  .imposition-panel.is-cover {
    background: rgb(232 97 47 / 14%);
    color: var(--mc-accent-hover);
  }

  .imposition-cut-line {
    position: absolute;
    top: 50%;
    left: 25%;
    width: 50%;
    height: 0;
    border-top: 1.5px solid var(--mc-accent);
    transform: translateY(-50%);
  }

  .imposition-cut-badge {
    position: absolute;
    top: 50%;
    left: 50%;
    display: grid;
    width: 12px;
    height: 12px;
    place-items: center;
    border-radius: 50%;
    background: var(--mc-accent);
    color: var(--mc-ink);
    transform: translate(-50%, -50%);
  }

  .imposition-cut-badge svg {
    width: 7px;
    height: 7px;
  }
</style>
</head>
<body>
  <main class="card">
    <div class="mat-frame">
      <span class="mat-tick tl"></span>
      <span class="mat-tick tr"></span>
      <span class="mat-tick bl"></span>
      <span class="mat-tick br"></span>
    </div>

    <div class="layout">
      <section class="copy-col">
        <header class="brand-row">
          <span class="brand-mark">${SCISSORS_SVG}</span>
          <span class="brand-name">fanzines.app</span>
        </header>

        <div class="hero-block">
          <p class="eyebrow">${escapeHtml(home.hero.tag)}</p>
          <h1 class="headline">${escapeHtml(config.headline)}</h1>
          <p class="subtitle">${escapeHtml(config.subtitle)}</p>
        </div>

        <footer class="steps-bar">
          <span class="step-pill is-active"><span class="step-num">01</span>${escapeHtml(steps.pliego.label)}</span>
          <span class="step-pill"><span class="step-num">02</span>${escapeHtml(steps.doblar.label)}</span>
          <span class="step-pill"><span class="step-num">03</span>${escapeHtml(steps.cortar.label)}</span>
          <span class="step-pill"><span class="step-num">04</span>${escapeHtml(steps.leer.label)}</span>
        </footer>
      </section>

      <section class="stage-col">
        <div class="pliego-sheet">
          <div class="pliego-grid">
            ${topRow}
            ${bottomRow}
          </div>
          <span class="guide-v is-v1"></span>
          <span class="guide-v is-v2"></span>
          <span class="guide-v is-v3"></span>
          <span class="guide-h is-h-left"></span>
          <span class="guide-h is-h-right"></span>
          <span class="guide-cut"></span>
          <span class="cut-badge">${SCISSORS_SVG}</span>
        </div>

        <div class="stage-caption-row">
          <span>${escapeHtml(steps.pliego.caption)}</span>
          <span class="stage-badge">${escapeHtml(config.specBadge)}</span>
        </div>
      </section>
    </div>
  </main>
</body>
</html>`
}

async function optimizePngIfPossible(filePath) {
  const tmpPath = `${filePath}.opt.png`
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      filePath,
      '-compression_level',
      '9',
      '-pred',
      'mixed',
      tmpPath,
    ])
    const [orig, opt] = await Promise.all([stat(filePath), stat(tmpPath)])
    if (opt.size < orig.size) {
      await rename(tmpPath, filePath)
    }
  } catch {
    // ffmpeg is optional; keep Playwright PNG as-is if unavailable
  } finally {
    await unlink(tmpPath).catch(() => {})
  }
}

async function main() {
  const assets = await loadAssets()
  const browser = await chromium.launch()

  try {
    const page = await browser.newPage({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    })

    for (const config of LOCALE_CONFIGS) {
      const copy = await loadLocaleCopy(config.code)
      const html = buildHtml(config, copy, assets)

      await page.setContent(html, { waitUntil: 'load' })
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          Array.from(document.images).map((img) =>
            img.complete
              ? img.decode().catch(() => {})
              : new Promise((r) => {
                  img.onload = r
                  img.onerror = r
                })
          )
        )
      })

      const outputPath = path.join(ROOT, config.output)
      await page.screenshot({ path: outputPath, type: 'png' })
      await optimizePngIfPossible(outputPath)

      const { size } = await stat(outputPath)
      console.log(`Generated ${config.output} (${Math.round(size / 1024)} KB)`)
    }
  } finally {
    await browser.close()
  }
}

await main()
