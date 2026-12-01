/* API do Painel na hospedagem do Instituto; nunca comunica com o GitHub.
   Hospedagens estáticas sem PHP exibem erro e não podem publicar alterações. */
window.EVM_LOCAL = (() => {
  'use strict';
  let csrf = '';
  // Cada chamada tem URL exclusiva para escapar de Service Workers antigos,
  // que armazenavam incorretamente o JSON das sessoes administrativas.
  const endpoint = action => './api/index.php?action=' + encodeURIComponent(action) +
    '&evm_nocache=' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  async function decode(response) {
    const raw = await response.text();
    let data = null;
    try { data = JSON.parse(raw); } catch (_) {}
    if (!data || typeof data !== 'object' || typeof data.ok !== 'boolean') {
      const html = /<html|<!doctype|<head|<body/i.test(raw.slice(0,400));
      const reason = !raw.trim() ? 'resposta vazia' :
        html ? 'página HTML em vez de JSON' : 'resposta fora do formato JSON esperado';
      throw new Error('A API do Instituto retornou ' + reason +
        ' (HTTP ' + response.status + '). Verifique se o servidor está executando api/index.php e atualize o cache do aplicativo.');
    }
    if (!response.ok || !data.ok) {
      throw new Error(data.error ||
        (response.status === 404 || response.status === 501
          ? 'O servidor não está executando a API local em PHP. Peça ao Felipe para instalar e configurar api/index.php.'
          : 'Não foi possível acessar o servidor do Instituto (HTTP ' + response.status + ').'));
    }
    if (typeof data.csrf === 'string') csrf = data.csrf;
    return data;
  }
  async function status() {
    return decode(await fetch(endpoint('status'),{
      cache:'no-store',credentials:'same-origin',headers:{'Accept':'application/json'}
    }));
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

// Ativa imediatamente a correção do cache PWA também quando o administrador
// entra direto no Painel, sem visitar primeiro a página dos estudantes.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js?v=47').catch(() => {});
}