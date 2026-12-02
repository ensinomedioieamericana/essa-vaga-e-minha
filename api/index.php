<?php
declare(strict_types=1);

/**
 * Essa Vaga É Minha! — API local de administração (compatível com PHP 7.4.33+).
 *
 * Publica apenas arquivos do próprio site, nunca no GitHub:
 *   gestao-dados.js, acesso-alunos.json, acervo-dados.js, arquivos PDF dentro da pasta acervo
 *
 * INSTALAÇÃO OBRIGATÓRIA: criar api/config.local.php somente no servidor
 * (não enviar ao repositório), a partir de config.example.php.
 * Sem usuários configurados a API falha fechada (HTTP 503).
 */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Pragma: no-cache');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');

function respond(int $code, array $body): void {
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function reject(int $code, string $message): void { respond($code, ['ok'=>false, 'error'=>$message]); }
function requireMethod(string $method): void {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $method) reject(405, 'Método não permitido.');
}
function readJson(int $max=2097152,bool $associative=true): array {
    $length=(int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length>$max) reject(413,'Dados acima do limite permitido.');
    $raw=file_get_contents('php://input',false,null,0,$max+1);
    if ($raw===false || strlen($raw)>$max) reject(413,'Envio grande demais.');
    try { $data=json_decode($raw,$associative,512,JSON_THROW_ON_ERROR); }
    catch (Throwable $e) { reject(400,'JSON inválido.'); }
    if(!$associative&&$data instanceof stdClass)$data=(array)$data;
    if (!is_array($data)) reject(400,'Corpo da requisição inválido.');
    return $data;
}
function jsonFile(string $path): array {
    $raw=@file_get_contents($path);
    if ($raw===false) reject(500,'Não foi possível ler o arquivo local: '.basename($path));
    try { $data=json_decode($raw,true,512,JSON_THROW_ON_ERROR); }
    catch (Throwable $e) { reject(500,'Arquivo JSON inválido: '.basename($path)); }
    if (!is_array($data)) reject(500,'Arquivo JSON incompatível.');
    return $data;
}
function sourceFile(string $path, string $variable,bool $associative=true): array {
    $raw=@file_get_contents($path);
    if ($raw===false) reject(500,'Não foi possível ler '.basename($path));
    $pattern='/window\.' . preg_quote($variable,'/') . '\s*=\s*(\{[\s\S]*\})\s*;\s*$/';
    if (!preg_match($pattern,$raw,$matches)) reject(500,'Formato de catálogo incompatível em '.basename($path));
    try { $data=json_decode($matches[1],$associative,512,JSON_THROW_ON_ERROR); }
    catch (Throwable $e) { reject(500,'Dados inválidos em '.basename($path)); }
    if(!$associative&&$data instanceof stdClass)$data=(array)$data;
    if (!is_array($data) || (int)($data['version']??0)!==1) reject(500,'Versão do catálogo incompatível.');
    return [$raw,$data];
}
function renderSource(string $variable,array $data): string {
    $flags=JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|
           JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_INVALID_UTF8_SUBSTITUTE;
    $json=json_encode($data,$flags);
    if ($json===false) reject(400,'Não foi possível codificar os dados.');
    return '/* Dados públicos administrados pelo Painel local do Instituto. */'."\n".
        'window.'.$variable.' = '.$json.";\n";
}
// Falhas de publicação devem lançar exceção, nunca chamar exit dentro da transação.
function atomicWrite(string $path,string $source,int $mode=0644): void {
    $folder=dirname($path);
    if (!is_dir($folder) || !is_writable($folder) || is_link($path))
        throw new UploadValidationError(500,'Sem permissão de publicação segura: '.basename($path));
    $tmp=@tempnam($folder,'.evm-');
    if ($tmp===false || realpath(dirname($tmp))!==realpath($folder)) {
        if(is_string($tmp)) @unlink($tmp);
        throw new UploadValidationError(500,'Não foi possível criar um arquivo temporário na pasta de '.basename($path).'.');
    }
    try {
        if (@file_put_contents($tmp,$source,LOCK_EX)!==strlen($source) ||
            @hash_file('sha256',$tmp)!==hash('sha256',$source))
            throw new UploadValidationError(500,'Falha na gravação ou verificação de '.basename($path).'.');
        if(!@chmod($tmp,$mode)&&$mode===0600)
            throw new UploadValidationError(500,'Não foi possível proteger o arquivo privado.');
        if (!@rename($tmp,$path))
            throw new UploadValidationError(500,'Não foi possível substituir '.basename($path).'. Verifique proprietário e permissões do arquivo e da pasta.');
    } finally { if (is_file($tmp)) @unlink($tmp); }
}
function withLock(callable $callback) {
    // Uma trava unica e permanente na pasta gravavel do proprio aplicativo.
    // Hosts compartilhados podem proibir criar arquivos em sys_get_temp_dir().
    // O arquivo .php vazio nao armazena segredos nem dados dos estudantes.
    // Nao remover a trava: o mesmo arquivo e usado por todas as publicacoes.
    $directory=realpath(dirname(__DIR__));
    if($directory===false || !is_writable($directory))
        reject(500,'A pasta do aplicativo não permite gravação pelo PHP. Peça ao Felipe para conferir as permissões de escrita da hospedagem.');
    $lockPath=$directory.'/.evm-publicacoes.lock.php';
    $handle=@fopen($lockPath,'c');
    if($handle===false)
        reject(500,'O servidor não conseguiu criar o bloqueio na pasta do aplicativo. Verifique as permissões da hospedagem.');
    if(!flock($handle,LOCK_EX)){
        fclose($handle);
        reject(500,'O servidor não conseguiu obter o bloqueio de publicação. Tente novamente ou consulte a hospedagem.');
    }
    try { return $callback(); }
    finally { flock($handle,LOCK_UN); fclose($handle); }
}
function expectedHash(string $current,array $request): void {
    if (empty($request['expected_hash']) || !is_string($request['expected_hash']) ||
        !hash_equals(hash('sha256',$current),$request['expected_hash']))
        reject(409,'O conteúdo foi alterado por outra pessoa. Recarregue o Painel antes de salvar.');
}
function normalizeYear($value): string {
    $s=(string)$value;
    if (!preg_match('/^(19|20)\d{2}$/D',$s) || (int)$s<1990 || (int)$s>2099)
        reject(400,'Ano de prova inválido.');
    return $s;
}
function requireFolder($value,bool $allowEmpty=true): string {
    $folder=(string)$value;
    if ($allowEmpty && $folder==='')return '';
    if (strlen($folder)>320 || !preg_match('/^[a-z0-9-]+(?:\/[a-z0-9-]+){0,3}$/D',$folder))
        reject(400,'Nome da pasta inválido. Utilize até quatro níveis, com letras, números e hífens.');
    return $folder;
}
function institution(array $catalog,string $id): array {
    foreach ($catalog['institutions'] as $entry)
        if (($entry['id']??'')===$id) return $entry;
    reject(400,'Vestibular não encontrado no catálogo.');
}
function addFolder(array &$catalog,string $id,string $year,string $folder): void {
    foreach ($catalog['institutions'] as &$entry) {
        if (($entry['id']??'')!==$id)continue;
        if (!isset($entry['folders']) || !is_array($entry['folders']))$entry['folders']=[];
        if (!isset($entry['folders'][$year]) || !is_array($entry['folders'][$year]))$entry['folders'][$year]=[];
        $segments=explode('/',$folder);
        for ($i=1;$i<=count($segments);$i++)
            $entry['folders'][$year][]=implode('/',array_slice($segments,0,$i));
        $entry['folders'][$year]=array_values(array_unique($entry['folders'][$year]));
        sort($entry['folders'][$year],SORT_STRING);
        return;
    }
    reject(400,'Vestibular não encontrado.');
}
class UploadValidationError extends RuntimeException {
    private $httpStatus;
    public function __construct(int $httpStatus,string $message){
        parent::__construct($message);
        $this->httpStatus=$httpStatus;
    }
    public function httpStatus(): int { return $this->httpStatus; }
}
set_exception_handler(function(Throwable $error): void {
    if($error instanceof UploadValidationError) reject($error->httpStatus(),$error->getMessage());
    error_log('EVM publicação: '.$error->getMessage());
    reject(500,'Falha interna de publicação. Consulte os logs PHP da hospedagem.');
});

// Teste real de criação, leitura e renomeação em um diretório, sem alterar dados.
function probePublicationDirectory(string $directory): array {
    $result=['exists'=>is_dir($directory),'writable'=>is_writable($directory),
        'create'=>false,'read'=>false,'rename'=>false,'cleanup'=>true];
    if(!$result['exists']||is_link($directory))return $result;
    $base=$directory.'/.evm-upload-'.bin2hex(random_bytes(16));
    $first=$base.'.tmp';$second=$base.'-renamed.tmp';
    $payload=bin2hex(random_bytes(16));
    try {
        $handle=@fopen($first,'x');
        if($handle===false)return $result;
        $result['create']=fwrite($handle,$payload)===strlen($payload);
        fclose($handle);
        $result['read']=@file_get_contents($first)===$payload;
        if($result['read'])$result['rename']=@rename($first,$second)&&@file_get_contents($second)===$payload;
    } finally {
        if(is_file($first)&&!@unlink($first))$result['cleanup']=false;
        if(is_file($second)&&!@unlink($second))$result['cleanup']=false;
    }
    return $result;
}

function validateStagedPdf(string $stage,string $filename,string $expectedSha): void {
    // Ler somente depois de mover: algumas hospedagens bloqueiam hash_file()
    // no upload_tmp_dir, mesmo com is_uploaded_file() retornando true.
    $actualSha=@hash_file('sha256',$stage);
    if(!is_string($actualSha))
        throw new UploadValidationError(500,'O PHP recebeu '.$filename.', mas não conseguiu ler o PDF depois de movê-lo para a pasta do site. Peça ao suporte para verificar open_basedir e permissões do acervo.');
    if(!hash_equals($expectedSha,$actualSha))
        throw new UploadValidationError(400,'O PDF '.$filename.' foi alterado ou interrompido durante o envio (SHA-256 diferente). Confira as configurações de upload da hospedagem.');
    $head=@file_get_contents($stage,false,null,0,1024);
    if($head===false||strlen($head)<8)
        throw new UploadValidationError(500,'Não foi possível ler o cabeçalho de '.$filename.' na pasta do acervo.');
    $position=strpos($head,'%PDF-');
    $prefix=$position===false?'':substr($head,0,$position);
    $paddingIsSafe=($prefix===''||preg_match('/^(?:\xEF\xBB\xBF)?[\x00\x09\x0A\x0D\x20]*$/D',$prefix)===1);
    if($position===false||$position>1024||!$paddingIsSafe||
       !preg_match('/^%PDF-[0-9]\.[0-9]/',substr($head,$position))){
        $sample=bin2hex(substr($head,0,8));
        throw new UploadValidationError(400,'O arquivo '.$filename.' não possui um cabeçalho PDF válido (hex: '.$sample.').');
    }
}

// Somente arquivos e pastas recém-criados no acervo público.
// O grupo de colaboração é o grupo da pasta pai, configurado pela hospedagem.
// Não ampliar escrita para um grupo diferente se chgrp não for permitido.
function setAcervoPermissions(string $path,string $parent,bool $directory): void {
    clearstatcache(true,$parent);
    clearstatcache(true,$path);
    $parentGroup=@filegroup($parent);
    $fileGroup=@filegroup($path);
    if($parentGroup!==false && $fileGroup!==$parentGroup){
        @chgrp($path,$parentGroup);
        clearstatcache(true,$path);
        $fileGroup=@filegroup($path);
    }
    $shared=$parentGroup!==false && $fileGroup!==false && $fileGroup===$parentGroup;
    $mode=$directory?($shared?02775:0755):($shared?0664:0644);
    if(!@chmod($path,$mode))
        error_log('EVM acervo: não foi possível ajustar o modo de '.basename($path));
    if(!$shared)
        error_log('EVM acervo: grupo diferente da pasta pai em '.basename($path).'; verificar grupo/ACL do PHP e FTP.');
}

function safeDirectory(string $acervo,string $subpath): string {
    if (!is_dir($acervo) || is_link($acervo)) reject(500,'A pasta acervo não está disponível com segurança.');
    $path=$acervo;
    foreach (explode('/',$subpath) as $segment) {
        if (!preg_match('/^[a-z0-9-]+$/D',$segment))reject(400,'Pasta inválida.');
        $path.='/'.$segment;
        if (is_link($path))reject(400,'Caminhos simbólicos não são permitidos no acervo.');
        if (!is_dir($path)) {
            if(!@mkdir($path,0755))reject(500,'Não foi possível criar a pasta do acervo.');
            setAcervoPermissions($path,dirname($path),true);
        }
        if (!is_dir($path))reject(500,'O caminho escolhido não é uma pasta.');
    }
    return $path;
}
function adminSessionValid(array $cfg): bool {
    $name=$_SESSION['evm_admin']??null;
    $start=$_SESSION['evm_login_at']??null;
    $signature=$_SESSION['evm_admin_signature']??null;
    $hash=is_string($name)?($cfg['users'][$name]??null):null;
    return is_string($hash)&&is_int($start)&&time()-$start<=7200&&
        is_string($signature)&&hash_equals(hash('sha256',$hash),$signature);
}
function requireAdmin(): string {
    $name=$_SESSION['evm_admin']??null;
    $start=$_SESSION['evm_login_at']??null;
    if (!adminSessionValid($GLOBALS['config'])) {
        unset($_SESSION['evm_admin'],$_SESSION['evm_login_at'],$_SESSION['evm_admin_signature']);
        reject(401,'Sessão administrativa expirada. Entre novamente.');
    }
    return $name;
}
function requireCsrf(array $payload=[]): void {
    $token=$_SERVER['HTTP_X_CSRF_TOKEN']??($payload['csrf']??'');
    if (!is_string($token)||!hash_equals((string)($_SESSION['evm_csrf']??''),$token))
        reject(403,'Sessão inválida. Recarregue a página para tentar novamente.');
    $origin=$_SERVER['HTTP_ORIGIN']??'';
    if ($origin!=='') {
        $host=parse_url($origin,PHP_URL_HOST);
        $serverHost=explode(':',$_SERVER['HTTP_HOST']??'')[0];
        if (!is_string($host)||strcasecmp($host,$serverHost)!==0)
            reject(403,'Origem não autorizada.');
    }
}
function currentConfig(): array {
    $file=__DIR__.'/config.local.php';
    if (!is_file($file))reject(503,'API local não configurada. O Felipe precisa criar api/config.local.php no servidor do Instituto.');
    $cfg=require $file;
    if (!is_array($cfg)||!isset($cfg['users'])||!is_array($cfg['users'])||count($cfg['users'])===0)
        reject(503,'Não há contas administrativas configuradas no servidor.');
    // Arquivo privado gerado exclusivamente pela API. Não usar require:
    // leitura direta evita que OPcache mantenha usuários antigos.
    $store=__DIR__.'/admins.secret.php';
    if(is_link($store))reject(503,'Arquivo privado de administradores inválido.');
    if(file_exists($store)){
        $raw=@file_get_contents($store);
        $prefix="<?php http_response_code(404); exit; ?>\n";
        if(!is_string($raw)||strpos($raw,$prefix)!==0)
            reject(503,'Não foi possível ler as contas administrativas. Consulte o suporte.');
        try{$users=json_decode(substr($raw,strlen($prefix)),true,512,JSON_THROW_ON_ERROR);}
        catch(Throwable $e){reject(503,'Arquivo de contas administrativas inválido.');}
        if(!is_array($users)||!count($users))reject(503,'Nenhuma conta administrativa disponível.');
        foreach($users as $name=>$hash)
            if(!is_string($name)||!is_string($hash)||!password_get_info($hash)['algo'])
                reject(503,'Arquivo de contas administrativas inválido.');
        $cfg['users']=$users;
    }
    return $cfg;
}
function adminList(array $cfg,string $current): array {
    $rows=[];
    foreach($cfg['users'] as $name=>$hash)
        $rows[]=['username'=>(string)$name,'current'=>(string)$name===$current];
    usort($rows,fn($a,$b)=>strcmp($a['username'],$b['username']));
    return $rows;
}
function rateLimit(string $ip,bool $checkOnly): void {
    $name=sys_get_temp_dir().'/evm-login-attempts-'.hash('sha256',__DIR__.'|'.$ip).'.json';
    $fp=@fopen($name,'c+');
    if (!$fp)return;
    try {
        if (!flock($fp,LOCK_EX))return;
        $stored=json_decode(stream_get_contents($fp),true);
        $stored=is_array($stored)?$stored:[];
        $recent=array_values(array_filter($stored,fn($t)=>is_int($t)&&$t>time()-900));
        if(count($recent)>=6)reject(429,'Muitas tentativas. Aguarde 15 minutos para tentar novamente.');
        if (!$checkOnly) {
            $recent[]=time();ftruncate($fp,0);rewind($fp);fwrite($fp,json_encode($recent));fflush($fp);
        }
    } finally {flock($fp,LOCK_UN);fclose($fp);}
}
function clearRateLimit(string $ip): void {
    @unlink(sys_get_temp_dir().'/evm-login-attempts-'.hash('sha256',__DIR__.'|'.$ip).'.json');
}


// Catálogo público dinâmico: só lê os vestibulares e os anos autorizados.
// Mantém os títulos, fases, links e PDFs fragmentados do catálogo histórico.
// Não exige sessão de editor, não grava arquivos e não expõe caminhos físicos.
function publicPdfName(string $name): bool {
    return $name!=='' && $name[0]!=='.' && preg_match('//u',$name)===1 &&
        preg_match('/\.pdf$/iD',$name)===1 && strpos($name,'..')===false &&
        !preg_match('/[\x00-\x1f\x7f?#%\\\\]/',$name);
}

// Resolve somente documentos de um vestibular/ano, sem seguir links simbólicos.
// A pasta pode não existir (cadastro antigo), mas jamais é criada na exclusão.
function deletionPdfPath(string $root,string $id,string $year,string $relative,bool $part=false): string {
    $prefix='acervo/'.$id.'/'.$year.'/';
    if(!preg_match('/^[a-z0-9-]+$/D',$id)||strpos($relative,$prefix)!==0||strlen($relative)>1024)
        throw new UploadValidationError(400,'Caminho de documento não autorizado.');
    $segments=explode('/',substr($relative,strlen($prefix)));
    $name=array_pop($segments);
    if(count($segments)>4)throw new UploadValidationError(400,'Pasta de documento inválida.');
    foreach($segments as $segment)
        if(!preg_match('/^[a-z0-9-]+$/D',$segment))
            throw new UploadValidationError(400,'Pasta de documento inválida.');
    $pdfName=$part?preg_replace('/\.part\d{2,3}$/D','',$name):$name;
    if(($part&&$pdfName===$name)||!publicPdfName($pdfName))
        throw new UploadValidationError(400,'Somente PDFs e suas partes cadastradas podem ser excluídos.');
    $path=$root;
    foreach(explode('/',$relative) as $segment){
        $path.='/'.$segment;
        if(is_link($path))throw new UploadValidationError(400,'Links simbólicos não podem ser excluídos pelo Painel.');
        if($path!==$root.'/'.$relative&&file_exists($path)&&!is_dir($path))
            throw new UploadValidationError(400,'Caminho de documento inválido.');
    }
    if(file_exists($path)&&!is_file($path))
        throw new UploadValidationError(400,'O destino não é um arquivo PDF.');
    return $path;
}

function publicPdfReady(string $path): bool {
    if(is_link($path)||!is_file($path)||!is_readable($path))return false;
    $handle=@fopen($path,'rb');
    if($handle===false)return false;
    try {
        $head=fread($handle,1024);
        if(!is_string($head)||!preg_match('/^(?:\xEF\xBB\xBF)?[\x00\x09\x0a\x0d\x20]*%PDF-[0-9]\.[0-9]/',$head))return false;
        // Evita anunciar um PDF que ainda esteja sendo copiado por FTP.
        $stat=fstat($handle);
        if(!$stat||$stat['size']<8)return false;
        if(fseek($handle,-min(4096,$stat['size']),SEEK_END)!==0)return false;
        $tail=stream_get_contents($handle);
        return is_string($tail)&&strpos($tail,'%%EOF')!==false;
    } finally { fclose($handle); }
}
function scanPublicPdfs(string $directory,string $relative,int $depth,array &$found,int &$budget): void {
    if($depth>4||is_link($directory)||!is_dir($directory))return;
    if(!is_readable($directory))throw new RuntimeException('Sem permissão de leitura em uma pasta do acervo.');
    $entries=@scandir($directory);
    if($entries===false)throw new RuntimeException('Falha de leitura do acervo.');
    foreach($entries as $name){
        if($name===''||$name[0]==='.')continue;
        if(--$budget<0)throw new RuntimeException('Limite de leitura do acervo excedido.');
        $path=$directory.'/'.$name;
        if(is_link($path))continue;
        if(is_dir($path)){
            if($depth<4&&preg_match('/^[a-z0-9-]+$/D',$name))
                scanPublicPdfs($path,$relative.'/'.$name,$depth+1,$found,$budget);
        }elseif(publicPdfName($name)&&is_file($path)&&is_readable($path)){
            $found[$relative.'/'.$name]=$path;
        }
    }
}
function publicCatalog(string $root): array {
    [$source,$catalog]=sourceFile($root.'/acervo-dados.js','EVM_ACERVO');
    $acervo=$root.'/acervo';
    if(!is_dir($acervo)||is_link($acervo)||!is_readable($acervo))
        reject(503,'A pasta do acervo não está disponível para leitura pelo PHP.');
    if(!isset($catalog['institutions'])||!is_array($catalog['institutions']))
        reject(500,'Catálogo de instituições inválido.');
    $budget=20000;
    foreach($catalog['institutions'] as &$inst){
        $id=$inst['id']??'';
        if(!is_string($id)||!preg_match('/^[a-z0-9-]+$/D',$id))continue;
        $base=$acervo.'/'.$id;
        if(!is_dir($base)||is_link($base))continue;
        $years=@scandir($base);
        if($years===false)throw new RuntimeException('Falha de leitura de vestibular.');
        if(!isset($inst['years'])||!is_array($inst['years']))$inst['years']=[];
        foreach($years as $year){
            if(!preg_match('/^(19|20)\d{2}$/D',$year)||(int)$year<1990||(int)$year>2099)continue;
            $directory=$base.'/'.$year;
            if(!is_dir($directory)||is_link($directory))continue;
            $found=[];
            scanPublicPdfs($directory,'acervo/'.$id.'/'.$year,0,$found,$budget);
            if(!$found)continue;
            $rows=$inst['years'][$year]??[];
            $known=[];
            foreach($rows as &$doc){
                $file=$doc['file']??'';
                if(!is_string($file))continue;
                $known[$file]=true;
                // Um PDF inteiro já publicado tem preferência sobre partes antigas,
                // mas apenas se o arquivo completo passar pela verificação.
                if(isset($found[$file])&&(!empty($doc['pending'])||!empty($doc['parts']))&&publicPdfReady($found[$file])){
                    unset($doc['pending'],$doc['parts']);
                    $doc['size']=(int)@filesize($found[$file]);
                }
            }
            unset($doc);
            foreach($found as $file=>$physical){
                if(isset($known[$file])||!publicPdfReady($physical))continue;
                $name=pathinfo($file,PATHINFO_FILENAME);
                $n=strtolower($name);
                $type=strpos($n,'gabarito')!==false?'gabarito':
                    (preg_match('/resposta|resolu|coment|corre/',$n)?'resolucao':'prova');
                $folder=implode(' / ',array_slice(explode('/',$file),3,-1));
                $rows[]=['title'=>$inst['name'].' '.$year.' · '.($folder!==''?$folder.' · ':'').
                    trim(str_replace(['_','-'],' ',$name)),
                    'type'=>$type,'file'=>$file,'size'=>(int)@filesize($physical),'detected'=>true];
            }
            if($rows)$inst['years'][$year]=$rows;
        }
        uksort($inst['years'],fn($a,$b)=>(int)$b<=>(int)$a);
    }
    unset($inst);
    return $catalog;
}

if(($_GET['action']??'')==='acervo-publico'){
    requireMethod('GET');
    $root=realpath(dirname(__DIR__));
    if($root===false)reject(503,'Acervo indisponível.');
    respond(200,['ok'=>true,'data'=>publicCatalog($root)]);
}

// Configurar cookies SOMENTE HTTPS para não expor credenciais de administração.
$https=(!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS'])!=='off')
    || (($_SERVER['SERVER_PORT']??'')==='443');
if (!$https && !in_array($_SERVER['HTTP_HOST']??'', ['localhost','127.0.0.1','localhost:8000'],true))
    reject(503,'O login administrativo exige HTTPS habilitado no servidor.');
$cookiePath=rtrim(dirname(dirname($_SERVER['SCRIPT_NAME']??'/api/index.php')),'/');
if($cookiePath==='')$cookiePath='/';
if(substr($cookiePath,-1)!=='/')$cookiePath.='/';
ini_set('session.use_strict_mode','1');
ini_set('session.use_only_cookies','1');
ini_set('session.gc_maxlifetime','7200');
session_name('EVM_EDITOR_SESS');
session_set_cookie_params(['lifetime'=>0,'path'=>$cookiePath,'secure'=>$https,'httponly'=>true,'samesite'=>'Strict']);
session_start();
if(!isset($_SESSION['evm_csrf']) || !is_string($_SESSION['evm_csrf']))
    $_SESSION['evm_csrf']=bin2hex(random_bytes(32));

$action=(string)($_GET['action']??'');
$method=(string)($_SERVER['REQUEST_METHOD']??'GET');
$config=currentConfig();
$root=realpath(dirname(__DIR__));
if(!$root)reject(500,'Pasta do aplicativo indisponível.');

if ($action==='status') {
    requireMethod('GET');
    $name=$_SESSION['evm_admin']??null;$started=$_SESSION['evm_login_at']??null;
    $valid=adminSessionValid($config);
    respond(200,['ok'=>true,'authenticated'=>$valid,'username'=>$valid?$name:null,'csrf'=>$_SESSION['evm_csrf']]);
}
if ($action==='login') {
    requireMethod('POST');
    $body=readJson(8192);requireCsrf($body);
    $username=(string)($body['username']??'');
    $password=(string)($body['password']??'');
    if(strlen($username)>80||strlen($password)>512)reject(400,'Credenciais inválidas.');
    $ip=(string)($_SERVER['REMOTE_ADDR']??'unknown');
    rateLimit($ip,true);
    $hash=$config['users'][$username]??null;
    if (!is_string($hash)||!password_verify($password,$hash)) {
        rateLimit($ip,false);
        reject(401,'Usuário ou senha incorretos.');
    }
    clearRateLimit($ip);
    session_regenerate_id(true);
    $_SESSION['evm_admin']=$username;
    $_SESSION['evm_admin_signature']=hash('sha256',$hash);
    $_SESSION['evm_login_at']=time();
    $_SESSION['evm_csrf']=bin2hex(random_bytes(32));
    respond(200,['ok'=>true,'authenticated'=>true,'username'=>$username,'csrf'=>$_SESSION['evm_csrf']]);
}
if($action==='logout'){
    requireMethod('POST');
    $data=readJson(4096);requireCsrf($data);requireAdmin();
    $_SESSION=[];session_regenerate_id(true);
    $_SESSION['evm_csrf']=bin2hex(random_bytes(32));
    respond(200,['ok'=>true]);
}

$admin=requireAdmin();
if($method==='POST')requireCsrf();

if($action==='administradores'){
    if($method==='GET')respond(200,['ok'=>true,'data'=>adminList($config,$admin)]);
    requireMethod('POST');
    $body=readJson(16384);
    $op=$body['operation']??'';
    $name=$body['username']??null;
    $currentPassword=$body['current_password']??null;
    if(!in_array($op,['add','password','delete'],true)||!is_string($name)||
       !preg_match('/^[a-zA-Z][a-zA-Z0-9_.-]{2,63}$/D',$name)||
       !is_string($currentPassword)||$currentPassword===''||strlen($currentPassword)>512)
        reject(400,'Informe um usuário válido e a senha da sua conta atual.');
    $newPassword=$body['new_password']??null;
    // PHP 7.4 usa bcrypt: não permitir truncamento silencioso após 72 bytes.
    if($op!=='delete'&&(!is_string($newPassword)||preg_match('/\A.{12,}\z/us',$newPassword)!==1||
       strlen($newPassword)>72||strpos($newPassword,"\0")!==false||trim($newPassword)===''))
        reject(400,'A nova senha deve ter pelo menos 12 caracteres (máximo de 72 bytes).');
    $result=withLock(function()use($op,$name,$currentPassword,$newPassword,$admin):array{
        $fresh=currentConfig();
        if(!adminSessionValid($fresh))reject(401,'Sua sessão mudou. Entre novamente no Painel.');
        $users=$fresh['users'];
        $ip=(string)($_SERVER['REMOTE_ADDR']??'unknown').'|admin-reauth|'.$admin;
        // Limite também na sessão, mesmo se o diretório temporário do PHP estiver indisponível.
        $attempts=$_SESSION['evm_admin_reauth_attempts']??[];
        $attempts=is_array($attempts)?array_values(array_filter($attempts,fn($t)=>is_int($t)&&$t>time()-900)):[];
        if(count($attempts)>=6)reject(429,'Muitas tentativas de confirmação. Aguarde 15 minutos.');
        rateLimit($ip,true);
        if(!password_verify($currentPassword,$users[$admin])){
            $attempts[]=time();
            $_SESSION['evm_admin_reauth_attempts']=$attempts;
            rateLimit($ip,false);
            reject(403,'A senha da sua conta administrativa está incorreta.');
        }
        unset($_SESSION['evm_admin_reauth_attempts']);
        clearRateLimit($ip);
        if($op==='add'){
            foreach(array_keys($users) as $existing)
                if(strcasecmp((string)$existing,$name)===0)reject(409,'Esse usuário já existe.');
            if(count($users)>=100)reject(400,'Limite de contas administrativas atingido.');
        }elseif(!isset($users[$name]))reject(404,'Conta não encontrada.');
        if($op==='delete'){
            if($name===$admin||count($users)<=1)reject(400,'Não é permitido excluir sua própria conta nem o último administrador.');
            unset($users[$name]);
        }else{
            $hash=password_hash($newPassword,PASSWORD_BCRYPT);
            if(!is_string($hash))reject(500,'Não foi possível proteger a nova senha.');
            $users[$name]=$hash;
        }
        $source="<?php http_response_code(404); exit; ?>\n".
            json_encode($users,JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR)."\n";
        atomicWrite(__DIR__.'/admins.secret.php',$source,0600);
        $fresh['users']=$users;
        return ['data'=>adminList($fresh,$admin),'reauth'=>$op==='password'&&$name===$admin];
    });
    if($result['reauth']){
        $_SESSION=[];session_regenerate_id(true);
        $_SESSION['evm_csrf']=bin2hex(random_bytes(32));
    }
    respond(200,['ok'=>true,'data'=>$result['data'],'reauth'=>$result['reauth'],
        'message'=>$op==='delete'?'Administrador excluído.':($op==='add'?'Administrador cadastrado.':'Senha administrativa alterada.')]);
}
if($action==='biblioteca'){
    $path=$root.'/biblioteca-dados.js';
    if($method==='GET'){
        [$source,$data]=sourceFile($path,'EVM_BIBLIOTECA');
        respond(200,['ok'=>true,'data'=>$data,'hash'=>hash('sha256',$source)]);
    }
    requireMethod('POST');
    $body=readJson(1048576);
    $items=$body['items']??null;
    if(!is_array($items)||array_values($items)!==$items||count($items)>200)
        reject(400,'Lista de materiais inválida.');
    $clean=[];$ids=[];
    foreach($items as $item){
        if(!is_array($item))reject(400,'Material inválido.');
        $id=$item['id']??null;$title=$item['title']??null;$url=$item['url']??null;
        $group=$item['group']??null;$description=$item['description']??'';$tag=$item['tag']??'';
        if(!is_string($id)||!preg_match('/^[a-z0-9-]{1,80}$/D',$id)||isset($ids[$id])||
           !is_string($title)||trim($title)===''||strlen($title)>480||
           !is_string($description)||strlen($description)>1600||!is_string($tag)||strlen($tag)>160||
           !in_array($group,['tutorial','material'],true)||!is_string($url)||strlen($url)>4096||
           preg_match('/[\x00-\x20\x7f\\\\]/',$url))
            reject(400,'Preencha os campos de cada botão da Biblioteca.');
        $parts=parse_url($url);
        if(!is_array($parts)||strtolower($parts['scheme']??'')!=='https'||
           empty($parts['host'])||isset($parts['user'])||isset($parts['pass'])||
           !filter_var($url,FILTER_VALIDATE_URL))
            reject(400,'Os links da Biblioteca precisam ser endereços HTTPS válidos, sem credenciais.');
        $ids[$id]=true;
        $clean[]=['id'=>$id,'title'=>trim($title),'url'=>$url,'group'=>$group,'description'=>trim($description),'tag'=>trim($tag)];
    }
    $data=['version'=>1,'items'=>$clean];
    $hash=withLock(function()use($path,$body,$data):string{
        [$source,$old]=sourceFile($path,'EVM_BIBLIOTECA');
        expectedHash($source,$body);
        $new=renderSource('EVM_BIBLIOTECA',$data);
        atomicWrite($path,$new);
        return hash('sha256',$new);
    });
    respond(200,['ok'=>true,'data'=>$data,'hash'=>$hash,'message'=>'Biblioteca e Serviços atualizados no servidor.']);
}

if($action==='gestao' || $action==='catalogo'){
    $isGestao=$action==='gestao';
    $path=$root.'/'.($isGestao?'gestao-dados.js':'acervo-dados.js');
    $variable=$isGestao?'EVM_GESTAO':'EVM_ACERVO';
    if($method==='GET'){
        [$source,$state]=sourceFile($path,$variable,!$isGestao);
        respond(200,['ok'=>true,'data'=>$state,'hash'=>hash('sha256',$source)]);
    }
    requireMethod('POST');
    if($action==='catalogo')reject(405,'Catálogo é atualizado pelos recursos de pastas e PDFs.');
    $body=readJson(2097152,false);
    // Preservar mapas JSON vazios como objetos e não como listas. Somente a
    // raiz é convertida em array para manter a compatibilidade com renderSource.
    if(isset($body['data'])&&$body['data'] instanceof stdClass)$body['data']=(array)$body['data'];
    if(!isset($body['data'])||!is_array($body['data'])||
       (int)($body['data']['version']??0)!==1||
       !isset($body['data']['calendar'],$body['data']['notes'],$body['data']['olympiads'],$body['data']['notices']))
        reject(400,'Dados de gestão incompatíveis.');
    // Aceitar e reparar mapas vazios legados, gravados pela API antiga.
    foreach(['notes','cutoffBadges'] as $key){
        if(isset($body['data'][$key])&&$body['data'][$key]===[])$body['data'][$key]=new stdClass();
    }
    if(!($body['data']['notes'] instanceof stdClass))
        reject(400,'Formato de notas de corte incompatível.');
    withLock(function() use($path,$variable,$body):void {
        [$source,$old]=sourceFile($path,$variable);
        expectedHash($source,$body);
        atomicWrite($path,renderSource($variable,$body['data']));
    });
    respond(200,['ok'=>true,'message'=>'Conteúdo salvo diretamente no site do Instituto.']);
}
if($action==='senha'){
    $path=$root.'/acesso-alunos.json';
    if($method==='GET'){
        $raw=@file_get_contents($path);
        if($raw===false)reject(500,'Não foi possível ler a configuração da senha.');
        respond(200,['ok'=>true,'data'=>jsonFile($path),'hash'=>hash('sha256',$raw)]);
    }
    requireMethod('POST');
    $body=readJson(8192);
    $password=$body['password']??null;
    if(!is_string($password)||$password===''||strlen($password)>1024)
        reject(400,'Informe uma senha coletiva válida.');
    $data=withLock(function()use($path,$body,$password,$admin):array {
        $raw=@file_get_contents($path);
        if($raw===false)reject(500,'Não foi possível ler a configuração atual.');
        expectedHash($raw,$body);
        $data=jsonFile($path);
        if(($data['version']??null)!==1||($data['purpose']??'')!=='senha-coletiva-alunos')
            reject(500,'Configuração de acesso incompatível.');
        $salt=random_bytes(16);
        $data['configured']=true;
        $data['student_login_enabled']=true;
        $data['algorithm']='PBKDF2-SHA256';
        $data['iterations']=210000;
        $data['salt']=bin2hex($salt);
        $data['hash']=hash_pbkdf2('sha256',$password,$salt,210000,64,false);
        $data['updated_at']=gmdate('c');
        $data['updated_by']=$admin;
        atomicWrite($path,json_encode($data,JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)."\n");
        return $data;
    });
    respond(200,['ok'=>true,'data'=>$data,'message'=>'Senha coletiva atualizada diretamente no servidor.']);
}
if($action==='diagnostico-acervo'){
    requireMethod('POST');
    $body=readJson(8192);
    $id=(string)($body['institution']??'');
    $year=normalizeYear($body['year']??'');
    $folder=requireFolder($body['folder']??'',true);
    $catalogPath=$root.'/acervo-dados.js';
    [$source,$catalog]=sourceFile($catalogPath,'EVM_ACERVO');
    $inst=institution($catalog,$id);
    $relative='acervo/'.$id.'/'.$year.($folder!==''?'/'.$folder:'');
    $directory=$root;
    $nearest='';
    foreach(explode('/',$relative) as $segment){
        $next=$directory.'/'.$segment;
        if(is_link($next))reject(400,'Caminho simbólico não autorizado no acervo.');
        if(!is_dir($next))break;
        $directory=$next;
        $nearest.=($nearest===''?'':'/').$segment;
    }
    $registered=[];$missing=[];$orphans=[];
    $known=[];
    foreach($inst['years'][$year]??[] as $doc){
        $file=$doc['file']??'';
        if(!is_string($file)||dirname($file)!==$relative)continue;
        $known[basename($file)]=true;
        $registered[]=basename($file);
        if(!is_readable($root.'/'.$file)){
            $parts=$doc['parts']??[];
            if(!$parts||count(array_filter($parts,fn($p)=>is_string($p)&&is_readable($root.'/'.$p)))!==count($parts))
                $missing[]=basename($file);
        }
    }
    if($nearest===$relative){
        foreach(@scandir($directory)?:[] as $name)
            if(preg_match('/^[a-z0-9-]+\.pdf$/iD',$name)&&!isset($known[$name])&&is_file($directory.'/'.$name)&&!is_link($directory.'/'.$name))
                $orphans[]=$name;
    }
    respond(200,['ok'=>true,'data'=>[
        'catalog_readable'=>is_readable($catalogPath),
        'catalog_file_writable'=>is_writable($catalogPath),
        'catalog_hash'=>hash('sha256',$source),
        'catalog_directory'=>probePublicationDirectory($root),
        'destination'=>$relative,
        'existing_directory'=>$nearest,
        'destination_exists'=>$nearest===$relative,
        'destination_directory'=>probePublicationDirectory($directory),
        'registered'=>$registered,'missing'=>$missing,'orphans'=>$orphans,
        'upload_max_filesize'=>ini_get('upload_max_filesize'),
        'post_max_size'=>ini_get('post_max_size')
    ]]);
}
if($action==='excluir-pdf'){
    requireMethod('POST');
    $body=readJson(8192);
    $id=(string)($body['institution']??'');
    $year=normalizeYear($body['year']??'');
    $file=$body['file']??null;
    if(!is_string($file)||($body['confirm']??false)!==true)
        reject(400,'Confirme a exclusão de um único PDF.');
    $catalogPath=$root.'/acervo-dados.js';
    $result=withLock(function()use($root,$catalogPath,$id,$year,$file,$body):array{
        [$source,$catalog]=sourceFile($catalogPath,'EVM_ACERVO');
        expectedHash($source,$body);
        $inst=institution($catalog,$id);
        $main=deletionPdfPath($root,$id,$year,$file);
        $targets=[$file=>$main];
        $registered=false;
        foreach($inst['years'][$year]??[] as $doc){
            if(($doc['file']??'')!==$file)continue;
            $registered=true;
            foreach($doc['parts']??[] as $part){
                if(!is_string($part)||!preg_match('/^'.preg_quote($file,'/').'\.part\d{2,3}$/D',$part))
                    throw new UploadValidationError(409,'Partes do PDF incompatíveis. Solicite revisão do catálogo.');
                $targets[$part]=deletionPdfPath($root,$id,$year,$part,true);
            }
        }
        if(!$registered&&!is_file($main))
            throw new UploadValidationError(404,'O PDF já não está no servidor. Atualize a lista.');
        // Não remover partes ou arquivos referenciados por outro cadastro.
        foreach($catalog['institutions'] as $other){
            foreach($other['years']??[] as $otherYear=>$rows){
                foreach($rows as $row){
                    if(($other['id']??'')===$id&&(string)$otherYear===$year&&($row['file']??'')===$file)continue;
                    $refs=array_merge([$row['file']??null],is_array($row['parts']??null)?$row['parts']:[]);
                    foreach($refs as $ref)
                        if(is_string($ref)&&isset($targets[$ref]))
                            throw new UploadValidationError(409,'Este arquivo é usado por outro cadastro. Solicite revisão do catálogo.');
                }
            }
        }
        if($registered){
            foreach($catalog['institutions'] as &$entry){
                if(($entry['id']??'')!==$id)continue;
                $entry['years'][$year]=array_values(array_filter($entry['years'][$year]??[],fn($doc)=>($doc['file']??'')!==$file));
                break;
            }
            unset($entry);
        }
        // Primeiro tirar os arquivos dos nomes públicos, usando a mesma proteção
        // dos temporários de upload. Se o catálogo falhar, restaurar os nomes.
        $staged=[];
        try{
            foreach($targets as $relative=>$physical){
                clearstatcache(true,$physical);
                if(!is_file($physical))continue;
                $folder=dirname($physical);
                if(!is_writable($folder))
                    throw new UploadValidationError(403,'O PHP não tem permissão de exclusão na pasta de '.basename($physical).'. Peça ao Felipe para verificar grupo e ACL.');
                $temp=$folder.'/.evm-upload-'.bin2hex(random_bytes(16)).'.tmp';
                if(!@rename($physical,$temp))
                    throw new UploadValidationError(403,'Não foi possível remover '.basename($physical).'. Verifique as permissões da pasta na hospedagem.');
                $staged[$physical]=$temp;
            }
            if($registered){
                $source=renderSource('EVM_ACERVO',$catalog);
                atomicWrite($catalogPath,$source);
            }
        }catch(Throwable $error){
            $restored=true;
            foreach(array_reverse($staged,true) as $physical=>$temp){
                if(file_exists($physical)||!@rename($temp,$physical)){
                    $restored=false;
                    error_log('EVM exclusão: restaurar '.$temp.' para '.$physical);
                }
            }
            if(!$restored)throw new UploadValidationError(500,'A exclusão falhou e um arquivo temporário precisa ser restaurado pelo suporte. Não repita a operação.');
            throw $error;
        }
        $cleanup=true;
        foreach($staged as $temp){
            if(!@unlink($temp)){
                $cleanup=false;
                error_log('EVM exclusão: remover temporário '.$temp);
            }
        }
        return ['cleanup'=>$cleanup,'data'=>$catalog,'hash'=>hash('sha256',$source)];
    });
    respond(200,['ok'=>true,'data'=>$result['data'],'cleanup'=>$result['cleanup'],'hash'=>$result['hash'],
        'message'=>$result['cleanup']?'PDF removido do acervo e do catálogo.':'PDF retirado do Banco de Provas, mas a hospedagem não apagou um temporário. Peça ao Felipe para conferir os logs PHP.']);
}

if($action==='pasta'){
    requireMethod('POST');
    $body=readJson(8192);
    $id=(string)($body['institution']??'');
    $year=normalizeYear($body['year']??'');
    $folder=requireFolder($body['folder']??'',false);
    $catalogPath=$root.'/acervo-dados.js';
    $catalog=withLock(function()use($root,$catalogPath,$id,$year,$folder,$body):array{
        [$source,$c]=sourceFile($catalogPath,'EVM_ACERVO');
        expectedHash($source,$body);
        institution($c,$id);
        if(in_array($folder,$c['institutions'][array_search($id,array_column($c['institutions'],'id'))]['folders'][$year]??[],true))
            reject(409,'Esta pasta já existe no catálogo.');
        safeDirectory($root.'/acervo',$id.'/'.$year.'/'.$folder);
        addFolder($c,$id,$year,$folder);
        atomicWrite($catalogPath,renderSource('EVM_ACERVO',$c));
        return $c;
    });
    respond(200,['ok'=>true,'data'=>$catalog,'message'=>'Pasta criada no servidor e adicionada ao catálogo.']);
}
if($action==='pdf'){
    requireMethod('POST');
    // multipart/form-data: maximo 60 MB em arquivos, 20 MB por PDF.
    $id=(string)($_POST['institution']??'');
    $year=normalizeYear($_POST['year']??'');
    $folder=requireFolder($_POST['folder']??'',true);
    $type=(string)($_POST['type']??'automatico');
    if(!in_array($type,['automatico','prova','gabarito','resolucao','outro'],true))
        reject(400,'Tipo de arquivo inválido.');
    $title=trim((string)($_POST['title']??''));
    if(strlen($title)>640)reject(400,'Título muito longo.');
    $expected=(string)($_POST['expected_hash']??'');
    $paths=json_decode((string)($_POST['paths']??''),true);
    if(!is_array($paths)||array_values($paths)!==$paths)reject(400,'Lista de arquivos inválida.');

    // O navegador envia SHA-256 para detectar alterações no transporte.
    // Continua aceitando o formulário antigo sem hashes durante a transição.
    $hashes=isset($_POST['checksums'])?json_decode((string)$_POST['checksums'],true):null;
    if($hashes!==null && (!is_array($hashes)||array_values($hashes)!==$hashes||
       count($hashes)!==count($paths)))reject(400,'Lista de verificações dos PDFs inválida.');
    $upload=$_FILES['files']??null;
    if(!$upload||!is_array($upload['name']??null))reject(400,'Selecione os arquivos PDF.');
    $names=$upload['name'];$temps=$upload['tmp_name'];$sizes=$upload['size'];$errors=$upload['error'];
    if(!count($names)||count($names)>15||count($paths)!==count($names))
        reject(400,'Quantidade de PDFs inválida (máximo 15 por envio).');
    if($title!==''&&count($names)!==1)reject(400,'Título personalizado requer um único PDF.');
    $total=0;$docs=[];$seen=[];
    for($i=0;$i<count($names);$i++){
        if(($errors[$i]??null)!==UPLOAD_ERR_OK)reject(400,'Falha ao receber o PDF. Confira upload_max_filesize e post_max_size do PHP.');
        $size=(int)($sizes[$i]??0);
        if($size<=0||$size>20971520)reject(400,'Cada PDF deve ter até 20 MB.');
        $total+=$size;
        if($total>62914560)reject(413,'O envio total deve ter até 60 MB.');
        $name=(string)$names[$i];$relative=(string)$paths[$i];
        if(!preg_match('/\.pdf$/iD',$name)||!preg_match('/^[a-z0-9-]+\.pdf$/D',basename($relative)))
            reject(400,'Extensão ou nome do PDF inválido.');
        $prefix='acervo/'.$id.'/'.$year.'/'.($folder!==''?$folder.'/':'');
        if(strpos($relative,$prefix)!==0||substr($relative,strlen($prefix))!==basename($relative)||
           isset($seen[$relative]))reject(400,'Caminho do PDF não autorizado.');
        $seen[$relative]=true;
        $tmp=(string)($temps[$i]??'');
        if(!is_uploaded_file($tmp))reject(400,'O servidor não reconheceu o arquivo temporário de '.$name.'.');
        // Conferir o hash depois da transferência para uma pasta acessível.
        if($hashes===null)reject(400,'Atualize o Painel (Ctrl+Shift+R). A verificação SHA-256 é obrigatória.');
        $expectedSha=$hashes[$i];
        if(!is_string($expectedSha)||!preg_match('/^[a-f0-9]{64}$/D',$expectedSha))
            reject(400,'Código de integridade do PDF inválido.');
        $docs[]=['tmp'=>$tmp,'name'=>$name,'path'=>$relative,'size'=>$size,'sha256'=>$expectedSha];
    }
    $catalogPath=$root.'/acervo-dados.js';
    try {
    $result=withLock(function()use($root,$catalogPath,$id,$year,$folder,$type,$title,$expected,$docs):array{
        [$source,$c]=sourceFile($catalogPath,'EVM_ACERVO');
        expectedHash($source,['expected_hash'=>$expected]);
        $inst=institution($c,$id);
        $existing=$inst['years'][$year]??[];
        foreach($docs as $doc) {
            foreach($existing as $e)
                if(($e['file']??'')===$doc['path']&&!($e['pending']??false))
                    reject(409,'PDF já cadastrado: '.$doc['path']);
            // Um PDF órfão de publicação anterior pode ser reaproveitado apenas
            // se o envio novo for idêntico; nunca sobrescrever um arquivo existente.
        }
        if($folder!=='')addFolder($c,$id,$year,$folder);
        $staged=[];$written=[];$reused=[];
        try{
            $targetDir=safeDirectory($root.'/acervo',$id.'/'.$year.($folder!==''?'/'.$folder:''));
            // Primeiro mover para um nome imprevisível e sem extensão
            // executável, ainda não listado no catálogo nem publicado.
            foreach($docs as $index=>$doc){
                $dest=$targetDir.'/'.basename($doc['path']);
                if(is_link($dest))throw new UploadValidationError(400,'Caminho simbólico não autorizado.');
                if(file_exists($dest)){
                    if(!is_file($dest)||@hash_file('sha256',$dest)!==$doc['sha256'])
                        throw new UploadValidationError(409,'Arquivo já existe com conteúdo diferente: '.$doc['path'].'. Não foi sobrescrito.');
                    validateStagedPdf($dest,$doc['name'],$doc['sha256']);
                    $reused[$index]=true;
                    continue;
                }
                $stage=$targetDir.'/.evm-upload-'.bin2hex(random_bytes(16)).'.tmp';
                if(!@move_uploaded_file($doc['tmp'],$stage)){
                    // Algumas implementações podem deixar um arquivo parcial.
                    @unlink($stage);
                    throw new UploadValidationError(500,'A hospedagem não conseguiu mover o upload de '.$doc['name'].' para a pasta do acervo. Verifique as permissões de escrita.');
                }
                $staged[$index]=$stage;
                @chmod($stage,0600);
                validateStagedPdf($stage,$doc['name'],$doc['sha256']);
            }
            // Publicar os PDFs somente depois que TODOS passaram na
            // verificação. Nenhum arquivo parcialmente recebido é aceito.
            foreach($docs as $index=>$doc){
                if(isset($reused[$index]))continue;
                $dest=$targetDir.'/'.basename($doc['path']);
                if(file_exists($dest)||!@rename($staged[$index],$dest))
                    throw new UploadValidationError(500,'Não foi possível concluir a publicação de '.$doc['name'].' na pasta do acervo.');
                setAcervoPermissions($dest,$targetDir,false);
                $written[]=$dest;
            }
            foreach($c['institutions'] as &$item){
                if(($item['id']??'')!==$id)continue;
                if(!isset($item['years'])||!is_array($item['years']))$item['years']=[];
                if(!isset($item['years'][$year]))$item['years'][$year]=[];
                foreach($docs as $doc) {
                    $determined=$type;
                    if($determined==='automatico'){
                        $n=strtolower($doc['name']);
                        $determined=strpos($n,'gabarito')!==false?'gabarito':
                            (preg_match('/resposta|resoluc|coment|correc/',$n)?'resolucao':'prova');
                    }
                    $name=$title!==''?$title:trim(preg_replace('/[_-]+/',' ',preg_replace('/\.pdf$/i','',$doc['name'])));
                    $row=['title'=>$item['name'].' '.$year.' · '.($folder!==''?str_replace('/',' / ',$folder).' · ':'').$name,
                        'type'=>$determined,'file'=>$doc['path'],'size'=>$doc['size']];
                    $updated=false;
                    foreach($item['years'][$year] as &$existing){
                        if(($existing['file']??'')===$doc['path']&&($existing['pending']??false)){$existing=$row;$updated=true;break;}
                    }
                    unset($existing);
                    if(!$updated)$item['years'][$year][]=$row;
                }
                uksort($item['years'],fn($a,$b)=>(int)$b<=>(int)$a);
                break;
            }
            unset($item);
            atomicWrite($catalogPath,renderSource('EVM_ACERVO',$c));
        } catch(Throwable $error) {
            foreach($staged as $file)@unlink($file);
            foreach($written as $file)@unlink($file);
            throw $error;
        }
        return $c;
    });
    } catch(UploadValidationError $error) {
        reject($error->httpStatus(),$error->getMessage());
    }
    respond(200,['ok'=>true,'data'=>$result,'message'=>count($docs).' PDF(s) salvo(s) diretamente no servidor.']);
}
reject(404,'Recurso administrativo não encontrado.');
