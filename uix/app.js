/**
 * Code for /uix/app.js
 *
 *  Signal - Main Application Logic
 *
 * This script initializes the application, handles view switching,
 * and contains global UI functions like toasts and modals.
 *
 * @version 8.6 Nosara
 * @author Alex & Gemini & Claude & Cursor
 */

/**
  * A global wrapper for the fetch API that automatically includes the CSRF token.
  * @param {object} bodyPayload - The JSON payload to send.
  * @returns {Promise<any>} - The JSON response from the server.
  */
async function apiFetch(bodyPayload = {}) {
	 const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
	 if (!csrfToken) {
		 throw new Error('CSRF token not found. Please refresh the page.');
	 }
	 const headers = {
		 'Content-Type': 'application/json',
		 'X-CSRF-TOKEN': csrfToken,
	 };
	 const appURL = window.Signal_Config?.appURL || '';
	 const response = await fetch(`${appURL}/api/api.php`, {
		 method: 'POST',
		 headers,
		 body: JSON.stringify(bodyPayload),
	 });
	 
	 // Get the raw response text for debugging
	 const responseText = await response.text();
		// Raw server response logged for debugging (removed for production)
	 
	 if (!response.ok) {
		 let errorData;
		 try {
			 errorData = JSON.parse(responseText);
		 } catch (e) {
			 // Server returned HTML/text instead of JSON
			 console.error('Server returned non-JSON response:', responseText);
			 throw new Error(`Server error: ${response.status} - Check console for details`);
		 }
		 throw new Error(errorData.message || 'An unknown API error occurred.');
	 }
	 
	 // Try to parse the response as JSON
	 try {
		 return JSON.parse(responseText);
	 } catch (parseError) {
		 console.error('JSON Parse Error:', parseError);
		 console.error('Server returned HTML/text instead of JSON:', responseText);
		 throw new Error('Server returned invalid JSON response. Check console for details.');
	 }
}

// ==========================================================================
// --- SESSION TIMEOUT SYSTEM ---
// ==========================================================================

let sessionWarningShown = false;
let logoutTimer = null;
let warningTimer = null;
let currentTimeoutSeconds = 1800; // Default 30 minutes

/**
 * Initializes the session timeout system with user's preferred duration.
 */
function initSessionTimeout(timeoutSeconds = 1800) {
	currentTimeoutSeconds = timeoutSeconds;
	resetSessionTimer();
	
	// Track user activity to reset timers
	const activityEvents = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
	activityEvents.forEach(event => {
		document.addEventListener(event, resetSessionTimer, true);
	});
}

/**
 * Resets session timeout timers on user activity.
 */
function resetSessionTimer() {
	clearTimeout(logoutTimer);
	clearTimeout(warningTimer);
	sessionWarningShown = false;
	
	const WARNING_SECONDS = 300; // Warn 5 minutes before timeout
	
	// Set warning timer (5 minutes before logout)
	if (currentTimeoutSeconds > WARNING_SECONDS) {
		warningTimer = setTimeout(showSessionWarning, (currentTimeoutSeconds - WARNING_SECONDS) * 1000);
	}
	
	// Set logout timer
	logoutTimer = setTimeout(handleSessionTimeout, currentTimeoutSeconds * 1000);
}

/**
 * Shows session timeout warning with option to extend.
 */
function showSessionWarning() {
	if (!sessionWarningShown) {
		sessionWarningShown = true;
		showToast('Your session will expire in 5 minutes due to inactivity. Click anywhere to extend.', 'warning', {
			duration: 10000,
			action: 'Extend Session',
			callback: resetSessionTimer
		});
	}
}

/**
 * Handles automatic session timeout by redirecting to logout.
 */
function handleSessionTimeout() {
	const appURL = window.Signal_Config?.appURL || '';
	window.location.href = `${appURL}/login/logout.php?reason=timeout`;
}

// Make session timeout functions globally available
window.initSessionTimeout = initSessionTimeout;
window.resetSessionTimer = resetSessionTimer;

// Make apiFetch globally available
window.apiFetch = apiFetch;

// Make mission focus chart function globally available
window.updateMissionFocusChart = updateMissionFocusChart;
window.loadHeaderDatePreference = loadHeaderDatePreference;

/**
 * Toggle header date visibility
 */
async function toggleHeaderDateVisibility(state) {
	const headerDateOffBtn = document.getElementById('header-date-off');
	const headerDateOnBtn = document.getElementById('header-date-on');
	const headerDateElement = document.getElementById('header-date');
	
	if (!headerDateOffBtn || !headerDateOnBtn || !headerDateElement) return;
	
	const isVisible = state === 'on';
	
	// Update button states
	headerDateOffBtn.classList.toggle('active', !isVisible);
	headerDateOnBtn.classList.toggle('active', isVisible);
	
	// Show/hide date
	headerDateElement.style.display = isVisible ? 'block' : 'none';
	
	// Save preference to both localStorage (immediate) and backend (persistent)
	localStorage.setItem('showHeaderDate', isVisible ? 'true' : 'false');
	
	try {
		await saveUserPreference('show_header_date', isVisible);
	} catch (error) {
		console.error('Error saving header date preference:', error);
	}
}

/**
 * Load header date visibility preference
 */
function loadHeaderDatePreference(userPrefs = null) {
	const headerDateOffBtn = document.getElementById('header-date-off');
	const headerDateOnBtn = document.getElementById('header-date-on');
	const headerDateElement = document.getElementById('header-date');
	
	if (!headerDateOffBtn || !headerDateOnBtn || !headerDateElement) return;
	
	// Check backend preference first, then localStorage fallback, then default to true
	let shouldShow = true; // Default to true
	
	if (userPrefs && typeof userPrefs.show_header_date !== 'undefined') {
		shouldShow = userPrefs.show_header_date;
	} else {
		const savedPreference = localStorage.getItem('showHeaderDate');
		shouldShow = savedPreference !== null ? savedPreference === 'true' : true;
	}
	
	// Update button states
	headerDateOffBtn.classList.toggle('active', !shouldShow);
	headerDateOnBtn.classList.toggle('active', shouldShow);
	
	// Show/hide date
	headerDateElement.style.display = shouldShow ? 'block' : 'none';
}

/**
 * Initialize mobile viewport height fix for browser UI overlays
 */
function initMobileViewportFix() {
	/*
	 * Deliberately does nothing now.
	 *
	 * It used to measure window.innerHeight into a --vh custom property that the
	 * stylesheet multiplied back up, because `vh` on iOS means the viewport as
	 * if the browser chrome were hidden. `dvh` has meant the real, current
	 * viewport for years, and the stylesheet uses it — so this measurement had
	 * become a worse copy of something the browser already does, and a stale
	 * one: iOS does not always fire `resize` when the toolbars slide away, which
	 * left the app sized to a height the phone had long since stopped having.
	 *
	 * Kept as an empty function rather than deleted so the call site stays
	 * readable as a decision rather than looking like an omission.
	 */
}

/**
 * Wait for task board to load, then update mission focus chart
 */
function waitForTaskBoardAndUpdateChart() {
	const checkForTasks = () => {
		const columns = document.querySelectorAll('.column');
		const tasks = document.querySelectorAll('.task-card:not(.completed)');
		
		if (columns.length > 0 || tasks.length > 0) {
			// Task board is loaded, update chart if visible
			const missionFocusChart = document.getElementById('mission-focus-chart');
			if (missionFocusChart && missionFocusChart.style.display !== 'none') {
				updateMissionFocusChart();
			}
		} else {
			// Task board not loaded yet, check again in 500ms
			setTimeout(checkForTasks, 500);
		}
	};
	
	checkForTasks();
}

/**
 * Toggle mission focus chart visibility
 */
function toggleMissionFocusChart(state) {
	const missionFocusOffBtn = document.getElementById('mission-focus-off');
	const missionFocusOnBtn = document.getElementById('mission-focus-on');
	const missionFocusChart = document.getElementById('mission-focus-chart');
	
	if (!missionFocusOffBtn || !missionFocusOnBtn || !missionFocusChart) return;
	
	const isVisible = state === 'on';
	
	// Update button states
	missionFocusOffBtn.classList.toggle('active', !isVisible);
	missionFocusOnBtn.classList.toggle('active', isVisible);
	
	// Show/hide chart
	missionFocusChart.style.display = isVisible ? 'block' : 'none';
	
	// Save preference
	localStorage.setItem('showMissionFocusChart', isVisible ? 'true' : 'false');
	
	// Update chart if showing
	if (isVisible) {
		// Wait for task board to load before updating chart
		waitForTaskBoardAndUpdateChart();
	}
}

/**
 * Load mission focus chart visibility preference
 */
function loadMissionFocusPreference() {
	const missionFocusOffBtn = document.getElementById('mission-focus-off');
	const missionFocusOnBtn = document.getElementById('mission-focus-on');
	const missionFocusChart = document.getElementById('mission-focus-chart');
	
	if (!missionFocusOffBtn || !missionFocusOnBtn || !missionFocusChart) return;
	
	const savedPreference = localStorage.getItem('showMissionFocusChart');
	const shouldShow = savedPreference !== null ? savedPreference === 'true' : true; // Default to true
	
	// Update button states
	missionFocusOffBtn.classList.toggle('active', !shouldShow);
	missionFocusOnBtn.classList.toggle('active', shouldShow);
	
	// Show/hide chart
	missionFocusChart.style.display = shouldShow ? 'block' : 'none';
	
	// Update chart if showing
	if (shouldShow) {
		updateMissionFocusChart();
	}
}

/**
 * Update mission focus chart with current task data and journal entries from last 30 days using Chart.js
 * This function can be called manually or automatically when tasks change
 */
async function updateMissionFocusChart() {
	const missionFocusChart = document.getElementById('mission-focus-chart');
	if (!missionFocusChart || missionFocusChart.style.display === 'none') return;
	
	// Safety check to prevent infinite loops
    if (window._updatingMissionChart) {
        // Queue a trailing update so rapid changes (e.g., quick reclassification)
        // still result in a fresh chart once the current update finishes.
        window._pendingMissionChartUpdate = true;
        return;
    }
	window._updatingMissionChart = true;
	
	// Chart.js available check is redundant - we already check it in waitForTaskBoardAndUpdateChart
	
	try {
        // Prefer DOM when Tasks view is active; fallback to API when not
        let signalCount = 0;
        let supportCount = 0;
        let backlogCount = 0;

        const allTasks = document.querySelectorAll('.task-card:not(.completed)');
        if (allTasks.length > 0) {
            // Count from DOM (Tasks view loaded)
            Array.from(allTasks).forEach(task => {
                const accessType = task.dataset.accessType || 'owner';
                if (accessType === 'recipient') return; // exclude received shared

                let classification = task.getAttribute('data-classification');
                if (!classification) {
                    const classes = Array.from(task.classList);
                    const classMatch = classes.find(c => c.startsWith('classification-'));
                    if (classMatch) classification = classMatch.replace('classification-', '').trim();
                }
                if (!classification) return;
                if (classification === 'signal') signalCount++;
                else if (classification === 'support') supportCount++;
                else if (classification === 'backlog') backlogCount++;
            });
        } else {
            // Fallback: fetch task data via API so chart works on Journal view without rendering Tasks
            try {
                const appURL = window.Signal_Config?.appURL || '';
                const apiURL = `${appURL}/api/api.php?module=tasks&action=getAll`;
                const resp = await fetch(apiURL, { method: 'GET', headers: { 'Content-Type': 'application/json' } });
                if (resp.ok) {
                    const result = await resp.json();
                    // API returns { status: 'success', data: { board: [...] } }
                    if (result.status === 'success' && result.data && Array.isArray(result.data.board)) {
                        result.data.board.forEach(col => {
                            if (!Array.isArray(col.tasks)) return;
                            col.tasks.forEach(t => {
                                // Exclude completed tasks and received shared tasks
                                if (t.classification === 'completed') return;
                                if ((t.access_type || '') === 'recipient') return;
                                if (t.classification === 'signal') signalCount++;
                                else if (t.classification === 'support') supportCount++;
                                else if (t.classification === 'backlog') backlogCount++;
                            });
                        });
                    }
                }
            } catch (e) {
                console.warn('Mission chart fallback fetch failed:', e);
            }
        }
		
		// Count journal entries from last 30 calendar days
		const thirtyDaysAgo = new Date();
		thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
		const startDate = thirtyDaysAgo.toISOString().split('T')[0];
		const endDate = new Date().toISOString().split('T')[0];
		
	try {
		const journalResponse = await fetch(`${window.Signal_Config.appURL}/api/api.php?module=journal&action=getEntries&start_date=${startDate}&end_date=${endDate}`);
		if (journalResponse.ok) {
			const text = await journalResponse.text();
			if (text && text.trim()) {
				try {
					const response = JSON.parse(text);
					
					// The API returns {status: 'success', data: [...]}
					const journalEntries = response?.data || response;
					
					// Count journal entry classifications
					if (Array.isArray(journalEntries)) {
						journalEntries.forEach(entry => {
							if (!entry.classification) return; // Skip entries without classification
							
							switch (entry.classification) {
								case 'signal':
									signalCount++;
									break;
								case 'support':
									supportCount++;
									break;
								case 'backlog':
									backlogCount++;
									break;
								default:
									// Skip unknown classifications silently
							}
						});
					}
				} catch (parseError) {
					console.warn('Could not parse journal entries JSON:', parseError, 'Response:', text.substring(0, 100));
				}
			}
		}
	} catch (error) {
		console.warn('Could not fetch journal entries for mission focus chart:', error);
	}
		
        const total = signalCount + supportCount + backlogCount;
		
		// Get canvas element
		const canvas = document.getElementById('mission-focus-canvas');
		if (!canvas) {
			console.error('Mission focus canvas not found');
			window._updatingMissionChart = false;
			return;
		}
		
		// Destroy existing chart if it exists
		if (window.missionFocusChartInstance) {
			window.missionFocusChartInstance.destroy();
		}
		
		if (total === 0) {
			// No tasks found - check if we should retry or show empty state
			const taskColumns = document.querySelectorAll('.column');
			
			if (taskColumns.length > 0 && !window._missionChartRetried) {
				// Tasks might still be loading, retry once after a delay
				window._missionChartRetried = true;
				setTimeout(() => {
					window._updatingMissionChart = false;
					updateMissionFocusChart();
				}, 1000);
				return;
			}
			
			// No tasks, show empty state
			window.missionFocusChartInstance = new Chart(canvas, {
				type: 'doughnut',
				data: {
					datasets: [{
						data: [1],
						backgroundColor: ['#e5e7eb'],
						borderWidth: 0
					}]
				},
				options: {
					responsive: true,
					maintainAspectRatio: true,
					aspectRatio: 1,
					cutout: '70%',
					plugins: {
						legend: { display: false },
						tooltip: { enabled: false }
					},
					animation: {
						duration: 0
					}
				}
			});
            missionFocusChart.setAttribute('data-tooltip', 'No recent tasks or entries');
			window._updatingMissionChart = false;
			window._missionChartRetried = false; // Reset retry flag
			return;
		}
		
		const signalPercent = Math.round((signalCount / total) * 100);
		const supportPercent = Math.round((supportCount / total) * 100);
		const backlogPercent = Math.round((backlogCount / total) * 100);
		
		// Create doughnut chart
		
		window.missionFocusChartInstance = new Chart(canvas, {
			type: 'doughnut',
			data: {
				labels: ['Signal', 'Support', 'Backlog'],
				datasets: [{
					data: [signalCount, supportCount, backlogCount],
					backgroundColor: [
						'#22c55e', // Signal - Fixed mission green
						'#3b82f6', // Support - Blue
						'#f97316'  // Backlog - Orange
					],
					borderWidth: 0
				}]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					legend: { display: false },
					tooltip: { enabled: false }
				},
				animation: false
			}
		});
		
		// Chart created successfully
		
		// Store percentages for modal display
		window.missionFocusPercentages = {
			signal: signalPercent,
			support: supportPercent,
			backlog: backlogPercent
		};
		
		// Update modal chart if it's open
		if (window.missionFocusModalInstance) {
			updateMissionFocusModalChart();
		}
		
        // Clear the safety flag and process any pending request
        window._updatingMissionChart = false;
        if (window._pendingMissionChartUpdate) {
            window._pendingMissionChartUpdate = false;
            setTimeout(() => updateMissionFocusChart(), 0);
        }
	} catch (error) {
		console.error('Error updating mission focus chart:', error);
        window._updatingMissionChart = false;
        if (window._pendingMissionChartUpdate) {
            window._pendingMissionChartUpdate = false;
            setTimeout(() => updateMissionFocusChart(), 50);
        }
	}
}

/**
 * Open Mission Focus Chart Modal with larger version of the donut chart
 */
function openMissionFocusModal() {
	const modalOverlay = document.getElementById('mission-focus-modal-overlay');
	if (!modalOverlay) return;
	
	// Register modal with modal management system - pass the close function
	if (window.registerModal) {
		window.registerModal('mission-focus-modal-overlay', closeMissionFocusModal);
	}
	
	// Ensure modal is visible
	if (window.ensureModalVisible) {
		window.ensureModalVisible(modalOverlay);
	} else {
		modalOverlay.classList.remove('hidden');
		modalOverlay.style.display = 'flex';
		modalOverlay.style.zIndex = '10000';
	}
	
	// Update modal chart
	updateMissionFocusModalChart();
}

/**
 * Close Mission Focus Chart Modal
 */
function closeMissionFocusModal() {
	const modalOverlay = document.getElementById('mission-focus-modal-overlay');
	if (!modalOverlay) return;
	
	// Unregister modal
	if (window.unregisterModal) {
		window.unregisterModal('mission-focus-modal-overlay');
	}
	
	// Reset styles and hide
	if (window.resetModalStyles) {
		window.resetModalStyles(modalOverlay);
	} else {
		modalOverlay.classList.add('hidden');
		modalOverlay.style.display = 'none';
	}
}

/**
 * Update the larger chart in the modal
 */
function updateMissionFocusModalChart() {
	const modalCanvas = document.getElementById('mission-focus-modal-canvas');
	if (!modalCanvas) return;
	
	// Get data from the main chart or recalculate
	const percentages = window.missionFocusPercentages || { signal: 0, support: 0, backlog: 0 };
	
	// If we have the main chart instance, use its data
	let signalCount = 0, supportCount = 0, backlogCount = 0;
	if (window.missionFocusChartInstance && window.missionFocusChartInstance.data) {
		const data = window.missionFocusChartInstance.data.datasets[0].data;
		signalCount = data[0] || 0;
		supportCount = data[1] || 0;
		backlogCount = data[2] || 0;
	}
	
	const total = signalCount + supportCount + backlogCount;
	
	// Update percentages display
	const signalPercentEl = document.getElementById('mission-focus-signal-percent');
	const supportPercentEl = document.getElementById('mission-focus-support-percent');
	const backlogPercentEl = document.getElementById('mission-focus-backlog-percent');
	
	if (signalPercentEl) signalPercentEl.textContent = `${percentages.signal}%`;
	if (supportPercentEl) supportPercentEl.textContent = `${percentages.support}%`;
	if (backlogPercentEl) backlogPercentEl.textContent = `${percentages.backlog}%`;
	
	// Destroy existing modal chart instance if it exists
	if (window.missionFocusModalInstance) {
		window.missionFocusModalInstance.destroy();
	}
	
	if (total === 0) {
		// Show empty state
		window.missionFocusModalInstance = new Chart(modalCanvas, {
			type: 'doughnut',
			data: {
				datasets: [{
					data: [1],
					backgroundColor: ['#e5e7eb'],
					borderWidth: 0
				}]
			},
			options: {
				responsive: true,
				maintainAspectRatio: true,
				aspectRatio: 1,
				cutout: '70%',
				plugins: {
					legend: { display: false },
					tooltip: { enabled: false }
				},
				animation: {
					duration: 0
				}
			}
		});
		return;
	}
	
	// Create larger chart for modal
	window.missionFocusModalInstance = new Chart(modalCanvas, {
		type: 'doughnut',
		data: {
			labels: ['Signal', 'Support', 'Backlog'],
			datasets: [{
				data: [signalCount, supportCount, backlogCount],
				backgroundColor: [
					'#22c55e', // Signal - Fixed mission green
					'#3b82f6', // Support - Blue
					'#f97316'  // Backlog - Orange
				],
				borderWidth: 0
			}]
		},
		options: {
			responsive: true,
			maintainAspectRatio: true,
			aspectRatio: 1,
			cutout: '60%',
			plugins: {
				legend: { display: false },
				tooltip: { 
					enabled: true,
					callbacks: {
						label: function(context) {
							const label = context.label || '';
							const value = context.parsed || 0;
							const total = context.dataset.data.reduce((a, b) => a + b, 0);
							const percent = total > 0 ? Math.round((value / total) * 100) : 0;
							return `${label}: ${value} (${percent}%)`;
						}
					}
				}
			},
			animation: {
				duration: 800,
				easing: 'easeOutQuart'
			}
		}
	});
}


// Suppress browser extension errors in console (specifically Comet and similar extensions)
window.addEventListener('error', function(event) {
    // Ignore extension-related errors, particularly from Comet
    if (event.message && (
        event.message.includes('Extension context invalidated') ||
        event.message.includes('content.js') ||
        event.filename && (
            event.filename.includes('extension') ||
            event.filename.includes('comet') ||
            event.filename.includes('chrome-extension')
        )
    )) {
        event.preventDefault();
        return false;
    }
});

document.addEventListener('DOMContentLoaded', () => {
	console.log("Signal App Initialized");

	// DEV: capture console errors/warnings and unhandled errors to a ring buffer
	if (window.Signal_Config?.DEVMODE && (typeof isDebugAidEnabled === 'function' ? isDebugAidEnabled('debug_console_buffer') : true)) {
		if (!window.__consoleBuffer) window.__consoleBuffer = [];
		const pushLog = (level, args) => {
			try {
				const message = Array.from(args).map(v => {
					if (v && typeof v === 'object') {
						try { return JSON.stringify(v); } catch (_) { return String(v); }
					}
					return String(v);
				}).join(' ');
				window.__consoleBuffer.push({ t: new Date().toISOString(), level, message });
				if (window.__consoleBuffer.length > 200) window.__consoleBuffer.shift();
			} catch (_) {}
		};
		['error','warn'].forEach(level => {
			const orig = console[level];
			console[level] = function() {
				pushLog(level, arguments);
				orig.apply(console, arguments);
			};
		});
		window.addEventListener('error', (e) => pushLog('window.onerror', [e.message || 'error', e.filename || '', e.lineno || 0]));
		window.addEventListener('unhandledrejection', (e) => pushLog('unhandledrejection', [e.reason || 'promise rejection']));
	}

	updateFooterDate();
	initSettingsPanel();
	
	// Initialize import/export functionality after settings panel
	if (typeof initImportExport === 'function') {
		initImportExport();
	}
	
	setupUserGuideEventListeners();
	
	// Debug DEVMODE footer
	if (typeof isDebugAidEnabled === 'function' ? isDebugAidEnabled('debug_footer_debug_function') : true) {
		debugDevModeFooter();
	}
	
	// Initialize user info popover
	initUserInfoPopover();
	
	// Update footer username and set up click handler
	setTimeout(() => {
		updateFooterUsername();
	}, 0);
	
	// Initialize quota banner
	setupQuotaBannerEventListeners();
	updateQuotaBanner(); // Check quota status on page load
	
	// Do not eagerly initialize tasks or journal here; ViewManager will lazy-load
	
	// Initialize calendar overlay after settings panel and tasks view are ready
	setTimeout(() => {
		if (typeof initCalendarOverlay === 'function') {
			initCalendarOverlay();
		}
	}, 100);
	
	// Update mission focus chart when task board is loaded
	waitForTaskBoardAndUpdateChart();
	
	// Initialize mobile viewport height fix
	initMobileViewportFix();

	// DEV: Footer dev report button to open latest layout report
	if (window.Signal_Config?.DEVMODE && (typeof isDebugAidEnabled === 'function' ? isDebugAidEnabled('debug_show_construction_button') : true)) {
		const btnDev = document.getElementById('btn-dev-report');
		if (btnDev) {
			btnDev.style.display = 'inline-block';
		}
		if (btnDev && !btnDev.hasAttribute('data-listener-added')) {
			btnDev.addEventListener('click', async () => {
				const appURL = window.Signal_Config?.appURL || '';
				// Open synchronously to avoid popup blockers
				const win = window.open('', '_blank');
				if (!win) {
					// Fallback: navigate current tab
					window.location.href = `${appURL}/api/debug_latest.php`;
					return;
				}
				try {
					win.document.title = 'Layout Report';
					win.document.body.style.margin = '0';
					win.document.body.style.background = '#121212';
					win.document.body.style.color = '#e8eaed';
					const pre = win.document.createElement('pre');
					pre.style.whiteSpace = 'pre-wrap';
					pre.style.wordBreak = 'break-word';
					pre.style.padding = '16px';
					pre.textContent = 'Loading latest debug report…';
					win.document.body.appendChild(pre);

					const resp = await fetch(`${appURL}/api/debug_latest.php`, { credentials: 'include' });
					if (!resp.ok) {
						pre.textContent = 'No debug report found yet. Trigger one from Tasks view and try again.';
						return;
					}
					const json = await resp.json();
					pre.textContent = JSON.stringify(json, null, 2);
				} catch (e) {
					console.warn('Open debug report failed', e);
					try { if (win) win.close(); } catch (_) {}
					showToast({ message: 'Failed to open debug report', type: 'error' });
				}
			});
			btnDev.setAttribute('data-listener-added', 'true');
		}
	}
});

// ==========================================================================
// --- MODAL MANAGEMENT SYSTEM ---
// ==========================================================================

/**
 * Modal stack management for proper ESC key handling
 */
const modalStack = [];

/**
 * Registers a modal in the stack for proper ESC key handling
 * @param {string} modalId - The modal identifier
 * @param {Function} closeFunction - Function to call when ESC is pressed
 */
function registerModal(modalId, closeFunction) {
	modalStack.push({ id: modalId, close: closeFunction });
}

/**
 * Unregisters a modal from the stack
 * @param {string} modalId - The modal identifier
 */
function unregisterModal(modalId) {
	const index = modalStack.findIndex(modal => modal.id === modalId);
	if (index !== -1) {
		modalStack.splice(index, 1);
	}
}

/**
 * Global ESC key handler that respects modal stack order
 */
document.addEventListener('keydown', (e) => {
	if (e.key === 'Escape') {
		// Close the topmost modal first
		if (modalStack.length > 0) {
			const topModal = modalStack[modalStack.length - 1];
			if (topModal && typeof topModal.close === 'function') {
				topModal.close();
				e.preventDefault();
				e.stopPropagation();
			} else {
				console.warn('Modal in stack does not have a close function:', topModal);
				// Remove invalid modal from stack
				modalStack.pop();
			}
		}
	}
});

// ==========================================================================
// --- SETTINGS PANEL ---
// ==========================================================================

/**
 * Initializes all event listeners for the settings panel.
 */
function initSettingsPanel() {
    const toggleBtn = document.getElementById('btn-settings-toggle');
    const inlineToggle = document.getElementById('btn-settings-inline-toggle');
	const closeBtn = document.getElementById('btn-settings-close');
	const overlay = document.getElementById('settings-panel-overlay');
	const themeDarkBtn = document.getElementById('theme-dark');
	const themeLightBtn = document.getElementById('theme-light');
	const themeHighContrastBtn = document.getElementById('theme-high-contrast');
	// Modified for Change Password
	const changePasswordBtn = document.getElementById('btn-change-password');
	// Encryption setup button
	const encryptionSetupBtn = document.getElementById('btn-encryption-setup');


    if (!toggleBtn || !closeBtn || !overlay || !themeDarkBtn || !themeLightBtn || !themeHighContrastBtn || !changePasswordBtn) {
		console.error('Settings panel elements could not be found.');
		return;
	}

    // Toggle behavior: clicking the hamburger closes when open
    toggleBtn.addEventListener('click', () => {
        const isOpen = !overlay.classList.contains('hidden');
        if (isOpen) {
            closeSettingsPanel();
        } else {
            openSettingsPanel();
        }
    });
    if (inlineToggle) {
        inlineToggle.addEventListener('click', () => {
            const isOpen = !overlay.classList.contains('hidden');
            if (isOpen) {
                closeSettingsPanel();
            } else {
                openSettingsPanel();
            }
        });
    }
	closeBtn.addEventListener('click', closeSettingsPanel);
	
	overlay.addEventListener('click', (e) => {
		if (e.target === overlay) {
			closeSettingsPanel();
		}
	});

    // ESC key handling is now managed by the global modal stack system

	// Modified for Trust Management Regression Fix
	// Initialize Trust Management button in settings
	const trustButton = document.getElementById('btn-trust-management');
	if (trustButton) {
		trustButton.addEventListener('click', openTrustManagementModal);
	}

	// Theme selector event listeners. Delegated over data-theme so adding a theme
	// is a markup + CSS change only.
	document.querySelectorAll('.theme-btn').forEach(btn => {
		btn.addEventListener('click', () => {
			setTheme(btn.dataset.theme);
		});
	});

	// Font Size Selector
	const fontSmallerBtn = document.getElementById('font-smaller');
	const fontResetBtn = document.getElementById('font-reset');
	const fontLargerBtn = document.getElementById('font-larger');
	if (fontSmallerBtn && fontResetBtn && fontLargerBtn) {
		fontSmallerBtn.addEventListener('click', () => adjustFontSize('smaller'));
		fontResetBtn.addEventListener('click', () => adjustFontSize('reset'));
		fontLargerBtn.addEventListener('click', () => adjustFontSize('larger'));
		
		// Load font size preference
		loadFontSizePreference();
	}
	
	// Header Date Visibility Toggle
	const headerDateOffBtn = document.getElementById('header-date-off');
	const headerDateOnBtn = document.getElementById('header-date-on');
	if (headerDateOffBtn && headerDateOnBtn) {
		headerDateOffBtn.addEventListener('click', async () => await toggleHeaderDateVisibility('off'));
		headerDateOnBtn.addEventListener('click', async () => await toggleHeaderDateVisibility('on'));
		// Load saved preference (will be overridden by backend preferences when tasks load)
		loadHeaderDatePreference();
	}
	
	// Mission Focus Chart Toggle
	const missionFocusOffBtn = document.getElementById('mission-focus-off');
	const missionFocusOnBtn = document.getElementById('mission-focus-on');
	if (missionFocusOffBtn && missionFocusOnBtn) {
		missionFocusOffBtn.addEventListener('click', () => toggleMissionFocusChart('off'));
		missionFocusOnBtn.addEventListener('click', () => toggleMissionFocusChart('on'));
		// Load saved preference
		loadMissionFocusPreference();
	}
	
	// Mission Focus Chart Modal - Click handler
	const missionFocusChart = document.getElementById('mission-focus-chart');
	if (missionFocusChart) {
		missionFocusChart.addEventListener('click', () => {
			openMissionFocusModal();
		});
	}
	
	// Mission Focus Modal - Close button
	const missionFocusModalCloseBtn = document.getElementById('mission-focus-modal-close-btn');
	const missionFocusModalOverlay = document.getElementById('mission-focus-modal-overlay');
	if (missionFocusModalCloseBtn) {
		missionFocusModalCloseBtn.addEventListener('click', closeMissionFocusModal);
	}
	if (missionFocusModalOverlay) {
		missionFocusModalOverlay.addEventListener('click', (e) => {
			if (e.target === missionFocusModalOverlay) {
				closeMissionFocusModal();
			}
		});
	}

	// Completion Sound Selector
	const soundOffBtn = document.getElementById('sound-off');
	const soundOnBtn = document.getElementById('sound-on');
	if (soundOffBtn && soundOnBtn) {
		// Load saved preference
		loadCompletionSoundPreference();
		
		// Add event listeners for button clicks
		soundOffBtn.addEventListener('click', () => {
			setCompletionSound(false);
		});
		
		soundOnBtn.addEventListener('click', () => {
			setCompletionSound(true);
		});
	}

	// Modified for Change Password
	changePasswordBtn.addEventListener('click', openChangePasswordModal);
	initPasswordModalListeners();
	
	// Encryption setup button
	if (encryptionSetupBtn) {
		encryptionSetupBtn.addEventListener('click', async () => {
			console.log('Encryption setup button clicked');
			console.log('encryptionSetupWizard exists:', !!window.encryptionSetupWizard);
			if (window.encryptionSetupWizard) {
				console.log('Triggering encryption setup...');
				await window.encryptionSetupWizard.triggerSetup();
			} else {
				console.error('Encryption setup wizard not initialized');
				showToast({ message: 'Encryption setup not available. Please reload the page.', type: 'error' });
			}
		});
	} else {
		console.error('Encryption setup button not found in DOM');
	}
	
	// Initialize theme selector state
	loadThemePreferences();
	
	// Modified for Usage Stats Modal
	const usageStatsBtn = document.getElementById('btn-usage-stats');
	if (usageStatsBtn) {
		usageStatsBtn.addEventListener('click', openUsageStatsModal);
	}
	
	// Accent Color Customization - wrap in try/catch to prevent blocking
	try {
		initAccentColorPicker();
	} catch (error) {
		console.warn('Accent color picker initialization failed:', error);
		// Apply default accent color if initialization fails
		if (typeof applyAccentColorToUI === 'function') {
			applyAccentColorToUI('#22c55e');
		}
	}
	
	// Initialize Developer Settings if available
	if (typeof initDeveloperSettings === 'function') {
		try {
			initDeveloperSettings();
		} catch (error) {
			console.warn('Developer settings initialization failed:', error);
		}
	}
	
	// Update footer badge visibility after developer settings loads
	setTimeout(() => {
		if (typeof updateFooterBadgeVisibility === 'function') {
			updateFooterBadgeVisibility();
		}
	}, 200);
}

/**
 * Themes ported from nookbase. Each defines its own accent in style.css.
 */
const NOOK_THEME_CLASSES = {
	hearth: 'theme-hearth',
	garden: 'theme-garden',
	paper: 'theme-paper'
};

/**
 * How each Nook theme maps onto the legacy light_mode/high_contrast_mode pair.
 * Those two booleans are still what the login page (auth.js) and the backend
 * sync path read, so they must keep describing the closest dark/light match.
 */
const NOOK_THEME_FALLBACK = {
	hearth: { lightMode: false, highContrast: false },
	garden: { lightMode: false, highContrast: false },
	paper:  { lightMode: true,  highContrast: false }
};

/**
 * Applies one of the Nook themes: sets its body class, drops any custom accent
 * overrides so the theme's own accent shows through, and persists the choice.
 */
function applyNookTheme(theme) {
	document.body.classList.add(NOOK_THEME_CLASSES[theme]);

	const activeBtn = document.querySelector(`.theme-btn[data-theme="${theme}"]`);
	if (activeBtn) activeBtn.classList.add('active');

	// Must clear rather than skip: these are inline !important and would persist.
	clearAccentOverrides();

	const fallback = NOOK_THEME_FALLBACK[theme];
	localStorage.setItem('theme', theme);
	localStorage.setItem('light_mode', fallback.lightMode ? 'true' : 'false');
	localStorage.setItem('high_contrast_mode', fallback.highContrast ? 'true' : 'false');
	saveUserPreference('theme', theme);
	saveUserPreference('light_mode', fallback.lightMode);
	saveUserPreference('high_contrast_mode', fallback.highContrast);
}

/**
 * Sets the application theme
 * @param {string} theme - 'dark', 'light', 'high-contrast', 'hearth', 'garden' or 'paper'
 */
function setTheme(theme) {
	// Remove all theme classes
	document.body.classList.remove('light-mode', 'high-contrast', ...Object.values(NOOK_THEME_CLASSES));

	// Remove active class from all theme buttons
	document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));

	// The Nook themes bring their own accent, so they take a separate path.
	if (NOOK_THEME_CLASSES[theme]) {
		applyNookTheme(theme);
		return;
	}

	// Apply the selected theme
	switch (theme) {
		case 'light':
			document.body.classList.add('light-mode');
			document.getElementById('theme-light').classList.add('active');
			// Save to both localStorage (immediate) and backend (persistent)
			localStorage.setItem('theme', 'light');
			saveUserPreference('theme', 'light');
			localStorage.setItem('light_mode', 'true');
			localStorage.setItem('high_contrast_mode', 'false');
			saveUserPreference('light_mode', true);
			saveUserPreference('high_contrast_mode', false);
			// Reapply accent color to override theme-specific defaults
			if (typeof applyAccentColorToUI === 'function') {
				const currentAccentColor = localStorage.getItem('accent_color') || '#22c55e';
				applyAccentColorToUI(currentAccentColor);
			}
			break;
		case 'high-contrast':
			document.body.classList.add('high-contrast');
			document.getElementById('theme-high-contrast').classList.add('active');
			// Save to both localStorage (immediate) and backend (persistent)
			localStorage.setItem('theme', 'high-contrast');
			saveUserPreference('theme', 'high-contrast');
			localStorage.setItem('light_mode', 'false');
			localStorage.setItem('high_contrast_mode', 'true');
			saveUserPreference('light_mode', false);
			saveUserPreference('high_contrast_mode', true);
			// Reapply accent color to override theme-specific defaults
			if (typeof applyAccentColorToUI === 'function') {
				const currentAccentColor = localStorage.getItem('accent_color') || '#22c55e';
				applyAccentColorToUI(currentAccentColor);
			}
			break;
		case 'dark':
		default:
			document.getElementById('theme-dark').classList.add('active');
			// Save to both localStorage (immediate) and backend (persistent)
			localStorage.setItem('theme', 'dark');
			saveUserPreference('theme', 'dark');
			localStorage.setItem('light_mode', 'false');
			localStorage.setItem('high_contrast_mode', 'false');
			saveUserPreference('light_mode', false);
			saveUserPreference('high_contrast_mode', false);
			// Reapply accent color to override theme-specific defaults
			if (typeof applyAccentColorToUI === 'function') {
				const currentAccentColor = localStorage.getItem('accent_color') || '#22c55e';
				applyAccentColorToUI(currentAccentColor);
			}
			break;
	}
}

/**
 * Loads and applies saved theme preferences
 * This function is called during app initialization and will be overridden
 * by the backend preferences when they are loaded in tasks.js
 */
function loadThemePreferences() {
	// Use localStorage as fallback during initial load
	// Backend preferences will override this when tasks.js loads
	const lightMode = localStorage.getItem('light_mode') === 'true';
	const highContrast = localStorage.getItem('high_contrast_mode') === 'true';

	// Prefer the named theme. Users who set a theme before this key existed have
	// only the two booleans, so fall through to those when it is absent.
	const savedTheme = localStorage.getItem('theme');
	if (savedTheme && NOOK_THEME_CLASSES[savedTheme]) {
		document.body.classList.remove('light-mode', 'high-contrast');
		document.body.classList.add(NOOK_THEME_CLASSES[savedTheme]);
		clearAccentOverrides();
		document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));
		const activeBtn = document.querySelector(`.theme-btn[data-theme="${savedTheme}"]`);
		if (activeBtn) activeBtn.classList.add('active');
		return;
	}

	if (highContrast) {
		document.body.classList.add('high-contrast');
		document.body.classList.remove('light-mode');
		const themeHighContrastBtn = document.getElementById('theme-high-contrast');
		const themeLightBtn = document.getElementById('theme-light');
		const themeDarkBtn = document.getElementById('theme-dark');
		if (themeHighContrastBtn) themeHighContrastBtn.classList.add('active');
		if (themeLightBtn) themeLightBtn.classList.remove('active');
		if (themeDarkBtn) themeDarkBtn.classList.remove('active');
	} else if (lightMode) {
		document.body.classList.add('light-mode');
		document.body.classList.remove('high-contrast');
		const themeHighContrastBtn = document.getElementById('theme-high-contrast');
		const themeLightBtn = document.getElementById('theme-light');
		const themeDarkBtn = document.getElementById('theme-dark');
		if (themeHighContrastBtn) themeHighContrastBtn.classList.remove('active');
		if (themeLightBtn) themeLightBtn.classList.add('active');
		if (themeDarkBtn) themeDarkBtn.classList.remove('active');
	} else {
		// Default to dark theme
		document.body.classList.remove('light-mode', 'high-contrast');
		const themeHighContrastBtn = document.getElementById('theme-high-contrast');
		const themeLightBtn = document.getElementById('theme-light');
		const themeDarkBtn = document.getElementById('theme-dark');
		if (themeHighContrastBtn) themeHighContrastBtn.classList.remove('active');
		if (themeLightBtn) themeLightBtn.classList.remove('active');
		if (themeDarkBtn) themeDarkBtn.classList.add('active');
	}
}

/**
 * Loads the completion sound preference from localStorage and updates the UI
 */
function loadCompletionSoundPreference() {
	const soundOffBtn = document.getElementById('sound-off');
	const soundOnBtn = document.getElementById('sound-on');
	if (soundOffBtn && soundOnBtn) {
		// Default to enabled if no preference is saved
		const isEnabled = localStorage.getItem('completion_sound_enabled') !== 'false';
		updateSoundSelectorUI(isEnabled);
	}
}

/**
 * Updates the sound selector UI to show the active state
 * @param {boolean} isEnabled - Whether sound is enabled
 */
function updateSoundSelectorUI(isEnabled) {
	const soundOffBtn = document.getElementById('sound-off');
	const soundOnBtn = document.getElementById('sound-on');
	
	if (soundOffBtn && soundOnBtn) {
		// Remove active class from both buttons
		soundOffBtn.classList.remove('active');
		soundOnBtn.classList.remove('active');
		
		// Add active class to the correct button
		if (isEnabled) {
			soundOnBtn.classList.add('active');
		} else {
			soundOffBtn.classList.add('active');
		}
	}
}

/**
 * Sets the completion sound preference and updates UI
 * @param {boolean} isEnabled - Whether completion sound should be enabled
 */
function setCompletionSound(isEnabled) {
	updateSoundSelectorUI(isEnabled);
	saveCompletionSoundPreference(isEnabled);
}

/**
 * Saves the completion sound preference to both localStorage and backend
 * @param {boolean} isEnabled - Whether completion sound should be enabled
 */
async function saveCompletionSoundPreference(isEnabled) {
	// Save to localStorage for immediate access
	localStorage.setItem('completion_sound_enabled', isEnabled.toString());
	
	// Save to backend for persistence
	try {
		await saveUserPreference('completion_sound_enabled', isEnabled);
	} catch (error) {
		console.error('Error saving completion sound preference:', error);
	}
}

/**
 * Checks if completion sound is enabled
 * @returns {boolean} - Whether completion sound should play
 */
function isCompletionSoundEnabled() {
	return localStorage.getItem('completion_sound_enabled') !== 'false';
}

/**
 * Saves a user preference to the backend.
 * @param {string} key - The preference key to save.
 * @param {any} value - The value to save.
 */
async function saveUserPreference(key, value) {
	try {
		await window.apiFetch({
			module: 'users',
			action: 'saveUserPreference',
			key: key,
			value: value
		});
	} catch (error) {
		console.error(`Error saving preference '${key}':`, error);
	}
}

/**
 * Syncs localStorage with backend preferences
 * This should be called after backend preferences are loaded
 */
window.syncThemeWithBackend = function(lightMode, highContrast, theme) {
	/*
	 * No theme in the backend response means the account has no opinion yet —
	 * not that it wants the default. Returning here leaves whatever
	 * loadThemePreferences() already applied from localStorage in place;
	 * carrying on would strip it and silently reset the user to dark.
	 */
	if (theme === undefined || theme === null) return;

	// Update localStorage to match backend
	localStorage.setItem('light_mode', lightMode ? 'true' : 'false');
	localStorage.setItem('high_contrast_mode', highContrast ? 'true' : 'false');

	// A named Nook theme from the backend wins over the legacy boolean pair.
	if (theme && NOOK_THEME_CLASSES[theme]) {
		localStorage.setItem('theme', theme);
		document.body.classList.remove('light-mode', 'high-contrast', ...Object.values(NOOK_THEME_CLASSES));
		document.body.classList.add(NOOK_THEME_CLASSES[theme]);
		clearAccentOverrides();
		document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));
		const activeBtn = document.querySelector(`.theme-btn[data-theme="${theme}"]`);
		if (activeBtn) activeBtn.classList.add('active');
		return;
	}

	// Otherwise a legacy theme is in effect; drop any stale Nook class.
	document.body.classList.remove(...Object.values(NOOK_THEME_CLASSES));
	if (theme) localStorage.setItem('theme', theme);

	// Apply the theme
	if (highContrast) {
		document.body.classList.add('high-contrast');
		document.body.classList.remove('light-mode');
		const themeHighContrastBtn = document.getElementById('theme-high-contrast');
		const themeLightBtn = document.getElementById('theme-light');
		const themeDarkBtn = document.getElementById('theme-dark');
		if (themeHighContrastBtn) themeHighContrastBtn.classList.add('active');
		if (themeLightBtn) themeLightBtn.classList.remove('active');
		if (themeDarkBtn) themeDarkBtn.classList.remove('active');
	} else if (lightMode) {
		document.body.classList.add('light-mode');
		document.body.classList.remove('high-contrast');
		const themeHighContrastBtn = document.getElementById('theme-high-contrast');
		const themeLightBtn = document.getElementById('theme-light');
		const themeDarkBtn = document.getElementById('theme-dark');
		if (themeHighContrastBtn) themeHighContrastBtn.classList.remove('active');
		if (themeLightBtn) themeLightBtn.classList.add('active');
		if (themeDarkBtn) themeDarkBtn.classList.remove('active');
	} else {
		// Default to dark theme
		document.body.classList.remove('light-mode', 'high-contrast');
		const themeHighContrastBtn = document.getElementById('theme-high-contrast');
		const themeLightBtn = document.getElementById('theme-light');
		const themeDarkBtn = document.getElementById('theme-dark');
		if (themeHighContrastBtn) themeHighContrastBtn.classList.remove('active');
		if (themeLightBtn) themeLightBtn.classList.remove('active');
		if (themeDarkBtn) themeDarkBtn.classList.add('active');
	}
};


/**
 * Opens the settings panel by removing the .hidden class from its overlay.
 */
function openSettingsPanel() {
	const overlay = document.getElementById('settings-panel-overlay');
	if (overlay) {
		overlay.classList.remove('hidden');
		// Register settings panel in modal stack
		registerModal('settings-panel', closeSettingsPanel);
		
		// Username removed from settings header - it's already in the footer
	}
}

/**
 * Closes the settings panel by adding the .hidden class to its overlay.
 */
function closeSettingsPanel() {
	const overlay = document.getElementById('settings-panel-overlay');
	if (overlay) {
		overlay.classList.add('hidden');
		// Unregister settings panel from modal stack
		unregisterModal('settings-panel');
	}
}

/**
 * Updates the username display in settings panel with truncation logic.
 */
function updateSettingsUsername() {
	const usernameElement = document.getElementById('settings-username');
	console.log('updateSettingsUsername called, element found:', !!usernameElement);
	
	if (!usernameElement) {
		console.log('Username element not found');
		return;
	}
	
	// Get username from session or API
	const username = getCurrentUsername();
	console.log('Retrieved username:', username);
	
	if (!username) {
		console.log('No username found, clearing display');
		usernameElement.textContent = '';
		usernameElement.title = '';
		return;
	}
	
	// Truncate username if longer than 6 characters
	let displayUsername = username;
	if (username.length > 6) {
		displayUsername = username.substring(0, 4) + '..' + username.substring(username.length - 1);
	}
	
	console.log('Display username:', displayUsername);
	usernameElement.textContent = displayUsername;
	
	// Get user email for tooltip
	const userEmail = getCurrentUserEmail();
	
	// Set tooltip to show username | email format
	if (userEmail) {
		usernameElement.title = `${username} | ${userEmail}`;
	} else {
		usernameElement.title = username;
	}
	
	// Add click handler for popover
	usernameElement.addEventListener('click', (e) => {
		e.preventDefault();
		e.stopPropagation();
		openUserInfoPopover(username, userEmail);
	});
}

/**
 * Gets the current user's email from session or API.
 */
async function getCurrentUserEmail() {
	// Try to get from global app data first (set in index.php)
	if (window.appUserEmail) {
		return window.appUserEmail;
	}
	
	// Fallback: try to get from global user data
	if (window.currentUser && window.currentUser.email) {
		return window.currentUser.email;
	}
	
	// Fallback: try to get from session storage
	const userData = sessionStorage.getItem('userData');
	if (userData) {
		try {
			const parsed = JSON.parse(userData);
			if (parsed.email) {
				return parsed.email;
			}
		} catch (e) {
			console.warn('Could not parse user data from session storage');
		}
	}
	
	// Try to fetch from API
	try {
		const result = await window.apiFetch({
			module: 'users',
			action: 'getCurrentUser'
		});
		if (result.status === 'success' && result.data && result.data.email) {
			// Cache it
			window.appUserEmail = result.data.email;
			return result.data.email;
		}
	} catch (error) {
		console.warn('Could not fetch user email from API:', error);
	}
	
	return '';
}

/**
 * Updates the footer username display and adds click handler for popover.
 */
function updateFooterUsername() {
	const footerUsernameEl = document.getElementById('footer-username');
	if (!footerUsernameEl) {
		console.warn('Footer username element not found');
		return;
	}
	
	// Get username from data attribute or current username function
	let username = footerUsernameEl.getAttribute('data-username');
	if (!username) {
		username = getCurrentUsername();
	}
	
	if (!username) {
		footerUsernameEl.textContent = '';
		return;
	}
	
	// Update display
	footerUsernameEl.textContent = username;
	
	// Remove existing click listeners to avoid duplicates
	const newEl = footerUsernameEl.cloneNode(true);
	footerUsernameEl.parentNode.replaceChild(newEl, footerUsernameEl);
	
	// Add click handler to open popover
	newEl.addEventListener('click', async (e) => {
		e.preventDefault();
		e.stopPropagation();
		
		// Get email
		const email = await getCurrentUserEmail();
		openUserInfoPopover(username, email);
	});
	
	// Set cursor pointer to indicate it's clickable
	newEl.style.cursor = 'pointer';
}

/**
 * Opens the user info popover with username and email.
 * Positions it above the footer username element.
 */
function openUserInfoPopover(username, email) {
	const popover = document.getElementById('user-info-popover');
	const usernameSpan = document.getElementById('user-info-username');
	const emailSpan = document.getElementById('user-info-email');
	const footerUsernameEl = document.getElementById('footer-username');
	
	if (!popover || !usernameSpan || !emailSpan) {
		console.error('User info popover elements not found');
		return;
	}
	
	// Populate the popover
	usernameSpan.textContent = username || 'Not available';
	emailSpan.textContent = email || 'Not available';
	
	// Position popover above footer username if element exists
	if (footerUsernameEl) {
		const rect = footerUsernameEl.getBoundingClientRect();
		const popoverWidth = 300; // min-width from CSS
		const popoverHeight = 150; // approximate height
		const spaceAbove = rect.top;
		const spaceBelow = window.innerHeight - rect.bottom;
		
		// Position above footer if there's space, otherwise below
		if (spaceAbove >= popoverHeight + 10) {
			popover.style.top = `${rect.top - popoverHeight - 10}px`;
			popover.style.left = `${rect.left}px`;
			popover.style.transform = 'none';
		} else if (spaceBelow >= popoverHeight + 10) {
			popover.style.top = `${rect.bottom + 10}px`;
			popover.style.left = `${rect.left}px`;
			popover.style.transform = 'none';
		} else {
			// Center if not enough space
			popover.style.top = '50%';
			popover.style.left = '50%';
			popover.style.transform = 'translate(-50%, -50%)';
		}
	} else {
		// Fallback: center if footer username not found
		popover.style.top = '50%';
		popover.style.left = '50%';
		popover.style.transform = 'translate(-50%, -50%)';
	}
	
	// Show the popover
	popover.classList.remove('hidden');
	
	// Ensure modal visibility
	if (window.ensureModalVisible) {
		window.ensureModalVisible(popover);
	}
	
	// Register in modal stack
	registerModal('user-info-popover', closeUserInfoPopover);
}

/**
 * Closes the user info popover.
 */
function closeUserInfoPopover() {
	const popover = document.getElementById('user-info-popover');
	if (popover) {
		popover.classList.add('hidden');
		unregisterModal('user-info-popover');
	}
}

/**
 * Gets the current username from session or API.
 */
function getCurrentUsername() {
	console.log('getCurrentUsername called');
	console.log('window.appUsername:', window.appUsername);
	
	// Try to get from global app username first (set in index.php)
	if (window.appUsername) {
		console.log('Found username in window.appUsername:', window.appUsername);
		return window.appUsername;
	}
	
	// Fallback: try to get from global user data
	if (window.currentUser && window.currentUser.username) {
		console.log('Found username in window.currentUser:', window.currentUser.username);
		return window.currentUser.username;
	}
	
	// Fallback: try to get from session storage
	const userData = sessionStorage.getItem('userData');
	console.log('userData from sessionStorage:', userData);
	
	if (userData) {
		try {
			const parsed = JSON.parse(userData);
			console.log('Parsed userData:', parsed);
			const username = parsed.username || parsed.name || '';
			console.log('Extracted username:', username);
			return username;
		} catch (e) {
			console.warn('Could not parse user data from session storage:', e);
		}
	}
	
	console.log('No username found, returning empty string');
	return '';
}

// ==========================================================================
// --- PASSWORD CHANGE MODAL ---
// ==========================================================================

// Modified for Change Password
/**
 * Sets up event listeners for the password change modal.
 */
function initPasswordModalListeners() {
	const form = document.getElementById('change-password-form');
	const cancelBtn = document.getElementById('btn-password-cancel');
	const overlay = document.getElementById('password-modal-overlay');

	if (!form || !cancelBtn || !overlay) return;

	cancelBtn.addEventListener('click', closeChangePasswordModal);
	overlay.addEventListener('click', (e) => {
		if(e.target === overlay) closeChangePasswordModal();
	});

	form.addEventListener('submit', async (e) => {
		e.preventDefault();
		const currentPassword = document.getElementById('current_password').value;
		const newPassword = document.getElementById('new_password').value;
		const confirmPassword = document.getElementById('confirm_password').value;

		if (newPassword !== confirmPassword) {
			showToast({ message: "New passwords do not match.", type: 'error' });
			return;
		}
		if (newPassword.length < 8) {
			showToast({ message: "New password must be at least 8 characters.", type: 'error' });
			return;
		}

		try {
			const result = await window.apiFetch({
				module: 'users',
				action: 'changePassword',
				current_password: currentPassword,
				new_password: newPassword
			});

			if (result.status === 'success') {
				showToast({ message: "Password updated successfully.", type: 'success' });
				closeChangePasswordModal();
			}
		} catch (error) {
			showToast({ message: error.message, type: 'error' });
		}
	});
}

/**
 * Opens the password change modal.
 */
function openChangePasswordModal() {
	const overlay = document.getElementById('password-modal-overlay');
	if (overlay) {
		overlay.classList.remove('hidden');
		// Register password change modal in modal stack
		registerModal('password-change-modal', closeChangePasswordModal);
		document.getElementById('current_password').focus();
	}
}

/**
 * Closes the password change modal and resets the form.
 */
function closeChangePasswordModal() {
	const overlay = document.getElementById('password-modal-overlay');
	if (overlay) {
		overlay.classList.add('hidden');
		// Unregister password change modal from modal stack
		unregisterModal('password-change-modal');
		document.getElementById('change-password-form').reset();
	}
}


// ==========================================================================
// --- UI HELPERS ---
// ==========================================================================

/**
 * Updates the date in both header and footer to the current date in "dd mmm" format.
 */
function updateFooterDate() {
	const footerDateEl = document.getElementById('footer-date');
	const headerDateEl = document.getElementById('header-date');
	
	const now = new Date();
	const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	
	const day = String(now.getDate()).padStart(2, '0');
	const month = months[now.getMonth()];
	const dateString = `${day} ${month}`;

	if (footerDateEl) {
		footerDateEl.textContent = dateString;
	}
	if (headerDateEl) {
		headerDateEl.textContent = dateString;
	}
}


// ==========================================================================
// --- TOAST NOTIFICATION SYSTEM ---
// ==========================================================================

/**
 * Calculate the appropriate text color (black or white) based on background color luminance
 * @param {string} backgroundColor - The background color in hex format
 * @returns {string} - '#000000' for dark backgrounds, '#ffffff' for light backgrounds
 */
function calculateTextColor(backgroundColor) {
	// Remove # if present
	const hex = backgroundColor.replace('#', '');
	
	// Convert hex to RGB
	const r = parseInt(hex.substr(0, 2), 16);
	const g = parseInt(hex.substr(2, 2), 16);
	const b = parseInt(hex.substr(4, 2), 16);
	
	// Calculate relative luminance using WCAG formula
	const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
	
	// Return black for light backgrounds, white for dark backgrounds
	return luminance > 0.5 ? '#000000' : '#ffffff';
}

/**
 * Test function to demonstrate contrast calculation with different accent colors
 * Can be called from browser console for testing
 */
window.testToastContrast = function() {
	const testColors = ['#22c55e', '#8b5cf6', '#f59e0b', '#ef4444', '#ffffff', '#000000'];
	
	console.log('Testing toast contrast calculation:');
	testColors.forEach(color => {
		const textColor = calculateTextColor(color);
		console.log(`Background: ${color} → Text: ${textColor} (luminance: ${((parseInt(color.replace('#', '').substr(0, 2), 16) * 0.299 + parseInt(color.replace('#', '').substr(2, 2), 16) * 0.587 + parseInt(color.replace('#', '').substr(4, 2), 16) * 0.114) / 255).toFixed(3)})`);
	});
	
	// Show test toasts
	testColors.forEach((color, index) => {
		setTimeout(() => {
			showToast({
				message: `Test toast with ${color} background`,
				type: 'info',
				duration: 2000
			});
		}, index * 2500);
	});
};

/**
 * Test function to verify settings button contrast
 * Can be called from browser console for testing
 */
window.testSettingsContrast = function() {
	const testColors = ['#fbbf24', '#22c55e', '#8b5cf6', '#f59e0b', '#ef4444'];
	
	console.log('Testing settings button contrast:');
	testColors.forEach((color, index) => {
		setTimeout(() => {
			console.log(`Testing accent color: ${color}`);
			applyAccentColorToUI(color);
			
			// Show which buttons should have the calculated text color
			const activeButtons = document.querySelectorAll('.theme-btn.active, .font-btn.active, .sound-btn.active');
			console.log(`Found ${activeButtons.length} active buttons that should have updated text color`);
			activeButtons.forEach((btn, i) => {
				console.log(`Button ${i + 1}: ${btn.textContent.trim()} - Text color: ${btn.style.color}`);
			});
		}, index * 2000);
	});
};

/**
 * Debug function to check accent color application in different themes
 * Can be called from browser console for testing
 */
window.debugAccentColor = function() {
	console.log('=== Accent Color Debug ===');
	
	// Check current accent color
	const currentAccent = localStorage.getItem('accent_color') || '#22c55e';
	console.log(`Current accent color: ${currentAccent}`);
	
	// Check computed styles on root
	const rootAccent = getComputedStyle(document.documentElement).getPropertyValue('--accent-color');
	console.log(`Root --accent-color: ${rootAccent}`);
	
	// Check computed styles on body
	const bodyAccent = getComputedStyle(document.body).getPropertyValue('--accent-color');
	console.log(`Body --accent-color: ${bodyAccent}`);
	
	// Check if light mode is active
	const isLightMode = document.body.classList.contains('light-mode');
	console.log(`Light mode active: ${isLightMode}`);
	
	// Check active buttons
	const activeButtons = document.querySelectorAll('.theme-btn.active, .font-btn.active, .sound-btn.active');
	console.log(`Active buttons found: ${activeButtons.length}`);
	activeButtons.forEach((btn, i) => {
		const computedBg = getComputedStyle(btn).backgroundColor;
		const computedColor = getComputedStyle(btn).color;
		console.log(`Button ${i + 1} (${btn.textContent.trim()}): bg=${computedBg}, color=${computedColor}`);
	});
	
	// Force reapply accent color
	console.log('Reapplying accent color...');
	applyAccentColorToUI(currentAccent);
	
	console.log('=== End Debug ===');
};

/**
 * Quick test function to force accent color application
 * Can be called from browser console: window.testAccentColor('#8b5cf6')
 */
window.testAccentColor = function(color = '#8b5cf6') {
	console.log(`Testing accent color: ${color}`);
	applyAccentColorToUI(color);
	localStorage.setItem('accent_color', color);
	console.log('Accent color applied. Check the settings panel buttons.');
};

/**
 * Debug function specifically for tab button styling
 * Can be called from browser console: window.debugTabButtons()
 */
window.debugTabButtons = function() {
	console.log('=== Tab Button Debug ===');
	
	const tabButtons = document.querySelectorAll('.tab-btn');
	console.log(`Found ${tabButtons.length} tab buttons`);
	
	tabButtons.forEach((btn, i) => {
		const isActive = btn.classList.contains('active');
		const computedStyle = getComputedStyle(btn);
		console.log(`Tab ${i + 1} (${btn.textContent.trim()}):`);
		console.log(`  - Active: ${isActive}`);
		console.log(`  - Color: ${computedStyle.color}`);
		console.log(`  - Background: ${computedStyle.backgroundColor}`);
		console.log(`  - Border: ${computedStyle.border}`);
		console.log(`  - Box-shadow: ${computedStyle.boxShadow}`);
	});
	
	console.log('=== End Tab Button Debug ===');
};

/**
 * Displays a toast notification message.
 * @param {object} options - The options for the toast.
 * @param {string} options.message - The message to display.
 */
function showToast(options) {
	const { message, type = 'info', duration = 5000, action = null } = options;
	
	// Prevent empty toast messages
	const displayMessage = message && message.trim() !== '' ? message : 'An unexpected error occurred.';

	const container = document.getElementById('toast-container');
	if (!container) {
		console.error('Toast container not found!');
		return;
	}

	const toast = document.createElement('div');
	toast.className = `toast ${type}`;
	
	// Set appropriate text color based on toast type for better contrast
	if (type === 'info') {
		const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--accent-color') || '#22c55e';
		const textColor = calculateTextColor(accentColor);
		toast.style.color = textColor;
	} else if (type === 'success') {
		const successColor = getComputedStyle(document.documentElement).getPropertyValue('--toast-success-bg') || '#22c55e';
		const textColor = calculateTextColor(successColor);
		toast.style.color = textColor;
	} else if (type === 'error') {
		const errorColor = getComputedStyle(document.documentElement).getPropertyValue('--toast-error-bg') || '#ef4444';
		const textColor = calculateTextColor(errorColor);
		toast.style.color = textColor;
	}
	
	const toastContent = document.createElement('div');
	toastContent.className = 'toast-content';

	const messageEl = document.createElement('span');
	messageEl.textContent = displayMessage;
	toastContent.appendChild(messageEl);

	if (action && typeof action.callback === 'function') {
		const actionBtn = document.createElement('button');
		actionBtn.className = 'toast-action-btn';
		actionBtn.textContent = action.text || 'Action';
		// Apply the same text color for consistency
		if (toast.style.color) {
			actionBtn.style.color = toast.style.color;
		}
		actionBtn.addEventListener('click', () => {
			action.callback();
			removeToast();
		}, { once: true });
		toastContent.appendChild(actionBtn);
	}
	
	toast.appendChild(toastContent);

	const closeBtn = document.createElement('button');
	closeBtn.className = 'toast-close-btn';
	closeBtn.innerHTML = '&times;';
	// Apply the same text color for consistency
	if (toast.style.color) {
		closeBtn.style.color = toast.style.color;
	}
	closeBtn.addEventListener('click', () => removeToast(), { once: true });
	toast.appendChild(closeBtn);

	container.appendChild(toast);
	setTimeout(() => toast.classList.add('visible'), 10);

	const timeoutId = setTimeout(() => removeToast(), duration);

	function removeToast() {
		clearTimeout(timeoutId);
		toast.classList.remove('visible');
		toast.addEventListener('transitionend', () => toast.remove());
	}
}


// ==========================================================================
// --- CONFIRMATION MODAL SYSTEM ---
// ==========================================================================

/**
 * Displays a confirmation modal and returns a Promise that resolves with the user's choice.
 * @param {string} message The confirmation message to display.
 * @returns {Promise<boolean>} A promise that resolves to `true` if confirmed, `false` otherwise.
 */
function showConfirm(message, options = {}) {
	const modalOverlay = document.getElementById('confirm-modal-overlay');
	const messageEl = document.getElementById('confirm-modal-message');
	const yesBtn = document.getElementById('btn-confirm-yes');
	const noBtn = document.getElementById('btn-confirm-no');

	if (!modalOverlay || !messageEl || !yesBtn || !noBtn) {
		console.error('Confirmation modal elements not found!');
		return Promise.resolve(false);
	}

	// Set message
	messageEl.textContent = message;
	
	// Update button text if provided
	if (options.confirmText) {
		yesBtn.textContent = options.confirmText;
	}
	if (options.cancelText) {
		noBtn.textContent = options.cancelText;
	}
	
	modalOverlay.classList.remove('hidden');

	return new Promise(resolve => {
		const handleYes = () => {
			cleanup();
			resolve(true);
		};

		const handleNo = () => {
			cleanup();
			resolve(false);
		};
		
		// Register confirm modal in modal stack
		registerModal('confirm-modal', handleNo);
		
		yesBtn.addEventListener('click', handleYes, { once: true });
		noBtn.addEventListener('click', handleNo, { once: true });

		function cleanup() {
			modalOverlay.classList.add('hidden');
			unregisterModal('confirm-modal');
			yesBtn.removeEventListener('click', handleYes);
			noBtn.removeEventListener('click', handleNo);
			
			// Reset button text to defaults
			yesBtn.textContent = 'Yes';
			noBtn.textContent = 'No';
		}
	});
}


// ==========================================================================
// --- DATE PICKER MODAL SYSTEM ---
// ==========================================================================

/**
 * Displays a date picker modal.
 * @param {string} [currentDate=''] The current date in YYYY-MM-DD format.
 * @returns {Promise<string|null>} A promise that resolves to the new date string or null if canceled.
 */
function showDueDateModal(currentDate = '') {
	const modalOverlay = document.getElementById('date-modal-overlay');
	const input = document.getElementById('date-modal-input');
	const saveBtn = document.getElementById('btn-date-save');
	const removeBtn = document.getElementById('btn-date-remove');
	const cancelBtn = document.getElementById('btn-date-cancel');

	if (!modalOverlay || !input || !saveBtn || !removeBtn || !cancelBtn) {
		console.error('Date modal elements not found!');
		return Promise.resolve(null);
	}

	console.log('Opening date modal with date:', currentDate);
	input.value = currentDate;
	modalOverlay.classList.remove('hidden');
	
	// Test if modal is actually visible
	setTimeout(() => {
		console.log('Modal visibility check:');
		console.log('- Modal overlay hidden class:', modalOverlay.classList.contains('hidden'));
		console.log('- Modal overlay display:', getComputedStyle(modalOverlay).display);
		console.log('- Modal overlay visibility:', getComputedStyle(modalOverlay).visibility);
		console.log('- Modal overlay opacity:', getComputedStyle(modalOverlay).opacity);
		console.log('- Save button display:', getComputedStyle(saveBtn).display);
		console.log('- Save button pointer-events:', getComputedStyle(saveBtn).pointerEvents);
	}, 100);
	
	return new Promise(resolve => {
		let isResolved = false;

		const resolveOnce = (value) => {
			if (isResolved) return;
			isResolved = true;
			cleanup();
			resolve(value);
		};
		
		const cleanup = () => {
			console.log('Date modal cleanup called');
			modalOverlay.classList.add('hidden');
			unregisterModal('date-modal');
			modalOverlay.removeEventListener('click', handleOverlayClick);
			saveBtn.removeEventListener('click', handleSave);
			removeBtn.removeEventListener('click', handleRemove);
			cancelBtn.removeEventListener('click', handleCancel);
		};

		const handleSave = () => {
			console.log('Save button clicked, value:', input.value);
			resolveOnce(input.value);
		};
		const handleRemove = () => {
			console.log('Remove button clicked');
			resolveOnce('');
		};
		const handleCancel = () => {
			console.log('Cancel button clicked');
			resolveOnce(null);
		};
		
		// Register date modal in modal stack AFTER handleCancel is defined
		registerModal('date-modal', handleCancel);
		console.log('Date modal registered in modal stack');
		
		const handleOverlayClick = (e) => {
			if (e.target === modalOverlay) handleCancel();
		};

		// ESC key handling now managed by modal stack system

	console.log('Adding event listeners to date modal buttons');
	console.log('Save button element:', saveBtn);
	console.log('Remove button element:', removeBtn);
	console.log('Cancel button element:', cancelBtn);
	
	// Test if buttons are clickable
	saveBtn.addEventListener('mousedown', (e) => {
		console.log('Save button mousedown event fired!', e);
	});
	saveBtn.addEventListener('click', (e) => {
		console.log('Save button click event fired!', e);
		handleSave();
	});
	
	removeBtn.addEventListener('mousedown', (e) => {
		console.log('Remove button mousedown event fired!', e);
	});
	removeBtn.addEventListener('click', (e) => {
		console.log('Remove button click event fired!', e);
		handleRemove();
	});
	
	cancelBtn.addEventListener('mousedown', (e) => {
		console.log('Cancel button mousedown event fired!', e);
	});
	cancelBtn.addEventListener('click', (e) => {
		console.log('Cancel button click event fired!', e);
		handleCancel();
	});
	modalOverlay.addEventListener('click', handleOverlayClick);
	console.log('Event listeners added successfully');
	});
}

// ==========================================================================
// --- USAGE STATS MODAL SYSTEM ---
// ==========================================================================

/**
 * Opens the usage stats modal and loads current subscription usage data.
 */
async function openUsageStatsModal() {
	const overlay = document.getElementById('usage-stats-modal-overlay');
	if (!overlay) {
		console.error('Usage stats modal overlay not found');
		return;
	}
	
	overlay.classList.remove('hidden');
	
	// Register usage stats modal in modal stack
	registerModal('usage-stats-modal', closeUsageStatsModal);
	
	// Initialize close button listener if not already done
	const closeBtn = document.getElementById('usage-stats-close-btn');
	if (closeBtn && !closeBtn.hasAttribute('data-listener-added')) {
		closeBtn.addEventListener('click', closeUsageStatsModal);
		closeBtn.setAttribute('data-listener-added', 'true');
	}
	
	// Initialize overlay click to close
	overlay.addEventListener('click', (e) => {
		if (e.target === overlay) {
			closeUsageStatsModal();
		}
	});
	
	// Load usage data
	try {
		await fetchAndPopulateUsageStats();
	} catch (error) {
		console.error('Failed to load usage stats:', error);
		showToast({
			message: 'Failed to load usage statistics. Please try again.',
			type: 'error'
		});
	}
}

/**
 * Closes the usage stats modal.
 */
function closeUsageStatsModal() {
	const overlay = document.getElementById('usage-stats-modal-overlay');
	if (overlay) {
		overlay.classList.add('hidden');
		// Unregister usage stats modal from modal stack
		unregisterModal('usage-stats-modal');
		
		// Refresh quota banner in case quotas changed (e.g., user upgraded plan)
		if (typeof window.updateQuotaBanner === 'function') {
			window.updateQuotaBanner();
		}
	}
}

/**
 * Fetches usage statistics from the API and populates the modal.
 */
async function fetchAndPopulateUsageStats() {
	try {
		const response = await window.apiFetch({
			module: 'users',
			action: 'getUserUsageStats'
		});
		
		if (response.status === 'success') {
			populateUsageStatsModal(response.data);
		} else {
			throw new Error(response.message || 'Failed to fetch usage statistics');
		}
	} catch (error) {
		console.error('Error fetching usage stats:', error);
		throw error;
	}
}

/**
 * Populates the usage stats modal with data from the API.
 * @param {object} data - Usage statistics data from the API
 */
function populateUsageStatsModal(data) {
	// Update subscription tier
	const tierElement = document.getElementById('current-tier');
	if (tierElement) {
		tierElement.textContent = data.subscription_level;
	}
	
	// Update tasks usage
	updateUsageCategory('tasks', data.usage.tasks);
	
	// Update columns usage
	updateUsageCategory('columns', data.usage.columns);
	
	// Update journal entries usage
	if (data.usage.journal_entries) {
		updateUsageCategory('journal-entries', data.usage.journal_entries);
	}
	
	// Update storage usage
	updateStorageUsage(data.usage.storage);
	
	// Update sharing status
	updateSharingStatus(data.features.sharing_enabled);
}

/**
 * Updates a usage category (tasks or columns) with current data.
 * @param {string} category - The category name ('tasks' or 'columns')
 * @param {object} usage - Usage data with used, limit, and percentage properties
 */
function updateUsageCategory(category, usage) {
	const textElement = document.getElementById(`${category}-usage-text`);
	const fillElement = document.getElementById(`${category}-usage-fill`);
	const percentageElement = document.getElementById(`${category}-usage-percentage`);
	
	if (textElement) {
		if (usage.limit === -1) {
			textElement.textContent = `${usage.used} (Unlimited)`;
		} else {
			textElement.textContent = `${usage.used} of ${usage.limit}`;
		}
	}
	
	if (fillElement) {
		if (usage.limit === -1) {
			fillElement.style.width = '0%';
			fillElement.style.backgroundColor = 'var(--accent-color)';
		} else {
			fillElement.style.width = `${usage.percentage}%`;
			
			// Apply color coding based on usage percentage
			if (usage.percentage >= 95) {
				fillElement.style.backgroundColor = 'var(--toast-error-bg)';
			} else if (usage.percentage >= 80) {
				fillElement.style.backgroundColor = '#f59e0b';
			} else {
				fillElement.style.backgroundColor = 'var(--accent-color)';
			}
		}
	}
	
	if (percentageElement) {
		if (usage.limit === -1) {
			percentageElement.textContent = 'No limit';
		} else {
			percentageElement.textContent = `${usage.percentage}%`;
		}
	}
}

/**
 * Updates storage usage display with formatted MB values.
 * @param {object} storage - Storage usage data with used_mb, limit_mb, and percentage
 */
function updateStorageUsage(storage) {
	const textElement = document.getElementById('storage-usage-text');
	const fillElement = document.getElementById('storage-usage-fill');
	const percentageElement = document.getElementById('storage-usage-percentage');
	
	if (textElement) {
		textElement.textContent = `${storage.used_mb} MB of ${storage.limit_mb} MB`;
	}
	
	if (fillElement) {
		fillElement.style.width = `${storage.percentage}%`;
		
		// Apply color coding based on usage percentage
		if (storage.percentage >= 95) {
			fillElement.style.backgroundColor = 'var(--toast-error-bg)';
		} else if (storage.percentage >= 80) {
			fillElement.style.backgroundColor = '#f59e0b';
		} else {
			fillElement.style.backgroundColor = 'var(--accent-color)';
		}
	}
	
	if (percentageElement) {
		percentageElement.textContent = `${storage.percentage}%`;
	}
}

/**
 * Updates the sharing status display.
 * @param {boolean} enabled - Whether sharing is enabled for the current subscription
 */
function updateSharingStatus(enabled) {
	const statusElement = document.getElementById('sharing-status');
	if (statusElement) {
		statusElement.textContent = enabled ? 'Available' : 'Not Available';
		statusElement.style.color = enabled ? 'var(--toast-success-bg)' : 'var(--text-secondary)';
	}
}

// Make usage stats functions globally available
window.openUsageStatsModal = openUsageStatsModal;
window.closeUsageStatsModal = closeUsageStatsModal;

// ==========================================================================
// --- QUOTA LIMIT BANNER ---
// ==========================================================================

/**
 * Updates the quota limit banner based on current usage stats
 */
async function updateQuotaBanner() {
	const banner = document.getElementById('quota-limit-banner');
	const messageElement = document.getElementById('quota-banner-message');
	
	if (!banner || !messageElement) return;
	
	try {
		const response = await apiFetch({
			module: 'users',
			action: 'getUserUsageStats'
		});
		
		if (response.status === 'success' && response.data) {
			const usage = response.data.usage;
			const limits = [];
			
			// Check each quota type
			if (usage.tasks && usage.tasks.limit !== -1 && usage.tasks.used >= usage.tasks.limit) {
				limits.push('tasks');
			}
			if (usage.columns && usage.columns.limit !== -1 && usage.columns.used >= usage.columns.limit) {
				limits.push('columns');
			}
			if (usage.journal_entries && usage.journal_entries.limit !== -1 && usage.journal_entries.used >= usage.journal_entries.limit) {
				limits.push('journal entries');
			}
			if (usage.storage && usage.storage.limit_mb > 0 && usage.storage.used_mb >= usage.storage.limit_mb) {
				limits.push('storage');
			}
			
			if (limits.length > 0) {
				const wasHidden = banner.classList.contains('hidden');
				banner.classList.remove('hidden');
				const message = `You've reached your limit for: ${limits.join(', ')}. Upgrade your subscription to create more content.`;
				messageElement.textContent = message;
				
				// Dispatch event if visibility changed
				if (wasHidden) {
					window.dispatchEvent(new CustomEvent('quotaBannerVisibilityChanged', { detail: { visible: true } }));
				}
			} else {
				const wasVisible = !banner.classList.contains('hidden');
				banner.classList.add('hidden');
				
				// Dispatch event if visibility changed
				if (wasVisible) {
					window.dispatchEvent(new CustomEvent('quotaBannerVisibilityChanged', { detail: { visible: false } }));
				}
			}
		}
	} catch (error) {
		console.error('Error updating quota banner:', error);
		// Hide banner on error
		if (banner) {
			banner.classList.add('hidden');
		}
	}
}

/**
 * Dismisses the quota banner for 1 hour
 */
function dismissQuotaBanner() {
	const banner = document.getElementById('quota-limit-banner');
	if (banner) {
		banner.classList.add('hidden');
		// Store dismissal timestamp (1 hour = 3600000 ms)
		localStorage.setItem('quotaBannerDismissed', Date.now().toString());
		window.dispatchEvent(new CustomEvent('quotaBannerVisibilityChanged', { detail: { visible: false } }));
	}
}

/**
 * Checks if quota banner should be shown (respects 1-hour dismissal)
 */
function shouldShowQuotaBanner() {
	const dismissed = localStorage.getItem('quotaBannerDismissed');
	if (dismissed) {
		const dismissedTime = parseInt(dismissed, 10);
		const oneHour = 3600000; // 1 hour in milliseconds
		if (Date.now() - dismissedTime < oneHour) {
			return false;
		}
		// Clear expired dismissal
		localStorage.removeItem('quotaBannerDismissed');
	}
	return true;
}

// Make quota banner function globally available
window.updateQuotaBanner = updateQuotaBanner;

/**
 * Sets up event listeners for quota banner buttons
 */
function setupQuotaBannerEventListeners() {
	const viewUsageBtn = document.getElementById('quota-banner-view-usage');
	const dismissBtn = document.getElementById('quota-banner-dismiss');
	const bulkDeleteBtn = document.getElementById('quota-banner-bulk-delete');
	
	if (viewUsageBtn) {
		viewUsageBtn.addEventListener('click', () => {
			openUsageStatsModal();
		});
	}
	
	if (dismissBtn) {
		dismissBtn.addEventListener('click', () => {
			dismissQuotaBanner();
		});
	}
	
	if (bulkDeleteBtn) {
		bulkDeleteBtn.addEventListener('click', () => {
			openBulkDeleteModal();
		});
	}
}

// ==========================================================================
// --- BULK DELETE MODAL SYSTEM ---
// ==========================================================================

let bulkDeleteSelectedItems = new Set();
let bulkDeleteCurrentItems = [];

/**
 * Opens the bulk delete modal
 */
function openBulkDeleteModal() {
	const overlay = document.getElementById('bulk-delete-modal-overlay');
	if (!overlay) {
		console.error('Bulk delete modal overlay not found');
		return;
	}
	
	overlay.classList.remove('hidden');
	registerModal('bulk-delete-modal', closeBulkDeleteModal);
	
	// Reset state
	bulkDeleteSelectedItems.clear();
	bulkDeleteCurrentItems = [];
	
	// Hide results section initially
	const resultsSection = document.getElementById('bulk-delete-results');
	if (resultsSection) {
		resultsSection.style.display = 'none';
	}
	
	// Reset filters
	resetBulkDeleteFilters();
	
	// Setup event listeners
	setupBulkDeleteEventListeners();
}

/**
 * Closes the bulk delete modal
 */
function closeBulkDeleteModal() {
	const overlay = document.getElementById('bulk-delete-modal-overlay');
	if (overlay) {
		overlay.classList.add('hidden');
		unregisterModal('bulk-delete-modal');
	}
	
	// Reset state
	bulkDeleteSelectedItems.clear();
	bulkDeleteCurrentItems = [];
}

/**
 * Sets up event listeners for bulk delete modal
 */
function setupBulkDeleteEventListeners() {
	const closeBtn = document.getElementById('bulk-delete-modal-close-btn');
	const applyFilterBtn = document.getElementById('bulk-delete-apply-filter');
	const resetFilterBtn = document.getElementById('bulk-delete-reset-filter');
	const filterTypeSelect = document.getElementById('bulk-delete-filter-type');
	const confirmBtn = document.getElementById('bulk-delete-confirm');
	const selectAllCheckbox = document.getElementById('bulk-delete-select-all');
	const overlay = document.getElementById('bulk-delete-modal-overlay');
	
	// Close button
	if (closeBtn && !closeBtn.hasAttribute('data-listener-added')) {
		closeBtn.addEventListener('click', closeBulkDeleteModal);
		closeBtn.setAttribute('data-listener-added', 'true');
	}
	
	// Overlay click to close
	if (overlay && !overlay.hasAttribute('data-listener-added')) {
		overlay.addEventListener('click', (e) => {
			if (e.target === overlay) {
				closeBulkDeleteModal();
			}
		});
		overlay.setAttribute('data-listener-added', 'true');
	}
	
	// Filter type change - show/hide count/days inputs
	if (filterTypeSelect && !filterTypeSelect.hasAttribute('data-listener-added')) {
		filterTypeSelect.addEventListener('change', handleFilterTypeChange);
		filterTypeSelect.setAttribute('data-listener-added', 'true');
	}
	
	// Apply filter
	if (applyFilterBtn && !applyFilterBtn.hasAttribute('data-listener-added')) {
		applyFilterBtn.addEventListener('click', handleApplyFilter);
		applyFilterBtn.setAttribute('data-listener-added', 'true');
	}
	
	// Reset filter
	if (resetFilterBtn && !resetFilterBtn.hasAttribute('data-listener-added')) {
		resetFilterBtn.addEventListener('click', resetBulkDeleteFilters);
		resetFilterBtn.setAttribute('data-listener-added', 'true');
	}
	
	// Confirm delete
	if (confirmBtn && !confirmBtn.hasAttribute('data-listener-added')) {
		confirmBtn.addEventListener('click', handleBulkDeleteConfirm);
		confirmBtn.setAttribute('data-listener-added', 'true');
	}
	
	// Select all checkbox
	if (selectAllCheckbox && !selectAllCheckbox.hasAttribute('data-listener-added')) {
		selectAllCheckbox.addEventListener('change', selectAllBulkDeleteItems);
		selectAllCheckbox.setAttribute('data-listener-added', 'true');
	}
	
	// Usage stats modal bulk delete button
	const usageStatsBulkDeleteBtn = document.getElementById('usage-stats-bulk-delete');
	if (usageStatsBulkDeleteBtn && !usageStatsBulkDeleteBtn.hasAttribute('data-listener-added')) {
		usageStatsBulkDeleteBtn.addEventListener('click', () => {
			closeUsageStatsModal();
			openBulkDeleteModal();
		});
		usageStatsBulkDeleteBtn.setAttribute('data-listener-added', 'true');
	}
}

/**
 * Handles filter type change - shows/hides count/days inputs
 */
function handleFilterTypeChange() {
	const filterType = document.getElementById('bulk-delete-filter-type').value;
	const countGroup = document.getElementById('bulk-delete-count-group');
	const daysGroup = document.getElementById('bulk-delete-days-group');
	
	if (countGroup) {
		countGroup.style.display = (filterType === 'oldest') ? 'block' : 'none';
	}
	
	if (daysGroup) {
		daysGroup.style.display = (filterType === 'deleted_older_than') ? 'block' : 'none';
	}
}

/**
 * Resets bulk delete filters
 */
function resetBulkDeleteFilters() {
	const itemTypeSelect = document.getElementById('bulk-delete-item-type');
	const filterTypeSelect = document.getElementById('bulk-delete-filter-type');
	const countInput = document.getElementById('bulk-delete-count');
	const daysInput = document.getElementById('bulk-delete-days');
	const resultsSection = document.getElementById('bulk-delete-results');
	
	if (itemTypeSelect) itemTypeSelect.value = 'tasks';
	if (filterTypeSelect) filterTypeSelect.value = 'all';
	if (countInput) countInput.value = '10';
	if (daysInput) daysInput.value = '30';
	if (resultsSection) resultsSection.style.display = 'none';
	
	handleFilterTypeChange();
	bulkDeleteSelectedItems.clear();
	bulkDeleteCurrentItems = [];
}

/**
 * Applies filter and fetches items
 */
async function handleApplyFilter() {
	const itemType = document.getElementById('bulk-delete-item-type').value;
	const filterType = document.getElementById('bulk-delete-filter-type').value;
	const count = parseInt(document.getElementById('bulk-delete-count').value) || 10;
	const days = parseInt(document.getElementById('bulk-delete-days').value) || 30;
	
	try {
		const module = itemType === 'tasks' ? 'tasks' : 'journal';
		const action = itemType === 'tasks' ? 'getBulkDeleteItems' : 'getBulkDeleteItems';
		
		const response = await window.apiFetch({
			module: module,
			action: action,
			item_type: itemType,
			filter_type: filterType,
			count: count,
			days: days
		});
		
		if (response.status === 'success' && response.data) {
			bulkDeleteCurrentItems = response.data.items || [];
			displayBulkDeleteResults();
		} else {
			showToast({ message: response.message || 'Failed to fetch items.', type: 'error' });
		}
	} catch (error) {
		console.error('Error applying filter:', error);
		showToast({ message: 'Failed to fetch items. Please try again.', type: 'error' });
	}
}

/**
 * Displays bulk delete results
 */
function displayBulkDeleteResults() {
	const resultsSection = document.getElementById('bulk-delete-results');
	const resultsList = document.getElementById('bulk-delete-results-list');
	const resultsCount = document.getElementById('bulk-delete-results-count');
	
	if (!resultsSection || !resultsList || !resultsCount) return;
	
	resultsSection.style.display = 'block';
	resultsCount.textContent = `${bulkDeleteCurrentItems.length} items found`;
	
	// Clear previous results
	resultsList.innerHTML = '';
	bulkDeleteSelectedItems.clear();
	updateBulkDeleteUI();
	
	// Render items
	bulkDeleteCurrentItems.forEach(item => {
		const itemDiv = document.createElement('div');
		itemDiv.className = 'bulk-delete-item';
		itemDiv.dataset.itemId = item.id;
		
		const date = item.entry_date || item.created_at || '';
		const dateStr = date ? new Date(date).toLocaleDateString() : '';
		
		itemDiv.innerHTML = `
			<label class="bulk-delete-item-checkbox">
				<input type="checkbox" data-item-id="${item.id}" class="bulk-delete-item-checkbox-input">
				<span class="bulk-delete-item-title">${escapeHtml(item.title)}</span>
				${dateStr ? `<span class="bulk-delete-item-date">${dateStr}</span>` : ''}
			</label>
		`;
		
		resultsList.appendChild(itemDiv);
		
		// Add checkbox listener
		const checkbox = itemDiv.querySelector('.bulk-delete-item-checkbox-input');
		if (checkbox) {
			checkbox.addEventListener('change', (e) => {
				if (e.target.checked) {
					bulkDeleteSelectedItems.add(item.id);
				} else {
					bulkDeleteSelectedItems.delete(item.id);
				}
				updateBulkDeleteUI();
			});
		}
	});
}

/**
 * Updates bulk delete UI (selected count, button state)
 */
function updateBulkDeleteUI() {
	const selectedCount = bulkDeleteSelectedItems.size;
	const confirmBtn = document.getElementById('bulk-delete-confirm');
	const selectedCountSpan = document.getElementById('bulk-delete-selected-count');
	const selectAllCheckbox = document.getElementById('bulk-delete-select-all');
	
	if (confirmBtn) {
		confirmBtn.disabled = selectedCount === 0;
		confirmBtn.textContent = `Delete Selected (${selectedCount})`;
	}
	
	if (selectedCountSpan) {
		selectedCountSpan.textContent = selectedCount;
	}
	
	if (selectAllCheckbox) {
		selectAllCheckbox.checked = selectedCount > 0 && selectedCount === bulkDeleteCurrentItems.length;
		selectAllCheckbox.indeterminate = selectedCount > 0 && selectedCount < bulkDeleteCurrentItems.length;
	}
}

/**
 * Selects/deselects all items
 */
function selectAllBulkDeleteItems(e) {
	const checked = e.target.checked;
	const checkboxes = document.querySelectorAll('.bulk-delete-item-checkbox-input');
	
	bulkDeleteSelectedItems.clear();
	
	checkboxes.forEach(checkbox => {
		checkbox.checked = checked;
		if (checked) {
			bulkDeleteSelectedItems.add(parseInt(checkbox.dataset.itemId));
		}
	});
	
	updateBulkDeleteUI();
}

/**
 * Handles bulk delete confirmation
 */
async function handleBulkDeleteConfirm() {
	const selectedIds = Array.from(bulkDeleteSelectedItems);
	if (selectedIds.length === 0) {
		showToast({ message: 'No items selected.', type: 'info' });
		return;
	}
	
	const itemType = document.getElementById('bulk-delete-item-type').value;
	const confirmed = await showConfirm(
		`Are you sure you want to permanently delete ${selectedIds.length} ${itemType === 'tasks' ? 'task(s)' : 'journal entr(ies)'}? This action cannot be undone.`,
		{ confirmText: 'Delete', cancelText: 'Cancel' }
	);
	
	if (!confirmed) return;
	
	try {
		const module = itemType === 'tasks' ? 'tasks' : 'journal';
		const action = itemType === 'tasks' ? 'bulkDeleteTasks' : 'bulkDeleteJournalEntries';
		const dataKey = itemType === 'tasks' ? 'task_ids' : 'entry_ids';
		
		const response = await window.apiFetch({
			module: module,
			action: action,
			[dataKey]: selectedIds
		});
		
		if (response.status === 'success') {
			showToast({ 
				message: `Successfully deleted ${response.data.deleted_count || selectedIds.length} ${itemType === 'tasks' ? 'task(s)' : 'entr(ies)'}.`, 
				type: 'success' 
			});
			
			// Refresh views
			if (typeof window.updateQuotaBanner === 'function') {
				window.updateQuotaBanner();
			}
			
			if (itemType === 'tasks' && typeof window.fetchAndRenderBoard === 'function') {
				await window.fetchAndRenderBoard();
			} else if (itemType === 'journal_entries' && typeof window.journalView !== 'undefined' && window.journalView) {
				await window.journalView.renderJournalView();
			}
			
			// Close modal
			closeBulkDeleteModal();
		} else {
			showToast({ message: response.message || 'Failed to delete items.', type: 'error' });
		}
	} catch (error) {
		console.error('Error deleting items:', error);
		showToast({ message: 'Failed to delete items. Please try again.', type: 'error' });
	}
}

/**
 * Escapes HTML to prevent XSS
 */
function escapeHtml(text) {
	const div = document.createElement('div');
	div.textContent = text;
	return div.innerHTML;
}

// Make bulk delete functions globally available
window.openBulkDeleteModal = openBulkDeleteModal;

// ==========================================================================
// --- TRUST MANAGEMENT SYSTEM ---
// ==========================================================================

// Modified for Custom Confirmation Modal Integration - Trust Management functions moved from tasks.js
/**
 * Opens the Trust Management modal and loads sharing data
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
async function openTrustManagementModal() {
	const overlay = document.getElementById('trust-management-modal-overlay');
	overlay.classList.remove('hidden');
	
	// Register trust management modal in modal stack
	registerModal('trust-management-modal', closeTrustManagementModal);
	
	// Load trust relationship data
	await loadTrustRelationships();
	
	// Set up event listeners if not already done
	setupTrustManagementEventListeners();
}

/**
 * Closes the Trust Management modal
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
function closeTrustManagementModal() {
	const overlay = document.getElementById('trust-management-modal-overlay');
	overlay.classList.add('hidden');
	// Unregister trust management modal from modal stack
	unregisterModal('trust-management-modal');
}

/**
 * Sets up event listeners for Trust Management modal
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
function setupTrustManagementEventListeners() {
	// Close button
	const closeBtn = document.getElementById('trust-management-close-btn');
	if (closeBtn && !closeBtn.hasAttribute('data-listener-added')) {
		closeBtn.addEventListener('click', closeTrustManagementModal);
		closeBtn.setAttribute('data-listener-added', 'true');
	}
	
	// Tab switching
	const tabButtons = document.querySelectorAll('.trust-tab');
	tabButtons.forEach(button => {
		if (!button.hasAttribute('data-listener-added')) {
			button.addEventListener('click', (e) => {
				const tabName = e.target.getAttribute('data-tab');
				switchTrustTab(tabName);
			});
			button.setAttribute('data-listener-added', 'true');
		}
	});
	
	// Close on overlay click
	const overlay = document.getElementById('trust-management-modal-overlay');
	if (overlay && !overlay.hasAttribute('data-listener-added')) {
		overlay.addEventListener('click', (e) => {
			if (e.target === overlay) {
				closeTrustManagementModal();
			}
		});
		overlay.setAttribute('data-listener-added', 'true');
	}
}

/**
 * Switches between trust management tabs
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
function switchTrustTab(tabName) {
	// Update tab buttons
	document.querySelectorAll('.trust-tab').forEach(tab => {
		tab.classList.remove('active');
	});
	document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
	
	// Update tab content
	document.querySelectorAll('.trust-tab-content').forEach(content => {
		content.classList.remove('active');
	});
	document.getElementById(`trust-tab-${tabName}`).classList.add('active');
}

/**
 * Loads and displays trust relationship data
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
async function loadTrustRelationships() {
	try {
		const response = await window.apiFetch({
			module: 'tasks',
			action: 'getTrustRelationships'
		});
		
		if (response.status === 'success') {
			displayTrustStatistics(response.data.statistics);
			displayOutgoingShares(response.data.outgoing_shares);
			displayIncomingShares(response.data.incoming_shares);
		} else {
			showToast({ message: `Error loading trust data: ${response.message}`, type: 'error' });
		}
	} catch (error) {
		console.error('Error loading trust relationships:', error);
		showToast({ message: 'Failed to load trust relationships', type: 'error' });
	}
}

/**
 * Displays trust relationship statistics
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
function displayTrustStatistics(stats) {
	document.getElementById('tasks-shared-by-me').textContent = stats.tasks_shared_by_me;
	document.getElementById('tasks-shared-with-me').textContent = stats.tasks_shared_with_me;
	document.getElementById('people-i-share-with').textContent = stats.unique_people_i_share_with;
	document.getElementById('ready-for-review-count').textContent = stats.ready_for_review_count;
}

/**
 * Displays outgoing shares (tasks I've shared)
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
function displayOutgoingShares(shares) {
	const container = document.getElementById('outgoing-shares-list');
	
	if (shares.length === 0) {
		container.innerHTML = '<p class="no-shares-message">You haven\'t shared any tasks yet.</p>';
		return;
	}
	
	container.innerHTML = shares.map(share => `
		<div class="share-item" data-task-id="${share.task_id}" data-recipient-id="${share.recipient_id}">
			<div class="share-info">
				<div class="share-task-title">${escapeHtml(share.task_title)}</div>
				<div class="share-details">
					<div class="share-user">
						<svg class="share-user-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
							<circle cx="12" cy="7" r="4"></circle>
						</svg>
						<span>${escapeHtml(share.recipient_username)}</span>
					</div>
					<span class="share-permission ${share.permission}">${share.permission}</span>
					<span class="share-date">Shared ${formatShareDate(share.shared_at)}</span>
					${share.column_name ? `<span class="share-column">in ${escapeHtml(share.column_name)}</span>` : ''}
				</div>
			</div>
			<div class="share-actions">
				${share.ready_for_review ? '<span class="ready-badge">Ready</span>' : ''}
				<button class="share-action-btn revoke" onclick="revokeTaskShare(${share.task_id}, ${share.recipient_id}, '${escapeHtml(share.recipient_username)}')">
					Revoke
				</button>
			</div>
		</div>
	`).join('');
}

/**
 * Displays incoming shares (tasks shared with me)
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
function displayIncomingShares(shares) {
	const container = document.getElementById('incoming-shares-list');
	
	if (shares.length === 0) {
		container.innerHTML = '<p class="no-shares-message">No tasks have been shared with you yet.</p>';
		return;
	}
	
	container.innerHTML = shares.map(share => `
		<div class="share-item" data-task-id="${share.task_id}" data-owner-id="${share.owner_id}">
			<div class="share-info">
				<div class="share-task-title">${escapeHtml(share.task_title)}</div>
				<div class="share-details">
					<div class="share-user">
						<svg class="share-user-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
							<circle cx="12" cy="7" r="4"></circle>
						</svg>
						<span>${escapeHtml(share.owner_username)}</span>
					</div>
					<span class="share-permission ${share.permission}">${share.permission}</span>
					<span class="share-date">Shared ${formatShareDate(share.shared_at)}</span>
				</div>
			</div>
			<div class="share-actions">
				${share.ready_for_review ? '<span class="ready-badge">Ready</span>' : ''}
				<button class="share-action-btn leave" onclick="leaveSharedTask(${share.task_id}, '${escapeHtml(share.owner_username)}')">
					Leave
				</button>
			</div>
		</div>
	`).join('');
}

/**
 * Formats share date for display
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
function formatShareDate(dateString) {
	const date = new Date(dateString);
	const now = new Date();
	const diffTime = Math.abs(now - date);
	const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
	
	if (diffDays === 1) return 'yesterday';
	if (diffDays < 7) return `${diffDays} days ago`;
	if (diffDays < 30) return `${Math.ceil(diffDays / 7)} weeks ago`;
	return date.toLocaleDateString();
}

/**
 * Revokes access to a shared task
 * Modified for Custom Confirmation Modal Integration - Replace browser confirm with custom modal
 */
async function revokeTaskShare(taskId, recipientId, recipientName) {
	// Modified for Custom Confirmation Modal Integration - Replace browser confirm with custom modal
	const confirmed = await showConfirm(`Remove ${recipientName}'s access to this task?`);
	if (!confirmed) {
		return;
	}
	
	try {
		const response = await window.apiFetch({
			module: 'tasks',
			action: 'unshareTask',
			data: {
				task_id: taskId,
				recipient_user_id: recipientId
			}
		});
		
		if (response.status === 'success') {
			showToast({ message: 'Access revoked successfully', type: 'success' });
			await loadTrustRelationships(); // Reload data
			if (typeof fetchAndRenderBoard === 'function') {
				await fetchAndRenderBoard(); // Refresh main board if function exists
			}
		} else {
			showToast({ message: `Error: ${response.message}`, type: 'error' });
		}
	} catch (error) {
		console.error('Error revoking share:', error);
		showToast({ message: 'Failed to revoke access', type: 'error' });
	}
}

/**
 * Leaves a shared task (removes self as recipient)
 * Modified for Custom Confirmation Modal Integration - Replace browser confirm with custom modal
 */
async function leaveSharedTask(taskId, ownerName) {
	// Modified for Custom Confirmation Modal Integration - Replace browser confirm with custom modal
	const confirmed = await showConfirm(`Stop receiving updates for this task from ${ownerName}?`);
	if (!confirmed) {
		return;
	}
	
	try {
		const response = await window.apiFetch({
			module: 'tasks',
			action: 'leaveSharedTask',
			data: {
				task_id: taskId
			}
		});
		
		if (response.status === 'success') {
			showToast({ message: 'Successfully left shared task', type: 'success' });
			await loadTrustRelationships(); // Reload data
			if (typeof fetchAndRenderBoard === 'function') {
				await fetchAndRenderBoard(); // Refresh main board if function exists
			}
		} else {
			showToast({ message: `Error: ${response.message}`, type: 'error' });
		}
	} catch (error) {
		console.error('Error leaving shared task:', error);
		showToast({ message: 'Failed to leave shared task', type: 'error' });
	}
}

/**
 * Escapes HTML to prevent XSS
 * Modified for Custom Confirmation Modal Integration - Moved from tasks.js to app.js
 */
function escapeHtml(text) {
	const div = document.createElement('div');
	div.textContent = text;
	return div.innerHTML;
}

// Modified for Custom Confirmation Modal Integration - Make Trust Management functions globally available
window.openTrustManagementModal = openTrustManagementModal;
window.closeTrustManagementModal = closeTrustManagementModal;
window.revokeTaskShare = revokeTaskShare;
window.leaveSharedTask = leaveSharedTask;

/**
 * Play a subtle completion sound using Web Audio API
 * No external files needed - generates audio programmatically
 */
function playCompletionSound() {
	try {
		// Create audio context (reuse existing one if available)
		const audioContext = window.audioContext || new (window.AudioContext || window.webkitAudioContext)();
		window.audioContext = audioContext;
		
		// Resume context if it's suspended (required by some browsers)
		if (audioContext.state === 'suspended') {
			audioContext.resume();
		}
		
		// Create a subtle, pleasant completion chime
		// Two-tone chime: higher note followed by lower note
		const now = audioContext.currentTime;
		
		// First tone (higher, celebratory)
		const oscillator1 = audioContext.createOscillator();
		const gain1 = audioContext.createGain();
		
		oscillator1.connect(gain1);
		gain1.connect(audioContext.destination);
		
		oscillator1.frequency.setValueAtTime(800, now); // Pleasant high frequency
		oscillator1.type = 'sine'; // Smooth sine wave
		
		// Envelope for first tone - quick attack, gentle decay
		gain1.gain.setValueAtTime(0, now);
		gain1.gain.linearRampToValueAtTime(0.15, now + 0.01); // Quick attack
		gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.2); // Gentle decay
		
		oscillator1.start(now);
		oscillator1.stop(now + 0.2);
		
		// Second tone (lower, satisfying resolution)
		const oscillator2 = audioContext.createOscillator();
		const gain2 = audioContext.createGain();
		
		oscillator2.connect(gain2);
		gain2.connect(audioContext.destination);
		
		oscillator2.frequency.setValueAtTime(600, now + 0.1); // Slightly lower frequency
		oscillator2.type = 'sine';
		
		// Envelope for second tone
		gain2.gain.setValueAtTime(0, now + 0.1);
		gain2.gain.linearRampToValueAtTime(0.12, now + 0.11);
		gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
		
		oscillator2.start(now + 0.1);
		oscillator2.stop(now + 0.4);
		
	} catch (error) {
		// Silently fail if Web Audio API is not supported or user interaction required
		console.log('Completion sound not available:', error.message);
	}
}

// Make completion sound functions globally available
window.playCompletionSound = playCompletionSound;
window.isCompletionSoundEnabled = isCompletionSoundEnabled;
window.updateSoundSelectorUI = updateSoundSelectorUI;

/**
 * DEBUG: Function to check task classifications - call from browser console
 */
window.debugTaskClassifications = function() {
	const tasks = document.querySelectorAll('.task-card');
	console.log('=== TASK CLASSIFICATION DEBUG ===');
	tasks.forEach((task, index) => {
		const taskId = task.dataset.taskId;
		const classification = task.dataset.classification;
		const classes = Array.from(task.classList).filter(c => c.startsWith('classification-'));
		const statusBand = task.querySelector('.task-status-band');
		const computedStyle = statusBand ? window.getComputedStyle(statusBand) : null;
		
		console.log(`Task ${index + 1}:`, {
			taskId,
			classification,
			classes,
			statusBandExists: !!statusBand,
			backgroundColor: computedStyle ? computedStyle.backgroundColor : 'N/A',
			background: computedStyle ? computedStyle.background : 'N/A'
		});
	});
	console.log('=== END DEBUG ===');
};

/**
 * Adjust global font size
 */
function adjustFontSize(action) {
	const currentSize = parseInt(localStorage.getItem('global_font_size') || '100');
	let newSize = currentSize;
	
	switch (action) {
		case 'smaller':
			newSize = Math.max(80, currentSize - 10); // Minimum 80%
			break;
		case 'larger':
			newSize = Math.min(150, currentSize + 10); // Maximum 150%
			break;
		case 'reset':
		default:
			newSize = 100; // Default 100%
			break;
	}
	
	// Apply font size
	applyFontSize(newSize);
	
	// Save preference
	saveFontSizePreference(newSize);
	
	// Update UI
	updateFontSizeUI(newSize);
}

/**
 * Apply font size to the document
 */
function applyFontSize(size) {
	document.documentElement.style.fontSize = size + '%';
}

/**
 * Load font size preference and apply it
 */
function loadFontSizePreference() {
	const savedSize = parseInt(localStorage.getItem('global_font_size') || '100');
	applyFontSize(savedSize);
	updateFontSizeUI(savedSize);
}

/**
 * Save font size preference to localStorage and backend
 */
async function saveFontSizePreference(size) {
	// Save to localStorage for immediate access
	localStorage.setItem('global_font_size', size.toString());
	
	// Save to backend for persistence
	try {
		await saveUserPreference('global_font_size', size);
	} catch (error) {
		console.error('Error saving font size preference:', error);
	}
}

/**
 * Update font size UI buttons
 */
function updateFontSizeUI(size) {
	const fontSmallerBtn = document.getElementById('font-smaller');
	const fontResetBtn = document.getElementById('font-reset');
	const fontLargerBtn = document.getElementById('font-larger');
	
	if (fontSmallerBtn && fontResetBtn && fontLargerBtn) {
		// Remove active class from all buttons
		fontSmallerBtn.classList.remove('active');
		fontResetBtn.classList.remove('active');
		fontLargerBtn.classList.remove('active');
		
		// Add active class to appropriate button
		if (size === 100) {
			fontResetBtn.classList.add('active');
		} else if (size < 100) {
			fontSmallerBtn.classList.add('active');
		} else {
			fontLargerBtn.classList.add('active');
		}
	}
}

// Make font size functions globally available
window.applyFontSize = applyFontSize;
window.updateFontSizeUI = updateFontSizeUI;

/**
 * Initializes the user info popover event listeners.
 */
function initUserInfoPopover() {
	const closeBtn = document.getElementById('btn-close-user-info');
	if (closeBtn) {
		closeBtn.addEventListener('click', closeUserInfoPopover);
	}
}

/**
 * Debug function to check DEVMODE footer styling
 */
function debugDevModeFooter() {
	const footer = document.getElementById('app-footer');
	if (!footer) {
		console.log('Footer element not found');
		return;
	}
	
	console.log('Footer element found:', footer);
	console.log('Footer classes:', footer.className);
	console.log('Footer data-devmode:', footer.getAttribute('data-devmode'));
	console.log('Footer has dev-mode class:', footer.classList.contains('dev-mode'));
	
	// Check if DEVMODE is defined in JavaScript
	console.log('window.Signal_Config.DEVMODE:', window.Signal_Config?.DEVMODE);
	console.log('window.DEVMODE:', window.DEVMODE);
	console.log('DEVMODE constant:', typeof DEVMODE !== 'undefined' ? DEVMODE : 'undefined');
}

// ==========================================================================
// --- ACCENT COLOR CUSTOMIZATION ---
// ==========================================================================

/**
 * Default preset colors that work well across all themes
 */
const ACCENT_PRESETS = {
	green: '#22c55e',
	blue: '#3b82f6',
	purple: '#8b5cf6',
	amber: '#f59e0b'
};

const DEFAULT_ACCENT = '#22c55e';

let currentAccentColor = DEFAULT_ACCENT;
let tempAccentColor = DEFAULT_ACCENT;

/**
 * Initializes the accent color picker modal and its controls
 */
function initAccentColorPicker() {
	const accentBtn = document.getElementById('btn-accent-color');
	const modal = document.getElementById('accent-color-modal');
	const closeBtn = document.getElementById('btn-close-accent-modal');
	const applyBtn = document.getElementById('btn-apply-accent');
	const resetBtn = document.getElementById('btn-reset-accent');
	const customPicker = document.getElementById('custom-accent-picker');
	const presetBtns = document.querySelectorAll('.preset-color-btn');
	const preview = document.querySelector('.accent-color-preview');
	
	if (!accentBtn || !modal) {
		console.warn('Accent color picker elements not found');
		return;
	}
	
	// Load saved accent color asynchronously - don't await to avoid blocking initialization
	loadAccentColorPreference().catch(err => {
		console.warn('Error loading accent color, using default:', err);
		applyAccentColorToUI(DEFAULT_ACCENT);
	});
	
	// Open modal
	accentBtn.addEventListener('click', () => {
		tempAccentColor = currentAccentColor;
		updateAccentPreview(tempAccentColor);
		updatePresetSelection(tempAccentColor);
		customPicker.value = tempAccentColor;
		modal.classList.remove('hidden');
	});
	
	// Close modal
	const closeModal = () => {
		modal.classList.add('hidden');
		// Restore current color if not applied
		applyAccentColorToUI(currentAccentColor);
	};
	
	closeBtn?.addEventListener('click', closeModal);
	modal.addEventListener('click', (e) => {
		if (e.target === modal) closeModal();
	});
	
	// Preset color selection
	presetBtns.forEach(btn => {
		btn.addEventListener('click', () => {
			const color = btn.dataset.color;
			tempAccentColor = color;
			customPicker.value = color;
			updateAccentPreview(color);
			updatePresetSelection(color);
			applyAccentColorToUI(color);
		});
	});
	
	// Custom color picker
	customPicker?.addEventListener('input', (e) => {
		tempAccentColor = e.target.value;
		updateAccentPreview(tempAccentColor);
		updatePresetSelection(tempAccentColor);
		applyAccentColorToUI(tempAccentColor);
	});
	
	// Apply button
	applyBtn?.addEventListener('click', async () => {
		currentAccentColor = tempAccentColor;
		applyAccentColorToUI(currentAccentColor);
		await saveAccentColorPreference(currentAccentColor);
		modal.classList.add('hidden');
		showToast({ message: 'Accent color applied successfully', type: 'success' });
	});
	
	// Reset button
	resetBtn?.addEventListener('click', async () => {
		tempAccentColor = DEFAULT_ACCENT;
		currentAccentColor = DEFAULT_ACCENT;
		customPicker.value = DEFAULT_ACCENT;
		updateAccentPreview(DEFAULT_ACCENT);
		updatePresetSelection(DEFAULT_ACCENT);
		applyAccentColorToUI(DEFAULT_ACCENT);
		// Save the reset immediately
		await saveAccentColorPreference(DEFAULT_ACCENT);
		showToast({ message: 'Accent color reset to default', type: 'success' });
	});
}

/**
 * Updates the preview elements with the selected color
 */
function updateAccentPreview(color) {
	const previewBtn = document.querySelector('.preview-btn');
	const previewIcon = document.querySelector('.preview-icon');
	const settingsPreview = document.querySelector('.accent-color-preview');
	
	if (previewBtn) {
		previewBtn.style.background = color;
	}
	if (previewIcon) {
		previewIcon.style.color = color;
	}
	if (settingsPreview) {
		settingsPreview.style.backgroundColor = color;
	}
}

/**
 * Updates the selected state of preset buttons
 */
function updatePresetSelection(color) {
	const presetBtns = document.querySelectorAll('.preset-color-btn');
	presetBtns.forEach(btn => {
		if (btn.dataset.color === color) {
			btn.classList.add('selected');
		} else {
			btn.classList.remove('selected');
		}
	});
}

/**
 * Applies the accent color to the UI by updating CSS custom properties
 */
function applyAccentColorToUI(color) {
	// Set the primary accent color with !important to override theme-specific values
	document.documentElement.style.setProperty('--accent-color', color, 'important');
	document.documentElement.style.setProperty('--accent-color-secondary', adjustBrightness(color, -10), 'important');
	
	// Generate variations for gradients and hover states
	const { lighter, darker } = generateColorVariations(color);
	document.documentElement.style.setProperty('--accent-gradient', `linear-gradient(135deg, ${color}, ${darker})`, 'important');
	document.documentElement.style.setProperty('--accent-gradient-light', `linear-gradient(135deg, ${lighter}, ${color})`, 'important');
	document.documentElement.style.setProperty('--accent-gradient-hover', `linear-gradient(135deg, ${darker}, ${adjustBrightness(darker, -15)})`, 'important');
	
	// Also apply to body.light-mode to override theme-specific CSS
	document.body.style.setProperty('--accent-color', color, 'important');
	document.body.style.setProperty('--accent-gradient', `linear-gradient(135deg, ${color}, ${darker})`, 'important');
	document.body.style.setProperty('--accent-gradient-light', `linear-gradient(135deg, ${lighter}, ${color})`, 'important');
	document.body.style.setProperty('--accent-gradient-hover', `linear-gradient(135deg, ${darker}, ${adjustBrightness(darker, -15)})`, 'important');
	
	// Update button backgrounds and other accent-dependent styles
	document.documentElement.style.setProperty('--btn-hover-bg', `${color}1a`, 'important'); // 10% opacity
	document.documentElement.style.setProperty('--btn-success-bg', color, 'important');
	document.documentElement.style.setProperty('--btn-success-hover-bg', darker, 'important');
	document.documentElement.style.setProperty('--toast-success-bg', color, 'important');
	
	// Also apply to body for light mode override
	document.body.style.setProperty('--btn-hover-bg', `${color}1a`, 'important');
	document.body.style.setProperty('--btn-success-bg', color, 'important');
	document.body.style.setProperty('--btn-success-hover-bg', darker, 'important');
	document.body.style.setProperty('--toast-success-bg', color, 'important');
	
	// Update settings preview
	const settingsPreview = document.querySelector('.accent-color-preview');
	if (settingsPreview) {
		settingsPreview.style.backgroundColor = color;
	}
	
	// Calculate and apply appropriate text color for settings buttons
	const textColor = calculateTextColor(color);
	document.documentElement.style.setProperty('--accent-text-color', textColor, 'important');
	
	// Update all active settings buttons with the calculated text color
	updateSettingsButtonTextColors(textColor);
}

/**
 * Removes the inline accent overrides written by applyAccentColorToUI().
 *
 * Those are set as inline !important on both documentElement and body, so they
 * survive a theme change. The Nook themes (Hearth/Garden/Paper) carry their own
 * signature accent in CSS, and it can only win if these are cleared first --
 * simply not reapplying them would leave the previous accent in place.
 * Keep this list in sync with applyAccentColorToUI above.
 */
function clearAccentOverrides() {
	const accentVars = [
		'--accent-color',
		'--accent-color-secondary',
		'--accent-gradient',
		'--accent-gradient-light',
		'--accent-gradient-hover',
		'--btn-hover-bg',
		'--btn-success-bg',
		'--btn-success-hover-bg',
		'--toast-success-bg',
		'--accent-text-color'
	];

	accentVars.forEach(name => {
		document.documentElement.style.removeProperty(name);
		document.body.style.removeProperty(name);
	});

	// Let the settings preview fall back to whatever the theme defines.
	const settingsPreview = document.querySelector('.accent-color-preview');
	if (settingsPreview) {
		settingsPreview.style.backgroundColor = '';
	}
}

/**
 * Updates all active settings buttons with the calculated text color
 */
function updateSettingsButtonTextColors(textColor) {
	// Update theme buttons
	const themeButtons = document.querySelectorAll('.theme-btn.active');
	themeButtons.forEach(btn => {
		btn.style.color = textColor;
	});
	
	// Update font size buttons
	const fontButtons = document.querySelectorAll('.font-btn.active');
	fontButtons.forEach(btn => {
		btn.style.color = textColor;
	});
	
	// Update sound buttons (also covers date toggle and mission focus buttons)
	const soundButtons = document.querySelectorAll('.sound-btn.active');
	soundButtons.forEach(btn => {
		btn.style.color = textColor;
	});
	
	// Tab buttons now use pure CSS with --accent-color for active state
	// No need to update them here - let CSS handle it
}

/**
 * Generates lighter and darker variations of a color
 */
function generateColorVariations(hex) {
	const lighter = adjustBrightness(hex, 20);
	const darker = adjustBrightness(hex, -15);
	return { lighter, darker };
}

/**
 * Adjusts the brightness of a hex color
 */
function adjustBrightness(hex, percent) {
	// Remove # if present
	hex = hex.replace('#', '');
	
	// Convert to RGB
	let r = parseInt(hex.substring(0, 2), 16);
	let g = parseInt(hex.substring(2, 4), 16);
	let b = parseInt(hex.substring(4, 6), 16);
	
	// Adjust brightness
	r = Math.max(0, Math.min(255, r + (r * percent / 100)));
	g = Math.max(0, Math.min(255, g + (g * percent / 100)));
	b = Math.max(0, Math.min(255, b + (b * percent / 100)));
	
	// Convert back to hex
	const rr = Math.round(r).toString(16).padStart(2, '0');
	const gg = Math.round(g).toString(16).padStart(2, '0');
	const bb = Math.round(b).toString(16).padStart(2, '0');
	
	return `#${rr}${gg}${bb}`;
}

/**
 * Loads accent color preference from backend
 */
async function loadAccentColorPreference() {
	try {
		// First apply localStorage for immediate display (if available)
		const localColor = localStorage.getItem('accent_color');
		if (localColor) {
			currentAccentColor = localColor;
			applyAccentColorToUI(localColor);
		}
		
		// Then fetch from backend to sync with database
		const response = await window.apiFetch({
			module: 'users',
			action: 'getUserPreferences'
		});
		
		if (response?.status === 'success' && response.data?.accent_color) {
			// Backend has a saved color - use it and sync localStorage
			const savedColor = response.data.accent_color;
			if (savedColor !== localColor) {
				// Backend color differs from localStorage - update both
				currentAccentColor = savedColor;
				applyAccentColorToUI(savedColor);
				localStorage.setItem('accent_color', savedColor);
			}
		} else if (!localColor) {
			// No backend color and no localStorage - use default
			currentAccentColor = DEFAULT_ACCENT;
			applyAccentColorToUI(DEFAULT_ACCENT);
			localStorage.setItem('accent_color', DEFAULT_ACCENT);
		}
	} catch (error) {
		console.warn('Could not load accent color preference, using default:', error);
		// Fall back to default - don't let this break the app
		const localColor = localStorage.getItem('accent_color');
		if (!localColor) {
			currentAccentColor = DEFAULT_ACCENT;
			applyAccentColorToUI(DEFAULT_ACCENT);
		}
	}
}

/**
 * Saves accent color preference to backend
 */
async function saveAccentColorPreference(color) {
	try {
		// Save to localStorage immediately
		localStorage.setItem('accent_color', color);
		
		// Save to backend using existing saveUserPreference function
		await saveUserPreference('accent_color', color);
	} catch (error) {
		console.error('Failed to save accent color preference:', error);
		showToast({ message: 'Failed to save accent color', type: 'error' });
	}
}

/**
 * Opens the User Guide modal
 */
function openUserGuideModal() {
	const modal = document.getElementById('user-guide-modal');
	if (!modal) {
		console.error('User Guide modal not found');
		return;
	}
	
	modal.classList.remove('hidden');
	
	// Register User Guide modal in modal stack
	registerModal('user-guide-modal', closeUserGuideModal);
	
	// Initialize accordion functionality
	initUserGuideAccordion();
}

/**
 * Closes the User Guide modal
 */
function closeUserGuideModal() {
	const modal = document.getElementById('user-guide-modal');
	if (modal) {
		modal.classList.add('hidden');
		// Unregister User Guide modal from modal stack
		unregisterModal('user-guide-modal');
	}
}

/**
 * Initializes accordion functionality for the User Guide
 */
function initUserGuideAccordion() {
	const accordionItems = document.querySelectorAll('#user-guide-modal .accordion-item');
	
	accordionItems.forEach(item => {
		const header = item.querySelector('.accordion-header');
		if (header && !header.hasAttribute('data-listener-added')) {
			header.addEventListener('click', () => {
				// Close other items
				accordionItems.forEach(otherItem => {
					if (otherItem !== item) {
						otherItem.classList.remove('active');
					}
				});
				
				// Toggle current item
				item.classList.toggle('active');
			});
			header.setAttribute('data-listener-added', 'true');
		}
	});
}

/**
 * Sets up User Guide modal event listeners
 */
function setupUserGuideEventListeners() {
	// Open button
	const openBtn = document.getElementById('btn-user-guide');
	if (openBtn && !openBtn.hasAttribute('data-listener-added')) {
		openBtn.addEventListener('click', openUserGuideModal);
		openBtn.setAttribute('data-listener-added', 'true');
	}
	
	// Close button
	const closeBtn = document.getElementById('btn-close-user-guide');
	if (closeBtn && !closeBtn.hasAttribute('data-listener-added')) {
		closeBtn.addEventListener('click', closeUserGuideModal);
		closeBtn.setAttribute('data-listener-added', 'true');
	}
	
	// Close on overlay click
	const modal = document.getElementById('user-guide-modal');
	if (modal && !modal.hasAttribute('data-listener-added')) {
		modal.addEventListener('click', (e) => {
			if (e.target === modal) {
				closeUserGuideModal();
			}
		});
		modal.setAttribute('data-listener-added', 'true');
	}
}

// Make modal management functions globally available
window.registerModal = registerModal;
window.unregisterModal = unregisterModal;
window.showConfirm = showConfirm;