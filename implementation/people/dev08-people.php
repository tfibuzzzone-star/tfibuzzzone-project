<?php
/**
 * Dev-08 isolated candidate. Explicit integration only; no hooks or writes.
 * Use tfbz_dev08_directory() on People 136, tfbz_dev08_profile($id) in person template.
 */
if (!defined('ABSPATH')) { exit; }

function tfbz_dev08_roles($value) {
    $parts = preg_split('/[,;\/|]+/u', trim((string)$value), -1, PREG_SPLIT_NO_EMPTY);
    return array_values(array_unique(array_filter(array_map('trim', $parts ?: []))));
}
function tfbz_dev08_credit_roles($raw, $id) {
    $items = json_decode((string)$raw, true);
    if (!is_array($items)) return [];
    $roles = [];
    foreach ($items as $item) {
        if (!is_array($item) || !isset($item['person_id'], $item['role']) || !is_scalar($item['person_id']) || !is_string($item['role'])) continue;
        if ((string)$item['person_id'] !== (string)$id) continue;
        $roles = array_merge($roles, tfbz_dev08_roles($item['role']));
    }
    return array_values(array_unique($roles));
}
function tfbz_dev08_source($url) {
    return is_string($url) && filter_var($url, FILTER_VALIDATE_URL) && strtolower((string)parse_url($url, PHP_URL_SCHEME)) === 'https' ? $url : '';
}
function tfbz_dev08_styles() {
    return '<style>
.tfbz-d08{box-sizing:border-box;max-width:1280px;margin:auto;padding:32px 20px;color:#F5F5F0;background:#08090D;font:400 16px/1.6 Inter,sans-serif;overflow-wrap:anywhere}
.tfbz-d08 *{box-sizing:border-box}.tfbz-d08 h1,.tfbz-d08 h2{font-family:Anton,sans-serif;text-transform:uppercase;font-weight:400;line-height:1.1;margin:0 0 16px}.tfbz-d08 h1{font-size:40px}.tfbz-d08 h2{font-size:28px}.tfbz-d08 h3{font:600 18px/1.3 Inter,sans-serif;margin:0 0 8px}.tfbz-d08 p{margin:0 0 16px}.tfbz-d08 .d08-eyebrow{font:700 11px/1.2 Inter,sans-serif;letter-spacing:3px;color:#D4AF37}.tfbz-d08 .d08-muted{color:#B8BBC4;font-size:13px;line-height:1.5}.tfbz-d08 section{margin-top:32px}.tfbz-d08 a{color:#F5F5F0;text-decoration:underline;text-underline-offset:4px}.tfbz-d08 a:focus-visible,.tfbz-d08 button:focus-visible,.tfbz-d08 input:focus-visible{outline:2px solid #D4AF37;outline-offset:2px}.tfbz-d08 .d08-button:focus-visible{outline:2px solid #08090D;outline-offset:-4px}.tfbz-d08 .d08-button,.tfbz-d08 .d08-link{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:8px 16px;border-radius:999px;font:600 15px/1.2 Inter,sans-serif}.tfbz-d08 .d08-button{background:#D4AF37;color:#08090D;border:1px solid #D4AF37;text-decoration:none}.tfbz-d08 .d08-link{border:1px solid #6A6D76;text-decoration:none}.tfbz-d08 .d08-fields{display:grid;gap:12px}.tfbz-d08 label{display:block;font-weight:600;margin-bottom:8px}.tfbz-d08 input{width:100%;min-height:44px;min-width:0;padding:8px 16px;border:1px solid #6A6D76;border-radius:999px;background:#14141A;color:#F5F5F0;font:inherit}.tfbz-d08 .d08-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.tfbz-d08 .d08-card{display:block;min-width:0;padding:8px;background:#14141A;border:1px solid #26262E;border-radius:16px;text-decoration:none}.tfbz-d08 .d08-card:hover{border-color:#D4AF37}.tfbz-d08 .d08-portrait{display:flex;align-items:flex-end;aspect-ratio:4/5;border-radius:12px;background:radial-gradient(120% 90% at 70% 30%,#2A2210,#14141A 55%,#08090D);padding:12px;margin-bottom:12px}.tfbz-d08 .d08-portrait span{font:700 11px/1.2 Inter,sans-serif;color:#B8BBC4}.tfbz-d08 .d08-portrait img{width:100%;height:100%;object-fit:cover;object-position:center 33%;border-radius:12px}.tfbz-d08 .d08-card h3{overflow-wrap:anywhere}.tfbz-d08 .d08-hero{display:grid;gap:24px}.tfbz-d08 .d08-hero .d08-portrait{max-width:320px;width:100%;margin:0}.tfbz-d08 .d08-nav{display:flex;gap:8px;flex-wrap:wrap;margin:24px 0}.tfbz-d08 .d08-row{padding:16px;border:1px solid #26262E;background:#14141A;border-radius:16px;margin-bottom:12px}.tfbz-d08 .d08-pending{color:#E8A33D;background:#3A2A12;padding:4px 8px;border-radius:999px;display:inline-block;font:700 11px/1.2 Inter,sans-serif}.tfbz-d08 .d08-results{margin-top:24px}
@media(min-width:768px){.tfbz-d08{padding:56px 32px;font-size:17px}.tfbz-d08 h1{font-size:64px}.tfbz-d08 h2{font-size:40px}.tfbz-d08 h3{font-size:22px}.tfbz-d08 .d08-muted{font-size:14px}.tfbz-d08 .d08-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.tfbz-d08 .d08-fields{grid-template-columns:2fr 1fr auto;align-items:end}.tfbz-d08 .d08-hero{grid-template-columns:minmax(0,320px) minmax(0,1fr);align-items:center}.tfbz-d08 section{margin-top:56px}.tfbz-d08 .d08-button,.tfbz-d08 .d08-link{min-height:48px;font-size:16px}}
@media(min-width:1024px){.tfbz-d08 .d08-grid{grid-template-columns:repeat(6,minmax(0,1fr))}}
</style>';
}
function tfbz_dev08_portrait($id, $asset = null) {
    // No inference of permission from featured_media or tfbz_portrait_url.
    // Integration must supply a reviewed, person-specific clearance record.
    $url = is_array($asset) ? tfbz_dev08_source($asset['url'] ?? '') : '';
    if ($url && ($asset['status'] ?? '') === 'cleared' && (string)($asset['person_id'] ?? '') === (string)$id
        && is_string($asset['credit'] ?? null) && trim($asset['credit']) !== '' && tfbz_dev08_source($asset['permission_source'] ?? '')) {
        return '<div class="d08-portrait" style="padding:0"><img loading="lazy" decoding="async" width="480" height="600" src="'.esc_url($url).'" alt="'.esc_attr(get_the_title($id)).'"></div><p class="d08-muted">'.esc_html($asset['credit']).'</p>';
    }
    return '<div class="d08-portrait"><span>Artwork pending clearance</span></div>';
}
function tfbz_dev08_directory($asset_resolver = null) {
    $name = isset($_GET['d08_name']) && is_string($_GET['d08_name']) ? sanitize_text_field(wp_unslash($_GET['d08_name'])) : '';
    $role = isset($_GET['d08_role']) && is_string($_GET['d08_role']) ? sanitize_text_field(wp_unslash($_GET['d08_role'])) : '';
    $page = isset($_GET['d08_page']) && is_scalar($_GET['d08_page']) ? max(1, min(10000, absint($_GET['d08_page']))) : 1;
    $args = ['post_type'=>'tfbz_person','post_status'=>'publish','posts_per_page'=>24,'paged'=>$page,'orderby'=>['title'=>'ASC','ID'=>'ASC'],'s'=>$name,'search_columns'=>['post_title'],'ignore_sticky_posts'=>true];
    $name = wp_html_excerpt($name, 120, '');
    $role = wp_html_excerpt($role, 80, '');
    $args['s'] = $name;
    if ($role !== '') {
        // Exact profession or token boundary, including multi-profession records.
        $escaped = preg_quote($role, '~');
        $args['meta_query'] = [['key'=>'tfbz_profession','value'=>'(^|[,;/|])[[:space:]]*'.$escaped.'[[:space:]]*($|[,;/|])','compare'=>'REGEXP']];
    }
    $q = new WP_Query($args);
    if ($page > 1 && !$q->max_num_pages) { $page=1; $args['paged']=1; $q=new WP_Query($args); }
    if ($q->max_num_pages && $page > $q->max_num_pages) {
        $page = (int)$q->max_num_pages; $args['paged']=$page; $q=new WP_Query($args);
    }
    $base = get_permalink(136);
    ob_start(); echo tfbz_dev08_styles();
    ?>
    <div class="tfbz-d08"><p class="d08-eyebrow" data-token="eyebrow">TFIBUZZZONE / PEOPLE</p>
    <h1 data-token="h1">Behind the frame.</h1>
    <p>Discover the actors, directors and craftspeople behind cinema.</p>
    <form method="get" action="<?php echo esc_url($base); ?>" class="d08-fields">
    <div><label for="d08-name">Search names</label><input id="d08-name" type="search" name="d08_name" maxlength="120" value="<?php echo esc_attr($name); ?>"></div>
    <div><label for="d08-role">Profession</label><input id="d08-role" name="d08_role" list="d08-roles" maxlength="80" value="<?php echo esc_attr($role); ?>" placeholder="All professions"><datalist id="d08-roles"><?php foreach (['Actor','Director','Writer','Producer','Composer','Cinematographer','Editor','Music Director','Lyricist','Choreographer'] as $option) echo '<option value="'.esc_attr($option).'">'; ?></datalist></div>
    <button class="d08-button" type="submit">Find people</button></form>
    <div class="d08-nav"><a class="d08-link" href="<?php echo esc_url($base); ?>">Clear filters</a><a class="d08-link" href="<?php echo esc_url(get_permalink(135)); ?>">Explore movies</a></div>
    <p class="d08-results" role="status"><?php echo esc_html(number_format_i18n($q->found_posts)); ?> matching profiles</p>
    <?php if (!$q->posts): ?><p>No matching profiles. Try another name or profession.</p><?php else: ?>
    <div class="d08-grid"><?php foreach ($q->posts as $person): $id=(int)$person->ID; ?>
    <a class="d08-card" href="<?php echo esc_url(get_permalink($id)); ?>"><?php echo tfbz_dev08_portrait($id, is_callable($asset_resolver) ? $asset_resolver($id) : null); ?><h3 data-token="h3"><?php echo esc_html(get_the_title($id)); ?></h3><p class="d08-muted"><?php echo esc_html(get_post_meta($id,'tfbz_profession',true) ?: 'Profession pending'); ?></p></a>
    <?php endforeach; ?></div><?php endif; ?>
    <nav class="d08-nav" aria-label="People directory pages"><?php foreach (['Previous'=>$page-1,'Next'=>$page+1] as $label=>$target) if ($target >= 1 && $target <= $q->max_num_pages) echo '<a class="d08-link" href="'.esc_url(add_query_arg(['d08_name'=>$name,'d08_role'=>$role,'d08_page'=>$target],$base)).'">'.esc_html($label).'</a>'; ?></nav></div>
    <?php return ob_get_clean();
}
function tfbz_dev08_filmography($id) {
    // Canonical reciprocal credits, not name matching or prose extraction.
    $q = new WP_Query(['post_type'=>'tfbz_movie','post_status'=>'publish','posts_per_page'=>-1,'fields'=>'ids','no_found_rows'=>true,'meta_query'=>[['key'=>'tfbz_credits','value'=>'"person_id"[[:space:]]*:[[:space:]]*"?'.absint($id).'"?[[:space:]]*[,}]','compare'=>'REGEXP']]]);
    $films=[];
    foreach ($q->posts as $film_id) {
        $roles=tfbz_dev08_credit_roles(get_post_meta($film_id,'tfbz_credits',true),$id);
        if (!$roles) continue;
        $date=get_post_meta($film_id,'tfbz_release_date',true);
        $films[]=['id'=>(int)$film_id,'roles'=>$roles,'date'=>is_string($date)&&preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date)?$date:'','status'=>get_post_meta($film_id,'tfbz_release_status',true),'source'=>tfbz_dev08_source(get_post_meta($film_id,'tfbz_source_url',true))];
    }
    usort($films,function($a,$b){return strcmp($b['date'],$a['date']) ?: ($a['id']<=>$b['id']);});
    return $films;
}
function tfbz_dev08_profile($id, $asset = null) {
    $id=absint($id);
    if (!$id || get_post_type($id)!=='tfbz_person' || get_post_status($id)!=='publish') return '';
    $films=tfbz_dev08_filmography($id);
    $bio=get_post_meta($id,'tfbz_bio_short',true);
    $source=tfbz_dev08_source(get_post_meta($id,'tfbz_bio_source_url',true));
    ob_start(); echo tfbz_dev08_styles(); ?>
    <article class="tfbz-d08"><nav aria-label="Breadcrumb"><a href="<?php echo esc_url(get_permalink(136)); ?>">People</a> / <?php echo esc_html(get_the_title($id)); ?></nav>
    <div class="d08-hero"><div><?php echo tfbz_dev08_portrait($id,$asset); ?></div><div>
    <p class="d08-eyebrow" data-token="eyebrow">TFIBUZZZONE / PEOPLE PROFILE</p><h1 data-token="h1"><?php echo esc_html(get_the_title($id)); ?></h1><p><?php echo esc_html(get_post_meta($id,'tfbz_profession',true) ?: 'Profession pending'); ?></p>
    <p class="d08-muted"><?php echo esc_html(count($films)); ?> linked catalog film<?php echo count($films)===1?'':'s'; ?> · Coverage may be incomplete</p></div></div>
    <nav class="d08-nav" aria-label="Profile sections"><?php foreach (['bio'=>'Biography','career'=>'Career &amp; filmography','upcoming'=>'Upcoming','recognition'=>'Awards &amp; news'] as $key=>$label) echo '<a class="d08-link" href="#d08-'.esc_attr($key).'">'.$label.'</a>'; ?></nav>
    <section id="d08-bio"><h2 data-token="h2">Biography</h2><?php if (is_string($bio)&&trim($bio)!==''&&$source): ?><p><?php echo esc_html($bio); ?></p><p class="d08-muted"><a href="<?php echo esc_url($source); ?>">Recorded biography source</a> · Last verified: Pending independent check</p><?php else: ?><p><span class="d08-pending">Pending</span> Sourced biography not available.</p><?php endif; ?></section>
    <?php foreach (['career'=>'Career &amp; filmography','upcoming'=>'Upcoming projects'] as $key=>$label): ?>
    <section id="d08-<?php echo esc_attr($key); ?>"><h2 data-token="h2"><?php echo $label; ?></h2>
    <?php $shown=0; foreach ($films as $film): if (($film['status']==='upcoming') !== ($key==='upcoming')) continue; $shown++; ?>
    <div class="d08-row"><h3 data-token="h3"><a href="<?php echo esc_url(get_permalink($film['id'])); ?>"><?php echo esc_html(get_the_title($film['id'])); ?></a></h3><p><?php echo esc_html(implode(' · ',$film['roles'])); ?> · <?php echo esc_html($film['date'] ?: 'Release date pending'); ?></p><p class="d08-muted"><?php if ($film['source']): ?><a href="<?php echo esc_url($film['source']); ?>">Recorded film source</a> · Last verified: Pending independent check<?php else: ?>Source pending verification<?php endif; ?></p><p class="d08-muted"><a href="<?php echo esc_url(get_permalink($film['id'])); ?>">Movie profile, ratings and box office →</a></p></div>
    <?php endforeach; if (!$shown): ?><p><span class="d08-pending">Pending</span> No linked <?php echo $key==='upcoming'?'upcoming projects':'film credits'; ?> in the catalog yet.</p><?php endif; ?></section><?php endforeach; ?>
    <section id="d08-recognition"><h2 data-token="h2">Awards &amp; related news</h2><p><span class="d08-pending">Pending</span> Independently sourced awards, achievements, collaborations and related news have not been connected.</p></section></article>
    <?php return ob_get_clean();
}
