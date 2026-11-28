<?php
// Standalone contract tests (no WP runtime); not a browser or integration test.
define('ABSPATH',__DIR__);
function add_shortcode(...$a){}
function add_action(...$a){}
function wp_parse_url($url,$part=-1){return parse_url($url,$part);}
function wp_http_validate_url($url){return filter_var($url,FILTER_VALIDATE_URL);}
function apply_filters($tag,$value,...$a){return $value;}
function esc_html($v){return htmlspecialchars($v,ENT_QUOTES,'UTF-8');}
function wp_strip_all_tags($v){return strip_tags($v);}
function shortcode_exists($tag){return $tag==='tfbz_live_collections';}
function absint($v){return abs((int)$v);}
function do_shortcode($s){$GLOBALS['seen_shortcode']=$s;return '<p>Canonical fixture</p>';}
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
check(strpos(tfbz_dossier_component('tfbz_live_critics',226,'Awaiting reviews'),'Pending')!==false,'missing component fails closed');
check(strpos(tfbz_dossier_component('unexpected',226,'Not allowed'),'Pending')!==false,'shortcode allowlist');
