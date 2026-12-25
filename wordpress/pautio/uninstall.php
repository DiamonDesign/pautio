<?php
/**
 * Desinstalación: borra tablas, opciones, roles y el usuario Agente IA creado por el plugin.
 * Antes de desinstalar, exporta las rondas que quieras conservar (Rondas → JSON).
 */
defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

global $wpdb;

// Restos de las versiones con licencia.
wp_clear_scheduled_hook( 'pau_license_daily' );
wp_clear_scheduled_hook( 'pau_license_release' );

foreach ( array( 'rounds', 'threads', 'comments', 'guests', 'audit' ) as $t ) {
	$wpdb->query( "DROP TABLE IF EXISTS {$wpdb->prefix}pau_{$t}" ); // phpcs:ignore
}

$agent = (int) get_option( 'pau_agent_user', 0 );
if ( $agent ) {
	require_once ABSPATH . 'wp-admin/includes/user.php';
	$u = get_userdata( $agent );
	if ( $u && in_array( 'pau_agent', (array) $u->roles, true ) ) {
		wp_delete_user( $agent );
	}
}

foreach ( array( 'pau_db_version', 'pau_active_round', 'pau_agent_user', 'pau_license', 'pau_brand', 'pau_webhook' ) as $o ) {
	delete_option( $o );
}
$wpdb->query( "DELETE FROM {$wpdb->options} WHERE option_name LIKE '\_transient\_pau\_%' OR option_name LIKE '\_transient\_timeout\_pau\_%'" ); // phpcs:ignore

remove_role( 'pau_agent' );
remove_role( 'pau_reviewer' );
$admin = get_role( 'administrator' );
if ( $admin ) {
	foreach ( array( 'pau_read', 'pau_manage', 'pau_comment' ) as $cap ) {
		$admin->remove_cap( $cap );
	}
}
