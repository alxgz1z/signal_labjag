<?php
// Code for /login/reset.php
// @version 8.1 Tamarindo
// @author Alex & Gemini & Claude & Cursor 
// Signal - Password Reset Page

require_once __DIR__ . '/../incs/config.php';

// Get the token from the URL. We will pass this to the JavaScript.
$token = $_GET['token'] ?? '';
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
		// Expose the app URL to our JavaScript file.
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
		<h1>Reset Password</h1>

		<div id="message-container"></div>

		<form id="reset-password-form">
			<input type="hidden" id="token" name="token" value="<?php echo htmlspecialchars($token); ?>">

			<div class="form-group">
				<label for="new_password">New Password</label>
				<input type="password" id="new_password" name="new_password" required minlength="8">
			</div>
			<div class="form-group">
				<label for="confirm_password">Confirm New Password</label>
				<input type="password" id="confirm_password" name="confirm_password" required>
			</div>
			<button type="submit" class="btn">Reset Password</button>
		</form>
	</div>

	<script src="../uix/auth.js?v=8.8.9" defer></script>
</body>
</html>