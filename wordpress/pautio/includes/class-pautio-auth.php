<?php
defined( 'ABSPATH' ) || exit;

/**
 * Capacidades, roles, magic links de invitados y actor actual.
 */
class Pautio_Auth {

	// Estos nombres y el parámetro ?pau= no siguen el prefijo pautio_: ya están en navegadores y correos de clientes invitados.
	const COOKIE      = 'pau_guest';
	const FLAG_COOKIE = 'pau_on';

	/** Cuando es true, las acciones se atribuyen al agente IA (vía MCP / abilities). */
	public static $agent_context = false;

	private static $guest = false;

	public static function init() {
		add_action( 'init', array( __CLASS__, 'handle_magic_link' ), 1 );
		// Confinamiento del usuario "Agente IA": su credencial solo sirve para Pautio.
		add_filter( 'rest_pre_dispatch', array( __CLASS__, 'confine_agent_rest' ), 5, 3 );
		add_action( 'wp_authenticate_application_password_errors', array( __CLASS__, 'confine_agent_xmlrpc' ), 10, 2 );
		add_filter( 'wp_authenticate_user', array( __CLASS__, 'block_agent_login' ), 10, 1 );
		add_filter( 'map_meta_cap', array( __CLASS__, 'agent_meta_caps' ), 10, 4 );
	}

	public static function is_agent( $user ) {
		$user = $user instanceof WP_User ? $user : get_userdata( (int) $user );
		return $user && in_array( 'pautio_agent', (array) $user->roles, true );
	}

	/** El agente solo puede usar las rutas REST de Pautio (y la Abilities API / MCP Adapter, que aplican sus propios permisos). */
	public static function confine_agent_rest( $result, $server, $request ) {
		if ( null !== $result || ! is_user_logged_in() || ! self::is_agent( wp_get_current_user() ) ) {
			return $result;
		}
		$route = $request->get_route();
		foreach ( array( '/pautio/v1/', '/wp-abilities/v1/', '/mcp/' ) as $allowed ) {
			if ( 0 === strpos( $route . '/', $allowed ) ) {
				return $result;
			}
		}
		return new WP_Error( 'pautio_agent_confined', 'This credential only grants access to Pautio.', array( 'status' => 403 ) );
	}

	public static function confine_agent_xmlrpc( $error, $user ) {
		if ( defined( 'XMLRPC_REQUEST' ) && XMLRPC_REQUEST && self::is_agent( $user ) ) {
			$error->add( 'pautio_agent_confined', 'This credential only grants access to Pautio.' );
		}
	}

	/** Nadie entra en wp-admin como agente (ni aunque alguien cambie su contraseña). */
	public static function block_agent_login( $user ) {
		if ( $user instanceof WP_User && self::is_agent( $user ) ) {
			return new WP_Error( 'pautio_agent_login', __( 'This user is a Pautio agent and cannot log in.', 'pautio' ) );
		}
		return $user;
	}

	/** El agente no puede editarse a sí mismo (email, contraseña, nuevas credenciales). */
	public static function agent_meta_caps( $caps, $cap, $user_id, $args ) {
		if ( in_array( $cap, array( 'edit_user', 'create_app_password', 'edit_app_password', 'delete_app_password', 'delete_app_passwords', 'list_app_passwords', 'read_app_password' ), true )
			&& isset( $args[0] ) && (int) $args[0] === (int) $user_id && self::is_agent( $user_id ) ) {
			return array( 'do_not_allow' );
		}
		return $caps;
	}

	/** Al desactivar el plugin, las credenciales del agente dejan de funcionar (los filtros de arriba ya no corren). */
	public static function revoke_agent_credentials() {
		$id = (int) get_option( 'pautio_agent_user', 0 );
		if ( $id && class_exists( 'WP_Application_Passwords' ) && self::is_agent( $id ) ) {
			WP_Application_Passwords::delete_all_application_passwords( $id );
		}
	}

	public static function add_roles() {
		$admin = get_role( 'administrator' );
		if ( $admin ) {
			foreach ( array( 'pautio_read', 'pautio_manage', 'pautio_comment' ) as $cap ) {
				$admin->add_cap( $cap );
			}
		}
		remove_role( 'pautio_agent' );
		add_role(
			'pautio_agent',
			__( 'AI agent (Pautio)', 'pautio' ),
			array(
				'read'       => true,
				'pautio_read'   => true,
				'pautio_manage' => true,
			)
		);
		remove_role( 'pautio_reviewer' );
		add_role(
			'pautio_reviewer',
			__( 'Reviewer (Pautio)', 'pautio' ),
			array(
				'read'        => true,
				'pautio_comment' => true,
			)
		);
	}

	/**
	 * ?pau=TOKEN → cookie + redirección limpia (el token no queda en la URL, ni en Referer ni en analítica).
	 */
	public static function handle_magic_link() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended, WordPress.Security.ValidatedSanitizedInput -- The link's secret token is the credential; there is no session to protect yet.
		if ( is_admin() || empty( $_GET['pau'] ) || ! is_string( $_GET['pau'] ) || 'GET' !== ( $_SERVER['REQUEST_METHOD'] ?? 'GET' ) ) {
			return;
		}
		$token = sanitize_text_field( wp_unslash( $_GET['pau'] ) );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended, WordPress.Security.ValidatedSanitizedInput
		if ( ! preg_match( '/^[a-f0-9]{48}$/', $token ) ) {
			return;
		}
		$round = Pautio_Store::active_round();
		$guest = $round ? Pautio_Store::find_guest_by_token( $token ) : null;
		$clean = remove_query_arg( 'pau' );

		if ( $guest && $round && (int) $guest['round_id'] === (int) $round['id'] ) {
			$expires = strtotime( $guest['expires_at'] . ' UTC' );
			self::set_cookie( self::COOKIE, $token, $expires, true );
			self::set_cookie( self::FLAG_COOKIE, '1', $expires, false );
			$recent = $guest['last_seen_at'] && strtotime( $guest['last_seen_at'] . ' UTC' ) > time() - HOUR_IN_SECONDS;
			Pautio_Store::touch_guest( $guest['id'] );
			$recent || Pautio_Store::audit( array( 'type' => 'guest', 'id' => $guest['id'], 'name' => $guest['name'] ), 'guest.login', 'guest', $guest['id'] );
		}
		nocache_headers();
		wp_safe_redirect( $clean );
		exit;
	}

	public static function set_cookie( $name, $value, $expires, $httponly ) {
		if ( headers_sent() ) {
			return;
		}
		setcookie(
			$name,
			$value,
			array(
				'expires'  => $expires,
				'path'     => COOKIEPATH ? COOKIEPATH : '/',
				'domain'   => COOKIE_DOMAIN ? COOKIE_DOMAIN : '',
				'secure'   => is_ssl(),
				'httponly' => $httponly,
				'samesite' => 'Lax',
			)
		);
	}

	public static function clear_guest_cookies() {
		self::set_cookie( self::COOKIE, '', time() - YEAR_IN_SECONDS, true );
		self::set_cookie( self::FLAG_COOKIE, '', time() - YEAR_IN_SECONDS, false );
	}

	/** Invitado válido para la ronda activa, o null. */
	public static function current_guest() {
		if ( false !== self::$guest ) {
			return self::$guest;
		}
		self::$guest = null;
		if ( empty( $_COOKIE[ self::COOKIE ] ) ) {
			return null;
		}
		$round = Pautio_Store::active_round();
		$guest = Pautio_Store::find_guest_by_token( sanitize_text_field( wp_unslash( $_COOKIE[ self::COOKIE ] ) ) );
		if ( $round && $guest && (int) $guest['round_id'] === (int) $round['id'] ) {
			self::$guest = $guest;
		}
		return self::$guest;
	}

	public static function can_comment() {
		if ( ! Pautio_Store::active_round() ) {
			return false;
		}
		if ( is_user_logged_in() && current_user_can( 'pautio_comment' ) ) {
			return true;
		}
		return (bool) self::current_guest();
	}

	public static function current_actor() {
		$user = wp_get_current_user();
		if ( self::$agent_context && $user->ID ) {
			return array( 'type' => 'agent', 'id' => $user->ID, 'name' => $user->display_name ? $user->display_name : $user->user_login );
		}
		if ( $user->ID ) {
			return array( 'type' => 'user', 'id' => $user->ID, 'name' => $user->display_name ? $user->display_name : $user->user_login );
		}
		$guest = self::current_guest();
		if ( $guest ) {
			return array( 'type' => 'guest', 'id' => (int) $guest['id'], 'name' => $guest['name'] ? $guest['name'] : __( 'Client', 'pautio' ) );
		}
		return array( 'type' => 'system', 'id' => 0, 'name' => __( 'System', 'pautio' ) );
	}

	/** Límite de escrituras por actor/IP. */
	public static function rate_limited( $bucket = 'write', $max = 40, $window = 600 ) {
		$actor = self::current_actor();
		// Actor identificado: el límite es suyo, cambie de IP o no. Sin identificar: por IP.
		$ip    = $actor['id'] ? '' : ( isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '' );
		$key   = 'pautio_rl_' . md5( $bucket . '|' . $actor['type'] . '|' . $actor['id'] . '|' . $ip );
		$n     = (int) get_transient( $key );
		if ( $n >= $max ) {
			return true;
		}
		set_transient( $key, $n + 1, $window );
		return false;
	}
}
