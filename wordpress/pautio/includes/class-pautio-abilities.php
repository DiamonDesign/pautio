<?php
defined( 'ABSPATH' ) || exit;

/**
 * Registra las mismas herramientas en la Abilities API (WP 6.9+), para que cualquier
 * MCP Adapter instalado en la web (oficial o de terceros) también las descubra.
 * El servidor MCP propio (Pautio_MCP) no depende de esto.
 */
class Pautio_Abilities {

	public static function init() {
		if ( ! function_exists( 'wp_register_ability' ) ) {
			return;
		}
		add_action( 'wp_abilities_api_categories_init', array( __CLASS__, 'category' ) );
		add_action( 'wp_abilities_api_init', array( __CLASS__, 'register' ) );
	}

	public static function category() {
		if ( function_exists( 'wp_register_ability_category' ) ) {
			wp_register_ability_category(
				'pautio',
				array(
					'label'       => 'Pautio · Visual feedback',
					'description' => 'Visual comments from clients about the website, organized by review rounds.',
				)
			);
		}
	}

	public static function register() {
		foreach ( Pautio_Tools::definitions() as $name => $d ) {
			$schema = $d['schema'];
			if ( empty( $schema['required'] ) ) {
				$schema['default'] = array();
			}
			wp_register_ability(
				'pautio/' . $name,
				array(
					'label'               => $d['title'],
					'description'         => $d['description'],
					'category'            => 'pautio',
					'input_schema'        => $schema,
					'execute_callback'    => static function ( $input = null ) use ( $name ) {
						return Pautio_Tools::call( $name, is_array( $input ) ? $input : array() );
					},
					'permission_callback' => static function () use ( $d ) {
						return current_user_can( $d['cap'] );
					},
					'meta'                => array(
						'show_in_rest' => true,
						'annotations'  => array(
							'readonly'    => (bool) $d['readonly'],
							'destructive' => false,
							'idempotent'  => (bool) ( $d['readonly'] || ! empty( $d['idempotent'] ) ),
						),
						'mcp'          => array( 'public' => true ),
					),
				)
			);
		}
	}
}
