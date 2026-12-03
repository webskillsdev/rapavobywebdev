<?php
// RAPAVO location pages for Google: /locations/<slug>
// and combination pages: /locations/<slug>/<combo>, e.g. /locations/lekki-lagos/duplexes-for-sale
// (the address rules match src/utils/locationCombos.ts).
//
// Google reads the page before any JavaScript runs. .htaccess sends /locations/...
// here; this file reads the location and its listings from Supabase and puts the
// real content into index.html: title, description, canonical, structured data,
// the heading, introduction, listings, neighbourhoods and related links.
// The React page then loads on top and shows the same content with filters.
// If anything fails, the normal page is sent, so the site never breaks.
//
// Uses rapavo-config.php, one folder ABOVE public_html (same as share.php).

header('Content-Type: text/html; charset=UTF-8');

const RAPAVO_SITE = 'https://rapavo.com';
const LOC_PAGE_SIZE = 12;
const LOC_MIN_LISTINGS = 3; // fewer than this: page works, but asks Google not to index it

$html = @file_get_contents(__DIR__ . '/index.html');
if ($html === false) {
    http_response_code(500);
    exit('Site is updating, please refresh in a moment.');
}

$config = loc_config();
$path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
$slug = '';
$comboSeg = '';
if (preg_match('#^/locations/([a-z0-9-]+)(?:/([a-z0-9-]+))?/?$#i', $path, $m)) {
    $slug = strtolower($m[1]);
    $comboSeg = isset($m[2]) ? strtolower($m[2]) : '';
}
$page = max(1, (int) ($_GET['page'] ?? 1));

if (!$config || $slug === '') {
    echo $html;
    exit;
}

$rows = loc_get($config, 'locations?select=*&is_active=eq.true&slug=eq.' . rawurlencode($slug) . '&limit=1');
if ($rows === null) { // database unreachable: send the normal page
    echo $html;
    exit;
}
if (!$rows) {
    // Short or alternative name, e.g. /locations/lekki -> /locations/lekki-lagos:
    // send a permanent (301) redirect, keeping any combination and ?options.
    $target = loc_redirect_target($config, $slug);
    if ($target !== null) {
        $qs = $_SERVER['QUERY_STRING'] ?? '';
        $dest = '/locations/' . $target . ($comboSeg !== '' ? '/' . $comboSeg : '') . ($qs !== '' ? '?' . $qs : '');
        header('Location: ' . RAPAVO_SITE . $dest, true, 301);
        exit;
    }
    // Unknown location: React shows "We couldn't find that location"
    http_response_code(404);
    echo loc_inject($html, [
        '<title>Location not found | RAPAVO</title>',
        '<meta name="robots" content="noindex" />',
    ], '');
    exit;
}
$loc = $rows[0];

// Parents for the breadcrumb (top first)
$ancestors = [];
$parentId = $loc['parent_id'] ?? null;
for ($i = 0; $parentId && $i < 6; $i++) {
    $p = loc_get($config, 'locations?select=id,name,slug,parent_id&id=eq.' . rawurlencode($parentId) . '&limit=1');
    if (!$p) break;
    array_unshift($ancestors, $p[0]);
    $parentId = $p[0]['parent_id'] ?? null;
}

// This location + all its neighbourhoods
$descendants = loc_rpc($config, 'get_location_descendants', ['p_location_id' => $loc['id']]) ?: [];
$ids = array_values(array_unique(array_merge([$loc['id']], array_column($descendants, 'id'))));
$idList = implode(',', $ids);

// Counts and price range from active listings (one light query)
$all = loc_get($config, 'properties?select=listing_type,property_type,price,bedrooms,location_id&status=eq.active&location_id=in.(' . $idList . ')&limit=5000') ?: [];
$total = count($all);
$sale = count(array_filter($all, fn($r) => ($r['listing_type'] ?? '') === 'sale'));
$rent = count(array_filter($all, fn($r) => ($r['listing_type'] ?? '') === 'rent'));
$prices = array_values(array_filter(array_map(fn($r) => (float) ($r['price'] ?? 0), $all), fn($v) => $v > 0));
$types = [];
foreach ($all as $r) {
    if (!empty($r['property_type'])) $types[$r['property_type']] = ($types[$r['property_type']] ?? 0) + 1;
}
arsort($types);

// Combination page? e.g. duplexes-for-sale -> listing sale, type duplex
$combo = null;
if ($comboSeg !== '') {
    $combo = loc_parse_combo($comboSeg, array_keys($types));
    if (!$combo) { // not a valid combination address
        http_response_code(404);
        echo loc_inject($html, ['<title>Page not found | RAPAVO</title>', '<meta name="robots" content="noindex" />'], '');
        exit;
    }
}
$matches = function ($r) use ($combo) {
    if (!$combo) return true;
    if (($r['listing_type'] ?? '') !== $combo['listing']) return false;
    if (!empty($combo['ptype']) && ($r['property_type'] ?? '') !== $combo['ptype']) return false;
    if (!empty($combo['beds']) && (int) ($r['bedrooms'] ?? 0) !== (int) $combo['beds']) return false;
    return true;
};
$comboCount = count(array_filter($all, $matches));

// Counts for every combination here (for related searches)
$comboCounts = [];
foreach ($all as $r) {
    $lt = $r['listing_type'] ?? '';
    $pt = $r['property_type'] ?? '';
    $bd = (int) ($r['bedrooms'] ?? 0);
    if ($lt === '') continue;
    $keys = [[$lt, '', 0]];
    if ($pt !== '') $keys[] = [$lt, $pt, 0];
    if ($pt !== '' && ($lt === 'sale' || $lt === 'rent') && $bd >= 1 && $bd <= 5) $keys[] = [$lt, $pt, $bd];
    foreach ($keys as $k) {
        $id = implode('|', $k);
        if (!isset($comboCounts[$id])) $comboCounts[$id] = ['listing' => $k[0], 'ptype' => $k[1], 'beds' => $k[2], 'count' => 0];
        $comboCounts[$id]['count']++;
    }
}
usort($comboCounts, fn($a, $b) => $b['count'] <=> $a['count']);

// The listings on this page
$offset = ($page - 1) * LOC_PAGE_SIZE;
$filter = '';
if ($combo) {
    $filter .= '&listing_type=eq.' . rawurlencode($combo['listing']);
    if (!empty($combo['ptype'])) $filter .= '&property_type=eq.' . rawurlencode($combo['ptype']);
    if (!empty($combo['beds'])) $filter .= '&bedrooms=eq.' . (int) $combo['beds'];
}
$listings = loc_get($config, 'properties?select=id,title,price,listing_type,property_type,bedrooms,bathrooms,location,cover_url'
    . '&status=eq.active&location_id=in.(' . $idList . ')' . $filter . '&order=created_at.desc&limit=' . LOC_PAGE_SIZE . '&offset=' . $offset) ?: [];

// Neighbourhoods (direct children) and nearby areas (same parent)
$neighbourhoods = array_values(array_filter($descendants, fn($d) => (int) ($d['depth'] ?? 0) === 1));
$nearby = !empty($loc['parent_id'])
    ? (loc_get($config, 'locations?select=name,slug&is_active=eq.true&parent_id=eq.' . rawurlencode($loc['parent_id'])
        . '&id=neq.' . rawurlencode($loc['id']) . '&order=name&limit=12') ?: [])
    : [];

// ---------- Text ----------
$name = (string) $loc['name'];
$seoTitle = trim((string) ($loc['seo_title'] ?? ''));
$seoDesc = trim((string) ($loc['seo_description'] ?? ''));
$heading = $combo ? loc_combo_heading($name, $combo) : 'Properties for Sale and Rent in ' . $name;
$pagePath = '/locations/' . $slug . ($combo ? '/' . $comboSeg : '');
if ($combo) {
    $intro = $comboCount > 0
        ? 'Browse ' . $comboCount . ' ' . lcfirst($heading) . '. See photos, prices and details, and call or WhatsApp verified agents directly on RAPAVO.'
        : $heading . ': new listings from verified agents appear here as soon as they are published.';
} elseif ($seoDesc !== '') {
    $intro = $seoDesc;
} elseif ($total > 0) {
    $intro = "Browse $total " . ($total === 1 ? 'property' : 'properties') . " in $name"
        . ($sale || $rent ? ": $sale for sale and $rent for rent" : '')
        . ($prices ? ', from ' . loc_naira(min($prices)) . ' to ' . loc_naira(max($prices)) : '')
        . '. See photos, prices and details, and call or WhatsApp verified agents directly on RAPAVO.';
} else {
    $intro = "Find homes, land and commercial properties in $name. New listings from verified agents appear here as soon as they are published.";
}
$title = (!$combo && $seoTitle !== '' ? $seoTitle : $heading) . ($page > 1 ? " (Page $page)" : '') . ' | RAPAVO';
$canonical = RAPAVO_SITE . $pagePath . ($page > 1 ? '?page=' . $page : '');

// Same rule as the sitemap: the location is enabled for SEO with its title/description,
// and this page (the location, or this combination) has at least 3 listings.
$indexable = !empty($loc['is_seo_enabled']) && $seoTitle !== '' && $seoDesc !== ''
    && ($combo ? $comboCount : $total) >= LOC_MIN_LISTINGS;

$image = null;
foreach ($listings as $l) {
    if (!empty($l['cover_url']) && strpos($l['cover_url'], '/video/upload/') === false) { $image = $l['cover_url']; break; }
}

// ---------- Head tags ----------
$e = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
$head = [
    '<title>' . $e($title) . '</title>',
    '<meta name="description" content="' . $e($intro) . '" />',
    '<link rel="canonical" href="' . $e($canonical) . '" />',
    '<meta name="robots" content="' . ($indexable ? 'index, follow' : 'noindex, follow') . '" />',
    '<meta property="og:site_name" content="RAPAVO" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:title" content="' . $e(!$combo && $seoTitle !== '' ? $seoTitle : $heading) . '" />',
    '<meta property="og:description" content="' . $e($intro) . '" />',
    '<meta property="og:url" content="' . $e($canonical) . '" />',
];
if ($image) {
    $head[] = '<meta property="og:image" content="' . $e(loc_jpg($image)) . '" />';
    $head[] = '<meta name="twitter:card" content="summary_large_image" />';
}

// Structured data: breadcrumbs + the list of listings on this page
$crumbs = [['Home', RAPAVO_SITE . '/']];
foreach ($ancestors as $a) $crumbs[] = [$a['name'], RAPAVO_SITE . '/locations/' . $a['slug']];
$crumbs[] = [$name, RAPAVO_SITE . '/locations/' . $slug];
if ($combo) $crumbs[] = [str_replace(' in ' . $name, '', $heading), RAPAVO_SITE . $pagePath];
$schema = [
    [
        '@context' => 'https://schema.org',
        '@type' => 'BreadcrumbList',
        'itemListElement' => array_map(fn($c, $i) => [
            '@type' => 'ListItem', 'position' => $i + 1, 'name' => $c[0], 'item' => $c[1],
        ], $crumbs, array_keys($crumbs)),
    ],
];
if ($listings) {
    $schema[] = [
        '@context' => 'https://schema.org',
        '@type' => 'ItemList',
        'name' => $heading,
        'numberOfItems' => $combo ? $comboCount : $total,
        'itemListElement' => array_map(fn($l, $i) => [
            '@type' => 'ListItem',
            'position' => $offset + $i + 1,
            'url' => RAPAVO_SITE . '/property/' . loc_slug($l['title'] ?? '', $l['id']),
            'name' => (string) ($l['title'] ?? 'Property'),
        ], $listings, array_keys($listings)),
    ];
}
foreach ($schema as $block) {
    $head[] = '<script type="application/ld+json">' . json_encode($block, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) . '</script>';
}

// ---------- Page content (replaced by the React page once it loads) ----------
$b = '<main style="max-width:72rem;margin:0 auto;padding:24px 16px;font-family:system-ui,sans-serif;color:#111827">';
$b .= '<nav aria-label="Breadcrumb" style="font-size:12px;color:#6b7280">';
$b .= implode(' › ', array_map(fn($c) => '<a href="' . $e($c[1]) . '" style="color:#6b7280">' . $e($c[0]) . '</a>', $crumbs));
$b .= '</nav>';
$b .= '<h1 style="font-size:28px;font-weight:600;margin:12px 0 8px">' . $e($heading) . '</h1>';
$b .= '<p style="color:#4b5563;max-width:48rem">' . $e($intro) . '</p>';

if ($listings) {
    $shown = $combo ? $comboCount : $total;
    $b .= '<h2 style="font-size:18px;margin:24px 0 8px">' . $e($combo ? "$shown listings: $heading" : "$shown " . ($shown === 1 ? 'property' : 'properties') . " in $name") . '</h2><ul style="padding:0;list-style:none">';
    foreach ($listings as $l) {
        $facts = [];
        if (!empty($l['price']) && $l['price'] > 0) $facts[] = '₦' . number_format((float) $l['price']);
        if (!empty($l['listing_type'])) $facts[] = 'for ' . $l['listing_type'];
        if (!empty($l['bedrooms']) && $l['bedrooms'] > 0) $facts[] = $l['bedrooms'] . ' bed';
        if (!empty($l['bathrooms']) && $l['bathrooms'] > 0) $facts[] = $l['bathrooms'] . ' bath';
        if (!empty($l['location'])) $facts[] = $l['location'];
        $b .= '<li style="margin:8px 0"><a href="/property/' . $e(loc_slug($l['title'] ?? '', $l['id'])) . '" style="color:#15803d;font-weight:500">'
            . $e($l['title'] ?? 'Property') . '</a> <span style="color:#6b7280">' . $e(implode(' · ', $facts)) . '</span></li>';
    }
    $b .= '</ul>';
    $pages = (int) ceil($shown / LOC_PAGE_SIZE);
    if ($pages > 1) {
        $b .= '<p>';
        if ($page > 1) $b .= '<a href="' . $e($pagePath) . ($page > 2 ? '?page=' . ($page - 1) : '') . '" rel="prev">Previous page</a> ';
        if ($page < $pages) $b .= '<a href="' . $e($pagePath) . '?page=' . ($page + 1) . '" rel="next">Next page</a>';
        $b .= '</p>';
    }
} else {
    $b .= '<p>No properties listed in ' . $e($name) . ' yet.</p>';
}

if ($neighbourhoods) {
    $b .= '<h2 style="font-size:18px;margin:24px 0 8px">Popular neighbourhoods in ' . $e($name) . '</h2><p>';
    $b .= implode(' · ', array_map(fn($n) => '<a href="/locations/' . $e($n['slug']) . '">' . $e($n['name']) . '</a>', $neighbourhoods));
    $b .= '</p>';
}

// Related searches: the busiest combination pages here (not the one on screen)
$related = [];
foreach ($comboCounts as $c) {
    $seg = loc_combo_segment($c);
    if ($seg === null || $seg === $comboSeg) continue;
    $related[$seg] = [loc_combo_heading($name, $c), '/locations/' . $slug . '/' . $seg];
    if (count($related) >= 12) break;
}
if ($related) {
    $b .= '<h2 style="font-size:18px;margin:24px 0 8px">Related searches</h2><p>';
    $b .= implode(' · ', array_map(fn($r) => '<a href="' . $e($r[1]) . '">' . $e($r[0]) . '</a>', array_values($related)));
    $b .= '</p>';
}

if ($nearby) {
    $b .= '<h2 style="font-size:18px;margin:24px 0 8px">Nearby areas</h2><p>';
    $b .= implode(' · ', array_map(fn($n) => '<a href="/locations/' . $e($n['slug']) . '">Properties in ' . $e($n['name']) . '</a>', $nearby));
    $b .= '</p>';
}
$b .= '</main>';

echo loc_inject($html, $head, $b);

// ---------------------------------------------------------------------------

function loc_inject($html, array $head, $body)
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

function loc_config()
{
    $file = dirname(__DIR__) . '/rapavo-config.php';
    if (!is_file($file)) return null;
    $c = include $file;
    return (is_array($c) && !empty($c['supabase_url']) && !empty($c['supabase_publishable_key'])) ? $c : null;
}

function loc_request($config, $path, $postBody = null)
{
    $url = rtrim($config['supabase_url'], '/') . '/rest/v1/' . $path;
    $key = $config['supabase_publishable_key'];
    $headers = ['apikey: ' . $key, 'Authorization: Bearer ' . $key, 'Accept: application/json'];
    if ($postBody !== null) $headers[] = 'Content-Type: application/json';

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        $opts = [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 3];
        if ($postBody !== null) { $opts[CURLOPT_POST] = true; $opts[CURLOPT_POSTFIELDS] = json_encode($postBody); }
        curl_setopt_array($ch, $opts);
        $body = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($status !== 200) return null;
    } else {
        $ctx = stream_context_create(['http' => [
            'method' => $postBody !== null ? 'POST' : 'GET',
            'header' => implode("\r\n", $headers),
            'content' => $postBody !== null ? json_encode($postBody) : '',
            'timeout' => 6,
        ]]);
        $body = @file_get_contents($url, false, $ctx);
    }
    if ($body === false || $body === null) return null;
    $data = json_decode($body, true);
    return is_array($data) ? $data : null;
}

function loc_get($config, $path) { return loc_request($config, $path); }
function loc_rpc($config, $fn, array $args) { return loc_request($config, 'rpc/' . $fn, $args); }

// Same rule as src/utils/slug.ts (buildShareSlug)
function loc_slug($title, $id)
{
    $t = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower(trim((string) $title))), '-');
    return ($t !== '' ? $t . '-' : '') . strtolower((string) $id);
}

function loc_title($text)
{
    return ucwords(strtolower(trim(preg_replace('/[_-]+/', ' ', (string) $text))));
}

function loc_plural($label)
{
    if (preg_match('/land$/i', $label) || preg_match('/s$/i', $label)) return $label;
    return preg_match('/(x|ch|sh)$/i', $label) ? $label . 'es' : $label . 's';
}

function loc_naira($n)
{
    $f = fn($v) => rtrim(rtrim(number_format($v, 1, '.', ''), '0'), '.');
    if ($n >= 1e9) return '₦' . $f($n / 1e9) . 'B';
    if ($n >= 1e6) return '₦' . $f($n / 1e6) . 'M';
    if ($n >= 1e3) return '₦' . $f($n / 1e3) . 'K';
    return '₦' . number_format($n);
}

// A small JPG for social previews (Cloudinary photos only)
function loc_jpg($url)
{
    if (strpos($url, 'res.cloudinary.com') === false || strpos($url, '/upload/') === false) return $url;
    return preg_replace(
        '#/upload/(?:(?:q_[a-z0-9:]+|f_[a-z0-9]+)(?:,(?:q_[a-z0-9:]+|f_[a-z0-9]+))*/)?#i',
        '/upload/c_fill,w_1200,h_630,q_auto:good,f_jpg/',
        $url,
        1
    );
}

// ---------- Combination pages (same rules as src/utils/locationCombos.ts) ----------

function loc_type_slug($type)
{
    return trim(preg_replace('/[^a-z0-9]+/', '-', strtolower(loc_plural(loc_title($type)))), '-');
}

// ['listing' => 'sale', 'ptype' => 'duplex', 'beds' => 2] -> "2-bedroom-duplexes-for-sale"; null = no page
function loc_combo_segment(array $c)
{
    $listing = $c['listing'] ?? '';
    $ptype = $c['ptype'] ?? '';
    $beds = (int) ($c['beds'] ?? 0);
    if ($listing === 'shortlet') {
        if ($beds) return null;
        return $ptype !== '' ? 'shortlet-' . loc_type_slug($ptype) : 'shortlets';
    }
    if ($listing !== 'sale' && $listing !== 'rent') return null;
    if ($beds && $ptype === '') return null;
    $bedPart = $beds ? $beds . '-bedroom-' : '';
    return $ptype !== '' ? $bedPart . loc_type_slug($ptype) . '-for-' . $listing : 'for-' . $listing;
}

function loc_parse_combo($seg, array $knownTypes)
{
    if ($seg === 'for-sale') return ['listing' => 'sale'];
    if ($seg === 'for-rent') return ['listing' => 'rent'];
    if ($seg === 'shortlets' || $seg === 'shortlet') return ['listing' => 'shortlet'];
    $typeFrom = function ($part) use ($knownTypes) {
        foreach ($knownTypes as $t) {
            if (loc_type_slug($t) === $part || trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($t)), '-') === $part) return $t;
        }
        $guess = preg_replace('/s$/', '', preg_replace('/(x|ch|sh)es$/', '$1', str_replace('-', '_', $part)));
        return $guess !== '' ? $guess : null;
    };
    if (preg_match('/^shortlet-([a-z0-9-]+)$/', $seg, $m)) {
        $t = $typeFrom($m[1]);
        return $t ? ['listing' => 'shortlet', 'ptype' => $t] : null;
    }
    if (preg_match('/^(?:([1-5])-bedroom-)?([a-z0-9-]+?)-for-(sale|rent)$/', $seg, $m)) {
        $t = $typeFrom($m[2]);
        if (!$t) return null;
        $c = ['listing' => $m[3], 'ptype' => $t];
        if ($m[1] !== '') $c['beds'] = (int) $m[1];
        return $c;
    }
    return null;
}

// "Duplexes for Sale in Lekki", "2 Bedroom Apartments for Rent in Ajah", "Shortlets in Lekki"
function loc_combo_heading($name, array $c)
{
    $ptype = $c['ptype'] ?? '';
    $what = $ptype !== '' ? loc_plural(loc_title($ptype)) : 'Properties';
    $bedPart = !empty($c['beds']) ? $c['beds'] . ' Bedroom ' : '';
    if (($c['listing'] ?? '') === 'shortlet') {
        return ($ptype !== '' || $bedPart) ? "{$bedPart}Shortlet $what in $name" : "Shortlets in $name";
    }
    $phrase = ($c['listing'] ?? '') === 'sale' ? 'for Sale' : ((($c['listing'] ?? '') === 'rent') ? 'for Rent' : 'for Sale and Rent');
    return "$bedPart$what $phrase in $name";
}

// The official address for a short or alternative name, using Azubuike's resolve_location
// (exact names and approved spellings only). null = no single clear match, so no redirect.
function loc_redirect_target($config, $slug)
{
    $name = trim(str_replace('-', ' ', $slug));
    if ($name === '') return null;
    $res = loc_rpc($config, 'resolve_location', ['p_input' => $name]);
    if (!is_array($res) || !$res) return null;
    $match = $res[0];
    if (($match['match_status'] ?? '') !== 'matched' || empty($match['location_slug'])) return null; // unmatched or ambiguous
    $target = strtolower((string) $match['location_slug']);
    if (!preg_match('/^[a-z0-9-]+$/', $target) || $target === $slug) return null; // never redirect to itself
    return $target;
}