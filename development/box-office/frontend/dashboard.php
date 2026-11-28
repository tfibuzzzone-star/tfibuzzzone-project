<?php
/** Dev-05 read-only view. Integration must supply trusted catalog + adapter observations + independent clearance. */
declare(strict_types=1);
namespace TFBZ\BoxOffice\Frontend;
require_once __DIR__.'/../b01/box-office.php';
use function TFBZ\BoxOffice\resolve;
use function TFBZ\BoxOffice\instant;

const LABELS = ['worldwide_gross'=>'Worldwide gross','india_gross'=>'India gross','india_net'=>'India net','overseas_gross'=>'Overseas gross'];
const PERIODS = ['cumulative'=>'Reported cumulative','daily'=>'Daily','weekly'=>'Weekly','monthly'=>'Monthly','yearly'=>'Yearly','opening_day'=>'Opening day','lifetime'=>'Final lifetime'];
const REGIONS = ['all_languages'=>'All markets (metric scope)','ap_tg'=>'AP / Telangana','nizam'=>'Nizam','andhra'=>'Andhra','ceded'=>'Ceded','karnataka'=>'Karnataka','tamil_nadu'=>'Tamil Nadu','kerala'=>'Kerala','rest_india'=>'Rest of India','north_america'=>'North America','uk'=>'UK','gulf'=>'Gulf','rest_world'=>'Rest of world'];

function e(string $v): string { return htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function token(array $q, string $key, string $fallback = ''): string {
    return isset($q[$key]) && is_string($q[$key]) && strlen($q[$key]) <= 200 ? trim($q[$key]) : $fallback;
}
function choice(array $q, string $key, array $choices, string $fallback): string {
    $v = token($q,$key,$fallback); return array_key_exists($v,$choices) ? $v : $fallback;
}
function options(array $choices, string $selected): string {
    $out = ''; foreach ($choices as $k=>$v) $out .= '<option value="'.e((string)$k).'"'.((string)$k===$selected?' selected':'').'>'.e((string)$v).'</option>'; return $out;
}
function ist(string $value): string {
    $d = instant($value); return $d ? $d->setTimezone(new \DateTimeZone('Asia/Kolkata'))->format('d M Y, H:i').' IST' : 'Not verified';
}
function cutoff_key(array $r): string {
    return instant($r['reporting_cutoff'])->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d\TH:i:sP');
}
/** No new record resolution, aggregation, or financial conversions. Source attribution comes from the selected observation. */
function source(array $r): string {
    return '<a class="bo-source" data-token="small" href="'.e($r['source_url']).'"><span class="bo-verified" data-token="badge">Verified · '.e(str_replace('_',' ',$r['source_type'])).' · '.e((string)parse_url($r['source_url'],PHP_URL_HOST)).'</span><span>Last verified '.e(ist($r['last_verified_at'])).'</span></a><span class="bo-meta" data-token="small">Reporting cutoff '.e(ist($r['reporting_cutoff'])).'</span>';
}
function money(array $r): string { return '₹'.e($r['amount']).' cr'; }
function pending(string $reason): string {
    return '<span class="bo-pending" data-token="badge">Pending</span><p class="bo-meta" data-token="small">'.e($reason).'</p>';
}
function observation(array $resolved): string {
    if ($resolved['state'] !== 'verified_source') return pending($resolved['reason']);
    $r = $resolved['primary'];
    $out = '<strong class="bo-value" data-token="figure">'.money($r).'</strong>'.source($r);
    if ($resolved['other']) {
        $out .= '<details><summary data-token="nav">Other reported figures ('.count($resolved['other']).')</summary><ul>';
        foreach ($resolved['other'] as $other) $out .= '<li data-token="body"><strong data-token="figure">'.money($other).'</strong>'.source($other).'</li>';
        $out .= '</ul><p data-token="small">Other sources may report different cutoffs. No figures are averaged.</p></details>';
    }
    return $out;
}
/** Catalog has id, title, optional year and primary language from trusted published movie records.
 * Observations must already be normalized by B-01 adapter; never accept financial data from request parameters.
 */
function model(array $films,array $records,array $cleared,array $query,\DateTimeImmutable $now): array {
    $metric = choice($query,'bo_metric',LABELS,'worldwide_gross');
    $period = choice($query,'bo_period',PERIODS,'cumulative');
    $region = choice($query,'bo_region',REGIONS,'all_languages');
    $search = token($query,'bo_search');
    $language = token($query,'bo_language');
    $year = token($query,'bo_year');
    $sort = choice($query,'bo_sort',['desc'=>'Highest','asc'=>'Lowest','name'=>'Title'],'desc');
    $cutoff = token($query,'bo_cutoff');
    $years = [''=>'All release years']; $languages = [''=>'All film languages']; $catalog = [];
    foreach ($films as $f) {
        if (!is_array($f) || !is_int($f['id']??null) || $f['id']<1 || !is_string($f['title']??null) || trim($f['title'])==='' || isset($catalog[$f['id']])) continue;
        $fy = isset($f['year']) && preg_match('/^\d{4}$/D',(string)$f['year']) ? (string)$f['year'] : '';
        $fl = is_string($f['language']??null) ? trim($f['language']) : '';
        if ($fy!=='') $years[$fy]=$fy;
        if ($fl!=='') $languages[$fl]=$fl;
        $catalog[$f['id']]=['id'=>$f['id'],'title'=>$f['title'],'year'=>$fy,'language'=>$fl];
    }
    if (!array_key_exists($year,$years)) $year='';
    if (!array_key_exists($language,$languages)) $language='';
    // Reject future observations at presentation boundary; canonical resolver still determines all eligibility and precedence.
    $records = array_values(array_filter($records,static function($r) use($now) {
        if (!is_array($r)) return false;
        $c=instant($r['reporting_cutoff']??null); $v=instant($r['last_verified_at']??null);
        return $c && $v && $c <= $now && $v <= $now;
    }));
    $supported=$period==='cumulative' && $region==='all_languages';
    $rows=[]; $pending=[]; $cutoffs=[''=>'All cutoffs (no ranked comparison)'];
    foreach ($catalog as $f) {
        if (($year!=='' && $f['year']!==$year) || ($language!=='' && $f['language']!==$language) || ($search!=='' && (function_exists('mb_stripos') ? mb_stripos($f['title'],$search,0,'UTF-8') : stripos($f['title'],$search))===false)) continue;
        if (!$supported) continue;
        $result=resolve($records,$f['id'],$metric,$cleared);
        $row=$f+['resolved'=>$result];
        if ($result['state']!=='verified_source') { $pending[]=$row; continue; }
        $key=cutoff_key($result['primary']);
        $cutoffs[$key]=ist($key);
        $rows[]=$row+['cutoff'=>$key];
    }
    if (!array_key_exists($cutoff,$cutoffs)) $cutoff='';
    if ($cutoff!=='') $rows=array_values(array_filter($rows,static fn($row)=>$row['cutoff']===$cutoff));
    $compare=$cutoff!=='' && $supported;
    usort($rows,static function($a,$b) use($compare,$sort) {
        if ($compare && $sort!=='name') {
            $x=(float)$a['resolved']['primary']['amount']; $y=(float)$b['resolved']['primary']['amount'];
            $n=$sort==='asc'?($x<=>$y):($y<=>$x); if ($n) return $n;
        }
        return strcasecmp($a['title'],$b['title']) ?: ($a['id']<=>$b['id']);
    });
    $ids = $query['bo_compare']??[];
    $ids = is_array($ids) ? array_slice(array_unique(array_filter($ids,static fn($id)=>is_string($id)&&preg_match('/^[1-9]\d{0,17}$/D',$id))),0,5) : [];
    $chart = $compare ? array_values(array_filter($rows,static fn($row)=>!$ids||in_array((string)$row['id'],$ids,true))) : [];
    $chart = array_slice($chart,0,10);
    return compact('metric','period','region','search','language','year','sort','cutoff','years','languages','supported','rows','pending','cutoffs','compare','chart','ids','catalog','records');
}

function render(array $films,array $records,array $cleared,array $query,\DateTimeImmutable $now): string {
    $m=model($films,$records,$cleared,$query,$now);
    $checked=$now->setTimezone(new \DateTimeZone('Asia/Kolkata'))->format('d M Y, H:i').' IST';
    $filmId=token($query,'bo_film');
    $selected=ctype_digit($filmId) && isset($m['catalog'][(int)$filmId]) ? (int)$filmId : 0;
    $filmOptions=[''=>'Choose a film']; foreach($m['catalog'] as $f) $filmOptions[$f['id']]=$f['title'];
    ob_start(); ?>
<section class="tfbz-bo-dashboard" aria-label="Box-office intelligence">
  <p class="bo-eyebrow" data-token="eyebrow">TRADE DESK · SOURCE-BACKED</p>
  <h1 data-token="h1">Box office intelligence</h1>
  <p class="bo-lead" data-token="lead">Explore the business of cinema. Every reported collection retains its source and reporting cutoff.</p>
  <form method="get" class="bo-controls" aria-label="Trade Explorer filters">
    <label data-token="body">Film dashboard<select data-token="nav" name="bo_film"><?=options($filmOptions,$selected?(string)$selected:'')?></select></label>
    <label data-token="body">Film search<input data-token="nav" type="search" name="bo_search" maxlength="200" value="<?=e($m['search'])?>"></label>
    <label data-token="body">Film release year<select data-token="nav" name="bo_year"><?=options($m['years'],$m['year'])?></select></label>
    <label data-token="body">Primary film language<select data-token="nav" name="bo_language"><?=options($m['languages'],$m['language'])?></select></label>
    <label data-token="body">Metric<select data-token="nav" name="bo_metric"><?=options(LABELS,$m['metric'])?></select></label>
    <label data-token="body">Reporting period<select data-token="nav" name="bo_period"><?=options(PERIODS,$m['period'])?></select></label>
    <label data-token="body">Regional scope<select data-token="nav" name="bo_region"><?=options(REGIONS,$m['region'])?></select></label>
    <label data-token="body">Reporting cutoff<select data-token="nav" name="bo_cutoff"><?=options($m['cutoffs'],$m['cutoff'])?></select></label>
    <label data-token="body">Sort at matching cutoff<select data-token="nav" name="bo_sort"><?=options(['desc'=>'Highest first','asc'=>'Lowest first','name'=>'Title'],$m['sort'])?></select></label>
    <button data-token="nav" type="submit">Apply filters</button>
    <a data-token="nav" class="bo-reset" href="?">Reset filters</a>
    <?php if($m['compare']): ?><fieldset class="bo-compare"><legend data-token="body">Compare up to five films (none = first ten results)</legend>
    <?php foreach($m['rows'] as $row): ?><label data-token="body"><input type="checkbox" name="bo_compare[]" value="<?=$row['id']?>"<?=in_array((string)$row['id'],$m['ids'],true)?' checked':''?>><?=e($row['title'])?></label><?php endforeach; ?>
    </fieldset><?php endif; ?>
  </form>
  <p class="bo-meta" data-token="small">Film language and release year filters describe the film, not language-specific revenue or calendar-period revenue. Last checked <?=e($checked)?>.</p>
  <section aria-label="Film collection dashboard">
    <h2 data-token="h2"><?=$selected?e($m['catalog'][$selected]['title']):'Film collection dashboard'?></h2>
    <div class="bo-grid">
      <?php foreach(LABELS as $key=>$label): ?><article class="bo-panel">
        <p class="bo-eyebrow" data-token="eyebrow"><?=e($label)?> · INR CRORE</p>
        <?php if(!$selected): echo pending('Choose a film to view a reported collection.');
        elseif(!$m['supported']): echo pending('This reporting period or region is not supported by the canonical resolver.');
        else: $result=resolve($m['records'],$selected,$key,$cleared); echo observation($result); endif; ?>
      </article><?php endforeach;?>
    </div>
  </section>
  <section aria-label="Trade Explorer">
    <h2 data-token="h2">Trade Explorer</h2>
    <p data-token="body"><?=e(LABELS[$m['metric']])?> · <?=e(PERIODS[$m['period']])?> · <?=e(REGIONS[$m['region']])?> · INR crore</p>
    <?php if(!$m['supported']): echo pending('The canonical resolver has no verified records for this scope. No totals are derived.');
    elseif(!$m['rows']): ?><div role="status" class="bo-panel"><?=pending('No eligible reporting records match these filters. Try another metric or clear filters.')?></div>
    <?php else: ?>
      <p data-token="small" class="bo-meta"><?=count($m['rows'])?> eligible film records. <?=$m['compare']?'Matching reporting cutoff; catalog coverage only, not an industry or final lifetime ranking.':'Different reporting cutoffs may not be comparable. Choose a cutoff for a ranked comparison.'?></p>
      <div class="bo-table" tabindex="0" role="region" aria-label="Verified collection table">
      <table><caption data-token="small">Canonical source records · <?=e(LABELS[$m['metric']])?> (INR crore)</caption><thead><tr><th data-token="table-head" scope="col">Film</th><th data-token="table-head" scope="col">Release metadata</th><th data-token="table-head" scope="col">Collection, source and cutoff</th></tr></thead><tbody>
      <?php foreach($m['rows'] as $row): ?><tr><th data-token="figure" scope="row"><?=e($row['title'])?></th><td data-token="small"><?=e(implode(' · ',array_filter([$row['year'],$row['language']])))?></td><td data-token="body"><?=observation($row['resolved'])?></td></tr><?php endforeach; ?>
      </tbody></table></div>
    <?php endif; ?>
    <?php if($m['supported'] && $m['pending']): ?><details class="bo-panel"><summary data-token="nav">Films awaiting verification (<?=count($m['pending'])?>)</summary><ul><?php foreach($m['pending'] as $row): ?><li data-token="body"><?=e($row['title'])?> — <?=pending($row['resolved']['reason'])?></li><?php endforeach;?></ul></details><?php endif; ?>
  </section>
  <section aria-label="Movie comparison"><h2 data-token="h2">Compare movies</h2>
    <?php if(!$m['chart']): echo pending('Select a matching reporting cutoff and supported metric for a comparison.');
    else: $max=max(array_map(static fn($row)=>(float)$row['resolved']['primary']['amount'],$m['chart'])); ?>
    <p data-token="small">Same metric, unit, reporting basis and cutoff; displayed amounts only, not an industry ranking.</p>
    <div class="bo-chart"><?php foreach($m['chart'] as $row): $r=$row['resolved']['primary']; ?><div class="bo-panel"><h3 data-token="h3"><?=e($row['title'])?></h3><meter min="0" max="<?=e((string)$max)?>" value="<?=e($r['amount'])?>" aria-label="<?=e($row['title'].' '.LABELS[$m['metric']].' INR crore')?>"></meter><strong class="bo-value" data-token="figure"><?=money($r)?></strong><?=source($r)?></div><?php endforeach;?></div>
    <?php endif;?>
  </section>
  <section aria-label="Coverage and methodology"><h2 data-token="h2">Reporting coverage</h2>
    <div class="bo-grid"><?php foreach(['Daily','Weekly','Monthly','Yearly','Opening-day rankings','Final lifetime rankings','Language-specific revenue','AP/TG · Nizam · Andhra · Ceded','Other regional markets'] as $label): ?><article class="bo-panel"><h3 data-token="h3"><?=e($label)?></h3><?=pending('Canonical data contract not yet available for this view.')?></article><?php endforeach;?></div>
    <details class="bo-panel"><summary data-token="nav">How to read these figures</summary><dl><dt data-token="body">Worldwide gross</dt><dd data-token="body">Reported gross ticket sales worldwide; missing parts are not inferred.</dd><dt data-token="body">India gross</dt><dd data-token="body">Domestic gross ticket sales including applicable taxes.</dd><dt data-token="body">India net</dt><dd data-token="body">Domestic ticket sales excluding applicable ticket taxes.</dd><dt data-token="body">Overseas gross</dt><dd data-token="body">Reported gross outside India in INR crore.</dd><dt data-token="body">Pending</dt><dd data-token="body">No eligible verified figure or unsupported scope; never zero. <a href="/editorial-standards/">How we report</a>.</dd></dl></details>
  </section>
</section>
<?php return (string)ob_get_clean();
}
