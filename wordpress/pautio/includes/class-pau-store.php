<?php
defined( 'ABSPATH' ) || exit;

/**
 * Acceso a datos: rondas, hilos, comentarios, invitados y auditoría.
 * Un "actor" es array( 'type' => user|guest|agent, 'id' => int, 'name' => string ).
 */
class PAU_Store {

	const STATUSES   = array( 'open', 'in_progress', 'resolved', 'merged' );
	const PRIORITIES = array( 'baja', 'normal', 'alta', 'urgente' );
	const CATEGORIES = array( '', 'bug', 'contenido', 'diseno', 'duda', 'otro' );
	const BREAKPOINTS = array( 'mobile', 'tablet', 'desktop' );

	public static function now() {
		return current_time( 'mysql', true );
	}

	public static function iso( $mysql_gmt ) {
		if ( empty( $mysql_gmt ) ) {
			return null;
		}
		return gmdate( 'c', strtotime( $mysql_gmt . ' UTC' ) );
	}

	/* ---------------------------------------------------------------- Rondas */

	public static function active_round() {
		$id = (int) get_option( 'pau_active_round', 0 );
		if ( ! $id ) {
			return null;
		}
		$round = self::get_round( $id );
		if ( ! $round || 'open' !== $round['status'] ) {
			return null;
		}
		return $round;
	}

	public static function get_round( $id ) {
		global $wpdb;
		$t = PAU_Schema::table( 'rounds' );
		return $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t} WHERE id = %d", $id ), ARRAY_A );
	}

	public static function list_rounds() {
		global $wpdb;
		$t = PAU_Schema::table( 'rounds' );
		return $wpdb->get_results( "SELECT * FROM {$t} ORDER BY id DESC LIMIT 200", ARRAY_A );
	}

	public static function create_round( $name, $due_at, $actor ) {
		global $wpdb;
		if ( self::active_round() ) {
			return new WP_Error( 'pau_round_open', __( 'A round is already open. Close it before opening another.', 'pautio' ) );
		}
		$name = sanitize_text_field( $name );
		if ( '' === $name ) {
			/* translators: %s: date, e.g. 1 Oct 2026 */
			$name = sprintf( __( 'Review %s', 'pautio' ), wp_date( 'j M Y' ) );
		}
		$wpdb->insert(
			PAU_Schema::table( 'rounds' ),
			array(
				'name'       => mb_substr( $name, 0, 190 ),
				'status'     => 'open',
				'due_at'     => $due_at ? $due_at : null,
				'created_by' => (int) $actor['id'],
				'created_at' => self::now(),
			)
		);
		$id = (int) $wpdb->insert_id;
		update_option( 'pau_active_round', $id, true );
		self::audit( $actor, 'round.create', 'round', $id, null, array( 'name' => $name ) );
		return $id;
	}

	public static function set_round_status( $id, $status, $actor ) {
		global $wpdb;
		$round = self::get_round( $id );
		if ( ! $round ) {
			return new WP_Error( 'pau_not_found', __( 'Round not found.', 'pautio' ) );
		}
		if ( 'open' === $status ) {
			$active = self::active_round();
			if ( $active && (int) $active['id'] !== (int) $id ) {
				return new WP_Error( 'pau_round_open', __( 'Another round is already open.', 'pautio' ) );
			}
			$wpdb->update( PAU_Schema::table( 'rounds' ), array( 'status' => 'open', 'closed_at' => null ), array( 'id' => $id ) );
			update_option( 'pau_active_round', (int) $id, true );
		} else {
			$wpdb->update( PAU_Schema::table( 'rounds' ), array( 'status' => 'closed', 'closed_at' => self::now() ), array( 'id' => $id ) );
			if ( (int) get_option( 'pau_active_round' ) === (int) $id ) {
				update_option( 'pau_active_round', 0, true );
			}
		}
		self::audit( $actor, 'round.' . ( 'open' === $status ? 'reopen' : 'close' ), 'round', $id, array( 'status' => $round['status'] ), array( 'status' => $status ) );
		return true;
	}

	/**
	 * Borra una ronda cerrada con todo lo suyo: hilos, comentarios, invitados y su rastro en la auditoría.
	 * Deja una única entrada round.delete con el nombre y los totales.
	 */
	public static function delete_round( $id, $actor ) {
		global $wpdb;
		$round = self::get_round( $id );
		if ( ! $round ) {
			return new WP_Error( 'pau_not_found', __( 'Round not found.', 'pautio' ) );
		}
		if ( 'open' === $round['status'] || (int) get_option( 'pau_active_round' ) === (int) $id ) {
			return new WP_Error( 'pau_round_open', __( 'Close the round before deleting it.', 'pautio' ) );
		}
		$t_threads  = PAU_Schema::table( 'threads' );
		$t_comments = PAU_Schema::table( 'comments' );
		$t_guests   = PAU_Schema::table( 'guests' );
		$t_audit    = PAU_Schema::table( 'audit' );

		$thread_ids = array_map( 'intval', $wpdb->get_col( $wpdb->prepare( "SELECT id FROM {$t_threads} WHERE round_id = %d", $id ) ) );
		$guest_ids  = array_map( 'intval', $wpdb->get_col( $wpdb->prepare( "SELECT id FROM {$t_guests} WHERE round_id = %d", $id ) ) );

		foreach ( array_chunk( $thread_ids, 500 ) as $chunk ) {
			$in = implode( ',', $chunk ); // Solo enteros.
			$wpdb->query( "DELETE FROM {$t_comments} WHERE thread_id IN ({$in})" ); // phpcs:ignore WordPress.DB.PreparedSQL
			$wpdb->query( "DELETE FROM {$t_audit} WHERE object_type = 'thread' AND object_id IN ({$in})" ); // phpcs:ignore WordPress.DB.PreparedSQL
		}
		foreach ( array_chunk( $guest_ids, 500 ) as $chunk ) {
			$in = implode( ',', $chunk );
			$wpdb->query( "DELETE FROM {$t_audit} WHERE object_type = 'guest' AND object_id IN ({$in})" ); // phpcs:ignore WordPress.DB.PreparedSQL
		}
		$wpdb->delete( $t_threads, array( 'round_id' => (int) $id ) );
		$wpdb->delete( $t_guests, array( 'round_id' => (int) $id ) );
		$wpdb->delete( $t_audit, array( 'object_type' => 'round', 'object_id' => (int) $id ) );
		$wpdb->delete( PAU_Schema::table( 'rounds' ), array( 'id' => (int) $id ) );

		$out = array( 'threads' => count( $thread_ids ), 'guests' => count( $guest_ids ) );
		self::audit( $actor, 'round.delete', 'round', $id, array( 'name' => $round['name'] ), array( 'comentarios' => $out['threads'], 'invitados' => $out['guests'] ) );
		return $out;
	}

	public static function round_counts( $round_id ) {
		global $wpdb;
		$t    = PAU_Schema::table( 'threads' );
		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT status, COUNT(*) n FROM {$t} WHERE round_id = %d GROUP BY status", $round_id ), ARRAY_A );
		$out  = array_fill_keys( self::STATUSES, 0 );
		foreach ( $rows as $r ) {
			$out[ $r['status'] ] = (int) $r['n'];
		}
		$out['total']  = array_sum( $out );
		$out['active'] = $out['open'] + $out['in_progress'];
		return $out;
	}

	/* ---------------------------------------------------------------- Hilos */

	/** Ruta de la instalación con barra final: '/' o '/new/'. */
	public static function home_path() {
		$p = (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH );
		return '' === $p ? '/' : trailingslashit( $p );
	}

	public static function normalize_url( $url ) {
		$url   = (string) $url;
		$parts = wp_parse_url( $url );
		$path  = isset( $parts['path'] ) ? $parts['path'] : '/';
		if ( '' === $path || '/' !== $path[0] ) {
			$path = '/' . $path;
		}
		// WordPress en subcarpeta (p. ej. /new/): guardamos la ruta relativa a home_url(), que es lo que espera home_url( $url ).
		$home_path = self::home_path();
		if ( '/' !== $home_path ) {
			if ( 0 === strpos( $path, $home_path ) ) {
				$path = '/' . substr( $path, strlen( $home_path ) );
			} elseif ( rtrim( $home_path, '/' ) === $path ) {
				$path = '/';
			}
		}
		$query = array();
		if ( ! empty( $parts['query'] ) ) {
			wp_parse_str( $parts['query'], $query );
			foreach ( array_keys( $query ) as $k ) {
				if ( in_array( $k, array( 'pau', 'pau_focus', 'gclid', 'fbclid', 'msclkid' ), true ) || 0 === strpos( $k, 'utm_' ) || preg_match( '/token|nonce|password|clave|secret|email|^key$|^code$/i', $k ) ) {
					unset( $query[ $k ] );
				}
			}
		}
		$out = $path . ( $query ? '?' . http_build_query( $query ) : '' );
		return mb_substr( sanitize_text_field( $out ), 0, 500 );
	}

	private static function decode_thread( $row ) {
		if ( ! $row ) {
			return null;
		}
		foreach ( array( 'design_change', 'anchor', 'wp_context', 'element', 'env' ) as $k ) {
			$row[ $k ] = $row[ $k ] ? json_decode( $row[ $k ], true ) : null;
		}
		foreach ( array( 'id', 'round_id', 'number', 'assignee', 'post_id', 'merged_into', 'created_by_id' ) as $k ) {
			$row[ $k ] = (int) $row[ $k ];
		}
		return $row;
	}

	public static function create_thread( $data, $body, $actor ) {
		global $wpdb;
		$t      = PAU_Schema::table( 'threads' );
		$round  = (int) $data['round_id'];
		$key = null;
        if ( isset( $data['design_change']['draftId'] ) ) {
            $key = hash( 'sha256', wp_json_encode( array( 'draft', $round, $actor['id'], wp_get_session_token(), self::normalize_url( $data['url'] ), $data['breakpoint'], $data['anchor']['selector'], $data['design_change']['draftId'] ) ) );
            $prior = $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$t} WHERE design_key=%s", $key ) );
            if ( $prior ) {
                $old = self::get_thread( $prior );
                if ( 'open' !== $old['status'] || $old['anchor']['text'] !== $data['anchor']['text'] ) return new WP_Error( 'pau_conflict', 'Design conflict', array( 'status' => 409 ) );
                $comments = PAU_Schema::table( 'comments' );
                $result = $wpdb->query( $wpdb->prepare( "UPDATE {$t} t JOIN {$comments} c ON c.thread_id=t.id SET t.design_change=%s,t.viewport=%s,t.updated_at=%s,c.body=%s WHERE t.id=%d AND t.status='open' AND c.id=%d", wp_json_encode( $data['design_change'] ), substr( sanitize_text_field( $data['viewport'] ), 0, 20 ), self::now(), mb_substr( sanitize_textarea_field( $body ), 0, 2000 ), $prior, self::get_comments( $prior )[0]['id'] ) );
                if ( false === $result ) return new WP_Error( 'pau_db', 'Save failed', array( 'status' => 500 ) );
                return (int) $prior;
            }
        } elseif ( isset( $data['design_change'], $data['request_id'] ) && is_string( $data['request_id'] ) && wp_is_uuid( $data['request_id'] ) ) {
            $key = hash( 'sha256', wp_json_encode( array( $round, $actor['id'], $data['request_id'], $data['design_change'], $data['anchor'], $body ) ) );
            $prior = $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$t} WHERE design_key=%s", $key ) );
            if ( $prior ) return (int) $prior;
        }
        $number = 1 + (int) $wpdb->get_var( $wpdb->prepare( "SELECT MAX(number) FROM {$t} WHERE round_id = %d", $round ) );
		$now    = self::now();

		$wpdb->insert(
			$t,
			array(
				'round_id'        => $round,
				'number'          => $number,
				'url'             => self::normalize_url( $data['url'] ),
				'page_title'      => mb_substr( sanitize_text_field( $data['page_title'] ?? '' ), 0, 255 ),
				'design_key' => $key,
                'design_change'   => isset( $data['design_change'] ) ? wp_json_encode( $data['design_change'] ) : null,
                'anchor'          => wp_json_encode( $data['anchor'] ?? null ),
				'breakpoint'      => in_array( $data['breakpoint'] ?? '', self::BREAKPOINTS, true ) ? $data['breakpoint'] : 'desktop',
				'viewport'        => mb_substr( sanitize_text_field( $data['viewport'] ?? '' ), 0, 20 ),
				'status'          => 'open',
				'priority'        => 'normal',
				'category'        => '',
				'post_id'         => (int) ( $data['post_id'] ?? 0 ),
				'wp_context'      => wp_json_encode( $data['wp_context'] ?? null ),
				'element'         => wp_json_encode( $data['element'] ?? null ),
				'env'             => wp_json_encode( $data['env'] ?? null ),
				'created_by_type' => $actor['type'],
				'created_by_id'   => (int) $actor['id'],
				'created_by_name' => mb_substr( $actor['name'], 0, 190 ),
				'created_at'      => $now,
				'updated_at'      => $now,
			)
		);
		$id = (int) $wpdb->insert_id;
		if ( ! $id ) {
			return new WP_Error( 'pau_db', __( 'The comment could not be saved.', 'pautio' ) );
		}
		self::add_comment( $id, $body, $actor, false );
		self::audit( $actor, 'thread.create', 'thread', $id, null, array( 'url' => self::normalize_url( $data['url'] ), 'number' => $number ) );
		return $id;
	}

	public static function get_thread( $id ) {
		global $wpdb;
		$t = PAU_Schema::table( 'threads' );
		return self::decode_thread( $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t} WHERE id = %d", $id ), ARRAY_A ) );
	}

	/**
	 * @param array $args round_id, status (string|array|'all'|'active'), url, category, breakpoint, priority, search, limit, offset.
	 */
	public static function list_threads( $args = array(), &$total = null ) {
		global $wpdb;
		$t     = PAU_Schema::table( 'threads' );
		$where = array( '1=1' );
		$vals  = array();

		if ( ! empty( $args['round_id'] ) ) {
			$where[] = 'round_id = %d';
			$vals[]  = (int) $args['round_id'];
		}
		$status = $args['status'] ?? 'active';
		if ( 'active' === $status ) {
			$status = array( 'open', 'in_progress' );
		}
		if ( 'all' !== $status ) {
			$status  = array_values( array_intersect( (array) $status, self::STATUSES ) );
			$status  = $status ? $status : array( 'open' );
			$where[] = 'status IN (' . implode( ',', array_fill( 0, count( $status ), '%s' ) ) . ')';
			$vals    = array_merge( $vals, $status );
		}
		foreach ( array( 'category', 'breakpoint', 'priority' ) as $f ) {
			if ( isset( $args[ $f ] ) && '' !== $args[ $f ] && null !== $args[ $f ] ) {
				$where[] = "{$f} = %s";
				$vals[]  = (string) $args[ $f ];
			}
		}
		if ( ! empty( $args['url'] ) ) {
			$where[] = 'url = %s';
			$vals[]  = self::normalize_url( $args['url'] );
		}
		if ( ! empty( $args['search'] ) ) {
			$c       = PAU_Schema::table( 'comments' );
			$where[] = "id IN (SELECT thread_id FROM {$c} WHERE body LIKE %s)";
			$vals[]  = '%' . $wpdb->esc_like( $args['search'] ) . '%';
		}
		$limit  = max( 1, min( 500, (int) ( $args['limit'] ?? 100 ) ) );
		$offset = max( 0, (int) ( $args['offset'] ?? 0 ) );
		$sql_w  = implode( ' AND ', $where );

		$count_sql = "SELECT COUNT(*) FROM {$t} WHERE {$sql_w}";
		$total     = (int) ( $vals ? $wpdb->get_var( $wpdb->prepare( $count_sql, $vals ) ) : $wpdb->get_var( $count_sql ) );

		$sql  = "SELECT * FROM {$t} WHERE {$sql_w} ORDER BY FIELD(priority,'urgente','alta','normal','baja'), id DESC LIMIT {$limit} OFFSET {$offset}";
		$rows = $vals ? $wpdb->get_results( $wpdb->prepare( $sql, $vals ), ARRAY_A ) : $wpdb->get_results( $sql, ARRAY_A );
		return array_map( array( __CLASS__, 'decode_thread' ), $rows );
	}

	/** Hilos sobre elementos de cabecera o pie (plantillas globales de Elementor) de una ronda. */
	public static function global_threads( $round_id ) {
		global $wpdb;
		$t    = PAU_Schema::table( 'threads' );
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$t} WHERE round_id = %d AND status IN ('open','in_progress','resolved') AND (wp_context LIKE %s OR wp_context LIKE %s) LIMIT 200",
				$round_id,
				'%"doc_type":"header"%',
				'%"doc_type":"footer"%'
			),
			ARRAY_A
		);
		return array_map( array( __CLASS__, 'decode_thread' ), $rows );
	}

	public static function other_pages_count( $round_id, $url ) {
		global $wpdb;
		$t = PAU_Schema::table( 'threads' );
		return (int) $wpdb->get_var(
			$wpdb->prepare( "SELECT COUNT(*) FROM {$t} WHERE round_id = %d AND url <> %s AND status IN ('open','in_progress')", $round_id, self::normalize_url( $url ) )
		);
	}

	public static function update_thread( $id, $fields, $actor ) {
		global $wpdb;
		$thread = self::get_thread( $id );
		if ( ! $thread ) {
			return new WP_Error( 'pau_not_found', __( 'Thread not found.', 'pautio' ), array( 'status' => 404 ) );
		}
		if ( 'merged' === $thread['status'] ) {
			/* translators: %d: thread number it was merged into */
			return new WP_Error( 'pau_merged', sprintf( __( 'This thread was merged into #%d; update that one instead.', 'pautio' ), $thread['merged_into'] ), array( 'status' => 409 ) );
		}
		$clean = array();
		if ( isset( $fields['status'] ) && in_array( $fields['status'], array( 'open', 'in_progress', 'resolved' ), true ) ) {
			$clean['status'] = $fields['status'];
		}
		if ( isset( $fields['priority'] ) && in_array( $fields['priority'], self::PRIORITIES, true ) ) {
			$clean['priority'] = $fields['priority'];
		}
		if ( isset( $fields['category'] ) && in_array( $fields['category'], self::CATEGORIES, true ) ) {
			$clean['category'] = $fields['category'];
		}
		if ( isset( $fields['assignee'] ) ) {
			$uid = (int) $fields['assignee'];
			if ( 0 === $uid || ( get_userdata( $uid ) && user_can( $uid, 'pau_read' ) ) ) {
				$clean['assignee'] = $uid;
			}
		}
		if ( ! $clean ) {
			return new WP_Error( 'pau_nothing', __( 'There are no valid changes.', 'pautio' ) );
		}
		$changed = array();
		foreach ( $clean as $k => $v ) {
			if ( (string) $v !== (string) $thread[ $k ] ) {
				$changed[ $k ] = $v;
			}
		}
		if ( ! $changed ) {
			return true;
		}
		$before = array_intersect_key( $thread, $changed );
		$wpdb->update( PAU_Schema::table( 'threads' ), $changed + array( 'updated_at' => self::now() ), array( 'id' => $id ) );
		self::audit( $actor, 'thread.update', 'thread', $id, $before, $changed );
		return true;
	}

	public static function merge_threads( $source_id, $target_id, $actor ) {
		global $wpdb;
		$src = self::get_thread( $source_id );
		$dst = self::get_thread( $target_id );
		if ( ! $src || ! $dst ) {
			return new WP_Error( 'pau_not_found', __( 'Thread not found.', 'pautio' ), array( 'status' => 404 ) );
		}
		if ( $src['id'] === $dst['id'] || $src['round_id'] !== $dst['round_id'] ) {
			return new WP_Error( 'pau_invalid', __( 'Only different threads from the same round can be merged.', 'pautio' ) );
		}
		if ( 'merged' === $dst['status'] ) {
			return new WP_Error( 'pau_invalid', __( 'The target thread is already merged into another one.', 'pautio' ) );
		}
		$wpdb->update(
			PAU_Schema::table( 'threads' ),
			array( 'status' => 'merged', 'merged_into' => $dst['id'], 'updated_at' => self::now() ),
			array( 'id' => $src['id'] )
		);
		/* translators: 1: comment number, 2: page URL path */
		self::add_comment( $dst['id'], sprintf( __( 'Merged with comment #%1$d (%2$s).', 'pautio' ), $src['number'], $src['url'] ), $actor, false );
		self::audit( $actor, 'thread.merge', 'thread', $src['id'], array( 'status' => $src['status'] ), array( 'merged_into' => $dst['id'] ) );
		return true;
	}

	/* ---------------------------------------------------------------- Comentarios */

	public static function add_comment( $thread_id, $body, $actor, $audit = true ) {
		global $wpdb;
		$body = trim( sanitize_textarea_field( (string) $body ) );
		if ( '' === $body ) {
			return new WP_Error( 'pau_empty', __( 'The comment is empty.', 'pautio' ) );
		}
		$body = mb_substr( $body, 0, 2000 );
		$wpdb->insert(
			PAU_Schema::table( 'comments' ),
			array(
				'thread_id'   => (int) $thread_id,
				'author_type' => $actor['type'],
				'author_id'   => (int) $actor['id'],
				'author_name' => mb_substr( $actor['name'], 0, 190 ),
				'body'        => $body,
				'created_at'  => self::now(),
			)
		);
		$id = (int) $wpdb->insert_id;
		$wpdb->update( PAU_Schema::table( 'threads' ), array( 'updated_at' => self::now() ), array( 'id' => $thread_id ) );
		if ( $audit ) {
			self::audit( $actor, 'comment.create', 'thread', $thread_id, null, array( 'texto' => mb_substr( $body, 0, 80 ) ) );
		}
		return $id;
	}

	public static function get_comments( $thread_id ) {
		global $wpdb;
		$t = PAU_Schema::table( 'comments' );
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t} WHERE thread_id = %d ORDER BY id ASC", $thread_id ), ARRAY_A );
	}

	public static function comments_for( array $thread_ids ) {
		global $wpdb;
		$out = array();
		$ids = array_filter( array_map( 'intval', $thread_ids ) );
		if ( ! $ids ) {
			return $out;
		}
		$t    = PAU_Schema::table( 'comments' );
		$rows = $wpdb->get_results( "SELECT * FROM {$t} WHERE thread_id IN (" . implode( ',', $ids ) . ') ORDER BY id ASC', ARRAY_A );
		foreach ( $rows as $r ) {
			$out[ (int) $r['thread_id'] ][] = $r;
		}
		return $out;
	}

	/* ---------------------------------------------------------------- Invitados */

	public static function create_guest( $round_id, $name, $email, $days, $actor ) {
		global $wpdb;
		$token = bin2hex( random_bytes( 24 ) );
		$days  = max( 1, min( 90, (int) $days ) );
		$wpdb->insert(
			PAU_Schema::table( 'guests' ),
			array(
				'round_id'   => (int) $round_id,
				'name'       => mb_substr( sanitize_text_field( $name ), 0, 190 ),
				'email'      => mb_substr( sanitize_email( $email ), 0, 190 ),
				'token_hash' => hash( 'sha256', $token ),
				'expires_at' => gmdate( 'Y-m-d H:i:s', time() + $days * DAY_IN_SECONDS ),
				'revoked'    => 0,
				'created_at' => self::now(),
			)
		);
		$id = (int) $wpdb->insert_id;
		self::audit( $actor, 'guest.invite', 'guest', $id, null, array( 'name' => $name, 'email' => $email, 'days' => $days ) );
		return array( 'id' => $id, 'token' => $token );
	}

	public static function find_guest_by_token( $token ) {
		global $wpdb;
		if ( ! is_string( $token ) || ! preg_match( '/^[a-f0-9]{48}$/', $token ) ) {
			return null;
		}
		$t     = PAU_Schema::table( 'guests' );
		$guest = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t} WHERE token_hash = %s", hash( 'sha256', $token ) ), ARRAY_A );
		if ( ! $guest || (int) $guest['revoked'] || strtotime( $guest['expires_at'] . ' UTC' ) < time() ) {
			return null;
		}
		return $guest;
	}

	public static function get_guest( $id ) {
		global $wpdb;
		$t = PAU_Schema::table( 'guests' );
		return $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t} WHERE id = %d", $id ), ARRAY_A );
	}

	public static function touch_guest( $id ) {
		global $wpdb;
		$wpdb->update( PAU_Schema::table( 'guests' ), array( 'last_seen_at' => self::now() ), array( 'id' => (int) $id ) );
	}

	public static function list_guests( $round_id ) {
		global $wpdb;
		$t = PAU_Schema::table( 'guests' );
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t} WHERE round_id = %d ORDER BY revoked ASC, id DESC", $round_id ), ARRAY_A );
	}

	/** Genera un token nuevo (el anterior deja de valer). Devuelve el token en claro o null. */
	public static function regenerate_guest( $id, $actor ) {
		global $wpdb;
		$g = self::get_guest( $id );
		if ( ! $g || (int) $g['revoked'] ) {
			return null;
		}
		$token = bin2hex( random_bytes( 24 ) );
		$wpdb->update( PAU_Schema::table( 'guests' ), array( 'token_hash' => hash( 'sha256', $token ) ), array( 'id' => (int) $id ) );
		self::audit( $actor, 'guest.regenerate', 'guest', $id );
		return $token;
	}

	public static function revoke_guest( $id, $actor ) {
		global $wpdb;
		$wpdb->update( PAU_Schema::table( 'guests' ), array( 'revoked' => 1 ), array( 'id' => (int) $id ) );
		self::audit( $actor, 'guest.revoke', 'guest', $id );
	}

	/* ---------------------------------------------------------------- Auditoría */

	public static function audit( $actor, $action, $object_type, $object_id, $before = null, $after = null ) {
		global $wpdb;
		$wpdb->insert(
			PAU_Schema::table( 'audit' ),
			array(
				'actor_type'  => $actor['type'] ?? 'system',
				'actor_id'    => (int) ( $actor['id'] ?? 0 ),
				'actor_name'  => mb_substr( (string) ( $actor['name'] ?? '' ), 0, 190 ),
				'action'      => $action,
				'object_type' => $object_type,
				'object_id'   => (int) $object_id,
				'before_data' => null === $before ? null : wp_json_encode( $before ),
				'after_data'  => null === $after ? null : wp_json_encode( $after ),
				'created_at'  => self::now(),
			)
		);
		do_action( 'pau_event', $actor, $action, $object_type, $object_id, $after );
	}

	public static function list_audit( $limit = 200 ) {
		global $wpdb;
		$t = PAU_Schema::table( 'audit' );
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$t} ORDER BY id DESC LIMIT %d", $limit ), ARRAY_A );
	}
}
