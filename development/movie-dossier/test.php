<?php
// Standalone contract tests (no WP runtime); not a browser or integration test.
define('ABSPATH',__DIR__);
function add_shortcode(...$a){}
function add_action(...$a){}
function add_filter(...$a){}
function get_post_field($field,$id){return [226=>'rrr-2022',2324=>'mehbooba-2018',38=>'unrelated'][$id]??'';}
function wp_parse_url($url,$part=-1){return parse_url($url,$part);}
function wp_http_validate_url($url){return filter_var($url,FILTER_VALIDATE_URL);}
function apply_filters($tag,$value,...$a){return $value;}
function esc_html($v){return htmlspecialchars($v,ENT_QUOTES,'UTF-8');}
function wp_strip_all_tags($v){return strip_tags($v);}
function shortcode_exists($tag){return $tag==='tfbz_live_collections';}
function absint($v){return abs((int)$v);}
function do_shortcode($s){$GLOBALS['seen_shortcode']=$s;return '<p>Canonical fixture</p>';}
function get_queried_object_id(){return 226;}
function is_singular($type){return $type==='tfbz_movie';}
function get_post_status($id){return 'publish';}
function get_post($id){return (object)['ID'=>$id];}
function post_password_required($post){return $post->ID===226;}
function get_the_password_form($post){return '<form>Movie password</form>';}
function parse_blocks($s){return $GLOBALS['parsed_fixture'];}
function serialize_blocks($blocks){return implode('',array_column($blocks,'innerHTML'));}
require __DIR__.'/cinema-dossier.php';
function check($condition,$name){if(!$condition){fwrite(STDERR,"FAIL $name\n");exit(1);}echo "PASS $name\n";}
$id='Gg7_9Xd06rk';
check(tfbz_dossier_youtube_id('https://www.youtube.com/watch?v='.$id)===$id,'watch URL');
check(tfbz_dossier_youtube_id('https://youtu.be/'.$id)===$id,'short URL');
check(tfbz_dossier_youtube_id('https://www.youtube.com/embed/'.$id)===$id,'embed URL');
foreach(['http://www.youtube.com/watch?v='.$id,'https://youtube.com.evil.test/watch?v='.$id,'https://youtube.com@evil.test/watch?v='.$id,'https://youtube.com:444/watch?v='.$id,'https://www.youtube.com/watch?v[]=abc','https://youtu.be/short','https://youtu.be/'.$id.'/extra'] as $url)check(tfbz_dossier_youtube_id($url)==='','reject malformed or unexpected URL');
check(!tfbz_dossier_cleared(226,'official_trailer','https://youtu.be/'.$id),'default deny media rights');
check(strpos(tfbz_dossier_pending('<unsafe>'),'&lt;unsafe&gt;')!==false,'escape Pending reason');
check(tfbz_dossier_component('tfbz_live_collections',226,'pending')==='<p>Canonical fixture</p>','reuse shared shortcode output');
check($GLOBALS['seen_shortcode']==='[tfbz_live_collections movie="226"]','pass current movie ID');
check(strpos(tfbz_dossier_component('tfbz_live_critics',226,'Awaiting reviews'),'Awaiting reviews')!==false,'missing component fails closed');
check(strpos(tfbz_dossier_component('unexpected',226,'Not allowed'),'Not allowed')!==false,'shortcode allowlist');

check(tfbz_dossier_select_official_trailer('',226)==='https://www.youtube.com/watch?v=NgBoMJy386M','use exact studio upload');
check(tfbz_dossier_select_official_trailer('',2324)==='https://www.youtube.com/watch?v=hvDDl1feEug','use exact theatrical trailer');
check(tfbz_dossier_select_official_trailer('original',38)==='original','unknown film retains its existing trailer');
check(!tfbz_dossier_media_approval(false,226,'poster','https://www.youtube.com/watch?v=NgBoMJy386M'),'official trailer does not clear a poster');
check(tfbz_dossier_media_approval(false,226,'official_trailer','https://www.youtube.com/watch?v=NgBoMJy386M'),'exact verified source is eligible');
check(tfbz_dossier_render()==='<form>Movie password</form>','protected movie stops before rendering its data');
$GLOBALS['parsed_fixture'] = [
    ['blockName'=>'core/paragraph','attrs'=>[],'innerHTML'=>'<p><strong>Selected cast</strong> Cast name.</p>'],
    ['blockName'=>'core/paragraph','attrs'=>[],'innerHTML'=>'<p><strong>Crew</strong> Crew name.</p>'],
    ['blockName'=>'core/paragraph','attrs'=>['className'=>'extra tfbz-credit-reference'],'innerHTML'=>'<p>Film credit reference.</p>'],
    ['blockName'=>'core/paragraph','attrs'=>[],'innerHTML'=>'<p>Unique editorial note.</p>'],
];
[$notes,$credits] = tfbz_dossier_split_notes('fixture');
check($notes==='<p>Unique editorial note.</p>' && substr_count($credits,'<p>')===3 && strpos($credits,'Film credit reference.')!==false,'move only existing credit paragraphs into the credits section');
