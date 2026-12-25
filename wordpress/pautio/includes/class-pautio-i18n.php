<?php
defined( 'ABSPATH' ) || exit;

/**
 * Traducciones: carga del dominio de texto y diccionario para el JavaScript.
 * El código fuente está en inglés; el castellano (es_*) se sirve desde languages/ y assets/i18n/.
 */
class Pautio_I18n {

	public static function init() {
		add_filter( 'load_textdomain_mofile', array( __CLASS__, 'mofile' ), 10, 2 );
		add_action( 'init', array( __CLASS__, 'load' ), 0 );
	}

	public static function load() {
		// phpcs:ignore PluginCheck.CodeAnalysis.DiscouragedFunctions.load_plugin_textdomainFound -- Needed to load the bundled Spanish translation on the oldest supported versions.
		load_plugin_textdomain( 'pautio', false, dirname( plugin_basename( PAUTIO_FILE ) ) . '/languages' );
	}

	/** Cualquier variante del castellano (es_MX, es_AR...) usa es_ES si no hay fichero propio. */
	public static function mofile( $mofile, $domain ) {
		if ( 'pautio' === $domain && ! file_exists( $mofile ) && preg_match( '/pautio-es_[A-Z]{2}\.mo$/', $mofile ) ) {
			$alt = PAUTIO_DIR . 'languages/pautio-es_ES.mo';
			if ( file_exists( $alt ) ) {
				return $alt;
			}
		}
		return $mofile;
	}

	/** URL del diccionario JS para el idioma activo, o '' si es inglés o no hay traducción. */
	public static function js_url() {
		$lang = strtolower( substr( determine_locale(), 0, 2 ) );
		if ( ! preg_match( '/^[a-z]{2,3}$/', $lang ) || ! file_exists( PAUTIO_DIR . 'assets/i18n/' . $lang . '.js' ) ) {
			return '';
		}
		return PAUTIO_URL . 'assets/i18n/' . $lang . '.js';
	}
}
