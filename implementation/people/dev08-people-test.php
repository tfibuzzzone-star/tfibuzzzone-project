<?php
define('ABSPATH', __DIR__);
function esc_html($v){return htmlspecialchars((string)$v,ENT_QUOTES,'UTF-8');}
function esc_attr($v){return esc_html($v);}
function esc_url($v){return esc_html($v);}
function get_the_title($id){return 'Person <'.$id.'>';}
require __DIR__.'/dev08-people.php';
$n=0;
function check($condition,$name){global $n;if(!$condition){fwrite(STDERR,"FAIL: ".$name."\n");exit(1);}echo "PASS: ".$name."\n";$n++;}
check(tfbz_dev08_roles('Actor, Director / Actor')===['Actor','Director'],'role normalization');
check(tfbz_dev08_credit_roles('[{"person_id":4381,"role":"Actor"},{"person_id":4381,"role":"Producer"},{"person_id":43810,"role":"Writer"}]',4381)===['Actor','Producer'],'exact ID and multiple roles');
check(tfbz_dev08_credit_roles('[{"person_id":"4381","role":"Actor"}]',4381)===['Actor'],'numeric string ID');
check(tfbz_dev08_credit_roles('[{"person_id":43810,"role":"Actor"}]',4381)===[],'reject substring IDs');
check(tfbz_dev08_credit_roles('broken',4381)===[],'malformed JSON');
check(tfbz_dev08_credit_roles('[null,{"person_id":[],"role":"Actor"},{"person_id":4381,"role":[]}]',4381)===[],'malformed records');
check(tfbz_dev08_source('javascript:alert(1)')==='','reject unsafe source');
check(tfbz_dev08_source('http://example.org')==='','reject non HTTPS');
check(tfbz_dev08_source('https://www.wikidata.org/wiki/Q7286816')!=='','HTTPS source syntax');
$asset=['url'=>'https://example.org/photo.jpg','status'=>'cleared','person_id'=>4381,'credit'=>'Studio & photographer','permission_source'=>'https://example.org/permission'];
check(strpos(tfbz_dev08_portrait(4381),'<img')===false,'missing clearance fallback');
check(strpos(tfbz_dev08_portrait(4382,$asset),'<img')===false,'reject wrong person');
check(strpos(tfbz_dev08_portrait(4381,array_merge($asset,['permission_source'=>''])), '<img')===false,'reject missing evidence');
check(strpos(tfbz_dev08_portrait(4381,$asset),'Studio &amp; photographer')!==false,'cleared asset credit escapes');
check(strpos(tfbz_dev08_portrait(4381,$asset),'Person &lt;4381&gt;')!==false,'alt escaping');
echo "$n assertions passed\n";
