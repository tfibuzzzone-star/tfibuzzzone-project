<?php
/** B-01 read-only normalization candidate; no WordPress hooks or writes. */
declare(strict_types=1);
namespace TFBZ\BoxOffice;

const METRICS = ['worldwide_gross', 'india_gross', 'india_net', 'overseas_gross'];
const SOURCE_PRIORITY = ['producer'=>0, 'distributor'=>1, 'licensed_provider'=>2];

function instant(mixed $value): ?\DateTimeImmutable {
    if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/D', $value)) return null;
    $d = \DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:sP', $value);
    return $d && $d->format('Y-m-d\TH:i:sP') === $value ? $d : null;
}

/** Input must be assembled server-side by an approved adapter. Clearance is independently supplied, never inferred from record metadata. */
function validate(array $r, array $cleared_urls): array {
    $errors = [];
    foreach (['record_id','film_id'] as $key) {
        if (!is_int($r[$key] ?? null) || $r[$key] < 1) $errors[] = $key;
    }
    if (($r['post_status'] ?? null) !== 'publish') $errors[] = 'not_published';
    if (!in_array($r['metric'] ?? null, METRICS, true)) $errors[] = 'metric';
    if (($r['currency'] ?? null) !== 'INR' || ($r['unit'] ?? null) !== 'crore') $errors[] = 'currency_or_unit';
    if (($r['kind'] ?? null) !== 'cumulative' || ($r['region'] ?? null) !== 'all_languages') $errors[] = 'scope';
    $amount = $r['amount'] ?? null;
    if (!is_string($amount) || !preg_match('/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/D', $amount) || (float)$amount <= 0) $errors[] = 'amount';
    $type = $r['source_type'] ?? null;
    $url = $r['source_url'] ?? null;
    if (!is_string($type) || !array_key_exists($type, SOURCE_PRIORITY)) $errors[] = 'source_type';
    if (!is_string($url) || !filter_var($url, FILTER_VALIDATE_URL) || parse_url($url, PHP_URL_SCHEME) !== 'https' || isset(parse_url($url)['user']) || ($cleared_urls[$url] ?? null) !== $type) $errors[] = 'source_not_cleared';
    $cutoff = instant($r['reporting_cutoff'] ?? null);
    $verified = instant($r['last_verified_at'] ?? null);
    if (!$cutoff || !$verified || $verified < $cutoff) $errors[] = 'timestamps';
    return $errors;
}

/** Choose once per film/metric; callers use same returned record everywhere. Never derive totals or average conflicting sources. */
function resolve(array $records, int $film_id, string $metric, array $cleared_urls): array {
    $eligible = [];
    foreach ($records as $r) {
        if (!is_array($r) || ($r['film_id'] ?? null) !== $film_id || ($r['metric'] ?? null) !== $metric || validate($r, $cleared_urls)) continue;
        $eligible[] = $r;
    }
    usort($eligible, static function(array $a, array $b): int {
        return (SOURCE_PRIORITY[$a['source_type']] <=> SOURCE_PRIORITY[$b['source_type']])
            ?: (instant($b['reporting_cutoff']) <=> instant($a['reporting_cutoff']))
            ?: (instant($b['last_verified_at']) <=> instant($a['last_verified_at']))
            ?: ($a['record_id'] <=> $b['record_id']);
    });
    if (!$eligible) return ['state'=>'pending','reason'=>'No eligible verified source','primary'=>null,'other'=>[]];
    // One latest observation per exact source URL, after priority/time ordering.
    $seen = []; $unique = [];
    foreach ($eligible as $r) {
        if (isset($seen[$r['source_url']])) continue;
        $seen[$r['source_url']] = true; $unique[] = $r;
    }
    return ['state'=>'verified_source','primary'=>array_shift($unique),'other'=>$unique];
}
