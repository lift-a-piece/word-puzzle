// A Letter for You：寫信給朋友。權限由資料庫判斷（supabase 的 letter 開頭功能），這裡負責寫信、信箱、信紙和分享圖片。
const Letters = (() => {
  const { rpc, el, twice } = Community, $ = i => document.getElementById(i);
  const PEND = 'word-puzzle-letter-done', DRAFT = 'word-puzzle-letter-draft', MIN = 1, MAX = 20000, GIFT = 5;
  const TEXT = {
    SIGN_IN: 'Please sign in first.', NO_PLAYER: 'We cannot find this player. Please choose a name from the list.', L_SELF: 'This is you! Please choose a friend.',
    L_CLOSED: 'This player is not accepting letters from you right now.', L_BANNED: 'The site owner has turned off letters for this account.',
    L_SHORT: 'Your letter is too short. Please write a little more in English.', L_LONG: 'Your letter is too long. Please make it shorter.', NO_LINKS: 'Links are not allowed in letters.',
    L_DAY: 'You have sent 10 letters today. Please try again tomorrow.', L_SAME: 'You have sent this friend 3 letters today. Please try again tomorrow.',
    NO_LETTER: 'This letter is no longer here. It was deleted or is more than 90 days old.', L_FIRST: 'Please finish the letter puzzle first.', L_OLD: 'This letter is more than 90 days old. You can delete it, but not remove it from your saved letters.',
    NO_COMMENT: 'Please type a reply first.', SLOW: 'You have posted many replies. Please wait a few minutes.', FULL: 'This letter cannot take more replies.',
  };
  const say = e => TEXT[e.message] || 'We cannot reach the letter service right now. Please check your connection and try again.';
  const get = k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }, set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} };
  /* 紅字粗體：兩個看不見的記號中間就是玩家自己填的字 */
  const MK = SURPRISE.MARK, bare = t => t.replaceAll(MK, '');
  const glow = t => t.split(MK).map((v, i) => i % 2 && v ? el('mark', { textContent: v }) : v).filter(Boolean);
  const pull = b => { const r = []; let t = ''; b.split(MK).forEach((v, i) => { if (i % 2) r.push([t.length, t.length + v.length]); t += v }); return { t, r } };
  const push = ({ t, r }) => { let o = '', at = 0; for (const [a, b] of r) { if (b <= a || a < at) continue; o += t.slice(at, a) + t.slice(a, b).split('\n').map(v => v && MK + v + MK).join('\n'); at = b } return o + t.slice(at) };
  const even = a => { let on = false; return a.map(r => { const n = r.split(MK).length - 1, t = (on ? MK : '') + r; if (n % 2) on = !on; return on ? t + MK : t }) };   // 切開以後，每一段的記號都成對
  const lines = p => even(p.replace(/(\S*[.!?…]\u2063?["”’')]*)(\s+)(?=\S)/g, (_, a, b) => a + b + (/^[“"(]*(mr|mrs|ms|dr|st)\.$/i.test(a) ? '' : '\0')).split('\0'));   // 一句一句切開
  function retype(o, v) {                     // 修改文字時，讓記號跟著原本的字移動
    const t = o.t; let p = 0, q = 0; while (p < t.length && p < v.length && t[p] === v[p]) p++; while (q < t.length - p && q < v.length - p && t[t.length - 1 - q] === v[v.length - 1 - q]) q++;
    const e = t.length - q, add = v.slice(p, v.length - q), d = add.length - (e - p), more = e === p && /^[\w'’-]+$/.test(add);
    o.r = o.r.map(([a, b]) => b === p && more ? [a, b + d] : b <= p ? [a, b] : a >= e ? [a + d, b + d] : a >= p && b <= e && (a > p || b < e) ? null : [a <= p ? a : p + add.length, b >= e ? b + d : p]).filter(Boolean); o.t = v;
  }
  const words = t => (bare(t).match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || []).length;          // 和資料庫的算法相同
  const when = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const face = n => { const e = el('span', { className: 'av ' + 'abcd'[[...n.toLowerCase()].reduce((t, x) => t + x.charCodeAt(0), 0) % 4], textContent: n[0] }); e.setAttribute('aria-hidden', true); return e };
  const btn = (t, f, c = '') => { const b = el('button', { type: 'button', textContent: t, className: c }); if (f) b.onclick = () => f(b); return b };
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  let h = {}, on = false, M = null, tab = 'write', to = '', mode = 'own', P = null, F = null, no = 0, L = null;

  /* ---------- 信紙 ---------- */
  const SCRIPT = '"Great Vibes","LXGW WenKai TC","Noto Serif TC",cursive', SERIF = '"Alegreya","Noto Serif TC",Georgia,serif', BLANK = '______';
  const fonts = t => Promise.race([Promise.all([document.fonts.load(`60px ${SCRIPT}`, t), document.fonts.load(`34px ${SERIF}`, t), document.fonts.load(`bold 34px ${SERIF}`, "Aa")]).catch(() => {}), new Promise(r => setTimeout(r, 3500))]);
  const rand = s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 2654435769 | 0, (s >>> 0) / 4294967296);
  function wrap(x, text, w) {                 // 分行。太長的字（或中文）逐字切開
    const out = [];
    for (const p of text.split('\n')) {
      let line = ''; if (!p.trim()) { out.push(''); continue }
      for (const v of even(p.split(/\s+/))) {
        const t = line ? line + ' ' + v : v; if (wide(x, t) <= w) { line = t; continue }
        if (line) out.push(line); line = '';
        for (const c of v) if (wide(x, line + c) > w) { out.push(line); line = c } else line += c;
      }
      out.push(line);
    }
    return even(out);
  }
  function each(x, t, f) { const o = x.font; t.split(MK).forEach((v, i) => { if (!v) return; if (i % 2) x.font = 'bold ' + o; f(v, x.measureText(v).width, i % 2); x.font = o }) }
  const wide = (x, t) => { let n = 0; each(x, t, (v, w) => n += w); return n };
  function ink(x, r, a, b) {               // 寫一行字，玩家填的字用紅色粗體
    each(x, r, (v, w, on) => { const c = x.fillStyle; if (on) x.fillStyle = '#b8102a'; x.fillText(v, a, b); x.fillStyle = c; a += w });
  }
  function paper(x, W, H, edge) {             // 米黃色信紙：纖維、邊緣變深、細框線
    const r = rand(77), g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f8efda'); g.addColorStop(.5, '#f4e8cb'); g.addColorStop(1, '#eedcb6'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 900; i++) { const a = r() * W, b = r() * H, l = 3 + r() * 16, t = r() * 6.28; x.strokeStyle = r() < .5 ? `rgba(139,104,52,${.02 + r() * .06})` : `rgba(255,252,240,${.05 + r() * .16})`; x.lineWidth = .5 + r() * .7; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + Math.cos(t) * l / 2 + r() * 4, b + Math.sin(t) * l / 2, a + Math.cos(t) * l, b + Math.sin(t) * l); x.stroke() }
    for (let i = 0; i < 9; i++) { const a = r() * W, b = r() * H, R = 60 + r() * 190, s = x.createRadialGradient(a, b, 0, a, b, R); s.addColorStop(0, 'rgba(170,125,60,.07)'); s.addColorStop(1, 'rgba(170,125,60,0)'); x.fillStyle = s; x.fillRect(a - R, b - R, R * 2, R * 2) }
    for (const [a, b, c, d] of [[0, 0, 0, 90], [0, H, 0, H - 90], [0, 0, 90, 0], [W, 0, W - 90, 0]]) { const s = x.createLinearGradient(a, b, c, d); s.addColorStop(0, 'rgba(128,84,30,.28)'); s.addColorStop(1, 'rgba(128,84,30,0)'); x.fillStyle = s; x.fillRect(0, 0, W, H) }
    x.strokeStyle = '#a77f3a'; x.lineWidth = 2.5; x.strokeRect(edge, edge, W - edge * 2, H - edge * 2); x.lineWidth = 1; x.strokeRect(edge + 8, edge + 8, W - edge * 2 - 16, H - edge * 2 - 16);
  }
  function seal(x, cx, cy, r) {               // 蠟封，上面是一塊拼圖
    x.save(); x.translate(cx, cy); x.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2, d = r * (1 + .045 * Math.sin(a * 7) + .03 * Math.cos(a * 4 + 1)); x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d) }
    x.shadowColor = '#4a101f66'; x.shadowBlur = r * .25; x.shadowOffsetY = r * .1; const g = x.createRadialGradient(-r * .3, -r * .4, r * .1, 0, 0, r * 1.1); g.addColorStop(0, '#a83450'); g.addColorStop(1, '#611529'); x.fillStyle = g; x.fill(); x.shadowColor = 'transparent';
    x.strokeStyle = '#ffffff38'; x.lineWidth = r * .05; x.beginPath(); x.arc(0, 0, r * .74, 0, 7); x.stroke(); x.scale(r / 19, r / 19); x.translate(-10.5, -12.5); x.fillStyle = '#f0c9c4'; x.fill(new Path2D('M3 8h5.2a2.6 2.6 0 1 1 4.6 0H18v5.2a2.6 2.6 0 1 1 0 4.6V22H3z')); x.restore();
  }
  const line = (x, t, a, b, size, w, right) => { do x.font = `${size}px ${SCRIPT}`; while (x.measureText(t).width > w && (size -= 2) > 20); x.textAlign = right ? 'right' : 'left'; x.fillText(t, a, b); x.textAlign = 'left' };
  /* 拼圖用的信：只寫 Dear，內文等拼完才一句句出現 */
  async function render(l) {
    const dear = `Dear ${l.to},`, W = 960, H = 1200, PAD = 92, K = 1.6; await fonts(dear);
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * K; c.height = H * K; x.scale(K, K); paper(x, W, H, 26); x.fillStyle = '#3a1d16'; x.textBaseline = 'alphabetic';
    line(x, dear, PAD, 190, 88, W - PAD * 2); seal(x, W / 2, H - 190, 74);
    return { src: c.toDataURL('image/jpeg', .88), h: H };
  }
  /* 9:16 分享圖片。太長就分成幾張 */
  async function story(l, hideTo, hideFrom) {
    const T = hideTo ? BLANK : l.to, Fm = hideFrom ? BLANK : l.from; let body = l.body;
    for (const [n, hide] of [[l.to, hideTo], [l.from, hideFrom]]) if (hide && n) body = body.replace(new RegExp((/^\w/.test(n) ? '\\b' : '') + [...n].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(MK + '*') + (/\w$/.test(n) ? '\\b' : ''), 'gi'), m => BLANK + (m.split(MK).length % 2 ? '' : MK));
    await fonts(`Dear ${T},${Fm}Sincerely` + body.slice(0, 200)); const W = 1080, H = 1920, A = 70, B = 210, pw = W - A * 2, ph = H - B - 190, PAD = 84, w = pw - PAD * 2, top = 250, end = 270;
    const probe = document.createElement('canvas').getContext('2d'); let s = 42, rows; const hgt = a => a.reduce((t, r) => t + (r ? s * 1.42 : s * .7), 0);
    for (; ; s--) { probe.font = `${s}px ${SERIF}`; rows = wrap(probe, body, w); if (hgt(rows) <= ph - top - end || s <= 32) break }
    const pages = []; while (rows.length) { let n = 0, t = 0; const room = ph - (pages.length ? 130 : top) - end; while (n < rows.length && t + (rows[n] ? s * 1.42 : s * .7) <= room) t += rows[n++] ? s * 1.42 : s * .7; pages.push(rows.splice(0, Math.max(1, n))); while (rows.length && !rows[0]) rows.shift() }
    return pages.map((a, i) => {
      const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#571a2c'); g.addColorStop(1, '#280a13'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = '#ead9c0'; x.textAlign = 'center'; x.font = `400 60px "Berkshire Swash",${SERIF}`; x.fillText('A Letter for You', W / 2, 138); x.font = `34px ${SERIF}`; x.fillText(`Word Puzzle${pages.length > 1 ? `  ·  ${i + 1} of ${pages.length}` : ''}`, W / 2, H - 92); x.textAlign = 'left';
      x.save(); x.translate(A, B); x.shadowColor = '#0009'; x.shadowBlur = 50; x.shadowOffsetY = 18; x.fillStyle = '#f4e8cb'; x.fillRect(0, 0, pw, ph); x.shadowColor = 'transparent'; x.beginPath(); x.rect(0, 0, pw, ph); x.clip(); paper(x, pw, ph, 24); x.fillStyle = '#3a1d16';
      let y = i ? 90 : 205; if (!i) line(x, `Dear ${T},`, PAD, 165, 88, w); x.font = `${s}px ${SERIF}`; for (const r of a) { y += r ? s * 1.42 : s * .7; if (r) ink(x, r, PAD, y) }
      if (i === pages.length - 1) { line(x, 'Sincerely,', pw - PAD, ph - 168, 66, w, true); line(x, Fm, pw - PAD, ph - 84, 78, w * .6, true); seal(x, PAD + 66, ph - 122, 60) }
      x.restore(); return c;
    });
  }
  /* 網頁上的信紙，字大小跟著裝置，適合閱讀 */
  const sheet = (l, mid) => el('article', { className: 'ltp' }, el('p', { className: 'hand', textContent: `Dear ${l.to || '…'},` }), ...(mid ? [mid] : l.body.split('\n').filter(t => t.trim()).map(t => el('p', {}, ...glow(t)))), el('p', { className: 'hand end' }, 'Sincerely,', el('br'), l.from));

  /* ---------- 信箱資料 ---------- */
  async function refresh() {                  // 由鈴鐺呼叫，回傳新通知的數量
    if (!on || !Community.name()) { M = null; return 0 }
    for (const id of get(PEND) || []) try { await rpc('letter_mark', { p_id: id, p_what: 'done', p_on: true }); set(PEND, (get(PEND) || []).filter(x => x !== id)) } catch (e) { if (TEXT[e.message]) set(PEND, (get(PEND) || []).filter(x => x !== id)) }
    M = await rpc('letters_mine'); thanks(); if (h.view() === 'letters' && (tab === 'in' || tab === 'out' || !$('lt-tabs'))) paint(); else marks(); return M.unread;
  }
  /* 朋友按讚：資料庫確認每封信只算一次，寄信的人拿金幣 */
  let asked = '', toastT = 0;
  async function thanks() {
    const k = (M?.letters || []).filter(x => !x.inn && x.liked).map(x => x.id).sort().join(), who = me(); if (!k || k === asked) return; asked = k;
    try { const a = await rpc('letter_reward'); if (!a.length || who !== me()) return; const n = a.length * GIFT; h.gift?.add(n); const u = [...new Set(a)], t = $('lt-toast'); t.replaceChildren(svgEl(HEART), el('span', { textContent: `${u.length === 1 ? u[0] : u.length + ' friends'} liked your ${a.length === 1 ? 'letter' : 'letters'}!` }), coin('+' + n)); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true }, 7000) } catch { asked = '' }
  }
  const svgEl = d => { const e = el('i'); e.innerHTML = d.startsWith('<svg') ? d : svg(d); return e };
  const fresh = () => (M?.letters || []).filter(x => x.inn && !x.solved);
  async function seen(a) { a = a.filter(x => x.new); if (!a.length) return; try { await rpc('letter_seen', { p_ids: a.map(x => x.id) }); for (const x of a) x.new = false; Community.bell() } catch {} }
  const open = async id => { const l = await rpc('letter_open', { p_id: id }); return l };
  const load = async id => { const l = await open(id); return Object.assign(l, await render(l)) };

  /* ---------- 頁面 ---------- */
  const page = (...a) => $('lt-in').replaceChildren(...a);
  function marks() { for (const [k, i] of [['in', true], ['out', false]]) { const b = document.querySelector(`#lt-tabs [data-t=${k}]`), n = (M?.letters || []).filter(x => x.inn === i && x.new).length; if (b) b.textContent = (i ? 'Inbox' : 'Sent') + (n ? ` (${n} new)` : '') } }
  async function show(t) {
    if (t) tab = t; h.go('letters'); $('lt-back').textContent = h.playing() ? '‹ Back to the game' : '‹ Back'; paint();
  }
  function paint() {
    const inn = !!Community.name(); $('lt-sign').hidden = inn; $('lt-tabs').hidden = !inn; if (!inn) return page();
    document.querySelectorAll('#lt-tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab)); marks();
    if (tab === 'write') return writing(); if (tab === 'set') return settings(); box(tab === 'in');
  }
  // 還沒打開的信：深綠色蠟封，中間是葉子
  const SEAL = svg('<path fill="#1d3a2f" d="M12 1.300c1.900-.3 2.700 1.200 4.300 1.500 1.700.3 3.200.5 3.900 2.100.6 1.500.1 2.700.9 4 .8 1.400 1.900 2.300 1.500 4.100-.4 1.700-1.900 2.100-2.600 3.500-.7 1.500-.6 3.200-2.200 4-1.500.8-2.700.1-4.200.7-1.400.6-2.500 1.600-4.200 1-1.600-.6-1.900-1.900-3.300-2.700C4.700 18.700 3 18.500 2.400 16.900c-.6-1.600.3-2.700 0-4.300C2 11 .9 9.900 1.500 8.200c.6-1.500 2.100-1.700 3.100-2.900C5.700 4 5.900 2.300 7.600 1.700c1.600-.6 2.800-.1 4.400-.4z"/><circle cx="12" cy="12" r="7.600" fill="#2d5444"/><path fill="none" stroke="#14291f" stroke-width=".7" d="M12 4.400a7.600 7.600 0 1 1 0 15.200 7.600 7.600 0 0 1 0-15.200"/><path fill="#b9cdb0" d="M15.800 7.600c.7 4.900-1.300 7.700-5.400 7.600-.6-4 1.300-6.700 5.400-7.600z"/><path fill="none" stroke="#2d5444" stroke-width=".8" stroke-linecap="round" d="M14.600 9.200 10.400 15.200"/><path fill="none" stroke="#b9cdb0" stroke-width=".9" stroke-linecap="round" d="m10.400 15.200-1.300 1.700"/>');
  const ENV = svg('<path d="M3 6h18v12.500H3z"/><path d="M3.300 6.400 12 13l8.700-6.600"/>'), HEART = svg('<path d="M12 20.8C5 15.6 2.2 12.2 2.2 8.400A5.200 5.200 0 0 1 12 6a5.200 5.200 0 0 1 9.800 2.400c0 3.800-2.800 7.200-9.800 12.400z"/>');
  function box(inn) {
    if (!M) { page(el('p', { className: 'lt-note', textContent: 'Loading…' })); return void Community.bell() }
    const a = M.letters.filter(x => x.inn === inn), news = a.filter(x => x.new);
    page(el('p', { className: 'lt-note', textContent: a.length ? 'Letters are kept for 90 days.' + (inn ? ' Saved letters stay until you delete them.' : '') : inn ? 'No letters yet. Write to a friend, and maybe they will write back!' : 'You have not sent a letter yet.' }),
      el('ul', { className: 'lt-l' }, ...a.map(x => {
        const st = inn ? (x.solved ? [x.saved && 'Saved', x.liked && 'You liked it'].filter(Boolean).join(', ') || 'Opened' : 'Not opened yet') : [x.solved ? 'Opened' : 'Not opened yet', x.liked && 'They liked it'].filter(Boolean).join(', ');
        const b = btn('', () => inn && !x.solved ? preview(x) : read(x.id)); b.innerHTML = inn && !x.solved ? SEAL : ENV; b.className = (x.new ? 'new ' : '') + (inn && !x.solved ? 'shut' : '');
        b.append(el('span', {}, el('b', { textContent: inn ? (x.solved ? `From ${x.name}` : `${x.name} sent you a letter!`) : `To ${x.name}` }), el('small', { textContent: `${when(x.at)} · ${st}${x.notes ? ` · ${x.notes} ${x.notes === 1 ? 'reply' : 'replies'}` : ''}` })), x.new ? el('em', { textContent: 'New' }) : ''); return el('li', {}, b);
      })));
    if (!inn || news.some(x => x.solved)) seen(inn ? news.filter(x => x.solved) : news);
  }
  function settings() {
    if (!M) { page(el('p', { className: 'lt-note', textContent: 'Loading…' })); return void Community.bell().then(() => { if (tab === 'set') paint() }) }
    const c = el('input', { type: 'checkbox', checked: !M.off }), err = el('p', { className: 'err' }); c.setAttribute('role', 'switch'); err.setAttribute('role', 'alert');
    c.onchange = async () => { c.disabled = true; err.textContent = ''; try { await rpc('letter_accept', { p_on: c.checked }); M.off = !c.checked; P = null } catch (e) { c.checked = !c.checked; err.textContent = say(e) } c.disabled = false };
    page(el('label', { className: 'switch' }, el('span', {}, el('b', { textContent: 'Accept letters' }), el('small', { textContent: 'Turn this off and nobody can send you a letter. Your name also leaves the list of friends to write to.' })), c), err,
      el('h2', { textContent: 'Blocked players' }), el('p', { className: 'lt-note', textContent: M.blocked.length ? 'They cannot send you letters, and you cannot send letters to them. They are not told.' : 'You have not blocked anyone. You can block a player from a letter they sent you.' }),
      el('ul', { className: 'lt-l' }, ...M.blocked.map(n => el('li', { className: 'plain' }, face(n), el('b', { textContent: n }), btn('Unblock', async b => { b.disabled = true; try { await rpc('letter_block', { p_name: n, p_on: false }); M.blocked = M.blocked.filter(x => x !== n); P = null; settings() } catch (e) { b.disabled = false; err.textContent = say(e) } })))));
  }

  /* ---------- 寫信 ---------- */
  function picker() {                         // 點一下就出現所有玩家，打字會篩選
    const inp = el('input', { id: 'lt-to', maxLength: 20, autocomplete: 'off', spellcheck: false, placeholder: 'Choose a friend', value: to }), list = el('ul', { id: 'lt-pp', hidden: true }); let at = -1;
    for (const [k, v] of [['role', 'combobox'], ['aria-expanded', 'false'], ['aria-controls', 'lt-pp'], ['aria-autocomplete', 'list']]) inp.setAttribute(k, v); list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Players');
    const shut = () => { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); at = -1 };
    const choose = n => { to = inp.value = n; shut(); inp.dispatchEvent(new Event('lt')) };
    const draw = all => {
      const q = all ? '' : inp.value.trim().toLowerCase(), a = (P || []).filter(n => n.toLowerCase().includes(q)); list.hidden = false; inp.setAttribute('aria-expanded', 'true'); at = -1;
      list.replaceChildren(...(P ? a.length ? a.map((n, i) => { const li = el('li', { id: 'lt-p' + i }, face(n), el('span', { textContent: n })); li.setAttribute('role', 'option'); li.setAttribute('aria-selected', n === to); li.onmousedown = e => e.preventDefault(); li.onclick = () => choose(n); return li }) : [el('li', { className: 'none', textContent: P.length ? 'No player with this name' : 'No other players yet' })] : [el('li', { className: 'none', textContent: 'Finding players…' })]));
    };
    const start = async () => { draw(true); if (!P) try { P = await rpc('letter_people'); if (!list.hidden) draw(!inp.value || inp.value === to) } catch (e) { list.replaceChildren(el('li', { className: 'none', textContent: say(e) })) } };
    inp.onfocus = inp.onclick = () => { if (list.hidden) start() }; inp.onblur = () => { shut(); const x = (P || []).find(n => n.toLowerCase() === inp.value.trim().toLowerCase()); if (x) choose(x); else if (P) { to = ''; inp.dispatchEvent(new Event('lt')) } };
    inp.oninput = () => { to = ''; draw(); inp.dispatchEvent(new Event('lt')) };
    inp.onkeydown = e => { const o = [...list.querySelectorAll('[role=option]')]; if (e.key === 'Escape' && !list.hidden) { e.stopPropagation(); return shut() } if (!o.length) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) return start(); o[at]?.classList.remove('at'); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + o.length) % o.length; o[at].classList.add('at'); o[at].scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', o[at].id) } else if (e.key === 'Enter') { e.preventDefault(); const t = o[at] || (o.length === 1 && o[0]); if (t) t.click() } };
    return [inp, el('div', { className: 'lt-to' }, el('label', { htmlFor: 'lt-to', textContent: 'To' }), el('div', {}, inp, list))];
  }
  const me = () => Community.name();
  function writing() {
    if (M?.banned) return page(el('p', { className: 'lt-note', textContent: TEXT.L_BANNED }));
    if (F?.sent) return sentPage(); if (F?.body != null) return check(); if (F?.cat) return shelf();
    const [inp, row] = picker(), tabs = el('div', { className: 'tabs' }), body = el('div'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'How to write');
    for (const [k, t] of [['own', 'Write My Own'], ['fun', 'Quotes & Phrases']]) { const b = btn(t, () => { mode = k; kind() }); b.dataset.m = k; tabs.append(b) }
    const kind = () => { row.hidden = mode === 'fun'; tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode)); body.replaceChildren(...(mode === 'own' ? own(inp) : themes(inp))) }; kind();
    page(row, tabs, body);
  }
  const needTo = (inp, err) => { if (to) return true; err.textContent = 'Please choose a friend first.'; inp.focus(); return false };
  function own(inp) {
    const d = get(DRAFT), t = el('textarea', { id: 'lt-t', maxLength: MAX, rows: 12, placeholder: 'Write your letter in English. You could tell your friend about your week, a good memory, or something you want to do together.', value: d?.u === me() ? d.t : '' }), n = el('p', { className: 'lt-n' }), go = btn('See my letter', null, 'main'), err = el('p', { className: 'err' }), paperBox = el('div'); t.setAttribute('aria-label', 'Your letter'); err.setAttribute('role', 'alert');
    const count = () => { const c = words(t.value); n.innerHTML = ''; n.append(el('b', { textContent: c }), c === 1 ? ' word' : ' words'); n.classList.toggle('y', c >= MIN); go.disabled = c < MIN; t.style.height = 'auto'; t.style.height = Math.max(300, t.scrollHeight + 4) + 'px' };
    const top = () => { const p = paperBox.querySelector('.hand'); if (p) p.textContent = `Dear ${to || '…'},` }; inp.addEventListener('lt', top);
    t.oninput = () => { count(); set(DRAFT, t.value ? { u: me(), t: t.value } : null) }; paperBox.append(sheet({ to, from: me(), body: '' }, t)); go.disabled = words(t.value) < MIN; setTimeout(count);
    go.onclick = () => { err.textContent = ''; if (!needTo(inp, err)) return; if (/https?:|www\./i.test(t.value)) return void (err.textContent = TEXT.NO_LINKS); F = { own: true, body: bare(t.value).trim() }; paint(); scrollTo(0, 0) };
    return [paperBox, el('div', { className: 'lt-bar' }, n, go), err];
  }
  /* ---------- 名言佳句和片語 ---------- */
  const ICON = {
    courage: '<path d="M12 3 20 6v6c0 4.800-3.200 7.800-8 9-4.800-1.200-8-4.200-8-9V6z"/><path d="m8.500 12 2.500 2.500 4.500-5"/>', hope: '<path d="M3 18.500h18M6 18.500a6 6 0 0 1 12 0M12 5v4M4.500 9l2.300 2.300M19.500 9l-2.300 2.300M8 21.500h8"/>',
    love: '<path d="M12 20.500C5 15.500 2.500 12 2.500 8.300A5 5 0 0 1 12 6.200a5 5 0 0 1 9.500 2.100c0 3.700-2.500 7.200-9.500 12.200z"/><path d="M7 8.500a2 2 0 0 1 2-1.700"/>', friend: '<circle cx="8.500" cy="8.500" r="3.500"/><circle cx="16.500" cy="9.500" r="2.700"/><path d="M2.500 20c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500M15.500 14.500c3.500-.5 6 1.500 6 5"/>',
    dream: '<path d="m12 3 2.700 5.800 6.300.8-4.600 4.400 1.200 6.300L12 17.200l-5.600 3.100L7.600 14 3 9.600l6.300-.8z"/>', learn: '<path d="M12 6.500C10 4.800 7 4.300 3 4.500v13.500c4-.2 7 .3 9 2 2-1.700 5-2.200 9-2V4.500c-4-.2-7 .3-9 2zM12 6.500V20"/>',
    kind: '<path d="M4 11h16v9.500H4zM3 7.500h18V11H3zM12 7.500v13M12 7.500C9 7.500 7 6.500 7 5s3.500-2.500 5 2.500C13.500 2.500 17 3.500 17 5s-2 2.500-5 2.500z"/>', calm: '<path d="M6 3h12M6 21h12M7.500 3c0 5 4.500 6 4.500 9s-4.500 4-4.500 9M16.500 3c0 5-4.500 6-4.500 9s4.500 4 4.500 9"/>',
  };
  const coin = n => { const e = el('span', { className: 'lt-c' }); e.innerHTML = `<i class="coin" aria-hidden="true"></i>${n}`; return e };
  const gift = () => h.gift?.left() || 0, earnSay = () => (gift() ? `Send one to a friend and get ${GIFT} coins. You can get coins ${gift() === 1 ? 'one more time' : gift() + ' more times'} today.` : 'You have all the coins for today. You can still send more!') + ` If your friend likes it, you get ${GIFT} more.`;
  function themes() {
    return [el('p', { className: 'lt-note', textContent: `Choose a topic. Learn what each quote or phrase means, and who it is good for. ${earnSay()}` }), el('div', { className: 'lt-th' }, ...Object.entries(QUOTES).map(([k, t]) => { const b = btn('', () => { F = { cat: k }; paint(); scrollTo(0, 0) }); b.innerHTML = svg(ICON[k]); b.append(el('span', { textContent: t.name })); b.dataset.k = k; return b }))];
  }
  const cap = t => t[0].toUpperCase() + t.slice(1), stop = t => /[.!?]$/.test(t) ? t : t + '.';
  const compose = (x, note) => `“${x.by ? x.q : cap(x.q)}”\n${x.by ? '— ' + x.by : '— An English phrase'}\n\nWhat it means: ${x.m}${x.x ? `\n\nFor example: ${x.x}` : ''}\n\nThese words are for someone who ${stop(x.f)} That is why I thought of you.${note ? '\n\n' + note : ''}`;
  function read(t, b) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = .9; speechSynthesis.speak(u) } catch {} }
  function shelf() {
    const T = QUOTES[F.cat], list = el('ul', { className: 'lt-qs' });
    T.l.forEach((x, i) => {
      const open = F.i === i, head = btn('', () => { const was = F.i; F.i = was === i ? null : i; F.note = ''; paint(); list2()?.querySelectorAll('.qh')[i].focus({ preventScroll: true }); if (was !== i) list2()?.children[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, 'qh'); head.setAttribute('aria-expanded', open);
      head.append(el('small', { textContent: x.by ? 'Quote' : 'Phrase' }), el('b', { textContent: x.by ? `“${x.q}”` : cap(x.q) })); if (x.by) head.append(el('cite', { textContent: x.by }));
      const li = el('li', { className: open ? 'on' : '' }, head); list.append(li); if (!open) return;
      const [inp, row] = picker(), err = el('p', { className: 'err' }), note = el('textarea', { id: 'lt-nt', maxLength: 600, rows: 3, value: F.note || '', placeholder: 'For example: You helped me before the test. Thank you!' }); err.setAttribute('role', 'alert'); note.oninput = () => { F.note = note.value };
      const part = (t, v) => [el('h3', { textContent: t }), el('p', { textContent: v })], go = btn('See the letter', () => { err.textContent = ''; if (!needTo(inp, err)) return; if (/https?:|www\./i.test(note.value)) return void (err.textContent = TEXT.NO_LINKS); F.body = compose(x, bare(note.value).trim()); paint(); scrollTo(0, 0) }, 'main'); if (gift()) go.append(' ', coin('+' + GIFT));
      li.append(el('div', { className: 'qb' }, ...part('What it means', x.m), ...(x.x ? part('Example', x.x) : []), ...part('Good for someone who…', stop(x.f)), btn('Listen', () => read(x.q)), el('div', { className: 'qs' }, el('h3', { textContent: 'Send it to a friend' }), row, el('label', { htmlFor: 'lt-nt', textContent: 'Your own words (you can leave this empty)' }), note, err, go)));
    });
    const list2 = () => document.querySelector('#lt-in .lt-qs');
    page(el('div', { className: 'lt-qt' }, btn('← All topics', () => { const k = F.cat; F = null; mode = 'fun'; paint(); document.querySelector(`.lt-th [data-k="${k}"]`)?.focus() }), el('h2', { textContent: T.name })), list);
  }
  function check() {                          // 寄出前一定先看過整封信
    const l = { to, from: me(), body: F.body }, err = el('p', { className: 'err' }); err.setAttribute('role', 'alert');
    const send = btn(`Send to ${to}`, async b => {
      b.disabled = true; b.textContent = 'Sending…'; err.textContent = '';
      try { await rpc('letter_send', { p_to: to, p_mode: F.own ? 'own' : 'fun', p_theme: F.own ? '' : 'quote', p_body: F.body }); const got = F.own ? 0 : h.gift?.take(GIFT) || 0; if (F.own) set(DRAFT); F = { sent: to, got }; M = null; Community.bell(); if (h.view() === 'letters' && tab === 'write') { paint(); scrollTo(0, 0) } }
      catch (e) { b.disabled = false; b.textContent = `Send to ${to}`; err.textContent = say(e); if (/L_CLOSED|NO_PLAYER/.test(e.message)) { P = null; row.append(btn('Choose another friend', () => { to = ''; if (F.own) F = null; else delete F.body; paint() })) } }
    }, 'main'), row = el('div', { className: 'row' }, send);
    if (F.own) row.append(btn('Keep writing', () => { F = null; paint() }));
    else row.append(btn('Change my words', () => { delete F.body; paint() }), btn('Choose another one', () => { F = { cat: F.cat }; paint(); scrollTo(0, 0) }));
    page(el('p', { className: 'lt-note', textContent: 'This is how your letter will look. You cannot change it after you send it.' }), sheet(l), err, row);
  }
  const sentPage = () => page(el('div', { className: 'card lt-done' }, el('h2', { textContent: 'Your letter is on its way!' }), el('p', { textContent: `${F.sent} will see a bell notification, and will have to solve a puzzle to read it. Only the two of you can open this letter.` }), ...(F.got ? [el('p', { className: 'lt-got' }, coin('+' + F.got), ' for sending kind words')] : []), el('div', { className: 'row' }, btn('Write another letter', () => { F = null; to = ''; paint() }, 'main'), btn('See my sent letters', () => { F = null; to = ''; tab = 'out'; paint() }))));

  /* ---------- 收到信：只先看開頭和結尾 ---------- */
  function preview(x) {
    const d = $('lt-pre'), playing = h.current() === x.id; seen((M?.letters || []).filter(y => y.id === x.id));
    const hidden = el('div', { className: 'lt-hid' }, ...[96, 88, 93, 60].map(w => el('i', { style: `width:${w}%` })), el('span', { textContent: 'Solve the puzzle to read this letter' }));
    const err = el('p', { className: 'err' }), go = async b => { b.disabled = true; const t = b.textContent; b.textContent = 'Opening…'; err.textContent = ''; try { const l = await load(x.id); if (!d.open) return; if (l.solved) { d.close(); return read(x.id) } d.close(); h.start(l) } catch (e) { err.textContent = say(e) } finally { b.disabled = false; b.textContent = t } }; err.setAttribute('role', 'alert');
    const busy = h.busy() && !playing, row = el('div', { className: 'row' }, btn(playing ? 'Back to this letter' : 'Read it now', playing ? () => { d.close(); h.go('game') } : go, 'main'), ...(busy ? [btn('Play it next', () => { h.queue({ id: x.id, name: x.name }); d.close() })] : []), btn('Not now', () => d.close()));
    $('lp-h').textContent = `${x.name} sent you a letter!`; $('lp-b').replaceChildren(sheet({ to: me(), from: x.name, body: '' }, hidden), el('p', { className: 'hint', textContent: busy ? '“Read it now” saves the puzzle you are playing, and you can go back to it after the letter. “Play it next” makes the letter your next map.' : 'Each right answer shows a piece of the letter. If you close this, the letter stays in your inbox.' }), err, row);
    if (!d.open) d.showModal(); d.scrollTop = 0;
  }
  /* 拼完了 */
  let half = null;                            // 剛拼完、還沒一句句看完的信
  async function done(l) { half = l.id; set(PEND, [...new Set([...(get(PEND) || []), l.id])]); try { const r = await rpc('letter_mark', { p_id: l.id, p_what: 'done', p_on: true }); set(PEND, (get(PEND) || []).filter(x => x !== l.id)); Community.bell(); return r } catch { return l } }

  /* ---------- 完整閱讀 ---------- */
  async function read(id, have) {
    const d = $('lt-read'); $('lr-b').replaceChildren(el('p', { textContent: 'Opening…' })); $('lr-h').textContent = 'A letter'; if (!d.open) d.showModal(); d.scrollTop = 0; L = null;
    try { const l = have || await open(id); if (!d.open) return; L = l; letter(); if (half === id && l.inn && l.solved) reveal(l); seen((M?.letters || []).filter(y => y.id === id)) } catch (e) { $('lr-b').replaceChildren(el('p', { className: 'err', textContent: say(e) })) }
  }
  /* 剛拼完：先只有 Dear，再一句句浮現。看完之前先收起下面的按鈕和回覆 */
  function reveal(l) {
    const d = $('lt-read'), box = $('lr-b'), art = box.querySelector('.ltp'), ps = [...art.querySelectorAll('p')].slice(1, -1), end = art.lastElementChild, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, all = [];
    l.body.split('\n').filter(t => t.trim()).forEach((t, i) => ps[i].replaceChildren(...lines(t).flatMap(v => v.split(MK).map((u, k) => { if (!u) return ''; const n = el(k % 2 ? 'mark' : 'span', { className: 'say', textContent: u }); all.push([n, words(u), k % 2]); return n })).filter(Boolean)));
    end.classList.add('say'); all.push([end, 4, 0]); let i = 0, timer;
    const stop = () => { clearTimeout(timer); d.removeEventListener('close', stop) }, here = () => d.open && L === l && art.isConnected;
    const finish = () => { stop(); half = null; all.forEach(([n]) => { n.classList.remove('wait'); n.classList.add('on') }); bar.remove(); box.classList.remove('saying') };
    const bar = el('div', { className: 'lt-skip' }, btn('Show the whole letter', () => { finish(); $('lr-h').tabIndex = -1; $('lr-h').focus({ preventScroll: true }) }), Effects.laughs(el('button', { type: 'button' }))); art.after(bar); box.classList.add('saying');
    const inView = n => { const a = n.getBoundingClientRect(), b = d.getBoundingClientRect(); return a.bottom > b.top && a.top < b.bottom };
    const next = () => {
      if (!here()) return stop(); if (i === all.length) return finish(); const [n, w, mine] = all[i], follow = !i || inView(all[i - 1][0]);
      const low = n.getBoundingClientRect().bottom - (d.getBoundingClientRect().bottom - 110); if (follow && low > 0) d.scrollBy({ top: low + 90, behavior: calm ? 'auto' : 'smooth' });
      if (mine && !n.classList.contains('wait')) { n.classList.add('wait'); timer = setTimeout(next, 1300); return }      // 吊一下胃口
      n.classList.remove('wait'); n.classList.add('on'); i++; if (mine) Effects.laugh();
      timer = setTimeout(next, mine ? 1150 : Math.min(4500, (all[i]?.[2] ? 350 : 800) + w * 150));
    };
    d.addEventListener('close', stop); timer = setTimeout(next, 1400);
  }
  function letter() {
    const l = L, other = l.inn ? l.from : l.to, err = el('p', { className: 'err' }); err.setAttribute('role', 'alert'); $('lr-h').textContent = l.inn ? `A letter from ${l.from}` : `Your letter to ${l.to}`;
    const mark = (w, v) => async b => { b.disabled = true; err.textContent = ''; try { const r = await rpc('letter_mark', { p_id: l.id, p_what: w, p_on: v }); if (L === l) { L = r; letter(); $('lr-b').querySelector(`[data-w=${w}]`)?.focus({ preventScroll: true }) } Community.bell() } catch (e) { b.disabled = false; err.textContent = say(e) } };
    const acts = el('div', { className: 'lt-acts' }), add = (w, icon, text, f, pressed) => { const b = btn('', f); b.innerHTML = icon; b.append(text); b.dataset.w = w; if (pressed != null) { b.setAttribute('aria-pressed', pressed); b.classList.toggle('on', pressed) } acts.append(b) };
    if (l.inn) { add('like', HEART, l.liked ? 'Liked' : 'Like', mark('like', !l.liked), l.liked); add('save', svg('<path d="M6 3h12v18l-6-4.500L6 21z"/>'), l.saved ? 'Saved' : 'Save', mark('save', !l.saved), l.saved); if (!l.shut) add('back', ENV, 'Write back', () => { $('lt-read').close(); to = l.from; F = null; mode = 'own'; show('write') }) }
    add('share', svg('<path d="M12 15V3.500M7.500 7.500 12 3l4.500 4.500M5 12v8.500h14V12"/>'), 'Share', () => share(l));
    const notes = el('ul', { id: 'lr-n' }, ...l.notes.map(n => { const li = el('li', {}, face(n.name), el('p', {}, el('b', { textContent: n.name }), ' ' + n.body), el('time', { dateTime: n.at, textContent: when(n.at) })); if (n.mine) { const b = btn('Delete'); twice(b, 'Tap again to delete', async () => { try { await rpc('letter_note_delete', { p_id: n.id }); L = await open(l.id); letter() } catch (e) { err.textContent = say(e) } }); li.append(b) } return li }));
    const t = el('textarea', { id: 'lr-t', maxLength: 500, rows: 3, placeholder: 'Write a short reply. Try it in English!' }), go = el('button', { type: 'submit', className: 'main', textContent: 'Reply' }), f = el('form', { noValidate: true }, t, go); t.setAttribute('aria-label', 'Your reply');
    f.onsubmit = async e => { e.preventDefault(); err.textContent = ''; if (!t.value.trim()) { err.textContent = TEXT.NO_COMMENT; return t.focus() } go.disabled = true; try { L = await rpc('letter_note', { p_id: l.id, p_body: t.value }); letter() } catch (x) { go.disabled = false; err.textContent = say(x) } };
    const del = btn('Delete this letter'), rep = btn('Report', () => report(l)), blk = btn(`Block ${other}`);
    twice(del, 'Tap again to delete', async () => { try { await rpc('letter_delete', { p_id: l.id }); gone('The letter is deleted from your letters.') } catch (e) { err.textContent = say(e) } });
    twice(blk, 'Tap again to block', async () => { try { await rpc('letter_block', { p_name: other, p_on: true }); P = null; gone(`${other} can no longer send you letters. You can change this in Settings.`) } catch (e) { err.textContent = say(e) } });
    $('lr-b').replaceChildren(sheet(l), acts, ...(!l.inn ? [el('p', { className: 'hint', textContent: l.liked ? `${l.to} liked your letter.` : l.solved ? `${l.to} has read your letter.` : `${l.to} has not opened this letter yet.` })] : []), err,
      ...(l.solved ? [el('section', {}, el('h3', { textContent: 'Replies' }), el('p', { className: 'hint', textContent: `Only you and ${other} can see these.` }), notes, ...(l.shut ? [] : [f]))] : []), el('div', { className: 'row lt-more' }, del, rep, blk));
  }
  function gone(t) { L = null; $('lr-b').replaceChildren(el('p', { textContent: t }), el('div', { className: 'row' }, btn('OK', () => $('lt-read').close(), 'main'))); M = null; Community.bell() }
  function report(l) {
    const d = $('lt-rep'), m = el('p'), box = el('div'); m.setAttribute('role', 'status');
    for (const [v, t] of [['bully', 'It is mean, or it makes me uncomfortable'], ['unsafe', 'It is not suitable for school'], ['other', 'Something else is wrong']]) box.append(el('label', { className: 'check' }, el('input', { type: 'radio', name: 'lw', value: v }), el('span', { textContent: t })));
    const go = btn('Send the report', async () => { const v = box.querySelector(':checked')?.value; if (!v) return void (m.textContent = 'Please choose a reason.'); go.disabled = true; try { await rpc('letter_report', { p_id: l.id, p_reason: v }); d.close(); gone('Thank you. The report has been sent, and the letter is removed from your letters. To stop letters from this player, open Settings or block them from another letter.'); const o = l.inn ? l.from : l.to, b = btn(`Block ${o}`, async () => { b.disabled = true; try { await rpc('letter_block', { p_name: o, p_on: true }); P = null; M = null; b.textContent = 'Blocked' } catch { b.disabled = false } }); $('lr-b').querySelector('.row').append(b) } catch (e) { go.disabled = false; m.textContent = say(e) } }, 'main');
    $('lq-b').replaceChildren(el('p', { textContent: 'If you report this letter, the site owner can read it and its replies. Nobody else can.' }), box, go, m); d.showModal();
  }
  /* ---------- 分享 ---------- */
  function share(l) {
    const d = $('lt-sh'), view = el('div', { className: 'lt-pv' }), hf = el('input', { type: 'checkbox' }), ht = el('input', { type: 'checkbox' }), ok = el('input', { type: 'checkbox' }), m = el('p'), nav = el('div', { className: 'row lt-pg' }); let files = [], urls = [], i = 0, v = 0; m.setAttribute('role', 'status');
    const label = (c, t) => el('label', { className: 'check' }, c, el('span', { textContent: t })), other = l.inn ? l.from : l.to;
    const turn = () => { view.replaceChildren(el('img', { src: urls[i], alt: `Picture ${i + 1} of ${urls.length}: your letter on old paper` })); nav.replaceChildren(...(urls.length > 1 ? [btn('‹', () => { i = (i + urls.length - 1) % urls.length; turn() }), el('span', { textContent: `${i + 1} of ${urls.length}` }), btn('›', () => { i = (i + 1) % urls.length; turn() })] : [])); if (urls.length > 1) { nav.firstChild.setAttribute('aria-label', 'Previous picture'); nav.lastChild.setAttribute('aria-label', 'Next picture') } };
    const make = async () => { const n = ++v; files = []; lock(); const c = await story(l, ht.checked, hf.checked), b = await Promise.all(c.map(x => new Promise(r => x.toBlob(r, 'image/png')))); if (n !== v || !d.open) return; urls.forEach(URL.revokeObjectURL); urls = b.map(x => URL.createObjectURL(x)); files = b.map((x, k) => new File([x], `a-letter-for-you${b.length > 1 ? '-' + (k + 1) : ''}.png`, { type: 'image/png' })); i = Math.min(i, urls.length - 1); turn(); lock() };
    const sh = btn('Share', async () => { m.textContent = ''; try { await navigator.share({ files }) } catch (e) { if (e.name !== 'AbortError') m.textContent = 'Sharing did not work here. Please download the picture instead.' } }, 'main'), dl = btn('Download', () => { files.forEach((f, k) => setTimeout(() => el('a', { href: urls[k], download: f.name }).click(), k * 400)); m.textContent = 'Saved. Now open Instagram, start a new story and choose the picture.' });
    const lock = () => { sh.disabled = dl.disabled = !ok.checked || !files.length; sh.hidden = !(files.length ? navigator.canShare?.({ files }) : navigator.share) }; hf.onchange = ht.onchange = make; ok.onchange = lock;
    $('ls-b').replaceChildren(view, nav, label(ht, `Hide the name of the person who got it (${l.to})`), label(hf, `Hide the name of the person who wrote it (${l.from})`), label(ok, `${other} agreed that I can share this letter in public.`), el('p', { className: 'hint', textContent: 'Nothing is posted for you. You choose where the picture goes. Please read it once more for private details.' }), el('div', { className: 'row' }, sh, dl), m);
    view.append(el('p', { textContent: 'Making your picture…' })); if (!d.open) d.showModal(); d.scrollTop = 0; d.onclose = () => { v++; urls.forEach(URL.revokeObjectURL); urls = [] }; make();
  }

  function init(hooks) {
    addEventListener('click', () => { if ($('game').classList.contains('lt') || $('lt-read').open) Effects.wake() }, true);      // 手機要在點擊時先準備好聲音
    h = hooks; if (!Community.on) return;
    Community.authBox($('lt-auth'), async () => { await Community.signedIn(); if (h.view() === 'letters') show() });
    $('lt-tabs').onclick = e => { const t = e.target.closest('button')?.dataset.t; if (t) { tab = t; if (t === 'write' && F?.sent) { F = null; to = '' } paint() } };
    $('lt-back').onclick = () => h.home(); $('b-let').onclick = () => show('write'); $('g-let').onclick = () => show(M?.letters.some(x => x.inn && x.new) ? 'in' : tab);
    /* 只有資料庫真的沒有這個功能才藏起來；網路不穩或登入過期都照樣顯示 */
    rpc('letters_mine').then(() => true, e => e.code !== 'PGRST202' && !/Could not find the function|schema cache/.test(e.message)).then(y => { on = y; $('g-let').hidden = $('b-let').hidden = !y; if (y) Community.bell() });
  }
  function account(n) { if (n && init.who === n) return; init.who = n; asked = ''; $('lt-toast').hidden = true; M = P = F = L = null; to = ''; if (!n) { set(DRAFT); for (const i of ['lt-pre', 'lt-read', 'lt-sh', 'lt-rep']) if ($(i).open) $(i).close() } if (on && h.view?.() === 'letters') paint() }
  return { init, account, write: n => { to = n; F = null; mode = 'own'; show('write') }, refresh, show, preview, read, done, load, on: () => on, news: () => on ? { list: fresh(), n: M?.unread || 0 } : null, error: say, render, story, gone: e => e.message === 'NO_LETTER' };
})();
