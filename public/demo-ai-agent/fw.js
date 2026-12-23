/* Fairway shell for the visitor assistant demo (design from the Lovable "Fairway Guide" project).
   Icons, extra UI texts, light/dark switch, bottom navigation, composer state, read-aloud.
   Loaded before rich.js / nb.js / cal.js / ux.js; index.html calls FW.init(...) and FW.ready(...). */
(function () {
  'use strict';
  const I = (n, c) => '<svg class="i' + (c ? ' ' + c : '') + '" aria-hidden="true" focusable="false"><use href="#i-' + n + '"/></svg>';
  const S = {
    de: { fsOn: 'Vollbild', fsOff: 'Vollbild beenden', kick: 'Ihr Messeassistent', promise: 'Was suchen Sie heute?', tryAsk: 'Fragen Sie zum Beispiel', ex: 'Aussteller', halls: 'Hallen', sessions: 'Vorträge',
      privacy: 'Ohne Anmeldung · Ihr Notizbuch bleibt auf Ihrem Gerät', trust: 'Antworten nur aus den Messedaten · KI kann sich irren',
      nav: ['Fragen', 'Plan', 'Programm', 'Meine Messe'], showMap: 'Auf dem Plan', save: 'Merken', saved: 'Gemerkt', more: 'Weitere {n} anzeigen',
      featured: 'Empfohlener Aussteller', read: 'Vorlesen', stop: 'Stopp', dark: 'Dunkles Design', light: 'Helles Design', all: 'Übersicht',
      schematic: 'Schematischer Plan · keine Live-Ortung', send: 'Senden', demo: 'Demo', menu: 'Hauptmenü' },
    en: { fsOn: 'Full screen', fsOff: 'Exit full screen', kick: 'Your fair assistant', promise: 'What are you looking for today?', tryAsk: 'Try asking', ex: 'exhibitors', halls: 'halls', sessions: 'talks',
      privacy: 'No login · your notebook stays on your device', trust: 'Answers use only the fair’s data · AI can make mistakes',
      nav: ['Ask', 'Map', 'Programme', 'My fair'], showMap: 'Show on map', save: 'Save', saved: 'Saved', more: 'Show {n} more',
      featured: 'Featured exhibitor', read: 'Read aloud', stop: 'Stop', dark: 'Dark mode', light: 'Light mode', all: 'Overview',
      schematic: 'Schematic plan · not live positioning', send: 'Send', demo: 'Demo', menu: 'Main menu' },
    ar: { fsOn: 'ملء الشاشة', fsOff: 'إنهاء ملء الشاشة', kick: 'مساعدك في المعرض', promise: 'ما الذي تبحث عنه اليوم؟', tryAsk: 'جرّب أن تسأل', ex: 'عارضًا', halls: 'قاعات', sessions: 'محاضرة',
      privacy: 'بدون تسجيل · دفتر ملاحظاتك يبقى على جهازك', trust: 'الإجابات من بيانات المعرض فقط · قد يخطئ الذكاء الاصطناعي',
      nav: ['اسأل', 'الخريطة', 'البرنامج', 'معرضي'], showMap: 'على الخريطة', save: 'حفظ', saved: 'تم الحفظ', more: 'عرض {n} أخرى',
      featured: 'عارض مميّز', read: 'قراءة بصوت عالٍ', stop: 'إيقاف', dark: 'الوضع الداكن', light: 'الوضع الفاتح', all: 'نظرة عامة',
      schematic: 'مخطط توضيحي · ليس تحديدًا مباشرًا للموقع', send: 'إرسال', demo: 'تجريبي', menu: 'القائمة الرئيسية' },
    tr: { fsOn: 'Tam ekran', fsOff: 'Tam ekrandan çık', kick: 'Fuar asistanınız', promise: 'Bugün ne arıyorsunuz?', tryAsk: 'Örneğin şunu sorun', ex: 'katılımcı', halls: 'salon', sessions: 'konuşma',
      privacy: 'Giriş yok · not defteriniz cihazınızda kalır', trust: 'Yanıtlar yalnızca fuar verilerinden · Yapay zekâ hata yapabilir',
      nav: ['Sor', 'Harita', 'Program', 'Fuarım'], showMap: 'Haritada göster', save: 'Kaydet', saved: 'Kaydedildi', more: '{n} tane daha göster',
      featured: 'Öne çıkan katılımcı', read: 'Sesli oku', stop: 'Durdur', dark: 'Koyu mod', light: 'Açık mod', all: 'Genel bakış',
      schematic: 'Şematik plan · canlı konum değil', send: 'Gönder', demo: 'Demo', menu: 'Ana menü' },
    fr: { fsOn: 'Plein écran', fsOff: 'Quitter le plein écran', kick: 'Votre assistant du salon', promise: 'Que cherchez-vous aujourd’hui ?', tryAsk: 'Essayez par exemple', ex: 'exposants', halls: 'halls', sessions: 'conférences',
      privacy: 'Sans inscription · votre carnet reste sur votre appareil', trust: 'Réponses issues uniquement des données du salon · l’IA peut se tromper',
      nav: ['Demander', 'Plan', 'Programme', 'Mon salon'], showMap: 'Voir sur le plan', save: 'Enregistrer', saved: 'Enregistré', more: 'Afficher {n} de plus',
      featured: 'Exposant mis en avant', read: 'Lire à voix haute', stop: 'Arrêter', dark: 'Mode sombre', light: 'Mode clair', all: 'Vue d’ensemble',
      schematic: 'Plan schématique · pas de localisation en direct', send: 'Envoyer', demo: 'Démo', menu: 'Menu principal' },
    it: { fsOn: 'Schermo intero', fsOff: 'Esci da schermo intero', kick: 'Il tuo assistente in fiera', promise: 'Cosa cerchi oggi?', tryAsk: 'Prova a chiedere', ex: 'espositori', halls: 'padiglioni', sessions: 'interventi',
      privacy: 'Nessun login · il tuo taccuino resta sul tuo dispositivo', trust: 'Risposte solo dai dati della fiera · l’IA può sbagliare',
      nav: ['Chiedi', 'Mappa', 'Programma', 'La mia fiera'], showMap: 'Mostra sulla mappa', save: 'Salva', saved: 'Salvato', more: 'Mostra altri {n}',
      featured: 'Espositore in evidenza', read: 'Leggi ad alta voce', stop: 'Stop', dark: 'Modalità scura', light: 'Modalità chiara', all: 'Panoramica',
      schematic: 'Pianta schematica · nessuna posizione in tempo reale', send: 'Invia', demo: 'Demo', menu: 'Menu principale' },
    es: { fsOn: 'Pantalla completa', fsOff: 'Salir de pantalla completa', kick: 'Tu asistente de la feria', promise: '¿Qué buscas hoy?', tryAsk: 'Prueba a preguntar', ex: 'expositores', halls: 'pabellones', sessions: 'charlas',
      privacy: 'Sin registro · tu cuaderno se queda en tu dispositivo', trust: 'Respuestas solo con datos de la feria · la IA puede equivocarse',
      nav: ['Preguntar', 'Mapa', 'Programa', 'Mi feria'], showMap: 'Ver en el mapa', save: 'Guardar', saved: 'Guardado', more: 'Mostrar {n} más',
      featured: 'Expositor destacado', read: 'Leer en voz alta', stop: 'Detener', dark: 'Modo oscuro', light: 'Modo claro', all: 'Vista general',
      schematic: 'Plano esquemático · sin ubicación en tiempo real', send: 'Enviar', demo: 'Demo', menu: 'Menú principal' },
    pl: { fsOn: 'Pełny ekran', fsOff: 'Zamknij pełny ekran', kick: 'Twój asystent targowy', promise: 'Czego dziś szukasz?', tryAsk: 'Zapytaj na przykład', ex: 'wystawców', halls: 'hal', sessions: 'wykładów',
      privacy: 'Bez logowania · notatnik zostaje na Twoim urządzeniu', trust: 'Odpowiedzi tylko z danych targów · AI może się mylić',
      nav: ['Zapytaj', 'Mapa', 'Program', 'Moje targi'], showMap: 'Pokaż na mapie', save: 'Zapisz', saved: 'Zapisano', more: 'Pokaż jeszcze {n}',
      featured: 'Polecany wystawca', read: 'Czytaj na głos', stop: 'Zatrzymaj', dark: 'Tryb ciemny', light: 'Tryb jasny', all: 'Przegląd',
      schematic: 'Plan schematyczny · bez lokalizacji na żywo', send: 'Wyślij', demo: 'Demo', menu: 'Menu główne' },
    ru: { fsOn: 'Полный экран', fsOff: 'Выйти из полноэкранного режима', kick: 'Ваш помощник на выставке', promise: 'Что вы ищете сегодня?', tryAsk: 'Спросите, например', ex: 'экспонентов', halls: 'павильонов', sessions: 'докладов',
      privacy: 'Без регистрации · блокнот остаётся на вашем устройстве', trust: 'Ответы только по данным выставки · ИИ может ошибаться',
      nav: ['Спросить', 'Карта', 'Программа', 'Моя выставка'], showMap: 'Показать на карте', save: 'Сохранить', saved: 'Сохранено', more: 'Показать ещё {n}',
      featured: 'Рекомендуемый экспонент', read: 'Прочитать вслух', stop: 'Стоп', dark: 'Тёмная тема', light: 'Светлая тема', all: 'Обзор',
      schematic: 'Схематичный план · без определения местоположения', send: 'Отправить', demo: 'Демо', menu: 'Главное меню' },
    zh: { fsOn: '全屏', fsOff: '退出全屏', kick: '您的展会助手', promise: '您今天想找什么？', tryAsk: '试着问问', ex: '家参展商', halls: '个展厅', sessions: '场活动',
      privacy: '无需登录 · 笔记本仅保存在您的设备上', trust: '回答仅基于展会数据 · AI 可能出错',
      nav: ['提问', '地图', '日程', '我的展会'], showMap: '在地图上查看', save: '收藏', saved: '已收藏', more: '再显示 {n} 个',
      featured: '推荐参展商', read: '朗读', stop: '停止', dark: '深色模式', light: '浅色模式', all: '总览',
      schematic: '示意图 · 非实时定位', send: '发送', demo: '演示', menu: '主菜单' },
  };
  const VOICE = { de: 'de-DE', en: 'en-GB', ar: 'ar-SA', tr: 'tr-TR', fr: 'fr-FR', it: 'it-IT', es: 'es-ES', pl: 'pl-PL', ru: 'ru-RU', zh: 'zh-CN' };
  let L = 'en', C = null;
  const $ = (id) => document.getElementById(id);
  const t = (k) => { const v = (S[L] && S[L][k]); return v !== undefined ? v : (S.en[k] !== undefined ? S.en[k] : ''); };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = document.documentElement;

  // ---------- light / dark ----------
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : !!(mq && mq.matches));
  function syncTheme() {
    const b = $('themebtn'), d = isDark();
    if (b) { b.innerHTML = I(d ? 'sun' : 'moon'); b.setAttribute('aria-label', t(d ? 'light' : 'dark')); b.title = t(d ? 'light' : 'dark'); }
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = getComputedStyle(root).getPropertyValue('--background').trim() || (d ? '#0e1311' : '#f8fbf9');
  }
  function toggleTheme() {
    const next = isDark() ? 'light' : 'dark';
    root.dataset.theme = next; try { localStorage.setItem('da_theme', next); } catch (e) { /* ignore */ }
    syncTheme();
  }

  // ---------- full screen (desktop, tablet, Android; iPhone Safari has no full-screen API for pages) ----------
  const fsReq = root.requestFullscreen || root.webkitRequestFullscreen;
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  let fsBound = false;
  function syncFs() {
    const on = !!fsEl(), b = $('fsbtn'), k = on ? 'fsOff' : 'fsOn';
    root.classList.toggle('is-fs', on);
    if (b) { b.innerHTML = I(on ? 'shrink' : 'expand'); b.setAttribute('aria-label', t(k)); b.title = t(k); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  }
  function toggleFs() {
    try {
      const r = fsEl() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : fsReq.call(root);
      if (r && r.catch) r.catch(() => { /* refused: nothing to do */ });
    } catch (e) { /* ignore */ }
  }
  function initFs() {
    const b = $('fsbtn'); if (!b || !fsReq || document.fullscreenEnabled === false || document.webkitFullscreenEnabled === false) return;
    root.classList.add('can-fs');
    if (!fsBound) {
      fsBound = true; b.onclick = toggleFs;
      document.addEventListener('fullscreenchange', syncFs); document.addEventListener('webkitfullscreenchange', syncFs);
    }
    syncFs();
  }

  // ---------- composer: mic while empty, send once there is text ----------
  function composer() {
    const f = $('f'), q = $('q'); if (!f || !q) return;
    f.parentNode.setAttribute('role', 'region'); f.parentNode.setAttribute('aria-label', t('nav')[0]);
    const upd = () => f.classList.toggle('typed', !!q.value.trim());
    q.addEventListener('input', upd); f.addEventListener('submit', () => setTimeout(upd, 0));
    if (f.querySelector('.mic')) f.classList.add('has-mic');
    const b = $('b'); if (b) { b.setAttribute('aria-label', t('send')); b.title = t('send'); }
    upd();
  }
  function note(chat) {
    const n = $('note'); if (!n) return;
    n.innerHTML = I(chat ? 'spark' : 'shield') + '<span>' + esc(t(chat ? 'trust' : 'privacy')) + '</span>';
  }
  function chatting() { const a = $('app'); if (a && !a.classList.contains('chatting')) { a.classList.add('chatting'); note(true); } }

  // ---------- read aloud (speech output of the device, nothing is sent anywhere) ----------
  let cur = null;
  const plain = (s) => String(s || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/[*_`#>|]/g, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}☆★✦]/gu, '').replace(/\s+/g, ' ').trim();
  function speak(d, text) {
    if (!('speechSynthesis' in window) || !window.SpeechSynthesisUtterance || !d) return;
    let row = d.querySelector('.acts'); if (!row) { row = document.createElement('div'); row.className = 'acts'; d.appendChild(row); }
    const b = document.createElement('button'); b.type = 'button'; b.className = 'act say';
    const set = (on) => { b.innerHTML = I(on ? 'volx' : 'vol') + '<span>' + esc(t(on ? 'stop' : 'read')) + '</span>'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', on); };
    b._set = set; set(false);
    b.onclick = () => {
      const ss = window.speechSynthesis;
      if (cur === b) { ss.cancel(); cur = null; set(false); return; }
      ss.cancel(); if (cur && cur._set) cur._set(false);
      const u = new SpeechSynthesisUtterance(plain(text)); u.lang = VOICE[L] || L;
      u.onend = u.onerror = () => { if (cur === b) cur = null; set(false); };
      cur = b; set(true); ss.speak(u);
    };
    row.insertBefore(b, row.firstChild);
  }
  addEventListener('pagehide', () => { try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* ignore */ } });

  // ---------- bottom navigation ----------
  const NAV = [['ask', 'chat'], ['map', 'map'], ['prog', 'cal'], ['nb', 'star']];
  let ACT = {};
  function setNav(k) { document.querySelectorAll('#tabbar button').forEach((b) => { const on = b.dataset.nav === k; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); }
  function buildNav() {
    const tb = $('tabbar'); if (!tb) return;
    tb.setAttribute('aria-label', t('menu'));
    tb.innerHTML = NAV.map(([k, ic], i) => '<button type="button" data-nav="' + k + '"' + (k === 'ask' ? ' class="on" aria-current="page"' : '') + (k === 'ask' || k === 'nb' ? '' : ' hidden') + '>' + I(ic) + '<span>' + esc(t('nav')[i]) + '</span>' + (k === 'nb' ? '<b class="cnt" id="navcnt"></b>' : '') + '</button>').join('');
    tb.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-nav]'); if (!b) return; const k = b.dataset.nav;
      if (k === 'ask') {
        setNav('ask'); const m = $('main'), a = $('app');
        if (m) m.scrollTo({ top: a && a.classList.contains('chatting') ? m.scrollHeight : 0, behavior: 'smooth' });
        const q = $('q'); if (q && matchMedia('(hover:hover)').matches) q.focus({ preventScroll: true });
        return;
      }
      if (ACT[k]) { setNav(k); ACT[k](); }
    });
  }
  // the notebook keeps its own counter (#nbcnt); mirror it on the "My fair" tab
  function mirrorCount() {
    const src = $('nbcnt'), dst = $('navcnt'); if (!src || !dst) return;
    const copy = () => { dst.textContent = src.textContent.trim(); };
    new MutationObserver(copy).observe(src, { childList: true, characterData: true, subtree: true }); copy();
  }
  function watchClose(id) { const d = $(id); if (d && !d._fw) { d._fw = 1; d.addEventListener('close', () => { if (!document.querySelector('dialog[open]')) setNav('ask'); }); } }

  function init(ctx) {
    C = ctx; L = S[ctx.L] ? ctx.L : 'en';
    const lc = $('langcode'); if (lc) lc.textContent = ctx.L.toUpperCase();
    const tb = $('themebtn'); if (tb) tb.onclick = toggleTheme;
    if (mq && mq.addEventListener) mq.addEventListener('change', syncTheme);
    syncTheme(); initFs(); buildNav(); note(false);
  }
  // called once the fair data is there and nb.js / cal.js / ux.js have set up their parts
  function ready(o) {
    composer();
    ACT = { map: o.map || null, prog: o.prog || null, nb: o.nb || null };
    document.querySelectorAll('#tabbar button[data-nav]').forEach((b) => { const k = b.dataset.nav; if (k !== 'ask') b.hidden = !ACT[k]; });
    ['dlg', 'cal', 'nb', 'nbs', 'intro'].forEach(watchClose);
    mirrorCount();
  }
  window.FW = { I, t, esc, init, ready, chatting, speak, setNav, watchClose, isDark };
})();
