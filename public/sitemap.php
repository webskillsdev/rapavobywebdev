<?php
// RAPAVO sitemap, built fresh from the database every time it is asked for.
// .htaccess sends /sitemap.xml here. It lists:
//   1. the fixed public pages
//   2. every location page that qualifies (Azubuike's get_seo_location_pages:
//      switched on for SEO, has its SEO title/description, and 3+ listings)
//   3. every published (active) property, using the same address as its canonical tag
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

foreach (rapavo_seo_locations() as $loc) {
    if (empty($loc['location_slug'])) continue;
    echo "  <url>\n";
    echo '    <loc>' . htmlspecialchars(RAPAVO_SITE . '/locations/' . $loc['location_slug'], ENT_XML1, 'UTF-8') . "</loc>\n";
    echo "    <changefreq>daily</changefreq>\n";
    echo "    <priority>0.9</priority>\n";
    echo "  </url>\n";
}

foreach (rapavo_active_properties() as $p) {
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
        . '?select=id,title,created_at&status=eq.active&order=created_at.desc';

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