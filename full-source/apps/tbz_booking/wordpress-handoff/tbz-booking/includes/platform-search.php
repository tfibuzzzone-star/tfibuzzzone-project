<?php
/**
 * Smart search for tbz/v2/search (G-07): a line-by-line PHP port of platform/shared/src/search.ts.
 *
 * Understands "Telugu IMAX after 6 pm near Kadapa", Telugu script ("కొత్త కథలు"), spelling variants and typos
 * ("kota katalu", "kadappa", "vizag"), dates, times, formats, language, price and "4 seats together".
 * The vocabulary is search-data.json, a byte-identical copy of platform/shared/src/search-data.json.
 * tests/integration/platform-v2/search-parity.mjs checks that this port returns the same JSON as the
 * TypeScript original for every query of the test corpus. Keep both in step: integer scores, same tie-breakers.
 *
 * Pure functions only (no WordPress calls), so the parity check can run it with the PHP CLI.
 */

if ( ! defined( 'ABSPATH' ) && ! defined( 'TBZ_SEARCH_CLI' ) ) {
    exit;
}

final class TBZ_Platform_Search {
    const MAX_QUERY = 200;
    const MAX_RESULTS = 12;
    const MAX_SHOWS = 20;
    const IST_MS = 19800000;
    const DAY_MS = 86400000;
    const SHOW_FILTERS = array( 'format', 'time', 'price', 'seats', 'date', 'language', 'place' );
    const WEEKDAY_EN = array( 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat' );
    const WEEKDAY_TE = array( 'ఆది', 'సోమ', 'మంగళ', 'బుధ', 'గురు', 'శుక్ర', 'శని' );
    const MONTH_EN = array( 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec' );
    const PERIOD_TE = array( 'morning' => 'ఉదయం', 'afternoon' => 'మధ్యాహ్నం', 'evening' => 'సాయంత్రం', 'night' => 'రాత్రి' );

    private static $data = null;
    private static $v = null;
    private static $stop = null;
    private static $place_stop = null;
    private static $key_cache = array();

    /* ------------------------------------------------------------------ data */

    public static function data() {
        if ( null === self::$data ) {
            self::$data = json_decode( (string) file_get_contents( __DIR__ . '/search-data.json' ), true );
        }
        return self::$data;
    }

    private static function phrases( $list ) {
        $out = array();
        foreach ( $list as $p ) {
            $keys = array_map( array( self::class, 'key' ), self::tokenize( $p ) );
            if ( $keys ) {
                $out[] = $keys;
            }
        }
        return $out;
    }

    private static function vocab() {
        if ( null !== self::$v ) {
            return self::$v;
        }
        $data = self::data();
        self::$stop = array();
        foreach ( $data['stopwords'] as $w ) {
            self::$stop[ self::key( $w ) ] = true;
        }
        self::$place_stop = array();
        foreach ( $data['placeStop'] as $w ) {
            self::$place_stop[ self::key( $w ) ] = true;
        }
        $d = $data['dates'];
        $t = $data['times'];
        $p = $data['price'];
        $s = $data['seats'];
        $v = array(
            'today' => self::phrases( $d['today'] ), 'tonight' => self::phrases( $d['tonight'] ), 'tomorrow' => self::phrases( $d['tomorrow'] ),
            'dayafter' => self::phrases( $d['dayafter'] ), 'weekend' => self::phrases( $d['weekend'] ),
            'weekdays' => array_map( array( self::class, 'phrases' ), $d['weekdays'] ), 'next' => self::phrases( $d['next'] ),
            'this' => self::phrases( $d['this'] ), 'months' => array_map( array( self::class, 'phrases' ), $d['months'] ),
            'ordinal' => self::phrases( $d['ordinal'] ), 'periods' => array(),
            'after' => self::phrases( $t['after'] ), 'before' => self::phrases( $t['before'] ), 'at' => self::phrases( $t['at'] ),
            'am' => self::phrases( $t['am'] ), 'pm' => self::phrases( $t['pm'] ), 'formats' => array(), 'languages' => array(),
            'under' => self::phrases( $p['under'] ), 'currency' => self::phrases( $p['currency'] ), 'cheap' => self::phrases( $p['cheap'] ),
            'seatWords' => self::phrases( $s['words'] ), 'seatFor' => self::phrases( $s['for'] ), 'together' => self::phrases( $s['together'] ),
            'couple' => self::phrases( $s['couple'] ), 'family' => self::phrases( $s['family'] ), 'numbers' => array(),
        );
        foreach ( $t['periods'] as $name => $period ) {
            $v['periods'][] = array( 'name' => $name, 'from' => $period['from'], 'to' => $period['to'], 'words' => self::phrases( $period['words'] ) );
        }
        foreach ( $data['formats'] as $f ) {
            $v['formats'][] = array( 'value' => $f['value'], 'words' => self::phrases( $f['words'] ) );
        }
        foreach ( $data['languages'] as $l ) {
            $v['languages'][] = array( 'value' => $l['value'], 'te' => $l['te'], 'words' => self::phrases( $l['words'] ) );
        }
        foreach ( $s['numbers'] as $w => $n ) {
            $v['numbers'][] = array( 'k' => self::key( (string) $w ), 'n' => $n );
        }
        self::$v = $v;
        return $v;
    }

    /* ------------------------------------------------------------------ normalising */

    private static function chars( $s ) {
        return preg_split( '//u', $s, -1, PREG_SPLIT_NO_EMPTY ) ?: array();
    }

    public static function transliterate( $s ) {
        $te = self::data()['telugu'];
        $chars = self::chars( $s );
        $out = '';
        $n = count( $chars );
        for ( $i = 0; $i < $n; $i++ ) {
            $c = $chars[ $i ];
            if ( isset( $te['consonants'][ $c ] ) ) {
                $out .= $te['consonants'][ $c ];
                $next = $chars[ $i + 1 ] ?? '';
                if ( isset( $te['signs'][ $next ] ) ) {
                    $out .= $te['signs'][ $next ];
                    $i++;
                } elseif ( $next === $te['virama'] ) {
                    $i++;
                } else {
                    $out .= 'a';
                }
            } elseif ( isset( $te['vowels'][ $c ] ) ) {
                $out .= $te['vowels'][ $c ];
            } elseif ( $c === $te['anusvara'] ) {
                $next = $chars[ $i + 1 ] ?? '';
                $out .= isset( $te['consonants'][ $next ] ) && ! in_array( $next, $te['labial'], true ) ? 'n' : 'm';
            } elseif ( $c === $te['visarga'] ) {
                $out .= 'h';
            } elseif ( isset( $te['digits'][ $c ] ) ) {
                $out .= $te['digits'][ $c ];
            } elseif ( isset( $te['signs'][ $c ] ) || $c === $te['virama'] || "\u{200C}" === $c || "\u{200D}" === $c ) {
                // stray sign or joiner: drop
            } else {
                $out .= $c;
            }
        }
        return $out;
    }

    public static function phonetic( $s ) {
        $t = preg_replace( '/[^a-z0-9]/u', '', self::lower( $s ) );
        $t = preg_replace( '/([kgcjtdpb])h/', '$1', $t );
        $t = str_replace( 'sh', 's', $t );
        $t = str_replace( array( 'ee', 'oo' ), array( 'i', 'u' ), $t );
        $t = strtr( $t, array( 'q' => 'k', 'x' => 'ks', 'z' => 'j', 'w' => 'v', 'c' => 'k', 'f' => 'p' ) );
        $t = preg_replace( '/y$/', 'i', $t );
        return preg_replace( '/(.)\1+/', '$1', $t );
    }

    public static function lower( $s ) {
        return function_exists( 'mb_strtolower' ) ? mb_strtolower( $s, 'UTF-8' ) : strtolower( $s );
    }

    public static function key( $token ) {
        if ( isset( self::$key_cache[ $token ] ) ) {
            return self::$key_cache[ $token ];
        }
        $l = self::lower( $token );
        $k = self::phonetic( self::transliterate( $l ) );
        $k = '' === $k ? $l : $k;
        if ( count( self::$key_cache ) < 50000 ) {
            self::$key_cache[ $token ] = $k;
        }
        return $k;
    }

    public static function tokenize( $s ) {
        $out = array();
        $s = preg_replace( '/(\d) +([mM][mM])\b/u', '$1$2', (string) $s );
        foreach ( preg_split( '/[ \t\n\r\x{00A0},;!?()"“”\'‘’|]+/u', $s ) as $piece ) {
            if ( '' === $piece ) {
                continue;
            }
            if ( preg_match( '/^(\d[dD][xX]?|\d+[mM][mM]|\d[kK])$/', $piece ) ) {
                $out[] = $piece;
                continue;
            }
            preg_match_all( '/\d+(?:[:.]\d+)?|\D+/u', $piece, $m );
            foreach ( $m[0] as $part ) {
                $out[] = $part;
            }
        }
        return $out;
    }

    public static function edit_distance( $a, $b ) {
        if ( $a === $b ) {
            return 0;
        }
        return levenshtein( $a, $b );
    }

    public static function token_score( $q, $w ) {
        $lq = strlen( $q );
        $lw = strlen( $w );
        if ( $q === $w ) {
            return 100;
        }
        if ( $lq >= 3 && $lw > $lq && 0 === strncmp( $w, $q, $lq ) ) {
            return 85;
        }
        if ( $lq >= 4 && abs( $lq - $lw ) <= 1 && self::edit_distance( $q, $w ) <= 1 ) {
            return 75;
        }
        if ( $lq >= 7 && abs( $lq - $lw ) <= 2 && self::edit_distance( $q, $w ) <= 2 ) {
            return 65;
        }
        return 0;
    }

    private static function phrase_at( $keys, $i, $list, $fuzzy = true, $protect = null ) {
        $best = 0;
        $n = count( $keys );
        foreach ( $list as $p ) {
            $len = count( $p );
            if ( $len <= $best || $i + $len > $n ) {
                continue;
            }
            $ok = true;
            for ( $j = 0; $j < $len; $j++ ) {
                if ( $keys[ $i + $j ] !== $p[ $j ] ) {
                    $ok = false;
                    break;
                }
            }
            if ( ! $ok && $fuzzy && 1 === $len && mb_strlen( $p[0], 'UTF-8' ) >= 6 && preg_match( '/^[a-z]+$/', $keys[ $i ] )
                && ! ( null !== $protect && isset( $protect[ $keys[ $i ] ] ) )
                && abs( strlen( $keys[ $i ] ) - strlen( $p[0] ) ) <= 1 && self::edit_distance( $keys[ $i ], $p[0] ) <= 1 ) {
                $ok = true;
            }
            if ( $ok ) {
                $best = $len;
            }
        }
        return $best;
    }

    /* ------------------------------------------------------------------ dates and labels */

    private static function pad2( $n ) {
        return $n < 10 ? '0' . $n : (string) $n;
    }

    public static function ist_day( $ms ) {
        return (int) floor( ( $ms + self::IST_MS ) / self::DAY_MS );
    }

    public static function day_to_date( $day ) {
        return gmdate( 'Y-m-d', $day * 86400 );
    }

    private static function date_parts( $day ) {
        $t = $day * 86400;
        return array( 'y' => (int) gmdate( 'Y', $t ), 'm' => (int) gmdate( 'n', $t ), 'd' => (int) gmdate( 'j', $t ), 'w' => ( ( $day % 7 ) + 11 ) % 7 );
    }

    private static function day_from_date( $y, $m, $d ) {
        return (int) floor( gmmktime( 0, 0, 0, $m, $d, $y ) / 86400 );
    }

    private static function day_label( $day, $today ) {
        if ( $day === $today ) {
            return array( 'Today', 'ఈరోజు' );
        }
        if ( $day === $today + 1 ) {
            return array( 'Tomorrow', 'రేపు' );
        }
        $p = self::date_parts( $day );
        return array( self::WEEKDAY_EN[ $p['w'] ] . ' ' . $p['d'] . ' ' . self::MONTH_EN[ $p['m'] - 1 ], self::WEEKDAY_TE[ $p['w'] ] . ' ' . $p['d'] . '/' . $p['m'] );
    }

    private static function clock( $min ) {
        $h = intdiv( $min, 60 );
        $m = $min % 60;
        $h12 = 0 === $h % 12 ? 12 : $h % 12;
        return $h12 . ':' . self::pad2( $m ) . ( $h < 12 ? ' am' : ' pm' );
    }

    private static function ms( $iso ) {
        // "2026-12-06T13:00:00.000Z" → epoch milliseconds.
        $t = strtotime( $iso );
        $frac = preg_match( '/\.(\d{1,3})/', $iso, $m ) ? (int) str_pad( $m[1], 3, '0' ) : 0;
        return $t * 1000 + $frac;
    }

    /* ------------------------------------------------------------------ places */

    private static function join_key( $s ) {
        return implode( '', array_map( array( self::class, 'key' ), self::tokenize( $s ) ) );
    }

    public static function place_index( $catalog ) {
        $data = self::data();
        self::vocab();
        $index = array();
        $te = array();
        foreach ( $data['places'] as $p ) {
            $te[ self::join_key( $p['name'] ) ] = $p['te'];
        }
        $add = function ( $k, $name ) use ( &$index, $te ) {
            if ( strlen( $k ) < 3 || isset( $index[ $k ] ) ) {
                return;
            }
            $index[ $k ] = array( 'key' => $k, 'name' => $name, 'te' => $te[ $k ] ?? $name );
        };
        foreach ( $data['places'] as $p ) {
            $canonical = self::join_key( $p['name'] );
            $add( $canonical, $p['name'] );
            $target = $index[ $canonical ];
            foreach ( array_merge( $p['aliases'], array( $p['te'] ) ) as $a ) {
                $k = self::join_key( $a );
                if ( strlen( $k ) >= 2 && ! isset( $index[ $k ] ) ) {
                    $index[ $k ] = $target;
                }
            }
        }
        foreach ( $catalog['cinemas'] as $c ) {
            $add( self::join_key( $c['locality'] ), $c['locality'] );
            $add( self::join_key( $c['district'] ), $c['district'] );
            foreach ( self::tokenize( $c['district'] ) as $w ) {
                $k = self::key( $w );
                if ( strlen( $k ) >= 5 && ! isset( self::$place_stop[ $k ] ) && preg_match( '/^[a-z]+$/', $k ) ) {
                    $add( $k, $w );
                }
            }
        }
        return $index;
    }

    private static function cinema_in_place( $c, $place ) {
        if ( self::join_key( $c['locality'] ) === $place || self::join_key( $c['district'] ) === $place ) {
            return true;
        }
        return in_array( $place, array_map( array( self::class, 'key' ), self::tokenize( $c['district'] ) ), true );
    }

    /* ------------------------------------------------------------------ parser */

    private static function film_words( $catalog ) {
        $out = array();
        foreach ( $catalog['films'] as $f ) {
            foreach ( array_merge( self::tokenize( $f['title'] ), self::tokenize( $f['title_te'] ?? '' ) ) as $w ) {
                $out[ self::key( $w ) ] = true;
            }
        }
        return $out;
    }

    private static function number_at( $low, $keys, $i ) {
        if ( $i >= count( $keys ) ) {
            return null;
        }
        if ( preg_match( '/^\d+$/', $low[ $i ] ) ) {
            return (int) $low[ $i ];
        }
        foreach ( self::$v['numbers'] as $n ) {
            if ( $n['k'] === $keys[ $i ] ) {
                return $n['n'];
            }
        }
        return null;
    }

    private static function clock_at( $low, $i ) {
        if ( $i >= count( $low ) ) {
            return null;
        }
        if ( ! preg_match( '/^(\d{1,2})(?:[:.](\d{2}))?$/', $low[ $i ], $m ) ) {
            return null;
        }
        $h = (int) $m[1];
        $min = isset( $m[2] ) && '' !== $m[2] ? (int) $m[2] : 0;
        if ( $h > 24 || $min > 59 ) {
            return null;
        }
        return $h * 60 + $min;
    }

    private static function time_at( $low, $keys, $i ) {
        $base = self::clock_at( $low, $i );
        if ( null === $base ) {
            return null;
        }
        $h = intdiv( $base, 60 );
        $m = $base % 60;
        $am = self::phrase_at( $keys, $i + 1, self::$v['am'], false );
        $pm = $am ? 0 : self::phrase_at( $keys, $i + 1, self::$v['pm'], false );
        if ( $am ) {
            if ( 12 === $h ) {
                $h = 0;
            }
            return array( $h * 60 + $m, 1 + $am, true );
        }
        if ( $pm ) {
            if ( $h < 12 ) {
                $h += 12;
            }
            return array( $h * 60 + $m, 1 + $pm, true );
        }
        if ( $h >= 1 && $h <= 8 ) {
            $h += 12;
        }
        return array( min( $h, 24 ) * 60 + $m, 1, false );
    }

    public static function parse_query( $q, $catalog, $now_ms, $prep = null ) {
        $v = self::vocab();
        $q = (string) $q;
        if ( ! mb_check_encoding( $q, 'UTF-8' ) ) {
            $q = mb_convert_encoding( $q, 'UTF-8', 'UTF-8' );
        }
        $query = mb_substr( $q, 0, self::MAX_QUERY, 'UTF-8' );
        $raw = self::tokenize( $query );
        $low = array_map( array( self::class, 'lower' ), $raw );
        $keys = array_map( array( self::class, 'key' ), $low );
        $count = count( $raw );
        $used = array_fill( 0, $count, false );
        $filters = array();
        $chips = array();
        $chip_tokens = array();
        $today = self::ist_day( $now_ms );
        $prep = $prep ?? self::prepare( $catalog );
        $protect = $prep['protect'];
        $places = $prep['places'];

        $take = function ( $from, $n, $kind, $value, $label, $label_te ) use ( &$used, &$chips, &$chip_tokens ) {
            $idx = array();
            for ( $j = $from; $j < $from + $n; $j++ ) {
                $used[ $j ] = true;
                $idx[] = $j;
            }
            $existing = -1;
            foreach ( $chips as $ci => $c ) {
                if ( $c['kind'] === $kind ) {
                    $existing = $ci;
                    break;
                }
            }
            $chip = array( 'kind' => $kind, 'value' => $value, 'label' => $label, 'label_te' => $label_te, 'query' => '' );
            if ( $existing >= 0 ) {
                $chips[ $existing ] = $chip;
                $chip_tokens[ $existing ] = array_merge( $chip_tokens[ $existing ], $idx );
            } else {
                $chips[] = $chip;
                $chip_tokens[] = $idx;
            }
        };
        $set_days = function ( $days, $from, $n, $label ) use ( &$filters, $take ) {
            $filters['date'] = array_map( array( self::class, 'day_to_date' ), $days );
            $take( $from, $n, 'date', implode( ',', $filters['date'] ), $label[0], $label[1] );
        };
        $set_time = function ( $from, $to, $start, $n, $label, $label_te ) use ( &$filters, $take ) {
            $filters['time'] = array( 'from' => $from, 'to' => $to );
            $take( $start, $n, 'time', $from . '-' . $to, $label, $label_te );
        };
        $set_seats = function ( $num, $start, $n ) use ( &$filters, $take ) {
            $filters['seats'] = max( 1, min( 10, $num ) );
            $together = ( $filters['together'] ?? false ) === true;
            $seats = $filters['seats'];
            $label = $together ? $seats . ' seats together' : $seats . ( 1 === $seats ? ' seat' : ' seats' );
            $label_te = $seats . ' సీట్లు' . ( $together ? ' పక్కపక్కనే' : '' );
            $take( $start, $n, 'seats', $seats . ( $together ? '+together' : '' ), $label, $label_te );
        };

        $i = 0;
        while ( $i < $count ) {
            // Dates.
            $n = self::phrase_at( $keys, $i, $v['dayafter'], true, $protect );
            if ( $n ) {
                $set_days( array( $today + 2 ), $i, $n, self::day_label( $today + 2, $today ) );
                $i += $n;
                continue;
            }
            $n = self::phrase_at( $keys, $i, $v['tonight'], true, $protect );
            if ( $n ) {
                $set_days( array( $today ), $i, $n, array( 'Today', 'ఈరోజు' ) );
                $set_time( 1080, 1439, $i, $n, 'Tonight', 'ఈ రాత్రి' );
                $i += $n;
                continue;
            }
            $n = self::phrase_at( $keys, $i, $v['today'], true, $protect );
            if ( $n ) {
                $set_days( array( $today ), $i, $n, array( 'Today', 'ఈరోజు' ) );
                $i += $n;
                continue;
            }
            $n = self::phrase_at( $keys, $i, $v['tomorrow'], true, $protect );
            if ( $n ) {
                $set_days( array( $today + 1 ), $i, $n, array( 'Tomorrow', 'రేపు' ) );
                $i += $n;
                continue;
            }
            $lead = self::phrase_at( $keys, $i, $v['next'], false ) ?: self::phrase_at( $keys, $i, $v['this'], false );
            $is_next = self::phrase_at( $keys, $i, $v['next'], false ) > 0;
            $w0 = $lead ? $i + $lead : $i;
            $wk = -1;
            $wn = 0;
            for ( $w = 0; $w < 7; $w++ ) {
                $len = self::phrase_at( $keys, $w0, $v['weekdays'][ $w ], true, $protect );
                if ( $len > $wn ) {
                    $wn = $len;
                    $wk = $w;
                }
            }
            if ( $wk >= 0 ) {
                $tw = self::date_parts( $today )['w'];
                $delta = ( $wk - $tw + 7 ) % 7;
                if ( $is_next && 0 === $delta ) {
                    $delta = 7;
                }
                $set_days( array( $today + $delta ), $i, $lead + $wn, self::day_label( $today + $delta, $today ) );
                $i += $lead + $wn;
                continue;
            }
            $we = self::phrase_at( $keys, $w0, $v['weekend'], true, $protect );
            if ( $we ) {
                $tw = self::date_parts( $today )['w'];
                $days = 0 === $tw ? array( $today ) : ( 6 === $tw ? array( $today, $today + 1 ) : array( $today + ( 6 - $tw ), $today + ( 7 - $tw ) ) );
                $p = self::date_parts( $days[0] );
                $set_days( $days, $i, $lead + $we, array( 'Weekend', 'వీకెండ్ ' . $p['d'] . '/' . $p['m'] ) );
                $i += $lead + $we;
                continue;
            }
            // "7 dec", "7th december", "dec 7".
            $day = -1;
            $month = -1;
            $len = 0;
            $d1 = preg_match( '/^\d{1,2}$/', $low[ $i ] ) ? (int) $low[ $i ] : -1;
            if ( $d1 >= 1 && $d1 <= 31 ) {
                $j = $i + 1;
                if ( self::phrase_at( $keys, $j, $v['ordinal'], false ) ) {
                    $j++;
                }
                for ( $mo = 0; $mo < 12; $mo++ ) {
                    if ( self::phrase_at( $keys, $j, $v['months'][ $mo ], false ) ) {
                        $month = $mo + 1;
                        $day = $d1;
                        $len = $j + 1 - $i;
                        break;
                    }
                }
            }
            if ( $month < 0 ) {
                for ( $mo = 0; $mo < 12; $mo++ ) {
                    if ( self::phrase_at( $keys, $i, $v['months'][ $mo ], false ) && $i + 1 < $count && preg_match( '/^\d{1,2}$/', $low[ $i + 1 ] ) ) {
                        $d2 = (int) $low[ $i + 1 ];
                        if ( $d2 >= 1 && $d2 <= 31 ) {
                            $month = $mo + 1;
                            $day = $d2;
                            $len = 2;
                            if ( self::phrase_at( $keys, $i + 2, $v['ordinal'], false ) ) {
                                $len = 3;
                            }
                        }
                        break;
                    }
                }
            }
            if ( $month > 0 ) {
                $p = self::date_parts( $today );
                $target = self::day_from_date( $p['y'], $month, $day );
                if ( $target < $today - 31 ) {
                    $target = self::day_from_date( $p['y'] + 1, $month, $day );
                }
                $set_days( array( $target ), $i, $len, self::day_label( $target, $today ) );
                $i += $len;
                continue;
            }
            // Times.
            $after = self::phrase_at( $keys, $i, $v['after'], false );
            $before = $after ? 0 : self::phrase_at( $keys, $i, $v['before'], false );
            $at = $after || $before ? 0 : self::phrase_at( $keys, $i, $v['at'], false );
            $lead = $after ?: ( $before ?: $at );
            $t = self::time_at( $low, $keys, $i + $lead );
            $next_is_seat = $t ? self::phrase_at( $keys, $i + $lead + $t[1], $v['seatWords'], false ) > 0 : false;
            if ( $t && ! $next_is_seat && ( $lead || $t[2] ) ) {
                list( $min, $used2 ) = $t;
                if ( $after ) {
                    $set_time( $min, 1439, $i, $lead + $used2, 'After ' . self::clock( $min ), self::clock( $min ) . ' తర్వాత' );
                } elseif ( $before ) {
                    $set_time( 0, $min, $i, $lead + $used2, 'Before ' . self::clock( $min ), self::clock( $min ) . ' ముందు' );
                } else {
                    $set_time( $min, min( 1439, $min + 59 ), $i, $lead + $used2, 'At ' . self::clock( $min ), self::clock( $min ) . ' కి' );
                }
                $i += $lead + $used2;
                continue;
            }
            if ( ! $lead && $t && ! $next_is_seat ) {
                $post = $i + $t[1];
                $pa = self::phrase_at( $keys, $post, $v['after'], false );
                $pb = $pa ? 0 : self::phrase_at( $keys, $post, $v['before'], false );
                if ( $pa || $pb ) {
                    $min = $t[0];
                    if ( $pa ) {
                        $set_time( $min, 1439, $i, $t[1] + $pa, 'After ' . self::clock( $min ), self::clock( $min ) . ' తర్వాత' );
                    } else {
                        $set_time( 0, $min, $i, $t[1] + $pb, 'Before ' . self::clock( $min ), self::clock( $min ) . ' ముందు' );
                    }
                    $i += $t[1] + $pa + $pb;
                    continue;
                }
            }
            $pn = 0;
            $period = null;
            foreach ( $v['periods'] as $p ) {
                $len = self::phrase_at( $keys, $i, $p['words'], true, $protect );
                if ( $len > $pn ) {
                    $pn = $len;
                    $period = $p;
                }
            }
            if ( $period ) {
                $en = ucfirst( $period['name'] );
                $end = 1440 === $period['to'] + 1 ? 1439 : $period['to'] + 1;
                $set_time( $period['from'], $period['to'], $i, $pn, $en . ' (' . self::clock( $period['from'] ) . '–' . self::clock( $end ) . ')', self::PERIOD_TE[ $period['name'] ] );
                $i += $pn;
                continue;
            }
            // Format.
            $fn = 0;
            $fv = '';
            foreach ( $v['formats'] as $f ) {
                $len = self::phrase_at( $keys, $i, $f['words'], true, $protect );
                if ( $len > $fn ) {
                    $fn = $len;
                    $fv = $f['value'];
                }
            }
            if ( $fn ) {
                $filters['format'] = $fv;
                $take( $i, $fn, 'format', $fv, $fv, $fv );
                $i += $fn;
                continue;
            }
            // Language.
            $ln = 0;
            $lang = null;
            foreach ( $v['languages'] as $l ) {
                $len = self::phrase_at( $keys, $i, $l['words'], true, $protect );
                if ( $len > $ln ) {
                    $ln = $len;
                    $lang = $l;
                }
            }
            if ( $lang ) {
                $filters['language'] = $lang['value'];
                $take( $i, $ln, 'language', $lang['value'], $lang['value'], $lang['te'] );
                $i += $ln;
                continue;
            }
            // Price.
            $u = self::phrase_at( $keys, $i, $v['under'], false );
            $j = $i + $u;
            $cur = self::phrase_at( $keys, $j, $v['currency'], false );
            $j += $cur;
            $amount = preg_match( '/^\d{2,4}$/', $low[ $j ] ?? '' ) ? (int) $low[ $j ] : -1;
            if ( $amount >= 0 ) {
                $after_cur = self::phrase_at( $keys, $j + 1, $v['currency'], false );
                $post = self::phrase_at( $keys, $j + 1 + $after_cur, $v['under'], false );
                if ( $u || $cur || $after_cur || $post ) {
                    $filters['maxPrice'] = $amount;
                    $len = $j + 1 + $after_cur + $post - $i;
                    $take( $i, $len, 'price', (string) $amount, 'Under ₹' . $amount, '₹' . $amount . ' లోపు' );
                    $i += $len;
                    continue;
                }
            }
            $ch = self::phrase_at( $keys, $i, $v['cheap'], true, $protect );
            if ( $ch ) {
                $cheap = self::data()['price']['cheapMax'];
                $filters['maxPrice'] = $cheap;
                $take( $i, $ch, 'price', (string) $cheap, 'Under ₹' . $cheap, '₹' . $cheap . ' లోపు' );
                $i += $ch;
                continue;
            }
            // Seats.
            $tg = self::phrase_at( $keys, $i, $v['together'], true, $protect );
            if ( $tg ) {
                $filters['together'] = true;
                $set_seats( $filters['seats'] ?? 2, $i, $tg );
                $i += $tg;
                continue;
            }
            $cp = self::phrase_at( $keys, $i, $v['couple'], true, $protect );
            if ( $cp ) {
                $filters['together'] = true;
                $set_seats( 2, $i, $cp );
                $i += $cp;
                continue;
            }
            $lead = self::phrase_at( $keys, $i, $v['seatFor'], false );
            $num = self::number_at( $low, $keys, $i + $lead );
            if ( null !== $num && $num >= 1 && $num <= 10 ) {
                $sw = self::phrase_at( $keys, $i + $lead + 1, $v['seatWords'], true, $protect );
                if ( $lead || $sw ) {
                    $tg2 = self::phrase_at( $keys, $i + $lead + 1 + $sw, $v['together'], true, $protect );
                    if ( $tg2 ) {
                        $filters['together'] = true;
                    }
                    $set_seats( $num, $i, $lead + 1 + $sw + $tg2 );
                    $i += $lead + 1 + $sw + $tg2;
                    continue;
                }
            }
            $fam = self::phrase_at( $keys, $i, $v['family'], false );
            if ( $fam && null === self::number_at( $low, $keys, $i + 1 ) ) {
                $set_seats( $filters['seats'] ?? 4, $i, $fam );
                $i += $fam;
                continue;
            }
            // Places.
            $found = null;
            $fl = 0;
            for ( $w = min( 3, $count - $i ); $w >= 1 && ! $found; $w-- ) {
                $k = '';
                for ( $j = $i; $j < $i + $w; $j++ ) {
                    $k .= $keys[ $j ];
                }
                if ( 1 === $w && isset( $protect[ $k ] ) ) {
                    continue;
                }
                if ( isset( $places[ $k ] ) ) {
                    $found = $places[ $k ];
                    $fl = $w;
                }
            }
            $ki = $keys[ $i ];
            if ( ! $found && strlen( $ki ) >= 5 && preg_match( '/^[a-z]+$/', $ki ) && ! isset( $protect[ $ki ] ) && ! isset( self::$stop[ $ki ] ) ) {
                $best = null;
                foreach ( $places as $k => $p ) {
                    $k = (string) $k;
                    if ( strlen( $k ) >= 5 && preg_match( '/^[a-z]+$/', $k ) && abs( strlen( $k ) - strlen( $ki ) ) <= 1 && self::edit_distance( $k, $ki ) <= 1 ) {
                        if ( ! $best || strcmp( $k, $best['key'] ) < 0 ) {
                            $best = $p;
                        }
                    }
                }
                if ( $best ) {
                    $found = $best;
                    $fl = 1;
                }
            }
            if ( $found ) {
                $filters['place'] = array( 'name' => $found['name'], 'key' => $found['key'] );
                $take( $i, $fl, 'place', $found['name'], $found['name'], $found['te'] );
                $i += $fl;
                continue;
            }
            $i++;
        }

        $text = array();
        for ( $j = 0; $j < $count; $j++ ) {
            if ( $used[ $j ] ) {
                continue;
            }
            $k = $keys[ $j ];
            if ( isset( self::$stop[ $k ] ) || ! preg_match( '/[a-z0-9]/', $k ) ) {
                continue;
            }
            if ( preg_match( '/^\d+$/', $k ) && strlen( $k ) < 3 ) {
                continue;
            }
            $text[] = $k;
        }
        foreach ( $chips as $ci => $chip ) {
            $drop = array_flip( $chip_tokens[ $ci ] );
            $rest = array();
            foreach ( $raw as $j => $tok ) {
                if ( ! isset( $drop[ $j ] ) ) {
                    $rest[] = $tok;
                }
            }
            $chips[ $ci ]['query'] = implode( ' ', $rest );
        }
        return array( 'q' => $query, 'text' => $text, 'filters' => $filters, 'chips' => $chips );
    }

    /* ------------------------------------------------------------------ matching and ranking */

    private static function words( $s ) {
        $out = array();
        foreach ( self::tokenize( $s ) as $t ) {
            $k = self::key( $t );
            if ( preg_match( '/[a-z0-9]/', $k ) && ! in_array( $k, $out, true ) ) {
                $out[] = $k;
            }
        }
        return $out;
    }

    private static function without_stop( $list ) {
        $kept = array_values( array_filter( $list, function ( $w ) {
            return ! isset( self::$stop[ $w ] );
        } ) );
        return $kept ? $kept : $list;
    }

    private static function match_text( $text, $w ) {
        $n = count( $text );
        if ( ! $n ) {
            return array( 'score' => 0, 'why' => array() );
        }
        $sum = 0;
        $best = 0;
        $matched = 0;
        $hit_strong = array();
        $hit_te = array();
        $why = array();
        foreach ( $text as $q ) {
            $s = 0;
            $src = '';
            $hit = '';
            foreach ( $w['strong'] as $x ) {
                $val = self::token_score( $q, $x );
                if ( $val > $s ) {
                    $s = $val;
                    $src = 'name';
                    $hit = $x;
                }
            }
            foreach ( $w['te'] as $x ) {
                $val = self::token_score( $q, $x );
                if ( $val > $s ) {
                    $s = $val;
                    $src = 'te';
                    $hit = $x;
                }
            }
            foreach ( $w['weak'] as $x ) {
                $val = intdiv( self::token_score( $q, $x ), 2 );
                if ( $val > $s ) {
                    $s = $val;
                    $src = 'weak';
                    $hit = $x;
                }
            }
            $joined = '';
            if ( count( $w['strong'] ) >= 2 ) {
                $val = self::token_score( $q, implode( '', $w['strong'] ) );
                if ( $val > $s ) {
                    $s = $val;
                    $src = 'name';
                    $hit = '';
                    $joined = 'name';
                }
            }
            if ( count( $w['te'] ) >= 2 ) {
                $val = self::token_score( $q, implode( '', $w['te'] ) );
                if ( $val > $s ) {
                    $s = $val;
                    $src = 'te';
                    $hit = '';
                    $joined = 'te';
                }
            }
            if ( $s > 0 ) {
                $matched++;
                if ( 'name' === $joined ) {
                    foreach ( $w['strong'] as $x ) {
                        $hit_strong[ $x ] = true;
                    }
                } elseif ( 'te' === $joined ) {
                    foreach ( $w['te'] as $x ) {
                        $hit_te[ $x ] = true;
                    }
                } elseif ( 'name' === $src ) {
                    $hit_strong[ $hit ] = true;
                } elseif ( 'te' === $src ) {
                    $hit_te[ $hit ] = true;
                }
                $reason = 'weak' === $src ? 'address' : ( $s < 100 && 85 !== $s ? 'spelling' : ( 'te' === $src ? 'title_te' : 'name' ) );
                if ( ! in_array( $reason, $why, true ) ) {
                    $why[] = $reason;
                }
            }
            $sum += $s;
            if ( $s > $best ) {
                $best = $s;
            }
        }
        if ( $best < 50 ) {
            return array( 'score' => 0, 'why' => array() );
        }
        $cover = max(
            $w['strong'] ? intdiv( 30 * count( $hit_strong ), count( $w['strong'] ) ) : 0,
            $w['te'] ? intdiv( 30 * count( $hit_te ), count( $w['te'] ) ) : 0
        );
        $all = $matched === $n ? 20 : 0;
        return array( 'score' => intdiv( $sum, $n ) + $cover + $all, 'why' => $why );
    }

    private static function show_passes( $s, $f, $in_place ) {
        if ( isset( $f['date'] ) && ! in_array( self::day_to_date( self::ist_day( $s['_ms'] ) ), $f['date'], true ) ) {
            return false;
        }
        if ( isset( $f['time'] ) ) {
            $m = intdiv( ( $s['_ms'] + self::IST_MS ) % self::DAY_MS, 60000 );
            if ( $m < $f['time']['from'] || $m > $f['time']['to'] ) {
                return false;
            }
        }
        if ( isset( $f['format'] ) && false === strpos( strtoupper( $s['format'] ), strtoupper( $f['format'] ) ) ) {
            return false;
        }
        if ( isset( $f['language'] ) && $s['language'] !== $f['language'] ) {
            return false;
        }
        if ( isset( $f['maxPrice'] ) && $s['min_price'] > $f['maxPrice'] ) {
            return false;
        }
        if ( isset( $f['seats'] ) ) {
            if ( ! empty( $f['together'] ) && isset( $s['max_together'] ) ) {
                if ( $s['max_together'] < $f['seats'] ) {
                    return false;
                }
            } elseif ( $s['free'] < $f['seats'] ) {
                return false;
            }
        }
        if ( isset( $f['place'] ) && ! isset( $in_place[ $s['theatre_id'] ] ) ) {
            return false;
        }
        return true;
    }

    private static function has_show_filter( $f ) {
        return isset( $f['date'] ) || isset( $f['time'] ) || isset( $f['format'] ) || isset( $f['maxPrice'] ) || isset( $f['seats'] );
    }

    private static function filter_why( $f ) {
        $out = array();
        if ( isset( $f['place'] ) ) {
            $out[] = 'place';
        }
        if ( isset( $f['language'] ) ) {
            $out[] = 'language';
        }
        if ( isset( $f['format'] ) ) {
            $out[] = 'format';
        }
        if ( isset( $f['date'] ) ) {
            $out[] = 'date';
        }
        if ( isset( $f['time'] ) ) {
            $out[] = 'time';
        }
        if ( isset( $f['maxPrice'] ) ) {
            $out[] = 'price';
        }
        if ( isset( $f['seats'] ) ) {
            $out[] = ! empty( $f['together'] ) ? 'together' : 'seats';
        }
        return $out;
    }

    private static function place_checker( $catalog, $f ) {
        $ok = array();
        if ( isset( $f['place'] ) ) {
            foreach ( $catalog['cinemas'] as $c ) {
                if ( self::cinema_in_place( $c, $f['place']['key'] ) ) {
                    $ok[ $c['id'] ] = true;
                }
            }
        }
        return $ok;
    }

    /** Adds the epoch milliseconds of each show (parsed once). */
    private static function with_ms( $catalog ) {
        foreach ( $catalog['shows'] as $i => $s ) {
            if ( ! isset( $s['_ms'] ) ) {
                $catalog['shows'][ $i ]['_ms'] = self::ms( $s['starts_at'] );
            }
        }
        return $catalog;
    }

    public static function together_candidates( $parsed, $catalog, $now_ms, $limit = 80 ) {
        if ( empty( $parsed['filters']['together'] ) ) {
            return array();
        }
        $catalog = self::with_ms( $catalog );
        $f = $parsed['filters'];
        unset( $f['seats'], $f['together'] );
        $in_place = self::place_checker( $catalog, $f );
        $list = array();
        foreach ( $catalog['shows'] as $s ) {
            if ( $s['_ms'] > $now_ms && self::show_passes( $s, $f, $in_place ) ) {
                $list[] = $s;
            }
        }
        usort( $list, function ( $a, $b ) {
            return strcmp( $a['starts_at'], $b['starts_at'] ) ?: strcmp( $a['id'], $b['id'] );
        } );
        return array_map( function ( $s ) {
            return $s['id'];
        }, array_slice( $list, 0, $limit ) );
    }

    public static function prepare( $catalog ) {
        self::vocab();
        $films = array();
        foreach ( $catalog['films'] as $film ) {
            $films[ $film['id'] ] = array(
                'strong' => self::without_stop( self::words( $film['title'] ) ),
                'te' => self::without_stop( self::words( $film['title_te'] ?? '' ) ),
                'weak' => self::words( implode( ' ', $film['genres'] ?? array() ) ),
            );
        }
        $cinemas = array();
        foreach ( $catalog['cinemas'] as $c ) {
            $strong = self::without_stop( self::words( $c['name'] ) );
            $all = self::words( $c['search'] ?? ( $c['name'] . ' ' . $c['locality'] . ' ' . $c['district'] ) );
            $cinemas[ $c['id'] ] = array( 'strong' => $strong, 'te' => array(), 'weak' => array_values( array_diff( $all, $strong ) ) );
        }
        return array( 'protect' => self::film_words( $catalog ), 'places' => self::place_index( $catalog ), 'films' => $films, 'cinemas' => $cinemas );
    }

    private static function run( $parsed, $catalog, $now_ms, $f, $prep ) {
        $text = $parsed['text'];
        $has_text = count( $text ) > 0;
        $in_place = self::place_checker( $catalog, $f );
        $upcoming = array();
        foreach ( $catalog['shows'] as $s ) {
            if ( $s['_ms'] > $now_ms ) {
                $upcoming[] = $s;
            }
        }
        $passing = array();
        foreach ( $upcoming as $s ) {
            if ( self::show_passes( $s, $f, $in_place ) ) {
                $passing[] = $s;
            }
        }
        $show_filter = self::has_show_filter( $f );
        $f_why = self::filter_why( $f );
        $film_shows = array();
        $cinema_shows = array();
        $any_shows = array();
        foreach ( $upcoming as $s ) {
            $any_shows[ $s['theatre_id'] ] = true;
        }
        foreach ( $passing as $s ) {
            $film_shows[ $s['movie_id'] ] = ( $film_shows[ $s['movie_id'] ] ?? 0 ) + 1;
            $cinema_shows[ $s['theatre_id'] ] = ( $cinema_shows[ $s['theatre_id'] ] ?? 0 ) + 1;
        }
        $has_lang = isset( $f['language'] );
        $has_place = isset( $f['place'] );

        $film_text = array();
        $films = array();
        foreach ( $catalog['films'] as $film ) {
            $m = self::match_text( $text, $prep['films'][ $film['id'] ] );
            if ( $has_text && 0 === $m['score'] ) {
                continue;
            }
            $film_text[ $film['id'] ] = $m['score'];
            $n = $film_shows[ $film['id'] ] ?? 0;
            if ( $has_lang && $film['language'] !== $f['language'] ) {
                continue;
            }
            if ( ( $show_filter || $has_place ) && 0 === $n ) {
                continue;
            }
            if ( ! $has_text && ! $show_filter && ! $has_place && ! $has_lang ) {
                continue;
            }
            $score = $has_text ? $m['score'] : ( $has_lang && ! $has_place ? 65 : 55 ) + min( $n, 20 );
            $why = $m['why'];
            foreach ( $f_why as $x ) {
                if ( 'place' !== $x || $n > 0 ) {
                    $why[] = $x;
                }
            }
            $films[] = array(
                'type' => 'film', 'id' => $film['id'], 'title' => $film['title'], 'title_te' => $film['title_te'] ?? null,
                'language' => $film['language'], 'score' => $score, 'why' => $why, 'shows' => $n,
            );
        }

        $cinema_text = array();
        $cinemas = array();
        $cinema_by_id = array();
        foreach ( $catalog['cinemas'] as $c ) {
            $cinema_by_id[ $c['id'] ] = $c;
            $m = array( 'score' => 0, 'why' => array() );
            if ( $has_text ) {
                $m = self::match_text( $text, $prep['cinemas'][ $c['id'] ] );
                if ( 0 === $m['score'] ) {
                    continue;
                }
                $cinema_text[ $c['id'] ] = $m['score'];
            }
            if ( $has_place && ! isset( $in_place[ $c['id'] ] ) ) {
                continue;
            }
            $n = $cinema_shows[ $c['id'] ] ?? 0;
            if ( ( $show_filter || $has_lang ) && 0 === $n ) {
                continue;
            }
            if ( ! $has_text && ! $show_filter && ! $has_place && ! $has_lang ) {
                continue;
            }
            $demo = ! empty( $c['demo'] );
            $bonus = ( isset( $any_shows[ $c['id'] ] ) ? 5 : 0 ) + ( $demo ? 3 : 0 );
            $score = ( $has_text ? $m['score'] : 60 + min( $n, 20 ) ) + $bonus;
            $cinemas[] = array(
                'type' => 'cinema', 'id' => $c['id'], 'name' => $c['name'], 'locality' => $c['locality'], 'district' => $c['district'],
                'demo' => $demo, 'score' => $score, 'why' => array_merge( $m['why'], $f_why ), 'shows' => $n,
            );
        }

        $results = array_merge( $films, $cinemas );
        usort( $results, function ( $a, $b ) {
            $d = $b['score'] - $a['score'];
            if ( $d ) {
                return $d;
            }
            if ( $a['type'] !== $b['type'] ) {
                return 'film' === $a['type'] ? -1 : 1;
            }
            $na = 'film' === $a['type'] ? $a['title'] : $a['name'];
            $nb = 'film' === $b['type'] ? $b['title'] : $b['name'];
            return strcmp( $na, $nb ) ?: strcmp( $a['id'], $b['id'] );
        } );

        $film_by_id = array();
        foreach ( $catalog['films'] as $film ) {
            $film_by_id[ $film['id'] ] = $film;
        }
        $shows = array();
        foreach ( $passing as $s ) {
            $film = $film_by_id[ $s['movie_id'] ] ?? null;
            $c = $cinema_by_id[ $s['theatre_id'] ] ?? null;
            if ( ! $film || ! $c ) {
                continue;
            }
            if ( $has_lang && $film['language'] !== $f['language'] ) {
                continue;
            }
            $score = 0;
            $why = array();
            if ( $has_text ) {
                $ft = $film_text[ $film['id'] ] ?? 0;
                $ct = $cinema_text[ $c['id'] ] ?? 0;
                if ( 0 === $ft && 0 === $ct ) {
                    continue;
                }
                $score = $ft + $ct;
                if ( $ft ) {
                    $why[] = 'film';
                }
                if ( $ct ) {
                    $why[] = 'cinema';
                }
            } elseif ( ! $show_filter && ! $has_place && ! $has_lang ) {
                continue;
            }
            $shows[] = array(
                'type' => 'show', 'id' => $s['id'], 'movie_id' => $s['movie_id'], 'title' => $film['title'], 'title_te' => $film['title_te'] ?? null,
                'theatre_id' => $c['id'], 'theatre' => $c['name'], 'locality' => $c['locality'], 'starts_at' => $s['starts_at'],
                'language' => $s['language'], 'format' => $s['format'], 'min_price' => $s['min_price'], 'free' => $s['free'],
                'score' => $score, 'why' => array_merge( $why, $f_why ),
            );
        }
        usort( $shows, function ( $a, $b ) {
            return ( $b['score'] - $a['score'] ) ?: ( strcmp( $a['starts_at'], $b['starts_at'] ) ?: strcmp( $a['id'], $b['id'] ) );
        } );
        return array( 'results' => array_slice( $results, 0, self::MAX_RESULTS ), 'shows' => array_slice( $shows, 0, self::MAX_SHOWS ) );
    }

    /**
     * Parses the query and ranks films, cinemas and shows, relaxing filters (format, time, price, seats, date,
     * language, place) one at a time while nothing matches. Same contract as search() in search.ts.
     *
     * $catalog = array( 'films' => [...], 'cinemas' => [...], 'shows' => [...] ); show prices and counts are integers.
     */
    public static function search( $q, $catalog, $now_ms, $parsed = null, $prep = null ) {
        $prep = $prep ?? self::prepare( $catalog );
        $parsed = $parsed ?? self::parse_query( $q, $catalog, $now_ms, $prep );
        $catalog = self::with_ms( $catalog );
        $f = $parsed['filters'];
        $relaxed = array();
        $out = self::run( $parsed, $catalog, $now_ms, $f, $prep );
        $empty = 0 === count( $parsed['text'] ) && 0 === count( $parsed['filters'] );
        if ( ! $empty ) {
            $map = array( 'format' => 'format', 'time' => 'time', 'date' => 'date', 'language' => 'language', 'place' => 'place' );
            foreach ( self::SHOW_FILTERS as $k ) {
                if ( count( $out['results'] ) > 0 ) {
                    break;
                }
                if ( 'price' === $k ) {
                    if ( ! isset( $f['maxPrice'] ) ) {
                        continue;
                    }
                    unset( $f['maxPrice'] );
                } elseif ( 'seats' === $k ) {
                    if ( ! isset( $f['seats'] ) ) {
                        continue;
                    }
                    unset( $f['seats'], $f['together'] );
                } else {
                    if ( ! isset( $f[ $map[ $k ] ] ) ) {
                        continue;
                    }
                    unset( $f[ $map[ $k ] ] );
                }
                $relaxed[] = $k;
                $out = self::run( $parsed, $catalog, $now_ms, $f, $prep );
            }
        }
        return array(
            'q' => $parsed['q'], 'text' => $parsed['text'], 'filters' => (object) $parsed['filters'], 'chips' => $parsed['chips'],
            'relaxed' => $relaxed, 'results' => $out['results'], 'shows' => $out['shows'],
        );
    }

    /** Longest block of free seats side by side in any row of a layout. */
    public static function max_together( $layout, $free ) {
        $best = 0;
        foreach ( $layout['rows'] as $row ) {
            $run = 0;
            foreach ( $row['positions'] as $p ) {
                if ( 'seat' === $p['kind'] && isset( $p['key'] ) && isset( $free[ $p['key'] ] ) ) {
                    $run++;
                    if ( $run > $best ) {
                        $best = $run;
                    }
                } else {
                    $run = 0;
                }
            }
        }
        return $best;
    }
}
