<?php
/**
 * Code for /login/forgot.php
 *
 * Signal - Forgot Password Script
 *
 * @version 8.1 Tamarindo
 * @author Alex & Gemini & Claude & Cursor
 */

require_once __DIR__ . '/../incs/config.php';
?>
<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Reset Password - Signal</title>
	<link rel="stylesheet" href="../uix/login.css?v=8.8.9">
	<!-- Favicon and App Icons -->
	<link rel="icon" type="image/svg+xml" href="../media/favico.svg">
	<link rel="icon" type="image/png" sizes="32x32" href="../media/favico.svg">
	<link rel="icon" type="image/png" sizes="16x16" href="../media/favico.svg">
	<link rel="apple-touch-icon" href="../media/favico.svg">
	<link rel="apple-touch-icon" sizes="180x180" href="../media/favico.svg">
	<link rel="apple-touch-icon" sizes="152x152" href="../media/favico.svg">
	<link rel="apple-touch-icon" sizes="144x144" href="../media/favico.svg">
	<link rel="apple-touch-icon" sizes="120x120" href="../media/favico.svg">
	<link rel="apple-touch-icon" sizes="114x114" href="../media/favico.svg">
	<link rel="apple-touch-icon" sizes="76x76" href="../media/favico.svg">
	<link rel="apple-touch-icon" sizes="72x72" href="../media/favico.svg">
	<link rel="apple-touch-icon" sizes="60x60" href="../media/favico.svg">
	<link rel="apple-touch-icon" sizes="57x57" href="../media/favico.svg">
	<link rel="icon" type="image/png" sizes="192x192" href="../media/favico.svg">
	<link rel="icon" type="image/png" sizes="512x512" href="../media/favico.svg">

	<script>
		window.Signal_Config = {
			appURL: "<?php echo APP_URL; ?>"
		};
	</script>
</head>
<body>

	<!-- No theme selector: signing in wears the theme the account already
	     chose, and this picker only ever knew three of the six. -->

	<div class="auth-container">
		<img src="../media/icons/icon-192x192.png" alt="Signal Logo" class="auth-logo">
		<h1>Forgot Password</h1>

		<div id="message-container"></div>

		<form id="forgot-form">
			<p class="form-instructions">Enter the email address associated with your account, and we'll send you a link to reset your password.</p>
			<div class="form-group">
				<label for="email">Email</label>
				<input type="email" id="email" name="email" required>
			</div>
			<button type="submit" class="btn">Send Reset Link</button>
		</form>
		<div class="auth-link">
			<p>Remembered your password? <a href="login.php">Log In</a></p>
		</div>
	</div>

	<script src="../uix/auth.js?v=8.8.9" defer></script>
</body>
</html>