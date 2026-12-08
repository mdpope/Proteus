export function instantMessageRequest(command, input = {}) {
  const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  let endpoint='/im/conversations',options={};
  if(command==='settings.read'){endpoint='/im/settings';}
  else if(command==='presence.update'){if(!uuid(input.deviceId)||typeof input.active!=='boolean')throw new Error('Invalid presence update.');endpoint='/im/presence';options={method:'PUT',body:{deviceId:input.deviceId,active:input.active}};}
  else if(command==='relay.ticket'){endpoint='/im/relay-ticket';}
  else if(command==='operations.read'){
    if(!uuid(input.operationId))throw new Error('Choose a valid operation ID.');
    endpoint='/im/operations/'+encodeURIComponent(input.operationId);
  }
  else if(command.startsWith('attachments.')){
    const {conversationId,id,index,...data}=input;
    if(!uuid(conversationId)||!uuid(id))throw new Error('Choose a valid attachment.');
    endpoint+='/'+conversationId+'/attachments/'+id;
    switch(command){
      case 'attachments.stage': options={method:'PUT',body:data};break;
      case 'attachments.part':
      case 'attachments.read':
        if(!Number.isInteger(index)||index<0||index>=100)throw Error('Invalid attachment part.');
        endpoint+='/parts/'+index;
        if(command==='attachments.part')options={method:'PUT',body:{base64:data.base64}};
        break;
      case 'attachments.edit': endpoint+='/scratch';options={method:'PUT',body:data};break;
      default: throw Error('Unknown attachment operation.');
    }
  }
  else if(command==='settings.update'){const body={};if(input.enabled!==undefined){if(typeof input.enabled!=='boolean')throw new Error('Choose whether Instant Messages is enabled.');body.enabled=input.enabled;}if(input.availability!==undefined){if(!['automatic','available','away','offline'].includes(input.availability))throw new Error('Choose a valid availability.');body.availability=input.availability;}if(!Object.keys(body).length)throw new Error('Choose a setting to update.');endpoint='/im/settings';options={method:'PUT',body};}
  else if(command==='friends.list'){endpoint='/im/friends';}
  else if(command==='invitations.list'){endpoint='/im/invitations';}
  else if(command==='friends.invite'){endpoint='/im/friends';options={method:'POST',body:{email:input.email}};}
  else if(['friends.accept','friends.decline','friends.remove','friends.block','friends.unblock'].includes(command)){
    if(!/^[1-9][0-9]*$/.test(String(input.id)))throw new Error('Choose a valid invitation.');
    endpoint='/im/friends/'+encodeURIComponent(input.id)+'/'+command.split('.')[1];
    options={method:'POST',body:command==='friends.accept'&&input.enable===true?{enable:true}:{}};
  }
  else if(command==='friends.withdraw'){endpoint='/im/friends/withdraw';options={method:'POST',body:{email:input.email}};}
  else if(command==='events.list'){endpoint='/im/events';if(input.after!==undefined&&input.after!==null){if(!/^[0-9]+$/.test(String(input.after)))throw new Error('Invalid Instant Messages cursor.');endpoint+='?after='+encodeURIComponent(input.after);}}
  else if(command==='conversations.list'){}
  else if(command==='messages.read'){
    if(!uuid(input.conversationId)||!uuid(input.messageId))throw Error('Choose a valid message to mark read.');
    endpoint+='/'+input.conversationId+'/read';
    options={method:'POST',body:{messageId:input.messageId,...(input.sourceDeviceId?{sourceDeviceId:input.sourceDeviceId}:{})}};
  }
  else if(command==='conversations.create'){options={method:'POST',body:input};}
  else if(command==='conversations.remove-member'){
    if(!uuid(input.conversationId)||!/^[a-f0-9]{64}$/.test(input.accountId)||!uuid(input.operationId))throw Error('Choose a group member.');
    endpoint+='/'+input.conversationId+'/members/'+input.accountId+'/remove';
    options={method:'POST',body:{operationId:input.operationId}};
  }
  else if(command==='conversations.invite'){
    if(!uuid(input.conversationId))throw new Error('Choose a valid conversation.');
    endpoint+='/'+encodeURIComponent(input.conversationId)+'/invite';
    options={method:'POST',body:{accountId:input.accountId,operationId:input.operationId}};
  }
  else if(command==='conversations.accept'||command==='conversations.leave'){
    if(!uuid(input.conversationId))throw new Error('Choose a valid conversation.');
    const accept=command==='conversations.accept';
    if((accept||input.inviteId!=null)&&!uuid(input.inviteId))throw new Error('Choose a current group invitation.');
    endpoint+='/'+input.conversationId+'/'+(accept?'accept':'leave');
    options={method:'POST',body:{operationId:input.operationId,...(input.inviteId?{inviteId:input.inviteId}:{}),...(accept&&input.enable===true?{enable:true}:{})}};
  }
  else if(command==='messages.list'||command==='messages.send'){
   if(!uuid(input.conversationId))throw new Error('Choose a valid conversation.');
   endpoint+='/'+encodeURIComponent(input.conversationId)+'/messages';
   if(command==='messages.list'){
     const params=new URLSearchParams();
     if(input.parentId){if(!uuid(input.parentId))throw new Error('Choose a valid thread.');params.set('parentId',input.parentId);}
     if(input.after!=null){
       if(!/^\d{1,19}$/.test(String(input.after)))throw new Error('Choose a valid message cursor.');
       params.set('after',String(input.after));
     }
     if(params.size)endpoint+='?'+params.toString();
   }
   if(command==='messages.send'){
     if(!uuid(input.id))throw new Error('A message needs a stable ID.');
     const {id,body,parentId,attachmentIds,sourceDeviceId,gifId}=input;
     options={method:'POST',body:{id,body,...(parentId?{parentId}:{}),...(attachmentIds?{attachmentIds}:{}),...(sourceDeviceId?{sourceDeviceId}:{}),...(gifId?{gifId}:{})}};
   }
  }else throw new Error('Unknown Instant Messages operation.');
  return {endpoint, options};
}
