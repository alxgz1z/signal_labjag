/**
 * Journal View JavaScript
 * 
 * Handles the journal view functionality with horizontal date columns,
 * entry CRUD operations, and mobile-optimized navigation.
 * 
 * @version 8.6 Nosara
 */

class JournalView {
    constructor() {
        // Initialize to today at noon LOCAL time to avoid timezone issues (following old code pattern)
        const today = new Date();
        today.setHours(12, 0, 0, 0);
        this.currentDate = today;
        
        // REFACTORED: Cleaner state management
        this.dayCount = 3; // Number of days to display: 1, 3, or 5
        // Filter mode controls what dates are shown:
        // 'all' = show all days (including weekends)
        // 'weekdays' = skip weekends
        // 'notes-only' = show only dates with entries (overrides weekday filter)
        this.filterMode = 'all';
        
        this.entries = new Map(); // date -> entries array
        this.isLoading = false;
        this.isMobile = window.innerWidth < 768; // Mobile breakpoint
        
        // Setup event listeners first (doesn't need async)
        this.setupEventListeners();
        this.setupResponsiveHandling();
        this.setupHeaderControls();
        
        // Load preferences and render (this is async, so it happens after constructor completes)
        this.init();
    }
    
    /**
     * Sets up header control event listeners
     */
    setupHeaderControls() {
        // Handle journal menu button click (toggle behavior)
        document.addEventListener('click', (e) => {
            if (e.target.matches('#btn-journal-menu') || e.target.closest('#btn-journal-menu')) {
                const isOpen = !!document.getElementById('journal-menu-popover');
                if (isOpen) {
                    this.closeJournalMenu();
                } else {
                    this.showJournalMenu();
                }
            }
        });
        
        // Close journal menu when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('#btn-journal-menu') && !e.target.closest('#journal-menu-popover')) {
                this.closeJournalMenu();
            }
        });

        // Close on Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeJournalMenu();
            }
        });
    }
    
    /**
     * Shows the journal options popover menu
     */
    showJournalMenu() {
        // Close any existing menu first
        this.closeJournalMenu();
        
        const menuButton = document.querySelector('#btn-journal-menu');
        if (!menuButton) return;
        
        const menu = document.createElement('div');
        menu.id = 'journal-menu-popover';
        menu.className = 'journal-menu-popover';
        
        // Create menu items
        const menuItems = [];
        
        // Add filter mode toggles - they're mutually exclusive
        menuItems.push({
            id: 'journal-filter-all',
            icon: '∴',
            label: 'Show All Days',
            action: () => { this.filterMode = 'all'; this.saveAndRender(); },
            active: this.filterMode === 'all',
            isToggle: false
        });
        
        menuItems.push({
            id: 'journal-filter-weekdays',
            icon: '⊗',
            label: 'Weekdays Only',
            action: () => { this.filterMode = 'weekdays'; this.saveAndRender(); },
            active: this.filterMode === 'weekdays',
            isToggle: false
        });
        
        menuItems.push({
            id: 'journal-filter-notes',
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><g transform="translate(12, 14) rotate(45)"><rect x="-1" y="0" width="2" height="8" fill="currentColor"/><polygon points="0,-1.5 -0.6,0 0.6,0" fill="currentColor"/><circle cx="0" cy="9" r="1" fill="currentColor" opacity="0.7"/></g></svg>`,
            label: 'Only Days with Notes',
            action: () => { this.filterMode = 'notes-only'; this.saveAndRender(); },
            active: this.filterMode === 'notes-only',
            isToggle: false
        });
        
        // Add view size options
        menuItems.push({
            id: 'journal-view-1d',
            icon: '1',
            label: '1 Day View',
            action: () => this.setDayCount(1),
            active: this.dayCount === 1
        });
        
        // Only add 3D and 5D options on desktop
        if (!this.isMobile) {
            menuItems.push(
                {
                    id: 'journal-view-3d',
                    icon: '3',
                    label: '3 Day View',
                    action: () => this.setDayCount(3),
                    active: this.dayCount === 3
                },
                {
                    id: 'journal-view-5d',
                    icon: '5',
                    label: '5 Day View',
                    action: () => this.setDayCount(5),
                    active: this.dayCount === 5
                }
            );
        }
        
        // Add navigation options
        menuItems.push(
            {
                id: 'journal-nav-prev-week',
                icon: '‹‹',
                label: 'Previous Week',
                action: () => {
                    this.closeJournalMenu();
                    this.navigateDate('prev-multi');
                },
                active: false
            },
            {
                id: 'journal-nav-next-week',
                icon: '››',
                label: 'Next Week',
                action: () => {
                    this.closeJournalMenu();
                    this.navigateDate('next-multi');
                },
                active: false
            }
        );
        
        // Add jump to today option
        menuItems.push({
            id: 'journal-jump-today',
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
            label: 'Jump to Today',
            action: () => {
                this.closeJournalMenu();
                this.jumpToToday();
            },
            active: false
        });
        
        // Add date jump option
        menuItems.push({
            id: 'journal-date-jump',
            icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><circle cx="12" cy="16" r="2"/><path d="M12 12v4"/></svg>`,
            label: 'Jump to Date',
            action: () => {
                this.closeJournalMenu();
                this.showDateJumpModal();
            },
            active: false
        });
        
        const menuHTML = menuItems.map(item => {
            return `
                <button class="journal-menu-item ${item.active ? 'active' : ''}" data-action="${item.id}">
                    <span class="journal-menu-icon">${item.icon}</span>
                    <span class="journal-menu-label">${item.label}</span>
                </button>
            `;
        }).join('');
        
        menu.innerHTML = menuHTML;
        
        // Position the menu centered below the footer
        const buttonRect = menuButton.getBoundingClientRect();
        const menuWidth = 180;
        const menuHeight = menuItems.length * 40 + 16; // Approximate height
        
        // Center horizontally relative to the button
        let left = buttonRect.left + (buttonRect.width - menuWidth) / 2;
        let top = buttonRect.bottom + 8;
        
        // Adjust if menu would go off screen
        if (left < 8) left = 8;
        if (left + menuWidth > window.innerWidth - 8) {
            left = window.innerWidth - menuWidth - 8;
        }
        if (top + menuHeight > window.innerHeight - 8) {
            top = buttonRect.top - menuHeight - 8;
        }
        
        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;
        
        document.body.appendChild(menu);
        
        // Add event listeners for menu items
        menu.addEventListener('click', (e) => {
            const button = e.target.closest('.journal-menu-item');
            if (!button) return;
            
            const actionId = button.dataset.action;
            const item = menuItems.find(i => i.id === actionId);
            if (item) {
                item.action();
            }
        });
        
        // Add event listener for toggle switches
        menu.addEventListener('change', (e) => {
            if (e.target.matches('[data-filter="showWeekends"]')) {
                this.hideWeekends = e.target.checked;
                this.savePreferences();
                this.renderJournalView();
            }
        }, true); // Use capture phase for better event detection
        
        // Show menu with animation
        setTimeout(() => {
            menu.classList.add('visible');
        }, 10);
        
        this.journalMenu = menu;
    }
    
    /**
     * Closes the journal options popover menu
     */
    closeJournalMenu() {
        if (this.journalMenu) {
            this.journalMenu.remove();
            this.journalMenu = null;
        }
    }
    
    /**
     * Shows a modal for jumping to a specific date
     */
    showDateJumpModal() {
        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.innerHTML = `
            <div id="journal-date-jump-modal-container">
                <div class="journal-date-jump-modal-header">
                    <h4>Jump to Date</h4>
                    <button class="modal-close-btn btn-icon btn-close">&times;</button>
                </div>
                <div class="journal-date-jump-modal-body">
                    <div class="date-jump-options">
                        <h6>Select Date</h6>
                        <p class="jump-instruction">Choose a date to jump to in your journal:</p>
                        
                        <div class="date-picker-section">
                            <label for="jump-date-picker" class="date-picker-label">Target Date</label>
                            <input type="date" id="jump-date-picker" class="form-control date-input">
                            <button class="btn btn-primary" id="jump-to-date-btn">Jump to Date</button>
                        </div>
                    </div>
                </div>
                <div class="journal-date-jump-modal-footer">
                    <button class="btn btn-secondary" id="cancel-jump-btn">Cancel</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        setTimeout(() => {
            modal.classList.add('visible');
            const datePicker = modal.querySelector('#jump-date-picker');
            if (datePicker) {
                datePicker.focus();
            }
        }, 10);
        
        // Set up event listeners
        const closeModal = () => {
            modal.remove();
        };
        
        const jumpToDate = async (targetDate) => {
            if (targetDate) {
                // Set the current date to the target date
                const targetDateObj = new Date(targetDate + 'T12:00:00');
                this.currentDate = targetDateObj;
                
                // Re-render the journal view
                await this.renderJournalView();
                closeModal();
                
                showToast({ message: `Jumped to ${targetDate}`, type: 'success' });
            }
        };
        
        // Date picker
        const datePicker = modal.querySelector('#jump-date-picker');
        const jumpToDateBtn = modal.querySelector('#jump-to-date-btn');
        
        // Set current date as default
        const today = new Date();
        today.setHours(12, 0, 0, 0);
        datePicker.max = today.toISOString().split('T')[0];
        datePicker.value = this.currentDate.toISOString().split('T')[0];
        
        jumpToDateBtn.addEventListener('click', async () => {
            const selectedDate = datePicker.value;
            if (selectedDate) {
                await jumpToDate(selectedDate);
            }
        });
        
        // Add keyboard support
        datePicker.addEventListener('keydown', async (e) => {
            if (e.key === 'Enter') {
                const selectedDate = datePicker.value;
                if (selectedDate) {
                    await jumpToDate(selectedDate);
                }
            }
        });
        
        // Close modal handlers
        modal.querySelector('.modal-close-btn').addEventListener('click', closeModal);
        modal.querySelector('#cancel-jump-btn').addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });
        
        // Register modal for ESC key handling
        window.registerModal('journal-date-jump-modal', closeModal);
    }
    
    /**
     * Sets up responsive handling for mobile vs desktop view modes
     */
    setupResponsiveHandling() {
        // Handle window resize
        window.addEventListener('resize', () => {
            const wasMobile = this.isMobile;
            this.isMobile = window.innerWidth < 768;
            
            // If mobile state changed, update view mode and re-render
            if (wasMobile !== this.isMobile) {
                this.updateViewModeForScreenSize();
                this.renderJournalView();
            } else {
                // On desktop, just adjust column heights without re-rendering
                // (renderJournalView already calls adjustJournalColumnHeights)
                if (window.innerWidth > 768) {
                    this.adjustJournalColumnHeightsDebounced(150);
                }
            }
        });
        
        // Set initial view mode based on screen size
        this.updateViewModeForScreenSize();
    }
    
    /**
     * Updates view mode based on current screen size
     */
    updateViewModeForScreenSize() {
        if (this.isMobile) {
            // Force single-day view on mobile
            this.viewMode = '1-day';
        } else {
            // On desktop, use saved preference or default to 3-day
            // This will be handled by loadPreferences()
        }
    }
    
    async init() {
        await this.loadPreferences();
        this.renderJournalView();
    }
    
    async loadPreferences() {
        try {
            const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
            const response = await fetch('/api/api.php?module=journal&action=getPreferences', {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken
                },
                credentials: 'include'
            });
            const result = await response.json();
            
            if (result.status === 'success' && result.data) {
                // Load day count preference (convert 'view_mode' to dayCount)
                const viewMode = result.data.view_mode || '3-day';
                const dayCountMap = { '1-day': 1, '3-day': 3, '5-day': 5 };
                this.dayCount = dayCountMap[viewMode] || 3;
                
                // On mobile, force 1-day view
                if (this.isMobile) {
                    this.dayCount = 1;
                }
                
                // Load filter mode
                const hideWeekends = Boolean(result.data.hide_weekends);
                const showOnlyWithNotes = Boolean(result.data.show_only_with_notes);
                
                if (showOnlyWithNotes) {
                    this.filterMode = 'notes-only';
                } else if (hideWeekends) {
                    this.filterMode = 'weekdays';
                } else {
                    this.filterMode = 'all';
                }
            } else {
                // Use defaults on error, respecting mobile constraint
                this.dayCount = this.isMobile ? 1 : 3;
                this.filterMode = 'all';
            }
        } catch (error) {
            console.error('Failed to load journal preferences:', error);
            // Use defaults on error, respecting mobile constraint
            this.dayCount = this.isMobile ? 1 : 3;
            this.filterMode = 'all';
        }
    }
    
    setupEventListeners() {
        // Note: View mode and navigation buttons moved to footer popover
        document.addEventListener('click', (e) => {
            // Column navigation buttons
            if (e.target.matches('.journal-nav-btn')) {
                const direction = e.target.dataset.direction;
                this.navigateDate(direction);
            }
            
            // Entry menu toggle
            if (e.target.matches('.journal-entry-menu') || e.target.closest('.journal-entry-menu')) {
                e.stopPropagation();
                const menuButton = e.target.closest('.journal-entry-menu') || e.target;
                const entryCard = menuButton.closest('.journal-entry-card');
                
                // Use the same strategy as tasks view - create new element and append to body
                this.showJournalActionsMenu(menuButton);
                return;
            }
            
            // Classification band click (same pattern as tasks)
            if (e.target.matches('.journal-entry-status-band')) {
                const entryCard = e.target.closest('.journal-entry-card');
                this.showClassificationPopover(entryCard);
                return;
            }
            
            // Close journal menus when clicking outside (same pattern as tasks)
            if (!e.target.closest('.journal-entry-menu') && !e.target.closest('.journal-actions-menu')) {
                this.closeAllJournalActionMenus();
            }
            
            // Close classification popover when clicking outside
            if (!e.target.closest('#journal-classification-popover') && !e.target.closest('.journal-entry-status-band')) {
                this.closeClassificationPopover();
            }
            
            // Collapse expanded footers when clicking outside
            if (!e.target.closest('.journal-column-footer')) {
                document.querySelectorAll('.journal-column-footer.expanded').forEach(footer => {
                    footer.classList.remove('expanded');
                });
            }
            
            // Expand footer for entry creation (copied from tasks.js pattern)
            const footer = e.target.closest('.journal-column-footer');
            if (footer && !footer.classList.contains('expanded')) {
                // Check quota status before expanding
                if (footer.dataset.quotaDisabled === 'true') {
                    showToast({ 
                        message: 'You\'ve reached your journal entry limit. Upgrade your subscription to create more entries.', 
                        type: 'info',
                        duration: 4000
                    });
                    return;
                }
                
                // Collapse any other expanded footers
                document.querySelectorAll('.journal-column-footer.expanded').forEach(expandedFooter => {
                    expandedFooter.classList.remove('expanded');
                });
                
                // Expand clicked footer
                footer.classList.add('expanded');
                const input = footer.querySelector('.journal-entry-input');
                if (input) {
                    setTimeout(() => input.focus(), 100);
                }
            }
            
            // Task badge click - navigate to task
            if (e.target.matches('.task-badge') && !e.target.classList.contains('deleted')) {
                const taskId = e.target.dataset.taskId;
                const columnId = e.target.dataset.columnId;
                if (taskId && columnId) {
                    this.navigateToTask(taskId, columnId);
                }
            }
        });
        
        // Escape key to collapse footers (copied from tasks.js pattern)
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.journal-column-footer.expanded').forEach(footer => {
                    footer.classList.remove('expanded');
                });
            }
        });
        
        // Entry input submission via Enter key (copied from tasks.js pattern)
        document.addEventListener('keypress', async (e) => {
            if (e.key === 'Enter' && e.target.matches('.journal-entry-input')) {
                e.preventDefault();
                const input = e.target;
                const title = input.value.trim();
                const date = input.dataset.date;
                
                // Check if input is disabled or quota-limited
                if (input.disabled || input.classList.contains('quota-limited')) {
                    showToast({ 
                        message: 'You\'ve reached your journal entry limit. Upgrade your subscription to create more entries.', 
                        type: 'info',
                        duration: 4000
                    });
                    return;
                }
                
                if (title && date) {
                    await this.createEntry(date, title);
                    input.value = '';
                    // Keep input focused and expanded for fluid entry creation
                    input.focus();
                }
            }
        });
        
        // Global listener for weekends toggle checkbox (dynamic elements)
        document.addEventListener('change', (e) => {
            if (e.target.matches('[data-filter="showWeekends"]')) {
                this.hideWeekends = e.target.checked;
                this.savePreferences();
                this.renderJournalView();
            }
        }, true);
        
        // Global listener for show only with notes toggle
        document.addEventListener('change', (e) => {
            if (e.target.matches('[data-filter="showOnlyWithNotes"]')) {
                this.showOnlyWithNotes = e.target.checked;
                this.savePreferences();
                this.renderJournalView();
            }
        }, true);
        
        // Save title changes when user finishes editing
        document.addEventListener('blur', async (e) => {
            if (e.target.matches('.journal-entry-title')) {
                const titleEl = e.target;
                const entryCard = titleEl.closest('.journal-entry-card');
                if (!entryCard) return;
                
                const entryId = entryCard.dataset.entryId;
                const oldTitle = entryCard.dataset.title;
                const rawNewTitle = titleEl.textContent.trim();
                // Strip any ID that might have been added visually
                const newTitle = this.stripIdFromTitle(rawNewTitle);
                
                // Only save if title actually changed and is not empty
                if (newTitle && newTitle !== oldTitle) {
                    await this.updateEntryTitle(entryId, newTitle);
                } else if (!newTitle) {
                    // Restore old title if empty
                    const displayTitle = oldTitle + (window.Signal_Config?.DEVMODE && (typeof isDebugAidEnabled === 'function' ? isDebugAidEnabled('debug_show_entry_ids') : true) ? ` [${entryId}]` : '');
                    titleEl.textContent = displayTitle;
                }
            }
        }, true); // Use capture phase to ensure we catch blur events
        
        // Drag and drop for entries
        this.setupDragAndDrop();
        
        // Listen for content saved events from the editor
        document.addEventListener('contentSaved', (e) => {
            if (e.detail && e.detail.entryId) {
                this.handleContentSaved(e.detail.entryId, e.detail.hasContent);
            }
        });
        
        // Journal actions menu handler (separate listener like tasks view)
        document.body.addEventListener('click', async (e) => {
            const actionButton = e.target.closest('.journal-action-btn');
            if (actionButton) {
                const menu = actionButton.closest('.journal-actions-menu');
                if (!menu) return;

                const entryId = menu.dataset.entryId;
                const action = actionButton.dataset.action;

                this.closeAllJournalActionMenus();

                if (action === 'edit') {
                    this.editEntry(entryId);
                } else if (action === 'move') {
                    this.showMoveModal(entryId);
                } else if (action === 'duplicate') {
                    this.duplicateEntry(entryId);
                } else if (action === 'privacy') {
                    this.togglePrivacy(entryId);
                } else if (action === 'delete') {
                    this.deleteEntry(entryId);
                }
            }
            
            // Handle footer indicator clicks (similar to tasks view)
            const indicator = e.target.closest('.journal-indicator');
            if (indicator) {
                const action = indicator.dataset.action;
                const entryCard = indicator.closest('.journal-entry-card');
                
                if (action === 'open-content' && entryCard) {
                    this.editEntry(entryCard.dataset.entryId);
                }
            }
        });
    }
    
    setupDragAndDrop() {
        document.addEventListener('dragstart', (e) => {
            if (e.target.matches('.journal-entry-card')) {
                e.target.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', e.target.dataset.entryId);
            }
        });
        
        document.addEventListener('dragend', (e) => {
            if (e.target.matches('.journal-entry-card')) {
                e.target.classList.remove('dragging');
            }
        });
        
        // Enhanced dragover handler with visual feedback (matching tasks)
        document.addEventListener('dragover', (e) => {
            const entriesContainer = e.target.closest('.journal-entries-container');
            if (entriesContainer) {
                e.preventDefault();
                const draggingCard = document.querySelector('.journal-entry-card.dragging');
                if (!draggingCard) return;
                
                // Remove existing drop indicators
                entriesContainer.querySelectorAll('.drop-indicator').forEach(indicator => {
                    indicator.remove();
                });
                
                const afterElement = this.getDragAfterElement(entriesContainer, e.clientY);
                if (afterElement == null) {
                    entriesContainer.appendChild(draggingCard);
                } else {
                    entriesContainer.insertBefore(draggingCard, afterElement);
                }
                return;
            }
            
            // Handle dropping on column (for date changes)
            const columnEl = e.target.closest('.journal-column');
            if (columnEl) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                columnEl.classList.add('drop-target');
            }
        });
        
        document.addEventListener('dragleave', (e) => {
            const columnEl = e.target.closest('.journal-column');
            if (columnEl && !columnEl.contains(e.relatedTarget)) {
                columnEl.classList.remove('drop-target');
            }
        });
        
        document.addEventListener('drop', (e) => {
            const columnEl = e.target.closest('.journal-column');
            if (columnEl) {
                e.preventDefault();
                columnEl.classList.remove('drop-target');
                const entryId = e.dataTransfer.getData('text/plain');
                const newDate = columnEl.dataset.date;
                this.moveEntry(entryId, newDate);
            }
        });
    }
    
    /**
     * Gets the element to drop a dragged element after (copied from tasks.js).
     */
    getDragAfterElement(container, y) {
        const draggableElements = [...container.querySelectorAll('.journal-entry-card:not(.dragging)')];
        
        return draggableElements.reduce((closest, child) => {
            const box = child.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;
            if (offset < 0 && offset > closest.offset) {
                return { offset: offset, element: child };
            } else {
                return closest;
            }
        }, { offset: Number.NEGATIVE_INFINITY }).element;
    }
    
    async renderJournalView() {
        if (this.isLoading) return;
        
        this.isLoading = true;
        const journalContainer = document.getElementById('journal-view');
        if (!journalContainer) {
            return;
        }
        
        try {
            console.log('🔄 renderJournalView START:', { filterMode: this.filterMode, dayCount: this.dayCount, currentDate: this.currentDate.toISOString() });
            
            // Load all potential entries (wider range in case we filter)
            const potentialDates = this.calculatePotentialDateRange();
            console.log('📥 Loading entries for potential dates:', potentialDates);
            await this.loadEntries(potentialDates);
            
            // Calculate final dates based on filter mode
            const dates = this.getFilteredDateRange();
            console.log('📋 Final filtered dates to render:', { count: dates.length, dates, filterMode: this.filterMode, dayCount: this.dayCount });
            
            // DIAGNOSTIC: Ensure we got the expected number
            if (dates.length !== this.dayCount && this.entries.size >= this.dayCount) {
                console.warn('⚠️ MISMATCH: Expected', this.dayCount, 'dates but got', dates.length, 'Available entries:', Array.from(this.entries.keys()));
            }
            
            // Render the view
            journalContainer.innerHTML = this.renderJournalHTML(dates);
            
            // Add entries to columns
            dates.forEach(date => {
                const column = document.querySelector(`[data-date="${date}"]`);
                if (column) {
                    const entries = this.entries.get(date) || [];
                    const entriesHTML = entries.map(entry => this.renderEntryCard(entry)).join('');
                    column.querySelector('.journal-entries-container').innerHTML = entriesHTML;
                }
            });
            
            // Adjust column heights after rendering (only on wide screens)
            // Use setTimeout to ensure DOM is fully ready
            setTimeout(() => {
                this.adjustJournalColumnHeights();
            }, 0);
            
            // Update quota-aware UI after rendering
            await this.updateJournalEntryCreationUI();
            
        } catch (error) {
            console.error('Failed to render journal view:', error);
            journalContainer.innerHTML = '<div class="error-message">Failed to load journal entries.</div>';
        } finally {
            this.isLoading = false;
        }
    }
    
    /**
     * Calculate a wider date range for loading entries
     * This ensures we have entries loaded before filtering
     */
    calculatePotentialDateRange() {
        const dates = [];
        // Load more days in notes-only mode to ensure we always have enough dates with entries
        const baseRange = this.dayCount + 4; // Base range to account for skipped weekends
        const range = this.filterMode === 'notes-only' ? baseRange * 3 : baseRange; // 3x wider for notes-only
        const centerIndex = Math.floor(range / 2);
        
        for (let i = 0; i < range; i++) {
            const offset = i - centerIndex;
            let tempDate = new Date(this.currentDate);
            
            // Simple date offset (no weekend skipping yet)
            tempDate.setDate(tempDate.getDate() + offset);
            
            const year = tempDate.getFullYear();
            const month = String(tempDate.getMonth() + 1).padStart(2, '0');
            const day = String(tempDate.getDate()).padStart(2, '0');
            dates.push(`${year}-${month}-${day}`);
        }
        
        console.log('📊 calculatePotentialDateRange:', { filterMode: this.filterMode, range: dates.length, dates: `${dates[0]} to ${dates[dates.length-1]}` });
        return dates;
    }
    
    /**
     * Get the final filtered date range based on filterMode and dayCount
     * Single-pass logic handles all permutations consistently
     */
    getFilteredDateRange() {
        const dates = [];
        let datesFound = 0;
        let offset = 0;
        const maxIterations = 365; // Safety limit
        
        // Handle notes-only mode differently
        if (this.filterMode === 'notes-only') {
            // Get all dates with entries, sorted
            const datesWithEntries = Array.from(this.entries.keys()).sort();
            console.log('🔍 notes-only mode:', { dayCount: this.dayCount, totalDatesWithEntries: datesWithEntries.length, datesWithEntries });
            
            if (datesWithEntries.length === 0) {
                console.log('⚠️ No dates with entries found');
                return [];
            }
            
            // Find closest date with entries to today (could be today itself or a nearby date)
            const today = this.formatDate(this.currentDate);
            let bestIndex = 0;
            let bestDistance = Infinity;
            
            // Parse today's date for comparison
            const todayDate = new Date(today + 'T12:00:00');
            
            // Find the closest date with entries to today
            datesWithEntries.forEach((dateStr, index) => {
                const entryDate = new Date(dateStr + 'T12:00:00');
                const distance = Math.abs(todayDate - entryDate);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    bestIndex = index;
                }
            });
            
            console.log('📍 Today closest match:', { today, closestIndex: bestIndex, closestDate: datesWithEntries[bestIndex], distance: bestDistance });
            
            // Calculate how many to show on each side
            const sideDates = Math.floor(this.dayCount / 2);
            
            // Start from the closest date
            let startIndex = Math.max(0, bestIndex - sideDates);
            let endIndex = Math.min(datesWithEntries.length, startIndex + this.dayCount);
            
            // Adjust if we hit the boundary to always show dayCount items if possible
            if (endIndex - startIndex < this.dayCount && datesWithEntries.length >= this.dayCount) {
                startIndex = Math.max(0, endIndex - this.dayCount);
            }
            
            console.log('📊 notes-only calculation:', { sideDates, bestIndex, startIndex, endIndex, resultCount: endIndex - startIndex });
            const result = datesWithEntries.slice(startIndex, endIndex);
            console.log('✅ notes-only result:', { returned: result.length, dates: result });
            return result;
        }
        
        // For 'all' and 'weekdays' modes: calculate from center date outward
        const centerIndex = Math.floor(this.dayCount / 2);
        
        // Always include today (center)
        let tempDate = new Date(this.currentDate);
        if (this.shouldIncludeDate(tempDate)) {
            dates.push(this.formatDate(tempDate));
            datesFound++;
        }
        
        // Expand outward (go back, then forward)
        for (offset = 1; datesFound < this.dayCount && offset < maxIterations; offset++) {
            // Go backwards
            if (datesFound < this.dayCount) {
                let backDate = new Date(this.currentDate);
                backDate.setDate(backDate.getDate() - offset);
                
                if (this.shouldIncludeDate(backDate)) {
                    dates.unshift(this.formatDate(backDate));
                    datesFound++;
                }
            }
            
            // Go forwards
            if (datesFound < this.dayCount) {
                let forwardDate = new Date(this.currentDate);
                forwardDate.setDate(forwardDate.getDate() + offset);
                
                if (this.shouldIncludeDate(forwardDate)) {
                    dates.push(this.formatDate(forwardDate));
                    datesFound++;
                }
            }
        }
        
        return dates.sort();
    }
    
    /**
     * Check if a date should be included based on current filter mode
     */
    shouldIncludeDate(dateObj) {
        if (this.filterMode === 'weekdays') {
            const dayOfWeek = dateObj.getDay();
            // Sunday = 0, Saturday = 6, so skip 0 and 6
            return dayOfWeek !== 0 && dayOfWeek !== 6;
        }
        // 'all' mode includes all dates
        return true;
    }
    
    /**
     * Helper to format date as YYYY-MM-DD
     */
    formatDate(dateObj) {
        const year = dateObj.getFullYear();
        const month = String(dateObj.getMonth() + 1).padStart(2, '0');
        const day = String(dateObj.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
    
    renderJournalHTML(dates) {
        const centerDate = this.getCenterDate();
        return `
            <div class="journal-inner-container">
                <div class="journal-columns">
                    ${dates.map((date, index) => this.renderDateColumn(date, centerDate, index, dates.length)).join('')}
                </div>
            </div>
        `;
    }
    
    renderDateColumn(date, centerDate, index, totalCols) {
        // IMPORTANT: Append 'T12:00:00' to avoid timezone issues (same as previous app)
        const dateObj = new Date(date + 'T12:00:00');
        // Use local date string to avoid timezone issues
        const centerDateStr = `${centerDate.getFullYear()}-${String(centerDate.getMonth() + 1).padStart(2, '0')}-${String(centerDate.getDate()).padStart(2, '0')}`;
        const isCenter = date === centerDateStr;
        const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
        
        // Debug logging
        console.log(`renderDateColumn - date: ${date}, centerDateStr: ${centerDateStr}, isCenter: ${isCenter}, index: ${index}`);
        
        // Determine navigation buttons based on column position and total columns
        let prevButton = '';
        let nextButton = '';
        
        if (totalCols === 1) {
            // Single column gets both buttons
            prevButton = `<button class="journal-nav-btn prev-btn" data-direction="prev" title="Previous Day">&lt;</button>`;
            nextButton = `<button class="journal-nav-btn next-btn" data-direction="next" title="Next Day">&gt;</button>`;
        } else {
            // Multiple columns - add buttons to outermost columns
            if (index === 0) {
                prevButton = `<button class="journal-nav-btn prev-btn" data-direction="prev" title="Previous Day">&lt;</button>`;
            }
            if (index === totalCols - 1) {
                nextButton = `<button class="journal-nav-btn next-btn" data-direction="next" title="Next Day">&gt;</button>`;
            }
        }
        
        const columnClasses = `journal-column ${isCenter ? 'center' : ''} ${isWeekend ? 'weekend' : ''}`;
        
        return `
            <div class="${columnClasses}" data-date="${date}">
                <div class="journal-column-header">
                    ${prevButton || '<div></div>'}
                    <div class="journal-header-content">
                        <div class="journal-column-date">${this.formatDateForDisplay(dateObj)}</div>
                        <div class="journal-column-day">${this.getDayName(dateObj)}</div>
                    </div>
                    ${nextButton || '<div></div>'}
                </div>
                
                <div class="journal-entries-container">
                    <!-- Entries will be populated here -->
                </div>
                
                <div class="journal-column-footer" data-date="${date}">
                    <input type="text" class="journal-entry-input" placeholder="+ New Entry" data-date="${date}">
                </div>
            </div>
        `;
    }
    
    renderEntryCard(entry) {
        const isPrivate = entry.is_private;
        const hasTaskRefs = entry.has_task_references;
        const classification = entry.classification || 'support';
        const hasContent = entry.content && entry.content.trim().length > 0;
        
        // Encode data attributes to prevent XSS and parsing issues
        // Strip any existing IDs from title before storing
        const cleanTitle = this.stripIdFromTitle(entry.title || '');
        const encodedTitle = encodeURIComponent(cleanTitle);
        const encodedContent = encodeURIComponent(entry.content || '');
        
        // Build footer indicators (similar to task cards)
        let footerHTML = '';
        const hasIndicators = hasContent || hasTaskRefs;
        
        if (hasIndicators) {
            let contentIndicator = '';
            if (hasContent) {
                contentIndicator = `
                    <span class="journal-indicator indicator-shortcut" data-action="open-content" title="This entry has notes">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                    </span>
                `;
            }
            
            let taskRefsIndicator = '';
            if (hasTaskRefs) {
                taskRefsIndicator = `
                    <span class="journal-indicator" title="Has linked tasks">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
                    </span>
                `;
            }
            
            footerHTML = `
                <div class="journal-entry-footer">
                    ${contentIndicator}
                    ${taskRefsIndicator}
                </div>
            `;
        }
        
        const cardHTML = `
            <div class="journal-entry-card ${isPrivate ? 'private' : ''} classification-${classification}" 
                 data-entry-id="${entry.entry_id}" 
                 data-classification="${classification}"
                 data-title="${encodedTitle}"
                 data-content="${encodedContent}"
                 data-is-private="${isPrivate ? 'true' : 'false'}"
                 data-has-content="${hasContent ? 'true' : 'false'}"
                 data-updated-at="${entry.updated_at || ''}"
                 draggable="true">
                
                <div class="journal-entry-main">
                    <div class="journal-entry-status-band"></div>
                    <div class="journal-entry-title" contenteditable="true">${cleanTitle}${window.Signal_Config?.DEVMODE && (typeof isDebugAidEnabled === 'function' ? isDebugAidEnabled('debug_show_entry_ids') : true) ? ` [${entry.entry_id}]` : ''}</div>
                    <div class="journal-entry-actions">
                        ${isPrivate ? '<span class="privacy-indicator" title="Private entry">🔒</span>' : ''}
                        <button class="journal-entry-menu" aria-label="Entry actions">&vellip;</button>
                    </div>
                </div>
                
                <div class="journal-entry-tasks-container" data-entry-id="${entry.entry_id}">
                    <!-- Task badges will be loaded here -->
                </div>
                
                ${footerHTML}
                
                <div class="journal-entry-teal-bar"></div>
            </div>
        `;
        
        // Load linked tasks asynchronously after rendering
        if (hasTaskRefs) {
            setTimeout(() => this.loadLinkedTasks(entry.entry_id), 0);
        }
        
        
        return cardHTML;
    }
    
    formatContent(content) {
        // Format content with task reference links
        return content.replace(/@task\[([^\]]+)\]/g, '<span class="task-reference">@task[$1]</span>');
    }
    
    
    getDayName(date) {
        return date.toLocaleString('default', { weekday: 'long' });
    }
    
    getCenterDate() {
        // currentDate represents the center date (today by default)
        // No offset needed - just return a copy
        const centerDate = new Date(this.currentDate);
        console.log('getCenterDate - this.currentDate:', this.currentDate);
        console.log('getCenterDate - centerDate:', centerDate);
        return centerDate;
    }
    
    async setViewMode(mode) {
        console.log('🔄 setViewMode called:', { newMode: mode, currentMode: this.viewMode, isMobile: this.isMobile });
        
        // Prevent view mode changes on mobile - always force 1-day
        if (this.isMobile) {
            this.viewMode = '1-day';
        } else {
            this.viewMode = mode;
        }
        
        console.log('✅ View mode set to:', this.viewMode);
        
        // Close and reopen popover if it's currently open to update active state
        const wasPopoverOpen = !!this.journalMenu;
        if (wasPopoverOpen) {
            this.closeJournalMenu();
        }
        
        await this.savePreferences();
        this.renderJournalView();
        
        // Reopen popover with updated active state
        if (wasPopoverOpen) {
            setTimeout(() => {
                this.showJournalMenu();
            }, 100);
        }
    }
    
    /**
     * Toggles the weekends visibility setting
     */
    async toggleWeekends() {
        this.hideWeekends = !this.hideWeekends;
        
        // Save preferences and re-render - no automatic focal column adjustment
        // The user should always see today as the focal column if they want to
        await this.savePreferences();
        this.renderJournalView();
    }
    
    /**
     * Set day count and save/render
     */
    setDayCount(count) {
        this.dayCount = count;
        this.saveAndRender();
    }
    
    /**
     * Save preferences and re-render the view
     */
    async saveAndRender() {
        this.closeJournalMenu();
        await this.savePreferences();
        this.renderJournalView();
    }
    
    /**
     * Load entries for a date range
     */
    async loadEntries(dates) {
        if (dates.length === 0) return;
        
        const startDate = dates[0];
        const endDate = dates[dates.length - 1];
        
        try {
            const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
            const response = await fetch(`/api/api.php?module=journal&action=getEntries&start_date=${startDate}&end_date=${endDate}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken
                },
                credentials: 'include'
            });
            const result = await response.json();
            
            if (result.status === 'success' && result.data) {
                // Group entries by date
                this.entries.clear();
                result.data.forEach(entry => {
                    const date = entry.entry_date;
                    if (!this.entries.has(date)) {
                        this.entries.set(date, []);
                    }
                    this.entries.get(date).push(entry);
                });
            }
        } catch (error) {
            console.error('Failed to load entries:', error);
            // Continue with empty entries on error
            this.entries.clear();
        }
    }
    
    jumpToToday() {
        // Reset current date to today at noon
        const today = new Date();
        today.setHours(12, 0, 0, 0);
        this.currentDate = today;
        this.renderJournalView();
    }
    
    async navigateDate(direction) {
        let days = 0;
        
        switch (direction) {
            case 'prev':
                days = -1;
                break;
            case 'next':
                days = 1;
                break;
            case 'prev-multi':
                days = -this.dayCount;
                break;
            case 'next-multi':
                days = this.dayCount;
                break;
        }
        
        const newDate = new Date(this.currentDate);
        newDate.setDate(newDate.getDate() + days);
        newDate.setHours(12, 0, 0, 0); // Preserve noon time to avoid timezone issues
        this.currentDate = newDate;
        this.renderJournalView();
    }
    
    async createEntry(date, title = '') {
        console.log('createEntry called with:', { date, title });
        
        if (!title) {
            const input = document.querySelector(`.journal-column[data-date="${date}"] .journal-entry-input`);
            title = input?.value?.trim();
            if (!title) {
                console.warn('No title provided for journal entry');
                return;
            }
        }
        
        console.log('Creating entry with:', { date, title });
        
        try {
            const response = await window.apiFetch({
                module: 'journal',
                action: 'createEntry',
                entry_date: date,
                title: title,
                content: '',
                is_private: false
            });
            
            console.log('API response:', response);
            
            if (response.status === 'success') {
                // Add entry to local data
                if (!this.entries.has(date)) {
                    this.entries.set(date, []);
                }
                this.entries.get(date).push(response.data);
                
                // Re-render the column
                const column = document.querySelector(`[data-date="${date}"]`);
                if (column) {
                    const entries = this.entries.get(date);
                    const entriesHTML = entries.map(entry => this.renderEntryCard(entry)).join('');
                    column.querySelector('.journal-entries-container').innerHTML = entriesHTML;
                }
                
                // Clear input and keep focused for fluid entry creation
                const input = document.querySelector(`.journal-column[data-date="${date}"] .journal-entry-input`);
                const footer = input ? input.closest('.journal-column-footer') : null;
                if (input) {
                    input.value = '';
                    // Keep footer expanded and input focused - footer will collapse on ESC or click outside
                    if (footer) {
                        footer.classList.add('expanded');
                    }
                    setTimeout(() => {
                        input.focus();
                        // Ensure footer stays expanded after focus
                        if (footer) {
                            footer.classList.add('expanded');
                        }
                    }, 100);
                }
                
                // Show success message
                showToast({ message: 'Journal entry created successfully.', type: 'success' });
                
                // Update quota-aware UI and banner
                await this.updateJournalEntryCreationUI();
                if (typeof window.updateQuotaBanner === 'function') {
                    window.updateQuotaBanner();
                }
                
                // Update mission focus chart if visible
                if (typeof window.updateMissionFocusChart === 'function') {
                    window.updateMissionFocusChart();
                }
            } else if (response.quota_exceeded) {
                // Quota exceeded - show error and update UI
                showToast({ 
                    message: response.message || 'You\'ve reached your journal entry limit.', 
                    type: 'error',
                    duration: 5000
                });
                await this.updateJournalEntryCreationUI();
                if (typeof window.updateQuotaBanner === 'function') {
                    window.updateQuotaBanner();
                }
            } else {
                showToast({ message: response.message || 'Failed to create entry.', type: 'error' });
            }
        } catch (error) {
            console.error('Failed to create entry:', error);
            showToast({ message: 'An error occurred while creating the entry.', type: 'error' });
        }
    }
    
    /**
     * Updates journal entry creation UI based on quota status
     */
    async updateJournalEntryCreationUI() {
        const inputs = document.querySelectorAll('.journal-entry-input');
        if (!inputs.length) return;
        
        try {
            const response = await window.apiFetch({
                module: 'users',
                action: 'getUserUsageStats'
            });
            
            if (response.status === 'success' && response.data && response.data.usage) {
                const journalUsage = response.data.usage.journal_entries;
                const isAtLimit = journalUsage && journalUsage.limit !== -1 && journalUsage.used >= journalUsage.limit;
                
                inputs.forEach(input => {
                    const footer = input.closest('.journal-column-footer');
                    
                    if (isAtLimit) {
                        input.disabled = true;
                        input.classList.add('quota-limited');
                        input.placeholder = `Quota limit reached (${journalUsage.used}/${journalUsage.limit} entries)`;
                        input.title = `You've reached your journal entry limit. Upgrade your ${response.data.subscription_level} plan to create more entries.`;
                        
                        if (footer) {
                            footer.dataset.quotaDisabled = 'true';
                            footer.classList.remove('expanded');
                        }
                    } else {
                        input.disabled = false;
                        input.classList.remove('quota-limited');
                        input.placeholder = '+ New Entry';
                        input.title = 'Add a new journal entry';
                        
                        if (footer) {
                            footer.dataset.quotaDisabled = 'false';
                        }
                    }
                });
                
                // Update quota banner when quota status changes
                if (typeof window.updateQuotaBanner === 'function') {
                    window.updateQuotaBanner();
                }
            }
        } catch (error) {
            console.error('Error updating journal entry creation UI:', error);
        }
    }
    
    async updateEntryTitle(entryId, newTitle) {
        try {
            const entryCard = document.querySelector(`.journal-entry-card[data-entry-id="${entryId}"]`);
            if (!entryCard) return;
            
            // Get current content from data attribute
            const currentContent = entryCard.dataset.content || '';
            
            const response = await window.apiFetch({
                module: 'journal',
                action: 'updateEntry',
                entry_id: entryId,
                title: newTitle,
                content: currentContent
            });
            
            if (response.status === 'success') {
                // Update the data-title attribute
                entryCard.dataset.title = newTitle;
                showToast({ message: 'Entry title updated.', type: 'success' });
            } else {
                showToast({ message: response.message || 'Failed to update title.', type: 'error' });
                // Reload to restore correct title
                this.renderJournalView();
            }
        } catch (error) {
            console.error('Failed to update entry title:', error);
            showToast({ message: 'An error occurred while updating the title.', type: 'error' });
            // Reload to restore correct title
            this.renderJournalView();
        }
    }
    
    async editEntry(entryId) {
        // Use the UnifiedEditor for editing journal entries (same editor as tasks)
        if (window.UnifiedEditor && typeof window.UnifiedEditor.open === 'function') {
            const entryCard = document.querySelector(`.journal-entry-card[data-entry-id="${entryId}"]`);
            if (!entryCard) {
                console.error('Entry card not found:', entryId);
                return;
            }
            
            const title = decodeURIComponent(entryCard.dataset.title || '');
            const content = decodeURIComponent(entryCard.dataset.content || '');
            const updatedAt = entryCard.dataset.updatedAt || '';
            
            // Get font size preference (reuse the same logic as tasks)
            const journalContainer = document.getElementById('journal-view');
            const savedFontSize = journalContainer?.dataset.editorFontSize || 16;
            
            UnifiedEditor.open({
                id: entryId,
                kind: 'journal',
                title: title,
                content: content,
                updatedAt: updatedAt,
                fontSize: parseInt(savedFontSize, 10)
            });
        } else {
            showToast({ message: 'Editor component is not available.', type: 'error' });
        }
    }
    
    async deleteEntry(entryId) {
        const confirmed = await showConfirm('Are you sure you want to delete this journal entry?');
        if (!confirmed) {
            return;
        }
        
        try {
            const response = await window.apiFetch({
                module: 'journal',
                action: 'deleteEntry',
                entry_id: entryId
            });
            
            if (response.status === 'success') {
                // Remove entry from local data
                for (const [date, entries] of this.entries.entries()) {
                    const index = entries.findIndex(entry => entry.entry_id == entryId);
                    if (index !== -1) {
                        entries.splice(index, 1);
                        
                        // Re-render the column
                        const column = document.querySelector(`[data-date="${date}"]`);
                        if (column) {
                            const entriesHTML = entries.map(entry => this.renderEntryCard(entry)).join('');
                            column.querySelector('.journal-entries-container').innerHTML = entriesHTML;
                        }
                        break;
                    }
                }
                
                showToast({ message: 'Journal entry deleted successfully.', type: 'success' });
                
                // Update quota-aware UI and banner after deletion
                await this.updateJournalEntryCreationUI();
                if (typeof window.updateQuotaBanner === 'function') {
                    window.updateQuotaBanner();
                }
                
                // Adjust column heights after deletion
                this.adjustJournalColumnHeights();
                
                // Update mission focus chart if visible
                if (typeof window.updateMissionFocusChart === 'function') {
                    window.updateMissionFocusChart();
                }
            } else {
                showToast({ message: response.message || 'Failed to delete entry.', type: 'error' });
            }
        } catch (error) {
            console.error('Failed to delete entry:', error);
            showToast({ message: error.message || 'An error occurred while deleting the entry.', type: 'error' });
        }
    }
    
    async duplicateEntry(entryId) {
        try {
            const response = await window.apiFetch({
                module: 'journal',
                action: 'duplicateEntry',
                entry_id: entryId
            });
            
            if (response.status === 'success') {
                // Reload entries for the affected date
                await this.loadEntries([response.data.entry_date]);
                this.renderJournalView();
                showToast({ message: 'Journal entry duplicated successfully.', type: 'success' });
                
                // Update mission focus chart if visible
                if (typeof window.updateMissionFocusChart === 'function') {
                    window.updateMissionFocusChart();
                }
            } else {
                showToast({ message: response.message || 'Failed to duplicate entry.', type: 'error' });
            }
        } catch (error) {
            console.error('Failed to duplicate entry:', error);
            showToast({ message: error.message || 'An error occurred while duplicating the entry.', type: 'error' });
        }
    }
    
    async togglePrivacy(entryId) {
        try {
            // Check if we're making the entry private (reuse tasks logic)
            const entryCard = document.querySelector(`.journal-entry-card[data-entry-id="${entryId}"]`);
            if (!entryCard) {
                console.error('Entry card not found:', entryId);
                return;
            }
            
            const isCurrentlyPrivate = entryCard.dataset.isPrivate === 'true';
            const isMakingPrivate = !isCurrentlyPrivate;
            
            // If making private, check if encryption setup is needed
            if (isMakingPrivate) {
                const needsEncryption = await this.checkEncryptionSetupNeeded();
                if (needsEncryption) {
                    const shouldSetup = await this.showEncryptionSetupPrompt();
                    if (!shouldSetup) {
                        return; // User chose not to set up encryption
                    }
                    // Trigger encryption setup
                    if (window.encryptionSetupWizard) {
                        await window.encryptionSetupWizard.triggerSetup();
                        // After setup, continue with the privacy toggle
                    }
                }
            }
            
            const response = await window.apiFetch({
                module: 'journal',
                action: 'togglePrivacy',
                entry_id: entryId
            });
            
            if (response.status === 'success') {
                const { is_private } = response.data;
                
                // Update the entry card's privacy state
                entryCard.classList.toggle('private', is_private);
                entryCard.dataset.isPrivate = is_private;
                
                // Update privacy indicator
                const actionsDiv = entryCard.querySelector('.journal-entry-actions');
                const existingIndicator = actionsDiv?.querySelector('.privacy-indicator');
                if (is_private && !existingIndicator) {
                    // Add privacy indicator if it doesn't exist
                    const indicator = document.createElement('span');
                    indicator.className = 'privacy-indicator';
                    indicator.title = 'Private entry';
                    indicator.textContent = '🔒';
                    actionsDiv?.insertBefore(indicator, actionsDiv.querySelector('.journal-entry-menu'));
                } else if (!is_private && existingIndicator) {
                    // Remove privacy indicator if entry is now public
                    existingIndicator.remove();
                }
                
                showToast({ 
                    message: `Journal entry set to ${is_private ? 'private' : 'public'}.`, 
                    type: 'success' 
                });
            } else {
                showToast({ message: response.message || 'Failed to toggle privacy.', type: 'error' });
            }
        } catch (error) {
            console.error('Failed to toggle privacy:', error);
            showToast({ message: error.message || 'An error occurred while updating privacy.', type: 'error' });
        }
    }
    
    /**
     * Handle content saved event from editor (similar to tasks handleNoteSaved)
     */
    handleContentSaved(entryId, hasContent) {
        const entryCard = document.querySelector(`.journal-entry-card[data-entry-id="${entryId}"]`);
        if (entryCard) {
            entryCard.dataset.hasContent = hasContent;
            // Re-render the entry card to show/hide the content indicator
            this.rerenderEntryCard(entryCard);
        }
    }
    
    /**
     * Re-renders a journal entry card (similar to tasks rerenderTaskCard)
     */
    rerenderEntryCard(entryCard) {
        if (!entryCard) return;
        
        const column = entryCard.closest('.journal-entries-container');
        const oldScroll = column ? { top: column.scrollTop } : { top: 0 };
        
        const entryId = entryCard.dataset.entryId;
        const date = entryCard.closest('.journal-column')?.dataset.date;
        
        if (!date) return;
        
        // Find the entry data
        const entries = this.entries.get(date);
        if (!entries) return;
        
        const entryData = entries.find(e => e.entry_id == entryId);
        if (!entryData) return;
        
        // Update the content from data attribute if it was just saved
        if (entryCard.dataset.content) {
            entryData.content = decodeURIComponent(entryCard.dataset.content);
        }
        
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = this.renderEntryCard(entryData);
        const newCardEl = tempDiv.firstElementChild;
        
        entryCard.replaceWith(newCardEl);
        
        if (column) {
            column.scrollTop = oldScroll.top;
        }
    }
    
    /**
     * Check if encryption setup is needed (reused from tasks logic)
     */
    async checkEncryptionSetupNeeded() {
        try {
            const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
            const appURL = window.Signal_Config?.appURL || '';
            
            const response = await fetch(`${appURL}/api/api.php?module=encryption&action=getEncryptionStatus`, {
                method: 'GET',
                headers: {
                    'X-CSRF-TOKEN': csrfToken,
                }
            });
            
            const responseData = await response.json();
            return !responseData.data?.encryption_enabled;
        } catch (error) {
            console.error('Failed to check encryption status:', error);
            return false; // Don't block if we can't check
        }
    }
    
    /**
     * Show encryption setup prompt (reused from tasks logic)
     */
    async showEncryptionSetupPrompt() {
        const message = `To make journal entries private, you'll need to set up encryption first. This ensures your private data is secure with zero-knowledge encryption.

Would you like to set up encryption now?`;
        
        const confirmed = await window.showConfirm(message, {
            title: 'Encryption Setup Required',
            confirmText: 'Set Up Encryption',
            cancelText: 'Not Now'
        });
        
        return confirmed;
    }
    
    /**
     * Strips ID suffix from title (e.g., "Entry Title [123]" -> "Entry Title")
     * Also handles parentheses format: "Entry Title (123)" -> "Entry Title"
     */
    stripIdFromTitle(title) {
        if (!title) return title;
        // Remove patterns like " [123]" or " (123)" at the end
        return title.replace(/\s*\[[0-9]+\]\s*$/, '').replace(/\s*\([0-9]+\)\s*$/, '').trim();
    }
    
    async moveEntry(entryId, newDate) {
        try {
            const response = await window.apiFetch({
                module: 'journal',
                action: 'moveEntry',
                entry_id: entryId,
                new_date: newDate
            });
            
            if (response.status === 'success') {
                // Reload entries for affected dates
                const dates = this.calculatePotentialDateRange();
                await this.loadEntries(dates);
                this.renderJournalView();
                showToast({ message: 'Entry moved successfully.', type: 'success' });
            } else {
                showToast({ message: response.message || 'Failed to move entry.', type: 'error' });
            }
        } catch (error) {
            console.error('Failed to move entry:', error);
            showToast({ message: 'Failed to move entry.', type: 'error' });
        }
    }
    
    /**
     * Shows a modal for moving an entry to a different date.
     * Includes adjacent column buttons and date picker for non-visible dates.
     */
    showMoveModal(entryId) {
        const entryCard = document.querySelector(`[data-entry-id="${entryId}"]`);
        if (!entryCard) return;
        
        const currentDate = entryCard.closest('.journal-column').dataset.date;
        const rawTitle = entryCard.querySelector('.journal-entry-title').textContent;
        const cleanTitle = this.stripIdFromTitle(rawTitle);
        
        // Create modal matching app's modal pattern
        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.innerHTML = `
            <div id="journal-move-modal-container">
                <div class="journal-move-modal-header">
                    <h4 class="modal-title">Move Entry: <span class="entry-title">"${cleanTitle}"</span></h4>
                    <button class="modal-close-btn btn-icon btn-close">&times;</button>
                </div>
                <div class="journal-move-modal-body">
                    <div class="move-options">
                        <h6>Choose Target Date</h6>
                        <p class="move-instruction">Select the date to move this entry to (up to 2 days in the future):</p>
                        
                        <div class="date-picker-section">
                            <label for="move-date-picker" class="date-picker-label">Target Date</label>
                            <input type="date" id="move-date-picker" class="form-control date-input">
                            <button class="btn btn-primary" id="move-to-date-btn">Move Entry</button>
                        </div>
                        
                        <hr style="margin: 1.5rem 0; border-color: var(--border-color);">
                        
                        <h6>Quick Options</h6>
                        <div class="adjacent-dates">
                            <button class="btn btn-secondary" data-date="prev">← Previous Day</button>
                            <button class="btn btn-secondary" data-date="next">Next Day →</button>
                        </div>
                    </div>
                </div>
                <div class="journal-move-modal-footer">
                    <button class="btn btn-secondary" id="cancel-move-btn">Cancel</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        setTimeout(() => {
            modal.classList.add('visible');
            // Focus the date picker for immediate interaction
            const datePicker = modal.querySelector('#move-date-picker');
            if (datePicker) {
                datePicker.focus();
            }
        }, 10);
        
        // Set up event listeners
        const closeModal = () => {
            modal.remove();
        };
        
        const moveToDate = async (targetDate) => {
            if (targetDate === currentDate) {
                showToast({ message: 'Entry is already on this date.', type: 'info' });
                return;
            }
            
            // Validate target date is not more than 2 days in the future
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const maxAllowed = new Date(today);
            maxAllowed.setDate(maxAllowed.getDate() + 2);
            const targetDateObj = new Date(targetDate + 'T00:00:00');
            
            if (targetDateObj > maxAllowed) {
                showToast({ message: 'Cannot move entries more than 2 days in the future.', type: 'error' });
                return;
            }
            
            await this.moveEntry(entryId, targetDate);
            closeModal();
        };
        
        // Quick move buttons
        modal.querySelectorAll('[data-date="prev"], [data-date="next"]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const currentDateObj = new Date(currentDate + 'T12:00:00');
                const direction = btn.dataset.date === 'prev' ? -1 : 1;
                currentDateObj.setDate(currentDateObj.getDate() + direction);
                
                const targetDate = currentDateObj.toISOString().split('T')[0];
                await moveToDate(targetDate);
            });
        });
        
        // Date picker
        const datePicker = modal.querySelector('#move-date-picker');
        const moveToDateBtn = modal.querySelector('#move-to-date-btn');
        
        // Set max date to 2 days in the future
        const maxDate = new Date();
        maxDate.setHours(12, 0, 0, 0);
        maxDate.setDate(maxDate.getDate() + 2);
        datePicker.max = maxDate.toISOString().split('T')[0];
        datePicker.value = currentDate;
        
        moveToDateBtn.addEventListener('click', async () => {
            const selectedDate = datePicker.value;
            if (selectedDate) {
                await moveToDate(selectedDate);
            }
        });
        
        // Add keyboard support for date picker
        datePicker.addEventListener('keydown', async (e) => {
            if (e.key === 'Enter') {
                const selectedDate = datePicker.value;
                if (selectedDate) {
                    await moveToDate(selectedDate);
                }
            }
        });
        
        // Close modal handlers
        modal.querySelector('.modal-close-btn').addEventListener('click', closeModal);
        modal.querySelector('#cancel-move-btn').addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });
        
        // Register modal for ESC key handling
        window.registerModal('journal-move-modal', closeModal);
    }
    
    async loadLinkedTasks(entryId) {
        try {
            const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
            const response = await fetch(`/api/api.php?module=journal&action=getLinkedTasks&entry_id=${entryId}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken
                },
                credentials: 'include'
            });
            const result = await response.json();
            
            if (result.status === 'success' && result.data && result.data.length > 0) {
                const container = document.querySelector(`.journal-entry-tasks-container[data-entry-id="${entryId}"]`);
                if (container) {
                    const tasksHTML = result.data.map(task => this.renderTaskBadge(task)).join('');
                    container.innerHTML = `<div class="journal-task-badges">${tasksHTML}</div>`;
                }
            }
        } catch (error) {
            console.error('Failed to load linked tasks:', error);
        }
    }
    
    renderTaskBadge(task) {
        const isDeleted = task.is_deleted;
        const taskClass = isDeleted ? 'task-badge deleted' : 'task-badge';
        const taskTitle = task.title || 'Untitled Task';
        const columnTitle = task.column_title || 'Unknown';
        
        return `
            <span class="${taskClass}" 
                  data-task-id="${task.task_id}" 
                  data-column-id="${task.column_id}"
                  title="${isDeleted ? 'Task deleted' : 'Click to view task in ' + columnTitle}">
                ${isDeleted ? '<s>' + taskTitle + '</s>' : taskTitle}
                ${isDeleted ? ' ❌' : ''}
            </span>
        `;
    }
    
    navigateToTask(taskId, columnId) {
        // Switch to Tasks view
        if (window.viewManager) {
            window.viewManager.switchView('tasks');
        }
        
        // Wait for view to render, then scroll and highlight task
        setTimeout(() => {
            const taskCard = document.querySelector(`[data-task-id="${taskId}"]`);
            if (taskCard) {
                // Scroll into view
                taskCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                
                // Add pulse highlight effect
                taskCard.classList.add('highlight-pulse');
                setTimeout(() => taskCard.classList.remove('highlight-pulse'), 2000);
            }
        }, 300);
    }
    
    async savePreferences() {
        try {
            // Convert new state model to database format
            const dayCountMap = { 1: '1-day', 3: '3-day', 5: '5-day' };
            const viewMode = dayCountMap[this.dayCount] || '3-day';
            
            const hideWeekends = this.filterMode === 'weekdays';
            const showOnlyWithNotes = this.filterMode === 'notes-only';
            
            const payload = {
                module: 'journal',
                action: 'updatePreferences',
                view_mode: viewMode,
                hide_weekends: hideWeekends,
                show_only_with_notes: showOnlyWithNotes
            };
            const response = await window.apiFetch(payload);
        } catch (error) {
            console.error('Failed to save preferences:', error);
        }
    }
    
    /**
     * Closes all journal action menus (same pattern as tasks view)
     */
    closeAllJournalActionMenus() {
        document.querySelectorAll('.journal-actions-menu').forEach(menu => menu.remove());
    }
    
    /**
     * Creates and displays the journal actions menu (replicates tasks view strategy)
     */
    showJournalActionsMenu(buttonEl) {
        this.closeAllJournalActionMenus();
        const entryCard = buttonEl.closest('.journal-entry-card');
        if (!entryCard) {
            return;
        }

        const menu = document.createElement('div');
        menu.className = 'journal-actions-menu';
        menu.dataset.entryId = entryCard.dataset.entryId;

        // Check if entry is private
        const isPrivate = entryCard.classList.contains('private');
        const privacyText = isPrivate ? 'Make Public' : 'Make Private';
        const privacyIcon = isPrivate
            ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`
            : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

        // Hide duplicate option for private entries (security reasons)
        const duplicateButtonHTML = isPrivate ? '' : `
            <button class="journal-action-btn" data-action="duplicate">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>
                    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
                </svg>
                <span>Duplicate</span>
            </button>`;

        const menuHTML = `
            <button class="journal-action-btn" data-action="edit">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                <span>Edit</span>
            </button>
            <button class="journal-action-btn" data-action="move">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 9l-3 3 3 3"/>
                    <path d="M9 5l3-3 3 3"/>
                    <path d="M15 19l-3 3-3-3"/>
                    <path d="M19 15l3-3-3-3"/>
                    <path d="M2 12h20"/>
                    <path d="M12 2v20"/>
                </svg>
                <span>Move</span>
            </button>
            ${duplicateButtonHTML}
            <button class="journal-action-btn" data-action="privacy">
                ${privacyIcon}
                <span>${privacyText}</span>
            </button>
            <button class="journal-action-btn" data-action="delete">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                    <line x1="10" y1="11" x2="10" y2="17"/>
                    <line x1="14" y1="11" x2="14" y2="17"/>
                </svg>
                <span>Delete</span>
            </button>
        `;

        menu.innerHTML = menuHTML;
        document.body.appendChild(menu);

        // Smart positioning to avoid viewport overflow (same logic as tasks view)
        const btnRect = buttonEl.getBoundingClientRect();
        const menuRect = menu.getBoundingClientRect();
        const viewportHeight = window.innerHeight;
        const viewportWidth = window.innerWidth;
        
        // Calculate initial position (default: below and right-aligned with button)
        let topPosition = window.scrollY + btnRect.bottom + 5;
        let leftPosition = window.scrollX + btnRect.right - menuRect.width;
        
        // Check if menu would overflow bottom of viewport
        const menuBottom = topPosition + menuRect.height;
        const viewportBottom = window.scrollY + viewportHeight;
        if (menuBottom > viewportBottom) {
            // Position above button instead
            topPosition = window.scrollY + btnRect.top - menuRect.height - 5;
        }
        
        // Check if menu would overflow right edge of viewport
        if (leftPosition < window.scrollX) {
            // Position left-aligned with button instead
            leftPosition = window.scrollX + btnRect.left;
        }
        
        // Check if menu would overflow left edge of viewport
        const menuRight = leftPosition + menuRect.width;
        const viewportRight = window.scrollX + viewportWidth;
        if (menuRight > viewportRight) {
            // Position right-aligned with button instead
            leftPosition = window.scrollX + btnRect.right - menuRect.width;
        }
        
        menu.style.top = `${topPosition}px`;
        menu.style.left = `${leftPosition}px`;

        setTimeout(() => menu.classList.add('visible'), 10);
    }
    
    /**
     * Shows a popover menu to change a journal entry's classification.
     * Based on the tasks classification system.
     */
    showClassificationPopover(entryCard) {
        this.closeClassificationPopover();

        const entryId = entryCard.dataset.entryId;
        if (!entryId) {
            return;
        }

        const popover = document.createElement('div');
        popover.id = 'journal-classification-popover';
        popover.innerHTML = `
            <button class="classification-option" data-value="signal">
                <span class="swatch classification-signal"></span> Signal
            </button>
            <button class="classification-option" data-value="support">
                <span class="swatch classification-support"></span> Support
            </button>
            <button class="classification-option" data-value="backlog">
                <span class="swatch classification-backlog"></span> Backlog
            </button>
        `;

        document.body.appendChild(popover);

        const band = entryCard.querySelector('.journal-entry-status-band');
        const rect = band.getBoundingClientRect();
        popover.style.top = `${window.scrollY + rect.top}px`;
        popover.style.left = `${window.scrollX + rect.right + 5}px`;
        

        // Add visible class after a short delay for CSS transition
        setTimeout(() => popover.classList.add('visible'), 10);

        popover.addEventListener('click', (e) => {
            const button = e.target.closest('.classification-option');
            if (button) {
                const newClassification = button.dataset.value;
                this.setJournalClassification(entryId, newClassification);
                this.closeClassificationPopover();
            }
        });
    }
    
    /**
     * Closes any open journal classification popover.
     */
    closeClassificationPopover() {
        const popover = document.getElementById('journal-classification-popover');
        if (popover) {
            popover.remove();
        }
    }
    
    /**
     * Sets a journal entry's classification via API.
     */
    async setJournalClassification(entryId, newClassification) {
        const entryCardEl = document.querySelector(`.journal-entry-card[data-entry-id="${entryId}"]`);
        try {
            const result = await window.apiFetch({
                module: 'journal',
                action: 'toggleClassification',
                entry_id: entryId,
                classification: newClassification
            });

            if (result.status === 'success') {
                const returnedClassification = result.data.new_classification;
                entryCardEl.dataset.classification = returnedClassification;
                entryCardEl.classList.remove('classification-signal', 'classification-support', 'classification-backlog');
                entryCardEl.classList.add(`classification-${returnedClassification}`);
                
                // Show success message
                showToast({ message: 'Classification updated successfully.', type: 'success' });
                
                // Update mission focus chart if visible
                if (typeof window.updateMissionFocusChart === 'function') {
                    window.updateMissionFocusChart();
                }
            } else {
                showToast({ message: result.message || 'Failed to update classification.', type: 'error' });
            }
        } catch (error) {
            console.error('Failed to update journal classification:', error);
            showToast({ message: 'Failed to update classification.', type: 'error' });
        }
    }
    
    /**
     * Debounced helper to avoid thrashing during many DOM mutations
     */
    adjustJournalColumnHeightsDebounced(delay = 50) {
        if (this._adjustJournalHeightsTimer) clearTimeout(this._adjustJournalHeightsTimer);
        this._adjustJournalHeightsTimer = setTimeout(() => {
            this.adjustJournalColumnHeights();
        }, delay);
    }

    /**
     * On wide screens only: expand column height from 50vh up to 85vh
     * if its content requires more space, then enable internal scrolling.
     * Uses the same logic as tasks view for consistency.
     */
    adjustJournalColumnHeights() {
        // Only apply for wide screens; allow stacked/mobile to grow naturally
        if (window.innerWidth <= 768) return;

        const columns = Array.from(document.querySelectorAll('.journal-column'));
        if (columns.length === 0) return;

        const baseMin = Math.round(window.innerHeight * 0.50); // 50vh
        const maxCap = Math.round(window.innerHeight * 0.85);  // 85vh (user-tuned)

        // First pass: compute desired height per column based on content
        const desiredHeights = columns.map(col => {
            const body = col.querySelector('.journal-entries-container');
            if (!body) return baseMin;
            // Clear inline styles that could influence measurements
            col.style.height = '';
            body.style.maxHeight = '';
            body.style.overflowY = '';

            const headerH = col.querySelector('.journal-column-header')?.offsetHeight || 0;
            const footerH = col.querySelector('.journal-column-footer')?.offsetHeight || 0;
            const contentNeeded = headerH + footerH + body.scrollHeight + 2;
            return Math.max(baseMin, Math.min(contentNeeded, maxCap));
        });

        // Equalize height cosmetically using the tallest desired height, within cap
        const equalized = Math.min(Math.max(...desiredHeights), maxCap);

        // Second pass: apply equalized height and set per-column body scrolling
        columns.forEach((col, idx) => {
            const body = col.querySelector('.journal-entries-container');
            if (!body) return;

            const headerH = col.querySelector('.journal-column-header')?.offsetHeight || 0;
            const footerH = col.querySelector('.journal-column-footer')?.offsetHeight || 0;
            // Set height with !important via setProperty to override CSS
            col.style.setProperty('height', equalized + 'px', 'important');
            col.style.setProperty('max-height', equalized + 'px', 'important');

            // Compute body viewport height inside the column and set scroll when needed
            const bodyViewport = Math.max(0, equalized - headerH - footerH - 2);
            body.style.setProperty('max-height', bodyViewport + 'px', 'important');
            body.style.overflowY = (body.scrollHeight > bodyViewport) ? 'auto' : 'hidden';
        });
    }
    
    toggleShowOnlyWithNotes() {
        this.showOnlyWithNotes = !this.showOnlyWithNotes;
        this.savePreferences();
        this.renderJournalView();
    }
    
    /**
     * Returns only dates from the current entries map that have entries
     */
    getDatesWithEntries() {
        // Get all dates that have entries from the entries map
        return Array.from(this.entries.keys()).sort();
    }

    /**
     * Helper to format date for display: YYYY.MMM.DD
     */
    formatDateForDisplay(date) {
        if (typeof date === 'string') {
            // IMPORTANT: Append 'T12:00:00' to avoid timezone issues
            date = new Date(date + 'T12:00:00');
        }
        
        const year = date.getFullYear();
        const month = date.toLocaleString('default', { month: 'short' }).toUpperCase();
        const day = date.getDate().toString().padStart(2, '0');
        
        return `${year}.${month}.${day}`;
    }
}

// Lazy initializer – called by ViewManager when Journal view is activated
function initJournalView() {
    if (!document.getElementById('journal-view')) return;
    if (!window.journalView) {
        console.log('📌 Creating new JournalView instance');
        window.journalView = new JournalView();
        // The constructor calls init() which loads preferences and renders
        // Don't call renderJournalView() here - let init() handle it
    }
}

// Expose to global namespace
window.initJournalView = initJournalView;
