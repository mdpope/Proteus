import {build} from 'esbuild';
await build({entryPoints:['src/shared/instant-message-editor.js'],outfile:'public/features/instant-messages/editor-runtime.js',bundle:true,format:'esm',minify:true,target:['safari16','chrome120'],legalComments:'eof'});
await build({entryPoints:['src/shared/instant-message-editor.js'],outfile:'public/markdown/im-editor-runtime.js',bundle:true,format:'iife',globalName:'ProteusIMEditor',minify:true,target:['safari16'],legalComments:'eof'});
