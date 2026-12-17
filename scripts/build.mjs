import { createHash } from 'node:crypto';
import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { minify as minifyHtml } from 'html-minifier-terser';

const OUT_DIR = 'dist';

const PAGES = ['index.html', 'movie.html', 'watch.html', 'profile.html', 'contact.html', 'disclaimer.html', '404.html'];
const SCRIPTS = ['api', 'app', 'auth', 'components', 'constants', 'easter-eggs', 'firebase-config', 'hero-select', 'movie', 'movie-shared', 'not-found', 'profile', 'ui', 'watch'];
const STYLES = ['critical', 'style'];
const COPY_FILES = ['manifest.webmanifest', 'robots.txt', '_headers', 'sw.js'];
const COPY_DIRS = ['assets', 'ads'];

const HTML_OPTIONS = {
    collapseWhitespace: true,
    conservativeCollapse: true,
    removeComments: true,
    keepClosingSlash: true,
    decodeEntities: false
};

async function assertExists(paths) {
    for (const entry of paths) {
        try {
            await access(entry);
        } catch {
            throw new Error(`Missing public file: ${entry}`);
        }
    }
}

await assertExists([
    ...PAGES,
    ...COPY_FILES,
    ...COPY_DIRS,
    ...SCRIPTS.map((name) => `js/${name}.js`),
    ...STYLES.map((name) => `css/${name}.css`)
]);

await rm(OUT_DIR, { recursive: true, force: true });
await mkdir(OUT_DIR, { recursive: true });

await build({
    entryPoints: SCRIPTS.map((name) => `js/${name}.js`),
    outdir: `${OUT_DIR}/js`,
    minify: true,
    target: 'es2022',
    logLevel: 'warning'
});

const criticalResult = await build({
    entryPoints: ['css/critical.css'],
    minify: true,
    write: false,
    logLevel: 'warning'
});

await build({
    entryPoints: STYLES.filter((name) => name !== 'critical').map((name) => `css/${name}.css`),
    outdir: `${OUT_DIR}/css`,
    minify: true,
    logLevel: 'warning'
});

const criticalCss = criticalResult.outputFiles[0].text.trim();

function compactJson(text) {
    try {
        return JSON.stringify(JSON.parse(text));
    } catch {
        return text;
    }
}

function compactJsonScripts(html) {
    return html.replace(/(<script[^>]*type="application\/(?:ld\+)?json"[^>]*>)([\s\S]*?)(<\/script>)/g, (_match, open, body, close) => `${open}${compactJson(body)}${close}`);
}

const CRITICAL_LINK_RE = /<link\s+rel="stylesheet"\s+href="\/css\/critical\.css"\s*\/?>/i;

for (const page of PAGES) {
    const source = await readFile(page, 'utf8');
    const inlined = source.replace(CRITICAL_LINK_RE, `<style>${criticalCss}</style>`);
    const minified = await minifyHtml(inlined, HTML_OPTIONS);
    await writeFile(`${OUT_DIR}/${page}`, compactJsonScripts(minified));
}

for (const file of COPY_FILES) {
    if (file === 'sw.js') continue;
    if (file.endsWith('.webmanifest')) {
        await writeFile(`${OUT_DIR}/${file}`, compactJson(await readFile(file, 'utf8')));
    } else {
        await cp(file, `${OUT_DIR}/${file}`);
    }
}

for (const dir of COPY_DIRS) {
    await cp(dir, `${OUT_DIR}/${dir}`, { recursive: true });
}

const hash = createHash('sha256');
hash.update(criticalCss);
hash.update(await readFile(`${OUT_DIR}/css/style.css`, 'utf8'));
for (const name of SCRIPTS) {
    hash.update(await readFile(`${OUT_DIR}/js/${name}.js`, 'utf8'));
}
const swVersion = hash.digest('hex').slice(0, 10);

await build({
    entryPoints: ['sw.js'],
    outfile: `${OUT_DIR}/sw.js`,
    minify: true,
    target: 'es2022',
    logLevel: 'warning'
});

const rawSwSource = await readFile('sw.js', 'utf8');
const precacheMatch = rawSwSource.match(/const\s+PRECACHE_URLS\s*=\s*\[([\s\S]*?)\];/);
if (precacheMatch) {
    const entries = [...precacheMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    await assertExists(entries.map((p) => `${OUT_DIR}${p}`));
}

const builtSw = await readFile(`${OUT_DIR}/sw.js`, 'utf8');
const finalSw = builtSw.replace(/__SW_CACHE_VERSION__/g, swVersion);
await writeFile(`${OUT_DIR}/sw.js`, finalSw);

console.log(`Built ${PAGES.length} pages, ${SCRIPTS.length} scripts, ${STYLES.length} stylesheets, and sw.js (v:${swVersion}) into ${OUT_DIR}/`);
