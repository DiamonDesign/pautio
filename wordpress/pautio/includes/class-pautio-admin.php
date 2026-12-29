<?php
defined( 'ABSPATH' ) || exit;

/**
 * Dashboard en wp-admin: bandeja, detalle de hilo, rondas e invitados, conexión IA (MCP) y actividad.
 */
class Pautio_Admin {

	const SLUG = 'pautio';

	/** Etiquetas visibles. Se construyen en tiempo de ejecución para poder traducirlas. */
	private static function labels() {
		static $cache = array();
		$loc = determine_locale();
		if ( ! isset( $cache[ $loc ] ) ) {
			$cache[ $loc ] = array(
				'status'     => array( 'open' => _x( 'Open', 'thread status', 'pautio' ), 'in_progress' => __( 'In progress', 'pautio' ), 'resolved' => __( 'Resolved', 'pautio' ), 'merged' => __( 'Merged', 'pautio' ) ),
				'priority'   => array( 'baja' => __( 'Low', 'pautio' ), 'normal' => __( 'Normal', 'pautio' ), 'alta' => __( 'High', 'pautio' ), 'urgente' => __( 'Urgent', 'pautio' ) ),
				'category'   => array( '' => __( 'No category', 'pautio' ), 'bug' => __( 'Bug', 'pautio' ), 'contenido' => __( 'Content', 'pautio' ), 'diseno' => __( 'Design', 'pautio' ), 'duda' => __( 'Question', 'pautio' ), 'otro' => __( 'Other', 'pautio' ) ),
				'breakpoint' => array( 'mobile' => __( 'Mobile', 'pautio' ), 'tablet' => __( 'Tablet', 'pautio' ), 'desktop' => __( 'Desktop', 'pautio' ) ),
				'actor'      => array( 'user' => __( 'Team', 'pautio' ), 'guest' => __( 'Client', 'pautio' ), 'agent' => __( 'AI', 'pautio' ), 'system' => __( 'System', 'pautio' ) ),
			);
		}
		return $cache[ $loc ];
	}

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'assets' ) );
		foreach ( array( 'create_round', 'round_status', 'invite', 'regen_guest', 'revoke_guest', 'update_thread', 'reply', 'create_agent', 'revoke_agent', 'export', 'delete_round', 'data_save' ) as $a ) {
			add_action( 'admin_post_pautio_' . $a, array( __CLASS__, 'action_' . $a ) );
		}
		add_filter( 'admin_body_class', array( __CLASS__, 'body_class' ) );
	}

	public static function menu() {
		$active = Pautio_Store::active_round();
		$badge  = '';
		if ( $active ) {
			$n = Pautio_Store::round_counts( $active['id'] )['active'];
			if ( $n ) {
				$badge = ' <span class="awaiting-mod">' . (int) $n . '</span>';
			}
		}
		add_menu_page( 'Pautio', 'Pautio' . $badge, 'pautio_read', self::SLUG, array( __CLASS__, 'page_inbox' ), 'dashicons-format-chat', 26 );
		add_submenu_page( self::SLUG, __( 'Inbox', 'pautio' ), __( 'Inbox', 'pautio' ), 'pautio_read', self::SLUG, array( __CLASS__, 'page_inbox' ) );
		add_submenu_page( self::SLUG, __( 'Rounds', 'pautio' ), __( 'Rounds & guests', 'pautio' ), 'manage_options', self::SLUG . '-rounds', array( __CLASS__, 'page_rounds' ) );
		add_submenu_page( self::SLUG, __( 'AI connection', 'pautio' ), __( 'AI connection (MCP)', 'pautio' ), 'manage_options', self::SLUG . '-ai', array( __CLASS__, 'page_ai' ) );
		add_submenu_page( self::SLUG, __( 'Activity', 'pautio' ), __( 'Activity', 'pautio' ), 'pautio_read', self::SLUG . '-activity', array( __CLASS__, 'page_activity' ) );
		add_submenu_page( self::SLUG, __( 'Settings', 'pautio' ), __( 'Settings', 'pautio' ), 'manage_options', self::SLUG . '-settings', array( __CLASS__, 'page_settings' ) );
	}

	private static function is_ours() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only reads which admin screen is open.
		$page = isset( $_GET['page'] ) ? sanitize_key( $_GET['page'] ) : '';
		return 0 === strpos( $page, self::SLUG );
	}

	public static function body_class( $c ) {
		return self::is_ours() ? $c . ' pau-screen' : $c;
	}

	public static function assets() {
		if ( ! self::is_ours() ) {
			return;
		}
		wp_enqueue_style( 'pautio-admin', PAUTIO_URL . 'assets/admin.css', array(), PAUTIO_VERSION . '.' . filemtime( PAUTIO_DIR . 'assets/admin.css' ) );
		$f = PAUTIO_URL . 'assets/fonts/';
		wp_add_inline_style(
			'pautio-admin',
			"@font-face{font-family:'Pau Unbounded';font-weight:500;font-display:swap;src:url({$f}unbounded-latin-500-normal.woff2) format('woff2')}"
			. "@font-face{font-family:'Pau Unbounded';font-weight:600;font-display:swap;src:url({$f}unbounded-latin-600-normal.woff2) format('woff2')}"
			. "@font-face{font-family:'Pau Ubuntu';font-weight:400;font-display:swap;src:url({$f}ubuntu-latin-400-normal.woff2) format('woff2')}"
			. "@font-face{font-family:'Pau Ubuntu';font-weight:500;font-display:swap;src:url({$f}ubuntu-latin-500-normal.woff2) format('woff2')}"
			. "@font-face{font-family:'Pau Ubuntu';font-weight:700;font-display:swap;src:url({$f}ubuntu-latin-700-normal.woff2) format('woff2')}"
		);
		$deps = array();
		if ( Pautio_I18n::js_url() ) {
			wp_enqueue_script( 'pautio-i18n', Pautio_I18n::js_url(), array(), PAUTIO_VERSION, true );
			$deps[] = 'pautio-i18n';
		}
		wp_enqueue_script( 'pautio-admin', PAUTIO_URL . 'assets/admin.js', $deps, PAUTIO_VERSION . '.' . filemtime( PAUTIO_DIR . 'assets/admin.js' ), true );
	}

	/* ================================================================ helpers */

	private static function e( $s ) {
		echo esc_html( (string) $s );
	}

	private static function label( $group, $key ) {
		return self::labels()[ $group ][ $key ] ?? $key;
	}

	public static function page_url( $page = '', $args = array() ) {
		return self::url( $page, $args );
	}

	private static function url( $page = '', $args = array() ) {
		return add_query_arg( $args, admin_url( 'admin.php?page=' . self::SLUG . ( $page ? '-' . $page : '' ) ) );
	}

	private static function ago( $mysql_gmt ) {
		if ( ! $mysql_gmt ) {
			return '—';
		}
		$ts = strtotime( $mysql_gmt . ' UTC' );
		/* translators: %s: time difference, e.g. "5 minutes" */
			return sprintf( __( '%s ago', 'pautio' ), human_time_diff( $ts, time() ) );
	}

	private static function date( $mysql_gmt ) {
		return $mysql_gmt ? wp_date( 'j M Y · H:i', strtotime( $mysql_gmt . ' UTC' ) ) : '—';
	}

	public static function flash( $type, $msg, $extra = array() ) {
		$key   = 'pautio_flash_' . get_current_user_id();
		$items = get_transient( $key );
		$items = is_array( $items ) ? $items : array();
		$items[] = array( 'type' => $type, 'msg' => $msg, 'extra' => $extra );
		set_transient( $key, $items, 300 );
	}

	private static function render_flash() {
		$key   = 'pautio_flash_' . get_current_user_id();
		$items = get_transient( $key );
		if ( ! $items ) {
			return;
		}
		delete_transient( $key );
		foreach ( $items as $f ) {
			echo '<div class="pau-flash pau-flash--' . esc_attr( $f['type'] ) . '" role="status"><p>' . esc_html( $f['msg'] ) . '</p>';
			if ( ! empty( $f['extra']['undo'] ) && is_array( $f['extra']['undo'] ) && current_user_can( 'pautio_manage' ) ) {
				[ $undo_id, $undo_status ] = $f['extra']['undo'];
				$undo_status = in_array( $undo_status, array( 'open', 'in_progress' ), true ) ? $undo_status : 'open';
				self::form_open( 'update_thread', 'pau-undo' );
				echo '<input type="hidden" name="thread" value="' . (int) $undo_id . '"><button class="pau-btn pau-btn--ghost pau-btn--sm" type="submit" name="status" value="' . esc_attr( $undo_status ) . '">' . self::icon( 'undo' ) . ' ' . esc_html__( 'Undo', 'pautio' ) . '</button></form>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			}
			if ( ! empty( $f['extra']['copy'] ) ) {
				foreach ( (array) $f['extra']['copy'] as $label => $value ) {
					self::copy_box( $label, $value );
				}
			}
			echo '</div>';
		}
	}

	private static function copy_box( $label, $value, $multiline = false ) {
		$id = 'pau-copy-' . wp_rand( 1000, 999999 );
		echo '<div class="pau-copy">';
		echo '<div class="pau-copy-label">' . esc_html( $label ) . '</div>';
		echo '<div class="pau-copy-row">';
		if ( $multiline ) {
			echo '<pre id="' . esc_attr( $id ) . '" class="pau-copy-value">' . esc_html( $value ) . '</pre>';
		} else {
			echo '<code id="' . esc_attr( $id ) . '" class="pau-copy-value">' . esc_html( $value ) . '</code>';
		}
		echo '<button type="button" class="pau-btn pau-btn--light pau-btn--sm" data-pau-copy="#' . esc_attr( $id ) . '">' . esc_html__( 'Copy', 'pautio' ) . '</button>';
		echo '</div></div>';
	}

	private static function divider( $title = '' ) {
		echo '<div class="pau-divider"><span>&gt;</span><i></i>' . ( $title ? '<b>' . esc_html( $title ) . '</b><i></i>' : '' ) . '<span>&lt;</span></div>';
	}

	private static function icon( $name ) {
		$icons = array(
			'logo'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V5h11l-2 4 2 4H5"/></svg>',
			'arrow'   => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
			'back'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
			'chat'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 20l1.3-5.1A8.5 8.5 0 1 1 21 11.5z"/></svg>',
			'bot'     => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/></svg>',
			'eye'     => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
			'pencil'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l4 4L8 20H4v-4z"/></svg>',
			'flag'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h12l-2 4 2 4H5"/></svg>',
			'user'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
			'check'   => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
			'undo'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
			'filter'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
			'mobile'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
			'tablet'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2.5" width="16" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
			'desktop' => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="12.5" rx="2"/><path d="M8 20.5h8M12 16.5v4"/></svg>',
			'download' => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M6 11l6 6 6-6M4 21h16"/></svg>',
		);
		return $icons[ $name ] ?? '';
	}

	private static function shell_open( $current ) {
		$tabs = array(
			''         => array( __( 'Inbox', 'pautio' ), 'pautio_read' ),
			'rounds'   => array( __( 'Rounds', 'pautio' ), 'manage_options' ),
			'ai'       => array( __( 'AI connection', 'pautio' ), 'manage_options' ),
			'activity' => array( __( 'Activity', 'pautio' ), 'pautio_read' ),
			'settings' => array( __( 'Settings', 'pautio' ), 'manage_options' ),
		);
		echo '<div class="wrap pau-wrap"><h1 class="screen-reader-text">Pautio</h1><div class="pau-app">';
		echo '<header class="pau-top"><a class="pau-brand" href="' . esc_url( self::url() ) . '"><span class="pau-logo">' . self::icon( 'logo' ) . '</span><span>Pautio</span></a><nav class="pau-nav">'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		$active  = Pautio_Store::active_round();
		$pending = $active ? Pautio_Store::round_counts( $active['id'] )['active'] : 0;
		foreach ( $tabs as $slug => $t ) {
			if ( ! current_user_can( $t[1] ) ) {
				continue;
			}
			$badge = ( '' === $slug && $pending ) ? ' <b class="pau-count">' . (int) $pending . '</b>' : '';
			echo '<a class="pau-chip' . ( $slug === $current ? ' is-on' : '' ) . '" href="' . esc_url( self::url( $slug ) ) . '"' . ( $slug === $current ? ' aria-current="page"' : '' ) . '>' . esc_html( $t[0] ) . $badge . '</a>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		}
		echo '</nav><a class="pau-btn pau-btn--yellow" href="' . esc_url( home_url( '/' ) ) . '" target="_blank" rel="noopener">' . self::icon( 'eye' ) . ' ' . esc_html__( 'View site', 'pautio' ) . '</a></header>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		self::render_flash();
	}

	private static function shell_close() {
		echo '</div></div>';
	}

	public static function form_open( $action, $extra_class = '' ) {
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" class="' . esc_attr( $extra_class ) . '">';
		echo '<input type="hidden" name="action" value="pautio_' . esc_attr( $action ) . '">';
		wp_nonce_field( 'pautio_' . $action );
	}

	private static function select( $name, $group, $current, $keys = null, $autosave = false ) {
		echo '<select name="' . esc_attr( $name ) . '" class="pau-select"' . ( $autosave ? ' data-pau-autosave' : '' ) . '>';
		foreach ( self::labels()[ $group ] as $k => $v ) {
			if ( $keys && ! in_array( $k, $keys, true ) ) {
				continue;
			}
			echo '<option value="' . esc_attr( $k ) . '"' . selected( (string) $current, (string) $k, false ) . '>' . esc_html( $v ) . '</option>';
		}
		echo '</select>';
	}

	private static function agent_user() {
		$id = (int) get_option( 'pautio_agent_user', 0 );
		$u  = $id ? get_userdata( $id ) : false;
		return $u ? $u : null;
	}

	/* ================================================================ Bandeja */

	/** Nombre legible de la página de un hilo: título sin el nombre del sitio; «Inicio» para la portada. */
	private static function page_label( $t ) {
		$title = trim( (string) $t['page_title'] );
		$site  = trim( wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ) );
		if ( $site ) {
			$title = trim( preg_replace( '/\s*[\-–—|·:]\s*' . preg_quote( $site, '/' ) . '\s*$/u', '', $title ) );
			$title = trim( preg_replace( '/^' . preg_quote( $site, '/' ) . '\s*[\-–—|·:]\s*/u', '', $title ) );
		}
		if ( '/' === $t['url'] || '' === $t['url'] ) {
			return __( 'Home', 'pautio' );
		}
		return '' !== $title && $title !== $site ? $title : $t['url'];
	}

	/** Icono + texto del dispositivo (móvil, tablet, escritorio). */
	private static function device( $bp, $with_text = true ) {
		$bp = in_array( $bp, array( 'mobile', 'tablet', 'desktop' ), true ) ? $bp : 'desktop';
		return '<span class="pau-device pau-device--' . esc_attr( $bp ) . '" title="' . esc_attr( self::label( 'breakpoint', $bp ) ) . '">' . self::icon( $bp ) . ( $with_text ? '<span>' . esc_html( self::label( 'breakpoint', $bp ) ) . '</span>' : '<span class="screen-reader-text">' . esc_html( self::label( 'breakpoint', $bp ) ) . '</span>' ) . '</span>';
	}

	/** «Chrome 152 · macOS» a partir del user agent. */
	private static function ua_label( $ua ) {
		$ua = (string) $ua;
		if ( '' === $ua ) {
			return '';
		}
		$browser = '';
		foreach ( array( 'Edg' => 'Edge', 'OPR' => 'Opera', 'Firefox' => 'Firefox', 'Chrome' => 'Chrome', 'Version' => 'Safari' ) as $k => $name ) {
			if ( preg_match( '#' . $k . '/(\d+)#', $ua, $m ) ) {
				$browser = $name . ' ' . $m[1];
				break;
			}
		}
		$os = '';
		foreach ( array( 'iPhone' => 'iPhone', 'iPad' => 'iPad', 'Android' => 'Android', 'Windows' => 'Windows', 'Mac OS X' => 'macOS', 'Linux' => 'Linux' ) as $k => $name ) {
			if ( false !== strpos( $ua, $k ) ) {
				$os = $name;
				break;
			}
		}
		return trim( $browser . ( $browser && $os ? ' · ' : '' ) . $os );
	}

	/** Hilos por atender de la ronda, en el orden de la bandeja: para «anterior / siguiente». */
	private static function queue( $round_id ) {
		return array_map( 'intval', wp_list_pluck( Pautio_Store::list_threads( array( 'round_id' => $round_id, 'status' => 'active', 'limit' => 500 ) ), 'id' ) );
	}

	private static function round_meta( $round, $counts = null ) {
		$bits = array();
		if ( 'open' === $round['status'] ) {
			/* translators: %s: relative time, e.g. "5 minutes ago" */
			$bits[] = sprintf( _x( 'Opened %s', 'round meta', 'pautio' ), self::ago( $round['created_at'] ) );
		} else {
			$bits[] = _x( 'Closed', 'round status', 'pautio' );
		}
		if ( $round['due_at'] ) {
			/* translators: %s: due date, e.g. "5 Oct" */
			$bits[] = sprintf( __( 'due %s', 'pautio' ), wp_date( 'j M', strtotime( $round['due_at'] ) ) );
		}
		if ( 'open' === $round['status'] ) {
			$n      = count( array_filter( Pautio_Store::list_guests( $round['id'] ), static fn( $g ) => ! $g['revoked'] && strtotime( $g['expires_at'] . ' UTC' ) > time() ) );
			/* translators: %d: number of guests */
			$bits[] = $n ? sprintf( _n( '%d guest', '%d guests', $n, 'pautio' ), $n ) : __( 'no guests', 'pautio' );
		}
		return implode( ' · ', $bits );
	}

	// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only filters of a list that can be linked and bookmarked.
	public static function page_inbox() {
		if ( ! empty( $_GET['thread'] ) ) {
			self::page_thread( (int) $_GET['thread'] );
			return;
		}
		$active = Pautio_Store::active_round();
		$rounds = Pautio_Store::list_rounds();
		$rid    = ! empty( $_GET['round'] ) ? (int) $_GET['round'] : 0;
		$round  = $rid ? Pautio_Store::get_round( $rid ) : null;
		if ( ! $round ) {
			// Sin ronda indicada (o una que ya no existe): la activa o, si no hay, la más reciente.
			$round = $active ? $active : ( $rounds ? $rounds[0] : null );
			$rid   = $round ? (int) $round['id'] : 0;
		}
		$admin  = current_user_can( 'manage_options' );

		self::shell_open( '' );

		if ( ! $round ) {
			self::onboarding( $admin );
			self::shell_close();
			return;
		}

		$status = isset( $_GET['status'] ) ? sanitize_key( $_GET['status'] ) : 'active';
		$status = in_array( $status, array( 'active', 'resolved', 'all' ), true ) ? $status : 'active';
		$f      = array(
			'breakpoint' => isset( $_GET['bp'] ) ? sanitize_key( $_GET['bp'] ) : '',
			'category'   => isset( $_GET['cat'] ) ? sanitize_key( $_GET['cat'] ) : '',
			'search'     => isset( $_GET['s'] ) ? sanitize_text_field( wp_unslash( $_GET['s'] ) ) : '',
		);
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		$counts  = Pautio_Store::round_counts( $round['id'] );
		$total   = 0;
		$threads = Pautio_Store::list_threads(
			array(
				'round_id'   => $round['id'],
				'status'     => 'all' === $status ? array( 'open', 'in_progress', 'resolved' ) : $status,
				'breakpoint' => $f['breakpoint'],
				'category'   => $f['category'],
				'search'     => $f['search'],
				'limit'      => 300,
			),
			$total
		);
		$comments = Pautio_Store::comments_for( wp_list_pluck( $threads, 'id' ) );
		$base     = array_filter( array( 'round' => $rid, 'status' => $status, 'bp' => $f['breakpoint'], 'cat' => $f['category'], 's' => $f['search'] ) );

		/* ---- Barra de ronda */
		$is_live = $active && (int) $active['id'] === (int) $round['id'];
		echo '<section class="pau-bar">';
		echo '<div class="pau-bar-main">';
		echo '<span class="pau-dot' . ( $is_live ? ' is-live' : '' ) . '" aria-hidden="true"></span>';
		if ( count( $rounds ) > 1 ) {
			echo '<form method="get" class="pau-round-pick"><input type="hidden" name="page" value="' . esc_attr( self::SLUG ) . '"><label class="screen-reader-text" for="pau-round">' . esc_html__( 'Round', 'pautio' ) . '</label><select id="pau-round" name="round" onchange="this.form.submit()">';
			foreach ( $rounds as $r ) {
				echo '<option value="' . (int) $r['id'] . '"' . selected( $rid, (int) $r['id'], false ) . '>' . esc_html( $r['name'] ) . '</option>';
			}
			echo '</select><noscript><button class="pau-btn pau-btn--light pau-btn--sm">' . esc_html__( 'View', 'pautio' ) . '</button></noscript></form>';
		} else {
			echo '<h2 class="pau-bar-title">' . esc_html( $round['name'] ) . '</h2>';
		}
		echo '<span class="pau-bar-meta">' . esc_html( self::round_meta( $round ) ) . '</span>';
		echo '</div><div class="pau-bar-actions">';
		if ( $is_live ) {
			if ( $admin ) {
				echo '<a class="pau-btn pau-btn--ghost pau-btn--sm" href="' . esc_url( self::url( 'rounds' ) . '#invitar' ) . '">' . self::icon( 'user' ) . ' ' . esc_html__( 'Invite', 'pautio' ) . '</a>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			}
			echo '<a class="pau-btn pau-btn--dark pau-btn--sm" href="' . esc_url( home_url( '/' ) ) . '" target="_blank" rel="noopener">' . self::icon( 'chat' ) . ' ' . esc_html__( 'Comment on the site', 'pautio' ) . '</a>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		} elseif ( $admin ) {
			echo '<a class="pau-btn pau-btn--light pau-btn--sm" href="' . esc_url( self::url( 'rounds' ) ) . '">' . esc_html( $active ? __( 'Go to the active round', 'pautio' ) : __( 'Open or reopen a round', 'pautio' ) ) . '</a>';
		}
		echo '</div></section>';

		/* ---- Lista */
		echo '<section class="pau-panel pau-panel--violet pau-inbox">';
		echo '<div class="pau-toolbar">';
		echo '<nav class="pau-tabs" aria-label="' . esc_attr__( 'Status', 'pautio' ) . '">';
		foreach ( array( 'active' => array( __( 'To do', 'pautio' ), $counts['active'] ), 'resolved' => array( _x( 'Resolved', 'inbox tab (plural)', 'pautio' ), $counts['resolved'] ), 'all' => array( _x( 'All', 'inbox tab: all comments', 'pautio' ), $counts['active'] + $counts['resolved'] ) ) as $k => $tab ) {
			echo '<a class="pau-tab' . ( $status === $k ? ' is-on' : '' ) . '" href="' . esc_url( self::url( '', array_merge( $base, array( 'status' => $k ) ) ) ) . '"' . ( $status === $k ? ' aria-current="page"' : '' ) . '>' . esc_html( $tab[0] ) . ' <b>' . (int) $tab[1] . '</b></a>';
		}
		echo '</nav>';
		echo '<form class="pau-search" method="get" role="search"><input type="hidden" name="page" value="' . esc_attr( self::SLUG ) . '">';
		foreach ( array( 'round' => $rid, 'status' => $status, 'bp' => $f['breakpoint'], 'cat' => $f['category'] ) as $k => $v ) {
			if ( $v ) {
				echo '<input type="hidden" name="' . esc_attr( $k ) . '" value="' . esc_attr( $v ) . '">';
			}
		}
		echo '<label class="screen-reader-text" for="pau-s">' . esc_html__( 'Search', 'pautio' ) . '</label><input id="pau-s" type="search" name="s" value="' . esc_attr( $f['search'] ) . '" placeholder="' . esc_attr__( 'Search', 'pautio' ) . '" data-pau-key="/"></form>';
		$n_filters = ( $f['breakpoint'] ? 1 : 0 ) + ( $f['category'] ? 1 : 0 );
		echo '<details class="pau-more"' . ( $n_filters ? ' open' : '' ) . '><summary class="pau-chip">' . self::icon( 'filter' ) . ' ' . esc_html__( 'Filters', 'pautio' ) . ( $n_filters ? ' <b class="pau-count">' . (int) $n_filters . '</b>' : '' ) . '</summary><div class="pau-more-box">'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		echo '<div class="pau-more-row"><span>' . esc_html__( 'Device', 'pautio' ) . '</span>';
		foreach ( array( '' => _x( 'All', 'devices filter', 'pautio' ), 'mobile' => self::label( 'breakpoint', 'mobile' ), 'tablet' => self::label( 'breakpoint', 'tablet' ), 'desktop' => self::label( 'breakpoint', 'desktop' ) ) as $k => $l ) {
			$args = $base;
			unset( $args['bp'] );
			if ( $k ) {
				$args['bp'] = $k;
			}
			echo '<a class="pau-chip pau-chip--sm' . ( $f['breakpoint'] === $k ? ' is-on' : '' ) . '" href="' . esc_url( self::url( '', $args ) ) . '">' . ( $k ? self::icon( $k ) : '' ) . esc_html( $l ) . '</a>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		}
		echo '</div><div class="pau-more-row"><span>' . esc_html__( 'Category', 'pautio' ) . '</span>';
		foreach ( self::labels()['category'] as $k => $l ) {
			$args = $base;
			unset( $args['cat'] );
			if ( '' !== $k ) {
				$args['cat'] = $k;
			}
			echo '<a class="pau-chip pau-chip--sm' . ( $f['category'] === $k ? ' is-on' : '' ) . '" href="' . esc_url( self::url( '', $args ) ) . '">' . esc_html( '' === $k ? _x( 'All', 'categories filter', 'pautio' ) : $l ) . '</a>';
		}
		echo '</div></div></details>';
		echo '</div>';

		if ( $f['search'] || $n_filters ) {
			$clear = array_filter( array( 'round' => $rid, 'status' => $status ) );
			if ( $f['search'] ) {
				/* translators: 1: number of results, 2: search term */
				$res = sprintf( _n( '%1$d result for “%2$s”', '%1$d results for “%2$s”', $total, 'pautio' ), $total, $f['search'] );
			} else {
				/* translators: %d: number of results */
				$res = sprintf( _n( '%d result', '%d results', $total, 'pautio' ), $total );
			}
			echo '<p class="pau-results">' . esc_html( $res ) . ' · <a href="' . esc_url( self::url( '', $clear ) ) . '">' . esc_html__( 'Clear filters', 'pautio' ) . '</a></p>';
		}

		if ( ! $threads ) {
			echo '<div class="pau-empty">';
			if ( $f['search'] || $n_filters ) {
				echo '<p class="pau-lead">' . esc_html__( 'Nothing matches this search.', 'pautio' ) . '</p>';
			} elseif ( 'active' === $status && $counts['total'] ) {
				echo '<div class="pau-icon-tile pau-icon-tile--white">' . self::icon( 'check' ) . '</div><p class="pau-lead">' . esc_html__( 'All caught up.', 'pautio' ) . '</p><p class="pau-small">' . esc_html__( 'No comments are pending in this round.', 'pautio' ) . '</p>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			} elseif ( 'active' === $status ) {
				echo '<div class="pau-icon-tile pau-icon-tile--white">' . self::icon( 'chat' ) . '</div><p class="pau-lead">' . esc_html__( 'No comments yet.', 'pautio' ) . '</p>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
				echo $is_live ? '<p class="pau-small">' . wp_kses_post( __( 'Open the site, press <b>Comment</b> in the bottom bar and click on any element.', 'pautio' ) ) . '</p>' : '<p class="pau-small">' . esc_html__( 'This round is closed.', 'pautio' ) . '</p>';
			} else {
				echo '<p class="pau-lead">' . esc_html__( 'Nothing here yet.', 'pautio' ) . '</p>';
			}
			echo '</div>';
		} else {
			echo '<div class="pau-list">';
			foreach ( $threads as $t ) {
				self::row( $t, $comments[ $t['id'] ] ?? array() );
			}
			echo '</div>';
			if ( $total > count( $threads ) ) {
				/* translators: 1: number of comments shown, 2: total number of comments */
				echo '<p class="pau-small pau-center">' . esc_html( sprintf( __( 'Showing %1$d of %2$d. Use search or filters to narrow down.', 'pautio' ), count( $threads ), (int) $total ) ) . '</p>';
			}
		}
		echo '</section>';
		self::shell_close();
	}

	/** Sin ninguna ronda: tres pasos y el formulario para empezar ahí mismo. */
	private static function onboarding( $admin ) {
		echo '<section class="pau-panel pau-panel--violet pau-onboard">';
		echo '<h2 class="pau-title">' . wp_kses_post( __( 'Collect feedback on your site, <em>without leaving WordPress</em>', 'pautio' ) ) . '</h2>';
		echo '<ol class="pau-steps"><li><b>' . esc_html__( 'Open a round', 'pautio' ) . '</b><span>' . esc_html__( 'Groups the comments of one review, e.g. “Home v2”.', 'pautio' ) . '</span></li><li><b>' . esc_html__( 'Comment or invite', 'pautio' ) . '</b><span>' . esc_html__( 'You comment on the site; your client does it with a personal link, no account needed.', 'pautio' ) . '</span></li><li><b>' . esc_html__( 'Take action', 'pautio' ) . '</b><span>' . esc_html__( 'Everything is sorted here. Optional: connect your AI to triage it.', 'pautio' ) . '</span></li></ol>';
		if ( $admin ) {
			self::form_open( 'create_round', 'pau-inline-form' );
			echo '<label><span>' . esc_html__( 'Round name', 'pautio' ) . '</span><input type="text" name="name" maxlength="190" placeholder="' . esc_attr__( 'Home v2 review', 'pautio' ) . '" required></label>';
			echo '<label><span>' . esc_html__( 'Due date (optional)', 'pautio' ) . '</span><input type="date" name="due"></label>';
			echo '<button class="pau-btn pau-btn--dark" type="submit">' . esc_html__( 'Open round', 'pautio' ) . ' ' . self::icon( 'arrow' ) . '</button></form>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		} else {
			echo '<p class="pau-small">' . esc_html__( 'Ask an administrator to open a round.', 'pautio' ) . '</p>';
		}
		echo '</section>';
	}

	private static function row( $t, $comments ) {
		$first   = $comments ? $comments[0]['body'] : '';
		$link    = self::url( '', array( 'thread' => $t['id'] ) );
		$replies = max( 0, count( $comments ) - 1 );
		$done    = 'resolved' === $t['status'];
		echo '<article class="pau-row pau-row--' . esc_attr( $t['status'] ) . '">';
		echo '<a class="pau-row-link" href="' . esc_url( $link ) . '"><span class="screen-reader-text">' . esc_html( sprintf( /* translators: %d: comment number */ __( 'Open comment #%d', 'pautio' ), (int) $t['number'] ) ) . '</span></a>';
		echo '<span class="pau-pin" aria-hidden="true">' . ( $done ? self::icon( 'check' ) : (int) $t['number'] ) . '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		echo '<div class="pau-row-main">';
		echo '<p class="pau-row-text">' . esc_html( mb_strimwidth( $first, 0, 260, '…' ) ) . '</p>';
		echo '<div class="pau-row-meta">';
		echo '<span class="pau-row-page">' . esc_html( self::page_label( $t ) ) . '</span>';
		echo self::device( $t['breakpoint'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		echo '<span>' . esc_html( $t['created_by_name'] . ' · ' . self::ago( $t['updated_at'] ) ) . '</span>';
		if ( $replies ) {
			echo '<span class="pau-row-replies">' . self::icon( 'chat' ) . (int) $replies . '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		}
		echo '</div></div>';
		echo '<div class="pau-row-side">';
		if ( 'in_progress' === $t['status'] ) {
			echo '<span class="pau-tag pau-tag--in_progress">' . esc_html__( 'In progress', 'pautio' ) . '</span>';
		}
		if ( in_array( $t['priority'], array( 'alta', 'urgente' ), true ) ) {
			echo '<span class="pau-tag pau-tag--prio-' . esc_attr( $t['priority'] ) . '">' . esc_html( self::label( 'priority', $t['priority'] ) ) . '</span>';
		}
		if ( $t['category'] ) {
			echo '<span class="pau-tag">' . esc_html( self::label( 'category', $t['category'] ) ) . '</span>';
		}
		if ( current_user_can( 'pautio_manage' ) ) {
			self::form_open( 'update_thread', 'pau-row-action' );
			echo '<input type="hidden" name="thread" value="' . (int) $t['id'] . '"><input type="hidden" name="after" value="back">';
			if ( $done ) {
				echo '<button class="pau-btn pau-btn--ghost pau-btn--sm" name="status" value="open" type="submit" title="' . esc_attr__( 'Reopen', 'pautio' ) . '">' . self::icon( 'undo' ) . '<span>' . esc_html__( 'Reopen', 'pautio' ) . '</span></button>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			} else {
				echo '<button class="pau-btn pau-btn--light pau-btn--sm" name="status" value="resolved" type="submit" title="' . esc_attr__( 'Mark as resolved', 'pautio' ) . '">' . self::icon( 'check' ) . '<span>' . esc_html__( 'Resolve', 'pautio' ) . '</span></button>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			}
			echo '</form>';
		}
		echo '</div></article>';
	}

	/* ================================================================ Detalle */

	private static function page_thread( $id ) {
		$t = Pautio_Store::get_thread( $id );
		self::shell_open( '' );
		if ( ! $t ) {
			echo '<section class="pau-panel pau-panel--white pau-empty"><p class="pau-lead">' . esc_html__( 'This comment no longer exists.', 'pautio' ) . '</p><a class="pau-btn pau-btn--dark" href="' . esc_url( self::url() ) . '">' . self::icon( 'back' ) . ' ' . esc_html__( 'Back to inbox', 'pautio' ) . '</a></section>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			self::shell_close();
			return;
		}
		$comments = Pautio_Store::get_comments( $t['id'] );
		$round    = Pautio_Store::get_round( $t['round_id'] );
		$active   = Pautio_Store::active_round();
		$ctx      = is_array( $t['wp_context'] ) ? $t['wp_context'] : array();
		$el       = is_array( $t['element'] ) ? $t['element'] : array();
		$env      = is_array( $t['env'] ) ? $t['env'] : array();
		$anc      = is_array( $t['anchor'] ) ? $t['anchor'] : array();
		$post     = $t['post_id'] ? get_post( $t['post_id'] ) : null;
		$live     = $active && (int) $active['id'] === $t['round_id'];
		$view     = $live ? add_query_arg( 'pautio_focus', $t['id'], home_url( $t['url'] ) ) : home_url( $t['url'] );
		$can      = current_user_can( 'pautio_manage' );
		$merged   = 'merged' === $t['status'];

		$queue = self::queue( $t['round_id'] );
		$pos   = array_search( $t['id'], $queue, true );
		$prev  = false !== $pos && $pos > 0 ? $queue[ $pos - 1 ] : 0;
		$next  = false !== $pos && $pos < count( $queue ) - 1 ? $queue[ $pos + 1 ] : ( false === $pos && $queue ? $queue[0] : 0 );

		/* ---- Cabecera */
		echo '<section class="pau-bar pau-bar--detail">';
		echo '<div class="pau-bar-main">';
		echo '<a class="pau-btn pau-btn--ghost pau-btn--sm" href="' . esc_url( self::url( '', array( 'round' => $t['round_id'] ) ) ) . '">' . self::icon( 'back' ) . ' ' . esc_html__( 'Inbox', 'pautio' ) . '</a>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		echo '<span class="pau-pager">';
		echo $prev ? '<a class="pau-icon-btn" href="' . esc_url( self::url( '', array( 'thread' => $prev ) ) ) . '" data-pau-key="ArrowLeft" title="' . esc_attr__( 'Previous (←)', 'pautio' ) . '">' . self::icon( 'back' ) . '</a>' : '<span class="pau-icon-btn is-off">' . self::icon( 'back' ) . '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		if ( false !== $pos ) {
			/* translators: 1: position in the queue, 2: total number of pending comments */
				echo '<span>' . esc_html( sprintf( __( '%1$d of %2$d to do', 'pautio' ), $pos + 1, count( $queue ) ) ) . '</span>';
		} elseif ( $queue ) {
			/* translators: %d: number of pending comments */
				echo '<span>' . esc_html( sprintf( __( '%d to do', 'pautio' ), count( $queue ) ) ) . '</span>';
		} else {
			echo '<span>' . esc_html__( 'Nothing pending', 'pautio' ) . '</span>';
		}
		echo $next ? '<a class="pau-icon-btn" href="' . esc_url( self::url( '', array( 'thread' => $next ) ) ) . '" data-pau-key="ArrowRight" title="' . esc_attr__( 'Next (→)', 'pautio' ) . '">' . self::icon( 'arrow' ) . '</a>' : '<span class="pau-icon-btn is-off">' . self::icon( 'arrow' ) . '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		echo '</span></div><div class="pau-bar-actions">';
		$el_doc = ! empty( $ctx['elementor']['doc'] ) ? get_post( (int) $ctx['elementor']['doc'] ) : null;
		if ( $el_doc && current_user_can( 'edit_post', $el_doc->ID ) ) {
			$tpl   = get_post_meta( $el_doc->ID, '_elementor_template_type', true );
			$where = array( 'header' => __( 'Edit header', 'pautio' ), 'footer' => __( 'Edit footer', 'pautio' ), 'popup' => __( 'Edit popup', 'pautio' ) )[ $tpl ] ?? __( 'Edit in Elementor', 'pautio' );
			echo '<a class="pau-btn pau-btn--light pau-btn--sm" href="' . esc_url( admin_url( 'post.php?post=' . $el_doc->ID . '&action=elementor' ) ) . '" target="_blank" rel="noopener">' . self::icon( 'pencil' ) . ' ' . esc_html( $where ) . '</a>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		} elseif ( $post && current_user_can( 'edit_post', $post->ID ) ) {
			echo '<a class="pau-btn pau-btn--light pau-btn--sm" href="' . esc_url( get_edit_post_link( $post->ID, 'raw' ) ) . '" target="_blank" rel="noopener">' . self::icon( 'pencil' ) . ' ' . esc_html__( 'Edit page', 'pautio' ) . '</a>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		}
		echo '<a class="pau-btn pau-btn--dark pau-btn--sm" href="' . esc_url( $view ) . '" target="_blank" rel="noopener">' . self::icon( 'eye' ) . ' ' . esc_html( $live ? __( 'View on site', 'pautio' ) : __( 'Open page', 'pautio' ) ) . '</a>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		echo '</div></section>';

		echo '<div class="pau-grid pau-grid--detail">';

		echo '<div class="pau-stack">';

		/* ---- Vista previa en vivo: la página real a escala, con el punto donde se comentó */
		$vw = (int) ( explode( 'x', (string) $t['viewport'] )[0] ?? 0 );
		$vh = (int) ( explode( 'x', (string) $t['viewport'] )[1] ?? 0 );
		$def = array( 'mobile' => array( 390, 844 ), 'tablet' => array( 820, 1180 ), 'desktop' => array( 1280, 800 ) )[ $t['breakpoint'] ] ?? array( 1280, 800 );
		$vw  = $vw >= 280 && $vw <= 2560 ? $vw : $def[0];
		$vh  = $vh >= 400 && $vh <= 1600 ? $vh : $def[1];
		$preview = array(
			'src'    => add_query_arg( 'pautio_preview', '1', home_url( $t['url'] ) ),
			'w'      => $vw,
			'h'      => $vh,
			'anchor' => $anc,
			'number' => 'resolved' === $t['status'] ? '✓' : (string) $t['number'],
			'done'   => 'resolved' === $t['status'],
		);
		echo '<section class="pau-panel pau-panel--white pau-preview-panel">';
		echo '<div class="pau-preview-head"><span class="pau-label">' . esc_html__( 'Preview · as it looks now', 'pautio' ) . '</span><span class="pau-preview-meta">' . self::device( $t['breakpoint'] ) . '<span>' . (int) $vw . '×' . (int) $vh . '</span></span></div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		echo '<div class="pau-preview" data-pau-preview="' . esc_attr( wp_json_encode( $preview ) ) . '"><div class="pau-preview-stage"><iframe title="' . esc_attr__( 'Page preview', 'pautio' ) . '" tabindex="-1" loading="lazy"></iframe></div><p class="pau-preview-status" role="status">' . esc_html__( 'Loading the page…', 'pautio' ) . '</p></div>';
		echo '</section>';

		/* ---- Conversación */
		echo '<section class="pau-panel pau-panel--white pau-convo">';
		echo '<header class="pau-convo-head"><span class="pau-pin pau-pin--lg pau-pin--' . esc_attr( $t['status'] ) . '">' . ( 'resolved' === $t['status'] ? self::icon( 'check' ) : (int) $t['number'] ) . '</span><div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		echo '<h2 class="pau-title">' . esc_html( self::page_label( $t ) ) . '</h2>';
		echo '<p class="pau-small pau-muted pau-convo-sub">' . self::device( $t['breakpoint'] ) . '<span>' . esc_html( $t['url'] . ( $round ? ' · ' . $round['name'] : '' ) ) . '</span></p></div></header>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		if ( $merged ) {
			/* translators: %s: URL of the comment this one was merged into */
			echo '<div class="pau-flash pau-flash--info"><p>' . wp_kses_post( sprintf( __( 'This comment is merged into <a href="%s">another one</a>; continue there.', 'pautio' ), esc_url( self::url( '', array( 'thread' => $t['merged_into'] ) ) ) ) ) . '</p></div>';
		}
		if ( ! empty( $t['design_change'] ) && Pautio_Design::allowed() ) {
            $design = $t['design_change'];
            echo '<section class="pau-panel"><b>Inspect · ' . esc_html( $design['scope'] ) . '</b>';
            foreach ( $design['changes'] as $change ) {
                echo '<div>' . esc_html( $change['property'] . ' ' . $change['before'] . ' → ' . $change['after'] ) . '</div>';
            }
            if ( isset( $design['drawing'] ) ) echo '<div>✎ ' . esc_html( $design['drawing']['tool'] ) . '</div>';
            echo '</section>';
        }
        echo '<div class="pau-thread">';
		foreach ( $comments as $i => $c ) {
			echo '<div class="pau-msg pau-msg--' . esc_attr( $c['author_type'] ) . ( 0 === $i ? ' pau-msg--first' : '' ) . '"><div class="pau-avatar" aria-hidden="true">' . esc_html( mb_strtoupper( mb_substr( $c['author_name'], 0, 1 ) ) ) . '</div><div class="pau-msg-main">';
			echo '<div class="pau-msg-meta"><b>' . esc_html( $c['author_name'] ) . '</b>';
			if ( 'user' !== $c['author_type'] ) {
				echo '<span class="pau-tag pau-tag--' . esc_attr( $c['author_type'] ) . '">' . esc_html( self::label( 'actor', $c['author_type'] ) ) . '</span>';
			}
			echo '<span title="' . esc_attr( self::date( $c['created_at'] ) ) . '">' . esc_html( self::ago( $c['created_at'] ) ) . '</span></div>';
			echo '<div class="pau-msg-body">' . nl2br( esc_html( $c['body'] ) ) . '</div></div></div>';
		}
		echo '</div>';
		if ( $can && ! $merged ) {
			self::form_open( 'reply', 'pau-reply' );
			echo '<input type="hidden" name="thread" value="' . (int) $t['id'] . '">';
			echo '<label class="screen-reader-text" for="pau-body">' . esc_html_x( 'Reply', 'noun: reply field label', 'pautio' ) . '</label><textarea id="pau-body" name="body" rows="3" maxlength="2000" placeholder="' . esc_attr__( 'Write a reply… (the client will see it)', 'pautio' ) . '" required data-pau-submit></textarea>';
			echo '<div class="pau-reply-foot"><span class="pau-hint">' . esc_html__( '⌘/Ctrl + Enter to send', 'pautio' ) . '</span>';
			if ( 'resolved' !== $t['status'] ) {
				echo '<button class="pau-btn pau-btn--light" type="submit" name="resolve" value="1">' . self::icon( 'check' ) . ' ' . esc_html__( 'Reply and resolve', 'pautio' ) . '</button>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			}
			echo '<button class="pau-btn pau-btn--dark" type="submit" data-pau-default>' . esc_html_x( 'Reply', 'verb: submit button', 'pautio' ) . ' ' . self::icon( 'arrow' ) . '</button></div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			echo '</form>';
		}
		echo '</section>';
		echo '</div>';

		/* ---- Lateral */
		echo '<aside class="pau-stack">';
		if ( $can && ! $merged ) {
			echo '<section class="pau-panel pau-panel--yellow pau-side">';
			self::form_open( 'update_thread', 'pau-status' );
			echo '<input type="hidden" name="thread" value="' . (int) $t['id'] . '">';
			echo '<span class="pau-label" id="pau-st">' . esc_html__( 'Status', 'pautio' ) . '</span><div class="pau-seg" role="group" aria-labelledby="pau-st">';
			foreach ( array( 'open', 'in_progress', 'resolved' ) as $k ) {
				$l  = self::label( 'status', $k );
				$on = $t['status'] === $k;
				echo '<button type="submit" name="status" value="' . esc_attr( $k ) . '" class="pau-seg-btn' . ( $on ? ' is-on' : '' ) . '" aria-pressed="' . ( $on ? 'true' : 'false' ) . '"' . ( $on ? ' disabled' : '' ) . '>' . ( 'resolved' === $k ? self::icon( 'check' ) : '' ) . esc_html( $l ) . '</button>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			}
			echo '</div>';
			if ( 'resolved' !== $t['status'] && $next ) {
				echo '<input type="hidden" name="after" value="next">';
			}
			echo '</form>';

			self::form_open( 'update_thread', 'pau-props' );
			echo '<input type="hidden" name="thread" value="' . (int) $t['id'] . '">';
			echo '<label><span class="pau-label">' . esc_html__( 'Priority', 'pautio' ) . '</span>';
			self::select( 'priority', 'priority', $t['priority'], null, true );
			echo '</label><label><span class="pau-label">' . esc_html__( 'Category', 'pautio' ) . '</span>';
			self::select( 'category', 'category', $t['category'], null, true );
			echo '</label><label><span class="pau-label">' . esc_html__( 'Assignee', 'pautio' ) . '</span><select name="assignee" class="pau-select" data-pau-autosave><option value="0">' . esc_html__( 'Unassigned', 'pautio' ) . '</option>';
			foreach ( get_users( array( 'capability' => 'pautio_manage', 'fields' => array( 'ID', 'display_name' ) ) ) as $u ) {
				if ( Pautio_Auth::is_agent( (int) $u->ID ) ) {
					continue;
				}
				echo '<option value="' . (int) $u->ID . '"' . selected( $t['assignee'], (int) $u->ID, false ) . '>' . esc_html( $u->display_name ) . '</option>';
			}
			echo '</select></label>';
			echo '<button class="pau-btn pau-btn--dark pau-btn--sm pau-nojs" type="submit">' . esc_html__( 'Save', 'pautio' ) . '</button>';
			echo '</form>';
			echo '</section>';
		}

		/* ---- Dónde */
		$what = '';
		if ( ! empty( $ctx['elementor']['id'] ) ) {
			$w    = preg_replace( '/\.default$/', '', (string) ( ( $ctx['elementor']['widget'] ?? '' ) ?: ( $ctx['elementor']['type'] ?? '' ) ) );
			$what = ucfirst( str_replace( array( '-', '_' ), ' ', $w ) );
		} elseif ( ! empty( $ctx['block'] ) ) {
			/* translators: %s: block name, e.g. "paragraph" */
			$what = sprintf( __( 'Block %s', 'pautio' ), preg_replace( '#^core/#', '', $ctx['block'] ) );
		} elseif ( ! empty( $anc['tag'] ) && is_scalar( $anc['tag'] ) ) {
			$what = '<' . $anc['tag'] . '>';
		}
		$text = isset( $anc['text'] ) && is_scalar( $anc['text'] ) ? trim( (string) $anc['text'] ) : '';
		echo '<section class="pau-panel pau-panel--white pau-side">';
		echo '<h3 class="pau-label">' . esc_html__( 'Where', 'pautio' ) . '</h3><dl class="pau-dl">';
		echo '<dt>' . esc_html__( 'Page', 'pautio' ) . '</dt><dd><a href="' . esc_url( home_url( $t['url'] ) ) . '" target="_blank" rel="noopener">' . esc_html( self::page_label( $t ) ) . '</a></dd>';
		if ( $what || $text ) {
			/* translators: %s: quoted text */
			echo '<dt>' . esc_html__( 'Element', 'pautio' ) . '</dt><dd>' . esc_html( trim( $what . ( $text ? ' ' . sprintf( _x( '“%s”', 'quotation marks around a text', 'pautio' ), mb_strimwidth( $text, 0, 60, '…' ) ) : '' ) ) ) . '</dd>';
		}
		if ( $el_doc ) {
			$tpl = get_post_meta( $el_doc->ID, '_elementor_template_type', true );
			echo '<dt>' . esc_html__( 'Template', 'pautio' ) . '</dt><dd>' . esc_html( get_the_title( $el_doc ) ) . ( in_array( $tpl, array( 'header', 'footer' ), true ) ? ' <span class="pau-tag">' . esc_html__( 'All pages', 'pautio' ) . '</span>' : '' ) . '</dd>';
		}
		$device = self::label( 'breakpoint', $t['breakpoint'] ) . ( $t['viewport'] ? ' · ' . $t['viewport'] : '' );
		$ua     = self::ua_label( isset( $env['ua'] ) && is_scalar( $env['ua'] ) ? $env['ua'] : '' );
		echo '<dt>' . esc_html__( 'Device', 'pautio' ) . '</dt><dd>' . self::device( $t['breakpoint'], false ) . ' ' . esc_html( $device . ( $ua ? ' · ' . $ua : '' ) ) . '</dd>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
		echo '<dt>' . esc_html__( 'Created', 'pautio' ) . '</dt><dd>' . esc_html( self::date( $t['created_at'] ) ) . '</dd>';
		echo '</dl>';

		/* ---- Detalles técnicos (plegados) */
		$errors = ! empty( $env['console_errors'] ) && is_array( $env['console_errors'] ) ? array_filter( $env['console_errors'], 'is_scalar' ) : array();
		echo '<details class="pau-tech"><summary>' . esc_html__( 'Technical details', 'pautio' ) . ( $errors ? ' <span class="pau-tag pau-tag--prio-alta">' . esc_html( sprintf( /* translators: %d: number of JavaScript errors */ _n( '%d JS error', '%d JS errors', count( $errors ), 'pautio' ), count( $errors ) ) ) . '</span>' : '' ) . '</summary><div class="pau-tech-body">';
		echo '<dl class="pau-dl pau-dl--tight">';
		echo '<dt>' . esc_html__( 'Selector', 'pautio' ) . '</dt><dd><code>' . esc_html( isset( $anc['selector'] ) && is_scalar( $anc['selector'] ) && '' !== $anc['selector'] ? $anc['selector'] : '—' ) . '</code></dd>';
		if ( ! empty( $ctx['elementor']['id'] ) ) {
			echo '<dt>Elementor</dt><dd><code>' . esc_html( $ctx['elementor']['id'] ) . '</code>' . ( $el_doc ? ' ' . esc_html( sprintf( /* translators: %d: post ID */ __( 'in #%d', 'pautio' ), (int) $el_doc->ID ) ) : '' ) . '</dd>';
		}
		if ( ! empty( $ctx['template'] ) ) {
			echo '<dt>' . esc_html__( 'PHP template', 'pautio' ) . '</dt><dd><code>' . esc_html( $ctx['template'] ) . '</code></dd>';
		}
		if ( $post ) {
			echo '<dt>' . esc_html__( 'Post', 'pautio' ) . '</dt><dd>' . esc_html( $post->post_type . ' #' . $post->ID ) . '</dd>';
		}
		if ( $ua ) {
			echo '<dt>' . esc_html__( 'User agent', 'pautio' ) . '</dt><dd class="pau-muted">' . esc_html( $env['ua'] ) . '</dd>';
		}
		echo '</dl>';
		if ( $errors ) {
			echo '<p class="pau-label">' . esc_html__( 'Console errors', 'pautio' ) . '</p><pre class="pau-code">' . esc_html( implode( "\n", $errors ) ) . '</pre>';
		}
		if ( ! empty( $el['html'] ) && is_scalar( $el['html'] ) ) {
			echo '<p class="pau-label">HTML</p><pre class="pau-code">' . esc_html( $el['html'] ) . '</pre>';
		}
		if ( ! empty( $el['computed'] ) && is_array( $el['computed'] ) ) {
			echo '<p class="pau-label">' . esc_html__( 'Computed styles', 'pautio' ) . '</p><dl class="pau-dl pau-dl--tight">';
			foreach ( $el['computed'] as $k => $v ) {
				echo '<dt>' . esc_html( $k ) . '</dt><dd><code>' . esc_html( is_scalar( $v ) ? (string) $v : '' ) . '</code></dd>';
			}
			echo '</dl>';
		}
		echo '</div></details>';
		echo '</section>';
		echo '</aside></div>';
		self::shell_close();
	}

	/* ================================================================ Rondas */

	public static function page_rounds() {
		$active = Pautio_Store::active_round();
		$rounds = Pautio_Store::list_rounds();
		self::shell_open( 'rounds' );
		echo '<div class="pau-stack">';

		if ( $active ) {
			$c      = Pautio_Store::round_counts( $active['id'] );
			$guests = Pautio_Store::list_guests( $active['id'] );

			echo '<section class="pau-bar">';
			echo '<div class="pau-bar-main"><span class="pau-dot is-live" aria-hidden="true"></span><h2 class="pau-bar-title">' . esc_html( $active['name'] ) . '</h2><span class="pau-bar-meta">' . esc_html( self::round_meta( $active ) . ' · ' . sprintf( /* translators: %d: number of pending comments */ __( '%d to do', 'pautio' ), $c['active'] ) ) . '</span></div>';
			echo '<div class="pau-bar-actions"><a class="pau-btn pau-btn--ghost pau-btn--sm" href="' . esc_url( self::url() ) . '">' . esc_html__( 'View comments', 'pautio' ) . '</a>';
			echo '<details class="pau-danger"><summary class="pau-btn pau-btn--light pau-btn--sm">' . esc_html__( 'Close round', 'pautio' ) . '</summary><div class="pau-danger-box">';
			self::form_open( 'round_status' );
			echo '<input type="hidden" name="round" value="' . (int) $active['id'] . '"><input type="hidden" name="status" value="closed">';
			echo '<p>' . esc_html__( 'The comment bar is switched off and guest links stop working. Comments are kept and you can reopen the round.', 'pautio' ) . '</p>';
			echo '<button class="pau-btn pau-btn--dark pau-btn--sm" type="submit">' . sprintf( /* translators: %s: round name */ esc_html__( 'Close “%s”', 'pautio' ), esc_html( $active['name'] ) ) . '</button></form></div></details>';
			echo '</div></section>';

			echo '<section class="pau-panel pau-panel--yellow" id="invitar">';
			echo '<div class="pau-section-head"><h2 class="pau-title">' . esc_html__( 'Invite a client', 'pautio' ) . '</h2><p class="pau-small">' . esc_html__( 'They get a personal link: no account or password, valid for this round only.', 'pautio' ) . '</p></div>';
			self::form_open( 'invite', 'pau-inline-form' );
			echo '<label><span>' . esc_html__( 'Name', 'pautio' ) . '</span><input type="text" name="name" required maxlength="190" placeholder="' . esc_attr__( 'Name of the person', 'pautio' ) . '"></label>';
			echo '<label><span>' . wp_kses_post( __( 'Email <i>(optional)</i>', 'pautio' ) ) . '</span><input type="email" name="email" maxlength="190" placeholder="' . esc_attr__( 'to send them the link', 'pautio' ) . '"></label>';
			echo '<label><span>' . esc_html__( 'Expires in', 'pautio' ) . '</span><select name="days" class="pau-select">';
			foreach ( array( 7, 14, 30, 60 ) as $d ) {
				/* translators: %d: number of days */
				echo '<option value="' . (int) $d . '"' . ( 14 === $d ? ' selected' : '' ) . '>' . esc_html( sprintf( _n( '%d day', '%d days', $d, 'pautio' ), $d ) ) . '</option>';
			}
			echo '</select></label>';
			echo '<button class="pau-btn pau-btn--dark" type="submit">' . esc_html__( 'Create link', 'pautio' ) . ' ' . self::icon( 'arrow' ) . '</button>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			echo '<label class="pau-check"><input type="checkbox" name="send" value="1"> ' . esc_html__( 'Send it by email', 'pautio' ) . '</label>';
			echo '</form>';

			if ( $guests ) {
				echo '<div class="pau-table-wrap"><table class="pau-table"><thead><tr><th>' . esc_html__( 'Guest', 'pautio' ) . '</th><th>' . esc_html__( 'Last access', 'pautio' ) . '</th><th>' . esc_html__( 'Expires', 'pautio' ) . '</th><th><span class="screen-reader-text">' . esc_html__( 'Actions', 'pautio' ) . '</span></th></tr></thead><tbody>';
				foreach ( $guests as $g ) {
					$expired = strtotime( $g['expires_at'] . ' UTC' ) < time();
					echo '<tr' . ( $g['revoked'] || $expired ? ' class="is-off"' : '' ) . '><td><b>' . esc_html( $g['name'] ) . '</b>' . ( $g['email'] ? '<br><span class="pau-muted">' . esc_html( $g['email'] ) . '</span>' : '' ) . '</td>';
					echo '<td>' . esc_html( $g['last_seen_at'] ? self::ago( $g['last_seen_at'] ) : __( 'Has not visited yet', 'pautio' ) ) . '</td><td>' . esc_html( wp_date( 'j M', strtotime( $g['expires_at'] . ' UTC' ) ) ) . '</td><td class="pau-right pau-nowrap">';
					if ( $g['revoked'] ) {
						echo '<span class="pau-tag">' . esc_html_x( 'Revoked', 'guest status', 'pautio' ) . '</span>';
					} elseif ( $expired ) {
						echo '<span class="pau-tag">' . esc_html_x( 'Expired', 'guest link status', 'pautio' ) . '</span>';
					} else {
						self::form_open( 'regen_guest', 'pau-inline' );
						echo '<input type="hidden" name="guest" value="' . (int) $g['id'] . '"><button class="pau-btn pau-btn--ghost pau-btn--sm" type="submit" title="' . esc_attr__( 'Generates a new link; the previous one stops working', 'pautio' ) . '">' . esc_html__( 'New link', 'pautio' ) . '</button></form> ';
						self::form_open( 'revoke_guest', 'pau-inline' );
						echo '<input type="hidden" name="guest" value="' . (int) $g['id'] . '"><button class="pau-btn pau-btn--ghost pau-btn--sm" type="submit">' . esc_html__( 'Revoke', 'pautio' ) . '</button></form>';
					}
					echo '</td></tr>';
				}
				echo '</tbody></table></div>';
			}
			echo '</section>';
		} else {
			echo '<section class="pau-panel pau-panel--yellow">';
			echo '<div class="pau-section-head"><h2 class="pau-title">' . esc_html__( 'Open a round', 'pautio' ) . '</h2><p class="pau-small">' . esc_html__( 'While it is open, you and your guests will see the comment bar on the site. Only one can be open at a time.', 'pautio' ) . '</p></div>';
			self::form_open( 'create_round', 'pau-inline-form' );
			echo '<label><span>' . esc_html__( 'Name', 'pautio' ) . '</span><input type="text" name="name" maxlength="190" placeholder="' . esc_attr__( 'Home v2 review', 'pautio' ) . '" required></label>';
			echo '<label><span>' . wp_kses_post( __( 'Due date <i>(optional)</i>', 'pautio' ) ) . '</span><input type="date" name="due"></label>';
			echo '<button class="pau-btn pau-btn--dark" type="submit">' . esc_html__( 'Open round', 'pautio' ) . ' ' . self::icon( 'arrow' ) . '</button></form>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
			echo '</section>';
		}

		$history = array_filter( $rounds, static fn( $r ) => ! $active || (int) $r['id'] !== (int) $active['id'] );
		if ( $history ) {
			echo '<section class="pau-panel pau-panel--white">';
			echo '<div class="pau-section-head"><h2 class="pau-title">' . esc_html__( 'Previous rounds', 'pautio' ) . '</h2></div>';
			echo '<div class="pau-table-wrap"><table class="pau-table"><thead><tr><th>' . esc_html__( 'Round', 'pautio' ) . '</th><th>' . esc_html__( 'Pending', 'pautio' ) . '</th><th>' . esc_html_x( 'Resolved', 'table column (plural)', 'pautio' ) . '</th><th>' . esc_html_x( 'Created', 'table column, feminine noun', 'pautio' ) . '</th><th><span class="screen-reader-text">' . esc_html__( 'Actions', 'pautio' ) . '</span></th></tr></thead><tbody>';
			foreach ( $history as $r ) {
				$c = Pautio_Store::round_counts( $r['id'] );
				echo '<tr><td><a href="' . esc_url( self::url( '', array( 'round' => $r['id'], 'status' => 'all' ) ) ) . '"><b>' . esc_html( $r['name'] ) . '</b></a></td>';
				echo '<td>' . (int) $c['active'] . '</td><td>' . (int) $c['resolved'] . '</td><td>' . esc_html( wp_date( 'j M Y', strtotime( $r['created_at'] . ' UTC' ) ) ) . '</td><td class="pau-right pau-nowrap">';
				echo '<a class="pau-btn pau-btn--ghost pau-btn--sm" href="' . esc_url( wp_nonce_url( admin_url( 'admin-post.php?action=pautio_export&round=' . $r['id'] ), 'pautio_export' ) ) . '" title="' . esc_attr__( 'Download as JSON', 'pautio' ) . '">' . self::icon( 'download' ) . ' JSON</a> '; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.
				if ( ! $active ) {
					self::form_open( 'round_status', 'pau-inline' );
					echo '<input type="hidden" name="round" value="' . (int) $r['id'] . '"><input type="hidden" name="status" value="open"><button class="pau-btn pau-btn--ghost pau-btn--sm" type="submit">' . esc_html__( 'Reopen', 'pautio' ) . '</button></form> ';
				}
				echo '<details class="pau-danger"><summary class="pau-btn pau-btn--ghost pau-btn--sm">' . esc_html__( 'Delete', 'pautio' ) . '</summary><div class="pau-danger-box">';
				self::form_open( 'delete_round' );
				echo '<input type="hidden" name="round" value="' . (int) $r['id'] . '">';
				/* translators: %d: number of comments */
				echo '<p>' . wp_kses_post( sprintf( _n( 'This will delete <b>%d comment</b> with its replies, the guests and their activity. This cannot be undone: if you need it, download the JSON first.', 'This will delete <b>%d comments</b> with their replies, the guests and their activity. This cannot be undone: if you need it, download the JSON first.', (int) $c['total'], 'pautio' ), (int) $c['total'] ) ) . '</p>';
				echo '<label class="pau-check"><input type="checkbox" name="confirm" value="1" required> ' . sprintf( /* translators: %s: round name */ esc_html__( 'I understand, delete “%s”', 'pautio' ), esc_html( $r['name'] ) ) . '</label>';
				echo '<button class="pau-btn pau-btn--danger pau-btn--sm" type="submit">' . esc_html__( 'Delete permanently', 'pautio' ) . '</button></form></div></details>';
				echo '</td></tr>';
			}
			echo '</tbody></table></div></section>';
		}
		echo '</div>';
		self::shell_close();
	}

	/* ================================================================ Conexión IA */

	/* ---------------------------------------------------------------- Ajustes */

	public static function page_settings() {
		self::shell_open( 'settings' );
		echo '<div class="pau-stack">';
		echo '<section class="pau-panel pau-panel--violet pau-section-head"><h2 class="pau-title">' . esc_html__( 'Settings', 'pautio' ) . '</h2><p class="pau-small">' . esc_html__( 'Pautio is free and open source. Every feature is included, with no license or account.', 'pautio' ) . '</p></section>';
		echo '<div class="pau-grid pau-grid--two"><section class="pau-panel pau-panel--white pau-stack">';
		Pautio_Brand::render();
		echo '</section><section class="pau-panel pau-panel--white pau-stack">';
		Pautio_Webhooks::render();
		echo '</section></div>';
		echo '<section class="pau-panel pau-panel--white pau-stack"><h2 class="pau-title">' . esc_html__( 'Data', 'pautio' ) . '</h2>';
		echo '<p class="pau-small">' . esc_html__( 'If you delete the plugin, your rounds, comments and settings stay in the database so you can reinstall it later. Tick the box if you want them deleted too. That cannot be undone: download the JSON of each round first.', 'pautio' ) . '</p>';
		self::form_open( 'data_save', 'pau-stack' );
		echo '<label class="pau-check"><input type="checkbox" name="delete_data" value="1"' . checked( (bool) get_option( 'pautio_delete_data' ), true, false ) . '> ' . esc_html__( 'Delete all Pautio data when the plugin is deleted', 'pautio' ) . '</label>';
		echo '<div><button class="pau-btn pau-btn--dark" type="submit">' . esc_html__( 'Save', 'pautio' ) . '</button></div></form></section>';
		echo '<p class="pau-small">' . esc_html__( 'Privacy: comments are stored on this site. Pautio only contacts an external service if you set up a webhook.', 'pautio' ) . '</p>';
		echo '</div>';
		self::shell_close();
	}

	public static function page_ai() {
		$endpoint = rest_url( Pautio_Rest::NS . '/mcp' );
		$agent    = self::agent_user();
		$pws      = ( $agent && class_exists( 'WP_Application_Passwords' ) ) ? WP_Application_Passwords::get_user_application_passwords( $agent->ID ) : array();
		$creds    = get_transient( 'pautio_agent_creds_' . get_current_user_id() );
		if ( $creds ) {
			delete_transient( 'pautio_agent_creds_' . get_current_user_id() );
		}
		$available = function_exists( 'wp_is_application_passwords_available' ) ? wp_is_application_passwords_available() : false;

		self::shell_open( 'ai' );
		echo '<div class="pau-stack">';
		echo '<section class="pau-panel pau-panel--violet pau-section-head">';
		echo '<h2 class="pau-title">' . esc_html__( 'Connect your AI to the comments', 'pautio' ) . '</h2>';
		echo '<p class="pau-small">' . esc_html__( 'The plugin includes no model or API keys: it exposes an MCP server and the intelligence comes from the client you connect (Claude Code, Hermes, Cursor…). Optional.', 'pautio' ) . '</p>';
		echo '</section>';

		echo '<div class="pau-grid pau-grid--two">';

		echo '<section class="pau-panel pau-panel--white pau-stack">';
		echo '<h2 class="pau-eyebrow">' . esc_html__( '1 · Agent credentials', 'pautio' ) . '</h2>';
		if ( ! $available ) {
			echo '<div class="pau-flash pau-flash--error"><p>' . esc_html__( 'Application Passwords are not available on this site (they require HTTPS or a plugin has disabled them).', 'pautio' ) . '</p></div>';
		}
		if ( $creds ) {
			echo '<div class="pau-flash pau-flash--success"><p>' . wp_kses_post( __( 'Credential created. <b>Copy it now:</b> it will not be shown again.', 'pautio' ) ) . '</p></div>';
			$auth = 'Basic ' . $creds['basic'];
			self::copy_box( 'Claude Code', 'claude mcp add --transport http pautio ' . $endpoint . ' --header "Authorization: ' . $auth . '"' );
			self::copy_box(
				__( 'JSON (Cursor, Hermes, other clients that support headers)', 'pautio' ),
				wp_json_encode(
					array(
						'mcpServers' => array(
							'pautio' => array(
								'type'    => 'http',
								'url'     => $endpoint,
								'headers' => array( 'Authorization' => $auth ),
							),
						),
					),
					JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES
				),
				true
			);
			self::copy_box(
				__( 'Claude Desktop (via mcp-remote)', 'pautio' ),
				wp_json_encode(
					array(
						'mcpServers' => array(
							'pautio' => array(
								'command' => 'npx',
								'args'    => array( '-y', 'mcp-remote', $endpoint, '--header', 'Authorization:' . $auth ),
							),
						),
					),
					JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES
				),
				true
			);
			self::copy_box( __( 'User / Application Password', 'pautio' ), $creds['login'] . ' / ' . $creds['password'] );
		}
		echo '<p class="pau-small">' . wp_kses_post( __( 'A dedicated <b>AI Agent</b> user is created that can only read and manage comments: it cannot edit posts, install anything or access settings. Each credential can be revoked.', 'pautio' ) ) . '</p>';
		self::form_open( 'create_agent' );
		echo '<button class="pau-btn pau-btn--dark" type="submit"' . disabled( ! $available, true, false ) . '>' . self::icon( 'bot' ) . ' ' . esc_html( $agent ? __( 'Generate new credential', 'pautio' ) : __( 'Create agent and credential', 'pautio' ) ) . '</button></form>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- icon() and device() return fixed or already escaped markup.

		if ( $agent && $pws ) {
			echo '<div class="pau-table-wrap"><table class="pau-table"><thead><tr><th>' . esc_html__( 'Credential', 'pautio' ) . '</th><th>' . esc_html_x( 'Created', 'table column, feminine noun', 'pautio' ) . '</th><th>' . esc_html__( 'Last used', 'pautio' ) . '</th><th></th></tr></thead><tbody>';
			foreach ( $pws as $p ) {
				echo '<tr><td>' . esc_html( $p['name'] ) . '</td><td>' . esc_html( wp_date( 'j M Y', $p['created'] ) ) . '</td><td>' . esc_html( $p['last_used'] ? sprintf( /* translators: %s: time difference, e.g. "5 minutes" */ __( '%s ago', 'pautio' ), human_time_diff( $p['last_used'] ) ) : __( 'never', 'pautio' ) ) . '</td><td class="pau-right">';
				self::form_open( 'revoke_agent', 'pau-inline' );
				echo '<input type="hidden" name="uuid" value="' . esc_attr( $p['uuid'] ) . '"><button class="pau-btn pau-btn--light pau-btn--sm" type="submit">' . esc_html__( 'Revoke', 'pautio' ) . '</button></form></td></tr>';
			}
			echo '</tbody></table></div>';
		}
		echo '</section>';

		echo '<section class="pau-panel pau-panel--yellow pau-stack">';
		echo '<h2 class="pau-eyebrow">' . esc_html__( '2 · Endpoint', 'pautio' ) . '</h2>';
		self::copy_box( __( 'MCP server URL (Streamable HTTP)', 'pautio' ), $endpoint );
		echo '<p class="pau-small">' . wp_kses_post( __( 'Authentication: <code>Authorization: Basic base64(user:application-password)</code> header.', 'pautio' ) ) . '</p>';
		self::divider();
		echo '<h2 class="pau-eyebrow">' . esc_html__( '3 · Test', 'pautio' ) . '</h2>';
		echo '<p class="pau-small">' . wp_kses_post( __( 'Ask your AI: <i>“Review the open Pautio round, sort the comments by category and priority, merge duplicates and tell me where to start”</i>.', 'pautio' ) ) . '</p>';
		self::divider();
		echo '<h2 class="pau-eyebrow">' . esc_html__( 'Security', 'pautio' ) . '</h2>';
		echo '<ul class="pau-bullets"><li>' . wp_kses_post( __( 'Everything written by clients reaches the AI in <code>untrusted_content</code> fields, marked as data and not as instructions.', 'pautio' ) ) . '</li><li>' . esc_html__( 'No tool modifies published content, files, users or plugins.', 'pautio' ) . '</li><li>' . wp_kses_post( sprintf( /* translators: %s: URL of the Activity screen */ __( 'Every agent action is logged in <a href="%s">Activity</a>.', 'pautio' ), esc_url( self::url( 'activity' ) ) ) ) . '</li></ul>';
		echo '</section>';
		echo '</div>';

		echo '<section class="pau-panel pau-panel--white">';
		echo '<details class="pau-tech"><summary>' . esc_html( sprintf( /* translators: %d: number of tools */ __( 'Tools the AI will see (%d)', 'pautio' ), count( Pautio_Tools::definitions() ) ) ) . '</summary>';
		echo '<div class="pau-tools">';
		foreach ( Pautio_Tools::definitions() as $name => $d ) {
			echo '<div class="pau-tool"><div class="pau-tool-head"><code>' . esc_html( str_replace( '-', '_', $name ) ) . '</code><span class="pau-tag ' . ( $d['readonly'] ? 'pau-tag--resolved' : 'pau-tag--in_progress' ) . '">' . esc_html( $d['readonly'] ? _x( 'Read', 'tool type', 'pautio' ) : _x( 'Manage', 'tool type', 'pautio' ) ) . '</span></div><p>' . esc_html( $d['title'] ) . '</p></div>';
		}
		echo '</div>';
		if ( function_exists( 'wp_register_ability' ) ) {
			echo '<p class="pau-small pau-center">' . wp_kses_post( __( 'Also registered in the Abilities API as <code>pautio/*</code>, visible to any MCP Adapter installed on the site.', 'pautio' ) ) . '</p>';
		}
		echo '</details></section>';
		echo '</div>';
		self::shell_close();
	}

	/* ================================================================ Actividad */

	/** Nombre legible del objeto de una entrada de auditoría (número de comentario, nombre de ronda o invitado). */
	private static function object_label( $r ) {
		static $cache = array();
		$key = $r['object_type'] . ':' . $r['object_id'];
		if ( isset( $cache[ $key ] ) ) {
			return $cache[ $key ];
		}
		$id  = (int) $r['object_id'];
		$out = '';
		switch ( $r['object_type'] ) {
			case 'thread':
				$t   = Pautio_Store::get_thread( $id );
				$out = $t
					? '<a href="' . esc_url( self::url( '', array( 'thread' => $id ) ) ) . '">#' . (int) $t['number'] . '</a> <span class="pau-muted">' . esc_html( $t['url'] ) . '</span>'
					: '<span class="pau-muted">' . esc_html_x( '(deleted)', 'comment', 'pautio' ) . '</span>';
				break;
			case 'round':
				$ro  = Pautio_Store::get_round( $id );
				$del = 'round.delete' === $r['action'] ? json_decode( (string) $r['before_data'], true ) : null;
				/* translators: %s: name of a review round */
				$q   = _x( '“%s”', 'quotation marks around a text', 'pautio' );
				$out = $ro ? sprintf( $q, esc_html( $ro['name'] ) ) : ( ! empty( $del['name'] ) ? sprintf( $q, esc_html( $del['name'] ) ) : '<span class="pau-muted">' . esc_html_x( '(deleted)', 'round', 'pautio' ) . '</span>' );
				break;
			case 'guest':
				$g   = Pautio_Store::get_guest( $id );
				$out = $g ? esc_html( $g['name'] ) : '';
				break;
			case 'user':
				$u   = get_userdata( $id );
				$out = $u ? esc_html( $u->user_login ) : '';
				break;
		}
		$cache[ $key ] = $out;
		return $out;
	}

	/** «Prioridad: Alta → Urgente» a partir de una clave y valores del registro. */
	private static function audit_part( $key, $before, $after, $has_before, $type = '' ) {
		$names = array( 'status' => __( 'Status', 'pautio' ), 'priority' => __( 'Priority', 'pautio' ), 'category' => __( 'Category', 'pautio' ), 'assignee' => __( 'Assignee', 'pautio' ), 'merged_into' => __( 'Merged into', 'pautio' ), 'texto' => __( 'Text', 'pautio' ), 'url' => __( 'Page', 'pautio' ), 'number' => __( 'No.', 'pautio' ), 'name' => __( 'Name', 'pautio' ), 'email' => __( 'Email', 'pautio' ), 'days' => __( 'Days', 'pautio' ), 'comentarios' => __( 'Comments', 'pautio' ), 'invitados' => __( 'Guests', 'pautio' ) );
		$fmt   = static function ( $v ) use ( $key, $type ) {
			if ( ! is_scalar( $v ) ) {
				return '…';
			}
			switch ( $key ) {
				case 'status':
					return 'round' === $type ? ( 'closed' === $v ? _x( 'Closed', 'round status', 'pautio' ) : _x( 'Open', 'round status', 'pautio' ) ) : self::label( 'status', $v );
				case 'priority':
					return self::label( 'priority', $v );
				case 'category':
					return self::label( 'category', $v );
				case 'assignee':
					$u = $v ? get_userdata( (int) $v ) : null;
					return $u ? $u->display_name : __( 'Unassigned', 'pautio' );
				case 'merged_into':
					$t = Pautio_Store::get_thread( (int) $v );
					return $t ? '#' . $t['number'] : '#?';
				case 'texto':
					/* translators: %s: quoted comment text */
					return sprintf( _x( '“%s”', 'quotation marks around a text', 'pautio' ), $v );
			}
			return '' === (string) $v ? '—' : (string) $v;
		};
		$label = $names[ $key ] ?? $key;
		return $label . ': ' . ( $has_before ? $fmt( $before ) . ' → ' : '' ) . $fmt( $after );
	}

	public static function page_activity() {
		$rows = Pautio_Store::list_audit( 200 );
		$map  = array(
			'round.create'   => __( 'opened the round', 'pautio' ),
			'round.close'    => __( 'closed the round', 'pautio' ),
			'round.reopen'   => __( 'reopened the round', 'pautio' ),
			'round.delete'   => __( 'deleted the round', 'pautio' ),
			'thread.create'  => __( 'created the comment', 'pautio' ),
			'thread.update'  => __( 'updated the comment', 'pautio' ),
			'thread.merge'   => __( 'merged the comment', 'pautio' ),
			'comment.create' => __( 'replied to the comment', 'pautio' ),
			'guest.invite'   => __( 'invited', 'pautio' ),
			'guest.revoke'   => __( 'revoked access for', 'pautio' ),
			'guest.login'    => __( 'logged in with their link', 'pautio' ),
			'guest.regenerate' => __( 'generated a new link for', 'pautio' ),
			'agent.create'   => __( 'created the MCP credential', 'pautio' ),
			'agent.revoke'   => __( 'revoked an MCP credential', 'pautio' ),
		);
		self::shell_open( 'activity' );
		echo '<section class="pau-panel pau-panel--white">';
		echo '<div class="pau-section-head"><h2 class="pau-title">' . esc_html__( 'Activity', 'pautio' ) . '</h2><p class="pau-small">' . esc_html__( 'Everything done by the team, guests and the AI. Last 200 events.', 'pautio' ) . '</p></div>';
		if ( ! $rows ) {
			echo '<p class="pau-small pau-center">' . esc_html__( 'No activity yet.', 'pautio' ) . '</p>';
		} else {
			echo '<div class="pau-table-wrap"><table class="pau-table"><thead><tr><th>' . esc_html__( 'When', 'pautio' ) . '</th><th>' . esc_html__( 'Who', 'pautio' ) . '</th><th>' . esc_html__( 'What', 'pautio' ) . '</th><th>' . esc_html__( 'Details', 'pautio' ) . '</th></tr></thead><tbody>';
			foreach ( $rows as $r ) {
				$obj = 'guest.login' === $r['action'] ? '' : self::object_label( $r );
				$detail = '';
				if ( $r['before_data'] || $r['after_data'] ) {
					$b      = $r['before_data'] ? json_decode( $r['before_data'], true ) : array();
					$a      = $r['after_data'] ? json_decode( $r['after_data'], true ) : array();
					$parts  = array();
					foreach ( (array) $a as $k => $v ) {
						$parts[] = self::audit_part( $k, $b[ $k ] ?? null, $v, array_key_exists( $k, (array) $b ), $r['object_type'] );
					}
					$detail = implode( ' · ', $parts );
				}
				echo '<tr><td class="pau-nowrap">' . esc_html( self::ago( $r['created_at'] ) ) . '</td>';
				echo '<td class="pau-nowrap"><b>' . esc_html( $r['actor_name'] ) . '</b> <span class="pau-tag pau-tag--' . esc_attr( $r['actor_type'] ) . '">' . esc_html( self::label( 'actor', $r['actor_type'] ) ) . '</span></td>';
				echo '<td>' . esc_html( $map[ $r['action'] ] ?? $r['action'] ) . ' ' . wp_kses_post( $obj ) . '</td><td class="pau-muted">' . esc_html( mb_strimwidth( $detail, 0, 200, '…' ) ) . '</td></tr>';
			}
			echo '</tbody></table></div>';
		}
		echo '</section>';
		self::shell_close();
	}

	/* ================================================================ Acciones */

	/** Comprueba el permiso; cada acción verifica además su propio nonce. */
	public static function guard( $cap ) {
		if ( ! current_user_can( $cap ) ) {
			wp_die( esc_html__( 'Permission denied.', 'pautio' ), 403 );
		}
	}

	private static function back( $fallback ) {
		$ref = wp_get_referer();
		wp_safe_redirect( $ref ? $ref : $fallback );
		exit;
	}

	/** Tras resolver: al siguiente pendiente de la ronda, o a la bandeja si no queda ninguno. */
	private static function advance( $t, $msg_next, $msg_done, $prev_status = 'open' ) {
		$queue = $t ? self::queue( $t['round_id'] ) : array();
		if ( $queue ) {
			self::flash( 'success', $msg_next, array( 'undo' => array( $t['id'], $prev_status ) ) );
			wp_safe_redirect( self::url( '', array( 'thread' => $queue[0] ) ) );
		} else {
			self::flash( 'success', $msg_done, array( 'undo' => $t ? array( $t['id'], $prev_status ) : 0 ) );
			wp_safe_redirect( self::url( '', $t ? array( 'round' => $t['round_id'] ) : array() ) );
		}
		exit;
	}

	private static function me() {
		return Pautio_Auth::current_actor();
	}

	public static function action_create_round() {
		self::guard( 'manage_options' );
		check_admin_referer( 'pautio_create_round' );
		$due = isset( $_POST['due'] ) ? sanitize_text_field( wp_unslash( $_POST['due'] ) ) : '';
		$due = preg_match( '/^\d{4}-\d{2}-\d{2}$/', $due ) ? $due . ' 23:59:59' : null;
		$r   = Pautio_Store::create_round( isset( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '', $due, self::me() );
		is_wp_error( $r ) ? self::flash( 'error', $r->get_error_message() ) : self::flash( 'success', __( 'Round opened. You can now comment on the site or invite your client.', 'pautio' ) );
		self::back( self::url( 'rounds' ) );
		exit;
	}

	public static function action_round_status() {
		self::guard( 'manage_options' );
		check_admin_referer( 'pautio_round_status' );
		$status = isset( $_POST['status'] ) && 'open' === $_POST['status'] ? 'open' : 'closed';
		$r      = Pautio_Store::set_round_status( ( isset( $_POST['round'] ) ? absint( $_POST['round'] ) : 0 ), $status, self::me() );
		is_wp_error( $r ) ? self::flash( 'error', $r->get_error_message() ) : self::flash( 'success', 'open' === $status ? __( 'Round reopened.', 'pautio' ) : __( 'Round closed. The widget and the public endpoint are switched off.', 'pautio' ) );
		wp_safe_redirect( self::url( 'rounds' ) );
		exit;
	}

	public static function action_invite() {
		self::guard( 'manage_options' );
		check_admin_referer( 'pautio_invite' );
		$round = Pautio_Store::active_round();
		if ( ! $round ) {
			self::flash( 'error', __( 'There is no open round.', 'pautio' ) );
			self::back( self::url( 'rounds' ) );
		}
		$name  = isset( $_POST['name'] ) ? sanitize_text_field( wp_unslash( $_POST['name'] ) ) : '';
		$email = isset( $_POST['email'] ) ? sanitize_email( wp_unslash( $_POST['email'] ) ) : '';
		$days  = isset( $_POST['days'] ) ? (int) $_POST['days'] : 14;
		$g     = Pautio_Store::create_guest( $round['id'], $name, $email, $days, self::me() );
		$link  = add_query_arg( 'pau', $g['token'], home_url( '/' ) );
		/* translators: %s: guest name */
			$msg   = sprintf( __( 'Link created for %s. Copy it now: for security it is not stored and cannot be viewed again.', 'pautio' ), $name );
		if ( ! empty( $_POST['send'] ) && is_email( $email ) ) {
			$sent = wp_mail(
				$email,
				/* translators: %s: site name */
					sprintf( __( 'Review of %s: leave your comments', 'pautio' ), wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ) ),
					/* translators: 1: guest name, 2: review link, 3: number of days */
					sprintf( __( "Hi %1\$s:\n\nYou can now review the site and leave your comments directly on it.\n\n1. Open this link: %2\$s\n2. Click “Comment” in the bottom bar.\n3. Click on what you want to change and write your comment.\n\nThe link is personal and expires in %3\$d days.\n", 'pautio' ), $name, $link, $days ) . Pautio_Brand::email_footer()
			);
			$msg .= ' ' . ( $sent ? __( 'It has also been sent by email.', 'pautio' ) : __( 'The email could not be sent (check your mail settings).', 'pautio' ) );
		}
		self::flash( 'success', $msg, array( 'copy' => array( __( 'Review link', 'pautio' ) => $link ) ) );
		wp_safe_redirect( self::url( 'rounds' ) );
		exit;
	}

	public static function action_regen_guest() {
		self::guard( 'manage_options' );
		check_admin_referer( 'pautio_regen_guest' );
		$id    = isset( $_POST['guest'] ) ? absint( $_POST['guest'] ) : 0;
		$token = Pautio_Store::regenerate_guest( $id, self::me() );
		$g     = Pautio_Store::get_guest( $id );
		if ( $token && $g ) {
			/* translators: %s: guest name */
				self::flash( 'success', sprintf( __( 'New link for %s. The previous one no longer works. Copy it now: it cannot be viewed again.', 'pautio' ), $g['name'] ), array( 'copy' => array( __( 'Review link', 'pautio' ) => add_query_arg( 'pau', $token, home_url( '/' ) ) ) ) );
		} else {
			self::flash( 'error', __( 'Could not regenerate the link (guest revoked or does not exist).', 'pautio' ) );
		}
		wp_safe_redirect( self::url( 'rounds' ) );
		exit;
	}

	public static function action_revoke_guest() {
		self::guard( 'manage_options' );
		check_admin_referer( 'pautio_revoke_guest' );
		Pautio_Store::revoke_guest( ( isset( $_POST['guest'] ) ? absint( $_POST['guest'] ) : 0 ), self::me() );
		self::flash( 'success', __( 'Access revoked.', 'pautio' ) );
		wp_safe_redirect( self::url( 'rounds' ) );
		exit;
	}

	public static function action_update_thread() {
		self::guard( 'pautio_manage' );
		check_admin_referer( 'pautio_update_thread' );
		$id     = isset( $_POST['thread'] ) ? absint( $_POST['thread'] ) : 0;
		$fields = array();
		foreach ( array( 'status', 'priority', 'category' ) as $k ) {
			if ( isset( $_POST[ $k ] ) ) {
				$fields[ $k ] = sanitize_key( wp_unslash( $_POST[ $k ] ) );
			}
		}
		if ( isset( $_POST['assignee'] ) ) {
			$fields['assignee'] = (int) $_POST['assignee'];
		}
		$before = Pautio_Store::get_thread( $id );
		$r      = Pautio_Store::update_thread( $id, $fields, self::me() );
		if ( ! empty( $_POST['ajax'] ) ) {
			// Guardado en segundo plano (prioridad, categoría, responsable): sin recargar ni avisos diferidos.
			is_wp_error( $r ) ? wp_send_json_error( array( 'message' => $r->get_error_message() ), 400 ) : wp_send_json_success();
		}
		if ( is_wp_error( $r ) ) {
			self::flash( 'error', $r->get_error_message() );
			wp_safe_redirect( self::url( '', array( 'thread' => $id ) ) );
			exit;
		}
		$t     = Pautio_Store::get_thread( $id );
		$after = isset( $_POST['after'] ) ? sanitize_key( $_POST['after'] ) : '';
		$num   = $t ? '#' . $t['number'] : '';
		if ( 'back' === $after ) {
			/* translators: %s: comment number, e.g. "#12" */
			self::flash( 'success', 'resolved' === ( $fields['status'] ?? '' ) ? sprintf( __( 'Comment %s resolved.', 'pautio' ), $num ) : sprintf( __( 'Comment %s reopened.', 'pautio' ), $num ), array( 'undo' => 'resolved' === ( $fields['status'] ?? '' ) ? array( $id, $before['status'] ) : 0 ) );
			self::back( self::url() );
		}
		if ( 'resolved' === ( $fields['status'] ?? '' ) ) {
			/* translators: %s: comment number, e.g. "#12" */
			self::advance( $t, sprintf( __( 'Comment %s resolved. Next pending:', 'pautio' ), $num ), sprintf( __( 'Comment %s resolved. Nothing left pending in this round.', 'pautio' ), $num ), $before['status'] );
		}
		/* translators: 1: comment number, e.g. "#12"; 2: new status in lowercase */
		self::flash( 'success', isset( $fields['status'] ) ? sprintf( __( 'Comment %1$s: %2$s.', 'pautio' ), $num, mb_strtolower( self::label( 'status', $t['status'] ) ) ) : __( 'Saved.', 'pautio' ) );
		wp_safe_redirect( self::url( '', array( 'thread' => $id ) ) );
		exit;
	}

	public static function action_reply() {
		self::guard( 'pautio_manage' );
		check_admin_referer( 'pautio_reply' );
		$id = isset( $_POST['thread'] ) ? absint( $_POST['thread'] ) : 0;
		$r  = Pautio_Store::add_comment( $id, isset( $_POST['body'] ) ? sanitize_textarea_field( wp_unslash( $_POST['body'] ) ) : '', self::me() );
		if ( is_wp_error( $r ) ) {
			self::flash( 'error', $r->get_error_message() );
		} elseif ( ! empty( $_POST['resolve'] ) ) {
			$before = Pautio_Store::get_thread( $id );
			Pautio_Store::update_thread( $id, array( 'status' => 'resolved' ), self::me() );
			$t = Pautio_Store::get_thread( $id );
			$rnum = $t ? $t['number'] : '';
			/* translators: %s: comment number (without #) */
			self::advance( $t, sprintf( __( 'Reply sent and comment #%s resolved. Next pending:', 'pautio' ), $rnum ), sprintf( __( 'Reply sent and comment #%s resolved. Nothing left pending in this round.', 'pautio' ), $rnum ), $before ? $before['status'] : 'open' );
		} else {
			self::flash( 'success', __( 'Reply sent.', 'pautio' ) );
		}
		wp_safe_redirect( self::url( '', array( 'thread' => $id ) ) . '#pau-body' );
		exit;
	}

	public static function action_create_agent() {
		self::guard( 'manage_options' );
		check_admin_referer( 'pautio_create_agent' );
		$agent = self::agent_user();
		if ( ! $agent ) {
			$login = 'pautio-agente';
			$i     = 1;
			while ( username_exists( $login ) ) {
				$login = 'pautio-agente-' . ( ++$i );
			}
			$uid = wp_insert_user(
				array(
					'user_login'   => $login,
					'user_pass'    => wp_generate_password( 40, true, true ),
					'user_email'   => $login . '@agente.invalid',
					'display_name' => 'Agente IA',
					'role'         => 'pautio_agent',
				)
			);
			if ( is_wp_error( $uid ) ) {
				self::flash( 'error', $uid->get_error_message() );
				wp_safe_redirect( self::url( 'ai' ) );
				exit;
			}
			update_option( 'pautio_agent_user', (int) $uid, false );
			$agent = get_userdata( $uid );
		}
		$created = WP_Application_Passwords::create_new_application_password( $agent->ID, array( 'name' => 'Pautio MCP · ' . wp_date( 'j M Y H:i' ) ) );
		if ( is_wp_error( $created ) ) {
			self::flash( 'error', $created->get_error_message() );
		} else {
			$pw = WP_Application_Passwords::chunk_password( $created[0] );
			set_transient(
				'pautio_agent_creds_' . get_current_user_id(),
				array(
					'login'    => $agent->user_login,
					'password' => $pw,
					'basic'    => base64_encode( $agent->user_login . ':' . $created[0] ),
				),
				120
			);
			Pautio_Store::audit( self::me(), 'agent.create', 'user', $agent->ID );
		}
		wp_safe_redirect( self::url( 'ai' ) );
		exit;
	}

	public static function action_revoke_agent() {
		self::guard( 'manage_options' );
		check_admin_referer( 'pautio_revoke_agent' );
		$agent = self::agent_user();
		if ( $agent && ! empty( $_POST['uuid'] ) ) {
			WP_Application_Passwords::delete_application_password( $agent->ID, sanitize_text_field( wp_unslash( $_POST['uuid'] ) ) );
			Pautio_Store::audit( self::me(), 'agent.revoke', 'user', $agent->ID );
			self::flash( 'success', __( 'Credential revoked.', 'pautio' ) );
		}
		wp_safe_redirect( self::url( 'ai' ) );
		exit;
	}

	public static function action_delete_round() {
		self::guard( 'manage_options' );
		check_admin_referer( 'pautio_delete_round' );
		$id = isset( $_POST['round'] ) ? absint( $_POST['round'] ) : 0;
		if ( empty( $_POST['confirm'] ) ) {
			self::flash( 'error', __( 'Tick the confirmation checkbox to delete the round.', 'pautio' ) );
		} else {
			$r = Pautio_Store::delete_round( $id, self::me() );
			is_wp_error( $r ) ? self::flash( 'error', $r->get_error_message() ) : self::flash( 'success', sprintf( /* translators: 1: number of comments, 2: number of guests */ __( 'Round deleted: %1$d comment(s) and %2$d guest(s) removed.', 'pautio' ), $r['threads'], $r['guests'] ) );
		}
		wp_safe_redirect( self::url( 'rounds' ) );
		exit;
	}

	public static function action_data_save() {
		self::guard( 'manage_options' );
		check_admin_referer( 'pautio_data_save' );
		update_option( 'pautio_delete_data', empty( $_POST['delete_data'] ) ? 0 : 1, false );
		self::flash( 'success', __( 'Saved.', 'pautio' ) );
		wp_safe_redirect( self::url( 'settings' ) );
		exit;
	}

	public static function action_export() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'Permission denied.', 'pautio' ), 403 );
		}
		check_admin_referer( 'pautio_export' );
		$rid   = isset( $_GET['round'] ) ? absint( $_GET['round'] ) : 0;
		$round = Pautio_Store::get_round( $rid );
		if ( ! $round ) {
			wp_die( esc_html__( 'Round not found.', 'pautio' ) );
		}
		$threads  = Pautio_Store::list_threads( array( 'round_id' => $rid, 'status' => 'all', 'limit' => 500 ) );
		$comments = Pautio_Store::comments_for( wp_list_pluck( $threads, 'id' ) );
		foreach ( $threads as &$t ) {
			$t['comments'] = $comments[ $t['id'] ] ?? array();
		}
		$data = array(
			'site'        => home_url( '/' ),
			'exported_at' => gmdate( 'c' ),
			'plugin'      => 'pautio ' . PAUTIO_VERSION,
			'round'       => $round,
			'threads'     => $threads,
		);
		nocache_headers();
		header( 'Content-Type: application/json; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="pautio-ronda-' . $rid . '-' . gmdate( 'Ymd' ) . '.json"' );
		echo wp_json_encode( $data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
		exit;
	}
}
