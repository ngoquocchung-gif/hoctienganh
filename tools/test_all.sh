#!/usr/bin/env bash
# Bộ test nhanh của dự án (không cần mạng, không cần Gemini key, không cần thiết bị).
#   bash tools/test_all.sh            (hoặc: npm test)
# Thoát mã khác 0 nếu có bất kỳ bước nào lỗi. Test trình duyệt (tools/e2e*.py, webcheck.py) cần Playwright
# nên chạy riêng; đặt RUN_PYODIDE_TESTS=0 để bỏ test Pyodide trong Node (chậm hơn, ~10 s).
set -u
cd "$(dirname "$0")/.."
FAIL=0
step() { echo; echo "=== $1"; }
run() { if "$@"; then echo "--- OK: $*"; else echo "--- LỖI: $*"; FAIL=1; fi; }

step "py_compile bot/**/*.py + pyshims/**/*.py + tools/*.py"
PYFILES=$(find bot pyshims tools -name '*.py' -not -path '*/__pycache__/*' | sort)
if python3 - $PYFILES <<'EOF'
import py_compile, sys, os, tempfile
bad = 0
tmp = tempfile.mkdtemp()
for i, f in enumerate(sys.argv[1:]):
    try:
        py_compile.compile(f, cfile=os.path.join(tmp, f'{i}.pyc'), doraise=True)
    except py_compile.PyCompileError as e:
        bad += 1
        print(e.msg)
print(f'{len(sys.argv) - 1} file Python, {bad} lỗi cú pháp')
sys.exit(1 if bad else 0)
EOF
then echo "--- OK: py_compile"; else echo "--- LỖI: py_compile"; FAIL=1; fi

step "node --check src/*.js + bot/webapp/**/*.js + tools/*.js"
JSBAD=0; JSN=0
while IFS= read -r f; do
  JSN=$((JSN + 1))
  if ! node --check "$f" 2>/tmp/eat_nodecheck.txt; then echo "Lỗi cú pháp: $f"; cat /tmp/eat_nodecheck.txt; JSBAD=1; fi
done < <(find src bot/webapp tools -name '*.js' -not -path '*/node_modules/*' | sort)
echo "$JSN file JS"
if [ "$JSBAD" = 0 ]; then echo "--- OK: node --check"; else echo "--- LỖI: node --check"; FAIL=1; fi

step "test_runtime_py";            run python3 tools/test_runtime_py.py
step "test_models";                run python3 tools/test_models.py
step "test_live_webapp_audio";     run python3 tools/test_live_webapp_audio.py
step "test_lesson_single_audio";   run python3 tools/test_lesson_single_audio.py
step "test_single_audio";          run node tools/test_single_audio.js
# Test thêm theo từng giai đoạn nâng cấp (xem UPGRADE_LOG.md)
step "test_model_registry (GĐ3)";  run python3 tools/test_model_registry.py
step "test_rpc_timeout (GĐ2)";      run node tools/test_rpc_timeout.mjs
step "test_quota (GĐ6)";            run python3 tools/test_quota.py
step "test_backup_pack (GĐ2)";      run node tools/test_backup_pack.mjs
step "test_security (GĐ8)";        run node tools/test_security.mjs
step "test_ux (GĐ9)";              run node tools/test_ux.mjs
step "test_packaging (GĐ10)";      run python3 tools/test_packaging.py
step "test_teacher_grammar (ngữ pháp A1–C2 + trình độ Live)"; run python3 tools/test_teacher_grammar.py
step "test_live_interpreter (Phiên dịch Live: model, chống vọng)"; run node tools/test_live_interpreter.mjs
step "test_pro_worker (máy chủ đếm lượt PRO, chống lách)"; run node --no-warnings tools/test_pro_worker.mjs
step "test_live_wakelock (buổi Live giữ màn hình sáng)"; run node tools/test_live_wakelock.mjs
step "test_learning_hub (AI Learning Brain: event, ôn tập tổng hợp, kế hoạch hôm nay)"; run python3 tools/test_learning_hub.py
step "test_teacher_persona (Cô Lily / Thầy Leo + giọng đọc Live)"; run python3 tools/test_teacher_persona.py
step "test_practice_web (đợt 24: API trang Luyện nói / nghe / viết / Kiểm tra)"; run python3 tools/test_practice_web.py
if [ "${RUN_PYODIDE_TESTS:-1}" != "0" ]; then
  step "test_pyodide (runtime thật trong Pyodide/Node)"; run node tools/test_pyodide.mjs
fi

echo
if [ "$FAIL" = 0 ]; then echo "✅ test_all: tất cả đều đạt"; else echo "❌ test_all: có bước lỗi"; fi
exit $FAIL
