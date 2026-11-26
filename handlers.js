/* ================= EVENT HANDLERS & APP CONTROLLER ================= */

// Реестр локально удаленных ID для защиты от возврата при обновлении
function getDeletedAdsList() {
  try {
    return JSON.parse(localStorage.getItem('bs_deleted_ad_ids') || '[]');
  } catch(e) { return []; }
}

function markAdDeletedLocally(adId) {
  try {
    const list = getDeletedAdsList();
    if (!list.includes(adId)) {
      list.push(adId);
      localStorage.setItem('bs_deleted_ad_ids', JSON.stringify(list));
    }
  } catch(e) {}
}

function showToast(message, type = 'info') { 
  const c = byId('toast-container'); 
  if (!c) return; 
  const t = document.createElement('div'); 
  let icon = 'fa-circle-info'; 
  if (type === 'success') icon = 'fa-circle-check'; 
  if (type === 'error') icon = 'fa-circle-xmark'; 
  if (type === 'warning') icon = 'fa-triangle-exclamation'; 
  t.className = 'px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 pointer-events-auto shadow-xl'; 
  t.style.cssText = 'background:#262626;color:#fff;animation:cardIn .25s ease'; 
  t.innerHTML = `<i class="fa-solid ${icon}"></i><span>${message}</span>`; 
  c.appendChild(t); 
  setTimeout(() => { 
    t.style.opacity = '0'; 
    t.style.transition = 'opacity .3s'; 
    setTimeout(() => t.remove(), 320); 
  }, 3200); 
}

function showConfirmModal(title, msg, onConfirm) { 
  byId('confirm-modal-title').innerText = title; 
  byId('confirm-modal-msg').innerText = msg; 
  openModal('modal-confirm'); 
  const ok = byId('confirm-btn-ok'), cancel = byId('confirm-btn-cancel'); 
  const clean = () => { closeModal('modal-confirm'); ok.onclick = null; cancel.onclick = null; }; 
  cancel.onclick = clean; 
  ok.onclick = () => { clean(); if (typeof onConfirm === 'function') onConfirm(); }; 
}

function openModal(id) { 
  const m = byId(id); 
  if (!m) return; 
  m.classList.remove('hidden'); 
  if (!modalStack.includes(id)) modalStack.push(id); 
  m.style.zIndex = String(500 + modalStack.indexOf(id) * 30); 
  document.body.classList.add('overflow-hidden'); 
  try { history.pushState({ appModal: id }, ''); } catch (e) {} 
}

function closeModal(id) { 
  const m = byId(id); 
  if (m) m.classList.add('hidden'); 
  if (id === 'modal-ad-detail' && typeof detailMap !== 'undefined' && detailMap) {
    try { detailMap.remove(); detailMap = null; } catch(e) {}
  }
  if (id === 'modal-create-ad' && typeof createMap !== 'undefined' && createMap) {
    try { createMap.remove(); createMap = null; createMarker = null; } catch(e) {}
  }
  if (id === 'modal-shop-showcase' && typeof showcaseMap !== 'undefined' && showcaseMap) {
    try { showcaseMap.remove(); showcaseMap = null; } catch(e) {}
  }
  const wasTop = modalStack[modalStack.length - 1] === id; 
  modalStack = modalStack.filter(x => x !== id); 
  if (modalStack.length === 0) document.body.classList.remove('overflow-hidden'); 
  if (wasTop && history.state && history.state.appModal === id) { 
    suppressPop = true; 
    try { history.back(); } catch (e) {} 
  } 
}

window.addEventListener('popstate', function () {
  if (suppressPop) { suppressPop = false; return; }
  if (modalStack.length) {
    const top = modalStack[modalStack.length - 1];
    if (top === 'modal-rules-agreement') return;
    const m = byId(top); if (m) m.classList.add('hidden');
    modalStack.pop();
    if (modalStack.length === 0) document.body.classList.remove('overflow-hidden');
  }
});

function restoreUserSession() { 
  try { 
    const favs = localStorage.getItem('bs_favorites');
    if (favs) {
      favorites = JSON.parse(favs);
    }
  } catch (e) {
    favorites = [];
  }

  try { 
    const s = localStorage.getItem('bs_current_user') || sessionStorage.getItem('bs_current_user'); 
    if (s) { 
      const p = JSON.parse(s); 
      const isArchived = archivedUsers.some(u => (u.uid && p.uid && u.uid === p.uid) || (u.username && p.username && u.username.toLowerCase() === p.username.toLowerCase()));
      if (isArchived) {
        currentUser = null;
        localStorage.removeItem('bs_current_user');
        sessionStorage.removeItem('bs_current_user');
        updateAuthUI();
        return;
      }
      currentUser = users.find(u => u.username && p.username && u.username.toLowerCase() === p.username.toLowerCase()) || p; 
      if (currentUser && Array.isArray(currentUser.favorites)) {
        favorites = [...new Set([...(Array.isArray(favorites) ? favorites : []), ...currentUser.favorites])];
        try { localStorage.setItem('bs_favorites', JSON.stringify(favorites)); } catch (err) {}
      }
    } 
  } catch (e) {} 
  updateAuthUI(); 
}

function saveUserSession(user, remember = true) { 
  currentUser = user; 
  try { 
    if (remember) { 
      localStorage.setItem('bs_current_user', JSON.stringify(user)); 
      sessionStorage.removeItem('bs_current_user'); 
    } else { 
      sessionStorage.setItem('bs_current_user', JSON.stringify(user)); 
      localStorage.removeItem('bs_current_user'); 
    } 
  } catch (e) {} 
  updateAuthUI(); 
}

function updateTrafficVisibility() {
  const isStaff = !!(currentUser && (currentUser.role === 'SUPERUSER' || currentUser.role === 'ADMIN'));
  ['admin-traffic-strip', 'site-traffic-badge'].forEach(id => {
    const el = byId(id);
    if (el) el.classList.toggle('hidden', !isStaff);
  });
}

function updateAuthUI() { updateTrafficVisibility(); updateNavState(); renderCategoryPills(); renderAds(); }

function handleNavClick(tab) { 
  LAST_NAV = tab; 
  if (tab === 'home') { selectedCategory = 'all'; resetPageAndRender(); } 
  else if (tab === 'shops') { selectedCategory = 'shops_dir'; resetPageAndRender(); } 
else if (tab === 'create') { 
    openCreateAdModal(); 
  }
  else if (tab === 'favorites') { selectedCategory = 'favorites'; resetPageAndRender(); } 
  else if (tab === 'profile') { 
    if (!currentUser) openAuthModal(); 
    else openProfileModal(); 
  } 
  updateNavState(); 
}

function updateNavState() {
  const map = { home: 'home', shops: 'shops', create: 'create', favorites: 'fav', profile: 'profile' };
  const active = map[LAST_NAV] || 'home';
  const navTitles = {
    home: t('Главная'),
    shops: t('Магазины'),
    create: t('Создать'),
    fav: t('Избранное'),
    profile: t('Профиль')
  };
  const iconFor = key => key === 'home' ? IGSVG.home(active === 'home') : key === 'shops' ? IGSVG.store(active === 'shops') : key === 'create' ? IGSVG.plusSq() : key === 'fav' ? IGSVG.star(active === 'fav') : '';
  [['sb-home', 'bn-home', 'home'], ['sb-shops', 'bn-shops', 'shops'], ['sb-create', 'bn-create', 'create'], ['sb-fav', 'bn-fav', 'fav']].forEach(([sb, bn, key]) => {
    const s = byId(sb), b = byId(bn);
    if (s) { 
      s.querySelector('.nav-ic').innerHTML = iconFor(key); 
      const lbl = s.querySelector('.nav-label');
      if (lbl) lbl.innerText = navTitles[key];
      s.classList.toggle('font-bold', active === key); 
    }
    if (b) b.querySelector('.nav-ic').innerHTML = iconFor(key);
  });
  const spLabel = byId('sb-profile')?.querySelector('.nav-label');
  if (spLabel) spLabel.innerText = navTitles.profile;

if (typeof translateStaticUI === 'function') {
    translateStaticUI(currentLang);
  }
  const devSpan = byId('ft-dev-label')?.nextElementSibling?.querySelector('span');
  if (devSpan) {
    if (currentLang === 'ar') {
      translateDynamic('Салим Нашхо', 'ar').then(res => { devSpan.innerText = res; });
    } else {
      devSpan.innerText = 'Салим Нашхо';
    }
  }

  const sortLbl = byId('current-sort-label');
  if (sortLbl) {
    const sortLabels = { newest: 'Новые', cheapest: 'Дешевые', expensive: 'Дорогие', popular: 'Популярные' };
    sortLbl.innerText = t(sortLabels[currentSortMode] || 'Новые');
  }

const currentMarqueeRaw = MARQUEE_SETTINGS.text || localStorage.getItem(MARQUEE_STORAGE_KEY) || '';
  const dMarquee = byId('desktop-marquee-text');
  const mMarquee = byId('mobile-marquee-text');
  if (currentMarqueeRaw && (!dMarquee || !dMarquee.innerText.trim() || dMarquee.dataset.lang !== currentLang)) {
    if (dMarquee) dMarquee.dataset.lang = currentLang;
    if (mMarquee) mMarquee.dataset.lang = currentLang;
    updateMarqueeText(currentMarqueeRaw);
  }
  
// Проверяем, есть ли у пользователя акционные объявления, накопленный бонус к выводу, заявка в очереди или оплаченный бонус
  let hasPromoNotification = false;
  let promoBadgeCount = 0;
  try {
    if (currentUser) {
      const uname = String(currentUser.username || '').toLowerCase();
      const myAdsPromo = ads.filter(a =>
        a.sellerUsername &&
        a.sellerUsername.toLowerCase() === uname &&
        (
          (a.promoEligible && !a.promoParticipate) ||
          (a.promoParticipate && (a.promoStatus === 'pending' || a.promoStatus === 'paid'))
        )
      );
      promoBadgeCount = myAdsPromo.length;
      if (promoBadgeCount > 0) hasPromoNotification = true;
    }
  } catch(e) {}

  const indicatorHtml = hasPromoNotification
    ? `<span class="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-600 text-white text-[9px] font-black leading-none flex items-center justify-center border border-black animate-pulse z-20">${promoBadgeCount > 9 ? '9+' : ''}</span>`
    : '';

  const avHtml = (currentUser && currentUser.avatar) ? `<img src="${currentUser.avatar}" class="w-full h-full object-cover">` : `<i class="fa-solid fa-user text-xs t2"></i>`;
  const sp = byId('sb-profile'), bp = byId('bn-profile-ic');
  if (sp) { sp.querySelector('.nav-ic').innerHTML = `<span class="relative w-6 h-6 rounded-full overflow-hidden border b-ig bg-field flex items-center justify-center" style="${active === 'profile' ? 'border-color:#f59e0b' : ''}">${indicatorHtml}${avHtml}</span>`; sp.classList.toggle('font-bold', active === 'profile'); }
  if (bp) { bp.innerHTML = `<span class="relative w-full h-full block">${indicatorHtml}${avHtml}</span>`; if (active === 'profile') bp.style.borderColor = '#f59e0b'; else bp.style.borderColor = ''; }
}

const AD_STALE_DAYS = 30;    // через месяц: предупреждение «возможно не актуально»
const AD_EXPIRE_DAYS = 180;  // через полгода: статус EXPIRED
const AD_DAY_MS = 24 * 60 * 60 * 1000;

function checkExpiredAdsStatus() {
  const now = Date.now();
  const expiredIds = [];

  ads.forEach(a => {
    if (a.status === 'ACTIVE' && a.createdAt && (now - a.createdAt > AD_EXPIRE_DAYS * AD_DAY_MS)) {
      a.status = 'EXPIRED';
      expiredIds.push(a.id);
    }
  });

  if (expiredIds.length > 0) {
    saveCachedAds();
    if (supabaseClient) {
      supabaseClient.from('ads').update({ status: 'EXPIRED' }).in('id', expiredIds).then().catch(err => {
        console.warn('Batch expiry sync warning:', err);
      });
    }
  }
}

async function renewAdExpiry(adId) {
  const ad = ads.find(a => a.id === adId);
  if (!ad || !currentUser) return;

  ad.createdAt = Date.now();
  ad.status = 'ACTIVE';

  if (supabaseClient) {
    await supabaseClient.from('ads').update({ created_at: ad.createdAt, status: 'ACTIVE' }).eq('id', ad.id);
  }

  saveCachedAds();
  renderAds();
  renderCategoryPills();
  openProfileModal();
  showToast(t('Объявление успешно продлено и поднято в топ!'), 'success');
}

async function bumpAdToTop(adId) {
  const ad = ads.find(a => a.id === adId);
  if (!ad) return;

  if (!currentUser) {
    openAuthModal();
    showToast('Войдите как владелец магазина', 'warning');
    return;
  }

  const isOwner = !!(
    (currentUser.uid && ad.sellerUid && String(currentUser.uid) === String(ad.sellerUid)) ||
    (currentUser.username && ad.sellerUsername && currentUser.username.toLowerCase() === ad.sellerUsername.toLowerCase()) ||
    currentUser.role === 'SUPERUSER' || 
    currentUser.role === 'ADMIN'
  );

  if (!isOwner) {
    showToast('Только владелец магазина может поднять этот товар', 'error');
    return;
  }

  let nowTime = Date.now();

  if (supabaseClient) {
    try {
      const callerIdentifier = currentUser.uid || currentUser.username;
      const { data: res, error: rpcErr } = await supabaseClient.rpc('bump_ad_to_top', {
        p_ad_id: ad.id,
        p_caller_id: callerIdentifier
      });

      if (rpcErr || !res || !res.success) {
        showToast(res?.error || rpcErr?.message || 'Ошибка проверки прав владельца в базе', 'error');
        return;
      }

      if (res && res.created_at) {
        nowTime = Number(res.created_at);
      }
    } catch (err) {
      console.error('Сетевой сбой при поднятии в топ:', err);
      showToast('Ошибка соединения с сервером', 'error');
      return;
    }
  }

  ad.createdAt = nowTime;
  ad.created_at = nowTime;

  // Перемещаем в начало локального массива
  ads = [ad, ...ads.filter(a => a.id !== adId)];
  saveCachedAds();
  renderAds();

  if (byId('modal-shop-showcase') && !byId('modal-shop-showcase').classList.contains('hidden')) {
    openShopShowcase(ad.sellerUid || ad.sellerUsername);
  }
  if (byId('modal-my-shop') && !byId('modal-my-shop').classList.contains('hidden')) {
    openMyShopModal();
  }
  if (byId('modal-profile') && !byId('modal-profile').classList.contains('hidden')) {
    openProfileModal();
  }

  showToast('🚀 Объявление поднято на первое место в ленте!', 'success');
}

// Универсальная нормализация для русского, английского и арабского языков
function normalizeArabicText(str) {
  if (!str || typeof str !== 'string') return '';
  const isArabic = /[\u0600-\u06FF]/.test(str);
  if (!isArabic) {
    return str.toLowerCase().trim();
  }
  return str
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىيئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .trim();
}

function checkUrlHashAdOpen() {
	const hash = window.location.hash || '';
  if (hash.startsWith('#ad-')) {
    const targetAdId = hash.replace('#ad-', '').trim();
    if (targetAdId) {
      setTimeout(() => {
        const targetAd = (typeof ads !== 'undefined' ? ads.find(a => a.id === targetAdId) : null) || 
                         (typeof combos !== 'undefined' ? combos.find(c => c.id === targetAdId) : null);
        if (targetAd && typeof openAdDetail === 'function') {
          openAdDetail(targetAdId);
        }
      }, 150);
    }
  }
}

function requestPushPermission() {
  if (!('Notification' in window)) return;
  if (localStorage.getItem('bs_push_asked')) return;
  if (Notification.permission === 'default') {
    localStorage.setItem('bs_push_asked', 'true');
    Notification.requestPermission();
  } else {
    localStorage.setItem('bs_push_asked', 'true');
  }
}

function sendBrowserPush(title, body, icon = null) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body: body,
      icon: icon || 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 100 100\'%3E%3Ccircle cx=\'50\' cy=\'50\' r=\'50\' fill=\'%230095f6\'/%3E%3Ctext x=\'50\' y=\'68\' font-family=\'Arial\' font-weight=\'900\' font-size=\'56\' fill=\'%23ffffff\' text-anchor=\'middle\'%3EA%3C/text%3E%3C/svg%3E',
      badge: icon
    });
    if (typeof playNotificationSound === 'function') {
      playNotificationSound();
    }
  } catch(e) {}
}

function checkFavoritesAndQueueAlerts(oldAd, newAd) {
  if (!currentUser) return;
  if (favorites.includes(newAd.id)) {
    const oldP = adToUSD(oldAd);
    const newP = adToUSD(newAd);
    if (newP < oldP && newP > 0) {
      sendBrowserPush(`🔥 ${t('Снижение цены!')}`, `${t('Цена на товар из избранного снижена до')} $${newP.toFixed(2)}: ${newAd.title}`);
    }
  }
  if (Array.isArray(newAd.queue) && Array.isArray(oldAd.queue)) {
    const oldRank = oldAd.queue.findIndex(q => q.username === currentUser.username) + 1;
    const newRank = newAd.queue.findIndex(q => q.username === currentUser.username) + 1;
    if (oldRank > 1 && newRank === 1) {
      sendBrowserPush(`🎉 ${t('Ваша очередь подошла!')}`, `${t('Вы стали первым в очереди на')} "${newAd.title}". ${t('Свяжитесь с продавцом!')}`);
    }
  }
}

async function processAvatarUpload(e, mode = 'auth') { 
  const f = e.target.files[0]; 
  if (!f) return; 
  try { 
    const d = await processSquareImageCrop(f, 250); 
    byId(mode === 'auth' ? 'auth-avatar-data' : 'edit-profile-avatar-data').value = d; 
    const box = byId(mode === 'auth' ? 'auth-avatar-preview-box' : 'edit-profile-avatar-preview-box'); 
    const img = byId(mode === 'auth' ? 'auth-avatar-preview-img' : 'edit-profile-avatar-preview-img'); 
    if (box && img) { img.src = d; box.classList.remove('hidden'); } 
  } catch (err) { 
    console.warn('Avatar processing error:', err); 
    showToast('Не удалось обработать аватарку', 'error'); 
  } 
}

async function handleMultiImageCompressUpload(e, mode = 'create') {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  const arr = mode === 'create' ? pendingCreateImages : pendingEditImages;
  const slots = 6 - arr.length;
  if (slots <= 0) { showToast('Максимум 6 фотографий!', 'warning'); return; }

  if (!supabaseClient) {
    showToast('Нет соединения с базой данных', 'error');
    return;
  }

  showToast(`Загрузка ${Math.min(files.length, slots)} фото в облако...`, 'info');

for (const f of files.slice(0, slots)) {
    try {
      const compressedFile = await compressSingleImageFile(f, 800, 800, 0.75);
      const ext = (compressedFile && compressedFile.type === 'image/webp') ? 'webp' : 'jpg';
      const mimeType = (compressedFile && compressedFile.type) ? compressedFile.type : 'image/jpeg';
      const filePath = `public/${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;
	  
      const { error: sbErr } = await supabaseClient.storage
        .from('listings')
        .upload(filePath, compressedFile, {
          contentType: mimeType,
          cacheControl: '31536000',
          upsert: false
        });
		
      if (sbErr) throw sbErr;

      const { data: pubData } = supabaseClient.storage
        .from('listings')
        .getPublicUrl(filePath);

      if (pubData && pubData.publicUrl) {
        arr.push(pubData.publicUrl);
        renderPhotoThumbnailsGrid(mode);
      }
    } catch (err) {
      console.error('Upload critical error:', err);
      showToast('Ошибка загрузки фото в хранилище Supabase', 'error');
      e.target.value = '';
      return;
    }
  }
  e.target.value = '';
}

function removePendingPhoto(mode, index) { 
  (mode === 'create' ? pendingCreateImages : pendingEditImages).splice(index, 1); 
  renderPhotoThumbnailsGrid(mode); 
}

async function processShopLogoUpload(e) { 
  const f = e.target.files[0]; 
  if (!f) return; 
  try { 
    const d = await processSquareImageCrop(f, 300); 
    byId('shop-logo-data').value = d; 
    byId('shop-logo-preview-img').src = d; 
    byId('shop-logo-preview-box').classList.remove('hidden'); 
  } catch (err) {} 
}

function openSupportModal() { 
  const titleEl = byId('support-modal-title');
  const descEl = byId('support-modal-desc');
  const idLbl = byId('support-modal-idlabel');
  const copySpan = byId('support-modal-copybtn')?.querySelector('span');

  if (titleEl) titleEl.innerText = t('Поддержка сервера — ShamCash');
  if (descEl) descEl.innerText = t('Отсканируйте QR-код в приложении ShamCash, чтобы оплатить и поддержать платформу Авито Шам.');
  if (idLbl) idLbl.innerText = t('ID счёта ShamCash');
  if (copySpan) copySpan.innerText = t('Скопировать ID');

  openModal('modal-shamcash-qr'); 
  setTimeout(renderSupportQR, 60); 
  setTimeout(renderSupportQR, 200); 
}

function copyShamCashCode() { 
  const done = () => showToast('ID код ShamCash скопирован!', 'success'); 
  if (navigator.clipboard) navigator.clipboard.writeText(AVITOCASH_ID).then(done).catch(() => fallbackCopy(AVITOCASH_ID, done)); 
  else fallbackCopy(AVITOCASH_ID, done); 
}

function fallbackCopy(text, cb) { 
  const i = document.createElement('input'); 
  i.value = text; 
  document.body.appendChild(i); 
  i.select(); 
  document.execCommand('copy'); 
  i.remove(); 
  if (cb) cb(); 
}

async function shareAd(adId) {
  const ad = (typeof getListingById === 'function') ? getListingById(adId) : (ads.find(a => a.id === adId) || combos.find(x => x.id === adId)); if (!ad) return;
  const base = (location.origin && location.origin !== 'null') ? location.origin + location.pathname : location.href.split('#')[0];
  const url = base + '#ad-' + ad.id;
  let shareTitle = ad.title || '';
  if (typeof translateDynamic === 'function' && shareTitle) {
    shareTitle = await translateDynamic(shareTitle, currentLang);
  }
  const brandSuffix = currentLang === 'ar' ? 'أفيتو الشام (سوريا)' : 'Авито Шам (Сирия)';
  sharePayload = { title: shareTitle, text: `${shareTitle} — ${brandSuffix}`, url: url };
  const state = byId('share-preview-state'), preview = byId('share-preview-wrap');
  if (state) { state.innerText = t('Генерируем красивую карточку...'); state.classList.remove('hidden'); }
  if (preview) preview.classList.add('hidden');
  openShareSheet();
  showToast(t('Генерация красивой карточки…'), 'info');
  const blob = await generateShareImage(ad);
  lastShareBlob = blob;
  if (lastShareObjectUrl) { URL.revokeObjectURL(lastShareObjectUrl); lastShareObjectUrl = null; }
  if (blob) {
    lastShareObjectUrl = URL.createObjectURL(blob);
    const img = byId('share-preview-image');
    if (img) img.src = lastShareObjectUrl;
    if (preview) preview.classList.remove('hidden');
    if (state) state.classList.add('hidden');
  } else if (state) {
    state.innerText = t('Не удалось создать карточку. Можно отправить ссылку.');
    showToast(t('Не удалось создать карточку, ссылка доступна ниже'), 'warning');
  }
  updateShareActions();
}

function updateShareActions() {
  const sys = byId('share-system');
  if (!sys) return;
  const file = lastShareBlob ? new File([lastShareBlob], 'avito-sham-card.jpg', { type: 'image/jpeg' }) : null;
  const canShareFile = !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
  if (navigator.share) { sys.classList.remove('hidden'); sys.classList.add('flex'); } else { sys.classList.add('hidden'); sys.classList.remove('flex'); }
  sys.disabled = !canShareFile && !navigator.share;
}

async function shareImageToApp(app) {
  if (!lastShareBlob) { showToast(t('Сначала нажмите "Поделиться", чтобы создать картинку'), 'warning'); return; }
  const file = new File([lastShareBlob], 'avito-sham-card.jpg', { type: 'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: sharePayload.title, text: sharePayload.text + ' ' + sharePayload.url });
      closeModal('modal-share');
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.warn('Share failed', err);
    }
  }
  showToast(t('Браузер не поддерживает отправку файлов, открываю ссылку...'), 'warning');
  const enc = encodeURIComponent;
  const u = sharePayload.url, tx = sharePayload.text;
  let link = '';
  if (app === 'whatsapp') link = `https://wa.me/?text=${enc(tx + ' ' + u)}`;
  else if (app === 'telegram') link = `https://t.me/share/url?url=${enc(u)}&text=${enc(tx)}`;
  else if (app === 'viber') link = `viber://forward?text=${enc(tx + ' ' + u)}`;
  if (link) window.open(link, '_blank');
}

async function downloadShareCard() {
  if (!lastShareBlob) { showToast(t('Карточка еще не готова — нажмите Поделиться сначала'), 'warning'); return; }
  const file = new File([lastShareBlob], 'avito-sham-card.jpg', { type: 'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Avito Sham Card' });
      closeModal('modal-share');
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  try {
    const reader = new FileReader();
    reader.onloadend = function() {
      const link = document.createElement('a');
      link.href = reader.result;
      link.download = 'avito-sham-card.jpg';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast(t('Красивая карточка скачана'), 'success');
      closeModal('modal-share');
    };
    reader.readAsDataURL(lastShareBlob);
    closeModal('modal-share');
  } catch (e) {
    showToast(t('Ошибка сохранения'), 'error');
  }
}

function openShareSheet() { 
  if (!sharePayload) return; 
  const enc = encodeURIComponent, u = sharePayload.url, tx = sharePayload.text; 
  byId('share-wa-link').href = `https://wa.me/?text=${enc(tx + ' ' + u)}`; 
  const sys = byId('share-system'); 
  if (navigator.share) { sys.classList.remove('hidden'); sys.classList.add('flex'); } else { sys.classList.add('hidden'); sys.classList.remove('flex'); } 
  openModal('modal-share'); 
}

function systemShare() {
  if (!navigator.share || !sharePayload) return;
  const file = lastShareBlob ? new File([lastShareBlob], 'avito-sham-card.jpg', { type: 'image/jpeg' }) : null;
  const data = file && navigator.canShare && navigator.canShare({ files: [file] })
    ? { files: [file], title: sharePayload.title, text: sharePayload.text }
    : sharePayload;
  navigator.share(data).catch(() => {});
}

function copyShareLink() { 
  if (!sharePayload) return; 
  fallbackCopy(sharePayload.url, () => showToast('Ссылка скопирована!', 'success')); 
  closeModal('modal-share'); 
}

function autoPickIcon() { const used = categories.map(c => c.icon); for (const ic of CATEGORY_ICON_POOL) if (!used.includes(ic)) return ic; return 'fa-tag'; }
function pickCatIcon(ic) { catIconChoice = ic; renderAdminTabContent(); }
function startEditCategory(catId) { const c = categories.find(x => x.id === catId); if (!c) return; editingCatId = catId; catNameDraft = c.name; catIconChoice = c.icon; renderAdminTabContent(); const inp = byId('cat-name-input'); if (inp) inp.focus(); }
function cancelEditCategory() { editingCatId = null; catNameDraft = ''; catIconChoice = autoPickIcon(); renderAdminTabContent(); }

function saveCategoryForm() { 
  const inp = byId('cat-name-input'); 
  const name = (inp ? inp.value : catNameDraft).trim(); 
  if (!name) { showToast('Введите название категории', 'warning'); return; } 
  const icon = catIconChoice || autoPickIcon(); 
  if (editingCatId) { 
    const c = categories.find(x => x.id === editingCatId); 
    if (c) { c.name = name; c.icon = icon; } 
    showToast(`Категория "${name}" обновлена!`, 'success'); 
  } else { 
    categories.push({ id: 'cat_' + Date.now(), name, icon }); 
    showToast(`Категория "${name}" добавлена!`, 'success'); 
  } 
  editingCatId = null; 
  catNameDraft = ''; 
  catIconChoice = autoPickIcon(); 
  pushCategoriesToCloud(); 
  renderCategoryPills(); 
  renderAdminTabContent(); 
}

function deleteCategoryWithConfirm(catId) { 
  const c = categories.find(x => x.id === catId); 
  if (!c) return; 
  showConfirmModal(t('Удаление категории'), `${t('Удалить')} "${t(c.name)}"?`, () => { 
    categories = categories.filter(x => x.id !== catId); 
    pushCategoriesToCloud(); 
    if (selectedCategory === catId) selectedCategory = 'all'; 
    renderCategoryPills(); 
    renderAdminTabContent(); 
    renderAds(); 
    showToast(t('Категория удалена'), 'info'); 
  }); 
}

function loadDraftCheck() { try { const d = localStorage.getItem('bs_ad_draft'); if (d) { byId('draft-restore-banner').classList.remove('hidden'); } } catch(e){} }
function saveDraft() { try { const data = { title: byId('ad-title').value, category: byId('ad-category').value, region: byId('ad-region').value, city: byId('ad-city').value, price: byId('ad-price').value, currency: byId('ad-currency').value, desc: byId('ad-desc').value, link: byId('ad-external-link') ? byId('ad-external-link').value : '' }; localStorage.setItem('bs_ad_draft', JSON.stringify(data)); } catch(e){} }
function restoreDraft() { try { const d = localStorage.getItem('bs_ad_draft'); if (d) { const data = JSON.parse(d); byId('ad-title').value = data.title || ''; byId('ad-category').value = data.category || 'electronics'; byId('ad-region').value = data.region || 'DAM'; byId('ad-city').value = data.city || ''; byId('ad-price').value = data.price || ''; byId('ad-currency').value = data.currency || 'USD'; byId('ad-desc').value = data.desc || ''; if (byId('ad-external-link')) byId('ad-external-link').value = data.link || ''; byId('draft-restore-banner').classList.add('hidden'); } } catch(e){} }
function clearDraft(silent) { localStorage.removeItem('bs_ad_draft'); byId('draft-restore-banner').classList.add('hidden'); if(!silent) showToast('Черновик удален', 'info'); }

function toggleAdvancedCreateFields() {
  const adv = byId('create-ad-advanced-fields');
  const ic = byId('advanced-toggle-icon');
  if (!adv) return;
  const isHidden = adv.classList.contains('hidden');
  adv.classList.toggle('hidden', !isHidden);
  if (ic) ic.style.transform = isHidden ? 'rotate(180deg)' : 'none';
  if (isHidden) setTimeout(initCreateMap, 150);
}

function openCreateAdModal() { 
  pendingCreateImages = []; 
  renderPhotoThumbnailsGrid('create');
  fillCategorySelect(byId('ad-category')); 
  loadDraftCheck();

  const guestBlock = byId('guest-auth-block');
  const userBadge = byId('user-logged-badge');
  const userNameEl = byId('user-logged-name');

  if (currentUser) {
    if (guestBlock) guestBlock.classList.add('hidden');
    if (userBadge) {
      userBadge.classList.remove('hidden');
      if (userNameEl) userNameEl.innerText = `${currentUser.kunya || currentUser.username} (@${currentUser.username})`;
    }
  } else {
    if (guestBlock) guestBlock.classList.remove('hidden');
    if (userBadge) userBadge.classList.add('hidden');
  }

  // Фоновый запрос GPS для автоматического выставления региона
  if (navigator.geolocation && (!userCurrentCoords || !userCurrentCoords.lat)) {
    navigator.geolocation.getCurrentPosition(pos => {
      userCurrentCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (byId('ad-lat')) byId('ad-lat').value = pos.coords.latitude.toFixed(6);
      if (byId('ad-lng')) byId('ad-lng').value = pos.coords.longitude.toFixed(6);
      const sumEl = byId('ad-location-summary');
      if (sumEl) sumEl.innerText = `${t('Локация: GPS определена')} (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`;
    }, () => {}, { timeout: 7000 });
  }

  const savedLocation = localStorage.getItem('bs_last_seller_location');
  if (savedLocation && (!localStorage.getItem('bs_ad_draft'))) {
    try {
      const loc = JSON.parse(savedLocation);
      if (loc.region && byId('ad-region')) byId('ad-region').value = loc.region;
      if (loc.city && byId('ad-city')) byId('ad-city').value = loc.city;
      if (loc.lat && byId('ad-lat')) byId('ad-lat').value = loc.lat;
      if (loc.lng && byId('ad-lng')) byId('ad-lng').value = loc.lng;
    } catch (e) {}
  } 

const sc = byId('ad-store-cat-container'), ss = byId('ad-store-category'); 
  if (currentUser && currentUser.shop && currentUser.shop.customCategories && currentUser.shop.customCategories.length > 0) { 
    ss.innerHTML = `<option value="">${t('Без специальной категории магазина')}</option>` + currentUser.shop.customCategories.map(cat => `<option value="${cat}">${cat}</option>`).join(''); 
    sc.classList.remove('hidden'); 
  } else if (sc) sc.classList.add('hidden'); 

  const wb = byId('women-only-container'); 
  if (currentUser && (currentUser.gender === 'FEMALE' || currentUser.role === 'SUPERUSER' || currentUser.role === 'ADMIN')) { 
    wb.classList.remove('hidden'); wb.classList.add('flex'); 
  } else if (wb) { 
    wb.classList.add('hidden'); wb.classList.remove('flex'); 
  } 

  const onbC = byId('ad-onbehalf-container'), onbS = byId('ad-post-onbehalf'); 
  if (onbC && onbS) { 
    if (currentUser && (currentUser.role === 'SUPERUSER' || currentUser.role === 'ADMIN')) { 
      onbS.innerHTML = `<option value="${currentUser.username}">${t('Себя — ')}${currentUser.kunya || currentUser.username}</option>` + users.filter(u => u.username !== currentUser.username).map(u => `<option value="${u.username}">@${u.username} — ${u.kunya || t('без имени')}</option>`).join(''); 
      if (onBehalfPreset) { onbS.value = onBehalfPreset; onBehalfPreset = null; }
      onbC.classList.remove('hidden'); 
    } else onbC.classList.add('hidden'); 
  } 

openModal('modal-create-ad'); 
  document.querySelectorAll('.draft-field').forEach(el => { 
    el.addEventListener('input', saveDraft); 
    el.addEventListener('change', saveDraft); 
  });

const titleField = byId('ad-title');
  if (titleField) {
    titleField.oninput = () => {
      saveDraft();
      detectCategoryByTitle(titleField.value);
    };
  }

  const isFreeInit = byId('ad-is-free')?.checked;
  const isNegInit = byId('ad-is-negotiable')?.checked;
  if (isFreeInit) toggleFreePriceField(true);
  else if (isNegInit) toggleNegotiableField(true);
}

function detectCategoryByTitle(text) {
  if (!text || typeof text !== 'string') return;
  const q = normalizeArabicText(text);
  const catSel = byId('ad-category');
  if (!catSel) return;

  if (/солнечн|панел|инвертор|аккумулятор|lifepo4|solar|инвертер|طاقة شمسية|الواح شمسية|انفرتر|لوح شمسي/i.test(q)) {
    catSel.value = 'solar_energy';
  } else if (/генератор|дизель-генератор|бензогенератор|مولدة|مولد|كهرباء/i.test(q)) {
    catSel.value = 'generators';
  } else if (/ноутбук|компьютер|пк|macbook|монитор|видеокарта|системный блок|لابتوب|كمبيوتر|شاشة كمبيوتر/i.test(q)) {
    catSel.value = 'computers';
  } else if (/стиралк|холодильник|пылесос|утюг|блендер|микроволновка|плита|غسالة|براد|ثلاجة|مكواة|مكنسة/i.test(q)) {
    catSel.value = 'appliances';
  } else if (/мотоцикл|скутер|мопед|мото|دراجة نارية|سكوتر|موتور/i.test(q)) {
    catSel.value = 'moto';
  } else if (/грузовик|фура|тягач|экскаватор|погрузчик|شاحنة|قاطرة|حفارة/i.test(q)) {
    catSel.value = 'trucks';
  } else if (/запчаст|шины|диски|фара|бампер|масло моторное|колодки|قطع غيار|دواليب|اطارات|جنوط|زيت محرك/i.test(q)) {
    catSel.value = 'auto_parts';
  } else if (/аренда|сдам|сниму|посуточно|إيجار|للايجار/i.test(q)) {
    catSel.value = 'rent';
  } else if (/офис|магазин|склад|коммерческ|محل تجاري|مستودع|مكتب/i.test(q)) {
    catSel.value = 'commercial_re';
  } else if (/квартира|дом|вилла|участок|земля|شقة|منزل|بيت|أرض|فيلا/i.test(q)) {
    catSel.value = 'realestate';
  } else if (/цемент|кирпич|арматура|краска|гипсокартон|профиль|اسمنت|حديد بناء|بلوك|دهان/i.test(q)) {
    catSel.value = 'building_materials';
  } else if (/дрель|болгарка|перфоратор|сварочный|шуруповерт|молоток|دريل|صاروخ|لحام|عدة|مطرقة/i.test(q)) {
    catSel.value = 'tools';
  } else if (/ковер|посуда|кастрюля|тарелка|чайник|плед|постельное|سجاد|اواني|طناجر|صحون|فرش منزلي/i.test(q)) {
    catSel.value = 'home_textiles';
  } else if (/диван|шкаф|стол|стул|кровать|матрас|тумба|اثاث|كنبة|خزانة|طاولة|كرسي|سرير/i.test(q)) {
    catSel.value = 'home';
  } else if (/коляска|кроватка|памперс|подгузник|игрушка|кукла|عربة اطفال|سرير طفل|حفاضات|العاب اطفال/i.test(q)) {
    catSel.value = 'kids';
  } else if (/трактор|сеялка|плуг|комбайн|мотоблок|جرار زراعي|عزاقة|محراث/i.test(q)) {
    catSel.value = 'agriculture';
  } else if (/корова|баран|овца|куры|корм|сено|ячмень|ابقار|اغنام|دجاج|اعلاف/i.test(q)) {
    catSel.value = 'animals';
  } else if (/коляска инвалидная|инвалидн|тонометр|глюкометр|костыли|كرسي متحرك|جهاز ضغط|عكاز/i.test(q)) {
    catSel.value = 'medical';
  } else if (/грузоперевозки|такси|доставка|переезд|شحن بضائع|تكسي|نقل اثاث/i.test(q)) {
    catSel.value = 'freight';
  } else if (/машина|авто|автомобиль|bmw|mercedes|kia|hyundai|сиارة|مركبة/i.test(q)) {
    catSel.value = 'transport';
  } else if (/iphone|айфон|samsung|самсунг|телефон|смартфон|планшет|наушники|هاتف|جوال|موبايل/i.test(q)) {
    catSel.value = 'electronics';
  } else if (/мясо|овощи|фрукты|продукты|мед|масло|طعام|خضار|فواكه|لحم|عسل|زيت/i.test(q)) {
    catSel.value = 'food';
  } else if (/куртка|джинсы|костюм|обувь|кроссовки|рубашка|ملابس|حذاء|بنطال|قميص/i.test(q)) {
    catSel.value = 'fashion';
  } else if (/ремонт|услуги|мастер|строительство|خدمة|خدمات|صيانة|تصليح/i.test(q)) {
    catSel.value = 'services';
  }
}

function openCreateAdModalForUser(username) { onBehalfPreset = username; openCreateAdModal(); }

function initCreateMap() { 
  const el = byId('create-map'); 
  if (!el || typeof L === 'undefined') return; 
  const curLat = parseFloat(byId('ad-lat')?.value || 33.5138);
  const curLng = parseFloat(byId('ad-lng')?.value || 36.2765);

  if (createMap) {
    createMap.remove();
    createMap = null;
    createMarker = null;
  }

  createMap = L.map('create-map').setView([curLat, curLng], 12); 
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(createMap); 
  createMarker = L.marker([curLat, curLng], { draggable: true }).addTo(createMap); 
  
  createMarker.on('dragend', e => { 
    const ll = e.target.getLatLng(); 
    byId('ad-lat').value = ll.lat.toFixed(6); 
    byId('ad-lng').value = ll.lng.toFixed(6); 
  }); 
  
  createMap.on('click', e => { 
    createMarker.setLatLng(e.latlng); 
    byId('ad-lat').value = e.latlng.lat.toFixed(6); 
    byId('ad-lng').value = e.latlng.lng.toFixed(6); 
  });

  setTimeout(() => {
    if (createMap) createMap.invalidateSize();
  }, 100);
}

function handleRegionMapUpdate(code) { 
  const c = REGION_COORDS[code] || [33.5138, 36.2765]; 
  byId('ad-lat').value = c[0]; 
  byId('ad-lng').value = c[1]; 
  if (createMap && createMarker) { 
    createMap.setView(c, 12); 
    createMarker.setLatLng(c); 
  } 
}

function toggleFreePriceField(isFree) { 
  const p = byId('ad-price'), c = byId('price-container'); 
  const isNeg = byId('ad-is-negotiable')?.checked;
  if (isFree) { 
    if (byId('ad-is-negotiable')) byId('ad-is-negotiable').checked = false;
    if (p) { p.value = '0'; p.required = false; p.readOnly = true; } 
    if (c) c.style.opacity = '.4'; 
  } else if (!isNeg) { 
    if (p) { p.value = ''; p.required = true; p.readOnly = false; } 
    if (c) c.style.opacity = '1'; 
  } 
}

function toggleNegotiableField(isNeg) { 
  const p = byId('ad-price'), c = byId('price-container'); 
  const isFree = byId('ad-is-free')?.checked;
  if (!p) return; 
  if (isNeg) { 
    if (byId('ad-is-free')) byId('ad-is-free').checked = false;
    p.value = '0'; 
    p.required = false; 
    p.readOnly = true; 
    if (c) c.style.opacity = '.4';
  } else if (!isFree) { 
    p.value = ''; 
    p.required = true; 
    p.readOnly = false; 
    if (c) c.style.opacity = '1';
  } 
}

function toggleEditFreePriceField(isFree) {
  const p = byId('edit-ad-price');
  const isNeg = byId('edit-ad-is-negotiable')?.checked;
  if (!p) return;
  if (isFree) {
    if (byId('edit-ad-is-negotiable')) byId('edit-ad-is-negotiable').checked = false;
    p.value = '0';
    p.required = false;
    p.readOnly = true;
    p.style.opacity = '.4';
  } else if (!isNeg) {
    p.required = true;
    p.readOnly = false;
    p.style.opacity = '1';
  }
}

function toggleEditNegotiableField(isNeg) {
  const p = byId('edit-ad-price');
  const isFree = byId('edit-ad-is-free')?.checked;
  if (!p) return;
  if (isNeg) {
    if (byId('edit-ad-is-free')) byId('edit-ad-is-free').checked = false;
    p.value = '0';
    p.required = false;
    p.readOnly = true;
    p.style.opacity = '.4';
  } else if (!isFree) {
    p.required = true;
    p.readOnly = false;
    p.style.opacity = '1';
  }
}

// Функция compressSingleImageFile централизованно используется из модуля api.js

async function handleCreateAdSubmit(e) {
  e.preventDefault();

  let postingUser = currentUser;

// Авторегистрация гостя при первой публикации только по номеру
  if (!postingUser) {
    const gWaRaw = byId('guest-whatsapp')?.value.trim();
    if (!gWaRaw) {
      showToast('Укажите ваш номер WhatsApp для связи', 'warning');
      return;
    }

    const waCheck = validateWhatsApp(gWaRaw);
    if (!waCheck.valid) {
      showToast(waCheck.error, 'error');
      return;
    }
const cleanWa = waCheck.number;

    const guestGenderRadio = document.querySelector('input[name="guest-gender"]:checked');
    if (!guestGenderRadio) {
      showToast(currentLang === 'ar' ? 'الرجاء تحديد الجنس (رجل / امرأة)' : 'Пожалуйста, укажите ваш пол!', 'warning');
      return;
    }
    const guestGender = guestGenderRadio.value;

    // Номер уже зарегистрирован — просим войти (раньше сайт молча входил в чужой аккаунт)
    {
      if (!supabaseClient) {
        showToast('Нет соединения с базой данных', 'error');
        return;
      }

      const gres = await supabaseClient.rpc('app_register_guest', { p_whatsapp: cleanWa, p_gender: guestGender });
      const gdata = gres.data;
      if (gres.error || !gdata || !gdata.success) {
        showToast(gdata?.error || 'Ошибка создания аккаунта', 'error');
        if (gdata && gdata.code === 'EXISTS') openAuthModal();
        return;
      }

      SecureAPI.setToken(gdata.token, true);
      postingUser = gdata.user;
      users.push(postingUser);
      saveUserSession(postingUser, true);
      showToast(`${t('Профиль создан! Логин:')} @${postingUser.username}`, 'success');
      showCredentials(gdata.username, gdata.password);
    }
  }
  
  const onbS = byId('ad-post-onbehalf');
  if (onbS && onbS.value && (currentUser && (currentUser.role === 'SUPERUSER' || currentUser.role === 'ADMIN'))) {
    const t = users.find(u => u.username === onbS.value);
    if (t) postingUser = t;
  }

  const isFree = byId('ad-is-free')?.checked || false;
  const isNegotiable = byId('ad-is-negotiable')?.checked || false;
  const price = (isFree || isNegotiable) ? 0 : parseFloat(byId('ad-price')?.value || 0);

// Проверка лимитов и тарифов
  const hasShop = !!(postingUser.shop);
  const myActiveAdsCount = ads.filter(a => 
    a.sellerUsername && 
    a.sellerUsername.toLowerCase() === (postingUser.username || '').toLowerCase() && 
    a.status === 'ACTIVE'
  ).length;

  if (hasShop && !(typeof isMasterFreeActive === 'function' && isMasterFreeActive())) {
    const shopLimit = postingUser.shop.maxAds || 50;
    if (myActiveAdsCount >= shopLimit) {
      showToast(`Лимит объявлений магазина (${shopLimit} шт.) исчерпан.`, 'warning');
      return;
    }
  }
  
  const imgs = [...pendingCreateImages];
  if (!imgs.length) imgs.push(PLACEHOLDER_IMG);

  const regionVal = byId('ad-region')?.value || 'DAM';
  const cityVal = byId('ad-city')?.value.trim() || REGION_NAMES[regionVal] || 'Дамаск';

var extLink = (byId('ad-external-link')?.value || '').trim();
  if (extLink && !extLink.startsWith('http://') && !extLink.startsWith('https://')) {
    extLink = 'https://' + extLink;
  }
  
  const adId = 'AD-' + Date.now().toString(36).toUpperCase();
  const newAd = {
    id: adId,
    title: byId('ad-title').value.trim(),
    category: byId('ad-category').value,
    storeCategory: byId('ad-store-category')?.value || '',
    region: regionVal,
    city: cityVal,
    isWomenOnly: byId('ad-is-women-only')?.checked || false,
    isFree,
    isNegotiable,
    price,
    currency: byId('ad-currency')?.value || 'USD',
    desc: byId('ad-desc').value.trim(),
    link: extLink,
    images: imgs,
    image: imgs[0],
    lat: parseFloat(byId('ad-lat')?.value || 33.5138),
    lng: parseFloat(byId('ad-lng')?.value || 36.2765),
    sellerUsername: postingUser.username,
    sellerUid: postingUser.uid || '',
    sellerKunya: postingUser.kunya || postingUser.username,
    sellerWhatsapp: postingUser.whatsapp || '',
    status: 'ACTIVE',
    createdAt: Date.now(),
    queue: [],
    likes: [],
    views: 0
  };

  if (supabaseClient) {
    const { error: insertErr } = await supabaseClient.from('ads').insert({
      id: newAd.id,
      title: newAd.title,
      category: newAd.category,
      store_category: newAd.storeCategory,
      region: newAd.region,
      city: newAd.city,
      is_women_only: newAd.isWomenOnly,
      is_free: newAd.isFree,
      is_negotiable: newAd.isNegotiable,
      price: newAd.price,
      currency: newAd.currency,
      description: newAd.desc,
      link: newAd.link,
      images: newAd.images,
      image: newAd.image,
      lat: newAd.lat,
      lng: newAd.lng,
      seller_username: newAd.sellerUsername,
      seller_uid: newAd.sellerUid,
      seller_kunya: newAd.sellerKunya,
      seller_whatsapp: newAd.sellerWhatsapp,
      status: newAd.status,
      created_at: newAd.createdAt,
      queue: [],
      likes: [],
      views: 0
    });
	
    if (insertErr) {
      showToast('Ошибка сохранения в базе: ' + insertErr.message, 'error');
      return;
    }
  }

  try {
    localStorage.setItem('bs_last_seller_location', JSON.stringify({
      region: newAd.region,
      city: newAd.city,
      lat: newAd.lat,
      lng: newAd.lng
    }));
  } catch(err) {}

const promoEnabled = typeof PROMO_CAMPAIGN_CONFIG !== 'undefined' && PROMO_CAMPAIGN_CONFIG && PROMO_CAMPAIGN_CONFIG.enabled;
  let promoWinnersCount = 0;
  try { promoWinnersCount = JSON.parse(localStorage.getItem('bs_promo_winners') || '[]').length; } catch(e) {}
  const promoMaxWinners = Number(PROMO_CAMPAIGN_CONFIG?.maxWinners) || 50;
  const promoHasSlots = promoWinnersCount < promoMaxWinners;
  const promoWin = typeof getPromoWindowInfo === 'function' ? getPromoWindowInfo(postingUser.username) : { canParticipate: false };
  if (promoEnabled && promoHasSlots && promoWin.canParticipate) {
    newAd.promoEligible = true;
    if (supabaseClient) {
      supabaseClient.from('ads').update({ promo_eligible: true }).eq('id', newAd.id).then();
    }
  }

  ads.unshift(newAd);
  saveCachedAds();

  closeModal('modal-create-ad');
  localStorage.removeItem('bs_ad_draft');
  selectedCategory = 'all';
  currentPage = 1;
  renderCategoryPills();
  renderAds();
  updateNavState();

  if (newAd.promoEligible) {
    const cfg = (typeof PROMO_CAMPAIGN_CONFIG !== 'undefined' && PROMO_CAMPAIGN_CONFIG)
      ? PROMO_CAMPAIGN_CONFIG
      : { currency: 'SYP', rewardAmount: 50 };
    const uname = String(postingUser.username || '').toLowerCase();
    const eligibleCount = ads.filter(a =>
      a.sellerUsername &&
      a.sellerUsername.toLowerCase() === uname &&
      a.promoEligible &&
      !a.promoParticipate
    ).length;
    const accruedSum = +(eligibleCount * (Number(cfg.rewardAmount) || 50)).toFixed(2);
    showToast(`Объявление засчитано в акцию! Накоплено: ${accruedSum} ${cfg.currency} (${eligibleCount} объявл.). Откройте Профиль для вывода.`, 'success');
  } else {
    showToast('Объявление успешно опубликовано!', 'success');
  }
}

function openEditAdModal(adId) {
  const ad = ads.find(a => a.id === adId);
  if (!ad) return;
  const isOwner = currentUser && (currentUser.username.toLowerCase() === (ad.sellerUsername || '').toLowerCase() || currentUser.role === 'SUPERUSER' || currentUser.role === 'ADMIN');
  if (!isOwner) {
    showToast('Нет прав для редактирования!', 'error');
    return;
  }

  if (typeof translateStaticUI === 'function') {
    translateStaticUI(currentLang);
  }
  
const ownerContainer = byId('edit-ad-owner-container');
  const ownerSelect = byId('edit-ad-seller-username');
  if (ownerContainer && ownerSelect) {
    if (currentUser.role === 'SUPERUSER' || currentUser.role === 'ADMIN') {
      ownerSelect.innerHTML = users.map(u => `<option value="${u.username}">@${u.username} — ${u.kunya || t('без имени')}</option>`).join('');
      ownerSelect.value = ad.sellerUsername || currentUser.username;
      ownerContainer.classList.remove('hidden');
    } else {
      ownerContainer.classList.add('hidden');
    }
  }

  pendingEditImages = ad.images ? [...ad.images] : [ad.image];
  renderPhotoThumbnailsGrid('edit');
  fillCategorySelect(byId('edit-ad-category'), ad.category);
  byId('edit-ad-id').value = ad.id;
  byId('edit-ad-title').value = ad.title || '';
  byId('edit-ad-region').value = ad.region || 'DAM';
  byId('edit-ad-city').value = ad.city || '';
byId('edit-ad-is-women-only').checked = !!ad.isWomenOnly;
  byId('edit-ad-is-free').checked = !!ad.isFree;
  byId('edit-ad-is-negotiable').checked = !!ad.isNegotiable;
  byId('edit-ad-price').value = (ad.isFree || ad.isNegotiable) ? '0' : (ad.price || 0);
  byId('edit-ad-currency').value = ad.currency || 'USD';

  if (ad.isFree) toggleEditFreePriceField(true);
  else if (ad.isNegotiable) toggleEditNegotiableField(true);
  else toggleEditNegotiableField(false);
  byId('edit-ad-desc').value = ad.desc || '';
  if (byId('edit-ad-external-link')) byId('edit-ad-external-link').value = ad.link || '';
  
  const hasDisc = !!(ad.oldPrice && ad.oldPrice > ad.price);
  byId('edit-ad-has-discount').checked = hasDisc;
  byId('discount-fields-wrap').classList.toggle('hidden', !hasDisc);
  byId('edit-ad-old-price').value = hasDisc ? ad.oldPrice : '';
  closeModal('modal-ad-detail');
  openModal('modal-edit-ad');
}

async function handleEditAdSubmit(e) {
  e.preventDefault();
  const adId = byId('edit-ad-id').value;
  const ad = ads.find(a => a.id === adId);
  if (!ad || !currentUser) return;

  const ownerSelect = byId('edit-ad-seller-username');
  let targetUser = currentUser;
  if (ownerSelect && ownerSelect.value && (currentUser.role === 'SUPERUSER' || currentUser.role === 'ADMIN')) {
    const found = users.find(u => u.username && u.username.toLowerCase() === ownerSelect.value.toLowerCase());
    if (found) targetUser = found;
  }

  const imgs = [...pendingEditImages];
  if (!imgs.length) imgs.push(PLACEHOLDER_IMG);

const isDisc = byId('edit-ad-has-discount')?.checked;
  const oldPriceVal = isDisc ? parseFloat(byId('edit-ad-old-price').value || 0) : null;
  let extEditLink = (byId('edit-ad-external-link')?.value || '').trim();
  if (extEditLink && !extEditLink.startsWith('http://') && !extEditLink.startsWith('https://')) {
    extEditLink = 'https://' + extEditLink;
  }

  const updatedData = {
    id: adId,
    title: byId('edit-ad-title').value.trim(),
    category: byId('edit-ad-category').value,
    storeCategory: ad.storeCategory || '',
    region: byId('edit-ad-region').value,
    city: byId('edit-ad-city').value.trim(),
    isWomenOnly: byId('edit-ad-is-women-only').checked,
    isFree: byId('edit-ad-is-free').checked,
    isNegotiable: byId('edit-ad-is-negotiable')?.checked || false,
    price: (byId('edit-ad-is-free').checked || byId('edit-ad-is-negotiable')?.checked) ? 0 : parseFloat(byId('edit-ad-price').value || 0),
    oldPrice: oldPriceVal,
    currency: byId('edit-ad-currency').value,
    desc: byId('edit-ad-desc').value.trim(),
    link: extEditLink,
    images: imgs,
    image: imgs[0],
    sellerUsername: targetUser.username,
    sellerUid: targetUser.uid || '',
    sellerKunya: targetUser.kunya || targetUser.username,
    sellerWhatsapp: targetUser.whatsapp || '',
    queue: ad.queue || []
  };

  checkFavoritesAndQueueAlerts(ad, updatedData);
  
  if (supabaseClient) {
    const dbPayload = {
      title: updatedData.title,
      category: updatedData.category,
      store_category: updatedData.storeCategory,
      region: updatedData.region,
      city: updatedData.city,
      is_women_only: updatedData.isWomenOnly,
      is_free: updatedData.isFree,
      is_negotiable: updatedData.isNegotiable,
      price: updatedData.price,
      old_price: updatedData.oldPrice,
      currency: updatedData.currency,
      description: updatedData.desc,
      link: updatedData.link,
      images: updatedData.images,
      image: updatedData.image,
      seller_username: updatedData.sellerUsername,
      seller_uid: updatedData.sellerUid,
      seller_kunya: updatedData.sellerKunya,
      seller_whatsapp: updatedData.sellerWhatsapp
    };
	
    supabaseClient.from('ads').update(dbPayload).eq('id', adId).then().catch(err => console.warn('Supabase background sync:', err));
  }

  Object.assign(ad, updatedData);
  saveCachedAds();
  closeModal('modal-edit-ad');
  renderCategoryPills();
  renderAds();
  showToast('Объявление обновлено!', 'success');
}

async function setAdStatusSecure(adId, newStatus, successMsg) {
  const ad = ads.find(a => a.id === adId);
  if (!ad) return;

  if (!currentUser) {
    openAuthModal();
    showToast('Войдите в аккаунт', 'warning');
    return;
  }

  const callerId = currentUser.uid || currentUser.username;
  const targetStatus = String(newStatus).toUpperCase();

  // 1. Сначала гарантированно сохраняем в Supabase
  if (supabaseClient) {
    try {
      const { data: res, error } = await supabaseClient.rpc('set_ad_status', {
        p_ad_id: ad.id,
        p_caller_id: callerId,
        p_new_status: targetStatus
      });

      if (error || (res && !res.success)) {
        // Запасной прямой апдейт
        const { error: directErr } = await supabaseClient
          .from('ads')
          .update({ status: targetStatus })
          .eq('id', ad.id);

        if (directErr) {
          console.error('Ошибка записи статуса в БД:', directErr);
          showToast('Ошибка сохранения статуса в базе: ' + directErr.message, 'error');
          return;
        }
      }
    } catch (err) {
      console.error('Сбой сети при обновлении статуса:', err);
      showToast('Ошибка соединения с сервером', 'error');
      return;
    }
  }

  // 2. Фиксируем в локальном массиве и кэше
  ad.status = targetStatus;
  saveCachedAds();

  closeModal('modal-ad-detail');
  closeModal('modal-my-shop');
  if (byId('modal-shop-showcase') && !byId('modal-shop-showcase').classList.contains('hidden')) {
    openShopShowcase(ad.sellerUid || ad.sellerUsername);
  }

  renderAds();
  renderCategoryPills();
  if (typeof SYSTEM_CONFIG !== 'undefined' && SYSTEM_CONFIG.adminTab === 'ads') {
    renderAdminTabContent();
  }
  showToast(successMsg, 'success');
}

async function doToggleLike(adId) { 
  if (!currentUser) { openAuthModal(); showToast(t('Войдите в аккаунт, чтобы ставить лайки'), 'warning'); return false; }
  const isCombo = typeof adId === 'string' && adId.startsWith('COMBO-');
  const target = isCombo ? combos.find(c => c.id === adId) : ads.find(a => a.id === adId);
  if (!target) return false; 

  if (!Array.isArray(target.likes)) target.likes = []; 
  const i = target.likes.indexOf(currentUser.username); 
  const isAdding = i === -1;
  
  if (isAdding) target.likes.push(currentUser.username); 
  else target.likes.splice(i, 1); 

  saveCachedAds(); 
  if (typeof saveCachedCombos === 'function') saveCachedCombos();

  if (supabaseClient) {
    const table = isCombo ? 'combos' : 'ads';
    try {
      const { data: fresh } = await supabaseClient.from(table).select('likes').eq('id', adId).single();
      let remoteLikes = Array.isArray(fresh?.likes) ? [...fresh.likes] : [];
      const remoteIdx = remoteLikes.indexOf(currentUser.username);
      if (isAdding && remoteIdx === -1) {
        remoteLikes.push(currentUser.username);
      } else if (!isAdding && remoteIdx !== -1) {
        remoteLikes.splice(remoteIdx, 1);
      }
      target.likes = remoteLikes;
      saveCachedAds();
      await supabaseClient.from(table).update({ likes: remoteLikes }).eq('id', adId);
    } catch(err) {
      console.warn('Sync like error:', err);
    }
  }
  return true; 
}

async function toggleLike(adId, e) { if (e) e.stopPropagation(); if (!(await doToggleLike(adId))) return; renderAds(); }
async function toggleLikeDetail(adId) { if (!(await doToggleLike(adId))) return; renderAds(); openAdDetail(adId, false); }

function toggleFavorite(adId, e) { 
  if (e) e.stopPropagation(); 
  if (!Array.isArray(favorites)) favorites = [];
  if (favorites.includes(adId)) { 
    favorites = favorites.filter(i => i !== adId); 
    showToast('Удалено из избранного', 'info'); 
  } else { 
    favorites.push(adId); 
    showToast('Добавлено в избранное!', 'success'); 
  } 
  try { localStorage.setItem('bs_favorites', JSON.stringify(favorites)); } catch (err) {} 
  if (currentUser) {
    currentUser.favorites = favorites;
    saveUserSession(currentUser, true);
    if (supabaseClient) {
      const query = currentUser.uid 
        ? supabaseClient.from('users').update({ favorites: favorites }).eq('uid', currentUser.uid)
        : supabaseClient.from('users').update({ favorites: favorites }).eq('username', currentUser.username);
      query.then().catch(() => {});
    }
  }
  renderCategoryPills(); 
  renderAds(); 
}

async function joinQueue(adId) { 
  if (!currentUser) { openAuthModal(); return; } 
  const ad = ads.find(a => a.id === adId); 
  if (!ad) return; 
  if (!ad.queue) ad.queue = []; 
  if (ad.queue.some(q => q.username === currentUser.username)) return; 

  const queueItem = { 
    username: currentUser.username, 
    kunya: currentUser.kunya || currentUser.username, 
    whatsapp: currentUser.whatsapp || '', 
    timestamp: Date.now() 
  }; 

  ad.queue.push(queueItem); 
  saveCachedAds(); 
  openAdDetail(adId, false); 
  showToast('Вы успешно заняли очередь!', 'success'); 

  if (supabaseClient) {
    try {
      const { data: fresh } = await supabaseClient.from('ads').select('queue').eq('id', adId).single();
      let latestQueue = Array.isArray(fresh?.queue) ? fresh.queue : [];
      if (!latestQueue.some(q => q.username === currentUser.username)) {
        latestQueue.push(queueItem);
        await supabaseClient.from('ads').update({ queue: latestQueue }).eq('id', adId);
        ad.queue = latestQueue;
        saveCachedAds();
      }
    } catch (err) {
      console.warn('Queue join sync warning:', err);
    }
  }
}

async function leaveQueue(adId) { 
  if (!currentUser) return; 
  const ad = ads.find(a => a.id === adId); 
  if (!ad) return; 
  if (!ad.queue) ad.queue = []; 
  ad.queue = ad.queue.filter(q => q.username !== currentUser.username); 
  saveCachedAds(); 
  openAdDetail(adId, false); 
  showToast('Вы вышли из очереди', 'info'); 

  if (supabaseClient) {
    try {
      const { data: fresh } = await supabaseClient.from('ads').select('queue').eq('id', adId).single();
      let latestQueue = Array.isArray(fresh?.queue) ? fresh.queue : [];
      latestQueue = latestQueue.filter(q => q.username !== currentUser.username);
      await supabaseClient.from('ads').update({ queue: latestQueue }).eq('id', adId);
      ad.queue = latestQueue;
      saveCachedAds();
    } catch (err) {
      console.warn('Queue leave sync warning:', err);
    }
  }
}

async function queueToggleCard(adId) { 
  if (!currentUser) { openAuthModal(); return; } 
  const ad = ads.find(a => a.id === adId); 
  if (!ad) { openAdDetail(adId); return; } 
  if (!ad.queue) ad.queue = []; 
  const idx = ad.queue.findIndex(q => q.username === currentUser.username); 
  if (idx !== -1) { 
    await leaveQueue(adId);
  } else { 
    await joinQueue(adId);
  } 
  renderAds(); 
}

function changePage(p) { currentPage = p; renderAds(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
function resetPageAndRender() { currentPage = 1; renderAds(); }

function toggleTheme() { 
  document.body.classList.toggle('light-mode'); 
  localStorage.setItem('bs_theme', document.body.classList.contains('light-mode') ? 'light' : 'dark'); 
  const ic = byId('sb-theme-ic'); 
  if (ic) ic.innerHTML = document.body.classList.contains('light-mode') ? IGSVG.moon() : IGSVG.sun(); 
  if (!byId('modal-profile').classList.contains('hidden')) openProfileModal(); 
}

function changeLanguage(lang) {
  if (currentLang === lang) return;
  currentLang = lang;
  localStorage.setItem('bs_app_lang', lang);

  if (lang === 'ar') {
    document.documentElement.dir = 'rtl';
    document.documentElement.lang = 'ar';
  } else {
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = 'ru';
  }

  if (typeof translateStaticUI === 'function') {
    translateStaticUI(lang);
  }
  const currentMarqueeRaw = MARQUEE_SETTINGS.text || localStorage.getItem(MARQUEE_STORAGE_KEY) || '';
  if (typeof updateMarqueeText === 'function' && currentMarqueeRaw) {
    updateMarqueeText(currentMarqueeRaw);
  }
  updateNavState();
  renderCategoryPills();
  renderAds();
}

function switchAuthTab(tab) { 
  const l = byId('tab-login'), r = byId('tab-register');
  const lf = byId('login-fields'), rf = byId('reg-fields');

  if (tab === 'login') { 
    if (l) { l.style.borderColor = '#0095f6'; l.style.color = '#0095f6'; }
    if (r) { r.style.borderColor = 'transparent'; r.style.color = 'var(--ig-text2)'; }
    if (lf) lf.classList.remove('hidden');
    if (rf) rf.classList.add('hidden');
  } else { 
    if (r) { r.style.borderColor = '#0095f6'; r.style.color = '#0095f6'; }
    if (l) { l.style.borderColor = 'transparent'; l.style.color = 'var(--ig-text2)'; }
    if (lf) lf.classList.add('hidden');
    if (rf) rf.classList.remove('hidden');
  } 
}

function openAuthModal() { 
  const l = byId('tab-login'), r = byId('tab-register'), b = byId('auth-submit-btn');
  if (l) l.innerText = t('Вход');
  if (r) r.innerText = t('Регистрация');
  if (b) b.innerText = t('Войти');
  
  const uInp = byId('auth-username'), pInp = byId('auth-password');
  if (uInp) uInp.placeholder = t('Логин или WhatsApp *');
  if (pInp) pInp.placeholder = t('Пароль *');

  const remLbl = byId('auth-remember-me')?.parentElement?.querySelector('span');
  if (remLbl) remLbl.innerText = t('Запомнить вход');

  switchAuthTab('login');
  openModal('modal-auth'); 
}

async function handleAuthSubmit(e) {
  e.preventDefault();
const isReg = !byId('reg-fields').classList.contains('hidden');
  const remember = byId('auth-remember-me') ? byId('auth-remember-me').checked : true;
  const btn = isReg ? (byId('auth-reg-submit-btn') || e.submitter) : byId('auth-submit-btn');
  const originalText = btn ? btn.innerText : 'Отправить';
  if (btn) btn.disabled = true;
  
  if (isReg) {
    const whatsappRaw = byId('auth-whatsapp').value.trim();
    const whatsappCheck = validateWhatsApp(whatsappRaw);
    if (!whatsappCheck.valid) {
      showToast(whatsappCheck.error, 'error');
      btn.disabled = false; btn.innerText = originalText;
      return;
    }
    const whatsapp = whatsappCheck.number;

const cleanWa = whatsapp.replace(/\D/g, '');

const genderRadio = document.querySelector('input[name="quick-auth-gender"]:checked') || document.querySelector('input[name="auth-gender"]:checked');
    if (!genderRadio) {
      showToast(currentLang === 'ar' ? 'الرجاء تحديد الجنس (رجل / امرأة)' : 'Пожалуйста, укажите ваш пол!', 'warning');
      btn.disabled = false;
      btn.innerText = originalText;
      return;
    }
    const selectedGender = genderRadio.value;
	
    // 1. Проверяем существование номера строго в актуальной базе Supabase
    if (supabaseClient) {
      const { data: dbUser } = await supabaseClient
        .from('users')
        .select('uid, whatsapp')
        .or(`whatsapp.ilike.%${cleanWa}%,whatsapp.eq.+${cleanWa},whatsapp.eq.${cleanWa}`)
        .maybeSingle();

      if (dbUser) {
        showToast('Этот номер уже зарегистрирован! Войдите во вкладке Вход.', 'warning');
        btn.disabled = false;
        btn.innerText = originalText;
        return;
      }
    }
	
    const otpBlock = byId('auth-otp-block');
    const otpInput = byId('auth-otp-code');

// Шаг 1: генерация и отправка одноразового кода
    if (!pendingRegVerification || pendingRegVerification.whatsapp !== whatsapp) {
      btn.innerText = 'Отправка кода...';
      const generatedCode = String(Math.floor(100000 + Math.random() * 900000));
      const autoPass = 'sham' + Math.floor(1000 + Math.random() * 9000);
      const autoLogin = 'user_' + whatsapp.replace(/\D/g,'').slice(-6);

      // Сразу сохраняем данные верификации, чтобы не потерять сгенерированный код и пол
      pendingRegVerification = {
        code: generatedCode,
        username: autoLogin,
        password: autoPass,
        whatsapp: whatsapp,
        gender: selectedGender,
        createdAt: Date.now()
      };

      try {
        const gatewayRes = await fetch('https://whatsapp-gateway-kohl.vercel.app/send-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            phone: whatsapp, 
            code: `${generatedCode}\n👤 Ваш логин: ${autoLogin}\n🔑 Ваш пароль: ${autoPass}` 
          })
        });

        const gatewayData = await gatewayRes.json();
        if (!gatewayRes.ok || !gatewayData.success) {
          throw new Error(gatewayData.error || 'Ошибка шлюза');
        }
        showToast('Код и данные входа отправлены в WhatsApp!', 'success');
      } catch (err) {
        console.warn('WhatsApp Gateway error (500), fallback activated:', err);
        // Если шлюз упал с 500 ошибкой, выводим код на экран, чтобы пользователь не завис
        showToast(`⚠️ Шлюз недоступен (500). Ваш код: ${generatedCode}`, 'warning');
        
        // Автоматически подставляем код в поле ввода для удобства
        const otpInputEl = byId('auth-otp-code');
        if (otpInputEl) otpInputEl.value = generatedCode;
      }

      if (otpBlock) otpBlock.classList.remove('hidden');
      if (otpInput) { otpInput.value = ''; otpInput.focus(); }

      if (typeof startOtpTimer === 'function') startOtpTimer();
      btn.disabled = false;
      btn.innerText = 'Подтвердить код';
      return;
    } 

   // Шаг 2: проверка кода
    const enteredCode = otpInput?.value.trim();

    // Если это верификация старого/текущего аккаунта:
    if (pendingOldUserOtp && currentUser) {
      if (!enteredCode || enteredCode !== pendingOldUserOtp.code) {
        showToast('Неверный код из WhatsApp!', 'error');
        btn.disabled = false; btn.innerText = 'Подтвердить код';
        return;
      }

      currentUser.phoneVerified = true;
      currentUser.phone_verified = true;

      if (supabaseClient && currentUser.uid) {
        await supabaseClient.from('users').update({ phone_verified: true }).eq('uid', currentUser.uid);
      }

      saveUserSession(currentUser, true);
      pendingOldUserOtp = null;
      if (otpBlock) otpBlock.classList.add('hidden');
      closeModal('modal-auth');
      openProfileModal();
      renderAds();
      showToast('Ваш аккаунт и номер WhatsApp успешно подтверждены! 🎉', 'success');
      btn.disabled = false; btn.innerText = 'Войти';
      return;
    }

    // Иначе это обычная новая регистрация:
    if (!enteredCode || !pendingRegVerification || enteredCode !== pendingRegVerification.code) {
      showToast('Неверный код из WhatsApp!', 'error');
      btn.disabled = false; btn.innerText = 'Подтвердить код';
      return;
    }

    btn.innerText = 'Создание профиля...';
    const passHash = await sha256(pendingRegVerification.password);
    const uid = 'u_' + Date.now();

    const { data: regRes, error: regErr } = await supabaseClient.rpc('register_new_user', {
      p_uid: uid,
      p_username: pendingRegVerification.username,
      p_password_hash: passHash,
      p_kunya: 'Пользователь',
      p_gender: pendingRegVerification.gender || selectedGender || 'MALE',
      p_whatsapp: pendingRegVerification.whatsapp,
      p_avatar: null
    });
    if (regErr || !regRes || !regRes.success) {
      showToast(regRes?.error || 'Ошибка создания аккаунта', 'error');
      btn.disabled = false; btn.innerText = 'Подтвердить код';
      return;
    }

    const localUser = regRes.user;
    users.push(localUser);
saveUserSession(localUser, remember);
    pendingRegVerification = null;
    if (otpBlock) otpBlock.classList.add('hidden');
    closeModal('modal-auth');
    showToast(`${t('Добро пожаловать!')} ${t('Логин:')} @${localUser.username}`, 'success');
    btn.disabled = false; btn.innerText = 'Войти';
    return;
	} else {
    // Вход по логину или номеру WhatsApp
    btn.innerText = 'Проверка...';
    const loginIdentifier = byId('auth-username').value.trim();
    const rawPassword = byId('auth-password').value;
    const password = await sha256(rawPassword);

    const isArchivedLocally = archivedUsers.some(u => 
      (u.username && u.username.toLowerCase() === loginIdentifier.toLowerCase()) ||
      (u.whatsapp && u.whatsapp.replace(/\D/g,'') === loginIdentifier.replace(/\D/g,''))
    );

    if (isArchivedLocally) {
      showToast('Этот аккаунт перенесен в архив администратором. Доступ заблокирован.', 'error');
      btn.disabled = false; btn.innerText = originalText;
      return;
    }

    if (!supabaseClient) {
      showToast('Нет соединения с базой данных', 'error');
      btn.disabled = false; btn.innerText = originalText;
      return;
    }

try {
      let foundUser = null;

      // 1. Попытка через RPC-функцию базы
      try {
        const { data: res, error: rpcErr } = await supabaseClient.rpc('verify_user_login', {
          p_username: loginIdentifier,
          p_password_hash: password
        });
        if (!rpcErr && res && res.success && res.user) {
          foundUser = res.user;
        }
      } catch (e) {}

      // 2. Прямой поиск в таблице users по логину или номеру
      if (!foundUser) {
        const cleanWa = loginIdentifier.replace(/\D/g, '');
        let q = supabaseClient.from('users').select('*');
        if (cleanWa.length >= 7) {
          q = q.or(`username.ilike.${loginIdentifier},whatsapp.ilike.%${cleanWa}%`);
        } else {
          q = q.ilike('username', loginIdentifier);
        }

        const { data: dbUsers } = await q;
        if (dbUsers && dbUsers.length > 0) {
          const match = dbUsers.find(u => u.password_hash === password);
          if (match) {
            foundUser = {
              ...match,
              passwordHash: match.password_hash,
              phoneVerified: Boolean(match.phone_verified || match.phoneVerified),
              avitocashBalance: Number(match.avitocash_balance || 0),
              trialBalance: Number(match.trial_balance || 0),
              showWomenAds: !!match.show_women_ads,
              verifiedShop: !!match.verified_shop
            };
          }
        }
      }
	  
      if (foundUser) {
		  if (foundUser.is_archived || foundUser.isArchived) {
          showToast('Этот аккаунт заблокирован и находится в архиве.', 'error');
          btn.disabled = false; btn.innerText = originalText;
          return;
        }

const idx = users.findIndex(u => u.uid === foundUser.uid);
        if (idx !== -1) users[idx] = foundUser;
        else users.push(foundUser);

        if (Array.isArray(foundUser.favorites)) {
          favorites = [...new Set([...(Array.isArray(favorites) ? favorites : []), ...foundUser.favorites])];
          try { localStorage.setItem('bs_favorites', JSON.stringify(favorites)); } catch (err) {}
        }

saveUserSession(foundUser, remember);
        closeModal('modal-auth');
        showToast(`${t('С возвращением,')} ${foundUser.kunya || foundUser.username}!`, 'success');
		} else {
			showToast('Неверный логин или пароль!', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Ошибка входа.', 'error');
    }
    btn.disabled = false; btn.innerText = originalText;
  }
}

function logout() {
  currentUser = null;
  localStorage.removeItem('bs_current_user');
  sessionStorage.removeItem('bs_current_user');
  closeModal('modal-profile');
  updateAuthUI();
  showToast('Вы вышли из аккаунта', 'info');
}

/* ================= INITIALIZATION AT STARTUP ================= */
document.addEventListener('DOMContentLoaded', () => {
// Включение прокрутки колесиком мыши для горизонтальных списков на ПК
  const catScroll = byId('categories-container');
  if (catScroll) {
    catScroll.addEventListener('wheel', (e) => {
      if (e.deltaY !== 0) {
        e.preventDefault();
        catScroll.scrollLeft += e.deltaY;
      }
    }, { passive: false });
  }

  const isLight = localStorage.getItem('bs_theme') === 'light';
  if (isLight) {
    document.body.classList.add('light-mode');
  }
  const themeIc = byId('sb-theme-ic');
  if (themeIc) {
    themeIc.innerHTML = isLight ? IGSVG.moon() : IGSVG.sun();
  }

  if (currentLang === 'ar') {
    document.documentElement.dir = 'rtl';
    document.documentElement.lang = 'ar';
  }
  
  window.addEventListener('scroll', () => {
    const btn = byId('btn-scroll-top');
    if (btn) {
      if (window.scrollY > 300) btn.classList.add('visible');
      else btn.classList.remove('visible');
    }
  });

try {
    loadCachedAds();
    if (typeof loadMarqueeText === 'function') {
      loadMarqueeText();
    }
  } catch(e) {
    console.warn('loadCachedAds error:', e);
  }
  
  try {
    restoreUserSession();
  } catch(e) {
    console.warn('restoreUserSession error:', e);
  }

  if (typeof renderCategoryPills === 'function') renderCategoryPills();
  if (typeof renderAds === 'function') renderAds();

try {
    initSupabaseSync();
    initDriveAutoBackup();
  } catch(e) {
    console.warn('initSupabaseSync error:', e);
  }
  
try {
    fetchLiveExchangeRates();
    setInterval(fetchLiveExchangeRates, 5 * 60 * 1000);
    setInterval(checkExpiredAdsStatus, 60 * 60 * 1000);
    requestPushPermission();
    checkUrlHashAdOpen();
    if (typeof recordSiteVisitTraffic === 'function') recordSiteVisitTraffic();
	
  // Инициализация Telegram Mini App
    if (window.Telegram && window.Telegram.WebApp) {
      const tg = window.Telegram.WebApp;
      tg.ready();
      tg.expand();

      // Если сессия пустая, но зашли через Telegram — авторизуем автоматически
      if (!currentUser && tg.initDataUnsafe?.user) {
        setTimeout(handleTelegramInstantAuth, 300);
      }
    }
  } catch(e) {
    console.warn('Startup async services error:', e);
  }
  });

window.addEventListener('hashchange', checkUrlHashAdOpen);

// Безопасная конвертация цены объявления в USD
function adToUSD(ad) {
  if (!ad) return 0;
  const rawPrice = typeof ad.price === 'number' ? ad.price : parseFloat(ad.price);
  if (isNaN(rawPrice) || rawPrice <= 0) return 0;
  const curr = (ad.currency || 'USD').toUpperCase();
  if (curr === 'USD') return rawPrice;
  const fallbackRates = { USD: 1, SYP: 131.70, TRY: 47.74, SAR: 3.75 };
  const activeRates = (typeof EXCHANGE_RATES !== 'undefined' && EXCHANGE_RATES) ? EXCHANGE_RATES : fallbackRates;
  const rate = parseFloat(activeRates[curr] || fallbackRates[curr]);
  if (!rate || isNaN(rate) || rate <= 0) return rawPrice;
  return rawPrice / rate;
}

// 1. Расчет расстояния между точками (для фильтра «Рядом»)
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
	if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  const R = 6371; // Радиус Земли в км
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

// 2. Навигация по фотографиям прямо в ленте карточки (Instagram-стиль)
function cardNav(event, adId, dir) {
  if (event) event.stopPropagation();
  
  const isCombo = typeof adId === 'string' && (adId.startsWith('COMBO-') || adId.includes('COMBO'));
  
  if (isCombo) {
    const v = (typeof getListingById === 'function') ? getListingById(adId) : null;
    if (!v || !v.comboItems || v.comboItems.length < 2) return;
    
    const itemLeft = v.comboItems[0];
    const itemRight = v.comboItems[1];
    
    const imgsLeft = (itemLeft.images && itemLeft.images.length) ? itemLeft.images : [itemLeft.image || PLACEHOLDER_IMG];
    const imgsRight = (itemRight.images && itemRight.images.length) ? itemRight.images : [itemRight.image || PLACEHOLDER_IMG];
    
    if (dir === -1) {
      const key = `${adId}_left`;
      if (cardPhotoIndex[key] === undefined) cardPhotoIndex[key] = 0;
      cardPhotoIndex[key] = (cardPhotoIndex[key] + 1) % imgsLeft.length;
      const leftEl = byId(`cimg-left-${adId}`);
      if (leftEl) leftEl.src = imgsLeft[cardPhotoIndex[key]];
    } else {
      const key = `${adId}_right`;
      if (cardPhotoIndex[key] === undefined) cardPhotoIndex[key] = 0;
      cardPhotoIndex[key] = (cardPhotoIndex[key] + 1) % imgsRight.length;
      const rightEl = byId(`cimg-right-${adId}`);
      if (rightEl) rightEl.src = imgsRight[cardPhotoIndex[key]];
    }
    return;
  }

  const ad = ads.find(a => a.id === adId);
  if (!ad) return;
  const imgs = (ad.images && ad.images.length) ? ad.images : [ad.image || PLACEHOLDER_IMG];
  if (imgs.length <= 1) return;
  
  if (cardPhotoIndex[adId] === undefined) cardPhotoIndex[adId] = 0;
  cardPhotoIndex[adId] = (cardPhotoIndex[adId] + dir + imgs.length) % imgs.length;
  
  const imgEl = byId(`cimg-${adId}`);
  const dotsEl = byId(`cdot-${adId}`);
  const bgEl = byId(`cbg-${adId}`);
  
  const idx = cardPhotoIndex[adId];
  if (imgEl) imgEl.src = imgs[idx];
  if (bgEl) bgEl.style.backgroundImage = `url('${imgs[idx]}')`;
  if (dotsEl) {
    dotsEl.innerHTML = imgs.map((_, i) => `<span class="w-1.5 h-1.5 rounded-full ${i === idx ? 'bg-white' : 'bg-white/40'}"></span>`).join('');
  }
}

// 3. Смена статуса продавцом: «Продано»
function markAdSold(adId) {
  setAdStatusSecure(adId, 'SOLD', t('Объявление отмечено как проданное'));
}

// 4. Смена статуса продавцом: «Передумал»
function markAdWithdrawn(adId) {
  setAdStatusSecure(adId, 'WITHDRAWN', t('Статус изменен: передумал продавать'));
}

// 5. Архивация объявления с подтверждением
function archiveAdWithConfirm(adId) {
  showConfirmModal(t('Архивация'), t('Перенести объявление в архив?'), () => {
    setAdStatusSecure(adId, 'ARCHIVED', t('Объявление перенесено в архив'));
  });
}

// 6. Восстановление объявления из архива
function restoreAd(adId) {
  setAdStatusSecure(adId, 'ACTIVE', t('Объявление успешно восстановлено'));
}

// Обработчик живого поиска и синхронизации Desktop / Mobile инпутов
let searchDebounceTimer = null;
function onSearchInput(el) {
  const val = (el ? el.value : '').trim();
  const desktop = byId('search-input-desktop');
  const mobile = byId('search-input');
  if (desktop && desktop !== el) desktop.value = el.value;
  if (mobile && mobile !== el) mobile.value = el.value;
  searchQuery = val;
  
  renderSearchSuggestions(val);

  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    resetPageAndRender();
  }, 120);
}

async function renderSearchSuggestions(query) {
  const listDesktop = byId('search-suggestions-desktop');
  const listMobile = byId('search-suggestions-mobile');
  if (!query || query.trim().length < 1) {
    if (listDesktop) listDesktop.classList.add('hidden');
    if (listMobile) listMobile.classList.add('hidden');
    return;
  }

  const cleanQ = normalizeArabicText(query);
  const isAr = currentLang === 'ar';

  const matches = [];
  for (const a of ads) {
    if (a.status !== 'ACTIVE') continue;

    let titleNorm = normalizeArabicText(a.title);
    let descNorm = normalizeArabicText(a.desc || '');
    let matched = titleNorm.includes(cleanQ) || descNorm.includes(cleanQ);

    if (!matched && isAr) {
      const catObj = categories.find(c => c.id === a.category);
      if (catObj && normalizeArabicText(t(catObj.name)).includes(cleanQ)) {
        matched = true;
      }
      if (!matched && typeof TRANSLATE_CACHE !== 'undefined') {
        const cacheKey = `ar_${(a.title || '').trim()}`;
        if (TRANSLATE_CACHE[cacheKey]) {
          matched = normalizeArabicText(TRANSLATE_CACHE[cacheKey]).includes(cleanQ);
        }
      }
    }

    if (matched) {
      matches.push(a);
      if (matches.length >= 6) break;
    }
  }

  if (matches.length === 0) {
    if (listDesktop) listDesktop.classList.add('hidden');
    if (listMobile) listMobile.classList.add('hidden');
    return;
  }

  const itemsHtml = await Promise.all(matches.map(async a => {
    let displayTitle = a.title;
    if (isAr && typeof translateDynamic === 'function') {
      displayTitle = await translateDynamic(a.title, 'ar');
    }
    return `
      <div onclick="openAdDetail('${a.id}'); renderSearchSuggestions('');" class="px-3 py-2 text-xs t1 hover:bg-field cursor-pointer flex items-center justify-between border-b b-ig last:border-0">
        <span class="truncate font-semibold">${displayTitle}</span>
        <span class="text-[10px] text-blue-500 shrink-0 font-bold">$${Number(a.price || 0).toFixed(2)}</span>
      </div>
    `;
  }));

  const html = itemsHtml.join('');
  [listDesktop, listMobile].forEach(l => {
    if (l) {
      l.innerHTML = html;
      l.classList.remove('hidden');
    }
  });
}

function selectSearchSuggestion(title) {
  const desktop = byId('search-input-desktop');
  const mobile = byId('search-input');
  if (desktop) desktop.value = title;
  if (mobile) mobile.value = title;
  searchQuery = title;
  renderSearchSuggestions('');
  resetPageAndRender();
}

// 6.1. Полное удаление объявления (с подтверждением и защитой от возврата)
function deleteAdWithConfirm(adId) {
  deleteAdPermanently(adId);
}

function deleteAdPermanently(adId) {
	const ad = ads.find(a => a.id === adId);
  if (!ad) return;

  const isOwner = currentUser && (
    currentUser.username.toLowerCase() === (ad.sellerUsername || '').toLowerCase() ||
    currentUser.role === 'SUPERUSER' ||
    currentUser.role === 'ADMIN'
  );

if (!isOwner) {
    showToast(t('У вас нет прав для удаления этого объявления'), 'error');
    return;
  }

  showConfirmModal(t('Удаление объявления'), t('Вы уверены, что хотите навсегда удалить это объявление? Восстановить его будет невозможно.'), async () => {

	  // 1. Фиксируем удаление в локальном черном списке (чтобы не вернулось из кэша)
    markAdDeletedLocally(adId);

    // 2. Удаляем из памяти
    ads = ads.filter(a => a.id !== adId);
    favorites = favorites.filter(id => id !== adId);
    try { localStorage.setItem('bs_favorites', JSON.stringify(favorites)); } catch (e) {}
    saveCachedAds();

    // 3. Закрываем модалки и обновляем UI
    closeModal('modal-ad-detail');
    closeModal('modal-edit-ad');
    closeModal('modal-my-shop');
    renderCategoryPills();
    renderAds();
    if (typeof SYSTEM_CONFIG !== 'undefined' && SYSTEM_CONFIG.adminTab === 'ads') {
      renderAdminTabContent();
    }

    showToast(t('Объявление удалено навсегда'), 'info');

// 4. Удаляем из Supabase базы и очищаем Storage
    if (supabaseClient) {
      try {
        await supabaseClient.from('ads').delete().eq('id', adId);
        
        const imgsToDelete = (Array.isArray(ad.images) ? ad.images : [ad.image])
          .filter(url => url && typeof url === 'string' && url.includes('/storage/v1/object/public/listings/'))
          .map(url => url.split('/listings/').pop());

        if (imgsToDelete.length > 0) {
          await supabaseClient.storage.from('listings').remove(imgsToDelete);
        }

        if (currentUser) {
          supabaseClient.rpc('secure_manage_ad', {
            p_ad_id: adId,
            p_caller_id: currentUser.uid || currentUser.username,
            p_action: 'DELETE'
          }).then().catch(() => {});
        }
      } catch (err) {
        console.warn('Ошибка удаления из Supabase:', err);
      }
    }
  });
}

// 7. Рабочая функция активации подарочных кодов
async function redeemGiftCode() {
  if (!currentUser) {
    openAuthModal();
    showToast('Войдите в аккаунт для активации кода', 'warning');
    return;
  }
  if (currentUser.frozen) {
    showToast('Аккаунт заморожен администратором', 'error');
    return;
  }

  const inputEl = byId('redeem-gift-code');
  const code = inputEl ? inputEl.value.trim().toUpperCase() : '';
  if (!code) {
    showToast('Введите подарочный код', 'warning');
    return;
  }

  showToast('Проверка подарочного кода...', 'info');

  try {
    if (!supabaseClient) {
      showToast('Нет соединения с базой данных', 'error');
      return;
    }

    const { data: res, error } = await supabaseClient.rpc('redeem_gift_code', {
      p_code: code,
      p_user_identifier: currentUser.uid || currentUser.username
    });

    if (error) throw error;
    if (!res || !res.success) {
      throw new Error(res?.error || 'Неверный или уже использованный код');
    }

    currentUser.avitocashBalance = res.new_balance;
    currentUser.avitocash_balance = res.new_balance;
    saveUserSession(currentUser, true);

    closeModal('modal-redeem-gift');
    if (!byId('modal-profile').classList.contains('hidden')) openProfileModal();
    
    showToast(`Успешно! На ваш баланс зачислено +${Number(res.amount || 0).toFixed(2)} AC`, 'success');
  } catch (err) {
    console.error('Redeem gift error:', err);
    showToast(err.message || 'Ошибка при активации кода', 'error');
  }
}

// 8. Рабочие контроллеры меню сортировки, региона и радиуса
function toggleRegionMenu() {
  const m = byId('region-menu-overlay');
  if (m) {
    const list = byId('region-list-container');
    if (list && list.children.length === 0) {
      const currentVal = byId('region-filter')?.value || 'ALL';
      const regions = [
        { code: 'ALL', name: 'Все регионы (Сирия)' },
        { code: 'DAM', name: 'Дамаск' },
        { code: 'RIF_DAM', name: 'Риф-Дамаск' },
        { code: 'ALEP', name: 'Алеппо' },
        { code: 'IDL', name: 'Идлиб' },
        { code: 'HOMS', name: 'Хомс' },
        { code: 'HAMA', name: 'Хама' },
        { code: 'LAT', name: 'Латакия' },
        { code: 'TAR', name: 'Тартус' },
        { code: 'RAQ', name: 'Ракка' },
        { code: 'DEIR', name: 'Дейр-эз-Зор' },
        { code: 'HAS', name: 'Хасеке' },
        { code: 'DAR', name: 'Дараа' },
        { code: 'SUW', name: 'Эс-Сувейда' },
        { code: 'QUN', name: 'Эль-Кунейтра' }
      ];
      list.innerHTML = regions.map(r => `
        <button onclick="selectRegion('${r.code}')" class="w-full text-left p-3 rounded-xl ig-hover t1 text-sm font-semibold flex justify-between items-center">
          <span>${t(r.name)}</span>
          ${currentVal === r.code ? '<i class="fa-solid fa-check text-blue-500"></i>' : ''}
        </button>
      `).join('');
    }
    m.classList.remove('hidden');
  }
}

function closeRegionMenu() {
  byId('region-menu-overlay')?.classList.add('hidden');
}

function selectRegion(code) {
  const sel = byId('region-filter');
  if (sel) {
    sel.value = code;
    if (code !== 'ALL' && activeRadiusKm > 0) {
      activeRadiusKm = 0;
      const nearLbl = byId('near-me-label');
      const nearBtn = byId('near-me-btn');
      if (nearLbl) nearLbl.innerText = t('Рядом');
      if (nearBtn) nearBtn.classList.remove('text-blue-500', 'border-blue-500');
    }
    resetPageAndRender();
    updateRegionLabel();
  }
  closeRegionMenu();
}

function updateRegionLabel() {
  const lbl = byId('current-region-label');
  const sel = byId('region-filter');
  if (lbl && sel) {
    const val = sel.value;
    const raw = val === 'ALL' ? 'Все регионы' : (REGION_NAMES[val] || 'Все регионы');
    lbl.innerText = t(raw);
  }
}

function openRadiusMenu() {
  const m = byId('radius-menu-overlay');
  if (m) {
    [5, 15, 30, 50].forEach(km => {
      const chk = byId(`radius-check-${km}`);
      const btn = byId(`radius-btn-${km}`);
      if (chk) chk.classList.toggle('hidden', activeRadiusKm !== km);
      if (btn) {
        btn.classList.toggle('border-blue-500', activeRadiusKm === km);
        btn.classList.toggle('text-blue-500', activeRadiusKm === km);
      }
    });
    m.classList.remove('hidden');
  }
}

function closeRadiusMenu() {
  byId('radius-menu-overlay')?.classList.add('hidden');
}

function applyRadiusState(km) {
  activeRadiusKm = km;
  const lbl = byId('near-me-label');
  const btn = byId('btn-near-me') || lbl?.closest('button');
  if (lbl) lbl.innerText = `${km} ${t('км')}`;
  if (btn) btn.classList.add('text-blue-500', 'border-blue-500');
  closeRadiusMenu();
  resetPageAndRender();
  showToast(`${t('Поиск в радиусе')} ${km} ${t('км активирован')}`, 'success');
}

function setRadiusFilter(km) {
  if (km > 0) {
    const sel = byId('region-filter');
    if (sel) {
      sel.value = 'ALL';
      updateRegionLabel();
    }

    if (userCurrentCoords && userCurrentCoords.lat && userCurrentCoords.lng) {
      applyRadiusState(km);
      return;
    }

    if (!navigator.geolocation) {
      showToast('Геолокация не поддерживается вашим браузером', 'error');
      closeRadiusMenu();
      return;
    }

    showToast('Определение вашего местоположения...', 'info');
    navigator.geolocation.getCurrentPosition(pos => {
      userCurrentCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      applyRadiusState(km);
    }, err => {
      console.warn(err);
      showToast('Не удалось получить координаты GPS. Проверьте разрешения.', 'error');
      closeRadiusMenu();
    }, { timeout: 10000, enableHighAccuracy: true });
  } else {
    activeRadiusKm = 0;
    const lbl = byId('near-me-label');
    const btn = byId('near-me-btn');
    if (lbl) lbl.innerText = t('Рядом');
    if (btn) {
      btn.classList.remove('text-blue-500', 'border-blue-500');
      btn.style.borderColor = '';
    }
    [5, 15, 30, 50].forEach(k => {
      const chk = byId(`radius-check-${k}`);
      if (chk) chk.classList.add('hidden');
    });
closeRadiusMenu();
    resetPageAndRender();
    showToast(t('Поиск рядом отключен'), 'info');
  }
}

function toggleSortMenu() {
  const m = byId('sort-menu-overlay');
  if (m) {
    ['newest', 'cheapest', 'expensive', 'popular'].forEach(mode => {
      const chk = byId(`sort-check-${mode}`);
      if (chk) chk.classList.toggle('hidden', currentSortMode !== mode);
    });
    m.classList.remove('hidden');
  }
}

function closeSortMenu() {
  byId('sort-menu-overlay')?.classList.add('hidden');
}

function applySort(mode) {
  currentSortMode = mode;
  localStorage.setItem('bs_sort_mode', mode);
  const sortLabels = { newest: 'Новые', cheapest: 'Дешевые', expensive: 'Дорогие', popular: 'Популярные' };
  const lbl = byId('current-sort-label');
  if (lbl) lbl.innerText = t(sortLabels[mode] || 'Новые');
  closeSortMenu();
  resetPageAndRender();
}// Обработка горизонтального свайпа фотографий на смартфонах
let touchStartX = 0;
let touchStartY = 0;

function handleTouchSwipeStart(e) {
  touchStartX = e.changedTouches[0].screenX;
  touchStartY = e.changedTouches[0].screenY;
}

function handleTouchSwipeEnd(e, callback) {
  const diffX = e.changedTouches[0].screenX - touchStartX;
  const diffY = e.changedTouches[0].screenY - touchStartY;
  
  // Проверяем, что свайп был горизонтальным и длиннее 40px
  if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 40) {
    if (diffX < 0) {
      callback(1); // свайп влево -> следующее фото
    } else {
      callback(-1); // свайп вправо -> предыдущее фото
    }
  }
}

async function cleanUnusedStorageImagesAdmin() {
  if (!currentUser || (currentUser.role !== 'SUPERUSER' && currentUser.role !== 'ADMIN')) {
    showToast('Доступ запрещен', 'error');
    return;
  }
  if (!supabaseClient) return;

  showToast('Проверка хранилища на неиспользуемые фото...', 'info');

  try {
    const { data: storageFiles } = await supabaseClient.storage.from('listings').list('public', { limit: 1000 });
    if (!storageFiles || !storageFiles.length) {
      showToast('В хранилище нет файлов для очистки', 'info');
      return;
    }

    const [{ data: adsData }, { data: usersData }] = await Promise.all([
      supabaseClient.from('ads').select('images, image'),
      supabaseClient.from('users').select('avatar, shop')
    ]);

    const usedFileNames = new Set();

    (adsData || []).forEach(ad => {
      const allImgs = Array.isArray(ad.images) ? ad.images : [ad.image].filter(Boolean);
      allImgs.forEach(url => {
        if (typeof url === 'string' && url.includes('/storage/v1/object/public/listings/')) {
          const fn = url.split('/listings/public/').pop().split('/listings/').pop();
          if (fn) usedFileNames.add(fn.replace('public/', ''));
        }
      });
    });

    (usersData || []).forEach(u => {
      if (u.avatar && typeof u.avatar === 'string' && u.avatar.includes('/storage/v1/object/public/listings/')) {
        const fn = u.avatar.split('/listings/public/').pop().split('/listings/').pop();
        if (fn) usedFileNames.add(fn.replace('public/', ''));
      }
      if (u.shop?.logo && typeof u.shop.logo === 'string' && u.shop.logo.includes('/storage/v1/object/public/listings/')) {
        const fn = u.shop.logo.split('/listings/public/').pop().split('/listings/').pop();
        if (fn) usedFileNames.add(fn.replace('public/', ''));
      }
    });

    const filesToDelete = storageFiles
      .filter(f => f.name && !usedFileNames.has(f.name))
      .map(f => `public/${f.name}`);

    if (!filesToDelete.length) {
      showToast('Лишних неиспользуемых фото не обнаружено', 'success');
      return;
    }

    showConfirmModal('Очистка хранилища', `Найдено ${filesToDelete.length} неиспользуемых фото. Удалить их из Supabase Storage?`, async () => {
      const { error: delErr } = await supabaseClient.storage.from('listings').remove(filesToDelete);
      if (delErr) {
        showToast('Ошибка очистки хранилища', 'error');
      } else {
        showToast(`Удалено ${filesToDelete.length} неиспользуемых фото!`, 'success');
      }
    });
  } catch (e) {
    console.error(e);
    showToast('Ошибка при сканировании хранилища', 'error');
  }
}let otpInterval = null;

function startOtpTimer(seconds = 60) {
  clearInterval(otpInterval);
  const timerEl = byId('auth-otp-timer');
  const resendBtn = byId('auth-resend-btn');
  if (resendBtn) resendBtn.classList.add('hidden');
  if (timerEl) { timerEl.classList.remove('hidden'); timerEl.innerText = '01:00'; }

  let timeLeft = seconds;
  otpInterval = setInterval(() => {
    timeLeft--;
    const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const s = (timeLeft % 60).toString().padStart(2, '0');
    if (timerEl) timerEl.innerText = `${m}:${s}`;

    if (timeLeft <= 0) {
      clearInterval(otpInterval);
      if (timerEl) timerEl.classList.add('hidden');
      if (resendBtn) resendBtn.classList.remove('hidden');
    }
  }, 1000);
}

function resendWhatsAppCode() {
  pendingRegVerification = null;
  const submitBtn = byId('auth-reg-submit-btn');
  if (submitBtn) {
    submitBtn.innerText = 'Получить код';
    submitBtn.click();
  }
}
// Автоматический оверлей при потере связи
function updateNetworkStatus() {
  const offlineScreen = document.getElementById('offline-screen');
  if (!offlineScreen) return;

  if (navigator.onLine) {
    offlineScreen.classList.add('hidden');
    offlineScreen.classList.remove('flex');
  } else {
    offlineScreen.classList.remove('hidden');
    offlineScreen.classList.add('flex');
  }
}

window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);
document.addEventListener('DOMContentLoaded', updateNetworkStatus);

// Открытие конструктора акции «Товар + Подарок» для конкретного товара
function openGiftForSpecificAd(adId) {
  const mainAd = ads.find(a => a.id === adId);
  if (!mainAd) return;

  openComboBuilder(currentUser ? currentUser.uid : null);

  setTimeout(() => {
    const titleInp = byId('combo-title');
    const priceInp = byId('combo-price');
    const isAr = currentLang === 'ar';
    if (titleInp) titleInp.value = isAr ? `🎁 عرض خاص: ${mainAd.title} + هدية مجانية!` : `🎁 АКЦИЯ: ${mainAd.title} + Подарок!`;
    if (priceInp) priceInp.value = mainAd.price || '';

    const checkMain = byId(`combo-item-${mainAd.id}`);
    if (checkMain) {
      checkMain.checked = true;
      if (typeof updateComboSummary === 'function') updateComboSummary();
    }
    showToast(t('Выберите из списка второй товар, который пойдет в подарок!'), 'info');
  }, 200);
}
function contactSupport() {
  const isAr = currentLang === 'ar';
  const msg = isAr ? 'مرحباً! أحتاج إلى مساعدة في منصة أفيتو الشام' : 'Здравствуйте! Мне нужна помощь по сайту Avito Sham';
  window.open(`https://wa.me/447887280238?text=${encodeURIComponent(msg)}`, '_blank');
}
/* ================= ВЕРИФИКАЦИЯ WHATSAPP ДЛЯ СТАРЫХ АККАУНТОВ ================= */
let pendingOldUserOtp = null;
let verifyModalTimerId = null;

function startVerifyModalTimer(seconds = 60) {
  clearInterval(verifyModalTimerId);
  const timerEl = byId('verify-modal-timer');
  const resendBtn = byId('verify-modal-resend-btn');
  if (resendBtn) resendBtn.classList.add('hidden');
  if (timerEl) { timerEl.classList.remove('hidden'); timerEl.innerText = '01:00'; }

  let timeLeft = seconds;
  verifyModalTimerId = setInterval(() => {
    timeLeft--;
    const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const s = (timeLeft % 60).toString().padStart(2, '0');
    if (timerEl) timerEl.innerText = `${m}:${s}`;

    if (timeLeft <= 0) {
      clearInterval(verifyModalTimerId);
      if (timerEl) timerEl.classList.add('hidden');
      if (resendBtn) resendBtn.classList.remove('hidden');
    }
  }, 1000);
}

async function startUserWhatsAppVerification() {
  if (!currentUser) {
    openAuthModal();
    return;
  }

  const rawWa = currentUser.whatsapp || '';
  const waCheck = validateWhatsApp(rawWa);
  if (!waCheck.valid) {
    showToast('Сначала укажите корректный WhatsApp в профиле', 'warning');
    openEditProfileModal(currentUser.username);
    return;
  }

  const cleanPhoneDigits = waCheck.number.replace(/\D/g, '');
  const generatedCode = String(Math.floor(100000 + Math.random() * 900000));
  const textMessage = `🔐 Ваш код подтверждения для Avito Sham: ${generatedCode}`;

  pendingOldUserOtp = {
    code: generatedCode,
    whatsapp: cleanPhoneDigits,
    timestamp: Date.now()
  };

  showToast('Отправка кода в WhatsApp...', 'info');

  try {
    const res = await fetch('https://whatsapp-gateway-kohl.vercel.app/send-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: cleanPhoneDigits,
        code: generatedCode,
        message: textMessage
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || (data && data.success === false)) {
      throw new Error(data.error || 'Ошибка ответа шлюза');
    }

    showToast('Код успешно отправлен в WhatsApp!', 'success');
  } catch (err) {
    console.warn('WhatsApp шлюз недоступен, fallback:', err);
    // Страховочный вариант: открываем WhatsApp диалог, если сервер не ответил
    const botNum = '447887280238';
    const fallbackMsg = encodeURIComponent(`Подтверждение аккаунта Avito Sham\nЛогин: ${currentUser.username}\nКод: ${generatedCode}`);
    window.open(`https://wa.me/${botNum}?text=${fallbackMsg}`, '_blank');
    showToast(`Код отправлен. Если не пришло, ваш код: ${generatedCode}`, 'info');
  }

  // Открываем отдельное окно подтверждения номера
  const numBadge = byId('verify-phone-number-badge');
  if (numBadge) numBadge.innerText = '+' + cleanPhoneDigits;
  
  const otpInput = byId('verify-modal-otp-code');
  if (otpInput) {
    otpInput.value = '';
  }

  openModal('modal-verify-phone');
  if (otpInput) otpInput.focus();
  startVerifyModalTimer(60);
}

async function handleSeparateVerifySubmit(e) {
  e.preventDefault();
  if (!currentUser || !pendingOldUserOtp) {
    showToast('Сессия верификации устарела. Запросите код повторно.', 'warning');
    return;
  }

  const enteredCode = byId('verify-modal-otp-code')?.value.trim();
  if (!enteredCode || enteredCode !== pendingOldUserOtp.code) {
    showToast('Неверный проверочный код!', 'error');
    return;
  }

  const submitBtn = byId('verify-modal-submit-btn');
  if (submitBtn) { submitBtn.disabled = true; submitBtn.innerText = 'Сохранение...'; }

  currentUser.phoneVerified = true;
  currentUser.phone_verified = true;

  if (supabaseClient && currentUser.uid) {
    await supabaseClient.from('users').update({ phone_verified: true }).eq('uid', currentUser.uid);
  }

  const uIdx = users.findIndex(u => (u.uid && u.uid === currentUser.uid) || (u.username && u.username.toLowerCase() === currentUser.username.toLowerCase()));
  if (uIdx !== -1) {
    users[uIdx].phoneVerified = true;
    users[uIdx].phone_verified = true;
  }

  saveUserSession(currentUser, true);
  pendingOldUserOtp = null;
  clearInterval(verifyModalTimerId);

  closeModal('modal-verify-phone');
  openProfileModal();
  renderAds();
  showToast('Номер WhatsApp успешно подтвержден! 🎉', 'success');

  if (submitBtn) { submitBtn.disabled = false; submitBtn.innerText = 'Подтвердить номер'; }
}
/* ================= НАПОМНИТЬ / СБРОСИТЬ ПАРОЛЬ ЧЕРЕЗ WHATSAPP ================= */
async function recoverPasswordViaWhatsApp() {
  const loginInput = (byId('auth-username')?.value || '').trim();
  const promptVal = prompt('Введите ваш логин или номер WhatsApp для восстановления доступа:', loginInput);
  if (!promptVal) return;

  const targetIdentifier = promptVal.trim();
  const cleanNum = targetIdentifier.replace(/\D/g, '');

  // 1. Ищем пользователя в базе или локальном списке
  let targetUser = users.find(u => 
    (u.username && u.username.toLowerCase() === targetIdentifier.toLowerCase()) ||
    (cleanNum.length >= 7 && u.whatsapp && u.whatsapp.replace(/\D/g, '').includes(cleanNum))
  );

  if (!targetUser && supabaseClient) {
    showToast('Поиск аккаунта...', 'info');
    try {
      const { data: dbUser } = await supabaseClient
        .from('users')
        .select('*')
        .or(`username.ilike.${targetIdentifier},whatsapp.ilike.%${cleanNum}%`)
        .maybeSingle();
      if (dbUser) targetUser = dbUser;
    } catch (e) {
      console.warn('User search error:', e);
    }
  }

  if (!targetUser || !targetUser.whatsapp) {
    showToast('Пользователь с такими данными не найден!', 'error');
    return;
  }

  const targetWa = targetUser.whatsapp.replace(/[^\d+]/g, '');
  showToast('Генерация нового пароля и отправка в WhatsApp...', 'info');

  // 2. Генерируем новый надежный пароль
  const newRawPass = 'sham' + Math.floor(100000 + Math.random() * 900000);
  const newPassHash = await sha256(newRawPass);

  // 3. Отправляем логин и новый пароль в WhatsApp шлюз
  try {
    const res = await fetch('https://whatsapp-gateway-kohl.vercel.app/send-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: targetWa,
        code: `🔐 Восстановление доступа к Avito Sham:\n\n👤 Ваш логин: ${targetUser.username}\n🔑 Новый пароль: ${newRawPass}\n\n(Вы можете изменить его в профиле после входа)`
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Ошибка шлюза');

// 4. Записываем новый хэш пароля и подтверждаем верификацию в Supabase
    if (supabaseClient && targetUser.uid) {
      await supabaseClient.from('users').update({ 
        password_hash: newPassHash,
        phone_verified: true 
      }).eq('uid', targetUser.uid);
    }
    targetUser.passwordHash = newPassHash;
    targetUser.phoneVerified = true;
    targetUser.phone_verified = true;

    // Обновляем статус в общем массиве пользователей
    const uIdx = users.findIndex(u => (u.uid && u.uid === targetUser.uid) || (u.username && u.username.toLowerCase() === targetUser.username.toLowerCase()));
    if (uIdx !== -1) {
      users[uIdx].phoneVerified = true;
      users[uIdx].phone_verified = true;
      users[uIdx].passwordHash = newPassHash;
    }

    showToast(t('Новые данные для входа отправлены в ваш WhatsApp!'), 'success');
  } catch (err) {
    console.warn('Password recovery error:', err);
    // Запасной вариант при сбое шлюза
    showToast('Шлюз временно недоступен. Попробуйте позже.', 'warning');
    return;
    if (supabaseClient && targetUser.uid) {
      await supabaseClient.from('users').update({ 
        password_hash: newPassHash,
        phone_verified: true 
      }).eq('uid', targetUser.uid);
    }
    targetUser.passwordHash = newPassHash;
    targetUser.phoneVerified = true;
    targetUser.phone_verified = true;

    const uIdx = users.findIndex(u => (u.uid && u.uid === targetUser.uid) || (u.username && u.username.toLowerCase() === targetUser.username.toLowerCase()));
    if (uIdx !== -1) {
      users[uIdx].phoneVerified = true;
      users[uIdx].phone_verified = true;
      users[uIdx].passwordHash = newPassHash;
    }
  }

  // Подставляем данные в форму входа
  if (byId('auth-username')) byId('auth-username').value = targetUser.username;
  if (byId('auth-password')) byId('auth-password').value = newRawPass;
}
/* ================= АВТОРИЗАЦИЯ ЧЕРЕЗ TELEGRAM ================= */
async function handleTelegramInstantAuth() {
  if (!supabaseClient) {
    showToast('Нет соединения с базой данных', 'error');
    return;
  }

  // 1. Сценарий: Пользователь находится внутри Telegram Mini App
  if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initDataUnsafe?.user) {
    const tgUser = window.Telegram.WebApp.initDataUnsafe.user;
    const tgId = String(tgUser.id);
    const tgUsername = tgUser.username ? tgUser.username : ('tg_' + tgId.slice(-6));
    const tgName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') || tgUsername;

    showToast('Авторизация через Telegram...', 'info');

    try {
      // Ищем существующего пользователя по telegram_id или username
      let { data: existingUser, error: searchErr } = await supabaseClient
        .from('users')
        .select('*')
        .or(`username.ilike.${tgUsername},whatsapp.ilike.%${tgId}%`)
        .maybeSingle();

      if (existingUser) {
        if (existingUser.is_archived || existingUser.isArchived) {
          showToast('Этот аккаунт заблокирован.', 'error');
          return;
        }

        const normalizedUser = {
          ...existingUser,
          passwordHash: existingUser.password_hash,
          phoneVerified: true,
          avitocashBalance: Number(existingUser.avitocash_balance || 0),
          trialBalance: Number(existingUser.trial_balance || 0),
          showWomenAds: !!existingUser.show_women_ads,
          verifiedShop: !!existingUser.verified_shop
        };

        const idx = users.findIndex(u => u.uid === normalizedUser.uid);
        if (idx !== -1) users[idx] = normalizedUser;
        else users.push(normalizedUser);

        saveUserSession(normalizedUser, true);
        closeModal('modal-auth');
        showToast(`Добро пожаловать, ${normalizedUser.kunya || normalizedUser.username}! 🎉`, 'success');
        return;
      }

      // Если пользователя нет — регистрируем в 1 клик
      const autoPass = 'tg_pass_' + Math.random().toString(36).slice(-8);
      const passHash = await sha256(autoPass);
      const newUid = 'u_tg_' + tgId;

const selectedGender = document.querySelector('input[name="quick-auth-gender"]:checked')?.value || 'MALE';

      const { data: regRes, error: regErr } = await supabaseClient.rpc('register_new_user', {
        p_uid: newUid,
        p_username: tgUsername,
        p_password_hash: passHash,
        p_kunya: tgName,
        p_gender: selectedGender,
        p_whatsapp: tgUser.username ? `@${tgUser.username}` : `tg_${tgId}`,
        p_avatar: tgUser.photo_url || null
      });
	  
      if (regErr || !regRes || !regRes.success) {
        showToast(regRes?.error || 'Ошибка автоматической регистрации', 'error');
        return;
      }

      // Сразу подтверждаем верификацию в базе без WhatsApp
      if (supabaseClient) {
        await supabaseClient.from('users').update({ 
          phone_verified: true,
          verified_shop: false
        }).eq('uid', newUid);
      }

      const localUser = {
        ...regRes.user,
        phoneVerified: true,
        phone_verified: true
      };
	  
      users.push(localUser);
      saveUserSession(localUser, true);
      closeModal('modal-auth');
      showToast(`Профиль создан! Добро пожаловать, ${localUser.kunya}! 🎉`, 'success');
      return;

    } catch (err) {
      console.error('Telegram auth error:', err);
      showToast('Сбой входа через Telegram', 'error');
      return;
    }
  }

  // 2. Сценарий: Пользователь открыл сайт в обычном браузере
  // Перенаправляем его в бота с параметром авторизации
  showToast('Перенаправляем в Telegram-бота...', 'info');
  window.open('https://t.me/AvitoSham_bot/app', '_blank');
}
/* ================= КОНТРОЛЬ ВЫБОРА ПОЛА И БЫСТРЫЙ ВХОД ================= */
function onGenderSelectionChanged() {
  const selected = document.querySelector('input[name="quick-auth-gender"]:checked')?.value;
  const btnTg = byId('btn-quick-tg');
  const btnWa = byId('btn-quick-wa');

  if (selected) {
    if (btnTg) {
      btnTg.disabled = false;
      btnTg.classList.remove('opacity-40', 'cursor-not-allowed');
      btnTg.classList.add('active:scale-95');
    }
    if (btnWa) {
      btnWa.disabled = false;
      btnWa.classList.remove('opacity-40', 'cursor-not-allowed');
      btnWa.classList.add('active:scale-95');
    }
  }
}


window.switchAuthTab = switchAuthTab;
window.openAuthModal = openAuthModal;
window.handleTelegramInstantAuth = handleTelegramInstantAuth;

/* ================= ПЕРЕКЛЮЧЕНИЕ РЕЖИМОВ DESKTOP / MOBILE ================= */
window.addEventListener('appmodechange', function () {
  const layout = localStorage.getItem('bs_feed_layout') || 'instagram';
  itemsPerPage = getItemsPerPage(layout);
  currentPage = 1;

  ['region-menu-overlay', 'sort-menu-overlay', 'radius-menu-overlay', 'search-suggestions-desktop', 'search-suggestions-mobile'].forEach(function (id) {
    const el = byId(id);
    if (el) el.classList.add('hidden');
  });

  if (typeof updateNavState === 'function') updateNavState();
  if (typeof renderCategoryPills === 'function') renderCategoryPills();
  if (typeof renderAds === 'function') renderAds();

  setTimeout(function () {
    [detailMap, createMap, shopCreateMap, showcaseMap].forEach(function (m) {
      try { if (m) m.invalidateSize(); } catch (e) {}
    });
  }, 200);
});

// Компьютерный режим: Esc закрывает верхнее окно
window.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  if (!document.documentElement.classList.contains('is-desktop')) return;
  if (!modalStack.length) return;
  const top = modalStack[modalStack.length - 1];
  if (top === 'modal-rules-agreement') return;
  closeModal(top);
}, true);
/* ================= АДМИН-ПАНЕЛЬ: РЕЖИМЫ DESKTOP / MOBILE ================= */
window.adminPanelBack = function () {
  if (document.documentElement.classList.contains('is-desktop')) {
    closeModal('modal-admin-panel');
    return;
  }
  try {
    if (SYSTEM_CONFIG.adminTab && SYSTEM_CONFIG.adminTab !== 'overview') {
      switchAdminTab('overview');
      return;
    }
  } catch (e) {}
  closeModal('modal-admin-panel');
};

window.switchAdminTab = function (tab) {
  SYSTEM_CONFIG.adminTab = tab;
  ['overview', 'shops', 'users', 'ads', 'reports', 'archive', 'cats', 'rates', 'marquee', 'backup', 'finance', 'payments', 'tx', 'promo'].forEach(function (name) {
    const b = byId('atab-' + name);
    if (!b) return;
    const active = name === tab;
    b.classList.toggle('is-active', active);
    b.style.borderBottomColor = active ? '#0095f6' : 'transparent';
    b.style.borderBottomWidth = active ? '2px' : '0';
    b.style.color = active ? (name === 'reports' ? '#f87171' : 'var(--ig-text)') : 'var(--ig-text2)';
    if (active) {
      try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
    }
  });
  renderAdminTabContent();
  const content = byId('admin-tab-content');
  if (content) content.scrollTop = 0;
};

window.openAdminPanel = function () {
  if (!currentUser || (currentUser.role !== 'SUPERUSER' && currentUser.role !== 'ADMIN')) {
    showToast('Доступ запрещен!', 'error');
    return;
  }
  openModal('modal-admin-panel');
  switchAdminTab(SYSTEM_CONFIG.adminTab || 'overview');
};

function getPromoWindowInfo(username) {
  const cfg = (typeof PROMO_CAMPAIGN_CONFIG !== 'undefined' && PROMO_CAMPAIGN_CONFIG)
    ? PROMO_CAMPAIGN_CONFIG
    : { currency: 'SYP', rewardAmount: 50, maxWinners: 100, windowHours: 6, maxPerWindow: 2 };

  const windowHours = Math.max(1, Math.min(24, Number(cfg.windowHours) || 6));
  const maxPerWindow = Math.max(1, Number(cfg.maxPerWindow) || 2);

  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const windowMs = windowHours * 60 * 60 * 1000;
  const windowIndex = Math.floor((now.getTime() - dayStart) / windowMs);
  const windowStart = dayStart + windowIndex * windowMs;
  const windowEnd = Math.min(dayStart + 24 * 60 * 60 * 1000, windowStart + windowMs);

  const startHourNum = Math.floor((windowStart - dayStart) / 3600000);
  const endHourNum = Math.floor((windowEnd - dayStart) / 3600000);
  const startLabel = String(startHourNum).padStart(2, '0') + ':00';
  const endLabel = String(endHourNum === 24 ? 0 : endHourNum).padStart(2, '0') + ':00';

  const msLeft = Math.max(0, windowEnd - now.getTime());
  const hLeft = Math.floor(msLeft / 3600000);
  const mLeft = Math.floor((msLeft % 3600000) / 60000);
  const resetInText = hLeft > 0 ? `${hLeft} ч ${mLeft} мин` : `${mLeft} мин`;

  let used = 0;
  if (username && typeof ads !== 'undefined' && Array.isArray(ads)) {
    const uname = String(username).toLowerCase();
    used = ads.filter(a => {
      if (!a.sellerUsername || a.sellerUsername.toLowerCase() !== uname) return false;
      if (!a.promoParticipate) return false;
      const ts = Number(a.promoRequestedAt || a.createdAt || 0);
      return ts >= windowStart && ts < windowEnd;
    }).length;
  }

  const remaining = Math.max(0, maxPerWindow - used);
  return {
    windowHours,
    maxPerWindow,
    windowStart,
    windowEnd,
    windowLabel: `${startLabel}–${endLabel}`,
    resetInText,
    used,
    remaining,
    canParticipate: remaining > 0
  };
}

function getDailyPayoutLimitInfo() {
  const cfg = (typeof PROMO_CAMPAIGN_CONFIG !== 'undefined' && PROMO_CAMPAIGN_CONFIG)
    ? PROMO_CAMPAIGN_CONFIG
    : { dailyPayoutLimit: 10 };
  const limit = Math.max(1, Number(cfg.dailyPayoutLimit) || 10);

  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  let winners = [];
  try {
    winners = JSON.parse(localStorage.getItem('bs_promo_winners') || '[]');
  } catch(e) {}

const paidToday = winners.filter(w => Number(w.timestamp || 0) >= dayStart).length;
  const pendingUsersToday = new Set(
    (typeof ads !== 'undefined' && Array.isArray(ads))
      ? ads
          .filter(a => a.promoParticipate && a.promoStatus === 'pending' && Number(a.promoRequestedAt || a.createdAt || 0) >= dayStart)
          .map(a => String(a.sellerUsername || '').toLowerCase())
          .filter(Boolean)
      : []
  );
  const pendingToday = pendingUsersToday.size;

  const usedToday = paidToday + pendingToday;
  const leftToday = Math.max(0, limit - usedToday);

  return {
    limit,
    paidToday,
    pendingToday,
    usedToday,
    leftToday,
    canWithdrawToday: leftToday > 0
  };
}

function renderPromoWidget() {
  const slotsLeftEl = byId('promo-slots-left');
  const slotsMaxEl = byId('promo-slots-max');
  const rewardBadgeEl = byId('promo-reward-badge');
  const progressBarEl = byId('promo-progress-bar');
  const winnersListEl = byId('promo-winners-ticker');
  const totalWinnersEl = byId('promo-total-winners');
  const widgetBox = byId('promo-widget-box');

  let winners = [];
  try {
    winners = JSON.parse(localStorage.getItem('bs_promo_winners') || '[]');
  } catch(e) {}

  const cfg = (typeof PROMO_CAMPAIGN_CONFIG !== 'undefined' && PROMO_CAMPAIGN_CONFIG)
    ? PROMO_CAMPAIGN_CONFIG
    : { currency: 'SYP', rewardAmount: 50, maxWinners: 100, windowHours: 6, maxPerWindow: 2, dailyPayoutLimit: 10 };
  const maxSlots = Number(cfg.maxWinners) || 100;
  const taken = winners.length;
  const left = Math.max(0, maxSlots - taken);
  const percent = Math.min(100, Math.round((taken / maxSlots) * 100));

  if (slotsLeftEl) slotsLeftEl.innerText = left;
  if (slotsMaxEl) slotsMaxEl.innerText = maxSlots;
  if (rewardBadgeEl) rewardBadgeEl.innerText = `${cfg.rewardAmount} ${cfg.currency}`;
  if (progressBarEl) progressBarEl.style.width = `${percent}%`;
  if (totalWinnersEl) totalWinnersEl.innerText = `${taken} участников`;

  if (widgetBox) {
    widgetBox.classList.toggle('opacity-75', taken >= maxSlots);
    const winInfoEl = byId('promo-window-info');
    const noteEl = byId('promo-security-note');
    const winInfo = getPromoWindowInfo(currentUser ? currentUser.username : null);
    const dailyInfo = getDailyPayoutLimitInfo();

    if (winInfoEl) {
      winInfoEl.innerHTML = `
        <div class="flex items-center justify-between flex-wrap gap-1">
          <span><i class="fa-regular fa-clock text-amber-400"></i> Лимит: <b class="t1">${winInfo.maxPerWindow}</b> бонуса каждые <b class="t1">${winInfo.windowHours} ч.</b> (окно ${winInfo.windowLabel})</span>
          <span>${currentUser ? `Ваши: <b class="${winInfo.remaining > 0 ? 'text-emerald-400' : 'text-red-400'}">${winInfo.used} / ${winInfo.maxPerWindow}</b> • ` : ''}Сброс через <b class="text-amber-400 font-mono">${winInfo.resetInText}</b></span>
        </div>
        <div class="flex items-center justify-between flex-wrap gap-1 pt-1 border-t b-ig">
          <span><i class="fa-solid fa-wallet text-emerald-400"></i> Вывод доступен сразу после публикации • Сегодня свободно выплат: <b class="${dailyInfo.leftToday > 0 ? 'text-emerald-400' : 'text-red-400'} font-mono">${dailyInfo.leftToday} из ${dailyInfo.limit}</b></span>
        </div>
      `;
    }

    if (noteEl) {
      noteEl.innerHTML = `
        <i class="fa-solid fa-shield-halved text-amber-400 mt-0.5 shrink-0"></i>
        <span>Дневной лимит выплат (${dailyInfo.limit} чел./день) установлен для безопасности, чтобы кошелёк ShamCash администратора не заблокировали из-за частых переводов. Если лимит на сегодня исчерпан — вы сможете вывести бонус завтра.</span>
      `;
    }
  }

  if (winnersListEl) {
    if (!winners.length) {
      winnersListEl.innerHTML = `<div class="text-[11px] t2 italic text-center py-1">Будьте первым, кто получит бонус!</div>`;
    } else {
      winnersListEl.innerHTML = winners.slice(-10).reverse().map(w => `
        <div class="flex items-center justify-between text-xs bg-field px-2.5 py-1 rounded-lg border b-ig">
          <span class="font-bold t1 flex items-center gap-1.5">
            <i class="fa-solid fa-circle-check text-emerald-500 text-[10px]"></i> 
            <span>${w.kunya || w.username}</span>
          </span>
          <span class="text-[10px] text-amber-400 font-bold">+${w.amount || cfg.rewardAmount} ${w.currency || cfg.currency} 🎉</span>
        </div>
      `).join('');
    }
  }
}

function getNextPromoQueueNumber() {
  let seq = parseInt(localStorage.getItem('bs_promo_queue_seq') || '0', 10) || 0;
  if (typeof ads !== 'undefined' && Array.isArray(ads)) {
    ads.forEach(a => {
      const qn = Number(a.promoQueueNumber || 0);
      if (qn > seq) seq = qn;
    });
  }
  const nextNum = seq + 1;
  try { localStorage.setItem('bs_promo_queue_seq', String(nextNum)); } catch(e) {}
  return nextNum;
}

window.openPromoClaimModal = function(adId) {
  const ad = ads.find(a => a.id === adId);
  if (!ad) return;
  const cfg = (typeof PROMO_CAMPAIGN_CONFIG !== 'undefined' && PROMO_CAMPAIGN_CONFIG)
    ? PROMO_CAMPAIGN_CONFIG
    : { currency: 'SYP', rewardAmount: 50 };

  const sellerKey = String(ad.sellerUsername || (currentUser && currentUser.username) || '').toLowerCase();
  const eligibleCount = ads.filter(a =>
    String(a.sellerUsername || '').toLowerCase() === sellerKey &&
    a.promoEligible &&
    !a.promoParticipate
  ).length || 1;
  const totalReward = +(eligibleCount * (Number(cfg.rewardAmount) || 50)).toFixed(2);

  if (byId('promo-claim-ad-id')) byId('promo-claim-ad-id').value = ad.id;
  if (byId('promo-claim-qr-data')) byId('promo-claim-qr-data').value = '';
  if (byId('promo-claim-shamcash-id')) byId('promo-claim-shamcash-id').value = '';
  if (byId('promo-claim-file-label')) byId('promo-claim-file-label').innerText = 'Загрузить фото QR-кода';
  if (byId('promo-claim-qr-preview-box')) byId('promo-claim-qr-preview-box').classList.add('hidden');
  if (byId('promo-claim-reward-text')) {
    byId('promo-claim-reward-text').innerText = eligibleCount > 1
      ? `${totalReward} ${cfg.currency} (${eligibleCount} объявл.)`
      : `${totalReward} ${cfg.currency}`;
  }

  openModal('modal-promo-claim');
};

window.handlePromoQrFileSelect = function(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 480;
      let w = img.width, h = img.height;
      if (w > h && w > maxDim) { h = Math.round(h * maxDim / w); w = maxDim; }
      else if (h >= w && h > maxDim) { w = Math.round(w * maxDim / h); h = maxDim; }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      if (byId('promo-claim-qr-data')) byId('promo-claim-qr-data').value = dataUrl;
      if (byId('promo-claim-qr-preview-img')) byId('promo-claim-qr-preview-img').src = dataUrl;
      if (byId('promo-claim-qr-preview-box')) byId('promo-claim-qr-preview-box').classList.remove('hidden');
      if (byId('promo-claim-file-label')) byId('promo-claim-file-label').innerText = 'QR-код загружен ✓';
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
};

window.submitPromoClaim = function(e) {
  e.preventDefault();
  const adId = byId('promo-claim-ad-id')?.value;
  const qrData = byId('promo-claim-qr-data')?.value || '';
  const shamId = (byId('promo-claim-shamcash-id')?.value || '').trim();

  if (!qrData && !shamId) {
    showToast('Загрузите скриншот QR-кода или укажите ID ShamCash', 'warning');
    return;
  }

  const ad = ads.find(a => a.id === adId);
  const sellerKey = String((ad && ad.sellerUsername) || (currentUser && currentUser.username) || '').toLowerCase();
  if (!sellerKey) return;

  const existingPending = ads.filter(a =>
    a.promoParticipate &&
    a.promoStatus === 'pending' &&
    String(a.sellerUsername || '').toLowerCase() === sellerKey
  );

  const eligibleBatch = ads.filter(a =>
    String(a.sellerUsername || '').toLowerCase() === sellerKey &&
    a.promoEligible &&
    !a.promoParticipate
  );

  const targetBatch = eligibleBatch.length > 0 ? eligibleBatch : (ad ? [ad] : []);
  if (!targetBatch.length) return;

  const queueNum = existingPending.length > 0
    ? Math.min(...existingPending.map(a => Number(a.promoQueueNumber || 999999)))
    : getNextPromoQueueNumber();

const nowTs = Date.now();
  targetBatch.forEach(item => {
    item.promoParticipate = true;
    item.promoEligible = false;
    item.promoStatus = 'pending';
    item.promoQueueNumber = queueNum;
    item.promoRequestedAt = nowTs;
    item.promoQrImage = qrData;
    item.promoShamcashId = shamId;
    if (supabaseClient) {
      supabaseClient.from('ads').update({
        promo_participate: true,
        promo_eligible: false,
        promo_status: 'pending',
        promo_queue_number: queueNum,
        promo_requested_at: nowTs,
        promo_qr_image: qrData,
        promo_shamcash_id: shamId
      }).eq('id', item.id).then();
    }
  });

  const totalPendingCount = existingPending.length + targetBatch.length;
  const cfg = (typeof PROMO_CAMPAIGN_CONFIG !== 'undefined' && PROMO_CAMPAIGN_CONFIG)
    ? PROMO_CAMPAIGN_CONFIG
    : { currency: 'SYP', rewardAmount: 50 };
  const totalSum = +(totalPendingCount * (Number(cfg.rewardAmount) || 50)).toFixed(2);
  const dailyInfo = typeof getDailyPayoutLimitInfo === 'function' ? getDailyPayoutLimitInfo() : { canWithdrawToday: true, limit: 10 };

  saveCachedAds();
  closeModal('modal-promo-claim');
  updateNavState();
  renderPromoWidget();
  if (byId('modal-profile') && !byId('modal-profile').classList.contains('hidden') && typeof openProfileModal === 'function') {
    openProfileModal();
  }

  if (!dailyInfo.canWithdrawToday) {
    showToast(`Вы поставлены в очередь №${queueNum} (${totalSum} ${cfg.currency} за ${totalPendingCount} объявл.). Дневной лимит (${dailyInfo.limit} чел./день) на сегодня заполнен — выплата пойдёт по очереди.`, 'warning');
  } else if (totalPendingCount > 1) {
    showToast(`Вы поставлены в очередь №${queueNum}! К выводу: ${totalSum} ${cfg.currency} за ${totalPendingCount} объявл.`, 'success');
  } else {
    showToast(`Заявка принята! Ваш номер в очереди: №${queueNum}. Ожидайте выплаты.`, 'success');
  }
};


window.togglePromoDetails = function() {
  const details = byId('promo-details-collapse');
  const chev = byId('promo-toggle-chevron');
  if (!details) return;
  const isHidden = details.classList.contains('hidden');
  details.classList.toggle('hidden', !isHidden);
  if (chev) chev.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
};

window.addEventListener('DOMContentLoaded', () => {
  setTimeout(renderPromoWidget, 150);
  setInterval(renderPromoWidget, 60000);
});