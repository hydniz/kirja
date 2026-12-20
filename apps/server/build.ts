import { build } from 'esbuild';

// Workspace packages are TypeScript sources and get bundled, everything from npm stays external.
await build({
  entryPoints: ['src/main.ts'],
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node26',
  format: 'esm',
  sourcemap: true,
  plugins: [
    {
      name: 'external-npm',
      setup(ctx) {
        ctx.onResolve({ filter: /^[^./]/ }, ({ path, kind }) =>
          kind === 'entry-point' || path.startsWith('@kirja/') ? null : { path, external: true },
        );
      },
    },
  ],
});
