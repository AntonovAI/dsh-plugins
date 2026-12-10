import { readFile,writeFile,mkdir,cp,rm } from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {buildEditorClient} from './components/edit/build-client.mjs';
const editorClient=await buildEditorClient();
const dist=path.resolve('dist');
if(dist!==path.join(process.cwd(),'dist')) throw new Error('Unexpected staging path');
await rm(dist,{recursive:true,force:true});
await mkdir('dist/node_modules/@koromix',{recursive:true});
// Editor message dictionaries are bundled in client.js, not DSH package locales.
for(const name of ['trash','rename','edit']) {const source=`components/${name}`, dest=`dist/node_modules/dsh-file-work-${name}`; await cp(source,dest,{recursive:true,filter:file=>name!=='edit'||!/\/(?:build-client\.mjs|editor-state\.js|editor\.css|[^/]+\.jsx|locale\/editor\.(?:en|ru)\.json)$/.test(file)}); if(name==='edit') await writeFile(`${dest}/client.js`,editorClient); const text=await readFile(`${dest}/client.js`,'utf8'); if(!text.includes(`id: 'dsh-file-work-${name}'`)) throw new Error('Invalid module id');}
await cp('node_modules/koffi','dist/node_modules/koffi',{recursive:true,dereference:true});
const prebuilds={
 'darwin-arm64':'+Dl0zQDh1Wb55AWOn9hp7K30qgkODvrvN+ZNkFOh81Q0oFX/rpJQtocgjAuYk2zFAcajSeVDumkcHMPwnKSXzA==',
 'darwin-x64':'cDFAKn1qdZBFLrp7dAc9QUDw3l4xAhTJbOdPWWb0LxssVicUdHcRCLZGrDsmPW2tpH6LGNNeLgqRpAoD2Mo8iA==',
 'linux-arm64':'HA9xINK7G4dRAkpfnBWD9VfuyIBgW1SuK+KPHjksUwRMOnhgqP8J/JqgrAzdzcDiefGBkqEacIP776OUwz7knQ==',
 'linux-x64':'pyTcX5fePeYbt7TZAwRby69wdlRx3PT+g15ra5IYdat/Pgh3qAKEYeZ+uu7WpPGOy43p/oSRqqZoa2kORzozlA=='
};
const version = '3.1.1';
const koffiManifestPath = 'dist/node_modules/koffi/package.json';
const koffi = JSON.parse(await readFile(koffiManifestPath));
if (koffi.name !== 'koffi' || koffi.version !== version) throw new Error('Unexpected Koffi version');
// The pinned binaries below replace the upstream install-time native builder.
// Preserve upstream implementations and licenses; ship no dependency lifecycle scripts.
delete koffi.scripts;
delete koffi.devDependencies;
delete koffi.optionalDependencies;
await writeFile(koffiManifestPath, JSON.stringify(koffi, null, 2) + '\n');
for (const [platform, integrity] of Object.entries(prebuilds)) {
 const filename = `koffi-${platform}-${version}.tgz`;
 const archive = path.resolve(`.pack/prebuilds/koromix-${filename}`);
 let data;
 let downloaded = false;
 try { data = await readFile(archive); }
 catch (error) {
  if (error.code !== 'ENOENT') throw error;
  const url = `https://registry.npmjs.org/@koromix/koffi-${platform}/-/${filename}`;
  const response = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(60000)});
  if (!response.ok) throw new Error(`Prebuild fetch failed (${response.status}): ${url}`);
  data = Buffer.from(await response.arrayBuffer());
  downloaded = true;
 }
 if (createHash('sha512').update(data).digest('base64') !== integrity) throw new Error(`Prebuild integrity mismatch: ${platform}`);
 if (downloaded) {
  await mkdir(path.dirname(archive), {recursive:true});
  await writeFile(archive, data);
 }
 const dest = `dist/node_modules/@koromix/koffi-${platform}`;
 await mkdir(dest,{recursive:true});
 execFileSync('tar',['-xzf',archive,'--strip-components=1','-C',dest]);
 const pkg=JSON.parse(await readFile(`${dest}/package.json`));
 if(pkg.name!==`@koromix/koffi-${platform}`||pkg.version!==version||pkg.scripts) throw new Error('Unexpected prebuild manifest');
}

await cp('shared','dist/shared',{recursive:true}); await cp('cordis.patch.yml','dist/cordis.patch.yml'); await cp('locale','dist/locale',{recursive:true});
for (const file of ['README.md','icon.svg','docs']) await cp(file, `dist/${file}`, {recursive:true});
const pkg=JSON.parse(await readFile('package.json','utf8')); delete pkg.scripts; delete pkg.devDependencies; pkg.dependencies={...Object.fromEntries(['trash','rename','edit'].map(x=>[`dsh-file-work-${x}`,pkg.version])),koffi:'3.1.1',...Object.fromEntries(Object.keys(prebuilds).map(x=>[`@koromix/koffi-${x}`,'3.1.1']))}; pkg.bundleDependencies=Object.keys(pkg.dependencies); await writeFile('dist/package.json',JSON.stringify(pkg,null,2)+'\n');
