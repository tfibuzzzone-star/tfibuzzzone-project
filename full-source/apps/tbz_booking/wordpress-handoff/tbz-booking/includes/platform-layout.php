<?php
/**
 * Exact PHP port of illustrativeLayout() from platform/shared/src/layout.ts.
 *
 * Keep the two in step: tests/integration/platform-v2/layout-parity.mjs compares the output of both for every
 * capacity from 1 to 1,400 seats. Floating point steps run in the same order as the TypeScript source, and
 * round() copies JavaScript Math.round (halves round towards +infinity).
 */

if ( ! defined( 'ABSPATH' ) && ! defined( 'TBZ_LAYOUT_CLI' ) ) {
    exit;
}

final class TBZ_Platform_Layout {
    const SEAT_PITCH = 0.56;
    const ROW_PITCH = 1.05;
    const RISER = 0.18;
    const AISLE = 1.1;

    public static function row_label( $index ) {
        $letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
        $n = $index;
        $label = '';
        do {
            $label = $letters[ $n % 24 ] . $label;
            $n = intdiv( $n, 24 ) - 1;
        } while ( $n >= 0 );
        return $label;
    }

    /** JavaScript Math.round. */
    private static function js_round( $x ) {
        $f = floor( $x );
        return ( $x - $f >= 0.5 ) ? $f + 1 : $f;
    }

    private static function round_to( $value, $digits ) {
        $f = 10 ** $digits;
        return self::js_round( $value * $f ) / $f;
    }

    /** Positive integers stay integers in JSON, as in JavaScript. */
    private static function num( $v ) {
        return ( is_float( $v ) && floor( $v ) === $v && abs( $v ) < 1e15 ) ? (int) $v : $v;
    }

    public static function illustrative( $id, $capacity ) {
        $rounded = (int) self::js_round( (float) $capacity );
        $seats_wanted = max( 40, min( 1400, $rounded ? $rounded : 200 ) );
        $per_row = (int) max( 10, min( 36, self::js_round( sqrt( $seats_wanted * 1.6 ) ) ) );
        $blocks = $per_row >= 24 ? 3 : 2;
        $rows_needed = (int) ceil( $seats_wanted / $per_row );
        $block_sizes = self::split_evenly( $per_row, $blocks );
        $hall_width = $per_row * self::SEAT_PITCH + ( $blocks + 1 ) * self::AISLE;
        $screen_width = self::round_to( min( $hall_width * 0.82, 22 ), 2 );
        $screen = array(
            'width' => self::num( $screen_width ),
            'height' => self::num( self::round_to( $screen_width / 2.39 * 1.1, 2 ) ),
            'bottom' => 1.6,
        );
        $first_row = max( 3.5, $screen_width * 0.55 );

        $rows = array();
        $remaining = $seats_wanted;
        for ( $r = 0; $r < $rows_needed; $r++ ) {
            $from_back = $rows_needed - 1 - $r;
            if ( $from_back < max( 1, self::js_round( $rows_needed * 0.12 ) ) && $seats_wanted >= 150 ) {
                $tier = 'recliner';
            } else {
                $tier = $r >= self::js_round( $rows_needed * 0.35 ) ? 'premium' : 'classic';
            }
            $label = self::row_label( $r );
            $in_row = min( $per_row, $remaining );
            $remaining -= $in_row;
            $sizes = self::trim_to_fit( $block_sizes, $in_row );
            $positions = array();
            $seat_number = 0;
            $x = -$hall_width / 2 + self::AISLE;
            foreach ( $sizes as $block_index => $size ) {
                if ( $block_index > 0 ) {
                    $positions[] = array( 'kind' => 'aisle' );
                    $x += self::AISLE;
                }
                $offset = ( $block_sizes[ $block_index ] - $size ) / 2;
                $x += $offset * self::SEAT_PITCH;
                for ( $s = 0; $s < $size; $s++ ) {
                    $seat_number++;
                    $centre = $x + self::SEAT_PITCH / 2;
                    $seat = array(
                        'kind' => 'seat',
                        'key' => $label . $seat_number,
                        'label' => (string) $seat_number,
                        'tier' => $tier,
                    );
                    if ( 0 === $r && ( 0 === $s || $s === $size - 1 ) && 0 === $block_index ) {
                        $seat['accessible'] = true;
                    }
                    $seat['x'] = self::num( self::round_to( $centre, 3 ) );
                    $positions[] = $seat;
                    $x += self::SEAT_PITCH;
                }
                $x += $offset * self::SEAT_PITCH;
            }
            $rows[] = array(
                'label' => $label,
                'distance' => self::num( self::round_to( $first_row + $r * self::ROW_PITCH, 3 ) ),
                'eyeHeight' => self::num( self::round_to( 1.15 + $r * self::RISER, 3 ) ),
                'positions' => $positions,
            );
        }

        return array(
            'id' => $id,
            'version' => 1,
            'illustrative' => true,
            'screen' => $screen,
            'hallWidth' => self::num( self::round_to( $hall_width, 2 ) ),
            'rows' => $rows,
            'tierPrices' => array( 'classic' => 150, 'premium' => 200, 'recliner' => 350 ),
        );
    }

    /** Seat positions in layout order. */
    public static function seats( $layout ) {
        $out = array();
        foreach ( $layout['rows'] as $row ) {
            foreach ( $row['positions'] as $p ) {
                if ( 'seat' === $p['kind'] ) {
                    $out[] = $p;
                }
            }
        }
        return $out;
    }

    public static function capacity( $layout ) {
        return count( self::seats( $layout ) );
    }

    private static function split_evenly( $total, $parts ) {
        $base = intdiv( $total, $parts );
        $sizes = array_fill( 0, $parts, $base );
        $spare = $total - $base * $parts;
        $order = 3 === $parts ? array( 1, 0, 2 ) : array( 0, 1 );
        for ( $i = 0; $spare > 0; $i = ( $i + 1 ) % count( $order ), $spare-- ) {
            $sizes[ $order[ $i ] ]++;
        }
        return $sizes;
    }

    private static function trim_to_fit( $sizes, $wanted ) {
        $out = $sizes;
        $n = count( $out );
        $excess = array_sum( $out ) - $wanted;
        $side = 0;
        while ( $excess > 0 ) {
            $index = 0 === $side % 2 ? 0 : $n - 1;
            if ( $out[ $index ] > 0 ) {
                $out[ $index ]--;
                $excess--;
            }
            $side++;
            $outer_empty = true;
            foreach ( $out as $i => $v ) {
                if ( ! ( 0 === $v || ( 0 !== $i && $n - 1 !== $i ) ) ) {
                    $outer_empty = false;
                    break;
                }
            }
            if ( $outer_empty ) {
                for ( $i = 0; $i < $n && $excess > 0; $i++ ) {
                    while ( $out[ $i ] > 0 && $excess > 0 ) {
                        $out[ $i ]--;
                        $excess--;
                    }
                }
            }
        }
        return $out;
    }
}
