<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/** Attach operator measurements to the seating chart version used at rehearsal. */
final class TBZ_Auditorium_Measurements {
    private const MAX_BYTES = 524288;

    public static function upload( array $chart ) {
        $file = $_FILES['measurements'] ?? null;
        if ( null === $file || UPLOAD_ERR_NO_FILE === ( $file['error'] ?? null ) ) {
            return null;
        }
        if ( UPLOAD_ERR_OK !== ( $file['error'] ?? null )
            || ! is_string( $file['tmp_name'] ?? null ) || ! is_uploaded_file( $file['tmp_name'] ) ) {
            throw new InvalidArgumentException( 'Choose a valid auditorium measurements JSON file.' );
        }
        $raw = file_get_contents( $file['tmp_name'], false, null, 0, self::MAX_BYTES + 1 );
        if ( ! is_string( $raw ) || strlen( $raw ) > self::MAX_BYTES ) {
            throw new InvalidArgumentException( 'The measurements file must be smaller than 512 KB.' );
        }
        return self::parse( $raw, $chart );
    }

    public static function parse( $raw, array $chart ) {
        $data = json_decode( $raw, true, 32 );
        $source = is_string( $data['source'] ?? null ) ? sanitize_text_field( $data['source'] ) : '';
        if ( '' === $source || strlen( $source ) > 240 || ! is_array( $data['screen'] ?? null )
            || ! is_array( $data['seats'] ?? null ) || empty( $data['seats'] ) ) {
            throw new InvalidArgumentException( 'Include a measurement source, screen dimensions, and at least one measured seat.' );
        }
        $screen = array(
            'width_m' => self::number( $data['screen'], 'width_m', 0.5, 100 ),
            'height_m' => self::number( $data['screen'], 'height_m', 0.5, 100 ),
            'bottom_m' => self::number( $data['screen'], 'bottom_m', -100, 100 ),
        );

        $positions = array();
        foreach ( $chart['sections'] as $section ) {
            foreach ( $section['rows'] as $row ) {
                foreach ( $row['positions'] as $seat ) {
                    if ( 'gap' !== $seat['kind'] ) {
                        $positions[ self::key( $section['order'], $row['order'], $seat['number'] ) ] = true;
                    }
                }
            }
        }
        $seats = array();
        foreach ( $data['seats'] as $row ) {
            if ( ! is_array( $row ) || ! is_int( $row['section_order'] ?? null )
                || ! is_int( $row['row_order'] ?? null ) || ! is_int( $row['position'] ?? null ) ) {
                throw new InvalidArgumentException( 'Each measured seat must identify its chart section, row, and position using integers.' );
            }
            foreach ( array( 'section_order', 'row_order', 'position' ) as $axis ) {
                if ( $row[ $axis ] < 1 || $row[ $axis ] > 9999 ) {
                    throw new InvalidArgumentException( 'Chart section, row, and position must be between 1 and 9999.' );
                }
            }
            $key = self::key( $row['section_order'], $row['row_order'], $row['position'] );
            if ( ! isset( $positions[ $key ] ) || isset( $seats[ $key ] ) ) {
                throw new InvalidArgumentException( 'Measurements must match unique seats or wheelchair spaces in the chart.' );
            }
            $seats[ $key ] = array(
                'x_m' => self::number( $row, 'x_m', -100, 100 ),
                'distance_m' => self::number( $row, 'distance_m', 0.5, 200 ),
                'eye_height_m' => self::number( $row, 'eye_height_m', -100, 100 ),
            );
        }

        ksort( $seats );
        return array( 'source' => $source, 'screen' => $screen, 'seats' => $seats );
    }

    public static function key( $section, $row, $position ) {
        return sprintf( '%04d%04d%04d', $section, $row, $position );
    }

    private static function number( array $record, $field, $min, $max ) {
        $value = $record[ $field ] ?? null;
        if ( ( ! is_int( $value ) && ! is_float( $value ) ) || ! is_finite( $value ) || $value < $min || $value > $max ) {
            throw new InvalidArgumentException( 'Enter a valid measurement in metres for ' . $field . '.' );
        }
        return $value;
    }
}
