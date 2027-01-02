'use strict';
// Fails when a design value is typed outside theme.css. Run: node check-theme.js
const fs = require('fs');
const bad = [];
const scan = (file, re, what) => fs.readFileSync(`${__dirname}/${file}`, 'utf8').split('\n').forEach((l, i) => {
  const line = l.replace(/url\("data:[^"]*"\)/g, '').replace(/&#\d+;/g, '');
  const m = line.match(re); if (m) bad.push(`${file}:${i + 1}  ${what}: ${m[0]}`);
});
const colour = /#[0-9a-fA-F]{3,8}\b(?![\w-])|rgba?\(|hsla?\(/;
scan('styles.css', colour, 'colour');
scan('styles.css', /(font-size|border-radius|letter-spacing)\s*:[^;}]*?\b\d*\.?\d+(px|em|rem)/, 'type or radius');
scan('styles.css', /font-weight\s*:\s*(\d|bold)/, 'weight');
// a size in px, or a width counted in letters, belongs in theme.css. Left here: 0px, the em of an icon or a line, and the screen widths theme.css lists
const allowed = new Set(fs.readFileSync(`${__dirname}/theme.css`, 'utf8').match(/The only ones allowed: ([\d ]+) down, ([\d ]+) up/).slice(1).join(' ').split(' '));
fs.readFileSync(`${__dirname}/styles.css`, 'utf8').split('\n').forEach((l, i) => {
  [...l.matchAll(/(?:max|min)-width: (\d+)px\)/g)].forEach((m) => { if (!allowed.has(m[1])) bad.push(`styles.css:${i + 1}  screen width: ${m[1]}px`); });
  const m = l.replace(/@media[^{]*/, '').replace(/\/\*.*?\*\//g, '').match(/(?<![\w.-])-?(?!0px)\d*\.?\d+px|(?<![\w.-])[2-9][\d.]*em\b|(?<![\w.-])\d\d[\d.]*em\b/); if (m) bad.push(`styles.css:${i + 1}  size: ${m[0]}`);
});
// a word on a graph is placed with the --ch- sizes, never with a typed number
fs.readdirSync(__dirname).filter((f) => /^app-.*\.js$/.test(f)).forEach((f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8').split('\n').forEach((l, i) => [...l.matchAll(/svgT\((.{0,160}?), (?:frNum|ML|fmtDate|tmNum|d ===|'|`|q\.l|ocFy|Math\.abs)/g)].forEach((m) => { const t = m[1].match(/[+-] (\d\d?)(?![\d.)]*\))\b/); if (t) bad.push(`${f}:${i + 1}  place on a graph: ${t[0]}`); })));
scan('styles.css', /(stroke-width|stroke-dasharray|opacity)\s*:\s*(?!0\b|1\b)[\d.]+/, 'chart line or fade');
fs.readdirSync(__dirname).filter((f) => /^app-.*\.js$|^book\.js$/.test(f)).forEach((f) => scan(f, /(fill|stroke|color|background)\s*[=:]\s*\\?["']?(#[0-9a-fA-F]{3,8}\b|rgba?\()|'#[0-9a-fA-F]{6}'/, 'colour'));
// an arrow drawn as a background must say its size, or it fills what it finds
css0().forEach((r) => { if (/background(-image)?:[^;]*var\(--chev/.test(r) && !/\/ ?var\(--ic|background-size/.test(r)) bad.push(`styles.css  arrow without a size: ${r.split('{')[0].trim()}`); });
function css0() { return fs.readFileSync(`${__dirname}/styles.css`, 'utf8').match(/[^{}]+\{[^{}]*\}/g); }
// every var() used must exist
const theme = fs.readFileSync(`${__dirname}/theme.css`, 'utf8'), css = fs.readFileSync(`${__dirname}/styles.css`, 'utf8');
const defined = new Set([...(theme + css).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1])).forEach((v) => { if (!defined.has(v)) bad.push(`styles.css  undefined variable ${v}`); });
// so must every size a graph asks for by name: ch('left'), ch(half ? 'h-tall' : 'h-day')
fs.readdirSync(__dirname).filter((f) => /^app-.*\.js$/.test(f)).forEach((f) => [...fs.readFileSync(`${__dirname}/${f}`, 'utf8').matchAll(/\bch\(([^()]*)\)/g)].forEach((m) => [...m[1].replace(/[=!]==? '[^']*'/g, '').matchAll(/'([\w-]+)'/g)].forEach((n) => { if (!defined.has('--ch-' + n[1])) bad.push(`${f}  undefined graph size ${n[1]}`); })));
// the browser bar and Home Screen colours cannot use CSS variables, so they must match the palette
const navy = theme.match(/--navy-900:\s*(#\w+)/)[1], paper = theme.match(/--slate-50:\s*(#\w+)/)[1];
const man = JSON.parse(fs.readFileSync(`${__dirname}/manifest.webmanifest`, 'utf8'));
if (man.theme_color !== navy || man.background_color !== paper) bad.push('manifest.webmanifest colours differ from theme.css');
[...fs.readFileSync(`${__dirname}/index.html`, 'utf8').matchAll(/theme-color" content="(#\w+)/g)].forEach((m) => { if (m[1] !== navy) bad.push('index.html theme-color differs from theme.css'); });
console.log(bad.length ? bad.join('\n') : 'ok: all design values come from theme.css'); process.exit(bad.length ? 1 : 0);
