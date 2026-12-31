/**
 * Live Mobile App Timetable Management Platform
 * Provides real-time viewing, inline editing, toggling publication, and deleting
 * of timetable class sessions published to the EduHome Mobile App (Supabase 'classes' table).
 * Integrated with the "Assign Teachers" allotment system for accurate faculty assignments.
 */

(function () {
    let _liveClasses = [];
    let _realtimeChannel = null;
    let _activeFilterClass = 'all';
    let _activeFilterSyllabus = 'all';
    let _currentPlatformContainerId = 'liveTimetablePlatform';

    function _getContainer() {
        return document.getElementById(_currentPlatformContainerId) ||
               document.getElementById('liveTimetablePlatform') ||
               document.getElementById('hubTimetablePlatform');
    }

    function _resolveLiveItemSyllabus(item) {
        if (!item) return 'Both';
        const status = (item.status || '').toLowerCase();
        const time = (item.time || '').toLowerCase();
        const board = (item.board || item.target_syllabus || item.targetSyllabus || item.syllabus || '').toLowerCase();
        const roll = (item.roll_no || '').toLowerCase();
        const grade = (item.class_grade || '').toLowerCase();

        // 0. Explicit Both / Shared
        if (
            board === 'both' || board.includes('both') ||
            status.split(':').includes('both') || status.includes(':both') || status.includes('both:') ||
            time.includes('both') || time.includes('state & cbse') || time.includes('cbse & state')
        ) {
            return 'Both';
        }

        // 1. Explicit CBSE
        if (
            board === 'cbse' || board === 'cbse only' ||
            status.split(':').includes('cbse') || status.includes(':cbse') || status.includes('cbse:') || status === 'cbse' ||
            (time.includes('• cbse') && !time.includes('state & cbse') && !time.includes('cbse & state')) ||
            time.includes('(cbse)') || time.includes('cbse only') || /\bcbse\b/i.test(time) ||
            roll.includes('cbse') || grade.includes('cbse')
        ) {
            return 'CBSE';
        }

        // 2. Explicit State Syllabus
        if (
            board === 'state' || board === 'state only' || board === 'state syllabus' ||
            status.split(':').includes('state') || status.includes(':state') || status.includes('state:') || status.includes('state syllabus') ||
            (time.includes('• state') && !time.includes('state & cbse') && !time.includes('cbse & state')) ||
            time.includes('(state)') || time.includes('state syllabus') || /\bstate\b/i.test(time) ||
            roll.includes('state') || grade.includes('state')
        ) {
            return 'State Syllabus';
        }

        return 'Both';
    }
    function _getLocalDateStr(offsetDays = 0) {
        const d = new Date();
        if (offsetDays !== 0) d.setDate(d.getDate() + offsetDays);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }
    let _activeFilterDate = 'today';
    let _activeCustomDate = '';
    let _searchQuery = '';
    let _currentEditId = null;

    // Standard subject emojis & badge colors
    const SUBJECT_META = {
        'Physics': { emoji: '⚛️', color: '#0284c7', bg: '#e0f2fe' },
        'Chemistry': { emoji: '🧪', color: '#059669', bg: '#d1fae5' },
        'Maths': { emoji: '📐', color: '#d97706', bg: '#fef3c7' },
        'Biology': { emoji: '🧬', color: '#16a34a', bg: '#dcfce7' },
        'Computer Science': { emoji: '💻', color: '#7c3aed', bg: '#ede9fe' },
        'General': { emoji: '📖', color: '#475569', bg: '#f1f5f9' },
        'No Class': { emoji: '☕', color: '#dc2626', bg: '#fee2e2' }
    };

    // Official Default Assigned Faculty Roster matching Assign Teachers & Supabase
    const DEFAULT_ASSIGNED_TEACHERS = [
        { id: 'fac-phy', name: 'Mr. Akshay Kumar M', subject: 'Physics', grades: ['8', '9', '10', '11', '12'], dept: 'Science Department' },
        { id: 'fac-chem', name: 'Ms. Renju', subject: 'Chemistry', grades: ['10', '11', '12'], dept: 'Senior Science Department' },
        { id: 'fac-bio-lower', name: 'Mr. Madhusudanan', subject: 'Biology (Lower)', grades: ['6', '7', '8', '9'], dept: 'Secondary Science Department' },
        { id: 'fac-bio-upper', name: 'Mr. Gokul Krishnan', subject: 'Biology (Upper)', grades: ['10', '11', '12'], dept: 'Senior Science Department' },
        { id: 'fac-math', name: 'Ms. Devi', subject: 'Mathematics', grades: ['6', '7', '8', '9', '10', '11', '12'], dept: 'Mathematics Department' },
        { id: 'fac-cs', name: 'Mr. Abhai Kumar', subject: 'Computer Science', grades: ['11', '12'], dept: 'Computer Applications & IT' }
    ];

    // Outdated placeholder faculty names that should be flagged for correction
    const OUTDATED_PLACEHOLDERS = [
        'rajesh menon', 'ramesh nair', 'arun k. varma', 'arun varma', 'deepa anoop', 'suresh kumar', 'ananya sharma'
    ];

    let _assignedTeachers = [...DEFAULT_ASSIGNED_TEACHERS];
    async function _broadcastClassesChange(payload = {}) {
        const sb = _getSb();
        if (!sb) return;
        try {
            await sb.channel('student_dashboard_realtime').send({
                type: 'broadcast',
                event: 'classes_changed',
                payload: payload
            });
            await sb.channel('teacher_classes_realtime').send({
                type: 'broadcast',
                event: 'classes_changed',
                payload: payload
            });
        } catch (e) {
            console.warn('[LiveTimetable] Broadcast notice:', e);
        }
    }


    function _getSubjectMeta(sub) {
        if (!sub) return SUBJECT_META['General'];
        for (const [k, v] of Object.entries(SUBJECT_META)) {
            if (sub.toLowerCase().includes(k.toLowerCase())) return v;
        }
        return SUBJECT_META['General'];
    }

    function _getSb() {
        if (typeof _getSupabaseClient === 'function') return _getSupabaseClient();
        if (typeof window._getSupabaseClient === 'function') return window._getSupabaseClient();
        if (typeof _getMasterHubSupabase === 'function') return _getMasterHubSupabase();
        if (typeof window._getMasterHubSupabase === 'function') return window._getMasterHubSupabase();
        if (typeof window.supabase !== 'undefined' && typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL) {
            try {
                return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            } catch (e) {
                console.warn('[LiveTimetable] Error creating Supabase client:', e);
            }
        }
        return null;
    }

    // Helper: show toast notification
    function _showToast(message, isError) {
        let toast = document.getElementById('_liveTimetableToast');
        if (toast) toast.remove();

        toast = document.createElement('div');
        toast.id = '_liveTimetableToast';
        toast.innerHTML = (isError ? '⚠️ ' : '✅ ') + message;
        toast.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:999999;padding:12px 20px;border-radius:10px;font-weight:600;font-size:0.92rem;box-shadow:0 10px 25px rgba(0,0,0,0.18);transition:all 0.3s cubic-bezier(0.16, 1, 0.3, 1);'
            + (isError ? 'background:#fee2e2;color:#991b1b;border:1px solid #f87171;' : 'background:#ecfdf5;color:#065f46;border:1px solid #34d399;');

        document.body.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(10px)';
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    }

    // Format friendly date
    function _friendlyDate(dateStr) {
        if (!dateStr) return 'Unscheduled';
        try {
            const parts = dateStr.split('-');
            if (parts.length === 3) {
                const year = parseInt(parts[0], 10);
                const month = parseInt(parts[1], 10) - 1;
                const day = parseInt(parts[2], 10);
                const target = new Date(year, month, day);
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const tomorrow = new Date(today);
                tomorrow.setDate(today.getDate() + 1);
                const yesterday = new Date(today);
                yesterday.setDate(today.getDate() - 1);

                const dayDiff = Math.round((target - today) / (1000 * 60 * 60 * 24));
                const formatted = target.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

                if (dayDiff === 0) return `Today (${formatted})`;
                if (dayDiff === 1) return `Tomorrow (${formatted})`;
                if (dayDiff === -1) return `Yesterday (${formatted})`;
                return formatted;
            }
        } catch (e) {}
        return dateStr;
    }

    // Parse time and faculty name
    function _parseTimeDetails(rawTime) {
        if (!rawTime) return { time: 'Scheduled', faculty: '', sessionType: '' };
        if (rawTime.includes('•')) {
            const parts = rawTime.split('•').map(p => p.trim()).filter(Boolean);
            const timeSlot = parts[0] || 'Scheduled';
            let faculty = '';
            let sessionType = '';
            let board = '';
            for (let i = 1; i < parts.length; i++) {
                const p = parts[i];
                const pl = p.toLowerCase();
                if (pl === 'tp' || pl.includes('test paper') || pl.includes('tp session')) {
                    sessionType = 'TP';
                } else if (pl === 'question bank' || pl === 'qb') {
                    sessionType = 'QuestionBank';
                } else if (pl === 'regular' || pl.includes('regular class')) {
                    sessionType = 'Regular';
                } else if (pl === 'cbse' || pl === 'cbse only') {
                    board = 'CBSE';
                } else if (pl === 'state' || pl === 'state syllabus' || pl === 'state only') {
                    board = 'State Syllabus';
                } else if (pl === 'both') {
                    board = 'Both';
                } else {
                    faculty = p;
                }
            }
            return { time: timeSlot, faculty, sessionType, board };
        }
        return { time: rawTime.trim(), faculty: '', sessionType: '', board: '' };
    }

    // Extract base status, faculty ID, session type, and board
    function _parseStatus(rawStatus) {
        if (!rawStatus) return { status: 'upcoming', facultyId: '', sessionType: '', board: '' };
        const parts = rawStatus.split(':').map(p => p.trim()).filter(Boolean);
        const baseStatus = parts[0] || 'upcoming';
        let facultyId = '';
        let sessionType = '';
        let board = '';
        for (let i = 1; i < parts.length; i++) {
            const p = parts[i];
            const pl = p.toLowerCase();
            if (p.startsWith('fac-') || p === 'fac') {
                facultyId = p;
            } else if (pl === 'tp' || pl.includes('test')) {
                sessionType = 'TP';
            } else if (pl === 'questionbank' || pl === 'qb' || pl.includes('question')) {
                sessionType = 'QuestionBank';
            } else if (pl === 'regular') {
                sessionType = 'Regular';
            } else if (pl === 'cbse') {
                board = 'CBSE';
            } else if (pl === 'state' || pl === 'state syllabus') {
                board = 'State';
            }
        }
        return { status: baseStatus, facultyId, sessionType, board };
    }

    // ── Load Assigned Teachers from Supabase / localStorage ───────────────
    async function loadAssignedTeachers() {
        const sb = _getSb();
        if (sb) {
            try {
                const { data, error } = await sb.from('teachers').select('*');
                if (!error && Array.isArray(data) && data.length > 0) {
                    _assignedTeachers = data.map(t => {
                        const gradeMatches = (t.subjects || '').match(/\b(1[0-2]|[6-9])\b/g) || [];
                        return {
                            id: t.faculty_id || t.id,
                            name: t.name || 'Faculty Member',
                            subject: t.subjects ? t.subjects.split('(')[0].trim() : 'General',
                            grades: gradeMatches.length > 0 ? gradeMatches : ['6', '7', '8', '9', '10', '11', '12'],
                            phone: t.phone || '',
                            dept: t.role || 'Faculty'
                        };
                    });
                    try {
                        localStorage.setItem('eduhome_faculty_allotments', JSON.stringify(_assignedTeachers));
                    } catch (e) {}
                    return _assignedTeachers;
                }
            } catch (err) {
                console.warn('[LiveTimetable] Failed to fetch teachers from Supabase:', err);
            }
        }

        // Fallback to localStorage
        try {
            const stored = JSON.parse(localStorage.getItem('eduhome_faculty_allotments') || '[]');
            if (Array.isArray(stored) && stored.length > 0) {
                _assignedTeachers = stored.map(t => {
                    const gradeMatches = typeof t.grades === 'string'
                        ? (t.grades.match(/\b(1[0-2]|[6-9])\b/g) || [])
                        : (t.grades || []);
                    return {
                        id: t.id,
                        name: t.name,
                        subject: t.subject,
                        grades: gradeMatches,
                        dept: t.dept || 'Faculty',
                        phone: t.phone || ''
                    };
                });
                return _assignedTeachers;
            }
        } catch (e) {}

        _assignedTeachers = [...DEFAULT_ASSIGNED_TEACHERS];
        return _assignedTeachers;
    }

    // ── Resolve Allotted Teacher based on Subject & Grade ────────────────
    function getAssignedFacultyFor(subject, rawGrade) {
        const gradeNumMatch = String(rawGrade || '').match(/\b(1[0-2]|[6-9])\b/);
        const gradeNum = gradeNumMatch ? parseInt(gradeNumMatch[0], 10) : 10;
        const gradeStr = String(gradeNum);
        const subLower = (subject || '').toLowerCase().trim();

        // 1. Search in loaded _assignedTeachers
        if (Array.isArray(_assignedTeachers) && _assignedTeachers.length > 0) {
            const match = _assignedTeachers.find(t => {
                const tSub = (t.subject || '').toLowerCase();
                let subMatches = false;
                if (subLower.includes('chem') && tSub.includes('chem')) subMatches = true;
                else if (subLower.includes('phys') && tSub.includes('phys')) subMatches = true;
                else if (subLower.includes('math') && tSub.includes('math')) subMatches = true;
                else if ((subLower.includes('comp') || /\bcs\b/i.test(subLower)) && (tSub.includes('comp') || /\bcs\b/i.test(tSub))) subMatches = true;
                else if (subLower.includes('bio') && tSub.includes('bio')) {
                    if (gradeNum <= 9 && (tSub.includes('lower') || tSub.includes('secondary'))) subMatches = true;
                    else if (gradeNum >= 10 && (tSub.includes('upper') || tSub.includes('senior'))) subMatches = true;
                    else if (!tSub.includes('lower') && !tSub.includes('upper')) subMatches = true;
                }
                if (!subMatches) return false;

                const tGrades = Array.isArray(t.grades)
                    ? t.grades
                    : (String(t.grades || '').match(/\b(1[0-2]|[6-9])\b/g) || []);
                return tGrades.length === 0 || tGrades.includes(gradeStr);
            });

            if (match && match.name) {
                return { id: match.id, name: match.name, full: match };
            }
        }

        // 2. Official Standard Fallback
        if (subLower.includes('chem')) return { id: 'fac-chem', name: 'Ms. Renju' };
        if (subLower.includes('bio')) {
            return gradeNum <= 9
                ? { id: 'fac-bio-lower', name: 'Mr. Madhusudanan' }
                : { id: 'fac-bio-upper', name: 'Mr. Gokul Krishnan' };
        }
        if (subLower.includes('phys')) return { id: 'fac-phy', name: 'Mr. Akshay Kumar M' };
        if (subLower.includes('comp') || /\bcs\b/i.test(subLower)) return { id: 'fac-cs', name: 'Mr. Abhai Kumar' };
        if (subLower.includes('math')) return { id: 'fac-math', name: 'Ms. Devi' };
        return { id: 'fac-phy', name: 'Mr. Akshay Kumar M' };
    }

    // Check if faculty name is an outdated placeholder
    function isFacultyOutdated(facultyName) {
        if (!facultyName) return false;
        const norm = facultyName.toLowerCase();
        return OUTDATED_PLACEHOLDERS.some(old => norm.includes(old));
    }

    // ── Load classes from Supabase ──────────────────────────────────────
    async function loadLiveClasses(containerId) {
        const sb = _getSb();
        if (containerId) _currentPlatformContainerId = containerId;
        const container = _getContainer();
        if (container) _currentPlatformContainerId = container.id;
        if (!container) return;

        if (!sb) {
            container.innerHTML = `
                <div class="alert alert-warning border-warning shadow-sm p-4 text-center">
                    <i class="fas fa-exclamation-triangle fa-2x mb-2 text-warning"></i>
                    <h5>Database Connection Not Configured</h5>
                    <p class="mb-0 text-muted">Please check your Supabase credentials in <code>js/config.js</code> to view and manage live timetable entries.</p>
                </div>
            `;
            return;
        }

        try {
            // First ensure assigned teachers are fresh
            await loadAssignedTeachers();

            const { data, error } = await sb
                .from('classes')
                .select('*')
                .order('class_date', { ascending: false })
                .order('created_at', { ascending: false })
                .limit(150);

            if (error) {
                console.error('[LiveTimetable] Error fetching classes:', error);
                throw error;
            }

            _liveClasses = data || [];
            renderPlatform(containerId);
            updateBadgeCounters();
        } catch (err) {
            console.error('[LiveTimetable] Fetch error:', err);
            const body = document.getElementById('liveTableBody');
            if (body) {
                body.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-4"><i class="fas fa-exclamation-circle mr-2"></i>Failed to load classes: ${err.message || err}</td></tr>`;
            }
        }
    }

    // Update count badges across UI
    function updateBadgeCounters() {
        const activeCount = _liveClasses.filter(c => c.published !== false).length;
        document.querySelectorAll('.live-timetable-counter-badge').forEach(badge => {
            badge.textContent = activeCount;
        });
        const badge1 = document.getElementById('liveAppCountBadge');
        if (badge1) badge1.textContent = activeCount;
        const badge2 = document.getElementById('liveCountBadge');
        if (badge2) badge2.textContent = activeCount;
    }

    // ── Render Platform UI ──────────────────────────────────────────────
    function renderPlatform(containerId) {
        if (containerId) _currentPlatformContainerId = containerId;
        const container = _getContainer();
        if (container) _currentPlatformContainerId = container.id;
        if (!container) return;

        // Compute statistics
        const todayStr = _getLocalDateStr(0);
        const tomorrowStr = _getLocalDateStr(1);

        const totalPublished = _liveClasses.filter(c => c.published !== false).length;
        const classesToday = _liveClasses.filter(c => c.class_date === todayStr && c.published !== false).length;
        const classesTomorrow = _liveClasses.filter(c => c.class_date === tomorrowStr && c.published !== false).length;
        const distinctGrades = new Set(_liveClasses.map(c => c.class_grade || c.roll_no)).size;

        // Filter items
        const filtered = _liveClasses.filter(item => {
            // Class Filter
            if (_activeFilterClass !== 'all') {
                const itemGrade = String(item.class_grade || item.roll_no || '').replace('Class ', '').trim();
                const filterGrade = _activeFilterClass.replace('Class ', '').trim();
                if (itemGrade !== filterGrade) return false;
            }

            // Syllabus Filter
            if (_activeFilterSyllabus !== 'all') {
                const itemSyl = _resolveLiveItemSyllabus(item);
                if (_activeFilterSyllabus === 'State Syllabus') {
                    if (itemSyl !== 'State Syllabus' && itemSyl !== 'Both') return false;
                } else if (_activeFilterSyllabus === 'CBSE') {
                    if (itemSyl !== 'CBSE' && itemSyl !== 'Both') return false;
                } else if (_activeFilterSyllabus === 'Both') {
                    if (itemSyl !== 'Both') return false;
                }
            }

            // Date Filter
            const yesterdayStr = _getLocalDateStr(-1);
            if (_activeFilterDate === 'today') {
                // If exam/test paper is tomorrow, show it 1 day before in today's view!
                const isTomorrowExam = item.class_date === tomorrowStr && (
                    (item.status && (item.status.includes('TP') || item.status.includes('test'))) ||
                    (item.time && item.time.toLowerCase().includes('test paper'))
                );
                if (item.class_date !== todayStr && !isTomorrowExam) return false;
            }
            if (_activeFilterDate === 'tomorrow' && item.class_date !== tomorrowStr) return false;
            if (_activeFilterDate === 'yesterday' && item.class_date !== yesterdayStr) return false;
            if (_activeFilterDate === 'upcoming' && item.class_date < todayStr) return false;
            if (_activeFilterDate === 'custom' && _activeCustomDate && item.class_date !== _activeCustomDate) return false;

            // Search Filter
            if (_searchQuery) {
                const q = _searchQuery.toLowerCase();
                const sub = (item.subject || '').toLowerCase();
                const cls = (item.class_grade || item.roll_no || '').toLowerCase();
                const time = (item.time || '').toLowerCase();
                const dt = (item.class_date || '').toLowerCase();
                if (!sub.includes(q) && !cls.includes(q) && !time.includes(q) && !dt.includes(q)) {
                    return false;
                }
            }

            return true;
        });

        // Generate full template
        container.innerHTML = `
            <div class="live-platform-wrapper mb-5" style="background:#ffffff; border-radius:14px; border:1px solid #e2e8f0; box-shadow:0 4px 20px rgba(0,0,0,0.04); overflow:hidden;">
                
                <!-- Platform Top Header & Quick Stats -->
                <div style="background:linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color:#ffffff; padding:22px 24px;">
                    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3">
                        <div>
                            <h4 class="font-weight-bold mb-1 d-flex align-items-center" style="letter-spacing:-0.3px;">
                                <i class="fas fa-satellite-dish text-primary mr-2"></i>
                                Live Mobile App Timetable Manager
                                <span class="badge badge-success ml-3 px-2 py-1" style="font-size:0.75rem; border-radius:20px; font-weight:700;">
                                    <i class="fas fa-check-circle mr-1"></i>Supabase Live Sync
                                </span>
                            </h4>
                            <p class="mb-0 text-white-50" style="font-size:0.88rem;">
                                Manage live class sessions published to the EduHome student & faculty mobile apps. Teachers are synced from the Assign Teachers roster.
                            </p>
                        </div>
                        <div class="mt-2 mt-md-0 d-flex flex-wrap align-items-center" style="gap:10px;">
                            <button class="btn btn-sm btn-warning text-dark font-weight-bold shadow-sm" onclick="window.reassignAllLiveClasses('${containerId}')" id="reassignLiveBtn" title="Auto-assign official allotted teachers to all live classes">
                                <i class="fas fa-user-check mr-1"></i> Sync & Fix All Teachers
                            </button>
                            <a href="teacher_allotment.html" class="btn btn-sm btn-outline-light" style="font-weight:600; border-radius:8px;" target="_blank" title="View or edit teacher subject & class allotments">
                                <i class="fas fa-chalkboard-teacher mr-1"></i> Assign Teachers
                            </a>
                            <button class="btn btn-sm btn-outline-light" onclick="window.refreshLiveTimetable('${containerId}')" id="refreshLiveBtn">
                                <i class="fas fa-sync-alt mr-1"></i> Refresh Data
                            </button>
                            <button class="btn btn-sm btn-primary font-weight-bold shadow-sm" onclick="window.openCreateClassModal()" style="border-radius:8px;" title="Schedule a new live class session with target syllabus">
                                <i class="fas fa-plus-circle mr-1"></i> Schedule Session
                            </button>
                        </div>
                    </div>

                    <!-- 4 Live Stats Cards -->
                    <div class="row pt-2" style="margin-right:-8px; margin-left:-8px;">
                        <div class="col-6 col-md-3 px-2 mb-2 mb-md-0">
                            <div style="background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12); border-radius:10px; padding:12px 14px;">
                                <div class="text-white-50 small font-weight-bold text-uppercase" style="font-size:0.7rem; letter-spacing:0.5px;">Published Sessions</div>
                                <div class="h4 font-weight-bold text-white mb-0 mt-1">${totalPublished}</div>
                            </div>
                        </div>
                        <div class="col-6 col-md-3 px-2 mb-2 mb-md-0">
                            <div style="background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12); border-radius:10px; padding:12px 14px;">
                                <div class="text-white-50 small font-weight-bold text-uppercase" style="font-size:0.7rem; letter-spacing:0.5px;">Classes Today</div>
                                <div class="h4 font-weight-bold text-success mb-0 mt-1">${classesToday}</div>
                            </div>
                        </div>
                        <div class="col-6 col-md-3 px-2">
                            <div style="background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12); border-radius:10px; padding:12px 14px;">
                                <div class="text-white-50 small font-weight-bold text-uppercase" style="font-size:0.7rem; letter-spacing:0.5px;">Classes Tomorrow</div>
                                <div class="h4 font-weight-bold text-info mb-0 mt-1">${classesTomorrow}</div>
                            </div>
                        </div>
                        <div class="col-6 col-md-3 px-2">
                            <div style="background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12); border-radius:10px; padding:12px 14px;">
                                <div class="text-white-50 small font-weight-bold text-uppercase" style="font-size:0.7rem; letter-spacing:0.5px;">Active Grades</div>
                                <div class="h4 font-weight-bold text-warning mb-0 mt-1">${distinctGrades}</div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Filters & Controls Bar -->
                <div class="p-3 border-bottom" style="background:#f8fafc;">
                    <div class="d-flex flex-wrap align-items-center justify-content-between" style="gap:12px;">
                        
                        <!-- Left: Class & Date Filters -->
                        <div class="d-flex flex-wrap align-items-center" style="gap:10px;">
                            <!-- Class Filter -->
                            <div class="d-flex align-items-center">
                                <label class="small text-muted font-weight-bold mr-2 mb-0" style="white-space:nowrap;"><i class="fas fa-layer-group mr-1"></i>Class:</label>
                                <select class="form-control form-control-sm" id="liveFilterClass" style="width:130px; border-radius:6px;" onchange="window.filterLiveClass(this.value, '${containerId}')">
                                    <option value="all" ${_activeFilterClass === 'all' ? 'selected' : ''}>All Classes</option>
                                    <option value="6" ${_activeFilterClass === '6' ? 'selected' : ''}>Class 6</option>
                                    <option value="7" ${_activeFilterClass === '7' ? 'selected' : ''}>Class 7</option>
                                    <option value="8" ${_activeFilterClass === '8' ? 'selected' : ''}>Class 8</option>
                                    <option value="9" ${_activeFilterClass === '9' ? 'selected' : ''}>Class 9</option>
                                    <option value="10" ${_activeFilterClass === '10' ? 'selected' : ''}>Class 10</option>
                                    <option value="11" ${_activeFilterClass === '11' ? 'selected' : ''}>Class 11</option>
                                    <option value="12" ${_activeFilterClass === '12' ? 'selected' : ''}>Class 12</option>
                                </select>
                            </div>

                            <!-- Syllabus Filter -->
                            <div class="d-flex align-items-center">
                                <label class="small text-muted font-weight-bold mr-2 mb-0" style="white-space:nowrap;"><i class="fas fa-book-reader mr-1"></i>Syllabus:</label>
                                <select class="form-control form-control-sm" id="liveFilterSyllabus" style="width:130px; border-radius:6px;" onchange="window.filterLiveSyllabus(this.value, '${containerId}')">
                                    <option value="all" ${_activeFilterSyllabus === 'all' ? 'selected' : ''}>All</option>
                                    <option value="State Syllabus" ${_activeFilterSyllabus === 'State Syllabus' ? 'selected' : ''}>State Only</option>
                                    <option value="CBSE" ${_activeFilterSyllabus === 'CBSE' ? 'selected' : ''}>CBSE Only</option>
                                    <option value="Both" ${_activeFilterSyllabus === 'Both' ? 'selected' : ''}>Both (Shared)</option>
                                </select>
                            </div>

                            <!-- Date Filter Buttons -->
                            <div class="btn-group btn-group-sm flex-wrap" role="group">
                                <button type="button" class="btn ${_activeFilterDate === 'today' ? 'btn-primary' : 'btn-outline-secondary'}" onclick="window.filterLiveDate('today', '', '${containerId}')">Today</button>
                                <button type="button" class="btn ${_activeFilterDate === 'tomorrow' ? 'btn-primary' : 'btn-outline-secondary'}" onclick="window.filterLiveDate('tomorrow', '', '${containerId}')">Tomorrow</button>
                                <button type="button" class="btn ${_activeFilterDate === 'yesterday' ? 'btn-primary' : 'btn-outline-secondary'}" onclick="window.filterLiveDate('yesterday', '', '${containerId}')">Yesterday</button>
                                <button type="button" class="btn ${_activeFilterDate === 'upcoming' ? 'btn-primary' : 'btn-outline-secondary'}" onclick="window.filterLiveDate('upcoming', '', '${containerId}')">Upcoming</button>
                                <button type="button" class="btn ${_activeFilterDate === 'all' ? 'btn-primary' : 'btn-outline-secondary'}" onclick="window.filterLiveDate('all', '', '${containerId}')">All</button>
                            </div>

                            <!-- Specific Date Picker -->
                            <input type="date" class="form-control form-control-sm" id="liveCustomDatePicker" value="${_activeCustomDate}" style="width:145px; border-radius:6px;" title="Pick specific date" onchange="window.filterLiveDate('custom', this.value, '${containerId}')">

                            <!-- Timetable Seen By Eye Button -->
                            <button type="button" class="btn btn-sm btn-outline-success font-weight-bold" style="border-radius:6px; white-space:nowrap;" onclick="window.openTimetableViewersModal()" title="See which students watched this timetable in the app">
                                <i class="fas fa-eye mr-1"></i> Seen
                            </button>
                        </div>

                        <!-- Right: Search Bar -->
                        <div class="d-flex align-items-center" style="min-width:240px; flex:1; max-width:320px;">
                            <div class="input-group input-group-sm">
                                <div class="input-group-prepend">
                                    <span class="input-group-text bg-white border-right-0" style="border-radius:6px 0 0 6px;"><i class="fas fa-search text-muted"></i></span>
                                </div>
                                <input type="text" class="form-control border-left-0" id="liveSearchInput" placeholder="Search subject, teacher, time..." value="${_searchQuery}" style="border-radius:0 6px 6px 0;" oninput="window.filterLiveSearch(this.value, '${containerId}')">
                            </div>
                        </div>

                    </div>
                </div>

                <!-- Live Classes Table -->
                <div class="table-responsive d-none d-md-block" style="max-height: 520px; overflow-y: auto;">
                    <table class="table table-hover mb-0" style="font-size:0.9rem;">
                        <thead style="background:#0f172a; color:#ffffff; position:sticky; top:0; z-index:10;">
                            <tr>
                                <th style="width:150px; font-weight:600; padding:12px 16px;">Date</th>
                                <th style="width:110px; font-weight:600;">Grade</th>
                                <th style="width:160px; font-weight:600;">Subject</th>
                                <th style="min-width:230px; font-weight:600;">Time & Assigned Teacher</th>
                                <th style="width:110px; font-weight:600; text-align:center;">Status</th>
                                <th style="width:120px; font-weight:600; text-align:center;">App Visibility</th>
                                <th style="width:170px; font-weight:600; text-align:center;">Actions</th>
                            </tr>
                        </thead>
                        <tbody id="liveTableBody">
                            ${filtered.length === 0 ? `
                                <tr>
                                    <td colspan="7" class="text-center py-5 text-muted">
                                        <div class="py-3">
                                            <i class="fas fa-calendar-times fa-3x mb-3 text-muted" style="opacity:0.4;"></i>
                                            <h6 class="font-weight-bold">No Scheduled Classes Found</h6>
                                            <p class="small text-muted mb-2">No classes match your current filter criteria or none have been published to the mobile app yet.</p>
                                            <button class="btn btn-sm btn-primary font-weight-bold shadow-sm" onclick="window.openCreateClassModal('${_activeFilterDate === 'custom' && _activeCustomDate ? _activeCustomDate : (_activeFilterDate === 'tomorrow' ? tomorrowStr : todayStr)}')" style="border-radius:6px;">
                                                <i class="fas fa-plus-circle mr-1"></i> Schedule Class for ${_activeFilterDate === 'custom' && _activeCustomDate ? _friendlyDate(_activeCustomDate) : (_activeFilterDate === 'tomorrow' ? 'Tomorrow' : 'Today')}
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ` : filtered.map(item => {
                                const meta = _getSubjectMeta(item.subject);
                                const timeInfo = _parseTimeDetails(item.time);
                                const statusInfo = _parseStatus(item.status);
                                const dateFormatted = _friendlyDate(item.class_date);
                                const isPublished = item.published !== false;

                                // Resolve correct official allotted teacher
                                const assigned = getAssignedFacultyFor(item.subject, item.class_grade || item.roll_no);
                                const isOutdated = isFacultyOutdated(timeInfo.faculty);
                                const isMismatched = !timeInfo.faculty || (assigned.name && timeInfo.faculty.toLowerCase().trim() !== assigned.name.toLowerCase().trim());

                                let facultyBadgeHtml = '';
                                if (isOutdated || isMismatched) {
                                    facultyBadgeHtml = `
                                        <div class="mt-1 d-flex flex-wrap align-items-center" style="gap:4px;">
                                            ${timeInfo.faculty ? `
                                                <span class="badge ${isOutdated ? 'badge-danger' : 'badge-warning'} text-dark" style="font-size:0.75rem; font-weight:600;" title="${isOutdated ? 'Outdated faculty assignment' : 'Does not match official allotment'}">
                                                    <i class="fas ${isOutdated ? 'fa-times-circle text-danger' : 'fa-exclamation-triangle text-warning'} mr-1"></i>${timeInfo.faculty}
                                                </span>
                                            ` : `
                                                <span class="badge badge-secondary" style="font-size:0.75rem;"><i class="fas fa-question-circle mr-1"></i>No Teacher</span>
                                            `}
                                            <button class="btn btn-xs btn-outline-primary" style="font-size:0.72rem; padding:1px 7px; border-radius:4px; font-weight:700;" onclick="window.quickAssignTeacher('${item.id}', '${assigned.id}', '${assigned.name.replace(/'/g, "\\'")}', '${containerId}')" title="Click to assign allotted teacher: ${assigned.name}">
                                                <i class="fas fa-magic mr-1"></i>Assign ${assigned.name}
                                            </button>
                                        </div>
                                    `;
                                } else {
                                    facultyBadgeHtml = `
                                        <div class="mt-1 d-flex align-items-center">
                                            <span class="badge badge-success px-2 py-1" style="font-size:0.78rem; border-radius:4px; font-weight:600;" title="Verified Allotted Teacher">
                                                <i class="fas fa-chalkboard-teacher mr-1"></i>${timeInfo.faculty}
                                            </span>
                                        </div>
                                    `;
                                }

                                let statusBadge = '<span class="badge badge-info px-2 py-1">Upcoming</span>';
                                if (statusInfo.status === 'completed') {
                                    statusBadge = '<span class="badge badge-success px-2 py-1">Completed</span>';
                                } else if (statusInfo.status === 'cancelled') {
                                    statusBadge = '<span class="badge badge-danger px-2 py-1">Cancelled</span>';
                                }

                                return `
                                    <tr id="liveClassRow_${item.id}" style="${!isPublished ? 'opacity:0.65; background:#fafafa;' : ''}">
                                        
                                        <!-- Date -->
                                        <td style="padding:12px 16px; vertical-align:middle;">
                                            <div class="font-weight-bold text-dark">${dateFormatted}</div>
                                            <small class="text-muted">${item.class_date || ''}</small>
                                        </td>

                                        <!-- Grade & Syllabus -->
                                        <td style="vertical-align:middle;">
                                            <span class="badge px-2 py-1" style="background:#e0f2fe; color:#0369a1; font-weight:700; border-radius:6px; font-size:0.8rem;">
                                                ${item.class_grade || item.roll_no || 'Class'}
                                            </span>
                                            ${(() => {
                                                const syl = _resolveLiveItemSyllabus(item);
                                                if (syl === 'CBSE') {
                                                    return '<div class="mt-1"><span class="badge" style="background:#e0f2fe; color:#0284c7; border:1px solid #bae6fd; font-size:0.72rem; font-weight:600;"><i class="fas fa-book mr-1"></i>CBSE</span></div>';
                                                } else if (syl === 'State Syllabus') {
                                                    return '<div class="mt-1"><span class="badge" style="background:#f0fdf4; color:#15803d; border:1px solid #bbf7d0; font-size:0.72rem; font-weight:600;"><i class="fas fa-landmark mr-1"></i>State Syllabus</span></div>';
                                                } else {
                                                    return '<div class="mt-1"><span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-size:0.72rem; font-weight:600;"><i class="fas fa-users mr-1"></i>State & CBSE</span></div>';
                                                }
                                            })()}
                                        </td>

                                        <!-- Subject -->
                                        <td style="vertical-align:middle;">
                                            <span class="badge px-2 py-1 font-weight-bold" style="background:${meta.bg}; color:${meta.color}; border-radius:6px; font-size:0.85rem;">
                                                ${meta.emoji} ${item.subject || 'General'}
                                            </span>
                                            ${(() => {
                                                const sType = timeInfo.sessionType || statusInfo.sessionType;
                                                const nStat = (item.status || '').toLowerCase();
                                                const nTime = (item.time || '').toLowerCase();
                                                if (sType === 'TP' || nStat.split(':').includes('tp') || nStat.includes(':tp') || nStat.includes('test') || nTime.includes('test paper') || nTime.includes('• tp')) {
                                                    return '<span class="badge badge-danger ml-1" style="font-size:0.72rem; font-weight:600;"><i class="fas fa-file-alt mr-1"></i>Test Paper</span>';
                                                } else if (sType === 'QuestionBank' || nStat.split(':').includes('questionbank') || nStat.split(':').includes('qb') || nStat.includes(':qb') || nTime.includes('question bank') || nTime.includes('• qb')) {
                                                    return '<span class="badge ml-1 text-white" style="font-size:0.72rem; font-weight:600; background:#7c3aed;"><i class="fas fa-book-open mr-1"></i>Question Bank</span>';
                                                } else {
                                                    return '<span class="badge badge-light border ml-1 text-muted" style="font-size:0.72rem; font-weight:600;">📖 Regular Class</span>';
                                                }
                                            })()}
                                        </td>

                                        <!-- Time & Faculty -->
                                        <td style="vertical-align:middle;">
                                            <div class="font-weight-bold text-dark" style="font-size:0.92rem;">
                                                <i class="far fa-clock text-muted mr-1"></i>${timeInfo.time}
                                            </div>
                                            ${facultyBadgeHtml}
                                        </td>

                                        <!-- Status Badge -->
                                        <td style="vertical-align:middle; text-align:center;">
                                            ${statusBadge}
                                        </td>

                                        <!-- Published Toggle -->
                                        <td style="vertical-align:middle; text-align:center;">
                                            <button class="btn btn-sm ${isPublished ? 'btn-outline-success' : 'btn-outline-secondary'}" style="font-size:0.75rem; border-radius:20px; padding:3px 10px; font-weight:600;" onclick="window.toggleLiveClassPublish('${item.id}', ${isPublished}, '${containerId}')" title="Click to ${isPublished ? 'Hide from Mobile App' : 'Publish to Mobile App'}">
                                                <i class="fas ${isPublished ? 'fa-eye' : 'fa-eye-slash'} mr-1"></i>${isPublished ? 'Live on App' : 'Hidden'}
                                            </button>
                                        </td>

                                        <!-- Actions -->
                                        <td style="vertical-align:middle; text-align:center;">
                                            <div class="btn-group btn-group-sm" role="group">
                                                <button class="btn btn-outline-success" onclick="window.openTimetableViewersModal('${String(item.class_date || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', '${String(item.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}')" title="See which students viewed this subject" style="border-radius:6px 0 0 6px; padding:4px 9px;">
                                                    <i class="fas fa-eye"></i>
                                                </button>
                                                <button class="btn btn-outline-primary" onclick="window.openEditClassModal('${item.id}')" title="Edit this class session" style="border-radius:0; padding:4px 10px;">
                                                    <i class="fas fa-edit mr-1"></i>Edit
                                                </button>
                                                <button class="btn btn-outline-danger" id="delBtn_${item.id}" onclick="window.deleteLiveClass('${item.id}', this, '${containerId}')" title="Delete from Supabase" style="border-radius:0 6px 6px 0; padding:4px 10px;">
                                                    <i class="fas fa-trash-alt"></i>
                                                </button>
                                            </div>
                                        </td>

                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>

                <!-- Mobile Cards View (Rendered on phones / tablets below 768px) -->
                <div class="d-md-none p-3" id="liveCardsMobileView" style="background:#f8fafc;">
                    ${filtered.length === 0 ? `
                        <div class="text-center py-4 text-muted">
                            <i class="fas fa-calendar-times fa-2x mb-2 text-muted" style="opacity:0.4;"></i>
                            <div class="font-weight-bold">No classes for this selection</div>
                        </div>
                    ` : filtered.map(item => {
                        const meta = _getSubjectMeta(item.subject);
                        const timeInfo = _parseTimeDetails(item.time);
                        const dateFormatted = _friendlyDate(item.class_date);
                        const isPublished = item.published !== false;
                        const syl = _resolveLiveItemSyllabus(item);

                        return `
                            <div class="card mb-3 shadow-sm border-0 live-mobile-card" style="border-radius:12px; overflow:hidden;">
                                <div class="card-body p-3">
                                    <div class="d-flex justify-content-between align-items-start mb-2">
                                        <div>
                                            <span class="badge px-2 py-1" style="background:#e0f2fe; color:#0369a1; font-weight:700; border-radius:6px; font-size:0.85rem;">
                                                ${item.class_grade || item.roll_no || 'Class'}
                                            </span>
                                            <span class="badge ml-1 px-2 py-1" style="background:${syl === 'CBSE' ? '#e0f2fe' : syl === 'State Syllabus' ? '#f0fdf4' : '#f1f5f9'}; color:${syl === 'CBSE' ? '#0284c7' : syl === 'State Syllabus' ? '#15803d' : '#475569'}; border-radius:6px; font-size:0.75rem; font-weight:600;">
                                                ${syl}
                                            </span>
                                        </div>
                                        <div class="text-right">
                                            <span class="badge badge-light border px-2 py-1 font-weight-bold text-dark" style="font-size:0.8rem;">
                                                <i class="far fa-calendar-alt text-primary mr-1"></i>${dateFormatted}
                                            </span>
                                        </div>
                                    </div>

                                    <div class="d-flex align-items-center mb-2">
                                        <span class="badge px-2 py-1 font-weight-bold mr-2" style="background:${meta.bg}; color:${meta.color}; border-radius:6px; font-size:0.92rem;">
                                            ${meta.emoji} ${item.subject || 'General'}
                                        </span>
                                        <div class="font-weight-bold text-dark" style="font-size:0.9rem;">
                                            <i class="far fa-clock text-muted mr-1"></i>${timeInfo.time}
                                        </div>
                                    </div>

                                    ${timeInfo.faculty ? `
                                        <div class="small text-muted mb-3">
                                            <i class="fas fa-chalkboard-teacher text-info mr-1"></i>Teacher: <strong class="text-dark">${timeInfo.faculty}</strong>
                                        </div>
                                    ` : ''}

                                    <!-- Action Buttons Row -->
                                    <div class="d-flex justify-content-between align-items-center pt-2 border-top">
                                        <button class="btn btn-sm ${isPublished ? 'btn-outline-success' : 'btn-outline-secondary'}" style="font-size:0.78rem; border-radius:20px; padding:4px 12px; font-weight:600;" onclick="window.toggleLiveClassPublish('${item.id}', ${isPublished}, '${containerId}')">
                                            <i class="fas ${isPublished ? 'fa-eye' : 'fa-eye-slash'} mr-1"></i>${isPublished ? 'Live on App' : 'Hidden'}
                                        </button>
                                        <div class="btn-group btn-group-sm" role="group">
                                            <button class="btn btn-outline-success" onclick="window.openTimetableViewersModal('${String(item.class_date || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', '${String(item.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}')" title="See who viewed this subject" style="border-radius:6px 0 0 6px; padding:4px 10px;">
                                                <i class="fas fa-eye"></i>
                                            </button>
                                            <button class="btn btn-outline-primary" onclick="window.openEditClassModal('${item.id}')" style="border-radius:0; padding:4px 12px;">
                                                <i class="fas fa-edit mr-1"></i>Edit
                                            </button>
                                            <button class="btn btn-danger font-weight-bold" onclick="window.deleteLiveClass('${item.id}', this, '${containerId}')" style="border-radius:0 6px 6px 0; padding:4px 14px;">
                                                <i class="fas fa-trash-alt mr-1"></i>Delete
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>

                <!-- Footer Summary Bar with Smart Cleanup Actions -->
                <div class="p-3 border-top d-flex flex-wrap justify-content-between align-items-center live-footer-bar" style="background:#f8fafc; font-size:0.85rem; gap:10px;">
                    <div class="text-muted mb-1 mb-sm-0">
                        Showing <strong>${filtered.length}</strong> of <strong>${_liveClasses.length}</strong> class session(s) in cloud database.
                    </div>
                    <div class="d-flex flex-wrap align-items-center live-footer-actions" style="gap:8px;">
                        ${filtered.length > 0 ? `
                            <button type="button" class="btn btn-sm btn-outline-danger font-weight-bold shadow-sm" id="clearFilterClassesBtn" onclick="window.clearCurrentFilterClasses('${containerId}', this)" style="border-radius:8px; padding:8px 14px; touch-action:manipulation;">
                                <i class="fas fa-trash-alt mr-1"></i> Clear Visible (${filtered.length})
                            </button>
                        ` : ''}
                        <button type="button" class="btn btn-sm btn-danger font-weight-bold shadow-sm" id="purgePastClassesBtn" onclick="window.clearPastClasses('${containerId}', this)" style="border-radius:8px; padding:8px 14px; touch-action:manipulation;">
                            <i class="fas fa-broom mr-1"></i> Purge Past Classes (${_liveClasses.filter(c => c && ((c.class_date && c.class_date < todayStr) || String(c.status || '').toLowerCase().includes('completed'))).length})
                        </button>
                    </div>
                </div>

            </div>
        `;

        // Ensure Edit Modal DOM exists
        _injectEditModalDOM();
    }

    // ── Inject Edit Modal DOM ───────────────────────────────────────────
    function _injectEditModalDOM() {
        const existing = document.getElementById('editLiveClassModal');
        if (existing) {
            if (document.getElementById('editClassSyllabus')) return;
            existing.remove();
        }

        const modalDiv = document.createElement('div');
        modalDiv.id = 'editLiveClassModal';
        modalDiv.style.cssText = 'display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(15, 23, 42, 0.6); z-index:99999; backdrop-filter:blur(4px); align-items:center; justify-content:center; padding:15px;';
        modalDiv.innerHTML = `
            <div style="background:#ffffff; border-radius:14px; width:100%; max-width:540px; box-shadow:0 25px 50px -12px rgba(0,0,0,0.25); overflow:hidden; animation:modalPopIn 0.25s ease-out;">
                
                <!-- Modal Header -->
                <div style="background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%); color:#ffffff; padding:16px 20px; display:flex; justify-content:space-between; align-items:center;">
                    <h5 class="mb-0 font-weight-bold" style="font-size:1.1rem;">
                        <i class="fas fa-edit mr-2"></i>Edit Scheduled Class Session
                    </h5>
                    <button type="button" style="background:none; border:none; color:#ffffff; font-size:1.4rem; cursor:pointer; line-height:1;" onclick="window.closeEditClassModal()">&times;</button>
                </div>

                <!-- Modal Body Form -->
                <div style="padding:22px 24px; max-height:80vh; overflow-y:auto;">
                    <input type="hidden" id="editClassId">

                    <!-- Class & Subject Row -->
                    <div class="form-row mb-3">
                        <div class="col-md-6">
                            <label class="font-weight-bold text-dark small mb-1">Class Grade *</label>
                            <select class="form-control" id="editClassGrade" onchange="window.handleEditSubjectOrGradeChange()" required>
                                <option value="Class 6">Class 6</option>
                                <option value="Class 7">Class 7</option>
                                <option value="Class 8">Class 8</option>
                                <option value="Class 9">Class 9</option>
                                <option value="Class 10">Class 10</option>
                                <option value="Class 11">Class 11</option>
                                <option value="Class 12">Class 12</option>
                            </select>
                        </div>
                        <div class="col-md-6">
                            <label class="font-weight-bold text-dark small mb-1">Subject *</label>
                            <select class="form-control" id="editClassSubject" onchange="window.handleEditSubjectOrGradeChange()" required>
                                <option value="Physics">Physics</option>
                                <option value="Chemistry">Chemistry</option>
                                <option value="Maths">Maths</option>
                                <option value="Biology">Biology</option>
                                <option value="Computer Science">Computer Science</option>
                                <option value="No Class">No Class</option>
                            </select>
                        </div>
                    </div>

                    <!-- Date & Session Type Row -->
                    <div class="form-row mb-3">
                        <div class="col-md-6">
                            <label class="font-weight-bold text-dark small mb-1">Scheduled Date *</label>
                            <input type="date" class="form-control" id="editClassDate" required>
                        </div>
                        <div class="col-md-6">
                            <label class="font-weight-bold text-dark small mb-1">Session Type *</label>
                            <select class="form-control" id="editClassSessionType">
                                <option value="Regular">📖 Regular Class</option>
                                <option value="TP">🎯 Test Paper</option>
                                <option value="QuestionBank">📝 Question Bank</option>
                            </select>
                        </div>
                    </div>

                    <!-- Target Syllabus & Status Row -->
                    <div class="form-row mb-3">
                        <div class="col-md-6">
                            <label class="font-weight-bold text-dark small mb-1">Target Syllabus *</label>
                            <select class="form-control" id="editClassSyllabus" required>
                                <option value="Both">Both (State & CBSE)</option>
                                <option value="State Syllabus">State Syllabus</option>
                                <option value="CBSE">CBSE</option>
                            </select>
                        </div>
                        <div class="col-md-6">
                            <label class="font-weight-bold text-dark small mb-1">Session Status</label>
                            <select class="form-control" id="editClassStatus">
                                <option value="upcoming">📖 Upcoming</option>
                                <option value="completed">✅ Completed</option>
                                <option value="cancelled">❌ Cancelled</option>
                            </select>
                        </div>
                    </div>

                    <!-- Time Range Row -->
                    <div class="form-row mb-3">
                        <div class="col-md-6">
                            <label class="font-weight-bold text-dark small mb-1">Start Time (12-Hr)</label>
                            <input type="text" class="form-control" id="editClassStartTime" placeholder="e.g. 03:00 PM">
                        </div>
                        <div class="col-md-6">
                            <label class="font-weight-bold text-dark small mb-1">End Time (12-Hr)</label>
                            <input type="text" class="form-control" id="editClassEndTime" placeholder="e.g. 04:00 PM">
                        </div>
                    </div>

                    <!-- Assigned Faculty -->
                    <div class="form-group mb-3">
                        <div class="d-flex justify-content-between align-items-center mb-1">
                            <label class="font-weight-bold text-dark small mb-0">Assigned Teacher</label>
                            <a href="teacher_allotment.html" target="_blank" class="small text-primary font-weight-bold" style="text-decoration:underline;">
                                <i class="fas fa-external-link-alt mr-1"></i>Allotment Rules
                            </a>
                        </div>
                        <select class="form-control" id="editClassFacultySelect" onchange="window.handleEditFacultySelectChange()">
                            <!-- Populated dynamically -->
                        </select>
                        <div id="editCustomFacultyGroup" style="display:none; margin-top:8px;">
                            <input type="text" class="form-control form-control-sm" id="editCustomFacultyInput" placeholder="Enter teacher's full name">
                        </div>
                        <small id="editClassFacultyHint" class="form-text text-primary font-weight-bold mt-1"></small>
                    </div>

                    <!-- Published Checkbox -->
                    <div class="custom-control custom-checkbox mb-3 p-2 rounded" style="background:#f1f5f9;">
                        <input type="checkbox" class="custom-control-input" id="editClassPublished" checked>
                        <label class="custom-control-label font-weight-bold text-dark small" for="editClassPublished" style="cursor:pointer;">
                            Publish to Mobile App (Students & Faculty see this)
                        </label>
                    </div>

                    <!-- Broadcast Announcement Checkbox -->
                    <div class="custom-control custom-checkbox mb-2">
                        <input type="checkbox" class="custom-control-input" id="editClassBroadcast" checked>
                        <label class="custom-control-label text-muted small" for="editClassBroadcast" style="cursor:pointer;">
                            <i class="fas fa-bullhorn text-warning mr-1"></i> Send reschedule announcement alert to mobile app
                        </label>
                    </div>

                </div>

                <!-- Modal Footer -->
                <div style="background:#f8fafc; padding:14px 20px; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end; gap:10px;">
                    <button type="button" class="btn btn-secondary btn-sm px-3" onclick="window.closeEditClassModal()">Cancel</button>
                    <button type="button" class="btn btn-primary btn-sm px-4 font-weight-bold" id="saveClassEditBtn" onclick="window.saveLiveClassEdit()">
                        <i class="fas fa-save mr-1"></i> Save Changes
                    </button>
                </div>

            </div>
        `;

        document.body.appendChild(modalDiv);
    }

    // Populate faculty dropdown options in edit modal
    function _populateEditFacultyDropdown(selectedFacultyName, assignedTeacher) {
        const select = document.getElementById('editClassFacultySelect');
        if (!select) return;

        let html = `<option value="auto">⚡ Auto (${assignedTeacher.name} - Allotted)</option>`;
        
        // Add options for each teacher in _assignedTeachers
        _assignedTeachers.forEach(t => {
            const gradesStr = Array.isArray(t.grades) ? t.grades.join(', ') : (t.grades || '');
            html += `<option value="${t.id}" data-name="${t.name}">${t.name} (${t.subject} • Classes ${gradesStr})</option>`;
        });

        html += `<option value="none">No Teacher Assigned</option>`;
        html += `<option value="custom">Custom / Other Teacher Name...</option>`;

        select.innerHTML = html;

        // Try to match selected faculty name
        const customGroup = document.getElementById('editCustomFacultyGroup');
        const customInput = document.getElementById('editCustomFacultyInput');

        if (!selectedFacultyName) {
            select.value = 'auto';
            if (customGroup) customGroup.style.display = 'none';
        } else {
            let matched = false;
            for (let i = 0; i < select.options.length; i++) {
                const opt = select.options[i];
                const optName = opt.getAttribute('data-name');
                if (optName && optName.toLowerCase().trim() === selectedFacultyName.toLowerCase().trim()) {
                    select.selectedIndex = i;
                    matched = true;
                    break;
                }
            }
            if (!matched) {
                // If it was the auto allotted teacher
                if (assignedTeacher && assignedTeacher.name.toLowerCase().trim() === selectedFacultyName.toLowerCase().trim()) {
                    select.value = 'auto';
                } else {
                    select.value = 'custom';
                    if (customInput) customInput.value = selectedFacultyName;
                    if (customGroup) customGroup.style.display = 'block';
                }
            } else {
                if (customGroup) customGroup.style.display = 'none';
            }
        }
    }

    // ── Open Edit Modal ─────────────────────────────────────────────────
    // ── Open Create Class Modal ──────────────────────────────────────────
    window.openCreateClassModal = function (prefilledDate) {
        _injectEditModalDOM();
        _currentEditId = null;

        const idInput = document.getElementById('editClassId');
        if (idInput) idInput.value = '';

        const modalTitle = document.querySelector('#editLiveClassModal h5');
        if (modalTitle) {
            modalTitle.innerHTML = '<i class="fas fa-calendar-plus mr-2 text-primary"></i>Schedule New Class Session';
        }
        const saveBtn = document.getElementById('saveClassEditBtn');
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<i class="fas fa-plus-circle mr-1"></i> Schedule Session';
        }

        // Set date: prefilledDate > custom date > today's date
        const targetDate = prefilledDate || (_activeFilterDate === 'custom' && _activeCustomDate ? _activeCustomDate : _getLocalDateStr(0));
        const dateInput = document.getElementById('editClassDate');
        if (dateInput) dateInput.value = targetDate;

        // Grade
        const gradeInput = document.getElementById('editClassGrade');
        if (gradeInput) {
            gradeInput.value = (_activeFilterClass !== 'all' ? _activeFilterClass : 'Class 10');
        }

        // Subject
        const subjectInput = document.getElementById('editClassSubject');
        if (subjectInput) subjectInput.value = 'Physics';

        // Syllabus
        const sylInput = document.getElementById('editClassSyllabus');
        if (sylInput) {
            sylInput.value = (_activeFilterSyllabus !== 'all' ? _activeFilterSyllabus : 'Both');
        }

        // Session Type
        const sessType = document.getElementById('editClassSessionType');
        if (sessType) sessType.value = 'Regular';

        // Status
        const statusEl = document.getElementById('editClassStatus');
        if (statusEl) statusEl.value = 'upcoming';

        // Default Times
        const sTimeEl = document.getElementById('editClassStartTime');
        if (sTimeEl) sTimeEl.value = '05:30 PM';
        const eTimeEl = document.getElementById('editClassEndTime');
        if (eTimeEl) eTimeEl.value = '07:00 PM';

        // Published & Broadcast
        const pubEl = document.getElementById('editClassPublished');
        if (pubEl) pubEl.checked = true;
        const bcEl = document.getElementById('editClassBroadcast');
        if (bcEl) bcEl.checked = true;

        // Auto Faculty sync
        window.handleEditSubjectOrGradeChange();

        // Display modal
        const modal = document.getElementById('editLiveClassModal');
        if (modal) modal.style.display = 'flex';
    };

    window.openEditClassModal = function (classId) {
        _injectEditModalDOM();
        const item = _liveClasses.find(c => c.id === classId);
        if (!item) {
            alert('Class record not found.');
            return;
        }

        _currentEditId = classId;
        document.getElementById('editClassId').value = classId;

        const modalTitle = document.querySelector('#editLiveClassModal h5');
        if (modalTitle) {
            modalTitle.innerHTML = '<i class="fas fa-edit mr-2"></i>Edit Scheduled Class Session';
        }
        const saveBtn = document.getElementById('saveClassEditBtn');
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<i class="fas fa-save mr-1"></i> Save Changes';
        }

        // Populate fields
        const rawGrade = String(item.class_grade || item.roll_no || 'Class 10');
        const formattedGrade = rawGrade.startsWith('Class') ? rawGrade : 'Class ' + rawGrade;
        document.getElementById('editClassGrade').value = formattedGrade;
        document.getElementById('editClassSubject').value = item.subject || 'Physics';
        document.getElementById('editClassDate').value = item.class_date || '';
        // Populate editClassSyllabus
        // Populate editClassSyllabus
        const detectedSyl = _resolveLiveItemSyllabus(item);
        const sylInput = document.getElementById('editClassSyllabus');
        if (sylInput) sylInput.value = detectedSyl;

        const timeInfo = _parseTimeDetails(item.time);
        let sTime = '';
        let eTime = '';
        if (timeInfo.time.includes('-')) {
            const tParts = timeInfo.time.split('-');
            sTime = tParts[0].trim();
            eTime = tParts[1].trim();
        } else {
            sTime = timeInfo.time;
        }
        document.getElementById('editClassStartTime').value = sTime;
        document.getElementById('editClassEndTime').value = eTime;

        // Setup assigned teacher dropdown
        const assigned = getAssignedFacultyFor(item.subject, formattedGrade);
        _populateEditFacultyDropdown(timeInfo.faculty, assigned);

        const hintEl = document.getElementById('editClassFacultyHint');
        if (hintEl) {
            hintEl.innerHTML = `<i class="fas fa-check-circle mr-1"></i>Official Allotted Teacher for ${formattedGrade} ${item.subject}: <strong>${assigned.name}</strong>`;
        }

        const statusInfo = _parseStatus(item.status);
        document.getElementById('editClassStatus').value = statusInfo.status || 'upcoming';

        const normStatus = (item.status || '').toLowerCase();
        const normTime = (item.time || '').toLowerCase();
        let detectedType = 'Regular';
        if (normStatus.split(':').includes('tp') || normStatus.includes(':tp') || normStatus.includes('test') || normTime.includes('test paper') || normTime.includes('• tp') || timeInfo.sessionType === 'TP' || statusInfo.sessionType === 'TP') {
            detectedType = 'TP';
        } else if (normStatus.split(':').includes('questionbank') || normStatus.split(':').includes('qb') || normStatus.includes(':qb') || normTime.includes('question bank') || normTime.includes('• qb') || timeInfo.sessionType === 'QuestionBank' || statusInfo.sessionType === 'QuestionBank') {
            detectedType = 'QuestionBank';
        }
        const sessionTypeEl = document.getElementById('editClassSessionType');
        if (sessionTypeEl) sessionTypeEl.value = detectedType;
        document.getElementById('editClassPublished').checked = item.published !== false;

        // Display modal
        const modal = document.getElementById('editLiveClassModal');
        modal.style.display = 'flex';
    };

    window.closeEditClassModal = function () {
        const modal = document.getElementById('editLiveClassModal');
        if (modal) modal.style.display = 'none';
        _currentEditId = null;
    };

    window.handleEditFacultySelectChange = function () {
        const select = document.getElementById('editClassFacultySelect');
        const customGroup = document.getElementById('editCustomFacultyGroup');
        if (select && customGroup) {
            customGroup.style.display = (select.value === 'custom') ? 'block' : 'none';
        }
    };

    window.handleEditSubjectOrGradeChange = function () {
        const grade = document.getElementById('editClassGrade').value;
        const subject = document.getElementById('editClassSubject').value;
        const assigned = getAssignedFacultyFor(subject, grade);

        const select = document.getElementById('editClassFacultySelect');
        const hintEl = document.getElementById('editClassFacultyHint');

        if (hintEl) {
            hintEl.innerHTML = `<i class="fas fa-check-circle mr-1"></i>Official Allotted Teacher for ${grade} ${subject}: <strong>${assigned.name}</strong>`;
        }

        if (select) {
            const autoOpt = select.querySelector('option[value="auto"]');
            if (autoOpt) {
                autoOpt.textContent = `⚡ Auto (${assigned.name} - Allotted)`;
            }
            // If on auto, keep it on auto
            if (select.value === 'auto') {
                // perfect
            }
        }
    };

    // ── Save Class Edit to Supabase ─────────────────────────────────────
    window.saveLiveClassEdit = async function () {
        const classId = _currentEditId || document.getElementById('editClassId').value;

        const sb = _getSb();
        if (!sb) {
            alert('Supabase client not available.');
            return;
        }

        const saveBtn = document.getElementById('saveClassEditBtn');
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Saving...';
        }

        try {
            const classGrade = document.getElementById('editClassGrade').value;
            const subject = document.getElementById('editClassSubject').value;
            const classDate = document.getElementById('editClassDate').value;
            const startTime = document.getElementById('editClassStartTime').value.trim();
            const endTime = document.getElementById('editClassEndTime').value.trim();
            const status = document.getElementById('editClassStatus').value;
            const published = document.getElementById('editClassPublished').checked;
            const doBroadcast = document.getElementById('editClassBroadcast').checked;

            // Resolve selected faculty
            const facultySelect = document.getElementById('editClassFacultySelect');
            let facultyName = '';
            let facultyId = '';

            if (facultySelect) {
                const val = facultySelect.value;
                if (val === 'auto') {
                    const assigned = getAssignedFacultyFor(subject, classGrade);
                    facultyName = assigned.name;
                    facultyId = assigned.id;
                } else if (val === 'none') {
                    facultyName = '';
                    facultyId = '';
                } else if (val === 'custom') {
                    const customInput = document.getElementById('editCustomFacultyInput');
                    facultyName = customInput ? customInput.value.trim() : '';
                    facultyId = '';
                } else {
                    facultyId = val;
                    if (facultySelect.selectedOptions && facultySelect.selectedOptions[0]) {
                        facultyName = facultySelect.selectedOptions[0].getAttribute('data-name') || '';
                    }
                }
            }

            const cleanStartTime = startTime.replace(/•.*$/, '').replace(/[\u2013\u2014]/g, '-').trim();
            const cleanEndTime = endTime.replace(/•.*$/, '').replace(/[\u2013\u2014]/g, '-').trim();
            let timeStr = cleanStartTime;
            if (cleanStartTime && cleanEndTime) {
                timeStr = `${cleanStartTime} - ${cleanEndTime}`;
            }

            const targetSyl = document.getElementById('editClassSyllabus') ? document.getElementById('editClassSyllabus').value : 'Both';
            const sessTypeEl = document.getElementById('editClassSessionType');
            const sessType = sessTypeEl ? sessTypeEl.value : 'Regular';
            const sessionTag = (sessType === 'TP' || sessType.toLowerCase().includes('tp') || sessType.toLowerCase().includes('test'))
                ? 'Test Paper'
                : (sessType === 'QuestionBank' || sessType.toLowerCase().includes('question') || sessType.toLowerCase().includes('qb'))
                ? 'Question Bank'
                : 'Regular Class';
            const statusTag = (sessType === 'TP' || sessType.toLowerCase().includes('tp') || sessType.toLowerCase().includes('test'))
                ? 'TP'
                : (sessType === 'QuestionBank' || sessType.toLowerCase().includes('question') || sessType.toLowerCase().includes('qb'))
                ? 'QuestionBank'
                : '';

            const timeParts = [timeStr];
            if (targetSyl === 'CBSE') {
                timeParts.push('CBSE');
            } else if (targetSyl === 'State Syllabus') {
                timeParts.push('State Syllabus');
            }
            if (sessionTag && sessionTag !== 'Regular' && sessionTag !== 'Regular Class') {
                timeParts.push(sessionTag);
            }
            if (facultyName) {
                timeParts.push(facultyName);
            }

            const finalTime = timeParts.join(' • ');
            const sylTag = targetSyl === 'CBSE' ? 'CBSE' : targetSyl === 'State Syllabus' ? 'State' : '';
            const finalStatus = [
                status,
                sylTag,
                statusTag,
                facultyId || (facultyName ? 'fac' : '')
            ].filter(Boolean).join(':');

            // 1. Save (Update or Insert) in Supabase classes table
            const recordPayload = {
                class_grade: classGrade,
                roll_no: classGrade,
                subject: subject,
                class_date: classDate,
                time: finalTime,
                status: finalStatus,
                published: published
            };

            if (classId) {
                const { error: updErr } = await sb.from('classes').update(recordPayload).eq('id', classId);
                if (updErr) {
                    console.error('[LiveTimetable] Update error:', updErr);
                    throw updErr;
                }
                _showToast(`✅ Updated ${classGrade} ${subject} (${targetSyl})!`);
            } else {
                const { error: insErr } = await sb.from('classes').insert([recordPayload]);
                if (insErr) {
                    console.error('[LiveTimetable] Insert error:', insErr);
                    throw insErr;
                }
                _showToast(`✅ Scheduled new ${classGrade} ${subject} (${targetSyl})!`);
            }

            // 2. Broadcast announcement if requested
            if (doBroadcast) {
                try {
                    const sylSuffix = targetSyl && targetSyl !== 'Both' ? ' (' + targetSyl + ')' : '';
                    const boardDesc = (targetSyl || 'Both') + ' Board';
                    const annPayload = {
                        title: `🔄 Schedule Update: ${classGrade} - ${subject}${sylSuffix}`,
                        description: `Class scheduled for ${_friendlyDate(classDate)} has been updated: Time is ${timeStr}${facultyName ? ' with ' + facultyName : ''} (${boardDesc}). Check your mobile app schedule.`,
                        icon: 'calendar',
                        icon_bg: '#E0F2FE',
                        icon_color: '#0284C7',
                        time_label: 'Just now',
                        author: facultyName || 'Center Admin',
                        tag: 'Timetable',
                        important: true
                    };
                    const { error: annErr } = await sb.from('announcements').insert(annPayload);
                    if (annErr) {
                        const { author, tag, ...cleanAnn } = annPayload;
                        await sb.from('announcements').insert(cleanAnn);
                    }

                    // Dispatch push notification to students of this class and syllabus
                    if (typeof sendExpoPushNotification === 'function') {
                        await sendExpoPushNotification({
                            title: `🔄 Schedule Update: ${classGrade} - ${subject}${sylSuffix}`,
                            message: `Class date: ${_friendlyDate(classDate)} | Time: ${timeStr}${facultyName ? ' with ' + facultyName : ''}`,
                            targetClass: classGrade,
                            targetSyllabus: targetSyl
                        });
                    }
                } catch (bErr) {
                    console.warn('[LiveTimetable] Broadcast announcement failed:', bErr);
                }
            }

            // Update local memory immediately
            const idx = _liveClasses.findIndex(c => String(c.id) === String(classId));
            if (idx !== -1) {
                _liveClasses[idx] = {
                    ..._liveClasses[idx],
                    class_grade: classGrade,
                    roll_no: classGrade,
                    subject: subject,
                    class_date: classDate,
                    time: finalTime,
                    status: finalStatus,
                    published: published,
                    board: targetSyl,
                    target_syllabus: targetSyl,
                    syllabus: targetSyl
                };
            }

            // Broadcast to mobile app so student & faculty phones refresh immediately
            await _broadcastClassesChange();

            window.closeEditClassModal();
            _showToast(classId ? 'Class session updated successfully in Supabase!' : 'New class session scheduled and published live to mobile app!');

            // Immediately reload live classes and refresh UI table
            await loadLiveClasses(_currentPlatformContainerId);
            updateBadgeCounters();
            renderPlatform(_currentPlatformContainerId);
            updateBadgeCounters();

            // Refresh from Supabase to guarantee complete multi-client sync
            try {
                await loadLiveClasses(_currentPlatformContainerId);
            } catch (refErr) {
                console.warn('[LiveTimetable] Refetch warning:', refErr);
            }
        } catch (err) {
            alert('Failed to update class: ' + (err.message || err));
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.innerHTML = '<i class="fas fa-save mr-1"></i> Save Changes';
            }
        }
    };

    // ── Quick Assign Teacher to Single Class ─────────────────────────────
    window.quickAssignTeacher = async function (classId, facultyId, facultyName, containerId) {
        if (!classId) return;
        const item = _liveClasses.find(c => c.id === classId);
        if (!item) return;

        const sb = _getSb();
        if (!sb) {
            alert('Supabase client not ready.');
            return;
        }

        const timeInfo = _parseTimeDetails(item.time);
        const statusInfo = _parseStatus(item.status);
        const sessType = timeInfo.sessionType || statusInfo.sessionType || 'Regular';
        const sessionTag = (sessType === 'TP' || sessType.toLowerCase().includes('tp') || sessType.toLowerCase().includes('test'))
            ? 'Test Paper'
            : (sessType === 'QuestionBank' || sessType.toLowerCase().includes('question') || sessType.toLowerCase().includes('qb'))
            ? 'Question Bank'
            : '';
        const statusTag = (sessType === 'TP' || sessType.toLowerCase().includes('tp') || sessType.toLowerCase().includes('test'))
            ? 'TP'
            : (sessType === 'QuestionBank' || sessType.toLowerCase().includes('question') || sessType.toLowerCase().includes('qb'))
            ? 'QuestionBank'
            : '';

        const timeParts = [timeInfo.time];
        const boardPart = timeInfo.board || (statusInfo.board === 'State' ? 'State Syllabus' : statusInfo.board);
        if (boardPart === 'CBSE' || boardPart === 'State Syllabus') timeParts.push(boardPart);
        if (sessionTag) timeParts.push(sessionTag);
        if (facultyName) timeParts.push(facultyName);
        const newTime = timeParts.join(' • ');

        const baseStat = statusInfo.status || 'upcoming';
        const sylStat = statusInfo.board || (timeInfo.board === 'CBSE' ? 'CBSE' : timeInfo.board === 'State Syllabus' ? 'State' : '');
        const newStatus = [
            baseStat,
            sylStat,
            statusTag,
            facultyId || 'fac'
        ].filter(Boolean).join(':');

        try {
            const { error } = await sb.from('classes').update({
                time: newTime,
                status: newStatus
            }).eq('id', classId);

            if (error) throw error;

            item.time = newTime;
            item.status = newStatus;

            await _broadcastClassesChange();
            _showToast(`Assigned ${facultyName} to ${item.class_grade || item.roll_no} ${item.subject}!`);
            renderPlatform(containerId);
        } catch (err) {
            alert('Failed to assign teacher: ' + (err.message || err));
        }
    };

    // ── Reassign All Live Classes to Allotted Teachers ────────────────────
    window.reassignAllLiveClasses = async function (containerId) {
        if (!_liveClasses || _liveClasses.length === 0) {
            alert('No live class sessions found to reassign.');
            return;
        }

        const sb = _getSb();
        if (!sb) {
            alert('Supabase client not ready.');
            return;
        }

        // Make sure we have latest assigned teachers
        await loadAssignedTeachers();

        // Find classes that need fixing or updating
        const itemsToUpdate = [];
        for (const item of _liveClasses) {
            const timeInfo = _parseTimeDetails(item.time);
            const statusInfo = _parseStatus(item.status);
            const assigned = getAssignedFacultyFor(item.subject, item.class_grade || item.roll_no);

            const isOutdated = isFacultyOutdated(timeInfo.faculty);
            const isMismatched = !timeInfo.faculty || (assigned.name && timeInfo.faculty.toLowerCase().trim() !== assigned.name.toLowerCase().trim());
            const isStatusIdWrong = !statusInfo.facultyId || (assigned.id && statusInfo.facultyId !== assigned.id);

            if (isOutdated || isMismatched || isStatusIdWrong) {
                const sessType = timeInfo.sessionType || statusInfo.sessionType || 'Regular';
                const sessionTag = (sessType === 'TP' || sessType.toLowerCase().includes('tp') || sessType.toLowerCase().includes('test'))
                    ? 'Test Paper'
                    : (sessType === 'QuestionBank' || sessType.toLowerCase().includes('question') || sessType.toLowerCase().includes('qb'))
                    ? 'Question Bank'
                    : '';
                const statusTag = (sessType === 'TP' || sessType.toLowerCase().includes('tp') || sessType.toLowerCase().includes('test'))
                    ? 'TP'
                    : (sessType === 'QuestionBank' || sessType.toLowerCase().includes('question') || sessType.toLowerCase().includes('qb'))
                    ? 'QuestionBank'
                    : '';

                const timeParts = [timeInfo.time];
                const boardPart = timeInfo.board || (statusInfo.board === 'State' ? 'State Syllabus' : statusInfo.board);
                if (boardPart === 'CBSE' || boardPart === 'State Syllabus') timeParts.push(boardPart);
                if (sessionTag) timeParts.push(sessionTag);
                if (assigned.name) timeParts.push(assigned.name);
                const newTime = timeParts.join(' • ');

                const baseStat = statusInfo.status || 'upcoming';
                const sylStat = statusInfo.board || (timeInfo.board === 'CBSE' ? 'CBSE' : timeInfo.board === 'State Syllabus' ? 'State' : '');
                const newStatus = [
                    baseStat,
                    sylStat,
                    statusTag,
                    assigned.id
                ].filter(Boolean).join(':');
                itemsToUpdate.push({
                    id: item.id,
                    oldName: timeInfo.faculty || '(None)',
                    newName: assigned.name,
                    newTime,
                    newStatus,
                    item
                });
            }
        }

        if (itemsToUpdate.length === 0) {
            _showToast('✅ All class sessions already have the correct allotted teachers!');
            return;
        }

        if (!confirm(`Found ${itemsToUpdate.length} class session(s) with outdated, mismatched, or missing teachers.\n\nDo you want to automatically assign the official allotted teachers to these sessions now?`)) {
            return;
        }

        const btn = document.getElementById('reassignLiveBtn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Syncing Teachers...';
        }

        let updatedCount = 0;
        try {
            for (const upd of itemsToUpdate) {
                const { error } = await sb.from('classes').update({
                    time: upd.newTime,
                    status: upd.newStatus
                }).eq('id', upd.id);

                if (!error) {
                    upd.item.time = upd.newTime;
                    upd.item.status = upd.newStatus;
                    updatedCount++;
                } else {
                    console.warn('[LiveTimetable] Error updating session ' + upd.id, error);
                }
            }

            await _broadcastClassesChange();
            _showToast(`✅ Successfully synced & assigned official teachers to ${updatedCount} session(s)!`);
            renderPlatform(containerId);
        } catch (err) {
            alert('Error during batch re-assignment: ' + (err.message || err));
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-user-check mr-1"></i> Sync & Fix All Teachers';
            }
        }
    };

    // ── Delete Class Session ────────────────────────────────────────────
    window.deleteLiveClass = async function (classId, btn, containerId) {
        if (!classId) return;

        // 2-step confirmation
        if (btn && btn.getAttribute('data-confirming') !== 'true') {
            btn.setAttribute('data-confirming', 'true');
            const origHtml = btn.innerHTML;
            btn.className = 'btn btn-warning font-weight-bold';
            btn.innerHTML = '<i class="fas fa-exclamation-triangle mr-1"></i> Confirm?';

            setTimeout(() => {
                if (document.body.contains(btn)) {
                    btn.removeAttribute('data-confirming');
                    btn.className = 'btn btn-outline-danger';
                    btn.innerHTML = origHtml;
                }
            }, 3500);
            return;
        }

        const sb = _getSb();
        if (!sb) {
            alert('Supabase client not ready.');
            return;
        }

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        }

        try {
            const { error } = await sb.from('classes').delete().eq('id', classId);
            if (error) {
                console.error('[LiveTimetable] Delete error:', error);
                throw error;
            }

            // Remove from local list
            _liveClasses = _liveClasses.filter(c => c.id !== classId);
            await _broadcastClassesChange();
            _showToast('Class deleted from mobile app database.');
            renderPlatform(containerId);
            updateBadgeCounters();
        } catch (err) {
            alert('Failed to delete class: ' + (err.message || err));
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-trash-alt"></i>';
            }
        }
    };

    // ── Toggle Published / Visibility ───────────────────────────────────
    window.toggleLiveClassPublish = async function (classId, currentStatus, containerId) {
        const sb = _getSb();
        if (!sb) return;

        const newStatus = !currentStatus;
        try {
            const { error } = await sb.from('classes').update({ published: newStatus }).eq('id', classId);
            if (error) throw error;

            const idx = _liveClasses.findIndex(c => c.id === classId);
            if (idx !== -1) {
                _liveClasses[idx].published = newStatus;
            }

            await _broadcastClassesChange();
            _showToast(newStatus ? 'Class is now LIVE on mobile app!' : 'Class is now HIDDEN from mobile app.');
            renderPlatform(containerId);
            updateBadgeCounters();
        } catch (err) {
            alert('Failed to toggle class status: ' + (err.message || err));
        }
    };

    // ── Mobile-Safe In-Page Confirmation Modal (avoids blocked window.confirm on mobile) ──
    function _openTimetableConfirmModal({ title, message, confirmLabel, onConfirm }) {
        let modal = document.getElementById('timetableConfirmModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'timetableConfirmModal';
            modal.style.cssText = 'display:none; position:fixed; top:0; left:0; right:0; bottom:0; width:100%; height:100%; background:rgba(15, 23, 42, 0.65); z-index:999999; align-items:center; justify-content:center; padding:16px;';
            modal.innerHTML = `
                <div style="background:#ffffff; border-radius:14px; width:100%; max-width:420px; box-shadow:0 25px 50px -12px rgba(0,0,0,0.3); overflow:hidden;">
                    <div style="background:#dc2626; color:#ffffff; padding:14px 18px; display:flex; justify-content:space-between; align-items:center;">
                        <h6 class="mb-0 font-weight-bold" id="ttConfirmTitle" style="font-size:1rem;">Confirm Action</h6>
                        <button type="button" id="ttConfirmCloseX" style="background:none; border:none; color:#ffffff; font-size:1.4rem; line-height:1; padding:0 4px; cursor:pointer;">&times;</button>
                    </div>
                    <div style="padding:18px; font-size:0.92rem; color:#334155; line-height:1.5;" id="ttConfirmBody"></div>
                    <div style="padding:12px 18px 18px; display:flex; gap:10px; justify-content:flex-end;">
                        <button type="button" class="btn btn-light border font-weight-bold" id="ttConfirmCancelBtn" style="flex:1; min-height:44px; border-radius:8px; touch-action:manipulation;">Cancel</button>
                        <button type="button" class="btn btn-danger font-weight-bold" id="ttConfirmOkBtn" style="flex:1; min-height:44px; border-radius:8px; touch-action:manipulation;">Confirm</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }

        const titleEl = document.getElementById('ttConfirmTitle');
        const bodyEl = document.getElementById('ttConfirmBody');
        const okBtn = document.getElementById('ttConfirmOkBtn');
        const cancelBtn = document.getElementById('ttConfirmCancelBtn');
        const closeX = document.getElementById('ttConfirmCloseX');

        if (titleEl) titleEl.textContent = title || 'Confirm Action';
        if (bodyEl) bodyEl.innerHTML = message || '';
        if (okBtn) okBtn.textContent = confirmLabel || 'Confirm';

        const closeModal = () => {
            modal.style.display = 'none';
        };

        cancelBtn.onclick = closeModal;
        closeX.onclick = closeModal;
        modal.onclick = (e) => {
            if (e.target === modal) closeModal();
        };
        okBtn.onclick = async () => {
            closeModal();
            if (typeof onConfirm === 'function') {
                await onConfirm();
            }
        };

        modal.style.display = 'flex';
    }

    async function _deleteClassIdsInBatches(sb, ids) {
        const BATCH_SIZE = 50;
        for (let i = 0; i < ids.length; i += BATCH_SIZE) {
            const chunk = ids.slice(i, i + BATCH_SIZE);
            const { error } = await sb.from('classes').delete().in('id', chunk);
            if (error) throw error;
        }
    }

    // ── Clear Past Classes (All classes scheduled before today) ───────────────
    window.clearPastClasses = async function (containerId, btn) {
        const todayStr = _getLocalDateStr(0);

        // Purge any class scheduled before today OR marked completed
        const toPurge = _liveClasses.filter(c => {
            if (!c) return false;
            const isPast = Boolean(c.class_date && c.class_date < todayStr);
            const normStatus = (c.status || '').toLowerCase();
            const isCompleted = normStatus.split(':').includes('completed') || normStatus.includes('completed');
            return isPast || isCompleted;
        });

        if (toPurge.length === 0) {
            _showToast('No past or completed classes found to clean up.', true);
            return;
        }

        _openTimetableConfirmModal({
            title: 'Purge Past Classes',
            message: `Purge <strong>${toPurge.length}</strong> past / completed class session(s) scheduled before today (<strong>${todayStr}</strong>)?<br><br><span class="text-muted small">This will remove them from the Mobile App cloud database permanently.</span>`,
            confirmLabel: `Yes, Purge (${toPurge.length})`,
            onConfirm: async () => {
                const sb = _getSb();
                if (!sb) {
                    _showToast('Supabase database client not available.', true);
                    return;
                }

                if (btn) {
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Purging...';
                }

                try {
                    const purgeIds = toPurge.map(c => c.id).filter(Boolean);
                    if (purgeIds.length === 0) return;

                    await _deleteClassIdsInBatches(sb, purgeIds);

                    const purgeIdSet = new Set(purgeIds);
                    _liveClasses = _liveClasses.filter(c => !purgeIdSet.has(c.id));

                    // Broadcast to mobile app
                    await _broadcastClassesChange();

                    _showToast(`Successfully purged ${purgeIds.length} past class session(s).`);
                    renderPlatform(containerId);
                    updateBadgeCounters();
                } catch (err) {
                    console.error('[LiveTimetable] Purge error:', err);
                    _showToast('Failed to purge classes: ' + (err.message || err), true);
                } finally {
                    if (btn) {
                        btn.disabled = false;
                        btn.innerHTML = '<i class="fas fa-broom mr-1"></i> Purge Past Classes';
                    }
                }
            }
        });
    };

    // ── Clear Visible Classes for Active Filter (e.g. Yesterday, Today, or specific date) ──
    window.clearCurrentFilterClasses = async function (containerId, btn) {
        const todayStr = _getLocalDateStr(0);
        const tomorrowStr = _getLocalDateStr(1);
        const yesterdayStr = _getLocalDateStr(-1);

        // Compute currently filtered items
        const toClear = _liveClasses.filter(item => {
            if (_activeFilterClass !== 'all') {
                const itemGrade = String(item.class_grade || item.roll_no || '').replace('Class ', '').trim();
                const filterGrade = _activeFilterClass.replace('Class ', '').trim();
                if (itemGrade !== filterGrade) return false;
            }
            if (_activeFilterSyllabus !== 'all') {
                const itemSyl = _resolveLiveItemSyllabus(item);
                if (_activeFilterSyllabus === 'State Syllabus') {
                    if (itemSyl !== 'State Syllabus' && itemSyl !== 'Both') return false;
                } else if (_activeFilterSyllabus === 'CBSE') {
                    if (itemSyl !== 'CBSE' && itemSyl !== 'Both') return false;
                } else if (_activeFilterSyllabus === 'Both') {
                    if (itemSyl !== 'Both') return false;
                }
            }
            if (_activeFilterDate === 'today' && item.class_date !== todayStr) return false;
            if (_activeFilterDate === 'tomorrow' && item.class_date !== tomorrowStr) return false;
            if (_activeFilterDate === 'yesterday' && item.class_date !== yesterdayStr) return false;
            if (_activeFilterDate === 'upcoming' && item.class_date < todayStr) return false;
            if (_activeFilterDate === 'custom' && _activeCustomDate && item.class_date !== _activeCustomDate) return false;
            return true;
        });

        if (toClear.length === 0) {
            _showToast('No classes found in current view to clear.', true);
            alert('No classes found in the current view to clear.');
            return;
        }

        let scopeLabel = 'current view';
        if (_activeFilterDate === 'yesterday') scopeLabel = `YESTERDAY (${yesterdayStr})`;
        else if (_activeFilterDate === 'today') scopeLabel = `TODAY (${todayStr})`;
        else if (_activeFilterDate === 'tomorrow') scopeLabel = `TOMORROW (${tomorrowStr})`;
        else if (_activeFilterDate === 'custom' && _activeCustomDate) scopeLabel = `DATE (${_activeCustomDate})`;

        _openTimetableConfirmModal({
            title: 'Clear Visible Classes',
            message: `Delete all <strong>${toClear.length}</strong> class session(s) scheduled for <strong>${scopeLabel}</strong> from the Mobile App database?<br><br><span class="text-muted small">This will remove them immediately from student &amp; faculty dashboards.</span>`,
            confirmLabel: `Yes, Delete (${toClear.length})`,
            onConfirm: async () => {
                const sb = _getSb();
                if (!sb) {
                    _showToast('Supabase client not ready.', true);
                    return;
                }

                if (btn) {
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Deleting...';
                }

                try {
                    const clearIds = toClear.map(c => c.id).filter(Boolean);
                    if (clearIds.length === 0) return;

                    await _deleteClassIdsInBatches(sb, clearIds);

                    const idSet = new Set(clearIds);
                    _liveClasses = _liveClasses.filter(c => !idSet.has(c.id));

                    // Broadcast to mobile app
                    await _broadcastClassesChange();

                    _showToast(`Successfully deleted ${clearIds.length} class(es) from mobile app.`);
                    renderPlatform(containerId);
                    updateBadgeCounters();
                } catch (err) {
                    console.error('[LiveTimetable] Clear error:', err);
                    _showToast('Failed to clear classes: ' + (err.message || err), true);
                } finally {
                    if (btn) {
                        btn.disabled = false;
                        btn.innerHTML = '<i class="fas fa-trash-alt mr-1"></i> Clear Visible Schedule';
                    }
                }
            }
        });
    };

    // ── Filter Handlers ─────────────────────────────────────────────────
    window.filterLiveSyllabus = function (val, containerId) {
        _activeFilterSyllabus = val;
        renderPlatform(containerId);
    };

    window.filterLiveClass = function (val, containerId) {
        _activeFilterClass = val;
        renderPlatform(containerId);
    };

    window.filterLiveDate = function (type, customVal, containerId) {
        _activeFilterDate = type;
        if (type === 'custom') {
            _activeCustomDate = customVal;
        } else {
            _activeCustomDate = '';
        }
        renderPlatform(containerId);
    };

    window.filterLiveSearch = function (query, containerId) {
        _searchQuery = (query || '').trim();
        renderPlatform(containerId);
    };

    window.refreshLiveTimetable = async function (containerId) {
        const btn = document.getElementById('refreshLiveBtn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Refreshing...';
        }
        await loadLiveClasses(containerId);
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-sync-alt mr-1"></i> Refresh Data';
        }
        _showToast('Live App Timetable refreshed from Supabase.');
    };

    // ── Realtime Synchronization ────────────────────────────────────────
    function _setupRealtime(containerId) {
        const sb = _getSb();
        if (!sb || typeof sb.channel !== 'function') return;

        try {
            if (_realtimeChannel) {
                sb.removeChannel(_realtimeChannel);
            }

            _realtimeChannel = sb
                .channel('live-timetable-realtime')
                .on('postgres_changes', { event: '*', schema: 'public', table: 'classes' }, payload => {
                    console.log('[LiveTimetable] Realtime event on classes:', payload.eventType);
                    loadLiveClasses(containerId);
                })
                .on('postgres_changes', { event: '*', schema: 'public', table: 'teachers' }, () => {
                    console.log('[LiveTimetable] Realtime event on teachers allotment update');
                    loadAssignedTeachers().then(() => renderPlatform(containerId));
                })
                .subscribe();
        } catch (e) {
            console.warn('[LiveTimetable] Realtime setup failed:', e);
        }
    }

    // ── Initialize on container ─────────────────────────────────────────
    window.initLiveAppTimetable = function (containerId) {
        const targetId = containerId || 'liveTimetablePlatform';
        loadLiveClasses(targetId);
        _setupRealtime(targetId);
    };

    // Hook into window.shareTimetableToApp so it automatically refreshes
    const originalShare = window.shareTimetableToApp;
    if (typeof originalShare === 'function') {
        window.shareTimetableToApp = async function () {
            await originalShare.apply(this, arguments);
            setTimeout(() => {
                if (typeof window.initLiveAppTimetable === 'function') {
                    window.initLiveAppTimetable('liveTimetablePlatform');
                }
            }, 1000);
        };
    }

    // ── Timetable Read Receipts (Eye Icon Modal — Day + Per-Subject Tracking) ──
    let _ttViewersState = null;

    function _getActiveTimetableDateIso() {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        if (_activeFilterDate === 'custom' && _activeCustomDate) return _activeCustomDate;
        if (_activeFilterDate === 'tomorrow') {
            const t = new Date(now); t.setDate(t.getDate() + 1); return fmt(t);
        }
        if (_activeFilterDate === 'yesterday') {
            const y = new Date(now); y.setDate(y.getDate() - 1); return fmt(y);
        }
        return fmt(now);
    }

    function _ttEscHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function _ttGradeNum(raw) {
        const m = String(raw || '').match(/\b(1[0-2]|[6-9])\b/);
        return m ? m[1] : String(raw || '').replace(/[^0-9]/g, '');
    }

    function _ttResolveStudentSyllabus(student) {
        if (!student) return '';
        const rollKey = String(student.rollNo || student.roll_no || student.id || '').toUpperCase().trim();
        const explicit = String(student.board || student.syllabus || '').trim().toLowerCase();
        if (explicit === 'both' || explicit.includes('both')) return 'Both';
        if (explicit.includes('cbse')) return 'CBSE';
        if (explicit.includes('state')) return 'State Syllabus';
        const batch = String(student.batch || '').toLowerCase();
        const school = String(student.school || '').toLowerCase();
        if (batch.includes('both')) return 'Both';
        if (batch.includes('cbse') || school.includes('cbse')) return 'CBSE';
        if (batch.includes('state')) return 'State Syllabus';
        if (typeof CBSE_STUDENT_ROLLS !== 'undefined' && CBSE_STUDENT_ROLLS && typeof CBSE_STUDENT_ROLLS.has === 'function' && rollKey && CBSE_STUDENT_ROLLS.has(rollKey)) {
            return 'CBSE';
        }
        return 'State Syllabus';
    }

    function _ttIsStudentEnrolledInSubject(studentSubjects, targetSubject) {
        if (!targetSubject) return true;
        const tgt = String(targetSubject).toLowerCase().trim();
        if (!tgt || tgt === 'all' || tgt === 'all subjects' || tgt === 'all students' || tgt === 'general' || tgt === 'no class') {
            return true;
        }
        const stu = (Array.isArray(studentSubjects) ? studentSubjects.join(', ') : String(studentSubjects || '')).toLowerCase().trim();
        if (!stu || stu === 'all' || stu === 'all subjects') {
            return true;
        }
        // Exclude "Computer Science" when checking for junior "General Science" enrollment
        const stuWithoutCS = stu.replace(/computer\s+science/gi, '');
        const hasGeneralScience = /\bscience\b/i.test(stuWithoutCS);

        if (tgt.includes('comp') || /\bcs\b/i.test(tgt)) {
            return stu.includes('computer') || /\bcs\b/i.test(stu);
        }
        if (tgt.includes('math')) {
            return stu.includes('math');
        }
        if (tgt.includes('phys')) {
            return stu.includes('phys') || hasGeneralScience;
        }
        if (tgt.includes('chem')) {
            return stu.includes('chem') || hasGeneralScience;
        }
        if (tgt.includes('bio') || tgt.includes('zool') || tgt.includes('botan')) {
            return stu.includes('bio') || stu.includes('zool') || stu.includes('botan') || hasGeneralScience;
        }
        return stu.includes(tgt);
    }

    function _ttDoesStudentMatchSlot(student, slot) {
        if (!student || !slot) return false;
        // 1. Grade check
        const stuGrade = _ttGradeNum(student.class || student.class_name || student.student_class);
        const slotGrade = _ttGradeNum(slot.class_grade || slot.roll_no);
        if (slotGrade && stuGrade && stuGrade !== slotGrade) return false;
        if (slotGrade && !stuGrade) return false;

        // 2. Syllabus check
        const slotSyl = _resolveLiveItemSyllabus(slot);
        const stuSyl = _ttResolveStudentSyllabus(student);
        if (slotSyl !== 'Both' && stuSyl && stuSyl !== 'Both') {
            if (slotSyl === 'CBSE' && stuSyl !== 'CBSE') return false;
            if (slotSyl === 'State Syllabus' && stuSyl !== 'State Syllabus') return false;
        }

        // 3. Subject check
        const subList = student.subjects;
        const hasSubjects = Array.isArray(subList) ? subList.length > 0 : Boolean(String(subList || '').trim());
        if (hasSubjects && !_ttIsStudentEnrolledInSubject(subList, slot.subject)) {
            return false;
        }
        return true;
    }

    function _ttDoesFacultyMatchSlot(faculty, slot) {
        if (!faculty || !slot) return false;
        const fid = String(faculty.id || '').toLowerCase().trim();
        const fname = String(faculty.name || '').toLowerCase().trim();
        const statusInfo = _parseStatus(slot.status);
        const timeInfo = _parseTimeDetails(slot.time);
        const slotFacId = String(statusInfo.facultyId || '').toLowerCase().trim();
        const slotFacName = String(timeInfo.faculty || '').toLowerCase().trim();

        if (slotFacId && slotFacId !== 'fac' && fid && slotFacId === fid) return true;
        if (slotFacName && fname && (slotFacName === fname || slotFacName.includes(fname) || fname.includes(slotFacName))) return true;

        const assigned = getAssignedFacultyFor(slot.subject, slot.class_grade || slot.roll_no);
        if (assigned) {
            const aId = String(assigned.id || '').toLowerCase().trim();
            const aName = String(assigned.name || '').toLowerCase().trim();
            if (fid && aId && fid === aId) return true;
            if (fname && aName && fname === aName) return true;
        }
        return false;
    }

    function _ttFormatViewTime(isoStr) {
        if (!isoStr) return '';
        try {
            return new Date(isoStr).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        } catch (e) {
            return '';
        }
    }

    function _ttShortSlotTime(rawTime) {
        const ti = _parseTimeDetails(rawTime);
        const t = String(ti.time || '').trim();
        if (!t) return '';
        return t.split('-')[0].trim();
    }

    function _renderTimetableViewersModalContent(state, selectedSlotId) {
        const bodyEl = document.getElementById('ttViewersBody');
        const titleEl = document.getElementById('ttViewersTitle');
        const refreshBtn = document.getElementById('ttViewersRefreshBtn');
        if (!bodyEl || !state) return;

        const esc = _ttEscHtml;
        const activeSlotId = selectedSlotId ? String(selectedSlotId).trim() : '';
        const selectedSlot = activeSlotId
            ? state.dayClasses.find(c => String(c.id) === activeSlotId) || null
            : null;

        if (refreshBtn) {
            refreshBtn.onclick = () => window.openTimetableViewersModal(state.dateIso, selectedSlot ? String(selectedSlot.id) : '');
        }

        if (titleEl) {
            if (selectedSlot) {
                const g = selectedSlot.class_grade || selectedSlot.roll_no || '';
                titleEl.textContent = 'Subject Seen: ' + (selectedSlot.subject || 'Class') + (g ? ' (' + g + ')' : '') + ' • ' + _friendlyDate(state.dateIso);
            } else {
                const clsLabel = _activeFilterClass && _activeFilterClass !== 'all' ? ' • Class ' + _activeFilterClass : ' • All Classes';
                titleEl.textContent = 'Timetable Seen: ' + _friendlyDate(state.dateIso) + clsLabel;
            }
        }

        const {
            dateIso,
            dayClasses,
            studentMap,
            facultyMap,
            roster,
            facultyRoster,
            rosterByRoll
        } = state;

        // Precompute per-slot seen counts & expected student counts
        const slotStatsMap = new Map();
        dayClasses.forEach(slot => {
            const sid = String(slot.id);
            let seenCount = 0;
            studentMap.forEach(entry => {
                if (entry.slotViews.has(sid)) seenCount++;
            });
            const expectedCount = roster.filter(s => _ttDoesStudentMatchSlot(s, slot)).length;
            slotStatsMap.set(sid, { seenCount, expectedCount });
        });

        let html = '';

        // ── Subject / Slot Filter Bar ────────────────────────────────────
        if (dayClasses.length > 0) {
            html += '<div class="mb-3 p-2 rounded border" style="background:#f8fafc;">';
            html += '<div class="small font-weight-bold text-muted mb-2 d-flex justify-content-between align-items-center">'
                + '<span><i class="fas fa-filter mr-1 text-success"></i>Inspect by Subject Slot (' + dayClasses.length + ' scheduled)</span>'
                + '<span class="text-muted" style="font-size:0.72rem; font-weight:500;">Click a subject to see exact viewers</span>'
                + '</div>';
            html += '<div class="d-flex flex-wrap" style="gap:6px;">';

            const allActive = !selectedSlot;
            html += '<button type="button" data-tt-slot-btn="" class="btn btn-sm ' + (allActive ? 'btn-success font-weight-bold shadow-sm' : 'btn-outline-secondary bg-white') + '" style="border-radius:20px; font-size:0.78rem; padding:4px 12px;">'
                + '<i class="fas fa-th-list mr-1"></i>All Subjects <span class="badge ' + (allActive ? 'badge-light text-success' : 'badge-secondary') + ' ml-1">' + studentMap.size + '</span>'
                + '</button>';

            dayClasses.forEach(slot => {
                const sid = String(slot.id);
                const isAct = selectedSlot && String(selectedSlot.id) === sid;
                const meta = _getSubjectMeta(slot.subject);
                const gradeNum = _ttGradeNum(slot.class_grade || slot.roll_no);
                const shortTime = _ttShortSlotTime(slot.time);
                const syl = _resolveLiveItemSyllabus(slot);
                const sylTag = syl === 'CBSE' ? 'CBSE' : (syl === 'State Syllabus' ? 'State' : '');
                const st = slotStatsMap.get(sid) || { seenCount: 0, expectedCount: 0 };
                const countText = st.expectedCount > 0 ? (st.seenCount + '/' + st.expectedCount) : String(st.seenCount);
                const labelParts = [];
                if (gradeNum) labelParts.push('C' + gradeNum);
                labelParts.push(slot.subject || 'General');
                const subMeta = [shortTime, sylTag].filter(Boolean).join(' • ');

                html += '<button type="button" data-tt-slot-btn="' + esc(sid) + '" class="btn btn-sm ' + (isAct ? 'btn-primary font-weight-bold shadow-sm' : 'btn-outline-dark bg-white') + '" style="border-radius:20px; font-size:0.76rem; padding:4px 11px;">'
                    + esc(meta.emoji) + ' ' + esc(labelParts.join(' '))
                    + (subMeta ? ' <span style="opacity:0.8; font-size:0.7rem;">(' + esc(subMeta) + ')</span>' : '')
                    + ' <span class="badge ' + (isAct ? 'badge-light text-primary' : (st.seenCount > 0 ? 'badge-success' : 'badge-light border text-muted')) + ' ml-1"><i class="fas fa-eye mr-1"></i>' + esc(countText) + '</span>'
                    + '</button>';
            });

            html += '</div></div>';
        } else {
            html += '<div class="alert alert-light border small text-muted py-2 px-3 mb-3">'
                + '<i class="fas fa-info-circle mr-1"></i>No live published class sessions found for ' + esc(_friendlyDate(dateIso)) + '. Showing day-level timetable opens.'
                + '</div>';
        }

        // ── SINGLE SUBJECT SLOT VIEW ─────────────────────────────────────
        if (selectedSlot) {
            const sid = String(selectedSlot.id);
            const meta = _getSubjectMeta(selectedSlot.subject);
            const timeInfo = _parseTimeDetails(selectedSlot.time);
            const syl = _resolveLiveItemSyllabus(selectedSlot);
            const assignedFac = getAssignedFacultyFor(selectedSlot.subject, selectedSlot.class_grade || selectedSlot.roll_no);
            const teacherDisplay = timeInfo.faculty || (assignedFac ? assignedFac.name : '');

            // Slot details banner
            html += '<div class="p-3 mb-3 rounded border" style="background:' + esc(meta.bg) + '; border-color:' + esc(meta.color) + '40 !important;">'
                + '<div class="d-flex flex-wrap justify-content-between align-items-center" style="gap:8px;">'
                + '<div>'
                + '<div class="font-weight-bold" style="color:' + esc(meta.color) + '; font-size:1rem;">'
                + esc(meta.emoji) + ' ' + esc(selectedSlot.subject || 'General')
                + ' <span class="badge badge-light border text-dark ml-1">' + esc(selectedSlot.class_grade || selectedSlot.roll_no || '') + '</span>'
                + ' <span class="badge badge-light border text-dark ml-1">' + esc(syl) + '</span>'
                + '</div>'
                + '<div class="small text-dark mt-1">'
                + '<i class="far fa-clock mr-1"></i>' + esc(timeInfo.time || 'Scheduled')
                + (teacherDisplay ? ' &nbsp;•&nbsp; <i class="fas fa-chalkboard-teacher mr-1"></i>' + esc(teacherDisplay) : '')
                + '</div>'
                + '</div>'
                + '<button type="button" data-tt-slot-btn="" class="btn btn-sm btn-light border font-weight-bold" style="border-radius:8px; font-size:0.75rem;">'
                + '<i class="fas fa-arrow-left mr-1"></i>All Subjects</button>'
                + '</div></div>';

            // Students who explicitly saw clsview_<sid>
            const slotSeenStudents = [];
            studentMap.forEach(entry => {
                if (entry.slotViews.has(sid)) {
                    slotSeenStudents.push({
                        ...entry,
                        slotViewedAt: entry.slotViews.get(sid)
                    });
                }
            });
            slotSeenStudents.sort((a, b) => String(b.slotViewedAt || '').localeCompare(String(a.slotViewedAt || '')));
            const slotSeenRollSet = new Set(slotSeenStudents.map(e => e.rollKey));

            // Eligible roster students who did NOT view clsview_<sid>
            const eligibleRoster = roster.filter(s => _ttDoesStudentMatchSlot(s, selectedSlot));
            const slotUnseenStudents = eligibleRoster.filter(s => {
                const rk = String(s.rollNo || s.roll_no || s.id || '').toUpperCase().trim();
                return rk && !slotSeenRollSet.has(rk);
            });
            const openedDayOnlyCount = slotUnseenStudents.filter(s => {
                const rk = String(s.rollNo || s.roll_no || s.id || '').toUpperCase().trim();
                return studentMap.has(rk);
            }).length;
            const neverOpenedCount = slotUnseenStudents.length - openedDayOnlyCount;

            // Faculty who saw clsview_<sid> + assigned faculty status
            const slotSeenFaculty = [];
            facultyMap.forEach(entry => {
                if (entry.slotViews.has(sid)) {
                    slotSeenFaculty.push({ ...entry, slotViewedAt: entry.slotViews.get(sid) });
                }
            });
            const matchingFaculty = facultyRoster.filter(f => _ttDoesFacultyMatchSlot(f, selectedSlot));
            const slotUnseenFaculty = matchingFaculty.filter(f => {
                const fid = String(f.id || '').toLowerCase().trim();
                const fname = String(f.name || '').toLowerCase().trim();
                return !slotSeenFaculty.some(v =>
                    (fid && v.facKey === fid) || (fname && String(v.student_name || '').toLowerCase().trim() === fname)
                );
            });

            // KPI Summary
            html += '<div class="d-flex flex-wrap align-items-center mb-3" style="gap:8px;">'
                + '<span class="badge badge-success px-3 py-2" style="font-size:0.82rem;"><i class="fas fa-check-circle mr-1"></i>Confirmed Seen: ' + slotSeenStudents.length + (eligibleRoster.length > 0 ? ' / ' + eligibleRoster.length : '') + '</span>'
                + (openedDayOnlyCount > 0 ? '<span class="badge badge-warning text-dark px-2 py-2" style="font-size:0.82rem;"><i class="fas fa-mobile-alt mr-1"></i>Opened App Only: ' + openedDayOnlyCount + '</span>' : '')
                + '<span class="badge badge-secondary px-2 py-2" style="font-size:0.82rem;"><i class="fas fa-clock mr-1"></i>Not Opened: ' + neverOpenedCount + '</span>'
                + '<span class="badge badge-primary px-2 py-2" style="font-size:0.82rem;"><i class="fas fa-chalkboard-teacher mr-1"></i>Faculty Seen: ' + slotSeenFaculty.length + '</span>'
                + '</div>';

            // Assigned Faculty section
            html += '<div class="mb-4 pb-3 border-bottom">';
            html += '<h6 class="font-weight-bold text-primary mb-2"><i class="fas fa-chalkboard-teacher mr-1"></i>Assigned Faculty Status</h6>';
            if (slotSeenFaculty.length === 0 && slotUnseenFaculty.length === 0) {
                html += '<p class="small text-muted mb-0">No faculty confirmed viewing this session yet.</p>';
            } else {
                html += '<div class="list-group">';
                slotSeenFaculty.forEach(v => {
                    html += '<div class="list-group-item py-2 px-3 d-flex justify-content-between align-items-center">'
                        + '<div><strong class="text-dark">' + esc(v.student_name || v.cleanId) + '</strong> '
                        + '<span class="badge badge-success ml-1" style="font-size:0.7rem;"><i class="fas fa-check mr-1"></i>Confirmed Subject View</span></div>'
                        + '<small class="text-primary font-weight-bold">' + esc(_ttFormatViewTime(v.slotViewedAt)) + '</small>'
                        + '</div>';
                });
                slotUnseenFaculty.forEach(f => {
                    const fid = String(f.id || '').toLowerCase().trim();
                    const fname = String(f.name || '').toLowerCase().trim();
                    let dayEntry = null;
                    facultyMap.forEach(v => {
                        if ((fid && v.facKey === fid) || (fname && String(v.student_name || '').toLowerCase().trim() === fname)) {
                            dayEntry = v;
                        }
                    });
                    html += '<div class="list-group-item py-2 px-3 d-flex justify-content-between align-items-center bg-light">'
                        + '<div><span class="text-dark font-weight-bold">' + esc(f.name || f.id) + '</span> '
                        + '<span class="badge badge-light border text-muted ml-1" style="font-size:0.7rem;">Assigned</span></div>'
                        + (dayEntry
                            ? '<span class="badge badge-warning text-dark" style="font-size:0.72rem;">Opened app ' + esc(_ttFormatViewTime(dayEntry.dayViewedAt || dayEntry.latestViewedAt)) + ' • Slot not confirmed</span>'
                            : '<span class="badge badge-light border text-muted">Unseen</span>')
                        + '</div>';
                });
                html += '</div>';
            }
            html += '</div>';

            // Students Confirmed Seen for this Slot
            html += '<h6 class="font-weight-bold text-success mb-2"><i class="fas fa-check-circle mr-1"></i>Students Who Saw ' + esc(selectedSlot.subject || 'This Subject') + ' (' + slotSeenStudents.length + ')</h6>';
            if (slotSeenStudents.length === 0) {
                html += '<p class="small text-muted mb-3">No students have confirmed viewing this exact subject card yet. (Students on older app builds show below under "Opened App Only" until they update.)</p>';
            } else {
                html += '<div class="list-group mb-3">';
                slotSeenStudents.forEach(v => {
                    const stuRec = rosterByRoll.get(v.rollKey);
                    const sylLabel = stuRec ? _ttResolveStudentSyllabus(stuRec) : '';
                    html += '<div class="list-group-item py-2 px-3 d-flex justify-content-between align-items-center">'
                        + '<div><strong class="text-dark">' + esc(v.student_name || v.roll_no) + '</strong> '
                        + '<small class="text-muted">(' + esc(v.roll_no)
                        + (v.student_class ? ' • ' + esc(v.student_class) : '')
                        + (sylLabel ? ' • ' + esc(sylLabel) : '')
                        + ')</small></div>'
                        + '<small class="text-success font-weight-bold"><i class="fas fa-check mr-1"></i>' + esc(_ttFormatViewTime(v.slotViewedAt)) + '</small>'
                        + '</div>';
                });
                html += '</div>';
            }

            // Students Not Confirmed Seen for this Slot
            html += '<h6 class="font-weight-bold text-muted mb-2"><i class="fas fa-user-clock mr-1"></i>Students Not Confirmed for ' + esc(selectedSlot.subject || 'This Subject') + ' (' + slotUnseenStudents.length + ')</h6>';
            if (slotUnseenStudents.length === 0) {
                html += '<p class="small text-success mb-0"><i class="fas fa-check mr-1"></i>All matching students have confirmed seeing this subject!</p>';
            } else {
                // Sort so "Opened App Only" appears first (highest priority to inspect!)
                const sortedUnseen = [...slotUnseenStudents].sort((a, b) => {
                    const ra = String(a.rollNo || a.roll_no || a.id || '').toUpperCase().trim();
                    const rb = String(b.rollNo || b.roll_no || b.id || '').toUpperCase().trim();
                    const ha = studentMap.has(ra) ? 0 : 1;
                    const hb = studentMap.has(rb) ? 0 : 1;
                    if (ha !== hb) return ha - hb;
                    return String(a.name || ra).localeCompare(String(b.name || rb));
                });
                html += '<div class="list-group">';
                sortedUnseen.forEach(s => {
                    const roll = s.rollNo || s.roll_no || s.id || '';
                    const rk = String(roll).toUpperCase().trim();
                    const cls = s.class || s.class_name || '';
                    const sylLabel = _ttResolveStudentSyllabus(s);
                    const dayEntry = studentMap.get(rk);
                    const statusBadge = dayEntry
                        ? '<span class="badge badge-warning text-dark" style="font-size:0.72rem;" title="Student opened the timetable date in the app, but this specific subject card was not confirmed (e.g. added after they checked, older app version, or filtered out).">'
                            + '<i class="fas fa-exclamation-circle mr-1"></i>Opened app ' + esc(_ttFormatViewTime(dayEntry.dayViewedAt || dayEntry.latestViewedAt)) + ' • Subject not confirmed</span>'
                        : '<span class="badge badge-light border text-muted" style="font-size:0.72rem;">App not opened</span>';
                    html += '<div class="list-group-item py-2 px-3 d-flex flex-wrap justify-content-between align-items-center bg-light" style="gap:6px;">'
                        + '<div><span class="text-dark">' + esc(s.name || roll) + '</span> '
                        + '<small class="text-muted">(' + esc(roll)
                        + (cls ? ' • Class ' + esc(String(cls).replace(/class\s*/i, '')) : '')
                        + (sylLabel ? ' • ' + esc(sylLabel) : '')
                        + ')</small></div>'
                        + statusBadge
                        + '</div>';
                });
                html += '</div>';
            }
        } else {
            // ── ALL SUBJECTS OVERVIEW ────────────────────────────────────
            const studentEntries = Array.from(studentMap.values())
                .sort((a, b) => String(b.latestViewedAt || '').localeCompare(String(a.latestViewedAt || '')));
            const facultyEntries = Array.from(facultyMap.values())
                .sort((a, b) => String(b.latestViewedAt || '').localeCompare(String(a.latestViewedAt || '')));

            const seenRolls = new Set(studentEntries.map(v => v.rollKey));
            const notSeenStudents = roster.filter(s => {
                const r = String(s.rollNo || s.roll_no || s.id || '').toUpperCase().trim();
                return r && !seenRolls.has(r);
            });

            const facSeenKeys = new Set();
            facultyEntries.forEach(v => {
                if (v.facKey) facSeenKeys.add(v.facKey);
                const rawName = String(v.student_name || '').toLowerCase().trim();
                if (rawName) facSeenKeys.add(rawName);
            });
            const facultyNotSeen = facultyRoster.filter(t => {
                const tid = String(t.id || '').toLowerCase().trim();
                const tname = String(t.name || '').toLowerCase().trim();
                return !((tid && facSeenKeys.has(tid)) || (tname && facSeenKeys.has(tname)));
            });

            const studentsWithConfirmedSubjects = studentEntries.filter(v => v.slotViews.size > 0).length;

            // Summary KPI Bar
            html += '<div class="d-flex flex-wrap align-items-center mb-3" style="gap:8px;">'
                + '<span class="badge badge-primary px-3 py-2" style="font-size:0.82rem;"><i class="fas fa-chalkboard-teacher mr-1"></i>Faculty Seen: ' + facultyEntries.length + '</span>'
                + '<span class="badge badge-light border text-muted px-2 py-2" style="font-size:0.82rem;">Faculty Unseen: ' + facultyNotSeen.length + '</span>'
                + '<span class="badge badge-success px-3 py-2" style="font-size:0.82rem;"><i class="fas fa-user-graduate mr-1"></i>Students Seen: ' + studentEntries.length + '</span>'
                + (dayClasses.length > 0 ? '<span class="badge badge-info px-2 py-2" style="font-size:0.82rem;" title="Students whose app confirmed exact subject cards on screen"><i class="fas fa-check-double mr-1"></i>Per-Subject Verified: ' + studentsWithConfirmedSubjects + '</span>' : '')
                + '<span class="badge badge-secondary px-2 py-2" style="font-size:0.82rem;">Students Unseen: ' + notSeenStudents.length + '</span>'
                + '</div>';

            // 1. Faculty Seen / Unseen
            html += '<div class="mb-4 pb-3 border-bottom">';
            html += '<h6 class="font-weight-bold text-primary mb-2"><i class="fas fa-chalkboard-teacher mr-1"></i>Faculty Seen (' + facultyEntries.length + ')</h6>';
            if (facultyEntries.length === 0) {
                html += '<p class="small text-muted mb-2">No faculty members have viewed the timetable for ' + esc(_friendlyDate(dateIso)) + ' yet.</p>';
            } else {
                html += '<div class="list-group mb-2">';
                facultyEntries.forEach(v => {
                    const facProfile = facultyRoster.find(f =>
                        (v.facKey && String(f.id || '').toLowerCase().trim() === v.facKey) ||
                        (v.student_name && String(f.name || '').toLowerCase().trim() === String(v.student_name).toLowerCase().trim())
                    ) || { id: v.cleanId, name: v.student_name };

                    const matchingSlots = dayClasses.filter(slot => _ttDoesFacultyMatchSlot(facProfile, slot));
                    const badgeParts = [];
                    const renderedSlotIds = new Set();

                    matchingSlots.forEach(slot => {
                        const sid = String(slot.id);
                        renderedSlotIds.add(sid);
                        const gNum = _ttGradeNum(slot.class_grade || slot.roll_no);
                        const lbl = (gNum ? 'C' + gNum + ' ' : '') + (slot.subject || 'Class');
                        if (v.slotViews.has(sid)) {
                            badgeParts.push('<span class="badge badge-success" style="font-size:0.7rem;" title="Confirmed viewed at ' + esc(_ttFormatViewTime(v.slotViews.get(sid))) + '"><i class="fas fa-check mr-1"></i>' + esc(lbl) + '</span>');
                        } else if (v.slotViews.size > 0) {
                            badgeParts.push('<span class="badge badge-warning text-dark" style="font-size:0.7rem;" title="Not yet viewed by this teacher"><i class="fas fa-times mr-1"></i>' + esc(lbl) + '</span>');
                        }
                    });

                    // Any extra confirmed slot views not matched heuristically
                    v.slotViews.forEach((ts, sid) => {
                        if (renderedSlotIds.has(sid)) return;
                        const slot = dayClasses.find(c => String(c.id) === sid);
                        if (!slot) return;
                        const gNum = _ttGradeNum(slot.class_grade || slot.roll_no);
                        const lbl = (gNum ? 'C' + gNum + ' ' : '') + (slot.subject || 'Class');
                        badgeParts.push('<span class="badge badge-success" style="font-size:0.7rem;" title="Confirmed viewed at ' + esc(_ttFormatViewTime(ts)) + '"><i class="fas fa-check mr-1"></i>' + esc(lbl) + '</span>');
                    });

                    if (badgeParts.length === 0 && dayClasses.length > 0 && v.slotViews.size === 0) {
                        badgeParts.push('<span class="badge badge-light border text-muted" style="font-size:0.7rem;"><i class="fas fa-mobile-alt mr-1"></i>Opened day (older app or no assigned classes)</span>');
                    }

                    html += '<div class="list-group-item py-2 px-3">'
                        + '<div class="d-flex justify-content-between align-items-center">'
                        + '<div><strong class="text-dark">' + esc(v.student_name || v.cleanId) + '</strong> '
                        + '<span class="badge badge-primary ml-1" style="font-size:0.7rem;">Faculty</span></div>'
                        + '<small class="text-primary font-weight-bold">' + esc(_ttFormatViewTime(v.latestViewedAt)) + '</small>'
                        + '</div>'
                        + (badgeParts.length > 0 ? '<div class="d-flex flex-wrap mt-1" style="gap:4px;">' + badgeParts.join('') + '</div>' : '')
                        + '</div>';
                });
                html += '</div>';
            }

            if (facultyNotSeen.length > 0) {
                html += '<h6 class="font-weight-bold text-muted mb-2 mt-2" style="font-size:0.85rem;"><i class="fas fa-user-clock mr-1"></i>Faculty Not Seen Yet (' + facultyNotSeen.length + ')</h6>';
                html += '<div class="list-group">';
                facultyNotSeen.forEach(f => {
                    const assignedSlots = dayClasses.filter(slot => _ttDoesFacultyMatchSlot(f, slot));
                    const pendingTxt = assignedSlots.length > 0
                        ? ' <small class="text-muted">(' + esc(assignedSlots.map(sl => {
                            const gNum = _ttGradeNum(sl.class_grade || sl.roll_no);
                            return (gNum ? 'C' + gNum + ' ' : '') + (sl.subject || '');
                        }).join(', ')) + ')</small>'
                        : '';
                    html += '<div class="list-group-item py-2 px-3 d-flex justify-content-between align-items-center bg-light">'
                        + '<div><span class="text-dark">' + esc(f.name || f.id) + '</span>' + pendingTxt + '</div>'
                        + '<span class="badge badge-light border text-muted">Unseen</span>'
                        + '</div>';
                });
                html += '</div>';
            }
            html += '</div>';

            // 2. Students Seen (with per-subject badges!)
            html += '<h6 class="font-weight-bold text-success mb-2"><i class="fas fa-eye mr-1"></i>Students Seen (' + studentEntries.length + ')</h6>';
            if (studentEntries.length === 0) {
                html += '<p class="small text-muted mb-3">No students have viewed the timetable for ' + esc(_friendlyDate(dateIso)) + ' yet.</p>';
            } else {
                html += '<div class="list-group mb-3">';
                studentEntries.forEach(v => {
                    const stuRec = rosterByRoll.get(v.rollKey) || {
                        rollNo: v.roll_no,
                        name: v.student_name,
                        class: v.student_class
                    };
                    const sylLabel = rosterByRoll.has(v.rollKey) ? _ttResolveStudentSyllabus(stuRec) : '';
                    const matchingSlots = dayClasses.filter(slot => _ttDoesStudentMatchSlot(stuRec, slot));
                    const badgeParts = [];
                    const renderedSlotIds = new Set();

                    matchingSlots.forEach(slot => {
                        const sid = String(slot.id);
                        renderedSlotIds.add(sid);
                        const stTime = _ttShortSlotTime(slot.time);
                        const lbl = (slot.subject || 'Class') + (stTime ? ' (' + stTime + ')' : '');
                        if (v.slotViews.has(sid)) {
                            badgeParts.push(
                                '<span class="badge badge-success" style="font-size:0.71rem; cursor:pointer;" data-tt-slot-btn="' + esc(sid) + '" title="Confirmed seen at ' + esc(_ttFormatViewTime(v.slotViews.get(sid))) + ' — click to filter">'
                                + '<i class="fas fa-check mr-1"></i>' + esc(lbl) + '</span>'
                            );
                        } else if (v.slotViews.size > 0) {
                            badgeParts.push(
                                '<span class="badge" style="background:#fef3c7; color:#92400e; border:1px solid #fcd34d; font-size:0.71rem; cursor:pointer;" data-tt-slot-btn="' + esc(sid) + '" title="Not confirmed on screen yet (may have been added after student opened the app) — click to filter">'
                                + '<i class="fas fa-times mr-1"></i>' + esc(lbl) + '</span>'
                            );
                        }
                    });

                    // Always include any confirmed slot views even if roster heuristics didn't match
                    v.slotViews.forEach((ts, sid) => {
                        if (renderedSlotIds.has(sid)) return;
                        const slot = dayClasses.find(c => String(c.id) === sid);
                        if (!slot) return;
                        const stTime = _ttShortSlotTime(slot.time);
                        const lbl = (slot.subject || 'Class') + (stTime ? ' (' + stTime + ')' : '');
                        badgeParts.push(
                            '<span class="badge badge-success" style="font-size:0.71rem; cursor:pointer;" data-tt-slot-btn="' + esc(sid) + '" title="Confirmed seen at ' + esc(_ttFormatViewTime(ts)) + '">'
                            + '<i class="fas fa-check mr-1"></i>' + esc(lbl) + '</span>'
                        );
                    });

                    if (v.slotViews.size === 0 && dayClasses.length > 0) {
                        badgeParts.push(
                            '<span class="badge badge-light border text-muted" style="font-size:0.71rem;" title="Student opened the timetable date, but no individual subject cards were confirmed (older app version or 0 classes displayed on screen).">'
                            + '<i class="fas fa-mobile-alt mr-1"></i>Opened day • Subject receipts unavailable (older app / 0 cards shown)</span>'
                        );
                    }

                    html += '<div class="list-group-item py-2 px-3">'
                        + '<div class="d-flex justify-content-between align-items-center">'
                        + '<div><strong class="text-dark">' + esc(v.student_name || v.roll_no) + '</strong> '
                        + '<small class="text-muted">(' + esc(v.roll_no)
                        + (v.student_class ? ' • ' + esc(v.student_class) : '')
                        + (sylLabel ? ' • ' + esc(sylLabel) : '')
                        + ')</small></div>'
                        + '<small class="text-success font-weight-bold">' + esc(_ttFormatViewTime(v.latestViewedAt)) + '</small>'
                        + '</div>'
                        + (badgeParts.length > 0 ? '<div class="d-flex flex-wrap mt-1" style="gap:4px;">' + badgeParts.join('') + '</div>' : '')
                        + '</div>';
                });
                html += '</div>';
            }

            // 3. Students Not Seen Yet
            html += '<h6 class="font-weight-bold text-muted mb-2"><i class="fas fa-user-clock mr-1"></i>Students Not Seen Yet (' + notSeenStudents.length + ')</h6>';
            if (notSeenStudents.length === 0) {
                html += '<p class="small text-success mb-0"><i class="fas fa-check mr-1"></i>Everyone has viewed this timetable!</p>';
            } else {
                html += '<div class="list-group">';
                notSeenStudents.forEach(s => {
                    const roll = s.rollNo || s.roll_no || s.id || '';
                    const cls = s.class || s.class_name || '';
                    const sylLabel = _ttResolveStudentSyllabus(s);
                    const matchingSlots = dayClasses.filter(slot => _ttDoesStudentMatchSlot(s, slot));
                    const pendingBadges = matchingSlots.map(sl =>
                        '<span class="badge badge-light border text-muted" style="font-size:0.68rem;">' + esc(sl.subject || 'Class') + '</span>'
                    ).join('');
                    html += '<div class="list-group-item py-2 px-3 bg-light">'
                        + '<div class="d-flex justify-content-between align-items-center">'
                        + '<div><span class="text-dark">' + esc(s.name || roll) + '</span> '
                        + '<small class="text-muted">(' + esc(roll)
                        + (cls ? ' • Class ' + esc(String(cls).replace(/class\s*/i, '')) : '')
                        + (sylLabel ? ' • ' + esc(sylLabel) : '')
                        + ')</small></div>'
                        + '<span class="badge badge-light border text-muted">Unseen</span>'
                        + '</div>'
                        + (pendingBadges ? '<div class="d-flex flex-wrap mt-1" style="gap:4px;">' + pendingBadges + '</div>' : '')
                        + '</div>';
                });
                html += '</div>';
            }
        }

        bodyEl.innerHTML = html;

        // Wire instant click handlers for all subject filter pills & clickable subject badges
        bodyEl.querySelectorAll('[data-tt-slot-btn]').forEach(btn => {
            btn.addEventListener('click', function () {
                const nextSlotId = this.getAttribute('data-tt-slot-btn') || '';
                _renderTimetableViewersModalContent(state, nextSlotId);
            });
        });
    }

    window.closeTimetableViewersModal = function () {
        const modal = document.getElementById('ttViewersModal');
        if (modal) {
            modal.classList.remove('show');
            modal.style.display = 'none';
        }
        const bd = document.getElementById('ttViewersBackdrop');
        if (bd) bd.remove();
    };

    window.openTimetableViewersModal = async function (overrideDateIso, selectedSlotId) {
        const dateIso = overrideDateIso || _getActiveTimetableDateIso();
        const annId = 'timetable_' + dateIso;
        const targetSlotId = selectedSlotId ? String(selectedSlotId).trim() : '';

        let modal = document.getElementById('ttViewersModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'ttViewersModal';
            modal.className = 'modal fade';
            modal.tabIndex = -1;
            modal.setAttribute('role', 'dialog');
            modal.innerHTML = `
                <div class="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable" role="document">
                    <div class="modal-content border-0 shadow-lg" style="border-radius: 14px; overflow: hidden;">
                        <div class="modal-header bg-success text-white py-3">
                            <h6 class="modal-title font-weight-bold mb-0">
                                <i class="fas fa-eye mr-2"></i><span id="ttViewersTitle">Timetable Viewers</span>
                            </h6>
                            <button type="button" class="close text-white" onclick="window.closeTimetableViewersModal()" aria-label="Close">
                                <span aria-hidden="true">&times;</span>
                            </button>
                        </div>
                        <div class="modal-body" id="ttViewersBody" style="max-height: 74vh; overflow-y: auto;">
                            <div class="text-center py-4 text-muted"><i class="fas fa-spinner fa-spin mr-2"></i>Loading viewers...</div>
                        </div>
                        <div class="modal-footer py-2 bg-light">
                            <button type="button" class="btn btn-sm btn-outline-success" id="ttViewersRefreshBtn">
                                <i class="fas fa-sync-alt mr-1"></i>Refresh
                            </button>
                            <button type="button" class="btn btn-sm btn-secondary" onclick="window.closeTimetableViewersModal()">Close</button>
                        </div>
                    </div>
                </div>`;
            document.body.appendChild(modal);
        }

        const titleEl = document.getElementById('ttViewersTitle');
        const clsLabel = _activeFilterClass && _activeFilterClass !== 'all' ? ' • Class ' + _activeFilterClass : ' • All Classes';
        if (titleEl) titleEl.textContent = 'Timetable Seen: ' + _friendlyDate(dateIso) + clsLabel;
        const refreshBtn = document.getElementById('ttViewersRefreshBtn');
        if (refreshBtn) refreshBtn.onclick = () => window.openTimetableViewersModal(dateIso, targetSlotId);

        if (!document.getElementById('ttViewersBackdrop')) {
            const bd = document.createElement('div');
            bd.id = 'ttViewersBackdrop';
            bd.className = 'modal-backdrop fade show';
            bd.onclick = window.closeTimetableViewersModal;
            document.body.appendChild(bd);
        }
        modal.style.display = 'block';
        modal.classList.add('show');

        const bodyEl = document.getElementById('ttViewersBody');
        if (bodyEl) bodyEl.innerHTML = '<div class="text-center py-4 text-muted"><i class="fas fa-spinner fa-spin mr-2"></i>Loading live per-subject timetable views...</div>';

        const sb = _getSb();

        // 1. Gather published classes for dateIso (from memory, with Supabase fallback for older dates)
        let rawDayClasses = _liveClasses.filter(c => c && c.published !== false && c.class_date === dateIso);
        if (rawDayClasses.length === 0 && sb) {
            try {
                const { data: dateRows, error: dateErr } = await sb
                    .from('classes')
                    .select('*')
                    .eq('class_date', dateIso);
                if (!dateErr && Array.isArray(dateRows)) {
                    rawDayClasses = dateRows.filter(c => c && c.published !== false);
                }
            } catch (e) {
                console.warn('[TimetableViewers] classes date fallback warning:', e);
            }
        }

        // Apply active class/syllabus filters unless a clicked slot lies outside them
        let dayClasses = rawDayClasses;
        if (!targetSlotId && _activeFilterClass && _activeFilterClass !== 'all') {
            const targetNum = _ttGradeNum(_activeFilterClass);
            dayClasses = dayClasses.filter(c => _ttGradeNum(c.class_grade || c.roll_no) === targetNum);
        } else if (targetSlotId && _activeFilterClass && _activeFilterClass !== 'all') {
            const targetNum = _ttGradeNum(_activeFilterClass);
            const filteredByClass = dayClasses.filter(c => _ttGradeNum(c.class_grade || c.roll_no) === targetNum);
            if (filteredByClass.some(c => String(c.id) === targetSlotId)) {
                dayClasses = filteredByClass;
            }
        }
        if (!targetSlotId && _activeFilterSyllabus && _activeFilterSyllabus !== 'all') {
            dayClasses = dayClasses.filter(c => {
                const syl = _resolveLiveItemSyllabus(c);
                if (_activeFilterSyllabus === 'State Syllabus') return syl === 'State Syllabus' || syl === 'Both';
                if (_activeFilterSyllabus === 'CBSE') return syl === 'CBSE' || syl === 'Both';
                if (_activeFilterSyllabus === 'Both') return syl === 'Both';
                return true;
            });
        }

        // Sort classes cleanly: grade ascending, then time/subject
        dayClasses = [...dayClasses].sort((a, b) => {
            const ga = parseInt(_ttGradeNum(a.class_grade || a.roll_no) || '99', 10);
            const gb = parseInt(_ttGradeNum(b.class_grade || b.roll_no) || '99', 10);
            if (ga !== gb) return ga - gb;
            return String(a.subject || '').localeCompare(String(b.subject || ''));
        });

        // 2. Fetch both day-level & per-slot announcement_views + live student roster in parallel
        const idsToQuery = [annId];
        const seenQIds = new Set([annId]);
        dayClasses.forEach(c => {
            const cid = c && c.id ? String(c.id).trim() : '';
            if (!cid) return;
            const key = 'clsview_' + cid;
            if (!seenQIds.has(key)) {
                seenQIds.add(key);
                idsToQuery.push(key);
            }
        });

        let allViewRows = [];
        let liveStudentRows = null;

        if (sb) {
            const [viewsRes, stuRes] = await Promise.all([
                (async () => {
                    try {
                        const { data, error } = await sb
                            .from('announcement_views')
                            .select('announcement_id, roll_no, student_name, student_class, viewed_at')
                            .in('announcement_id', idsToQuery)
                            .order('viewed_at', { ascending: false });
                        return (!error && Array.isArray(data)) ? data : [];
                    } catch (e) {
                        console.warn('[TimetableViewers] fetch views warning:', e);
                        return [];
                    }
                })(),
                (async () => {
                    try {
                        const { data, error } = await sb
                            .from('students')
                            .select('roll_no, name, class, board, batch, school, subjects, status');
                        return (!error && Array.isArray(data) && data.length > 0) ? data : null;
                    } catch (e) {
                        console.warn('[TimetableViewers] fetch students warning:', e);
                        return null;
                    }
                })()
            ]);
            allViewRows = viewsRes;
            liveStudentRows = stuRes;
        }

        // Build clean student roster (prefer live Supabase rows for accurate board + subjects, fallback to currentStudents / localStorage)
        let deletedSet = new Set();
        try {
            const d = JSON.parse(localStorage.getItem('deleted_students') || '[]');
            if (Array.isArray(d)) d.forEach(x => deletedSet.add(String(x).toUpperCase().trim()));
        } catch (_) {}

        let roster = [];
        if (Array.isArray(liveStudentRows) && liveStudentRows.length > 0) {
            roster = liveStudentRows
                .filter(s => {
                    const rk = String(s.roll_no || '').toUpperCase().trim();
                    const st = String(s.status || '').toLowerCase().trim();
                    if (!rk || deletedSet.has(rk)) return false;
                    if (st === 'inactive' || st === 'left' || st === 'discontinued') return false;
                    return true;
                })
                .map(s => ({
                    rollNo: s.roll_no,
                    roll_no: s.roll_no,
                    name: s.name || s.roll_no,
                    class: s.class || '',
                    board: s.board || '',
                    batch: s.batch || '',
                    school: s.school || '',
                    subjects: Array.isArray(s.subjects)
                        ? s.subjects
                        : (s.subjects ? String(s.subjects).split(',').map(x => x.trim()).filter(Boolean) : [])
                }));
        } else {
            roster = (typeof currentStudents !== 'undefined' && Array.isArray(currentStudents) && currentStudents.length > 0)
                ? currentStudents
                : (() => { try { return JSON.parse(localStorage.getItem('students')) || []; } catch { return []; } })();
        }

        // Deduplicate roster by rollNo
        const rosterByRoll = new Map();
        roster.forEach(s => {
            const rk = String(s.rollNo || s.roll_no || s.id || '').toUpperCase().trim();
            if (rk && !rosterByRoll.has(rk)) rosterByRoll.set(rk, s);
        });
        roster = Array.from(rosterByRoll.values());

        // Filter roster by active class filter when viewing All Subjects
        const applyClassFilter = !targetSlotId && _activeFilterClass && _activeFilterClass !== 'all';
        const targetGradeNum = applyClassFilter ? _ttGradeNum(_activeFilterClass) : '';
        if (applyClassFilter) {
            roster = roster.filter(s => _ttGradeNum(s.class || s.class_name) === targetGradeNum);
        }

        // Index all view rows into facultyMap and studentMap
        const isFacRow = (v) =>
            String(v.student_class || '').toLowerCase() === 'faculty' ||
            String(v.roll_no || '').toUpperCase().startsWith('FAC:');

        const facultyMap = new Map();
        const studentMap = new Map();

        allViewRows.forEach(v => {
            const aid = String(v.announcement_id || '').trim();
            const isSlotView = aid.startsWith('clsview_');
            const slotId = isSlotView ? aid.slice('clsview_'.length) : '';
            const ts = v.viewed_at || '';

            if (isFacRow(v)) {
                const cleanId = String(v.roll_no || '').replace(/^FAC:/i, '').trim();
                const facKey = (cleanId || String(v.student_name || '')).toLowerCase().trim();
                if (!facKey) return;
                let entry = facultyMap.get(facKey);
                if (!entry) {
                    entry = {
                        facKey,
                        cleanId,
                        roll_no: v.roll_no,
                        student_name: v.student_name || cleanId,
                        dayViewedAt: '',
                        latestViewedAt: ts,
                        slotViews: new Map()
                    };
                    facultyMap.set(facKey, entry);
                }
                if (ts && (!entry.latestViewedAt || ts > entry.latestViewedAt)) entry.latestViewedAt = ts;
                if (isSlotView && slotId) {
                    if (!entry.slotViews.has(slotId)) entry.slotViews.set(slotId, ts);
                } else if (aid === annId) {
                    if (!entry.dayViewedAt || ts > entry.dayViewedAt) entry.dayViewedAt = ts;
                }
            } else {
                const rollKey = String(v.roll_no || '').toUpperCase().trim();
                if (!rollKey) return;
                const stuRec = rosterByRoll.get(rollKey);
                const resolvedClass = v.student_class || (stuRec ? (stuRec.class || stuRec.class_name || '') : '');
                if (applyClassFilter && _ttGradeNum(resolvedClass) !== targetGradeNum) return;

                let entry = studentMap.get(rollKey);
                if (!entry) {
                    entry = {
                        rollKey,
                        roll_no: v.roll_no,
                        student_name: v.student_name || (stuRec ? stuRec.name : '') || v.roll_no,
                        student_class: resolvedClass,
                        dayViewedAt: '',
                        latestViewedAt: ts,
                        slotViews: new Map()
                    };
                    studentMap.set(rollKey, entry);
                }
                if (ts && (!entry.latestViewedAt || ts > entry.latestViewedAt)) entry.latestViewedAt = ts;
                if (isSlotView && slotId) {
                    if (!entry.slotViews.has(slotId)) entry.slotViews.set(slotId, ts);
                } else if (aid === annId) {
                    if (!entry.dayViewedAt || ts > entry.dayViewedAt) entry.dayViewedAt = ts;
                }
            }
        });

        const facultyRoster = Array.isArray(_assignedTeachers) ? _assignedTeachers : [];

        _ttViewersState = {
            dateIso,
            dayClasses,
            studentMap,
            facultyMap,
            roster,
            facultyRoster,
            rosterByRoll
        };

        _renderTimetableViewersModalContent(_ttViewersState, targetSlotId);
    };

    // Auto-init if container exists on page load
    document.addEventListener('DOMContentLoaded', function () {
        if (document.getElementById('liveTimetablePlatform')) {
            window.initLiveAppTimetable('liveTimetablePlatform');
        }
    });

})();
