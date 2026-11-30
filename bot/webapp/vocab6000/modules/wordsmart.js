import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { masteryFrom, STATES, STATE_VI, STATE_COLOR } from './engine.js';
import { REL_COLOR } from './semantic.js';
import { h, pct } from './util.js';

export async function smartWordCard(w) {
  const [vis, rel, contrast, pron] = await Promise.all([Vocab.visual(w.id), Vocab.relations(w.id), Vocab.contrastFor(w.id), Vocab.smart('pron')]);
  const m = masteryFrom(Store.state.events.filter((e) => e.word_id === w.id), Object.values(Store.state.progress).filter((p) => p.word_id === w.id))[w.id];
  const st = m ? m.state : 'NEW';
  const lvl = STATES.indexOf(st);
  const dim = (label, ok, n, extra) => h('div', { class: 'item' }, h('span', { class: 'grow' }, label), h('span', { class: 'small' }, n ? `${ok}/${n} đúng (${pct(ok, n)}%)` : 'chưa có'), extra || null);
  const stress = pron.stress[w.id];
  const ukus = pron.ukus[w.id] || [];
  const UKUS_VI = { rhotic: 'âm /r/ sau nguyên âm', lot: 'nguyên âm /ɒ/ ↔ /ɑː/', goat: '/əʊ/ ↔ /oʊ/', bath: '/ɑː/ ↔ /æ/', stress: 'vị trí trọng âm' };
  const groups = {};
  for (const r of rel) (groups[r.type] = groups[r.type] || []).push(r);
  return h('div', { class: 'card' }, h('h3', {}, 'F. Học thông minh'),
    h('div', { class: 'grid g2' },
      h('div', {},
        h('div', { class: 'small muted' }, 'Mức thành thạo (5 trạng thái)'),
        h('div', { class: 'row', style: { gap: '4px', margin: '4px 0' } }, ...STATES.slice(1).map((s, i) => h('span', { class: 'chip', style: i + 1 <= lvl ? { background: STATE_COLOR[s], color: '#fff', borderColor: STATE_COLOR[s] } : {} }, STATE_VI[s]))),
        h('div', { class: 'list' }, dim('Nhận biết (chọn nghĩa, nghe, đối chiếu)', m?.recog_ok || 0, m?.recog_n || 0), dim(`Tự nhớ lại (${m?.recall_days || 0} ngày khác nhau)`, m?.recall_ok || 0, m?.recall_n || 0),
          dim('Dùng trong câu', m?.prod_ok || 0, m?.prod_n || 0, h('a', { class: 'btn sm', href: `#/examples?w=${w.id}` }, '✍️')), dim('Dùng khi giao tiếp', m?.comm_ok || 0, m?.comm_n || 0, h('a', { class: 'btn sm', href: '#/chat' }, '🤖')),
          dim('Nghe', m?.listen_ok || 0, m?.listen_n || 0), dim('Phát âm', m?.pron_ok || 0, m?.pron_n || 0, h('a', { class: 'btn sm', href: `#/pronlab?tab=say&w=${w.id}` }, '🎙️'))),
        h('div', { class: 'row', style: { marginTop: '8px' } }, h('a', { class: 'btn sm pri', href: `#/recall?src=ids:${w.id}&n=5` }, '🧠 Tự nhớ lại'), h('a', { class: 'btn sm', href: `#/semantic?w=${w.id}` }, '🕸️ Mạng ngữ nghĩa'))),
      h('div', {},
        vis ? h('div', { class: 'row' }, h('span', { style: { fontSize: '44px' } }, vis.emoji), h('div', { class: 'small' }, vis.gesture_vi ? `🤸 Cử chỉ gợi nhớ: ${vis.gesture_vi}` : 'Hình minh họa trực tiếp cho nghĩa của từ.', h('div', { class: 'tiny muted' }, vis.basis === 'editorial' ? 'Biên soạn' : 'Theo tên chuẩn Unicode của emoji')))
          : h('div', { class: 'tiny muted' }, 'Từ này không có hình minh họa riêng (từ trừu tượng – hãy học qua ví dụ, tình huống và mạng ngữ nghĩa).'),
        stress ? h('div', { class: 'small', style: { marginTop: '6px' } }, `Trọng âm: âm tiết ${(stress.uk || stress.us)[1] + 1}/${(stress.uk || stress.us)[0]}${stress.uk && stress.us && stress.uk[1] !== stress.us[1] ? ` (Mỹ: âm tiết ${stress.us[1] + 1})` : ''}`) : null,
        ukus.length ? h('div', { class: 'small' }, `Khác biệt Anh–Mỹ: ${ukus.map((c) => UKUS_VI[c]).join(', ')}`) : null,
        contrast.length ? h('div', { class: 'small', style: { marginTop: '6px' } }, '⚖️ Dễ nhầm: ', ...contrast.map((l) => h('a', { class: 'chip', href: `#/contrast?l=${l.id}` }, l.title))) : null,
        Object.keys(groups).length ? h('div', { style: { marginTop: '6px' } }, ...Object.entries(groups).map(([k, arr]) => h('div', { class: 'small', style: { margin: '3px 0' } }, h('b', { style: { color: REL_COLOR[k] } }, `${arr[0].label}: `),
          ...arr.slice(0, 8).map((r) => h('a', { class: 'chip', href: `#/word/${r.target}`, title: r.evidence && !r.evidence.startsWith('lesson:') ? r.evidence : '' }, Vocab.byId.get(r.target).word))))) : h('div', { class: 'tiny muted' }, 'Chưa có liên kết ngữ nghĩa đã kiểm chứng.'))));
}
