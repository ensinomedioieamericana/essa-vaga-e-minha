/* Editor visual do Instituto. Publicações autorizadas pela API PHP na própria hospedagem. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const clone=x=>JSON.parse(JSON.stringify(x));
const DRAFT_KEY='evm-gestao-rascunho-v1';
// Versões anteriores do PHP convertiam mapas JSON vazios em listas [].
function normalizeManagement(data){
 const d=clone(data);
 const map=value=>Array.isArray(value)&&value.length===0?{}:value;
 for(const key of ['notes','cutoffBadges'])if(d[key]!==undefined)d[key]=map(d[key]);
 if(d.notes&&typeof d.notes==='object'&&!Array.isArray(d.notes)){
  for(const n of Object.values(d.notes)){
   if(!n||typeof n!=='object')continue;
   for(const key of ['denominador','fontes'])if(n[key]!==undefined)n[key]=map(n[key]);
   for(const course of n.carreiras||[])if(course.notas!==undefined)course.notas=map(course.notas);
  }
 }
 return d;
}
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
 return value;
}
const sameManagement=(a,b)=>JSON.stringify(canonical(normalizeManagement(a)))===JSON.stringify(canonical(normalizeManagement(b)));
let base=normalizeManagement(window.EVM_GESTAO||{});
const sourceNotes={USP:window.USP_NOTAS,UNESP:window.UNESP_NOTAS,UNICAMP:window.UNICAMP_NOTAS};
const institutions=['unicamp','usp','enem','unesp'];
const names={unicamp:'UNICAMP',usp:'USP',enem:'ENEM',unesp:'UNESP'};
const routes=['notas','calendario','olimpiadas','provas','biblioteca','inicio'];
const normalize=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
let state=clone(base),calendarUni='unicamp',noteUni='UNICAMP',noteYear=null,notesSearch='';
let draftFound=false;
try{const saved=JSON.parse(localStorage.getItem(DRAFT_KEY));if(saved&&saved.version===1){state=normalizeManagement(saved);draftFound=true}}catch{}
if(!Array.isArray(state.olympiads))state.olympiads=clone(base.olympiads||[]);
if(!Number.isInteger(state.olympiadYear))state.olympiadYear=base.olympiadYear||2027;
if(!state.calendar||!Array.isArray(state.events)||!Array.isArray(state.notices)||!state.notes||Array.isArray(state.notes)){
 alert('Os dados de gestão ainda não estão disponíveis. Recarregue esta página.');return;
}
// Atualizacoes de rascunhos antigos: aproveitar os selos publicados.
if(!state.cutoffBadges||typeof state.cutoffBadges!=='object')state.cutoffBadges=clone(base.cutoffBadges||{});
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x}
function opt(value,title){const x=el('option','',title);x.value=value;return x}
function field(label,value,attrs={}){
 const lab=el('label','field');lab.append(el('span','',label));
 const input=el(attrs.tag||'input');
 if(attrs.type)input.type=attrs.type;
 if(attrs.maxLength)input.maxLength=attrs.maxLength;
 input.value=value==null?'':value;
 if(attrs.placeholder)input.placeholder=attrs.placeholder;
 lab.append(input);return {lab,input};
}
function status(msg,error=false){const x=$('publish-result');x.textContent=msg;x.className=error?'error':'ok'}
function markDirty(){
 try{localStorage.setItem(DRAFT_KEY,JSON.stringify(state))}catch{}
 const x=$('save-status');x.textContent='Rascunho salvo neste navegador • ainda não publicado';x.classList.add('dirty');
}
function selectedTab(name){
 document.querySelectorAll('.tab').forEach(b=>{
  const active=b.dataset.tab===name;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));
 });
 for(const nameKey of ['calendario','olimpiadas','notas','novidades','acervo','biblioteca','acesso'])$('tab-'+nameKey).hidden=nameKey!==name;
 $('publish').hidden=name==='acervo'||name==='acesso'||name==='biblioteca';
}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>selectedTab(b.dataset.tab)));

// CALENDÁRIO
const calendarSelect=$('calendar-uni');
for(const id of institutions)calendarSelect.append(opt(id,names[id]));
calendarSelect.addEventListener('change',()=>{calendarUni=calendarSelect.value;renderCalendar()});
function calendarRecord(){return state.calendar.find(x=>x.id===calendarUni)}
function renderCalendar(){
 const record=calendarRecord();if(!record)return;
 $('cal-sort').value=record.sortDate||'';
 $('cal-note-title').value=record.noteTitle||'';
 $('cal-notes').value=(record.notes||[]).join('\n');
 const list=$('calendar-details');list.replaceChildren();
 (record.details||[]).forEach((detail,index)=>{
  const row=el('div','calendar-detail-row');
  const name=el('input');name.value=detail.label||'';name.placeholder='Nome da etapa';name.setAttribute('aria-label','Nome da etapa '+(index+1));
  const value=el('input');value.value=detail.text||'';value.placeholder='Data ou descrição';value.setAttribute('aria-label','Valor da etapa '+(index+1));
  const label=el('label');const checked=el('input');checked.type='checkbox';checked.checked=!!detail.principal;label.append(checked,el('span','','Destaque'));
  name.addEventListener('input',()=>{detail.label=name.value;markDirty()});
  value.addEventListener('input',()=>{detail.text=value.value;markDirty()});
  checked.addEventListener('change',()=>{detail.principal=checked.checked;markDirty()});
  row.append(name,value,label);list.append(row);
 });
}
$('cal-sort').addEventListener('change',()=>{calendarRecord().sortDate=$('cal-sort').value;markDirty()});
$('cal-note-title').addEventListener('input',()=>{calendarRecord().noteTitle=$('cal-note-title').value;markDirty()});
$('cal-notes').addEventListener('input',()=>{
 calendarRecord().notes=$('cal-notes').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);markDirty()
});
function renderEvents(){
 const list=$('event-list');list.replaceChildren();
 state.events.forEach((entry,i)=>{
  const row=el('div','event-row');
  const date=el('input');date.type='date';date.value=entry.date||'';date.dataset.eventField='date';date.setAttribute('aria-label','Data do evento '+(i+1));
  const uni=el('select');uni.setAttribute('aria-label','Instituição do evento '+(i+1));
  for(const id of institutions)uni.append(opt(id,names[id]));
  uni.value=entry.uni||'unicamp';
  const detail=el('input');detail.value=entry.detail||'';detail.placeholder='Ex.: 1ª fase';detail.dataset.eventField='detail';detail.setAttribute('aria-label','Descrição do evento '+(i+1));
  const del=el('button','delete-btn','×');del.type='button';del.title='Excluir evento';del.setAttribute('aria-label','Excluir evento '+(i+1));
  date.addEventListener('change',()=>{entry.date=date.value;markDirty()});
  uni.addEventListener('change',()=>{entry.uni=uni.value;entry.name=names[uni.value];markDirty()});
  detail.addEventListener('input',()=>{entry.detail=detail.value;markDirty()});
  del.addEventListener('click',()=>{state.events.splice(i,1);markDirty();renderEvents()});
  row.append(date,uni,detail,del);list.append(row);
 });
}
$('add-event').addEventListener('click',()=>{state.events.push({date:'',name:'UNICAMP',detail:'',uni:'unicamp'});markDirty();renderEvents()});

// NOTAS DE CORTE
function currentNotes(){return state.notes[noteUni]||sourceNotes[noteUni]}
function editableNotes(){if(!state.notes[noteUni])state.notes[noteUni]=clone(sourceNotes[noteUni]);return state.notes[noteUni]}
function selectedYear(){return Number($('notes-year').value)||noteYear}
function defaultBadge(uni){
 const years=sourceNotes[uni]?.anos||[];
 const latest=years.length?Math.max(...years):2027;
 return {enabled:uni==='UNICAMP'||(uni==='USP'&&latest>=2027),text:'Atualização '+latest};
}
function badgeRecord(){
 if(!state.cutoffBadges||typeof state.cutoffBadges!=='object')state.cutoffBadges={};
 if(!state.cutoffBadges[noteUni])state.cutoffBadges[noteUni]=clone(base.cutoffBadges?.[noteUni]||defaultBadge(noteUni));
 return state.cutoffBadges[noteUni];
}
function renderBadgePreview(){
 const record=badgeRecord();
 $('notes-badge-preview').textContent='✦ '+(String(record.text||'').trim()||'Texto do selo');
 $('notes-badge-preview').hidden=!record.enabled;
 $('notes-badge-hidden-note').hidden=!!record.enabled;
}
function renderBadgeControls(){
 const record=badgeRecord();
 $('notes-badge-university').textContent=noteUni;
 $('notes-badge-enabled').checked=!!record.enabled;
 $('notes-badge-text').value=String(record.text||'');
 renderBadgePreview();
}
$('notes-badge-enabled').addEventListener('change',()=>{
 badgeRecord().enabled=$('notes-badge-enabled').checked;
 markDirty();renderBadgePreview();
});
$('notes-badge-text').addEventListener('input',()=>{
 badgeRecord().text=$('notes-badge-text').value;
 markDirty();renderBadgePreview();
});
function denominator(d,year){
 if(d.denominador?.[year]!=null)return Number(d.denominador[year]);
 return noteUni==='UNICAMP'?(Number(year)===2020?90:72):90;
}
function renderYears(preferred){
 const d=currentNotes();
 const years=[...new Set(d.anos.map(Number))].sort((a,b)=>b-a);
 const sel=$('notes-year');sel.replaceChildren();
 years.forEach(y=>sel.append(opt(String(y),String(y))));
 const n=years.includes(Number(preferred))?Number(preferred):years[0];
 noteYear=n;sel.value=String(n);
 renderNoteMeta();renderNoteRows();
}
function renderNoteMeta(){
 const d=currentNotes(),year=selectedYear();
 $('notes-max').value=denominator(d,year);
 $('notes-source').value=String(d.fontes?.[year]||'');
 $('note-year-heading').textContent='Acertos '+year;
 renderBadgeControls();
}
$('notes-uni').addEventListener('change',()=>{noteUni=$('notes-uni').value;notesSearch='';$('notes-search').value='';renderYears()});
$('notes-year').addEventListener('change',()=>{noteYear=selectedYear();renderNoteMeta();renderNoteRows()});
$('notes-add-year-btn').addEventListener('click',()=>{
 const year=Number($('notes-add-year').value),d=currentNotes();
 if(!Number.isInteger(year)||year<2020||year>2100){status('Informe um ano válido entre 2020 e 2100.',true);return}
 if(d.anos.includes(year)){renderYears(year);status('Esse ano já estava cadastrado.');return}
 const n=editableNotes();n.anos.push(year);n.anos.sort((a,b)=>a-b);
 for(const c of n.carreiras)c.notas[year]=null;
 if(!n.denominador)n.denominador={};
 // O total é configurável na tela; é preciso conferi-lo no documento oficial.
 n.denominador[year]=denominator(d,Math.max(...d.anos));
 if(!n.fontes)n.fontes={};
 n.fontes[year]='';
 markDirty();renderYears(year);$('notes-add-year').value='';
 status('Ano '+year+' adicionado ao rascunho. Confira o total de questões, a fonte e a modalidade antes de importar notas.');
});
$('notes-max').addEventListener('change',()=>{
 const n=Number($('notes-max').value);
 if(!Number.isInteger(n)||n<1||n>200){status('O total de questões deve estar entre 1 e 200.',true);renderNoteMeta();return}
 const d=editableNotes();if(!d.denominador)d.denominador={};
 d.denominador[selectedYear()]=n;markDirty();renderNoteRows();
});
$('notes-source').addEventListener('input',()=>{
 const d=editableNotes();if(!d.fontes)d.fontes={};
 d.fontes[selectedYear()]=$('notes-source').value;markDirty();
});
$('notes-search').addEventListener('input',()=>{notesSearch=$('notes-search').value;renderNoteRows()});
function renderNoteRows(){
 const d=currentNotes(),year=selectedYear(),max=denominator(d,year),list=$('notes-tbody');
 list.replaceChildren();
 const matching=d.carreiras.map((x,i)=>({x,i})).filter(({x})=>normalize(x.curso).includes(normalize(notesSearch)));
 for(const {x,i} of matching){
  const tr=el('tr'),name=el('td'),v=el('td');
  name.append(el('strong','',x.curso));
  const input=el('input');input.type='number';input.min=0;input.max=max;input.step=1;
  input.value=x.notas?.[year]==null?'':String(x.notas[year]);
  input.setAttribute('aria-label',year+' — '+x.curso);
  input.addEventListener('change',()=>{
   const num=input.value.trim()===''?null:Number(input.value);
   if(num!==null&&(!Number.isInteger(num)||num<0||num>denominator(currentNotes(),year))){
    status('Nota inválida para '+x.curso+'. Use um valor inteiro de 0 a '+max+'.',true);
    input.value=x.notas?.[year]==null?'':String(x.notas[year]);return;
   }
   const notes=editableNotes();notes.carreiras[i].notas[year]=num;markDirty();
  });
  v.append(input);tr.append(name,v);list.append(tr);
 }
 $('notes-count').textContent=matching.length+' de '+d.carreiras.length+' cursos';
}
$('notes-add-course-btn').addEventListener('click',()=>{
 const name=$('notes-add-course').value.trim();
 if(name.length<3){status('Digite o nome completo do curso.',true);return}
 if(currentNotes().carreiras.some(c=>normalize(c.curso)===normalize(name))){status('Esse curso já está na lista.',true);return}
 const d=editableNotes();const notas=Object.fromEntries(d.anos.map(y=>[y,null]));
 d.carreiras.push({id:'editor-'+noteUni.toLowerCase()+'-'+normalize(name),curso:name,notas,observacao:'Curso acrescentado pelo Painel do Desenvolvedor; verificar equivalência histórica.'});
 $('notes-add-course').value='';notesSearch=name;$('notes-search').value=name;
 markDirty();renderNoteRows();status('Curso adicionado. Preencha a nota correspondente ao ano selecionado.');
});
$('notes-file').addEventListener('change',async()=>{
 const file=$('notes-file').files[0];if(!file)return;
 if(file.size>2*1024*1024){status('Arquivo muito grande. Utilize um CSV de até 2 MB.',true);return}
 try{$('notes-csv').value=(await file.text()).replace(/^\uFEFF/,'');status('CSV carregado. Clique em “Aplicar dados da lista” para importar.')}catch{status('Não foi possível ler o arquivo.',true)}
});
function parseCSVRow(line){
 const sep=line.includes(';')?';':line.includes('\t')?'\t':',';
 const cells=[];let out='',quoted=false;
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(ch==='"'&&line[i+1]==='"'&&quoted){out+='"';i++;continue}
  if(ch==='"'){quoted=!quoted;continue}
  if(ch===sep&&!quoted){cells.push(out.trim());out='';continue}
  out+=ch;
 }
 cells.push(out.trim());
 return cells;
}
$('notes-import').addEventListener('click',()=>{
 const text=$('notes-csv').value.replace(/^\uFEFF/,'');
 const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const max=denominator(currentNotes(),selectedYear());
 const imported=[],unknown=[],invalid=[],seen=new Set();
 for(const line of lines){
  const cells=parseCSVRow(line);const title=cells[0]?.trim(),raw=cells[1]?.trim();
  if(!title||!raw){invalid.push(line);continue}
  if(normalize(title)==='curso'&&(/^(nota|[12][0-9]{3})/i.test(raw)))continue;
  const value=Number(raw);
  if(!Number.isInteger(value)||value<0||value>max){invalid.push(title+': '+raw);continue}
  const key=normalize(title);
  if(seen.has(key)){invalid.push('Curso repetido: '+title);continue}
  seen.add(key);imported.push({title,key,value});
 }
 if(invalid.length){status('Importação cancelada: revise '+invalid.length+' linha(s), por exemplo: '+invalid.slice(0,3).join(' | '),true);return}
 if(!imported.length){status('Nenhuma nota válida encontrada. Use o formato Curso;Acertos.',true);return}
 const d=currentNotes(),keys=new Set(d.carreiras.map(x=>normalize(x.curso)));
 imported.forEach(x=>{if(!keys.has(x.key))unknown.push(x)});
 if(unknown.length&&!$('notes-create-missing').checked){
  status('Importação cancelada: '+unknown.length+' curso(s) não correspondem ao histórico: '+unknown.slice(0,6).map(x=>x.title).join(', ')+'. Corrija os nomes ou marque a opção de cadastrar cursos novos.',true);
  return;
 }
 if(!confirm('Importar '+imported.length+' notas de '+selectedYear()+' para '+noteUni+'? Os demais anos serão preservados.'))return;
 const current=editableNotes(),lookup=new Map(current.carreiras.map(x=>[normalize(x.curso),x]));
 for(const r of imported){
  let c=lookup.get(r.key);
  if(!c){
   const notas=Object.fromEntries(current.anos.map(y=>[y,null]));
   c={id:'editor-'+noteUni.toLowerCase()+'-'+r.key,curso:r.title,notas,observacao:'Curso incluído pelo Painel do Desenvolvedor; confirmar equivalência histórica.'};
   current.carreiras.push(c);lookup.set(r.key,c);
  }
  c.notas[selectedYear()]=r.value;
 }
 markDirty();renderNoteRows();
 status('Importados '+imported.length+' registros de '+noteUni+' '+selectedYear()+'. '+unknown.length+' curso(s) novos. Confira os valores antes de publicar.');
});

// NOVIDADES
function renderNews(){
 const list=$('news-list');list.replaceChildren();
 state.notices.forEach((n,i)=>{
  const entry=el('article','news-entry');
  const head=el('div','news-entry-head');head.append(el('strong','',n.title||'Novo comunicado'));
  const actions=el('div','news-entry-actions');
  for(const [symbol,dir] of [['↑',-1],['↓',1]]){
   const btn=el('button','order-btn',symbol);btn.type='button';btn.disabled=i+dir<0||i+dir>=state.notices.length;
   btn.title=dir===-1?'Mover para cima':'Mover para baixo';
   btn.addEventListener('click',()=>{const other=state.notices[i+dir];state.notices[i+dir]=state.notices[i];state.notices[i]=other;markDirty();renderNews()});
   actions.append(btn);
  }
  const del=el('button','delete-btn','×');del.type='button';del.title='Excluir novidade';
  del.addEventListener('click',()=>{if(!confirm('Excluir esta novidade do rascunho?'))return;state.notices.splice(i,1);markDirty();renderNews()});
  actions.append(del);head.append(actions);
  const grid=el('div','news-form');
  const fields=[
   ['label','Chamada / selo','JÁ SAIU!'],['date','Data da publicação (dd/mm/aaaa)','12/11/2026'],
   ['title','Título da novidade','NOTAS DE CORTE DA UNICAMP 2027'],['action','Texto do botão','Clique aqui e confira'],
   ['description','Descrição','Texto do comunicado']
  ];
  for(const [key,label,placeholder] of fields){
   const f=field(label,n[key]||'',{placeholder,tag:key==='description'?'textarea':'input'});
   if(key==='description')f.lab.classList.add('wide');
   f.input.addEventListener('input',()=>{n[key]=f.input.value;markDirty();if(key==='title')head.firstChild.textContent=f.input.value||'Novo comunicado'});
   grid.append(f.lab);
  }
  const route=el('label','field');route.append(el('span','','Destino do botão'));
  const routeSel=el('select');
  for(const r of routes)routeSel.append(opt(r,({notas:'Notas de corte',calendario:'Calendário',provas:'Banco de provas',biblioteca:'Biblioteca e Serviços',olimpiadas:'Olimpíadas Acadêmicas',inicio:'Página inicial'})[r]));
  routeSel.value=n.route==='recursos'?'biblioteca':(n.route||'notas');
  routeSel.addEventListener('change',()=>{n.route=routeSel.value;markDirty()});route.append(routeSel);grid.append(route);
  const directLink=field('Link direto (opcional; sobrepõe o destino da seção)',n.url||'',{placeholder:'./acervo.html?prova=enem&ano=2026'});
  directLink.lab.classList.add('wide');
  directLink.input.addEventListener('input',()=>{n.url=directLink.input.value.trim();markDirty()});
  grid.append(directLink.lab);
  const uni=el('label','field');uni.append(el('span','','Universidade (quando destino é Notas)'));
  const uniSel=el('select');uniSel.append(opt('','Não selecionar automaticamente'));
  for(const u of ['UNICAMP','USP','UNESP'])uniSel.append(opt(u,u));
  uniSel.value=n.university||'';
  uniSel.addEventListener('change',()=>{n.university=uniSel.value;markDirty()});uni.append(uniSel);grid.append(uni);
  const featured=el('label','check-field');const check=el('input');check.type='checkbox';check.checked=!!n.featured;
  check.addEventListener('change',()=>{n.featured=check.checked;markDirty()});
  featured.append(check,el('span','','Dar destaque a este aviso'));grid.append(featured);
  entry.append(head,grid);list.append(entry);
 });
 if(!state.notices.length)list.append(el('p','field-help','Nenhum aviso cadastrado. Clique em “+ Nova novidade” para começar.'));
}
$('news-add').addEventListener('click',()=>{
 state.notices.unshift({id:'aviso-'+Date.now(),label:'NOVIDADE',date:'',title:'',description:'',action:'Saiba mais',route:'notas',url:'',university:'',featured:false});
 markDirty();renderNews();
});

// OLIMPÍADAS ACADÊMICAS
let olympiadSelected=state.olympiads[0]?.id||'';
const olympiadSelect=$('olympiad-editor-select');
const olympiadFields=$('olympiad-editor-fields');
const olympiadModes=[
 ['a-confirmar','A confirmar'],
 ['coordenacao','Inscreva-se na Coordenação'],
 ['link','Link de inscrição (externo)']
];
const olympiadResults=[
 ['a-confirmar','A confirmar'],
 ['aguardando','Aguardando divulgação'],
 ['divulgado','Divulgado']
];
function createSelect(label,selected,items,callback){
 const lab=el('label','field');lab.append(el('span','',label));
 const select=el('select');
 for(const [value,title] of items)select.append(opt(value,title));
 select.value=selected;select.addEventListener('change',()=>callback(select.value));
 lab.append(select);return {lab,input:select};
}
function olympiadInput(parent,record,key,label,attrs={}){
 const f=field(label,record[key]||'',attrs);
 if(attrs.wide)f.lab.classList.add('wide');
 f.input.addEventListener('input',()=>{
  record[key]=f.input.value;
  if(key==='name'){const option=Array.from(olympiadSelect.options).find(x=>x.value===record.id);if(option)option.textContent=record.name||'Nova olimpíada'}
  markDirty();
 });
 parent.append(f.lab);return f.input;
}
function renderOlympiadEditor(){
 const list=state.olympiads||[];
 olympiadSelect.replaceChildren();
 for(const item of list)olympiadSelect.append(opt(item.id,item.name||'Nova olimpíada'));
 if(!list.some(x=>x.id===olympiadSelected))olympiadSelected=list[0]?.id||'';
 olympiadSelect.value=olympiadSelected;
 $('olympiad-editor-year').value=String(state.olympiadYear||2027);
 olympiadFields.replaceChildren();
 const record=list.find(x=>x.id===olympiadSelected);
 if(!record){olympiadFields.append(el('p','field-help','Nenhuma olimpíada cadastrada. Clique em “+ Nova olimpíada”.'));return}
 const top=el('div','olympiad-admin-record-head');
 top.append(el('h3','','Informações da olimpíada'));
 const remove=el('button','secondary-btn','Excluir olimpíada');remove.type='button';
 remove.addEventListener('click',()=>{
  if(!confirm('Excluir '+record.name+' do calendário de Olimpíadas?'))return;
  state.olympiads=state.olympiads.filter(x=>x.id!==record.id);
  olympiadSelected=state.olympiads[0]?.id||'';
  markDirty();renderOlympiadEditor()
 });
 top.append(remove);olympiadFields.append(top);
 const info=el('div','form-grid olympiad-editor-grid');
 olympiadInput(info,record,'name','Nome da olimpíada',{wide:true,placeholder:'Ex.: OBA — Olimpíada Brasileira de Astronomia'});
 olympiadInput(info,record,'area','Área do conhecimento',{placeholder:'Matemática, Ciências da Natureza...'});
 olympiadInput(info,record,'format','Formato da prova',{placeholder:'Presencial, on-line, híbrido, a confirmar...'});
 olympiadFields.append(info);

 const stageHead=el('div','olympiad-admin-record-head');
 stageHead.append(el('h3','','Etapas e datas das provas'));
 const add=el('button','secondary-btn','+ Adicionar etapa');add.type='button';
 stageHead.append(add);olympiadFields.append(stageHead);
 const phases=el('div','olympiad-admin-phases');olympiadFields.append(phases);
 const drawPhases=()=>{
  phases.replaceChildren();
  for(const [i,phase] of (record.phases||[]).entries()){
   const row=el('div','olympiad-admin-phase');
   const label=field('Etapa / fase',phase.label||'',{placeholder:'1ª fase, 2ª fase ou prova única'});
   label.input.addEventListener('input',()=>{phase.label=label.input.value;markDirty()});
   const date=field('Data da prova',phase.date||'',{type:'date'});
   date.input.addEventListener('input',()=>{phase.date=date.input.value;markDirty()});
   const removePhase=el('button','secondary-btn','Remover');removePhase.type='button';
   removePhase.addEventListener('click',()=>{record.phases.splice(i,1);markDirty();drawPhases()});
   row.append(label.lab,date.lab,removePhase);phases.append(row);
  }
  if(!record.phases?.length)phases.append(el('p','field-help','Nenhuma etapa informada. O aplicativo mostrará “A confirmar”. Adicione apenas as fases que se aplicam a esta olimpíada.'));
  add.disabled=(record.phases||[]).length>=3;
 };
 add.addEventListener('click',()=>{
  if(!Array.isArray(record.phases))record.phases=[];
  if(record.phases.length>=3)return;
  const defaults=['1ª fase','2ª fase','3ª fase'];
  record.phases.push({label:defaults[record.phases.length],date:''});
  markDirty();drawPhases()
 });
 drawPhases();

 olympiadFields.append(el('h3','olympiad-admin-subtitle','Inscrições'));
 const enroll=el('div','form-grid olympiad-editor-grid');
 olympiadInput(enroll,record,'registrationStart','Início das inscrições',{type:'date'});
 olympiadInput(enroll,record,'registrationEnd','Fim das inscrições',{type:'date'});
 const mode=createSelect('Como se inscrever',record.registrationMode||'a-confirmar',olympiadModes,value=>{
  record.registrationMode=value;
  urlField.lab.hidden=value!=='link';markDirty()
 });
 enroll.append(mode.lab);
 const urlField=field('Link de inscrição (HTTPS)',record.registrationUrl||'',{placeholder:'https://...'});
 urlField.input.type='url';
 urlField.input.addEventListener('input',()=>{record.registrationUrl=urlField.input.value;markDirty()});
 urlField.lab.hidden=record.registrationMode!=='link';enroll.append(urlField.lab);
 olympiadFields.append(enroll);

 olympiadFields.append(el('h3','olympiad-admin-subtitle','Resultados'));
 const result=el('div','form-grid olympiad-editor-grid');
 const status=createSelect('Situação do resultado',record.resultStatus||'a-confirmar',olympiadResults,value=>{
  record.resultStatus=value;markDirty()
 });
 result.append(status.lab);
 olympiadInput(result,record,'resultDate','Data prevista do resultado',{type:'date'});
 const resLink=olympiadInput(result,record,'resultUrl','Link do resultado (se houver)',{placeholder:'https://...',wide:true});
 resLink.type='url';
 olympiadFields.append(result);
}
olympiadSelect.addEventListener('change',()=>{olympiadSelected=olympiadSelect.value;renderOlympiadEditor()});
$('olympiad-editor-year').addEventListener('input',e=>{state.olympiadYear=Number(e.target.value);markDirty()});
$('olympiad-editor-add').addEventListener('click',()=>{
 const id='olimpiada-'+Date.now().toString(36);
 state.olympiads.push({id,name:'Nova olimpíada',area:'Outras',format:'A confirmar',phases:[],registrationStart:'',registrationEnd:'',registrationMode:'a-confirmar',registrationUrl:'',resultStatus:'a-confirmar',resultDate:'',resultUrl:''});
 olympiadSelected=id;markDirty();renderOlympiadEditor();
 const first=olympiadFields.querySelector('input');if(first){first.focus();first.select()}
});

// PUBLICAÇÃO
function validate(){
 if(state.version!==1||state.calendar.length!==4)return 'Os quatro calendários precisam estar cadastrados.';
 const ids=state.calendar.map(x=>x.id);
 if(institutions.some(id=>!ids.includes(id))||new Set(ids).size!==4)return 'Há instituições ausentes ou duplicadas no calendário.';
 for(const c of state.calendar){
  if(!/^\d{4}-\d\d-\d\d$/.test(c.sortDate||''))return 'Informe a primeira data de prova de '+c.name+'.';
  for(const detail of c.details||[])if(!detail.label?.trim()||!detail.text?.trim())return 'Complete todas as etapas do calendário da '+c.name+'.';
 }
 for(const e of state.events)if(!/^\d{4}-\d\d-\d\d$/.test(e.date||'')||!institutions.includes(e.uni)||!e.detail?.trim())return 'Complete as datas e descrições de todos os eventos da página inicial.';
 for(const n of state.notices){
  if(!n.title?.trim()||!(routes.includes(n.route)||n.route==='recursos'))return 'Complete o título e o destino dos comunicados.';
  if(n.url&&!( /^\.\/acervo\.html\?[a-z0-9_=%&-]+$/i.test(n.url)||/^https:\/\/[a-z0-9.-]+(?:[/?#][^\s]*)?$/i.test(n.url) ))
   return 'O link direto da novidade deve começar com HTTPS ou ./acervo.html? e ser válido.';
 }
 if(!Number.isInteger(state.olympiadYear)||state.olympiadYear<2027||state.olympiadYear>2099)return 'Informe um ano válido para o calendário de Olimpíadas.';
 if(!Array.isArray(state.olympiads)||state.olympiads.length===0)return 'Cadastre pelo menos uma olimpíada.';
 const olympiadIds=new Set();
 const dateOK=s=>!s||/^\d{4}-\d{2}-\d{2}$/.test(s);
 const urlOK=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!!u.hostname}catch{return false}};
 for(const o of state.olympiads){
  if(!o.id||olympiadIds.has(o.id))return 'Há IDs de olimpíadas repetidos.';
  olympiadIds.add(o.id);
  if(!o.name?.trim()||!o.area?.trim())return 'Complete nome e área de todas as olimpíadas.';
  if(!Array.isArray(o.phases)||o.phases.length>3)return 'Uma olimpíada tem uma lista de fases inválida.';
  if(o.phases.some(p=>!p.label?.trim()||!dateOK(p.date)))return 'Confira os nomes e as datas das fases de '+o.name+'.';
  if(!dateOK(o.registrationStart)||!dateOK(o.registrationEnd)||!dateOK(o.resultDate))return 'Uma data informada não é válida em '+o.name+'.';
  if(o.registrationStart&&o.registrationEnd&&o.registrationStart>o.registrationEnd)return 'O início das inscrições não pode ser posterior ao fim em '+o.name+'.';
  if(!['a-confirmar','coordenacao','link'].includes(o.registrationMode))return 'Tipo de inscrição não reconhecido em '+o.name+'.';
  if(o.registrationMode==='link'&&!urlOK(o.registrationUrl))return 'Informe o link HTTPS de inscrição em '+o.name+'.';
  if(o.resultUrl&&!urlOK(o.resultUrl))return 'Informe um link HTTPS para o resultado de '+o.name+'.';
  if(!['a-confirmar','aguardando','divulgado'].includes(o.resultStatus))return 'Situação do resultado inválida em '+o.name+'.';
 }
 for(const uni of ['USP','UNESP','UNICAMP']){
  const badge=state.cutoffBadges?.[uni];
  if(!badge)continue;
  if(typeof badge.enabled!=='boolean'||typeof badge.text!=='string'||badge.text.length>60)
   return 'Confira a configuração do selo de '+uni+'.';
  if(badge.enabled&&!badge.text.trim())
   return 'Informe o texto do selo de '+uni+' ou desative sua exibição.';
 }
 for(const [uni,data] of Object.entries(state.notes)){
  if(!sourceNotes[uni]||!Array.isArray(data.carreiras)||!Array.isArray(data.anos))return 'Dados inválidos de '+uni;
  const years=new Set(data.anos.map(Number));
  if(years.size!==data.anos.length)return 'Anos repetidos nas notas de '+uni;
  for(const course of data.carreiras){
   if(!course.curso?.trim())return 'Há um curso sem nome em '+uni;
   for(const y of years){
    const v=course.notas?.[y],max=data.denominador?.[y]??(uni==='UNICAMP'?(y===2020?90:72):90);
    if(v!=null&&(!Number.isInteger(v)||v<0||v>Number(max)))return 'Valor fora do limite em '+course.curso+' ('+y+').';
   }
  }
 }
 return '';
}
function publishedFile(){
 return '/* Dados públicos editados no Painel do Desenvolvedor. Nunca incluir senhas, RAs ou dados pessoais. */\nwindow.EVM_GESTAO = '+JSON.stringify(state,null,2)+';\n';
}
// Publicação no próprio servidor do Instituto (sem GitHub).
let publishedHash=null;
let publishedMismatch=false;
async function verifyServerData(){
 const remote=await EVM_LOCAL.request('gestao');
 if(!remote?.data||!sameManagement(remote.data,base)){
  publishedMismatch=true;
  status('O arquivo no servidor está diferente do conteúdo carregado. Atualize esta página antes de editar ou publicar.',true);
 }else{
  publishedHash=remote.hash;
  publishedMismatch=false;
 }
}
verifyServerData().catch(error=>status('Não foi possível consultar a API local: '+error.message,true));
$('publish-direct').addEventListener('click',async()=>{
 const error=validate();
 if(error){status('Não foi possível publicar: '+error,true);return}
 if(sameManagement(state,base)){status('Não há alterações novas para publicar.');return}
 if(publishedMismatch){status('O conteúdo foi alterado no servidor. Recarregue a página antes de publicar.',true);return}
 if(!publishedHash){status('A API local não está configurada ou ainda não respondeu. Consulte o Felipe.',true);return}
 const btn=$('publish-direct');btn.disabled=true;btn.textContent='Salvando no servidor…';
 try{
  const result=await EVM_LOCAL.request('gestao',{method:'POST',data:{
   data:state,expected_hash:publishedHash
  }});
  base=clone(state);
  publishedHash=null;
  try{localStorage.removeItem(DRAFT_KEY)}catch{}
  $('save-status').textContent='Conteúdo salvo no servidor do Instituto';$('save-status').classList.remove('dirty');
  status(result.message||'Alterações publicadas diretamente no site do Instituto.');
  await verifyServerData();
 }catch(err){
  status('Não foi possível salvar no servidor: '+err.message+'. Seu rascunho foi preservado.',true);
 }finally{
  btn.disabled=false;btn.textContent='✓ Salvar e publicar';
 }
});
$('download').addEventListener('click',()=>{
 const err=validate();if(err){status('Não foi possível gerar o arquivo: '+err,true);return}
 const file=publishedFile();
 const url=URL.createObjectURL(new Blob([file],{type:'text/javascript;charset=utf-8'}));
 const a=el('a');a.href=url;a.download='gestao-dados.js';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),3000);
 status('Cópia de segurança gerada. O download não altera os dados no servidor do Instituto.');
});
$('discard').addEventListener('click',()=>{
 if(!confirm('Descartar as alterações deste navegador e voltar aos dados publicados?'))return;
 try{localStorage.removeItem(DRAFT_KEY)}catch{}
 state=clone(base);calendarUni='unicamp';noteUni='UNICAMP';noteYear=null;
 calendarSelect.value=calendarUni;$('notes-uni').value=noteUni;$('notes-search').value='';
 renderCalendar();renderEvents();renderYears();renderNews();olympiadSelected=state.olympiads[0]?.id||'';renderOlympiadEditor();
 $('save-status').textContent='Conteúdo publicado carregado';$('save-status').classList.remove('dirty');
 status('Rascunho local descartado. Dados da versão publicada restaurados.');
});
renderCalendar();renderEvents();renderYears();renderNews();renderOlympiadEditor();
if(draftFound){$('save-status').textContent='Rascunho anterior recuperado deste navegador';$('save-status').classList.add('dirty')}
})();