<?php
defined( 'ABSPATH' ) || exit;

/**
 * REST /wp-json/pautio/v1
 * - Rutas del widget: solo existen si hay una ronda abierta (si no, 404 real de "ruta no encontrada").
 * - Ruta /mcp: siempre, requiere usuario autenticado (Application Password) con pautio_read.
 */
class Pautio_Rest {

	const NS = 'pautio/v1';

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
		add_filter( 'rest_pre_serve_request', array( 'Pautio_MCP', 'maybe_empty_response' ), 10, 4 );
		add_filter( 'rest_request_before_callbacks', array( 'Pautio_MCP', 'allow_invalid_json' ), 10, 3 );
		add_filter( 'rest_post_dispatch', array( __CLASS__, 'no_store' ), 10, 3 );
	}

	/** Las respuestas dependen de la cookie del invitado: ninguna caché (CDN, plugin de caché de REST) debe guardarlas. */
	public static function no_store( $response, $server, $request ) {
		if ( $response instanceof WP_HTTP_Response && 0 === strpos( $request->get_route(), '/' . self::NS . '/' ) ) {
			$response->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0' );
			$response->header( 'Vary', 'Cookie, Authorization' );
		}
		return $response;
	}

	/**
	 * Solo aceptamos como contexto un post que quien comenta puede ver: evita que un invitado
	 * apunte un comentario a un borrador o a una página privada para que la IA lea su contenido.
	 */
	private static function viewable_post_id( $id ) {
		$id   = (int) $id;
		$post = $id ? get_post( $id ) : null;
		if ( ! $post ) {
			return 0;
		}
		if ( is_user_logged_in() ) {
			return current_user_can( 'read_post', $id ) ? $id : 0;
		}
		if ( 'elementor_library' === $post->post_type ) {
			return 'publish' === $post->post_status ? $id : 0; // Cabeceras, pies y plantillas publicadas.
		}
		return is_post_publicly_viewable( $post ) && '' === $post->post_password ? $id : 0;
	}

	/** Anclaje: solo las claves que usa el widget, con tipos y longitudes acotados. */
	private static function clean_anchor( $a ) {
		if ( ! is_array( $a ) ) {
			return null;
		}
		$str = static fn( $k, $max ) => isset( $a[ $k ] ) && is_scalar( $a[ $k ] ) ? mb_substr( (string) $a[ $k ], 0, $max ) : '';
		$num = static fn( $k ) => isset( $a[ $k ] ) && is_numeric( $a[ $k ] ) ? round( (float) $a[ $k ], 4 ) : 0;
		$out = array(
			'selector' => $str( 'selector', 1000 ),
			'xpath'    => $str( 'xpath', 1000 ),
			'text'     => $str( 'text', 300 ),
			'tag'      => preg_match( '/^[a-z][a-z0-9-]{0,30}$/i', $str( 'tag', 31 ) ) ? strtolower( $str( 'tag', 31 ) ) : '',
			'eid'      => preg_match( '/^[a-z0-9]{1,12}$/i', $str( 'eid', 12 ) ) ? $str( 'eid', 12 ) : '',
			'rx'       => max( 0, min( 1, $num( 'rx' ) ) ),
			'ry'       => max( 0, min( 1, $num( 'ry' ) ) ),
			'abs'      => isset( $a['abs'] ) && is_array( $a['abs'] ) ? array_map( 'floatval', array_intersect_key( array_filter( $a['abs'], 'is_numeric' ), array_flip( array( 'x', 'y', 'dw' ) ) ) ) : array(),
			'bp'       => in_array( $str( 'bp', 10 ), Pautio_Store::BREAKPOINTS, true ) ? $str( 'bp', 10 ) : '',
			'v'        => 1,
		);
		return ( '' === $out['selector'] && '' === $out['xpath'] && '' === $out['eid'] && '' === $out['text'] ) ? null : $out;
	}

	/** Entorno del navegador: forma fija, solo escalares. */
	private static function clean_env( $e ) {
		if ( ! is_array( $e ) ) {
			return null;
		}
		$out = array();
		foreach ( $e as $k => $v ) {
			$k = sanitize_key( (string) $k );
			if ( '' === $k || count( $out ) >= 20 ) {
				continue;
			}
			if ( 'console_errors' === $k ) {
				$out[ $k ] = array_slice( array_values( array_map( static fn( $x ) => mb_substr( (string) $x, 0, 300 ), array_filter( (array) $v, 'is_scalar' ) ) ), 0, 10 );
			} elseif ( is_array( $v ) && count( $v ) <= 4 && count( array_filter( $v, 'is_numeric' ) ) === count( $v ) ) {
				$out[ $k ] = array_map( 'floatval', $v ); // scroll, doc…
			} elseif ( is_scalar( $v ) ) {
				$out[ $k ] = is_string( $v ) ? mb_substr( $v, 0, 400 ) : $v;
			}
		}
		return $out;
	}

	public static function routes() {
		register_rest_route(
			self::NS,
			'/mcp',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( 'Pautio_MCP', 'handle' ),
					'permission_callback' => array( 'Pautio_MCP', 'permission' ),
				),
				array(
					'methods'             => 'GET',
					'callback'            => array( 'Pautio_MCP', 'handle_get' ),
					'permission_callback' => array( 'Pautio_MCP', 'permission' ),
				),
			)
		);

		if ( ! Pautio_Store::active_round() ) {
			return;
		}

		$perm = array( __CLASS__, 'widget_permission' );

		register_rest_route( self::NS, '/integrations', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'integrations' ), 'permission_callback' => array( __CLASS__, 'inspect_permission' ) ) );
		register_rest_route( self::NS, '/integrations/send', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'integrations_send' ), 'permission_callback' => array( __CLASS__, 'inspect_permission' ) ) );
		register_rest_route( self::NS, '/boot', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'boot' ), 'permission_callback' => $perm ) );
		register_rest_route(
			self::NS,
			'/threads',
			array(
				array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'get_threads' ), 'permission_callback' => $perm ),
				array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'create_thread' ), 'permission_callback' => $perm ),
			)
		);
		register_rest_route( self::NS, '/threads/(?P<id>\d+)/comments', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'add_comment' ), 'permission_callback' => $perm ) );
		register_rest_route( self::NS, '/threads/(?P<id>\d+)/status', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'set_status' ), 'permission_callback' => $perm ) );
		register_rest_route(
			self::NS,
			'/guest/logout',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'guest_logout' ),
				'permission_callback' => '__return_true',
			)
		);
	}

	public static function widget_permission( WP_REST_Request $req ) {
		// Cabecera propia: obliga a preflight CORS en peticiones cross-site (defensa CSRF extra a SameSite=Lax).
		if ( '1' !== $req->get_header( 'x-pau' ) || ! Pautio_Auth::can_comment() ) {
			return new WP_Error( 'rest_no_route', __( 'No route was found matching the URL and request method.', 'pautio' ), array( 'status' => 404 ) );
		}
		return true;
	}

    public static function inspect_permission( WP_REST_Request $req ) {
        $permission = self::widget_permission( $req );
        if ( is_wp_error( $permission ) ) return $permission;
        return Pautio_Design::allowed() ? true : new WP_Error( 'pautio_access', 'Inspect', array( 'status' => 403 ) );
    }
    private static function webhook_url() {
        $url = defined( 'PAUTIO_WEBHOOK' ) ? (string) PAUTIO_WEBHOOK : '';
        return 'https' === strtolower( (string) wp_parse_url( $url, PHP_URL_SCHEME ) ) ? $url : '';
    }
    public static function integrations() {
        $round = Pautio_Store::active_round();
        return array( 'mcp' => (bool) get_transient( 'pautio_mcp_recent_' . (int) $round['id'] ), 'webhook' => (bool) self::webhook_url(), 'automatic' => defined( 'PAUTIO_WEBHOOK_AUTO' ) && true === PAUTIO_WEBHOOK_AUTO, 'project' => (int) $round['id'] );
    }
    public static function integrations_send( WP_REST_Request $req ) {
        $page = $req->get_param( 'url' );
        if ( ! is_string( $page ) || '' === trim( $page ) ) return new WP_Error( 'pautio_invalid', 'Invalid page', array( 'status' => 400 ) );
        return self::send_webhook( $page );
    }
    private static function send_webhook( $page, $only = 0 ) {
        $endpoint = self::webhook_url();
        if ( ! $endpoint ) return new WP_Error( 'pautio_webhook', 'Webhook not configured', array( 'status' => 400 ) );
        $round = Pautio_Store::active_round();
        $notes = array(); $offset = 0;
        do {
            $rows = Pautio_Store::list_threads( array( 'round_id' => $round['id'], 'status' => 'open', 'url' => $page, 'limit' => 500, 'offset' => $offset ), $total );
            foreach ( $rows as $thread ) if ( ( ! $only || (int) $only === (int) $thread['id'] ) && ! empty( $thread['design_change'] ) ) $notes[] = self::thread_for_widget( $thread, Pautio_Store::get_comments( $thread['id'] ) );
            $offset += count( $rows );
        } while ( count( $rows ) && $offset < $total );
        $response = wp_safe_remote_post( $endpoint, array( 'timeout' => 4, 'redirection' => 0, 'headers' => array( 'Content-Type' => 'application/json' ), 'body' => wp_json_encode( array( 'source' => 'pautio', 'page' => Pautio_Store::normalize_url( $page ), 'notes' => $notes ) ) ) );
        if ( is_wp_error( $response ) || wp_remote_retrieve_response_code( $response ) < 200 || wp_remote_retrieve_response_code( $response ) >= 300 ) return new WP_Error( 'pautio_webhook_failed', 'Webhook delivery failed', array( 'status' => 502 ) );
        return array( 'count' => count( $notes ) );
    }

	private static function thread_for_widget( $t, $comments ) {
		return array(
			'id'         => $t['id'],
			'number'     => $t['number'],
			'url'        => $t['url'],
			'anchor'     => $t['anchor'],
            'design_change' => Pautio_Design::allowed() ? $t['design_change'] : null,
			'breakpoint' => $t['breakpoint'],
			'status'     => $t['status'],
			'author'     => $t['created_by_name'],
			'created_at' => Pautio_Store::iso( $t['created_at'] ),
			'comments'   => array_map(
				static function ( $c ) {
					return array(
						'id'          => (int) $c['id'],
						'author'      => $c['author_name'],
						'author_type' => $c['author_type'],
						'body'        => $c['body'],
						'created_at'  => Pautio_Store::iso( $c['created_at'] ),
					);
				},
				$comments
			),
		);
	}

	private static function load_active_thread( $id ) {
		$t     = Pautio_Store::get_thread( (int) $id );
		$round = Pautio_Store::active_round();
		if ( ! $t || ! $round || $t['round_id'] !== (int) $round['id'] ) {
			return new WP_Error( 'pautio_not_found', __( 'Comment not found.', 'pautio' ), array( 'status' => 404 ) );
		}
		return $t;
	}

	public static function boot() {
		$round = Pautio_Store::active_round();
		$actor = Pautio_Auth::current_actor();
		return array(
			'round' => array(
				'id'     => (int) $round['id'],
				'name'   => $round['name'],
				'due_at' => Pautio_Store::iso( $round['due_at'] ),
			),
			'actor' => array( 'canInspect' => Pautio_Design::allowed(), 'type' => $actor['type'], 'name' => $actor['name'] ),
			'brand' => Pautio_Brand::boot(),
		);
	}

	public static function get_threads( WP_REST_Request $req ) {
		$round   = Pautio_Store::active_round();
		$url     = Pautio_Store::normalize_url( (string) $req->get_param( 'url' ) );
		$threads = Pautio_Store::list_threads(
			array(
				'round_id' => $round['id'],
				'url'      => $url,
				'status'   => array( 'open', 'in_progress', 'resolved' ),
				'limit'    => 300,
			)
		);
		// Comentarios sobre cabecera o pie de Elementor: esas plantillas salen en todas las páginas.
		$seen = array_flip( wp_list_pluck( $threads, 'id' ) );
		foreach ( Pautio_Store::global_threads( $round['id'] ) as $g ) {
			if ( ! isset( $seen[ $g['id'] ] ) ) {
				$threads[] = $g;
			}
		}
		$comments = Pautio_Store::comments_for( wp_list_pluck( $threads, 'id' ) );
		$out      = array();
		foreach ( $threads as $t ) {
			$item           = self::thread_for_widget( $t, $comments[ $t['id'] ] ?? array() );
			$item['global'] = ! empty( $t['wp_context']['elementor']['doc_type'] ) && in_array( $t['wp_context']['elementor']['doc_type'], array( 'header', 'footer' ), true );
			$out[]          = $item;
		}
		return array(
			'threads'     => $out,
			'other_pages' => Pautio_Store::other_pages_count( $round['id'], $url ),
		);
	}

	private static function clean_json( $value, $max_bytes ) {
		if ( ! is_array( $value ) ) {
			return null;
		}
		$json = wp_json_encode( $value );
		if ( ! $json || strlen( $json ) > $max_bytes ) {
			return null;
		}
		// Normaliza: sólo escalares/arrays, cadenas sin etiquetas peligrosas al renderizar (se escapan siempre al mostrar).
		return json_decode( $json, true );
	}

	public static function create_thread( WP_REST_Request $req ) {
		if ( '' !== (string) $req->get_param( 'website' ) ) {
			return new WP_Error( 'pautio_spam', __( 'Rejected.', 'pautio' ), array( 'status' => 400 ) );
		}
		if ( Pautio_Auth::rate_limited( 'thread', 40, 600 ) ) {
			return new WP_Error( 'pautio_rate', __( 'Too many comments in a row. Please wait a few minutes.', 'pautio' ), array( 'status' => 429 ) );
		}
		$body = (string) $req->get_param( 'body' );
		if ( '' === trim( $body ) ) {
			return new WP_Error( 'pautio_empty', __( 'Write a comment.', 'pautio' ), array( 'status' => 400 ) );
		}
		$design = $req->get_param( 'design_change' );
        if ( null !== $design ) {
            if ( ! Pautio_Design::allowed() ) return new WP_Error( 'pautio_access', 'Inspect', array( 'status' => 403 ) );
            if ( ! Pautio_Design::valid( $design ) ) return new WP_Error( 'pautio_invalid', 'Invalid proposal', array( 'status' => 400 ) );
        }
        $anchor = self::clean_anchor( self::clean_json( $req->get_param( 'anchor' ), 4000 ) );
		if ( ! $anchor ) {
			return new WP_Error( 'pautio_anchor', __( 'The anchor is missing.', 'pautio' ), array( 'status' => 400 ) );
		}

		$context = self::clean_json( $req->get_param( 'context' ), 2000 );
		$post_id = self::viewable_post_id( $context['post_id'] ?? 0 );
		$wp_ctx = array(
			'post_id'   => $post_id,
			'post_type' => $post_id ? get_post_type( $post_id ) : sanitize_key( $context['post_type'] ?? '' ),
			'template'  => sanitize_text_field( $context['template'] ?? '' ),
			'block'     => sanitize_text_field( $context['block'] ?? '' ),
			'is_front'  => ! empty( $context['is_front'] ),
		);
		if ( ! empty( $context['elementor'] ) && is_array( $context['elementor'] ) ) {
			$e   = $context['elementor'];
			$eid = isset( $e['id'] ) && preg_match( '/^[a-z0-9]{1,12}$/i', (string) $e['id'] ) ? (string) $e['id'] : '';
			$doc = self::viewable_post_id( $e['doc'] ?? 0 );
			// El tipo de documento (cabecera/pie → visible en todas las páginas) lo decide el servidor, no el cliente.
			$doc_type = $doc ? sanitize_key( (string) get_post_meta( $doc, '_elementor_template_type', true ) ) : '';
			if ( $eid ) {
				$wp_ctx['elementor'] = array(
					'id'       => $eid,
					'type'     => sanitize_key( $e['type'] ?? '' ),
					'widget'   => mb_substr( sanitize_text_field( $e['widget'] ?? '' ), 0, 80 ),
					'doc'      => $doc,
					'doc_type' => $doc_type,
				);
			}
		}

		$element = self::clean_json( $req->get_param( 'element' ), 12000 );
		if ( $element ) {
			$element = array(
				'html'     => isset( $element['html'] ) && is_scalar( $element['html'] ) ? mb_substr( (string) $element['html'], 0, 4000 ) : '',
				'computed' => isset( $element['computed'] ) && is_array( $element['computed'] ) ? array_map( static fn( $v ) => is_scalar( $v ) ? mb_substr( (string) $v, 0, 200 ) : '', array_slice( $element['computed'], 0, 30, true ) ) : array(),
				'rect'     => isset( $element['rect'] ) && is_array( $element['rect'] ) ? array_map( 'floatval', array_filter( array_slice( $element['rect'], 0, 6, true ), 'is_numeric' ) ) : array(),
			);
		}

		$round = Pautio_Store::active_round();
		$id    = Pautio_Store::create_thread(
			array(
				'round_id'   => $round['id'],
				'url'        => (string) $req->get_param( 'url' ),
				'page_title' => (string) $req->get_param( 'page_title' ),
				'anchor'     => $anchor,
                'design_change' => $design,
                'request_id' => $req->get_param( 'request_id' ),
				'breakpoint' => (string) $req->get_param( 'breakpoint' ),
				'viewport'   => (string) $req->get_param( 'viewport' ),
				'post_id'    => $post_id,
				'wp_context' => $wp_ctx,
				'element'    => $element,
				'env'        => self::clean_env( self::clean_json( $req->get_param( 'env' ), 8000 ) ),
			),
			$body,
			Pautio_Auth::current_actor()
		);
		if ( is_wp_error( $id ) ) {
			return $id;
		}
		$t = Pautio_Store::get_thread( $id );
        if ( $design && defined( 'PAUTIO_WEBHOOK_AUTO' ) && true === PAUTIO_WEBHOOK_AUTO && self::webhook_url() ) self::send_webhook( $t['url'], $id );
		return self::thread_for_widget( $t, Pautio_Store::get_comments( $id ) );
	}

	public static function add_comment( WP_REST_Request $req ) {
		$t = self::load_active_thread( $req['id'] );
		if ( is_wp_error( $t ) ) {
			return $t;
		}
		if ( Pautio_Auth::rate_limited( 'comment', 60, 600 ) ) {
			return new WP_Error( 'pautio_rate', __( 'Too many comments in a row.', 'pautio' ), array( 'status' => 429 ) );
		}
		$r = Pautio_Store::add_comment( $t['id'], (string) $req->get_param( 'body' ), Pautio_Auth::current_actor() );
		if ( is_wp_error( $r ) ) {
			$r->add_data( array( 'status' => 400 ) );
			return $r;
		}
		return self::thread_for_widget( Pautio_Store::get_thread( $t['id'] ), Pautio_Store::get_comments( $t['id'] ) );
	}

	public static function set_status( WP_REST_Request $req ) {
		$t = self::load_active_thread( $req['id'] );
		if ( is_wp_error( $t ) ) {
			return $t;
		}
		$status = (string) $req->get_param( 'status' );
		if ( ! in_array( $status, array( 'open', 'resolved' ), true ) ) {
			return new WP_Error( 'pautio_invalid', __( 'Invalid status.', 'pautio' ), array( 'status' => 400 ) );
		}
		if ( Pautio_Auth::rate_limited( 'status', 60, 600 ) ) {
			return new WP_Error( 'pautio_rate', __( 'Too many changes in a row.', 'pautio' ), array( 'status' => 429 ) );
		}
		Pautio_Store::update_thread( $t['id'], array( 'status' => $status ), Pautio_Auth::current_actor() );
		return self::thread_for_widget( Pautio_Store::get_thread( $t['id'] ), Pautio_Store::get_comments( $t['id'] ) );
	}

	public static function guest_logout() {
		Pautio_Auth::clear_guest_cookies();
		return array( 'ok' => true );
	}
}
