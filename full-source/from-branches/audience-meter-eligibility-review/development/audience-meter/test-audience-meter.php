<?php
declare(strict_types=1);
require __DIR__ . '/audience-meter.php';
use function TFBuzzZone\Audience\{aggregate, display, prepare_vote};
function check(bool $ok, string $label): void {
    if (!$ok) { fwrite(STDERR, "FAIL: " . $label . PHP_EOL); exit(1); }
    echo "PASS: " . $label . PHP_EOL;
}
function vote(int $id, int $score = 4): array {
    return ['film_id'=>7,'account_id'=>$id,'score'=>$score,'source'=>'first_party',
        'status'=>'approved','authenticated'=>true,'consent'=>true];
}
$rows = array_map('vote', range(1,99));
check(aggregate(7, [])['score'] === null, 'zero votes: pending, no false zero');
check(aggregate(7, $rows)['score'] === null, '99 votes: pending');
$rows[] = vote(100, 5);
$a = aggregate(7, $rows);
check($a['status'] === 'verified' && $a['count'] === 100 && $a['score'] === 4.01, '100 votes: equal weight mean');
check(display($a)['value'] === '4.01 / 5', 'detail scale');
check(display($a, true)['value'] === '4.01', 'compact scale');
check(display(['status'=>'verified','count'=>99,'score'=>5])['value'] === 'Pending', 'defensive display');
foreach (['status'=>'pending','source'=>'third_party','consent'=>false,'authenticated'=>false,'score'=>6,'film_id'=>8] as $key=>$value) {
    $bad = vote(101); $bad[$key]=$value;
    check(aggregate(7, array_merge($rows, [$bad]))['count'] === 100, 'exclude '.$key);
}
check(aggregate(7, array_merge($rows, [vote(100)]))['count'] === 99, 'duplicate account excluded');
check(prepare_vote(7,101,5,true,true,true,true)['status'] === 'pending', 'new vote always pending');
foreach ([[false,true,true,true],[true,false,true,true],[true,true,false,true],[true,true,true,false]] as $gates) {
    $rejected=false; try { prepare_vote(7,101,5,...$gates); } catch (InvalidArgumentException $e) { $rejected=true; }
    check($rejected, 'submission gate '.json_encode($gates));
}
