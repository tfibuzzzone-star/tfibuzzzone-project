<?php
/**
 * Audience Meter eligibility and presentation adapter.
 * Deliberately not an auto-loaded WordPress plugin. Integrate with the existing
 * Reporting Records store only after its actual schema and moderation hooks are verified.
 */
declare(strict_types=1);
namespace TFBuzzZone\Audience;

const MIN_VOTES = 100;

/**
 * Each row must represent a current canonical vote, not historical revisions.
 * The adapter must supply internal account ID, film ID, integer score 1..5,
 * source=first_party, status=approved, authenticated=true, consent=true.
 * Duplicate account rows are excluded altogether (fail closed).
 * Do not expose account IDs or input rows publicly.
 */
function aggregate(int $filmId, iterable $rows): array {
    if ($filmId <= 0) {
        return ['status' => 'pending', 'count' => 0, 'score' => null, 'scale' => 5];
    }
    $seen = [];
    $votes = [];
    foreach ($rows as $row) {
        if (!is_array($row) || ($row['film_id'] ?? null) !== $filmId) {
            continue;
        }
        $id = $row['account_id'] ?? null;
        if (!is_int($id) || $id <= 0) {
            continue;
        }
        if (isset($seen[$id])) {
            unset($votes[$id]);
            continue;
        }
        $seen[$id] = true;
        $score = $row['score'] ?? null;
        if (($row['source'] ?? null) !== 'first_party' ||
            ($row['status'] ?? null) !== 'approved' ||
            ($row['authenticated'] ?? null) !== true ||
            ($row['consent'] ?? null) !== true ||
            !is_int($score) || $score < 1 || $score > 5) {
            continue;
        }
        $votes[$id] = $score;
    }
    $count = count($votes);
    return [
        'status' => $count >= MIN_VOTES ? 'verified' : 'pending',
        'count' => $count,
        'score' => $count >= MIN_VOTES ? round(array_sum($votes) / $count, 2) : null,
        'scale' => 5,
    ];
}

/** Build safe display from the canonical aggregate only. */
function display(array $summary, bool $compact = false): array {
    $count = max(0, (int) ($summary['count'] ?? 0));
    $score = $summary['score'] ?? null;
    $verified = ($summary['status'] ?? '') === 'verified' &&
        $count >= MIN_VOTES && (is_int($score) || is_float($score)) &&
        is_finite((float) $score) && $score >= 1 && $score <= 5;
    $value = $verified ? rtrim(rtrim(number_format((float) $score, 2, '.', ''), '0'), '.') : 'Pending';
    return [
        'label' => 'Audience Meter',
        'value' => $verified && !$compact ? $value . ' / 5' : $value,
        'detail' => $count . ' eligible moderated ' . ($count === 1 ? 'vote' : 'votes'),
        'note' => $verified ? 'First-party reader ratings' : 'Available after 100 eligible moderated votes',
        'color' => '#79BDFF',
    ];
}

/**
 * Validate a proposed submission before passing it to the existing store.
 * The server integration must derive all security booleans from verified
 * session, CSRF nonce, consent gate and valid published movie; never request fields.
 * The canonical store must enforce a unique film/account key transactionally.
 * A new vote or revision is always pending and requires moderator approval.
 */
function prepare_vote(int $filmId, int $accountId, $score, bool $collectionOpen,
    bool $csrfValid, bool $consentAccepted, bool $publishedMovie): array {
    if (!$collectionOpen || !$csrfValid || !$consentAccepted || !$publishedMovie ||
        $filmId <= 0 || $accountId <= 0 || !is_int($score) || $score < 1 || $score > 5) {
        throw new \InvalidArgumentException('Vote is not eligible for submission.');
    }
    return [
        'film_id' => $filmId, 'account_id' => $accountId, 'score' => $score,
        'source' => 'first_party', 'status' => 'pending',
        'authenticated' => true, 'consent' => true,
    ];
}
