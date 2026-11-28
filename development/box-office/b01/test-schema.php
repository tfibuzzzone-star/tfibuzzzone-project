<?php
// Isolated WordPress API doubles, no database or real WordPress installation.
declare(strict_types=1);
$exists=true; $registered=[]; $global=[]; $fail=null;
function post_type_exists($type){global $exists;return $exists && $type==='tfbz_bo_report';}
function get_registered_meta_keys($type,$subtype=''){global $registered,$global;return $subtype ? $registered : $global;}
function current_user_can(...$args){return false;}
function user_can($uid,$cap,$id){return $uid===7 && $cap==='edit_post' && $id===42;}
function register_post_meta($type,$key,$args){global $registered,$fail;if($key===$fail)return false;$registered[$key]=$args;return true;}
require __DIR__.'/schema.php';
use function TFBZ\BoxOffice\register_candidate_schema;
use function TFBZ\BoxOffice\sanitize_field;
$n=0;
function check(bool $ok,string $label):void{global $n;if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";$n++;}
check(sanitize_field('tfbz_record_source_type','producer')==='producer','cleared source type shape');
check(sanitize_field('tfbz_record_source_type','tracker')==='','unsupported type withheld');
check(sanitize_field('tfbz_record_reporting_cutoff','2026-02-30T10:00:00+05:30')==='','invalid date withheld');
check(sanitize_field('tfbz_record_last_verified_at','2026-11-28T10:00:00+05:30')==='2026-11-28T10:00:00+05:30','exact timestamp retained');
check(sanitize_field('tfbz_record_unit',['crore'])==='','array rejected');
$exists=false;check(!register_candidate_schema()['ok'] && !$registered,'missing type no registration');$exists=true;
$global=['tfbz_record_source_type'=>[]];check(!register_candidate_schema()['ok'] && !$registered,'global collision no registration');$global=[];
$fail='tfbz_record_reporting_cutoff';$partial=register_candidate_schema();check(!$partial['ok'] && count($partial['registered'])===1,'partial failure explicit');$registered=[];$fail=null;
$r=register_candidate_schema();check($r['ok'] && count($registered)===5,'five fields registered');
check(count(array_filter($registered,fn($v)=>$v['show_in_rest']===false && $v['default']==='' && $v['type']==='string'))===5,'private empty defaults');
$auth=$registered['tfbz_record_unit']['auth_callback'];check($auth(false,'',42,7) && !$auth(true,'',42,0) && !$auth(true,'',42,8),'object permission enforced');
check(!register_candidate_schema()['ok'] && count($registered)===5,'existing registrations not overwritten');
echo "$n tests passed\n";
