/* Controle de acesso coletivo no navegador, sem contas individuais.
   Não constitui proteção dos arquivos públicos no servidor. */
(() => {
  'use strict';
  const KEY='evm-acesso-coletivo-v1';
  const RETURN_KEY='evm-retorno-rolagem-v1';
  const FILE='./acesso-alunos.json';
  const CHECK_INTERVAL=5*60*1000;
  const RETRY_INTERVAL=30*1000;
  let lastCheck=0,lastAttempt=0,running=false,leaving=false,verified=false,disabled=false;

  function readSession(){
    try{
      const session=JSON.parse(localStorage.getItem(KEY));
      return session&&session.version===1&&typeof session.hash==='string'&&
        /^[0-9a-f]{64}$/i.test(session.hash)?session:null;
    }catch(_){return null}
  }
  function clearSession(){
    try{localStorage.removeItem(KEY)}catch(_){}
  }
  function lockApp(){
    document.documentElement.classList.add('acesso-pendente');
    document.documentElement.removeAttribute('data-acesso-coletivo');
  }
  function removeRetry(){
    document.getElementById('evm-access-retry')?.remove();
  }
  function showApp(){
    if(leaving)return;
    removeRetry();
    document.documentElement.classList.remove('acesso-pendente');
    document.documentElement.setAttribute('data-acesso-coletivo',disabled?'desativado':'liberado');
    verified=true;
  }
  function goLogin(reason,manual=false){
    if(leaving)return;
    leaving=true;lockApp();removeRetry();clearSession();
    if(manual){
      try{sessionStorage.removeItem(RETURN_KEY)}catch(_){}
      window.location.replace('./alunos-login.html?motivo=saiu');
      return;
    }
    const current=location.pathname+location.search+location.hash;
    if(document.readyState!=='loading'){
      try{sessionStorage.setItem(RETURN_KEY,JSON.stringify({
        path:location.pathname,search:location.search,hash:location.hash,
        scrollY:Math.max(0,window.scrollY||0),capturedAt:Date.now()
      }))}catch(_){}
    }
    window.location.replace('./alunos-login.html?next='+encodeURIComponent(current)+
      (reason?'&motivo='+encodeURIComponent(reason):''));
  }
  // Falhas temporárias de rede não apagam a sessão. Na primeira abertura,
  // manter o conteúdo oculto até confirmar a senha atual e oferecer nova tentativa.
  function retryView(){
    const display=()=>{
      if(leaving||verified||document.getElementById('evm-access-retry'))return;
      const panel=document.createElement('div');
      panel.id='evm-access-retry';
      panel.setAttribute('role','status');
      panel.style.cssText='visibility:visible;position:fixed;inset:0;z-index:99999;background:#f5f6fd;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;color:#303493;font-family:system-ui,sans-serif';
      const title=document.createElement('strong');title.textContent='Não foi possível verificar seu acesso.';
      const detail=document.createElement('p');detail.textContent='Confira a conexão com a internet. Seu acesso salvo não foi apagado.';
      const retry=document.createElement('button');retry.type='button';retry.textContent='Tentar novamente';
      retry.style.cssText='border:0;border-radius:10px;padding:12px 20px;background:#303493;color:white;font:inherit;cursor:pointer';
      retry.addEventListener('click',()=>check(true));
      const exit=document.createElement('button');exit.type='button';exit.textContent='Sair';
      exit.addEventListener('click',()=>goLogin('saiu',true));
      panel.append(title,detail,retry,exit);document.body.append(panel);
    };
    if(document.body)display();else document.addEventListener('DOMContentLoaded',display,{once:true});
  }
  function looksValid(c){
    return c&&c.version===1&&c.purpose==='senha-coletiva-alunos'&&
      typeof c.student_login_enabled==='boolean'&&typeof c.configured==='boolean'&&
      c.algorithm==='PBKDF2-SHA256'&&Number.isInteger(c.iterations)&&
      c.iterations>=100000&&c.iterations<=1000000;
  }
  async function check(force=false){
    if(leaving)return;
    if(verified&&!disabled&&!readSession()){goLogin('saiu',true);return}
    if(running)return;
    const interval=lastCheck===0||lastAttempt>lastCheck?RETRY_INTERVAL:CHECK_INTERVAL;
    if(!force&&Date.now()-lastAttempt<interval)return;
    running=true;lastAttempt=Date.now();
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetch(FILE+'?v='+Date.now(),{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('Falha na configuração');
      const config=await response.json();
      if(leaving)return;
      if(!looksValid(config))throw Error('Configuração inválida');
      disabled=!config.student_login_enabled;
      if(disabled){lastCheck=Date.now();showApp();return}
      if(!config.configured||!/^[0-9a-f]{64}$/i.test(config.hash||'')){goLogin('indisponivel');return}
      const session=readSession();
      if(!session||session.hash!==config.hash){goLogin(session?'alterada':'');return}
      lastCheck=Date.now();showApp();
    }catch(_){
      if(!leaving&&!verified)retryView();
    }finally{clearTimeout(timeout);running=false}
  }
  // Delegação permite a mesma ação no menu desktop, móvel e Banco de Provas.
  document.addEventListener('click',event=>{
    if(event.target.closest?.('[data-student-logout]')){
      event.preventDefault();
      if(!disabled)goLogin('saiu',true);
    }
  });
  window.addEventListener('storage',event=>{
    if((event.key===KEY||event.key===null)&&!disabled){
      if(!readSession())goLogin('saiu',true);
      else check(true);
    }
  });
  // Sem prazo de 30 minutos: conferir apenas se o Instituto trocou a senha.
  check(true);
  setInterval(()=>check(),RETRY_INTERVAL);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check(true)});
  window.addEventListener('online',()=>check(true));
  window.addEventListener('pageshow',event=>{
    if(event.persisted){
      if(leaving){lockApp();window.location.replace('./alunos-login.html?motivo=saiu');return}
      if(!disabled&&!readSession()){goLogin('saiu',true);return}
      check(true);
    }
  });
})();
