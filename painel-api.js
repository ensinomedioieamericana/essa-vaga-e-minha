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
    // Permitir BOM UTF-8 isolado, que não faz parte do objeto JSON.
    const normalized = raw.replace(/^\uFEFF/, '').trim();
    let data = null;
    try { data = JSON.parse(normalized); } catch (_) {}
    if (!data || typeof data !== 'object' || typeof data.ok !== 'boolean') {
      const start = normalized.slice(0,800);
      const html = /<html|<!doctype|<head|<body/i.test(start);
      const phpError = /(?:PHP\s+)?(?:Warning|Notice|Deprecated|Fatal error|Parse error):/i.test(start);
      const reason = !normalized ? 'uma resposta vazia' :
        phpError ? 'avisos ou erros do PHP misturados à resposta JSON' :
        html ? 'uma página HTML em vez de JSON' : 'conteúdo que não é JSON válido';
      throw new Error('A API do Instituto retornou ' + reason +
        ' (HTTP ' + response.status + '). Se persistir após Ctrl+Shift+R, o Felipe deve conferir a resposta da requisição em Rede > Resposta e os logs PHP da hospedagem.');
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
  navigator.serviceWorker.register('./sw.js?v=48').catch(() => {});
}