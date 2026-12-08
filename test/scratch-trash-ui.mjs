// Disposable desktop preview; no user Scratchpad or paired device is touched.
import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';

const fixture=await sidebarFixture();let app,page;const errors=[];
try{
 app=await electron.launch({args:['.'],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,CODEX_HOME:fixture.auth,PORT:'0'}});
 page=await app.firstWindow();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));
 await page.locator('[data-page=scratchpad]').click();await page.getByRole('textbox',{name:'Scratchpad storage folder'}).fill(fixture.studio.cwd);
 await page.getByRole('button',{name:'Use this folder'}).click();await page.getByRole('button',{name:'New scratch'}).click();
 await page.getByRole('textbox',{name:'Scratch title'}).fill('Trash exercise');await page.locator('.scratchpad-document>.note').filter({hasText:/^Saved$/}).waitFor();
 const owner=args=>app.evaluate(({app},args)=>process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService().scratchpad.handle(args),args);
 const original=(await owner({action:'list'})).items.find(item=>item.title==='Trash exercise');assert.ok(original);
 const row=page.locator('.scratchpad-tree [data-row]').filter({hasText:'Trash exercise'});await row.click({button:'right'});await page.getByRole('menuitem',{name:'Move to trash'}).waitFor();
 await page.keyboard.press('End');assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'Move to trash');await page.keyboard.press('Home');assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('.proteus-context-menu button:not(:disabled)')),true);await page.keyboard.press('Escape');assert.equal(await row.evaluate(el=>el===document.activeElement),true);await row.click({button:'right'});
 page.once('dialog',dialog=>dialog.dismiss());await page.getByRole('menuitem',{name:'Move to trash'}).click();assert.equal((await owner({action:'read',id:original.id})).id,original.id);
 await row.focus();await page.keyboard.press('Shift+F10');await page.getByRole('menuitem',{name:'Move to trash'}).waitFor();page.once('dialog',dialog=>dialog.accept());await page.getByRole('menuitem',{name:'Move to trash'}).click();
 await page.getByRole('button',{name:'Trash',exact:true}).click();await page.locator('.scratchpad-trash-row').filter({hasText:'Trash exercise'}).waitFor();
 const destination=path.join(fixture.studio.cwd,'Scratchpad',original.relative);fs.writeFileSync(destination,'Existing content');
 await page.getByRole('button',{name:'Restore',exact:true}).click();await page.getByRole('dialog').waitFor();await page.getByRole('textbox',{name:'Filename'}).fill('Restored elsewhere.md');await page.getByRole('dialog').getByRole('button',{name:'Restore',exact:true}).click();
 await page.getByText('Trash is empty.').waitFor();const restored=await owner({action:'read',id:original.id});assert.equal(restored.relative,'Restored elsewhere.md');assert.equal(fs.readFileSync(destination,'utf8'),'Existing content');
 await page.getByRole('button',{name:'Back to Scratchpad'}).click();const card=page.locator('.scratchpad-row').filter({hasText:'Trash exercise'});await card.focus();await page.keyboard.press('Shift+F10');await page.getByRole('menuitem',{name:'Move to trash'}).waitFor();await page.keyboard.press('Escape');assert.equal(await card.evaluate(el=>el===document.activeElement),true);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,synthetic:true,cancel:true,keyboard:true,collision:true,restore:true}));
}finally{await app?.close();await fixture.cleanup();}
