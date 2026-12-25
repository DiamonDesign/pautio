<?php
defined( 'ABSPATH' ) || exit;

final class Pautio_Design {
 public static function allowed() {
  return current_user_can( 'pautio_manage' ) && apply_filters( 'pautio_inspect_enabled', true );
 }
 private static function shape( $data, $keys ) {
  if ( ! is_array( $data ) ) return false;
  $actual = array_keys( $data );
  sort( $actual );
  sort( $keys );
  return $actual === $keys;
 }
 private static function number( $v ) {
  return ( is_float( $v ) || is_int( $v ) ) && is_finite( $v );
 }
 private static function pixels( $s ) {
  return preg_match( '/^-?\d+(?:\.\d+)?(?:px|rem|em)$/D', $s ) && abs( (float) $s ) <= 4096;
 }
 public static function valid( $data ) {
  if ( ! is_array( $data ) ) return false;
  $keys = array( 'version', 'scope', 'changes' );
  if ( array_key_exists( 'breakpointInfo', $data ) ) {
   $keys[] = 'breakpointInfo'; $i = $data['breakpointInfo'];
   if ( ! self::shape( $i, array( 'width', 'from', 'to', 'name' ) ) || ! self::number( $i['width'] ) || ( null !== $i['from'] && ! self::number( $i['from'] ) ) || ( null !== $i['to'] && ! self::number( $i['to'] ) ) || ( null !== $i['name'] && ( ! is_string( $i['name'] ) || strlen( $i['name'] ) > 256 ) ) ) return false;
  }
  if ( isset( $data['drawing'] ) ) $keys[] = 'drawing';
  if ( isset( $data['draftId'] ) ) { $keys[] = 'draftId'; if ( ! is_string( $data['draftId'] ) || ! wp_is_uuid( $data['draftId'] ) ) return false; }
  if ( ! self::shape( $data, $keys ) || 1 !== $data['version'] || strlen( wp_json_encode( $data ) ) > 32768 ||
   ! in_array( $data['scope'], array( 'current_breakpoint', 'all' ), true ) ) return false;
  $changes = $data['changes'];
  if ( ! is_array( $changes ) || array_values( $changes ) !== $changes || count( $changes ) > 64 ) return false;
  $seen = array();
  foreach ( $changes as $c ) {
   if ( ! self::shape( $c, array( 'property', 'before', 'after' ) ) ) return false;
   $p = $c['property'];
   $a = $c['before'];
   $b = $c['after'];
   if ( ! is_string( $p ) || ! is_string( $a ) || ! is_string( $b ) || $a === $b || isset( $seen[$p] ) || max( strlen( $a ), strlen( $b ) ) > 256 ) return false;
   $seen[$p] = true;
   if ( ! preg_match( '/^(?:width|height|min-width|max-width|min-height|max-height|display|flex-direction|align-items|justify-content|flex-wrap|gap|font-family|font-weight|text-transform|font-size|line-height|letter-spacing|color|background-color|fill|(?:margin|padding)-(?:top|right|bottom|left)|border-(?:top|right|bottom|left)-(?:width|style|color)|border-radius)$/D', $p ) ) return false;
   $token = preg_match( '/^var\(--[a-zA-Z_][a-zA-Z0-9_-]*\)$/D', $b );
   foreach ( array( $a, $b ) as $v ) if ( ! ( $token && $v === $b ) && ( ! preg_match( '/^[\p{L}\p{N}_\s#.,%()\/\'"+\-]+$/uD', $v ) || preg_match( '/(?:url|expression|var)\s*\(/i', $v ) ) ) return false;
   if ( $token ) continue;
   if ( 'fill' === $p || substr( $p, -5 ) === 'color' ) {
    foreach ( array( $a, $b ) as $v ) if ( !( 'fill' === $p && 'none' === $v ) && ! preg_match( '/^#[a-f0-9]{6}(?:[a-f0-9]{2})?$/iD', $v ) ) return false;
   } elseif ( preg_match( '/^(?:font-size|line-height|letter-spacing|gap|(?:min-|max-)?(?:width|height)|(?:margin|padding)-|border-.*-width|border-radius)/', $p ) ) {
    if ( ( ! self::pixels( $a ) && ! ( 'border-radius' === $p && preg_match( '/^\d+(?:\.\d+)?%(?:\s+\d+(?:\.\d+)?%)*(?:\s*\/\s*\d+(?:\.\d+)?%(?:\s+\d+(?:\.\d+)?%)*)?$/D', $a ) ) && ! in_array( $a, array( 'normal', 'auto', 'none' ), true ) ) || ! self::pixels( $b ) || ( (float) $b < 0 && 'letter-spacing' !== $p && 0 !== strpos( $p, 'margin-' ) ) ) return false;
   } else {
    $options = array(
     'display' => 'none block inline inline-block flex inline-flex grid inline-grid contents flow-root table',
     'flex-direction' => 'row row-reverse column column-reverse', 'flex-wrap' => 'nowrap wrap wrap-reverse',
     'align-items' => 'normal stretch center start end flex-start flex-end baseline',
     'justify-content' => 'normal start end flex-start flex-end center space-between space-around space-evenly stretch',
     'text-transform' => 'none capitalize uppercase lowercase full-width',
     'font-weight' => 'normal bold bolder lighter 100 200 300 400 500 600 700 800 900',
    );
    if ( substr( $p, -6 ) === '-style' ) $options[$p] = 'none hidden dotted dashed solid double groove ridge inset outset';
    if ( 'font-weight' === $p && ( ( ctype_digit( $a ) && (int) $a >= 1 && (int) $a <= 1000 ) || in_array( $a, array( 'normal', 'bold', 'bolder', 'lighter' ), true ) ) && ( ( ctype_digit( $b ) && (int) $b >= 1 && (int) $b <= 1000 ) || in_array( $b, array( 'normal', 'bold', 'bolder', 'lighter' ), true ) ) ) continue;
    if ( isset( $options[$p] ) ) { foreach ( array( $a, $b ) as $v ) if ( ! in_array( $v, explode( ' ', $options[$p] ), true ) ) return false; }
    elseif ( 'font-family' !== $p ) return false;
   }
  }
  if ( ! isset( $data['drawing'] ) ) return ! empty( $changes );
  $d = $data['drawing'];
  $drawing_keys = array( 'tool', 'width', 'height', 'points' );
  if ( isset( $d['strokes'] ) ) {
   $drawing_keys[] = 'strokes';
   if ( ! is_array( $d['strokes'] ) || array_values( $d['strokes'] ) !== $d['strokes'] || count( $d['strokes'] ) > 12 ) return false;
   foreach ( $d['strokes'] as $stroke ) {
    if ( ! self::shape( $stroke, array( 'tool', 'points' ) ) || ! in_array( $stroke['tool'], array( 'rect', 'arrow', 'pen' ), true ) || ! is_array( $stroke['points'] ) || array_values( $stroke['points'] ) !== $stroke['points'] || count( $stroke['points'] ) < 2 || count( $stroke['points'] ) > 128 ) return false;
    foreach ( $stroke['points'] as $point ) {
     if ( ! self::shape( $point, array( 0, 1 ) ) ) return false;
     foreach ( $point as $v ) if ( ! self::number( $v ) || $v < 0 || $v > 1 ) return false;
    }
   }
  }
  if ( ! self::shape( $d, $drawing_keys ) ||
   ! in_array( $d['tool'], array( 'rect', 'arrow', 'pen' ), true ) ) return false;
  foreach ( array( 'width', 'height' ) as $k ) if ( ! self::number( $d[$k] ) || $d[$k] <= 0 ) return false;
  $points = $d['points'];
  if ( ! is_array( $points ) || array_values( $points ) !== $points || count( $points ) < 2 || count( $points ) > 128 ) return false;
  foreach ( $points as $point ) {
   if ( ! self::shape( $point, array( 0, 1 ) ) ) return false;
   foreach ( $point as $v ) if ( ! self::number( $v ) || $v < 0 || $v > 1 ) return false;
  }
  return true;
 }
}
