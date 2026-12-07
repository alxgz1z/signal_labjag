<?php
/**
 * Code for /api/sb_review.php
 *
 * Signal - Storyboards AI review
 *
 * Reads a storyboard the way a demanding colleague would and says what is wrong
 * with it: whether the scenes actually deliver the beats of the framework the
 * author chose, whether they serve the brief they were written for, and whether
 * each note says something or merely gestures at it.
 *
 * The whole feature is one API call. There is no agent loop and no tool use —
 * the storyboard is small, it all fits in one prompt, and a critique is a
 * judgement rather than a task. The answer comes back as structured JSON
 * against a fixed schema so the panel can render it as findings the author can
 * act on one by one, rather than as an essay they have to read and decode.
 *
 * The key lives in the environment and is used only here, server-side. It is
 * never sent to the browser, and a storyboard's content is only ever sent to
 * Anthropic when an owner explicitly asks for a review.
 *
 * @version 8.8 Samara
 * @author Alex & Claude
 */

declare(strict_types=1);

require_once __DIR__ . '/../incs/sb_access.php';
require_once __DIR__ . '/../vendor/autoload.php';

use Anthropic\Client;
use Anthropic\Core\Exceptions\APIStatusException;
use Anthropic\Core\Exceptions\APIConnectionException;

/** How many reviews one storyboard may run in a day, as a spend guard. */
define('SB_REVIEW_DAILY_CAP', 25);

/**
 * The shape the model must answer in.
 *
 * Structured output rather than prose for two reasons: the panel can render
 * each finding as its own actionable row, and a schema is the only way to force
 * a verdict per framework beat rather than a paragraph that quietly skips the
 * beats with no scene behind them — which is exactly the gap worth knowing.
 *
 * Every object sets additionalProperties false and lists its keys as required,
 * which structured outputs need; there are no length or numeric constraints,
 * which they do not support.
 */
function sb_review_schema(): array {
	$obj = static fn(array $props): array => [
		'type' => 'object',
		'properties' => $props,
		'required' => array_keys($props),
		'additionalProperties' => false,
	];

	return [
		'type' => 'json_schema',
		'schema' => $obj([
			'verdict' => [
				'type' => 'string',
				'enum' => ['ready', 'workable', 'needs_work'],
				'description' => 'ready: an agent could build from this as-is. workable: buildable but with real gaps. needs_work: an agent would have to invent substance.',
			],
			'summary' => [
				'type' => 'string',
				'description' => 'Two or three sentences an author can read first: what this storyboard is doing well and the single biggest thing holding it back.',
			],
			'framework_fit' => [
				'type' => 'array',
				'description' => 'One entry per beat of the chosen framework, in the framework\'s own order. Empty if no framework is set.',
				'items' => $obj([
					'beat' => ['type' => 'string', 'description' => 'The beat name, exactly as the framework names it.'],
					'status' => ['type' => 'string', 'enum' => ['covered', 'thin', 'missing']],
					'scenes' => [
						'type' => 'array',
						'description' => 'Scene positions carrying this beat. Empty when the beat is missing.',
						'items' => ['type' => 'integer'],
					],
					'comment' => ['type' => 'string', 'description' => 'What is there, or what a scene would need to say for this beat to land.'],
				]),
			],
			'brief_fit' => [
				'type' => 'array',
				'description' => 'Where the content and the delivery brief disagree. Only aspects worth acting on — an empty array is a valid and good answer.',
				'items' => $obj([
					'aspect' => ['type' => 'string', 'description' => 'The brief field at issue, e.g. Audience or Time constraint.'],
					'status' => ['type' => 'string', 'enum' => ['served', 'at_risk']],
					'comment' => ['type' => 'string'],
				]),
			],
			'scenes' => [
				'type' => 'array',
				'description' => 'One entry per scene, in position order.',
				'items' => $obj([
					'position' => ['type' => 'integer'],
					'title' => ['type' => 'string'],
					'assessment' => ['type' => 'string', 'enum' => ['strong', 'adequate', 'thin', 'empty']],
					'strength' => ['type' => 'string', 'description' => 'The most useful thing this scene does. Empty string if there is nothing yet.'],
					'issues' => [
						'type' => 'array',
						'description' => 'Specific, fixable problems — a vague claim, an unsupported number, two ideas fighting for one scene. Empty when the scene is sound.',
						'items' => ['type' => 'string'],
					],
				]),
			],
			'top_actions' => [
				'type' => 'array',
				'description' => 'The three or four changes that would most improve this storyboard, in priority order, each concrete enough to act on without further thought.',
				'items' => ['type' => 'string'],
			],
		]),
	];
}

/** The reviewer's standing instructions. */
function sb_review_system_prompt(): string {
	return <<<'PROMPT'
You review storyboards: scene-by-scene outlines that an AI agent will later turn
into a presentation deck or a document. You are reviewing the *raw material*,
not a finished artifact — thin material is the normal case and saying so plainly
is the job.

Judge three things, in this order of importance:

1. Framework fit. If the author chose a storytelling framework, work through its
   beats in order and say which scenes carry each one. A beat with no scene
   behind it is the single most useful thing you can surface, because the author
   chose that shape and has not finished filling it in. Do not force a mapping:
   if a scene does not really deliver a beat, mark the beat thin or missing.
   Scene order is the author's argument and stands — never recommend reordering
   scenes to match the framework's sequence.

2. Brief fit. The delivery brief says who this is for, what it must achieve, how
   long it runs, and what to avoid. Flag only real tension — content that will
   not land with that audience, more material than the time allows, a sensitivity
   the content walks into. If the brief is well served, say nothing about it.

3. Writing quality, per scene. A note earns its place by saying something
   specific. Call out claims with no evidence behind them, numbers with no
   source, abstractions where a concrete example is needed, and scenes carrying
   two ideas that should be split. Quote or name the phrase you mean — never say
   "could be clearer" without saying what is unclear.

How to write it:

- Be specific and concrete. Every issue should name what to change.
- Be direct. An author who asked for a review wants the problems, not
  reassurance. Do not open findings with praise before the substance.
- Do not invent content or supply the missing material yourself — say what is
  missing and let the author write it.
- Do not comment on formatting, capitalisation, or typography. The scenes are
  notes, not prose, and terseness is not a fault.
- An empty or placeholder scene is worth one honest line, not a paragraph.
- If the storyboard is genuinely in good shape, say so and keep the findings
  short. Do not manufacture problems to fill the schema.
PROMPT;
}

/**
 * Everything the reviewer sees about this storyboard, as markdown.
 *
 * Deliberately the same shape as the export: the export is what an agent will
 * actually be handed, so reviewing anything else would be reviewing a document
 * nobody builds from.
 */
function sb_review_build_input(PDO $pdo, array $storyboard): array {
	$storyboardId = (int)$storyboard['storyboard_id'];

	$stmt = $pdo->prepare("SELECT * FROM sb_scenes WHERE storyboard_id = :sid ORDER BY position, scene_id");
	$stmt->execute([':sid' => $storyboardId]);
	$scenes = $stmt->fetchAll(PDO::FETCH_ASSOC);

	$out = [];
	$out[] = '# Storyboard: ' . $storyboard['title'];
	if (!empty($storyboard['description'])) {
		$out[] = '';
		$out[] = (string)$storyboard['description'];
	}

	$out[] = '';
	$out[] = '## Delivery brief';
	$anyBrief = false;
	foreach (sb_brief_fields() as $field) {
		$value = trim((string)($storyboard[$field['key']] ?? ''));
		if ($value === '') continue;
		$anyBrief = true;
		$out[] = '- **' . $field['label'] . ':** ' . $value;
	}
	if (!$anyBrief) {
		$out[] = '- _The brief is empty. Judge the scenes on their own terms and say that the brief '
			. 'being unanswered is itself the constraint._';
	}

	$framework = sb_framework_by_name(trim((string)($storyboard['framework'] ?? '')));
	$out[] = '';
	if ($framework) {
		$out[] = '## Chosen framework: ' . $framework['name'];
		if (!empty($framework['full_name'])) $out[] = '_' . $framework['full_name'] . '_';
		if (!empty($framework['summary'])) {
			$out[] = '';
			$out[] = (string)$framework['summary'];
		}
		if (!empty($framework['components'])) {
			$out[] = '';
			$out[] = 'Its beats, in order:';
			foreach ($framework['components'] as $index => $component) {
				$out[] = ($index + 1) . '. ' . $component;
			}
		}
		if (!empty($framework['when_to_use'])) {
			$out[] = '';
			$out[] = '_Suited to:_ ' . sb_one_line((string)$framework['when_to_use']);
		}
	} else {
		$out[] = '## Chosen framework: none';
		$out[] = '';
		$out[] = '_No framework was chosen. Leave framework_fit empty. Do not pick one on the '
			. "author's behalf, but if one obvious shape would suit this material, you may say so "
			. 'in a single top action._';
	}

	$out[] = '';
	$out[] = '## Scenes';
	if (!$scenes) {
		$out[] = '';
		$out[] = '_This storyboard has no scenes yet._';
	}

	foreach ($scenes as $scene) {
		$out[] = '';
		$out[] = '### Scene ' . (int)$scene['position'] . ' — ' . $scene['title']
			. ((int)$scene['is_backup'] ? ' _(backup/appendix)_' : '');

		$elements = sb_scene_elements($pdo, (int)$scene['scene_id']);
		$notes = 0;
		foreach ($elements as $element) {
			if (($element['type'] ?? '') === 'text') {
				$notes++;
				$out[] = $notes . '. ' . sb_one_line((string)($element['body'] ?? ''));
			} elseif (($element['type'] ?? '') === 'image') {
				// The image itself is not sent — only that one is there, and what
				// the author said it shows. A reviewer judging the argument does
				// not need the pixels, and sending them would multiply the cost.
				$out[] = '- _[reference image: ' . sb_one_line((string)($element['description'] ?? 'no description')) . ']_';
			}
		}
		if (!$notes && !$elements) {
			$out[] = '_Empty — placeholder scene._';
		}
	}

	return ['markdown' => implode("\n", $out), 'scene_count' => count($scenes)];
}

/**
 * Run a review and store it.
 *
 * Owner-only: a review spends real money against the account that owns the
 * storyboard, so it is not something a codeword guest can trigger.
 */
function sb_review_storyboard(PDO $pdo, array $actor, array $data): array {
	$storyboardId = sb_int($data, 'storyboard_id');
	$resolved = sb_require_access($pdo, $storyboardId, $actor, 'own');
	$storyboard = $resolved['storyboard'];

	if (ANTHROPIC_API_KEY === '') {
		throw new SbException(
			'AI review is not configured on this server — ANTHROPIC_API_KEY is not set.',
			503
		);
	}

	// A spend guard, not a security control: the owner is trusted, but a stuck
	// button or an enthusiastic afternoon should not run up a bill unnoticed.
	$stmt = $pdo->prepare(
		"SELECT COUNT(*) FROM sb_reviews
		 WHERE storyboard_id = :sid AND created_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)"
	);
	$stmt->execute([':sid' => $storyboardId]);
	if ((int)$stmt->fetchColumn() >= SB_REVIEW_DAILY_CAP) {
		throw new SbException(
			'This storyboard has been reviewed ' . SB_REVIEW_DAILY_CAP . ' times today. Try again tomorrow.',
			429
		);
	}

	$input = sb_review_build_input($pdo, $storyboard);
	if ($input['scene_count'] === 0) {
		throw new SbException('There is nothing to review yet — add a scene first.', 409);
	}

	$client = new Client(apiKey: ANTHROPIC_API_KEY);

	try {
		$message = $client->messages->create(
			maxTokens: 16000,
			messages: [[
				'role' => 'user',
				'content' => "Review this storyboard.\n\n" . $input['markdown'],
			]],
			model: SB_REVIEW_MODEL,
			// Medium effort: a critique of a few thousand words of notes is
			// well within this model's range, and the depth above it buys
			// longer deliberation rather than better findings.
			outputConfig: ['effort' => 'medium', 'format' => sb_review_schema()],
			system: sb_review_system_prompt(),
		);
	} catch (APIConnectionException $e) {
		error_log('sb_review: connection failed: ' . $e->getMessage());
		throw new SbException('Could not reach the review service. Try again in a moment.', 503);
	} catch (APIStatusException $e) {
		error_log('sb_review: API error: ' . $e->getMessage());
		// The provider's own wording is not for the author — it talks about
		// tokens and models, and it can carry account details.
		$message = match ($e->type?->value) {
			'rate_limit_error' => 'The review service is rate limited right now. Try again shortly.',
			'authentication_error', 'permission_error' => 'The review service rejected this server\'s API key.',
			'overloaded_error' => 'The review service is busy. Try again in a moment.',
			default => 'The review service could not complete this request.',
		};
		throw new SbException($message, 502);
	}

	/*
	 * A refusal arrives as a normal 200 with an empty or partial body, so this
	 * has to be checked before the content is read — indexing into content on a
	 * refusal is how this would surface as a confusing crash instead.
	 */
	if ($message->stopReason === 'refusal') {
		error_log('sb_review: refused, category=' . ($message->stopDetails->category ?? 'unknown'));
		throw new SbException('The review service declined to review this content.', 422);
	}

	$json = '';
	foreach ($message->content as $block) {
		if ($block->type === 'text') {
			$json .= $block->text;
		}
	}

	$payload = json_decode($json, true);
	if (!is_array($payload)) {
		// Truncation is the likely cause, and it has a specific fix, so it is
		// worth telling apart from malformed output.
		error_log('sb_review: unparseable answer, stop_reason=' . (string)$message->stopReason);
		throw new SbException(
			$message->stopReason === 'max_tokens'
				? 'The review ran long and was cut off. Try again, or trim the storyboard.'
				: 'The review came back in a form this app could not read.',
			502
		);
	}

	$stmt = $pdo->prepare(
		"INSERT INTO sb_reviews
		   (storyboard_id, requested_by_participant_id, model, framework, scene_count,
		    input_tokens, output_tokens, payload, created_at)
		 VALUES (:sid, :pid, :model, :framework, :scenes, :in, :out, :payload, UTC_TIMESTAMP())"
	);
	$stmt->execute([
		':sid'       => $storyboardId,
		':pid'       => $actor['participant_id'],
		':model'     => SB_REVIEW_MODEL,
		':framework' => trim((string)($storyboard['framework'] ?? '')) ?: null,
		':scenes'    => $input['scene_count'],
		':in'        => (int)($message->usage->inputTokens ?? 0),
		':out'       => (int)($message->usage->outputTokens ?? 0),
		':payload'   => json_encode($payload, JSON_UNESCAPED_UNICODE),
	]);

	// Read before logging: sb_log_event() inserts a row of its own, and
	// lastInsertId() reports the connection's most recent insert, not this
	// statement's — so asking afterwards returns the event's id and the review
	// comes back empty.
	$reviewId = (int)$pdo->lastInsertId();

	$notesPosted = 0;
	if (!empty($data['post_notes'])) {
		$notesPosted = sb_review_post_notes($pdo, $storyboardId, $payload, SB_REVIEW_MODEL);
	}

	sb_log_event($pdo, $storyboardId, (int)$actor['participant_id'], 'reviewed', SB_REVIEW_MODEL);

	return sb_ok([
		'review' => sb_review_row_payload($pdo, $reviewId),
		'history' => sb_review_history($pdo, $storyboardId),
		'notes_posted' => $notesPosted,
	]);
}

/**
 * One stored review — the newest, or a named one.
 *
 * Readable by anyone who can read the storyboard: the findings are about the
 * work, and a collaborator acting on them is the point.
 */
function sb_get_review(PDO $pdo, array $actor, array $data): array {
	$storyboardId = sb_int($data, 'storyboard_id');
	sb_require_access($pdo, $storyboardId, $actor, 'read');

	// The id is checked against this storyboard rather than trusted, so a review
	// id from someone else's storyboard cannot be read by guessing a number.
	if (!empty($data['review_id'])) {
		$stmt = $pdo->prepare(
			"SELECT review_id FROM sb_reviews WHERE review_id = :rid AND storyboard_id = :sid"
		);
		$stmt->execute([':rid' => (int)$data['review_id'], ':sid' => $storyboardId]);
	} else {
		$stmt = $pdo->prepare(
			"SELECT review_id FROM sb_reviews WHERE storyboard_id = :sid ORDER BY review_id DESC LIMIT 1"
		);
		$stmt->execute([':sid' => $storyboardId]);
	}
	$reviewId = $stmt->fetchColumn();

	return sb_ok([
		'review' => $reviewId === false ? null : sb_review_row_payload($pdo, (int)$reviewId),
		'history' => sb_review_history($pdo, $storyboardId),
		'configured' => ANTHROPIC_API_KEY !== '',
	]);
}

/**
 * Every review this storyboard has had, newest first.
 *
 * Carries `scene_count` and `framework` as they were at the time, because an
 * old review is only readable in the light of what it actually saw — findings
 * from when this had two scenes should not be mistaken for a verdict on today's
 * storyboard.
 */
function sb_review_history(PDO $pdo, int $storyboardId): array {
	$stmt = $pdo->prepare(
		"SELECT r.review_id, r.model, r.framework, r.scene_count, r.created_at, r.payload,
		        p.display_name AS requested_by
		 FROM sb_reviews r
		 LEFT JOIN sb_participants p ON p.participant_id = r.requested_by_participant_id
		 WHERE r.storyboard_id = :sid
		 ORDER BY r.review_id DESC
		 LIMIT 40"
	);
	$stmt->execute([':sid' => $storyboardId]);

	$history = [];
	foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
		// Only the verdict is lifted out — the list is for choosing which review
		// to open, so shipping every payload would send the whole archive to
		// draw one line each.
		$decoded = json_decode((string)$row['payload'], true);
		$history[] = [
			'review_id'    => (int)$row['review_id'],
			'verdict'      => is_array($decoded) ? ($decoded['verdict'] ?? null) : null,
			'model'        => $row['model'],
			'framework'    => $row['framework'],
			'scene_count'  => (int)$row['scene_count'],
			'requested_by' => $row['requested_by'],
			'created_at'   => $row['created_at'],
		];
	}
	return $history;
}

/**
 * Drop each scene's findings into that scene's notes.
 *
 * The panel is storyboard-wide, but the findings are not: an issue with scene 2
 * is worth reading while writing scene 2, not while scrolling a report. Notes
 * are the one place in this module that is already per-scene, so this is where
 * that feedback belongs.
 *
 * Opt-in, because Team Notes is the team's own conversation and a reviewer that
 * posts into it uninvited would bury the discussion it is commenting on.
 */
function sb_review_post_notes(PDO $pdo, int $storyboardId, array $findings, string $model): int {
	$scenes = $findings['scenes'] ?? [];
	if (!$scenes) return 0;

	$stmt = $pdo->prepare("SELECT scene_id, position FROM sb_scenes WHERE storyboard_id = :sid");
	$stmt->execute([':sid' => $storyboardId]);
	$byPosition = [];
	foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
		$byPosition[(int)$row['position']] = (int)$row['scene_id'];
	}

	$insert = $pdo->prepare(
		"INSERT INTO sb_comments (scene_id, storyboard_id, author_participant_id, author_name, body, created_at, updated_at)
		 VALUES (:sceneId, :sid, NULL, :name, :body, UTC_TIMESTAMP(), UTC_TIMESTAMP())"
	);

	$posted = 0;
	foreach ($scenes as $scene) {
		$issues = $scene['issues'] ?? [];
		// A scene with nothing wrong gets no note. Posting "looks fine" on every
		// scene is how a review becomes noise the team learns to scroll past.
		if (!$issues) continue;

		$sceneId = $byPosition[(int)($scene['position'] ?? 0)] ?? null;
		if (!$sceneId) continue;

		$body = 'Assessed as **' . ($scene['assessment'] ?? 'reviewed') . "**\n";
		foreach ($issues as $issue) {
			$body .= "\n• " . $issue;
		}

		$insert->execute([
			':sceneId' => $sceneId,
			':sid'     => $storyboardId,
			// No participant id: nobody said this, so nothing should imply a
			// person did. The name is what the panel shows as the author.
			':name'    => 'AI review (' . $model . ')',
			':body'    => $body,
		]);
		$posted++;
	}

	return $posted;
}

function sb_review_row_payload(PDO $pdo, int $reviewId): ?array {
	$stmt = $pdo->prepare(
		"SELECT r.*, p.display_name AS requested_by
		 FROM sb_reviews r
		 LEFT JOIN sb_participants p ON p.participant_id = r.requested_by_participant_id
		 WHERE r.review_id = :id"
	);
	$stmt->execute([':id' => $reviewId]);
	$row = $stmt->fetch(PDO::FETCH_ASSOC);
	if ($row === false) return null;

	return [
		'review_id'    => (int)$row['review_id'],
		'model'        => $row['model'],
		'framework'    => $row['framework'],
		'scene_count'  => (int)$row['scene_count'],
		'requested_by' => $row['requested_by'],
		'created_at'   => $row['created_at'],
		'findings'     => json_decode((string)$row['payload'], true),
	];
}
