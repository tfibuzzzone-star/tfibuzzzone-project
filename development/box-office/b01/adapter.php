<?php
/** Candidate mapping from a trusted WordPress post/meta snapshot. Read-only. */
declare(strict_types=1);
namespace TFBZ\BoxOffice;
require_once __DIR__.'/box-office.php';

function observations(array $post, array $cleared_urls, \DateTimeImmutable $now): array {
    $m = $post['meta'] ?? null;
    if (($post['status'] ?? null) !== 'publish' || !is_array($m)) return [];
    // New structured fields are proposed, not present in the sampled legacy record.
    // Never derive a timestamp from a note or substitute the post's modified date.
    $cutoff = instant($m['tfbz_record_reporting_cutoff'] ?? null);
    $verified = instant($m['tfbz_record_last_verified_at'] ?? null);
    if (!$cutoff || !$verified || $cutoff > $now || $verified > $now) return [];
    if (($m['tfbz_record_market'] ?? null) !== 'worldwide' || ($m['tfbz_record_language_scope'] ?? null) !== 'all_languages') return [];
    $base = ['record_id'=>$post['id'] ?? null,'film_id'=>$m['tfbz_record_movie_id'] ?? null,
        'post_status'=>$post['status'],'currency'=>$m['tfbz_record_currency'] ?? null,
        'unit'=>$m['tfbz_record_unit'] ?? null,'kind'=>$m['tfbz_record_kind'] ?? null,
        'region'=>$m['tfbz_record_language_scope'],'source_type'=>$m['tfbz_record_source_type'] ?? null,
        'source_url'=>$m['tfbz_record_source_url'] ?? null,'reporting_cutoff'=>$m['tfbz_record_reporting_cutoff'],
        'last_verified_at'=>$m['tfbz_record_last_verified_at']];
    $rows = [];
    foreach (METRICS as $metric) {
        $amount = $m['tfbz_record_'.$metric] ?? null;
        // A new adapter must explicitly provide decimal strings. Legacy floating point values are not silently rounded.
        $r = $base + ['metric'=>$metric,'amount'=>$amount];
        if (!validate($r,$cleared_urls)) $rows[] = $r;
    }
    return $rows;
}
