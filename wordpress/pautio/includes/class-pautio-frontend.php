<?php
defined( 'ABSPATH' ) || exit;

/**
 * Carga del widget en el frontend.
 * - Sin ronda abierta: no se imprime nada.
 * - Con ronda abierta: marcadores data-pau-* en bloques y un cargador inline mínimo que sólo
 *   descarga el widget si el visitante tiene la cookie de invitado (compatible con caché de página).
 * - Usuarios con pautio_comment: el widget se encola directamente.
 */
class Pautio_Frontend {

	private static $enqueued = false;

	public static function init() {
		add_action( 'template_redirect', array( __CLASS__, 'no_cache' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
		add_action( 'wp_footer', array( __CLASS__, 'footer' ), 1 );
		add_filter( 'render_block', array( __CLASS__, 'mark_block' ), 10, 2 );
		add_action( 'init', array( __CLASS__, 'preview_mode' ), 20 );
		add_action( 'admin_bar_menu', array( __CLASS__, 'admin_bar_switch' ), 90 );
		add_action( 'admin_post_pautio_toggle_bar', array( __CLASS__, 'action_toggle_bar' ) );
	}

	/* ------------------------------------------- Interruptor de la barra (por usuario) */

	/** ¿Ve este usuario del equipo la barra de comentarios en la web? Por defecto sí; cada persona puede ocultarla para ella. */
	public static function bar_enabled( $user_id = 0 ) {
		$user_id = $user_id ? (int) $user_id : get_current_user_id();
		return ! $user_id || '0' !== (string) get_user_meta( $user_id, 'pautio_bar', true );
	}

	/** Nodo en la barra de administración de WordPress: «Comentarios: activados / ocultos». Solo con ronda abierta. */
	public static function admin_bar_switch( $bar ) {
		if ( is_admin() || self::is_preview() || ! is_user_logged_in() || ! current_user_can( 'pautio_comment' ) || ! Pautio_Store::active_round() ) {
			return;
		}
		$on   = self::bar_enabled();
		$back = ( is_ssl() ? 'https://' : 'http://' ) . ( isset( $_SERVER['HTTP_HOST'] ) ? wp_unslash( $_SERVER['HTTP_HOST'] ) : '' ) . ( isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '/' ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Encoded below and validated with wp_validate_redirect() when it comes back.
		$bar->add_node(
			array(
				'id'    => 'pau-bar-switch',
				'title' => '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;background:' . ( $on ? '#2ecc71' : '#8c8f94' ) . '"></span>' . ( $on ? esc_html__( 'Pautio: comments on', 'pautio' ) : esc_html__( 'Pautio: comments hidden', 'pautio' ) ),
				'href'  => wp_nonce_url( add_query_arg( array( 'action' => 'pautio_toggle_bar', 'back' => rawurlencode( $back ) ), admin_url( 'admin-post.php' ) ), 'pautio_toggle_bar' ),
				'meta'  => array( 'title' => $on ? __( 'Hide the comment bar for me (the round stays open for everyone else)', 'pautio' ) : __( 'Show the comment bar', 'pautio' ) ),
			)
		);
	}

	public static function action_toggle_bar() {
		if ( ! is_user_logged_in() || ! current_user_can( 'pautio_comment' ) ) {
			wp_die( esc_html__( 'You do not have permission to do that.', 'pautio' ), 403 );
		}
		check_admin_referer( 'pautio_toggle_bar' );
		update_user_meta( get_current_user_id(), 'pautio_bar', self::bar_enabled() ? '0' : '1' );
		$back = isset( $_GET['back'] ) ? esc_url_raw( rawurldecode( wp_unslash( $_GET['back'] ) ) ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- esc_url_raw() sanitizes it.
		wp_safe_redirect( wp_validate_redirect( $back, home_url( '/' ) ) );
		exit;
	}

	/** Decide si el widget se carga para el usuario actual (el equipo puede ocultarlo; un enlace ?pautio_focus lo fuerza). */
	public static function team_wants_bar() {
		if ( ! is_user_logged_in() || ! current_user_can( 'pautio_comment' ) ) {
			return true;
		}
		return self::bar_enabled() || ! empty( $_GET['pautio_focus'] ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	}

	/** ?pautio_preview=1: la página tal cual la vería un visitante, para la vista previa del panel (sin barra de admin ni widget). */
	public static function is_preview() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return ! empty( $_GET['pautio_preview'] ) && is_user_logged_in() && current_user_can( 'pautio_read' );
	}

	public static function preview_mode() {
		if ( self::is_preview() ) {
			add_filter( 'show_admin_bar', '__return_false' );
			if ( ! defined( 'DONOTCACHEPAGE' ) ) {
				define( 'DONOTCACHEPAGE', true ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- Name shared by the caching plugins.
			}
		}
	}

	private static function active() {
		static $a = null;
		if ( null === $a ) {
			$a = ! is_admin() && ! wp_doing_ajax() && ! ( defined( 'REST_REQUEST' ) && REST_REQUEST ) && ! self::in_builder_preview() && ! self::is_preview() && (bool) Pautio_Store::active_round();
		}
		return $a;
	}

	/** Dentro del editor visual de un constructor o del Customizer el widget estorbaría: no se carga. Ampliable con el filtro pautio_builder_preview_params. */
	private static function in_builder_preview() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		if ( is_customize_preview() ) {
			return true;
		}
		foreach ( apply_filters( 'pautio_builder_preview_params', array(
			'elementor-preview', 'elementor_library', 'bricks', 'et_fb', 'fl_builder', 'ct_builder', 'vc_editable', // Elementor, Bricks, Divi, Beaver, Oxygen, WPBakery.
			'brizy-edit', 'brizy-edit-iframe',                          // Brizy.
			'vcv-editable', 'vcv-action',                               // Visual Composer.
			'pagelayer-iframe', 'pagelayer-live',                       // Pagelayer.
			'siteorigin_panels_live_editor',                            // SiteOrigin.
			'tb-preview', 'dslc',                                       // Themify, Live Composer.
			'breakdance', 'fb-edit', 'tve', 'cs_preview', 'zionbuilder-preview', // Breakdance, Avada, Thrive, Cornerstone, Zion.
		) ) as $k ) {
			if ( isset( $_GET[ $k ] ) ) {
				return true;
			}
		}
		return false;
	}

	public static function no_cache() {
		if ( self::active() && Pautio_Auth::can_comment() ) {
			if ( ! defined( 'DONOTCACHEPAGE' ) ) {
				define( 'DONOTCACHEPAGE', true ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- Name shared by the caching plugins.
			}
			nocache_headers();
			header( 'X-LiteSpeed-Cache-Control: no-cache' );
		}
	}

	public static function mark_block( $html, $block ) {
		if ( '' === trim( (string) $html ) || empty( $block['blockName'] ) || ! self::active() || ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
			return $html;
		}
		$p = new WP_HTML_Tag_Processor( $html );
		if ( $p->next_tag() && null === $p->get_attribute( 'data-pau-block' ) ) {
			$p->set_attribute( 'data-pau-block', $block['blockName'] );
			$post_id = get_the_ID();
			if ( $post_id ) {
				$p->set_attribute( 'data-pau-post', (string) $post_id );
			}
			return $p->get_updated_html();
		}
		return $html;
	}

	private static function page_data() {
		global $template;
		$qid = is_singular() ? get_queried_object_id() : 0;
		return array(
			'rest'    => esc_url_raw( rest_url( Pautio_Rest::NS . '/' ) ),
			'assets'  => PAUTIO_URL . 'assets/',
			'ver'     => PAUTIO_VERSION,
			'i18n'    => Pautio_I18n::js_url(),
			'context' => array(
				'post_id'   => (int) $qid,
				'post_type' => $qid ? get_post_type( $qid ) : '',
				'template'  => $template ? basename( $template ) : '',
				'is_front'  => is_front_page(),
			),
		);
	}

	public static function enqueue() {
		if ( ! self::active() || ! Pautio_Auth::can_comment() || ! self::team_wants_bar() ) {
			return;
		}
		$round = Pautio_Store::active_round();
		$actor = Pautio_Auth::current_actor();
		$boot  = array(
			'round' => array( 'id' => (int) $round['id'], 'name' => $round['name'], 'due_at' => Pautio_Store::iso( $round['due_at'] ) ),
			'actor' => array( 'canInspect' => Pautio_Design::allowed(), 'type' => $actor['type'], 'name' => $actor['name'] ),
			'nonce' => is_user_logged_in() ? wp_create_nonce( 'wp_rest' ) : '',
			'admin' => current_user_can( 'pautio_read' ) ? admin_url( 'admin.php?page=pautio' ) : '',
			'brand' => Pautio_Brand::boot(),
		);
		$deps = array();
		if ( Pautio_I18n::js_url() ) {
			wp_enqueue_script( 'pautio-i18n', Pautio_I18n::js_url(), array(), PAUTIO_VERSION, true );
			$deps[] = 'pautio-i18n';
		}
		wp_enqueue_script( 'pautio-widget', PAUTIO_URL . 'assets/widget.js', $deps, PAUTIO_VERSION, true );
		wp_add_inline_script( 'pautio-widget', 'window.PAUTIO_BOOT=' . wp_json_encode( $boot, JSON_HEX_TAG | JSON_HEX_AMP ) . ';', 'before' );
		self::$enqueued = true;
	}

	public static function footer() {
		if ( ! self::active() ) {
			return;
		}
		$data = wp_json_encode( self::page_data(), JSON_HEX_TAG | JSON_HEX_AMP );
		if ( self::$enqueued ) {
			wp_print_inline_script_tag( "window.PAUTIO_PAGE={$data};", array( 'id' => 'pau-page' ) );
			return;
		}
		// Cargador para invitados (sobrevive a la caché de página: decide en el navegador).
		wp_print_inline_script_tag(
			sprintf(
				"window.PAUTIO_PAGE=%s;(function(){if(document.cookie.indexOf('%s=1')<0)return;function L(u,f){var s=document.createElement('script');s.src=u;if(f)s.onload=s.onerror=f;else s.defer=true;document.body.appendChild(s);}function W(){L(PAUTIO_PAGE.assets+'widget.js?ver='+PAUTIO_PAGE.ver);}if(PAUTIO_PAGE.i18n)L(PAUTIO_PAGE.i18n+'?ver='+PAUTIO_PAGE.ver,W);else W();})();",
				$data,
				esc_js( Pautio_Auth::FLAG_COOKIE )
			),
			array( 'id' => 'pau-page' )
		);
	}
}
