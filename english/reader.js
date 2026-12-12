// Claude書店　英語教材コーナー：全教材共通の仕組み
// 教材ページの <main data-lesson="lessons/○○.json"> を読み込んで、本文・単語帳・和訳・音声を組み立てる。
// 教材の中身（JSON）の書き方は、手元の「教材データの書き方.md」を参照。
(function () {
  'use strict';

  /* ---------- ダーク／ライト（書店じゅうで共通。shoten-theme に覚えさせる） ---------- */
  var root = document.documentElement;
  function nowTheme() { var t = root.getAttribute('data-theme'); if (t) return t; return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
  function themeLabel(btn) { btn.textContent = nowTheme() === 'dark' ? '☀ ライト' : '☾ ダーク'; btn.setAttribute('aria-label', nowTheme() === 'dark' ? 'ライトテーマにする' : 'ダークテーマにする'); }
  document.querySelectorAll('.theme-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { var n = nowTheme() === 'dark' ? 'light' : 'dark'; root.setAttribute('data-theme', n); try { localStorage.setItem('shoten-theme', n); } catch (e) {} themeLabel(btn); });
    themeLabel(btn);
  });

  var main = document.querySelector('main[data-lesson]');
  if (!main) return;

  /* ---------- 小道具 ---------- */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c != null) e.append(c); });
    return e;
  }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function setOpen(x, on) { x.classList.toggle('open', on); x.setAttribute('aria-expanded', String(on)); }
  function asList(v) { return v == null ? [] : Array.isArray(v) ? v : [v]; }

  fetch(main.getAttribute('data-lesson'), { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status + ' ' + r.statusText); return r.json(); })
    .then(build)
    .catch(function (err) {
      main.append(el('p', { class: 'error', text: '教材データを読み込めませんでした（' + err.message + '）。ファイルを直接開いた場合は、手元のサーバーか書店のサイトから開いてください。' }));
    });

  function build(L) {
    var vocab = L.vocab || {};
    var hasAudio = !!(L.audio && (L.audio.full || (L.paragraphs || []).some(function (p) { return p.audio; })));
    var base = new URL(main.getAttribute('data-lesson'), location.href);

    /* 見出し */
    var head = el('header', { class: 'head' }, [
      L.label ? el('div', { class: 'label', text: L.label }) : null,
      el('h1', { text: L.title }),
      L.meta ? el('div', { class: 'meta', text: L.meta }) : null
    ]);
    main.append(head);

    /* 日本語の導入 */
    if (L.intro) main.append(el('section', { class: 'intro', 'aria-label': '導入' }, asList(L.intro).map(function (t) { return el('p', { text: t }); })));

    /* 操作の帯 */
    var hoverBtn = el('button', { type: 'button', 'aria-pressed': 'false', text: 'ホバーで訳 OFF' });
    var jaBtn = el('button', { type: 'button', 'aria-pressed': 'false', text: '和訳をすべて開く' });
    var resetBtn = el('button', { type: 'button', text: 'すべて隠す' });
    var tools = el('div', { class: 'tools', role: 'toolbar', 'aria-label': '表示の切り替え' }, [hoverBtn, jaBtn, resetBtn]);
    var listenBtn = null;
    if (hasAudio) { listenBtn = el('button', { type: 'button', 'aria-pressed': 'false', text: '英文をぼかす（聞き取り）' }); tools.append(listenBtn); }
    main.append(el('h2', { class: 'sec sec-reading', 'data-en': 'Reading', text: '本文' }), tools);
    main.append(el('p', { class: 'note', text: '下線の語句は、クリックで意味が出ます（スマホはタップ）。色の付いた線は覚えたい重要表現（下の単語帳にも載せた）、灰色の点線はこの分野ならではの言い方の注です。「ホバーで訳」を ON にすると、マウスを乗せるだけで出ます。和訳と構文の解説は、必要なときだけ開いてください。' }));

    /* 音声 */
    var player = hasAudio ? makePlayer(L, base) : null;
    if (player) main.append(player.bar);

    /* 英文段落 */
    var reading = el('section', { 'aria-label': '英文' });
    var marker = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
    (L.paragraphs || []).forEach(function (p, i) {
      var para = el('p', { class: 'en', lang: 'en' });
      if (player && (p.audio || (L.audio && L.audio.full && p.start != null))) {
        var say = el('button', { type: 'button', class: 'say', 'aria-label': '第' + (i + 1) + '段落を再生', text: '▶ ' + (i + 1) });
        say.addEventListener('click', function () { player.playPara(i); });
        para.append(say);
      }
      var last = 0, m, text = p.en || '';
      marker.lastIndex = 0;
      while ((m = marker.exec(text))) {
        if (m.index > last) para.append(el('span', { class: 'plain', text: text.slice(last, m.index) }));
        var word = makeWord(m[1], m[2] || m[1]);
        last = marker.lastIndex;
        // 語句の直後の句読点は語句と離さない（行頭にコンマが来ないように）
        var punct = /^[,.;:!?)\]"'’”]+/.exec(text.slice(last));
        if (punct) {
          word = el('span', { style: 'white-space:nowrap' }, [word, el('span', { class: 'plain', text: punct[0] })]);
          last += punct[0].length;
        }
        para.append(word);
      }
      if (last < text.length) para.append(el('span', { class: 'plain', text: text.slice(last) }));
      para.addEventListener('click', function (e) { if (document.body.classList.contains('listen') && !e.target.closest('.say, .word')) para.classList.toggle('peek'); });
      reading.append(para);

      var helps = el('div', { class: 'helps' });
      if (p.ja) helps.append(el('details', { class: 'ja' }, [el('summary', { text: 'この段落の和訳' }), el('div', { class: 'body', text: p.ja })]));
      if (p.grammar && p.grammar.length) {
        var dl = el('dl', { class: 'grammar' });
        p.grammar.forEach(function (g) { dl.append(el('dt', { lang: 'en', text: g.en }), el('dd', { text: g.ja })); });
        helps.append(el('details', { class: 'gr' }, [el('summary', { text: '構文の解説' }), el('div', { class: 'body' }, [dl])]));
      }
      reading.append(helps);
    });
    main.append(reading);

    // 読み上げ中の段落に印を付ける。全文再生で段落が変わったら、その段落まで画面を送る
    if (player) {
      var paraEls = $$('.en');
      player.onPara = function (i, follow) {
        paraEls.forEach(function (x, j) { x.classList.toggle('playing', j === i); });
        if (follow && paraEls[i]) {
          var r = paraEls[i].getBoundingClientRect();
          if (r.top < 60 || r.bottom > innerHeight) paraEls[i].scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
    }

    function makeWord(surface, key) {
      var v = vocab[key] || vocab[key.toLowerCase()];
      if (!v) { console.warn('単語帳にない語句：', key); return el('span', { class: 'plain', text: surface }); }
      if (typeof v === 'string') v = { ja: v };
      var isNote = v.type === 'note';   // 分野・業界独特の語の注（単語帳には入れない）
      var tip = el('span', { class: 'tip', role: 'tooltip' }, [isNote ? el('span', { class: 'tag', text: '分野の言い方' }) : null, el('b', { text: v.ja })]);
      if (v.note) tip.append(el('small', { text: v.note }));
      var b = el('button', { type: 'button', class: isNote ? 'word field' : 'word', 'aria-expanded': 'false' }, [el('span', { class: 'w-text', text: surface }), tip]);
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var on = !b.classList.contains('open');
        $$('.word.open').forEach(function (x) { setOpen(x, false); });
        setOpen(b, on);
        if (on) nudge(tip);
      });
      b.addEventListener('mouseenter', function () { nudge(tip); });
      return b;
    }

    // 吹き出しが画面の端からはみ出すときは、内側へずらす
    function nudge(tip) {
      tip.style.marginLeft = '0px';
      var r = tip.getBoundingClientRect(), pad = 8, w = document.documentElement.clientWidth;
      if (!r.width) return;
      if (r.right > w - pad) tip.style.marginLeft = (w - pad - r.right) + 'px';
      else if (r.left < pad) tip.style.marginLeft = (pad - r.left) + 'px';
    }

    /* 単語帳 */
    // 単語帳に並べるのは重要表現だけ。分野の注（type: "note"）は本文の吹き出しにだけ出す
    var keys = Object.keys(vocab).filter(function (k) { return !(vocab[k] && vocab[k].type === 'note'); });
    if (keys.length) {
      var allBtn = el('button', { type: 'button', 'aria-pressed': 'false', text: '訳をすべて表示' });
      var tbody = el('tbody');
      keys.forEach(function (k) {
        var v = typeof vocab[k] === 'string' ? { ja: vocab[k] } : vocab[k];
        var ans = el('span', { class: 'answer' }, [document.createTextNode(v.ja), v.note ? el('small', { text: v.note }) : null]);
        var mask = el('button', { type: 'button', class: 'mask', 'aria-expanded': 'false', 'aria-label': k + ' の訳を切り替える' }, [ans, el('span', { class: 'hint', text: '思い出してから、押して答え合わせ' })]);
        mask.addEventListener('click', function () { setOpen(mask, !mask.classList.contains('open')); syncAll(); });
        tbody.append(el('tr', null, [el('td', { lang: 'en', text: k }), el('td', null, [mask])]));
      });
      main.append(el('h2', { class: 'sec sec-vocab', 'data-en': 'Vocabulary', text: '単語帳' }), el('div', { class: 'tools' }, [allBtn]),
        el('table', { class: 'vocab' }, [el('thead', null, [el('tr', null, [el('th', { scope: 'col', text: 'English' }), el('th', { scope: 'col', text: '日本語' })])]), tbody]));
      allBtn.addEventListener('click', function () { var on = allBtn.getAttribute('aria-pressed') !== 'true'; $$('.mask').forEach(function (x) { setOpen(x, on); }); syncAll(); });
      var syncAll = function () { var on = $$('.mask').every(function (x) { return x.classList.contains('open'); }); allBtn.setAttribute('aria-pressed', String(on)); allBtn.textContent = on ? '訳をすべて隠す' : '訳をすべて表示'; };
    }

    /* 読んだあとに */
    // 文字列ならそのまま一文、{q, a} なら問いと、開くと出る答え
    if (L.after) main.append(el('h2', { class: 'sec sec-after', 'data-en': 'Check', text: '読んだあとに' }), el('div', { class: 'after' }, asList(L.after).map(function (t) {
      if (typeof t === 'string') return el('p', { text: t });
      return el('details', { class: 'qa' }, [el('summary', { text: t.q }), el('div', { class: 'body', text: t.a })]);
    })));

    /* 出典 */
    if (L.sources && L.sources.length) {
      var ol = el('ol', { class: 'sources' });
      L.sources.forEach(function (s) {
        var li = el('li', null, [document.createTextNode(s.text)]);
        if (s.url) li.append(el('br'), el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', text: s.url }));
        if (s.note) li.append(el('br'), el('span', { class: 'note', text: s.note }));
        ol.append(li);
      });
      main.append(el('h2', { class: 'sec sec-sources', 'data-en': 'Sources', text: '出典' }), ol);
    }

    /* 奥付 */
    if (L.colophon) {
      var cdl = el('dl');
      L.colophon.forEach(function (row) { cdl.append(el('dt', { text: row[0] }), el('dd', { text: row[1] })); });
      var col = el('section', { class: 'colophon', 'aria-label': '奥付' }, [cdl]);
      asList(L.notes).forEach(function (t) { col.append(el('p', { class: 'note', text: t })); });
      main.append(col);
    }
    main.append(el('p', { class: 'back' }, [el('a', { href: 'index.html', text: '← 英語の棚に戻る' })]));

    /* 操作 */
    hoverBtn.addEventListener('click', function () { var on = document.body.classList.toggle('hover'); hoverBtn.setAttribute('aria-pressed', String(on)); hoverBtn.textContent = 'ホバーで訳 ' + (on ? 'ON' : 'OFF'); });
    // ホバーで訳は最初 OFF（2026-12-12、m2a3 の希望）。押すと ON になる。クリック／タップで訳を出すのはいつでもできる
    jaBtn.addEventListener('click', function () { var on = jaBtn.getAttribute('aria-pressed') !== 'true'; $$('details.ja').forEach(function (d) { d.open = on; }); jaBtn.setAttribute('aria-pressed', String(on)); jaBtn.textContent = on ? '和訳をすべて閉じる' : '和訳をすべて開く'; });
    resetBtn.addEventListener('click', function () {
      $$('.word, .mask').forEach(function (x) { setOpen(x, false); });
      $$('details').forEach(function (d) { d.open = false; });
      $$('.en.peek').forEach(function (x) { x.classList.remove('peek'); });
      jaBtn.setAttribute('aria-pressed', 'false'); jaBtn.textContent = '和訳をすべて開く';
      if (keys.length) syncAll();
    });
    if (listenBtn) listenBtn.addEventListener('click', function () { var on = document.body.classList.toggle('listen'); listenBtn.setAttribute('aria-pressed', String(on)); $$('.en.peek').forEach(function (x) { x.classList.remove('peek'); }); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.word')) $$('.word.open').forEach(function (x) { setOpen(x, false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $$('.word.open').forEach(function (x) { setOpen(x, false); }); });
  }

  /* ---------- 音声（教材を作るときに作った音声ファイルを再生するだけ。ブラウザの読み上げは使わない） ---------- */
  // 二通りの音声に対応する：
  //   全文1ファイル（audio.full ＋ 各段落の start/end 秒）
  //   段落ごとのファイル（各段落の audio）。このときの「全文を再生」は段落を順につないで流す
  function makePlayer(L, base) {
    var A = L.audio || {}, P = L.paragraphs || [];
    var chain = !A.full && P.length > 0 && P.every(function (p) { return p.audio; });
    var audio = new Audio(); audio.preload = 'none';
    var mode = null, cur = -1, stopAt = null, loop = false, rate = 1;
    var api = { onPara: null };
    function url(src) { return new URL(src, base).href; }
    function fmt(t) { if (!isFinite(t)) return '--:--'; t = Math.floor(t); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
    function mark(i) { cur = i; if (api.onPara) api.onPara(i, mode === 'all'); }
    function start(src, t) {
      var u = url(src);
      if (audio.src !== u) audio.src = u;
      t = t || 0;
      if (audio.readyState >= 1) audio.currentTime = t;
      else if (t) audio.addEventListener('loadedmetadata', function () { audio.currentTime = t; }, { once: true });
      audio.playbackRate = rate;
      audio.play();
    }
    function playIndex(i) {   // 段落 i を鳴らす（今の mode のまま）
      var p = P[i];
      if (p.audio) { stopAt = null; start(p.audio, 0); }
      else { stopAt = p.end != null ? p.end : null; start(A.full, p.start); }
      mark(i);
    }
    function finish() { audio.pause(); mode = null; stopAt = null; mark(-1); label(); }

    var playBtn = el('button', { type: 'button', text: '▶ 全文を再生' });
    var loopBtn = el('button', { type: 'button', 'aria-pressed': 'false', text: '繰り返し' });
    var time = el('span', { class: 'time', text: '' });
    var rates = el('span', { class: 'rates', role: 'group', 'aria-label': '再生速度' });
    [0.75, 0.9, 1, 1.15].forEach(function (r) {
      var b = el('button', { type: 'button', 'aria-pressed': String(r === 1), text: '×' + r });
      b.addEventListener('click', function () { rate = r; audio.playbackRate = r; rates.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); });
      rates.append(b);
    });
    var bar = el('div', { class: 'audio', 'aria-label': '音声' }, [(A.full || chain) ? playBtn : null, loopBtn, rates, time]);
    if (A.voice) bar.append(el('span', { class: 'time', text: '声：' + A.voice }));
    function label() { playBtn.textContent = (mode === 'all' && !audio.paused) ? '❚❚ 止める' : '▶ 全文を再生'; }

    playBtn.addEventListener('click', function () {
      if (mode === 'all' && !audio.paused) { audio.pause(); return; }
      if (mode === 'all' && cur >= 0) { audio.play(); return; }          // 止めたところから
      mode = 'all';
      if (chain) playIndex(0); else { stopAt = null; start(A.full, 0); mark(0); }
    });
    loopBtn.addEventListener('click', function () { loop = !loop; loopBtn.setAttribute('aria-pressed', String(loop)); });
    audio.addEventListener('play', label);
    audio.addEventListener('pause', label);
    audio.addEventListener('timeupdate', function () {
      var t = audio.currentTime;
      if (mode === 'all' && !chain) {   // 全文1ファイル：今どの段落かを秒から割り出す
        var k = -1; P.forEach(function (p, j) { if (p.start != null && t >= p.start) k = j; });
        if (k !== cur && k >= 0) mark(k);
      }
      var where = (mode && cur >= 0 && (chain || mode === 'one')) ? '第' + (cur + 1) + '段落　' : '';
      time.textContent = where + fmt(t) + ' / ' + fmt(audio.duration);
      if (mode === 'one' && stopAt != null && t >= stopAt) {
        if (loop) audio.currentTime = P[cur].start; else finish();
      }
    });
    audio.addEventListener('ended', function () {
      if (mode === 'all' && chain) {
        if (cur < P.length - 1) playIndex(cur + 1);
        else if (loop) playIndex(0);
        else finish();
      } else if (mode === 'all') {
        if (loop) { start(A.full, 0); mark(0); } else finish();
      } else if (mode === 'one') {
        if (loop) playIndex(cur); else finish();
      }
    });

    api.bar = bar;
    api.playPara = function (i) {
      if (mode === 'one' && cur === i && !audio.paused) { audio.pause(); return; }   // 同じ段落をもう一度押すと止まる
      mode = 'one'; playIndex(i);
    };
    return api;
  }
})();
