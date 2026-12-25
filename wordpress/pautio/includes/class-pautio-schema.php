<?php
defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.DB.DirectDatabaseQuery -- Creates and migrates the plugin's own tables; there is no WordPress API for that and nothing to cache.

/**
 * Tablas propias y migraciones.
 */
class Pautio_Schema {

	const DB_VERSION = '6';

	public static function table( $name ) {
		global $wpdb;
		return $wpdb->prefix . 'pautio_' . $name;
	}

	public static function activate() {
		if ( self::install() ) {
			Pautio_Auth::add_roles();
			self::migrate_caps();
		}
	}

	public static function maybe_upgrade() {
		if ( get_option( 'pautio_db_version' ) !== self::DB_VERSION ) {
			self::activate();
		}
	}

	/** Crea o actualiza las tablas. Devuelve false, sin tocar nada más, si no se pudieron renombrar las antiguas. */
	public static function install() {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		if ( ! self::migrate_prefix() ) {
			return false; // Crear tablas nuevas vacías escondería los datos: se reintenta en la siguiente petición.
		}

		$c        = $wpdb->get_charset_collate();
		$rounds   = self::table( 'rounds' );
		$threads  = self::table( 'threads' );
		$comments = self::table( 'comments' );
		$guests   = self::table( 'guests' );
		$audit    = self::table( 'audit' );

		dbDelta(
			"CREATE TABLE {$rounds} (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  name varchar(190) NOT NULL DEFAULT '',
  status varchar(20) NOT NULL DEFAULT 'open',
  due_at datetime NULL DEFAULT NULL,
  created_by bigint(20) unsigned NOT NULL DEFAULT 0,
  created_at datetime NOT NULL,
  closed_at datetime NULL DEFAULT NULL,
  PRIMARY KEY  (id),
  KEY status (status)
) {$c};"
		);

		dbDelta(
			"CREATE TABLE {$threads} (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  round_id bigint(20) unsigned NOT NULL DEFAULT 0,
  number int(11) unsigned NOT NULL DEFAULT 0,
  url varchar(500) NOT NULL DEFAULT '',
  page_title varchar(255) NOT NULL DEFAULT '',
  anchor longtext NULL,
  design_change longtext NULL,
  design_key char(64) DEFAULT NULL,
  UNIQUE KEY design_key (design_key),
  breakpoint varchar(20) NOT NULL DEFAULT 'desktop',
  viewport varchar(20) NOT NULL DEFAULT '',
  status varchar(20) NOT NULL DEFAULT 'open',
  priority varchar(10) NOT NULL DEFAULT 'normal',
  category varchar(20) NOT NULL DEFAULT '',
  assignee bigint(20) unsigned NOT NULL DEFAULT 0,
  post_id bigint(20) unsigned NOT NULL DEFAULT 0,
  wp_context longtext NULL,
  element longtext NULL,
  env longtext NULL,
  merged_into bigint(20) unsigned NOT NULL DEFAULT 0,
  created_by_type varchar(10) NOT NULL DEFAULT 'user',
  created_by_id bigint(20) unsigned NOT NULL DEFAULT 0,
  created_by_name varchar(190) NOT NULL DEFAULT '',
  created_at datetime NOT NULL,
  updated_at datetime NOT NULL,
  PRIMARY KEY  (id),
  KEY round_id (round_id),
  KEY status (status),
  KEY url (url(191))
) {$c};"
		);

		dbDelta(
			"CREATE TABLE {$comments} (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  thread_id bigint(20) unsigned NOT NULL DEFAULT 0,
  author_type varchar(10) NOT NULL DEFAULT 'user',
  author_id bigint(20) unsigned NOT NULL DEFAULT 0,
  author_name varchar(190) NOT NULL DEFAULT '',
  body text NOT NULL,
  created_at datetime NOT NULL,
  PRIMARY KEY  (id),
  KEY thread_id (thread_id)
) {$c};"
		);

		dbDelta(
			"CREATE TABLE {$guests} (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  round_id bigint(20) unsigned NOT NULL DEFAULT 0,
  name varchar(190) NOT NULL DEFAULT '',
  email varchar(190) NOT NULL DEFAULT '',
  token_hash char(64) NOT NULL DEFAULT '',
  expires_at datetime NOT NULL,
  revoked tinyint(1) NOT NULL DEFAULT 0,
  created_at datetime NOT NULL,
  last_seen_at datetime NULL DEFAULT NULL,
  PRIMARY KEY  (id),
  KEY token_hash (token_hash),
  KEY round_id (round_id)
) {$c};"
		);

		dbDelta(
			"CREATE TABLE {$audit} (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  actor_type varchar(10) NOT NULL DEFAULT '',
  actor_id bigint(20) unsigned NOT NULL DEFAULT 0,
  actor_name varchar(190) NOT NULL DEFAULT '',
  action varchar(50) NOT NULL DEFAULT '',
  object_type varchar(20) NOT NULL DEFAULT '',
  object_id bigint(20) unsigned NOT NULL DEFAULT 0,
  before_data longtext NULL,
  after_data longtext NULL,
  created_at datetime NOT NULL,
  PRIMARY KEY  (id),
  KEY object (object_type,object_id),
  KEY created_at (created_at)
) {$c};"
		);

		self::migrate_urls();
		self::migrate_license();
		update_option( 'pautio_db_version', self::DB_VERSION, false );
		return true;
	}

	/** v6: las tablas y opciones pasan del prefijo pau_ a pautio_. Se puede repetir sin efecto. */
	private static function migrate_prefix() {
		global $wpdb;
		if ( false === get_option( 'pau_db_version' ) ) {
			return true;
		}
		$exists  = static fn( $t ) => $t === $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $t ) ) );
		$renames = array();
		foreach ( array( 'rounds', 'threads', 'comments', 'guests', 'audit' ) as $name ) {
			$old = $wpdb->prefix . 'pau_' . $name;
			if ( $exists( $old ) && ! $exists( self::table( $name ) ) ) {
				array_push( $renames, $old, self::table( $name ) );
			}
		}
		if ( $renames ) {
			// Una sola sentencia: o se renombran todas o ninguna. Si otra petición se adelantó, falla sin consecuencias.
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- One %i pair per table.
			$wpdb->query( $wpdb->prepare( 'RENAME TABLE ' . implode( ', ', array_fill( 0, count( $renames ) / 2, '%i TO %i' ) ), $renames ) );
			if ( ! $exists( self::table( 'rounds' ) ) ) {
				return false;
			}
		}
		foreach ( array( 'active_round', 'agent_user', 'brand', 'webhook', 'db_version' ) as $name ) {
			$value = get_option( 'pau_' . $name );
			if ( false !== $value ) {
				add_option( 'pautio_' . $name, $value, '', 'active_round' === $name );
				delete_option( 'pau_' . $name );
			}
		}
		$wpdb->update( $wpdb->usermeta, array( 'meta_key' => 'pautio_bar' ), array( 'meta_key' => 'pau_bar' ) ); // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Runs once.
		$wpdb->query( $wpdb->prepare( 'DELETE FROM %i WHERE option_name LIKE %s OR option_name LIKE %s', $wpdb->options, $wpdb->esc_like( '_transient_pau_' ) . '%', $wpdb->esc_like( '_transient_timeout_pau_' ) . '%' ) );
		return true;
	}

	/** v6: roles y permisos pau_* → pautio_*, también los asignados a mano a otros roles o a usuarios concretos. */
	private static function migrate_caps() {
		global $wpdb;
		$holders = get_users(
			array(
				'meta_query' => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Runs once.
					array(
						'key'     => $wpdb->get_blog_prefix() . 'capabilities',
						'value'   => '"pau_',
						'compare' => 'LIKE',
					),
				),
			)
		);
		foreach ( $holders as $user ) {
			foreach ( $user->caps as $cap => $grant ) {
				if ( 0 === strpos( $cap, 'pau_' ) ) {
					$user->add_cap( 'pautio_' . substr( $cap, 4 ), $grant );
					$user->remove_cap( $cap );
				}
			}
		}
		remove_role( 'pau_agent' );
		remove_role( 'pau_reviewer' );
		foreach ( wp_roles()->role_objects as $role ) {
			foreach ( $role->capabilities as $cap => $grant ) {
				if ( 0 === strpos( $cap, 'pau_' ) ) {
					$role->add_cap( 'pautio_' . substr( $cap, 4 ), $grant );
					$role->remove_cap( $cap );
				}
			}
		}
	}

	/**
	 * v5: Pautio deja de usar licencias. Apaga sus tareas y pausa los webhooks guardados que el plan anterior
	 * no enviaba, para que actualizar no active envíos externos por sorpresa.
	 */
	private static function migrate_license() {
		$from = (int) get_option( 'pautio_db_version', 0 );
		if ( ! $from || $from >= 5 ) {
			delete_option( 'pau_license' );
			return;
		}
		wp_clear_scheduled_hook( 'pau_license_daily' );
		wp_clear_scheduled_hook( 'pau_license_release' );
		$hook = get_option( 'pautio_webhook' );
		$lic  = (array) get_option( 'pau_license', array() );
		delete_option( 'pau_license' );
		$sent = 'plus' === ( $lic['plan'] ?? '' ) && in_array( $lic['status'] ?? '', array( 'active', 'expired' ), true );
		if ( is_array( $hook ) && ! empty( $hook['url'] ) && ! $sent ) {
			$hook['paused'] = true;
			update_option( 'pautio_webhook', $hook, false );
		}
	}

	/** v2: en instalaciones en subcarpeta, las URLs se guardaban con la subcarpeta incluida (/new/…). */
	private static function migrate_urls() {
		global $wpdb;
		$home_path = Pautio_Store::home_path();
		if ( '/' === $home_path ) {
			return;
		}
		$t    = self::table( 'threads' );
		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT id, url FROM %i WHERE url LIKE %s", $t, $wpdb->esc_like( $home_path ) . '%' ), ARRAY_A );
		foreach ( $rows as $r ) {
			$wpdb->update( $t, array( 'url' => Pautio_Store::normalize_url( $r['url'] ) ), array( 'id' => (int) $r['id'] ) );
		}
	}
}
