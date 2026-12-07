import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, toast, norm, askConfirm, askText } from './util.js';
import { modeTabs } from './reverse.js';
import { feedback } from './recall.js';

const TEMPLATES = {
  home: { name: 'Ngôi nhà của tôi', rooms: [['Cửa chính', ['tay nắm cửa', 'thảm chùi chân', 'chuông cửa']], ['Phòng khách', ['ghế sofa', 'tivi', 'bàn trà', 'cửa sổ']],
    ['Nhà bếp', ['tủ lạnh', 'bếp ga', 'bồn rửa', 'lò vi sóng']], ['Phòng ngủ', ['giường', 'tủ quần áo', 'đèn ngủ']], ['Phòng tắm', ['gương', 'vòi sen', 'bàn chải']]] },
  school: { name: 'Trường học', rooms: [['Cổng trường', ['bảng tên', 'bảo vệ']], ['Lớp học', ['bảng đen', 'bàn giáo viên', 'cửa sổ']], ['Thư viện', ['kệ sách', 'máy tính']], ['Sân trường', ['cột cờ', 'ghế đá']]] },
  street: { name: 'Con đường đi làm', rooms: [['Đầu ngõ', ['quán cà phê', 'cột điện']], ['Ngã tư', ['đèn giao thông', 'vạch kẻ đường']], ['Công viên', ['đài phun nước', 'ghế đá']], ['Công ty', ['thang máy', 'bàn làm việc']]] },
};
const ACTIONS = ['đang phát sáng rực rỡ', 'đột nhiên biết nói', 'to gấp mười lần bình thường', 'đang nhảy múa', 'phủ đầy băng tuyết', 'đang hát thật to', 'biến thành màu tím', 'đang rơi xuống chậm rãi'];
const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function fromTemplate(key) {
  const t = TEMPLATES[key];
  return { id: uid(), name: t.name, rooms: t.rooms.map(([name, objs]) => ({ name, loci: objs.map((o) => ({ object: o, action: '', word_id: null })) })) };
}

export async function renderPalace(view, params = {}, go) {
  const palaces = Store.state.palaces;
  const cur = palaces.find((p) => p.id === params.p);
  if (cur && params.walk) return walk(view, cur, go);
  if (cur) return edit(view, JSON.parse(JSON.stringify(cur)), go);
  clear(view).append(modeTabs('palace'),
    h('div', { class: 'card' }, h('h2', {}, '🏛️ Memory Palace – cung điện trí nhớ'),
      h('p', { class: 'small muted' }, 'Gắn mỗi từ vào một đồ vật quen thuộc trong một không gian bạn biết rõ, kèm một hình ảnh/hành động lạ để dễ nhớ. Khi ôn, bạn “đi” qua từng phòng theo thứ tự và nhớ lại từ ở mỗi vị trí.'),
      h('div', { class: 'row' }, ...Object.entries(TEMPLATES).map(([k, t]) => h('button', { class: 'btn', onclick: async () => {
        try { const p = await Store.savePalace(fromTemplate(k)); go(`#/palace?p=${p.id}`); } catch (e) { toast(e.message); }
      } }, `➕ ${t.name}`)), h('button', { class: 'btn', onclick: async () => {
        const name = await askText('Tên không gian', 'Ví dụ: Quê nội', 'Tạo'); if (!name) return;
        try { const p = await Store.savePalace({ id: uid(), name: name.slice(0, 60), rooms: [{ name: 'Phòng 1', loci: [] }] }); go(`#/palace?p=${p.id}`); } catch (e) { toast(e.message); }
      } }, '➕ Tự tạo'))),
    h('div', { class: 'grid g2', style: { marginTop: '12px' } }, ...(palaces.length ? palaces.map((p) => {
      const n = p.rooms.reduce((a, r) => a + r.loci.filter((l) => l.word_id).length, 0);
      return h('div', { class: 'card' }, h('h3', {}, `🏛️ ${p.name}`), h('p', { class: 'small muted' }, `${p.rooms.length} phòng · ${n} từ đã gắn`),
        h('div', { class: 'row' }, h('a', { class: 'btn', href: `#/palace?p=${p.id}` }, '✏️ Sắp xếp'), n ? h('a', { class: 'btn pri', href: `#/palace?p=${p.id}&walk=1` }, '🚶 Đi hành trình nhớ lại') : null,
          h('button', { class: 'btn sm', onclick: async () => { if (await askConfirm(`Xoá “${p.name}”?`)) { await Store.deletePalace(p.id); go('#/palace'); } } }, '🗑')));
    }) : [h('div', { class: 'card muted' }, 'Chưa có cung điện nào. Chọn một mẫu ở trên để bắt đầu.')])));
}

function edit(view, p, go) {
  const learned = Object.values(Store.state.progress).filter((r) => r.reviews).map((r) => Vocab.byId.get(r.word_id)).filter(Boolean);
  const used = new Set(p.rooms.flatMap((r) => r.loci.map((l) => l.word_id)).filter(Boolean));
  const save = async (msg = 'Đã lưu') => { try { const s = await Store.savePalace(p); Object.assign(p, s); toast(msg); } catch (e) { toast(e.message); } };
  const wordPicker = (locus, onPick) => {
    const inp = h('input', { type: 'search', placeholder: 'Gõ từ tiếng Anh…', list: 'pl-words', style: { width: '150px' } });
    inp.addEventListener('change', () => { const hit = Vocab.index.find((w) => w.word.toLowerCase() === inp.value.trim().toLowerCase()); if (hit) onPick(hit.id); else toast('Không có từ này trong bộ 6000 từ'); });
    return inp;
  };
  const data = h('datalist', { id: 'pl-words' }, ...(learned.length ? learned : Vocab.index.slice(0, 400)).map((w) => h('option', { value: w.word })));
  const rooms = h('div', { class: 'col' });
  const draw = () => {
    clear(rooms);
    p.rooms.forEach((room, ri) => {
      const box = h('div', { class: 'card' }, h('div', { class: 'row between' }, h('input', { type: 'text', value: room.name, onchange: (e) => { room.name = e.target.value.slice(0, 40); } }),
        h('div', { class: 'row' }, ri > 0 ? h('button', { class: 'btn sm', title: 'Lên', onclick: () => { [p.rooms[ri - 1], p.rooms[ri]] = [p.rooms[ri], p.rooms[ri - 1]]; draw(); } }, '↑') : null,
          h('button', { class: 'btn sm', onclick: () => { if (room.loci.length >= 20) return toast('Tối đa 20 vị trí mỗi phòng'); room.loci.push({ object: 'đồ vật mới', action: '', word_id: null }); draw(); } }, '➕ Vị trí'),
          p.rooms.length > 1 ? h('button', { class: 'btn sm', onclick: () => { p.rooms.splice(ri, 1); draw(); } }, '🗑') : null)));
      room.loci.forEach((l, li) => {
        const w = l.word_id ? Vocab.byId.get(l.word_id) : null;
        box.append(h('div', { class: 'item' }, h('span', { class: 'tiny muted' }, `${li + 1}.`),
          h('input', { type: 'text', value: l.object, style: { width: '130px' }, onchange: (e) => { l.object = e.target.value.slice(0, 60); } }),
          w ? h('span', { class: 'chip', style: { background: 'var(--brand)', color: '#fff' } }, `${w.word} · ${w.meaning_vi}`, h('button', { class: 'btn sm', onclick: () => { l.word_id = null; draw(); } }, '×'))
            : wordPicker(l, (id) => { l.word_id = id; if (!l.action) l.action = `${l.object} ${ACTIONS[Math.floor(Math.random() * ACTIONS.length)]}`; draw(); }),
          h('input', { type: 'text', value: l.action, placeholder: 'Hình ảnh tưởng tượng…', style: { flex: 1, minWidth: '140px' }, onchange: (e) => { l.action = e.target.value.slice(0, 120); } })));
      });
      rooms.append(box);
    });
  };
  draw();
  const auto = h('button', { class: 'btn', onclick: () => {
    const pool = learned.filter((w) => !used.has(w.id));
    let k = 0;
    for (const r of p.rooms) for (const l of r.loci) if (!l.word_id && pool[k]) { l.word_id = pool[k++].id; l.action = `${l.object} ${ACTIONS[k % ACTIONS.length]}`; }
    draw(); toast(k ? `Đã gắn ${k} từ đã học vào các vị trí trống` : 'Không còn từ đã học để gắn');
  } }, '✨ Gắn tự động các từ đã học');
  clear(view).append(modeTabs('palace'), data,
    h('div', { class: 'card' }, h('div', { class: 'row between' }, h('input', { type: 'text', value: p.name, style: { fontSize: '18px', fontWeight: 700 }, onchange: (e) => { p.name = e.target.value.slice(0, 60); } }),
      h('div', { class: 'row' }, auto, h('button', { class: 'btn', onclick: () => { if (p.rooms.length >= 12) return toast('Tối đa 12 phòng'); p.rooms.push({ name: `Phòng ${p.rooms.length + 1}`, loci: [] }); draw(); } }, '➕ Phòng'),
        h('button', { class: 'btn pri', onclick: () => save() }, '💾 Lưu'), h('button', { class: 'btn', onclick: async () => { await save(); go(`#/palace?p=${p.id}&walk=1`); } }, '🚶 Đi hành trình'), h('a', { class: 'btn', href: '#/palace' }, '←'))),
      h('p', { class: 'small muted' }, 'Mẹo: hình ảnh càng lạ, càng có chuyển động và cảm xúc thì càng dễ nhớ. Thứ tự phòng chính là thứ tự hành trình.')), rooms);
}

function walk(view, p, go) {
  const stops = p.rooms.flatMap((r) => r.loci.filter((l) => l.word_id).map((l) => ({ room: r.name, ...l })));
  let i = 0, ok = 0;
  const box = h('div', { class: 'card' });
  clear(view).append(modeTabs('palace'), h('div', { class: 'card' }, h('h2', {}, `🚶 Hành trình: ${p.name}`), h('p', { class: 'small muted' }, 'Nhắm mắt hình dung bạn đang đi qua từng phòng. Ở mỗi vị trí, nhớ lại từ tiếng Anh đã gắn rồi gõ ra.')), box);
  const show = async () => {
    if (i >= stops.length) { clear(box).append(h('h3', {}, `Hoàn thành: ${ok}/${stops.length}`), h('div', { class: 'row' }, h('a', { class: 'btn pri', href: `#/palace?p=${p.id}&walk=1&r=${Date.now()}` }, 'Đi lại'), h('a', { class: 'btn', href: `#/palace?p=${p.id}` }, 'Sửa cung điện'))); return; }
    const s = stops[i];
    const w = await Vocab.word(s.word_id);
    const t0 = performance.now();
    const inp = h('input', { type: 'text', placeholder: 'Từ tiếng Anh ở vị trí này…', autocomplete: 'off', autocapitalize: 'off', style: { fontSize: '18px', width: '100%' } });
    const out = h('div');
    let done = false, hints = 0;
    const submit = async () => {
      if (done || !inp.value.trim()) return; done = true;
      const good = norm(inp.value).trim() === norm(w.word);
      if (good) ok++;
      await Store.attempt([{ word_id: w.id, activity: 'palace_recall', correct: good, rt_ms: performance.now() - t0, hint: hints, answer: inp.value.trim(), expected: w.word }]);
      out.append(feedback(w, good, { answer: inp.value.trim(), hintsUsed: hints }), h('button', { class: 'btn pri', style: { marginTop: '8px' }, onclick: () => { i++; show(); } }, 'Đi tiếp →'));
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    clear(box).append(h('div', { class: 'muted small' }, `Vị trí ${i + 1}/${stops.length}`), h('h3', {}, `🚪 ${s.room} › ${s.object}`), h('p', { style: { fontSize: '18px' } }, `🎬 ${s.action || 'Hãy hình dung đồ vật này thật rõ.'}`),
      h('div', { class: 'row' }, inp, h('button', { class: 'btn pri', onclick: submit }, 'Kiểm tra')),
      h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: (e) => { hints++; e.currentTarget.textContent = hints === 1 ? `Nghĩa: ${w.meaning_vi}` : `Chữ đầu: ${w.word[0]}`; if (hints >= 2) e.currentTarget.disabled = true; } }, '💡 Gợi ý'), h('button', { class: 'btn sm', onclick: () => { hints = 3; Pron.speak(w.word); } }, '🔊 Nghe')), out);
    inp.focus();
  };
  show();
}
