<?php
// RAPAVO sitemap, built fresh from the database every time it is asked for.
// .htaccess sends /sitemap.xml here. It lists:
//   1. the fixed public pages
//   2. every location page that qualifies (Azubuike's get_seo_location_pages:
//      switched on for SEO, has its SEO title/description, and 3+ listings),
//      plus each of its combination pages with 3+ listings
//      (e.g. /locations/lekki-lagos/duplexes-for-sale; rules match src/utils/locationCombos.ts)
//   3. every published (active) property, using the same address as its canonical tag
//   4. every agent profile with at least one active listing (/agent/<name>-<id>)
// If the database can't be reached, the fixed pages are still listed.
//
// Uses the same settings file as share.php: rapavo-config.php, one folder ABOVE
// public_html (never in GitHub, never downloadable).

header('Content-Type: application/xml; charset=UTF-8');
header('Cache-Control: public, max-age=3600');

const RAPAVO_SITE = 'https://rapavo.com';

$static = [
    ['/', 'daily', '1.0'],
    ['/about/', 'monthly', '0.6'],
    ['/how-it-works/', 'monthly', '0.6'],
    ['/contact/', 'monthly', '0.5'],
    ['/affordability', 'monthly', '0.5'],
    ['/privacy/', 'yearly', '0.3'],
];

echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";

foreach ($static as $page) {
    echo "  <url>\n";
    echo '    <loc>' . htmlspecialchars(RAPAVO_SITE . $page[0], ENT_XML1, 'UTF-8') . "</loc>\n";
    echo '    <changefreq>' . $page[1] . "</changefreq>\n";
    echo '    <priority>' . $page[2] . "</priority>\n";
    echo "  </url>\n";
}

$properties = rapavo_active_properties();
$seoLocations = rapavo_seo_locations();
$comboPages = rapavo_combo_pages($seoLocations, $properties);

foreach ($seoLocations as $loc) {
    if (empty($loc['location_slug'])) continue;
    echo "  <url>\n";
    echo '    <loc>' . htmlspecialchars(RAPAVO_SITE . '/locations/' . $loc['location_slug'], ENT_XML1, 'UTF-8') . "</loc>\n";
    echo "    <changefreq>daily</changefreq>\n";
    echo "    <priority>0.9</priority>\n";
    echo "  </url>\n";
    foreach ($comboPages[$loc['location_id'] ?? ''] ?? [] as $seg) {
        echo "  <url>\n";
        echo '    <loc>' . htmlspecialchars(RAPAVO_SITE . '/locations/' . $loc['location_slug'] . '/' . $seg, ENT_XML1, 'UTF-8') . "</loc>\n";
        echo "    <changefreq>daily</changefreq>\n";
        echo "    <priority>0.8</priority>\n";
        echo "  </url>\n";
    }
}

foreach ($properties as $p) {
    if (empty($p['id'])) continue;
    $loc = RAPAVO_SITE . '/property/' . rapavo_slug($p['title'] ?? '', $p['id']);
    echo "  <url>\n";
    echo '    <loc>' . htmlspecialchars($loc, ENT_XML1, 'UTF-8') . "</loc>\n";
    if (!empty($p['created_at']) && ($time = strtotime($p['created_at']))) {
        echo '    <lastmod>' . gmdate('Y-m-d', $time) . "</lastmod>\n";
    }
    echo "    <changefreq>weekly</changefreq>\n";
    echo "    <priority>0.8</priority>\n";
    echo "  </url>\n";
}

// Agent profiles: agents with at least one active listing.
// Last changed = the date of their newest listing (listings come newest first).
$agentLatest = [];
foreach ($properties as $p) {
    if (!empty($p['owner_id']) && !isset($agentLatest[$p['owner_id']])) {
        $agentLatest[$p['owner_id']] = $p['created_at'] ?? null;
    }
}
foreach (rapavo_agent_names(array_keys($agentLatest)) as $agentId => $agentName) {
    echo "  <url>\n";
    echo '    <loc>' . htmlspecialchars(RAPAVO_SITE . '/agent/' . rapavo_slug($agentName, $agentId), ENT_XML1, 'UTF-8') . "</loc>\n";
    if (!empty($agentLatest[$agentId]) && ($time = strtotime($agentLatest[$agentId]))) {
        echo '    <lastmod>' . gmdate('Y-m-d', $time) . "</lastmod>\n";
    }
    echo "    <changefreq>weekly</changefreq>\n";
    echo "    <priority>0.7</priority>\n";
    echo "  </url>\n";
}

echo "</urlset>\n";

// ---------------------------------------------------------------------------

// Same rule as src/utils/slug.ts (buildShareSlug): "3 Bed Duplex!" + id -> "3-bed-duplex-<id>"
function rapavo_slug($title, $id)
{
    $text = strtolower(trim((string) $title));
    $text = trim(preg_replace('/[^a-z0-9]+/', '-', $text), '-');
    return ($text !== '' ? $text . '-' : '') . strtolower((string) $id);
}

function rapavo_config()
{
    static $config = false;
    if ($config !== false) return $config;
    $config = null;
    $configFile = dirname(__DIR__) . '/rapavo-config.php';
    if (!is_file($configFile)) return null;
    $c = include $configFile;
    if (is_array($c) && !empty($c['supabase_url']) && !empty($c['supabase_publishable_key'])) $config = $c;
    return $config;
}

// Location pages that qualify for Google (rules live in the database function).
function rapavo_seo_locations()
{
    $config = rapavo_config();
    if (!$config) return [];
    $key = $config['supabase_publishable_key'];
    $headers = ['apikey: ' . $key, 'Authorization: Bearer ' . $key, 'Accept: application/json', 'Content-Type: application/json'];
    $rows = rapavo_get_json(rtrim($config['supabase_url'], '/') . '/rest/v1/rpc/get_seo_location_pages', $headers, '{}');
    return is_array($rows) ? $rows : [];
}

// Every active property, newest first, read 1,000 at a time.
function rapavo_active_properties()
{
    $config = rapavo_config();
    if (!$config) return [];

    $key = $config['supabase_publishable_key'];
    $headers = ['apikey: ' . $key, 'Authorization: Bearer ' . $key, 'Accept: application/json'];
    $base = rtrim($config['supabase_url'], '/') . '/rest/v1/properties'
        . '?select=id,title,created_at,location_id,listing_type,property_type,bedrooms,owner_id&status=eq.active&order=created_at.desc';

    $all = [];
    $pageSize = 1000;
    for ($page = 0; $page < 45; $page++) { // up to 45,000 listings (sitemap limit is 50,000 addresses)
        $rows = rapavo_get_json($base . '&limit=' . $pageSize . '&offset=' . ($page * $pageSize), $headers);
        if (!is_array($rows)) break;
        $all = array_merge($all, $rows);
        if (count($rows) < $pageSize) break;
    }
    return $all;
}

// Agent names for profile addresses, 100 agents per request. Returns [id => full_name].
function rapavo_agent_names(array $ids)
{
    $config = rapavo_config();
    if (!$config || !$ids) return [];
    $key = $config['supabase_publishable_key'];
    $headers = ['apikey: ' . $key, 'Authorization: Bearer ' . $key, 'Accept: application/json'];
    $names = [];
    foreach (array_chunk($ids, 100) as $chunk) {
        $safe = array_filter($chunk, fn($id) => preg_match('/^[0-9a-f-]{36}$/i', (string) $id));
        if (!$safe) continue;
        $rows = rapavo_get_json(
            rtrim($config['supabase_url'], '/') . '/rest/v1/profiles?select=id,full_name&id=in.(' . implode(',', $safe) . ')',
            $headers
        );
        foreach (is_array($rows) ? $rows : [] as $r) {
            if (!empty($r['id'])) $names[$r['id']] = (string) ($r['full_name'] ?? '');
        }
    }
    return $names;
}

// GET by default; pass $postBody to POST (used for database functions).
function rapavo_get_json($url, array $headers, $postBody = null)
{
    $body = null;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_CONNECTTIMEOUT => 4,
        ];
        if ($postBody !== null) {
            $opts[CURLOPT_POST] = true;
            $opts[CURLOPT_POSTFIELDS] = $postBody;
        }
        curl_setopt_array($ch, $opts);
        $body = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($status !== 200) return null;
    } else {
        $context = stream_context_create(['http' => [
            'method' => $postBody !== null ? 'POST' : 'GET',
            'header' => implode("\r\n", $headers),
            'content' => $postBody ?? '',
            'timeout' => 10,
        ]]);
        $body = @file_get_contents($url, false, $context);
    }
    if (!$body) return null;
    $rows = json_decode($body, true);
    return is_array($rows) ? $rows : null;
}

// ---------- Combination pages ----------

// For each SEO location: the combination pages (address parts) that have 3+ listings
// across the location and all its neighbourhoods. Returns [location_id => [segment, ...]].
function rapavo_combo_pages(array $seoLocations, array $properties)
{
    $config = rapavo_config();
    if (!$config || !$seoLocations || !$properties) return [];

    // Every active location's parent, to roll neighbourhood listings up to their area.
    $key = $config['supabase_publishable_key'];
    $headers = ['apikey: ' . $key, 'Authorization: Bearer ' . $key, 'Accept: application/json'];
    $rows = rapavo_get_json(rtrim($config['supabase_url'], '/') . '/rest/v1/locations?select=id,parent_id&is_active=eq.true&limit=10000', $headers);
    if (!is_array($rows)) return [];
    $parentOf = [];
    foreach ($rows as $r) $parentOf[$r['id']] = $r['parent_id'] ?? null;

    $wanted = [];
    foreach ($seoLocations as $l) if (!empty($l['location_id'])) $wanted[$l['location_id']] = true;

    $counts = []; // [location_id][segment] => count
    foreach ($properties as $p) {
        $segments = rapavo_combo_segments_for($p);
        if (!$segments || empty($p['location_id'])) continue;
        $id = $p['location_id'];
        for ($i = 0; $id && $i < 10; $i++) { // the listing's location and every area above it
            if (isset($wanted[$id])) {
                foreach ($segments as $seg) $counts[$id][$seg] = ($counts[$id][$seg] ?? 0) + 1;
            }
            $id = $parentOf[$id] ?? null;
        }
    }

    $pages = [];
    foreach ($counts as $locId => $bySeg) {
        arsort($bySeg);
        foreach ($bySeg as $seg => $n) if ($n >= 3) $pages[$locId][] = $seg;
    }
    return $pages;
}

// The combination pages one listing belongs to, e.g. a 2-bed apartment for rent:
// for-rent, apartments-for-rent, 2-bedroom-apartments-for-rent
function rapavo_combo_segments_for(array $p)
{
    $listing = $p['listing_type'] ?? '';
    $ptype = $p['property_type'] ?? '';
    $beds = (int) ($p['bedrooms'] ?? 0);
    if ($listing === 'shortlet') {
        return $ptype !== '' ? ['shortlets', 'shortlet-' . rapavo_type_slug($ptype)] : ['shortlets'];
    }
    if ($listing !== 'sale' && $listing !== 'rent') return [];
    $segs = ['for-' . $listing];
    if ($ptype !== '') {
        $segs[] = rapavo_type_slug($ptype) . '-for-' . $listing;
        if ($beds >= 1 && $beds <= 5) $segs[] = $beds . '-bedroom-' . rapavo_type_slug($ptype) . '-for-' . $listing;
    }
    return $segs;
}

// "duplex" -> "duplexes", "apartment" -> "apartments", "land" -> "land"
function rapavo_type_slug($type)
{
    $label = ucwords(strtolower(trim(preg_replace('/[_-]+/', ' ', (string) $type))));
    if (!preg_match('/land$/i', $label) && !preg_match('/s$/i', $label)) {
        $label .= preg_match('/(x|ch|sh)$/i', $label) ? 'es' : 's';
    }
    return trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($label)), '-');
}