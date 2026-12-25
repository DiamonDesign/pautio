<?php
// Actualización desde una versión con licencias. Fase «antes» con el plugin antiguo, fase «despues» con el nuevo:
// PAU_FASE=antes|despues PAU_PLAN=freelance|plus wp eval-file tests/migracion.php
if ( !defined('WP_CLI') || !WP_CLI || !defined('WP_HTTP_BLOCK_EXTERNAL') || !WP_HTTP_BLOCK_EXTERNAL || wp_parse_url(home_url(), PHP_URL_HOST) !== '127.0.0.1' || get_bloginfo('name') !== 'QA' ) exit(1);
function ok($v,$m){ if(!$v)WP_CLI::error($m); WP_CLI::log('OK '.$m); }
$calls=[];
add_filter('pre_http_request',function($pre,$args,$url)use(&$calls){$calls[]=$url;return ['headers'=>[],'body'=>'{}','response'=>['code'=>200,'message'=>'OK'],'cookies'=>[]];},10,3);
wp_set_current_user(1);
global $wpdb;
$plan=getenv('PAU_PLAN')?:'freelance';
$actor=PAU_Auth::current_actor();
$snapshot=function(){ global $wpdb; $o=[]; foreach(['rounds','threads','comments','guests','audit'] as $t)$o[$t]=$wpdb->get_results('SELECT * FROM '.PAU_Schema::table($t).' ORDER BY id',ARRAY_A); return md5(wp_json_encode($o)); };
if(getenv('PAU_FASE')==='antes'){
 ok(class_exists('PAU_License')&&get_option('pau_db_version')==='4','versión con licencias');
 update_option('pau_license',['key'=>'PAU-QA','status'=>'active','plan'=>$plan,'instance'=>'qa','expires'=>gmdate('c',time()+YEAR_IN_SECONDS)]);
 update_option('pau_webhook',['url'=>'https://example.test/hook','format'=>'json','secret'=>'qa','events'=>['thread.create','round.close']]);
 update_option('pau_brand',['name'=>'Estudio QA','logo'=>'','hide_badge'=>true]);
 wp_schedule_event(time()+HOUR_IN_SECONDS,'daily','pau_license_daily');
 wp_schedule_single_event(time()+HOUR_IN_SECONDS,'pau_license_release');
 $r=PAU_Store::create_round('Ronda antigua',null,$actor); ok(!is_wp_error($r),'ronda abierta');
 $t=PAU_Store::create_thread(['round_id'=>$r,'url'=>'/'],'Comentario antiguo',$actor); ok(!is_wp_error($t),'comentario');
 PAU_Store::create_guest($r,'Cliente','invitado@example.test',14,$actor);
 update_option('qa_snapshot',$snapshot()); update_option('qa_round',$r);
 return;
}
ok(!class_exists('PAU_License')&&get_option('pau_db_version')==='5','migrada a la versión 5');
ok($snapshot()===get_option('qa_snapshot'),'rondas, hilos, comentarios, invitados y auditoría intactos');
ok(!wp_next_scheduled('pau_license_daily')&&!wp_next_scheduled('pau_license_release'),'sin tareas de licencia');
$paused=!empty(PAU_Webhooks::settings()['paused']);
ok($paused===($plan!=='plus'),$plan.': webhook '.($paused?'en pausa':'sigue activo'));
$b=PAU_Brand::boot(); ok($b['name']==='Estudio QA'&&$b['badge']===false,'marca propia sin plan');
$r=(int)get_option('qa_round');
PAU_Store::create_thread(['round_id'=>$r,'url'=>'/'],'Comentario nuevo',$actor); PAU_Webhooks::flush();
ok(count($calls)===($paused?0:1),'envíos externos: '.count($calls));
ok(true===PAU_Store::set_round_status($r,'closed',$actor)&&true===PAU_Store::set_round_status($r,'open',$actor),'cerrar y reabrir');
PAU_Store::set_round_status($r,'closed',$actor);
ok(!is_wp_error(PAU_Store::create_round('Ronda nueva',null,$actor)),'abrir otra ronda');
$h=PAU_Webhooks::settings(); $h['paused']=false; update_option('pau_webhook',$h);
PAU_Schema::install(); ok(empty(PAU_Webhooks::settings()['paused']),'repetir la migración no vuelve a pausar');
PAU_Webhooks::flush(); ok(!preg_grep('/lemonsqueezy|app\.pautio/',$calls),'ninguna llamada de licencia');
ob_start(); PAU_Admin::page_settings(); $html=ob_get_clean();
ok(str_contains($html,'pau_brand_save')&&str_contains($html,'pau_webhook_save')&&!preg_match('/pau_license|precios|lemon/i',$html),'pantalla de Ajustes');
WP_CLI::success('Migración '.$plan);
