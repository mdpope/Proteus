import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-bases-ui-')));
const vault=path.join(home,'Vault');
fs.mkdirSync(path.join(vault,'Tasks'),{recursive:true});
fs.writeFileSync(path.join(home,'settings.json'),JSON.stringify({schemaVersion:1,provider:'rehearsal',timezone:'UTC',workspace:{cwd:vault,additionalDirectories:[]},skillDirectories:[],mcpServers:{}}));
const definition='filters:\n  and:\n    - file.inFolder("Tasks")\n    - file.hasTag("work/active")\nproperties:\n  status:\n    displayName: Status\nviews:\n  - type: table\n    name: Active tasks\n    order: [file.name, status]\n';
const original='# Example project\n\n```base\n'+definition+'```\n\n![[Tasks.base#Active tasks]]\n';
fs.writeFileSync(path.join(vault,'Project.md'),original);
fs.writeFileSync(path.join(vault,'Tasks.base'),definition);
const writeTask=(label,status)=>fs.writeFileSync(path.join(vault,'Tasks',label+'.md'),`---\ntags: [work/active]\nstatus: ${status}\n---\n# ${label}\n`);
writeTask('Collect documents','Ready');
let app;
try{
 app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+path.join(home,'electron')],env:{...process.env,PROTEUS_HOME:home,PORT:'0'}});
 const page=await app.firstWindow();page.setDefaultTimeout(15000);
 await page.locator('#topbar-home').waitFor();
 await page.evaluate(async()=>{
  const {mountFileDocument}=await import('/features/workspaces/file-browser.js');
  const state=await fetch('/api/state').then(response=>response.json());
  const workspaceId=state.context.defaultWorkspaceId;
  const send=async(action,args)=>{
   const response=await fetch('/api/workspace-explorer/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({workspaceId,...args})});
   const value=await response.json();if(!response.ok)throw Error(value.error);return value;
  };
  const {roots}=await send('roots',{}),rootId=roots.find(root=>root.name==='Vault').id;
  const host=document.querySelector('#main');
  const request=(action,args)=>send(action,{rootId,...args});
  let view;
  window.openFixtureFile=async file=>{
   const value=await request('preview',{file});
   view?.dispose();
   view=mountFileDocument(host,{value,request,canWrite:true,open:entry=>window.openFixtureFile(entry.path),onError:error=>{throw error;}});
   await view.ready;
  };
  await window.openFixtureFile('Project.md');
 });
 await page.getByRole('link',{name:'Collect documents',exact:true}).first().waitFor();
 assert.equal(await page.locator('#main .md-table').count(),2);
 writeTask('Publish records','Next');
 await page.getByRole('button',{name:'Refresh Base results from this workspace'}).click();
 await page.getByRole('link',{name:'Publish records',exact:true}).first().waitFor();
 await page.getByRole('link',{name:'Collect documents',exact:true}).first().click();
 await page.getByRole('heading',{name:'Collect documents',exact:true}).first().waitFor();
 await page.evaluate(()=>window.openFixtureFile('Tasks.base'));
 await page.getByRole('heading',{name:'Base definition',exact:true}).waitFor();
 assert.equal(await page.locator('#main .md-table').count(),1);
 assert.equal(await page.getByRole('button',{name:'Edit this file'}).isVisible(),false);
 assert.equal(fs.readFileSync(path.join(vault,'Project.md'),'utf8'),original);
 assert.equal(fs.readFileSync(path.join(vault,'Tasks.base'),'utf8'),definition);
 console.log('PASS: real owner and shared desktop viewer render inline, named embed and standalone Bases, refresh rows and open the source note.');
}finally{
 if(app){const timer=setTimeout(()=>app.process().kill('SIGKILL'),8000);try{await app.close();}finally{clearTimeout(timer);}}
 fs.rmSync(home,{recursive:true,force:true});
}
