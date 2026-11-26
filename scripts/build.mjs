const isCi = Boolean(process.env.CI || process.env.WORKERS_CI);
if (!isCi && !process.argv.includes('--force')) {
    console.error('Refusing to overwrite source files outside CI. Pass --force to minify in place.');
    process.exit(1);
}

const { build } = await import('esbuild');

const scripts = ['api', 'app', 'auth', 'components', 'constants', 'firebase-config', 'profile', 'ui', 'watch', 'worker'];

await build({
    entryPoints: scripts.map((name) => `js/${name}.js`),
    outdir: 'js',
    allowOverwrite: true,
    minify: true,
    target: 'es2022',
    logLevel: 'warning'
});

await build({
    entryPoints: ['css/style.css'],
    outfile: 'css/style.css',
    allowOverwrite: true,
    minify: true,
    logLevel: 'warning'
});
