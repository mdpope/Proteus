const toolName='proteus_browser_history';

export function browserHistoryTools({engine,history,profiles,readTab}={},runId) {
 if(!engine||!history||!profiles)return [];
 return [{
  name:toolName,defer:'auto',
  description:'Read browser history after an explicit human decision for this exact request. Query visits in one profile and date range, or read the saved Back and Forward entries for one exact tab without loading it. Incognito history is unavailable. Use the current browser destinations or tab list to identify the profile or tab.',
  parameters:{type:'object',properties:{
   action:{type:'string',enum:['query','tab']},profileId:{type:'string'},tabId:{type:'string'},
   from:{type:'string'},before:{type:'string'},query:{type:'string',maxLength:200},
   limit:{type:'integer',minimum:1,maximum:100}
  },required:['action'],additionalProperties:false},
  handler:async args=>{
   const run=engine.getRun(runId),turn=engine.running.get(runId),signal=turn?.controller.signal;
   const active=()=>turn&&engine.running.get(runId)===turn&&!signal.aborted&&!run.archivedAt&&!run.delegation&&run.trigger==='chat';
   if(!active())throw Error('Request browser history in an active user chat on the owning computer.');
   const limit=args.limit??50;
   if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Select at most 100 history entries.');
   let question,result;
   if(args.action==='tab'){
    if(!readTab||typeof args.tabId!=='string'||!args.tabId||Object.keys(args).some(key=>!['action','tabId','limit'].includes(key)))throw Error('Choose an exact nonprivate tab from the browser list.');
    const target=readTab(runId,args.tabId);
    question=`Allow this chat to read up to ${limit} Back and Forward entries for ${target.title} in ${target.profileName}?`;
    result=()=>{
     const current=readTab(runId,args.tabId);
     if(current.id!==target.id||current.profileId!==target.profileId||current.url!==target.url||
        JSON.stringify(current.history)!==JSON.stringify(target.history))throw Error('The tab or its navigation history changed. Request approval again.');
     const {entries=[],index=0}=current.history||{};
     const start=Math.min(Math.max(0,index-Math.floor(limit/2)),Math.max(0,entries.length-limit));
     return {items:entries.slice(start,start+limit).map(({url,title},offset)=>({url,title,current:start+offset===index})),more:entries.length>limit};
    };
   }else if(args.action==='query'){
    const {profileId,query}=args;
    const profile=()=>profiles.list().items.find(row=>row.id===profileId);
    const selected=profile(),account=profiles.key?.();
    const from=Date.parse(args.from),before=Date.parse(args.before);
    if(!selected||args.tabId!==undefined||!Number.isFinite(from)||!Number.isFinite(before)||from>=before||
       query!==undefined&&(typeof query!=='string'||query.length>200||/[\x00-\x1f\x7f]/.test(query)))throw Error('Choose one browser profile and an explicit start and end date.');
    const range={from:new Date(from).toISOString(),before:new Date(before).toISOString()};
    question=`Allow this chat to read up to ${limit} visits in ${selected.name} stored on this computer, from ${range.from} to ${range.before} (exclusive)${query?` matching “${query}”`:''}?`;
    result=async()=>{
     if(profile()?.name!==selected.name||profiles.key?.()!==account)throw Error('The selected profile changed. Request approval again.');
     const page=await history.query({profileId,...range,query,limit});
     return {items:page.items.map(({url,title,visitedAt,sourceHostId})=>({url,title,visitedAt,sourceHostId})),more:page.hasMore};
    };
   }else throw Error('Choose a history query or one tab.');
   const decision=await engine.ask(run,{type:'permission',question,details:{
    kind:'browser-history',toolName,managedApprovalRequired:true,intention:question,args
   }},signal);
   if(decision!=='approve')return JSON.stringify({approved:false});
   if(!active())throw Error('The approved browser history turn ended.');
   const output=await result();
   if(!active())throw Error('The approved browser history turn ended.');
   return JSON.stringify({approved:true,...output});
  }
 }];
}
