// Cold Electron restart with the window and tab counts from the Mac recovery.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {_electron} from 'playwright';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
import {navigationComparison} from '../src/services/updates/navigation-preservation.js';

const {WorkspaceSession}=createRequire(import.meta.url)('../desktop/windows/workspace-session.cjs');
const fixture=await sidebarFixture();
const windowIds=['main',...Array.from({length:5},()=>randomUUID())];
const home=fixture.locations.home;
let app;

function seedWindows(){
 fs.writeFileSync(path.join(home,'desktop-windows.json'),JSON.stringify({schemaVersion:1,windows:windowIds.map(id=>({id}))}));
 for(const [index,windowId] of windowIds.entries()){
  const project=fixture.projects[index+1],parentId='project:local:'+project.id;
  const browserTabs=Array.from({length:84},(_,number)=>{
   const id=`cold-${index}-${number}`;
   return {id,contentTabId:id,type:'browser',label:`Fixture ${number}`,url:`${fixture.origin}/${index}/${number}`,parentId,unloaded:true,hidden:number%11===0};
  });
  new WorkspaceSession(home,{windowId,projects:true,sharedTeam:true}).save({
   windowId,page:'context',active:parentId,chatDrafts:{[fixture.user[index].id]:`Draft for window ${index}`},selectedChildren:{[parentId]:browserTabs[1].id},
   tabs:[{id:'overview',type:'overview',label:'Home'},{id:parentId,type:'workspace',workspaceId:project.workspaceId,projectId:project.id,label:project.name},...browserTabs]
  });
 }
}

async function startAndCheckpoint(){
 app=await _electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+fixture.locations.userData],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,PROTEUS_HOME:home,CODEX_HOME:fixture.auth,PORT:'0'}});
 const deadline=Date.now()+60000;
 while(Date.now()<deadline){
  const ready=await app.evaluate(({app},count)=>{
   const main=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs');
   return main.getWindows()?.contexts.size===count&&main.getService().updateUIHealth({requireSavedWindows:true});
  },windowIds.length);
  if(ready){
   return app.evaluate(async({app})=>{
    const main=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs');
    const {captureNavigation}=process.mainModule.require(app.getAppPath()+'/src/services/updates/navigation-preservation.js');
    await main.getWindows().checkpointForQuit();
    return captureNavigation(main.getService());
   });
  }
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 throw Error('The six restored windows did not finish startup');
}

try{
 seedWindows();
 const before=await startAndCheckpoint();
 assert.equal(before.windows.length,6);
 assert.equal(before.scopes.reduce((total,scope)=>total+scope.tabs.length,0),504);
 await app.close();
 app=null;
 const after=await startAndCheckpoint();
 const comparison=navigationComparison(before,after);
 assert.equal(comparison.verified,true,JSON.stringify(comparison));
 console.log('PASS cold restart preserved 504 canonical tabs and six window checkpoints');
}finally{if(app)await app.close();await fixture.cleanup();}
