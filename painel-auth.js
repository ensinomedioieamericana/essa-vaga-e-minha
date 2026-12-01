/* Guarda administrativa por sessão HttpOnly do servidor.
   Esconder visualmente o painel não substitui a autorização da API PHP. */
(() => {
  'use strict';
  const toLogin=()=>location.replace('./painel-login.html');
  if(!window.EVM_LOCAL){toLogin();return}
  EVM_LOCAL.status().then(session=>{
    if(!session.authenticated){toLogin();return}
    document.documentElement.classList.remove('login-pendente');
    document.documentElement.setAttribute('data-painel-auth','servidor');
    const ready=()=>{
      const label=document.getElementById('painel-usuario');
      if(label)label.textContent=session.username||'Administrador';
      const logout=document.getElementById('painel-sair');
      if(logout)logout.addEventListener('click',async()=>{
        if(logout.disabled)return;
        logout.disabled=true;
        const originalText=logout.textContent;
        logout.textContent='Saindo…';
        try{
          // A sessão PHP pode ter sido renovada em outra aba. Buscar o token
          // CSRF atual antes do POST evita usar um token antigo de login.
          const current=await EVM_LOCAL.status();
          if(!current.authenticated){toLogin();return}
          await EVM_LOCAL.request('logout',{method:'POST',data:{}});
          toLogin();
        }catch(error){
          // Em caso de rotação de sessão entre a consulta e a saída,
          // atualizar o token e tentar o encerramento mais uma vez.
          try{
            const current=await EVM_LOCAL.status();
            if(!current.authenticated){toLogin();return}
            await EVM_LOCAL.request('logout',{method:'POST',data:{}});
            toLogin();
            return;
          }catch(retryError){
            // Não afirmar que saiu se o servidor não confirmou o logout.
            alert('Não foi possível encerrar a sessão no servidor: '+retryError.message);
            logout.disabled=false;
            logout.textContent=originalText;
          }
        }
      });
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});
    else ready();
  }).catch(error=>{
    const showError=()=>{
      document.documentElement.classList.remove('login-pendente');
      const main=document.querySelector('.main');
      if(main)main.replaceChildren();
      const msg=document.createElement('p');
      msg.style.cssText='max-width:760px;margin:60px auto;padding:30px;background:white;border-radius:15px;color:#9c284a;text-align:center';
      msg.textContent='Não foi possível conectar o Painel à API local. '+error.message;
      (main||document.body).append(msg);
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',showError,{once:true});
    else showError();
  });
})();