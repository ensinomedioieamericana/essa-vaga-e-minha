<?php
/**
 * MODELO: copiar SOMENTE NO SERVIDOR como api/config.local.php.
 * Nunca subir config.local.php ao GitHub nem inserir senhas em texto aberto.
 *
 * 1. Gere um hash diferente para cada administrador:
 *    php -r 'echo password_hash("SENHA_FORTE_UNICA", PASSWORD_DEFAULT), PHP_EOL;'
 * 2. Cole o hash correspondente em cada conta abaixo.
 * 3. Elimine o arquivo usuarios-teste.csv da hospedagem pública.
 * 4. Ajuste as permissões do arquivo local para leitura do PHP e sem acesso público.
 */
return [
    'users' => [
        'ricardo_admin' => 'SUBSTITUIR_PELO_HASH_GERADO_LOCALMENTE',
        'felipe_admin' => 'SUBSTITUIR_PELO_OUTRO_HASH_GERADO_LOCALMENTE',
    ],
];
