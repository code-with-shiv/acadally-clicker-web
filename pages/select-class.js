document.addEventListener('DOMContentLoaded', async () => {
  // State
  let classes = [];
  let selected = null; // { sectionId, courseId, name, sectionName, grade, subject }
  let isConnected = false;

  // DOM
  const classGroupsEl = document.getElementById('classGroups');
  const continueBtn = document.getElementById('continueBtn');
  const userNameEl = document.getElementById('userName');
  const logoutBtn = document.getElementById('logoutBtn');
  const sdkStatusEl = document.getElementById('sdkStatus');
  const connectionBtn = document.getElementById('connectionBtn');
  const connectionText = document.getElementById('connectionText');

  // Parse a class_name like "Class 7-a-Science" or "8A-Maths" into its parts.
  // The subject is the segment after the LAST hyphen; the class/section label
  // is everything before it.
  function parseClassName(className) {
    const raw = String(className || '').trim();
    const dashIndex = raw.lastIndexOf('-');
    let sectionName = raw;
    let subject = '';
    if (dashIndex >= 0) {
      sectionName = raw.slice(0, dashIndex).trim();
      subject = raw.slice(dashIndex + 1).trim();
    }
    const gradeMatch = sectionName.match(/\d+/);
    const grade = gradeMatch ? parseInt(gradeMatch[0], 10) : null;
    return { sectionName, subject, grade };
  }

  // Convert a section label like "Class 7-a" into a short label like "7A".
  function formatClassLabel(sectionName) {
    const s = String(sectionName || '')
      .replace(/^class\s*/i, '')
      .replace(/[\s-]+/g, '')
      .toUpperCase();
    return s || String(sectionName || '');
  }

  // Strip the leading grade digits off a short label ("7A" -> "A") to get the
  // section pill text ("Section A"). Falls back to the short label itself
  // when nothing follows the digits (no section letter to show).
  function formatSectionLabel(shortName) {
    const letters = String(shortName || '').replace(/^\d+/, '');
    return letters ? `Section ${letters}` : String(shortName || '');
  }

  // One accent (bar/label/pill/radio colour) per grade group, cycling if
  // there are more than five. Colour values read off the Figma mock
  // (prerequisites/clicker-revamp/figma/select-class.png) — swap for exact
  // design tokens if a style guide supersedes this.
  const GRADE_ACCENTS = [
    { accent: '#6166ae', bg: '#ede7ff' },
    { accent: '#47a6ff', bg: '#e1f1ff' },
    { accent: '#b867ff', bg: '#f3e6ff' },
    { accent: '#334dd2', bg: '#dee2f8' },
    { accent: '#ff8c28', bg: '#ffecdc' },
  ];
  const OTHER_GRADE_ACCENT = { accent: '#6b7280', bg: '#eceef1' };

  async function loadUserInfo() {
    try {
      const username = await window.electronAPI.getUser();
      if (username) userNameEl.textContent = username;
    } catch (e) { /* ignore */ }
  }

  async function loadClasses() {
    try {
      const result = await window.electronAPI.fetchClasses();
      if (result.success && Array.isArray(result.data)) {
        classes = result.data.map(cls => {
          const parsed = parseClassName(cls.class_name);
          return {
            sectionId: String(cls.section_id),
            courseId: String(cls.course_id),
            name: cls.class_name,
            sectionName: parsed.sectionName,
            shortName: formatClassLabel(parsed.sectionName),
            subject: parsed.subject,
            grade: parsed.grade
          };
        });
        renderClasses();
        restoreSelection();
      } else {
        classGroupsEl.innerHTML = `<div class="text-center text-muted text-sm" style="padding: 2rem;">${result.error || 'Failed to load classes'}</div>`;
      }
    } catch (error) {
      classGroupsEl.innerHTML = `<div class="text-center text-muted text-sm" style="padding: 2rem;">Error loading classes: ${error.message}</div>`;
    }
  }

  function renderClasses() {
    if (!classes.length) {
      classGroupsEl.innerHTML = '<div class="text-center text-muted text-sm" style="padding: 2rem;">No classes found</div>';
      return;
    }

    // Group by grade, keeping null grades at the end.
    const groups = new Map();
    classes.forEach(cls => {
      const key = cls.grade != null ? cls.grade : 'other';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(cls);
    });

    const sortedKeys = Array.from(groups.keys()).sort((a, b) => {
      if (a === 'other') return 1;
      if (b === 'other') return -1;
      return a - b;
    });

    let colorIndex = 0;
    classGroupsEl.innerHTML = sortedKeys.map(key => {
      const label = key === 'other' ? 'Other' : `Grade ${key}`;
      const gradeAccent = key === 'other' ? OTHER_GRADE_ACCENT : GRADE_ACCENTS[colorIndex++ % GRADE_ACCENTS.length];
      const cards = groups.get(key).map(cls => {
        const isSelected = selected && selected.sectionId === cls.sectionId && selected.courseId === cls.courseId;
        const sectionLabel = formatSectionLabel(cls.shortName);
        return `
          <div class="class-card ${isSelected ? 'selected' : ''}"
               data-section-id="${cls.sectionId}" data-course-id="${cls.courseId}">
            <div class="class-card-left">
              <span class="class-radio"></span>
              <span class="class-card-name">${cls.subject || cls.shortName || cls.sectionName || cls.name}</span>
            </div>
            ${sectionLabel ? `<span class="class-section-pill">${sectionLabel}</span>` : ''}
          </div>
        `;
      }).join('');
      return `
        <div class="class-grade-group"
             style="--grade-accent: ${gradeAccent.accent}; --grade-accent-bg: ${gradeAccent.bg};">
          <h3 class="class-grade-label">${label}</h3>
          <div class="class-grid">${cards}</div>
        </div>
      `;
    }).join('');

    classGroupsEl.querySelectorAll('.class-card').forEach(card => {
      card.addEventListener('click', () => {
        const sectionId = card.dataset.sectionId;
        const courseId = card.dataset.courseId;
        selectClass(sectionId, courseId);
      });
    });
  }

  function selectClass(sectionId, courseId) {
    selected = classes.find(c => c.sectionId === sectionId && c.courseId === courseId) || null;
    renderClasses();
    continueBtn.disabled = !selected;
  }

  function restoreSelection() {
    try {
      const stored = localStorage.getItem('selectedClass');
      if (!stored) return;
      const data = JSON.parse(stored);
      const match = classes.find(c => c.sectionId === String(data.sectionId) && c.courseId === String(data.courseId));
      if (match) selectClass(match.sectionId, match.courseId);
    } catch (e) { /* ignore */ }
  }

  continueBtn.addEventListener('click', async () => {
    if (!selected) return;
    try {
      // Persist selection for downstream pages (assign-device, session).
      localStorage.setItem('selectedClass', JSON.stringify(selected));
      // Clear stale per-class state so the assign screen reloads cleanly.
      localStorage.removeItem('deviceAssignments');
      localStorage.removeItem('students');
    } catch (e) { /* ignore */ }
    await window.electronAPI.goto('assign-device');
  });

  logoutBtn.addEventListener('click', async () => {
    if (confirm('Are you sure you want to logout?')) {
      await window.electronAPI.logout();
      await window.electronAPI.goto('login');
    }
  });

  // ===== SDK / connection badges =====
  async function checkSDKStatus() {
    try {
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
    } catch (e) { /* ignore */ }
  }

  function updateConnectionUI(connected) {
    isConnected = connected;
    connectionBtn.className = connected
      ? 'nav-badge badge-connected no-drag'
      : 'nav-badge badge-disconnected no-drag';
    connectionText.textContent = connected ? 'Connected' : 'Disconnected';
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
      alert('Failed to connect: ' + error.message);
      updateConnectionUI(false);
      connectionBtn.disabled = false;
    }
  });

  // Initialize
  await loadUserInfo();
  await checkSDKStatus();
  await loadClasses();
});
