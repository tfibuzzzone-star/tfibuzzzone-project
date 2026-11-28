<?php
require __DIR__.'/adapter.php';
use function TFBZ\BoxOffice\observations;
use function TFBZ\BoxOffice\resolve;
$now=new DateTimeImmutable('2026-11-28T12:00:00+05:30');
$c=['https://example.org/producer'=>'producer'];
$m=['tfbz_record_movie_id'=>10,'tfbz_record_currency'=>'INR','tfbz_record_kind'=>'cumulative','tfbz_record_market'=>'worldwide','tfbz_record_language_scope'=>'all_languages','tfbz_record_unit'=>'crore','tfbz_record_source_type'=>'producer','tfbz_record_source_url'=>'https://example.org/producer','tfbz_record_reporting_cutoff'=>'2026-11-23T23:59:59+05:30','tfbz_record_last_verified_at'=>'2026-11-24T10:00:00+05:30','tfbz_record_worldwide_gross'=>'12.34','tfbz_record_india_net'=>'8.50'];
$p=['id'=>1,'status'=>'publish','meta'=>$m];
$n=0;
function check(bool $ok,string $label):void {global $n;if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";$n++;}
check(count(observations($p,$c,$now))===2,'two independent metrics, no inferred parts');
check(observations(array_replace($p,['status'=>'private']),$c,$now)===[],'private record withheld');
check(observations($p,[],$now)===[],'empty clearance withheld');
foreach (['tfbz_record_reporting_cutoff'=>null,'tfbz_record_last_verified_at'=>'2026-11-29T10:00:00+05:30','tfbz_record_source_type'=>null,'tfbz_record_unit'=>null,'tfbz_record_language_scope'=>null,'tfbz_record_market'=>'India','tfbz_record_movie_id'=>'10'] as $k=>$v)check(observations(array_replace($p,['meta'=>array_replace($m,[$k=>$v])]),$c,$now)===[],$k.' rejected');
$partial=observations(array_replace($p,['meta'=>array_replace($m,['tfbz_record_worldwide_gross'=>12.34])]),$c,$now);
check(count($partial)===1 && $partial[0]['metric']==='india_net','legacy numeric float not silently converted');
check(resolve(observations($p,$c,$now),10,'worldwide_gross',$c)['primary']['amount']==='12.34','resolver integration');
echo "$n tests passed\n";
