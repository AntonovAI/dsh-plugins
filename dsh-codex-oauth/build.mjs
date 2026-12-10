import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import manifest from './package.json' with { type: 'json' }

const verify = process.argv.includes('--verify')
const bundledImageSkill = await readFile('skills/codex-images/SKILL.md', 'utf8')
const bundledSearchSkill = await readFile('skills/codex-web-search/SKILL.md', 'utf8')
const entries = {
  index: 'src/host/index.ts',
  images: 'src/host/images.ts',
  quota: 'src/host/quota.ts',
  search: 'src/host/search.ts',
  oauth: 'src/host/oauth-worker.ts',
  client: 'src/client/index.tsx',
}
await mkdir('lib', { recursive: true })
for (const [name, entry] of Object.entries(entries)) {
  const web = name === 'client'
  const result = await build({
    entryPoints: [entry], bundle: true, write: false, legalComments: 'none', metafile: web,
    platform: web ? 'browser' : 'node', format: web ? 'cjs' : 'esm',
    target: web ? 'es2022' : 'node24',
    define: { __CODEX_IMAGE_SKILL__: JSON.stringify(bundledImageSkill), __CODEX_SEARCH_SKILL__: JSON.stringify(bundledSearchSkill) },
    ...(web ? { jsx: 'automatic', external: ['react', 'react/jsx-runtime', '@deepseek-ai/dsh-client-ui-primitives'] }
      : name === 'search' || name === 'index' ? { external: Object.keys(manifest.peerDependencies) } : { packages: 'external' }),
    ...(['images', 'search'].includes(name) && { plugins: [{
      name: 'bundle-yaml',
      setup(builder) {
        // Bundle YAML's ESM entry for offline installation without a CommonJS require shim.
        const entry = new URL('./browser/index.js', import.meta.resolve('yaml/package.json'))
        builder.onResolve({ filter: /^yaml$/ }, () => ({ path: fileURLToPath(entry) }))
      },
    }] }),
  })
  const code = result.outputFiles[0].text
  const output = web
    ? `window.__ModuleLoader__.load({id:${JSON.stringify(manifest.name)},factory:require=>{var module={exports:{}};var exports=module.exports;\n${code}\nreturn module.exports}});\n`
    : code
  const path = `lib/${name}.js`
  if (verify) {
    if (await readFile(path, 'utf8') !== output) throw new Error(`Out of date: ${path}`)
  } else await writeFile(path, output)
  if (result.metafile) {
    const modules = new Set(Object.keys(result.metafile.inputs).flatMap(input =>
      input.match(/^(?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+/u)?.[0] ?? []))
    modules.add('node_modules/yaml')
    modules.add('node_modules/zod')
    const notices = await Promise.all([...modules].sort().map(async directory => {
      const pkg = JSON.parse(await readFile(`${directory}/package.json`, 'utf8'))
      const license = await readFile(`${directory}/${['yaml', 'zod'].includes(pkg.name) ? 'LICENSE' : 'license'}`, 'utf8')
      return `${pkg.name}@${pkg.version}\n${license.trimEnd()}\n`
    }))
    const licenses = 'lib/third-party-licenses.txt'
    const content = notices.join('\n')
    if (verify) {
      if (await readFile(licenses, 'utf8') !== content) throw new Error(`Out of date: ${licenses}`)
    } else await writeFile(licenses, content)
  }
}

// A byte-for-byte match cannot catch an unresolved runtime import.
await import(new URL('./lib/images.js', import.meta.url))
await import(new URL('./lib/search.js', import.meta.url))
