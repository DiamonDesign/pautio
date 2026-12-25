<?php
/**
 * Avisos por webhook: un POST a tu URL (Slack, Zapier, Make, n8n…) cuando llega un comentario,
 * cambia una ronda, etc.
 */
defined( 'ABSPATH' ) || exit;

class Pautio_Webhooks {

	const OPT = 'pautio_webhook';

	/** Eventos disponibles: código => nombre visible (traducible, por eso es un método y no una constante). */
	public static function events() {
		return array(
			'thread.create'  => __( 'New comment', 'pautio' ),
			'comment.create' => __( 'Reply to a comment', 'pautio' ),
			'round.create'   => __( 'Round opened', 'pautio' ),
			'round.reopen'   => __( 'Round reopened', 'pautio' ),
			'round.close'    => __( 'Round closed', 'pautio' ),
		);
	}

	private static $queue = array();

	public static function init() {
		add_action( 'pautio_event', array( __CLASS__, 'queue' ), 10, 5 );
		add_action( 'shutdown', array( __CLASS__, 'flush' ) );
		add_action( 'admin_post_pautio_webhook_save', array( __CLASS__, 'action_save' ) );
		add_action( 'admin_post_pautio_webhook_test', array( __CLASS__, 'action_test' ) );
	}

	public static function settings() {
		$s = get_option( self::OPT, array() );
		return array_merge( array( 'url' => '', 'format' => 'json', 'secret' => '', 'events' => array( 'thread.create', 'comment.create', 'round.close' ), 'paused' => false ), is_array( $s ) ? $s : array() );
	}

	private static function ready( $s ) {
		return empty( $s['paused'] ) && '' !== $s['url'] && 0 === strpos( $s['url'], 'https://' );
	}

	/** Recoge el evento; el envío se hace al final de la petición, cuando ya está todo guardado. */
	public static function queue( $actor, $action, $object_type, $object_id, $after ) {
		$s = self::settings();
		if ( ! isset( self::events()[ $action ] ) || ! in_array( $action, (array) $s['events'], true ) || ! self::ready( $s ) ) {
			return;
		}
		self::$queue[] = array( $actor, $action, $object_type, (int) $object_id, $after );
	}

	public static function flush() {
		if ( ! self::$queue ) {
			return;
		}
		$s     = self::settings();
		$queue = self::$queue;
		self::$queue = array();
		foreach ( array_slice( $queue, 0, 10 ) as $e ) {
			self::send( $s, self::payload( $e[0], $e[1], $e[2], $e[3], $e[4] ), false );
		}
	}

	/** Contenido del aviso. Nunca incluye emails de invitados ni datos técnicos del navegador. */
	public static function payload( $actor, $action, $object_type, $id, $after ) {
		$p = array(
			'event' => $action,
			'site'  => wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ),
			'actor' => array( 'type' => $actor['type'] ?? 'system', 'name' => $actor['name'] ?? '' ),
			'at'    => gmdate( 'c' ),
		);
		if ( 'round' === $object_type ) {
			$r = Pautio_Store::get_round( $id );
			$p['round'] = array( 'id' => $id, 'name' => $r ? $r['name'] : ( is_array( $after ) && isset( $after['name'] ) ? $after['name'] : '' ) );
			$p['url']   = admin_url( 'admin.php?page=pautio-rounds' );
			return $p;
		}
		$t = Pautio_Store::get_thread( $id );
		if ( $t ) {
			$r = Pautio_Store::get_round( $t['round_id'] );
			$c = Pautio_Store::get_comments( $id );
			$last = $c ? end( $c ) : null;
			$p['round']  = array( 'id' => (int) $t['round_id'], 'name' => $r ? $r['name'] : '' );
			$p['thread'] = array( 'id' => $id, 'number' => (int) $t['number'], 'page' => $t['url'], 'status' => $t['status'] );
			$p['text']   = $last ? mb_substr( (string) $last['body'], 0, 300 ) : '';
			$p['url']    = admin_url( 'admin.php?page=pautio&thread=' . $id );
		}
		return $p;
	}

	private static function slack_text( $p ) {
		$esc  = static fn( $v ) => str_replace( array( '&', '<', '>' ), array( '&amp;', '&lt;', '&gt;' ), (string) $v );
		$who  = $esc( $p['actor']['name'] ?: __( 'Someone', 'pautio' ) );
		$where = isset( $p['round']['name'] ) ? ' · ' . $esc( $p['round']['name'] ) : '';
		$evs  = self::events();
		$what = $evs[ $p['event'] ] ?? $p['event'];
		if ( isset( $p['thread'] ) ) {
			$what .= ' #' . (int) $p['thread']['number'];
		}
		$t = '*' . $esc( $what ) . '*' . $where . ' — ' . $who;
		if ( ! empty( $p['text'] ) ) {
			$t .= "\n>" . $esc( str_replace( "\n", ' ', $p['text'] ) );
		}
		return $t . ( ! empty( $p['url'] ) ? "\n<" . $p['url'] . '|' . $esc( __( 'Open in Pautio', 'pautio' ) ) . '>' : '' );
	}

	/** Envía el aviso. Con $blocking = true devuelve true o un mensaje de error (para la prueba). */
	public static function send( $s, $payload, $blocking ) {
		$body = 'slack' === $s['format'] ? array( 'text' => self::slack_text( $payload ) ) : $payload;
		$json = wp_json_encode( $body );
		$args = array(
			'timeout'     => 5,
			'redirection' => 0,
			'blocking'    => $blocking,
			'headers'     => array( 'Content-Type' => 'application/json', 'User-Agent' => 'Pautio/' . PAUTIO_VERSION ),
			'body'        => $json,
		);
		if ( 'slack' !== $s['format'] && $s['secret'] ) {
			$args['headers']['X-Pautio-Signature'] = 'sha256=' . hash_hmac( 'sha256', $json, $s['secret'] );
		}
		$res = wp_safe_remote_post( $s['url'], $args ); // Rechaza direcciones internas.
		if ( ! $blocking ) {
			return true;
		}
		if ( is_wp_error( $res ) ) {
			return $res->get_error_message();
		}
		$code = (int) wp_remote_retrieve_response_code( $res );
		return ( $code >= 200 && $code < 300 ) ? true : sprintf( /* translators: %d: HTTP status code */ __( 'The destination responded with code %d.', 'pautio' ), $code );
	}

	public static function render() {
		$s = self::settings();
		echo '<h2 class="pau-title">' . esc_html__( 'Webhook notifications', 'pautio' ) . '</h2>';
		echo '<p class="pau-small">' . esc_html__( 'Get a notification in Slack, Zapier, Make or n8n when a comment arrives. Only the comment text, the round and the link to the inbox are sent, never guest emails.', 'pautio' ) . '</p>';
		if ( ! empty( $s['paused'] ) && '' !== $s['url'] ) {
			echo '<div class="pau-flash pau-flash--warn" role="status"><p>' . esc_html__( 'This webhook is paused: it was not active before the update. Check the URL and save to start sending notifications.', 'pautio' ) . '</p></div>';
		}
		Pautio_Admin::form_open( 'webhook_save', 'pau-stack' );
		echo '<label><span class="pau-label">' . esc_html__( 'Destination URL (https)', 'pautio' ) . '</span><input type="url" name="url" maxlength="500" value="' . esc_attr( $s['url'] ) . '" placeholder="https://hooks.slack.com/services/…"></label>';
		echo '<label><span class="pau-label">' . esc_html__( 'Format', 'pautio' ) . '</span><select name="format" class="pau-select"><option value="json"' . selected( $s['format'], 'json', false ) . '>' . esc_html__( 'JSON (Zapier, Make, n8n…)', 'pautio' ) . '</option><option value="slack"' . selected( $s['format'], 'slack', false ) . '>' . esc_html__( 'Slack message', 'pautio' ) . '</option></select></label>';
		echo '<fieldset class="pau-stack"><span class="pau-label">' . esc_html__( 'Notify about', 'pautio' ) . '</span>';
		foreach ( self::events() as $k => $label ) {
			echo '<label class="pau-check"><input type="checkbox" name="events[]" value="' . esc_attr( $k ) . '"' . checked( in_array( $k, (array) $s['events'], true ), true, false ) . '> ' . esc_html( $label ) . '</label>';
		}
		echo '</fieldset>';
		if ( $s['secret'] ) {
			echo '<p class="pau-small">' . sprintf(
				/* translators: 1: HTTP header name, 2: secret key */
				esc_html__( 'With the JSON format, every delivery carries the %1$s header (HMAC of the body with your secret key) so you can verify it comes from here. Key: %2$s', 'pautio' ),
				'<code>X-Pautio-Signature: sha256=…</code>',
				'<code>' . esc_html( $s['secret'] ) . '</code>'
			) . '</p>';
		}
		echo '<div><button class="pau-btn pau-btn--dark" type="submit">' . esc_html__( 'Save', 'pautio' ) . '</button></div></form>';
		if ( self::ready( $s ) ) {
			Pautio_Admin::form_open( 'webhook_test', 'pau-inline' );
			echo '<button class="pau-btn pau-btn--ghost pau-btn--sm" type="submit">' . esc_html__( 'Send test notification', 'pautio' ) . '</button></form>';
		}
	}

	public static function action_save() {
		Pautio_Admin::guard( 'manage_options' );
		check_admin_referer( 'pautio_webhook_save' );
		$old = self::settings();
		$url = isset( $_POST['url'] ) ? esc_url_raw( trim( wp_unslash( $_POST['url'] ) ), array( 'https' ) ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- esc_url_raw() sanitizes it.
		$ev  = isset( $_POST['events'] ) ? array_values( array_intersect( array_map( 'sanitize_text_field', (array) wp_unslash( $_POST['events'] ) ), array_keys( self::events() ) ) ) : array();
		update_option(
			self::OPT,
			array(
				'url'    => mb_substr( $url, 0, 500 ),
				'format' => isset( $_POST['format'] ) && 'slack' === $_POST['format'] ? 'slack' : 'json',
				'secret' => $old['secret'] ? $old['secret'] : wp_generate_password( 32, false ),
				'events' => $ev,
			),
			false
		);
		Pautio_Admin::flash( 'success', $url ? __( 'Webhook saved.', 'pautio' ) : __( 'Webhook disabled (no URL).', 'pautio' ) );
		wp_safe_redirect( Pautio_Admin::page_url( 'settings' ) );
		exit;
	}

	public static function action_test() {
		Pautio_Admin::guard( 'manage_options' );
		check_admin_referer( 'pautio_webhook_test' );
		$s = self::settings();
		if ( ! self::ready( $s ) ) {
			Pautio_Admin::flash( 'error', __( 'Save an https URL first.', 'pautio' ) );
		} else {
			$r = self::send( $s, array( 'event' => 'test', 'site' => wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ), 'actor' => array( 'type' => 'system', 'name' => 'Pautio' ), 'at' => gmdate( 'c' ), 'text' => __( 'Test notification', 'pautio' ), 'url' => admin_url( 'admin.php?page=pautio' ) ), true );
			true === $r ? Pautio_Admin::flash( 'success', __( 'Test notification sent.', 'pautio' ) ) : Pautio_Admin::flash( 'error', sprintf( /* translators: %s: error message */ __( 'Could not send: %s', 'pautio' ), $r ) );
		}
		wp_safe_redirect( Pautio_Admin::page_url( 'settings' ) );
		exit;
	}
}
