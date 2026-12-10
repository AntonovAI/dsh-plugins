import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

export async function buildEditorClient() {
 const {outputFiles, metafile} = await build({
  entryPoints:[fileURLToPath(new URL('./client.jsx',import.meta.url))],
  bundle:true, platform:'browser', target:'es2022', format:'cjs', write:false,
  external:['react'], loader:{'.css':'text'}, legalComments:'inline', metafile:true,
 });
 const externals=new Set(Object.values(metafile.outputs).flatMap(out=>out.imports).map(entry=>entry.path));
 if(externals.size!==1||!externals.has('react'))throw new Error(`Unexpected editor externals: ${[...externals].join(', ')}`);
 return `window.__ModuleLoader__.load({ id: 'dsh-file-work-edit', factory(require) {\nconst module = {exports:{}};\n${outputFiles[0].text}\nreturn module.exports;\n} });\n`;
}
