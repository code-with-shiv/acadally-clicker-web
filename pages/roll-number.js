// ============================================================================
// Student roll number
//
// The designs (Assign Devices, Live Responses) label students by "Roll No.".
// There is still no roll number on the student record itself — `teacherapis/
// class/students/` projects `app_student` down to student_id / student_name /
// user_id only (leap-teacherapis/app/utils/reports_helper.py). What exists is
// the optional `roll_no` column on the student onboarding CSV, which is stored
// on the clicker device mapping and comes back from `onboarding/clicker/
// devices/`. `assign-device.js` stitches it onto each student as `rollNo`
// before storing them, and `session.js` re-stitches from the same endpoint on
// load, so every screen reads it off the student it already has.
//
// A student onboarded without a roll number — or in a class whose school has
// clickers switched off — still has none, and every screen shows a dash for
// them. Neither their student id nor the clicker they are holding is printed
// under "Roll No.": a number in that slot reads as the student's own, and
// neither of those is.
//
// This is the ONLY spot that decides what a roll number is, and what stands in
// when there isn't one.
// ============================================================================
(function () {
  // The roll number a student actually carries, or null if they have none.
  // Callers that have another candidate to weigh it against — the leaderboard
  // sends its own `roll_number` — ask for this first and fall back themselves.
  window.studentRealRollNumber = function studentRealRollNumber(student) {
    if (!student) return null;
    const real = student.rollNo ?? student.roll_no ?? student.rollNumber;
    if (real !== undefined && real !== null && real !== '') return real;
    return null;
  };

  // What a screen shows under "Roll No.": the real number, or a dash. Never
  // the student id and never the clicker number — a number in that slot is
  // read as the student's own, and the clicker is the class's to hand around,
  // so it would change under them on every swap.
  window.studentRollNumberOrDash = function studentRollNumberOrDash(student) {
    const real = window.studentRealRollNumber(student);
    return real !== null ? real : '—';
  };
})();
