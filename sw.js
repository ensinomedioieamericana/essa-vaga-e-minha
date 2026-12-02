// Cache 52: chamadas da API administrativa nunca passam pelo Service Worker.
const CACHE='evm-app-publico-v52';
const FILES=['./','./index.html','./styles.css','./premium.css','./data.js','./biblioteca-dados.js','./acervo.html','./alunos-login.html','./alunos-login.css','./alunos-login.js','./app-gate.js','./retorno-login.js','./painel-login.css','./acervo.css','./acervo.js','./acervo-dados.js','./novidades.js','./gestao-dados.js','./olimpiadas.js','./app.js','./usp-notas.js','./unicamp-notas.js','./unesp-notas.js','./assets/essa-vaga-logo.png','./assets/iea-vertical.png','./assets/iea-horizontal.png?v=13','./assets/logo-unicamp.svg','./assets/logo-usp.svg?v=11','./assets/logo-enem.svg','./assets/logo-unesp.svg','./assets/logo-bernoulli.webp','./assets/logo-einstein.png?v=1','./assets/logo-famerp.png?v=1','./assets/logo-famema.png?v=1','./manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 const url=new URL(req.url);
 // A API PHP usa cookies de sessao e tokens CSRF: jamais interceptar nem
 // armazenar essas respostas no Cache Storage, inclusive no modo offline.
 // Inclui /api/index.php?action=status, catalogo, senha e qualquer endpoint novo.
 const apiPath=new URL('./api/',self.registration.scope).pathname;
 if(url.pathname.startsWith(apiPath))return;
 // PDFs removidos não podem voltar de um cache do PWA.
 const acervoPath=new URL('./acervo/',self.registration.scope).pathname;
 if(url.pathname.startsWith(acervoPath)){
  event.respondWith(fetch(req,{cache:'no-store'}));
  return;
 }
 // Nunca servir configuracao de senha armazenada em cache: ela pode ter sido trocada.
 if(['/acesso-alunos.json','/gestao-dados.js','/acervo-dados.js','/biblioteca-dados.js'].some(end=>url.pathname.endsWith(end))){
  event.respondWith(fetch(req,{cache:'no-store'}));
  return;
 }
 const shell=req.mode==='navigate'||/\.(?:js|css|html)$/.test(url.pathname);
 if(shell){
  // Rede primeiro para arquivos que controlam as abas; cache apenas como reserva offline.
  event.respondWith(fetch(req,{cache:'no-store'}).then(res=>{
   if(res.ok){const copy=res.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(req,copy)))}
   return res;
  }).catch(()=>caches.match(req).then(cached=>cached||Response.error())));
 }else{
  event.respondWith(caches.match(req).then(cached=>cached||fetch(req).then(res=>{
   if(res.ok){const copy=res.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(req,copy)))}
   return res;
  })));
 }
});
