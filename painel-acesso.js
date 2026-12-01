/* Gerenciar senha única dos alunos diretamente na hospedagem do Instituto. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const form=$('student-password-form');
 const password=$('student-password');
 const confirmation=$('student-password-confirm');
 const toggle=$('student-password-visibility');
 const save=$('student-password-publish');
 const feedback=$('student-access-message');
 const status=$('student-access-status');
 const updated=$('student-access-updated');
 if(!form||!window.EVM_LOCAL)return;
 let serverHash=null;
 function message(value,error=false){
  feedback.textContent=value;
  feedback.classList.toggle('error',error);
  feedback.classList.toggle('ok',!error&&!!value);
 }
 function describe(config){
  status.textContent=config.configured?'Senha coletiva cadastrada no servidor':'Nenhuma senha coletiva cadastrada ainda';
  if(config.updated_at){
   const date=new Date(config.updated_at);
   const display=Number.isNaN(date.getTime())?'Data não disponível':
    date.toLocaleString('pt-BR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Sao_Paulo'});
   updated.textContent='Última alteração: '+display+(config.updated_by?' · por '+config.updated_by:'');
  }else updated.textContent='A senha coletiva ainda não foi definida.';
 }
 async function refresh(){
  save.disabled=true;
  status.textContent='Carregando senha coletiva do servidor…';
  try {
   const response=await EVM_LOCAL.request('senha');
   if(!response?.data || response.data.version!==1)throw Error('Configuração incompatível.');
   serverHash=response.hash;
   describe(response.data);
   message('');
   save.disabled=false;
  }catch(e){
   serverHash=null;
   status.textContent='Não foi possível consultar a senha coletiva';
   message(e.message,true);
  }
 }
 toggle.addEventListener('click',()=>{
  const show=password.type==='password';
  password.type=confirmation.type=show?'text':'password';
  toggle.textContent=show?'🙈 Ocultar senhas':'👁 Mostrar senhas';
  toggle.setAttribute('aria-pressed',String(show));
  toggle.setAttribute('aria-label',show?'Ocultar senhas':'Mostrar senhas');
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!serverHash){message('O servidor não confirmou a configuração da senha.',true);return}
  if(password.value===''){message('Informe uma senha para os alunos.',true);return}
  if(password.value!==confirmation.value){message('A confirmação não corresponde à nova senha.',true);return}
  if(!confirm('Alterar agora a senha coletiva exigida dos estudantes?'))return;
  save.disabled=true;save.textContent='Salvando senha…';message('');
  try{
   const response=await EVM_LOCAL.request('senha',{method:'POST',data:{
    password:password.value,expected_hash:serverHash
   }});
   password.value='';confirmation.value='';
   password.type=confirmation.type='password';
   toggle.textContent='👁 Mostrar senhas';toggle.setAttribute('aria-pressed','false');
   serverHash=null;await refresh();
   message(response.message||'Senha coletiva salva no servidor.');
  }catch(error){message(error.message||'Falha ao atualizar senha.',true)}
  finally{save.textContent='🔐 Salvar Senha';save.disabled=!serverHash}
 });
 refresh();
})();
