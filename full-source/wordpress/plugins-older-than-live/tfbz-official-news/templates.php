<?php
defined( 'ABSPATH' ) || exit;

function tfbz_editorial_generation_mode(): string {
	return 'template' === get_option( 'tfbz_editorial_generation_mode', 'hybrid' ) ||
		'' === tfbz_editorial_setting( 'TFBZ_EDITORIAL_OPENAI_KEY' ) ? 'template' : 'hybrid';
}

function tfbz_editorial_can_fallback( $result ): bool {
	return is_wp_error( $result ) && in_array( $result->get_error_code(),
		array( 'editorial_provider_failed', 'editorial_provider_truncated', 'editorial_generation_unconfigured' ), true );
}

function tfbz_template_has_title( string $text, string $title ): bool {
	return 1 === preg_match( '/(?<![\p{L}\p{N}])' . preg_quote( $title, '/' ) . '(?![\p{L}\p{N}])/iu', $text );
}

function tfbz_template_date( string $value ): string {
	$date = DateTimeImmutable::createFromFormat( '!Y-m-d', $value, new DateTimeZone( 'Asia/Kolkata' ) );
	return $date && $date->format( 'Y-m-d' ) === $value ? $date->format( 'j F Y' ) : '';
}

function tfbz_template_deck( string $kind ): string {
	$decks = array(
		'box' => 'The latest report gives a territory breakdown for the film, with each figure stated in its reported currency.',
		'release' => 'The release date gives audiences a first look at when the title is expected to reach cinemas.',
		'released' => 'The latest release listing puts the film in Indian cinemas, with cast and story details in the catalog.',
		'streaming' => 'The release listing gives the project a digital date, with Indian streaming availability shown separately where listed.',
		'premiere' => 'The series listing includes its first air date and, where available, current streaming options for audiences in India.',
		'teaser' => 'The first footage offers an official look at the production ahead of its next update for audiences.',
		'glimpse' => 'The studio has released a short preview of the film through its official channel for viewers.',
		'trailer' => 'The official footage offers a first look at the production ahead of its next update for audiences.',
		'cast' => 'The announcement adds a new name to the cast, with further production details yet to be covered here.',
	);
	return $decks[ $kind ];
}

function tfbz_template_box_figures( string $text ): array {
	$patterns = array(
		'india' => array( 'amount' => '₹\h*([0-9]+(?:\.[0-9]+)?)\h*crores?\b', 'scope' => '(?:India|Indian domestic)(?:\h+(?:net|gross))?', 'prefix' => '₹ ', 'unit' => ' Crore' ),
		'overseas' => array( 'amount' => '\$\h*([0-9]+(?:\.[0-9]+)?)\h*million\b', 'scope' => '(?:overseas|international)(?:\h+gross)?', 'prefix' => '$ ', 'unit' => ' Million' ),
	);
	$figures = array();
	foreach ( $patterns as $key => $format ) {
		$scope = $format['scope'];
		$number = $format['amount'];
		$lead = preg_match_all( '/\b(' . $scope . ')\b(?:\h+(?:collections?|box office|earned|grossed|netted|took|reach(?:ed)?|was|at|stood|of|is|total(?:led|ed)?|reported)){0,5}\h*[:=–-]?\h*' . $number . '/iu', $text, $before, PREG_SET_ORDER );
		$tail = preg_match_all( '/' . $number . '(?:\h+in|\h+from|\h+across)?\h+(' . $scope . ')\b/iu', $text, $after, PREG_SET_ORDER );
		$claims = array();
		foreach ( $lead ? $before : array() as $match ) {
			$claims[] = array( $match[2], $match[1] );
		}
		foreach ( $tail ? $after : array() as $match ) {
			$claims[] = array( $match[1], $match[2] );
		}
		foreach ( $claims as list( $value, $label ) ) {
			$value = ltrim( $value, '0' );
			$value = '' === $value || '.' === $value[0] ? '0' . $value : $value;
			$value = false === strpos( $value, '.' ) ? $value : rtrim( rtrim( $value, '0' ), '.' );
			$basis = preg_match( '/\b(net|gross)\b/i', $label, $scope_match ) ? strtolower( $scope_match[1] ) : '';
			$figures[ $key ][ $value . ':' . $basis ] = array( 'value' => $value, 'text' => $format['prefix'] . $value . $format['unit'], 'basis' => $basis );
		}
	}
	return $figures;
}

function tfbz_template_verified_texts( array $brief ) {
	$evidence = tfbz_editorial_evidence_text( $brief['evidence'] );
	if ( strlen( $evidence ) < 25 || ! tfbz_template_has_title( $evidence, $brief['title'] ) ) {
		return new WP_Error( 'editorial_template_evidence_required' );
	}
	$live = false;
	foreach ( array_slice( $brief['sources'], 0, 3 ) as $source ) {
		$response = wp_safe_remote_get( $source['url'], array( 'timeout' => 6, 'redirection' => 0, 'limit_response_size' => 1024 * 1024 ) );
		if ( ! is_wp_error( $response ) && 200 === wp_remote_retrieve_response_code( $response ) &&
			false !== strpos( tfbz_editorial_evidence_text( wp_remote_retrieve_body( $response ) ), $evidence ) ) {
			$live = true;
			break;
		}
	}
	if ( ! $live ) {
		return new WP_Error( 'editorial_template_source_unverified' );
	}
	$proof = array();
	foreach ( $brief['corroboration'] ?? array() as $reference ) {
		if ( tfbz_template_has_title( $reference['quote'], $brief['title'] ) ) {
			$proof[] = $reference['quote'];
		}
	}
	return $proof ? array( $evidence, $proof ) : new WP_Error( 'editorial_template_evidence_required' );
}

function tfbz_template_box_story( array $brief, string $evidence, array $proof ) {
	$uncertain = '/\b(?:forecast|projected|projection|estimated|could|might|expected|rumou?r|unconfirmed|denied)\b/i';
	if ( preg_match( $uncertain, $evidence ) ) {
		return new WP_Error( 'editorial_template_no_verified_figures' );
	}
	$figures = tfbz_template_box_figures( $evidence );
	$supported = array();
	foreach ( $figures as $territory => $claims ) {
		if ( 1 !== count( $claims ) ) {
			continue;
		}
		$key = array_key_first( $claims );
		$confirmed = false;
		foreach ( $proof as $reference ) {
			if ( preg_match( $uncertain, $reference ) ) {
				continue;
			}
			$cross_check = tfbz_template_box_figures( $reference )[ $territory ] ?? array();
			if ( $cross_check && ( 1 !== count( $cross_check ) || ! isset( $cross_check[ $key ] ) ) ) {
				continue 2;
			}
			$confirmed = $confirmed || isset( $cross_check[ $key ] );
		}
		if ( $confirmed ) {
			$supported[ $territory ] = $claims[ $key ];
		}
	}
	if ( ! $supported ) {
		return new WP_Error( 'editorial_template_no_verified_figures' );
	}
	// Structured totals carry more claims than the copy. Require both sources to state their basis and cutoff.
	foreach ( array( 'bo_india_net_cr', 'bo_overseas_usd_m', 'bo_worldwide_cr' ) as $field ) {
		if ( ! isset( $brief['box_office'][ $field ] ) ) {
			continue;
		}
		$territory = array( 'bo_india_net_cr' => 'india', 'bo_overseas_usd_m' => 'overseas' )[ $field ] ?? '';
		$basis = 'india' === $territory ? 'net' : 'gross';
		$date = tfbz_template_date( substr( (string) $brief['box_office']['cutoff'], 0, 10 ) );
		$period_matches = static function ( string $text ) use ( $date, $brief ): bool {
			return preg_match( '/\b(?:cumulative|lifetime|to date)\b/i', $text ) &&
				preg_match( '/\b(?:all languages|all-language)\b/i', $text ) &&
				( false !== stripos( $text, $date ) || false !== strpos( $text, substr( $brief['box_office']['cutoff'], 0, 10 ) ) );
		};
		if ( ! $date || ! isset( $supported[ $territory ] ) || $basis !== $supported[ $territory ]['basis'] ||
			(float) $brief['box_office'][ $field ] !== (float) $supported[ $territory ]['value'] ||
			! $period_matches( $evidence ) || ! array_filter( $proof, static function ( $text ) use ( $period_matches, $territory, $supported ) {
				$claims = tfbz_template_box_figures( $text );
				return $period_matches( $text ) && isset( $claims[ $territory ][ $supported[ $territory ]['value'] . ':' . $supported[ $territory ]['basis'] ] );
			} ) ) {
			return new WP_Error( 'editorial_template_unsupported_box_rollup' );
		}
	}
	$phrases = array();
	foreach ( $supported as $territory => $claim ) {
		$scope = 'india' === $territory ? 'India' : 'overseas';
		$phrases[] = $claim['text'] . ( $claim['basis'] ? ' ' . $claim['basis'] : '' ) . ' in the ' . $scope . ' market';
	}
	$primary = reset( $supported );
	$variant = hexdec( substr( hash( 'sha256', $brief['event_id'] ), 0, 1 ) ) % 2;
	return array(
		'headline' => tfbz_template_headline( $brief['title'], ( $variant ? ' reports ' : ' posts ' ) . $primary['text'] ),
		'deck' => tfbz_template_deck( 'box' ),
		'opening' => $brief['title'] . ( $variant ? ' has reported ' : ' put up a reported ' ) . implode( ' and ', $phrases ) . '.',
	);
}

function tfbz_template_headline( string $subject, string $suffix ): string {
	$limit = 68 - preg_match_all( '/./us', $suffix );
	if ( preg_match_all( '/./us', $subject ) > $limit && $limit > 1 ) {
		preg_match( '/^.{1,' . ( $limit - 1 ) . '}/us', $subject, $match );
		$subject = rtrim( $match[0] ?? '' ) . '…';
	}
	return $subject . $suffix;
}

function tfbz_template_story( array $brief, ?array $catalog = null ) {
	$title = $brief['title'];
	$extra = '';
	if ( $catalog ) {
		$kind = $catalog['kind'];
		$date = tfbz_template_date( $catalog['date'] );
		$hooks = array(
			'release' => array( 'sets Indian theatrical date', 'is listed for a theatrical release in India on ' ),
			'released' => array( 'opens in Indian cinemas', 'is listed as having opened in Indian cinemas on ' ),
			'streaming' => array( 'digital release date listed', 'is listed for a digital release in India on ' ),
			'premiere' => array( 'series premiere date listed', 'has a listed series premiere date of ' ),
			'teaser' => array( 'shares official teaser', 'has an official teaser dated ' ),
			'glimpse' => array( 'shares an official glimpse', 'has an official glimpse dated ' ),
			'trailer' => array( 'drops official trailer', 'has an official trailer dated ' ),
			'cast' => array( 'shares official cast reveal', 'has an official cast reveal dated ' ),
		);
		if ( ! empty( $catalog['verified_official'] ) && 'release' === $kind ) {
			$hooks['release'] = array( 'sets theatrical release date', 'is scheduled to open in cinemas on ' );
		}
		if ( ! $date || ! isset( $hooks[ $kind ] ) ) {
			return new WP_Error( 'editorial_template_no_catalog_event' );
		}
		$data = array(
			'headline' => tfbz_template_headline( $title, ' ' . $hooks[ $kind ][0] ),
			'deck' => tfbz_template_deck( $kind ),
			'opening' => $title . ' ' . $hooks[ $kind ][1] . $date . '.',
		);
		foreach ( array( 'synopsis' => 'Synopsis', 'cast' => 'Cast', 'platforms' => 'Listed Indian streaming options', 'rating' => 'TMDB user rating' ) as $key => $label ) {
			if ( ! empty( $catalog[ $key ] ) ) {
				$extra .= '<p><strong>' . esc_html( $label ) . '</strong> ' . esc_html( (string) $catalog[ $key ] ) . '</p>';
			}
		}
	} elseif ( $brief['is_second_hand'] ) {
		$texts = tfbz_template_verified_texts( $brief );
		if ( is_wp_error( $texts ) ) {
			return $texts;
		}
		list( $evidence, $proof ) = $texts;
		if ( 'Box Office' === $brief['category'] ) {
			$data = tfbz_template_box_story( $brief, $evidence, $proof );
			if ( is_wp_error( $data ) ) {
				return $data;
			}
		} else {
			$data = tfbz_template_report_story( $brief, $evidence, $proof );
			if ( is_wp_error( $data ) ) {
				return $data;
			}
		}
	} else {
		return new WP_Error( 'editorial_template_evidence_required' );
	}

	$article = array(
		'status' => 'PUBLISH', 'headline' => $data['headline'], 'subheadline' => $data['deck'],
		'tmdb_search_query' => $title, 'media_type' => $brief['media_type'], 'category' => $brief['category'],
		'is_second_hand' => $brief['is_second_hand'], 'sources' => $brief['sources'],
		'article_body_html' => '<p>' . esc_html( $data['opening'] ) . '</p>' . $extra,
	);
	// Template numbers come from verified catalog data or exact cross-checked evidence.
	$validation = $brief;
	$validation['evidence'] .= ' ' . $data['opening'] . ' ' . $extra;
	return tfbz_editorial_parse( wp_json_encode( $article ), $validation );
}

function tfbz_template_report_story( array $brief, string $evidence, array $proof ) {
	$title = $brief['title'];
	$name = preg_quote( $title, '/' );
	$release = '/\b' . $name . '\h+(?:opens|releases|will open|will release)\h+in\h+(?:theatres|theaters|cinemas)\h+on\h+([0-9]{1,2}\h+[A-Z][a-z]+\h+20[0-9]{2})\b/iu';
	$trailer = '/\b' . $name . '\h+(?:released|posted|shared)\h+(?:its|an|the)\h+official\h+trailer\h+on\h+([0-9]{1,2}\h+[A-Z][a-z]+\h+20[0-9]{2})\b/iu';
	$cast = '/\b([\p{Lu}][\p{L}\p{M}.\x{2019}-]+(?:\h+[\p{Lu}][\p{L}\p{M}.\x{2019}-]+){1,3})\h+joins\h+the\h+cast\h+of\h+' . $name . '\b/u';
	foreach ( array( 'release' => $release, 'trailer' => $trailer, 'cast' => $cast ) as $kind => $pattern ) {
		if ( 1 !== preg_match_all( $pattern, $evidence, $matches ) ) {
			continue;
		}
		$value = $matches[1][0];
		$matched = false;
		foreach ( $proof as $reference ) {
			if ( 1 === preg_match_all( $pattern, $reference, $independent ) && 0 === strcasecmp( $value, $independent[1][0] ) ) {
				$matched = true;
			}
		}
		if ( ! $matched ) {
			continue;
		}
		if ( 'cast' === $kind ) {
			return array( 'headline' => tfbz_template_headline( $value . ' joins ' . $title, '' ), 'deck' => tfbz_template_deck( 'cast' ),
				'opening' => $value . ' has joined the cast of ' . $title . '.' );
		}
		$date = DateTimeImmutable::createFromFormat( '!j F Y', $value );
		if ( $date && $date->format( 'j F Y' ) === ltrim( $value, '0' ) ) {
			if ( 'trailer' === $kind ) {
				return array( 'headline' => tfbz_template_headline( $title, ' drops official trailer' ), 'deck' => tfbz_template_deck( 'trailer' ),
					'opening' => 'The official trailer for ' . $title . ' was released on ' . $value . '.' );
			}
			return array( 'headline' => tfbz_template_headline( $title, ' sets theatrical release date' ), 'deck' => tfbz_template_deck( 'release' ),
				'opening' => $title . ' is scheduled to open in cinemas on ' . $value . '.' );
		}
	}
	return new WP_Error( 'editorial_template_no_verified_update' );
}
