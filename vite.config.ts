import { defineConfig } from 'vite';
import { statSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  plugins:[react(),tailwind()],
  optimizeDeps:{esbuildOptions:{plugins:process.platform==='win32'?[{
    name:'resolve-windows-relative-dependencies',
    setup(build){
      // Resolve relative optimizer inputs without enumerating drive-root directories.
      build.onResolve({filter:/^(\.{1,2}\/|[A-Za-z]:[\\/])/},args=>{
        if(!args.resolveDir&&!isAbsolute(args.path))return;
        const path=resolve(args.resolveDir,args.path);
        const candidates=[path,...['.js','.mjs','.cjs','.ts','.json'].map(ext=>path+ext),resolve(path,'index.js'),resolve(path,'index.mjs')];
        for(const candidate of candidates){
          if(statSync(candidate,{throwIfNoEntry:false})?.isFile()) return {path:candidate};
        }
      });
    },
  }]:[]}},
  server:{host:'127.0.0.1',port:5173,strictPort:true},
  preview:{host:'127.0.0.1',port:4173,strictPort:true},
});
