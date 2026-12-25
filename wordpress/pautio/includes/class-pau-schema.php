<?php
defined( 'ABSPATH' ) || exit;

/**
 * Tablas propias y migraciones.
 */
class PAU_Schema {

	const DB_VERSION = '5';

	public static function table( $name ) {
		global $wpdb;
		return $wpdb->prefix . 'pau_' . $name;
	}

	public static function activate() {
		self::install();
		PAU_Auth::add_roles();
	}

	public static function maybe_upgrade() {
		if ( get_option( 'pau_db_version' ) !== self::DB_VERSION ) {
			self::install();
			PAU_Auth::add_roles();
		}
	}

	public static function install() {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';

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
		update_option( 'pau_db_version', self::DB_VERSION, false );
	}

	/**
	 * v5: Pautio deja de usar licencias. Apaga sus tareas y pausa los webhooks guardados que el plan anterior
	 * no enviaba, para que actualizar no active envíos externos por sorpresa. La opción pau_license se conserva
	 * hasta desinstalar, por si hay que volver a la versión anterior.
	 */
	private static function migrate_license() {
		$from = (int) get_option( 'pau_db_version', 0 );
		if ( ! $from || $from >= 5 ) {
			return;
		}
		wp_clear_scheduled_hook( 'pau_license_daily' );
		wp_clear_scheduled_hook( 'pau_license_release' );
		$hook = get_option( 'pau_webhook' );
		$lic  = (array) get_option( 'pau_license', array() );
		$sent = 'plus' === ( $lic['plan'] ?? '' ) && in_array( $lic['status'] ?? '', array( 'active', 'expired' ), true );
		if ( is_array( $hook ) && ! empty( $hook['url'] ) && ! apply_filters( 'pau_license_can', $sent, 'webhooks' ) ) {
			$hook['paused'] = true;
			update_option( 'pau_webhook', $hook, false );
		}
	}

	/** v2: en instalaciones en subcarpeta, las URLs se guardaban con la subcarpeta incluida (/new/…). */
	private static function migrate_urls() {
		global $wpdb;
		$home_path = PAU_Store::home_path();
		if ( '/' === $home_path ) {
			return;
		}
		$t    = self::table( 'threads' );
		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT id, url FROM {$t} WHERE url LIKE %s", $wpdb->esc_like( $home_path ) . '%' ), ARRAY_A );
		foreach ( $rows as $r ) {
			$wpdb->update( $t, array( 'url' => PAU_Store::normalize_url( $r['url'] ) ), array( 'id' => (int) $r['id'] ) );
		}
	}
}
