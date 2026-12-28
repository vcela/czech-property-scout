<?php
// Reality na mapě – backend pro běžný PHP hosting (bez databáze, data v JSON souborech).
// Čtení je veřejné; zápis jen pro vlastníka přihlášeného magic linkem (cookie platí "navždy" – obnovuje se při každé návštěvě).
declare(strict_types=1);
set_time_limit(300);
ini_set('display_errors', '0'); // chyby do logu, ne do JSON odpovědi
if (!is_file(__DIR__ . '/config.php')) { http_response_code(500); header('Content-Type: application/json; charset=utf-8'); exit('{"error":"Chybí config.php – zkopírujte config.example.php na config.php a vyplňte svůj e-mail."}'); }
$CFG = require __DIR__ . '/config.php';
const ST = __DIR__ . '/storage';
const IMG = __DIR__ . '/img';
const COOKIE = 'rm_s';
const UA_BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const UA_APP = 'reality-mapa/1.0 (osobni aplikace)';

function out($data, int $code = 200, string $cache = 'no-store'): never {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: ' . $cache);
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function fail(string $msg, int $code = 400, array $extra = []): never { out(['error' => $msg] + $extra, $code); }

// --- JSON soubory se zámkem (souběžné zápisy z více záložek) ---
function jread(string $name, $default) {
  $f = ST . "/$name.json";
  return is_file($f) ? (json_decode((string)file_get_contents($f), true) ?? $default) : $default;
}
function jupdate(string $name, $default, callable $fn) {
  $f = ST . "/$name.json";
  $h = fopen($f, 'c+');
  flock($h, LOCK_EX);
  $raw = stream_get_contents($h);
  $data = $raw ? (json_decode($raw, true) ?? $default) : $default;
  $result = $fn($data);
  ftruncate($h, 0); rewind($h);
  fwrite($h, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
  fflush($h); flock($h, LOCK_UN); fclose($h);
  return $result;
}
function base_url(): string {
  $https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
  $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
  return ($https ? 'https' : 'http') . '://' . $_SERVER['HTTP_HOST'] . $dir . '/';
}
function cookie_path(): string { return rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/'; }
function set_session_cookie(string $sid): void {
  // prohlížeče drží cookie max ~400 dní → obnovuje se při každé návštěvě, takže v praxi odhlášení nenastane
  setcookie(COOKIE, $sid, ['expires' => time() + 400 * 86400, 'path' => cookie_path(), 'secure' => ($_SERVER['HTTPS'] ?? '') === 'on', 'httponly' => true, 'samesite' => 'Lax']);
}

// --- přihlášení ---
function is_owner(): bool {
  static $ok = null;
  if ($ok !== null) return $ok;
  $sid = $_COOKIE[COOKIE] ?? '';
  $ok = $sid !== '' && isset(jread('auth', [])['sessions'][hash('sha256', $sid)]);
  if ($ok) set_session_cookie($sid);
  return $ok;
}
const STATUSES = ['nový' => 1, 'zajímavý' => 1, 'prohlídka' => 1, 'zamítnutý' => 1];
function require_owner_read(): void { if (!is_owner()) fail('Pro třídírnu se přihlaste', 401); }
function require_owner(): void {
  if (!is_owner()) fail('Pro úpravy se přihlaste', 401);
  if (($_SERVER['HTTP_X_RM'] ?? '') !== '1') fail('Chybí hlavička', 400); // ochrana proti CSRF z cizích stránek
}

// --- stažení URL (curl) ---
function http_get(string $url, int $timeout = 30, bool $browser = false, string $referer = ''): array {
  $ch = curl_init($url);
  curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 5,
    CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
    CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_ENCODING => '',
    CURLOPT_USERAGENT => $browser ? UA_BROWSER : UA_APP,
    CURLOPT_HTTPHEADER => array_filter(['Accept-Language: cs,en;q=0.8', $referer ? "Referer: $referer" : null]),
  ]);
  $body = curl_exec($ch);
  $res = ['code' => (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE), 'type' => (string)curl_getinfo($ch, CURLINFO_CONTENT_TYPE), 'body' => $body === false ? '' : $body, 'error' => curl_error($ch)];
  curl_close($ch);
  return $res;
}
// jen veřejné adresy (proxy nesmí sahat do vnitřní sítě hostingu)
function public_url(string $url): bool {
  $p = parse_url($url);
  if (!$p || !in_array($p['scheme'] ?? '', ['http', 'https'], true) || empty($p['host'])) return false;
  $ips = gethostbynamel($p['host']) ?: [];
  foreach ($ips as $ip) if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return false;
  return (bool)$ips;
}

function canonical(string $u): string {
  $p = parse_url(trim($u));
  if (!$p || !in_array($p['scheme'] ?? '', ['http', 'https'], true) || empty($p['host'])) fail('Neplatný odkaz');
  $keepQuery = !preg_match('/sreality|bezrealitky|realingo/', $p['host']);
  return $p['scheme'] . '://' . $p['host'] . ($p['path'] ?? '/') . ($keepQuery && isset($p['query']) ? '?' . $p['query'] : '');
}

function download_images(string $id, array $urls, string $referer): array {
  $dir = IMG . "/$id";
  if (is_dir($dir)) array_map('unlink', glob("$dir/*") ?: []);
  else mkdir($dir, 0775, true);
  $out = [];
  foreach (array_slice($urls, 0, 30) as $i => $u) {
    if (!is_string($u) || !public_url($u)) continue;
    $r = http_get($u, 20, true, $referer);
    if ($r['code'] !== 200 || !str_starts_with($r['type'], 'image/')) continue;
    $ext = str_contains($r['type'], 'png') ? 'png' : (str_contains($r['type'], 'webp') ? 'webp' : 'jpg');
    $name = sprintf('%02d.%s', $i, $ext);
    file_put_contents("$dir/$name", $r['body']);
    $out[] = "img/$id/$name";
  }
  return $out;
}

// --- zmenšené náhledy: vzniknou při prvním zobrazení a uloží se vedle originálu (img/<id>/00.jpg.400.webp) ---
const THUMB_WIDTHS = [160, 400, 960];
function make_thumb(string $src, string $dst, int $w): bool {
  if (!function_exists('imagewebp')) return false;
  $i = @getimagesize($src);
  if (!$i || $i[0] * $i[1] > 40e6) return false; // obří fotka by vyčerpala paměť hostingu
  @ini_set('memory_limit', '384M');
  $im = @imagecreatefromstring((string)file_get_contents($src));
  if (!$im) return false;
  if ($i[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
    $deg = [3 => 180, 6 => -90, 8 => 90][(int)((@exif_read_data($src) ?: [])['Orientation'] ?? 1)] ?? 0;
    if ($deg) $im = imagerotate($im, $deg, 0);
  }
  if (imagesx($im) > $w) $im = imagescale($im, $w);
  imagepalettetotruecolor($im);
  $tmp = $dst . '.' . bin2hex(random_bytes(4)); // souběžný požadavek nesmí přečíst napůl zapsaný soubor
  if (!@imagewebp($im, $tmp, 74) || !filesize($tmp)) { @unlink($tmp); return false; }
  return rename($tmp, $dst);
}
// do prohlížeče jen to, co rozhraní potřebuje: obrysy vod tvořily 90 % dat, načítají se až s detailem (a=water)
function slim(array $l): array {
  unset($l['images'], $l['geo']['water']['features']);
  return $l;
}

function body(): array { return json_decode((string)file_get_contents('php://input'), true) ?? []; }
function backup(): void { // denní záloha inzerátů (posledních 30 dní)
  $bk = ST . '/backup';
  if (!is_dir($bk)) mkdir($bk, 0775, true);
  $f = "$bk/listings-" . date('Y-m-d') . '.json';
  if (!is_file($f) && is_file(ST . '/listings.json')) copy(ST . '/listings.json', $f);
  foreach (array_slice(array_reverse(glob("$bk/listings-*.json") ?: []), 30) as $old) unlink($old);
}

// --- třídírna (inbox): kandidáti od hlídače čekající na rozhodnutí uložit / zahodit ---
function try_canonical(string $u): ?string {
  $p = parse_url(trim($u));
  if (!$p || !in_array($p['scheme'] ?? '', ['http', 'https'], true) || empty($p['host'])) return null;
  $keepQuery = !preg_match('/sreality|bezrealitky|realingo/', $p['host']);
  return $p['scheme'] . '://' . $p['host'] . ($p['path'] ?? '/') . ($keepQuery && isset($p['query']) ? '?' . $p['query'] : '');
}
function known_urls(): array { // vše, co už uživatel viděl: uložené, čekající i zahozené
  $k = [];
  foreach (jread('listings', []) as $l) $k[$l['url']] = 'uloženo';
  foreach (jread('inbox', []) as $c) $k[$c['url']] = 've třídírně';
  foreach (jread('rejected', []) as $u => $_) $k[$u] = 'zahozeno';
  return $k;
}
// data z hlídače jsou cizí vstup → jen známá pole se správným typem a rozumnou délkou
function clean_candidate(array $c): ?array {
  $url = try_canonical((string)($c['url'] ?? ''));
  if (!$url) return null;
  $str = fn($v, int $max = 300) => is_scalar($v) ? mb_substr(trim((string)$v), 0, $max) : '';
  $num = fn($v) => is_numeric($v) && $v >= 0 ? +$v : null;
  $out = [
    'url' => $url, 'title' => $str($c['title'] ?? '') ?: $url, 'category' => $str($c['category'] ?? '', 80),
    'deal' => ($c['deal'] ?? '') === 'pronájem' ? 'pronájem' : 'prodej',
    'price' => $num($c['price'] ?? null), 'priceText' => $str($c['priceText'] ?? '', 80),
    'area' => $num($c['area'] ?? null), 'landArea' => $num($c['landArea'] ?? null),
    'address' => $str($c['address'] ?? ''), 'city' => $str($c['city'] ?? '', 120),
    'lat' => is_numeric($c['lat'] ?? null) && $c['lat'] > 48 && $c['lat'] < 51.2 ? +$c['lat'] : null,
    'lng' => is_numeric($c['lng'] ?? null) && $c['lng'] > 12 && $c['lng'] < 19 ? +$c['lng'] : null,
    'locPrecision' => $str($c['locPrecision'] ?? '', 60),
    'description' => $str($c['description'] ?? '', 20000), 'source' => $str($c['source'] ?? '', 60),
    'images' => array_values(array_filter(array_slice((array)($c['images'] ?? []), 0, 30), fn($u) => is_string($u) && try_canonical($u))),
    'foundAt' => $str($c['foundAt'] ?? '', 30) ?: date('Y-m-d'),
  ];
  if (!$out['lat'] || !$out['lng']) $out['lat'] = $out['lng'] = null;
  if (is_array($c['land'] ?? null)) {
    $L = $c['land'];
    $out['land'] = [
      'zoning' => in_array($L['zoning'] ?? null, ['ok', 'mobil', 'omezeně', 'ne'], true) ? $L['zoning'] : null,
      'view' => in_array($L['view'] ?? null, ['výhled', 'u vody', 'do 500 m', 'do 2 km', 'ne'], true) ? $L['view'] : null,
      'road' => is_numeric($L['road'] ?? null) ? max(0, min(1, +$L['road'])) : null,
      'rail' => !empty($L['rail']), 'infra' => is_numeric($L['infra'] ?? null) ? max(0, min(1, +$L['infra'])) : 0,
      'flood' => is_numeric($L['flood'] ?? null) ? max(0, min(1, +$L['flood'])) : null,
      'praha' => $num($L['praha'] ?? null), 'plzen' => $num($L['plzen'] ?? null),
    ];
    foreach (['use', 'utilities', 'waterNote', 'roadNote', 'infraNote', 'floodNote'] as $k) $out['land'][$k] = $str($L[$k] ?? '');
  }
  if (is_array($c['ai'] ?? null)) $out['ai'] = clean_ai($c['ai'], $str($c['ai']['model'] ?? '', 60) ?: 'Claude (hlídač)');
  return $out;
}
function clean_ai(array $a, string $model): array {
  $list = fn($v) => array_values(array_map(fn($x) => mb_substr((string)$x, 0, 400), array_filter(array_slice((array)$v, 0, 8), 'is_scalar')));
  $s = fn($v, $m = 1500) => is_scalar($v) ? mb_substr((string)$v, 0, $m) : '';
  return ['score' => is_numeric($a['score'] ?? null) ? max(0, min(10, (int)round(+$a['score']))) : null,
    'verdict' => $s($a['verdict'] ?? '', 300), 'summary' => $s($a['summary'] ?? ''), 'priceComment' => $s($a['priceComment'] ?? '', 600),
    'pros' => $list($a['pros'] ?? []), 'cons' => $list($a['cons'] ?? []), 'redFlags' => $list($a['redFlags'] ?? []), 'questions' => $list($a['questions'] ?? []),
    'model' => $model, 'at' => date('c')];
}
function check_key(): bool { // hlídač (naplánovaná úloha Claude) se prokazuje tajným klíčem z config.php
  global $CFG;
  $k = (string)($CFG['ingest_key'] ?? '');
  $given = (string)($_SERVER['HTTP_X_KEY'] ?? $_GET['key'] ?? '');
  return strlen($k) >= 20 && hash_equals($k, $given);
}
const DEFAULT_PROFILE = "Hledám chatu, chalupu, menší dům, nebo pozemek, kam jde postavit či legálně umístit celoroční mobilheim.\n"
  . "Kde: mezi Prahou a Plzní a v okolí (Berounka, Sázava, Vltava – Slapy, Orlík, Hracholusky, Kocába, Úslava, Střela).\n"
  . "Nejdůležitější: blízkost vody, ideálně výhled na vodu ze svahu nad hranicí stoleté vody; mimo záplavová území; klid (žádná dálnice ani trať hned u pozemku).\n"
  . "Doprava: Praha je důležitější než Plzeň – do 60 min autem i vlakem; Plzeň do 90 min.\n"
  . "Rozpočet: do 3,5 mil. Kč celkem (u pozemku včetně mobilheimu kolem 1,1 mil. Kč a přípojek).\n"
  . "U pozemku musí územní plán dovolit stavbu (bydlení B/BV/SV nebo rekreace R); louka, pole, les a nezastavitelná zahrada nemají smysl.\n"
  . "Pronájem pozemku jen tehdy, když výslovně povoluje mobilheim.";

// --- AI rozbor dělá Claude v týdenní naplánované úloze (bez API klíče): web jen drží frontu a ukládá výsledky ---
function geo_brief(array $g): ?array { // zhuštěné okolí z oficiálních dat, jen čísla
  if (empty($g['updatedAt'])) return null;
  $d = fn($m) => $m === null ? null : ($m < 1000 ? round($m / 10) * 10 . ' m' : number_format($m / 1000, 1, ',', '') . ' km');
  $pub = fn($k) => min($g['transit'][$k]['train']['total'] ?? INF, $g['transit'][$k]['bus']['total'] ?? INF);
  $fl = $g['flood'] ?? null;
  return array_filter([
    'voda' => isset($g['water']['nearest']) ? $g['water']['nearest']['kind'] . ' ' . $d($g['water']['nearest']['dist']) : null,
    'reka' => isset($g['water']['river']) ? trim(($g['water']['river']['name'] ?? '') . ' ' . $d($g['water']['river']['dist'])) : null,
    'zaplavy' => $fl ? (!empty($fl['inside']) ? 'UVNITŘ ' . implode(', ', $fl['inside']) : (!empty($fl['near200']) ? 'do 200 m od ' . implode(', ', $fl['near200']) : 'mimo záplavová území')) : null,
    'vlak' => isset($g['train']) ? $g['train']['name'] . ' ' . $d($g['train']['dist']) : null,
    'autobus' => isset($g['bus']) ? $g['bus']['name'] . ' ' . $d($g['bus']['dist']) : null,
    'prahaAutemMin' => $g['drive']['praha']['min'] ?? null, 'plzenAutemMin' => $g['drive']['plzen']['min'] ?? null,
    'prahaVerejnouMin' => is_finite($pub('praha')) ? $pub('praha') : null, 'plzenVerejnouMin' => is_finite($pub('plzen')) ? $pub('plzen') : null,
    'supermarket' => isset($g['shops'][0]) ? $g['shops'][0]['name'] . ' ' . $d($g['shops'][0]['dist']) : null,
  ], fn($v) => $v !== null);
}
function ai_context(array $x, bool $inbox): array {
  $c = array_intersect_key($x, array_flip(['id', 'url', 'title', 'category', 'deal', 'price', 'priceText', 'area', 'landArea', 'address', 'source', 'land', 'params', 'description', 'locPrecision']));
  return $c + ['inbox' => $inbox, 'okoli' => geo_brief((array)($x['geo'] ?? []))];
}
// výsledek rozboru → ai + údaje vyčtené z textu; údaje od hlídače nebo ruční mají přednost, AI doplní jen chybějící
function apply_ai(array &$x, array $r): void {
  $x['ai'] = clean_ai((array)($r['ai'] ?? []), mb_substr((string)($r['ai']['model'] ?? 'Claude (týdenní rozbor)'), 0, 60));
  $f = (array)($r['facts'] ?? []);
  $facts = [];
  foreach (['electricity', 'water', 'sewer', 'gas', 'heating', 'condition', 'access', 'easements', 'floodMention'] as $k)
    if (is_string($f[$k] ?? null) && trim($f[$k]) !== '') $facts[$k] = mb_substr(trim($f[$k]), 0, 300);
  if (is_bool($f['ownLand'] ?? null)) $facts['ownLand'] = $f['ownLand'];
  $facts['other'] = array_values(array_map(fn($v) => mb_substr((string)$v, 0, 300), array_slice(array_filter((array)($f['other'] ?? []), 'is_scalar'), 0, 12)));
  $x['aiFacts'] = $facts;
  $fill = array_filter(['zoning' => in_array($f['zoning'] ?? null, ['ok', 'mobil', 'omezeně', 'ne'], true) ? $f['zoning'] : null,
    'view' => in_array($f['waterView'] ?? null, ['výhled', 'u vody', 'do 500 m', 'do 2 km', 'ne'], true) ? $f['waterView'] : null]);
  $x['land'] = array_merge($fill, array_filter((array)($x['land'] ?? []), fn($v) => $v !== null && $v !== ''));
  unset($x['aiQueued']);
}

// =====================================================================
$a = $_GET['a'] ?? '';
switch ($a) {
  case 'list':
    $f = ST . '/listings.json';
    $etag = 'W/"' . (is_file($f) ? md5_file($f) : '0') . '-2"'; // číslo na konci zvýšit při změně slim()
    header('ETag: ' . $etag);
    header('Cache-Control: private, no-cache');
    if (str_contains($_SERVER['HTTP_IF_NONE_MATCH'] ?? '', trim($etag, 'W/'))) { http_response_code(304); exit; }
    out(array_map('slim', jread('listings', [])), 200, 'private, no-cache');

  case 'water': // obrysy vod jednoho inzerátu pro mapu
    foreach (jread('listings', []) as $l) if ($l['id'] === ($_GET['id'] ?? '')) out($l['geo']['water']['features'] ?? []);
    fail('Nenalezeno', 404);

  case 'dams': // obrysy přehrad; přímo je stáhnout nejde, hosting soubory .json blokuje (403)
    $d = json_decode((string)@file_get_contents(__DIR__ . '/nadrze.json'), true);
    $d ? out($d, 200, 'public, max-age=86400') : out(['error' => 'Chybí soubor nadrze.json'], 404);

  case 'thumb':
    $f = (string)($_GET['f'] ?? ''); $w = (int)($_GET['w'] ?? 0);
    if (!preg_match('~^[a-f0-9]{10}/\d{2}\.(jpg|png|webp)$~', $f) || !in_array($w, THUMB_WIDTHS, true) || !is_file(IMG . "/$f")) fail('Nenalezeno', 404);
    $t = IMG . "/$f.$w.webp";
    if (!is_file($t) && !make_thumb(IMG . "/$f", $t, $w)) { header('Cache-Control: no-store'); header("Location: img/$f"); http_response_code(302); exit; }
    header('Content-Type: image/webp');
    header('Content-Length: ' . filesize($t));
    header('Cache-Control: public, max-age=31536000, immutable'); // adresa obsahuje verzi (v=), po novém stažení fotek se změní
    readfile($t);
    exit;
  case 'pid': // zmenšený seznam zastávek PID; vytvoří ho prohlížeč vlastníka při první analýze (a obnoví po 30 dnech)
    if ($_SERVER['REQUEST_METHOD'] === 'POST') { require_owner(); $d = body(); if (count($d) < 100) fail('Neplatná data'); file_put_contents(ST . '/pid-stops.json', json_encode($d, JSON_UNESCAPED_UNICODE)); out(['ok' => true]); }
    $f = ST . '/pid-stops.json';
    if (!is_file($f) || time() - filemtime($f) > 30 * 86400) fail('Seznam zastávek zatím není', 404);
    header('Content-Type: application/json; charset=utf-8');
    readfile($f);
    exit;
  case 'me': out(['owner' => is_owner(), 'password' => ($CFG['password'] ?? '') !== '']);

  // ---------- přihlášení heslem (heslo je jen v config.php na serveru) ----------
  case 'login_pw':
    $pw = (string)($CFG['password'] ?? '');
    if ($pw === '') fail('Přihlášení heslem není zapnuté (v config.php chybí heslo)', 400);
    $given = (string)(body()['password'] ?? '');
    $sid = bin2hex(random_bytes(32));
    // ochrana proti hádání: po 5 chybách zámek na 15 minut
    $res = jupdate('auth', [], function (&$au) use ($pw, $given, $sid) {
      if (($au['lockUntil'] ?? 0) > time()) return 'locked';
      if (!hash_equals($pw, $given)) {
        $au['fails'] = ($au['fails'] ?? 0) + 1;
        if ($au['fails'] >= 5) { $au['lockUntil'] = time() + 900; $au['fails'] = 0; }
        return 'bad';
      }
      $au['fails'] = 0;
      $au['sessions'][hash('sha256', $sid)] = date('c');
      return 'ok';
    });
    if ($res === 'locked') fail('Příliš mnoho pokusů – zkuste to za 15 minut', 429);
    if ($res === 'bad') { usleep(800000); fail('Špatné heslo', 401); }
    set_session_cookie($sid);
    out(['ok' => true]);
  case 'settings':
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
      require_owner(); $b = body();
      $w = $b['weights'] ?? null; $p = $b['profile'] ?? null;
      if (!is_array($w) && !is_string($p)) fail('Chybí váhy nebo profil');
      jupdate('settings', [], function (&$s) use ($w, $p) { if (is_array($w)) $s['weights'] = $w; if (is_string($p)) $s['profile'] = mb_substr(trim($p), 0, 4000); });
    }
    $s = jread('settings', []);
    out(['weights' => $s['weights'] ?? null, 'profile' => $s['profile'] ?? DEFAULT_PROFILE,
      'inbox' => is_owner() ? count(jread('inbox', [])) : null, 'lastIngest' => is_owner() ? ($s['lastIngest'] ?? null) : null]);
  case 'reach':
    if ($_SERVER['REQUEST_METHOD'] === 'POST') { require_owner(); $d = body(); if (empty($d['cells'])) fail('Prázdná data'); file_put_contents(ST . '/reach.json', json_encode($d)); out(['ok' => true]); }
    out(jread('reach', ['status' => 'none']));

  // ---------- přihlášení magic linkem ----------
  case 'login':
    $email = strtolower(trim((string)(body()['email'] ?? '')));
    $msg = ['ok' => true, 'message' => 'Pokud je adresa oprávněná, přišel na ni odkaz pro přihlášení (platí 30 minut).'];
    if ($email !== strtolower($CFG['owner_email'])) out($msg);
    $token = bin2hex(random_bytes(32));
    $tooSoon = jupdate('auth', [], function (&$au) use ($token) {
      if (time() - ($au['lastMail'] ?? 0) < 60) return true; // max 1 e-mail za minutu
      $au['lastMail'] = time();
      $au['tokens'] = array_filter($au['tokens'] ?? [], fn($exp) => $exp > time());
      $au['tokens'][hash('sha256', $token)] = time() + 1800;
      return false;
    });
    if ($tooSoon) out($msg);
    $link = base_url() . 'api.php?a=verify&t=' . $token;
    $sent = @mail($CFG['owner_email'], mb_encode_mimeheader('Přihlášení – Reality na mapě', 'UTF-8'),
      "Pro přihlášení klikněte na odkaz (platí 30 minut, jen jednou):\n\n$link\n\nPokud jste o přihlášení nežádal, e-mail ignorujte.\n",
      "From: {$CFG['mail_from']}\r\nContent-Type: text/plain; charset=UTF-8\r\nMIME-Version: 1.0");
    // lokální vývoj (bez poštovního serveru): odkaz vrátit rovnou
    if (!$sent && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)) out($msg + ['devLink' => $link]);
    out($msg);

  case 'verify':
    $h = hash('sha256', (string)($_GET['t'] ?? ''));
    $sid = bin2hex(random_bytes(32));
    $ok = jupdate('auth', [], function (&$au) use ($h, $sid) {
      $exp = $au['tokens'][$h] ?? 0;
      unset($au['tokens'][$h]);
      if ($exp < time()) return false;
      $au['sessions'][hash('sha256', $sid)] = date('c');
      return true;
    });
    if (!$ok) { header('Content-Type: text/html; charset=utf-8'); exit('<p style="font:16px sans-serif;padding:40px">Odkaz už neplatí. <a href="./">Zpět</a> a požádejte o nový.</p>'); }
    set_session_cookie($sid);
    header('Location: ./'); exit;

  case 'logout': // jen pro jistotu (např. cizí počítač)
    $sid = $_COOKIE[COOKIE] ?? '';
    jupdate('auth', [], function (&$au) use ($sid) { unset($au['sessions'][hash('sha256', $sid)]); });
    setcookie(COOKIE, '', ['expires' => 1, 'path' => cookie_path()]);
    out(['ok' => true]);

  // ---------- jen vlastník ----------
  case 'proxy': // prohlížeč přes server stahuje inzeráty a data z veřejných API (obchází CORS)
    require_owner();
    $u = (string)($_GET['u'] ?? '');
    if (!public_url($u)) fail('Nepovolená adresa');
    $r = http_get($u, min(120, max(5, (int)($_GET['t'] ?? 30))), ($_GET['ua'] ?? '') === 'b');
    if ($r['code'] === 0) fail('Server neodpověděl: ' . $r['error'], 502);
    http_response_code($r['code']);
    header('Content-Type: ' . ($r['type'] ?: 'application/octet-stream'));
    header('X-Upstream-Status: ' . $r['code']);
    echo $r['body'];
    exit;

  case 'add':
    require_owner();
    $b = body();
    $url = canonical((string)($b['url'] ?? ''));
    $data = (array)($b['data'] ?? []);
    $dup = null;
    foreach (jread('listings', []) as $l) if ($l['url'] === $url) $dup = $l['id'];
    if ($dup) fail('Tento inzerát už máte uložený', 409, ['id' => $dup]);
    $id = substr(sha1($url), 0, 10);
    $data['imagesLocal'] = download_images($id, (array)($data['images'] ?? []), $url);
    $data['imgV'] = time();
    $l = array_merge($data, ['id' => $id, 'url' => $url, 'addedAt' => date('c'), 'updatedAt' => date('c'), 'rating' => 0, 'status' => 'nový', 'note' => '',
      'geo' => ['status' => !empty($data['lat']) ? 'pending' : 'nopos']]);
    backup();
    jupdate('listings', [], function (&$list) use ($l) { array_unshift($list, $l); });
    out(slim($l), 201);

  case 'update': // úpravy od vlastníka: hodnocení, stav, poznámka, opravy vybavení, poloha, výsledek analýzy, znovu načtený inzerát
    require_owner();
    $b = body();
    $id = (string)($b['id'] ?? '');
    $p = (array)($b['patch'] ?? []);
    if (isset($p['images'])) {
      $ref = ''; foreach (jread('listings', []) as $x) if ($x['id'] === $id) $ref = $x['url'];
      $p['imagesLocal'] = download_images($id, (array)$p['images'], $ref);
      $p['imgV'] = time();
    }
    $res = jupdate('listings', [], function (&$list) use ($id, $p) {
      foreach ($list as &$l) {
        if ($l['id'] !== $id) continue;
        $keep = ['manualPosition' => $l['manualPosition'] ?? null, 'featureOverrides' => $l['featureOverrides'] ?? null];
        // prohlížeč obrysy vod nedostává, takže je ani nevrací → nepřepsat je prázdnem
        if (isset($p['geo']['water']) && !array_key_exists('features', $p['geo']['water']) && isset($l['geo']['water']['features'])) $p['geo']['water']['features'] = $l['geo']['water']['features'];
        foreach ($p as $k => $v) if (!in_array($k, ['id', 'url', 'addedAt', 'features', 'featureOverrides'], true)) $l[$k] = $v;
        if (isset($p['features'])) $l['featureOverrides'] = array_merge($keep['featureOverrides'] ?? [], $p['features']);
        if (isset($p['lat'], $p['manual'])) { $l['manualPosition'] = ['lat' => $p['lat'], 'lng' => $p['lng'], 'locPrecision' => 'ručně']; $l['locPrecision'] = 'ručně'; unset($l['manual']); }
        elseif (isset($p['refreshed'])) { // znovu načteno z webu: ruční poloha a opravy mají přednost
          if ($keep['manualPosition']) $l = array_merge($l, $keep['manualPosition']);
          unset($l['refreshed']);
        }
        $l['updatedAt'] = date('c');
        return $l;
      }
      return null;
    });
    $res ? out(slim($res)) : fail('Inzerát nenalezen', 404);

  case 'delete':
    require_owner();
    $id = (string)(body()['id'] ?? '');
    if (!preg_match('/^[a-f0-9]{10}$/', $id)) fail('Neplatné id');
    backup();
    jupdate('listings', [], function (&$list) use ($id) { $list = array_values(array_filter($list, fn($l) => $l['id'] !== $id)); });
    if (is_dir(IMG . "/$id")) { array_map('unlink', glob(IMG . "/$id/*") ?: []); rmdir(IMG . "/$id"); }
    out(['ok' => true]);

  // ---------- hlídač a třídírna ----------
  case 'hunt': // podklady pro hlídač: co uživatel hledá a které inzeráty už zná (ty znovu nenabízet)
    if (!check_key() && !is_owner()) fail('Neplatný klíč', 403);
    $s = jread('settings', []);
    out(['profile' => $s['profile'] ?? DEFAULT_PROFILE, 'known' => array_keys(known_urls()), 'inbox' => count(jread('inbox', [])), 'lastIngest' => $s['lastIngest'] ?? null]);

  case 'ingest': // hlídač (klíčem) nebo vlastník (import souboru) přidá kandidáty do třídírny
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Jen POST', 405);
    if (!check_key()) require_owner();
    $b = body();
    $in = array_slice(array_is_list($b) ? $b : (array)($b['candidates'] ?? []), 0, 300);
    $known = known_urls();
    $new = []; $skipped = [];
    foreach ($in as $c) {
      $c = is_array($c) ? clean_candidate($c) : null;
      if (!$c) { $skipped[] = 'neplatný záznam'; continue; }
      if (isset($known[$c['url']])) { $skipped[] = $known[$c['url']]; continue; }
      $known[$c['url']] = 've třídírně';
      $new[] = $c + ['id' => substr(sha1($c['url']), 0, 10), 'addedAt' => date('c')];
    }
    if ($new) jupdate('inbox', [], function (&$list) use ($new) { $list = array_merge($list, $new); });
    jupdate('settings', [], function (&$s) use ($new) { $s['lastIngest'] = ['at' => date('c'), 'added' => count($new)]; });
    out(['added' => count($new), 'skipped' => array_count_values($skipped)]);

  case 'inbox':
    require_owner_read();
    out(jread('inbox', []));

  case 'decide': // rozhodnutí v třídírně: save (uložit na mapu) / reject (zahodit) / later (odložit na konec) / undo (vrátit zahozený)
    require_owner();
    $b = body();
    $id = (string)($b['id'] ?? ''); $act = (string)($b['action'] ?? '');
    if ($act === 'undo') {
      $c = jupdate('rejected', [], function (&$r) use ($id) {
        foreach ($r as $u => $c) if (($c['id'] ?? '') === $id) { unset($r[$u]); return $c; }
        return null;
      });
      if (!$c) fail('Nenalezeno', 404);
      unset($c['rejectedAt']);
      jupdate('inbox', [], function (&$list) use ($c) { array_unshift($list, $c); });
      out(['ok' => true]);
    }
    if (!in_array($act, ['save', 'reject', 'later'], true)) fail('Neznámá akce');
    $c = jupdate('inbox', [], function (&$list) use ($id, $act) {
      foreach ($list as $i => $c) if ($c['id'] === $id) {
        array_splice($list, $i, 1);
        if ($act === 'later') { $c['later'] = date('c'); $list[] = $c; }
        return $c;
      }
      return null;
    });
    if (!$c) fail('Kandidát už ve třídírně není', 404);
    if ($act === 'later') out(['ok' => true]);
    if ($act === 'reject') {
      jupdate('rejected', [], function (&$r) use ($c) { $r[$c['url']] = $c + ['rejectedAt' => date('c')]; });
      out(['ok' => true]);
    }
    foreach (jread('listings', []) as $x) if ($x['url'] === $c['url']) out(slim($x));
    $images = $c['images'] ?? [];
    unset($c['later']);
    $l = array_merge($c, ['params' => ['water' => [], 'electricity' => [], 'sewer' => [], 'gas' => [], 'heating' => []],
      'imagesLocal' => download_images($c['id'], $images, $c['url']), 'imgV' => time(), 'addedAt' => date('c'), 'updatedAt' => date('c'),
      'rating' => max(0, min(5, (int)($b['rating'] ?? 0))), 'status' => isset(STATUSES[$b['status'] ?? '']) ? $b['status'] : 'zajímavý', 'note' => '',
      'geo' => ['status' => $c['lat'] ? 'pending' : 'nopos']]);
    backup();
    jupdate('listings', [], function (&$list) use ($l) { array_unshift($list, $l); });
    out(slim($l), 201);

  case 'ai': // vlastník zařadí (nebo vyřadí) inzerát do fronty na AI rozbor; rozbor udělá pondělní úloha Claude
    require_owner();
    $b = body();
    $id = (string)($b['id'] ?? ''); $on = !array_key_exists('queue', $b) || $b['queue'];
    $res = jupdate('listings', [], function (&$list) use ($id, $on) {
      foreach ($list as &$x) if ($x['id'] === $id) { if ($on) $x['aiQueued'] = date('c'); else unset($x['aiQueued']); return $x; }
      return null;
    });
    $res ? out(slim($res)) : fail('Nenalezeno', 404);

  case 'ai_queue': // pro úlohu Claude: co čeká na rozbor (zařazené inzeráty + nálezy ve třídírně bez hodnocení)
    if (!check_key()) fail('Neplatný klíč', 403);
    $q = [];
    foreach (jread('listings', []) as $x) if (!empty($x['aiQueued'])) $q[] = ai_context($x, false);
    foreach (jread('inbox', []) as $x) if (empty($x['ai'])) $q[] = ai_context($x, true);
    out(['profile' => jread('settings', [])['profile'] ?? DEFAULT_PROFILE, 'items' => array_slice($q, 0, 60), 'total' => count($q)]);

  case 'ai_result': // pro úlohu Claude: uložit hotové rozbory {results: [{id, inbox, ai: {...}, facts: {...}}]}
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Jen POST', 405);
    if (!check_key()) fail('Neplatný klíč', 403);
    $by = ['listings' => [], 'inbox' => []];
    foreach (array_slice((array)(body()['results'] ?? []), 0, 100) as $r)
      if (is_array($r) && is_array($r['ai'] ?? null) && is_string($r['id'] ?? null)) $by[empty($r['inbox']) ? 'listings' : 'inbox'][$r['id']] = $r;
    $n = 0;
    foreach ($by as $file => $rs) if ($rs) $n += jupdate($file, [], function (&$list) use ($rs) {
      $k = 0;
      foreach ($list as &$x) if (isset($rs[$x['id']])) { apply_ai($x, $rs[$x['id']]); $k++; }
      return $k;
    });
    out(['saved' => $n]);

  default: fail('Neznámá akce', 404);
}
