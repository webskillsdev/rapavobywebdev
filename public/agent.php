<?php
// RAPAVO agent profile pages for Google and link previews: /agent/<name>-<id>
//
// Google and WhatsApp read the page before any JavaScript runs. .htaccess sends
// /agent/... here; this file reads the agent's PUBLIC profile and active listings
// from Supabase and puts real content into index.html: title, description,
// canonical, the agent's photo for WhatsApp/Facebook previews, structured data,
// and the profile text with links to every listing.
// The React page then loads on top and shows the full profile.
// Phone and WhatsApp numbers are NOT written here (on the site they need a login).
// If anything fails, the normal page is sent, so the site never breaks.
//
// Uses rapavo-config.php, one folder ABOVE public_html (same as share.php).

header('Content-Type: text/html; charset=UTF-8');

const RAPAVO_SITE = 'https://rapavo.com';
const AGENT_PAGE_SIZE = 12;

$html = @file_get_contents(__DIR__ . '/index.html');
if ($html === false) {
    http_response_code(500);
    exit('Site is updating, please refresh in a moment.');
}

$config = agent_config();
$path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
if (!$config || !preg_match('#^/agent/(?:[a-z0-9-]*-)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/?$#i', $path, $m)) {
    echo $html;
    exit;
}
$id = strtolower($m[1]);
$page = max(1, (int) ($_GET['page'] ?? 1));

// Public fields only (no ID or CAC documents, no phone numbers)
$rows = agent_get($config, 'profiles?select=id,full_name,avatar_url,about_me,location,areas_operate,company_name,current_mode,is_verified,created_at&id=eq.' . $id . '&limit=1');
if ($rows === null) { // database unreachable: send the normal page
    echo $html;
    exit;
}
$profile = $rows[0] ?? null;

$listings = $profile
    ? (agent_get($config, 'properties?select=id,title,price,location,listing_type,property_type,bedrooms,bathrooms&owner_id=eq.' . $id . '&status=eq.active&order=created_at.desc&limit=1000') ?? [])
    : [];
$total = count($listings);

// Only agents have a public page (buyers stay private) - same rule as the React page.
if (!$profile || (($profile['current_mode'] ?? '') !== 'agent' && $total === 0)) {
    http_response_code(404);
    echo agent_inject($html, [
        '<title>Agent not found | RAPAVO</title>',
        '<meta name="robots" content="noindex, follow" />',
    ], '');
    exit;
}

$name = trim((string) ($profile['full_name'] ?? '')) ?: 'RAPAVO Agent';
$canonicalPath = '/agent/' . agent_slug($profile['full_name'] ?? '', $id); // same as agentPath() in the React app

// Old or mistyped name in the address: permanent redirect to the current one.
if (rtrim($path, '/') !== $canonicalPath) {
    $qs = $_SERVER['QUERY_STRING'] ?? '';
    header('Location: ' . RAPAVO_SITE . $canonicalPath . ($qs !== '' ? '?' . $qs : ''), true, 301);
    exit;
}

$e = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
$company = trim((string) ($profile['company_name'] ?? ''));
$location = trim((string) ($profile['location'] ?? ''));
$about = trim((string) ($profile['about_me'] ?? ''));
$areas = array_values(array_filter(array_map('trim', is_array($profile['areas_operate'] ?? null) ? $profile['areas_operate'] : [])));
$pagePath = $canonicalPath . ($page > 1 ? '?page=' . $page : '');

$title = $name . ' – Real Estate Agent' . ($location !== '' ? ' in ' . $location : '') . ' | RAPAVO';
$description = $name . ($company !== '' ? ' of ' . $company : '') . ' on RAPAVO. '
    . $total . ' active ' . ($total === 1 ? 'listing' : 'listings')
    . ($areas ? ' in ' . implode(', ', array_slice($areas, 0, 4)) : ($location !== '' ? ' in ' . $location : ''))
    . '. View properties and contact the agent directly.';

$head = [
    '<title>' . $e($title) . '</title>',
    '<meta name="description" content="' . $e($description) . '" />',
    '<link rel="canonical" href="' . $e(RAPAVO_SITE . $pagePath) . '" />',
    // A profile with no active listings works, but Google is asked not to index it.
    '<meta name="robots" content="' . ($total > 0 ? 'index, follow' : 'noindex, follow') . '" />',
    '<meta property="og:type" content="profile" />',
    '<meta property="og:site_name" content="RAPAVO" />',
    '<meta property="og:title" content="' . $e($name . ($company !== '' ? ' – ' . $company : '') . ' | RAPAVO') . '" />',
    '<meta property="og:description" content="' . $e($description) . '" />',
    '<meta property="og:url" content="' . $e(RAPAVO_SITE . $canonicalPath) . '" />',
];
if (!empty($profile['avatar_url'])) {
    $head[] = '<meta property="og:image" content="' . $e(agent_photo($profile['avatar_url'])) . '" />';
    $head[] = '<meta name="twitter:card" content="summary" />';
}

// Structured data: the agent, and the list of their listings on this page
$offset = ($page - 1) * AGENT_PAGE_SIZE;
$shown = array_slice($listings, $offset, AGENT_PAGE_SIZE);
$agentSchema = [
    '@context' => 'https://schema.org',
    '@type' => 'RealEstateAgent',
    'name' => $name,
    'url' => RAPAVO_SITE . $canonicalPath,
];
if (!empty($profile['avatar_url'])) $agentSchema['image'] = $profile['avatar_url'];
if ($about !== '') $agentSchema['description'] = function_exists('mb_substr') ? mb_substr($about, 0, 500) : substr($about, 0, 500);
if ($company !== '') $agentSchema['parentOrganization'] = ['@type' => 'Organization', 'name' => $company];
if ($areas) $agentSchema['areaServed'] = array_map(fn($a) => ['@type' => 'Place', 'name' => $a], $areas);
elseif ($location !== '') $agentSchema['areaServed'] = ['@type' => 'Place', 'name' => $location];
$schema = [$agentSchema];
if ($shown) {
    $schema[] = [
        '@context' => 'https://schema.org',
        '@type' => 'ItemList',
        'name' => 'Properties by ' . $name,
        'numberOfItems' => $total,
        'itemListElement' => array_map(fn($l, $i) => [
            '@type' => 'ListItem',
            'position' => $offset + $i + 1,
            'url' => RAPAVO_SITE . '/property/' . agent_slug($l['title'] ?? '', $l['id']),
            'name' => (string) ($l['title'] ?? 'Property'),
        ], $shown, array_keys($shown)),
    ];
}
foreach ($schema as $block) {
    $head[] = '<script type="application/ld+json">' . json_encode($block, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) . '</script>';
}

// ---------- Page content (replaced by the React page once it loads) ----------
$b = '<main style="max-width:72rem;margin:0 auto;padding:24px 16px;font-family:system-ui,sans-serif;color:#111827">';
$b .= '<h1 style="font-size:28px;font-weight:600;margin:0 0 4px">' . $e($name) . '</h1>';
if ($company !== '') $b .= '<p style="color:#15803d;margin:0">' . $e($company) . '</p>';
if ($location !== '') $b .= '<p style="color:#4b5563;margin:4px 0 0">' . $e($location) . '</p>';
if ($about !== '') $b .= '<h2 style="font-size:18px;margin:24px 0 8px">About ' . $e($name) . '</h2><p style="color:#374151;max-width:48rem;white-space:pre-line">' . $e($about) . '</p>';
if ($areas) $b .= '<h2 style="font-size:18px;margin:24px 0 8px">Coverage areas</h2><p>' . $e(implode(' · ', $areas)) . '</p>';

if ($shown) {
    $b .= '<h2 style="font-size:18px;margin:24px 0 8px">Properties by ' . $e($name) . ' (' . $total . ')</h2><ul style="padding:0;list-style:none">';
    foreach ($shown as $l) {
        $facts = [];
        if (!empty($l['price']) && $l['price'] > 0) $facts[] = '₦' . number_format((float) $l['price']);
        if (!empty($l['listing_type'])) $facts[] = 'for ' . $l['listing_type'];
        if (!empty($l['bedrooms']) && $l['bedrooms'] > 0) $facts[] = $l['bedrooms'] . ' bed';
        if (!empty($l['bathrooms']) && $l['bathrooms'] > 0) $facts[] = $l['bathrooms'] . ' bath';
        if (!empty($l['location'])) $facts[] = $l['location'];
        $b .= '<li style="margin:8px 0"><a href="/property/' . $e(agent_slug($l['title'] ?? '', $l['id'])) . '" style="color:#15803d;font-weight:500">'
            . $e($l['title'] ?? 'Property') . '</a> <span style="color:#6b7280">' . $e(implode(' · ', $facts)) . '</span></li>';
    }
    $b .= '</ul>';
    $pages = (int) ceil($total / AGENT_PAGE_SIZE);
    if ($pages > 1) {
        $b .= '<p>';
        if ($page > 1) $b .= '<a href="' . $e($canonicalPath) . ($page > 2 ? '?page=' . ($page - 1) : '') . '" rel="prev">Previous page</a> ';
        if ($page < $pages) $b .= '<a href="' . $e($canonicalPath) . '?page=' . ($page + 1) . '" rel="next">Next page</a>';
        $b .= '</p>';
    }
} else {
    $b .= '<p>No active listings yet.</p>';
}
$b .= '</main>';

echo agent_inject($html, $head, $b);

// ---------------------------------------------------------------------------

function agent_inject($html, array $head, $body)
{
    // Remove the general tags from index.html, then add this page's own.
    $html = preg_replace('#<title>.*?</title>#is', '', $html);
    $html = preg_replace('#<meta\s+(name|property)="(description|robots|og:[a-z:_]+|twitter:[a-z:_]+)"[^>]*>\s*#i', '', $html);
    $html = preg_replace('#<link\s+rel="canonical"[^>]*>\s*#i', '', $html);
    $html = preg_replace('#</head>#i', '    ' . implode("\n    ", $head) . "\n  </head>", $html, 1);
    if ($body !== '') {
        $html = preg_replace('#<div id="root"></div>#', '<div id="root">' . str_replace(['\\', '$'], ['\\\\', '\\$'], $body) . '</div>', $html, 1);
    }
    return $html;
}

function agent_config()
{
    $file = dirname(__DIR__) . '/rapavo-config.php';
    if (!is_file($file)) return null;
    $c = include $file;
    return (is_array($c) && !empty($c['supabase_url']) && !empty($c['supabase_publishable_key'])) ? $c : null;
}

function agent_get($config, $path)
{
    $url = rtrim($config['supabase_url'], '/') . '/rest/v1/' . $path;
    $key = $config['supabase_publishable_key'];
    $headers = ['apikey: ' . $key, 'Authorization: Bearer ' . $key, 'Accept: application/json'];

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 3]);
        $body = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($status !== 200) return null;
    } else {
        $ctx = stream_context_create(['http' => ['method' => 'GET', 'header' => implode("\r\n", $headers), 'timeout' => 6]]);
        $body = @file_get_contents($url, false, $ctx);
    }
    if ($body === false || $body === null) return null;
    $data = json_decode($body, true);
    return is_array($data) ? $data : null;
}

// Same rule as src/utils/slug.ts: "Lawrence Egbo" + id -> "lawrence-egbo-<id>"
function agent_slug($text, $id)
{
    $t = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower(trim((string) $text))), '-');
    return ($t !== '' ? $t . '-' : '') . strtolower((string) $id);
}

// A square JPG of the agent's photo for link previews (Cloudinary photos only)
function agent_photo($url)
{
    if (strpos($url, 'res.cloudinary.com') === false || strpos($url, '/upload/') === false) return $url;
    return preg_replace(
        '#/upload/(?:(?:q_[a-z0-9:]+|f_[a-z0-9]+)(?:,(?:q_[a-z0-9:]+|f_[a-z0-9]+))*/)?#i',
        '/upload/c_fill,g_face,w_600,h_600,q_auto:good,f_jpg/',
        $url,
        1
    );
}