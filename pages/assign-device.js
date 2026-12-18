document.addEventListener('DOMContentLoaded', async () => {
  // State
  let students = [];
  let selectedClass = null;
  let schoolId = null;
  const totalClickers = 50;
  // studentId -> { clickerId, mappingId, clickerSn }, as the API holds it now.
  let assignments = {};
  let selectedStudentId = null;
  let isConnected = false;
  let searchQuery = '';
  let matchedClickerIds = new Set();
  let bulkMode = false;
  const bulkSelected = new Set();

  // DOM Elements
  const breadcrumbClassEl = document.getElementById('breadcrumbClass');
  const breadcrumbSubjectEl = document.getElementById('breadcrumbSubject');
  const studentSearchEl = document.getElementById('studentSearch');
  const studentListEl = document.getElementById('studentList');
  const clickerGridEl = document.getElementById('clickerGrid');
  const connectionBtn = document.getElementById('connectionBtn');
  const connectionText = document.getElementById('connectionText');
  const sdkStatusEl = document.getElementById('sdkStatus');
  const logoutBtn = document.getElementById('logoutBtn');
  const userNameEl = document.getElementById('userName');
  const continueBtn = document.getElementById('continueBtn');
  const goBackBtn = document.getElementById('goBackBtn');
  const assignedCountEl = document.getElementById('assignedCount');
  const clickerPanelEl = document.querySelector('.clicker-panel-card');
  const defaultHeaderEl = document.getElementById('defaultHeader');
  const bulkHeaderEl = document.getElementById('bulkHeader');
  const bulkCountEl = document.getElementById('bulkCount');
  const bulkSelectAllEl = document.getElementById('bulkSelectAll');
  const bulkCancelBtn = document.getElementById('bulkCancelBtn');
  const bulkUnassignBtn = document.getElementById('bulkUnassignBtn');
  const bulkFooterEl = document.getElementById('bulkFooter');
  const bulkApplyBtn = document.getElementById('bulkApplyBtn');

  // The class is chosen on the Select Class screen; this page only displays it.
  function loadSelectedClass() {
    try {
      const stored = localStorage.getItem('selectedClass');
      selectedClass = stored ? JSON.parse(stored) : null;
    } catch (e) {
      selectedClass = null;
    }
    if (!selectedClass?.sectionId) return false;
    breadcrumbClassEl.textContent = selectedClass.shortName || selectedClass.sectionName || selectedClass.name || '—';
    breadcrumbSubjectEl.textContent = selectedClass.subject || '—';
    return true;
  }

  // Load user info and school_id
  async function loadUserInfo() {
    const username = await window.electronAPI.getUser();
    if (username) userNameEl.textContent = username;

    try {
      const teacherResult = await window.electronAPI.getTeacherDetails();
      if (teacherResult.success && teacherResult.data) {
        const teacherData = teacherResult.data.data || teacherResult.data;
        schoolId = teacherData.school_id ||
          teacherData.school?.school_id ||
          teacherData.school?.public_id ||
          teacherData.school?.id ||
          null;
        if (!schoolId) {
          console.error('school_id not found in teacher details. Fields:', Object.keys(teacherData));
        }
      }
    } catch (error) {
      console.error('Error loading teacher details:', error);
    }
  }

  // Load students for selected class and fetch clicker mappings
  async function loadStudents(classId, courseId) {
    if (!classId || !courseId) {
      students = [];
      assignments = {};
      renderStudents();
      return;
    }

    try {
      studentListEl.innerHTML = '<div class="text-center text-muted text-sm" style="padding: 2rem;"><div class="loading-spinner" style="margin: 0 auto;"></div></div>';

      const result = await window.electronAPI.fetchStudents({ classId, courseId });
      if (result.success && result.data) {
        students = (result.data.students || []).map(student => ({
          id: student.student_id,
          name: student.student_name,
          icon: student.icon,
          proficiency: student.proficiency_level,
          completion: student.completion
        }));

        try { localStorage.setItem('students', JSON.stringify(students)); } catch (e) {}

        await loadClickerMappings(classId);
        renderStudents();
        updateContinueButton();
      } else {
        studentListEl.innerHTML = '<div class="text-center text-muted text-sm" style="padding: 2rem;">Failed to load students: ' + (result.error || 'Unknown error') + '</div>';
      }
    } catch (error) {
      studentListEl.innerHTML = '<div class="text-center text-muted text-sm" style="padding: 2rem;">Error: ' + error.message + '</div>';
    }
  }

  // Load clicker device mappings
  async function loadClickerMappings(classId) {
    if (!classId || !schoolId) { assignments = {}; return; }
    try {
      const result = await window.electronAPI.fetchClickerMappings({ classId, schoolId });
      if (result.success && result.data) {
        assignments = {};
        const rollNumbers = {};
        result.data.forEach(mapping => {
          if (!mapping.student_id || mapping.is_active !== 1) return;
          const studentId = mapping.student_id;
          const key = String(studentId);
          // The grid works in numbers; the API may hand back either.
          const clickerId = mapping.clicker_id == null ? null : Number(mapping.clicker_id);

          if (mapping.roll_no != null && mapping.roll_no !== '') rollNumbers[key] = mapping.roll_no;

          // A row with no clicker is a roll number parked on its own: the
          // student came in with a number but holds no device right now.
          if (clickerId == null) return;

          assignments[key] = {
            clickerId,
            mappingId: mapping.mapping_id == null ? null : String(mapping.mapping_id),
            clickerSn: mapping.clicker_sn || null,
          };
          assignments[studentId] = assignments[key];
        });
        applyRollNumbers(rollNumbers);
        persistAssignments();
      }
    } catch (error) {
      console.error('Error loading clicker mappings:', error);
    }
  }

  const CLICKER_ICON = `<svg class="clicker-badge-icon" width="11" height="14" viewBox="0 0 12 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
      <rect x="1" y="1" width="10" height="14" rx="2.5"></rect>
      <circle cx="4.2" cy="5.4" r="0.95" fill="currentColor" stroke="none"></circle>
      <circle cx="7.8" cy="5.4" r="0.95" fill="currentColor" stroke="none"></circle>
      <circle cx="4.2" cy="9.4" r="0.95" fill="currentColor" stroke="none"></circle>
      <circle cx="7.8" cy="9.4" r="0.95" fill="currentColor" stroke="none"></circle>
    </svg>`;

  // See roll-number.js. A student without one gets a dash here, not their id.
  const rollNumber = window.studentRollNumberOrDash;

  // A student matches on their name or their roll number.
  function matchesSearch(student) {
    if (!searchQuery) return false;
    return String(student.name || '').toLowerCase().includes(searchQuery)
      || String(rollNumber(student)).toLowerCase().includes(searchQuery);
  }

  // Bring an element into view inside its own scroll container, leaving the rest
  // of the page where it is.
  function scrollIntoContainer(container, el) {
    if (!container || !el || container.scrollHeight <= container.clientHeight) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (eRect.top >= cRect.top + 8 && eRect.bottom <= cRect.bottom - 8) return;
    container.scrollTo({ top: container.scrollTop + (eRect.top - cRect.top) - 12, behavior: 'smooth' });
  }

  // Render student list
  function renderStudents() {
    matchedClickerIds = new Set();
    const assignedCount = Object.values(assignments).filter(a => a && a.clickerId).length;
    const totalStudents = students.length;
    updateContinueButton();
    bulkUnassignBtn.disabled = assignedCount === 0;

    if (assignedCountEl) {
      const pad = n => String(n).padStart(2, '0');
      assignedCountEl.innerHTML = totalStudents > 0
        ? `<strong>${pad(assignedCount)}</strong>/${pad(totalStudents)}`
        : '';
    }

    // A search that matches nobody has nothing to highlight, so the list gives
    // way to the empty state instead of showing ten dimmed rows.
    const noMatches = !!searchQuery && !students.some(matchesSearch);
    const isEmpty = students.length === 0 || noMatches;
    if (defaultHeaderEl && !bulkMode) {
      // The mock drops the count and Bulk Unassign while nothing is listed.
      defaultHeaderEl.classList.toggle('header-actions-hidden', isEmpty);
    }
    if (isEmpty) {
      studentListEl.classList.remove('is-searching');
      studentListEl.innerHTML = `
        <div class="students-empty">
          <img src="../assets/images/no-students.svg" alt="" class="students-empty-art">
        </div>
      `;
      return;
    }

    // Search never hides anyone: every student stays on screen and the matches
    // are highlighted here and in the clicker grid.
    studentListEl.innerHTML = students.map(student => {
      const assignment = assignments[String(student.id)] || assignments[student.id];
      const clickerId = assignment?.clickerId;
      const isAssigned = !!assignment;
      const isSelected = selectedStudentId === student.id;
      const isMatch = matchesSearch(student);
      if (isMatch && clickerId != null) matchedClickerIds.add(clickerId);
      const isChecked = bulkSelected.has(student.id);

      // In bulk mode the per-row Unassign pill gives way to a checkbox; only
      // students who actually hold a clicker can be picked.
      const checkbox = bulkMode
        ? `<label class="bulk-check no-drag">
             <input type="checkbox" data-bulk-id="${student.id}" ${isChecked ? 'checked' : ''} ${isAssigned ? '' : 'disabled'}>
           </label>`
        : '';

      return `
        <div class="student-item ${isAssigned ? 'assigned' : ''} ${isSelected ? 'selected' : ''} ${isMatch ? 'search-hit' : ''} ${isChecked ? 'bulk-selected' : ''}"
            data-student-id="${student.id}">
          <div class="student-item-name-row">
            ${checkbox}
            <div class="student-name">${student.name}</div>
          </div>
          <div class="student-item-row">
            <span class="student-roll">Roll No. ${rollNumber(student)}</span>
            <div class="device-assignment">
              ${isAssigned && !bulkMode ? `<button class="unassign-pill no-drag" data-unassign-student-id="${student.id}">Unassign</button>` : ''}
              <span class="clicker-badge ${isAssigned ? '' : 'clicker-badge-empty'}">
                ${CLICKER_ICON}${isAssigned ? `#${clickerId}` : '–'}
              </span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    studentListEl.querySelectorAll('.student-item').forEach(item => {
      const studentId = parseInt(item.dataset.studentId, 10);
      item.addEventListener('click', () => {
        if (bulkMode) toggleBulkStudent(studentId);
        else selectStudent(studentId);
      });
    });
    studentListEl.querySelectorAll('.bulk-check input').forEach(input => {
      // The card's own click handler already toggles; stop the double-toggle.
      input.addEventListener('click', event => event.stopPropagation());
      input.addEventListener('change', () => toggleBulkStudent(parseInt(input.dataset.bulkId, 10)));
    });
    studentListEl.classList.toggle('is-searching', !!searchQuery);
    studentListEl.querySelectorAll('.unassign-pill').forEach(btn => {
      btn.addEventListener('click', async (event) => {
        event.stopPropagation();
        const sid = parseInt(btn.dataset.unassignStudentId, 10);
        if (!sid) return;
        if (!confirm('Unassign this clicker?')) return;
        await unassignStudents([sid]);
      });
    });

    if (searchQuery) {
      scrollIntoContainer(studentListEl, studentListEl.querySelector('.student-item.search-hit'));
    }
  }

  // Render clicker grid
  function renderClickers() {
    const assignedClickerIds = Object.values(assignments).map(a => a?.clickerId).filter(Boolean);

    const ids = Array.from({ length: totalClickers }, (_, i) => i + 1);

    clickerGridEl.innerHTML = ids.map(clickerId => {
      const isAssigned = assignedClickerIds.includes(clickerId);
      const isSelectedForStudent = selectedStudentId && assignments[selectedStudentId]?.clickerId === clickerId;
      // Highlights the clicker held by whoever the search matched.
      const isMatch = matchedClickerIds.has(clickerId);

      return `
        <button class="clicker-btn ${isAssigned ? 'assigned' : ''} ${isSelectedForStudent ? 'selected' : ''} ${isMatch ? 'search-hit' : ''}"
                data-clicker-id="${clickerId}"
                ${isAssigned && !isSelectedForStudent ? 'disabled' : ''}>
          ${clickerId}
        </button>
      `;
    }).join('');

    clickerGridEl.classList.toggle('is-searching', !!searchQuery);
    // Nothing to assign to when the search matched nobody — grey the panel out
    // the way the mock does, but leave the footer reachable.
    const noMatches = !!searchQuery && !students.some(matchesSearch);
    if (clickerPanelEl) clickerPanelEl.classList.toggle('is-dimmed', noMatches);
    clickerGridEl.querySelectorAll('.clicker-btn:not([disabled])').forEach(btn => {
      btn.addEventListener('click', () => assignClicker(parseInt(btn.dataset.clickerId)));
    });

    if (searchQuery) {
      scrollIntoContainer(clickerGridEl.parentElement, clickerGridEl.querySelector('.clicker-btn.search-hit'));
    }
  }

  function selectStudent(studentId) {
    selectedStudentId = selectedStudentId === studentId ? null : studentId;
    renderStudents();
    renderClickers();
  }

  /* ---------- Bulk unassign mode ---------- */

  function assignedStudentIds() {
    return students
      .filter(s => !!(assignments[String(s.id)] || assignments[s.id]))
      .map(s => s.id);
  }

  function toggleBulkStudent(studentId) {
    if (!bulkMode || !studentId) return;
    // Nothing to unassign from a student without a clicker.
    if (!(assignments[String(studentId)] || assignments[studentId])) return;
    if (bulkSelected.has(studentId)) bulkSelected.delete(studentId);
    else bulkSelected.add(studentId);
    renderStudents();
    updateBulkUi();
  }

  function updateBulkUi() {
    const assignedIds = assignedStudentIds();
    bulkCountEl.textContent = bulkSelected.size;
    bulkApplyBtn.disabled = bulkSelected.size === 0;
    bulkSelectAllEl.checked = assignedIds.length > 0 && bulkSelected.size === assignedIds.length;
    bulkSelectAllEl.indeterminate = bulkSelected.size > 0 && bulkSelected.size < assignedIds.length;
  }

  function setBulkMode(on) {
    bulkMode = on;
    bulkSelected.clear();
    if (on) selectedStudentId = null;
    defaultHeaderEl.hidden = on;
    bulkHeaderEl.hidden = !on;
    bulkFooterEl.hidden = !on;
    // The mock greys the whole Clicker Devices card out while picking.
    clickerPanelEl.classList.toggle('is-disabled', on);
    renderStudents();
    renderClickers();
    updateBulkUi();
  }

  async function runBulkUnassign() {
    const ids = [...bulkSelected];
    if (ids.length === 0) return;

    // The whole selection goes up as one request; the footer says so while it
    // is out and the toast reports what actually landed.
    const label = bulkApplyBtn.textContent;
    bulkApplyBtn.disabled = true;
    bulkApplyBtn.textContent = 'Unassigning...';

    const done = (await unassignStudents(ids, { quiet: true })).length;

    bulkApplyBtn.textContent = label;
    setBulkMode(false);

    if (done > 0) {
      showToast(`${done} Student${done === 1 ? '' : 's'} ${done === 1 ? 'was' : 'were'} unassigned clicker${done === 1 ? '' : 's'}`);
    }
    if (done < ids.length) {
      showToast(`${ids.length - done} could not be unassigned`, { variant: 'error' });
    }
  }

  function updateContinueButton() {
    const hasAssignment = Object.values(assignments).some(a => a && a.clickerId);
    continueBtn.disabled = !selectedClass || !hasAssignment;
  }

  function persistAssignments() {
    try { localStorage.setItem('deviceAssignments', JSON.stringify(assignments)); } catch (e) {}
  }

  // The clicker mapping is the only place the stack holds a roll number, so it
  // is stitched onto the students as soon as the mappings land - and stored
  // again, because the Live Responses screen reads them back from here.
  function applyRollNumbers(rollNumbers) {
    students.forEach(student => {
      const rollNo = rollNumbers[String(student.id)];
      if (rollNo != null) student.rollNo = rollNo;
      else delete student.rollNo;
    });
    try { localStorage.setItem('students', JSON.stringify(students)); } catch (e) {}
  }

  // Everything the teacher does here goes to the API as it happens: the screen
  // shows the change at once, the request follows, and a failure puts the row
  // back. Nothing is held for Continue, so what is on screen is what the
  // server holds.

  // One request at a time. Two quick taps would otherwise race, and the slower
  // answer could land last and roll back a change that actually went through.
  let queue = Promise.resolve();
  function send(call) {
    const run = () => call().catch(error => ({ success: false, error: error.message }));
    queue = queue.then(run, run);
    return queue;
  }

  async function ensureSchoolId() {
    if (schoolId) return true;
    await loadUserInfo();
    if (schoolId) return true;
    showToast('School ID not available. Please refresh.', { variant: 'error' });
    return false;
  }

  // A body with no clicker is how this API says "take the device away", and it
  // takes a list of them, so one row and a whole bulk selection travel the same
  // way - a single request either way. Returns the ids the API really freed.
  async function unassignStudents(studentIds, options = {}) {
    const { quiet = false } = options;
    const ids = (Array.isArray(studentIds) ? studentIds : [studentIds]).filter(Boolean);

    // Only rows that actually hold a device have anything to take away.
    const previous = new Map();
    ids.forEach(studentId => {
      const row = assignments[String(studentId)] || assignments[studentId] || null;
      if (row) previous.set(studentId, row);
    });
    if (previous.size === 0) return [];
    if (!selectedClass?.sectionId) { showToast('Please select a class first', { variant: 'info' }); return []; }
    if (!(await ensureSchoolId())) return [];

    const pending = [...previous.keys()];
    pending.forEach(studentId => {
      delete assignments[String(studentId)];
      delete assignments[studentId];
    });
    persistAssignments();
    selectedStudentId = null;
    renderStudents();
    renderClickers();

    const result = await send(() => window.electronAPI.unassignClickers({
      studentIds: pending,
      classId: selectedClass.sectionId,
      schoolId,
    }));

    // A request that never landed leaves every row as it was; one that landed
    // may still report a few rows back, and only those go back on screen.
    const failed = result.success
      ? pending.filter(studentId => (result.data?.failed || []).some(id => String(id) === String(studentId)))
      : pending;

    if (failed.length > 0) {
      failed.forEach(studentId => {
        assignments[String(studentId)] = previous.get(studentId);
        assignments[studentId] = previous.get(studentId);
      });
      persistAssignments();
      renderStudents();
      renderClickers();
      if (!quiet) showToast('Could not unassign: ' + (result.error || 'request failed'), { variant: 'error' });
    }

    return pending.filter(studentId => !failed.includes(studentId));
  }

  async function assignClicker(clickerId) {
    if (!selectedStudentId) { showToast('Please select a student first', { variant: 'info' }); return; }
    if (!selectedClass?.sectionId) { showToast('Please select a class first', { variant: 'info' }); return; }
    if (!(await ensureSchoolId())) return;

    const studentId = selectedStudentId;
    const studentKey = String(studentId);
    const previous = assignments[studentKey] || assignments[studentId] || null;

    // The mapping id belongs to the row the API already holds, if any; a new
    // pick has none until the API answers with one.
    assignments[studentKey] = {
      clickerId,
      mappingId: previous?.mappingId ?? null,
      clickerSn: previous?.clickerSn ?? null,
    };
    assignments[studentId] = assignments[studentKey];
    persistAssignments();

    selectedStudentId = null;
    renderStudents();
    renderClickers();

    const result = await send(() => window.electronAPI.assignClicker({
      studentId,
      clickerId,
      classId: selectedClass.sectionId,
      schoolId,
    }));

    if (!result.success) {
      if (previous) {
        assignments[studentKey] = previous;
        assignments[studentId] = previous;
      } else {
        delete assignments[studentKey];
        delete assignments[studentId];
      }
      persistAssignments();
      renderStudents();
      renderClickers();
      showToast('Could not assign clicker ' + clickerId + ': ' + (result.error || 'request failed'), { variant: 'error' });
      return;
    }

    const mappingId = result.data?.mapping_id;
    if (mappingId != null && assignments[studentKey]) {
      assignments[studentKey].mappingId = String(mappingId);
      persistAssignments();
    }
  }

  // SDK status
  async function checkSDKStatus() {
    const status = await window.electronAPI.getSDKStatus();
    if (status.loaded) {
      sdkStatusEl.textContent = 'SDK Loaded';
      sdkStatusEl.className = 'nav-badge badge-sdk';
    } else {
      sdkStatusEl.textContent = 'SDK Not Loaded';
      sdkStatusEl.className = 'nav-badge badge-disconnected';
    }
    sdkStatusEl.classList.remove('hidden');
    if (status.connected) updateConnectionUI(true);
  }

  function updateConnectionUI(connected) {
    isConnected = connected;
    if (connected) {
      connectionBtn.className = 'nav-badge badge-connected no-drag';
      connectionText.textContent = 'Connected';
    } else {
      connectionBtn.className = 'nav-badge badge-disconnected no-drag';
      connectionText.textContent = 'Disconnected';
    }
  }

  window.electronAPI.onConnectEvent((data) => {
    if (data.mode === 1) updateConnectionUI(true);
    else if (data.mode === 0) updateConnectionUI(false);
  });

  connectionBtn.addEventListener('click', async () => {
    if (isConnected) {
      try { await window.electronAPI.disconnectClicker(0); updateConnectionUI(false); } catch (e) {}
      return;
    }
    connectionBtn.disabled = true;
    connectionText.textContent = 'Connecting...';
    try {
      const result = await window.electronAPI.connectClicker(1);
      if (result.success) {
        setTimeout(() => { connectionBtn.disabled = false; }, 3000);
      } else {
        throw new Error(result.error || 'Connection failed');
      }
    } catch (error) {
      showToast('Failed to connect: ' + error.message, { variant: 'error' });
      updateConnectionUI(false);
      connectionBtn.disabled = false;
    }
  });

  logoutBtn.addEventListener('click', async () => {
    if (confirm('Are you sure you want to logout?')) {
      await window.electronAPI.logout();
      await window.electronAPI.goto('login');
    }
  });

  continueBtn.addEventListener('click', async () => {
    if (!selectedClass) { showToast('Please select a class first', { variant: 'info' }); return; }
    // Nothing to write: every assignment reached the API as it was made.
    await window.electronAPI.goto('session');
  });

  if (goBackBtn) {
    goBackBtn.addEventListener('click', async () => {
      await window.electronAPI.goto('select-class');
    });
  }

  bulkUnassignBtn.addEventListener('click', () => setBulkMode(true));
  bulkCancelBtn.addEventListener('click', () => setBulkMode(false));
  bulkApplyBtn.addEventListener('click', runBulkUnassign);

  bulkSelectAllEl.addEventListener('change', () => {
    bulkSelected.clear();
    if (bulkSelectAllEl.checked) assignedStudentIds().forEach(id => bulkSelected.add(id));
    renderStudents();
    updateBulkUi();
  });

  studentSearchEl.addEventListener('input', () => {
    searchQuery = studentSearchEl.value.trim().toLowerCase();
    renderStudents();
    renderClickers();
  });

  // Initialize
  await loadUserInfo();
  await checkSDKStatus();
  if (!loadSelectedClass()) {
    await window.electronAPI.goto('select-class');
    return;
  }
  await loadStudents(selectedClass.sectionId, selectedClass.courseId);
  renderClickers();
  updateContinueButton();
});
