'use strict';

// These trees exercise the same navigation as the owning features using fictional local files.
const folder=(name,...children)=>({name,children});
const scratch=(name,body)=>({name,open:()=>documentFile(name,body,'markdown','computer')});
const workspaceFile=(name,body,type)=>({name,open:()=>makeFile(new File([body],name,{type}))});
const libraries={
  scratchpad:folder('Scratchpad',
    folder('Sample Mac',
      scratch('Quick note','Remember the spare lights.'),
      folder('Outdoors',scratch('Packing checklist','# Packing checklist\n\n- Pump\n- Water bottle'),
        folder('Weekend project',scratch('Ride plan','## Saturday ride\n\nMeet at the **south entrance** at nine.'),
          folder('Routes',scratch('River loop','## River loop\n\n1. South entrance\n2. Riverside trail')))),
      folder('Studio',scratch('Meeting agenda','## Agenda\n\n- Review the drawings'))),
    folder('Field laptop',scratch('Field notes','Cloudy at the trailhead.'))),
  workspace:folder('Workspace Files',
    folder('Sample Mac',
      folder('Outdoors',folder('Ride files',
        folder('Routes',workspaceFile('Trail stops.csv','Stop,Distance (km)\nSouth entrance,0\nOverlook,8','text/csv')),
        workspaceFile('Meetup.md','## Meetup\n\nMeet at the **south entrance**.','text/markdown'),
        workspaceFile('Timetable.txt','09:00 South entrance\n09:30 Overlook','text/plain')),
        folder('Equipment',workspaceFile('Lights.csv','Item,Count\nHeadlight,3','text/csv'))),
      folder('Studio',folder('Studio files',workspaceFile('Palette.ase',new Uint8Array([65,83,69,70,0,1,0,0,0,0,0,0]),'application/octet-stream')))),
    folder('Field laptop',folder('Fieldwork',folder('Trip files',workspaceFile('Weather.txt','Light rain after midday.','text/plain')))))
};

function attachMenu(lane){
  show('attachments','Add to message','<div class="options">'+
    action('upload','Upload files or images')+action('create-scratch','Insert Scratch')+
    action('library','Attach from Scratchpad','scratchpad')+action('library','Attach from Workspace Files','workspace')+
    action('dismiss','Cancel')+'</div>',{lane});
}
function currentDir(state){return state.path.reduce((dir,index)=>dir.children[index],libraries[state.source])}
function pickerContent(state){
  let dir=libraries[state.source];const trail=[dir.name];
  for(const index of state.path){dir=dir.children[index];trail.push(dir.name)}
  const crumbs=trail.map((name,i)=>i===trail.length-1?'<strong aria-current="location">'+escape(name)+'</strong>':action('ancestor',escape(name),i)).join('<span aria-hidden="true">›</span>');
  const rows=dir.children.map((item,index)=>item.children
    ?action('folder','<span aria-hidden="true">▸</span> '+escape(item.name)+'<span class="folder-chevron" aria-hidden="true">›</span>',index,'folder-row bare')
    :'<label><input type="checkbox" data-pick="'+index+'"'+(state.selected.has(item)?' checked':'')+'>'+escape(item.name)+'</label>').join('');
  const count=state.selected.size;
  return '<nav class="crumbs" aria-label="Folder path">'+crumbs+'</nav><div class="picker-rows">'+rows+'</div>'+
    '<div class="actions"><button type="button" class="accent" data-act="attach-selected" '+(count?'':'disabled')+'>Attach'+(count?' ('+count+')':'')+'</button>'+
    action('dismiss','Cancel')+'</div>';
}
function openPicker(source,lane){
  // A project uses the primary working folder of its workspace. The breadcrumb still reaches the other allowed roots.
  const path=source==='workspace'&&space==='project'?[0,0,0]:source==='scratchpad'&&space==='project'?[0,1,1]:[0];
  const state={source,lane,path,selected:new Set()};
  show('picker',libraries[source].name,pickerContent(state),state);
}
function redrawPicker(){const body=$('dialog-body');body.innerHTML='<h2 id="dlg-title">'+libraries[choice.source].name+'</h2>'+pickerContent(choice);body.querySelector('.picker-rows button,.picker-rows input,.crumbs button')?.focus()}

function scratchDialog(lane,record=null){
  if(record&&!editableScratch(record))return;
  const text=record?'':draft(active(),lane).text,kind=record?.kind||'markdown';
  show('scratch',record?'Edit Scratch':'Insert Scratch','<form id="scratch-form">'+
    '<div class="scratch-heading"><label class="field">Title (optional)<input type="text" name="title" placeholder="Untitled Scratch"></label>'+
    '<label class="field">Type<select name="kind"><option value="markdown">Markdown</option><option value="rich">Rich text document</option></select></label></div>'+
    '<div data-edit-kind="markdown">'+formatBar('scratch-md')+'<label class="field">Content<textarea name="markdown" rows="6" placeholder="Write or paste Markdown"></textarea></label></div>'+
    '<div data-edit-kind="rich" hidden>'+formatBar('scratch-rich')+
      '<div data-rich-link hidden><label class="field">Link URL<input type="url" placeholder="https://"></label>'+action('rich-link','Apply link')+'</div>'+
      '<div class="scratch-editor rich-text" contenteditable="true" role="textbox" aria-label="Rich text content" aria-multiline="true"></div></div>'+
    '<details data-scratch-preview><summary>Preview</summary><div class="rich-text doc-body"></div></details>'+
    (record?'':'<label class="field">Message (optional)<textarea name="caption" rows="2">'+escape(text)+'</textarea></label>')+
    '<div class="actions"><button type="submit" class="accent" disabled>'+(record?'Save changes':'Insert Scratch')+'</button>'+action(record?'cancel-edit':'dismiss','Cancel')+'</div></form>',{lane,fileId:record?.id,revision:record?.revision,lastKind:kind});
  const form=dialog.querySelector('form');
  if(record){
    form.elements.title.value=record.name.replace(record.kind==='rich'?/\.html$/i:/\.md$/i,'');form.elements.kind.value=kind;
    if(kind==='rich')form.querySelector('[contenteditable]').innerHTML=cleanRichHTML(record.source);else form.elements.markdown.value=record.source;
  }
  syncScratch(form);(kind==='rich'?form.querySelector('[contenteditable]'):form.elements.markdown).focus();
}
function scratchBody(form){
  return form.elements.kind.value==='rich'?cleanRichHTML(form.querySelector('[contenteditable]').innerHTML):form.elements.markdown.value;
}
function syncScratch(form){
  const rich=form.elements.kind.value==='rich';
  for(const editor of form.querySelectorAll('[data-edit-kind]'))editor.hidden=editor.dataset.editKind!==form.elements.kind.value;
  const body=scratchBody(form);
  form.querySelector('[type=submit]').disabled=!(rich?form.querySelector('[contenteditable]').textContent:body).trim();
  if(form.querySelector('details').open)form.querySelector('.doc-body').innerHTML=rich?body:markdownHTML(body);
}
function stageScratch(form){
  const lane=choice.lane,kind=form.elements.kind.value,body=scratchBody(form);
  if(form.querySelector('[type=submit]').disabled)return;
  if(choice.fileId!==undefined){
    const record=fileRecords.get(choice.fileId);
    if(!editableScratch(record)||record.revision!==choice.revision){note('This Scratch changed. Reopen its preview to edit the latest version.');return}
    updateScratch(record,form.elements.title.value,body,kind);
    for(const el of root.querySelectorAll('[data-sent-file="'+record.id+'"]'))el.innerHTML=sentFile(record);
    if(lane)syncFiles(lane);
    showFilePreview(record,lane);return;
  }
  const record=documentFile(form.elements.title.value,body,kind),caption=form.elements.caption.value;
  done();const field=laneField(lane),current=messageEditors.get(field).value();
  if(caption!==current)replaceText(field,caption,0,current.length);
  addToDraft(lane,[record]);
}
function switchScratchType(form){
  const rich=form.querySelector('[contenteditable]'),md=form.elements.markdown,kind=form.elements.kind.value;
  if(kind!==choice.lastKind){
    if(kind==='rich'&&(choice.bodyDirty||!rich.textContent))rich.innerHTML=cleanRichHTML(markdownHTML(md.value));
    if(kind==='markdown'&&(choice.bodyDirty||!md.value))md.value=sharedChatTools?.htmlToMarkdown(cleanRichHTML(rich.innerHTML),rich.innerText)??rich.innerText;
    choice.lastKind=kind;choice.bodyDirty=false;choice.range=null;choice.linkRange=null;
    dialog.querySelector('[data-rich-link]').hidden=true;
  }
  syncScratch(form);(kind==='rich'?rich:md).focus();
}
function richCommand(id){
  const editor=dialog.querySelector('[contenteditable]'),selection=getSelection();
  editor.focus();
  if(choice.range&&editor.contains(choice.range.commonAncestorContainer)){selection.removeAllRanges();selection.addRange(choice.range)}
  if(id==='link'){
    if(selection.rangeCount)choice.linkRange=selection.getRangeAt(0).cloneRange();
    const box=dialog.querySelector('[data-rich-link]');box.hidden=false;box.querySelector('input').focus();return;
  }
  const commands={bold:'bold',italic:'italic',underline:'underline',strike:'strikeThrough',ordered:'insertOrderedList',bullet:'insertUnorderedList'};
  const blocks={heading:'h2',quote:'blockquote',block:'pre'};
  if(commands[id])document.execCommand(commands[id]);
  else if(blocks[id])document.execCommand('formatBlock',false,blocks[id]);
  else if(id==='inline')document.execCommand('insertHTML',false,'<code>'+escape(selection.toString()||'code')+'</code>');
  syncScratch(editor.closest('form'));
}
function applyRichLink(){
  const box=dialog.querySelector('[data-rich-link]'),input=box.querySelector('input'),url=safeLink(input.value);
  if(!url){input.setCustomValidity('Enter an http, https or mailto address.');input.reportValidity();return}
  const editor=dialog.querySelector('[contenteditable]'),selection=getSelection();editor.focus();
  if(choice.linkRange&&editor.contains(choice.linkRange.commonAncestorContainer)){selection.removeAllRanges();selection.addRange(choice.linkRange)}
  document.execCommand('insertHTML',false,'<a href="'+escape(url)+'">'+escape(selection.toString()||url)+'</a>');
  choice.linkRange=null;box.hidden=true;input.value='';syncScratch(editor.closest('form'));
}

const availabilityChoices=['Automatic','Available','Away','Appear offline'];
function availabilityText(value){return value==='Automatic'?'Automatic (Available)':value}
function availabilityTrigger(){
  const status=availability==='Automatic'?'Available':availability==='Appear offline'?'Offline':availability;
  return '<button class="popup-trigger" type="button" data-act="presence" aria-haspopup="menu" aria-expanded="false" aria-label="Your availability: '+availabilityText(availability)+'"><span class="dot '+status+'" aria-hidden="true"></span>'+availabilityText(availability)+' ▾</button>';
}
function showPresence(button){
  const menu=$('availability-menu');
  if(menu.matches(':popover-open')){menu.hidePopover();return}
  menu.innerHTML=availabilityChoices.map(value=>'<button type="button" class="bare" role="menuitemradio" aria-checked="'+(availability===value)+'" data-act="set-presence" data-value="'+value+'">'+value+'</button>').join('');
  const anchor=button.getBoundingClientRect();menu.showPopover();
  menu.style.left=Math.max(8,Math.min(anchor.left,innerWidth-menu.offsetWidth-8))+'px';
  menu.style.top=(anchor.bottom+menu.offsetHeight+8<=innerHeight?anchor.bottom+3:Math.max(8,anchor.top-menu.offsetHeight-3))+'px';
  button.setAttribute('aria-expanded','true');menu.querySelector('[aria-checked="true"]').focus();
}
function editorAction(button){
  const act=button.dataset.act,value=button.dataset.value;
  switch(act){
    case 'preview-screenshots':void screenshotTray.open();break;
    case 'presence':showPresence(button);break;
    case 'set-presence':
      availability=value;$('availability-menu').hidePopover();
      root.querySelector('[data-act=presence]').outerHTML=availabilityTrigger();root.querySelector('[data-act=presence]').focus();break;
    case 'add-menu':attachMenu(value);break;
    case 'upload':{const lane=choice.lane;done();laneField(lane).closest('form').querySelector('[data-upload]').click();break}
    case 'create-scratch':scratchDialog(choice.lane);break;
    case 'edit-scratch':{const record=fileRecords.get(choice.fileId);if(editableScratch(record))scratchDialog(choice.lane,record);break}
    case 'cancel-edit':{const record=fileRecords.get(choice.fileId);if(editableScratch(record))showFilePreview(record,choice.lane);break}
    case 'library':openPicker(value,choice.lane);break;
    case 'folder':choice.path.push(Number(value));redrawPicker();break;
    case 'ancestor':choice.path.length=Number(value);redrawPicker();break;
    case 'attach-selected':{const {lane,selected}=choice;if(selected.size){const files=[...selected].map(item=>item.open());done();addToDraft(lane,files)}break}
    case 'mark':{
      const target=button.closest('[data-format-target]').dataset.formatTarget;
      if(target==='scratch-rich')richCommand(value);else formatMarkdown(target==='scratch-md'?dialog.querySelector('[name=markdown]'):laneField(target),value);
      break;
    }
    case 'rich-link':applyRichLink();break;
    case 'composer-mode':{
      const form=button.closest('[data-compose]');
      setComposerSource(form,form.dataset.mode!=='source');break;
    }
    case 'format-toggle':{const d=draft(active(),value);d.hideFormat=!d.hideFormat;button.closest('form').querySelector('.format-tools').hidden=d.hideFormat;button.setAttribute('aria-pressed',String(!d.hideFormat));laneField(value).focus();break}
    case 'preview-file':void previewFile(button).catch(()=>note('Could not open the attachment.'));break;
    case 'remove-file':{
      const lane=button.closest('form').dataset.compose,d=draft(active(),lane),index=d.files.findIndex(r=>r.id===Number(value));
      if(index>=0)releaseFile(d.files.splice(index,1)[0]);syncFiles(lane);laneField(lane).focus();break;
    }
    case 'emoji':case 'gif':{
      const list=act==='emoji'?['👍','🚲','🎉','❤️']:['Celebration'];
      show(act,act==='emoji'?'Emoji':'GIPHY · sample selection','<div class="options">'+list.map(item=>action('insert-choice',item,item)).join('')+action('dismiss','Cancel')+'</div>',{lane:value});break;
    }
    case 'insert-choice':{
      const {lane,kind}=choice;done();
      if(kind==='emoji')replaceText(laneField(lane),value);
      else{const sample=makeFile(new File(['Sample GIF: '+value],value,{type:'text/plain'}),'gif');sample.origin='giphy';addToDraft(lane,[sample])}
      break;
    }
    default:return false;
  }
  return true;
}

function pasteToEditor(event){
  const clipboard=event.clipboardData;if(!clipboard)return;
  const rich=event.target.closest('#scratch-form [contenteditable=true]');
  if(rich){
    event.preventDefault();
    const html=clipboard.getData('text/html'),text=clipboard.getData('text/plain');
    document.execCommand('insertHTML',false,html?cleanRichHTML(html):escape(text).replace(/\r?\n/g,'<br>'));
    syncScratch(rich.closest('form'));return;
  }
  const field=event.target.closest('[data-message-field],#scratch-form [name=markdown]');
  if(!field)return;
  const form=field.closest('[data-compose]');
  let files=Array.from(clipboard.files||[]);
  if(!files.length)files=Array.from(clipboard.items||[]).filter(item=>item.kind==='file').map(item=>item.getAsFile()).filter(Boolean);
  if(form&&files.length){
    event.preventDefault();event.stopPropagation();addToDraft(form.dataset.compose,files.map(file=>makeFile(file)));return;
  }
  const html=clipboard.getData('text/html');
  if(html&&sharedChatTools){
    event.preventDefault();event.stopPropagation();replaceText(field,sharedChatTools.htmlToMarkdown(cleanRichHTML(html),clipboard.getData('text/plain')));
  }
}
function bindEditors(){
  let newlineField=null;
  root.addEventListener('paste',pasteToEditor,true);
  root.addEventListener('focusin',event=>{
    const form=event.target.closest('[data-compose]');
    if(form)active().screenshotLane=form.dataset.compose;
  });
  root.addEventListener('change',event=>{
    const el=event.target;
    if(el.matches('[data-upload]')){
      const files=[...el.files].map(file=>makeFile(file));el.value='';
      if(files.length)addToDraft(el.form.dataset.compose,files);
    }else if(el.matches('#scratch-form [name=kind]')){
      switchScratchType(el.form);
    }else if(el.matches('[data-pick]')){
      const file=currentDir(choice).children[Number(el.dataset.pick)];
      if(el.checked)choice.selected.add(file);else choice.selected.delete(file);
      const attach=dialog.querySelector('[data-act=attach-selected]'),count=choice.selected.size;
      attach.disabled=!count;attach.textContent=count?'Attach ('+count+')':'Attach';
    }
  });
  root.addEventListener('input',event=>{
    if(event.target.matches('#message-link-form [name=href]'))event.target.setCustomValidity('');
    const form=event.target.closest('#scratch-form');
    if(form){if(event.target.type==='url')event.target.setCustomValidity('');if(event.target.matches('[contenteditable],[name=markdown]'))choice.bodyDirty=true;syncScratch(form)}
  });
  root.addEventListener('toggle',event=>{
    if(event.target.matches('[data-scratch-preview]')&&event.target.open)syncScratch(event.target.closest('form'));
    if(event.target.id==='availability-menu'&&event.newState==='closed')root.querySelector('[data-act=presence]')?.setAttribute('aria-expanded','false');
  },true);
  root.addEventListener('pointerdown',event=>{if(event.target.closest('[data-act=mark],[data-act=composer-mode]'))event.preventDefault()});
  document.addEventListener('selectionchange',()=>{
    if(choice?.kind!=='scratch')return;
    const selection=getSelection(),editor=dialog.querySelector('[contenteditable]');
    if(selection.rangeCount&&editor.contains(selection.getRangeAt(0).commonAncestorContainer))choice.range=selection.getRangeAt(0).cloneRange();
  });
  root.addEventListener('drop',event=>{
    const form=event.target.closest('[data-compose]');
    const screenshot=event.dataTransfer?.getData('application/x-proteus-screenshot');
    if(form&&screenshotTray.owns(screenshot)){
      event.preventDefault();event.stopPropagation();void screenshotTray.drop(screenshot,form.dataset.compose);return;
    }
    if(form&&event.dataTransfer?.files?.length){
      event.preventDefault();event.stopPropagation();addToDraft(form.dataset.compose,[...event.dataTransfer.files].map(f=>makeFile(f)));
    }else if(event.target.closest('#scratch-form [contenteditable=true]'))event.preventDefault();
  },true);
  root.addEventListener('dragover',event=>{if(event.target.closest('[data-compose]')&&event.dataTransfer?.types.some(type=>['Files','application/x-proteus-screenshot'].includes(type)))event.preventDefault()});
  root.addEventListener('click',event=>{
    const copy=event.target.closest('button.md-copy');
    if(copy){
      const code=copy.closest('.md-code')?.querySelector('pre code');
      if(code&&navigator.clipboard)navigator.clipboard.writeText(code.textContent).then(()=>note('Code copied.')).catch(()=>note('Clipboard unavailable.'));
    }
    const download=event.target.closest('a.download');
    if(download&&choice?.fileId){const record=fileRecords.get(choice.fileId);if(!record||record.expiresAt<=Date.now()){event.preventDefault();refreshExpiry()}}
    const card=event.target.closest('.doc-card');
    if(card&&!event.target.closest('a,button')&&!getSelection()?.toString())card.querySelector('.doc-title').click();
  });
  root.addEventListener('keydown',event=>{
    const field=event.target,menu=$('availability-menu');
    if(field.closest('#availability-menu')){
      const items=[...menu.querySelectorAll('button')],index=items.indexOf(field);
      if(event.key==='Escape'){event.preventDefault();menu.hidePopover();root.querySelector('[data-act=presence]')?.focus();return}
      const next={ArrowDown:(index+1)%items.length,ArrowUp:(index+items.length-1)%items.length,Home:0,End:items.length-1}[event.key];
      if(next!==undefined){event.preventDefault();items[next].focus()}return;
    }
    if(field.matches('[data-message-field]')&&event.key==='Enter'){
      if(event.isComposing||event.keyCode===229||messageEditors.get(field).composing()){
        newlineField=field;event.stopPropagation();return;
      }
      event.preventDefault();event.stopPropagation();
      if(event.shiftKey||event.altKey){newlineField=field;messageEditors.get(field).newline()}
      else{newlineField=null;if(!event.repeat)field.closest('form').requestSubmit()}
      return;
    }
    if(event.key==='Escape'&&!dialog.open&&!menu.matches(':popover-open')&&screen==='views'&&active()?.thread){active().thread=null;active().step='chat';render()}
  },true);
  root.addEventListener('beforeinput',event=>{
    const field=event.target;
    if(field.matches('[data-message-field]')&&['insertParagraph','insertLineBreak'].includes(event.inputType)){
      event.stopPropagation();
      if(field===newlineField||event.isComposing||messageEditors.get(field).composing()||!event.cancelable)return;
      event.preventDefault();field.closest('form').requestSubmit();
    }
  },true);
  root.addEventListener('keyup',()=>{newlineField=null});
  root.addEventListener('focusout',()=>{newlineField=null});
  dialog.addEventListener('cancel',event=>{
    if(choice?.kind==='scratch'&&choice.fileId!==undefined){
      const record=fileRecords.get(choice.fileId);
      if(editableScratch(record)){event.preventDefault();showFilePreview(record,choice.lane);return}
    }
    choice=null;
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshExpiry()});
  window.addEventListener('pageshow',refreshExpiry);
}
