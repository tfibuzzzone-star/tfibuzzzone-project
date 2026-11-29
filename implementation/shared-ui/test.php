<?php
// Isolated contract test: no WordPress database or live writes.
define('ABSPATH', __DIR__); define('OBJECT', 'OBJECT');
function wp_parse_url($u){return parse_url($u);}
function sanitize_title($s){return strtolower(preg_replace('/[^a-z0-9-]/i','',$s));}
function add_shortcode(...$a){} function add_action(...$a){} function add_filter(...$a){}
function shortcode_atts($a,$b,$c){return array_merge($a,$b);}
function esc_attr($s){return htmlspecialchars($s,ENT_QUOTES,'UTF-8');}
function get_page_by_path($slug,$o,$type){return $GLOBALS['movies'][$slug]??null;}
function get_post_meta($id,$k,$s){return $GLOBALS['meta'][$id][$k]??'';}
function get_the_title($m){return $m->title;}
require __DIR__.'/shared-ui.php';
function check($a,$b,$message){if($a!==$b){fwrite(STDERR,$message."\nExpected: ".var_export($b,true)."\nActual: ".var_export($a,true)."\n");exit(1);}}
$id='AbCdEf123_-';
foreach (['https://www.youtube.com/watch?v='.$id,'https://youtu.be/'.$id,'https://www.youtube-nocookie.com/embed/'.$id] as $url) check(tfbz_ui_trailer_id($url),$id,'valid URL');
foreach (['http://youtu.be/'.$id,'https://youtube.com.evil.test/watch?v='.$id,'https://user:pass@youtube.com/watch?v='.$id,'https://youtu.be:444/'.$id,'https://youtube.com/watch?v[]=abc','https://youtu.be/short','https://youtu.be/'.$id.'/more'] as $url) check(tfbz_ui_trailer_id($url),'','invalid URL');
foreach(['old','streaming','upcoming','draft','unapproved'] as $i=>$slug){$GLOBALS['movies'][$slug]=(object)['ID'=>$i+1,'post_status'=>$slug==='draft'?'draft':'publish','title'=>'Film & "title"'];$GLOBALS['meta'][$i+1]=['tfbz_trailer_url'=>'https://youtu.be/'.$id,'tfbz_trailer_approved_id'=>$slug==='unapproved'?'':$id];}
foreach(['old','streaming','upcoming'] as $slug) check(tfbz_ui_movie_trailer($slug),$id,'release status independent');
foreach(['draft','unapproved','missing'] as $slug) check(tfbz_ui_movie_trailer($slug),'','fail closed');
$button=tfbz_ui_trailer_shortcode(['movie'=>'old']);check(str_contains($button,'Film &amp; &quot;title&quot;'),true,'escape attributes');
$live='<div id="tfbzdh"><h2>Top 10 Telugu Blockbusters</h2><a class="dh-t dh-po" href="/movies/old/"><span class="dh-f">Poster</span><span class="dh-cap">Film</span></a><a href="/movies/unapproved/">Other</a><a href="/movies/streaming/" style="display:block"><span class="dh-f dh-ty">Poster</span><span class="dh-cap">Film</span></a><a href="/movies/old/#dz-watch">Where to watch</a></div>';
$out=tfbz_ui_home_cards($live);
check(substr_count($out,'data-tfbz-video='),2,'eligible cards only');
check(str_contains($out,'</a><button'),true,'button sibling');
check(str_contains($out,'>Telugu blockbusters<'),true,'sentence case');
check(str_contains($out,'href="/movies/old/#dz-watch"'),true,'watch link unchanged');
check(tfbz_ui_home_cards($out),$out,'idempotent');
$candidate='<div class="wp-block-group hp-home"><a class="hp-film" href="/movies/upcoming/">Poster</a></div>';
check(substr_count(tfbz_ui_home_cards($candidate),'data-tfbz-video='),1,'candidate homepage');
check(tfbz_ui_home_cards('<div><a class="hp-film" href="/movies/old/">Poster</a></div>'),'<div><a class="hp-film" href="/movies/old/">Poster</a></div>','other page untouched');
$GLOBALS['meta'][1]['tfbz_trailer_url']='https://youtu.be/ZYXwvU98765';check(tfbz_ui_movie_trailer('old'),'','approval invalidates on video change');
echo "PASS: URL, clearance, release independence, escaping, homepage integration, idempotence and unchanged links\n";
