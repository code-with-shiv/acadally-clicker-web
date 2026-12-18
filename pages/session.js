document.addEventListener('DOMContentLoaded', async () => {
  // ===== State =====
  let questions = [];
  let currentQuestionIndex = 0;
  let responses = {};
  let responsesByQuestion = {};
  let assignments = {};
  let students = [];
  let timerInterval = null;
  let timeRemaining = 0;
  let isSessionActive = false;
  let sessionEnded = false;
  let serverSession = null;
  let lastCompletedSessionId = null;
  let teacherDetails = null;
  let selectedClassData = null;
  let chapters = [];
  let chapterData = null;
  let topics = [];
  let clickerTopics = [];
  let assignedPassages = [];
  let currentView = 'setup'; // 'setup' | 'passage' | 'quiz'
  let isConnected = false;
  let sortAttemptedFirst = false; // persists across questions until the user toggles it

  // Mode: 'chapter' | 'baseline' | 'revision' | 'comprehension'
  let currentMode = 'chapter';
  let baselineTests = [];
  let revisionTests = [];
  let baselineData = null;
  let revisionData = null;
  // Student IDs assigned the selected test (Set of String), or null = no restriction
  // (whole-class assignment / chapter tests) => all clicker-holders allowed.
  let assignedStudentIds = null;
  // Comprehension: the test_data fetch result cached from the Passage read-through
  // view, so "View Questions" doesn't refetch what showPassageView() already loaded.
  let passageFetchResult = null;
  // Rendered passage paragraphs (HTML), reused in the quiz view's side panel.
  let passageBodyHtml = '';

  // ===== DOM: common =====
  const userNameEl = document.getElementById('userName');
  const logoutBtn = document.getElementById('logoutBtn');
  const sdkStatusEl = document.getElementById('sdkStatus');
  const connectionStatusEl = document.getElementById('connectionStatus');
  const connectionTextEl = document.getElementById('connectionText');

  // ===== DOM: setup view =====
  const setupView = document.getElementById('setupView');
  const classNameField = document.getElementById('classNameField');
  const modeSelect = document.getElementById('modeSelect');
  const chapterGroup = document.getElementById('chapterGroup');
  const testGroup = document.getElementById('testGroup');
  const chapterSelect = document.getElementById('chapterSelect');
  const testTypeSelect = document.getElementById('testTypeSelect');
  const topicSelect = document.getElementById('topicSelect');
  const topicGroup = document.getElementById('topicGroup');
  const passageSelect = document.getElementById('passageSelect');
  const passageGroup = document.getElementById('passageGroup');
  const baselineGroup = document.getElementById('baselineGroup');
  const baselineSelect = document.getElementById('baselineSelect');
  const revisionGroup = document.getElementById('revisionGroup');
  const revisionSelect = document.getElementById('revisionSelect');
  const goBackBtn = document.getElementById('goBackBtn');
  const continueToGenerateBtn = document.getElementById('continueToGenerateBtn');

  // ===== DOM: passage view (English Comprehension read-through) =====
  const passageView = document.getElementById('passageView');
  const passageViewText = document.getElementById('passageViewText');
  const goBackFromPassageBtn = document.getElementById('goBackFromPassageBtn');
  const viewQuestionsBtn = document.getElementById('viewQuestionsBtn');


  // ===== DOM: quiz view =====
  const quizView = document.getElementById('quizView');
  const quizTestIconWrap = document.getElementById('quizTestIconWrap');
  const quizTestIcon = document.getElementById('quizTestIcon');
  const quizPassagePanel = document.getElementById('quizPassagePanel');
  const quizPassageText = document.getElementById('quizPassageText');
  const stackedImageModal = document.getElementById('stackedImageModal');
  const stackedImageClose = document.getElementById('stackedImageClose');
  const stackedZoomImage = document.getElementById('stackedZoomImage');
  const zoomPassageBtn = document.getElementById('zoomPassageBtn');
  const passageZoomModal = document.getElementById('passageZoomModal');
  const passageZoomClose = document.getElementById('passageZoomClose');
  const passageZoomText = document.getElementById('passageZoomText');
  const quizTestType = document.getElementById('quizTestType');
  const quizTestTitle = document.getElementById('quizTestTitle');
  const quizBreadcrumb = document.getElementById('quizBreadcrumb');
  const quizBreadcrumbSep = document.getElementById('quizBreadcrumbSep');
  const quizClassName = document.getElementById('quizClassName');
  const timerDisplay = document.getElementById('timerDisplay');
  const questionNav = document.getElementById('questionNav');
  const questionCard = document.getElementById('questionCard');
  const noQuestions = document.getElementById('noQuestions');
  const questionContent = document.getElementById('questionContent');
  const questionText = document.getElementById('questionText');
  const questionImage = document.getElementById('questionImage');
  const questionImageWrap = document.getElementById('questionImageWrap');
  const zoomQuesBtn = document.getElementById('zoomQuesBtn');
  const expandImageBtn = document.getElementById('expandImageBtn');
  const zoomModal = document.getElementById('zoomModal');
  const zoomCard = document.getElementById('zoomCard');
  const responsesTop = document.querySelector('.responses-top');
  const allAnsweredPanel = document.getElementById('allAnsweredPanel');
  const allAnsweredCount = document.getElementById('allAnsweredCount');
  const allAnsweredNextBtn = document.getElementById('allAnsweredNextBtn');
  const testResultModal = document.getElementById('testResultModal');
  const resultClose = document.getElementById('resultClose');
  const resultTie = document.getElementById('resultTie');
  const resultPodium = document.getElementById('resultPodium');
  const resultTestChip = document.getElementById('resultTestChip');
  const zoomClose = document.getElementById('zoomClose');
  const zoomQuestionText = document.getElementById('zoomQuestionText');
  const zoomQuestionRow = document.getElementById('zoomQuestionRow');
  const zoomImage = document.getElementById('zoomImage');
  const zoomImageStage = document.getElementById('zoomImageStage');
  const zoomPrev = document.getElementById('zoomPrev');
  const zoomNext = document.getElementById('zoomNext');
  const zoomImageCount = document.getElementById('zoomImageCount');
  const zoomOptions = document.getElementById('zoomOptions');
  const optionsList = document.getElementById('optionsList');
  const responseCount = document.getElementById('responseCount');
  const totalStudents = document.getElementById('totalStudents');
  const responsesList = document.getElementById('responsesList');
  const sortResponsesBtn = document.getElementById('sortResponsesBtn');
  const startBtn = document.getElementById('startBtn');
  const nextBtn = document.getElementById('nextBtn');
  const stopAndSubmitBtn = document.getElementById('stopAndSubmitBtn');
  const activeStudentsModal = document.getElementById('activeStudentsModal');
  const activeStudentsGrid = document.getElementById('activeStudentsGrid');
  const activeStudentsGoBack = document.getElementById('activeStudentsGoBack');
  const activeStudentsStartTest = document.getElementById('activeStudentsStartTest');
  const activeStudentsClose = document.getElementById('activeStudentsClose');
  const activeStudentsPresentCount = document.getElementById('activeStudentsPresentCount');

  const confirmModal = document.getElementById('confirmModal');
  const confirmModalTitle = document.getElementById('confirmModalTitle');
  const confirmModalDesc = document.getElementById('confirmModalDesc');
  const confirmCancelBtn = document.getElementById('confirmCancelBtn');
  const confirmYesBtn = document.getElementById('confirmYesBtn');
  const successModal = document.getElementById('successModal');
  const successModalClose = document.getElementById('successModalClose');
  const modalQuizInfo = document.getElementById('modalQuizInfo');
  const modalViewReportsBtn = document.getElementById('modalViewReportsBtn');
  const modalQuestionAnalysisBtn = document.getElementById('modalQuestionAnalysisBtn');

  const appLoader = document.getElementById('appLoader');
  const appLoaderText = document.getElementById('appLoaderText');
  const appLoaderSubtext = document.getElementById('appLoaderSubtext');

  let _pendingStopIsSubmit = false;

  /** Students who pressed their clicker during attendance modal */
  let attendanceStudentIds = new Set();
  /** True after "Start Test" on attendance modal */
  let attendanceRequired = false;
  /** Whether SDK attendance capture has been started from modal */
  let attendanceCaptureStarted = false;
  // Attendance modal filter chip: 'all' | 'marked' | 'unmarked'
  let attendanceFilter = 'all';

  // Same device glyph the Assign Devices badges use.
  const CLICKER_ICON = `<svg class="clicker-badge-icon" width="11" height="14" viewBox="0 0 12 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
      <rect x="1" y="1" width="10" height="14" rx="2.5"></rect>
      <circle cx="4.2" cy="5.4" r="0.95" fill="currentColor" stroke="none"></circle>
      <circle cx="7.8" cy="5.4" r="0.95" fill="currentColor" stroke="none"></circle>
      <circle cx="4.2" cy="9.4" r="0.95" fill="currentColor" stroke="none"></circle>
      <circle cx="7.8" cy="9.4" r="0.95" fill="currentColor" stroke="none"></circle>
    </svg>`;

  function showAppLoader(text, subtext) {
    if (!appLoader) return;
    if (appLoaderText) appLoaderText.textContent = text || 'Working...';
    if (appLoaderSubtext) appLoaderSubtext.textContent = subtext || 'Please wait a moment.';
    appLoader.classList.remove('hidden');
  }

  function hideAppLoader() {
    if (!appLoader) return;
    appLoader.classList.add('hidden');
  }

  function resetAttendanceState() {
    attendanceStudentIds = new Set();
    attendanceRequired = false;
    attendanceCaptureStarted = false;
    if (activeStudentsStartTest) activeStudentsStartTest.textContent = 'Start Test';
    updatePresentCountUI();
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isAttendanceModalOpen() {
    return activeStudentsModal && !activeStudentsModal.classList.contains('hidden');
  }

  // The count lives on the grid now, since it needs the same roster the cards
  // are built from. Re-rendering keeps the two in step.
  function updatePresentCountUI() {
    renderActiveStudentsGrid();
  }

  function resolveStudentIdFromClickerId(clickerId) {
    const entry = Object.entries(assignments).find(([, assignment]) => {
      if (!assignment) return false;
      const assignedClickerId = typeof assignment === 'object' ? assignment.clickerId : assignment;
      return assignedClickerId === clickerId || parseInt(assignedClickerId, 10) === parseInt(clickerId, 10);
    });
    return entry ? entry[0] : null;
  }

  function isStudentAllowedToRespond(studentId) {
    if (!attendanceRequired) return true;
    if (studentId == null) return false;
    return attendanceStudentIds.has(String(studentId));
  }

  /** Typeset LaTeX in the given element(s) via MathJax. Robust to MathJax still starting up. */
  function typesetMath(elements) {
    const mj = window.MathJax;
    if (!mj) return;
    const run = () => mj.typesetPromise(elements).catch((err) => console.error('MathJax typeset failed', err));
    if (mj.startup && mj.startup.promise) mj.startup.promise.then(run);
    else if (mj.typesetPromise) run();
  }

  /** Whether a student is assigned the selected test. null set => no restriction. */
  function isStudentAssigned(studentId) {
    if (assignedStudentIds == null) return true;
    if (studentId == null) return false;
    return assignedStudentIds.has(String(studentId));
  }

  // The attendance roster, printed once each time the popup opens. The
  // students are the API's: Assign Devices fetches teacherapis/class/students/
  // and stores the list, roll numbers are stitched on from
  // onboarding/clicker/devices/, and this screen reads that back - so a name
  // missing here was either never returned by that call or holds no clicker.
  function logAttendanceRoster() {
    const rows = (students || []).map((student) => {
      const assignment = assignments[String(student.id)] || assignments[student.id];
      const clickerId = assignment?.clickerId ?? null;
      const assigned = isStudentAssigned(student.id);
      return {
        student_id: student.id,
        name: student.name,
        roll_no: window.studentRealRollNumber(student) ?? '-',
        clicker_id: clickerId ?? '-',
        on_screen: !!clickerId && assigned,
        left_out: !clickerId ? 'no clicker assigned' : (!assigned ? 'not assigned this test' : ''),
      };
    });
    const shown = rows.filter((r) => r.on_screen).length;
    const scope = assignedStudentIds == null
      ? 'all clicker holders'
      : `${assignedStudentIds.size} assigned to this test`;
    const summary =
      `class ${selectedClassData?.sectionId ?? '?'}: ${shown} of ${rows.length} students on ` +
      `screen (${scope}).\nNames from the stored class list (teacherapis/class/students/); ` +
      'devices and roll numbers live from onboarding/clicker/devices/.';
    console.log(`[attendance] ${summary}`);
    console.table(rows);
    // Also to the terminal, between banners: a renderer console.log only ever
    // reaches DevTools, and the terminal is where this is being read.
    window.electronAPI.printAttendanceRoster?.({ summary, rows });
  }

  function renderActiveStudentsGrid() {
    if (!activeStudentsGrid) return;
    // Only students the teacher actually gave a clicker to — without one they
    // can't press OK, so they have no place on an attendance list.
    const roster = (students || []).filter((student) => {
      const assignment = assignments[String(student.id)] || assignments[student.id];
      return !!assignment?.clickerId && isStudentAssigned(student.id);
    });

    // Roll number order; anyone without one follows, ordered by clicker id.
    const clickerOf = (student) => {
      const assignment = assignments[String(student.id)] || assignments[student.id];
      return parseInt(assignment?.clickerId, 10) || 0;
    };
    const rollOf = (student) => {
      const real = window.studentRealRollNumber(student);
      const n = real === null ? NaN : parseInt(real, 10);
      return Number.isNaN(n) ? null : n;
    };
    roster.sort((a, b) => {
      const ra = rollOf(a);
      const rb = rollOf(b);
      if (ra !== null && rb !== null && ra !== rb) return ra - rb;
      if (ra !== null && rb === null) return -1;
      if (ra === null && rb !== null) return 1;
      return clickerOf(a) - clickerOf(b);
    });

    if (roster.length === 0) {
      activeStudentsGrid.innerHTML = `
        <div class="no-responses-placeholder" style="grid-column: 1 / -1;">
          <p>No students with assigned clickers found.</p>
        </div>
      `;
      updateAttendanceCount(0, 0);
      return;
    }

    const presentCount = roster.filter(s => attendanceStudentIds.has(String(s.id))).length;
    updateAttendanceCount(presentCount, roster.length);

    const visible = roster.filter((student) => {
      if (attendanceFilter === 'marked') return attendanceStudentIds.has(String(student.id));
      if (attendanceFilter === 'unmarked') return !attendanceStudentIds.has(String(student.id));
      return true;
    });

    if (visible.length === 0) {
      activeStudentsGrid.innerHTML = `
        <div class="no-responses-placeholder" style="grid-column: 1 / -1;">
          <p>${attendanceFilter === 'marked' ? 'No students marked present yet.' : 'Every student is marked present.'}</p>
        </div>
      `;
      return;
    }

    activeStudentsGrid.innerHTML = visible.map((student) => {
      const sid = student.id;
      const assignment = assignments[String(sid)] || assignments[sid];
      const clickerId = assignment?.clickerId;
      const present = attendanceStudentIds.has(String(sid));
      const name = escapeHtml(student.name || student.student_name || 'Student');
      const badgeHtml = clickerId
        ? `<span class="as-clicker-badge">${CLICKER_ICON}#${clickerId}</span>`
        : `<span class="as-clicker-badge as-badge-empty">${CLICKER_ICON}&ndash;</span>`;
      return `
        <div class="as-student-card${present ? ' as-present' : ''}" data-student-id="${sid}">
          <div class="as-student-top">
            <span class="as-student-roll">Roll No. ${window.studentRollNumberOrDash(student)}</span>
            ${badgeHtml}
          </div>
          <div class="as-student-name">${name}</div>
        </div>
      `;
    }).join('');
  }

  // Attendance is captured from the moment the popup opens, so Start Test
  // simply waits for at least one student to be marked present.
  function syncStartTestButton() {
    if (!activeStudentsStartTest) return;
    activeStudentsStartTest.disabled = attendanceCaptureStarted && attendanceStudentIds.size === 0;
  }

  function updateAttendanceCount(present, total) {
    syncStartTestButton();
    if (!activeStudentsPresentCount) return;
    activeStudentsPresentCount.innerHTML =
      `<strong>${present}</strong>/${total} <span>Students present</span>`;
  }

  function handleAttendanceClicker(data) {
    if (!attendanceCaptureStarted) return;
    const clickerId = data.clicker_id || data.keyId || data.keypad_id;
    if (clickerId == null) return;
    const studentId = resolveStudentIdFromClickerId(clickerId);
    if (!studentId) return;
    const assignment = assignments[String(studentId)] || assignments[studentId];
    if (!assignment?.clickerId) return;
    if (!isStudentAssigned(studentId)) return;
    attendanceStudentIds.add(String(studentId));
    renderActiveStudentsGrid();
  }

  async function ensureClickerConnectedForAttendance() {
    const connectionResponse = await window.electronAPI.checkClickerConnection();
    if (!connectionResponse?.success || !connectionResponse?.data?.is_connected) {
      await window.electronAPI.initializeClickerSDK();
      await window.electronAPI.connectClickerBaseStation({ connection_mode: 1, connection_param: '' });
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  // ===== View switching =====
  function showView(viewName) {
    currentView = viewName;
    setupView.classList.toggle('hidden', viewName !== 'setup');
    passageView.classList.toggle('hidden', viewName !== 'passage');
    quizView.classList.toggle('hidden', viewName !== 'quiz');
    // The breadcrumb and the subject theme belong to the passage read-through
    // and the live quiz; setup keeps the plain brand header and the default
    // palette.
    if (quizBreadcrumb) quizBreadcrumb.classList.toggle('hidden', viewName !== 'quiz' && viewName !== 'passage');
    // The passage read-through is the same lesson as the quiz that follows, so
    // it wears the same subject theme; the quiz view sets its own on render.
    if (viewName === 'passage') applyQuizTheme();
    else if (viewName !== 'quiz') clearQuizTheme();
  }

  // ===== Zoom Ques. / Expand image =====
  // Pure UI over what is already rendered: the overlay clones the live
  // question/option markup (MathJax has already run on it) rather than
  // re-deriving anything from the question payload.
  // Same overlay, two ways in: Zoom Ques. blows up the whole question, while
  // Expand image shows the diagram on its own.
  // A question can carry more than one diagram, so the blown-up image is a
  // gallery: arrows and a counter appear as soon as there is a second one.
  let zoomGallery = [];
  let zoomGalleryIndex = 0;

  // Every diagram of the current question, in the order they sit on screen:
  // the ones left inline in the question text first, then the one lifted into
  // the framed box underneath it.
  function questionImageSources() {
    // Walk the question block itself so the diagrams come back in the order
    // they appear on screen, framed one included, each one exactly once —
    // the framed box now sits inside the wording rather than after it.
    const block = questionImageWrap?.closest('.question-block') || questionText;
    const sources = [];
    block.querySelectorAll('img').forEach((img) => {
      if (img === questionImage && questionImage.classList.contains('hidden')) return;
      const src = img.getAttribute('src');
      if (src && !sources.includes(src)) sources.push(src);
    });
    return sources;
  }

  function showZoomImage(index) {
    if (!zoomGallery.length) return;
    const count = zoomGallery.length;
    zoomGalleryIndex = (index + count) % count; // wraps, so neither arrow is ever a dead end
    zoomImage.src = zoomGallery[zoomGalleryIndex];
    if (zoomImageCount) zoomImageCount.textContent = `${zoomGalleryIndex + 1} / ${count}`;
  }

  function setZoomGallery(sources) {
    zoomGallery = (sources || []).filter(Boolean);
    const many = zoomGallery.length > 1;
    if (zoomImageStage) {
      zoomImageStage.classList.toggle('hidden', zoomGallery.length === 0);
      zoomImageStage.classList.toggle('is-multi', many);
    }
    if (zoomPrev) zoomPrev.classList.toggle('hidden', !many);
    if (zoomNext) zoomNext.classList.toggle('hidden', !many);
    if (zoomImageCount) zoomImageCount.classList.toggle('hidden', !many);
    showZoomImage(0);
  }

  // Expand any single image (an option's diagram) on its own.
  function openImageZoom(src) {
    if (!src || !zoomModal) return;
    zoomCard.classList.add('zoom-card-image-only');
    if (zoomQuestionRow) zoomQuestionRow.classList.add('hidden');
    zoomOptions.classList.add('hidden');
    setZoomGallery([src]);
    zoomModal.classList.remove('hidden');
    if (zoomClose) zoomClose.focus();
  }

  function openZoom(mode) {
    if (!questions.length || !zoomModal) return;
    closeStackedImage(); // a fresh zoom starts with nothing stacked on it
    const imageOnly = mode === 'image';
    const hasImage = !questionImage.classList.contains('hidden');

    zoomCard.classList.toggle('zoom-card-image-only', imageOnly);
    if (zoomQuestionRow) zoomQuestionRow.classList.toggle('hidden', imageOnly);
    zoomOptions.classList.toggle('hidden', imageOnly);
    if (!imageOnly) {
      zoomQuestionText.innerHTML = questionText.innerHTML;
      zoomOptions.innerHTML = optionsList.innerHTML;
      // The copy would otherwise carry the originals' ids, leaving two of each
      // in the page for getElementById to pick between.
      zoomCard.querySelectorAll('.zoom-question-text [id], .zoom-options [id]')
        .forEach((el) => el.removeAttribute('id'));
    }

    // Expand image stands in for the whole question's diagrams. Zoom Ques.
    // clones the wording, which now carries the diagrams inside it - the
    // framed box sits in the flow of the text rather than after it - so the
    // stage below would only repeat what the clone already shows. It is used
    // only for a framed image that is still outside the wording.
    const framedInText = questionImageWrap && questionText.contains(questionImageWrap);
    setZoomGallery(imageOnly
      ? questionImageSources()
      : (hasImage && !framedInText ? [questionImage.getAttribute('src')] : []));

    zoomModal.classList.remove('hidden');
    if (zoomClose) zoomClose.focus();
  }

  function closeZoom() {
    // Never leave an image popup floating over nothing.
    closeStackedImage();
    if (zoomModal) zoomModal.classList.add('hidden');
  }

  // A diagram opened from inside the zoomed question lands on top of it, not
  // in place of it: closing the image leaves the blown-up question on the
  // board, which is what the teacher was showing.
  function openStackedImage(src) {
    if (!src || !stackedImageModal) return;
    stackedZoomImage.src = src;
    stackedImageModal.classList.remove('hidden');
    if (stackedImageClose) stackedImageClose.focus();
  }

  function closeStackedImage() {
    if (stackedImageModal) stackedImageModal.classList.add('hidden');
  }

  // The passage beside the questions is a narrow column, so it gets the same
  // treatment the question does: a chip in its corner blows it up full width.
  // The text is already laid out (and typeset) in the panel, so the overlay
  // shows a copy of it rather than rebuilding it.
  function openPassageZoom() {
    if (!passageZoomModal || !quizPassageText) return;
    passageZoomText.innerHTML = quizPassageText.innerHTML;
    passageZoomModal.classList.remove('hidden');
    if (passageZoomClose) passageZoomClose.focus();
  }

  function closePassageZoom() {
    if (passageZoomModal) passageZoomModal.classList.add('hidden');
  }

  // innerHTML copies the Expand image chips of the question and its options
  // but not the listeners they had, so the clone gets its own - delegated, so
  // it keeps working for whatever question is cloned in next.
  if (zoomCard) {
    zoomCard.addEventListener('click', (event) => {
      const btn = event.target.closest('.expand-image-btn');
      if (!btn || !zoomCard.contains(btn)) return;
      event.stopPropagation();
      const wrap = btn.closest('.question-image-wrap, .option-image-wrap');
      const src = btn.dataset.expandSrc || wrap?.querySelector('img')?.getAttribute('src');
      if (src) openStackedImage(src);
    });
  }
  if (stackedImageClose) stackedImageClose.addEventListener('click', closeStackedImage);
  if (stackedImageModal) {
    stackedImageModal.addEventListener('click', (event) => {
      if (event.target === stackedImageModal) closeStackedImage();
    });
  }

  if (zoomPassageBtn) zoomPassageBtn.addEventListener('click', openPassageZoom);
  if (passageZoomClose) passageZoomClose.addEventListener('click', closePassageZoom);
  if (passageZoomModal) {
    passageZoomModal.addEventListener('click', (event) => {
      if (event.target === passageZoomModal) closePassageZoom();
    });
  }

  if (zoomQuesBtn) zoomQuesBtn.addEventListener('click', () => openZoom('question'));
  if (expandImageBtn) expandImageBtn.addEventListener('click', () => openZoom('image'));
  if (zoomClose) zoomClose.addEventListener('click', closeZoom);
  if (zoomModal) {
    zoomModal.addEventListener('click', (event) => {
      if (event.target === zoomModal) closeZoom();
    });
  }
  if (zoomPrev) zoomPrev.addEventListener('click', () => showZoomImage(zoomGalleryIndex - 1));
  if (zoomNext) zoomNext.addEventListener('click', () => showZoomImage(zoomGalleryIndex + 1));
  document.addEventListener('keydown', (event) => {
    // Topmost first, so Esc peels the stack one popup at a time.
    if (stackedImageModal && !stackedImageModal.classList.contains('hidden')) {
      if (event.key === 'Escape') closeStackedImage();
      return;
    }
    if (passageZoomModal && !passageZoomModal.classList.contains('hidden')) {
      if (event.key === 'Escape') closePassageZoom();
      return;
    }
    if (!zoomModal || zoomModal.classList.contains('hidden')) return;
    if (event.key === 'Escape') closeZoom();
    else if (zoomGallery.length < 2) return;
    else if (event.key === 'ArrowLeft') showZoomImage(zoomGalleryIndex - 1);
    else if (event.key === 'ArrowRight') showZoomImage(zoomGalleryIndex + 1);
  });

  // ===== Test results modal =====
  // Fed from the API by showResultsOrFallback(); the dummies below are what
  // window.showTestResults() previews from the console. The shape is
  // { testLabel, testName, podium[], performers[] } where a podium entry is
  // { rank, rollNo, name, accuracy }, and two entries carrying the same rank
  // put that place into its shared layout.
  const DUMMY_RESULTS = {
    testLabel: 'Quest',
    testName: 'Definition of Line Segment',
    podium: [
      { rank: 1, rollNo: 21, name: 'Ramakrishnan Subhramaniam', accuracy: 48 },
      { rank: 2, rollNo: 21, name: 'Ramakrishnan Subhramaniam', accuracy: 48 },
      { rank: 3, rollNo: 21, name: 'Ramakrishnan Subhramaniam', accuracy: 48 }
    ],
    performers: [
      { rank: 1, rollNo: 1, name: 'Sumanth Reddy', accuracy: 48 },
      { rank: 2, rollNo: 1, name: 'Sumanth Reddy', accuracy: 48 },
      { rank: 3, rollNo: 1, name: 'Sumanth Reddy', accuracy: 48 }
    ]
  };

  // Same data with a shared first place, to preview the tie layout for one
  // place; 'tie-all' below previews the far end of it, two at every place.
  const DUMMY_RESULTS_TIE = {
    testLabel: 'Quest',
    testName: 'Definition of Line Segment',
    podium: [
      { rank: 1, rollNo: 21, name: 'Ramakrishnan Subhramaniam', accuracy: 48 },
      { rank: 1, rollNo: 7, name: 'Sumanth Reddy', accuracy: 48 },
      { rank: 2, rollNo: 21, name: 'Ramakrishnan Subhramaniam', accuracy: 48 },
      { rank: 3, rollNo: 21, name: 'Ramakrishnan Subhramaniam', accuracy: 48 }
    ],
    performers: [
      { rank: 1, rollNo: 1, name: 'Sumanth Reddy', accuracy: 48 },
      { rank: 1, rollNo: 2, name: 'Sumanth Reddy', accuracy: 48 },
      { rank: 2, rollNo: 1, name: 'Sumanth Reddy', accuracy: 48 },
      { rank: 3, rollNo: 1, name: 'Sumanth Reddy', accuracy: 48 }
    ]
  };

  // Where each roll-number medallion sits on the 710.95 x 455.42 podium
  // stage, straight off the Figma frame. A place taken alone is drawn at the
  // full 110px on `single`; a place shared by two puts a smaller medallion on
  // either side of it. The frame's shared first place sets the rule the other
  // two follow: the pair is centred on the single's centre and sits on the
  // same bottom edge, so `k` is all that shrinks to make room. The short
  // blocks are narrower, hence their smaller `k`.
  const MEDALLIONS = {
    1: {
      single: { left: 300.366, top: 95, k: 1 },
      tieLeft: { left: 249.03, top: 105.746, k: 0.89951 },
      tieRight: { left: 362.976, top: 105.746, k: 0.89951 }
    },
    2: {
      single: { left: 74.476, top: 150, k: 1 },
      tieLeft: { left: 48.49, top: 184.76, k: 0.684 },
      tieRight: { left: 135.22, top: 184.76, k: 0.684 }
    },
    3: {
      single: { left: 518.476, top: 180, k: 1 },
      tieLeft: { left: 492.49, top: 214.76, k: 0.684 },
      tieRight: { left: 579.22, top: 214.76, k: 0.684 }
    }
  };

  function medallion(entry, place, rank, { crowned = false, secondHalf = false } = {}) {
    return `
      <div class="podium-avatar pa-rank-${rank}${secondHalf ? ' is-second-half' : ''}"
           style="left:${place.left}px; top:${place.top}px; --k:${place.k};">
        <span class="pa-ring"></span>
        <span class="pa-core"></span>
        <span class="pa-roll">
          <span class="pa-roll-label">Roll No</span>
          <span class="pa-roll-no">${escapeHtml(entry.rollNo)}</span>
        </span>
        <span class="pa-medal">
          <span class="pa-medal-tails"></span>
          <span class="pa-medal-disc"></span>
          <span class="pa-medal-rank">${rank}</span>
        </span>
        ${crowned ? '<span class="pa-crown"></span>' : ''}
      </div>
    `;
  }

  function podiumRow(entry) {
    return `
      <span class="pb-row">
        <span class="pb-name">${escapeHtml(entry.name)}</span>
        <span class="pb-score">${entry.accuracy}%</span>
      </span>
    `;
  }

  // Any of the three blocks can carry two names, divider and all - the frame
  // draws that for a shared first place, and the short blocks stack their pair
  // the same way, centred on the face where the single name sits.
  function podiumBlock(rank, entries) {
    const single = entries.length < 2 ? ' is-single' : '';
    const rows = entries.map(podiumRow).join('<span class="pb-divider"></span>');
    return `
      <div class="pblock pblock-${rank}">
        <i class="pb-face"></i><i class="pb-shade"></i><i class="pb-cap"></i>
        <span class="pb-rows${single}">${rows}</span>
      </div>
    `;
  }

  const PLACE_WORDS = { 1: 'first', 2: 'second', 3: 'third' };

  // "first", "first and second", "first, second and third".
  function placeList(places) {
    const words = places.map(place => PLACE_WORDS[place]);
    if (words.length < 2) return words.join('');
    return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
  }

  // The medallions for one place: the single spot when it is held alone, the
  // two spots beside it when it is shared.
  function placeMedallions(entries, rank, options = {}) {
    const spots = MEDALLIONS[rank];
    if (entries.length > 1) {
      return [
        medallion(entries[0], spots.tieLeft, rank, options),
        medallion(entries[1], spots.tieRight, rank, { ...options, secondHalf: true })
      ];
    }
    return entries.length ? [medallion(entries[0], spots.single, rank, options)] : [];
  }

  function renderTestResults(data) {
    // A place is shared whenever two entries carry the same rank. Any of the
    // three can be, up to all three at once, so the banner names every one of
    // them rather than assuming there is a single culprit.
    const tiedPlaces = [1, 2, 3].filter(r => data.podium.filter(e => e.rank === r).length > 1);
    const isTie = tiedPlaces.length > 0;

    if (resultTie) {
      resultTie.classList.toggle('hidden', !isTie);
      if (isTie) {
        resultTie.textContent =
          `It’s a Tie at ${placeList(tiedPlaces)} place${tiedPlaces.length > 1 ? 's' : ''}!`;
      }
    }
    if (resultTestChip) {
      resultTestChip.innerHTML =
        `<b>${escapeHtml(data.testLabel)}:</b> <strong>${escapeHtml(data.testName)}</strong>`;
    }

    // A block holds two people at most, which is what the API sends per place.
    const winners = data.podium.filter(e => e.rank === 1).slice(0, 2);
    const second = data.podium.filter(e => e.rank === 2).slice(0, 2);
    const third = data.podium.filter(e => e.rank === 3).slice(0, 2);

    if (resultPodium) {
      const parts = ['<span class="stage-sparkles"></span>'];
      if (winners.length) parts.push(podiumBlock(1, winners));
      if (second.length) parts.push(podiumBlock(2, second));
      if (third.length) parts.push(podiumBlock(3, third));
      parts.push(
        '<div class="podium-base"><span class="podium-base-back"></span><span class="podium-base-front"></span></div>'
      );
      // The crown belongs to first place only. Third goes down before second,
      // the order the frame overlaps them in.
      parts.push(...placeMedallions(winners, 1, { crowned: true }));
      parts.push(...placeMedallions(third, 3));
      parts.push(...placeMedallions(second, 2));
      resultPodium.innerHTML = parts.join('');
    }

  }

  // The card is drawn at the frame's full 775 x 1140, which no 800px-tall
  // window can show. Rather than reflow it into something the design never
  // described, scale the whole thing down to whatever fits.
  const RESULT_CARD_WIDTH = 775;
  function fitResultCard() {
    if (!testResultModal || testResultModal.classList.contains('hidden')) return;
    const card = testResultModal.querySelector('.result-card');
    if (!card) return;
    card.style.setProperty('--result-zoom', '1');
    const availableW = testResultModal.clientWidth - 32;
    const availableH = testResultModal.clientHeight - 32;
    const zoom = Math.min(1, availableW / RESULT_CARD_WIDTH, availableH / card.offsetHeight);
    card.style.setProperty('--result-zoom', String(Math.max(0.3, zoom)));
  }
  window.addEventListener('resize', fitResultCard);

  // Two students at all three places - six names, the most the podium can hold.
  const DUMMY_RESULTS_TIE_ALL = {
    testLabel: 'Quest',
    testName: 'Definition of Line Segment',
    podium: [
      { rank: 1, rollNo: 21, name: 'Ramakrishnan Subhramaniam', accuracy: 92 },
      { rank: 1, rollNo: 7, name: 'Sumanth Reddy', accuracy: 92 },
      { rank: 2, rollNo: 12, name: 'Ananya Krishnamurthy', accuracy: 76 },
      { rank: 2, rollNo: 3, name: 'Devika Nair', accuracy: 76 },
      { rank: 3, rollNo: 18, name: 'Harishankar Venkatesan', accuracy: 60 },
      { rank: 3, rollNo: 9, name: 'Meera Pillai', accuracy: 60 }
    ],
    performers: [
      { rank: 1, rollNo: 21, name: 'Ramakrishnan Subhramaniam', accuracy: 92 },
      { rank: 1, rollNo: 7, name: 'Sumanth Reddy', accuracy: 92 },
      { rank: 2, rollNo: 12, name: 'Ananya Krishnamurthy', accuracy: 76 },
      { rank: 2, rollNo: 3, name: 'Devika Nair', accuracy: 76 },
      { rank: 3, rollNo: 18, name: 'Harishankar Venkatesan', accuracy: 60 },
      { rank: 3, rollNo: 9, name: 'Meera Pillai', accuracy: 60 }
    ]
  };

  const DUMMY_BY_VARIANT = { tie: DUMMY_RESULTS_TIE, 'tie-all': DUMMY_RESULTS_TIE_ALL };

  /**
   * @param {'tie'|'tie-all'|undefined} variant — 'tie' previews one shared
   * place, 'tie-all' two students at every place.
   */
  window.showTestResults = function showTestResults(variant) {
    if (!testResultModal) return;
    renderTestResults(DUMMY_BY_VARIANT[variant] || DUMMY_RESULTS);
    testResultModal.classList.remove('hidden');
    fitResultCard();
  };

  // Results come back keyed by student id, each with their own `roll_number`
  // read off the clicker mapping server-side. That is the one to trust: it is
  // computed when the results are, so it already knows about any device moved
  // during the session. The copy Assign Devices stitched onto the students we
  // stored is the same number from the same place, just older, so it only
  // stands in when the API sends none.
  function rollNoForStudent(studentId, apiRollNo) {
    if (apiRollNo !== undefined && apiRollNo !== null && apiRollNo !== '') return apiRollNo;
    const student = students.find(s => String(s.id ?? s.student_id) === String(studentId));
    return window.studentRollNumberOrDash(student);
  }

  // Maps the API payload onto what renderTestResults() expects. The podium and
  // Top Performers are the same people, so one list feeds both.
  function resultsFromApi(data) {
    const entries = (data?.results || []).map(r => ({
      rank: r.rank,
      rollNo: rollNoForStudent(r.student_id, r.roll_number),
      name: r.student_name || `Student ${r.student_id}`,
      accuracy: r.accuracy
    }));
    return {
      testLabel: data?.test_label || 'Test',
      testName: data?.test_name || '',
      podium: entries,
      performers: entries
    };
  }

  async function showResultsOrFallback(sessionId, responsePayload) {
    try {
      const result = await window.electronAPI.clickerLeaderboard(sessionId, {
        responses: responsePayload
      });
      const data = result?.data?.data || result?.data;
      // The API decides whether a podium is worth showing - it takes a few
      // students who actually did well. A `false` is an answer, not a failure,
      // so it goes to the same plain confirmation the screen used before.
      if (result?.success && data?.show_leaderboard === false) {
        showSuccessModal();
        return;
      }
      if (result?.success && data?.results?.length) {
        renderTestResults(resultsFromApi(data));
        testResultModal.classList.remove('hidden');
        fitResultCard();
        return;
      }
      console.warn('Leaderboard unavailable:', result?.error || 'no results');
    } catch (error) {
      console.warn('Leaderboard failed:', error?.message || error);
    }
    // Any failure at all falls back to the plain confirmation.
    showSuccessModal();
  }

  // The test is over, so closing the results goes back to Assign Devices -
  // the finished question screen behind the popup has nothing left to do.
  async function closeTestResults() {
    if (testResultModal) testResultModal.classList.add('hidden');
    await window.electronAPI.goto('assign-device');
  }

  // Same two actions the old success modal offered.
  const resultAnalysisBtn = document.getElementById('resultAnalysisBtn');
  const resultReportsBtn = document.getElementById('resultReportsBtn');
  // Both open in the system browser and leave this popup exactly where it is:
  // the teacher is projecting it, and only the cross takes it down.
  if (resultReportsBtn) {
    resultReportsBtn.addEventListener('click', async () => {
      await openReport();
    });
  }
  if (resultAnalysisBtn) {
    resultAnalysisBtn.addEventListener('click', async () => {
      await openQuestionWiseAnalysis();
    });
  }

  // The cross is the only way out of the results: no backdrop click, no Esc.
  // Teachers project this at the end of a quiz and a stray click on the dim
  // area used to wipe it off the board with no way back. It leads back to
  // Assign Devices, the same place the plain submitted popup goes.
  if (resultClose) resultClose.addEventListener('click', closeTestResults);

  // ===== Subject themes =====
  // Client-side only: the subject name decides which palette/artwork the live
  // quiz wears. Add a theme here and a body[data-theme="..."] block in
  // main.css; anything not listed falls back to the default purple.
  // Order matters: Biology/Chemistry/Physics are checked before the generic
  // "science" catch-all so a specific subject wins over it.
  const SUBJECT_THEMES = [
    { theme: 'math', match: /\b(math|maths|mathematics|algebra|geometry)\b/i },
    { theme: 'biology', match: /\b(bio|biology|botany|zoology)\b/i },
    { theme: 'chemistry', match: /\b(chem|chemistry)\b/i },
    { theme: 'physics', match: /\b(phy|physics)\b/i },
    { theme: 'english', match: /\b(english|language|literature)\b/i },
    { theme: 'science', match: /\b(science|evs)\b/i }
  ];

  function themeForSubject(subject) {
    const name = String(subject || '');
    return SUBJECT_THEMES.find(t => t.match.test(name))?.theme || '';
  }

  function applyQuizTheme() {
    const subject = selectedClassData?.subject || baselineData?.subject || '';
    const theme = themeForSubject(subject);
    if (theme) document.body.dataset.theme = theme;
    else delete document.body.dataset.theme;
  }

  function clearQuizTheme() {
    delete document.body.dataset.theme;
  }

  // Header reads "<broader scope> | <narrower thing>" — chapter | topic in the
  // mock. Secondary is optional; the separator goes with it.
  function setQuizBreadcrumb(primary, secondary) {
    quizTestTitle.textContent = primary || '';
    quizTestType.textContent = secondary || '';
    if (quizBreadcrumbSep) quizBreadcrumbSep.classList.toggle('hidden', !secondary);
  }

  // Renders passage body text (single string or a list of paragraphs) as <p> blocks.
  function renderPassageParagraphs(text, paragraphs) {
    const parts = Array.isArray(paragraphs) && paragraphs.length
      ? paragraphs.map((p) => (typeof p === 'string' ? p : p?.text || p?.content || ''))
      : String(text || '').split(/\n{2,}/);
    return parts.filter(Boolean).map((p) => `<p>${escapeHtml(p)}</p>`).join('');
  }

  // Comprehension mode only: fetch the passage + its questions once, show the
  // full passage for the teacher to read, then "View Questions" continues on
  // to the normal quiz flow without refetching.
  async function showPassageView() {
    showAppLoader('Loading passage...', 'Fetching the passage content.');
    try {
      const result = await window.electronAPI.fetchQuestions({
        classId: selectedClassData.sectionId,
        courseId: selectedClassData.courseId,
        testType: 'PASSAGE',
        compId: passageSelect.value
      });
      if (!result || !result.success) throw new Error(result?.error || 'Failed to load passage');

      let data = result.data;
      if (data && data.status === 'success' && data.data) data = data.data;

      passageFetchResult = result;
      // The passage name belongs in the header, the same place and the same
      // shape the questions screen uses: "<passage> | Comprehension".
      const passageName = data?.passage_title || passageSelect.options[passageSelect.selectedIndex]?.text || 'Passage';
      setQuizBreadcrumb(passageName, 'Comprehension');
      passageBodyHtml = renderPassageParagraphs(data?.passage_text, data?.passage_paragraphs)
        || '<p>Passage text not available.</p>';
      passageViewText.innerHTML = passageBodyHtml;
      typesetMath([passageViewText]);
      showView('passage');
    } catch (error) {
      alert('Failed to load passage: ' + error.message);
    } finally {
      hideAppLoader();
    }
  }

  // ===== Clicker mappings =====
  // Both things this screen needs about a device - who is holding it and the
  // roll number stored with it - live on the clicker device mapping and nowhere
  // else. Assign Devices reads them and saves a copy, and this screen used to
  // trust that copy for the devices while refreshing only the roll numbers,
  // which left the attendance list showing the old holders whenever a device
  // was reassigned elsewhere: another machine, another teacher, the database.
  // The reply was already being fetched, so both are taken from it now, and the
  // saved copy is updated so Assign Devices agrees on the way back.
  //
  // A failed call leaves the saved copy in place rather than emptying the
  // screen - stale devices beat no devices at all.
  async function refreshClickerMappings() {
    const classId = selectedClassData?.sectionId;
    const schoolId = teacherDetails?.school_id
      || teacherDetails?.school?.school_id
      || teacherDetails?.school?.public_id
      || teacherDetails?.school?.id;
    if (!classId || !schoolId || !students.length) return;

    try {
      const result = await window.electronAPI.fetchClickerMappings({ classId, schoolId });
      if (!result?.success || !result.data) return;

      const freshAssignments = {};
      const rollNumbers = {};
      result.data.forEach((mapping) => {
        if (!mapping.student_id || mapping.is_active !== 1) return;
        const key = String(mapping.student_id);
        if (mapping.roll_no != null && mapping.roll_no !== '') rollNumbers[key] = mapping.roll_no;

        // The grid works in numbers; the API may hand back either.
        const clickerId = mapping.clicker_id == null ? null : Number(mapping.clicker_id);
        // A row with no clicker is a roll number parked on its own: that
        // student holds no device, so there is no assignment to record.
        if (clickerId == null) return;
        freshAssignments[key] = {
          clickerId,
          mappingId: mapping.mapping_id == null ? null : String(mapping.mapping_id),
          clickerSn: mapping.clicker_sn || null,
        };
      });

      assignments = freshAssignments;
      try { localStorage.setItem('deviceAssignments', JSON.stringify(assignments)); } catch (e) {}

      students.forEach((student) => {
        const rollNo = rollNumbers[String(student.id ?? student.student_id)];
        if (rollNo != null) student.rollNo = rollNo;
        else delete student.rollNo;
      });
      try { localStorage.setItem('students', JSON.stringify(students)); } catch (e) {}

      const holding = Object.keys(assignments).length;
      console.log(`[mappings] ${holding} of ${students.length} students are holding a clicker (live from onboarding/clicker/devices/).`);
      if (totalStudents) totalStudents.textContent = holding;
    } catch (error) {
      console.error('Error refreshing clicker mappings:', error);
    }
  }

  // ===== Load stored data =====
  function loadStoredData() {
    try {
      const storedAssignments = localStorage.getItem('deviceAssignments');
      const storedStudents = localStorage.getItem('students');
      const storedClass = localStorage.getItem('selectedClass');
      if (storedAssignments) assignments = JSON.parse(storedAssignments);
      if (storedStudents) students = JSON.parse(storedStudents);
      if (storedClass) selectedClassData = JSON.parse(storedClass);

      const total = Object.keys(assignments).filter(k => assignments[k] && assignments[k].clickerId).length;
      if (totalStudents) totalStudents.textContent = total;
    } catch (e) {
      console.error('Error loading stored data:', e);
    }
  }

  // ===== Load user info =====
  async function loadUserInfo() {
    const username = await window.electronAPI.getUser();
    if (username && userNameEl) userNameEl.textContent = username;

    try {
      const result = await window.electronAPI.getTeacherDetails();
      if (result.success && result.data) {
        teacherDetails = result.data.data || result.data;
      }
    } catch (error) {
      console.error('Failed to load teacher details:', error);
    }
  }

  // ===== Connection UI =====
  function updateConnectionUI(connected) {
    isConnected = connected;
    connectionStatusEl.className = connected
      ? 'nav-badge badge-connected no-drag'
      : 'nav-badge badge-disconnected no-drag';
    connectionTextEl.textContent = connected ? 'Connected' : 'Disconnected';
  }

  connectionStatusEl.addEventListener('click', async () => {
    if (isConnected) {
      try { await window.electronAPI.disconnectClicker(0); updateConnectionUI(false); } catch (e) {}
      return;
    }
    connectionStatusEl.disabled = true;
    connectionTextEl.textContent = 'Connecting...';
    try {
      const result = await window.electronAPI.connectClicker(1);
      if (result.success) {
        setTimeout(() => { connectionStatusEl.disabled = false; }, 3000);
      } else {
        throw new Error(result.error || 'Connection failed');
      }
    } catch (error) {
      alert('Failed to connect: ' + error.message);
      updateConnectionUI(false);
      connectionStatusEl.disabled = false;
    }
  });

  // ===== SDK status =====
  async function checkSDKStatus() {
    const status = await window.electronAPI.getSDKStatus();
    if (status.loaded) {
      sdkStatusEl.textContent = 'SDK Loaded';
      sdkStatusEl.className = 'nav-badge badge-sdk';
      sdkStatusEl.classList.remove('hidden');
    }
    if (status.connected) updateConnectionUI(true);
  }

  window.electronAPI.onConnectEvent((data) => {
    if (data.mode === 1) updateConnectionUI(true);
    else if (data.mode === 0) updateConnectionUI(false);
  });

  // ===== Setup view: load chapters =====
  async function loadChapters() {
    if (!selectedClassData) return;

    chapterSelect.disabled = true;
    chapterSelect.innerHTML = '<option value="">Loading...</option>';

    try {
      const result = await window.electronAPI.fetchChapters({
        classId: selectedClassData.sectionId,
        courseId: selectedClassData.courseId
      });
      if (result.success && result.data) {
        chapters = result.data.chapters || [];
        if (chapters.length === 0) {
          const emptyMessage = result.data.emptyMessage || 'Chapter not found';
          chapterSelect.innerHTML = `<option value="">${emptyMessage}</option>`;
          chapterSelect.disabled = true;
          return;
        }

        chapterSelect.innerHTML = '<option value="">Select Chapter</option>';
        chapters.forEach(chapter => {
          const option = document.createElement('option');
          option.value = chapter.chapter_id;
          option.textContent = `${chapter.chapter_name || ''}${chapter._listCompleted ? ' (Completed)' : ''}`;
          chapterSelect.appendChild(option);
        });
        chapterSelect.disabled = false;
      } else {
        chapterSelect.innerHTML = `<option value="">${result.error || 'Error loading chapters'}</option>`;
        chapterSelect.disabled = true;
      }
    } catch (error) {
      chapterSelect.innerHTML = '<option value="">Error loading chapters</option>';
    }
  }

  // Load chapter data (topics + test types)
  async function loadChapterData(chapterId) {
    if (!selectedClassData || !chapterId) return;

    testTypeSelect.disabled = true;
    testTypeSelect.innerHTML = '<option value="">Loading...</option>';

    try {
      const result = await window.electronAPI.fetchChapterData({
        classId: selectedClassData.sectionId,
        courseId: selectedClassData.courseId,
        chapterId
      });
      if (result.success && result.data) {
        chapterData = result.data;
        topics = chapterData.topics || [];
        clickerTopics = topics.filter(topic => topic?.is_clicker === true);

        testTypeSelect.innerHTML = '<option value="">Select Test</option>';
        if (chapterData.crq?.is_clicker === true) {
          const opt = document.createElement('option');
          opt.value = 'CRQ';
          opt.textContent = 'Readiness - ' + (chapterSelect.options[chapterSelect.selectedIndex]?.text || '');
          testTypeSelect.appendChild(opt);
        }
        if (chapterData.clt?.is_clicker === true) {
          const opt = document.createElement('option');
          opt.value = 'CLT';
          opt.textContent = 'Milestone - ' + (chapterSelect.options[chapterSelect.selectedIndex]?.text || '');
          testTypeSelect.appendChild(opt);
        }
        if (clickerTopics.length > 0) {
          const opt = document.createElement('option');
          opt.value = 'PE';
          opt.textContent = 'Quest - ' + (chapterSelect.options[chapterSelect.selectedIndex]?.text || '');
          testTypeSelect.appendChild(opt);
        }
        testTypeSelect.disabled = testTypeSelect.options.length <= 1;
        if (testTypeSelect.disabled) {
          testTypeSelect.innerHTML = '<option value="">No clicker-enabled tests available</option>';
        }
        checkSetupContinueButton();
      } else {
        testTypeSelect.innerHTML = '<option value="">Error loading test types</option>';
      }
    } catch (error) {
      testTypeSelect.innerHTML = '<option value="">Error loading test types</option>';
    }
  }

  function updateTopicDropdown() {
    topicSelect.innerHTML = '<option value="">Select Topic</option>';
    clickerTopics.forEach(topic => {
      const option = document.createElement('option');
      option.value = topic.topic_id;
      option.textContent = topic.topic_name;
      topicSelect.appendChild(option);
    });
  }

  // Comprehension (English Comprehension passages) is section/course-level, not
  // chapter-scoped — its own Mode, loaded lazily like Baseline/Revision.
  async function loadAssignedPassages() {
    if (!selectedClassData) return;
    passageSelect.disabled = true;
    passageSelect.innerHTML = '<option value="">Loading...</option>';
    try {
      const result = await window.electronAPI.fetchAssignedPassages({
        classId: selectedClassData.sectionId,
        courseId: selectedClassData.courseId
      });
      assignedPassages = (result.success && result.data?.passages) ? result.data.passages : [];
      if (!assignedPassages.length) {
        passageSelect.innerHTML = '<option value="">No passages assigned</option>';
        passageSelect.disabled = true;
        return;
      }
      updatePassageDropdown();
      passageSelect.disabled = false;
    } catch (error) {
      console.error('Error loading assigned passages:', error);
      assignedPassages = [];
      passageSelect.innerHTML = '<option value="">Error loading passages</option>';
      passageSelect.disabled = true;
    }
  }

  function updatePassageDropdown() {
    passageSelect.innerHTML = '<option value="">Select Passage</option>';
    assignedPassages.forEach(passage => {
      const option = document.createElement('option');
      option.value = passage.comp_id;
      option.textContent = passage.title;
      passageSelect.appendChild(option);
    });
  }

  function isCompletedState(value) {
    return typeof value === 'string' && ['completed', 'complete'].includes(value.trim().toLowerCase());
  }

  function getSelectedTestCompletionInfo() {
    // Baseline, Revision and Comprehension carry the same clicker_status the
    // chapter tests do, so a test the class has already sat is refused the same
    // way in every mode.
    if (currentMode === 'baseline') {
      const test = baselineTests.find((t) => String(t.baseline_test_key) === String(baselineSelect.value));
      return {
        completed: isCompletedState(test?.clicker_status),
        label: test?.subject ? `Baseline Test - ${test.subject}` : 'This baseline test'
      };
    }
    if (currentMode === 'revision') {
      const test = revisionTests.find((t) => String(t.test_id) === String(revisionSelect.value));
      return {
        completed: isCompletedState(test?.clicker_status),
        label: test?.test_name || 'This revision test'
      };
    }
    if (currentMode === 'comprehension') {
      const passage = assignedPassages.find((p) => String(p.comp_id) === String(passageSelect.value));
      return {
        completed: isCompletedState(passage?.clicker_status),
        label: passage?.title || 'This passage'
      };
    }
    if (!chapterData || !testTypeSelect.value) return { completed: false, label: '' };

    if (testTypeSelect.value === 'CRQ') {
      return { completed: isCompletedState(chapterData?.crq?.clicker_status), label: 'Readiness' };
    }
    if (testTypeSelect.value === 'CLT') {
      return { completed: isCompletedState(chapterData?.clt?.clicker_status), label: 'Milestone' };
    }
    if (testTypeSelect.value === 'PE') {
      const selectedTopic = clickerTopics.find((topic) => String(topic.topic_id) === String(topicSelect.value));
      return {
        completed: isCompletedState(selectedTopic?.clicker_status),
        label: selectedTopic?.topic_name ? `Quest - ${selectedTopic.topic_name}` : 'Quest'
      };
    }

    return { completed: false, label: '' };
  }

  // Picking a test the class has already sat says so at once, rather than
  // leaving the teacher wondering why Continue stays greyed out.
  function warnIfAlreadyConducted() {
    const completionInfo = getSelectedTestCompletionInfo();
    if (completionInfo.completed) {
      alert(`${completionInfo.label} is already completed. You cannot start it again.`);
    }
    checkSetupContinueButton();
  }

  // ===== Mode handling (Baseline / Chapter / Comprehension / Revision) =====
  function applyMode(mode) {
    currentMode = mode;
    const isChapter = mode === 'chapter';
    const isBaseline = mode === 'baseline';
    const isRevision = mode === 'revision';
    const isComprehension = mode === 'comprehension';

    chapterGroup.classList.toggle('hidden', !isChapter);
    testGroup.classList.toggle('hidden', !isChapter);
    if (!isChapter) topicGroup.classList.add('hidden');
    baselineGroup.classList.toggle('hidden', !isBaseline);
    revisionGroup.classList.toggle('hidden', !isRevision);
    passageGroup.classList.toggle('hidden', !isComprehension);

    if (isChapter) {
      if (!chapters.length) loadChapters();
    } else if (isBaseline) {
      loadBaselineTests();
    } else if (isRevision) {
      loadRevisionTests();
    } else if (isComprehension) {
      loadAssignedPassages();
    }
    checkSetupContinueButton();
  }

  async function loadBaselineTests() {
    if (!selectedClassData) return;
    baselineSelect.disabled = true;
    baselineSelect.innerHTML = '<option value="">Loading...</option>';
    try {
      const result = await window.electronAPI.fetchBaselineTests({ sectionId: selectedClassData.sectionId, courseId: selectedClassData.courseId });
      if (result.success && Array.isArray(result.data)) {
        baselineTests = result.data;
        if (!baselineTests.length) {
          baselineSelect.innerHTML = '<option value="">No baseline tests assigned</option>';
          baselineSelect.disabled = true;
          return;
        }
        baselineSelect.innerHTML = '<option value="">Select Test</option>';
        baselineTests.forEach(test => {
          const option = document.createElement('option');
          option.value = test.baseline_test_key;
          const subject = test.subject || '';
          option.textContent = subject ? `Baseline Test - ${subject}` : (test.baseline_test_key || 'Baseline Test');
          baselineSelect.appendChild(option);
        });
        baselineSelect.disabled = false;
      } else {
        baselineSelect.innerHTML = `<option value="">${result.error || 'Error loading baseline tests'}</option>`;
        baselineSelect.disabled = true;
      }
    } catch (error) {
      baselineSelect.innerHTML = '<option value="">Error loading baseline tests</option>';
      baselineSelect.disabled = true;
    }
  }

  async function loadRevisionTests() {
    if (!selectedClassData) return;
    revisionSelect.disabled = true;
    revisionSelect.innerHTML = '<option value="">Loading...</option>';
    try {
      const result = await window.electronAPI.fetchRevisionTests({ sectionId: selectedClassData.sectionId, courseId: selectedClassData.courseId });
      if (result.success && Array.isArray(result.data)) {
        revisionTests = result.data;
        if (!revisionTests.length) {
          revisionSelect.innerHTML = '<option value="">No revision tests assigned</option>';
          revisionSelect.disabled = true;
          return;
        }
        revisionSelect.innerHTML = '<option value="">Select Test</option>';
        revisionTests.forEach(test => {
          const option = document.createElement('option');
          option.value = test.test_id;
          const code = test.test_code ? `${test.test_code} - ` : '';
          option.textContent = `${code}${test.test_name || 'Revision Test'}`;
          revisionSelect.appendChild(option);
        });
        revisionSelect.disabled = false;
      } else {
        revisionSelect.innerHTML = `<option value="">${result.error || 'Error loading revision tests'}</option>`;
        revisionSelect.disabled = true;
      }
    } catch (error) {
      revisionSelect.innerHTML = '<option value="">Error loading revision tests</option>';
      revisionSelect.disabled = true;
    }
  }

  function checkSetupContinueButton() {
    let canContinue = false;
    if (currentMode === 'chapter') {
      canContinue = !!(chapterSelect.value && testTypeSelect.value);
      if (testTypeSelect.value === 'PE') canContinue = canContinue && !!topicSelect.value;
    } else if (currentMode === 'baseline') {
      canContinue = !!baselineSelect.value;
    } else if (currentMode === 'revision') {
      canContinue = !!revisionSelect.value;
    } else if (currentMode === 'comprehension') {
      canContinue = !!passageSelect.value;
    }
    if (canContinue && getSelectedTestCompletionInfo().completed) canContinue = false;
    continueToGenerateBtn.disabled = !canContinue;
  }

  // ===== Fetch the paper, then open the quiz =====
  // `prefetched` skips the network fetch when the result is already known
  // (comprehension mode fetches once for showPassageView() and reuses it here).
  async function startGenerating(prefetched) {
    // Comprehension already took attendance before the passage screen; don't wipe it.
    if (currentMode !== 'comprehension') resetAttendanceState();
    // No interstitial: setup stays on screen behind the loader until the paper
    // is in hand, then the quiz opens straight onto attendance.
    showAppLoader('Preparing the test...', 'Fetching the questions.');
    questions = [];

    baselineData = null;
    revisionData = null;
    assignedStudentIds = null;

    let result;
    if (prefetched) {
      result = prefetched;
    } else try {
      if (currentMode === 'baseline') {
        result = await window.electronAPI.fetchBaselineQuestions({
          sectionId: selectedClassData.sectionId,
          baselineTestKey: baselineSelect.value
        });
      } else if (currentMode === 'revision') {
        result = await window.electronAPI.fetchRevisionQuestions({
          revisionTestId: revisionSelect.value
        });
      } else if (currentMode === 'comprehension') {
        result = await window.electronAPI.fetchQuestions({
          classId: selectedClassData.sectionId,
          courseId: selectedClassData.courseId,
          testType: 'PASSAGE',
          compId: passageSelect.value
        });
      } else {
        const params = {
          classId: selectedClassData.sectionId,
          courseId: selectedClassData.courseId,
          chapterId: chapterSelect.value,
          testType: testTypeSelect.value
        };
        if (testTypeSelect.value === 'PE') params.topicId = topicSelect.value;
        result = await window.electronAPI.fetchQuestions(params);
      }
    } catch (error) {
      hideAppLoader();
      alert('Error fetching questions: ' + error.message);
      showView('setup');
      return;
    }

    // Process result
    try {
      if (!result) throw new Error('No response from server');
      if (!result.success) throw new Error(result.error || 'Failed to fetch questions');

      if (currentMode === 'baseline') {
        // Baseline questions now share the same shape as test_data (chapter mode).
        baselineData = result.data || {};
        questions = Array.isArray(baselineData.questions) ? baselineData.questions : [];
      } else if (currentMode === 'revision') {
        // Revision questions now share the same shape as test_data (chapter mode).
        revisionData = result.data || {};
        questions = Array.isArray(revisionData.questions) ? revisionData.questions : [];
      } else {
        let questionsData = result.data;
        if (questionsData && questionsData.status === 'success' && questionsData.data) questionsData = questionsData.data;

        if (Array.isArray(questionsData)) questions = questionsData;
        else if (questionsData?.questions && Array.isArray(questionsData.questions)) questions = questionsData.questions;
        else if (questionsData?.data && Array.isArray(questionsData.data)) questions = questionsData.data;
        else {
          const findArray = (obj) => {
            if (Array.isArray(obj)) return obj;
            if (typeof obj !== 'object' || obj === null) return null;
            for (const key in obj) { const f = findArray(obj[key]); if (f) return f; }
            return null;
          };
          questions = findArray(questionsData) || [];
        }
      }
    } catch (error) {
      hideAppLoader();
      alert(error.message);
      showView('setup');
      return;
    }

    if (!questions.length) {
      hideAppLoader();
      alert('No questions found for the selected filters.');
      showView('setup');
      return;
    }

    // Resolve which students are assigned this test VIA CLICKER, to gate attendance + submission.
    // We filter on the clicker-only subset (clicker_student_ids), NOT all assigned students —
    // students assigned to attempt the test in-app must not appear on the clicker attendance screen.
    // null = no restriction (whole clicker-section / chapter tests) => all clicker-holders.
    try {
      if (currentMode === 'baseline') {
        const res = await window.electronAPI.fetchBaselineAssignees({
          sectionId: selectedClassData.sectionId,
          baselineTestKey: baselineSelect.value
        });
        if (!res || !res.success) {
          throw new Error(res?.error || 'Failed to fetch assigned students');
        }
        assignedStudentIds = new Set((res.data?.clicker_student_ids || []).map(String));
      } else if (currentMode === 'revision') {
        // /revision/section/tests/ (cached revisionTests) has no clicker-student info; read the
        // precomputed clicker_student_ids from /revision/tests/?type=assigned and match by test_id.
        const res = await window.electronAPI.fetchRevisionAssignees();
        if (!res || !res.success) {
          throw new Error(res?.error || 'Failed to fetch assigned students');
        }
        const t = (res.data || []).find(x => String(x.test_id) === String(revisionSelect.value));
        // 'byclasses' clicker tests only reach the dropdown when this section is clicker-assigned,
        // so the whole clicker-section is allowed (null). 'bystudents' => clicker-only subset.
        if (t && t.assignment_mode === 'byclasses') {
          assignedStudentIds = null;
        } else {
          assignedStudentIds = new Set((t?.clicker_student_ids || []).map(String));
        }
      } else {
        assignedStudentIds = null;
      }
    } catch (error) {
      // Fail-closed: don't open an unfiltered test if we couldn't resolve assignees.
      hideAppLoader();
      alert('Could not load assigned students: ' + error.message);
      showView('setup');
      return;
    }

    hideAppLoader();
    showView('quiz');
    initQuizView();
    // Comprehension already took attendance before the passage screen, so its
    // questions go live as soon as they appear. Every other test type takes
    // attendance first and starts from there.
    if (currentMode === 'comprehension') {
      await startSession();
    } else {
      showActiveStudentsModal();
    }
  }

  function showActiveStudentsModal() {
    if (!activeStudentsModal || !activeStudentsGrid) return;
    try {
      attendanceFilter = 'all';
      document.querySelectorAll('.as-filter-chip').forEach((c) => {
        c.classList.toggle('is-active', c.dataset.asFilter === 'all');
      });
      resetAttendanceState();
      logAttendanceRoster();
      renderActiveStudentsGrid();
      activeStudentsModal.classList.remove('hidden');
      // Nothing to decide here, so the popup starts listening for clickers
      // the moment it opens; the only button left is Start Test.
      beginAttendanceCapture();
    } catch (e) {
      console.error('showActiveStudentsModal error:', e);
    }
  }

  if (activeStudentsClose) {
    activeStudentsClose.addEventListener('click', () => {
      activeStudentsModal.classList.add('hidden');
      resetAttendanceState();
      showView('setup');
    });
  }

  if (activeStudentsGoBack) {
    document.querySelectorAll('.as-filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        attendanceFilter = chip.dataset.asFilter || 'all';
        document.querySelectorAll('.as-filter-chip').forEach((c) => {
          c.classList.toggle('is-active', c === chip);
        });
        renderActiveStudentsGrid();
      });
    });

    activeStudentsGoBack.addEventListener('click', () => {
      activeStudentsModal.classList.add('hidden');
      resetAttendanceState();
      showView('setup');
    });
  }

  // Put the clickers into attendance mode. Runs on its own when the popup
  // opens; if the base station is not ready the button falls back to Take
  // Attendance so the teacher can try again without closing the popup.
  async function beginAttendanceCapture() {
    if (attendanceCaptureStarted) return true;
    showAppLoader('Taking attendance...', 'Waiting for clicker devices.');
    try {
      if (activeStudentsStartTest) {
        activeStudentsStartTest.disabled = true;
        activeStudentsStartTest.textContent = 'Starting...';
      }
      await ensureClickerConnectedForAttendance();
      await window.electronAPI.startSession({
        baseId: 0,
        voteType: 10,
        optionCount: 4,
        timeout: 0,
        minSelect: 1,
        maxSelect: 1,
        submitMode: 0,
        displayMode: 0
      });
      attendanceCaptureStarted = true;
      if (activeStudentsStartTest) activeStudentsStartTest.textContent = 'Start Test';
      return true;
    } catch (error) {
      alert('Failed to start attendance: ' + (error.message || 'Unknown error'));
      if (activeStudentsStartTest) activeStudentsStartTest.textContent = 'Take Attendance';
      return false;
    } finally {
      syncStartTestButton();
      hideAppLoader();
    }
  }

  if (activeStudentsStartTest) {
    activeStudentsStartTest.addEventListener('click', async () => {
      // Only reachable when the automatic capture failed: this is the retry.
      if (!attendanceCaptureStarted) {
        await beginAttendanceCapture();
        return;
      }

      // Start the test once attendance has been captured.
      if (attendanceStudentIds.size === 0) {
        alert('No students marked present. Ask students to press any answer (A–D) on their clicker.');
        return;
      }
      showAppLoader('Starting test...', 'Preparing the first question.');
      try {
        try { await window.electronAPI.stopSession(0); } catch (e) {}
        attendanceRequired = true;
        activeStudentsModal.classList.add('hidden');
        if (currentMode === 'comprehension') {
          await showPassageView();
        } else {
          showView('quiz');
          initQuizView();
          // The question is on screen, so the test is running: the teacher
          // sees Next Question, not a Start button to press first.
          await startSession();
        }
      } finally {
        hideAppLoader();
      }
    });
  }

  // ===== Quiz view =====
  function initQuizView() {
    const testTypeMap = { CRQ: 'Readiness', CLT: 'Milestone', PE: 'Quest' };
    const testIconMap = {
      CRQ: '../assets/images/readiness.svg',
      CLT: '../assets/images/milestone.svg',
      PE: '../assets/images/quest.svg'
    };
    const className = selectedClassData?.shortName || selectedClassData?.sectionName || selectedClassData?.name || '';

    applyQuizTheme();
    if (quizTestIconWrap) quizTestIconWrap.classList.toggle('icon-boxed', currentMode === 'comprehension');
    if (quizPassagePanel) quizPassagePanel.classList.toggle('hidden', currentMode !== 'comprehension');

    if (currentMode === 'comprehension') {
      if (quizTestIcon) {
        quizTestIcon.src = '../assets/images/comprehension.svg';
        quizTestIcon.alt = 'Comprehension icon';
      }
      const passageName = passageSelect.options[passageSelect.selectedIndex]?.text || '';
      setQuizBreadcrumb(passageName || 'Comprehension', passageName ? 'Comprehension' : '');
      quizClassName.textContent = 'Class ' + className;
      if (quizPassageText) {
        quizPassageText.innerHTML = passageBodyHtml;
        typesetMath([quizPassageText]);
      }
    } else if (currentMode === 'baseline') {
      if (quizTestIcon) {
        quizTestIcon.src = '../assets/images/readiness.svg';
        quizTestIcon.alt = 'Baseline icon';
      }
      const subject = baselineData?.subject || '';
      setQuizBreadcrumb(subject || 'Baseline Test', subject ? 'Baseline Test' : '');
      quizClassName.textContent = 'Class ' + className;
    } else if (currentMode === 'revision') {
      if (quizTestIcon) {
        quizTestIcon.src = '../assets/images/milestone.svg';
        quizTestIcon.alt = 'Revision icon';
      }
      const testName = revisionData?.test_name || '';
      setQuizBreadcrumb('Revision', testName);
      quizClassName.textContent = 'Class ' + className;
    } else {
      const testType = testTypeSelect.value;
      const chapterName = chapterSelect.options[chapterSelect.selectedIndex]?.text || '';
      // Quest drills into a topic; Readiness/Milestone cover the whole chapter,
      // so the test type is the narrower half of the breadcrumb for them.
      const topicName = testType === 'PE'
        ? topicSelect.options[topicSelect.selectedIndex]?.text || ''
        : '';

      if (quizTestIcon) {
        quizTestIcon.src = testIconMap[testType] || '../assets/images/quest.svg';
        quizTestIcon.alt = (testTypeMap[testType] || testType || 'Test') + ' icon';
      }
      const typeLabel = testTypeMap[testType] || testType || 'Test';
      if (chapterName) setQuizBreadcrumb(chapterName, topicName || typeLabel);
      else setQuizBreadcrumb(typeLabel, topicName);
      quizClassName.textContent = 'Class ' + className;
    }

    currentQuestionIndex = 0;
    zoomedQuestionIndex = -1; // a fresh set of questions, so nothing on screen is blown up
    responses = {};
    responsesByQuestion = {};
    sessionEnded = false;

    const assignedWithClicker = Object.keys(assignments).filter(k => assignments[k] && assignments[k].clickerId).length;
    const total = attendanceRequired && attendanceStudentIds.size > 0
      ? attendanceStudentIds.size
      : assignedWithClicker;
    if (totalStudents) totalStudents.textContent = total;

    renderQuestion();
    renderQuestionNav();
    noQuestions.classList.add('hidden');
    questionContent.classList.remove('hidden');
    updateStartButtonState();
    updateSessionButtons();
    updateResponsesUI();
  }

  // ===== Question rendering =====
  // Which question the overlay is showing, so a re-render can tell a move to
  // the next question from a repaint of the one already on screen.
  let zoomedQuestionIndex = -1;

  function renderQuestion() {
    if (!questions.length) return;
    if (zoomQuesBtn) zoomQuesBtn.classList.remove('hidden');
    // Every response that lands repaints the question, so only drop the
    // blow-up when the question itself changed — never out from under someone
    // reading it while the class answers.
    if (currentQuestionIndex !== zoomedQuestionIndex) closeZoom();
    zoomedQuestionIndex = currentQuestionIndex;
    const question = questions[currentQuestionIndex];

    // Question content — questiontext is either an array of {type,content}
    // blocks (CRQ/CLT/PE/REVISION, from plink) or a plain string (PASSAGE, from
    // comprehension_questions). The blocks are in authored order and a diagram
    // can sit between two pieces of wording, so they are laid out in that order
    // rather than all the text first and the diagram underneath.
    const blocks = Array.isArray(question.questiontext) ? question.questiontext : [];
    const hasBlockImage = blocks.some(b => b?.type === 'image' && b.content);
    let framedInFlow = false;

    questionText.innerHTML = '';
    if (blocks.length) {
      blocks.forEach((block) => {
        if (!block || !block.content) return;
        if (block.type === 'text') {
          const part = document.createElement('div');
          part.className = 'question-text-part';
          part.innerHTML = block.content;
          questionText.appendChild(part);
        } else if (block.type === 'image') {
          if (!framedInFlow && questionImageWrap) {
            // The first diagram keeps the framed box and its "Expand image"
            // control, moved to where the question actually puts it.
            questionImage.src = block.content;
            questionImage.alt = 'Question image';
            questionImage.classList.remove('hidden');
            questionImageWrap.classList.add('in-flow');
            questionText.appendChild(questionImageWrap);
            framedInFlow = true;
          } else {
            const extra = document.createElement('img');
            extra.className = 'question-inline-image';
            extra.src = block.content;
            extra.alt = '';
            questionText.appendChild(extra);
          }
        }
      });
    } else if (typeof question.questiontext === 'string' && question.questiontext) {
      questionText.innerHTML = question.questiontext;
    } else {
      questionText.innerHTML = question.question || question.text || question.question_text || 'No question text';
    }

    if (!hasBlockImage) {
      if (question.image || question.question_image) {
        questionImage.src = question.image || question.question_image;
        questionImage.classList.remove('hidden');
      } else {
        questionImage.classList.add('hidden');
      }
      // Some questions carry their diagram inside the question HTML rather than
      // as a separate block. Lift the first one into the framed box so it gets
      // the same sizing and the "Expand image" control, leaving it where the
      // markup had it.
      if (questionImage.classList.contains('hidden')) {
        const inlineImg = questionText.querySelector('img');
        if (inlineImg && inlineImg.getAttribute('src') && questionImageWrap) {
          questionImage.src = inlineImg.getAttribute('src');
          questionImage.alt = inlineImg.getAttribute('alt') || 'Question image';
          questionImage.classList.remove('hidden');
          questionImageWrap.classList.add('in-flow');
          inlineImg.replaceWith(questionImageWrap);
          framedInFlow = true;
        }
      }
    }

    // The frame and its "Expand image" affordance only exist with an image.
    const hasImage = !questionImage.classList.contains('hidden');
    if (questionImageWrap) {
      questionImageWrap.classList.toggle('hidden', !hasImage);
      if (!framedInFlow) {
        // Nothing said where it goes, so it keeps its place under the wording.
        questionImageWrap.classList.remove('in-flow');
        const questionBlock = questionImageWrap.closest('.question-block');
        if (questionBlock) questionBlock.appendChild(questionImageWrap);
      }
    }

    // Build options array
    let optionsArray = [];
    if (question.options && Array.isArray(question.options)) {
      optionsArray = question.options.map((opt, idx) => {
        const optionKey = opt.options || opt.key || opt.label || String.fromCharCode(65 + idx);
        let optionText = '';
        let optionImage = null;
        if (opt.optiontext && Array.isArray(opt.optiontext)) {
          optionText = opt.optiontext.filter(item => item.type === 'text' && item.content).map(item => item.content).join(' ');
          // An option can carry a diagram of its own, not just text.
          optionImage = opt.optiontext.find(item => item.type === 'image' && item.content)?.content || null;
        } else if (typeof opt.optiontext === 'string' && opt.optiontext) {
          optionText = opt.optiontext;
        }
        if (!optionText) optionText = opt.option_text || opt.text || opt.content || opt.label || '';
        if (!optionImage) optionImage = opt.image || opt.option_image || null;
        return { key: optionKey, text: optionText || (optionImage ? '' : `Option ${optionKey}`), image: optionImage, value: opt.option_value || opt.value || optionKey, fraction: opt.fraction };
      });
    } else if (question.choices && Array.isArray(question.choices)) {
      optionsArray = question.choices.map((choice, idx) => {
        const key = String.fromCharCode(65 + idx);
        const text = typeof choice === 'string' ? choice : (choice.text || choice.content || choice.option_text || '');
        return { key, text: text || `Option ${key}`, value: typeof choice === 'string' ? choice : (choice.value || choice.key || choice) };
      });
    } else if (question.answers && Array.isArray(question.answers)) {
      optionsArray = question.answers.map((ans, idx) => {
        const key = String.fromCharCode(65 + idx);
        let text = '';
        if (ans.answer && typeof ans.answer === 'string') text = ans.answer.replace(/<[^>]+>/g, ' ').trim();
        return { key, text: text || ans.text || `Option ${key}`, value: key, fraction: ans.fraction };
      });
    }

    // Determine correct answer
    let correctAnswerLetter = null;
    const rawCorrect = question.correct_option ?? question.correctoption ?? question.correct_answer ?? question.answer ?? question.rightanswer ?? question.single_answer ?? question.correct ?? question.correct_option_letter;
    const correctOptionIndex = question.correct_option_index ?? question.correct_index;
    if (typeof correctOptionIndex === 'number' && correctOptionIndex >= 0 && correctOptionIndex <= 25) {
      correctAnswerLetter = String.fromCharCode(65 + correctOptionIndex);
    }
    if (correctAnswerLetter == null && rawCorrect != null && rawCorrect !== '') {
      const num = parseInt(rawCorrect, 10);
      if (!isNaN(num)) {
        if (num >= 1 && num <= 26) correctAnswerLetter = String.fromCharCode(64 + num);
        else if (num >= 0 && num <= 25) correctAnswerLetter = String.fromCharCode(65 + num);
      } else {
        const s = String(rawCorrect).trim().toUpperCase();
        if (s.length >= 1) correctAnswerLetter = s[0];
      }
    }
    if (correctAnswerLetter == null && question.options && Array.isArray(question.options)) {
      const correctOpt = question.options.find(opt => {
        const frac = parseFloat(opt.fraction);
        if (!isNaN(frac) && frac > 0) return true;
        if (opt.correct === true || opt.is_correct === true) return true;
        return false;
      });
      if (correctOpt != null) {
        const idx = question.options.indexOf(correctOpt);
        const num = parseInt(correctOpt.option_number ?? correctOpt.options ?? correctOpt.key, 10);
        if (!isNaN(num) && num >= 1 && num <= 26) correctAnswerLetter = String.fromCharCode(64 + num);
        else correctAnswerLetter = String.fromCharCode(65 + idx);
      }
    }
    if (correctAnswerLetter == null && optionsArray.length > 0) {
      const idxWithFraction = optionsArray.findIndex(opt => { const frac = parseFloat(opt.fraction); return !isNaN(frac) && frac > 0; });
      if (idxWithFraction >= 0) correctAnswerLetter = String.fromCharCode(65 + idxWithFraction);
    }

    const optionKeys = ['A', 'B', 'C', 'D', 'E', 'F'];

    optionsList.innerHTML = optionsArray.map((option, index) => {
      const key = (option.key || optionKeys[index]).toUpperCase();
      const text = option.text || (option.image ? '' : 'No text');

      // An option with a diagram gets its own framed box + Expand image,
      // mirroring the question's.
      const imageHtml = option.image ? `
        <div class="option-image-wrap">
          <img class="option-image" src="${option.image}" alt="Option ${key} image">
          <button class="expand-image-btn no-drag" type="button" data-expand-src="${option.image}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="14 4 20 4 20 10"></polyline>
              <polyline points="10 20 4 20 4 14"></polyline>
              <line x1="20" y1="4" x2="13.5" y2="10.5"></line>
              <line x1="4" y1="20" x2="10.5" y2="13.5"></line>
            </svg>
            <span>Expand image</span>
          </button>
        </div>
      ` : '';

      return `
        <div class="option-item">
          <div class="option-key">${key}</div>
          <div class="option-content">
            ${text ? `<div class="option-text-row">${text}</div>` : ''}
            ${imageHtml}
          </div>
        </div>
      `;
    }).join('');

    optionsList.querySelectorAll('[data-expand-src]').forEach(btn => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        openImageZoom(btn.dataset.expandSrc);
      });
    });

    // Render any LaTeX now that question text + options are in the DOM.
    typesetMath([questionText, optionsList]);

    updateResponsesUI();
    updateSessionButtons();
  }

  function renderQuestionNav() {
    // Questions already passed carry the same accent as the current one, so the
    // teacher can see how far through the test they are at a glance.
    questionNav.innerHTML = questions.map((_, index) => `
      <button class="question-nav-btn ${index <= currentQuestionIndex ? 'active' : ''} ${index === currentQuestionIndex ? 'current' : ''} ${isSessionActive ? 'disabled' : ''}"
              data-index="${index}" ${isSessionActive ? 'disabled' : ''}>${index + 1}</button>
    `).join('');

    questionNav.querySelectorAll('.question-nav-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        if (isSessionActive) { if (!confirm('Stop current session and switch questions?')) return; await stopSession(); }
        currentQuestionIndex = parseInt(btn.dataset.index);
        responses = responsesByQuestion[currentQuestionIndex + 1] || {};
        renderQuestion();
        renderQuestionNav();
      });
    });
  }

  // ===== "Everyone's Answered!" panel =====
  function showAllAnswered(on, count, total) {
    if (!allAnsweredPanel) return;
    allAnsweredPanel.classList.toggle('hidden', !on);
    if (responsesList) responsesList.classList.toggle('hidden', on);
    if (responsesTop) responsesTop.classList.toggle('hidden', on);

    if (!on) return;

    if (allAnsweredCount) allAnsweredCount.textContent = `${count}/${total}`;
    if (allAnsweredNextBtn) {
      const isLast = currentQuestionIndex >= questions.length - 1;
      allAnsweredNextBtn.textContent = isLast ? 'Submit Test' : 'Go to Next Question';
    }
  }

  function updateResponsesUI() {
    const count = Object.keys(responses).length;
    const assignedWithClicker = Object.keys(assignments).filter(k => assignments[k] && assignments[k].clickerId).length;
    const total = attendanceRequired && attendanceStudentIds.size > 0
      ? attendanceStudentIds.size
      : assignedWithClicker;

    if (responseCount) responseCount.textContent = count;
    if (totalStudents) totalStudents.textContent = total;

    // Everyone in: the whole panel gives way to the celebration state.
    showAllAnswered(total > 0 && count >= total, count, total);
    if (total > 0 && count >= total) return;

    // Full roster eligible for this question: assigned a clicker, assigned this test,
    // and present (when attendance was taken) — same filter as renderActiveStudentsGrid().
    const roster = (students || []).filter((student) => {
      const assignment = assignments[String(student.id)] || assignments[student.id];
      if (!assignment?.clickerId || !isStudentAssigned(student.id)) return false;
      if (attendanceRequired && attendanceStudentIds.size > 0) {
        return attendanceStudentIds.has(String(student.id));
      }
      return true;
    });

    if (roster.length === 0) {
      responsesList.innerHTML = `
        <div class="no-responses-placeholder">
          <img src="../assets/images/liveresponses.svg" alt="No responses" />
          <p>No responses yet</p>
        </div>
      `;
      return;
    }

    // Not-attempted first (highlighted), attempted moved to the bottom, most recent responder first.
    const entries = roster.map((student) => {
      const assignment = assignments[String(student.id)] || assignments[student.id];
      const clickerId = assignment?.clickerId;
      const data = clickerId != null ? (responses[clickerId] || responses[String(clickerId)]) : null;
      return { student, data };
    }).sort((a, b) => {
      if (!!a.data !== !!b.data) return (a.data ? -1 : 1) * (sortAttemptedFirst ? 1 : -1);
      if (a.data && b.data) {
        if (sortAttemptedFirst) return (a.data.responseTime || 0) - (b.data.responseTime || 0);
        return (b.data.timestamp || 0) - (a.data.timestamp || 0);
      }
      return 0;
    });

    responsesList.innerHTML = entries.map(({ student, data }) => {
      const attempted = !!data;
      const name = data?.studentName || student.name || student.student_name || 'Unassigned';
      // See roll-number.js — the real roll number when onboarding supplied
      // one, and a dash when it did not.
      const roll = window.studentRollNumberOrDash(student);
      const timeSecs = data?.responseTime ? Math.round(data.responseTime) : null;
      const timeStr = timeSecs != null ? `${Math.floor(timeSecs / 60)}:${String(timeSecs % 60).padStart(2, '0')}` : '—';
      // Answered cards carry a compact time pill; the rest are plain.
      const timeHtml = attempted
        ? `<span class="response-time-pill">
             <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true">
               <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
             </svg>${timeStr}
           </span>`
        : '';
      return `
        <div class="response-student-item ${attempted ? 'attempted' : 'not-attempted'}">
          <div class="response-student-top">
            <span class="response-student-roll">Roll no. <strong>${roll}</strong></span>
            ${timeHtml}
          </div>
          <div class="response-student-name">${name}</div>
        </div>
      `;
    }).join('');
  }

  function updateStartButtonState() {
    if (!startBtn) return;
    startBtn.disabled = questions.length === 0 || isSessionActive;
  }

  function updateSessionButtons() {
    if (!startBtn || !nextBtn || !stopAndSubmitBtn) return;
    if (!isSessionActive) {
      startBtn.classList.remove('hidden');
      nextBtn.classList.add('hidden');
      stopAndSubmitBtn.classList.add('hidden');
      return;
    }
    startBtn.classList.add('hidden');
    const isLastQuestion = currentQuestionIndex >= questions.length - 1;
    if (isLastQuestion) {
      nextBtn.classList.add('hidden');
      stopAndSubmitBtn.classList.remove('hidden');
    } else {
      nextBtn.classList.remove('hidden');
      stopAndSubmitBtn.classList.add('hidden');
    }
  }

  function buildPendingResponsesForSubmission() {
    const pending = [];
    questions.forEach((question, index) => {
      const questionNumber = index + 1;
      const questionResponses = responsesByQuestion[questionNumber] || {};
      const questionId = question?.question_id || question?.id;
      if (!questionId) return;

      Object.values(questionResponses).forEach((resp) => {
        if (attendanceRequired) {
          if (resp.studentId == null || !attendanceStudentIds.has(String(resp.studentId))) return;
        }
        // Only submit responses from students assigned this test (defense-in-depth).
        if (!isStudentAssigned(resp.studentId)) return;
        pending.push({
          session_id: serverSession.session_id,
          question_id: questionId,
          question_number: questionNumber,
          clicker_id: resp.clickerId,
          student_id: resp.studentId || null,
          answer: resp.answer,
          response_time: resp.responseTime || 0,
          timestamp: new Date(resp.timestamp || Date.now()).toISOString(),
        });
      });
    });
    return pending;
  }

  // ===== Timer =====
  function startTimer() {
    timeRemaining = 0;
    updateTimerDisplay();
    timerInterval = setInterval(() => { timeRemaining++; updateTimerDisplay(); }, 1000);
  }
  function stopTimer() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    timeRemaining = 0;
    updateTimerDisplay();
  }
  function updateTimerDisplay() {
    const m = Math.floor(timeRemaining / 60);
    const s = timeRemaining % 60;
    timerDisplay.textContent = `${m}:${String(s).padStart(2, '0')}`;
  }

  // ===== Session control =====
  async function startSession() {
    if (!questions.length) { alert('No questions available'); return; }
    startBtn.disabled = true;
    startBtn.textContent = 'Starting...';
    showAppLoader('Starting test...', 'Connecting to clickers and preparing the quiz.');

    try {
      const connectionResponse = await window.electronAPI.checkClickerConnection();
      if (!connectionResponse?.success || !connectionResponse?.data?.is_connected) {
        await window.electronAPI.initializeClickerSDK();
        await window.electronAPI.connectClickerBaseStation({ connection_mode: 1, connection_param: '' });
        await new Promise(resolve => setTimeout(resolve, 2000));
      }

      const sessionData = {
        session_type: '10',
        session_settings: '1,0,0,0,4,1',
        base_station_id: '0',
        connection_mode: '1',
        connection_param: '',
        total_questions: questions.length,
        teacher_id: teacherDetails?.teacher_id || null,
        school_id: teacherDetails?.school_id || null,
        class_id: selectedClassData?.sectionId,
        course_id: selectedClassData?.courseId,
        question_ids: questions.map(q => q.question_id || q.id)
      };

      if (currentMode === 'baseline') {
        const subject = baselineData?.subject || '';
        sessionData.session_name = subject ? `Baseline Test - ${subject}` : 'Baseline Test';
        sessionData.test_type = 'BASELINE';
        sessionData.chapter_id = null;
        sessionData.topic_id = null;
        sessionData.baseline_test_key = baselineSelect.value;
      } else if (currentMode === 'revision') {
        sessionData.session_name = revisionData?.test_name || 'Revision Test';
        sessionData.test_type = 'REVISION';
        sessionData.chapter_id = null;
        sessionData.topic_id = null;
        sessionData.revision_test_id = revisionSelect.value;
      } else if (currentMode === 'comprehension') {
        const passageTitle = passageSelect.options[passageSelect.selectedIndex]?.text || 'Session';
        sessionData.session_name = `Comprehension - ${passageTitle}`;
        sessionData.test_type = 'PASSAGE';
        sessionData.chapter_id = null;
        sessionData.topic_id = null;
        sessionData.comp_id = passageSelect.value;
      } else {
        const testType = testTypeSelect.value;
        const topicName = testType === 'PE' && topicSelect.options[topicSelect.selectedIndex]?.text
          ? topicSelect.options[topicSelect.selectedIndex].text
          : chapterSelect.options[chapterSelect.selectedIndex]?.text || 'Session';
        const quizTypeMap = { CRQ: 'Readiness', CLT: 'Milestone', PE: 'Quest' };
        sessionData.session_name = `${quizTypeMap[testType] || testType} - ${topicName}`;
        sessionData.chapter_id = chapterSelect.value;
        sessionData.test_type = testType;
        sessionData.topic_id = testType === 'PE' ? topicSelect.value : null;
      }

      const response = await window.electronAPI.createClickerSession(sessionData);
      if (response.success) {
        serverSession = response.data.data || response.data;
        isSessionActive = true;
        sessionEnded = false;
        responses = {};
        responsesByQuestion = {};
        currentQuestionIndex = 0;

        try {
          await window.electronAPI.startSession({ baseId: 0, voteType: 10, optionCount: 4, timeout: 0, minSelect: 1, maxSelect: 1, submitMode: 0, displayMode: 0 });
        } catch (e) {
          console.warn('SDK start error:', e);
        }

        updateSessionButtons();
        startTimer();
        renderQuestion();
        renderQuestionNav();
        updateResponsesUI();
      } else {
        alert(response.error || 'Failed to start session');
        startBtn.textContent = 'Start';
        updateStartButtonState();
      }
    } catch (error) {
      alert(error.message || 'Failed to start session');
      startBtn.textContent = 'Start';
      updateStartButtonState();
    } finally {
      hideAppLoader();
    }
  }

  function showConfirmModal(isSubmit) {
    _pendingStopIsSubmit = isSubmit;
    if (isSubmit) {
      confirmModalTitle.textContent = 'Submit Test?';
      confirmModalDesc.innerHTML = 'Are you sure you want to submit the test?<br>This action cannot be undone.';
    } else {
      confirmModalTitle.textContent = 'Stop Session?';
      confirmModalDesc.innerHTML = 'Are you sure you want to stop this session?';
    }
    confirmModal.classList.remove('hidden');
  }

  function hideConfirmModal() {
    confirmModal.classList.add('hidden');
  }

  function showSuccessModal() {
    let info = '';
    if (currentMode === 'baseline') {
      const subject = baselineData?.subject || '';
      info = subject ? `Baseline: ${subject}` : 'Baseline Test';
    } else if (currentMode === 'revision') {
      info = revisionData?.test_name ? `Revision: ${revisionData.test_name}` : 'Revision Test';
    } else if (currentMode === 'comprehension') {
      const passageTitle = passageSelect.options[passageSelect.selectedIndex]?.text || '';
      info = passageTitle ? `Comprehension: ${passageTitle}` : 'Comprehension';
    } else {
      const testType = testTypeSelect.value;
      const quizTypeMap = { CRQ: 'Readiness', CLT: 'Milestone', PE: 'Quest' };
      const typeName = quizTypeMap[testType] || testType;
      const topicName = testType === 'PE' && topicSelect.options[topicSelect.selectedIndex]?.text
        ? topicSelect.options[topicSelect.selectedIndex].text
        : chapterSelect.options[chapterSelect.selectedIndex]?.text || '';
      info = topicName ? `${typeName}: ${topicName}` : '';
    }
    modalQuizInfo.textContent = info;
    modalQuizInfo.classList.toggle('hidden', !info);
    successModal.classList.remove('hidden');
  }


  async function doStopSession() {
    if (!serverSession?.session_id) return;
    hideConfirmModal();

    const pendingResponses = buildPendingResponsesForSubmission();
    // Present students (marked attendance). Sent so the backend can treat everyone else in the
    // section as ABSENT and auto-assign them the test on the app immediately. Present-but-silent
    // students still count as attended, so we must proceed even with zero answers.
    const presentStudentIds = attendanceRequired
      ? Array.from(attendanceStudentIds).map((id) => Number(id)).filter((id) => !Number.isNaN(id))
      : [];
    if (pendingResponses.length === 0 && presentStudentIds.length === 0) {
      alert('No responses captured during session.');
      return;
    }

    stopAndSubmitBtn.disabled = true;
    stopAndSubmitBtn.textContent = 'Submitting...';
    showAppLoader('Submitting test...', 'Sending responses to the server.');

    try {
      try { await window.electronAPI.stopSession(0); } catch (e) {}

      const response = await window.electronAPI.stopClickerSession(
        serverSession.session_id,
        { responses: pendingResponses, present_student_ids: presentStudentIds }
      );
      if (response.success) {
        lastCompletedSessionId = serverSession.session_id;
        isSessionActive = false;
        sessionEnded = true;
        serverSession = null;
        nextBtn.classList.add('hidden');
        stopAndSubmitBtn.classList.add('hidden');
        startBtn.classList.remove('hidden');
        startBtn.disabled = false;
        startBtn.textContent = 'Start';
        stopTimer();
        renderQuestion();
        renderQuestionNav();
        updateStartButtonState();
        // Marks are safely queued by now. The leaderboard is a separate call
        // and is allowed to fail — if it does the teacher still sees the plain
        // confirmation, never an error that looks like a failed submit.
        await showResultsOrFallback(lastCompletedSessionId, pendingResponses);
      } else {
        alert(response.error || 'Failed to stop session');
        stopAndSubmitBtn.disabled = false;
        stopAndSubmitBtn.textContent = 'Submit Test';
      }
    } catch (error) {
      alert(error.message || 'Failed to stop session');
      stopAndSubmitBtn.disabled = false;
      stopAndSubmitBtn.textContent = 'Submit Test';
    } finally {
      hideAppLoader();
    }
  }

  async function handleNextQuestion() {
    if (!serverSession?.session_id || currentQuestionIndex >= questions.length - 1) return;
    nextBtn.disabled = true;
    nextBtn.textContent = '...';
    showAppLoader('Loading next question...', 'Syncing clickers for the next round.');
    try {
      try { await window.electronAPI.stopSession(0); } catch (e) {}
      currentQuestionIndex++;
      responses = responsesByQuestion[currentQuestionIndex + 1] || {};
      timeRemaining = 0;
      updateTimerDisplay();
      try { await window.electronAPI.startSession({ baseId: 0, voteType: 10, optionCount: 4, timeout: 0, minSelect: 1, maxSelect: 1, submitMode: 0, displayMode: 0 }); } catch (e) {}
      renderQuestion();
      renderQuestionNav();
      updateResponsesUI();
      updateSessionButtons();
    } catch (error) {
      alert(error.message || 'Failed to move to next question');
    } finally {
      nextBtn.disabled = false;
      nextBtn.textContent = 'Next Question';
      updateSessionButtons();
      hideAppLoader();
    }
  }

  // Reports and analytics live in the web app, which authenticates purely from
  // its own localStorage. A deep link arrives there with nothing stored, so the
  // page's first API call 401s and the teacher is bounced to the login screen —
  // which is why putting `accessToken` on the report URL itself never worked:
  // only /login/teacher reads that parameter. Hand the link to that route
  // instead and let it store the tokens and forward to the real destination.
  async function webReportUrl(origin, path, params) {
    const query = params ? params.toString() : '';
    const target = query ? `${path}?${query}` : path;

    // Only the access token travels, never the refresh token: this URL is handed
    // to the system browser, so it lands in history and in the web server's
    // access log. The access token is good for 7 days and the app always has a
    // current one, so the refresh token's extra 30-day reach buys nothing here.
    const accessToken = await window.electronAPI.getToken().catch(() => null);
    if (!accessToken) return `${origin}${target}`; // let the web app ask for a login

    const auth = new URLSearchParams({ accessToken, redirect: target });
    return `${origin}/login/teacher?${auth.toString()}`;
  }

  // Report
  async function openReport() {
    try {
      const baseUrl = await window.electronAPI.getReportBaseUrl();
      const origin = new URL(baseUrl).origin;
      const sessionId = await window.electronAPI.getDefaultSessionId();

      if (currentMode === 'baseline') {
        const baselineTestKey = baselineSelect.value;
        if (!baselineTestKey) {
          alert('Baseline test key not available');
          return;
        }
        const params = new URLSearchParams({ session_id: sessionId, baseline_test_key: baselineTestKey });
        if (selectedClassData?.sectionId) params.append('section_id', selectedClassData.sectionId);
        await window.electronAPI.openExternalUrl(await webReportUrl(origin, '/teacher/baselinetest', params));
      } else if (currentMode === 'revision') {
        const revisionTestId = revisionSelect.value;
        if (!revisionTestId) {
          alert('Revision test ID not available');
          return;
        }
        const params = new URLSearchParams({ session_id: sessionId, revision_test_id: revisionTestId });
        if (selectedClassData?.sectionId) params.append('section_id', selectedClassData.sectionId);
        await window.electronAPI.openExternalUrl(
          await webReportUrl(origin, '/teacher/testgenerator/revision/revision-report', params)
        );
      } else if (currentMode === 'comprehension') {
        const compId = passageSelect.value;
        if (!compId) {
          alert('Passage not available');
          return;
        }
        const params = new URLSearchParams({
          section_id: selectedClassData?.sectionId,
          course_id: selectedClassData?.courseId,
          comp_id: compId
        });
        await window.electronAPI.openExternalUrl(await webReportUrl(origin, '/teacher/passagereport', params));
      } else {
        if (!selectedClassData || !chapterSelect.value) {
          alert('Please select Class and Chapter to view the report');
          return;
        }
        const params = new URLSearchParams({
          class_id: selectedClassData.sectionId,
          course_id: selectedClassData.courseId,
          chapter_id: chapterSelect.value,
          grade: selectedClassData.grade,
          // Readiness has its own tab on the report; Milestone and Quest both
          // report under Chapter Performance. The page reads this straight into
          // the tab it opens on, so a Readiness run must not ask for the other.
          tab: testTypeSelect.value === 'CRQ' ? 'readiness' : 'performance'
        });
        await window.electronAPI.openExternalUrl(
          await webReportUrl(origin, new URL(baseUrl).pathname, params)
        );
      }
    } catch (error) {
      alert('Failed to open report: ' + error.message);
    }
  }

  async function openQuestionWiseAnalysis() {
    const sessionId = serverSession?.session_id || lastCompletedSessionId;
    if (!sessionId) {
      alert('Session ID not found for question-wise analysis');
      return;
    }
    try {
      const baseUrl = await window.electronAPI.getReportBaseUrl();
      const origin = new URL(baseUrl).origin;
      const params = new URLSearchParams({ session_id: sessionId });
      await window.electronAPI.openExternalUrl(
        await webReportUrl(origin, '/teacher/clicker/questionwiseanalytics', params)
      );
    } catch (error) {
      alert('Failed to open question-wise analysis: ' + error.message);
    }
  }

  // ===== Event listeners: setup view =====
  chapterSelect.addEventListener('change', async () => {
    testTypeSelect.innerHTML = '<option value="">Select Test</option>';
    testTypeSelect.disabled = true;
    topicGroup.classList.add('hidden');
    topicSelect.innerHTML = '<option value="">Select Topic</option>';
    if (chapterSelect.value) await loadChapterData(chapterSelect.value);
    checkSetupContinueButton();
  });

  testTypeSelect.addEventListener('change', () => {
    if (testTypeSelect.value === 'PE') {
      topicGroup.classList.remove('hidden');
      updateTopicDropdown();
    } else {
      topicGroup.classList.add('hidden');
      topicSelect.value = '';
    }
    warnIfAlreadyConducted();
  });

  topicSelect.addEventListener('change', warnIfAlreadyConducted);
  passageSelect.addEventListener('change', warnIfAlreadyConducted);

  modeSelect.addEventListener('change', () => {
    applyMode(modeSelect.value);
  });

  baselineSelect.addEventListener('change', warnIfAlreadyConducted);
  revisionSelect.addEventListener('change', warnIfAlreadyConducted);

  goBackBtn.addEventListener('click', async () => {
    await window.electronAPI.goto('assign-device');
  });

  continueToGenerateBtn.addEventListener('click', async () => {
    if (continueToGenerateBtn.disabled) return;
    const completionInfo = getSelectedTestCompletionInfo();
    if (completionInfo.completed) {
      alert(`${completionInfo.label} is already completed. You cannot start it again.`);
      checkSetupContinueButton();
      return;
    }
    if (currentMode === 'comprehension') {
      showActiveStudentsModal();
      return;
    }
    await startGenerating();
  });

  // ===== Event listeners: passage view =====
  goBackFromPassageBtn.addEventListener('click', () => {
    passageFetchResult = null;
    resetAttendanceState();
    showView('setup');
  });

  viewQuestionsBtn.addEventListener('click', async () => {
    await startGenerating(passageFetchResult);
  });

  // ===== Event listeners: quiz view =====
  startBtn.addEventListener('click', startSession);
  stopAndSubmitBtn.addEventListener('click', () => { if (serverSession?.session_id) showConfirmModal(true); });
  nextBtn.addEventListener('click', handleNextQuestion);

  // The celebration panel's button mirrors whichever action the footer offers.
  if (allAnsweredNextBtn) {
    allAnsweredNextBtn.addEventListener('click', () => {
      if (currentQuestionIndex >= questions.length - 1) stopAndSubmitBtn.click();
      else handleNextQuestion();
    });
  }

  if (sortResponsesBtn) {
    sortResponsesBtn.addEventListener('click', () => {
      sortAttemptedFirst = !sortAttemptedFirst;
      sortResponsesBtn.classList.toggle('active', sortAttemptedFirst);
      sortResponsesBtn.title = sortAttemptedFirst ? 'Sort: not attempted first' : 'Sort: attempted first';
      updateResponsesUI();
    });
  }

  confirmCancelBtn.addEventListener('click', hideConfirmModal);
  confirmYesBtn.addEventListener('click', doStopSession);
  confirmModal.addEventListener('click', (e) => { if (e.target === confirmModal) hideConfirmModal(); });

  // The cross is the only way out, the same as the leaderboard results: this
  // is projected at the end of a test, and a stray click on the dim area used
  // to wipe it off the board with no way back.
  successModalClose.addEventListener('click', () => window.electronAPI.goto('assign-device'));
  modalViewReportsBtn.addEventListener('click', async () => {
    await openReport();
  });
  modalQuestionAnalysisBtn.addEventListener('click', async () => {
    await openQuestionWiseAnalysis();
  });


  document.querySelector('.nav-brand').style.cursor = 'pointer';
  document.querySelector('.nav-brand').addEventListener('click', async () => {
    if (isSessionActive) { if (!confirm('Leave active session?')) return; }
    await window.electronAPI.goto('assign-device');
  });

  logoutBtn.addEventListener('click', async () => {
    if (isSessionActive) { if (!confirm('Stop session and logout?')) return; }
    await window.electronAPI.logout();
    await window.electronAPI.goto('login');
  });

  // ===== Clicker responses =====
  window.electronAPI.onClickerResponse(async (data) => {
    if (isAttendanceModalOpen()) {
      handleAttendanceClicker(data);
      return;
    }
    if (!isSessionActive) return;
    const validOptions = ['A', 'B', 'C', 'D'];
    let answer = (data.answer ?? data.raw_info ?? '').toString().trim().toUpperCase().charAt(0);
    if (!validOptions.includes(answer)) {
      const num = parseInt(data.answer ?? data.raw_info ?? '', 10);
      if (num >= 1 && num <= 4) answer = String.fromCharCode(64 + num);
    }
    if (!validOptions.includes(answer)) return;

    const clickerId = data.clicker_id || data.keyId || data.keypad_id;
    const studentEntry = Object.entries(assignments).find(([, assignment]) => {
      if (!assignment) return false;
      const assignedClickerId = typeof assignment === 'object' ? assignment.clickerId : assignment;
      return assignedClickerId === clickerId || parseInt(assignedClickerId) === parseInt(clickerId);
    });
    const studentId = studentEntry ? studentEntry[0] : null;
    if (!isStudentAllowedToRespond(studentId)) {
      console.log('Ignored clicker response: student not marked present', studentId);
      return;
    }
    const student = studentId ? students.find(s => String(s.id) === String(studentId) || String(s.student_id) === String(studentId)) : null;

    const responseData = {
      answer,
      studentId: studentId ? parseInt(studentId) : null,
      studentName: student?.name || student?.student_name || `Clicker #${clickerId}`,
      timestamp: data.timestamp || Date.now(),
      responseTime: data.time || timeRemaining,
      clickerId
    };

    const qNum = currentQuestionIndex + 1;
    if (!responsesByQuestion[qNum]) responsesByQuestion[qNum] = {};
    responsesByQuestion[qNum][clickerId] = responseData;
    responses = responsesByQuestion[qNum];

    updateResponsesUI();
    renderQuestion();
  });

  window.electronAPI.onVoteEvent && window.electronAPI.onVoteEvent((data) => {
    console.log('Vote event:', data);
  });

  // ===== Initialize =====
  await loadUserInfo();
  loadStoredData();
  await refreshClickerMappings();
  await checkSDKStatus();

  if (classNameField) {
    classNameField.textContent = selectedClassData?.shortName || selectedClassData?.sectionName || selectedClassData?.name || '—';
  }

  // English classes have no Baseline test — remove that Mode option.
  // (The custom dropdown mirrors modeSelect.options and ignores hidden/disabled
  // on individual <option>s, so it must actually be removed from the DOM.)
  const isEnglish = (selectedClassData?.subject || '').toLowerCase().includes('english');
  if (isEnglish) {
    const baselineOption = modeSelect.querySelector('option[value="baseline"]');
    if (baselineOption) baselineOption.remove();
    if (modeSelect.value === 'baseline') modeSelect.value = 'chapter';
  } else {
    // Comprehension (passage) is English-only — remove that Mode option for other subjects.
    const comprehensionOption = modeSelect.querySelector('option[value="comprehension"]');
    if (comprehensionOption) comprehensionOption.remove();
    if (modeSelect.value === 'comprehension') modeSelect.value = 'chapter';
  }

  // Default mode follows the dropdown's initial selection (chapter).
  currentMode = modeSelect.value || 'chapter';
  applyMode(currentMode);
  showView('setup');
});
