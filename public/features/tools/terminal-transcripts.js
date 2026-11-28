const readingPositions=new WeakMap();

export async function renderTerminalTranscripts(area,tab){
 const {projectId}=tab;
 const savedPosition=readingPositions.get(tab);
 const request=(action,args={})=>window.desktop.terminal({action:'transcript-'+action,projectId,...args});
 area.innerHTML='<h2>Terminal transcripts</h2><p class="note" role="status">Loading saved output…</p>';
 const status=area.querySelector('[role=status]');
 try{
  const rows=await request('list');
  if(!area.isConnected)return;
  status.textContent=rows.length?'Choose a transcript to read.':'Use Save transcript in a terminal to keep its output here.';
  if(!rows.length)return;
  const list=document.createElement('div');list.className='actions';
  const documentView=document.createElement('article');documentView.className='card terminal-transcript';documentView.hidden=true;
  documentView.innerHTML='<h3></h3><p class="note" data-transcript-status role="status"></p><pre aria-label="Saved terminal output" tabindex="0"></pre><div class="actions"><button type="button" data-transcript-prev>Previous</button><button type="button" data-transcript-next>Next</button><button type="button" data-transcript-refresh>Refresh output</button></div>';
  area.append(list,documentView);
  const output=documentView.querySelector('pre'),message=documentView.querySelector('[data-transcript-status]');
  const previous=documentView.querySelector('[data-transcript-prev]'),next=documentView.querySelector('[data-transcript-next]'),refresh=documentView.querySelector('[data-transcript-refresh]');
  let selection,positions=[],page=0,generation=0;
  async function show(index){
   const requestId=++generation;
   previous.disabled=next.disabled=refresh.disabled=true;
   try{
    const result=await request('read',{id:selection.id,offset:positions[index]});
    if(requestId!==generation||!area.isConnected)return;
    page=index;positions[page+1]=result.next;
    readingPositions.set(tab,{id:selection.id,positions,page});
    output.textContent=result.data||'No output recorded in this section.';output.scrollTop=0;
    message.textContent='Read-only · Page '+(page+1)+(selection.partial?' · Some earlier output was unavailable.':'');
    previous.disabled=page===0;next.disabled=!result.more;
   }catch(error){if(requestId===generation)message.textContent=error.message;}
   finally{if(requestId===generation)refresh.disabled=false;}
  }
  previous.onclick=()=>void show(page-1);
  next.onclick=()=>void show(page+1);
  refresh.onclick=()=>void show(page);
  let restore;
  for(const row of rows){
   const button=document.createElement('button');button.type='button';button.textContent=row.title+' · '+new Date(row.createdAt).toLocaleString();button.setAttribute('aria-pressed','false');
   const select=(position)=>{
    selection=row;positions=position?.positions.slice()||[0];page=position?.page||0;
    for(const item of list.children)item.setAttribute('aria-pressed',String(item===button));
    documentView.hidden=false;documentView.querySelector('h3').textContent=row.title;output.textContent='';message.textContent='Loading output…';void show(page);
   };
   button.onclick=()=>select();
   if(row.id===savedPosition?.id)restore=()=>select(savedPosition);
   list.append(button);
  }
  restore?.();
 }catch(error){status.textContent=error.message;}
}
