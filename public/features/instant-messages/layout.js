export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const timeFormat=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'});
const fullTimeFormat=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
const initials=title=>title.trim().split(/\s+/).slice(0,2).map(word=>[...word][0]).join('').toUpperCase();
const avatar=name=>'<span class="im-avatar" aria-hidden="true">'+esc(initials(String(name||'?')))+'</span>';

export function availabilityOptions(current){
  return [['automatic','Automatic'],['available','Available'],['away','Away'],['offline','Appear offline']]
    .map(([value,label])=>`<option value="${value}"${current===value?' selected':''}>${label}</option>`).join('');
}

const availabilityMenu=current=>'<label class="im-availability">Availability<select aria-label="Availability" data-im-availability>'+availabilityOptions(current)+'</select></label>';

export function inboxMarkup({items,accepted,incoming,blocked,title,availability,error,notice,inviteUnconfirmed}){
  const row=(name,actions,subtitle='')=>'<div class="im-person">'+avatar(name)+'<div class="im-person-name"><strong>'+esc(name)+'</strong>'+
    (subtitle?'<small>'+esc(subtitle)+'</small>':'')+'</div><div class="im-person-actions">'+actions+'</div></div>';
  const action=(attribute,id,label)=>'<button type="button" data-'+attribute+'="'+esc(id)+'">'+label+'</button>';
  const inviteRows=incoming.map(friend=>row(friend.displayName,action('accept-friend',friend.id,'Accept')+action('decline-friend',friend.id,'Decline')));
  inviteRows.push(...items.filter(item=>item.membership==='pending').map(item=>row(item.title||'Group invitation',
    action('accept-group',item.id,'Accept')+action('decline-group',item.id,'Decline'),item.inviter?'Invited by '+item.inviter:'Group invitation')));
  const active=items.filter(item=>item.membership!=='pending');
  const section=(label,content)=>'<section class="im-inbox-section"><h3>'+label+'</h3>'+content+'</section>';
  return `<div class="im-inbox">
    <header class="im-inbox-header"><h2>Instant Messages</h2>${availabilityMenu(availability)}<button data-refresh aria-label="Refresh inbox" title="Refresh inbox">↻</button></header>
    <div class="im-inbox-scroll"><div class="im-inbox-grid">
      ${error?'<p class="im-inbox-notice" role="alert">'+esc(error)+'</p>':''}${notice?'<p class="im-inbox-notice" role="status">'+esc(notice)+'</p>':''}
      <div class="im-inbox-column">
        ${section('Conversations',`<button class="im-rail-item im-self" data-self>${avatar('You')}<span class="im-rail-name">Message yourself<small>Only you</small></span></button>`+
          active.filter(item=>item.type!=='self').map(item=>{const name=title(item);return '<button class="im-rail-item" data-open="'+esc(item.id)+'">'+avatar(name)+'<span class="im-rail-name">'+esc(name)+(item.type==='group'?'<small>Group</small>':'')+'</span></button>';}).join(''))}
        ${inviteRows.length?section('Invitations',inviteRows.join('')):''}
      </div>
      <div class="im-inbox-column">
        ${section('Friends',accepted.length?accepted.map(friend=>row(friend.displayName,action('direct',friend.accountId,'Message')+
          action('remove-friend',friend.id,'Remove')+action('block-friend',friend.id,'Block'),friend.presence)).join(''):'<p class="im-inbox-empty">No accepted friends yet.</p>')}
        ${section('Invite a friend',`<form data-invite><label>Email address<input type="email" name="email" autocomplete="email" required></label><div class="im-person-actions"><button ${inviteUnconfirmed?'disabled':''}>Send invitation</button><button type="button" data-withdraw>Withdraw invitation</button></div></form>${inviteUnconfirmed?'<p class="im-inbox-empty">Confirm delivery with the recipient before resending.</p>':''}`)}
        ${accepted.length>=2?section('New private group',`<form data-group><label>Group name<input name="title" required></label><fieldset><legend>Choose at least two friends</legend>${accepted.map(friend=>'<label><input type="checkbox" name="member" value="'+esc(friend.accountId)+'"> '+esc(friend.displayName)+'</label>').join('')}</fieldset><button>Create group</button></form>`):''}
        ${blocked.length?section('Blocked',blocked.map(friend=>row(friend.displayName,action('unblock-friend',friend.id,'Unblock'))).join('')):''}
      </div>
    </div></div>
  </div>`;
}

export function conversationList(items,tab,title,availability){
  const visible=items.filter(row=>row.membership!=='pending');
  if(!visible.some(row=>row.id===tab.id))visible.unshift(tab);
  return '<aside class="im-rail" aria-label="Conversations"><header><h2>Conversations</h2><button data-inbox>Inbox</button></header>'+
    '<div class="im-rail-list">'+visible.map(row=>{
      const name=title(row),description=row.type==='self'?'Only you':row.type==='group'?'Group':'';
      return '<button class="im-rail-item" data-conversation="'+esc(row.id)+'"'+(row.id===tab.id?' aria-current="true"':'')+'>'+
        avatar(name)+'<span class="im-rail-name">'+esc(name)+
        (description?'<small>'+description+'</small>':'')+'</span></button>';
    }).join('')+'</div><footer>'+availabilityMenu(availability)+'</footer></aside>';
}

export function messageMarkup(row,{accountId,members,thread,replyCount}){
  const author=row.senderId===accountId?'You':row.senderName||members.find(member=>member.accountId===row.senderId)?.displayName||'Member';
  const date=new Date(row.createdAt);
  const timestamp=Number.isNaN(date.getTime())?'':'<time datetime="'+date.toISOString()+'" title="'+esc(fullTimeFormat.format(date))+'">'+esc(timeFormat.format(date))+'</time>';
  const replyLabel=replyCount?replyCount+(replyCount===1?' reply':' replies'):'Reply in thread';
  return '<article data-message-id="'+esc(row.id)+'" class="im-bubble '+(row.senderId===accountId?'mine':'theirs')+
    (thread===row.id?' im-thread-parent':'')+'"><div class="im-message-meta"><strong>'+esc(author)+'</strong>'+timestamp+
    '</div><div class="im-message-text" data-message-body="'+esc(row.id)+'"></div>'+
    (!row.parentId&&!thread?'<button type="button" class="im-reply" data-thread="'+esc(row.id)+'">'+replyLabel+'</button>':'')+'</article>';
}

const formats=[
  [['bold','Bold','<b>B</b>'],['italic','Italic','<i>I</i>'],['underline','Underline','<u>U</u>'],['strike','Strikethrough','<s>S</s>']],
  [['heading','Heading','H₂'],['link','Insert link','↗'],['ordered','Numbered list','1.'],['bullet','Bulleted list','•'],['quote','Block quote','❝']],
  [['inline','Inline code','&lt;/&gt;'],['block','Code block','{ }']],
];

export function composerMarkup({source,thread,canPickSources}){
  const tool=(id,label,glyph)=>'<button type="button" data-format="'+id+'" aria-label="'+label+'" title="'+label+'">'+glyph+'</button>';
  const fileSources=canPickSources?'':' disabled title="Unavailable in this client"';
  return `<div class="im-composer composer">
    <div class="im-toolbar" role="group" aria-label="Message formatting">
      ${formats.map(group=>'<div class="im-tool-group">'+group.map(args=>tool(...args)).join('')+'</div>').join('')}
      <div class="im-tool-group"><button type="button" data-source aria-label="Source" title="Source" aria-pressed="${source}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M13 2.5H5v19h14v-13zM13 2.5v6h6M10 12l-3 2.5 3 2.5m4-5 3 2.5-3 2.5"/></svg>
      </button></div>
    </div>
    <div class="im-draft-files" data-draft-files></div><div class="im-gif-preview" data-gif-preview></div>
    <div data-message-input data-label="${thread?'Reply':'Message'}"></div>
    <p class="im-upload-status" data-upload-status role="status"></p>
    <div class="im-composer-footer">
      <details class="im-add"><summary aria-label="Add attachment" title="Add attachment">＋</summary>
        <div class="im-insert-menu">
          <button type="button" data-upload>Upload files or images</button><button type="button" data-insert-scratch>Insert Scratch</button>
          <button type="button" data-pick-scratch${fileSources}>Attach from Scratchpad</button>
          <button type="button" data-pick-workspace${fileSources}>Attach from Workspace Files</button>
        </div>
      </details>
      <details class="im-emoji"><summary aria-label="Emoji" title="Emoji">☺</summary>
        <div class="im-insert-menu">${['😀','😂','❤️','👍','🎉','🙏','😊','🤔','👋','✅'].map(emoji=>'<button type="button" data-emoji="'+emoji+'" aria-label="'+emoji+'">'+emoji+'</button>').join('')}</div>
      </details>
      <button type="button" data-giphy title="Insert a GIPHY GIF">GIF</button>
      <input data-upload-input type="file" multiple hidden>
      <button type="button" class="icon-action send-action" data-send aria-label="${thread?'Send reply':'Send message'}" title="${thread?'Send reply':'Send message'}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7"/></svg>
      </button>
    </div>
  </div>`;
}
