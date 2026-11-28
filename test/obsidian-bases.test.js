import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {render} from '../src/shared/markdown-renderer.js';
import {WorkspaceExplorer} from '../src/services/workspaces/workspace-explorer.js';
import {baseRow,parseBase} from '../src/services/workspaces/obsidian-base.js';
import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';

const definition=`filters:
  and:
    - file.inFolder("Projects/Sample/Tasks")
    - file.hasTag("example-task")
properties:
  next_action:
    displayName: Next action
views:
  - type: table
    name: Active tasks
    filters: file.hasTag("work/active")
    order: [file.name, status, priority, next_action]
    sort:
      - property: priority
        direction: DESC
  - type: table
    name: Completed tasks
    filters: status == "Done"
    order: [file.name, status]
`;

function fixture(t){
 const home=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-bases-'));
 t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const root=path.join(home,'work'),foreign=path.join(home,'foreign');
 fs.mkdirSync(root);fs.mkdirSync(foreign);
 const config={workspaces:[{id:'work',cwd:root},{id:'foreign',cwd:foreign}]};
 const explorer=new WorkspaceExplorer(()=>config),rootId=explorer.roots({workspaceId:'work'}).roots[0].id;
 const write=(file,source)=>{const absolute=path.join(root,file);fs.mkdirSync(path.dirname(absolute),{recursive:true});fs.writeFileSync(absolute,source);};
 const preview=(file,options)=>explorer.documentPreview({workspaceId:'work',rootId,file},options);
 return {explorer,rootId,root,foreign,write,preview,config};
}

test('inline and named Obsidian Bases render authorized note rows and keep the original Markdown bytes',async t=>{
 const f=fixture(t),prefix='private notes/Projects/Sample/',note=prefix+'Project.md',file='private notes/Shared/Task List.base';
 fs.mkdirSync(path.join(f.root,'private notes/.obsidian'),{recursive:true});
 f.write(prefix+'Tasks/First task.md','---\ntags: [example-task, work/active]\npriority: 2\nstatus: Ready\nnext_action: "Review | <script> [bad](javascript:test)"\n---\n# First');
 f.write(prefix+'Tasks/Sub/Second task.md','---\ntags: example-task\npriority: 9\nstatus: Doing\n---\n#Work/Active\n');
 f.write(prefix+'Tasks/Old task.md','---\ntags: [example-task, work/completed]\nstatus: Done\n---\n`#work/active`');
 f.write(prefix+'Tasks-copy/Nonmatching.md','---\ntags: [example-task, work/active]\n---');
 fs.writeFileSync(path.join(f.foreign,'Private.md'),'---\ntags: [example-task, work/active]\n---');
 fs.symlinkSync(f.foreign,path.join(f.root,prefix,'Tasks/escape'));
 f.write(file,definition);
 f.write('Another vault/Task List.base','views: [{type: kanban, name: Another vault}]');
 const content=`# Project\r\n\r\n\`\`\`base\r\n${definition.replaceAll('\n','\r\n')}\`\`\`\r\n\r\n![[Task List.base#Completed tasks]]\r\n\r\nExpected outputs\r\n`;
 f.write(note,content);
 const value=await f.preview(note),html=render(value.renderContent);
 assert.equal(value.content,content);
 assert.equal(fs.readFileSync(path.join(f.root,note),'utf8'),content);
 assert.equal((html.match(/<table>/g)||[]).length,3);
 assert.match(html,/data-link="\.\/Tasks\/Sub\/Second%20task\.md"/);
 assert.match(html,/Review \| &lt;script&gt; \[bad\]\(javascript:test\)/);
 assert.match(html,/<th>Next action<\/th>/);
 assert.ok(html.indexOf('Second task')<html.indexOf('First task'));
 assert.doesNotMatch(html,/Nonmatching|Private\.md|<script>|data-link="javascript/);
 assert.equal((html.match(/Old task/g)||[]).length,2);
 assert.match(html,/Expected outputs/);
 const standalone=await f.preview(file);
 assert.equal(standalone.content,definition);assert.equal(standalone.editable,false);
 assert.match(render(standalone.renderContent),/Base definition/);
 f.write(prefix+'Tasks/First task.md','---\ntags: [example-task, work/completed]\nstatus: Done\n---');
 const updated=render((await f.preview(note)).renderContent);
 assert.equal((updated.match(/First task/g)||[]).length,2,'refresh evaluates the current note properties');
});

test('unsupported and escaping Bases keep a safe explanation and source',async t=>{
 const f=fixture(t);
 f.write('outside-target.base',definition);
 f.write('notes/note.md','```base\nfilters: file.inFolder("../foreign")\nviews: [{type: table}]\n```\n\n![[../../outside-target.base]]\n\n```base\nviews: [{type: kanban, name: Board}]\n```');
 const result=await f.preview('notes/note.md');
 assert.match(result.renderContent,/Choose a vault-relative folder/);
 assert.match(result.renderContent,/embedded \.base file could not be opened/);
 assert.match(result.renderContent,/layout or summary/);
 assert.equal((render(result.renderContent).match(/<table>/g)||[]).length,0);
 f.write('plain.md','# Plain Markdown\n```js\n// ![[not an embed.base]]\n```');
 assert.equal((await f.preview('plain.md')).renderContent,undefined);
 const controller=new AbortController();controller.abort();
 await assert.rejects(f.preview('notes/note.md',{signal:controller.signal}),/abort/i);
 let checks=0;
 await assert.rejects(f.preview('outside-target.base',{authorize:()=>{if(++checks>1)throw Error('Grant revoked');}}),/Grant revoked/);
 await assert.rejects(f.explorer.documentPreview({workspaceId:'foreign',rootId:f.rootId,file:'outside-target.base'}),/root is unavailable/);
});

test('personnel-style contains filters work with Obsidian list and string values',()=>{
 const [view]=parseBase(`filters: companies.contains("Example")\nviews: [{type: table}]`);
 const stat={size:0,birthtime:new Date(0),mtime:new Date(0)};
 assert.equal(view.test(baseRow('---\ncompanies: [Other, Example]\n---\n','A.md',stat)),true);
 assert.equal(view.test(baseRow('---\ncompanies: Example\n---\n','B.md',stat)),true);
 assert.equal(view.test(baseRow('---\ncompanies: [Not Example]\n---\n','C.md',stat)),false);
});
