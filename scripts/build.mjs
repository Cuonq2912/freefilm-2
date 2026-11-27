import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { minify as minifyHtml } from 'html-minifier-terser';

const OUT_DIR = 'dist';

const PAGES = ['index.html', 'watch.html', 'profile.html', 'contact.html', 'disclaimer.html'];
const SCRIPTS = ['api', 'app', 'auth', 'components', 'constants', 'easter-eggs', 'firebase-config', 'hero-select', 'profile', 'ui', 'watch'];
const STYLES = ['style'];
const COPY_FILES = ['manifest.webmanifest', 'robots.txt', '_headers'];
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

await build({
    entryPoints: STYLES.map((name) => `css/${name}.css`),
    outdir: `${OUT_DIR}/css`,
    minify: true,
    logLevel: 'warning'
});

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

for (const page of PAGES) {
    const source = await readFile(page, 'utf8');
    const minified = await minifyHtml(source, HTML_OPTIONS);
    await writeFile(`${OUT_DIR}/${page}`, compactJsonScripts(minified));
}

for (const file of COPY_FILES) {
    if (file.endsWith('.webmanifest')) {
        await writeFile(`${OUT_DIR}/${file}`, compactJson(await readFile(file, 'utf8')));
    } else {
        await cp(file, `${OUT_DIR}/${file}`);
    }
}

for (const dir of COPY_DIRS) {
    await cp(dir, `${OUT_DIR}/${dir}`, { recursive: true });
}

console.log(`Built ${PAGES.length} pages, ${SCRIPTS.length} scripts, ${STYLES.length} stylesheet into ${OUT_DIR}/`);
