# Painel do Editor: publicação diretamente no servidor do Instituto

Este pacote substitui TODAS as gravações do Painel no GitHub por operações locais:

- Calendário, Notas de Corte, Olimpíadas e Novidades → gestao-dados.js
- Senha coletiva dos alunos → acesso-alunos.json
- Banco de Provas: pastas, PDFs e catálogo → acervo/ e acervo-dados.js

## Instalação obrigatória pelo Felipe

Não basta copiar HTML e JS: para modificar arquivos hospedados, a API api/index.php deve executar em **PHP 8.1+** com sessões PHP, password_hash() e permissões de escrita. O código **não tem fallback para o GitHub**, para evitar publicar no destino errado.

1. Faça BACKUP COMPLETO dos arquivos atuais, especialmente gestao-dados.js, acervo-dados.js, acesso-alunos.json e toda a pasta acervo/.
2. Confirme que https://umaescolacompleta.com.br/essavagaeminha/ executa PHP 8.1+ via HTTPS; se for servidor estático, deve ser configurado antes de ativar o novo Painel.
3. Copie a versão atualizada do repositório para a MESMA pasta do aplicativo, preservando as subpastas, incluindo api/index.php, painel-api.js e scripts atualizados.
4. Crie SOMENTE NA HOSPEDAGEM o arquivo api/config.local.php a partir do modelo api/config.example.php. **Nunca publique config.local.php no GitHub.**
5. Gere dois hashes para **novas senhas administrativas fortes e exclusivas** no terminal do servidor. Exemplo de comando (substituir senha):
    php -r 'echo password_hash("SENHA_FORTE_UNICA", PASSWORD_DEFAULT), PHP_EOL;'
   Copie os hashes de ricardo_admin e felipe_admin para api/config.local.php. **Não reutilize a senha do antigo teste CSV.**
6. O arquivo config.local.php NÃO deve poder ser servido ao público. A regra api/.htaccess protege Apache; Nginx e outros exigem bloqueio equivalente. NÃO use servidor que exponha código-fonte PHP. Apague usuarios-teste.csv da hospedagem.
7. Configure permissões para a conta do PHP escrever em gestao-dados.js, acervo-dados.js, acesso-alunos.json, e criar pastas/PDFs em acervo/ e arquivos temporários nos respectivos diretórios. NÃO use chmod 777.
8. Ajuste upload_max_filesize >= 20M, post_max_size > 60M (exemplo 80M), max_file_uploads >= 15 e memory_limit compatível.
9. Certifique que sessões PHP funcionem por cookie HttpOnly/Secure/SameSite=Strict e que o HTTPS está ativo.
10. Abra https://umaescolacompleta.com.br/essavagaeminha/painel-login.html, use as novas credenciais cadastradas por Felipe e execute os testes abaixo.

## Testes antes de liberar

- Edite um aviso ou selo de Notas de Corte e clique Salvar e publicar: confirme que gestao-dados.js foi alterado no próprio servidor e a mudança aparece em outro dispositivo.
- Altere a senha coletiva no Painel e abra o aplicativo: a senha nova deve ser pedida aos alunos; mantenha a revalidação de 30 minutos.
- Crie uma pasta e envie um PDF pequeno: confira que a pasta/PDF estão em acervo/ e o catálogo acervo-dados.js reconhece o material.
- Tente gravar pela API sem login: deve retornar HTTP 401. Tente POST sem CSRF: deve retornar 403.
- Inspecione as requisições do Painel: não devem usar api.github.com.

## Segurança e limites

- O login dos administradores foi convertido para sessão autenticada no servidor. O antigo login por CSV público NÃO deve ser utilizado.
- A API tem validação de caminhos de escrita e detecção de edições simultâneas (SHA-256), e não aceita gravação genérica de arquivos fora da pasta do projeto.
- Os PDFs continuam públicos. **O acesso dos estudantes ainda é demonstrativo no navegador**: o login coletivo não impede acesso direto a PDFs/HTML. Uma proteção efetiva exigirá restringir a entrega de conteúdo no servidor.
- O GitHub Pages NÃO executa PHP; a versão nova do Painel NÃO poderá fazer login/publicar no GitHub Pages. Os testes devem ser feitos na hospedagem do colégio ou em servidor PHP de testes.
- O GitHub pode continuar como repositório do código-fonte. As alterações realizadas pelo Painel **não voltam automaticamente ao GitHub**. O Felipe deverá preservar e fazer backup dos arquivos atualizados para que futuras cópias do repositório não sobrescrevam as alterações de produção.
- api/config.local.php consta em .gitignore. Nunca inclua essa configuração no pacote público.

## Arquitetura

Navegador do administrador → painel-login.html → painel-api.js → API PHP em api/index.php → arquivos locais do site → alunos consultam as mudanças.

Nenhum token GitHub é solicitado, transmitido ou utilizado pelo Painel.
