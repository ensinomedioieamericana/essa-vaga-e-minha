/* Gestão de contas administrativas e Biblioteca, diretamente na hospedagem. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const btn=(txt,cls,fn)=>{const b=make('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b};
function message(id,text,error=false){const n=$(id);n.textContent=text;n.className='status-result '+(error?'error':'ok')}
function field(label,type,value='',max=0){
 const l=make('label','field'),s=make('span','',label),i=make('input');
 i.type=type;i.value=value;if(max)i.maxLength=max;
 l.append(s,i);return {l,i};
}
let admins=[],adminBusy=false,adminLoaded=false,operation=null;
const adminForm=$('admin-operation-form');
const adminFields=$('admin-operation-fields');
function resetAdminForm(){
 operation=null;adminFields.replaceChildren();adminForm.hidden=true;
}
function renderAdmins(){
 const list=$('admin-account-list');list.replaceChildren();
 for(const row of admins){
  const card=make('div','admin-account-row'),name=make('div','admin-account-name');
  name.append(make('strong','',row.username),make('small','',row.current?'Sua conta · sessão atual':'Administrador'));
  const masked=make('span','admin-password-mask','••••••••');masked.setAttribute('aria-label','Senha protegida');
  const change=btn('Alterar senha','secondary-btn',()=>openAdmin('password',row.username));
  const remove=btn('Excluir','pdf-delete-btn admin-danger',()=>openAdmin('delete',row.username));
  change.disabled=adminBusy;remove.disabled=adminBusy||row.current||admins.length<=1;
  if(row.current)remove.title='Não é possível excluir sua própria conta.';
  card.append(name,masked,change,remove);list.append(card);
 }
 $('admin-add').disabled=adminBusy||!adminLoaded;
 $('admin-refresh').disabled=adminBusy;
}
async function loadAdmins(){
 if(adminBusy)return;
 adminBusy=true;renderAdmins();
 try{
  const r=await EVM_LOCAL.request('administradores');
  if(!Array.isArray(r.data))throw Error('Lista de contas inválida.');
  admins=r.data;adminLoaded=true;message('admin-account-status','Contas consultadas no servidor.');
 }catch(e){adminLoaded=false;admins=[];resetAdminForm();message('admin-account-status',e.message,true)}
 finally{adminBusy=false;renderAdmins()}
}
function openAdmin(op,name=''){
 if(adminBusy||!adminLoaded)return;
 resetAdminForm();
 const username=field('Usuário','text',name,64);
 username.i.required=true;username.i.autocomplete='off';username.i.readOnly=op!=='add';
 username.i.pattern='[a-zA-Z][a-zA-Z0-9_.\\-]{2,63}';
 const own=field('Senha da sua conta administrativa','password','',512);
 own.i.required=true;own.i.autocomplete='current-password';
 let password=null,confirmation=null;
 adminFields.append(username.l);
 if(op!=='delete'){
  password=field('Nova senha (mínimo 12 caracteres)','password','',72);
  confirmation=field('Confirmar nova senha','password','',72);
  for(const f of [password,confirmation]){f.i.required=true;f.i.minLength=12;f.i.autocomplete='new-password';adminFields.append(f.l)}
 }
 adminFields.append(own.l);
 operation={op,username:username.i,own:own.i,password:password?.i,confirmation:confirmation?.i};
 $('admin-operation-title').textContent=op==='add'?'Adicionar administrador':op==='password'?'Alterar senha de '+name:'Excluir administrador '+name;
 $('admin-operation-submit').textContent=op==='delete'?'Confirmar exclusão':op==='add'?'Cadastrar administrador':'Salvar nova senha';
 $('admin-operation-submit').className=op==='delete'?'secondary-btn admin-danger':'primary-btn';
 adminForm.hidden=false;
 (op==='add'?username.i:op==='password'?password.i:own.i).focus();
}
$('admin-add').addEventListener('click',()=>openAdmin('add'));
$('admin-refresh').addEventListener('click',()=>{resetAdminForm();loadAdmins()});
$('admin-operation-cancel').addEventListener('click',()=>{if(!adminBusy)resetAdminForm()});
adminForm.addEventListener('submit',async e=>{
 e.preventDefault();if(!operation||adminBusy)return;
 const o=operation,name=o.username.value.trim(),pass=o.password?.value;
 if(!/^[a-zA-Z][a-zA-Z0-9_.-]{2,63}$/.test(name)){message('admin-account-status','Usuário inválido: utilize letras, números, ponto, hífen ou sublinhado.',true);return}
 if(o.op!=='delete'&&(pass!==o.confirmation.value||new TextEncoder().encode(pass).length>72||pass.length<12)){message('admin-account-status','Confira a confirmação e o limite da nova senha (12 caracteres a 72 bytes).',true);return}
 if(o.op==='delete'&&!confirm('Excluir a conta '+name+'? O acesso dessa conta será revogado.'))return;
 const payload={operation:o.op,username:name,current_password:o.own.value};
 if(o.op!=='delete')payload.new_password=pass;
 adminBusy=true;renderAdmins();for(const el of adminForm.querySelectorAll('input,button'))el.disabled=true;
 try{
  const r=await EVM_LOCAL.request('administradores',{method:'POST',data:payload});
  admins=r.data;resetAdminForm();message('admin-account-status',r.message||'Conta atualizada.');
  if(r.reauth){alert('Sua senha foi alterada. Entre novamente com a nova senha.');location.replace('./painel-login.html');return}
 }catch(e){message('admin-account-status',e.message,true)}
 finally{
  o.own.value='';if(o.password)o.password.value='';if(o.confirmation)o.confirmation.value='';
  delete payload.current_password;delete payload.new_password;
  adminBusy=false;for(const el of adminForm.querySelectorAll('input,button'))el.disabled=false;renderAdmins();
 }
});
let items=[],libraryHash=null,libraryBusy=false,libraryLoaded=false,dirty=false;
const libraryList=$('library-editor-list');
function libraryButtons(){
 $('library-add').disabled=libraryBusy||!libraryLoaded;
 $('library-save').disabled=libraryBusy||!libraryLoaded||!dirty;
 $('library-refresh').disabled=libraryBusy;
 for(const n of libraryList.querySelectorAll('input,select,button,textarea'))n.disabled=libraryBusy;
}
function markLibrary(){dirty=true;libraryButtons();message('library-editor-status','Alterações não publicadas. Clique em Salvar Biblioteca.')}
function renderLibrary(){
 libraryList.replaceChildren();
 $('library-editor-count').textContent=items.length+' botão(ões)';
 if(!items.length)libraryList.append(make('p','field-help','Nenhum botão cadastrado. Adicione um novo material ou tutorial.'));
 for(const [index,item] of items.entries()){
  const card=make('div','library-editor-card'),head=make('div','panel-head');
  head.append(make('h3','',item.title||'Novo botão'),btn('Excluir','secondary-btn admin-danger',()=>{
   if(libraryBusy||!confirm('Remover este botão da Biblioteca? A mudança só entra no ar após salvar.'))return;
   items.splice(index,1);markLibrary();renderLibrary();
  }));
  const grid=make('div','form-grid');
  const title=field('Nome do botão','text',item.title,120),url=field('Link (HTTPS)','url',item.url,4096),tag=field('Etiqueta / categoria','text',item.tag,40),group=make('label','field'),select=make('select');
  group.append(make('span','','Tipo de botão'),select);
  for(const [val,label] of [['material','Material ou serviço'],['tutorial','Tutorial']]){const option=make('option','',label);option.value=val;select.append(option)}select.value=item.group;
  const desc=make('label','field library-desc'),ta=make('textarea');ta.rows=2;ta.maxLength=400;ta.value=item.description;desc.append(make('span','','Descrição (opcional)'),ta);
  for(const [el,k] of [[title.i,'title'],[url.i,'url'],[tag.i,'tag'],[ta,'description'],[select,'group']])el.addEventListener('input',()=>{item[k]=el.value;markLibrary()});
  title.i.addEventListener('change',()=>{head.querySelector('h3').textContent=title.i.value||'Novo botão'});
  grid.append(title.l,group,url.l,tag.l,desc);card.append(head,grid);libraryList.append(card);
 }
 libraryButtons();
}
async function loadLibrary(force=false){
 if(libraryBusy||(!force&&libraryLoaded))return;
 if(dirty&&!confirm('Descartar alterações não publicadas da Biblioteca?'))return;
 libraryBusy=true;libraryButtons();
 try{
  const r=await EVM_LOCAL.request('biblioteca');
  if(!Array.isArray(r.data?.items)||!r.hash)throw Error('Catálogo da Biblioteca incompatível.');
  items=r.data.items;libraryHash=r.hash;libraryLoaded=true;dirty=false;renderLibrary();
  message('library-editor-status','Biblioteca consultada no servidor.');
 }catch(e){message('library-editor-status',e.message,true)}
 finally{libraryBusy=false;libraryButtons()}
}
$('library-refresh').addEventListener('click',()=>loadLibrary(true));
$('library-add').addEventListener('click',()=>{
 if(libraryBusy||items.length>=200)return;
 items.push({id:'material-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),title:'',url:'',group:'material',description:'',tag:'Material'});
 markLibrary();renderLibrary();libraryList.lastElementChild?.querySelector('input')?.focus();
});
$('library-save').addEventListener('click',async()=>{
 if(libraryBusy||!libraryHash||!dirty)return;
 for(const item of items){
  let url;try{url=new URL(item.url)}catch(_){}
  if(!item.title.trim()||!url||url.protocol!=='https:'||url.username||url.password){message('library-editor-status','Preencha o nome e um link HTTPS válido para todos os botões.',true);return}
 }
 if(!confirm('Publicar as alterações da Biblioteca e Serviços para os alunos?'))return;
 libraryBusy=true;libraryButtons();
 try{
  const r=await EVM_LOCAL.request('biblioteca',{method:'POST',data:{items,expected_hash:libraryHash}});
  items=r.data.items;libraryHash=r.hash;dirty=false;renderLibrary();
  message('library-editor-status',r.message||'Biblioteca publicada.');
 }catch(e){message('library-editor-status',e.message,true)}
 finally{libraryBusy=false;libraryButtons()}
});
document.querySelector('[data-tab="acesso"]')?.addEventListener('click',()=>{if(!adminLoaded)loadAdmins()});
document.querySelector('[data-tab="biblioteca"]')?.addEventListener('click',()=>loadLibrary());
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
renderAdmins();libraryButtons();
})();
