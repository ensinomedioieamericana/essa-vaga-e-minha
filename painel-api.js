/* API do Painel na hospedagem do Instituto; nunca comunica com o GitHub.
   Hospedagens estáticas sem PHP exibem erro e não podem publicar alterações. */
window.EVM_LOCAL = (() => {
  'use strict';
  let csrf = '';
  const endpoint = action => './api/index.php?action=' + encodeURIComponent(action);
  async function decode(response) {
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      throw new Error(data?.error ||
        (response.status === 404 || response.status === 501
          ? 'O servidor não está executando a API local em PHP. Peça ao Felipe para instalar e configurar api/index.php.'
          : 'Não foi possível acessar o servidor do Instituto (HTTP ' + response.status + ').'));
    }
    if (typeof data.csrf === 'string') csrf = data.csrf;
    return data;
  }
  async function status() {
    return decode(await fetch(endpoint('status'),{cache:'no-store',credentials:'same-origin'}));
  }
  async function request(action, options={}) {
    const method = options.method || 'GET';
    if (method !== 'GET' && !csrf) await status();
    const headers = {'Accept':'application/json'};
    if (method !== 'GET') headers['X-CSRF-Token'] = csrf;
    let body;
    if (options.form instanceof FormData) {
      body = options.form;
    } else if (method !== 'GET') {
      headers['Content-Type']='application/json';
      body=JSON.stringify(options.data || {});
    }
    return decode(await fetch(endpoint(action),{
      method,headers,body,credentials:'same-origin',cache:'no-store'
    }));
  }
  return {status,request};
})();