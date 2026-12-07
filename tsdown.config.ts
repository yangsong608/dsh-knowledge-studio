import { defineConfig } from 'tsdown'
export default defineConfig([
  { entry: { index: 'src/host/index.ts' }, outDir: 'lib', clean: false, format: 'esm', platform: 'node', target: 'node24', dts: false, sourcemap: true, deps: { alwaysBundle: ['yaml'], onlyBundle: ['yaml'] }, outputOptions: { entryFileNames: 'index.js' } },
  { entry: { client: 'src/client/index.ts' }, outDir: 'lib', clean: false, format: 'cjs', platform: 'browser', target: 'es2022', dts: false, sourcemap: true, deps: { neverBundle: ['react'] }, outputOptions: { entryFileNames: 'client.js', banner:'window.__ModuleLoader__.load({ id:"dsh-knowledge-studio", factory:(require)=>{var module={exports:{}};var exports=module.exports;', footer:'return module.exports;}});' } },
])
