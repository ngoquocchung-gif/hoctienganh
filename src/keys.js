'use strict';
(function () {
  const ACTIVE = 'english_coach_gemini_keys';
  const SAVED = 'english_coach_gemini_keys_saved';
  const LEGACY = 'english_coach_gemini_key';
  const subs = new Set();

  const tidy = (list) => [...new Set((Array.isArray(list) ? list : []).filter((k) => typeof k === 'string').map((k) => k.trim()).filter(Boolean))];
  function read(name) { try { return tidy(JSON.parse(localStorage.getItem(name) || '[]')); } catch (_) { return []; } }
  function put(name, list) {
    const text = JSON.stringify(list);
    try { if (localStorage.getItem(name) !== text) localStorage.setItem(name, text); } catch (_) {}
  }
  function write(saved, active) {
    put(SAVED, saved);
    put(ACTIVE, active ? [active] : []);
  }

  function state() {
    const current = read(ACTIVE);
    let legacy = ''; try { legacy = (localStorage.getItem(LEGACY) || '').trim(); } catch (_) {}
    const known = tidy([...read(SAVED), ...current, legacy]);
    const active = current[0] || legacy || known[0] || '';
    write(known, active);
    if (legacy) { try { localStorage.removeItem(LEGACY); } catch (_) {} }
    return { saved: known, active };
  }
  function commit(saved, active) {
    const list = tidy(saved);
    write(list, list.includes(active) ? active : (list[0] || ''));
    subs.forEach((fn) => { try { fn(); } catch (e) { console.warn('[keys]', e); } });
  }

  window.AppKeys = {
    active: () => state().active,
    saved: () => state().saved,
    use(key) { const s = state(); if (s.saved.includes(key) && key !== s.active) commit(s.saved, key); },
    add(keys, active) { const s = state(); commit([...s.saved, ...tidy(keys)], active || s.active); },
    remove(key) { const s = state(); commit(s.saved.filter((k) => k !== key), s.active); },
    clear() { commit([], ''); },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
})();
