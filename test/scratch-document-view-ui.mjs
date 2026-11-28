import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';

const fixture=await sidebarFixture();
let app,page;
try{
 const executablePath=process.env.PROTEUS_TEST_EXECUTABLE;
 app=await electron.launch({executablePath,args:[...(executablePath?[]:['.']),'--use-mock-keychain'],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,CODEX_HOME:fixture.auth,PORT:'0'}});
 page=await app.firstWindow();page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const scratch=args=>app.evaluate(({app},args)=>process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService().scratchpad.handle(args),args);
 await page.locator('#topbar-home').waitFor();await page.locator('[data-page=scratchpad]').click();
 await page.getByRole('textbox',{name:'Scratchpad storage folder',exact:true}).fill(fixture.studio.cwd);
 await page.getByRole('button',{name:'Use this folder',exact:true}).click();await page.getByRole('button',{name:'New scratch',exact:true}).waitFor();
 const long=Array.from({length:110},(_,i)=>`## Section ${i}\n\n${'A long line for the scratch document zoom test. '.repeat(20)}\n\n`).join('');
 for(const title of ['Untitled 1','Untitled 2','Untitled 3'])await scratch({action:'create',projectId:fixture.project.id,title,body:long,format:'markdown',operationId:randomUUID()});
 const png=await app.evaluate(({nativeImage})=>Array.from(nativeImage.createFromBitmap(Buffer.alloc(1200*900*4,255),{width:1200,height:900}).toPNG()));
 fs.writeFileSync(path.join(fixture.studio.cwd,'Scratchpad','Fixture.png'),Buffer.from(png));
 await page.evaluate(async project=>{const {openPreviewProject}=await import('/shared/navigation/desktop-preview.js');openPreviewProject(project);},fixture.project);
 await page.locator('[data-preview-project-page=scratches]').click();await page.locator('.scratchpad-row').filter({hasText:'Untitled 3'}).click();
 const document=page.locator('.scratchpad-document'),title=document.getByRole('textbox',{name:'Scratch title'});
 const tree=page.locator('.scratchpad-tree');await tree.getByText('Untitled 1',{exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[aria-label="Scratch title"]')?.value==='Untitled 1');
 const viewKey=await page.locator('#main').getAttribute('data-view-key'),tabId=viewKey.slice(4);
 const goBack=async()=>{
  await page.locator('[data-page=home]').click();await page.locator('#home-screen').waitFor();
  let tab=page.locator(`[data-chat-subtab="${tabId}"],[data-tab="${tabId}"]`).first();
  if(!await tab.isVisible())await page.locator('[data-tab]').filter({hasText:fixture.studio.name}).first().click();
  await tab.click();
 };
 await document.getByRole('button',{name:'Preview',exact:true}).click();await document.locator(':scope > .rich-text h2').first().waitFor();
 const offset=await document.evaluate(el=>{el.scrollTop=775;return el.scrollTop;});assert.ok(offset>700);
 await goBack();await document.locator(':scope > .rich-text h2').first().waitFor();
 assert.equal(await title.inputValue(),'Untitled 1');
 await page.waitForFunction(offset=>Math.abs(document.querySelector('.scratchpad-document').scrollTop-offset)<10,offset);
 await tree.getByText('README.md',{exact:true}).click();
 await document.getByRole('heading',{name:'Proteus Scratchpad',exact:true}).waitFor();
 await goBack();await document.getByRole('heading',{name:'Proteus Scratchpad',exact:true}).waitFor();
 await document.getByRole('button',{name:'Back to scratch',exact:true}).click();assert.equal(await title.inputValue(),'Untitled 1');
 await document.getByRole('button',{name:'Edit',exact:true}).click();
 const wrap=document.getByRole('button',{name:'Wrap long lines'}),slider=document.getByRole('slider',{name:'Document size'}),editor=document.locator('.cm-content');
 await editor.waitFor();const measure=()=>editor.evaluate(el=>el.getBoundingClientRect().width);
 await document.getByRole('button',{name:'Source',exact:true}).click();
 await slider.fill('160');
 assert.equal(await document.locator('.scratch-code-editor').evaluate(el=>getComputedStyle(el).zoom),'1.6');
 assert.equal(await wrap.getAttribute('aria-pressed'),'true');const wrappedWidth=await measure();
 await wrap.click();assert.equal(await wrap.getAttribute('aria-pressed'),'false');assert.ok(await measure()>wrappedWidth);
 await editor.dispatchEvent('wheel',{ctrlKey:true,deltaY:60});assert.ok(Number(await slider.inputValue())<160);
 await document.getByRole('button',{name:'Reset document size to 100%'}).click();
 assert.equal(await slider.inputValue(),'100');
 assert.equal(await wrap.getAttribute('aria-pressed'),'false');
 await tree.getByText('Fixture.png',{exact:true}).click();
 const image=document.getByRole('region',{name:'Image preview'});
 await image.locator('img').waitFor();await page.waitForFunction(()=>document.querySelector('.image-zoom-viewport img')?.naturalWidth===1200);
 for(let i=0;i<3;i++)await image.locator('img').dispatchEvent('wheel',{ctrlKey:true,deltaY:-65,clientX:800,clientY:450});
 const dimensions=await image.evaluate(el=>({x:el.scrollWidth-el.clientWidth,y:el.scrollHeight-el.clientHeight}));assert.ok(dimensions.x>0&&dimensions.y>0);
 await image.evaluate(el=>el.scrollTo(0,0));await image.hover();await page.mouse.wheel(180,160);
 await page.waitForFunction(()=>{const image=document.querySelector('.image-zoom-viewport');return image?.scrollLeft>0&&image.scrollTop>0;});
 await page.evaluate(async bytes=>{const {openStoredAttachment}=await import('/features/chats/chat-attachments.js');await openStoredAttachment('Fixture.png',async()=>({name:'Fixture.png',mediaType:'image/png',bytes:Uint8Array.from(bytes)}));},png);
 const modal=page.locator('#attachment-image-preview').getByRole('region',{name:'Image preview'});
 await modal.locator('img').waitFor();await modal.focus();await page.keyboard.press('+');
 await modal.evaluate(el=>el.scrollTo(el.scrollWidth,el.scrollHeight));assert.ok(await modal.evaluate(el=>el.scrollTop>0));
 await page.getByRole('button',{name:'Reset image zoom to 100%'}).last().click();
 assert.equal(await modal.evaluate(el=>el.scrollTop),0);
 await page.getByRole('button',{name:'Close attachment',exact:true}).click();
 await page.setViewportSize({width:1400,height:920});
 const openPhoto=(width,height)=>page.evaluate(async({width,height})=>{
  const {openReferenceImage}=await import('/features/chats/chat-attachments.js');
  const canvas=window.document.createElement('canvas');canvas.width=width;canvas.height=height;
  openReferenceImage('Synthetic photo',canvas.toDataURL());
 },{width,height});
 const dialog=page.locator('#attachment-image-preview');
 const measurePhoto=async width=>{
  await page.waitForFunction(width=>window.document.querySelector('#attachment-image-preview img')?.naturalWidth===width,width);
  return dialog.evaluate(el=>{
   const {width,height}=el.getBoundingClientRect(),image=el.querySelector('img').getBoundingClientRect();
   return {width,height,imageWidth:image.width,imageHeight:image.height,maxWidth:innerWidth*.8,maxHeight:innerHeight*.8};
  });
 };
 for(const [width,height] of [[2200,1000],[1100,2200],[160,120]]){
  await openPhoto(width,height);
  const layout=await measurePhoto(width);
  assert.ok(layout.width<=layout.maxWidth+1&&layout.height<=layout.maxHeight+1,JSON.stringify(layout));
  assert.ok(Math.abs(layout.imageWidth/layout.imageHeight-width/height)<.02,JSON.stringify(layout));
  if(width===2200){assert.ok(layout.imageWidth>1000,JSON.stringify(layout));await page.setViewportSize({width:1000,height:670});const resized=await measurePhoto(width);assert.ok(resized.width<=resized.maxWidth+1&&resized.height<=resized.maxHeight+1&&resized.imageWidth<layout.imageWidth,JSON.stringify(resized));}
  if(height===2200)assert.ok(layout.height>=layout.maxHeight-1&&layout.imageHeight>layout.maxHeight*.7,JSON.stringify(layout));
  if(width===160)assert.equal(layout.imageWidth,160);
  await page.mouse.click(3,3);await dialog.waitFor({state:'detached'});
 }
 assert.deepEqual(errors,[]);
 console.log('PASS scratch selection and offset, README restore, document size and wrap, pinch zoom and image panning in a tab and dialog');
}catch(error){await page?.screenshot({path:process.cwd()+'/.runtime-tests/scratch-document-view-failure.png'}).catch(()=>{});throw error;}
finally{await app?.close();await fixture.cleanup();}
