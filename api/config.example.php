<?php
/**
 * MODELO de configuracao local, compativel com PHP 7.4.33.
 * Criar o arquivo api/config.local.php SOMENTE na hospedagem por FTP.
 * Nao adicionar este arquivo privado ao GitHub nem publicar senhas em texto claro.
 *
 * O Felipe NAO precisa de SSH: os hashes bcrypt podem ser gerados fora do servidor,
 * e o arquivo config.local.php pronto pode ser enviado pela conexao FTP.
 *
 * Os valores a seguir sao MARCADORES, nao credenciais validas.
 * Substituir cada marcador pelo hash bcrypt recebido em arquivo privado.
 *
 * Antes de enviar, verificar o bloqueio de leitura HTTP de api/config.local.php
 * via api/.htaccess (Apache) ou regra equivalente no servidor.
 */
return [
    'users' => [
        'ricardo_admin' => 'COLOCAR_HASH_BCRYPT_DE_RICARDO',
        'felipe_admin' => 'COLOCAR_HASH_BCRYPT_DE_FELIPE',
    ],
];
