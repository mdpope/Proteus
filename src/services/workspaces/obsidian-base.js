import {parseDocument} from 'yaml';
import path from 'node:path';
import {parser} from '../../shared/markdown-parser.js';

const markdown=parser();
const mapping=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const own=(value,key)=>value&&Object.hasOwn(value,key)?value[key]:undefined;
const propertyPattern=/^(?:file\.[a-z]+|note\.[\p{L}\p{N}_ -]+|[\p{L}\p{N}_ -]+)$/u;
const fileProperties=new Set(['name','basename','fullname','path','folder','ext','tags','size','ctime','mtime']);
const literalPattern=/^"(?:[^"\\]|\\.)*"$|^'(?:[^'\\]|\\.)*'$/;
const matchFolder=(folder,prefix)=>prefix===''||folder===prefix||folder.startsWith(prefix+'/');

function property(name){
 if(typeof name!=='string'||!propertyPattern.test(name)||name.startsWith('file.')&&!fileProperties.has(name.slice(5)))throw Error('This Base uses an unsupported property.');
 return row=>name.startsWith('file.')?own(row.file,name.slice(5)):own(row.note,name.replace(/^note\./,''));
}

function literal(text){
 if(literalPattern.test(text)){
  if(text.startsWith('"')){try{return JSON.parse(text);}catch{throw Error('A Base filter contains an invalid string.');}}
  return text.slice(1,-1).replace(/\\(['\\])/g,'$1');
 }
 if(/^-?\d+(?:\.\d+)?$/.test(text))return Number(text);
 if(text==='true'||text==='false')return text==='true';
 if(text==='null')return null;
 throw Error('This Base uses an unsupported filter expression.');
}

function compileFilter(node,depth=0){
 if(node===undefined)return {test:()=>true};
 if(depth>8)throw Error('The Base filter is nested too deeply.');
 if(typeof node==='string'&&node.length<=1024){
  const method=node.trim().match(/^file\.(inFolder|hasTag|hasProperty)\((.*)\)$/);
  if(method){
   const argument=literal(method[2].trim());
   if(typeof argument!=='string')throw Error('This Base filter needs a string argument.');
   if(method[1]==='inFolder'){
    const folder=argument.replace(/\/+$/,'');
    if(argument.startsWith('/')||folder&&folder.split('/').some(part=>!part||part==='..'||part==='.'||/[\\\x00-\x1f]/.test(part)))throw Error('Choose a vault-relative folder in the Base filter.');
    return {folder,test:row=>matchFolder(row.file.folder,folder)};
   }
   if(method[1]==='hasProperty')return {test:row=>Object.hasOwn(row.note,argument)};
   const tag=argument.replace(/^#/,'').toLowerCase();
   return {test:row=>tag!==''&&row.tags.some(value=>value===tag||value.startsWith(tag+'/'))};
  }
  const contains=node.trim().match(/^(.+)\.contains\((.*)\)$/);
  if(contains){
   const read=property(contains[1].trim()),expected=literal(contains[2].trim());
   return {test:row=>{
    const value=read(row);
    return Array.isArray(value)?value.includes(expected):typeof value==='string'&&typeof expected==='string'&&value.includes(expected);
   }};
  }
  const comparison=node.match(/^(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
  if(comparison){
   const read=property(comparison[1].trim()),operator=comparison[2],expected=literal(comparison[3].trim());
   return {test:row=>{
    const value=read(row)??null;
    if(operator==='==')return value===expected;
    if(operator==='!=')return value!==expected;
    if(typeof value!==typeof expected||!['string','number'].includes(typeof value))return false;
    return operator==='>'?value>expected:operator==='<'?value<expected:operator==='>='?value>=expected:value<=expected;
   }};
  }
 }
 if(mapping(node)&&Object.keys(node).length===1){
  const [mode]=Object.keys(node),children=node[mode];
  if(['and','or','not'].includes(mode)&&Array.isArray(children)&&children.length<=50){
   const filters=children.map(child=>compileFilter(child,depth+1));
   const all=row=>filters.every(filter=>filter.test(row));
   if(mode==='or')return {test:row=>filters.some(filter=>filter.test(row))};
   if(mode==='not')return {test:row=>!all(row)};
   const folder=filters.map(filter=>filter.folder).filter(value=>value!==undefined).sort((a,b)=>b.length-a.length)[0];
   return {folder,test:all};
  }
 }
 throw Error('This Base uses an unsupported filter expression.');
}

export function parseBase(source,selected){
 if(source.length>64000)throw Error('The Base definition is too large to preview.');
 const yaml=parseDocument(source,{strict:true,uniqueKeys:true});
 if(yaml.errors.length||yaml.warnings.length)throw Error('The Base definition contains invalid YAML.');
 let base;
 try{base=yaml.toJS({maxAliasCount:0});}catch{throw Error('The Base definition uses unsupported YAML aliases.');}
 if(!mapping(base)||!Array.isArray(base.views)||!base.views.length)throw Error('This Base has no views.');
 if(base.views.length>12)throw Error('This Base has too many views to preview.');
 const views=selected===undefined?base.views:base.views.filter(view=>own(view,'name')===selected);
 if(!views.length)throw Error('The requested view was not found in this Base.');
 const shared=compileFilter(own(base,'filters'));
 return views.map(view=>{
  const name=String(own(view,'name')||'Base').slice(0,160);
  if(own(view,'type')!=='table'||own(view,'groupBy')||own(view,'summaries'))return {name,error:'This Base view uses a layout or summary that Proteus cannot display yet.'};
  try{
   const filter=compileFilter(own(view,'filters'));
   const order=own(view,'order')??['file.name'];
   if(!Array.isArray(order)||!order.length||order.length>20)throw Error('Choose up to 20 Base columns.');
   const columns=order.map(key=>({key,read:property(key),label:String(own(own(base.properties,key),'displayName')??key).slice(0,160)}));
   const sort=own(view,'sort')??[];
   if(!Array.isArray(sort)||sort.length>10)throw Error('Unsupported Base sort order.');
   const sorting=sort.map(rule=>{
    if(!mapping(rule)||!['ASC','DESC'].includes(rule.direction??'ASC'))throw Error('Unsupported Base sort order.');
    return {read:property(rule.property),direction:rule.direction==='DESC'?-1:1};
   });
   const limit=own(view,'limit')??200;
   if(!Number.isSafeInteger(limit)||limit<0)throw Error('The Base view has an invalid row limit.');
   return {name,columns,sorting,limit,folder:filter.folder??shared.folder??'',test:row=>shared.test(row)&&filter.test(row)};
  }catch(error){return {name,error:error.message};}
 });
}

export function markdownBases(text){
 return markdown.parse(text,{}).flatMap((token,index,tokens)=>{
  if(token.type==='fence'&&token.level===0&&token.info.trim()==='base')return [{lines:token.map,source:token.content}];
  if(token.type!=='inline'||token.level!==1||tokens[index-1]?.type!=='paragraph_open')return [];
  const embed=token.content.trim().match(/^!\[\[([^\[\]\r\n#|]+\.base)(?:#([^\[\]\r\n|]+))?\]\]$/i);
  return embed?[{lines:token.map,file:embed[1],view:embed[2]}]:[];
 });
}

export function baseRow(source,relative,stat){
 const tokens=markdown.parse(source,{}),note=tokens.find(token=>token.type==='properties')?.meta||{};
 const frontmatter=Array.isArray(note.tags)?note.tags:typeof note.tags==='string'?note.tags.split(/[\s,]+/):[];
 const inline=[];
 for(const token of tokens)for(const child of token.children||[])if(child.type==='text'){
  for(const match of child.content.matchAll(/(?:^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_][\p{L}\p{N}_/-]*)/gu))inline.push(match[1]);
 }
 const tags=[...new Set([...inline,...frontmatter].filter(value=>typeof value==='string').map(value=>value.replace(/^#/,'').toLowerCase()).filter(Boolean))];
 const fullname=path.posix.basename(relative),name=fullname.replace(/\.(?:md|markdown)$/i,''),folder=path.posix.dirname(relative);
 return {note,tags,file:{name,basename:name,fullname,path:relative,folder:folder==='.'?'':folder,ext:path.posix.extname(relative).slice(1),tags,size:stat.size,ctime:stat.birthtime.toISOString(),mtime:stat.mtime.toISOString()}};
}

function inlineText(value,max=300){
 return String(value??'').replace(/[\x00-\x1f\x7f]+/g,' ').slice(0,max).replace(/[\\`*_[\]<>|!&~]/g,char=>'\\'+char);
}
function display(value){
 if(Array.isArray(value))return value.filter(item=>typeof item!=='object').slice(0,12).join(', ');
 return ['string','number','boolean'].includes(typeof value)?value:'';
}
const collator=new Intl.Collator(undefined,{numeric:true});
const compare=(a,b)=>a==null?(b==null?0:1):b==null?-1:typeof a==='number'&&typeof b==='number'?a-b:collator.compare(String(a),String(b));

export function renderBaseView(view,rows,partial,linkFor,sectionTitle){
 const heading=view.name===sectionTitle?'':`#### ${inlineText(view.name)}`;
 if(view.error)return [heading,inlineText(view.error)].filter(Boolean).join('\n\n');
 const matches=rows.filter(view.test).sort((a,b)=>{
  for(const {read,direction} of view.sorting){const order=compare(read(a),read(b));if(order)return order*direction;}
  return collator.compare(a.file.path,b.file.path);
 });
 const visible=matches.slice(0,Math.min(200,view.limit));
 const summary=partial?'Scan incomplete. Results may be missing.':visible.length===matches.length?'':`Showing ${visible.length} of ${matches.length} matching notes.`;
 if(!visible.length)return [heading,partial||matches.length?summary:'No matching notes.'].filter(Boolean).join('\n\n');
 const tableRow=cells=>'| '+cells.join(' | ')+' |';
 const rowsText=visible.map(row=>tableRow(view.columns.map(({key,read})=>{
  const value=inlineText(display(read(row)));
  return ['file.name','file.basename','file.fullname','file.path'].includes(key)?`[${value}](${linkFor(row.file.path)})`:value;
 })));
 const table=[tableRow(view.columns.map(column=>inlineText(column.label))),tableRow(view.columns.map(()=> '---')),...rowsText].join('\n');
 return [heading,table,summary].filter(Boolean).join('\n\n');
}
