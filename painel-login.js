/* Login administrativo verdadeiro pelo servidor PHP do Instituto. */
(() => {
  'use strict';
  const form=document.getElementById('login-form');
  const user=document.getElementById('login-user');
  const password=document.getElementById('login-password');
  const eye=document.getElementById('toggle-password');
  const submit=document.getElementById('login-submit');
  const error=document.getElementById('login-error');
  const info=document.getElementById('login-status');
  if(!form||!window.EVM_LOCAL)return;
  const showError=text=>{error.textContent=text;error.hidden=!text;info.textContent='';};
  eye.addEventListener('click',()=>{
    const reveal=password.type==='password';
    password.type=reveal?'text':'password';
    eye.classList.toggle('is-visible',reveal);
    eye.setAttribute('aria-label',reveal?'Ocultar senha':'Mostrar senha');
    eye.setAttribute('aria-pressed',String(reveal));
    eye.title=reveal?'Ocultar senha':'Mostrar senha';
    password.focus();
  });
  EVM_LOCAL.status().then(s=>{
    if(s.authenticated)location.replace('./painel.html');
  }).catch(e=>showError(e.message));
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const username=user.value.trim().toLowerCase(),secret=password.value;
    if(!username||!secret){showError('Informe seu usuário e senha.');return}
    submit.disabled=true;submit.textContent='Verificando acesso…';
    showError('');info.textContent='Validando com o servidor do Instituto…';
    try {
      await EVM_LOCAL.request('login',{method:'POST',data:{username,password:secret}});
      password.value='';
      location.replace('./painel.html');
    } catch(e) {
      password.value='';showError(e.message||'Não foi possível entrar.');
      password.focus();
    } finally {
      submit.disabled=false;submit.textContent='Entrar no Painel';
    }
  });
})();