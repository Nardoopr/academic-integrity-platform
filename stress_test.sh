#!/bin/bash
# Mini stress test for Academic Integrity Platform
BASE="http://localhost:8080"
PASS_COUNT=0
FAIL_COUNT=0
TOTAL=0
START=$(date +%s%N)

log_result() {
  TOTAL=$((TOTAL + 1))
  if [ "$1" = "PASS" ]; then
    PASS_COUNT=$((PASS_COUNT + 1))
    echo "  [PASS] $2 ($3)"
  else
    FAIL_COUNT=$((FAIL_COUNT + 1))
    echo "  [FAIL] $2 ($3)"
  fi
}

echo "============================================="
echo "  MINI STRESS TEST - Academic Integrity Platform"
echo "============================================="
echo ""

# ---------- 1. PUBLIC PAGES ----------
echo "--- 1. Public Pages (no auth) ---"
for page in "/" "/login" "/register"; do
  t1=$(date +%s%N)
  code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE$page" -L --max-redirs 3)
  t2=$(date +%s%N)
  ms=$(( (t2 - t1) / 1000000 ))
  if [ "$code" = "200" ]; then
    log_result "PASS" "GET $page" "${ms}ms HTTP $code"
  else
    log_result "FAIL" "GET $page" "${ms}ms HTTP $code"
  fi
done

# ---------- 2. LOGIN + SESSION ----------
echo ""
echo "--- 2. Authentication (login as student, teacher, admin) ---"

do_login() {
  local email="$1"
  local pass="$2"
  local label="$3"
  local cookie_jar="/tmp/stress_${label}.cookies"

  # Get CSRF token
  csrf=$(curl -s -c "$cookie_jar" "$BASE/login" | grep '_csrf' | sed 's/.*value="\([^"]*\)".*/\1/' 2>/dev/null)

  t1=$(date +%s%N)
  code=$(curl -s -o /dev/null -w "%{http_code}" -b "$cookie_jar" -c "$cookie_jar" \
    -X POST "$BASE/login" \
    -d "username=$email&password=$pass&_csrf=$csrf")
  t2=$(date +%s%N)
  ms=$(( (t2 - t1) / 1000000 ))

  if [ "$code" = "302" ]; then
    # Follow redirect to set new session
    curl -s -o /dev/null -b "$cookie_jar" -c "$cookie_jar" "$BASE/${label}/dashboard" >/dev/null 2>&1
    if [ "$label" = "admin" ]; then
      curl -s -o /dev/null -b "$cookie_jar" -c "$cookie_jar" "$BASE/admin/dashboard" >/dev/null 2>&1
    fi
    log_result "PASS" "LOGIN $label ($email)" "${ms}ms -> redirect"
  elif [ "$code" = "200" ]; then
    log_result "PASS" "LOGIN $label ($email)" "${ms}ms"
  else
    log_result "FAIL" "LOGIN $label ($email)" "${ms}ms HTTP $code"
  fi
}

do_login "student@test.com" "student123" "student"
do_login "teacher@test.com" "teacher123" "teacher"
do_login "admin@platform.com" "admin123" "admin"

# ---------- 3. DASHBOARD PAGES ----------
echo ""
echo "--- 3. Dashboard Pages (authenticated) ---"

check_page() {
  local url="$1"
  local jar="$2"
  local label="$3"
  t1=$(date +%s%N)
  code=$(curl -s -o /dev/null -w "%{http_code}" -b "$jar" "$BASE$url")
  t2=$(date +%s%N)
  ms=$(( (t2 - t1) / 1000000 ))
  if [ "$code" = "200" ]; then
    log_result "PASS" "$label GET $url" "${ms}ms"
  else
    log_result "FAIL" "$label GET $url" "${ms}ms HTTP $code"
  fi
}

check_page "/student/dashboard" "/tmp/stress_student.cookies" "Student"
check_page "/student/profile" "/tmp/stress_student.cookies" "Student"
check_page "/teacher/dashboard" "/tmp/stress_teacher.cookies" "Teacher"
check_page "/teacher/profile" "/tmp/stress_teacher.cookies" "Teacher"
check_page "/admin/dashboard" "/tmp/stress_admin.cookies" "Admin"

# ---------- 4. CONCURRENT DASHBOARD REQUESTS ----------
echo ""
echo "--- 4. Concurrent Requests (10 parallel dashboard loads) ---"
t1=$(date +%s%N)
pids=""
results_file="/tmp/stress_concurrent_results.txt"
> "$results_file"
for i in $(seq 1 10); do
  (
    code=$(curl -s -o /dev/null -w "%{http_code}" -b "/tmp/stress_student.cookies" "$BASE/student/dashboard")
    echo "$code" >> "$results_file"
  ) &
  pids="$pids $!"
done
for pid in $pids; do wait $pid; done
t2=$(date +%s%N)
ms=$(( (t2 - t1) / 1000000 ))
ok_count=$(grep -c "200" "$results_file" 2>/dev/null || echo 0)
log_result "$([ "$ok_count" -ge 8 ] && echo PASS || echo FAIL)" "10 concurrent GETs" "${ms}ms total, ${ok_count}/10 OK"

# ---------- 5. SUBMISSION WITH ML ANALYSIS ----------
echo ""
echo "--- 5. ML Analysis (submit essay + code) ---"

# Get assignment list to find an essay and code assignment
assignments_html=$(curl -s -b "/tmp/stress_student.cookies" "$BASE/student/dashboard")

# Find first assignment ID
assign_id=$(echo "$assignments_html" | grep -o '/student/submit/[0-9]*' | sed 's|/student/submit/||' | head -1)

if [ -n "$assign_id" ]; then
  # Login again to get fresh session for submission
  SUBMIT_JAR="/tmp/stress_submit.cookies"
  rm -f "$SUBMIT_JAR"
  csrf_login=$(curl -s -c "$SUBMIT_JAR" "$BASE/login" | grep '_csrf' | sed 's/.*value="\([^"]*\)".*/\1/')
  curl -s -o /dev/null -b "$SUBMIT_JAR" -c "$SUBMIT_JAR" -X POST "$BASE/login" \
    -d "username=student@test.com&password=student123&_csrf=$csrf_login"
  # Find an assignment that returns 200 (not already submitted)
  for try_id in $assign_id $(echo "$assignments_html" | grep -o '/student/submit/[0-9]*' | sed 's|/student/submit/||' | sort -u); do
    try_code=$(curl -s -o /dev/null -w "%{http_code}" -b "$SUBMIT_JAR" "$BASE/student/submit/$try_id" -L --max-redirs 0)
    if [ "$try_code" = "200" ]; then
      assign_id=$try_id
      break
    fi
  done
  # Now get the submit page with fresh CSRF
  submit_page=$(curl -s -b "$SUBMIT_JAR" -c "$SUBMIT_JAR" "$BASE/student/submit/$assign_id")
  csrf=$(echo "$submit_page" | grep '_csrf' | sed 's/.*value="\([^"]*\)".*/\1/')

  ESSAY_TEXT="Artificial intelligence has become a transformative force in modern education, fundamentally altering how students learn and how educators teach. The integration of AI tools in academic settings raises important questions about academic integrity and the nature of original work. This essay explores the implications of AI-generated content in higher education, examining both the opportunities and challenges that arise when students have access to powerful language models. The development of large language models like GPT-4 and Claude has made it possible to generate sophisticated text that can be difficult to distinguish from human writing. This capability poses significant challenges for educational institutions that rely on written assignments as a primary assessment method."

  CODE_TEXT="def fibonacci(n):\n    if n <= 0:\n        return []\n    elif n == 1:\n        return [0]\n    elif n == 2:\n        return [0, 1]\n    fib = [0, 1]\n    for i in range(2, n):\n        fib.append(fib[i-1] + fib[i-2])\n    return fib\n\ndef is_prime(num):\n    if num < 2:\n        return False\n    for i in range(2, int(num**0.5) + 1):\n        if num % i == 0:\n            return False\n    return True\n\nresult = fibonacci(20)\nprimes = [x for x in result if is_prime(x)]"

  # Submit essay/code
  t1=$(date +%s%N)
  code=$(curl -s -o /tmp/stress_submit_response.html -w "%{http_code}" \
    -b "$SUBMIT_JAR" -c "$SUBMIT_JAR" \
    -X POST "$BASE/student/submit/$assign_id" \
    --data-urlencode "content=$ESSAY_TEXT" \
    --data-urlencode "_csrf=$csrf")
  t2=$(date +%s%N)
  ms=$(( (t2 - t1) / 1000000 ))

  if [ "$code" = "302" ] || [ "$code" = "200" ]; then
    log_result "PASS" "SUBMIT assignment #$assign_id + ML analysis" "${ms}ms HTTP $code"
  else
    log_result "FAIL" "SUBMIT assignment #$assign_id" "${ms}ms HTTP $code"
  fi
else
  echo "  [SKIP] No assignments found for student"
fi

# ---------- 6. RAPID-FIRE REQUESTS ----------
echo ""
echo "--- 6. Rapid-Fire Test (50 sequential requests) ---"
t1=$(date +%s%N)
ok=0
fail=0
for i in $(seq 1 50); do
  code=$(curl -s -o /dev/null -w "%{http_code}" -b "/tmp/stress_student.cookies" "$BASE/student/dashboard")
  if [ "$code" = "200" ]; then
    ok=$((ok + 1))
  else
    fail=$((fail + 1))
  fi
done
t2=$(date +%s%N)
ms=$(( (t2 - t1) / 1000000 ))
avg=$((ms / 50))
log_result "$([ "$ok" -ge 48 ] && echo PASS || echo FAIL)" "50 rapid-fire GETs" "${ms}ms total, avg ${avg}ms, ${ok}/50 OK"

# ---------- 7. CONCURRENT ML SUBMISSIONS ----------
echo ""
echo "--- 7. Concurrent ML Submissions (5 parallel) ---"
if [ -n "$assign_id" ]; then
  t1=$(date +%s%N)
  results_ml="/tmp/stress_ml_results.txt"
  > "$results_ml"
  pids=""
  for i in $(seq 1 5); do
    (
      local_jar="/tmp/stress_ml_${i}.cookies"
      cp /tmp/stress_student.cookies "$local_jar" 2>/dev/null
      csrf2=$(curl -s -b "$local_jar" -c "$local_jar" "$BASE/student/submit/$assign_id" | grep '_csrf' | sed 's/.*value="\([^"]*\)".*/\1/')
      c=$(curl -s -o /dev/null -w "%{http_code}" \
        -b "$local_jar" -c "$local_jar" \
        -X POST "$BASE/student/submit/$assign_id" \
        --data-urlencode "content=This is test submission number $i for stress testing the platform with enough text to pass validation checks and trigger ML analysis on the backend system which requires at least fifty characters of content to be analyzed properly by the AI detection engine" \
        -d "_csrf=$csrf2")
      echo "$c" >> "$results_ml"
      rm -f "$local_jar"
    ) &
    pids="$pids $!"
  done
  for pid in $pids; do wait $pid; done
  t2=$(date +%s%N)
  ms=$(( (t2 - t1) / 1000000 ))
  ok_ml=$(grep -cE "200|302" "$results_ml" 2>/dev/null)
  ok_ml=${ok_ml:-0}
  log_result "$([ "$ok_ml" -ge 3 ] && echo PASS || echo FAIL)" "5 concurrent ML submissions" "${ms}ms total, ${ok_ml}/5 OK"
else
  echo "  [SKIP] No assignments available"
fi

# ---------- 8. AUTHORIZATION CHECK ----------
echo ""
echo "--- 8. Security Tests (unauthorized access) ---"
# Student trying to access teacher pages
code=$(curl -s -o /dev/null -w "%{http_code}" -b "/tmp/stress_student.cookies" "$BASE/teacher/dashboard")
if [ "$code" = "403" ] || [ "$code" = "302" ]; then
  log_result "PASS" "Student -> /teacher/dashboard blocked" "HTTP $code"
else
  log_result "FAIL" "Student -> /teacher/dashboard NOT blocked" "HTTP $code"
fi

# Student trying to access admin pages
code=$(curl -s -o /dev/null -w "%{http_code}" -b "/tmp/stress_student.cookies" "$BASE/admin/dashboard")
if [ "$code" = "403" ] || [ "$code" = "302" ]; then
  log_result "PASS" "Student -> /admin/dashboard blocked" "HTTP $code"
else
  log_result "FAIL" "Student -> /admin/dashboard NOT blocked" "HTTP $code"
fi

# Unauthenticated trying to access student pages
code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/student/dashboard")
if [ "$code" = "302" ] || [ "$code" = "403" ]; then
  log_result "PASS" "Unauth -> /student/dashboard blocked" "HTTP $code"
else
  log_result "FAIL" "Unauth -> /student/dashboard NOT blocked" "HTTP $code"
fi

# ---------- SUMMARY ----------
END=$(date +%s%N)
TOTAL_MS=$(( (END - START) / 1000000 ))

echo ""
echo "============================================="
echo "  RESULTS SUMMARY"
echo "============================================="
echo "  Total tests:  $TOTAL"
echo "  Passed:       $PASS_COUNT"
echo "  Failed:       $FAIL_COUNT"
echo "  Total time:   ${TOTAL_MS}ms"
echo "  Success rate: $(( PASS_COUNT * 100 / TOTAL ))%"
echo "============================================="

# Cleanup
rm -f /tmp/stress_*.cookies /tmp/stress_*.txt /tmp/stress_submit_response.html 2>/dev/null
