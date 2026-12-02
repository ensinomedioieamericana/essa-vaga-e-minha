# Painel do Editor: publicação diretamente no servidor do Instituto

Este pacote substitui TODAS as gravações do Painel no GitHub por operações locais:

- Calendário, Notas de Corte, Olimpíadas e Novidades → gestao-dados.js
- Senha coletiva dos alunos → acesso-alunos.json
- Banco de Provas: pastas, PDFs e catálogo → acervo/ e acervo-dados.js

## Instalação obrigatória pelo Felipe

Não basta copiar HTML e JS: para modificar arquivos hospedados, a API api/index.php deve executar em **PHP 7.4.33 ou superior** com sessões PHP, password_hash() e permissões de escrita. Como PHP 7.4 já não recebe atualizações oficiais de segurança, o uso em produção é uma solução provisória; planeje uma atualização da hospedagem. O código **não tem fallback para o GitHub**, para evitar publicar no destino errado.

1. Faça BACKUP COMPLETO dos arquivos atuais, especialmente gestao-dados.js, acervo-dados.js, acesso-alunos.json e toda a pasta acervo/.
2. Confirme que https://umaescolacompleta.com.br/essavagaeminha/ executa PHP 7.4.33 via HTTPS. A API foi adaptada para essa versão, mas precisa de teste na hospedagem real.
3. Copie a versão atualizada do repositório para a MESMA pasta do aplicativo, preservando as subpastas, incluindo api/index.php, painel-api.js e scripts atualizados.
4. Crie o arquivo privado api/config.local.php FORA da hospedagem, usando hashes bcrypt gerados localmente, e envie-o por FTP para a pasta essavagaeminha/api/. **Nunca publique config.local.php no GitHub nem salve a senha em texto puro.**
5. A Coordenação recebeu dois hashes bcrypt distintos para as contas ricardo_admin e felipe_admin, gerados fora do servidor com a senha inicial que solicitou. O Felipe pode instalar o config.local.php diretamente por FTP — **não precisa de SSH**. Guarde o arquivo fora do GitHub e, por segurança, prefira posteriormente senhas fortes e diferentes para cada administrador.
6. Antes de instalar a configuração privada, confirme que api/.htaccess protege o arquivo no Apache (tentar acessar via navegador deve devolver HTTP 403). Em Nginx ou servidor que ignore .htaccess, configure bloqueio equivalente; caso não seja possível, mova a configuração para FORA da raiz pública do site e ajuste a API. NUNCA permita download do arquivo PHP com os hashes. Apague usuarios-teste.csv da hospedagem.
7. Configure permissões para a conta do PHP escrever em gestao-dados.js, acervo-dados.js, acesso-alunos.json, e criar pastas/PDFs em acervo/ e arquivos temporários nos respectivos diretórios. NÃO use chmod 777.
8. Ajuste upload_max_filesize >= 20M, post_max_size > 60M (exemplo 80M), max_file_uploads >= 15 e memory_limit compatível.
9. Certifique que sessões PHP funcionem por cookie HttpOnly/Secure/SameSite=Strict e que o HTTPS está ativo.
10. Após o envio por FTP, verifique a proteção do arquivo de configuração, então abra https://umaescolacompleta.com.br/essavagaeminha/painel-login.html e entre com as credenciais configuradas. Execute os testes abaixo.

## Correção do envio de PDFs — 01/12/2026

Se aparecer **"O arquivo enviado não é um PDF válido"**, atualize **somente** estes três arquivos do código do site por FTP, conservando os dados locais:

- `api/index.php`
- `painel-acervo.js`
- `painel.html`

**Não substitua** `acervo-dados.js`, `gestao-dados.js`, `acesso-alunos.json`, `api/config.local.php` ou a pasta `acervo/` por cópias antigas do GitHub: essas informações já podem ter sido editadas diretamente no servidor.

A correção valida o cabeçalho PDF sem rejeitar marcações iniciais permitidas e verifica com SHA-256 se o conteúdo enviado pelo navegador chegou integralmente ao servidor. Se a hospedagem continuar enviando dados incorretos, o erro agora informa os bytes recebidos (hexadecimal), para diagnóstico sem liberar arquivos inválidos.

Depois do envio, reabra o Painel com `Ctrl+Shift+R`, tente novamente publicar o PDF e confira se o catálogo e o arquivo apareceram no Banco de Provas. Faça backup antes de copiar.

### Ajuste adicional — erro "chegou incompleto" no PDF

Na API anterior, o upload era rejeitado quando a leitura de metadados `filesize()` de arquivos temporários discordava de `$_FILES['size']`. Em algumas hospedagens essa comparação pode ser inconsistente. A versão atual passou a **exigir a comparação SHA-256 do conteúdo integral recebido** com o arquivo original do navegador; um arquivo efetivamente diferente **continua sendo recusado**.

Para este ajuste específico, o Felipe deve atualizar **somente `api/index.php`** por FTP. Não é necessário reinstalar o Painel, reenviar senhas ou substituir arquivos de gestão e acervo do servidor. Após a atualização, testar novamente o upload da UNICAMP com a sessão de administrador ativa. Se agora aparecer erro de SHA-256 ou de leitura do arquivo temporário, encaminhar a mensagem exata ao suporte da hospedagem, pois indica falha de transporte/armazenamento temporário.

### Correção do erro de bloqueio ao salvar a senha dos alunos

Se o Painel mostrar **"Não foi possível bloquear publicações simultâneas"**, atualize **somente** `api/index.php` no servidor por FTP. Essa versão usa uma trava persistente chamada `.evm-publicacoes.lock.php` na pasta raiz do próprio aplicativo (`essavagaeminha/`), em vez da pasta temporária do PHP, que pode estar indisponível na hospedagem compartilhada.

A pasta `essavagaeminha/` precisa permitir que o PHP **crie arquivos** (isso também é necessário para salvar as atualizações do Painel). A trava é um arquivo PHP vazio, sem senhas ou dados de alunos. **Não apague a trava durante a operação** e não use permissões 777. O `flock()` continua impedindo operações simultâneas.

O erro anterior ocorreu antes da gravação da senha. Depois de atualizar o PHP, o administrador deve tentar novamente em **Senha de acesso** e confirmar que a mensagem "Última alteração" foi atualizada. Não substitua `acesso-alunos.json` ou `api/config.local.php` pelo arquivo antigo do GitHub.

### Correção do erro "HTTP 200" ao abrir o Painel — cache do PWA

O cache antigo do PWA podia interceptar chamadas a `api/index.php?action=status` e guardar respostas antigas ou HTML. Como a API exige JSON, isso fazia o Painel apresentar "Não foi possível conectar ... HTTP 200", apesar da comunicação HTTP funcionar.

**Atualizar estes arquivos de código pelo FTP:**
- `sw.js` — versão 47, não intercepta nenhum caminho `api/`; a ativação exclui o cache antigo.
- `painel-api.js` — evita respostas antigas com parâmetros exclusivos de requisição e identifica HTML inválido.
- `painel.html` e `painel-login.html` — carregam a versão nova do cliente da API.
- `app.js` e `index.html` — registram o novo Service Worker para o aplicativo/PWA.

**Não substituir** `api/config.local.php`, `acesso-alunos.json`, `gestao-dados.js`, `acervo-dados.js` nem os PDFs de `acervo/`. As alterações de dados feitas no servidor **não estão automaticamente no GitHub**.

Depois de subir os seis arquivos, abra o aplicativo do aluno uma vez para verificar a atualização do PWA e, em seguida, faça uma recarga forçada do Painel (`Ctrl+Shift+R`). Entre novamente como administrador. Se o erro persistir, a versão nova mostra especificamente se a API devolveu HTML ou uma resposta vazia com HTTP 200; nesse caso, o Felipe deve conferir as regras de redirecionamento e a saída do PHP, sem compartilhar cookies ou tokens de sessão.

## Correções de 01/12/2026 — PDF temporário e resposta HTTP 200

### 1. PDFs: o servidor não consegue ler o arquivo temporário

A API anterior aplicava `hash_file('sha256', $_FILES['files']['tmp_name'])` diretamente no arquivo temporário da hospedagem. Alguns provedores restringem a leitura desse caminho, embora aceitem o upload.

A nova sequência em `api/index.php` move cada arquivo com `move_uploaded_file()` para um nome aleatório `.evm-upload-....tmp` dentro da pasta selecionada do acervo, verifica o SHA-256 e o cabeçalho PDF **depois de mover**, e somente então atribui o nome definitivo e atualiza o catálogo. Se a validação falhar, os temporários são apagados; nenhum PDF inválido é publicado. `acervo/.htaccess` bloqueia o acesso HTTP aos nomes temporários no Apache sem afetar os PDFs já publicados.

**Atualizar por FTP:**
- `api/index.php`
- `acervo/.htaccess` (novo; não substituir eventuais regras preexistentes sem revisá-las)

Se a hospedagem não permitir `move_uploaded_file()` nem mesmo para a pasta `acervo/`, a mensagem indicará essa etapa. Nesse caso, o Felipe precisa solicitar ao suporte da hospedagem ajuste de `upload_tmp_dir`, `open_basedir` ou permissões; não desativar a verificação de integridade.

### 2. Chrome: API responde HTTP 200 sem JSON válido

O erro **não comprova** que seja somente cache. A API pode ter devolvido HTML, texto ou avisos PHP misturados ao JSON. `painel-api.js` passou a tratar BOM inicial e a identificar separadamente resposta vazia, HTML ou aviso PHP, sem mostrar tokens de sessão.

**Atualizar por FTP:**
- `painel-api.js`
- `painel.html`
- `painel-login.html`

Depois de atualizar, recarregue o Painel com `Ctrl+Shift+R`. Se persistir, no Chrome acesse **F12 > Rede > api/index.php?action=status > Resposta**. O Felipe deve inspecionar o conteúdo retornado e os logs PHP. **Não compartilhe o corpo JSON completo, cookies nem token CSRF** em conversas ou capturas; apenas a categoria do erro ou um trecho sem informações sensíveis.

### Proteção dos conteúdos atuais

**Não sobrescrever por FTP** `acesso-alunos.json`, `gestao-dados.js`, `acervo-dados.js`, `api/config.local.php` nem os PDFs já publicados em `acervo/`. Fazer backup antes da atualização. Essas informações estão sendo administradas no servidor e podem ser diferentes das cópias do GitHub.

## Testes antes de liberar

- Edite um aviso ou selo de Notas de Corte e clique Salvar e publicar: confirme que gestao-dados.js foi alterado no próprio servidor e a mudança aparece em outro dispositivo.
- Altere a senha coletiva no Painel e abra o aplicativo: a senha nova deve ser pedida aos alunos; confira a revalidação ao retornar ao aplicativo (a expiração de 30 minutos foi removida na revisão de 02/12/2026).
- Crie uma pasta e envie um PDF pequeno: confira que a pasta/PDF estão em acervo/ e o catálogo acervo-dados.js reconhece o material.
- Tente gravar pela API sem login: deve retornar HTTP 401. Tente POST sem CSRF: deve retornar 403.
- Inspecione as requisições do Painel: não devem usar api.github.com.

## Segurança e limites

- O login dos administradores foi convertido para sessão autenticada no servidor. O antigo login por CSV público NÃO deve ser utilizado.
- A API tem validação de caminhos de escrita e detecção de edições simultâneas (SHA-256), e não aceita gravação genérica de arquivos fora da pasta do projeto.
- Os PDFs continuam públicos. **O acesso dos estudantes ainda é demonstrativo no navegador**: o login coletivo não impede acesso direto a PDFs/HTML. Uma proteção efetiva exigirá restringir a entrega de conteúdo no servidor.
- O GitHub Pages NÃO executa PHP; a versão nova do Painel NÃO poderá fazer login/publicar no GitHub Pages. Os testes devem ser feitos na hospedagem do colégio ou em servidor PHP de testes.
- O GitHub pode continuar como repositório do código-fonte. As alterações realizadas pelo Painel **não voltam automaticamente ao GitHub**. O Felipe deverá preservar e fazer backup dos arquivos atualizados para que futuras cópias do repositório não sobrescrevam as alterações de produção.
- api/config.local.php consta em .gitignore. Não inclua a configuração em commits, arquivos ZIP públicos ou pacotes de implantação. A versão PHP 7.4 não tem suporte de segurança e deve ser atualizada assim que possível.

## Arquitetura

Navegador do administrador → painel-login.html → painel-api.js → API PHP em api/index.php → arquivos locais do site → alunos consultam as mudanças.

Nenhum token GitHub é solicitado, transmitido ou utilizado pelo Painel.


## Diagnóstico de publicação do Banco de Provas — revisão 01/12/2026

Atualizar por FTP apenas o código: `api/index.php`, `painel-acervo.js` e `painel.html`.
Não substituir os dados do servidor: `acervo-dados.js`, `gestao-dados.js`, `acesso-alunos.json`, `api/config.local.php` ou os PDFs existentes.

1. Entre no Painel, selecione vestibular, ano e pasta. Clique em **Diagnosticar acervo**.
2. O diagnóstico autenticado realiza operações temporárias reais de criação, leitura, renomeação e limpeza na raiz do aplicativo e no destino escolhido (ou no ancestral existente, se a pasta ainda não existir). Não altera catálogo, senha nem documentos.
3. Se houver falhas, conferir o usuário efetivo do PHP, proprietário/grupo, permissões e ACL do catálogo, raiz e subpastas do acervo; não usar 777. Se a pasta de destino ainda não existir, o teste do ancestral não garante que a hospedagem permita criar a pasta final.
4. O diagnóstico informa os PDFs cadastrados, registros sem arquivos legíveis e PDFs sem registro na pasta selecionada. Não exclua arquivos órfãos: se for enviado o mesmo PDF com mesmo caminho e SHA-256, a API pode reaproveitá-lo e completar o cadastro. Arquivos com conteúdo diferente não são sobrescritos.
5. Publicar um PDF pequeno e conferir a confirmação de catálogo e links públicos. A confirmação HTTP HEAD verifica status e tipo do recurso, não substitui a abertura real do PDF em outro dispositivo. Se o servidor não aceitar HEAD, verificar abertura manualmente.
6. A correção evita sair da transação antes da limpeza dos PDFs recém-publicados se falhar a gravação do catálogo. Os arquivos previamente existentes são preservados.
7. Se o catálogo for legível pela API mas a leitura HTTP pública divergir, conferir cache/CDN, regras de redirecionamento e se os caminhos da publicação correspondem à mesma raiz pública. O catálogo não deve ser servido com cache prolongado.

A validação de permissões e o teste de upload dependem da hospedagem real, após a instalação dos arquivos. O diagnóstico não verifica a configuração do diretório temporário de uploads: caso o teste de pastas passe, mas o upload falhe, consultar os logs de PHP, upload_tmp_dir e open_basedir.


## Consulta automática dos PDFs na hospedagem — 01/12/2026 (revisão mais recente)

O Banco de Provas agora consulta `api/index.php?action=acervo-publico` ao abrir a página, retornar à aba ou clicar **Atualizar acervo**. A API lê o catálogo histórico e verifica as pastas reais da hospedagem, sem escrever no catálogo durante a consulta. Novos PDFs válidos são incluídos automaticamente na resposta, inclusive quando inseridos por FTP; o Painel também mostra esses documentos como detectados automaticamente. Os arquivos já catalogados conservam seus títulos e tipos, e os antigos PDFs fragmentados continuam suportados.

**Arquivos de código a atualizar por FTP (conjunto completo desta revisão):**
- `api/index.php`
- `acervo.html`, `acervo.js`
- `painel.html`, `painel-acervo.js`, `painel-api.js`, `painel-login.html`
- `index.html`, `app.js`, `sw.js`

Não sobrescrever `acervo-dados.js`, `gestao-dados.js`, `acesso-alunos.json`, `api/config.local.php` ou PDFs da hospedagem. Fazer backup prévio. O PHP deve ter permissão de leitura e travessia de todas as pastas; gravação e criação no acervo continuam necessárias para uploads pelo Painel.

### Teste de inserção manual
1. Copiar por FTP um PDF válido e pequeno para `acervo/unicamp/2027/2a-fase/`, com nome novo, por exemplo `prova-teste.pdf`. Aguardar a conclusão da transferência FTP.
2. Abrir `https://umaescolacompleta.com.br/essavagaeminha/api/index.php?action=acervo-publico` e localizar `prova-teste.pdf` na resposta JSON.
3. Abrir o Banco de Provas (UNICAMP → 2027 → 2ª fase) e clicar **Atualizar acervo**. Confirmar que o documento aparece e abre. Confirmar também em outro navegador/celular.
4. O Painel deve listar o PDF com a marca "Detectado automaticamente no servidor". Se não estiver no catálogo estático, a função Diagnosticar acervo ainda o informa como sem registro persistido, o que é normal para arquivos inseridos por FTP.
5. Testar separadamente o envio pelo Painel. Se falhar, usar Diagnosticar acervo e logs PHP; a descoberta automática não resolve bloqueios de upload.

Os vestibulares precisam corresponder aos IDs existentes no catálogo; anos entre 1990 e 2099; subpastas com letras minúsculas sem acentos, números e hífens (até quatro níveis sob o ano). Nomes dos PDFs podem ter espaços e acentos UTF-8, mas não caracteres de URL problemáticos (#, ?, %, barra invertida), nomes ocultos ou dois pontos consecutivos. PDFs recém-detectados passam por verificação de cabeçalho e marcador EOF; arquivos incompletos, links simbólicos e temporários não são incluídos. Use nomes únicos para evitar conflitos.

A consulta dinâmica não altera dados existentes nem apaga cadastros históricos. Se o PHP não responder, o aplicativo utiliza o catálogo previamente carregado, indicando que a consulta automática falhou. O endpoint só oferece metadados de materiais públicos do acervo; a senha coletiva dos alunos continua sendo uma barreira visual, não protege PDFs de acesso direto. Não colocar documentos sigilosos no acervo.

O cache do PWA passa à versão 48. Após atualizar todos os arquivos, recarregar o aplicativo e o Painel. No GitHub Pages o PHP não executa; o catálogo estático continua sendo usado ali.


## Permissões compartilhadas PHP e FTP — 02/12/2026

**Atualizar somente `api/index.php`** a partir da revisão mais recente. A mudança é restrita a PDFs e subpastas novos do acervo: o PHP tenta manter o grupo da pasta pai e aplicar 0664 a PDFs (rw-rw-r--) e 02775 a diretórios (rwxrwsr-x, setgid para herança de grupo). Se não puder igualar os grupos, conserva 0644/0755 e registra o problema no log PHP. Arquivos temporários continuam privados e configurações, senha e catálogo não têm seu modo alterado por esta revisão.

**Ação do Felipe/suporte da hospedagem (necessária também para arquivos existentes):**
1. Identificar os usuários efetivos do PHP e do FTP, o grupo de colaboração autorizado e as permissões/ACL do diretório que contém o PDF de teste. Confirmar que ambos pertencem ao mesmo grupo autorizado e que nenhum usuário não confiável integra esse grupo.
2. Corrigir o grupo dos diretórios e PDFs do acervo para esse grupo, com 2775 para diretórios e 664 para PDFs onde a colaboração for desejada. Verificar acesso aos diretórios ancestrais, ACL, sticky bit e restrições específicas do servidor FTP. Não alterar em massa o restante do site, arquivos PHP ou configurações privadas. Não usar 777.
3. Após backup, tentar excluir pelo FTP somente o PDF descartável de teste. Se falhar, coletar a resposta do comando DELE (por exemplo, 550) e solicitar ajuste ao provedor. A existência de 'd' no fato Perm do MLSD não garante que a operação efetivamente funcione; 'w' refere-se a gravação. No Linux, excluir requer escrita e travessia na pasta pai, não necessariamente escrita no PDF.
4. Enviar um novo PDF descartável pelo Painel e conferir grupo, modo e exclusão pelo FTP. Testar uma subpasta nova também. Se o ajuste automático de grupo falhar, o PHP continuará publicando e registrará o aviso nos logs. A alteração não corrige automaticamente arquivos anteriores ou políticas da hospedagem.

Um PDF inserido por FTP e detectado dinamicamente deixa de aparecer após ser removido e o acervo ser consultado novamente. PDFs registrados no catálogo persistente podem continuar listados após exclusão manual; a versão atual do Painel não dispõe de remoção de cadastro/PDF. A exclusão administrativa completa requer também tratar esse registro.


## Exclusão de PDFs pelo Painel — 02/12/2026 (revisão mais recente)

O Painel agora oferece o botão vermelho **Excluir** ao lado de cada documento, inclusive PDFs detectados automaticamente após envio por FTP. A afirmação anterior de que não existia exclusão pelo Painel fica superada.

### Implantação
Fazer backup da produção e atualizar apenas estes nove arquivos de código do repositório:
- `api/index.php` (inclui também a correção de permissões 664/2775 da revisão anterior)
- `painel-acervo.js`, `painel.css`, `painel.html`
- `painel-api.js`, `painel-login.html`
- `sw.js`, `app.js`, `index.html` (cache PWA 49; PDFs e partes passam a ser consultados na rede, sem cache do PWA)

Não sobrescrever `acervo-dados.js`, `gestao-dados.js`, `acesso-alunos.json`, `api/config.local.php` ou os PDFs existentes. Confirmar que o servidor bloqueia acesso HTTP a temporários `.evm-upload-<32 caracteres hexadecimais>.tmp` dentro do acervo (regra já fornecida em `acervo/.htaccess`; configurar equivalente se não usar Apache).

### Funcionamento e teste
1. Entrar no Painel, abrir Banco de Provas, selecionar vestibular e ano, localizar um PDF descartável. Clicar Excluir e conferir o nome/caminho no diálogo de confirmação.
2. Cancelar a primeira vez e verificar que o documento continua disponível. Confirmar a segunda vez e verificar que o PDF foi removido da pasta e da listagem de alunos após atualizar o acervo.
3. Repetir com um PDF descartável enviado pelo Painel e com um PDF inserido por FTP. Não usar provas históricas para o teste. Confirmar que os demais PDFs e a senha continuam funcionando.
4. O endpoint autenticado valida CSRF, o hash do catálogo e o caminho restrito ao vestibular/ano. Se o PDF tiver partes cadastradas, todas as partes próprias desse documento são removidas; referências compartilhadas e links simbólicos são recusados. Se a atualização do catálogo falhar, a API tenta restaurar os nomes dos arquivos. Se falhar a limpeza final de um temporário, a interface informa o aviso e o suporte deve conferir os logs.
5. Caso a API informe falta de permissão, o PHP deve ter escrita e travessia na pasta pai do PDF. O botão não contorna permissões da hospedagem. O ajuste de grupo da seção anterior continua válido.
6. Não há lixeira permanente nem desfazer no Painel. Manter backups. A retirada do catálogo não apaga cópias já baixadas pelos alunos; a atualização do PWA impede servir PDFs removidos a partir de seu cache após a nova versão ser ativada.

Validação local: a lógica de exclusão foi exercitada com arquivos fictícios e catálogo simulado (PDF manual, cadastrado, fragmentado, rollback e rejeição de caminhos indevidos). Ainda é necessário testar autenticação, permissões reais, atualização do PWA e fluxo completo na hospedagem do Instituto.


## Sessão dos estudantes e botão Sair — 02/12/2026 (revisão mais recente)

A sessão coletiva deixa de expirar após 30 minutos. O acesso permanece salvo no navegador/PWA até o aluno clicar em **Sair**, a senha coletiva mudar ou os dados locais do navegador serem removidos. O aplicativo confere a senha vigente ao abrir, retornar à aba e aproximadamente a cada cinco minutos enquanto ativo e conectado. Falhas temporárias de rede não apagam o acesso salvo; se ainda não houver confirmação nesta abertura, é mostrada uma tela para tentar novamente.

O botão Sair está no menu lateral do site, em **Mais** no celular/PWA e no Banco de Provas. Limpa exclusivamente a sessão dos estudantes e o retorno de rolagem, volta à tela de senha, e propaga a saída às outras abas que compartilham o mesmo armazenamento. Após login voluntário, o aluno volta ao início; após troca institucional de senha, preserva o destino anterior.

### Arquivos para atualizar por FTP
Se a revisão anterior de exclusão de PDFs já foi instalada, atualizar somente estes 12 arquivos de interface e PWA:
- `app-gate.js`
- `index.html`, `styles.css`
- `acervo.html`, `acervo.css`
- `alunos-login.html`, `alunos-login.js`
- `sw.js`, `app.js`
- `painel-api.js`, `painel.html`, `painel-login.html`

Se a revisão de exclusão ainda não foi implantada, incluir também `api/index.php`, `painel-acervo.js` e `painel.css`, conforme a seção anterior. O cache PWA passa à versão 50. Não substituir arquivos de dados, senhas, configuração privada ou PDFs. Nenhuma mudança no login administrativo ou na API é necessária para a função Sair dos estudantes.

### Testes
1. Abrir o site e o PWA, entrar com a senha atual e verificar que a sessão continua após 30 minutos e após fechar/reabrir o aplicativo.
2. Usar Sair no menu e no Banco de Provas. Confirmar a tela de senha, inclusive ao tentar voltar pelo navegador ou abrir outra aba do mesmo perfil.
3. Alterar a senha coletiva pelo Painel em horário de teste autorizado, verificar a solicitação da nova senha e restaurar a senha de produção se necessário.
4. Simular uma interrupção de rede e verificar a recuperação sem apagar a sessão salva.
5. Conferir a funcionalidade de upload, exclusão e login administrativo da revisão anterior.

A lógica do novo controle de acesso foi testada com simulação de navegador (sessão antiga, logout, troca de senha, outras abas, falhas e recuperação da rede). Testes reais de interface, instalação e atualização do PWA ainda devem ser feitos na hospedagem. A sessão coletiva continua sendo um controle visual no navegador, não autenticação de arquivos públicos no servidor. O login do Painel permanece independente.

## Confirmação da exclusão e alinhamento dos documentos — 02/12/2026 (revisão mais recente)

Se a versão anterior já estiver instalada, atualizar somente `api/index.php`, `painel-acervo.js`, `painel.css` e `painel.html`. Fazer backup; preservar os arquivos de dados, PDFs e configuração privada. Não é necessário atualizar o PWA dos alunos novamente para esta correção.

A exclusão já era efetivada, mas o Painel podia informar falha de conferência por receber HTML HTTP 403 em uma requisição posterior. O novo fluxo usa a resposta autenticada da exclusão, que retorna também o hash atualizado do catálogo. O Painel remove o item da lista somente após confirmação da API, conserva os outros documentos detectados manualmente e permite a próxima operação sem chamadas redundantes ao catálogo público. Falhas reais de exclusão e avisos de limpeza de temporários continuam aparecendo. Não houve alteração de permissões, autenticação ou regras do firewall.

Se o HTTP 403 continuar ao abrir o Banco de Provas ou atualizar o catálogo, o Felipe deve identificar a requisição bloqueada em Rede/Network e consultar os logs da hospedagem (sem compartilhar cookies/tokens). A causa do 403 na hospedagem não foi comprovada; esta revisão elimina a dependência dessa conferência adicional após uma exclusão confirmada, não desativa proteção do servidor.

Os links Ver arquivo e os botões Excluir passaram a ocupar colunas fixas, com layout adaptado para telas estreitas. Após enviar os quatro arquivos, recarregar com Ctrl+Shift+R. Testar exclusão de dois PDFs descartáveis consecutivamente e conferir a ausência no Banco de Provas em outra aba; testar também envio de PDF e senha como regressão. Validar visualmente a lista com títulos longos e arquivos pendentes/manual.


## Botão Sair fixo no topo dos estudantes — 02/12/2026 (revisão mais recente)

O botão Sair foi retirado do menu lateral e do menu Mais. Agora aparece no canto superior direito do cabeçalho da página principal e do Banco de Provas. O cabeçalho permanece visível durante a rolagem (position: sticky), inclusive nas seções Calendário, Olimpíadas, Notas de corte e Biblioteca. No celular, a largura do logotipo se adapta ao espaço disponível, o botão mantém texto Sair e área de toque de pelo menos 44px; no modo instalado, o botão Instalar app fica oculto. No Banco de Provas, o botão Voltar ao aplicativo torna-se compacto no celular.

### Atualização FTP
Se as revisões anteriores já estiverem instaladas, enviar os seguintes dez arquivos:
- `index.html`, `premium.css`, `app.js`
- `acervo.html`, `acervo.css`, `acervo.js`
- `sw.js`
- `painel-api.js`, `painel.html`, `painel-login.html`

Se a revisão da sessão persistente ainda não tiver sido instalada, incluir `app-gate.js`, `styles.css`, `alunos-login.html` e `alunos-login.js`, conforme as instruções anteriores. Se faltar a revisão de exclusão/alinhamento, enviar também os arquivos de código daquela revisão. Não sobrescrever arquivos de dados, PDFs, senha coletiva ou configuração privada.

O PWA passa à versão 51; a página independente do Banco de Provas também registra essa versão. Após enviar todos os arquivos, abrir o site, recarregar (Ctrl+Shift+R no computador), fechar e reabrir o aplicativo instalado com internet. Se a versão antiga persistir, conferir o Service Worker ativo e as versões de CSS/JS carregadas; limpar cache apenas se necessário (evitar apagar o armazenamento local, o que encerraria a sessão).

### Conferência
Testar em navegador e PWA instalado: conferir o botão no topo ao navegar entre todas as seções e ao rolar a página, inclusive no Banco de Provas; clicar em Sair e confirmar retorno à tela de senha e solicitação de senha no próximo acesso. Confirmar que a alteração institucional de senha e o login administrativo permanecem independentes. Se o acesso coletivo estiver desativado, o botão não é exibido.

Validação no repositório: um único botão de saída dentro de cada cabeçalho, estilos responsivos, delegação de logout existente e sintaxe JavaScript conferidos. A aparência e o funcionamento no PWA real dependem da instalação e de teste no celular. Não foi comprovada a causa do botão ausente no PWA anterior.


## Gestão de administradores e Biblioteca e Serviços — 02/12/2026 (revisão mais recente)

### Arquivos de código a atualizar
Se as revisões anteriores já estiverem implantadas, fazer backup e enviar:
- `api/index.php`
- `painel.html`, `painel.css`, `painel.js`, `painel-administracao.js` (novo)
- `index.html`, `app.js`
- `sw.js` (PWA 52), `acervo.html`, `acervo.js`
- `painel-api.js`, `painel-login.html`

Enviar também `biblioteca-dados.js` (novo arquivo de dados, com os sete botões originais) **apenas na primeira instalação**. Se já existir na hospedagem, não sobrescrever. Confirmar que a pasta raiz do aplicativo permite a gravação atômica pelo PHP, como os outros arquivos de dados. Não sobrescrever os demais arquivos de dados, PDFs, senha coletiva ou configuração privada. Não é necessário reenviar a pasta acervo.

### Contas do Painel
- Em **Senha de acesso → Administradores do Painel**, o servidor lista as contas existentes da configuração privada (não há contas fictícias nem senhas pré-definidas).
- As senhas são exibidas como marcadores mascarados, nunca como senhas reais. Cada administrador pode cadastrar, alterar e excluir outras contas com os mesmos privilégios, confirmando a senha da sua própria conta. Não é possível excluir a conta atual nem o último administrador.
- A primeira alteração gera no servidor o arquivo privado `api/admins.secret.php`, contendo apenas hashes bcrypt, com modo 0600 e proteção PHP contra acesso HTTP direto. A configuração original `api/config.local.php` é preservada. O novo arquivo passa a ser a fonte das contas; não apagá-lo, pois isso pode restaurar as contas iniciais. Ele está abrangido pelo padrão de exclusão `/api/*.secret.php` no .gitignore.
- **Antes de ativar**, conferir que `api/.htaccess` ou regra equivalente bloqueia HTTP para todos os arquivos de configuração/temporários da pasta api (somente index.php deve ser executado como endpoint). Confirmar que o usuário efetivo do PHP pode criar e renomear arquivos nessa pasta e que usuários não autorizados não podem ler nem escrever os arquivos privados. Não usar chmod 777. O arquivo privado é gerado pela API; não enviar ao GitHub, não copiar hashes para mensagens e não criar arquivo com senhas em texto aberto. Manter backups privados de config.local.php e admins.secret.php.
- Após a atualização, as sessões administrativas anteriores precisam de novo login uma vez. A senha original continua válida. Alterações de senha ou exclusões revogam as sessões daquela conta quando ela tentar acessar a API; alterar a própria senha exige novo login. A sessão coletiva dos alunos não é alterada.
- Senhas novas: mínimo 12 caracteres e máximo 72 bytes em UTF-8 (limite bcrypt).

### Biblioteca e Serviços
A nova aba edita os quatro materiais/serviços e os três tutoriais existentes. É possível cadastrar, editar nome, link HTTPS, etiqueta, descrição e tipo, ou excluir um botão. Clicar **Salvar Biblioteca** publica a lista completa diretamente na hospedagem, independentemente do botão geral de publicação. O arquivo biblioteca-dados.js não contém credenciais nem dados sigilosos. A edição dos links não exclui o conteúdo de destinos externos. O site/PWA consulta os dados ao abrir e retornar à Biblioteca; novos links aparecem após atualização.

### Testes na hospedagem
1. Conferir proteção HTTP da pasta api e permissões de escrita, fazer backup privado, entrar com uma conta já existente.
2. Listar contas sem revelar senhas/hashes. Criar um administrador descartável, entrar com ele em outro perfil, alterar sua senha por outra conta, confirmar revogação do acesso antigo e login com a nova senha. Excluir apenas a conta descartável. Testar recusa de exclusão própria/última conta e de senha de confirmação errada.
3. Verificar que a senha coletiva dos alunos e envio/exclusão de PDFs continuam funcionando.
4. Conferir os sete botões da Biblioteca. Criar um botão de teste com URL HTTPS, salvar, verificar no site/PWA, editar, salvar e excluir. Conferir as demais seções.
5. Não substituir o novo arquivo de dados nem o arquivo privado de contas em futuras atualizações.

Validação realizada no código: sintaxe JavaScript, IDs da nova interface, preservação dos sete links e ordem dos recursos existentes, criação/remoção simulada de materiais e tutoriais, lista vazia e rejeição de URL javascript em simulação. Ainda não foi possível executar a API PHP completa ou testar o navegador/PWA da hospedagem. Não liberar a gestão de contas sem os testes de proteção e login acima.


## Publicação de anos sem notas de corte — 02/12/2026 (revisão mais recente)

Se as revisões anteriores já estiverem instaladas, atualizar somente `api/index.php`, `painel.js` e `painel.html`. Não sobrescrever `gestao-dados.js` nem os outros dados, senhas ou PDFs da produção.

A API anterior podia transformar objetos JSON vazios em listas vazias; por exemplo, o mapa de notas `{}` era devolvido como `[]`. A comparação literal no Painel interpretava essa diferença como conflito de publicação. A API agora preserva o formato dos objetos na gestão, e o editor normaliza os mapas legados e compara o conteúdo sem depender da ordem das propriedades. A verificação SHA-256 do arquivo real no servidor continua obrigatória antes da gravação; alterações concorrentes reais continuam bloqueadas. Os demais endpoints mantêm o formato anterior.

Após atualizar, recarregar o Painel com Ctrl+Shift+R. Conferir o rascunho recuperado e, caso o novo ano não esteja nele, adicioná-lo novamente: as notas podem ficar em branco (null). Conferir o total de questões antes de publicar. Testar a publicação e reabrir o Painel; verificar se o ano e os valores vazios persistem e se as outras notas, calendários e novidades estão preservados. Se houver divergência real, revisar o rascunho e os dados atuais antes de publicar; não forçar a substituição.

Testes simulados em JavaScript com os dados do repositório: equivalência do mapa vazio, detecção de alterações reais e persistência de um ano com nota null. Sintaxe JavaScript validada; a execução do PHP e a publicação efetiva dependem de teste na hospedagem.
