// The browser stand-in for preload.js + main.js. The pages only ever talk to
// window.electronAPI, so this file provides the same object when the app runs
// as a web page: API calls go out with fetch, the login lives in localStorage,
// and the clicker is driven over WebHID by clicker-hid.js (load that first).
// Inside the Electron app the preload has already defined electronAPI, and
// this file steps aside.
//
// The ipcMain.handle(...) blocks below are copied from main.js as they were on
// the clicker-revamp branch, so both apps send the same requests and hand the
// pages the same shapes. A fix to one of them belongs in the other.
(function () {
  if (window.electronAPI) return;

  // ============ Configuration ============
  // Same table as main.js. Pick the environment with ?env=prod once; it is
  // remembered for the rest of the visit's pages.
  const ENVIRONMENTS = {
    dev: {
      api: 'https://devpwa.acadally.com/backend/',
      web: 'https://devpwa.acadally.com',
    },
    prod: {
      api: 'https://app-api.acadally.com/',
      web: 'https://app.acadally.com',
    },
  };

  const DEFAULT_ENV = 'dev';
  const ENV_KEY = 'clickerEnv';
  const requestedEnv = new URLSearchParams(location.search).get('env');
  if (ENVIRONMENTS[requestedEnv]) {
    try { localStorage.setItem(ENV_KEY, requestedEnv); } catch (e) {}
  }
  let ENV = DEFAULT_ENV;
  try { ENV = ENVIRONMENTS[localStorage.getItem(ENV_KEY)] ? localStorage.getItem(ENV_KEY) : DEFAULT_ENV; } catch (e) {}

  const ACTIVE_ENV = ENVIRONMENTS[ENV];
  const API_BASE_URL = ACTIVE_ENV.api;
  const API_BASE_URL_TEACHER = ACTIVE_ENV.api;
  const REPORT_BASE_URL = `${ACTIVE_ENV.web}/teacher/reports/chapterdetails`;
  const DEFAULT_SESSION_ID = '3';

  console.log(`[config] environment=${ENV} api=${API_BASE_URL} web=${ACTIVE_ENV.web}`);

  function withSessionId(url, sessionId = DEFAULT_SESSION_ID) {
    const parsedUrl = new URL(url);
    parsedUrl.searchParams.set('session_id', String(sessionId));
    return parsedUrl.toString();
  }

  // Same contract as main.js's makeRequest: resolves { ok, status, data } for
  // any HTTP status, with data parsed as JSON when it is JSON.
  async function makeRequest(url, options = {}, timeoutMs = 30000) {
    console.log(`[makeRequest] ${options.method || 'GET'} ${url}`);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: options.method || 'GET',
        headers: options.headers,
        body: options.body,
        signal: controller.signal,
      });
      const text = await response.text();
      let data = text;
      try { data = JSON.parse(text); } catch (e) {}
      console.log(`[makeRequest] ${response.status} ${options.method || 'GET'} ${url}`);
      return { ok: response.ok, status: response.status, data };
    } catch (error) {
      if (error.name === 'AbortError') throw new Error(`Request timed out after ${timeoutMs / 1000}s`);
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // ============ Electron stand-ins ============
  // main.js kept the login in a JSON file under userData.
  const STORE_KEY = 'clickerAuthStore';

  function getStorePath() {
    return STORE_KEY;
  }

  function getStore() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
    } catch (e) {
      return {};
    }
  }

  function setStore(data) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ ...getStore(), ...data }));
    } catch (e) {
      console.error('Error writing store:', e);
    }
  }

  const fs = { unlinkSync: (key) => localStorage.removeItem(key) };
  const shell = { openExternal: async (url) => { window.open(url, '_blank', 'noopener'); } };

  // The pages sit side by side, so moving between them is a plain navigation.
  async function loadPage(pageFile) {
    location.href = pageFile;
  }

  const handlers = {};
  const ipcMain = { handle: (channel, fn) => { handlers[channel] = fn; } };
  const invoke = (channel, ...args) => Promise.resolve().then(() => handlers[channel]({}, ...args));

  // ============ Copied from main.js ============

// Extracts a human-readable error from a failed API response. DRF validation
// failures put the useful detail in `data` (field -> [messages]), not `message`
// (which is just a generic "Validation error"); a non-JSON error body (HTML,
// empty) comes through as a raw string with no `.message` at all.
function extractApiError(response, fallback) {
  const body = response?.data;
  if (body && typeof body === 'object') {
    const fieldErrors = body.data;
    if (fieldErrors && typeof fieldErrors === 'object') {
      const detail = Object.entries(fieldErrors)
        .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(', ') : msgs}`)
        .join('; ');
      if (detail) return detail;
    }
    if (body.message) return body.message;
  } else if (typeof body === 'string' && body) {
    return body.slice(0, 300);
  }
  return fallback;
}

// ============ IPC Handlers ============

// Login handler
ipcMain.handle('auth:login', async (event, { username, password }) => {
  console.log('Login attempt for user:', username);
  
  try {
    console.log('Sending request to API...');
    const response = await makeRequest(`${API_BASE_URL}onboarding/login/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    });

    console.log('Response status:', response.status);
    console.log('Response data:', JSON.stringify(response.data).substring(0, 200));

    if (response.ok && response.data.access) {
      setStore({
        accessToken: response.data.access,
        refreshToken: response.data.refresh,
        username: username
      });
      console.log('Login successful, token stored');
      return { success: true, data: response.data };
    } else {
      console.log('Login failed:', response.data.detail || 'Unknown error');
      return { success: false, error: response.data.detail || response.data.message || 'Login failed' };
    }
  } catch (error) {
    console.error('Login error:', error);
    return { success: false, error: error.message || 'Network error' };
  }
});

// Logout handler
ipcMain.handle('auth:logout', async () => {
  try {
    fs.unlinkSync(getStorePath());
  } catch (e) {
    // File might not exist
  }
  return { success: true };
});

// Get stored auth
ipcMain.handle('auth:getToken', async () => {
  const store = getStore();
  return store.accessToken || null;
});

// Get user info
ipcMain.handle('auth:getUser', async () => {
  const store = getStore();
  return store.username || null;
});

// Fetch classes
ipcMain.handle('api:fetchClasses', async (event) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const response = await makeRequest(
      withSessionId(`${API_BASE_URL_TEACHER}teacherapis/classes/list/`),
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      return { success: true, data: response.data.data };
    } else {
      return { success: false, error: response.data.message || 'Failed to fetch classes' };
    }
  } catch (error) {
    console.error('Fetch classes error:', error);
    return { success: false, error: error.message };
  }
});

// Fetch students for a class
ipcMain.handle('api:fetchStudents', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const queryParams = new URLSearchParams({
      class_id: params.classId,
      course_id: params.courseId,
      session_id: DEFAULT_SESSION_ID
    });

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/class/students/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      return { success: true, data: response.data.data };
    } else {
      return { success: false, error: response.data.message || 'Failed to fetch students' };
    }
  } catch (error) {
    console.error('Fetch students error:', error);
    return { success: false, error: error.message };
  }
});

// Fetch clicker device mappings for a class
// The clicker mappings, printed as a table rather than one long line of JSON.
// This is the list the attendance roster is built from - a student is on that
// screen when they appear here holding a device - so it reads in the same
// columns, between banners, since the SDK chatters either side of it.
function printClickerMappings(classId, mappings) {
  const rows = (mappings || []).map((m) => ({
    mapping_id: m.mapping_id ?? '-',
    student_id: m.student_id ?? '-',
    roll_no: m.roll_no ?? '-',
    clicker_id: m.clicker_id ?? '-',
    clicker_sn: m.clicker_sn || '-',
    is_active: m.is_active,
    holds_device: m.clicker_id != null || !!m.clicker_sn,
  }));
  const holding = rows.filter((r) => r.holds_device).length;
  console.log('\n==================== CLICKER MAPPINGS =====================');
  console.log(
    `class ${classId}: ${rows.length} mapping rows, ${holding} holding a device, ` +
    `${rows.length - holding} with a roll number but no device. ` +
    'Source: onboarding/clicker/devices/.'
  );
  console.table(rows);
  console.log('================== END CLICKER MAPPINGS ===================\n');
}

ipcMain.handle('api:fetchClickerMappings', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const queryParams = new URLSearchParams({
      class_id: params.classId
    });

    if (params.schoolId) {
      queryParams.append('school_id', params.schoolId);
    }

    console.log('Fetching clicker mappings with params:', queryParams.toString());

    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/devices/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      const mappings = response.data.data || [];
      printClickerMappings(params.classId, mappings);
      return { success: true, data: mappings };
    } else {
      return { success: false, error: response.data.message || 'Failed to fetch clicker mappings' };
    }
  } catch (error) {
    console.error('Fetch clicker mappings error:', error);
    return { success: false, error: error.message };
  }
});

// Assign clicker to student
ipcMain.handle('api:assignClicker', async (event, data) => {
  const store = getStore();
  const token = store.accessToken;

  console.log('[api:assignClicker] Starting assignment');
  console.log('[api:assignClicker] Token present:', !!token);
  console.log('[api:assignClicker] Data received:', data);

  if (!token) {
    console.error('[api:assignClicker] No token found');
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const requestBody = {
      student_id: data.studentId,
      class_id: data.classId ? String(data.classId) : null
    };
    if (data.clickerId !== undefined && data.clickerId !== null && data.clickerId !== '') {
      requestBody.clicker_id = String(data.clickerId);
    }
    
    // Only add optional fields if they have values
    if (data.schoolId) {
      requestBody.school_id = data.schoolId;
    }
    if (data.clickerSn) {
      requestBody.clicker_sn = data.clickerSn;
    }
    if (data.notes) {
      requestBody.notes = data.notes;
    }
    if (data.classId) {
      requestBody.class_id = data.classId;
    }

    console.log('requestBody zeeshan', requestBody);
    console.log('[api:assignClicker] Request body:', JSON.stringify(requestBody, null, 2));

    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/devices/`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(requestBody)
      }
    );

    console.log('[api:assignClicker] Response received');
    console.log('[api:assignClicker] Response status:', response.status);
    console.log('[api:assignClicker] Response ok:', response.ok);
    console.log('[api:assignClicker] Response data:', JSON.stringify(response.data, null, 2));

    if (response.ok) {
      // Handle different response structures
      if (response.data && response.data.status === 'success') {
        console.log('[api:assignClicker] Success - returning data');
        return { success: true, data: response.data.data };
      } else {
        // API returned OK but with error status
        const errorMsg = response.data?.message || response.data?.detail || 'Failed to assign clicker';
        const errorData = response.data?.data || response.data?.errors || null;
        console.error('[api:assignClicker] API returned error status:', errorMsg, errorData);
        return { success: false, error: errorMsg, data: errorData };
      }
    } else {
      // HTTP error status
      const errorMsg = response.data?.message || 
                       response.data?.detail || 
                       response.data?.error ||
                       `HTTP ${response.status}: Failed to assign clicker`;
      const errorData = response.data?.data || response.data?.errors || response.data;
      console.error('[api:assignClicker] HTTP error response:', errorMsg, errorData);
      return { success: false, error: errorMsg, data: errorData };
    }
  } catch (error) {
    console.error('[api:assignClicker] Exception caught:', error);
    console.error('[api:assignClicker] Error stack:', error.stack);
    return { success: false, error: error.message || 'Unknown error occurred' };
  }
});

// Save a whole screen's worth of clicker assignments in one call.
// Assign Devices now edits a local copy and only talks to the API on Continue,
// so the changed rows arrive here together and go up as a single bulk POST.
ipcMain.handle('api:bulkAssignClickers', async (event, data) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  const items = Array.isArray(data?.assignments) ? data.assignments : [];
  if (items.length === 0) {
    return { success: true, data: { success_count: 0, failed_count: 0, successful: [], failed: [] } };
  }

  try {
    const body = items.map(item => ({
      student_id: item.studentId,
      clicker_id: item.clickerId,
      class_id: data.classId,
      school_id: data.schoolId,
    }));

    console.log('[api:bulkAssignClickers] Saving', body.length, 'assignment(s)');

    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/devices/`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(body)
      }
    );

    console.log('[api:bulkAssignClickers] Response:', response.status, response.data);

    if (response.ok && response.data.status === 'success') {
      const result = response.data.data || {};
      return { success: true, data: result };
    }

    return {
      success: false,
      error: response.data?.message || response.data?.detail || `HTTP ${response.status}: Failed to save clicker assignments`,
      data: response.data?.data || null,
    };
  } catch (error) {
    console.error('Bulk assign clickers error:', error);
    return { success: false, error: error.message };
  }
});

// Fetch ALL clicker mappings for the school (no class filter) — used for cross-class conflict resolution
ipcMain.handle('api:fetchAllClickerMappings', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;
  if (!token) return { success: false, error: 'Not authenticated' };
  try {
    const queryParams = new URLSearchParams();
    if (params?.schoolId) queryParams.append('school_id', params.schoolId);
    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/devices/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );
    if (response.ok && response.data.status === 'success') {
      const mappings = response.data.data || [];
      return { success: true, data: mappings };
    } else {
      return { success: false, error: response.data?.message || 'Failed to fetch global clicker mappings' };
    }
  } catch (error) {
    console.error('Fetch all clicker mappings error:', error);
    return { success: false, error: error.message };
  }
});

// Take their devices away from one student or from many, in a single call.
// An unassign is a POST with no clicker_id, and `student_ids` carries the whole
// selection, so the per-row Unassign pill and Bulk Unassign both come through
// here - one student or fifty, it is one request either way. Note this is NOT
// the array body bulk assign uses: that one runs every row through the assign
// serializer, which rejects a row with no clicker_id.
ipcMain.handle('api:unassignClickers', async (event, data) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  const studentIds = (Array.isArray(data?.studentIds) ? data.studentIds : [data?.studentId])
    .filter(id => id !== undefined && id !== null && id !== '');

  if (studentIds.length === 0) {
    return { success: true, data: { unassigned: [], failed: [] } };
  }

  try {
    const body = {
      student_ids: studentIds,
      class_id: data.classId ? String(data.classId) : null,
    };
    if (data.schoolId) body.school_id = data.schoolId;

    console.log('[api:unassignClickers] Unassigning', studentIds.length, 'student(s)');

    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/devices/`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(body)
      }
    );

    console.log('[api:unassignClickers] Response:', response.status, response.data);

    if (!response.ok || response.data?.status !== 'success') {
      return {
        success: false,
        error: response.data?.message || response.data?.detail || `HTTP ${response.status}: Failed to unassign clicker`,
        data: response.data?.data || null,
      };
    }

    // Both buckets come back, each failed row naming its student. A student who
    // already held nothing lands in `failed` rather than failing the call, and
    // the renderer only needs to know which ids kept their device.
    const result = response.data.data || {};
    const failedRows = Array.isArray(result.failed) ? result.failed : [];
    const failedKeys = new Set(
      failedRows
        .map(row => String(row?.student_id))
        .filter(key => key !== 'undefined' && key !== 'null')
    );
    const failed = studentIds.filter(id => failedKeys.has(String(id)));
    const unassigned = studentIds.filter(id => !failedKeys.has(String(id)));

    console.log('[api:unassignClickers] Unassigned', unassigned.length, 'of', studentIds.length);

    // Nobody freed is an outright failure as far as the screen is concerned, so
    // it puts every row back and has something to say about it.
    if (unassigned.length === 0) {
      return {
        success: false,
        error: failedRows[0]?.error || 'Failed to unassign clicker',
        data: { unassigned, failed },
      };
    }

    return { success: true, data: { unassigned, failed } };
  } catch (error) {
    console.error('Unassign clickers error:', error);
    return { success: false, error: error.message };
  }
});

// Unassign clicker (delete mapping)
ipcMain.handle('api:unassignClicker', async (event, mappingId) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    console.log('Unassigning clicker mapping:', mappingId);

    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/devices/${mappingId}/`,
      {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    console.log('Unassign clicker response:', response.status, response.data);

    if (response.ok) {
      return { success: true };
    } else {
      return { success: false, error: response.data.message || 'Failed to unassign clicker' };
    }
  } catch (error) {
    console.error('Unassign clicker error:', error);
    return { success: false, error: error.message };
  }
});

// Fetch chapters
ipcMain.handle('api:fetchChapters', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const queryParams = new URLSearchParams({
      session_id: DEFAULT_SESSION_ID
    });

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/assigned_chapters/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      const data = response.data.data || {};
      const ongoingChapters = Array.isArray(data.ongoing_chapters) ? data.ongoing_chapters : [];
      const recentEndedChapters = Array.isArray(data.recent_ended_chapters) ? data.recent_ended_chapters : [];

      const selectedClassId = params?.classId != null ? String(params.classId) : null;
      const selectedCourseId = params?.courseId != null ? String(params.courseId) : null;

      const matchClassCourse = (chapter) => {
        const chapterClassId = chapter?.section_id != null ? String(chapter.section_id) : null;
        const chapterCourseId = chapter?.course_id != null ? String(chapter.course_id) : null;
        const classMatches = !selectedClassId || chapterClassId === selectedClassId;
        const courseMatches = !selectedCourseId || chapterCourseId === selectedCourseId;
        return classMatches && courseMatches;
      };

      const matchedOngoing = ongoingChapters.filter(matchClassCourse);
      const matchedEnded = recentEndedChapters.filter(matchClassCourse);
      const ongoingClickerAssigned = matchedOngoing.filter((chapter) => chapter?.is_clicker_assigned === true);
      const isCompletedByClickerStatus = (chapter) => {
        const status = chapter?.clicker_status;
        return typeof status === 'string' && ['completed', 'complete'].includes(status.trim().toLowerCase());
      };

      const chapterMap = new Map();
      for (const chapter of ongoingClickerAssigned) {
        const id = chapter?.chapter_id != null ? String(chapter.chapter_id) : '';
        if (!id) continue;
        chapterMap.set(id, { ...chapter, _listCompleted: isCompletedByClickerStatus(chapter) });
      }
      for (const chapter of matchedEnded) {
        const id = chapter?.chapter_id != null ? String(chapter.chapter_id) : '';
        if (!id || chapterMap.has(id)) continue;
        chapterMap.set(id, { ...chapter, _listCompleted: isCompletedByClickerStatus(chapter) });
      }

      const mergedChapters = Array.from(chapterMap.values()).sort((a, b) => {
        const aCompleted = a._listCompleted ? 1 : 0;
        const bCompleted = b._listCompleted ? 1 : 0;
        if (aCompleted !== bCompleted) return aCompleted - bCompleted;
        return String(a.chapter_name || '').localeCompare(String(b.chapter_name || ''));
      });

      if (mergedChapters.length === 0) {
        return {
          success: true,
          data: { chapters: [], emptyMessage: 'Chapter not found' }
        };
      }

      return { success: true, data: { chapters: mergedChapters } };
    } else {
      return { success: false, error: response.data.message || 'Failed to fetch chapters' };
    }
  } catch (error) {
    console.error('Fetch chapters error:', error);
    return { success: false, error: error.message };
  }
});

// Fetch chapter data (includes topics)
ipcMain.handle('api:fetchChapterData', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const queryParams = new URLSearchParams({
      class_id: params.classId,
      course_id: params.courseId,
      chapter_id: params.chapterId,
      session_id: DEFAULT_SESSION_ID
    });

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/chapter_data/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      return { success: true, data: response.data.data };
    } else {
      return { success: false, error: response.data.message || 'Failed to fetch chapter data' };
    }
  } catch (error) {
    console.error('Fetch chapter data error:', error);
    return { success: false, error: error.message };
  }
});

// Fetch assigned passages (English Comprehension) for a class
ipcMain.handle('api:fetchAssignedPassages', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const queryParams = new URLSearchParams({
      section_id: params.classId,
      course_id: params.courseId,
    });

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/comprehension/assigned_passages/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      const data = response.data.data || {};
      const passages = Array.isArray(data.passages) ? data.passages : [];
      // This endpoint returns every passage assigned to the class (web + clicker);
      // the clicker app should only offer ones actually assigned to be run through it.
      const clickerPassages = passages.filter((p) => p.assigned_source === 'clicker');
      return { success: true, data: { passages: clickerPassages } };
    } else {
      return { success: false, error: response.data?.message || 'Failed to fetch assigned passages' };
    }
  } catch (error) {
    console.error('Fetch assigned passages error:', error);
    return { success: false, error: error.message };
  }
});

// Fetch questions
ipcMain.handle('api:fetchQuestions', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const queryParams = new URLSearchParams({
      class_id: params.classId,
      course_id: params.courseId,
      test_type: params.testType,
      session_id: DEFAULT_SESSION_ID
    });

    if (params.testType === 'PASSAGE') {
      // Passage is section/course-level, not chapter-scoped.
      queryParams.append('comp_id', params.compId);
    } else {
      queryParams.append('chapter_id', params.chapterId);
      // Only add topic_id if it's provided (for PE test type)
      queryParams.append('topic_id', params.topicId || 'null');
    }

    console.log('Fetching questions with params:', queryParams.toString());
    console.log('Request URL:', `${API_BASE_URL_TEACHER}teacherapis/test_data/?${queryParams}`);

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/test_data/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    console.log('Questions response status:', response.status);
    console.log('Questions response data (first 500 chars):', JSON.stringify(response.data).substring(0, 500));

    if (response.ok) {
      // Handle different response structures
      let questionsData = response.data;
      
      // If response has status/data structure (API format: {status: "success", data: {...}})
      if (questionsData && questionsData.status === 'success' && questionsData.data) {
        questionsData = questionsData.data;
      }
      
      console.log('Returning questions data structure:', {
        hasQuestions: !!questionsData.questions,
        questionsCount: questionsData.questions?.length || 0,
        keys: Object.keys(questionsData)
      });
      
      return { success: true, data: questionsData };
    } else {
      const errorMsg = response.data?.detail || response.data?.message || 'Failed to fetch questions';
      console.error('Questions fetch error:', errorMsg);
      return { success: false, error: errorMsg };
    }
  } catch (error) {
    console.error('Fetch questions error:', error);
    return { success: false, error: error.message };
  }
});

// ============ Baseline & Revision Test (teacher) API Handlers ============

// List baseline tests assigned by this teacher to a section
// GET teacherapis/baseline_test/assigned/?session_id=&section_id=&course_id=
ipcMain.handle('api:fetchBaselineTests', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;
  if (!token) return { success: false, error: 'Not authenticated' };

  try {
    const queryParams = new URLSearchParams({
      session_id: DEFAULT_SESSION_ID,
      section_id: params.sectionId
    });
    // Scope to the selected subject; section_id alone is shared across courses.
    if (params.courseId != null && params.courseId !== '') {
      queryParams.set('course_id', params.courseId);
    }

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/baseline_test/assigned/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      const data = response.data.data || {};
      return { success: true, data: data.tests || data || [] };
    }
    return { success: false, error: response.data?.message || 'Failed to fetch baseline tests' };
  } catch (error) {
    console.error('Fetch baseline tests error:', error);
    return { success: false, error: error.message };
  }
});

// Generic baseline question paper
// GET teacherapis/baseline_test/questions/?session_id=&section_id=&baseline_test_key=
ipcMain.handle('api:fetchBaselineQuestions', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;
  if (!token) return { success: false, error: 'Not authenticated' };

  try {
    const queryParams = new URLSearchParams({
      session_id: DEFAULT_SESSION_ID,
      section_id: params.sectionId,
      baseline_test_key: params.baselineTestKey
    });

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/baseline_test/questions/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      return { success: true, data: response.data.data };
    }
    return { success: false, error: response.data?.message || 'Failed to fetch baseline questions' };
  } catch (error) {
    console.error('Fetch baseline questions error:', error);
    return { success: false, error: error.message };
  }
});

// Assigned students for a baseline test (used to gate attendance/submission)
// GET teacherapis/baseline_test/assignees/?session_id=&baseline_test_key=&section_id=
ipcMain.handle('api:fetchBaselineAssignees', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;
  if (!token) return { success: false, error: 'Not authenticated' };

  try {
    const queryParams = new URLSearchParams({
      session_id: DEFAULT_SESSION_ID,
      baseline_test_key: params.baselineTestKey
    });
    if (params.sectionId != null && params.sectionId !== '') {
      queryParams.set('section_id', params.sectionId);
    }

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/baseline_test/assignees/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      return { success: true, data: response.data.data };
    }
    return { success: false, error: response.data?.message || 'Failed to fetch baseline assignees' };
  } catch (error) {
    console.error('Fetch baseline assignees error:', error);
    return { success: false, error: error.message };
  }
});

// List teacher revision tests assigned to a section
// GET teacherapis/revision/section/tests/?session_id=&section_id=&course_id=
ipcMain.handle('api:fetchRevisionTests', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;
  if (!token) return { success: false, error: 'Not authenticated' };

  try {
    const queryParams = new URLSearchParams({
      session_id: DEFAULT_SESSION_ID,
      section_id: params.sectionId
    });
    // Scope to the selected subject; section_id alone is shared across courses.
    if (params.courseId != null && params.courseId !== '') {
      queryParams.set('course_id', params.courseId);
    }

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/revision/section/tests/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      return { success: true, data: response.data.data || [] };
    }
    return { success: false, error: response.data?.message || 'Failed to fetch revision tests' };
  } catch (error) {
    console.error('Fetch revision tests error:', error);
    return { success: false, error: error.message };
  }
});

// Assigned revision tests with clicker-student info (used to gate attendance/submission).
// Unlike /revision/section/tests/, this carries per-test clicker_student_ids + assignment_mode.
// GET teacherapis/revision/tests/?session_id=&type=assigned
ipcMain.handle('api:fetchRevisionAssignees', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;
  if (!token) return { success: false, error: 'Not authenticated' };

  try {
    const queryParams = new URLSearchParams({
      session_id: DEFAULT_SESSION_ID,
      type: 'assigned'
    });

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/revision/tests/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      return { success: true, data: response.data.data || [] };
    }
    return { success: false, error: response.data?.message || 'Failed to fetch revision assignees' };
  } catch (error) {
    console.error('Fetch revision assignees error:', error);
    return { success: false, error: error.message };
  }
});

// All questions for a revision test at once
// GET teacherapis/revision/test/all_questions/?session_id=&revision_test_id=
ipcMain.handle('api:fetchRevisionQuestions', async (event, params) => {
  const store = getStore();
  const token = store.accessToken;
  if (!token) return { success: false, error: 'Not authenticated' };

  try {
    const queryParams = new URLSearchParams({
      session_id: DEFAULT_SESSION_ID,
      revision_test_id: params.revisionTestId
    });

    const response = await makeRequest(
      `${API_BASE_URL_TEACHER}teacherapis/revision/test/all_questions/?${queryParams}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok && response.data.status === 'success') {
      return { success: true, data: response.data.data };
    }
    return { success: false, error: response.data?.message || 'Failed to fetch revision questions' };
  } catch (error) {
    console.error('Fetch revision questions error:', error);
    return { success: false, error: error.message };
  }
});

// Navigation handlers
ipcMain.handle('nav:goto', async (event, page) => {
  const pages = {
    'login': 'login.html',
    'select-class': 'select-class.html',
    'assign-device': 'assign-device.html',
    'session': 'session.html'
  };

  if (pages[page]) {
    await loadPage(pages[page], { restoreFocus: true });
    return { success: true };
  }
  return { success: false, error: 'Page not found' };
});

// ============ Clicker Session API Handlers ============

// Check clicker connection status
ipcMain.handle('api:checkClickerConnection', async (event) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/connection/`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok) {
      return { success: true, data: response.data };
    } else {
      return { success: false, error: response.data?.message || 'Failed to check connection' };
    }
  } catch (error) {
    console.error('Check connection error:', error);
    return { success: false, error: error.message };
  }
});

// Initialize clicker SDK
ipcMain.handle('api:initializeClickerSDK', async (event, data = {}) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/connection/`,
      {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(data),
      }
    );

    if (response.ok) {
      return { success: true, data: response.data };
    } else {
      return { success: false, error: response.data?.message || 'Failed to initialize SDK' };
    }
  } catch (error) {
    console.error('Initialize SDK error:', error);
    return { success: false, error: error.message };
  }
});

// Connect clicker base station
ipcMain.handle('api:connectClickerBaseStation', async (event, data) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/connection/`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(data),
      }
    );

    if (response.ok) {
      return { success: true, data: response.data };
    } else {
      return { success: false, error: response.data?.message || 'Failed to connect base station' };
    }
  } catch (error) {
    console.error('Connect base station error:', error);
    return { success: false, error: error.message };
  }
});

// Create clicker session on server (start session)
ipcMain.handle('api:createClickerSession', async (event, sessionData) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    console.log('Creating clicker session:', sessionData);

    // PASSAGE (English Comprehension) is section/course-level, keyed by comp_id
    // instead of chapter_id, and has its own typed endpoint (mirrors baseline/revision).
    const url = sessionData.test_type === 'PASSAGE'
      ? `${API_BASE_URL}onboarding/clicker/sessions/passage/`
      : `${API_BASE_URL}onboarding/clicker/sessions/`;

    const response = await makeRequest(
      url,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(sessionData),
      }
    );

    console.log('Create session response:', response.status, response.data);

    if (response.ok) {
      return { success: true, data: response.data };
    } else {
      return { success: false, error: extractApiError(response, 'Failed to create session') };
    }
  } catch (error) {
    console.error('Create session error:', error);
    return { success: false, error: error.message };
  }
});

// Stop clicker session and submit responses in one request
ipcMain.handle('api:stopClickerSession', async (event, sessionId, body = {}) => {
  const store = getStore();
  const token = store.accessToken;
  const refreshToken = store.refreshToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    console.log('Stopping clicker session:', sessionId);

    const headers = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };

    if (refreshToken) {
      headers['Refresh-Token'] = `Bearer ${refreshToken}`;
    }

    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/sessions/${sessionId}/`,
      {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(body),
      },
      120000
    );

    if (response.ok) {
      return { success: true, data: response.data };
    } else {
      return { success: false, error: extractApiError(response, 'Failed to stop session') };
    }
  } catch (error) {
    console.error('Stop session error:', error);
    return { success: false, error: error.message };
  }
});

// Leaderboard for the "Test submitted" popup. Separate from the submit call on
// purpose: submit queues the real marks, so a failure here must never look
// like a failed submission (which would prompt a re-submit).
ipcMain.handle('api:clickerLeaderboard', async (event, sessionId, body = {}) => {
  const store = getStore();
  const token = store.accessToken;
  const refreshToken = store.refreshToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const headers = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (refreshToken) {
      headers['Refresh-Token'] = `Bearer ${refreshToken}`;
    }

    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/sessions/${sessionId}/leaderboard/`,
      {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(body),
      },
      60000
    );

    if (response.ok) {
      return { success: true, data: response.data };
    }
    return { success: false, error: extractApiError(response, 'Failed to load leaderboard') };
  } catch (error) {
    console.error('Leaderboard error:', error);
    return { success: false, error: error.message };
  }
});

// Move to next question in clicker session
ipcMain.handle('api:nextClickerQuestion', async (event, sessionId) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    console.log('Moving to next question for session:', sessionId);
    
    const response = await makeRequest(
      `${API_BASE_URL}onboarding/clicker/sessions/${sessionId}/next/`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok) {
      return { success: true, data: response.data };
    } else {
      console.error('Next question response:', response.status, response.data);
      return { success: false, error: extractApiError(response, 'Failed to move to next question') };
    }
  } catch (error) {
    console.error('Next question error:', error);
    return { success: false, error: error.message };
  }
});

// Get teacher details (for teacher_id and school_id)
ipcMain.handle('api:getTeacherDetails', async (event) => {
  const store = getStore();
  const token = store.accessToken;

  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }

  try {
    const response = await makeRequest(
      withSessionId(`${API_BASE_URL_TEACHER}teacherapis/teacher_details/`),
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    if (response.ok) {
      console.log('Teacher details API response:', JSON.stringify(response.data, null, 2));
      // Handle nested response structure (API might return {status: "success", data: {...}})
      let teacherData = response.data;
      if (response.data.status === 'success' && response.data.data) {
        teacherData = response.data.data;
      }
      return { success: true, data: teacherData };
    } else {
      return { success: false, error: response.data?.message || 'Failed to get teacher details' };
    }
  } catch (error) {
    console.error('Get teacher details error:', error);
    return { success: false, error: error.message };
  }
});

// Open external URL in default browser
ipcMain.handle('openExternalUrl', async (event, url) => {
  try {
    console.log('Opening external URL:', url);
    await shell.openExternal(url);
    return { success: true };
  } catch (error) {
    console.error('Error opening external URL:', error);
    return { success: false, error: error.message };
  }
});

// Report base URL for session page (renderer cannot access main process constants)
// The attendance roster, printed where it can be read: the terminal. Banners
// either side because the SDK chatters a line per clicker press around it.
ipcMain.handle('printAttendanceRoster', (event, payload = {}) => {
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  console.log('\n==================== ATTENDANCE ROSTER ====================');
  if (payload.summary) console.log(payload.summary);
  console.table(rows);
  console.log('=================== END ATTENDANCE ROSTER =================\n');
  return { success: true, count: rows.length };
});

ipcMain.handle('getReportBaseUrl', () => REPORT_BASE_URL);
ipcMain.handle('getDefaultSessionId', () => DEFAULT_SESSION_ID);

  // ============ Clicker (WebHID) ============
  // Replaces the sdk:* handlers that drove EasyTestSDK_x64.dll.
  const clicker = window.clickerHID;

  ipcMain.handle('sdk:isLoaded', async () => ({ loaded: clicker.isSupported() }));
  ipcMain.handle('sdk:connect', async () => clicker.connect({ prompt: true }));
  ipcMain.handle('sdk:disconnect', async () => clicker.disconnect());
  ipcMain.handle('sdk:startSession', async (event, settings = {}) => clicker.startVote(settings));
  ipcMain.handle('sdk:stopSession', async () => clicker.stopVote());
  ipcMain.handle('sdk:readParam', async () => ({ success: false, error: 'Not supported in the browser app' }));
  ipcMain.handle('sdk:writeParam', async () => ({ success: false, error: 'Not supported in the browser app' }));
  ipcMain.handle('sdk:getStatus', async () => clicker.status());

  // ============ The object the pages use ============
  // Same names as preload.js.
  window.electronAPI = {
    login: (username, password) => invoke('auth:login', { username, password }),
    logout: () => invoke('auth:logout'),
    getToken: () => invoke('auth:getToken'),
    getUser: () => invoke('auth:getUser'),

    fetchClasses: () => invoke('api:fetchClasses'),
    fetchStudents: (params) => invoke('api:fetchStudents', params),
    fetchChapters: (params) => invoke('api:fetchChapters', params),
    fetchChapterData: (params) => invoke('api:fetchChapterData', params),
    fetchAssignedPassages: (params) => invoke('api:fetchAssignedPassages', params),
    fetchQuestions: (params) => invoke('api:fetchQuestions', params),
    getTeacherDetails: () => invoke('api:getTeacherDetails'),

    fetchBaselineTests: (params) => invoke('api:fetchBaselineTests', params),
    fetchBaselineQuestions: (params) => invoke('api:fetchBaselineQuestions', params),
    fetchBaselineAssignees: (params) => invoke('api:fetchBaselineAssignees', params),
    fetchRevisionTests: (params) => invoke('api:fetchRevisionTests', params),
    fetchRevisionAssignees: (params) => invoke('api:fetchRevisionAssignees', params),
    fetchRevisionQuestions: (params) => invoke('api:fetchRevisionQuestions', params),

    fetchClickerMappings: (params) => invoke('api:fetchClickerMappings', params),
    fetchAllClickerMappings: (params) => invoke('api:fetchAllClickerMappings', params),
    assignClicker: (data) => invoke('api:assignClicker', data),
    bulkAssignClickers: (data) => invoke('api:bulkAssignClickers', data),
    unassignClickers: (data) => invoke('api:unassignClickers', data),
    unassignClicker: (mappingId) => invoke('api:unassignClicker', mappingId),

    checkClickerConnection: () => invoke('api:checkClickerConnection'),
    initializeClickerSDK: (data) => invoke('api:initializeClickerSDK', data),
    connectClickerBaseStation: (data) => invoke('api:connectClickerBaseStation', data),

    createClickerSession: (sessionData) => invoke('api:createClickerSession', sessionData),
    stopClickerSession: (sessionId, body) => invoke('api:stopClickerSession', sessionId, body),
    clickerLeaderboard: (sessionId, body) => invoke('api:clickerLeaderboard', sessionId, body),
    nextClickerQuestion: (sessionId) => invoke('api:nextClickerQuestion', sessionId),
    goto: (page) => invoke('nav:goto', page),
    openExternalUrl: (url) => invoke('openExternalUrl', url),
    printAttendanceRoster: (payload) => invoke('printAttendanceRoster', payload),
    getReportBaseUrl: () => invoke('getReportBaseUrl'),
    getDefaultSessionId: () => invoke('getDefaultSessionId'),

    isSDKLoaded: () => invoke('sdk:isLoaded'),
    connectClicker: (mode) => invoke('sdk:connect', mode),
    disconnectClicker: (baseId) => invoke('sdk:disconnect', baseId),
    startSession: (settings) => invoke('sdk:startSession', settings),
    stopSession: (baseId) => invoke('sdk:stopSession', baseId),
    readParam: (baseId, paramType) => invoke('sdk:readParam', { baseId, paramType }),
    writeParam: (baseId, paramType, value) => invoke('sdk:writeParam', { baseId, paramType, value }),
    getSDKStatus: () => invoke('sdk:getStatus'),

    onClickerResponse: (callback) => clicker.on('key', callback),
    onConnectEvent: (callback) => clicker.on('connect', callback),
    onVoteEvent: (callback) => clicker.on('vote', callback),
    // The browser SDK reads no hardware parameters, so this never fires.
    onHDParamEvent: () => {},

    removeClickerListener: () => clicker.off('key'),
    removeConnectListener: () => clicker.off('connect'),
    removeVoteListener: () => clicker.off('vote'),
    removeAllSDKListeners: () => { clicker.off('key'); clicker.off('connect'); clicker.off('vote'); },
  };
})();
