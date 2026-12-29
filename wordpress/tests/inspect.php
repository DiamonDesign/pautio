<?php
// Run after tests/inspect.mjs on the disposable WordPress fixture.
if ( !defined('WP_CLI') || !WP_CLI || !defined('WP_HTTP_BLOCK_EXTERNAL') || !WP_HTTP_BLOCK_EXTERNAL || wp_parse_url(home_url(), PHP_URL_HOST) !== '127.0.0.1' || get_bloginfo('name') !== 'QA' ) exit(1);
function check_inspect($v,$msg){ if(!$v)WP_CLI::error($msg); WP_CLI::log('OK '.$msg); }
wp_set_current_user(1);
global $wpdb;
$table=Pautio_Schema::table('threads');
$id=(int)$wpdb->get_var("SELECT id FROM {$table} WHERE design_change IS NOT NULL AND post_id>0 ORDER BY id DESC LIMIT 1");
$thread=Pautio_Store::get_thread($id);
$proposal=$thread['design_change'];
check_inspect(Pautio_Design::valid($proposal),'Gutenberg proposal');
check_inspect($thread['wp_context']['block']==='core/heading','Block context');
$r=Pautio_Tools::get_thread(['thread_id'=>$id]);
check_inspect($r['captured_in_browser']['untrusted_content']['design_change']===$proposal,'MCP payload');
function send_proposal($d,$t){
 $req=new WP_REST_Request('POST','/pautio/v1/threads');
 $req->set_header('X-Pau','1');
 $req->set_header('Content-Type','application/json');
 $req->set_body(wp_json_encode(['design_change'=>$d,'anchor'=>$t['anchor'],'body'=>'Test','url'=>'/','canInspect'=>true]));
 return rest_do_request($req)->get_status();
}
foreach(['url(a)','-2px','5000px'] as $value){
 $bad=$proposal;
 $bad['changes'][0]['after']=$value;
 check_inspect(400===send_proposal($bad,$thread),'Reject '.$value);
}
$reviewer=get_user_by('login','inspect-qa');
if(!$reviewer){
 $uid=wp_insert_user(['user_login'=>'inspect-qa','user_pass'=>wp_generate_password(40),'role'=>'pautio_reviewer']);
}else $uid=$reviewer->ID;
wp_set_current_user($uid);
check_inspect(403===send_proposal($proposal,$thread),'Reviewer cannot forge proposal');
wp_set_current_user(1);
add_filter('pautio_inspect_enabled','__return_false');
check_inspect(403===send_proposal($proposal,$thread),'Disable Inspect');
