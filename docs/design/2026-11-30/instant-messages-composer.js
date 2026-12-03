'use strict';

// The running preview uses the same offline Markdown, clipboard and photo viewers as Chats.
// Files and source-picker fixtures belong only to this page.
let sharedChatTools;
const chatTools = Promise.all([
  import('../../../public/features/chats/chat-attachments.js'),
  import('../../../public/features/chats/clipboard-input.js')
]).then(([files,clipboard])=>(sharedChatTools={...files,...clipboard})).catch(()=>null);
const fileRecords = new Map();
const tick = String.fromCharCode(96);
let nextFile = 1;
const day=24*60*60*1000;
let expiryTimer;

function safeLink(value) {
  try {
    const url=new URL(value);
    if(['https:','http:','mailto:'].includes(url.protocol)&&!url.username&&!url.password)return url.href;
  } catch {}
  return '';
}

function markdownHTML(source, message=false) {
  if(!window.ProteusMarkdown)return '<pre>'+escape(source)+'</pre>';
  const template=document.createElement('template');
  template.innerHTML=ProteusMarkdown.render(source);
  for(const a of template.content.querySelectorAll('a[data-link]')){
    const href=safeLink(a.dataset.link);
    if(href){a.href=href;a.target='_blank';a.rel='noopener noreferrer'}
    else a.replaceWith(document.createTextNode(a.textContent));
  }
  for(const el of template.content.querySelectorAll('[data-image],[data-pdf]')){
    el.replaceWith(document.createTextNode(el.querySelector('.md-image-label,a')?.textContent||'Attachment'));
  }
  // Underline is an IM toolbar extension. Keep code and ordinary Markdown documents literal.
  if(message){
    const walker=document.createTreeWalker(template.content,NodeFilter.SHOW_TEXT),nodes=[];
    while(walker.nextNode())nodes.push(walker.currentNode);
    for(const node of nodes){
      if(!node.data.includes('++')||node.parentElement?.closest('pre,code,button'))continue;
      const parts=node.data.split(/\+\+([^\n]+?)\+\+/);
      if(parts.length>1)node.replaceWith(...parts.map((part,i)=>{
        if(i%2===0)return document.createTextNode(part);
        const u=document.createElement('u');u.textContent=part;return u;
      }));
    }
  }
  return template.innerHTML;
}

function cleanRichHTML(html) {
  const input=document.createElement('template'),output=document.createElement('template');
  input.innerHTML=html;
  const allowed=new Set('p div br h1 h2 h3 h4 h5 h6 b strong i em u s del strike code pre blockquote ol ul li a span table thead tbody tr th td sub sup mark hr'.split(' '));
  const blocked=new Set('script style link meta base template svg math iframe object embed img video audio form input button'.split(' '));
  function copy(node,parent){
    if(node.nodeType===Node.TEXT_NODE){parent.append(node.textContent);return}
    if(node.nodeType!==Node.ELEMENT_NODE)return;
    const tag=node.localName,style=node.style;
    if(blocked.has(tag)||node.hidden||node.getAttribute('aria-hidden')==='true'||style?.display==='none'||style?.visibility==='hidden')return;
    const out=allowed.has(tag)?document.createElement(tag):document.createElement('span');
    if(tag==='a'){
      const href=safeLink(node.getAttribute('href'));
      if(href){out.href=href;out.target='_blank';out.rel='noopener noreferrer'}
    }
    if(tag==='ol'&&/^\d{1,6}$/.test(node.getAttribute('start')||''))out.start=Number(node.getAttribute('start'));
    if(style){
      for(const property of ['color','backgroundColor']){
        const color=style[property];
        if(color&&/^(#|rgb|hsl|[a-z]+$)/i.test(color)&&CSS.supports('color',color))out.style[property]=color;
      }
      if(['left','right','center','justify'].includes(style.textAlign))out.style.textAlign=style.textAlign;
      if(style.fontWeight==='bold'||Number(style.fontWeight)>=600)out.style.fontWeight='bold';
      if(style.fontStyle==='italic')out.style.fontStyle='italic';
      const lines=['underline','line-through'].filter(line=>style.textDecorationLine.includes(line));
      if(lines.length)out.style.textDecorationLine=lines.join(' ');
    }
    parent.append(out);
    for(const child of node.childNodes)copy(child,out);
  }
  for(const child of input.content.childNodes)copy(child,output.content);
  return output.innerHTML;
}

function byteSize(size){
  if(size<1024)return size+' B';
  if(size<1024*1024)return Math.ceil(size/1024)+' KB';
  return (size/1024/1024).toFixed(1)+' MB';
}
function makeFile(file,kind,source) {
  const name=file.name||'Attachment';
  if(!kind){
    if(/\.(md|markdown|mdown)$/i.test(name)||/^text\/(x-)?markdown/i.test(file.type))kind='markdown';
    else if(/^image\/(png|jpeg|gif|webp)$/i.test(file.type)||!file.type&&/\.(png|jpe?g|gif|webp)$/i.test(name))kind='image';
    else if(file.type==='application/pdf'||/\.pdf$/i.test(name))kind='pdf';
    else if(file.type.startsWith('text/')||/\.(txt|csv|json|log|ya?ml|js|py|xml)$/i.test(name))kind='text';
    else kind='file';
  }
  const record={id:nextFile++,file,name,kind,source,origin:'computer',bytes:byteSize(file.size)};
  if(kind==='image')record.url=URL.createObjectURL(file);
  fileRecords.set(record.id,record);
  if(kind==='markdown'&&source===undefined){
    // Keep the original file even when its initial inline preview is bounded.
    const previewLimit=2*1024*1024;
    record.truncated=file.size>previewLimit;
    file.slice(0,previewLimit).text().then(value=>{
      if(record.file){record.source=value;refreshDocument(record)}
    },()=>{record.error='The document preview is unavailable.';refreshDocument(record)});
  }
  return record;
}
function scratchFile(title,source,kind){
  const extension=kind==='rich'?'.html':'.md',mime=kind==='rich'?'text/html':'text/markdown';
  let name=title.trim()||'Untitled Scratch';
  if(!name.toLowerCase().endsWith(extension))name+=extension;
  return new File([source],name,{type:mime});
}
function documentFile(title,source,kind='markdown',origin='message'){
  const record=makeFile(scratchFile(title,source,kind),kind,source);record.origin=origin;
  if(origin==='message'){record.author='self';record.revision=1}
  return record;
}
function editableScratch(record){
  return record?.origin==='message'&&record.author==='self'&&['rich','markdown'].includes(record.kind);
}
function updateScratch(record,title,body,kind){
  const file=scratchFile(title,body,kind);
  if(file.name===record.name&&record.source===body&&record.kind===kind)return;
  if(record.downloadURL)URL.revokeObjectURL(record.downloadURL);
  delete record.downloadURL;
  Object.assign(record,{file,name:file.name,source:body,kind,bytes:byteSize(file.size),revision:record.revision+1});
  if(record.sentAt!==undefined)record.editedAt=Date.now();
}
function releaseFile(record){
  if(record.url)URL.revokeObjectURL(record.url);
  if(record.downloadURL)URL.revokeObjectURL(record.downloadURL);
  fileRecords.delete(record.id);
  record.file=null;delete record.url;delete record.downloadURL;delete record.source;
}
function markSent(record,sentAt){
  record.sentAt??=sentAt;
  if(record.origin==='computer'&&record.expiresAt===undefined)record.expiresAt=record.sentAt+30*day;
  if(record.expiresAt<=Date.now())releaseFile(record);
  return record;
}
function daysLeft(record,now=Date.now()){return Math.max(0,Math.ceil((record.expiresAt-now)/day))}
function retention(record,now=Date.now()){
  if(record.expiresAt===undefined)return '';
  const days=daysLeft(record,now),date=new Date(record.expiresAt);
  const deadline=escape((days?'Expires ':'Expired ')+date.toLocaleString());
  return '<time class="retention" datetime="'+date.toISOString()+'" data-remaining="'+record.id+'" aria-description="'+deadline+'" title="'+deadline+'">'+(days?days+(days===1?' day':' days')+' remaining':'Attachment expired')+'</time>';
}
function refreshExpiry(){
  clearTimeout(expiryTimer);
  const now=Date.now();let delay=Infinity;
  for(const record of fileRecords.values()){
    if(record.expiresAt===undefined)continue;
    if(record.expiresAt<=now){
      releaseFile(record);
      for(const el of document.querySelectorAll('[data-sent-file="'+record.id+'"]'))el.innerHTML=sentFile(record);
      if(choice?.kind==='file'&&choice.fileId===record.id)done();
      const gallery=document.getElementById('attachment-image-preview');
      if(gallery?.dataset.imFiles?.split(',').includes(String(record.id)))gallery.close();
    }else{
      for(const el of document.querySelectorAll('[data-remaining="'+record.id+'"]')){
        const days=daysLeft(record,now);el.textContent=days+(days===1?' day':' days')+' remaining';
      }
      delay=Math.min(delay,(record.expiresAt-now-1)%day+1);
    }
  }
  if(Number.isFinite(delay))expiryTimer=setTimeout(refreshExpiry,delay);
}
function documentBody(record){
  if(record.error)return escape(record.error);
  if(record.source===undefined)return 'Reading document…';
  const body=record.kind==='rich'?record.source:markdownHTML(record.source);
  return body+(record.truncated?'<p class="small">Showing the first 2 MB. Download to read the full document.</p>':'');
}
function refreshDocument(record){
  for(const node of document.querySelectorAll('[data-document-body="'+record.id+'"]'))node.innerHTML=documentBody(record);
}
function fileMark(record){
  if(record.kind==='image')return '<img src="'+escape(record.url)+'" alt="">';
  const label={markdown:'MD',rich:'RT',pdf:'PDF',text:'TXT',gif:'GIF'}[record.kind]||'FILE';
  return '<span class="file-mark" aria-hidden="true">'+label+'</span>';
}
function chip(record){
  return '<div class="attachment-chip"><button type="button" data-act="preview-file" data-value="'+record.id+'" aria-label="Preview '+escape(record.name)+'">'+fileMark(record)+'<span>'+escape(record.name)+'<small>'+record.bytes+(record.origin==='computer'?' · Available for 30 days after sending':'')+'</small></span></button><button type="button" data-act="remove-file" data-value="'+record.id+'" aria-label="Remove '+escape(record.name)+'">×</button></div>';
}
function sentFile(record){
  if(record.expiresAt!==undefined&&!daysLeft(record))return '<div class="expired-file">'+escape(record.name)+retention(record)+'</div>';
  if(record.kind==='markdown'||record.kind==='rich'){
    const edited=record.editedAt!==undefined?' <small>Edited</small>':'';
    return '<article class="doc-card"><button class="doc-title bare" type="button" data-act="preview-file" data-value="'+record.id+'" aria-label="Preview '+escape(record.name)+'"><span>'+escape(record.name)+edited+retention(record)+'</span><span aria-hidden="true">›</span></button><div class="rich-text doc-body" data-document-body="'+record.id+'">'+documentBody(record)+'</div></article>';
  }
  return '<button type="button" class="file-card" data-act="preview-file" data-value="'+record.id+'">'+fileMark(record)+'<span>'+escape(record.name)+'<small>'+record.bytes+'</small>'+retention(record)+'</span></button>';
}
function syncSend(form,d){
  form.querySelector('.send-action').disabled=!d.text.trim()&&!d.files.length;
}
function syncFiles(lane){
  const form=root.querySelector('[data-compose="'+lane+'"]'),d=draft(active(),lane);
  form.querySelector('[data-files]').innerHTML=d.files.map(chip).join('');syncSend(form,d);
}
function addToDraft(lane,records){
  draft(active(),lane).files.push(...records);syncFiles(lane);laneField(lane).focus();
}
async function previewFile(button){
  refreshExpiry();
  const record=fileRecords.get(Number(button.dataset.value));
  if(!record)return;
  if(record.kind==='image'){
    const tools=await chatTools;
    if(!record.file||!button.isConnected)return;
    if(tools){
      const strip=button.closest('[data-files],.sent-files');
      const photos=[...strip.querySelectorAll('[data-act="preview-file"]')].map(el=>fileRecords.get(Number(el.dataset.value))).filter(f=>f?.kind==='image');
      const open=tools.openStoredAttachments(photos,photos.indexOf(record),async r=>{
        if(!r.file||r.expiresAt<=Date.now())throw new Error('Attachment expired.');
        return {name:r.name,size:r.file.size,mediaType:r.file.type||(/\.jpe?g$/i.test(r.name)?'image/jpeg':'image/'+r.name.split('.').pop().toLowerCase()),bytes:new Uint8Array(await r.file.arrayBuffer())};
      });
      const gallery=document.getElementById('attachment-image-preview');
      if(gallery)gallery.dataset.imFiles=photos.map(r=>r.id).join(',');
      await open;
      return;
    }
  }
  showFilePreview(record,button.closest('[data-compose]')?.dataset.compose);
}
function showFilePreview(record,lane){
  record.downloadURL??=URL.createObjectURL(new Blob([record.file],{type:'application/octet-stream'}));
  let contents='';
  if(record.kind==='image')contents='<img class="preview-image" alt="'+escape(record.name)+'" src="'+escape(record.url)+'">';
  else if(record.kind==='markdown'||record.kind==='rich')contents='<div class="rich-text doc-body" data-document-body="'+record.id+'">'+documentBody(record)+'</div>';
  else if(record.kind==='text')contents='<pre class="file-text" data-text-preview>Reading file…</pre>';
  else if(record.kind==='pdf')contents='<p>PDF preview is planned for the app.</p>';
  else if(record.kind==='gif')contents='<p>Sample GIF selection.</p>';
  const download='<a class="download" download="'+escape(record.name)+'" href="'+escape(record.downloadURL)+'">Download file</a>';
  const edit=editableScratch(record)?action('edit-scratch','Edit','','accent'):'';
  show('file',record.name,'<p class="small">'+escape(record.file.type||'File')+' · '+record.bytes+'</p>'+retention(record)+contents+'<div class="actions">'+edit+download+action('dismiss','Close')+'</div>',{fileId:record.id,lane});
  if(record.kind==='text'){
    const node=dialog.querySelector('[data-text-preview]');
    record.file.slice(0,2*1024*1024).text().then(text=>{node.textContent=text},()=>{node.textContent='Text preview unavailable.'});
  }
}

const formats=[
  [['bold','Bold','<b>B</b>'],['italic','Italic','<i>I</i>'],['underline','Underline','<u>U</u>'],['strike','Strikethrough','<s>S</s>']],
  [['heading','Heading','H₂'],['link','Insert link','↗']],
  [['ordered','Numbered list','1. ≡'],['bullet','Bulleted list','• ≡'],['quote','Block quote','❝']],
  [['inline','Inline code','‹/›'],['block','Code block','{ }']]
];
function tool(act,label,glyph,value='',extra=''){
  return '<button type="button" class="editor-tool" data-act="'+act+'" data-value="'+escape(value)+'" title="'+escape(label)+'" aria-label="'+escape(label)+'" '+extra+'>'+glyph+'</button>';
}
function formatBar(target,hidden=false,source=false){
  const sourceIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2.5H5v19h14v-13zM13 2.5v6h6M10 12l-3 2.5 3 2.5m4-5 3 2.5-3 2.5"/></svg>';
  const mode=['main','thread'].includes(target)?'<span class="tool-group"><button type="button" class="editor-tool source-tool" data-act="composer-mode" aria-label="Source" aria-pressed="'+source+'" title="'+sourceHint(source)+'">'+sourceIcon+'</button></span>':'';
  return '<div class="format-tools" role="toolbar" aria-label="Text formatting" data-format-target="'+target+'"'+(hidden?' hidden':'')+'>'+mode+formats.map(group=>'<span class="tool-group">'+group.filter(([id])=>id!=='underline'||target!=='scratch-md').map(([id,label,glyph])=>tool('mark',label,glyph,id)).join('')+'</span>').join('')+'</div>';
}
const sourceHint=source=>source?'Return to live preview':'Show Markdown source';
function sendIcon(){
  // The Chats send glyph in public/features/chats/chat-composer.js.
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7"/></svg>';
}
function composer(v,lane){
  const d=draft(v,lane),label=lane==='thread'?'Reply in thread':v.peer==='self'?'Message yourself':'Message '+conversationName(v.peer);
  const source=d.mode==='source';
  return '<form class="composer adaptive-composer" data-compose="'+lane+'" data-mode="'+(source?'source':'preview')+'">'+formatBar(lane,d.hideFormat,source)+
    '<div class="attachment-strip" data-files>'+d.files.map(chip).join('')+'</div><div data-message-input data-label="'+escape(label)+'"></div>'+
    '<div class="im-footer"><div class="insert-tools">'+tool('add-menu','Add attachments or Scratch','＋',lane,'aria-haspopup="dialog"')+
    tool('format-toggle','Show formatting toolbar','Aa',lane,'aria-pressed="'+!d.hideFormat+'"')+tool('emoji','Emoji','☺',lane)+tool('gif','GIPHY picker','<samp>GIF</samp>',lane)+
    '</div><div class="composer-actions"><button type="submit" class="icon-action send-action" aria-label="Send message" title="Send message (Enter)"'+(!d.text.trim()&&!d.files.length?' disabled':'')+'>'+sendIcon()+'</button></div></div><input type="file" multiple hidden data-upload></form>';
}
const messageEditors=new Map();
function mountMessageEditors(v){
  for(const form of root.querySelectorAll('[data-compose]')){
    const d=draft(v,form.dataset.compose);
    const editor=InstantMessageEditor.mount(form.querySelector('[data-message-input]'),d,()=>syncSend(form,d));
    messageEditors.set(editor.field,editor);
  }
}
function destroyMessageEditors(){
  for(const editor of messageEditors.values())editor.destroy();
  messageEditors.clear();
}
function setComposerSource(form,source){
  const d=draft(active(),form.dataset.compose),button=form.querySelector('[data-act=composer-mode]');
  d.mode=form.dataset.mode=source?'source':'preview';
  button.title=sourceHint(source);button.setAttribute('aria-pressed',String(source));
  messageEditors.get(form.querySelector('[data-message-field]')).setSource(source);
}
function textRange(field){
  return messageEditors.get(field)?.selection()??{from:field.selectionStart,to:field.selectionEnd};
}
function replaceText(field,value,start,end,selectFrom=value.length,selectTo=selectFrom){
  const range=textRange(field);
  start??=range.from;end??=range.to;
  const editor=messageEditors.get(field);
  if(editor){editor.change(start,end,value,start+selectFrom,start+selectTo);return}
  field.setRangeText(value,start,end,'end');field.focus();field.setSelectionRange(start+selectFrom,start+selectTo);
  field.dispatchEvent(new Event('input',{bubbles:true}));
}
function fenceText(text){
  const runs=text.match(/\x60+/g)||[];
  return tick.repeat(Math.max(3,...runs.map(s=>s.length+1)));
}
function formatMarkdown(field,id){
  if((id==='inline'||id==='block')&&messageEditors.get(field)?.prepareCode(id))return;
  const {from:a,to:b}=textRange(field),text=messageEditors.get(field)?.value()??field.value,selected=text.slice(a,b);
  const markers={bold:'**',italic:'_',underline:'++',strike:'~~',inline:tick};
  if(markers[id]){
    const mark=markers[id];
    if(a>=mark.length&&text.slice(a-mark.length,a)===mark&&text.slice(b,b+mark.length)===mark)
      replaceText(field,selected,a-mark.length,b+mark.length,0,selected.length);
    else replaceText(field,mark+selected+mark,a,b,mark.length,mark.length+selected.length);
    return;
  }
  if(id==='link'){
    if(messageEditors.has(field)){
      show('message-link','Insert link','<form id="message-link-form"><label class="field">Text<input type="text" name="label" required></label><label class="field">URL<input type="url" name="href" placeholder="https://" required></label><div class="actions"><button type="submit" class="accent">Insert link</button>'+action('dismiss','Cancel')+'</div></form>',{field,from:a,to:b});
      const form=dialog.querySelector('form');form.elements.label.value=selected;
      (selected?form.elements.href:form.elements.label).focus();return;
    }
    const label=selected||'link text',href='https://',prefix='['+label+'](';
    replaceText(field,prefix+href+')',a,b,prefix.length,prefix.length+href.length);return;
  }
  if(id==='block'){
    const marker=fenceText(selected);
    const lead=(a&&text[a-1]!=='\n'?'\n':'')+marker+'\n',tail='\n'+marker+(b<text.length&&text[b]!=='\n'?'\n':'');
    replaceText(field,lead+selected+tail,a,b,lead.length,lead.length+selected.length);return;
  }
  const start=a?text.lastIndexOf('\n',a-1)+1:0;
  const after=text.indexOf('\n',Math.max(a,b-1)),end=after===-1?text.length:after;
  const lines=text.slice(start,end).split('\n');
  const prefix=i=>id==='ordered'?(i+1)+'. ':({heading:'## ',quote:'> ',bullet:'- '})[id];
  const value=lines.map((line,i)=>prefix(i)+line).join('\n');
  replaceText(field,value,start,end,prefix(0).length,value.length);
}
