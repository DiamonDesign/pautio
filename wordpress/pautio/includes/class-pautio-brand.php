<?php
/**
 * Marca blanca: nombre y logo propios en el widget y en los emails, sin la insignia «Con Pautio».
 */
defined( 'ABSPATH' ) || exit;

class Pautio_Brand {

	const OPT = 'pautio_brand';

	public static function init() {
		add_action( 'admin_post_pautio_brand_save', array( __CLASS__, 'action_save' ) );
	}

	public static function settings() {
		$s = get_option( self::OPT, array() );
		return array_merge( array( 'name' => '', 'logo' => '', 'hide_badge' => false ), is_array( $s ) ? $s : array() );
	}

	/** Lo que recibe el widget: la marca propia o, si no hay, la de Pautio. */
	public static function boot() {
		$out = array( 'name' => 'Pautio', 'logo' => '', 'badge' => true );
		$s = self::settings();
		if ( '' !== trim( (string) $s['name'] ) ) {
			$out['name'] = (string) $s['name'];
		}
		if ( 0 === strpos( (string) $s['logo'], 'https://' ) ) {
			$out['logo'] = (string) $s['logo'];
		}
		$out['badge'] = empty( $s['hide_badge'] );
		return $out;
	}

	/** Pie de los emails a invitados. */
	public static function email_footer() {
		$b = self::boot();
		if ( $b['badge'] ) {
			return "\n--\n" . __( 'Sent with Pautio', 'pautio' );
		}
		return 'Pautio' !== $b['name'] ? "\n--\n" . $b['name'] : '';
	}

	public static function render() {
		$s = self::settings();
		echo '<h2 class="pau-title">' . esc_html__( 'White label', 'pautio' ) . '</h2>';
		echo '<p class="pau-small">' . esc_html__( 'Your client sees your name and logo in the comment bar and in emails, without the Pautio badge.', 'pautio' ) . '</p>';
		Pautio_Admin::form_open( 'brand_save', 'pau-stack' );
		echo '<label><span class="pau-label">' . esc_html__( 'Name', 'pautio' ) . '</span><input type="text" name="name" maxlength="40" value="' . esc_attr( $s['name'] ) . '" placeholder="' . esc_attr__( 'Your agency', 'pautio' ) . '"></label>';
		echo '<label><span class="pau-label">' . esc_html__( 'Logo (https URL, square)', 'pautio' ) . '</span><input type="url" name="logo" maxlength="300" value="' . esc_attr( $s['logo'] ) . '" placeholder="https://…/logo.png"></label>';
		echo '<label class="pau-check"><input type="checkbox" name="hide_badge" value="1"' . checked( ! empty( $s['hide_badge'] ), true, false ) . '> ' . esc_html__( 'Hide "Powered by Pautio"', 'pautio' ) . '</label>';
		echo '<div><button class="pau-btn pau-btn--dark" type="submit">' . esc_html__( 'Save brand', 'pautio' ) . '</button></div></form>';
	}

	public static function action_save() {
		Pautio_Admin::guard( 'manage_options' );
		check_admin_referer( 'pautio_brand_save' );
		$logo = isset( $_POST['logo'] ) ? esc_url_raw( trim( wp_unslash( $_POST['logo'] ) ), array( 'https' ) ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- esc_url_raw() sanitizes it.
		update_option(
			self::OPT,
			array(
				'name'       => isset( $_POST['name'] ) ? mb_substr( sanitize_text_field( wp_unslash( $_POST['name'] ) ), 0, 40 ) : '',
				'logo'       => mb_substr( $logo, 0, 300 ),
				'hide_badge' => ! empty( $_POST['hide_badge'] ),
			),
			false
		);
		Pautio_Admin::flash( 'success', __( 'Brand saved.', 'pautio' ) );
		wp_safe_redirect( Pautio_Admin::page_url( 'settings' ) );
		exit;
	}
}
