<?php
/**
 * Code for /incs/config.php
 *
 * Signal - Core Configuration
 *
 * Reads credentials from a .env file for security and portability.
 * Manages session start and CSRF token generation.
 *
 * @version 8.8 Samara
 * @author Alex & Gemini & Claude & Cursor
 */

// --- FILE PATHS ---
define('INCS_PATH', __DIR__);
define('ROOT_PATH', dirname(INCS_PATH));

// --- LOAD ENVIRONMENT VARIABLES FROM .env FILE ---
$envPath = ROOT_PATH . '/.env';
if (file_exists($envPath)) {
	$lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
	foreach ($lines as $line) {
		if (strpos(trim($line), '#') === 0) continue;
		if (strpos($line, '=') !== false) {
			list($name, $value) = explode('=', $line, 2);
			$name = trim($name);
			$value = trim($value, " \t\n\r\0\x0B\"");
			putenv("$name=$value");
		}
	}
}

// --- CORE CONSTANTS & ERROR REPORTING ---
// DEVMODE is now determined by whether the current user is in the DEVELOPERS list
function isDeveloperMode(): bool {
	// First check if DEVMODE is explicitly set to true in .env
	if (getenv('DEVMODE') === 'true') {
		return true;
	}
	
	// If no user is logged in, use DEVMODE from .env or default to false
	if (!isset($_SESSION['user_id'])) {
		return getenv('DEVMODE') === 'true';
	}
	
	// Check if current user is in DEVELOPERS list
	$developers = getenv('DEVELOPERS');
	if (empty($developers)) {
		return getenv('DEVMODE') === 'true';
	}
	
	$developerEmails = array_map('trim', explode(',', $developers));
	
	try {
		// Get current user's email
		if (!function_exists('get_pdo')) {
			require_once __DIR__ . '/db.php';
		}
		
		$pdo = get_pdo();
		$stmt = $pdo->prepare("SELECT email FROM users WHERE user_id = :userId");
		$stmt->execute([':userId' => $_SESSION['user_id']]);
		$userEmail = $stmt->fetchColumn();
		
		return $userEmail && in_array($userEmail, $developerEmails);
	} catch (Exception $e) {
		// If database error, fall back to DEVMODE from .env
		return getenv('DEVMODE') === 'true';
	}
}

define('DEVMODE', isDeveloperMode());

if (DEVMODE) {
	ini_set('display_errors', 1);
	ini_set('display_startup_errors', 1);
	error_reporting(E_ALL);
} else {
	ini_set('display_errors', 0);
	ini_set('display_startup_errors', 0);
	error_reporting(E_ALL);
}

// Modified for In-Browser Debugging
// --- CUSTOM ERROR & DEBUG HANDLER (FOR DEVMODE) ---
global $__DEBUG_MESSAGES__;
$__DEBUG_MESSAGES__ = [];

/**
 * Adds a message to the global debug array if DEVMODE is active.
 * @param string $message The debug message to log.
 */
function log_debug_message(string $message): void {
	if (DEVMODE) {
		global $__DEBUG_MESSAGES__;
		$timestamp = date('H:i:s');
		$__DEBUG_MESSAGES__[] = "[$timestamp] " . $message;
	}
}

if (DEVMODE) {
	function signal_error_handler($errno, $errstr, $errfile, $errline) {
		if (!(error_reporting() & $errno)) {
			return false;
		}
		$logMessage = "Error [$errno]: $errstr in $errfile on line $errline";
		log_debug_message($logMessage);
		return true; // Prevent default PHP error handler
	}
	set_error_handler('signal_error_handler');
}


// --- APPLICATION URL & VERSION ---
define('APP_VER', 'Samara 8.8');

// Smart APP_URL detection - uses stable hostnames only (no dynamic IPs)
function detectAppUrl() {
	// First, check if APP_URL is explicitly set in environment
	$envUrl = getenv('APP_URL');
	if ($envUrl && $envUrl !== 'http://localhost') {
		return $envUrl;
	}
	
	// Auto-detect using stable hostnames only
	if (isset($_SERVER['HTTP_HOST'])) {
		$host = $_SERVER['HTTP_HOST'];
		$protocol = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http';
		
		// Only use known stable hostnames, avoid dynamic IPs
		if ($host === 'jagmac.local' || $host === 'localhost') {
			return $protocol . '://' . $host;
		}
		
		// For IP addresses, use them directly (Web Crypto API works with IPs on localhost)
		if (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
			// This is a private IP address (like 10.0.0.3), use it directly
			return $protocol . '://' . $host;
		}
		
		// For any other host, default to localhost
		return 'http://localhost';
	}
	
	// Fallback to environment variable or localhost
	return $envUrl ?: 'http://localhost';
}

define('APP_URL', detectAppUrl());

// --- DATABASE CREDENTIALS (from Environment Variables) ---
define('DB_HOST', getenv('DB_HOST'));
define('DB_NAME', getenv('DB_NAME'));
define('DB_USER', getenv('DB_USER'));
define('DB_PASS', getenv('DB_PASS'));

// --- SESSION & SECURITY --- //
define('SESSION_TIMEOUT_SECONDS', 28800);

if (session_status() === PHP_SESSION_NONE) {
	// Configure session cookies for HTTPS
	session_set_cookie_params(0, '/', '', true, true); // lifetime, path, domain, secure (site is HTTPS-only via Cloudflare), httponly
	session_start();
}

if (empty($_SESSION['csrf_token'])) {
	$_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}


// Modified for Session Timeout - Track activity and validate session age
if (isset($_SESSION['user_id'])) {
	$now = time();
	
	// Load user's timeout preference from database if not in session
	if (!isset($_SESSION['session_timeout'])) {
		$_SESSION['session_timeout'] = 1800; // Set safe default first
		
		try {
			if (file_exists(__DIR__ . '/db.php')) {
				require_once __DIR__ . '/db.php';
				if (function_exists('get_pdo')) {
					$pdo = get_pdo();
					$stmt = $pdo->prepare("SELECT preferences FROM users WHERE user_id = :userId");
					$stmt->execute([':userId' => $_SESSION['user_id']]);
					$result = $stmt->fetch(PDO::FETCH_ASSOC);
					
					if ($result && $result['preferences']) {
						$prefs = json_decode($result['preferences'], true);
						if (is_array($prefs) && isset($prefs['session_timeout'])) {
							$_SESSION['session_timeout'] = (int)$prefs['session_timeout'];
						}
					}
				}
			}
		} catch (Exception $e) {
			// Silently fail with default timeout
			if (DEVMODE) {
				error_log('Session timeout preference load failed: ' . $e->getMessage());
			}
		}
	}
	
	$timeoutSeconds = $_SESSION['session_timeout'];
	
	// Check if session has expired due to inactivity
	if (isset($_SESSION['last_activity']) && ($now - $_SESSION['last_activity']) > $timeoutSeconds) {
		// Session expired - destroy it and mark for redirect
		session_unset();
		session_destroy();
		session_start();
		$_SESSION['session_expired'] = true;
	} else {
		// Update last activity timestamp
		$_SESSION['last_activity'] = $now;
		
		// Set initial activity time if not set
		if (!isset($_SESSION['session_started'])) {
			$_SESSION['session_started'] = $now;
		}
	}
}

	
$timeoutSeconds = $_SESSION['session_timeout'] ?? 3600; // Default to 1 hour if not set


// --- MAIL SERVICE (Resend API, from Environment Variables) --- //
define('RESEND_API_KEY', getenv('RESEND_API_KEY'));
define('MAIL_FROM_EMAIL', getenv('MAIL_FROM_EMAIL'));
define('MAIL_FROM_NAME', getenv('MAIL_FROM_NAME'));

/* --- AI REVIEW (Anthropic API, from Environment Variables) --- //
 *
 * Unset is a supported state, not a broken one: the storyboard review is the
 * only feature that needs this, and everything else in Signal must keep working
 * without it. The review handler checks for it and refuses politely.
 */
define('ANTHROPIC_API_KEY', getenv('ANTHROPIC_API_KEY') ?: '');
// Pinned rather than read from the environment: the review prompt and its
// output schema are written against this model's behaviour, so a silent swap
// from a deployment variable would change the review without changing the code.
define('SB_REVIEW_MODEL', 'claude-opus-5');

// --- SSL CERTIFICATES (from Environment Variables) --- //
define('SSL_CERT_PATH', getenv('SSL_CERT_PATH'));
define('SSL_KEY_PATH', getenv('SSL_KEY_PATH'));
define('SSL_CSR_PATH', getenv('SSL_CSR_PATH'));


// --- ADMIN CONFIGURATION ---
define('ADMIN_EMAILS', array_map('trim', explode(',', getenv('ADMIN_EMAILS') ?: '')));

// --- SUBSCRIPTION QUOTAS (from .env) ---
// Read from .env with fallback defaults
define('QUOTA_FREE_COLUMNS', (int)(getenv('FREE_COLUMN_LIMIT') ?: 3));
define('QUOTA_FREE_TASKS_PER_COLUMN', (int)(getenv('FREE_TASK_LIMIT') ?: 60));
define('QUOTA_FREE_JOURNAL_ENTRIES', (int)(getenv('FREE_ENTRY_LIMIT') ?: 60));
define('QUOTA_FREE_STORAGE_MB', 10);
define('QUOTA_FREE_SHARED_TASKS', 2);

define('QUOTA_BASE_COLUMNS', (int)(getenv('BASE_COLUMN_LIMIT') ?: 5));
define('QUOTA_BASE_TASKS_PER_COLUMN', (int)(getenv('BASE_TASK_LIMIT') ?: 200));
define('QUOTA_BASE_JOURNAL_ENTRIES', (int)(getenv('BASE_ENTRY_LIMIT') ?: 200));
define('QUOTA_BASE_STORAGE_MB', 10);
define('QUOTA_BASE_SHARED_TASKS', 20);

define('QUOTA_PRO_COLUMNS', (int)(getenv('PRO_COLUMN_LIMIT') ?: 10));
define('QUOTA_PRO_TASKS_PER_COLUMN', (int)(getenv('PRO_TASK_LIMIT') ?: 500));
define('QUOTA_PRO_JOURNAL_ENTRIES', (int)(getenv('PRO_ENTRY_LIMIT') ?: 500));
define('QUOTA_PRO_STORAGE_MB', 50);
define('QUOTA_PRO_SHARED_TASKS', 100);

define('QUOTA_ELITE_COLUMNS', (int)(getenv('ELITE_COLUMN_LIMIT') ?: 999));
define('QUOTA_ELITE_TASKS_PER_COLUMN', (int)(getenv('ELITE_TASK_LIMIT') ?: 9999));
define('QUOTA_ELITE_JOURNAL_ENTRIES', (int)(getenv('ELITE_ENTRY_LIMIT') ?: 999));
define('QUOTA_ELITE_STORAGE_MB', 1024);
define('QUOTA_ELITE_SHARED_TASKS', -1); // Unlimited

/**
 * Check if the current user is an admin based on their email
 */
function is_admin_user(int $userId): bool {
	if (empty(ADMIN_EMAILS)) return false;
	
	try {
		// Make sure db.php is loaded
		if (!function_exists('get_pdo')) {
			require_once __DIR__ . '/db.php';
		}
		
		$pdo = get_pdo();
		$stmt = $pdo->prepare("SELECT email FROM users WHERE user_id = :userId");
		$stmt->execute([':userId' => $userId]);
		$userEmail = $stmt->fetchColumn();
		
		return $userEmail && in_array($userEmail, ADMIN_EMAILS);
	} catch (Exception $e) {
		return false;
	}
}

/**
 * Get user's subscription quota limits
 */
function get_user_quotas(string $subscriptionLevel): array {
	switch ($subscriptionLevel) {
		case 'base':
			return [
				'columns' => QUOTA_BASE_COLUMNS,
				'tasks_per_column' => QUOTA_BASE_TASKS_PER_COLUMN,
				'journal_entries' => QUOTA_BASE_JOURNAL_ENTRIES,
				'storage_bytes' => QUOTA_BASE_STORAGE_MB * 1024 * 1024,
				'shared_tasks' => QUOTA_BASE_SHARED_TASKS
			];
		case 'pro':
			return [
				'columns' => QUOTA_PRO_COLUMNS,
				'tasks_per_column' => QUOTA_PRO_TASKS_PER_COLUMN,
				'journal_entries' => QUOTA_PRO_JOURNAL_ENTRIES,
				'storage_bytes' => QUOTA_PRO_STORAGE_MB * 1024 * 1024,
				'shared_tasks' => QUOTA_PRO_SHARED_TASKS
			];
		case 'elite':
			return [
				'columns' => QUOTA_ELITE_COLUMNS === 999 ? -1 : QUOTA_ELITE_COLUMNS,
				'tasks_per_column' => QUOTA_ELITE_TASKS_PER_COLUMN === 9999 ? -1 : QUOTA_ELITE_TASKS_PER_COLUMN,
				'journal_entries' => QUOTA_ELITE_JOURNAL_ENTRIES === 999 ? -1 : QUOTA_ELITE_JOURNAL_ENTRIES,
				'storage_bytes' => QUOTA_ELITE_STORAGE_MB * 1024 * 1024,
				'shared_tasks' => QUOTA_ELITE_SHARED_TASKS
			];
		default: // 'free'
			return [
				'columns' => QUOTA_FREE_COLUMNS,
				'tasks_per_column' => QUOTA_FREE_TASKS_PER_COLUMN,
				'journal_entries' => QUOTA_FREE_JOURNAL_ENTRIES,
				'storage_bytes' => QUOTA_FREE_STORAGE_MB * 1024 * 1024,
				'shared_tasks' => QUOTA_FREE_SHARED_TASKS
			];
	}
}

/**
 * Check if user can perform an action based on their quota
 */
function check_user_quota(int $userId, string $action): array {
	try {
		$pdo = get_pdo();
		
		// Get user's subscription level and status
		$stmt = $pdo->prepare("SELECT subscription_level, status FROM users WHERE user_id = :userId");
		$stmt->execute([':userId' => $userId]);
		$user = $stmt->fetch();
		
		if (!$user) {
			return ['allowed' => false, 'reason' => 'User not found'];
		}
		
		if ($user['status'] !== 'active') {
			return ['allowed' => false, 'reason' => 'Account suspended'];
		}
		
		$quotas = get_user_quotas($user['subscription_level']);
		
		switch ($action) {
			case 'create_column':
				if ($quotas['columns'] === -1) return ['allowed' => true];
				
				$stmt = $pdo->prepare("SELECT COUNT(*) FROM `columns` WHERE user_id = :userId AND deleted_at IS NULL");
				$stmt->execute([':userId' => $userId]);
				$currentColumns = (int)$stmt->fetchColumn();
				
				if ($currentColumns >= $quotas['columns']) {
					return [
						'allowed' => false,
						'reason' => "Column limit reached ({$quotas['columns']}). Upgrade your subscription for more columns."
					];
				}
				break;
				
			case 'create_task':
				if ($quotas['tasks_per_column'] === -1) return ['allowed' => true];
				
				// We'll pass column_id as a parameter when checking
				$columnId = func_get_args()[2] ?? null;
				if (!$columnId) return ['allowed' => true]; // Can't check without column
				
				$stmt = $pdo->prepare("SELECT COUNT(*) FROM tasks WHERE user_id = :userId AND column_id = :columnId AND deleted_at IS NULL");
				$stmt->execute([':userId' => $userId, ':columnId' => $columnId]);
				$currentTasks = (int)$stmt->fetchColumn();
				
				if ($currentTasks >= $quotas['tasks_per_column']) {
					return [
						'allowed' => false,
						'reason' => "Task limit reached ({$quotas['tasks_per_column']} per column). Upgrade your subscription for more tasks."
					];
				}
				break;
				
			case 'upload_attachment':
				$fileSize = func_get_args()[2] ?? 0;
				
				$stmt = $pdo->prepare("SELECT storage_used_bytes FROM users WHERE user_id = :userId");
				$stmt->execute([':userId' => $userId]);
				$currentStorage = (int)$stmt->fetchColumn();
				
				if (($currentStorage + $fileSize) > $quotas['storage_bytes']) {
					$maxMB = $quotas['storage_bytes'] / (1024 * 1024);
					return [
						'allowed' => false,
						'reason' => "Storage limit reached ({$maxMB}MB). Upgrade your subscription for more storage."
					];
				}
				break;
				
			case 'share_task':
				if ($quotas['shared_tasks'] === -1) return ['allowed' => true];
				
				$stmt = $pdo->prepare("SELECT COUNT(*) FROM shared_items WHERE owner_id = :userId AND item_type = 'task'");
				$stmt->execute([':userId' => $userId]);
				$currentShares = (int)$stmt->fetchColumn();
				
				if ($currentShares >= $quotas['shared_tasks']) {
					return [
						'allowed' => false,
						'reason' => "Sharing limit reached ({$quotas['shared_tasks']} shared tasks). Upgrade your subscription to share more tasks."
					];
				}
				break;
		}
		
		return ['allowed' => true];
		
	} catch (Exception $e) {
		error_log('Quota check error: ' . $e->getMessage());
		return ['allowed' => false, 'reason' => 'Error checking quota'];
	}
}