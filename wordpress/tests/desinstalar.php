<?php
// Desinstalación en el laboratorio: primero sin la casilla (conserva), luego con ella (borra). wp eval-file tests/desinstalar.php
if ( !defined('WP_CLI') || !WP_CLI || !defined('WP_HTTP_BLOCK_EXTERNAL') || !WP_HTTP_BLOCK_EXTERNAL || wp_parse_url(home_url(), PHP_URL_HOST) !== '127.0.0.1' || get_bloginfo('name') !== 'QA' ) exit(1);
function ok($v,$m){ if(!$v)WP_CLI::error($m); WP_CLI::log('OK '.$m); }
global $wpdb;
$count=fn()=>[count($wpdb->get_col("SHOW TABLES LIKE '{$wpdb->prefix}pautio\\_%'")),(int)$wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->options} WHERE option_name LIKE 'pautio\\_%'"),(int)$wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->usermeta} WHERE meta_value LIKE '%pautio\\_%' OR meta_key LIKE 'pautio\\_%'"),(int)wp_roles()->is_role('pautio_agent')];
define('WP_UNINSTALL_PLUGIN','pautio/pautio.php');
$file=WP_PLUGIN_DIR.'/pautio/uninstall.php';
$agent=(int)get_option('pautio_agent_user');
$before=$count(); ok($before[0]===5&&$before[1]>3,'hay datos');
update_option('pautio_delete_data',0); $before=$count(); include $file; ok($count()===$before,'sin la casilla no se borra nada');
update_option('pautio_delete_data',1); pautio_uninstall_site();
[$tables,$options,,$role]=$count(); ok(!$tables&&!$options&&!$role,'con la casilla: tablas, opciones y roles fuera');
ok(!$agent||!get_userdata($agent),'usuario agente fuera');
ok(!get_role('administrator')->has_cap('pautio_manage')&&!get_role('editor')->has_cap('pautio_read'),'permisos fuera');
ok((bool)get_user_by('login','lab'),'el resto de usuarios sigue');
WP_CLI::success('Desinstalación');
