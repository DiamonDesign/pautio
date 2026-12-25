<?php
// Actualización desde el prefijo pau_ (0.9.0 o anterior). «antes» con el plugin antiguo, «despues» con el nuevo:
// PAU_FASE=antes|despues PAU_DESDE=5|4 PAU_PLAN=freelance|plus wp eval-file tests/migracion.php
// PAU_DESDE=4 simula la última versión con licencias.
if ( !defined('WP_CLI') || !WP_CLI || !defined('WP_HTTP_BLOCK_EXTERNAL') || !WP_HTTP_BLOCK_EXTERNAL || wp_parse_url(home_url(), PHP_URL_HOST) !== '127.0.0.1' || get_bloginfo('name') !== 'QA' ) exit(1);
function ok($v,$m){ if(!$v)WP_CLI::error($m); WP_CLI::log('OK '.$m); }
$calls=[];
add_filter('pre_http_request',function($pre,$args,$url)use(&$calls){$calls[]=$url;return ['headers'=>[],'body'=>'{}','response'=>['code'=>200,'message'=>'OK'],'cookies'=>[]];},10,3);
wp_set_current_user(1);
global $wpdb;
$desde=getenv('PAU_DESDE')?:'5';
$plan=getenv('PAU_PLAN')?:'freelance';
$snapshot=function($prefix){ global $wpdb; $o=[]; foreach(['rounds','threads','comments','guests','audit'] as $t)$o[$t]=$wpdb->get_results("SELECT * FROM {$wpdb->prefix}{$prefix}{$t} ORDER BY id",ARRAY_A); return md5(wp_json_encode($o)); };
$user=function($login,$role){ $u=get_user_by('login',$login); return $u?$u->ID:wp_insert_user(['user_login'=>$login,'user_pass'=>wp_generate_password(40),'user_email'=>$login.'@example.test','role'=>$role]); };
if(getenv('PAU_FASE')==='antes'){
 ok(class_exists('PAU_Store')&&get_option('pau_db_version')==='5','plugin con el prefijo antiguo');
 $actor=PAU_Auth::current_actor();
 $r=PAU_Store::create_round('Ronda antigua',null,$actor); ok(!is_wp_error($r),'ronda abierta');
 $t=PAU_Store::create_thread(['round_id'=>$r,'url'=>'/','breakpoint'=>'desktop','anchor'=>['selector'=>'h1','text'=>'QA']],'Comentario antiguo',$actor); ok(!is_wp_error($t),'comentario');
 $g=PAU_Store::create_guest($r,'Cliente','invitado@example.test',14,$actor);
 $agent=$user('pautio-agente','pau_agent'); update_option('pau_agent_user',$agent,false);
 [$pw]=WP_Application_Passwords::create_new_application_password($agent,['name'=>'qa']);
 $rev=$user('revisora','pau_reviewer'); update_user_meta($rev,'pau_bar','0');
 $ed=$user('editora','editor'); (new WP_User($ed))->add_cap('pau_manage'); get_role('editor')->add_cap('pau_read');
 update_option('pau_brand',['name'=>'Estudio QA','logo'=>'','hide_badge'=>true],false);
 update_option('pau_webhook',['url'=>'https://example.test/hook','format'=>'json','secret'=>'qa','events'=>['thread.create','round.close']],false);
 set_transient('pau_rl_qa',1,900);
 if($desde==='4'){
  update_option('pau_db_version','4',false);
  update_option('pau_license',['key'=>'PAU-QA','status'=>'active','plan'=>$plan],false);
  wp_schedule_event(time()+HOUR_IN_SECONDS,'daily','pau_license_daily');
  wp_schedule_single_event(time()+HOUR_IN_SECONDS,'pau_license_release');
 }
 update_option('qa_antes',['snap'=>$snapshot('pau_'),'round'=>$r,'token'=>$g['token'],'pw'=>$pw,'agent'=>$agent,'rev'=>$rev,'ed'=>$ed],false);
 return;
}
$q=get_option('qa_antes');
ok(get_option('pautio_db_version')==='6','migrada a la versión 6');
ok($snapshot('pautio_')===$q['snap'],'rondas, hilos, comentarios, invitados y auditoría intactos');
ok(!$wpdb->get_col("SHOW TABLES LIKE '{$wpdb->prefix}pau\\_%'"),'sin tablas antiguas');
$left=$wpdb->get_col("SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE 'pau\\_%' OR option_name LIKE '\\_transient%\\_pau\\_%'"); ok(!$left,'sin opciones antiguas '.implode(',',$left));
ok(!str_contains(wp_json_encode($wpdb->get_col("SELECT option_value FROM {$wpdb->options} WHERE option_name='{$wpdb->prefix}user_roles' UNION ALL SELECT meta_value FROM {$wpdb->usermeta} WHERE meta_key='{$wpdb->prefix}capabilities'")),'pau_'),'sin roles ni permisos antiguos');
ok((int)Pautio_Store::active_round()['id']===$q['round'],'ronda activa');
ok(Pautio_Auth::is_agent($q['agent'])&&user_can($q['agent'],'pautio_manage')&&(int)get_option('pautio_agent_user')===$q['agent'],'agente IA con su rol');
ok(!is_wp_error(wp_authenticate_application_password(null,'pautio-agente',$q['pw'])) || !wp_is_application_passwords_available(),'credencial del agente sigue válida');
ok(user_can($q['rev'],'pautio_comment')&&in_array('pautio_reviewer',get_userdata($q['rev'])->roles,true),'revisora con su rol');
ok(get_user_meta($q['rev'],'pautio_bar',true)==='0'&&!Pautio_Frontend::bar_enabled($q['rev']),'barra oculta conservada');
ok(user_can($q['ed'],'pautio_read')&&user_can($q['ed'],'pautio_manage')&&in_array('editor',get_userdata($q['ed'])->roles,true),'permisos dados a mano');
ok(user_can(1,'pautio_read')&&user_can(1,'pautio_manage')&&user_can(1,'pautio_comment'),'administración');
$_COOKIE['pau_guest']=$q['token']; ok((Pautio_Auth::current_guest()['name']??'')==='Cliente','el cliente sigue entrando con su cookie');
$b=Pautio_Brand::boot(); ok($b['name']==='Estudio QA'&&$b['badge']===false,'marca propia');
ok(!wp_next_scheduled('pau_license_daily')&&!wp_next_scheduled('pau_license_release'),'sin tareas de licencia');
$paused=!empty(Pautio_Webhooks::settings()['paused']);
ok($paused===($desde==='4'&&$plan!=='plus'),'webhook '.($paused?'en pausa':'activo'));
$actor=Pautio_Auth::current_actor();
Pautio_Store::create_thread(['round_id'=>$q['round'],'url'=>'/?pau_focus=3&pautio_focus=3'],'Comentario nuevo',$actor); Pautio_Webhooks::flush();
ok(Pautio_Store::list_threads(['round_id'=>$q['round'],'search'=>'nuevo','breakpoint'=>'desktop'],$n)[0]['url']==='/'&&$n===1,'comentar, buscar y filtrar');
ok(count($calls)===($paused?0:1),'envíos externos: '.count($calls));
ok(true===Pautio_Store::set_round_status($q['round'],'closed',$actor)&&true===Pautio_Store::set_round_status($q['round'],'open',$actor),'cerrar y reabrir');
$h=Pautio_Webhooks::settings(); $h['paused']=false; update_option('pautio_webhook',$h);
$before=$snapshot('pautio_'); delete_option('pautio_db_version'); Pautio_Schema::maybe_upgrade();
ok($snapshot('pautio_')===$before&&empty(Pautio_Webhooks::settings()['paused']),'repetir la migración no cambia nada');
ob_start(); Pautio_Admin::page_settings(); $html=ob_get_clean();
ok(str_contains($html,'pautio_brand_save')&&str_contains($html,'pautio_webhook_save')&&str_contains($html,'pautio_data_save')&&!preg_match('/pautio_license|precios|lemon/i',$html),'pantalla de Ajustes');
WP_CLI::success("Migración desde $desde, $plan");
