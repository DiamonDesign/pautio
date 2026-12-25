<?php
/**
 * Plugin Name:       Pautio – Visual Website Feedback
 * Plugin URI:        https://pautio.com
 * Description:       Let clients pin comments to your website, review design changes and resolve feedback in WordPress. Free and open source.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      8.0
 * Author:            Gorka Aguirre
 * Text Domain:       pautio
 * Domain Path:       /languages
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/includes/class-pautio-design.php';
define( 'PAUTIO_VERSION', '1.0.0' );
define( 'PAUTIO_FILE', __FILE__ );
define( 'PAUTIO_DIR', plugin_dir_path( __FILE__ ) );
define( 'PAUTIO_URL', plugin_dir_url( __FILE__ ) );

require_once PAUTIO_DIR . 'includes/class-pautio-i18n.php';
require_once PAUTIO_DIR . 'includes/class-pautio-schema.php';
require_once PAUTIO_DIR . 'includes/class-pautio-store.php';
require_once PAUTIO_DIR . 'includes/class-pautio-brand.php';
require_once PAUTIO_DIR . 'includes/class-pautio-webhooks.php';
require_once PAUTIO_DIR . 'includes/class-pautio-auth.php';
require_once PAUTIO_DIR . 'includes/class-pautio-tools.php';
require_once PAUTIO_DIR . 'includes/class-pautio-rest.php';
require_once PAUTIO_DIR . 'includes/class-pautio-mcp.php';
require_once PAUTIO_DIR . 'includes/class-pautio-abilities.php';
require_once PAUTIO_DIR . 'includes/class-pautio-frontend.php';
require_once PAUTIO_DIR . 'includes/class-pautio-admin.php';

register_activation_hook( __FILE__, array( 'Pautio_Schema', 'activate' ) );
register_deactivation_hook( __FILE__, array( 'Pautio_Auth', 'revoke_agent_credentials' ) );

add_action(
	'plugins_loaded',
	static function () {
		Pautio_I18n::init();
		add_action( 'init', array( 'Pautio_Schema', 'maybe_upgrade' ), 0 ); // Los nombres de los roles se traducen: no antes de init.
		Pautio_Auth::init();
		Pautio_Brand::init();
		Pautio_Webhooks::init();
		Pautio_Rest::init();
		Pautio_Abilities::init();
		Pautio_Frontend::init();
		if ( is_admin() ) {
			Pautio_Admin::init();
		}
	}
);
