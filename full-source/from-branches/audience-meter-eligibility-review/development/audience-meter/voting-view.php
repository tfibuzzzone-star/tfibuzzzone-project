<?php
declare(strict_types=1);
namespace TFBuzzZone\Audience;
require_once __DIR__ . '/audience-meter.php';

function escape(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Server-rendered voting UI candidate. The integration must derive the gate
 * and nonce from the existing WordPress consent/authentication mechanism.
 * The trusted same-origin action is supplied by the existing vote store.
 * No public form is emitted by default; no vote is stored here.
 */
function render_meter(int $filmId, array $summary, bool $collectionOpen = false,
    bool $loggedIn = false, string $nonce = '', string $action = ''): string {
    $d = display($summary);
    $id = 'tfbz-audience-' . $filmId;
    $out = '<section class="tfbz-audience" aria-labelledby="' . $id . '-heading">';
    $out .= '<h3 id="' . $id . '-heading">Audience Meter</h3>';
    $out .= '<p class="tfbz-audience-score">' . escape($d['value']) . '</p>';
    $out .= '<p>' . escape($d['detail']) . '</p><p>' . escape($d['note']) . '</p>';
    $safeAction = preg_match('~^/[a-zA-Z0-9/_-]+$~D', $action) === 1 && strpos($action, '//') === false;
    if ($filmId <= 0 || !$collectionOpen || !$loggedIn || $nonce === '' || !$safeAction) {
        $out .= '<p class="tfbz-audience-status">Reader voting is not available in this session.</p></section>';
        return $out;
    }
    $out .= '<form method="post" action="' . escape($action) . '">';
    $out .= '<input type="hidden" name="film_id" value="' . $filmId . '">';
    $out .= '<input type="hidden" name="_wpnonce" value="' . escape($nonce) . '">';
    $out .= '<fieldset><legend>Rate this movie out of 5</legend><div class="tfbz-audience-choices">';
    for ($n = 1; $n <= 5; ++$n) {
        $out .= '<label><input type="radio" name="score" value="' . $n . '" required> ' . $n . '</label>';
    }
    $out .= '</div></fieldset>';
    $out .= '<label class="tfbz-audience-consent"><input type="checkbox" name="consent" value="1" required> I agree to submit my rating for moderation and aggregation.</label>';
    $out .= '<p><a href="/privacy-policy/">Privacy policy</a> · One current rating per account and movie. Ratings are reviewed before counting.</p>';
    $out .= '<button type="submit">Submit rating</button></form></section>';
    return $out;
}
