<?php
require __DIR__.'/box-office.php';
use function TFBZ\BoxOffice\resolve;
use function TFBZ\BoxOffice\validate;
$r=['record_id'=>1,'film_id'=>10,'post_status'=>'publish','metric'=>'worldwide_gross','currency'=>'INR','unit'=>'crore','kind'=>'cumulative','region'=>'all_languages','amount'=>'12.34','source_type'=>'producer','source_url'=>'https://example.org/producer','reporting_cutoff'=>'2026-11-23T23:59:59+05:30','last_verified_at'=>'2026-11-24T10:00:00+05:30'];
$c=['https://example.org/producer'=>'producer','https://example.org/distributor'=>'distributor'];
$n=0;
function check(bool $ok,string $label):void {global $n;if(!$ok)throw new RuntimeException($label);echo "PASS $label\n";$n++;}
check(!validate($r,$c),'valid synthetic producer');
foreach (['private'=>['post_status'=>'private'],'unlicensed'=>['source_url'=>'https://example.org/uncleared'],'zero'=>['amount'=>'0'],'negative'=>['amount'=>'-2'],'float'=>['amount'=>12.34],'wrong currency'=>['currency'=>'USD'],'wrong scope'=>['region'=>'India'],'invalid cutoff'=>['reporting_cutoff'=>'2026-02-30T23:59:59+05:30'],'missing verified'=>['last_verified_at'=>null],'future cutoff'=>['reporting_cutoff'=>'2026-11-25T23:59:59+05:30'],'unsafe URL'=>['source_url'=>'javascript:alert(1)']] as $label=>$change)check((bool)validate(array_replace($r,$change),$c),$label.' rejected');
$d=array_replace($r,['record_id'=>2,'source_type'=>'distributor','source_url'=>'https://example.org/distributor','amount'=>'15.00','reporting_cutoff'=>'2026-11-24T08:00:00+05:30']);
check(resolve([$d,$r],10,'worldwide_gross',$c)['primary']['record_id']===1,'producer priority');
check(resolve([$d,$r],10,'worldwide_gross',$c)['other'][0]['amount']==='15.00','conflict retained');
check(resolve([$d,$r],10,'india_net',$c)['state']==='pending','metric isolation');
check(resolve([$d,$r],11,'worldwide_gross',$c)['state']==='pending','film isolation');
check(resolve([$r],10,'worldwide_gross',[])['state']==='pending','clearance fail closed');
$new=array_replace($r,['record_id'=>3,'reporting_cutoff'=>'2026-11-24T08:00:00+05:30','amount'=>'13.00']);
$result=resolve([$r,$new,$d],10,'worldwide_gross',$c);
check($result['primary']['record_id']===3 && count($result['other'])===1,'latest same source, deduplicated');
check(resolve([$d,$new,$r],10,'worldwide_gross',$c)===$result,'order independent');
echo "$n tests passed\n";
