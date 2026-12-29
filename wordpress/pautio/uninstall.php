<?php
/**
 * Desinstalación. Por defecto conserva rondas, comentarios y ajustes; solo lo borra todo si se marcó la casilla
 * de Ajustes → Datos. Las credenciales del agente ya se revocan al desactivar.
 */
defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

// phpcs:disable WordPress.DB.DirectDatabaseQuery -- Removes the plugin's own tables; there is no WordPress API for that.

/** Borra todo lo de Pautio en el sitio actual, si su administrador lo pidió. */
function pautio_uninstall_site() {
	global $wpdb;
	if ( ! get_option( 'pautio_delete_data' ) ) {
		return;
	}
	foreach ( array( 'rounds', 'threads', 'comments', 'guests', 'audit' ) as $name ) {
		$wpdb->query( $wpdb->prepare( 'DROP TABLE IF EXISTS %i, %i', $wpdb->prefix . 'pautio_' . $name, $wpdb->prefix . 'pau_' . $name ) );
	}

	$agent = get_userdata( (int) get_option( 'pautio_agent_user', 0 ) );
	if ( $agent && in_array( 'pautio_agent', (array) $agent->roles, true ) ) {
		require_once ABSPATH . 'wp-admin/includes/user.php';
		wp_delete_user( $agent->ID );
	}

	foreach ( array( 'db_version', 'active_round', 'agent_user', 'brand', 'webhook', 'delete_data' ) as $name ) {
		delete_option( 'pautio_' . $name );
	}
	$wpdb->query( $wpdb->prepare( 'DELETE FROM %i WHERE option_name LIKE %s OR option_name LIKE %s', $wpdb->options, $wpdb->esc_like( '_transient_pautio_' ) . '%', $wpdb->esc_like( '_transient_timeout_pautio_' ) . '%' ) );

	remove_role( 'pautio_agent' );
	remove_role( 'pautio_reviewer' );
	foreach ( wp_roles()->role_objects as $role ) {
		foreach ( array( 'pautio_read', 'pautio_manage', 'pautio_comment' ) as $cap ) {
			$role->remove_cap( $cap );
		}
	}
	delete_metadata( 'user', 0, 'pautio_bar', '', true );
}

if ( is_multisite() ) {
	foreach ( get_sites( array( 'fields' => 'ids', 'number' => 0 ) ) as $pautio_site ) {
		switch_to_blog( $pautio_site );
		pautio_uninstall_site();
		restore_current_blog();
	}
} else {
	pautio_uninstall_site();
}
