import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {WorkspaceExplorer} from '../src/services/workspaces/workspace-explorer.js';
import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
function fixture(t){const home=privateTemporaryDirectory(path.join(os.tmpdir(),'explorer-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}));const a=path.join(home,'a'),b=path.join(home,'b');fs.mkdirSync(a);fs.mkdirSync(b);let config={workspaces:[{id:'a',cwd:a},{id:'b',cwd:b}]};const explorer=new WorkspaceExplorer(()=>config);return {a,b,explorer,rootId:explorer.roots({workspaceId:'a'}).roots[0].id,remove:()=>config={workspaces:[]}};}
test('attachment copies read bounded chunks of the selected version and recheck access',async t=>{
 const f=fixture(t),data=Buffer.alloc(192*1024+17,42);fs.writeFileSync(path.join(f.a,'sample.bin'),data);
 const {entries}=await f.explorer.browse({workspaceId:'a',rootId:f.rootId});const row=entries.find(item=>item.name==='sample.bin'),args={workspaceId:'a',rootId:f.rootId,file:row.path,identity:row.identity};let checks=0;
 const first=await f.explorer.readCopy(args,{authorize:()=>checks++}),last=await f.explorer.readCopy({...args,offset:first.nextOffset});assert.equal(first.done,false);assert.equal(last.done,true);assert.deepEqual(Buffer.concat([Buffer.from(first.base64,'base64'),Buffer.from(last.base64,'base64')]),data);assert.equal(checks,2);
 fs.writeFileSync(path.join(f.a,'sample.bin'),'changed');await assert.rejects(f.explorer.readCopy(args),/changed/);f.remove();await assert.rejects(f.explorer.readCopy(args),/workspace/);
});
test('a document opened through an aliased root keeps its configured grant and relative path', t=>{
 const home=privateTemporaryDirectory(path.join(os.tmpdir(),'explorer-alias-'));
 t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const directory=path.join(home,'files'),alias=path.join(home,'configured');
 fs.mkdirSync(directory);
 fs.symlinkSync(directory,alias,process.platform==='win32'?'junction':'dir');
 const file=path.join(directory,'note.md');
 fs.writeFileSync(file,'Synthetic note');
 const explorer=new WorkspaceExplorer(()=>({workspaces:[{id:'w',cwd:alias}]}));
 const [root]=explorer.roots({workspaceId:'w'}).roots;
 assert.equal(root.path,alias);
 assert.equal(Object.hasOwn(root,'canonicalRoot'),false);
 const reference={workspaceId:'w',rootId:root.id,file:'note.md'};
 assert.deepEqual(explorer.reference({workspaceId:'w',file:fs.realpathSync(file)}),reference);
 assert.deepEqual(explorer.reference({workspaceId:'w',file:path.join(alias,'note.md')}),reference);
 assert.equal(explorer.preview(reference).content,'Synthetic note');
 assert.throws(()=>explorer.reference({workspaceId:'w',file:path.join(home,'other.md')}),/outside/);
});
test('explorer does not inherit another workspace’s projected library or every-chat folders',async t=>{
 const home=privateTemporaryDirectory(path.join(os.tmpdir(),'explorer-scopes-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const folders=Object.fromEntries(['a','b','a-library','a-universal','b-library'].map(name=>{const folder=path.join(home,name);fs.mkdirSync(folder);fs.writeFileSync(path.join(folder,'note.md'),name);return [name,folder];}));
 const config={defaultWorkspaceId:'a',workspaces:[{id:'a',cwd:folders.a,libraryFolders:[folders['a-library']],universalFolders:[folders['a-universal']]},{id:'b',cwd:folders.b,libraryFolders:[folders['b-library']],universalFolders:[]}],libraryFolders:[folders['a-library']],universalFolders:[folders['a-universal']]};
 const explorer=new WorkspaceExplorer(()=>config);
 const roots=explorer.roots({workspaceId:'b'}).roots;
 assert.deepEqual(roots.map(root=>root.path),[folders.b,folders['b-library']]);
 const foreign=explorer.roots({workspaceId:'a'}).roots.find(root=>root.path===folders['a-library']);
 await assert.rejects(explorer.browse({workspaceId:'b',rootId:foreign.id}),/unavailable/);
 assert.throws(()=>explorer.reference({workspaceId:'b',file:path.join(folders['a-library'],'note.md')}),/outside/);
 const retained=roots.find(root=>root.path===folders['b-library']);
 config.workspaces[1].libraryFolders=[];
 assert.deepEqual(explorer.roots({workspaceId:'b'}).roots.map(root=>root.path),[folders.b]);
 assert.throws(()=>explorer.preview({workspaceId:'b',rootId:retained.id,file:'note.md'}),/unavailable/);
});
test('explorer confines roots, includes file metadata and searches nested names lazily',async t=>{const f=fixture(t);fs.mkdirSync(path.join(f.a,'nested'));fs.writeFileSync(path.join(f.a,'config.json'),'{}');fs.writeFileSync(path.join(f.a,'nested','note.md'),'# hello');assert.equal(f.explorer.roots({workspaceId:'a'}).roots.length,1);const list=await f.explorer.browse({workspaceId:'a',rootId:f.rootId});assert.deepEqual(list.entries.map(e=>e.name),['nested','config.json']);assert.equal(list.entries[1].size,2);assert.ok(list.entries[1].fileModifiedAt);const search=await f.explorer.browse({workspaceId:'a',rootId:f.rootId,query:'note'});assert.equal(search.entries[0].path,'nested/note.md');assert.equal(f.explorer.preview({workspaceId:'a',rootId:f.rootId,file:'nested/note.md'}).content,'# hello');assert.throws(()=>f.explorer.preview({workspaceId:'b',rootId:f.rootId,file:'nested/note.md'}));});
test('explorer rejects escapes, cancels scans and invalidates removed roots',async t=>{const f=fixture(t);fs.writeFileSync(path.join(f.b,'secret.md'),'private');fs.symlinkSync(f.b,path.join(f.a,'escape'));assert.equal((await f.explorer.browse({workspaceId:'a',rootId:f.rootId})).entries.length,0);assert.throws(()=>f.explorer.preview({workspaceId:'a',rootId:f.rootId,file:'escape/secret.md'}),/leaves/);const c=new AbortController();c.abort();await assert.rejects(f.explorer.browse({workspaceId:'a',rootId:f.rootId},{signal:c.signal}),/abort/i);f.remove();assert.throws(()=>f.explorer.roots({workspaceId:'a'}),/workspace/);});
test('image preview sniffs bytes, bounds reads and never treats SVG/HTML as an image',t=>{const f=fixture(t);fs.writeFileSync(path.join(f.a,'pixel.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=','base64'));const read=file=>f.explorer.preview({workspaceId:'a',rootId:f.rootId,file});assert.match(read('pixel.png').dataURL,/^data:image\/png;base64,/);fs.writeFileSync(path.join(f.a,'evil.png'),'<script>evil</script>');assert.throws(()=>read('evil.png'),/raster/);fs.writeFileSync(path.join(f.a,'large.png'),Buffer.alloc(4000001));assert.throws(()=>read('large.png'),/4 MB/);fs.writeFileSync(path.join(f.a,'evil.svg'),'<svg/>');assert.equal(read('evil.svg').mediaType,'text/plain');assert.equal(read('evil.svg').language,'xml');assert.equal(read('evil.svg').dataURL,undefined);});
test('file operations reject stale identity, escapes, conflicts and preserve trash authority',async t=>{const f=fixture(t),args={workspaceId:'a',rootId:f.rootId};fs.writeFileSync(path.join(f.a,'a.md'),'original');fs.mkdirSync(path.join(f.a,'target'));let list=await f.explorer.browse(args);const item=list.entries.find(e=>e.name==='a.md');await assert.rejects(f.explorer.mutate({...args,action:'move',items:[{path:item.path,identity:'stale'}],directory:'target'}),/changed/);await f.explorer.mutate({...args,action:'duplicate',items:[item],name:'copy.md'});assert.equal(fs.readFileSync(path.join(f.a,'copy.md'),'utf8'),'original');await assert.rejects(f.explorer.mutate({...args,action:'rename',items:[item],name:'copy.md'}),/exists/);await assert.rejects(f.explorer.mutate({...args,action:'trash',items:[item]}),/unavailable/);await f.explorer.mutate({...args,action:'move',items:[item],directory:'target'});assert.equal(fs.existsSync(path.join(f.a,'target/a.md')),true);await assert.rejects(f.explorer.mutate({...args,action:'create',name:'../bad'}),/name/);await f.explorer.mutate({...args,action:'create',name:'new.json'});assert.equal(fs.readFileSync(path.join(f.a,'new.json'),'utf8'),'');});
test('links and PDFs remain within the selected root, sort happens before paging',async t=>{const f=fixture(t),args={workspaceId:'a',rootId:f.rootId};fs.mkdirSync(path.join(f.a,'nested'));fs.writeFileSync(path.join(f.a,'nested/a.md'),'[other](../b.md)');fs.writeFileSync(path.join(f.a,'b.md'),'hello');fs.writeFileSync(path.join(f.a,'x.pdf'),'%PDF-1.4\nfixture');assert.equal((await f.explorer.resolveLink({...args,file:'nested/a.md',source:'../b.md'})).path,'b.md');await assert.rejects(f.explorer.resolveLink({...args,file:'b.md',source:'../outside.md'}));assert.equal(f.explorer.pdf({...args,file:'x.pdf'}).subarray(0,5).toString(),'%PDF-');assert.equal(f.explorer.preview({...args,file:'x.pdf'}).mediaType,'application/pdf');const list=await f.explorer.browse({...args,sort:'size',direction:'desc'});assert.equal(list.entries[0].name,'x.pdf');assert.ok(list.entries.find(e=>e.name==='x.pdf').type==='application/pdf');});

test('copy and move use the named source root and current selection identities',async t=>{
 const {a,b,explorer,rootId}=fixture(t);
 const source={workspaceId:'a',rootId};
 const destination={workspaceId:'b',rootId:explorer.roots({workspaceId:'b'}).roots[0].id};
 fs.mkdirSync(path.join(a,'notes'));
 fs.mkdirSync(path.join(b,'archive'));
 fs.writeFileSync(path.join(a,'notes','draft.md'),'draft');
 const {entries:[folder]}=await explorer.browse(source);
 const args={...destination,source,items:[folder]};
 assert.equal((await explorer.mutate({...args,action:'copy'})).results[0].ok,true);
 assert.equal(fs.readFileSync(path.join(a,'notes','draft.md'),'utf8'),'draft');
 assert.equal(fs.readFileSync(path.join(b,'notes','draft.md'),'utf8'),'draft');
 await assert.rejects(explorer.mutate({...args,action:'copy'}),/notes already exists/);
 await assert.rejects(explorer.mutate({...args,action:'move',source:{...source,workspaceId:'b'}}),/unavailable/);
 await assert.rejects(explorer.mutate({...args,action:'move',items:[{...folder,identity:'stale'}]}),/notes changed/);
 assert.equal((await explorer.mutate({...args,action:'move',directory:'archive'})).results[0].ok,true);
 assert.equal(fs.existsSync(path.join(a,'notes')),false);
 assert.equal(fs.readFileSync(path.join(b,'archive','notes','draft.md'),'utf8'),'draft');
});

test('bare Obsidian links resolve unique nested resources and reject ambiguity without indexing or crossing roots',async t=>{const f=fixture(t),args={workspaceId:'a',rootId:f.rootId,file:'source.md'};fs.mkdirSync(path.join(f.a,'notes'));fs.writeFileSync(path.join(f.a,'notes/Unique.md'),'# Unique');assert.equal((await f.explorer.resolveLink({...args,source:'Unique.md'})).path,'notes/Unique.md');fs.mkdirSync(path.join(f.a,'other'));fs.writeFileSync(path.join(f.a,'other/Unique.md'),'# Other');await assert.rejects(f.explorer.resolveLink({...args,source:'Unique.md'}),/More than one/);fs.writeFileSync(path.join(f.b,'Outside.md'),'# Outside');await assert.rejects(f.explorer.resolveLink({...args,source:'Outside.md'}));});
test('extended code and media MIME types are displayed while executable source stays plain text',async t=>{const f=fixture(t),expected={'source.swift':'text/x-swift','source.sh':'text/x-shellscript','recording.m4a':'audio/mp4','lossless.flac':'audio/flac','clip.webm':'video/webm'};for(const name of Object.keys(expected))fs.writeFileSync(path.join(f.a,name),'synthetic');const list=await f.explorer.browse({workspaceId:'a',rootId:f.rootId});for(const row of list.entries)assert.equal(row.type,expected[row.name]);assert.equal(f.explorer.preview({workspaceId:'a',rootId:f.rootId,file:'source.swift'}).mediaType,'text/plain');});

test('any text file opens by content, with language from name, shebang or markers, and binaries are refused',t=>{
 const f=fixture(t),read=file=>f.explorer.preview({workspaceId:'a',rootId:f.rootId,file});
 const write=(name,value)=>fs.writeFileSync(path.join(f.a,name),value);
 write('.gitignore','node_modules\n');write('Package.resolved','{"pins":[]}');write('notes.txt','plain notes\n');write('run','#!/usr/bin/env python3\nprint(1)\n');write('mystery','{"a":1}');write('latin.txt',Buffer.from([99,97,102,233,10]));
 write('wide.txt',Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from('hello','utf16le')]));write('blob.dat',Buffer.from([1,2,0,0,3,255,254,0]));write('fake.txt',Buffer.from([0x7f,0x45,0x4c,0x46,2,1,1,0,0,0]));
 assert.deepEqual([read('.gitignore'),read('Package.resolved'),read('notes.txt'),read('run'),read('mystery')].map(v=>[v.mediaType,v.language]),[['text/plain','text'],['text/plain','json'],['text/plain','text'],['text/plain','python'],['text/plain','json']]);
 assert.equal(read('latin.txt').content,'café\n');assert.equal(read('latin.txt').encoding,'windows-1252');assert.equal(read('wide.txt').content,'hello');assert.equal(read('wide.txt').editable,false);
 assert.throws(()=>read('blob.dat'),/binary/);assert.throws(()=>read('fake.txt'),/binary file \(application\/x-elf\)/);
 assert.ok(read('notes.txt').identity);assert.ok(read('run').size>5);
});
test('saving text is identity-checked, atomic, confined and never touches symlinks or protected folders',async t=>{
 const f=fixture(t),args={workspaceId:'a',rootId:f.rootId};fs.writeFileSync(path.join(f.a,'doc.md'),'one');fs.writeFileSync(path.join(f.b,'outside.txt'),'secret');fs.mkdirSync(path.join(f.a,'.git'));fs.writeFileSync(path.join(f.a,'.git','config'),'x');
 const first=f.explorer.preview({...args,file:'doc.md'}),saved=await f.explorer.save({...args,file:'doc.md',content:'two\n',identity:first.identity});
 assert.equal(fs.readFileSync(path.join(f.a,'doc.md'),'utf8'),'two\n');assert.notEqual(saved.identity,first.identity);
 await assert.rejects(f.explorer.save({...args,file:'doc.md',content:'stale',identity:first.identity}),/changed on disk/);
 await assert.rejects(f.explorer.save({...args,file:'doc.md',content:'x'}),/Reload/);
 await assert.rejects(f.explorer.save({...args,file:'.git/config',content:'x',identity:'1'}),/Protected/);
 fs.symlinkSync(path.join(f.b,'outside.txt'),path.join(f.a,'link.txt'));await assert.rejects(f.explorer.save({...args,file:'link.txt',content:'x',identity:'1'}),/Linked|leaves/);
 assert.equal(fs.readFileSync(path.join(f.b,'outside.txt'),'utf8'),'secret');assert.deepEqual(fs.readdirSync(f.a).filter(n=>n.endsWith('.proteus-save')),[]);
 await assert.rejects(f.explorer.save({...args,file:'doc.md',content:'a\0b',identity:saved.identity}),/UTF-8 text/);
});

test('pasted PDFs stay beside the selected Markdown file and repeated bytes resolve to one attachment',async t=>{
 const f=fixture(t),folder=path.join(f.a,'nested');fs.mkdirSync(folder);fs.writeFileSync(path.join(folder,'note.md'),'# Note');
 const bytes=Buffer.from('%PDF-1.7\n%%EOF'),input={workspaceId:'a',rootId:f.rootId,file:'nested/note.md',mediaType:'application/pdf',data:bytes.toString('base64')};
 const results=await Promise.all([f.explorer.paste(input),f.explorer.paste(input)]);
 assert.deepEqual(results[0],results[1]);
 assert.equal(fs.readdirSync(folder).length,2);
 assert.deepEqual(fs.readFileSync(path.join(folder,results[0].name)),bytes);
 assert.equal((await f.explorer.resolveLink({...input,source:results[0].name})).type,'application/pdf');
 await assert.rejects(f.explorer.paste({...input,mediaType:'image/png'}),/declared format/);
 await assert.rejects(f.explorer.paste({...input,workspaceId:'b'}),/unavailable/);
});
test('screenshot drops preserve exact bytes and stay in the selected workspace folder',async t=>{
 const {a,b,rootId,explorer}=fixture(t),input=fs.readFileSync(new URL('../desktop/icon.png',import.meta.url));
 fs.mkdirSync(path.join(a,'dest'));
 fs.mkdirSync(path.join(a,'.git'));
 fs.symlinkSync(b,path.join(a,'outside'),'dir');
 const binding={workspaceId:'a',rootId,directory:'dest'},image={bytes:input,type:'image/png'};
 const created=await explorer.importScreenshot(binding,image);
 assert.match(created.name,/^Screenshot-[a-f0-9]{64}\.png$/);
 assert.deepEqual(fs.readFileSync(path.join(a,'dest',created.name)),input);
 assert.deepEqual(await explorer.importImage({...binding,data:input.toString('base64'),mediaType:image.type}),created);
 assert.deepEqual(fs.readdirSync(path.join(a,'dest')),[created.name]);
 for(const directory of ['.git','outside','../b'])assert.throws(()=>explorer.importScreenshot({...binding,directory},image));
 assert.throws(()=>explorer.importScreenshot({...binding,workspaceId:'b'},image));
 assert.deepEqual(fs.readdirSync(b),[]);
});
