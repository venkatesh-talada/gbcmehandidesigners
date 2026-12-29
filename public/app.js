(() => {
  const state = {
    page: 'home',
    isArtist: false,
    works: [],
    reviews: [],
    activeCategory: 'All'
  };

  const els = {
    navLinks: document.querySelectorAll('[data-nav]'),
    jumpBtns: document.querySelectorAll('[data-jump]'),
    pages: {
      home: document.getElementById('page-home'),
      works: document.getElementById('page-works'),
      reviews: document.getElementById('page-reviews')
    },
    artistModeBtn: document.getElementById('artistModeBtn'),
    artistModeIcon: document.getElementById('artistModeIcon'),
    artistModeLabel: document.getElementById('artistModeLabel'),
    footerArtistBtn: document.getElementById('footerArtistBtn'),
    artistSessionBanner: document.getElementById('artistSessionBanner'),
    artistLogoutBtn: document.getElementById('artistLogoutBtn'),
    artistAddWorkPanel: document.getElementById('artistAddWorkPanel'),

    homeWorksCount: document.getElementById('homeWorksCount'),
    homeReviewsCount: document.getElementById('homeReviewsCount'),
    homeFeaturedWorks: document.getElementById('homeFeaturedWorks'),
    homeFeaturedReviews: document.getElementById('homeFeaturedReviews'),

    filterChips: document.querySelectorAll('.filter-chip'),
    worksGalleryGrid: document.getElementById('worksGalleryGrid'),
    addWorkForm: document.getElementById('addWorkForm'),
    workImageInput: document.getElementById('workImageInput'),
    workImagePreviewWrap: document.getElementById('workImagePreviewWrap'),
    workImagePreview: document.getElementById('workImagePreview'),
    addWorkSubmitBtn: document.getElementById('addWorkSubmitBtn'),

    avgRatingText: document.getElementById('avgRatingText'),
    totalReviewsText: document.getElementById('totalReviewsText'),
    clientReviewForm: document.getElementById('clientReviewForm'),
    reviewImageInput: document.getElementById('reviewImageInput'),
    reviewImagePreviewWrap: document.getElementById('reviewImagePreviewWrap'),
    reviewImagePreview: document.getElementById('reviewImagePreview'),
    reviewSubmitBtn: document.getElementById('reviewSubmitBtn'),
    reviewsFeed: document.getElementById('reviewsFeed'),

    artistLoginModal: document.getElementById('artistLoginModal'),
    artistLoginForm: document.getElementById('artistLoginForm'),
    artistPinInput: document.getElementById('artistPinInput'),
    artistLoginError: document.getElementById('artistLoginError'),

    editReviewModal: document.getElementById('editReviewModal'),
    editReviewForm: document.getElementById('editReviewForm'),
    editReviewId: document.getElementById('editReviewId'),
    editReviewName: document.getElementById('editReviewName'),
    editReviewOccasion: document.getElementById('editReviewOccasion'),
    editReviewRating: document.getElementById('editReviewRating'),
    editReviewComment: document.getElementById('editReviewComment'),
    editArtistReply: document.getElementById('editArtistReply'),

    lightboxModal: document.getElementById('lightboxModal'),
    lightboxImage: document.getElementById('lightboxImage'),
    lightboxBadge: document.getElementById('lightboxBadge'),
    lightboxTitle: document.getElementById('lightboxTitle'),
    lightboxDesc: document.getElementById('lightboxDesc'),

    installAppModal: document.getElementById('installAppModal'),
    installTriggers: document.querySelectorAll('[data-install-trigger]'),
    nativeInstallSection: document.getElementById('nativeInstallSection'),
    nativeInstallNowBtn: document.getElementById('nativeInstallNowBtn'),

    toastBanner: document.getElementById('toastBanner')
  };

  let deferredInstallPrompt = null;

  let toastTimer = null;

  function showToast(message) {
    if (!els.toastBanner) return;
    els.toastBanner.textContent = message;
    els.toastBanner.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toastBanner.classList.add('hidden');
    }, 3400);
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(isoString) {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      }).format(new Date(isoString));
    } catch {
      return '';
    }
  }

  function renderStars(count) {
    const safe = Math.min(5, Math.max(1, Number(count) || 5));
    return '★'.repeat(safe) + '☆'.repeat(5 - safe);
  }

  function pageFromPath(pathname) {
    if (pathname === '/works') return 'works';
    if (pathname === '/reviews') return 'reviews';
    return 'home';
  }

  function pathFromPage(page) {
    if (page === 'works') return '/works';
    if (page === 'reviews') return '/reviews';
    return '/';
  }

  function navigateTo(page, pushHistory = true) {
    if (!els.pages[page]) page = 'home';
    state.page = page;

    Object.entries(els.pages).forEach(([key, section]) => {
      section.classList.toggle('is-active', key === page);
    });

    els.navLinks.forEach((link) => {
      link.classList.toggle('is-active', link.dataset.nav === page);
    });

    if (pushHistory) {
      const targetUrl = pathFromPage(page);
      if (window.location.pathname !== targetUrl) {
        window.history.pushState({ page }, '', targetUrl);
      }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openModal(modalEl) {
    modalEl.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(modalEl) {
    modalEl.classList.add('hidden');
    if (
      els.artistLoginModal.classList.contains('hidden') &&
      els.editReviewModal.classList.contains('hidden') &&
      els.lightboxModal.classList.contains('hidden') &&
      els.installAppModal.classList.contains('hidden')
    ) {
      document.body.style.overflow = '';
    }
  }

  function openLightbox({ imageUrl, badge, title, description }) {
    els.lightboxImage.src = imageUrl;
    els.lightboxImage.alt = title || 'Mehandi design photo';
    els.lightboxBadge.textContent = badge || 'GBC Mehandi';
    els.lightboxTitle.textContent = title || 'Signature Design';
    els.lightboxDesc.textContent =
      description || 'Crafted by GBC Mehandi Designers with 100% organic henna.';
    openModal(els.lightboxModal);
  }

  function syncArtistUI() {
    const unlocked = state.isArtist;
    els.artistSessionBanner.classList.toggle('hidden', !unlocked);
    els.artistAddWorkPanel.classList.toggle('hidden', !unlocked);
    els.artistModeBtn.classList.toggle('is-unlocked', unlocked);
    els.artistModeIcon.textContent = unlocked ? '🔓' : '🔒';
    els.artistModeLabel.textContent = unlocked ? 'Artist Mode' : 'Artist Login';
    els.footerArtistBtn.textContent = unlocked ? 'Exit Artist Mode' : 'Artist Portal';
    renderAll();
  }

  function buildWorkCard(work, { allowArtistControls = true } = {}) {
    const card = document.createElement('article');
    card.className = 'work-card';

    const media = document.createElement('div');
    media.className = 'work-media';
    media.innerHTML = `
      <img src="${escapeHtml(work.imageUrl)}" alt="${escapeHtml(work.title)}" loading="lazy" />
      <span class="work-category-badge">${escapeHtml(work.category)}</span>
    `;
    media.addEventListener('click', () => {
      openLightbox({
        imageUrl: work.imageUrl,
        badge: work.category,
        title: work.title,
        description: work.description
      });
    });

    const body = document.createElement('div');
    body.className = 'work-body';
    body.innerHTML = `
      <h3>${escapeHtml(work.title)}</h3>
      <p>${escapeHtml(work.description || 'Custom hand-crafted henna artistry.')}</p>
    `;

    const actions = document.createElement('div');
    actions.className = 'work-card-actions';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'btn-card-action';
    viewBtn.textContent = 'View Design';
    viewBtn.addEventListener('click', () => {
      openLightbox({
        imageUrl: work.imageUrl,
        badge: work.category,
        title: work.title,
        description: work.description
      });
    });
    actions.appendChild(viewBtn);

    if (allowArtistControls && state.isArtist) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-card-action btn-danger-soft';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => handleDeleteWork(work.id, work.title));
      actions.appendChild(delBtn);
    } else {
      const bookLink = document.createElement('a');
      bookLink.className = 'btn-card-action';
      bookLink.href = `https://wa.me/917680044057?text=${encodeURIComponent(
        `Hello GBC Mehandi Designers! I love your "${work.title}" design and would like to book.`
      )}`;
      bookLink.target = '_blank';
      bookLink.rel = 'noopener noreferrer';
      bookLink.textContent = 'Book Style';
      actions.appendChild(bookLink);
    }

    body.appendChild(actions);
    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  function buildReviewCard(review, { allowArtistControls = true } = {}) {
    const card = document.createElement('article');
    card.className = 'review-card';

    const initial = (review.clientName || 'C').trim().charAt(0).toUpperCase();
    const top = document.createElement('div');
    top.className = 'review-card-top';
    top.innerHTML = `
      <div class="review-author">
        <div class="review-avatar" aria-hidden="true">${escapeHtml(initial)}</div>
        <div>
          <h3>${escapeHtml(review.clientName)}</h3>
          <div class="review-meta">${escapeHtml(review.occasion || 'Client')} &bull; ${escapeHtml(
            formatDate(review.createdAt)
          )}</div>
        </div>
      </div>
      <div class="review-stars" aria-label="${Number(review.rating) || 5} out of 5 stars">${renderStars(
        review.rating
      )}</div>
    `;
    card.appendChild(top);

    const commentEl = document.createElement('p');
    commentEl.className = 'review-comment';
    commentEl.textContent = review.comment;
    card.appendChild(commentEl);

    if (review.imageUrl) {
      const photoWrap = document.createElement('div');
      photoWrap.className = 'review-photo-thumb';
      photoWrap.innerHTML = `<img src="${escapeHtml(review.imageUrl)}" alt="Mehandi photo shared by ${escapeHtml(
        review.clientName
      )}" loading="lazy" />`;
      photoWrap.addEventListener('click', () => {
        openLightbox({
          imageUrl: review.imageUrl,
          badge: review.occasion || 'Client Stain Photo',
          title: `Review by ${review.clientName}`,
          description: review.comment
        });
      });
      card.appendChild(photoWrap);
    }

    if (review.artistReply) {
      const replyBox = document.createElement('div');
      replyBox.className = 'artist-reply-box';
      replyBox.innerHTML = `
        <strong>Reply from GBC Mehandi Designers</strong>
        <span>${escapeHtml(review.artistReply)}</span>
      `;
      card.appendChild(replyBox);
    }

    if (allowArtistControls && state.isArtist) {
      const actions = document.createElement('div');
      actions.className = 'review-artist-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-card-action';
      editBtn.textContent = 'Edit Review';
      editBtn.addEventListener('click', () => openEditReviewModal(review));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn-card-action btn-danger-soft';
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', () => handleDeleteReview(review.id, review.clientName));

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);
      card.appendChild(actions);
    }

    return card;
  }

  function renderHomePreviews() {
    els.homeWorksCount.textContent = state.works.length > 0 ? `${state.works.length}+` : '0';
    els.homeReviewsCount.textContent = state.reviews.length > 0 ? `${state.reviews.length}+` : '0';

    els.homeFeaturedWorks.innerHTML = '';
    const featuredWorks = state.works.slice(0, 4);
    if (featuredWorks.length === 0) {
      els.homeFeaturedWorks.innerHTML =
        '<div class="empty-state">No works published yet. Check back soon!</div>';
    } else {
      featuredWorks.forEach((work) => {
        els.homeFeaturedWorks.appendChild(buildWorkCard(work, { allowArtistControls: false }));
      });
    }

    els.homeFeaturedReviews.innerHTML = '';
    const featuredReviews = state.reviews.slice(0, 3);
    if (featuredReviews.length === 0) {
      els.homeFeaturedReviews.innerHTML =
        '<div class="empty-state">Be the first client to share your mehandi experience!</div>';
    } else {
      featuredReviews.forEach((review) => {
        els.homeFeaturedReviews.appendChild(buildReviewCard(review, { allowArtistControls: false }));
      });
    }
  }

  function renderWorksGallery() {
    els.worksGalleryGrid.innerHTML = '';
    const filtered =
      state.activeCategory === 'All'
        ? state.works
        : state.works.filter(
            (w) => (w.category || '').toLowerCase() === state.activeCategory.toLowerCase()
          );

    if (filtered.length === 0) {
      els.worksGalleryGrid.innerHTML = `
        <div class="empty-state">
          No designs found in <strong>${escapeHtml(state.activeCategory)}</strong> yet.
        </div>
      `;
      return;
    }

    filtered.forEach((work) => {
      els.worksGalleryGrid.appendChild(buildWorkCard(work, { allowArtistControls: true }));
    });
  }

  function renderReviewsFeed() {
    const count = state.reviews.length;
    const avg =
      count > 0
        ? (
            state.reviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / count
          ).toFixed(1)
        : '5.0';

    els.avgRatingText.textContent = avg;
    els.totalReviewsText.textContent = `(${count} ${count === 1 ? 'review' : 'reviews'})`;

    els.reviewsFeed.innerHTML = '';
    if (count === 0) {
      els.reviewsFeed.innerHTML =
        '<div class="empty-state">No reviews yet. Share your experience using the form!</div>';
      return;
    }

    state.reviews.forEach((review) => {
      els.reviewsFeed.appendChild(buildReviewCard(review, { allowArtistControls: true }));
    });
  }

  function renderAll() {
    renderHomePreviews();
    renderWorksGallery();
    renderReviewsFeed();
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 413) {
        throw new Error('Image file is too large. Please pick a smaller photo.');
      }
      throw new Error(data.error || `Request failed (${res.status}).`);
    }
    return data;
  }

  async function compressImageForUpload(file, maxDimension = 1600, quality = 0.84) {
    if (!file || !file.type || !file.type.startsWith('image/') || file.type === 'image/gif') {
      return file;
    }
    // Keep small files unchanged unless huge
    if (file.size <= 1.2 * 1024 * 1024) {
      return file;
    }
    try {
      const bitmap = await createImageBitmap(file);
      let { width, height } = bitmap;
      if (width > maxDimension || height > maxDimension) {
        const scale = Math.min(maxDimension / width, maxDimension / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality)
      );
      if (!blob || blob.size >= file.size) {
        return file;
      }
      const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '');
      return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
    } catch {
      return file;
    }
  }

  async function loadInitialData() {
    try {
      const [sessionRes, worksRes, reviewsRes] = await Promise.all([
        apiJson('/api/auth/session'),
        apiJson('/api/works'),
        apiJson('/api/reviews')
      ]);
      state.isArtist = Boolean(sessionRes.isArtist);
      state.works = worksRes.works || [];
      state.reviews = reviewsRes.reviews || [];
      syncArtistUI();
    } catch (err) {
      showToast(err.message || 'Could not load gallery data.');
    }
  }

  function wireImagePreview(inputEl, wrapEl, imgEl) {
    inputEl.addEventListener('change', () => {
      const file = inputEl.files?.[0];
      if (!file) {
        wrapEl.classList.add('hidden');
        imgEl.removeAttribute('src');
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        imgEl.src = ev.target.result;
        wrapEl.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleArtistLoginSubmit(ev) {
    ev.preventDefault();
    els.artistLoginError.classList.add('hidden');
    const pin = els.artistPinInput.value.trim();
    if (!pin) return;

    try {
      const res = await apiJson('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin })
      });
      state.isArtist = Boolean(res.isArtist);
      els.artistPinInput.value = '';
      closeModal(els.artistLoginModal);
      syncArtistUI();
      showToast('Artist Mode unlocked. You can now manage works and reviews.');
    } catch (err) {
      els.artistLoginError.textContent = err.message;
      els.artistLoginError.classList.remove('hidden');
    }
  }

  async function handleArtistLogout() {
    try {
      await apiJson('/api/auth/logout', { method: 'POST' });
      state.isArtist = false;
      syncArtistUI();
      showToast('Switched back to Client view.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleAddWorkSubmit(ev) {
    ev.preventDefault();
    const formData = new FormData(els.addWorkForm);
    els.addWorkSubmitBtn.disabled = true;
    els.addWorkSubmitBtn.textContent = 'Publishing...';

    try {
      const rawFile = els.workImageInput.files?.[0];
      if (rawFile) {
        const optimized = await compressImageForUpload(rawFile);
        formData.set('image', optimized, optimized.name || 'design.jpg');
      }
      const { work } = await apiJson('/api/works', {
        method: 'POST',
        body: formData
      });
      state.works.unshift(work);
      els.addWorkForm.reset();
      els.workImagePreviewWrap.classList.add('hidden');
      els.workImagePreview.removeAttribute('src');
      renderAll();
      showToast('New mehandi work published to the gallery!');
    } catch (err) {
      showToast(err.message);
    } finally {
      els.addWorkSubmitBtn.disabled = false;
      els.addWorkSubmitBtn.textContent = 'Publish Work to Gallery';
    }
  }

  async function handleDeleteWork(id, title) {
    if (!window.confirm(`Delete "${title}" from My Works?`)) return;
    try {
      await apiJson(`/api/works/${encodeURIComponent(id)}`, { method: 'DELETE' });
      state.works = state.works.filter((w) => w.id !== id);
      renderAll();
      showToast('Design removed from gallery.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleClientReviewSubmit(ev) {
    ev.preventDefault();
    const formData = new FormData(els.clientReviewForm);
    els.reviewSubmitBtn.disabled = true;
    els.reviewSubmitBtn.textContent = 'Posting Review...';

    try {
      const rawFile = els.reviewImageInput.files?.[0];
      if (rawFile) {
        const optimized = await compressImageForUpload(rawFile);
        formData.set('image', optimized, optimized.name || 'review.jpg');
      }
      const { review } = await apiJson('/api/reviews', {
        method: 'POST',
        body: formData
      });
      state.reviews.unshift(review);
      els.clientReviewForm.reset();
      els.reviewImagePreviewWrap.classList.add('hidden');
      els.reviewImagePreview.removeAttribute('src');
      renderAll();
      showToast('Thank you! Your review is now live.');
    } catch (err) {
      showToast(err.message);
    } finally {
      els.reviewSubmitBtn.disabled = false;
      els.reviewSubmitBtn.textContent = 'Post My Review';
    }
  }

  function openEditReviewModal(review) {
    els.editReviewId.value = review.id;
    els.editReviewName.value = review.clientName || '';
    els.editReviewOccasion.value = review.occasion || '';
    els.editReviewRating.value = String(review.rating || 5);
    els.editReviewComment.value = review.comment || '';
    els.editArtistReply.value = review.artistReply || '';
    openModal(els.editReviewModal);
  }

  async function handleEditReviewSubmit(ev) {
    ev.preventDefault();
    const id = els.editReviewId.value;
    try {
      const { review } = await apiJson(`/api/reviews/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: els.editReviewName.value.trim(),
          occasion: els.editReviewOccasion.value.trim(),
          rating: Number(els.editReviewRating.value),
          comment: els.editReviewComment.value.trim(),
          artistReply: els.editArtistReply.value.trim()
        })
      });
      state.reviews = state.reviews.map((item) => (item.id === id ? review : item));
      closeModal(els.editReviewModal);
      renderAll();
      showToast('Review updated.');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteReview(id, clientName) {
    if (!window.confirm(`Delete review by "${clientName}"?`)) return;
    try {
      await apiJson(`/api/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' });
      state.reviews = state.reviews.filter((r) => r.id !== id);
      renderAll();
      showToast('Review deleted.');
    } catch (err) {
      showToast(err.message);
    }
  }

  function handleArtistAccessTrigger() {
    if (state.isArtist) {
      handleArtistLogout();
    } else {
      els.artistLoginError.classList.add('hidden');
      openModal(els.artistLoginModal);
      setTimeout(() => els.artistPinInput.focus(), 60);
    }
  }

  // Event bindings
  els.navLinks.forEach((link) => {
    link.addEventListener('click', (ev) => {
      ev.preventDefault();
      navigateTo(link.dataset.nav, true);
    });
  });

  els.jumpBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      navigateTo(btn.dataset.jump, true);
    });
  });

  window.addEventListener('popstate', () => {
    navigateTo(pageFromPath(window.location.pathname), false);
  });

  els.filterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.activeCategory = chip.dataset.category || 'All';
      els.filterChips.forEach((c) => c.classList.toggle('is-active', c === chip));
      renderWorksGallery();
    });
  });

  els.artistModeBtn.addEventListener('click', handleArtistAccessTrigger);
  els.footerArtistBtn.addEventListener('click', handleArtistAccessTrigger);
  els.artistLogoutBtn.addEventListener('click', handleArtistLogout);

  els.artistLoginForm.addEventListener('submit', handleArtistLoginSubmit);
  els.addWorkForm.addEventListener('submit', handleAddWorkSubmit);
  els.clientReviewForm.addEventListener('submit', handleClientReviewSubmit);
  els.editReviewForm.addEventListener('submit', handleEditReviewSubmit);

  wireImagePreview(els.workImageInput, els.workImagePreviewWrap, els.workImagePreview);
  wireImagePreview(els.reviewImageInput, els.reviewImagePreviewWrap, els.reviewImagePreview);

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const modal = document.getElementById(btn.dataset.closeModal);
      if (modal) closeModal(modal);
    });
  });

  [els.artistLoginModal, els.editReviewModal, els.lightboxModal, els.installAppModal].forEach((modal) => {
    modal.addEventListener('click', (ev) => {
      if (ev.target === modal) closeModal(modal);
    });
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      [els.artistLoginModal, els.editReviewModal, els.lightboxModal, els.installAppModal].forEach(closeModal);
    }
  });

  // PWA Service Worker & Mobile App Install Flow
  function isRunningStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function updateInstallButtonsState() {
    const installed = isRunningStandalone();
    els.installTriggers.forEach((btn) => {
      const labelEl = btn.querySelector('.install-btn-label');
      if (installed) {
        if (labelEl) labelEl.textContent = btn.id === 'installAppHeaderBtn' ? 'Installed' : 'App Installed';
        btn.disabled = true;
      } else if (deferredInstallPrompt) {
        if (labelEl) labelEl.textContent = btn.id === 'installAppHeaderBtn' ? 'Install App' : 'Install Mobile App';
      }
    });
    if (els.nativeInstallSection) {
      els.nativeInstallSection.classList.toggle('hidden', !deferredInstallPrompt || installed);
    }
  }

  async function triggerNativeOrGuideInstall() {
    if (isRunningStandalone()) {
      showToast('GBC Mehandi app is already installed on your device!');
      return;
    }
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        showToast('Installing GBC Mehandi Designers app...');
      }
      deferredInstallPrompt = null;
      updateInstallButtonsState();
      closeModal(els.installAppModal);
      return;
    }
    openModal(els.installAppModal);
  }

  els.installTriggers.forEach((btn) => {
    btn.addEventListener('click', triggerNativeOrGuideInstall);
  });

  if (els.nativeInstallNowBtn) {
    els.nativeInstallNowBtn.addEventListener('click', triggerNativeOrGuideInstall);
  }

  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    deferredInstallPrompt = ev;
    updateInstallButtonsState();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallButtonsState();
    closeModal(els.installAppModal);
    showToast('GBC Mehandi app added to your home screen!');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  updateInstallButtonsState();

  // Boot
  navigateTo(pageFromPath(window.location.pathname), false);
  loadInitialData();
})();
