'use strict';
(function (root) {
  const Lx = (k, v) => window.AppI18n.t(k, v);
  Lx.map = (o) => window.AppI18n.lazy(o);
  const AISTUDIO = 'https://aistudio.google.com/apikey';
  const CF_WORKERS_AI = 'https://dash.cloudflare.com/?to=/:account/ai/workers-ai';

  const SECTIONS = Lx.map([
    {
      id: 'key', ic: '🔑', c: '#d97706', t: '@@guide.sections.lay_api_key_mien_phi', s: '@@guide.sections.bat_buoc_de_gia_su_hoat',
      blocks: [
        { dyn: 'keystatus' },
        { p: '@@guide.sections.api_key_la_mot_ma_khoa' },
        { acts: [['@@guide.sections.mo_trang_lay_key', 'url:' + AISTUDIO], ['@@guide.sections.chep_dia_chi', 'copy:' + AISTUDIO]] },
        {
          steps: [
            { t: '@@guide.sections.mo_trang_lay_key_2', d: '@@guide.sections.bam_nut_mo_trang_lay_key' },
            { t: '@@guide.sections.dang_nhap_google', d: '@@guide.sections.chon_tai_khoan_gmail_cua_ban' },
            { t: '@@guide.sections.tao_key', d: '@@guide.sections.bam_create_api_key_tao_khoa', mock: 'aistudio' },
            { t: '@@guide.sections.sao_chep_key', d: '@@guide.sections.key_la_mot_chuoi_dai_khoang' },
            { t: '@@guide.sections.dan_key_vao_app', d: '@@guide.sections.bam_nut_quay_lai_cua_dien' },
          ],
        },
        { acts: [['@@app.key_sheet.get', 'keys']] },
        { tip: '@@guide.sections.them_duoc_nhieu_key' },
        { warn: '@@guide.sections.giu_key_nhu_mat_khau_khong' },
        { note: '@@guide.sections.voi_ban_mien_phi_google_co' },
        {
          qa: [
            ['@@guide.sections.kiem_tra_key_bao_khong_hop', '@@guide.sections.thuong_do_sao_chep_thieu_ky'],
            ['@@guide.sections.bao_het_luot_the_loi', '@@guide.sections.ban_da_dung_het_luot_mien'],
          ],
        },
      ],
    },
    {
      id: 'image', ic: '🖼️', c: '#c2410c', t: '@@guide.sections.anh_minh_hoa_cho_bai_tu', s: '@@app.render_settings.khong_bat_buoc_mien_phi_qua',
      blocks: [
        { p: '@@guide.sections.bai_hoc_ai_tao_bai_moi' },
        { acts: [['@@guide.sections.mo_cloudflare', 'url:' + CF_WORKERS_AI], ['@@guide.sections.mo_o_nhap_cloudflare', 'cf']] },
        {
          steps: [
            { t: '@@guide.sections.mo_cloudflare', d: '@@guide.sections.dang_ky_hoac_dang_nhap_tai' },
            { t: '@@guide.sections.lay_token_va_account_id', d: '@@guide.sections.vao_muc_ai_workers_ai_use' },
            { t: '@@guide.sections.dan_vao_app', d: '@@guide.sections.tab_ca_nhan_dich_vu_ai' },
            { t: '@@guide.sections.thu_tao_anh', d: '@@guide.sections.bam_thu_tao_anh_sau_10' },
          ],
        },
      ],
    },
    {
      id: 'start', ic: '🚀', c: '#4f46e5', t: '@@guide.sections.bat_dau_trong_5_phut', s: '@@guide.sections.nhung_viec_nen_lam_ngay_lan',
      blocks: [
        {
          steps: [
            { t: '@@guide.sections.mo_app_lan_dau', d: '@@guide.sections.mo_app_chon_tieng_me_de' },
            { t: '@@guide.sections.dat_trinh_do_va_muc_tieu', d: '@@guide.sections.dat_trinh_do_o_ho_so' },
            { t: '@@guide.sections.hoc_bai_dau_tien', d: '@@guide.sections.tao_bai_hoc_dau_tien' },
            { t: '@@guide.sections.bat_dau_lo_trinh_6000_tu', d: '@@guide.sections.o_trang_chu_bam_o_tu' },
            { t: '@@guide.sections.hen_gio_hoc_moi_ngay', d: '@@guide.sections.nhac_tu_moi_bat_san' },
          ],
        },
        { tip: '@@guide.sections.khong_thay_thong_bao_vao_cai' },
        { acts: [['@@guide.sections.mo_ho_so_hoc', 'settings:'], ['@@guide.sections.hen_gio_hoc', 'remind:']] },
      ],
    },
    {
      id: 'home', ic: '🏠', c: '#7c3aed', t: '@@guide.sections.app_co_gi_5_khu_vuc', s: '@@guide.sections.ban_do_nhanh_cua_app',
      blocks: [
        {
          list: [
            '@@guide.sections.trang_chu_loi_chao',
            '@@guide.sections.hoc_tap_2_trang',
            '@@guide.sections.gia_su_ai_noi_chuyen_voi',
            '@@guide.sections.tien_do_tong_quan_chuoi_ngay',
            '@@guide.sections.ca_nhan_thanh_chuyen_nhanh_toi',
          ],
        },
      ],
    },
    {
      id: 'lesson', ic: '📖', c: '#2563eb', t: '@@guide.sections.cach_hoc_tren_man_bai_hoc', s: '@@guide.sections.tra_loi_nghe_noi_xem_lai',
      blocks: [
        {
          list: [
            '@@guide.sections.trac_nghiem_cham_thang_vao_the',
            '@@guide.sections.tra_loi_bang_chu_khi_gia',
            '@@guide.sections.tra_loi_bang_giong_noi_giu',
            '@@guide.sections.nghe_bam_tren_trinh_phat_cham',
            '@@guide.sections.khi_co_loi_the_chua_lam',
          ],
        },
      ],
    },
    {
      id: 'today', ic: '📚', c: '#ea580c', t: '@@guide.sections.bai_hoc_ai', s: '@@guide.sections.bai_co_san_bai_cua_ban',
      blocks: [
        {
          list: [
            '@@guide.sections.bai_cua_toi_cac_bai_ban',
            '@@guide.sections.tao_bai_go_chu_de_muon',
            '@@guide.sections.bai_cong_dong',
          ],
        },
        { p: '@@guide.sections.moi_bai_duoc_chia_thanh_lo' },
        { acts: [['@@guide.sections.mo_bai_hoc_ai', 'webapp:/webapp/hoc-homnay?tab=mine'], ['@@hh.get_community', 'webapp:/webapp/hoc-homnay?tab=community'], ['@@guide.sections.tao_bai_moi', 'webapp:/webapp/hoc-homnay?tab=create']] },
      ],
    },
    {
      id: 'v6', ic: '🗺️', c: '#7c3aed', t: '@@guide.sections.lo_trinh_6000_tu_vung', s: '@@guide.sections.300_ngay_30_chu_de_trinh',
      blocks: [
        { p: '@@guide.sections.o_trang_chu_bam_o_tu_2' },
        {
          list: [
            '@@guide.sections.chu_de_30_chu_de_moi',
            '@@guide.sections.mindmap_ban_do_tu_duy_cua',
            '@@guide.sections.luyen_tap_cong_cu_chia_theo',
            '@@guide.sections.ban_cham_cang_de_lan_on',
            '@@guide.sections.nghe_ca_danh_sach_bam_tu',
          ],
        },
        { acts: [['@@guide.sections.mo_hoc_6000_tu', 'webapp:/webapp/tu6000/']] },
      ],
    },
    {
      id: 'skills', ic: '🎯', c: '#0d9488', t: '@@guide.sections.luyen_ky_nang', s: '@@guide.sections.ngu_phap_nghe_noi_viet_kiem',
      blocks: [
        {
          list: [
            '@@guide.sections.ngu_phap_chon_nhom_co_ban',
            '@@guide.sections.luyen_nghe_trang_rieng_chon_trinh',
            '@@guide.sections.luyen_noi_trang_rieng_3_buoc',
            '@@guide.sections.luyen_viet_trang_rieng_chon_dang',
            '@@guide.sections.kiem_tra_trang_rieng_chon_so',
            '@@guide.sections.chuyen_nganh_gioi_thieu',
          ],
        },
        { tip: '@@guide.sections.nut_back_trong_cac_trang_ky' },
        { acts: [['@@guide.sections.mo_chuyen_nganh', 'webapp:/webapp/career-english']] },
      ],
    },
    {
      id: 'ai', ic: '👩‍🏫', c: '#db2777', t: '@@guide.sections.giao_vien_ai_va_hoi_thoai', s: '@@guide.sections.noi_chuyen_truc_tiep_bang_giong',
      blocks: [
        {
          list: [
            '@@guide.sections.gap_giao_vien_phong_hoc_cua',
            '@@guide.sections.chon_giao_vien_giong_doc_co',
            '@@guide.sections.hoi_thoai_live_tro_chuyen_tu',
            '@@guide.sections.phien_dich_khong_gioi_han',
            '@@guide.sections.luyen_thi_ielts_sat_tab_gia',
          ],
        },
        { vi: true, list: ['🎓 **Luyện thi tốt nghiệp THPT** (chỉ PRO): thi thử 40 câu/50 phút theo cấu trúc đề mới, luyện theo dạng câu hỏi, chữa bài bằng tiếng Việt.'] },
        { tip: '@@guide.sections.lan_dau_dung_cho_phep_quyen' },
      ],
    },
    {
      id: 'thpt', vi: true, ic: '🎓', c: '#be123c', t: 'Luyện thi tốt nghiệp THPT môn Tiếng Anh', s: 'Chỉ PRO · thi thử 40 câu/50 phút · luyện theo dạng · chữa bài tiếng Việt',
      blocks: [
        { p: 'Đường vào: tab [[Gia sư AI]] → thẻ **Luyện thi tốt nghiệp THPT**. Thẻ chỉ hiện khi **Ngôn ngữ sử dụng** là Tiếng Việt ([[Cá nhân]] → **Giao diện** → **Ngôn ngữ sử dụng**). Giao diện mục này luôn là tiếng Việt; câu hỏi và bài đọc bằng tiếng Anh như đề thật.' },
        {
          steps: [
            { t: 'Thi thử', d: 'Bấm **BẮT ĐẦU THI**: AI soạn một đề mới 40 câu gồm 6 phần (Sắp xếp, Đọc điền từ, 2 bài Đọc hiểu, Thông báo, Leaflet). Phần nào lỗi chỉ cần **Tạo lại phần lỗi**.' },
            { t: 'Làm bài 50 phút', d: 'Bấm **Bắt đầu tính giờ 50 phút**. Chọn đáp án là lưu ngay; có 🔖 đánh dấu, xóa đáp án, bảng 40 câu. Còn 10 và 5 phút có nhắc, hết giờ bài tự nộp.' },
            { t: 'Xem điểm và chữa bài', d: 'Chấm thang 10 (0,25 điểm/câu), từng câu có giải thích tiếng Việt, vì sao phương án khác sai và câu bằng chứng trong bài đọc. Làm lại các câu sai không tốn lượt AI.' },
            { t: 'Luyện theo dạng', d: 'Chọn 1 trong 8 dạng (Sắp xếp, Đọc điền từ, Đọc hiểu, Thông báo, Flyer/Leaflet, Từ vựng, Ngữ pháp, Tổng hợp) với 5/10/15/20 câu, xem đáp án ngay hoặc cuối bài.' },
          ],
        },
        { tip: 'Đồng hồ chạy theo giờ thật: thoát app hay tắt máy rồi mở lại vẫn tiếp tục đúng thời gian còn lại.' },
        { note: 'Đề do AI soạn theo cấu trúc đề tốt nghiệp mới để luyện tập, **không phải đề thi chính thức**. Cần chìa khóa như các phần AI khác.' },
        { p: '**Gói PRO:** chưa có PRO thì bấm thẻ sẽ mở trang gói với **gói 3 tháng** chọn sẵn, vừa một đợt ôn thi.' },
        { acts: [['Mở Luyện thi THPT', 'webapp:/webapp/exam?exam=thpt']] },
      ],
    },
    {
      id: 'pro', ic: '👑', c: '#b7791f', t: '@@guide.sections.goi_pro', s: '@@guide.sections.pro_tom_tat',
      blocks: [
        {
          list: [
            '@@guide.sections.pro_ban_mien_phi',
            '@@guide.sections.pro_ban_tra_phi',
          ],
        },
        { p: '@@guide.sections.pro_hai_goi' },
        { vi: true, p: 'Người học dùng app bằng tiếng Việt: PRO mở thêm [[Luyện thi tốt nghiệp THPT môn Tiếng Anh]]; bấm thẻ THPT khi chưa có PRO thì trang gói chọn sẵn **gói 3 tháng**.' },
        { p: '@@guide.sections.pro_mo_trang_mo_ta' },
        { p: '@@guide.sections.khong_co_quang_cao_khi_ban' },
        { note: '@@guide.sections.pro_khong_thay_cho_api_key' },
        { acts: [['@@guide.sections.mo_trang_pro', 'pro:']] },
      ],
    },
    {
      id: 'invite', ic: '🎁', c: '#15803d', t: '@@inv.title', s: '@@inv.sub',
      blocks: [
        { p: '@@inv.where' },
        { steps: [{ t: '@@inv.share', d: '@@inv.how1' }, { t: '@@inv.guide_friend', d: '@@inv.how2' }, { t: '@@inv.guide_gift', d: '@@inv.how3' }, { t: '@@inv.guide_buy', d: '@@inv.how4' }] },
        { note: '@@inv.note' },
        { note: '@@inv.note_buy' },
      ],
    },
    {
      id: 'backup', ic: '💾', c: '#475569', t: '@@guide.sections.sao_luu_va_chuyen_sang_may', s: '@@guide.sections.dung_de_mat_tien_do',
      blocks: [
        { warn: '@@guide.sections.sao_luu_luu_y' },
        {
          steps: [
            { t: '@@guide.sections.sao_luu', d: '@@guide.sections.tab_ca_nhan_xuat_ban_sao' },
            { t: '@@guide.sections.khoi_phuc_tren_may_moi', d: '@@guide.sections.cai_app_tab_ca_nhan_khoi' },
          ],
        },
      ],
    },
    {
      id: 'privacy', ic: '🔒', c: '#334155', t: '@@guide.sections.du_lieu_va_quyen_rieng_tu', s: '@@guide.sections.app_luu_gi_gui_di_dau',
      blocks: [
        {
          list: [
            '@@guide.sections.du_lieu_tren_may',
            '@@guide.sections.noi_dung_can_ai_xu_ly',
            '@@guide.sections.du_lieu_cong_dong',
            '@@guide.sections.du_lieu_thanh_toan',
            '@@guide.sections.quang_cao_do_google_admob_cung',
            '@@guide.sections.quyen_app_xin_micro_luyen_noi',
          ],
        },
      ],
    },
    {
      id: 'faq', ic: '🛠️', c: '#b91c1c', t: '@@guide.sections.khac_phuc_su_co', s: '@@guide.sections.cau_hoi_thuong_gap',
      blocks: [
        {
          qa: [
            ['@@guide.sections.app_dung_lau_o_man_dang', '@@guide.sections.lan_dau_can_10_40_giay'],
            ['@@guide.sections.bam_vao_bai_ma_khong_ra', '@@guide.sections.doc_dong_ly_do_tren_the'],
            ['@@guide.sections.khong_ghi_am_duoc', '@@guide.sections.cap_quyen_micro_cai_dat_dien'],
            ['@@guide.sections.khong_nghe_thay_tieng_doc', '@@guide.sections.tang_am_luong_phuong_tien_tat'],
            ['@@guide.sections.pro_chua_mo_khoa', '@@guide.sections.pro_chua_mo_khoa_tra_loi'],
          ],
        },
        { acts: [['@@guide.sections.danh_sach_lenh_cua_gia_su', 'cmd:/help']] },
      ],
    },
  ]);

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const inline = (s) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[\[(.+?)\]\]/g, '<span class="ui">$1</span>')
    .replace(/`(.+?)`/g, '<code>$1</code>');

  const MOCKS = {
    get aistudio() {
      return `<div class="gmock" aria-hidden="true"><div class="gm-bar"><span>☰</span><b>API Keys</b><span class="gm-btn">Create API key</span></div>
      <div class="gm-row"><div><b>Gemini API Key</b><small>Default Gemini Project</small></div><code>AQ.Ab8R••••••3xQ</code><span class="gm-copy">⧉</span></div>
      <div class="gm-cap">${Lx('guide.mocks.minh_hoa_don_gian_giao_dien')}</div></div>`;
    },
  };

  function block(b, ctx) {
    if (b.p) return `<p class="gp">${inline(b.p)}</p>`;
    if (b.h) return `<h4 class="gh">${inline(b.h)}</h4>`;
    if (b.tip) return `<div class="gbox tip"><span>💡</span><div>${inline(b.tip)}</div></div>`;
    if (b.warn) return `<div class="gbox warn"><span>⚠️</span><div>${inline(b.warn)}</div></div>`;
    if (b.note) return `<div class="gbox note"><span>ℹ️</span><div>${inline(b.note)}</div></div>`;
    if (b.list) return `<ul class="glist">${b.list.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`;
    if (b.steps) return `<ol class="gsteps">${b.steps.map((st, i) => `<li><span class="gn">${i + 1}</span><div><b>${inline(st.t)}</b><p>${inline(st.d)}</p>${st.mock ? MOCKS[st.mock] || '' : ''}</div></li>`).join('')}</ol>`;
    if (b.qa) return `<div class="gqa">${b.qa.map(([q, a]) => `<details><summary>${inline(q)}</summary><p>${inline(a)}</p></details>`).join('')}</div>`;
    if (b.acts) return `<div class="gacts">${b.acts.map(([l, a], i) => `<button class="gbtn${i === 0 ? ' pri' : ''}" data-act="${esc(a)}">${esc(l)}</button>`).join('')}</div>`;
    if (b.dyn === 'keystatus') {
      const n = ctx && ctx.keyCount ? ctx.keyCount() : 0;
      return n ? `<div class="gstat ok">${Lx('guide.block.ban_dang_co_key_tren_may', { n: n })}</div>` : Lx('guide.block.ban_chua_nhap_key_nao_lam');
    }
    return '';
  }

  function nativeVi(ctx) {
    if (ctx && typeof ctx.nativeVi === 'boolean') return ctx.nativeVi;
    try { return !!(window.AppI18n && window.AppI18n.native && window.AppI18n.native() === 'vi'); } catch (_) { return false; }
  }

  function visible(ctx) {
    const vi = nativeVi(ctx);
    return SECTIONS.filter((s) => !s.vi || vi).map((s) => ({ s, blocks: s.blocks.filter((b) => !b.vi || vi) }));
  }

  function render(el, ctx = {}) {
    const open = ctx.open || ((ctx.keyCount && ctx.keyCount() === 0) ? 'key' : null);
    const list = visible(ctx);
    el.innerHTML = `<div class="ghero"><div class="ghi">📘</div><div><h2>${Lx('guide.render.huong_dan_su_dung')}</h2><p>${Lx('guide.render.english_ai_tutor_gia_su_tieng')}</p></div></div>
      <div class="gchips">${list.map(({ s }) => `<button data-go="${s.id}"${s.vi ? ' lang="vi"' : ''}>${s.ic} ${esc(s.t.split(' (')[0])}</button>`).join('')}</div>
      ${list.map(({ s, blocks }) => `<details class="gsec" id="g-${s.id}" style="--gc:${s.c}"${s.vi ? ' lang="vi"' : ''}${s.id === open ? ' open' : ''}>
        <summary><span class="gi">${s.ic}</span><span class="gt"><b>${esc(s.t)}</b><small>${esc(s.s)}</small></span><span class="gx">⌄</span></summary>
        <div class="gbody">${blocks.map((b) => (b.vi && !s.vi ? `<div lang="vi">${block(b, ctx)}</div>` : block(b, ctx))).join('')}</div></details>`).join('')}
      <p class="gfoot">${Lx('guide.render.can_ho_tro_them_chup_man')}</p>`;
    el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(el, b.dataset.go); });
    el.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => ctx.act && ctx.act(b.dataset.act, b); });
    if (open && ctx.scroll !== false) setTimeout(() => go(el, open), 60);
  }

  function go(el, id) {
    const d = el.querySelector('#g-' + id); if (!d) return;
    d.open = true;
    const sc = el.closest('.view') || el.parentElement;
    sc.scrollTo({ top: Math.max(0, d.offsetTop - 8), behavior: 'smooth' });
  }

  const md = (s) => String(s).replace(/\[\[(.+?)\]\]/g, '**$1**');
  function toMarkdown() {
    const out = [Lx('guide.to_markdown.huong_dan_su_dung_english_ai'), '', Lx('guide.to_markdown.english_ai_tutor_gia_su_tieng'), ''];
    out.push(Lx('guide.to_markdown.muc_luc'), '', ...SECTIONS.map((s, i) => `${i + 1}. [${s.ic} ${s.t}](#${i + 1}-${s.id})`), '');
    SECTIONS.forEach((s, i) => {
      out.push(`<a id="${i + 1}-${s.id}"></a>`, `## ${i + 1}. ${s.ic} ${s.t}`, '', `_${s.s}_`, '');
      for (const b of s.blocks) {
        if (b.p) out.push(md(b.p), '');
        else if (b.h) out.push(`### ${md(b.h)}`, '');
        else if (b.tip) out.push(`> 💡 ${md(b.tip)}`, '');
        else if (b.warn) out.push(`> ⚠️ ${md(b.warn)}`, '');
        else if (b.note) out.push(`> ℹ️ ${md(b.note)}`, '');
        else if (b.list) out.push(...b.list.map((x) => `- ${md(x)}`), '');
        else if (b.steps) out.push(...b.steps.map((st, k) => `${k + 1}. **${md(st.t)}** – ${md(st.d)}`), '');
        else if (b.qa) out.push(...b.qa.map(([q, a]) => `- **${md(q)}**  \n  ${md(a)}`), '');
        else if (b.acts) { const links = b.acts.filter(([, a]) => a.startsWith('url:')).map(([l, a]) => `[${l}](${a.slice(4)})`); if (links.length) out.push(links.join(' · '), ''); }
      }
    });
    return out.join('\n');
  }

  const Guide = { SECTIONS, AISTUDIO, render, go, toMarkdown, visible };
  if (typeof module !== 'undefined' && module.exports) module.exports = Guide;
  else root.Guide = Guide;
})(typeof window !== 'undefined' ? window : globalThis);
