<?php
/**
 * Code for /incs/mailer.php
 *
 * Signal - Mailer Utility
 *
 * Centralized function for sending emails via the Resend HTTP API,
 * configured with credentials from the .env file.
 *
 * @version 9.0
 * @author Alex & Gemini & Claude & Cursor
 */

declare(strict_types=1);

class MailerException extends Exception {}

/**
 * Sends an email via the Resend API.
 *
 * @param string $toEmail The recipient's email address.
 * @param string $toName The recipient's name.
 * @param string $subject The subject of the email.
 * @param string $htmlBody The HTML content of the email.
 * @param string $altBody An optional plain-text alternative body.
 * @return bool True on success, false on failure.
 * @throws MailerException For detailed errors if DEVMODE is on.
 */
function send_email(string $toEmail, string $toName, string $subject, string $htmlBody, string $altBody = ''): bool {
	$payload = [
		'from' => MAIL_FROM_NAME . ' <' . MAIL_FROM_EMAIL . '>',
		'to' => [$toName !== '' ? "{$toName} <{$toEmail}>" : $toEmail],
		'subject' => $subject,
		'html' => $htmlBody,
		'text' => $altBody !== '' ? $altBody : strip_tags($htmlBody),
	];

	$ch = curl_init('https://api.resend.com/emails');
	curl_setopt_array($ch, [
		CURLOPT_RETURNTRANSFER => true,
		CURLOPT_POST => true,
		CURLOPT_POSTFIELDS => json_encode($payload),
		CURLOPT_HTTPHEADER => [
			'Authorization: Bearer ' . RESEND_API_KEY,
			'Content-Type: application/json',
		],
		CURLOPT_TIMEOUT => 10,
	]);
	$response = curl_exec($ch);
	$curlError = curl_error($ch);
	$statusCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);

	if ($response === false) {
		if (DEVMODE) {
			error_log("Mailer Error (curl): {$curlError}");
		}
		throw new MailerException("Mail request failed: {$curlError}");
	}

	if ($statusCode < 200 || $statusCode >= 300) {
		if (DEVMODE) {
			error_log("Mailer Error (Resend {$statusCode}): {$response}");
		}
		throw new MailerException("Resend API returned HTTP {$statusCode}: {$response}");
	}

	return true;
}
