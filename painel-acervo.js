/* Gerenciamento de pastas e PDFs publicados no próprio servidor do Instituto. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
let catalogHash=null;
const MAX_FILE=20*1024*1024,MAX_TOTAL=60*1024*1024;
const TYPES=new Set(['prova','gabarito','resolucao','outro']);
const STAGE_LABELS={'1a-fase':'1ª fase','2a-fase':'2ª fase','especificas':'Habilidades específicas','dia-1':'1º dia','dia-2':'2º dia'};
let catalog=window.EVM_ACERVO;
if(!catalog||catalog.version!==1||!Array.isArray(catalog.institutions))return;
let action=null,busy=false;

const element=(tag,cls,text)=>{
 const e=document.createElement(tag);
 if(cls)e.className=cls;
 if(text!==undefined)e.textContent=text;
 return e;
};
const option=(value,label)=>{const e=element('option','',label);e.value=value;return e};
const slug=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'');
const folderName=p=>p?p.split('/').map(s=>STAGE_LABELS[s]||s.replace(/-/g,' ')).join(' / '):'Raiz do ano (sem pasta)';
const formatSize=n=>(n/(1024*1024)).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MB';
const inst=()=>catalog.institutions.find(i=>i.id===$('pdf-institution').value);
const year=()=>{
 const y=String($('pdf-year').value).trim();
 if(!/^(19|20)\d{2}$/.test(y)||Number(y)<1990||Number(y)>2099)throw Error('Informe um ano válido entre 1990 e 2099.');
 return y;
};
const normalizeFolder=text=>{
 if(!text||!text.trim())throw Error('Informe o nome da pasta.');
 const pieces=text.replace(/\\/g,'/').split('/');
 if(pieces.length>4||pieces.some(p=>!p.trim()||p==='.'||p==='..'))throw Error('Use até quatro níveis de pastas, sem espaços vazios entre barras.');
 const parts=pieces.map(slug);
 if(parts.some(p=>!p))throw Error('Nome de pasta inválido.');
 return parts.join('/');
};
const allFolders=(i,y)=>{
 const found=new Set();
 const add=p=>{
  if(!p)return;
  const segments=p.split('/');
  for(let n=1;n<=segments.length;n++)found.add(segments.slice(0,n).join('/'));
 };
 const docs=i?.years?.[y]||[];
 for(const d of docs){
  const parts=String(d.file||'').split('/');
  if(parts.length>4)add(parts.slice(3,-1).join('/'));
 }
 for(const f of i?.folders?.[y]||[])add(f);
 return [...found].sort((a,b)=>{
  const standard=['dia-1','dia-2','1a-fase','2a-fase','especificas'];
  const ai=standard.indexOf(a),bi=standard.indexOf(b);
  if(ai!==-1||bi!==-1)return (ai===-1?99:ai)-(bi===-1?99:bi);
  return a.localeCompare(b,'pt-BR',{numeric:true});
 });
};
function message(text,error=false){
 const s=$('pdf-status');s.textContent=text;s.className='status-result '+(error?'error':'ok');
}
function refreshInstitutions(){
 const sel=$('pdf-institution'),old=sel.value;
 sel.replaceChildren();
 for(const i of catalog.institutions)sel.append(option(i.id,i.name));
 sel.value=catalog.institutions.some(x=>x.id===old)?old:'fuvest';
 refreshYears();
}
function refreshYears(){
 const i=inst();if(!i)return;
 const existing=[...new Set([...Object.keys(i.years||{}),...Object.keys(i.folders||{})])].sort((a,b)=>Number(b)-Number(a));
 const hints=$('pdf-year-list');hints.replaceChildren();
 existing.forEach(y=>hints.append(option(y,y)));
 if(!$('pdf-year').value)$('pdf-year').value=existing[0]||String(new Date().getFullYear());
 refreshFolders();
}
function refreshFolders(preferred){
 const i=inst(),y=$('pdf-year').value,select=$('pdf-folder'),before=preferred===undefined?(select.options.length?select.value:null):preferred;
 select.replaceChildren(option('','Diretamente no ano (sem pasta)'));
 const available=allFolders(i,y);
 const presets=i?.id==='einstein'?[]:['enem','famerp'].includes(i?.id)?['dia-1','dia-2']:['1a-fase','2a-fase','especificas'];
 for(const p of [...new Set([...presets,...available])])select.append(option(p,folderName(p)));
 select.value=before!==null&&[...select.options].some(x=>x.value===before)?before:(available[0]||presets[0]||'');
 updateDestination();renderRecords();
}
function updateDestination(){
 const i=inst(),yearText=$('pdf-year').value||'ANO',folder=$('pdf-folder').value;
 $('pdf-destination').textContent='Destino: acervo/'+(i?.id||'vestibular')+'/'+yearText+'/'+(folder?folder+'/':'')+' — '+(i?.name||'');
 preview();
}
function preview(){
 const files=[...$('pdf-files').files],out=$('pdf-upload-preview');out.replaceChildren();
 if(!files.length){out.textContent='Nenhum PDF selecionado.';return}
 out.append(element('strong','',files.length+' arquivo(s) · '+formatSize(files.reduce((n,f)=>n+f.size,0))));
 const list=element('ul');
 const folder=$('pdf-folder').value;
 for(const f of files){
  const name=slug(f.name.replace(/\.pdf$/i,''))||'documento';
  list.append(element('li','',f.name+' → '+(folder?folder+'/':'')+name+'.pdf ('+formatSize(f.size)+')'));
 }
 out.append(list);
}
function renderRecords(){
 const list=$('pdf-record-list');list.replaceChildren();
 const i=inst(),y=$('pdf-year').value,docs=i?.years?.[y]||[];
 $('pdf-record-count').textContent=docs.length+' PDF(s)';
 if(!docs.length){list.append(element('p','field-help','Nenhum documento cadastrado nesse ano. Escolha uma pasta e envie os primeiros PDFs.'));return}
 for(const doc of docs){
  const row=element('div','pdf-record-row'),info=element('div','pdf-record-info'),title=element('strong','',doc.title||doc.file.split('/').pop());
  info.append(title,element('small','',doc.file));
  row.append(info);
  const view=element('div','pdf-record-view');
  if(doc.pending){view.append(element('span','pdf-wait','Pendente no servidor'))}
  else{
   if(doc.detected)info.append(element('small','pdf-wait','Detectado automaticamente no servidor'));
   const link=element('a','', 'Ver arquivo ↗');
   link.href='./'+doc.file.split('/').map(encodeURIComponent).join('/');
   link.target='_blank';link.rel='noopener noreferrer';view.append(link);
  }
  row.append(view);
  const remove=element('button','pdf-delete-btn','Excluir');
  remove.type='button';
  remove.setAttribute('aria-label','Excluir '+(doc.title||doc.file));
  remove.disabled=busy;
  remove.addEventListener('click',()=>deletePdf(i.id,y,doc,remove));
  row.append(remove);
  list.append(row);
 }
}
async function deletePdf(id,y,doc,button){
 if(busy)return;
 if(!catalogHash){message('Atualize a lista de arquivos antes de excluir.',true);return}
 if(!confirm('Excluir definitivamente este documento do servidor e do Banco de Provas?\n\n'+
  (doc.title||doc.file)+'\n'+doc.file+'\n\nEsta ação não pode ser desfeita pelo Painel.'))return;
 const selectedFolder=$('pdf-folder').value;
 busy=true;
 button.disabled=true;button.textContent='Excluindo…';
 $('pdf-create-folder').disabled=true;$('pdf-publish').disabled=true;$('pdf-refresh').disabled=true;
 for(const b of $('pdf-record-list').querySelectorAll('.pdf-delete-btn'))b.disabled=true;
 let committed=false;
 try{
  message('Excluindo o PDF do servidor…');
  const response=await EVM_LOCAL.request('excluir-pdf',{method:'POST',data:{
   institution:id,year:y,file:doc.file,expected_hash:catalogHash,confirm:true
  }});
  committed=true;
  // A resposta autenticada é a confirmação da transação no servidor.
  // Preservar a listagem dinâmica (incluindo os PDFs manuais) e retirar apenas
  // o documento confirmado, sem repetir consultas públicas sujeitas ao WAF.
  if(!Array.isArray(response.data?.institutions))
   throw Error('O servidor confirmou a operação, mas não retornou o catálogo.');
  const saved=response.data.institutions.find(i=>i.id===id);
  if(!saved|| (saved.years?.[y]||[]).some(row=>row.file===doc.file))
   throw Error('O servidor ainda retornou o documento no catálogo.');
  const visible=catalog.institutions.find(i=>i.id===id);
  if(visible?.years?.[y])visible.years[y]=visible.years[y].filter(row=>row.file!==doc.file);
  catalogHash=typeof response.hash==='string'&&/^[a-f0-9]{64}$/i.test(response.hash)?response.hash:null;
  let suffix='';
  // Compatibilidade caso o JavaScript novo seja instalado antes do PHP.
  if(!catalogHash){
   try{
    const refreshed=await EVM_LOCAL.request('catalogo');
    if(typeof refreshed.hash!=='string'||!/^[a-f0-9]{64}$/i.test(refreshed.hash))throw Error('Hash ausente');
    const rows=refreshed.data?.institutions?.find(i=>i.id===id)?.years?.[y]||[];
    if(rows.some(row=>row.file===doc.file))throw Error('Documento presente');
    catalogHash=refreshed.hash;
   }catch(_){suffix=' Para novas alterações, clique em Atualizar catálogo.'}
  }
  message((response.message||'PDF excluído do servidor e do Banco de Provas.')+suffix,response.cleanup===false);
 }catch(err){
  message((committed?'Exclusão registrada, mas a conferência final falhou: ':'Não foi possível excluir: ')+
   (err.message||'erro desconhecido')+'. Atualize a lista antes de tentar novamente.',true);
 }finally{
  busy=false;
  $('pdf-create-folder').disabled=false;$('pdf-publish').disabled=false;$('pdf-refresh').disabled=false;
  refreshInstitutions();
  $('pdf-institution').value=id;$('pdf-year').value=y;refreshFolders(selectedFolder);
 }
}
function validateFiles(){
 const files=[...$('pdf-files').files];
 if(!files.length)throw Error('Selecione pelo menos um arquivo PDF.');
 let total=0;
 for(const file of files){
  if(!/\.pdf$/i.test(file.name))throw Error('Somente arquivos com extensão .pdf: '+file.name);
  if(!file.size||file.size>MAX_FILE)throw Error('O PDF '+file.name+' deve ter até 20 MB.');
  total+=file.size;
 }
 if(total>MAX_TOTAL)throw Error('O envio completo excede 60 MB. Divida-o em grupos menores.');
 const paths=files.map(file=>{
  const name=slug(file.name.replace(/\.pdf$/i,''));
  if(!name)throw Error('Nome do arquivo inválido: '+file.name);
  return 'acervo/'+inst().id+'/'+year()+'/'+($('pdf-folder').value?$('pdf-folder').value+'/':'')+name+'.pdf';
 });
 if(new Set(paths).size!==paths.length)throw Error('Dois PDFs possuem o mesmo nome após a padronização. Renomeie um deles.');
 return files.map((file,n)=>({file,path:paths[n]}));
}
function detectType(name){
 const n=slug(name);
 if(n.includes('gabarito'))return 'gabarito';
 if(n.includes('resposta')||n.includes('resolucao')||n.includes('comentario')||n.includes('correcao'))return 'resolucao';
 return 'prova';
}
async function latestCatalog(){
 const response=await EVM_LOCAL.request('catalogo');
 if(!response?.data?.institutions)throw Error('Catálogo incompatível no servidor.');
 catalog=response.data;
 catalogHash=response.hash;
 // Visualização inclui PDFs manuais; o hash continua sendo o catálogo gravável original.
 try{
  const live=await EVM_LOCAL.request('acervo-publico');
  if(live.data?.version===1&&Array.isArray(live.data.institutions))catalog=live.data;
 }catch(_){}
 return response;
}
// Validação antes de transmitir: evita enviar arquivo incorreto e compara SHA-256 no PHP.
async function fileFingerprint(file){
 const sample=new Uint8Array(await file.slice(0,1024).arrayBuffer());
 const startBytes=Array.from(sample,b=>String.fromCharCode(b)).join('');
 const start=startBytes.indexOf('%PDF-');
 const prefix=start>=0?sample.slice(0,start):sample;
 const cleanPrefix=Array.from(prefix).every((b,i)=>[0,9,10,13,32].includes(b)||
   (prefix.length>=3&&i<3&&prefix[0]===239&&prefix[1]===187&&prefix[2]===191));
 if(start<0||!cleanPrefix||!/^%PDF-[0-9]\.[0-9]/.test(startBytes.slice(start)))
  throw Error('O arquivo '+file.name+' não contém um cabeçalho PDF válido. Confira o documento.');
 if(!window.crypto?.subtle)throw Error('A verificação de PDFs requer conexão segura (HTTPS).');
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
 return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
}
async function publishLocal(task){
 if(!catalogHash)throw Error('O catálogo do servidor ainda não foi carregado.');
 if(task.kind==='folder'){
  return EVM_LOCAL.request('pasta',{method:'POST',data:{
   expected_hash:catalogHash,institution:task.institution,year:task.year,folder:task.folder
  }});
 }
 const form=new FormData();
 form.append('expected_hash',catalogHash);
 form.append('institution',task.institution);
 form.append('year',task.year);
 form.append('folder',task.folder);
 form.append('type',task.type);
 form.append('title',task.title);
 form.append('paths',JSON.stringify(task.items.map(item=>item.path)));
 const checksums=[];
 for(const item of task.items){
  checksums.push(await fileFingerprint(item.file));
  form.append('files[]',item.file,item.file.name);
 }
 form.append('checksums',JSON.stringify(checksums));
 return EVM_LOCAL.request('pdf',{method:'POST',form});
}
async function startAction(kind){
 if(busy)return;
 let action=null;
 try {
  if(!window.EVM_LOCAL)throw Error('API local indisponível.');
  const i=inst(),y=year();
  if(!i)throw Error('Selecione um vestibular.');
  if(kind==='folder'){
   const folder=normalizeFolder($('pdf-new-folder').value);
   if((i.folders?.[y]||[]).includes(folder))throw Error('Essa pasta já existe.');
   action={kind,institution:i.id,year:y,folder};
  }else{
   const items=validateFiles(),folder=$('pdf-folder').value;
   const customTitle=$('pdf-custom-title').value.trim();
   if(customTitle&&items.length!==1)throw Error('Use título personalizado somente para um PDF.');
   action={kind:'files',institution:i.id,year:y,folder,items,type:$('pdf-type').value,title:customTitle};
  }
  const question=kind==='folder'?'Criar esta pasta diretamente no servidor do Instituto?':
    'Enviar '+action.items.length+' PDF(s) para o servidor do Instituto?';
  if(!confirm(question))return;
  busy=true;
  $('pdf-create-folder').disabled=true;$('pdf-publish').disabled=true;
  message(kind==='folder'?'Criando pasta no servidor…':'Enviando PDF(s) ao servidor…');
  const response=await publishLocal(action);
  catalog=response.data;
  catalogHash=null;
  const persisted=await latestCatalog();
  if(kind==='files'){
   const saved=persisted.data.institutions.find(i=>i.id===action.institution)?.years?.[action.year]||[];
   const missing=action.items.filter(item=>!saved.some(doc=>doc.file===item.path&&!doc.pending));
   if(missing.length)throw Error('A API respondeu, mas não confirmou o registro de '+missing.map(x=>x.path).join(', ')+'. Use Diagnosticar acervo.');
  }
  refreshInstitutions();
  $('pdf-institution').value=action.institution;
  $('pdf-year').value=action.year;
  refreshFolders(action.folder);
  if(kind==='files'){$('pdf-files').value='';$('pdf-custom-title').value='';preview()}
  else $('pdf-new-folder').value='';
  if(kind==='files'){
   // Confirmar o catálogo realmente servido aos estudantes e os links HTTP.
   try {
    const nonce='?evm_verify='+Date.now().toString(36);
    const rawResponse=await fetch('./acervo-dados.js'+nonce,{cache:'no-store'});
    if(!rawResponse.ok)throw Error('catálogo público HTTP '+rawResponse.status);
    const raw=await rawResponse.text();
    const match=raw.match(/window\.EVM_ACERVO\s*=\s*(\{[\s\S]*\})\s*;\s*$/);
    if(!match)throw Error('formato do catálogo público inválido');
    const publicCatalog=JSON.parse(match[1]);
    const records=publicCatalog.institutions.find(i=>i.id===action.institution)?.years?.[action.year]||[];
    if(action.items.some(item=>!records.some(doc=>doc.file===item.path&&!doc.pending)))
     throw Error('o catálogo público ainda não apresenta todos os PDFs cadastrados');
    const checks=await Promise.all(action.items.map(async item=>{
     const url='./'+item.path.split('/').map(encodeURIComponent).join('/')+nonce;
     const res=await fetch(url,{method:'HEAD',cache:'no-store'});
     return res.ok&&/pdf|octet-stream/i.test(res.headers.get('content-type')||'');
    }));
    if(checks.some(ok=>!ok))throw Error('um ou mais links PDF não responderam com tipo PDF');
    message('Publicação confirmada: PDF(s), catálogo do servidor e links públicos verificados.');
   }catch(err){
    message('PDF(s) cadastrados na API, mas a leitura pública não foi confirmada: '+err.message+'. Use Diagnosticar acervo; não envie novamente sem conferir.',true);
   }
  }else message(response.message||'Publicado diretamente na hospedagem do Instituto.');
 }catch(err){message('Publicação não concluída: '+(err.message||'erro desconhecido'),true)}
 finally{
  busy=false;
  $('pdf-create-folder').disabled=false;$('pdf-publish').disabled=false;
  renderRecords();
 }
}
$('pdf-create-folder').addEventListener('click',()=>startAction('folder'));
$('pdf-publish').addEventListener('click',()=>startAction('files'));
$('pdf-refresh').addEventListener('click',async()=>{
 if(busy)return;
 const btn=$('pdf-refresh');btn.disabled=true;
 try{
  const i=$('pdf-institution').value,y=$('pdf-year').value;
  await latestCatalog();refreshInstitutions();
  $('pdf-institution').value=i;$('pdf-year').value=y;refreshFolders();
  message('Catálogo atualizado a partir dos arquivos do servidor do Instituto.');
 }catch(err){message('Não foi possível atualizar o catálogo: '+err.message,true)}
 finally{btn.disabled=false}
});
// Diagnóstico disponível somente para a sessão administrativa autenticada.
const diagnostic=element('button','secondary-btn','Diagnosticar acervo');
diagnostic.type='button';
$('pdf-refresh').insertAdjacentElement('afterend',diagnostic);
const details=element('pre','field-help');
details.style.whiteSpace='pre-wrap';
details.hidden=true;
$('pdf-status').insertAdjacentElement('afterend',details);
diagnostic.addEventListener('click',async()=>{
 if(busy)return;
 diagnostic.disabled=true;details.hidden=true;
 try{
  const i=inst();if(!i)throw Error('Selecione um vestibular.');
  const response=await EVM_LOCAL.request('diagnostico-acervo',{method:'POST',data:{
   institution:i.id,year:year(),folder:$('pdf-folder').value
  }});
  const d=response.data;
  const yes=v=>v?'OK':'FALHOU';
  const probe=p=>'criação '+yes(p.create)+', leitura '+yes(p.read)+', renomeação '+yes(p.rename)+', limpeza '+yes(p.cleanup);
  details.textContent=[
   'Catálogo: '+yes(d.catalog_readable)+' | arquivo gravável pelo PHP: '+yes(d.catalog_file_writable),
   'Pasta do catálogo: '+probe(d.catalog_directory),
   'Destino: '+d.destination,
   'Pasta existente testada: '+(d.existing_directory||'raiz do aplicativo')+(d.destination_exists?'':' (destino ainda não existe)'),
   'Pasta de destino/antecessora: '+probe(d.destination_directory),
   'PDFs cadastrados nesta pasta: '+d.registered.length,
   'Cadastrados sem arquivo legível: '+(d.missing.join(', ')||'nenhum'),
   'PDFs sem registro no catálogo: '+(d.orphans.join(', ')||'nenhum'),
   'Limites PHP: upload '+d.upload_max_filesize+' / requisição '+d.post_max_size
  ].join('\n');
  details.hidden=false;
  message('Diagnóstico do servidor concluído. Confira os resultados abaixo.');
 }catch(err){message('Diagnóstico não concluído: '+err.message,true)}
 finally{diagnostic.disabled=false}
});
$('pdf-institution').addEventListener('change',()=>{$('pdf-year').value='';refreshYears()});
$('pdf-year').addEventListener('change',()=>refreshFolders());
$('pdf-year').addEventListener('input',()=>refreshFolders());
$('pdf-folder').addEventListener('change',updateDestination);
$('pdf-files').addEventListener('change',preview);
refreshInstitutions();
latestCatalog().then(()=>refreshInstitutions()).catch(error=>message('API local indisponível: '+error.message,true));
})();
