<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

final class TBZ_Layout_CSV {
    const MAX_BYTES = 1048576;

    private const HEADER = array(
        'section', 'section_order', 'row_label', 'row_order', 'group_order',
        'position', 'seat_label', 'kind', 'aisle_before_row',
    );

    private const KINDS = array( 'standard', 'premium', 'recliner', 'companion', 'wheelchair', 'gap' );

    public static function parse( $original ) {
        if ( ! is_string( $original ) || '' === $original || strlen( $original ) > self::MAX_BYTES || ! preg_match( '//u', $original ) ) {
            throw new InvalidArgumentException( 'Upload a UTF-8 CSV up to 1 MB.' );
        }

        $stream = fopen( 'php://temp', 'r+' );
        if ( false === $stream ) {
            throw new RuntimeException( 'Could not read the CSV.' );
        }

        try {
            if ( 0 === strpos( $original, "\xEF\xBB\xBF" ) ) {
                $original = substr( $original, 3 );
            }

            fwrite( $stream, $original );
            rewind( $stream );
            if ( self::HEADER !== fgetcsv( $stream, 0, ',', '"', '' ) ) {
                throw new InvalidArgumentException( 'The CSV header must match the TBZ seating chart template.' );
            }

            $sections = array();
            $section_orders = array();
            $counts = array_fill_keys( self::KINDS, 0 );
            $record = 1;
            while ( false !== ( $fields = fgetcsv( $stream, 0, ',', '"', '' ) ) ) {
                $record++;
                if ( array( null ) === $fields ) {
                    continue;
                }
                if ( count( $fields ) !== count( self::HEADER ) ) {
                    self::invalid( $record, 'expected nine columns.' );
                }

                $fields = array_map( 'trim', $fields );
                if ( array() === array_filter( $fields, 'strlen' ) ) {
                    continue;
                }

                list( $section, $section_order, $row, $row_order, $group, $position, $label, $kind, $aisle ) = $fields;
                foreach ( array( $section, $row, $label ) as $name ) {
                    if ( strlen( $name ) > 120 || preg_match( '/[\x00-\x1F\x7F]/', $name ) ) {
                        self::invalid( $record, 'a name or label is too long or contains a control character.' );
                    }
                }

                if ( '' === $section || '' === $row || ! in_array( $kind, self::KINDS, true ) || ! in_array( strtolower( $aisle ), array( 'yes', 'no' ), true ) ) {
                    self::invalid( $record, 'provide a section, row, supported kind and yes/no aisle value.' );
                }

                foreach ( array( $section_order, $row_order, $group, $position ) as $number ) {
                    if ( ! preg_match( '/\A[0-9]{1,4}\z/', $number ) || (int) $number < 1 ) {
                        self::invalid( $record, 'section order, row order, group and position must be positive integers up to 9999.' );
                    }
                }

                $section_order = (int) $section_order;
                $row_order = (int) $row_order;
                $group = (int) $group;
                $position = (int) $position;
                $aisle = 'yes' === strtolower( $aisle );
                if ( ( '' === $label ) !== ( 'gap' === $kind ) ) {
                    self::invalid( $record, 'use a printed label for each seat or wheelchair space and leave labels blank for gaps.' );
                }

                if ( ! isset( $sections[ $section ] ) ) {
                    $sections[ $section ] = array( 'name' => $section, 'order' => $section_order, 'rows' => array(), 'row_orders' => array() );
                }
                if ( $sections[ $section ]['order'] !== $section_order || ( isset( $section_orders[ $section_order ] ) && $section_orders[ $section_order ] !== $section ) ) {
                    self::invalid( $record, 'the section order conflicts with another CSV record.' );
                }
                $section_orders[ $section_order ] = $section;

                $section_rows = &$sections[ $section ]['rows'];
                $row_orders = &$sections[ $section ]['row_orders'];
                if ( ! isset( $section_rows[ $row ] ) ) {
                    $section_rows[ $row ] = array( 'label' => $row, 'order' => $row_order, 'aisle_before' => $aisle, 'positions' => array(), 'labels' => array() );
                }

                $current = &$section_rows[ $row ];
                if ( $current['order'] !== $row_order || $current['aisle_before'] !== $aisle || ( isset( $row_orders[ $row_order ] ) && $row_orders[ $row_order ] !== $row ) ) {
                    self::invalid( $record, 'the row order or aisle flag conflicts with another CSV record.' );
                }
                $row_orders[ $row_order ] = $row;

                if ( isset( $current['positions'][ $position ] ) || ( '' !== $label && isset( $current['labels'][ $label ] ) ) ) {
                    self::invalid( $record, 'the position or printed seat label is duplicated in this row.' );
                }

                $current['positions'][ $position ] = array( 'number' => $position, 'group' => $group, 'label' => $label, 'kind' => $kind );
                if ( '' !== $label ) {
                    $current['labels'][ $label ] = true;
                }
                $counts[ $kind ]++;
                unset( $current, $section_rows, $row_orders );
            }

            $seat_count = array_sum( $counts ) - $counts['gap'] - $counts['wheelchair'];
            if ( 0 === $seat_count + $counts['wheelchair'] ) {
                throw new InvalidArgumentException( 'The CSV contains no seats or wheelchair spaces.' );
            }

            usort( $sections, self::by_order() );
            foreach ( $sections as &$section ) {
                unset( $section['row_orders'] );
                usort( $section['rows'], self::by_order() );
                foreach ( $section['rows'] as &$row ) {
                    unset( $row['labels'] );
                    ksort( $row['positions'], SORT_NUMERIC );
                    $previous_group = 0;
                    foreach ( $row['positions'] as $point ) {
                        if ( $point['group'] < $previous_group ) {
                            throw new InvalidArgumentException( 'Group order cannot go backwards within row ' . $row['label'] . '.' );
                        }
                        $previous_group = $point['group'];
                    }
                    $row['positions'] = array_values( $row['positions'] );
                }
                unset( $row );
            }
            unset( $section );

            return array( 'sections' => $sections, 'seat_count' => $seat_count, 'wheelchair_count' => $counts['wheelchair'], 'gap_count' => $counts['gap'] );
        } finally {
            fclose( $stream );
        }
    }

    public static function header() {
        return implode( ',', self::HEADER );
    }

    private static function by_order() {
        return static function ( $first, $second ) {
            return $first['order'] <=> $second['order'];
        };
    }

    private static function invalid( $record, $message ) {
        throw new InvalidArgumentException( 'CSV record ' . $record . ': ' . $message );
    }
}
