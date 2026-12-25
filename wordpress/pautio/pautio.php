<?php
/**
 * Plugin Name:       Pautio — Visual feedback
 * Description:       Visual comments on your website in review rounds, an annotation inbox in wp-admin, and an MCP server to connect an AI.
 * Version:           0.9.0
 * Requires at least: 6.5
 * Requires PHP:      8.0
 * Author:            Gorka Aguirre
 * Text Domain:       pautio
 * Domain Path:       /languages
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/includes/class-pau-design.php';
define( 'PAU_VERSION', '0.9.0' );
define( 'PAU_FILE', __FILE__ );
define( 'PAU_DIR', plugin_dir_path( __FILE__ ) );
define( 'PAU_URL', plugin_dir_url( __FILE__ ) );

require_once PAU_DIR . 'includes/class-pau-i18n.php';
require_once PAU_DIR . 'includes/class-pau-schema.php';
require_once PAU_DIR . 'includes/class-pau-store.php';
require_once PAU_DIR . 'includes/class-pau-brand.php';
require_once PAU_DIR . 'includes/class-pau-webhooks.php';
require_once PAU_DIR . 'includes/class-pau-auth.php';
require_once PAU_DIR . 'includes/class-pau-tools.php';
require_once PAU_DIR . 'includes/class-pau-rest.php';
require_once PAU_DIR . 'includes/class-pau-mcp.php';
require_once PAU_DIR . 'includes/class-pau-abilities.php';
require_once PAU_DIR . 'includes/class-pau-frontend.php';
require_once PAU_DIR . 'includes/class-pau-admin.php';

register_activation_hook( __FILE__, array( 'PAU_Schema', 'activate' ) );
register_deactivation_hook( __FILE__, array( 'PAU_Auth', 'revoke_agent_credentials' ) );

add_action(
	'plugins_loaded',
	static function () {
		PAU_I18n::init();
		add_action( 'init', array( 'PAU_Schema', 'maybe_upgrade' ), 0 ); // Los nombres de los roles se traducen: no antes de init.
		PAU_Auth::init();
		PAU_Brand::init();
		PAU_Webhooks::init();
		PAU_Rest::init();
		PAU_Abilities::init();
		PAU_Frontend::init();
		if ( is_admin() ) {
			PAU_Admin::init();
		}
	}
);
