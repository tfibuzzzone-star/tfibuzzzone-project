<?php
/**
 * Plugin Name: TFIBuzzZone Cinema Dossier Candidate
 * Description: Isolated Dev-04 movie-profile renderer. Do not activate on production before release approval.
 * Version: 0.1.0
 */
if (!defined('ABSPATH')) exit;

function tfbz_dossier_pending($reason) {
    return '<span class="cd-pending">Pending</span><p class="cd-note">'.esc_html($reason).'</p>';
}
function tfbz_dossier_meta($id,$key) {
    $value=get_post_meta($id,$key,true);
    return is_scalar($value) ? trim((string)$value) : '';
}
// A URL is not proof of rights. Data-18 must supply per-item clearance and verification evidence.
function tfbz_dossier_cleared($id,$kind,$url) {
    if (!$url || !wp_http_validate_url($url) || strtolower((string)wp_parse_url($url,PHP_URL_SCHEME)) !== 'https') return false;
    return apply_filters('tfbz_dossier_cleared_asset',false,$id,$kind,$url) === true;
}
function tfbz_dossier_youtube_id($url) {
    $p=wp_parse_url($url);
    if (!is_array($p) || ($p['scheme']??'') !== 'https' || isset($p['user']) || isset($p['pass']) || isset($p['port'])) return '';
    $host=strtolower($p['host']??''); $path=$p['path']??''; $id='';
    if ($host==='youtu.be') $id=ltrim($path,'/');
    elseif (in_array($host,['youtube.com','www.youtube.com','m.youtube.com'],true)) {
        if ($path==='/watch') {parse_str($p['query']??'',$q); $id=$q['v']??'';}
        elseif (strpos($path,'/embed/')===0) $id=substr($path,7);
    }
    return is_string($id)&&preg_match('/^[A-Za-z0-9_-]{11}$/D',$id) ? $id : '';
}
function tfbz_dossier_component($tag,$id,$pending) {
    // Reuse owning team's existing shortcode, never compute or read shadow totals here.
    if (!in_array($tag,['tfbz_live_critics','tfbz_live_collections'],true)||!shortcode_exists($tag)) return tfbz_dossier_pending($pending);
    $html=do_shortcode('['.$tag.' movie="'.absint($id).'"]');
    return trim(wp_strip_all_tags($html))!=='' ? $html : tfbz_dossier_pending($pending);
}
function tfbz_dossier_credits($id) {
    $rows=json_decode(tfbz_dossier_meta($id,'tfbz_credits'),true);
    if (!is_array($rows)) return tfbz_dossier_pending('Verified cast and crew links are not available.');
    $out=''; $seen=[];
    foreach ($rows as $row) {
        if (!is_array($row)) continue;
        $pid=absint($row['person_id']??0); $role=$row['role']??'';
        if (!$pid || !is_string($role) || !$role || get_post_type($pid)!=='tfbz_person'||get_post_status($pid)!=='publish') continue;
        $key=$pid.':'.$role; if(isset($seen[$key]))continue; $seen[$key]=true;
        $name=get_the_title($pid); $photo=get_the_post_thumbnail_url($pid,'medium');
        $image=tfbz_dossier_cleared($pid,'portrait',$photo) ? '<img loading="lazy" decoding="async" width="480" height="600" src="'.esc_url($photo).'" alt="'.esc_attr($name).'">' : '<span class="cd-art cd-portrait" aria-hidden="true"></span>';
        $out.='<a class="cd-person" href="'.esc_url(get_permalink($pid)).'">'.$image.'<strong>'.esc_html($name).'</strong><span>'.esc_html($role).'</span></a>';
    }
    return $out ? '<div class="cd-people">'.$out.'</div>' : tfbz_dossier_pending('Verified cast and crew links are not available.');
}
function tfbz_dossier_facts($id) {
    $release=tfbz_dossier_meta($id,'tfbz_release_date');
    $d=DateTimeImmutable::createFromFormat('!Y-m-d',$release);
    $release=($d && $d->format('Y-m-d')===$release) ? $d->format('j M Y') : '';
    $runtime=tfbz_dossier_meta($id,'tfbz_runtime');
    $runtime=ctype_digit($runtime)&&(int)$runtime>0 ? (int)$runtime.' min' : '';
    $genres=wp_get_post_terms($id,'tfbz_film_genre',['fields'=>'names']);
    $fields=['Release date'=>$release,'Runtime'=>$runtime,'Language'=>tfbz_dossier_meta($id,'tfbz_original_language'),'Genre'=>is_wp_error($genres)?'':implode(', ',$genres)];
    $out='<dl class="cd-facts">';
    foreach ($fields as $k=>$v) $out.='<div><dt>'.esc_html($k).'</dt><dd>'.esc_html($v?:'Not yet verified').'</dd></div>';
    return $out.'</dl>';
}
function tfbz_dossier_related($id) {
    $terms=wp_get_post_terms($id,'tfbz_film_genre',['fields'=>'ids']);
    if(is_wp_error($terms)||!$terms)return tfbz_dossier_pending('Related titles need verified genre relationships.');
    $q=new WP_Query(['post_type'=>'tfbz_movie','post_status'=>'publish','posts_per_page'=>6,'post__not_in'=>[$id],'no_found_rows'=>true,'tax_query'=>[['taxonomy'=>'tfbz_film_genre','field'=>'term_id','terms'=>$terms]]]);
    $out='';foreach($q->posts as $p) $out.='<a class="cd-related-card" href="'.esc_url(get_permalink($p)).'">'.esc_html(get_the_title($p)).'</a>';
    return $out?'<div class="cd-related">'.$out.'</div>':tfbz_dossier_pending('No matching films are available.');
}
function tfbz_dossier_render() {
    $id=get_queried_object_id();
    if (!is_singular('tfbz_movie')||!$id||get_post_status($id)!=='publish') return '';
    $title=get_the_title($id); $poster=get_the_post_thumbnail_url($id,'large');
    $poster=tfbz_dossier_cleared($id,'poster',$poster)?$poster:'';
    // Do not stretch a poster into a backdrop or fetch unlicensed images.
    $backdrop=apply_filters('tfbz_dossier_backdrop_url','',$id);
    $backdrop=is_string($backdrop)&&tfbz_dossier_cleared($id,'backdrop',$backdrop)?$backdrop:'';
    $trailer=tfbz_dossier_meta($id,'tfbz_trailer_url');
    $video=tfbz_dossier_cleared($id,'official_trailer',$trailer)?tfbz_dossier_youtube_id($trailer):'';
    $source=tfbz_dossier_meta($id,'tfbz_source_url');
    $verified=apply_filters('tfbz_dossier_facts_verified_at','',$id);
    $summary=trim(wp_strip_all_tags(get_the_excerpt($id)));
    $sections=['intelligence'=>'Movie intelligence','story'=>'Story & details','trailer'=>'Trailer','cast'=>'Cast & crew','watch'=>'Where to watch','trade'=>'Box office','reviews'=>'Reviews','related'=>'Related films','news'=>'News & gallery','sources'=>'Sources'];
    ob_start(); ?>
    <main class="cd" id="cinema-dossier">
      <section class="cd-hero" aria-labelledby="cd-title">
        <?php if($backdrop):?><img class="cd-backdrop" src="<?php echo esc_url($backdrop);?>" alt="" decoding="async"><?php endif;?>
        <div class="cd-hero-inner">
          <?php if($poster):?><img class="cd-poster" src="<?php echo esc_url($poster);?>" alt="<?php echo esc_attr($title.' poster');?>" width="600" height="900" fetchpriority="high"><?php else:?><div class="cd-art cd-poster"><strong><?php echo esc_html($title);?></strong><small>Artwork pending clearance</small></div><?php endif;?>
          <div><p class="cd-kicker">CINEMA DOSSIER</p><h1 id="cd-title"><?php echo esc_html($title);?></h1>
          <?php echo tfbz_dossier_facts($id);?>
          <?php if($video):?><a class="cd-button" href="#cd-trailer">Official trailer</a><?php endif;?>
          <a class="cd-button cd-secondary" href="#cd-intelligence">Movie intelligence</a></div>
        </div>
      </section>
      <nav class="cd-nav" aria-label="Movie sections"><?php foreach($sections as $key=>$label):?><a href="#cd-<?php echo esc_attr($key);?>"><?php echo esc_html($label);?></a><?php endforeach;?></nav>
      <section class="cd-section" id="cd-intelligence"><h2>Movie intelligence</h2><div class="cd-meters">
        <article><h3>Critic Meter</h3><?php echo tfbz_dossier_component('tfbz_live_critics',$id,'Awaiting at least five eligible numeric reviews and source clearance.');?></article>
        <article><h3>Audience Meter</h3><?php echo tfbz_dossier_pending('Awaiting 100 eligible ratings and an approved calculation. External platform scores are not cleared for reuse.');?></article>
        <article><h3>Box Office</h3><p>Canonical trade report</p><a class="cd-button cd-secondary" href="#cd-trade">View sourced collections</a></article>
      </div></section>
      <section class="cd-section" id="cd-story"><h2>Story &amp; details</h2><?php if($summary):?><p><?php echo esc_html($summary);?></p><?php else: echo tfbz_dossier_pending('Synopsis awaiting verification.');endif;?></section>
      <section class="cd-section" id="cd-trailer"><h2>Official trailer</h2><?php if($video):?><button class="cd-button cd-play" type="button" data-video="<?php echo esc_attr($video);?>">Play official trailer</button><div class="cd-player"></div><p><a href="<?php echo esc_url($trailer);?>">Official video source</a></p><?php else: echo tfbz_dossier_pending('Official channel and embed clearance awaiting verification.');endif;?></section>
      <section class="cd-section" id="cd-cast"><h2>Cast &amp; crew</h2><?php echo tfbz_dossier_credits($id);?></section>
      <section class="cd-section" id="cd-watch"><h2>Where to watch</h2><?php $ott=tfbz_dossier_meta($id,'tfbz_ott_status'); if($ott):?><p><?php echo esc_html($ott);?></p><p class="cd-note">Availability varies by country; check the streaming service directly.</p><?php else:echo tfbz_dossier_pending('Streaming availability awaiting confirmation.');endif;?></section>
      <section class="cd-section" id="cd-trade"><h2>Box office</h2><details open><summary>Canonical collection report</summary><div class="cd-report"><?php echo tfbz_dossier_component('tfbz_live_collections',$id,'Awaiting a cleared canonical report.');?></div></details><p class="cd-note">Daily and regional figures appear only when the shared trade component supplies verified observations.</p></section>
      <section class="cd-section" id="cd-reviews"><h2>Reviews</h2><p>Review sources and eligibility are listed in the <a href="#cd-intelligence">Critic Meter</a>. Reader voting remains closed pending consent and moderation approval.</p></section>
      <section class="cd-section" id="cd-related"><h2>Related films</h2><?php echo tfbz_dossier_related($id);?></section>
      <section class="cd-section" id="cd-news"><h2>News, videos &amp; galleries</h2><?php echo tfbz_dossier_pending('Film-linked editorial and rights-cleared gallery records are not connected yet.');?></section>
      <section class="cd-section" id="cd-sources"><h2>Sources &amp; verification</h2><?php if(wp_http_validate_url($source)):?><p><a href="<?php echo esc_url($source);?>">Catalog source reference</a> (not proof of clearance)</p><?php endif;?><p><?php echo esc_html(is_string($verified)&&$verified ? 'Last verified: '.$verified : 'Last verified: Pending — no approved verification timestamp supplied.');?></p></section>
    </main>
    <?php return ob_get_clean();
}
add_shortcode('tfbz_cinema_dossier_candidate','tfbz_dossier_render');
add_action('wp_enqueue_scripts',function(){
    if(!is_singular('tfbz_movie'))return;
    wp_enqueue_style('tfbz-cinema-dossier-candidate',plugins_url('dossier.css',__FILE__),[], '0.1.0');
    wp_enqueue_script('tfbz-cinema-dossier-candidate',plugins_url('dossier.js',__FILE__),[], '0.1.0',true);
});
