<?php
/** B-01 schema registration candidate. No automatic hooks, migrations, writes or activation. */
declare(strict_types=1);
namespace TFBZ\BoxOffice;
require_once __DIR__.'/box-office.php';

const RECORD_TYPE = 'tfbz_bo_report';

function schema_fields(): array {
    return [
        'tfbz_record_source_type'=>['producer','distributor','licensed_provider'],
        'tfbz_record_reporting_cutoff'=>null,
        'tfbz_record_last_verified_at'=>null,
        'tfbz_record_unit'=>['crore'],
        'tfbz_record_language_scope'=>['all_languages'],
    ];
}

/** Unknown and invalid values remain empty, hence ineligible for the resolver. */
function sanitize_field(string $key, mixed $value): string {
    $fields = schema_fields();
    if (!array_key_exists($key,$fields) || !is_string($value)) return '';
    $allowed = $fields[$key];
    return $allowed === null
        ? (instant($value) ? $value : '')
        : (in_array($value,$allowed,true) ? $value : '');
}

/** Callable only from an approved integration. Preflight prevents overwriting another plugin's registration.
 * Any partial registration failure must stop the integration; no data has been changed.
 * Never expose verification metadata through generic REST field registration.
 */
function register_candidate_schema(): array {
    if (!function_exists('post_type_exists') || !function_exists('get_registered_meta_keys') || !function_exists('register_post_meta') || !function_exists('current_user_can')) {
        return ['ok'=>false,'reason'=>'WordPress API unavailable','registered'=>[]];
    }
    if (!\post_type_exists(RECORD_TYPE)) return ['ok'=>false,'reason'=>'Record type missing','registered'=>[]];
    $existing = \get_registered_meta_keys('post',RECORD_TYPE);
    $global = \get_registered_meta_keys('post');
    foreach (schema_fields() as $key=>$allowed) {
        if (isset($existing[$key]) || isset($global[$key])) return ['ok'=>false,'reason'=>'Existing registration: '.$key,'registered'=>[]];
    }
    $done = [];
    foreach (schema_fields() as $key=>$allowed) {
        $ok = \register_post_meta(RECORD_TYPE,$key,[
            'type'=>'string','single'=>true,'default'=>'','show_in_rest'=>false,
            'sanitize_callback'=>static fn($value)=>sanitize_field($key,$value),
            'auth_callback'=>static fn($allowed,$meta_key,$post_id,$user_id)=> (int)$user_id>0 && function_exists('user_can') && \user_can((int)$user_id,'edit_post',(int)$post_id),
        ]);
        if (!$ok) return ['ok'=>false,'reason'=>'Registration failed: '.$key,'registered'=>$done];
        $done[] = $key;
    }
    return ['ok'=>true,'registered'=>$done];
}
