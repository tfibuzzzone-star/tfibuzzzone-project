<?php
defined( 'ABSPATH' ) || exit;

function tfbz_newsroom_catalog_details( int $title, array $event ): array {
	if ( ! $title ) {
		return $event;
	}
	$names = array();
	foreach ( array_slice( tfbz_catalog_value( $title, 'cast_ids' ), 0, 5 ) as $person ) {
		$name = trim( wp_strip_all_tags( get_the_title( $person ) ) );
		if ( $name ) {
			$names[] = $name;
		}
	}
	$rating = tfbz_catalog_value( $title, 'tmdb_rating' );
	$event['cast'] = $names ? implode( ', ', $names ) : ( $event['cast'] ?? '' );
	$event['synopsis'] = (string) get_post_meta( $title, 'tfbz_tmdb_synopsis', true ) ?: ( $event['synopsis'] ?? '' );
	$event['platforms'] = tfbz_catalog_value( $title, 'ott_platform' ) ?: ( $event['platforms'] ?? '' );
	$event['rating'] = $rating ? (string) $rating . ' / 10' : ( $event['rating'] ?? '' );
	return $event;
}

function tfbz_newsroom_catalog_list( string $kind, string $region, array $languages, string $from, string $until ): array {
	$api_language = 'en-US';
	$queries = array();
	if ( 'movie' === $kind ) {
		foreach ( array( 'upcoming', 'now_playing' ) as $endpoint ) {
			$queries[] = array( 'movie/' . $endpoint, array( 'language' => $api_language, 'region' => $region ) );
		}
	} else {
		$queries[] = array( 'tv/on_the_air', array( 'language' => $api_language ) );
	}
	foreach ( $languages as $language ) {
		$filters = array(
			'language' => $api_language, 'with_original_language' => $language, 'include_adult' => 'false',
			'sort_by' => 'popularity.desc', 'with_origin_country' => $region,
		);
		if ( 'movie' === $kind ) {
			$filters += array( 'region' => $region, 'with_release_type' => '3|4', 'release_date.gte' => $from, 'release_date.lte' => $until );
		} else {
			$filters += array( 'first_air_date.gte' => $from, 'first_air_date.lte' => $until );
		}
		$queries[] = array( 'discover/' . $kind, $filters );
	}
	$lists = array();
	foreach ( $queries as list( $path, $filters ) ) {
		$result = tfbz_catalog_tmdb( $path, $filters );
		$lists[] = is_wp_error( $result ) ? array() : (array) ( $result['results'] ?? array() );
	}
	// Interleave lists so a busy regional endpoint cannot starve language-specific discoveries.
	$rows = array();
	for ( $index = 0; $index < 20; ++$index ) {
		foreach ( $lists as $list ) {
			$row = $list[ $index ] ?? null;
			if ( is_array( $row ) && ! empty( $row['id'] ) && empty( $row['adult'] ) &&
				in_array( $row['original_language'] ?? '', $languages, true ) ) {
				$rows[ (int) $row['id'] ] = $row;
			}
		}
	}
	return $rows;
}

function tfbz_newsroom_catalog_events( string $kind, array $data, string $region, string $today, string $from, string $until ): array {
	$events = array();
	$regional = array();
	if ( 'tv' === $kind ) {
		$day = $data['first_air_date'] ?? '';
		if ( in_array( $region, $data['origin_country'] ?? array(), true ) && $day >= $from && $day <= $until && tfbz_template_date( $day ) ) {
			$events[] = array( 'kind' => 'premiere', 'date' => $day );
		}
	} else {
		foreach ( $data['release_dates']['results'] ?? array() as $country ) {
			if ( $region !== ( $country['iso_3166_1'] ?? '' ) ) {
				continue;
			}
			foreach ( $country['release_dates'] ?? array() as $release ) {
				$day = substr( (string) ( $release['release_date'] ?? '' ), 0, 10 );
				$type = (int) ( $release['type'] ?? 0 );
				if ( in_array( $type, array( 3, 4 ), true ) && tfbz_template_date( $day ) ) {
					$regional[ $type ][ $day ] = true;
				}
			}
		}
		foreach ( $regional as $type => $dates ) {
			// Multiple distinct dates can be reissues or conflicting metadata. Require a unique date.
			if ( 1 !== count( $dates ) ) {
				continue;
			}
			$day = array_key_first( $dates );
			if ( $day >= $from && $day <= $until ) {
				$events[] = array( 'kind' => 4 === $type ? 'streaming' : ( $day > $today ? 'release' : 'released' ), 'date' => $day );
			}
		}
	}
	$videos = array();
	foreach ( $data['videos']['results'] ?? array() as $video ) {
		$day = substr( (string) ( $video['published_at'] ?? '' ), 0, 10 );
		$key = $video['key'] ?? '';
		$cast = preg_match( '/\bcast\s+(?:reveal|announcement)\b/i', $video['name'] ?? '' );
		$trailer = 'Trailer' === ( $video['type'] ?? '' );
		if ( empty( $video['official'] ) || 'YouTube' !== ( $video['site'] ?? '' ) || ! preg_match( '/^[A-Za-z0-9_-]{11}$/D', $key ) ||
			( ! in_array( $region, $data['origin_country'] ?? array(), true ) && ! $regional && 'movie' === $kind ) ||
			( ! in_array( $region, $data['origin_country'] ?? array(), true ) && 'tv' === $kind ) ||
			( ! $trailer && ! $cast ) || ! tfbz_template_date( $day ) || $day < $from || $day > $today ) {
			continue;
		}
		$event_kind = $cast ? 'cast' : 'trailer';
		if ( ! isset( $videos[ $event_kind ] ) || $day > $videos[ $event_kind ]['date'] ) {
			$videos[ $event_kind ] = array( 'kind' => $event_kind, 'date' => $day, 'official_video' => $key );
		}
	}
	return array_merge( $events, array_values( $videos ) );
}

function tfbz_newsroom_run_catalog( int $author, bool $preview, int $limit = 2 ): array {
	if ( ! function_exists( 'tfbz_catalog_tmdb' ) || ! tfbz_catalog_module( 'news_feed' ) ) {
		return array( 'status' => 'editorial_catalog_unavailable', 'results' => array() );
	}
	if ( ! user_can( $author, $preview ? 'edit_posts' : 'publish_posts' ) ) {
		return array( 'status' => 'editorial_wordpress_unconfigured', 'results' => array() );
	}
	$config = tfbz_catalog_config();
	$settings = $config['newsroom_catalog'] ?? array();
	$region = $config['tmdb']['region'];
	$secondary = array_values( array_diff( $settings['languages'] ?? array( 'te' ), array( 'te' ) ) );
	$languages = array( 'te' );
	if ( $secondary ) {
		$languages[] = $secondary[ intdiv( time(), 1800 ) % count( $secondary ) ];
	}
	$now = new DateTimeImmutable( 'now', new DateTimeZone( 'Asia/Kolkata' ) );
	$dates = array( $now->format( 'Y-m-d' ), $now->modify( '-7 days' )->format( 'Y-m-d' ), $now->modify( '+21 days' )->format( 'Y-m-d' ) );
	$results = array();
	$offset = (int) get_option( 'tfbz_catalog_news_cursor', 0 );
	$types = tfbz_catalog_module( 'ott_originals' ) ? ( $offset % 2 ? array( 'tv', 'movie' ) : array( 'movie', 'tv' ) ) : array( 'movie' );
	foreach ( $types as $kind ) {
		$candidates = tfbz_newsroom_catalog_list( $kind, $region, $languages, $dates[1], $dates[2] );
		if ( ! $candidates ) {
			continue;
		}
		$ids = array_keys( $candidates );
		$start = intdiv( $offset, 2 ) * 6 % count( $ids );
		$ids = array_merge( array_slice( $ids, $start ), array_slice( $ids, 0, $start ) );
		foreach ( array_slice( $ids, 0, 6 ) as $id ) {
			$append = 'movie' === $kind ? 'release_dates,videos,watch/providers,credits' : 'videos,watch/providers,credits';
			$data = tfbz_catalog_tmdb( "$kind/$id", array( 'language' => 'en-US', 'append_to_response' => $append ) );
			if ( is_wp_error( $data ) || (int) ( $data['id'] ?? 0 ) !== $id || ! empty( $data['adult'] ) ||
				! in_array( $data['original_language'] ?? '', $languages, true ) ) {
				continue;
			}
			$title = trim( wp_strip_all_tags( $data['title'] ?? $data['name'] ?? '' ) );
			if ( ! $title ) {
				continue;
			}
			$artwork_role = ! empty( $data['backdrop_path'] ) ? 'backdrop' : 'poster';
			$artwork = $data[ $artwork_role . '_path' ] ?? '';
			if ( ! is_string( $artwork ) || ! preg_match( '~^/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$~D', $artwork ) ) {
				continue;
			}
			$tmdb_url = 'https://www.themoviedb.org/' . $kind . '/' . $id;
			foreach ( tfbz_newsroom_catalog_events( $kind, $data, $region, ...$dates ) as $event ) {
				$identity = $event['official_video'] ?? $event['date'];
				$brief = array(
					'event_id' => "tmdb-$kind-$id-" . $event['kind'] . '-' . strtolower( $identity ),
					'title' => $title, 'tmdb_id' => $id, 'media_type' => $kind,
					'category' => 'tv' === $kind || 'streaming' === $event['kind'] ? 'OTT & Web Series'
						: ( 'te' === $data['original_language'] ? 'Telugu Cinema' : 'Indian Cinema' ),
					'is_second_hand' => false, 'evidence' => "TMDB catalog event: $title, " . $event['kind'] . ' ' . $event['date'],
					'sources' => array( array( 'name' => 'TMDB', 'url' => $tmdb_url ) ),
				);
				$year = (int) substr( $data['release_date'] ?? $data['first_air_date'] ?? '', 0, 4 );
				if ( $year >= 1900 && $year <= 2100 ) {
					$brief['year'] = $year;
				}
				if ( isset( $event['official_video'] ) ) {
					$video = $event['official_video'];
					$brief['video_id'] = $video;
					$brief['sources'][] = array( 'name' => 'Official video', 'url' => 'https://www.youtube.com/watch?v=' . $video );
				}
				if ( tfbz_editorial_existing_event( $brief ) ) {
					continue;
				}
				$platforms = $data['watch/providers']['results'][ $region ]['flatrate'] ?? array();
				$event += array(
					'catalog_sync' => true, 'use_drawer' => true,
					'artwork_path' => $artwork, 'artwork_role' => $artwork_role,
					'synopsis' => trim( wp_strip_all_tags( $data['overview'] ?? '' ) ),
					'cast' => implode( ', ', array_column( array_slice( $data['credits']['cast'] ?? array(), 0, 5 ), 'name' ) ),
					'platforms' => implode( ', ', array_unique( array_column( $platforms, 'provider_name' ) ) ),
					'rating' => ! empty( $data['vote_count'] ) ? (string) (float) $data['vote_average'] . ' / 10' : '',
				);
				$result = tfbz_editorial_run( $brief, $author, $preview, true, $event );
				if ( in_array( $result['status'], array( 'published', 'would_publish' ), true ) || count( $results ) < 10 ) {
					$results[] = array( 'candidate' => $title ) + $result;
				}
				if ( count( array_filter( $results, static function ( $result ) {
					return in_array( $result['status'], array( 'published', 'would_publish' ), true );
				} ) ) >= $limit ) {
					break 3;
				}
			}
		}
	}
	if ( ! $preview ) {
		update_option( 'tfbz_catalog_news_cursor', $offset + 1, false );
	}
	return array( 'status' => $results ? 'editorial_catalog_checked' : 'editorial_catalog_no_verified_updates', 'results' => $results );
}
