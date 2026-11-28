// ============================================================
// AMASS "Voices Heard" submission modal — shared by index.html
// (AMASS Comm(unity) section) and community-wall.html (ADD YOUR
// VOICE button). Self-contained: owns its own open/close + scroll
// lock instead of depending on js/main.js, so it works unmodified
// on either page. On the homepage, js/main.js listens for the
// amass-modal:lock / amass-modal:unlock events dispatched below to
// keep pausing the billboard scroll sequence while this modal is open.
// ============================================================

(() => {
  function initAmassModalOpenClose() {
    const modal = document.getElementById('amass-modal');
    const triggers = document.querySelectorAll('[data-modal-open="amass-modal"]');
    if (!modal || !triggers.length) return;

    let lastFocused = null;
    let scrollLock = null;
    const viewport = window.visualViewport;
    let viewportFrame = null;
    let previousViewportHeight = null;
    let restingViewportHeight = 0;
    let revealOnFocus = false;

    function revealFocusedField() {
      if (!modal.classList.contains('is-open')) return;
      const field = document.activeElement;
      if (!field || !modal.contains(field) || !field.matches('.amass-flow__field')) return;
      let content = field.closest('.amass-flow__content');
      if (content && getComputedStyle(content).overflowY !== 'auto') {
        content = field.closest('.amass-flow__step');
      }
      if (!content || getComputedStyle(content).overflowY !== 'auto') return;
      const bounds = content.getBoundingClientRect();
      // Reveal counted fields together with their limits, including titles.
      const counter = modal.querySelector(`[data-counter-for="${field.id}"]`);
      const fieldBounds = field.getBoundingClientRect();
      const counterBounds = counter && counter.closest('.amass-flow__counter').getBoundingClientRect();
      const rect = {
        top: fieldBounds.top,
        bottom: counterBounds ? Math.max(fieldBounds.bottom, counterBounds.bottom) : fieldBounds.bottom,
      };
      rect.height = rect.bottom - rect.top;
      const top = bounds.top + 8;
      const bottom = bounds.bottom - 8;
      if (counter && rect.bottom > bottom) {
        content.scrollTop += rect.bottom - bottom;
      } else if (rect.height > bottom - top) {
        // A tall textarea cannot fit completely. Keep its top stable
        // rather than alternating between revealing its top and bottom.
        if (Math.abs(rect.top - top) > 1) content.scrollTop += rect.top - top;
      } else if (rect.bottom > bottom) content.scrollTop += rect.bottom - bottom;
      else if (rect.top < top) content.scrollTop -= top - rect.top;
    }

    // The Voices Heard flow keeps its layout still while you type: the keyboard
    // simply covers the bottom of the screen instead of the panel resizing,
    // re-centering and squeezing the fields.
    // iOS floats the field-navigation bar (arrows / Done) and Safari's address
    // pill just above the keys, and neither is counted in visualViewport.height.
    // Keep fields clear of that band as well.
    const KEYBOARD_ACCESSORY_ALLOWANCE = 108;
    function rawKeyboardHeight() {
      // Deliberately ignores viewport.offsetTop: iOS reports ~60px there while the
      // keyboard animates away, and following it made the whole modal slide down.
      if (!viewport) return 0;
      const covered = Math.max(0, restingViewportHeight - viewport.height);
      return covered > 150 ? covered : 0;
    }

    // Brings a focused field into the part of the screen the user can actually see.
    // The visible part comes straight from the visual viewport (its top edge and height),
    // so it works whether or not iOS has already panned the screen up to reveal the field
    // (assuming it had not, then lifting again, threw the field off the top of the screen).
    // A field that already fits never causes any scroll or extra scroll room, so short
    // forms (like the name step) stay perfectly still.
    function revealFocusedFieldFrozen() {
      const setPad = (px) => modal.style.setProperty('--amass-keyboard-height', `${px}px`);
      const field = document.activeElement;
      if (!viewport || !field || !modal.contains(field) || !field.matches('.amass-flow__field')) { setPad(0); return; }
      const content = field.closest('.amass-flow__content');
      if (!content || getComputedStyle(content).overflowY !== 'auto') { setPad(0); return; }
      const keyboardUp = rawKeyboardHeight() > 0;
      // Visible window, in the same coordinates as getBoundingClientRect().
      const winTop = Math.max(viewport.offsetTop, content.getBoundingClientRect().top) + 8;
      const winBottom = viewport.offsetTop + viewport.height - (keyboardUp ? KEYBOARD_ACCESSORY_ALLOWANCE : 0) - 8;
      // Measure everything first: changing the scroll room changes what we measure.
      const basePad = parseFloat(modal.style.getPropertyValue('--amass-keyboard-height')) || 0;
      const baseMax = Math.max(0, content.scrollHeight - basePad - content.clientHeight);
      const scrollTop = content.scrollTop;
      const counter = modal.querySelector(`[data-counter-for="${field.id}"]`);
      const fieldBox = field.getBoundingClientRect();
      const counterBox = counter && counter.closest('.amass-flow__counter').getBoundingClientRect();
      const top = fieldBox.top;
      const bottom = counterBox ? Math.max(fieldBox.bottom, counterBox.bottom) : fieldBox.bottom;
      // Positive delta = scroll down (field moves up on screen).
      const lo = bottom - winBottom;   // how far the bottom is below the window
      const hi = top - winTop;         // how far the top may move up before leaving the window
      let delta = 0;
      if (lo > 0) delta = Math.min(lo, hi);   // lift, but never push the top out of view
      else if (hi < 0) delta = hi;            // already above the window: bring it back down
      const next = Math.max(0, scrollTop + Math.round(delta));
      // Keep exactly the scroll room needed to hold this position (none when it fits).
      setPad(next > baseMax ? next - baseMax + 4 : 0);
      if (next !== scrollTop) content.scrollTop = next;
    }

    function isFrozenLayout() {
      const panel = modal.querySelector('.amass-flow__panel');
      return Boolean(panel && panel.dataset.campaign === 'voices-heard');
    }

    // iOS keyboards shrink/pan the visual viewport without necessarily
    // changing dvh. Keep the overlay inside the area the user can see.
    function syncViewport() {
      viewportFrame = null;
      if (!viewport || !modal.classList.contains('is-open')) return;
      // Leave intentional pinch zoom under the browser's control.
      if (Math.abs(viewport.scale - 1) > 0.01) return;
      const expanding = previousViewportHeight !== null && viewport.height > previousViewportHeight + 1;
      const shrinking = previousViewportHeight !== null && viewport.height < previousViewportHeight - 1;
      previousViewportHeight = viewport.height;
      restingViewportHeight = Math.max(restingViewportHeight, viewport.height);
      const fieldFocused = modal.contains(document.activeElement) &&
        document.activeElement.matches('.amass-flow__field');
      if (isFrozenLayout()) {
        modal.classList.remove('is-keyboard-active');
        modal.style.setProperty('--amass-viewport-height', `${restingViewportHeight}px`);
        // Pinned to the top of the screen. (Following viewport.offsetTop made the
        // modal jump down ~60px every time the keyboard closed.)
        modal.style.setProperty('--amass-viewport-top', '0px');
        revealFocusedFieldFrozen();
        revealOnFocus = false;
        return;
      } else {
        modal.classList.toggle('is-keyboard-active', fieldFocused ||
          restingViewportHeight - viewport.height > 150);
        modal.style.setProperty('--amass-viewport-height', `${viewport.height}px`);
        modal.style.setProperty('--amass-viewport-top', `${viewport.offsetTop}px`);
        modal.style.removeProperty('--amass-keyboard-height');
      }
      // Reveal on focus or when the keyboard reduces available space.
      // Keyboard dismissal expands the form; preserve its scroll position
      // even if Safari still reports the input as the active element.
      if (!expanding && (shrinking || revealOnFocus)) revealFocusedField();
      revealOnFocus = false;
    }

    function queueViewportSync() {
      if (viewportFrame === null) viewportFrame = requestAnimationFrame(syncViewport);
    }

    function handleFieldFocus(event) {
      revealOnFocus = event.target.matches('.amass-flow__field');
      queueViewportSync();
    }

    function handleFieldBlur() {
      revealOnFocus = false;
      queueViewportSync();
    }

    function trackViewport() {
      if (!viewport) return;
      syncViewport();
      viewport.addEventListener('resize', queueViewportSync);
      viewport.addEventListener('scroll', queueViewportSync);
      modal.addEventListener('focusin', handleFieldFocus);
      modal.addEventListener('focusout', handleFieldBlur);
    }

    function stopTrackingViewport() {
      if (!viewport) return;
      viewport.removeEventListener('resize', queueViewportSync);
      viewport.removeEventListener('scroll', queueViewportSync);
      modal.removeEventListener('focusin', handleFieldFocus);
      modal.removeEventListener('focusout', handleFieldBlur);
      if (viewportFrame !== null) cancelAnimationFrame(viewportFrame);
      viewportFrame = null;
      previousViewportHeight = null;
      restingViewportHeight = 0;
      revealOnFocus = false;
      modal.classList.remove('is-keyboard-active');
      modal.style.removeProperty('--amass-viewport-height');
      modal.style.removeProperty('--amass-viewport-top');
      modal.style.removeProperty('--amass-keyboard-height');
    }

    // Same body-lock technique used elsewhere on the site: position:fixed
    // + scroll offset compensation + scrollbar-width padding compensation,
    // so the page behind the modal can't scroll (including on iOS, where
    // plain overflow:hidden on body doesn't stop background scroll).
    function lockScroll() {
      if (scrollLock) return;
      const body = document.body;
      const properties = ['position', 'top', 'left', 'width', 'overflow', 'padding-right'];
      scrollLock = {
        x: window.scrollX,
        y: window.scrollY,
        styles: properties.map((property) => [
          property, body.style.getPropertyValue(property), body.style.getPropertyPriority(property),
        ]),
      };
      const scrollbar = window.innerWidth - document.documentElement.clientWidth;
      const padding = parseFloat(getComputedStyle(body).paddingRight) || 0;
      body.style.setProperty('position', 'fixed');
      body.style.setProperty('top', `-${scrollLock.y}px`);
      body.style.setProperty('left', `-${scrollLock.x}px`);
      body.style.setProperty('width', '100%');
      body.style.setProperty('overflow', 'hidden');
      if (scrollbar > 0) body.style.setProperty('padding-right', `${padding + scrollbar}px`);
      document.dispatchEvent(new CustomEvent('amass-modal:lock'));
    }

    function unlockScroll() {
      if (!scrollLock) return;
      const saved = scrollLock;
      scrollLock = null;
      saved.styles.forEach(([property, value, priority]) => {
        if (value) document.body.style.setProperty(property, value, priority);
        else document.body.style.removeProperty(property);
      });
      document.dispatchEvent(new CustomEvent('amass-modal:unlock'));
      const root = document.documentElement;
      const behavior = root.style.getPropertyValue('scroll-behavior');
      const priority = root.style.getPropertyPriority('scroll-behavior');
      root.style.setProperty('scroll-behavior', 'auto', 'important');
      window.scrollTo(saved.x, saved.y);
      if (behavior) root.style.setProperty('scroll-behavior', behavior, priority);
      else root.style.removeProperty('scroll-behavior');
    }

    function openModal(event) {
      if (modal.classList.contains('is-open')) return;
      lastFocused = event.currentTarget;
      lockScroll();
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.classList.add('modal-open');
      trackViewport();
      modal.dispatchEvent(new CustomEvent('modal:open', { detail: { campaign: event.currentTarget.dataset.amassEntry || null } }));
      modal.querySelector('.modal__close').focus({ preventScroll: true });
    }

    function closeModal() {
      setBlackChrome(false);
      stopTrackingViewport();
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('modal-open');
      unlockScroll();
      if (lastFocused) lastFocused.focus({ preventScroll: true });
      modal.dispatchEvent(new CustomEvent('modal:close'));
    }

    triggers.forEach((trigger) => trigger.addEventListener('click', openModal));
    modal.querySelectorAll('[data-modal-close]').forEach((el) => {
      el.addEventListener('click', closeModal);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
    });
  }

  // Voices Heard runs on solid black. While it's open, the page behind the
  // modal and the browser bars (status bar, Safari toolbar) go black too, so
  // no gray strip shows at the top or bottom. Everything is restored on close.
  let savedThemeColor;
  // Safari picks the colors of its status bar and toolbar from the fixed elements
  // that touch the screen edges, and only looks again when one of them changes.
  // Right after the black overlay appears, make a few tiny, invisible size changes
  // to its full-screen backdrop so Safari re-reads black instead of the gray page.
  // Safari takes the color of its status-bar strip from the page, but only looks again when
  // something inside the page changes. That is why the strip stayed gray on an overlay's first
  // screen and turned black as soon as you moved to the next one. A moment after an overlay opens
  // we make a few small, invisible changes of the kinds a screen change makes (the overlay's
  // edge, an element appearing and disappearing, focus moving and coming back, a scroll of 1px
  // and back), so Safari looks again once the overlay is up. Nothing visible moves.
  const resampleTimers = new WeakMap();
  function resampleBars(container, isOpen) {
    (resampleTimers.get(container) || []).forEach(clearTimeout);
    const timers = [100, 350, 800].map((delay) => setTimeout(() => {
      if (!isOpen()) return;
      // 1. an element appears and disappears inside the overlay
      const probe = document.createElement('span');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      container.appendChild(probe);
      requestAnimationFrame(() => probe.remove());
      // 2. the overlay's bottom edge moves 1px for a frame (its top stays put)
      container.style.setProperty('bottom', '-1px', 'important');
      requestAnimationFrame(() => requestAnimationFrame(() => container.style.removeProperty('bottom')));
      // 3. focus moves to a hidden element and straight back
      const previous = document.activeElement;
      const anchor = document.createElement('span');
      anchor.tabIndex = -1;
      anchor.setAttribute('aria-hidden', 'true');
      anchor.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;outline:none';
      container.appendChild(anchor);
      anchor.focus({ preventScroll: true });
      anchor.remove();
      if (previous && previous !== document.body && previous.focus) previous.focus({ preventScroll: true });
      // 4. a 1px scroll and back, where the overlay has something to scroll
      container.querySelectorAll('.vp__scroll, .amass-flow__content').forEach((el) => {
        if (el.scrollHeight > el.clientHeight + 2 && el.scrollTop === 0) {
          el.scrollTop = 1;
          requestAnimationFrame(() => { if (el.scrollTop === 1) el.scrollTop = 0; });
        }
      });
    }, delay));
    resampleTimers.set(container, timers);
  }
  window.tenGrandResampleBars = resampleBars;

  let edgeNudgeTimers = [];
  function nudgeEdgeSampling(on) {
    edgeNudgeTimers.forEach(clearTimeout);
    edgeNudgeTimers = [];
    const modal = document.getElementById('amass-modal');
    if (!modal) return;
    if (!on) { modal.style.removeProperty('--amass-edge-nudge'); return; }
    [0, 120, 400].forEach((delay) => {
      edgeNudgeTimers.push(setTimeout(() => {
        if (!document.documentElement.classList.contains('amass-black-chrome')) return;
        modal.style.setProperty('--amass-edge-nudge', '2px');
        requestAnimationFrame(() => requestAnimationFrame(() => modal.style.removeProperty('--amass-edge-nudge')));
      }, delay));
    });
    resampleBars(modal, () => modal.classList.contains('is-open') &&
      document.documentElement.classList.contains('amass-black-chrome'));
  }

  // By default iPhone Safari keeps the page between its status bar and toolbar, and paints
  // those strips itself (gray). viewport-fit=cover lets the page draw edge to edge, so the black
  // overlay reaches the real top and bottom of the screen. It is only on while the black flow is
  // open: the page behind is untouched, and the original tag is restored after the fade-out.
  let savedViewport;
  let viewportRestoreTimer = 0;
  function setViewportCover(on) {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    clearTimeout(viewportRestoreTimer);
    if (on) {
      if (savedViewport === undefined) savedViewport = meta.getAttribute('content') || '';
      if (!/viewport-fit\s*=/.test(savedViewport)) meta.setAttribute('content', savedViewport + ', viewport-fit=cover');
    } else if (savedViewport !== undefined) {
      viewportRestoreTimer = setTimeout(() => {
        meta.setAttribute('content', savedViewport);
        savedViewport = undefined;
      }, 320);
    }
  }

  // Shared with the LISTEN player (js/voice-player.js) so both overlays use one saved copy of the tag.
  window.tenGrandViewportCover = setViewportCover;

  // The browser's own tint hint (theme-color): black while a black overlay is open, then restored.
  // Shared with the LISTEN player, like the viewport tag above.
  function setThemeColor(on) {
    let meta = document.querySelector('meta[name="theme-color"]');
    if (on) {
      if (savedThemeColor === undefined) savedThemeColor = meta ? meta.getAttribute('content') : null;
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', '#000000');
    } else if (savedThemeColor !== undefined) {
      if (meta) {
        if (savedThemeColor === null) meta.remove();
        else meta.setAttribute('content', savedThemeColor);
      }
      savedThemeColor = undefined;
    }
  }
  window.tenGrandThemeColor = setThemeColor;

  function setBlackChrome(on) {
    document.documentElement.classList.toggle('amass-black-chrome', on);
    setViewportCover(on);
    nudgeEdgeSampling(on);
    setThemeColor(on);
  }

  // Matches the bar count js/community-wall.js draws a stored
  // audio_peaks array into -- see .cw-voice-card__audio-bar.
  const WAVEFORM_PEAK_COUNT = 100;

  // Downsamples a recorded clip into a small array of peak amplitudes
  // (0-1) for drawing a real waveform on the Community Wall later,
  // instead of decoding the full audio file again just to display it.
  // Returns null (never throws) if decoding isn't possible -- the
  // caller treats that the same as "no waveform data yet".
  async function extractAudioPeaks(blob, peakCount) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    const audioCtx = new AudioContextClass();
    try {
      const arrayBuffer = await blob.arrayBuffer();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      const channel = audioBuffer.getChannelData(0);
      const samplesPerPeak = Math.max(1, Math.floor(channel.length / peakCount));
      const peaks = [];
      for (let i = 0; i < peakCount; i++) {
        const start = i * samplesPerPeak;
        const end = Math.min(channel.length, start + samplesPerPeak);
        let max = 0;
        for (let j = start; j < end; j++) {
          const abs = Math.abs(channel[j]);
          if (abs > max) max = abs;
        }
        // Lossy codecs (the recording is encoded/decoded through
        // webm/opus) can decode back slightly past full scale --
        // clamp so a bar's height never exceeds 100%.
        peaks.push(Math.round(Math.min(1, max) * 1000) / 1000);
      }
      return peaks;
    } catch (error) {
      console.error('Ten Grand waveform peak extraction failed', error);
      return null;
    } finally {
      audioCtx.close();
    }
  }

  function initAmassSubmission() {
    const modal = document.getElementById('amass-modal');
    const form = document.getElementById('amass-voice-form');
    if (!modal || !form) return;

    const titleEl = modal.querySelector('.modal__title');
    const steps = Array.from(modal.querySelectorAll('[data-amass-step]'));
    const nameInput = form.elements.name;
    const roleInputs = Array.from(form.elements.role);
    const whyInput = form.elements.why_detail;
    const websiteInput = form.elements.website;
    const websiteError = document.getElementById('amass-website-error');
    const responseTitleInput = form.elements.response_title;
    const platformInput = form.elements.social_platform;
    const handleInput = form.elements.social_handle;
    const socialError = document.getElementById('amass-social-error');
    const photoInput = document.getElementById('amass-photo-input');
    const photoPreviewImg = document.getElementById('amass-photo-preview-img');
    const photoPreviewEmpty = document.getElementById('amass-photo-preview-empty');
    const photoRemoveBtn = document.getElementById('amass-photo-remove-btn');
    const cropOverlay = document.getElementById('amass-crop-overlay');
    const cropImage = document.getElementById('amass-crop-image');
    const cropCancelBtn = document.getElementById('amass-crop-cancel');
    const cropConfirmBtn = document.getElementById('amass-crop-confirm');
    const disclosureToggles = form.querySelectorAll('[data-amass-step="7"] .amass-disclosure__toggle');
    const errorEl = document.getElementById('amass-form-error');
    const submitButton = form.querySelector('[type="submit"]');
    const reviewEl = document.getElementById('amass-review');
    const focusHelper = document.getElementById('amass-focus-helper');
    const focusGrid = document.getElementById('amass-focus-grid');
    const focusCounter = document.getElementById('amass-focus-counter');
    const focusOtherInput = document.getElementById('amass-focus-other');
    const recordButton = document.getElementById('amass-record-button');
    const recordLabel = document.getElementById('amass-record-label');
    const recordHint = document.getElementById('amass-record-hint');
    const recordMicIcon = recordButton.querySelector('.amass-record__icon--mic');
    const recordStopIcon = recordButton.querySelector('.amass-record__icon--stop');
    const recordPreview = document.getElementById('amass-record-preview');
    const recordAudio = document.getElementById('amass-record-audio');
    const recordPlayBtn = document.getElementById('amass-record-play');
    const recordPlayLabel = document.getElementById('amass-record-play-label');
    const recordPlayIcon = recordPlayBtn.querySelector('.amass-record__saved-icon--play');
    const recordPauseIcon = recordPlayBtn.querySelector('.amass-record__saved-icon--pause');
    const recordDeleteBtn = document.getElementById('amass-record-delete');
    const recordRerecordBtn = document.getElementById('amass-record-rerecord');
    const writeToggle = document.getElementById('amass-write-toggle');
    const writePanel = document.getElementById('amass-write-panel');
    const writeDisclosure = document.getElementById('amass-write-disclosure');
    const recordWrap = document.getElementById('amass-record');
    const recordDisclaimer = document.getElementById('amass-record-disclaimer');
    const roleConfig = {
      create: {
        label: 'I CREATE',
        verb: 'create',
        whatTitle: 'WHAT DO YOU CREATE?',
        whyTitle: 'WHY DO YOU CREATE?',
        whyPlaceholder: 'Tell us why you create...',
        accent: '#FFDC00',
        accentBlend: '#FFE94D',
        focusOptions: ['Music', 'Film', 'Animation', 'Design', 'Writing', 'Photography', 'Fashion', 'Visual Art', 'Games', 'Live Experiences', 'Other'],
      },
      build: {
        label: 'I BUILD',
        verb: 'build',
        whatTitle: 'WHAT DO YOU BUILD?',
        whyTitle: 'WHY DO YOU BUILD?',
        whyPlaceholder: 'Tell us why you build...',
        accent: '#FF3220',
        accentBlend: '#EB1528',
        focusOptions: ['Studios', 'Venues', 'Platforms', 'Technology', 'Agencies', 'Distribution', 'Manufacturing', 'Education', 'Communities', 'Creative Services', 'Other'],
      },
      fund: {
        label: 'I FUND',
        verb: 'fund',
        whatTitle: 'WHAT DO YOU FUND?',
        whyTitle: 'WHY DO YOU FUND?',
        whyPlaceholder: 'Tell us why you fund...',
        accent: '#A8E000',
        accentBlend: '#B8EF00',
        focusOptions: ['Artists', 'Music', 'Film', 'Media', 'Startups', 'Products', 'Events', 'Creative Spaces', 'Community Projects', 'Education', 'Other'],
      },
      support: {
        label: 'I SUPPORT',
        verb: 'support',
        whatTitle: 'WHAT DO YOU SUPPORT?',
        whyTitle: 'WHY DO YOU SUPPORT?',
        whyPlaceholder: 'Tell us why you support...',
        accent: '#00CDE8',
        accentBlend: '#45CDF6',
        focusOptions: ['Music', 'Film', 'Art', 'Fashion', 'Games', 'Independent Creators', 'Local Culture', 'Live Events', 'Creative Businesses', 'Community Projects', 'Other'],
      },
    };
    const titles = {
      0: 'CAMPAIGNS',
      1: 'AMASS Comm(unity) Wall',
      2: 'WHAT SHOULD WE CALL YOU?',
      9: 'VOICES HEARD',
      3: 'HOW DO YOU SHOW UP?',
      6: 'MAKE YOURSELF VISIBLE',
      7: 'READY TO LEAVE YOUR MARK?',
      8: 'WE HEAR YOU',
    };
    let currentStep = 1;
    let isSubmitting = false;
    let flowVersion = 0;
    let lastFocusRole = null;
    let photoObjectUrl = null;
    let photoBlob = null;
    let reviewAudioEl = null;
    let cropper = null;

    function clearPhoto() {
      photoInput.value = '';
      photoBlob = null;
      if (photoObjectUrl) {
        URL.revokeObjectURL(photoObjectUrl);
        photoObjectUrl = null;
      }
      photoPreviewImg.src = '';
      photoPreviewImg.hidden = true;
      photoPreviewEmpty.hidden = false;
      photoRemoveBtn.hidden = true;
    }

    // blob is the already-square-cropped image coming out of the crop
    // overlay -- this is the single source of truth for both the
    // preview and the eventual upload, so nothing re-reads photoInput's
    // raw (uncropped) file after this point.
    function setPhoto(blob) {
      if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
      photoBlob = blob;
      photoObjectUrl = URL.createObjectURL(blob);
      photoPreviewImg.src = photoObjectUrl;
      photoPreviewImg.hidden = false;
      photoPreviewEmpty.hidden = true;
      photoRemoveBtn.hidden = false;
    }

    function closeCropOverlay() {
      cropOverlay.hidden = true;
      if (cropper) {
        cropper.destroy();
        cropper = null;
      }
      if (cropImage.src) {
        URL.revokeObjectURL(cropImage.src);
        cropImage.src = '';
      }
    }

    function openCropOverlay(file) {
      cropImage.src = URL.createObjectURL(file);
      cropOverlay.hidden = false;
      // .modal__panel scrolls internally (overflow-y:auto) and is this
      // overlay's positioned ancestor, so inset:0 places the overlay at
      // the panel's scrolled-to-top content position, not the current
      // viewport -- without resetting scroll first, the overlay can
      // render above the visible area if the user had scrolled down
      // through an earlier step.
      modal.querySelector('.modal__panel').scrollTop = 0;
      cropper = new Cropper(cropImage, {
        aspectRatio: 1,
        viewMode: 1,
        dragMode: 'move',
        autoCropArea: 1,
        background: false,
        guides: false,
        center: false,
        highlight: false,
      });
    }

    function selectedRole() {
      const selected = roleInputs.find((input) => input.checked);
      return selected ? selected.value : '';
    }

    // --- Voice recording (step 5) ---
    const MAX_RECORDING_SECONDS = 30;
    const micSupported = Boolean(
      navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder
    );
    let mediaRecorder = null;
    let audioChunks = [];
    let audioBlob = null;
    let audioObjectUrl = null;
    let recordingTimer = null;
    let recordingStartedAt = 0;
    let recordedSeconds = 0;

    // Chromium doesn't reflect the .hidden IDL property to the actual
    // `hidden` content attribute on <svg> elements, so toggling icons
    // via plain `svgEl.hidden = true` silently fails (the element never
    // gets display: none). Setting the attribute directly works around it.
    function setSvgHidden(svgEl, isHidden) {
      if (isHidden) svgEl.setAttribute('hidden', '');
      else svgEl.removeAttribute('hidden');
    }

    function formatClock(totalSeconds) {
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = Math.floor(totalSeconds % 60);
      return `${minutes}:${String(seconds).padStart(2, '0')}`;
    }

    // MediaRecorder's default mimeType varies by browser (webm/opus in
    // Chrome/Firefox, mp4/aac in Safari) -- this just picks a sane file
    // extension to match whatever it actually recorded.
    function audioFileExtension(mimeType) {
      if (!mimeType) return 'webm';
      if (mimeType.includes('mp4')) return 'm4a';
      if (mimeType.includes('ogg')) return 'ogg';
      if (mimeType.includes('wav')) return 'wav';
      return 'webm';
    }

    // Sets an orb's two gradient stops + its glow fill to the selected
    // role's accent pair (same --tag-accent-style inline custom property
    // technique as .modal__tag) -- falls back to the CSS defaults
    // (var(--color-accent)/var(--color-vandalism)) via removeProperty if
    // no role is selected yet. Shared by the record button's orb and the
    // success screen's orb.
    function setOrbColor(el) {
      const config = roleConfig[selectedRole()];
      if (config) {
        el.style.setProperty('--role-accent', config.accent);
        el.style.setProperty('--role-accent-blend', config.accentBlend);
      } else {
        el.style.removeProperty('--role-accent');
        el.style.removeProperty('--role-accent-blend');
      }
    }

    function clearWrittenResponse() {
      whyInput.value = '';
      const counter = modal.querySelector('[data-counter-for="amass-why-detail"]');
      if (counter) counter.textContent = '0';
      writeToggle.setAttribute('aria-expanded', 'false');
      writePanel.hidden = true;
    }

    function setPlayIcon(isPlaying) {
      setSvgHidden(recordPlayIcon, isPlaying);
      setSvgHidden(recordPauseIcon, !isPlaying);
      recordPlayLabel.textContent = isPlaying ? 'Pause' : 'Play';
      recordPlayBtn.classList.toggle('is-playing', isPlaying);
    }

    function resetRecording() {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
      clearTimeout(recordingTimer);
      mediaRecorder = null;
      audioChunks = [];
      audioBlob = null;
      recordedSeconds = 0;
      recordAudio.pause();
      setPlayIcon(false);
      if (audioObjectUrl) {
        URL.revokeObjectURL(audioObjectUrl);
        audioObjectUrl = null;
      }
      recordAudio.removeAttribute('src');
      recordPreview.hidden = true;
      recordButton.hidden = false;
      recordButton.classList.remove('is-recording');
      setSvgHidden(recordMicIcon, false);
      setSvgHidden(recordStopIcon, true);
      recordLabel.textContent = 'Record Your Voice';
      recordHint.textContent = micSupported
        ? `Up to ${MAX_RECORDING_SECONDS} seconds.`
        : 'Recording isn’t supported in this browser.';
      recordButton.disabled = !micSupported;
      setNextState();
    }

    function handleRecordingStopped() {
      clearTimeout(recordingTimer);
      recordedSeconds = Math.min(MAX_RECORDING_SECONDS, Math.round((Date.now() - recordingStartedAt) / 1000));
      audioBlob = new Blob(audioChunks, { type: (mediaRecorder && mediaRecorder.mimeType) || 'audio/webm' });
      audioObjectUrl = URL.createObjectURL(audioBlob);
      recordAudio.src = audioObjectUrl;
      recordButton.hidden = true;
      recordButton.classList.remove('is-recording');
      recordPreview.hidden = false;
      recordLabel.textContent = 'Recording Saved';
      recordHint.textContent = formatClock(recordedSeconds);
      // Enforces "audio or written, not both" -- recording a voice
      // response clears whatever was typed in the other field.
      clearWrittenResponse();
      setNextState();
    }

    async function startRecording() {
      // recordButton.disabled below closes the gap while the mic
      // permission prompt is pending -- without it, a second tap during
      // that wait (no visual feedback yet, since is-recording isn't
      // set until the promise resolves) re-enters this function and
      // starts a second concurrent MediaRecorder/stream that races the
      // first one over the shared mediaRecorder/recordingTimer
      // variables, leaving the record button unable to cleanly stop
      // either one.
      if (!micSupported || audioBlob || recordButton.disabled || recordButton.classList.contains('is-recording')) return;
      recordButton.disabled = true;
      recordLabel.textContent = 'Starting…';
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.addEventListener('dataavailable', (event) => {
          if (event.data && event.data.size > 0) audioChunks.push(event.data);
        });
        mediaRecorder.addEventListener('stop', () => {
          stream.getTracks().forEach((track) => track.stop());
          handleRecordingStopped();
        });
        mediaRecorder.start();
        setNextState();
        recordingStartedAt = Date.now();
        recordButton.disabled = false;
        recordButton.classList.add('is-recording');
        setSvgHidden(recordMicIcon, true);
        setSvgHidden(recordStopIcon, false);
        recordLabel.textContent = 'Recording…';
        const tick = () => {
          const elapsed = Math.min(MAX_RECORDING_SECONDS, (Date.now() - recordingStartedAt) / 1000);
          recordHint.textContent = `${formatClock(elapsed)} / 0:${MAX_RECORDING_SECONDS}`;
          if (elapsed >= MAX_RECORDING_SECONDS) {
            stopRecording();
          } else {
            recordingTimer = setTimeout(tick, 200);
          }
        };
        tick();
      } catch (error) {
        console.error('Ten Grand voice recording failed to start', error);
        recordButton.disabled = false;
        recordLabel.textContent = 'Record Your Voice';
        recordHint.textContent = 'Microphone access was denied.';
      }
    }

    // mediaRecorder.stop() is async -- the 'stop' event (and the UI
    // update in handleRecordingStopped()) can lag behind it noticeably
    // on some devices, leaving the button saying "Recording..." with
    // no visible change for a moment. Without feedback here, that
    // reads as "the stop button didn't do anything," which invites a
    // second tap -- disabling the button immediately removes that
    // window entirely (a disabled button doesn't dispatch click
    // events), and the label change confirms the tap registered.
    function stopRecording() {
      clearTimeout(recordingTimer);
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        recordButton.disabled = true;
        recordLabel.textContent = 'Stopping…';
        mediaRecorder.stop();
      }
    }

    function socialIsValid() {
      return Boolean(platformInput.value) === Boolean(handleInput.value.trim());
    }

    function normalizedWebsite() {
      const value = websiteInput.value.trim();
      if (!value) return null;
      const candidate = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
      const url = new URL(candidate);
      const host = url.hostname.toLowerCase();
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
          (url.port && !['80', '443'].includes(url.port)) || !host.includes('.') ||
          /(^|\.)(localhost|local|internal|test|invalid)$/.test(host) ||
          /^\[|^[\d.]+$/.test(host) || /\s|\\/.test(value)) throw new Error('Invalid website.');
      url.hash = '';
      if ([...url.href].length > 255) throw new Error('Website is too long.');
      return url.href;
    }

    function websiteIsValid() {
      try { normalizedWebsite(); return true; } catch { return false; }
    }

    function hasResponse() {
      const recording = mediaRecorder && mediaRecorder.state !== 'inactive';
      return !recording && (Boolean(audioBlob && audioBlob.size > 0 && recordedSeconds >= 1) || Boolean(whyInput.value.trim()));
    }

    // NEXT is always available. If something is missing, pressing it explains what
    // (see warnIncomplete) instead of sitting greyed out.
    function setNextState() {
      const next = modal.querySelector(`[data-amass-step="${currentStep}"] [data-amass-next]`);
      if (next) next.disabled = false;
    }

    // ---- "Almost there" warning: a banner over the logo that lists what is missing ----
    const warning = document.createElement('div');
    warning.className = 'amass-flow__warning';
    warning.setAttribute('role', 'alert');
    warning.hidden = true;
    modal.querySelector('.amass-flow__panel').appendChild(warning);
    let warningTimer = 0;
    let attentionTargets = [];

    function clearAttention() {
      attentionTargets.forEach((el) => {
        el.removeAttribute('aria-invalid');
        el.classList.remove('is-attention');
      });
      attentionTargets = [];
    }

    function hideWarning() {
      clearTimeout(warningTimer);
      warning.hidden = true;
      clearAttention();
    }

    // messages: what is missing; targets: fields/areas to outline; focusEl: field to focus, if any.
    function warnIncomplete(messages, targets = [], focusEl = null) {
      clearAttention();
      warning.replaceChildren();
      const icon = document.createElement('span');
      icon.className = 'amass-flow__warning-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '!';
      const body = document.createElement('div');
      body.className = 'amass-flow__warning-body';
      if (messages.length === 1) {
        body.textContent = messages[0];
      } else {
        const head = document.createElement('strong');
        head.textContent = 'To continue:';
        const list = document.createElement('ul');
        messages.forEach((message) => {
          const item = document.createElement('li');
          item.textContent = message;
          list.appendChild(item);
        });
        body.append(head, list);
      }
      warning.append(icon, body);
      // Sit over the logo at the top of the screen, so it never covers the fields.
      const panel = modal.querySelector('.amass-flow__panel');
      const logo = modal.querySelector('.amass-flow__campaign-logo:not(.amass-flow__campaign-logo--intro)');
      const panelBox = panel.getBoundingClientRect();
      const top = logo && logo.getClientRects().length ? logo.getBoundingClientRect().top - panelBox.top : 72;
      warning.style.top = `${Math.max(8, Math.round(top))}px`;
      warning.hidden = false;
      targets.forEach((el) => {
        if (el.matches('input, textarea, select')) el.setAttribute('aria-invalid', 'true');
        el.classList.add('is-attention');
      });
      attentionTargets = targets;
      if (focusEl) focusEl.focus({ preventScroll: false });
      clearTimeout(warningTimer);
      warningTimer = setTimeout(hideWarning, 6000);
    }
    warning.addEventListener('click', hideWarning);
    // Fixing anything, or moving on, dismisses it.
    form.addEventListener('input', hideWarning);
    form.addEventListener('change', hideWarning);

    function updateWhyPlaceholder() {
      const config = roleConfig[selectedRole()];
      if (config) whyInput.placeholder = config.whyPlaceholder;
    }

    function selectedFocusButtons() {
      return Array.from(focusGrid.querySelectorAll('.amass-focus-option.is-selected'));
    }

    function updateFocusCounter() {
      focusCounter.textContent = `${selectedFocusButtons().length} / 3 selected`;
    }

    function updateFocusOtherVisibility() {
      const otherSelected = selectedFocusButtons().some((button) => button.dataset.value === 'Other');
      focusOtherInput.hidden = !otherSelected;
      if (!otherSelected) focusOtherInput.value = '';
    }

    function renderFocusGrid(config) {
      focusGrid.replaceChildren();
      focusGrid.style.setProperty('--focus-accent', config.accent);
      config.focusOptions.forEach((label) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'amass-focus-option';
        button.dataset.value = label;
        button.setAttribute('aria-pressed', 'false');
        button.textContent = label;
        focusGrid.appendChild(button);
      });
      focusOtherInput.hidden = true;
      focusOtherInput.value = '';
      updateFocusCounter();
    }

    // Only rebuilds (and so only clears prior selections) when the role
    // actually changed since the grid was last built -- going back to
    // step 3 and forward again without switching roles keeps whatever
    // the user already picked.
    function ensureFocusGrid() {
      const role = selectedRole();
      const config = roleConfig[role];
      if (!config) return;
      focusHelper.textContent = 'Select up to 3.';
      focusGrid.setAttribute('aria-label', config.whatTitle);
      if (role === lastFocusRole) return;
      lastFocusRole = role;
      renderFocusGrid(config);
    }

    focusGrid.addEventListener('click', (event) => {
      const button = event.target.closest('.amass-focus-option');
      if (!button) return;
      const isSelected = button.classList.contains('is-selected');
      if (!isSelected && selectedFocusButtons().length >= 3) return;
      button.classList.toggle('is-selected');
      button.setAttribute('aria-pressed', String(button.classList.contains('is-selected')));
      updateFocusCounter();
      updateFocusOtherVisibility();
    });

    function addReviewItem(label, value) {
      if (!value) return;
      const item = document.createElement('div');
      item.className = 'amass-flow__review-item';
      const term = document.createElement('strong');
      term.textContent = label;
      const detail = document.createElement('p');
      detail.textContent = value;
      item.append(term, detail);
      reviewEl.appendChild(item);
    }

    function addReviewPhoto() {
      const item = document.createElement('div');
      item.className = 'amass-flow__review-item amass-flow__review-item--photo';
      const term = document.createElement('strong');
      term.textContent = 'Photo';
      const img = document.createElement('img');
      img.className = 'amass-flow__review-photo';
      img.src = photoObjectUrl;
      img.alt = '';
      item.append(term, img);
      reviewEl.appendChild(item);
    }

    // Own play/pause button + <audio>, independent from step 5's
    // recording preview so each can be played without disturbing the
    // other. reviewAudioEl is tracked so showStep can pause it when the
    // user navigates away from this step.
    function addReviewAudio(label) {
      const item = document.createElement('div');
      item.className = 'amass-flow__review-item';
      const term = document.createElement('strong');
      term.textContent = label;

      const wrap = document.createElement('div');
      wrap.className = 'amass-flow__review-audio';

      const audio = document.createElement('audio');
      audio.className = 'amass-flow__review-audio-el';
      audio.src = audioObjectUrl;

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'amass-flow__review-play';
      playBtn.setAttribute('aria-label', 'Play recording');
      playBtn.innerHTML =
        '<svg class="amass-flow__review-play-icon amass-flow__review-play-icon--play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5 L19 12 L7 19 Z"/></svg>' +
        '<svg class="amass-flow__review-play-icon amass-flow__review-play-icon--pause" viewBox="0 0 24 24" aria-hidden="true" hidden><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>' +
        '<span>Play</span>';

      const playIcon = playBtn.querySelector('.amass-flow__review-play-icon--play');
      const pauseIcon = playBtn.querySelector('.amass-flow__review-play-icon--pause');
      const playLabel = playBtn.querySelector('span');

      function setIcon(isPlaying) {
        setSvgHidden(playIcon, isPlaying);
        setSvgHidden(pauseIcon, !isPlaying);
        playLabel.textContent = isPlaying ? 'Pause' : 'Play';
        playBtn.classList.toggle('is-playing', isPlaying);
      }

      const duration = document.createElement('span');
      duration.className = 'amass-flow__review-audio-duration';
      duration.textContent = formatClock(recordedSeconds);

      playBtn.addEventListener('click', () => {
        if (audio.paused) audio.play();
        else audio.pause();
      });
      audio.addEventListener('play', () => setIcon(true));
      audio.addEventListener('pause', () => setIcon(false));
      audio.addEventListener('ended', () => {
        setIcon(false);
        duration.textContent = formatClock(recordedSeconds);
      });
      // Same live counting treatment as the step 5 recording preview.
      audio.addEventListener('timeupdate', () => {
        if (audio.paused) return;
        duration.textContent = `${formatClock(audio.currentTime)} / ${formatClock(recordedSeconds)}`;
      });

      wrap.append(audio, playBtn, duration);
      item.append(term, wrap);
      reviewEl.appendChild(item);
      reviewAudioEl = audio;
    }

    const submissionFields = {
      name: { label: 'Name', step: 2, input: nameInput, message: 'Enter your name or alias.' },
      role: { label: 'Role', step: 3, input: roleInputs[0], message: 'Choose how you show up.' },
      response_title: { label: 'Title', step: 5, input: responseTitleInput, message: 'Add a title for your response (up to 30 characters).' },
      why_detail: { label: 'Response', step: 5, input: whyInput, message: 'Record your voice or write a response before submitting.' },
      website: { label: 'Website', step: 6, input: websiteInput, message: 'Enter a public website address, such as https://example.com, or leave it blank.' },
      photo: { label: 'Photo', step: 6, input: document.getElementById('amass-photo-preview'), message: 'Choose a different photo smaller than 2 MB, or remove your photo.' },
      social_handle: { label: 'Find me', step: 6, input: handleInput, message: 'Choose a social platform and enter your handle, or clear both fields.' },
    };

    function editSubmissionField(key) {
      const field = submissionFields[key];
      showStep(field.step);
      const target = key === 'why_detail' && !whyInput.value.trim() && micSupported ? recordButton : field.input;
      if (key === 'why_detail' && target === whyInput) {
        const toggle = form.querySelector('[aria-controls="amass-write-panel"]');
        if (toggle && toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
      }
      const message = document.createElement('p');
      message.id = 'amass-field-correction';
      message.className = 'amass-flow__field-error';
      message.textContent = field.message;
      form.querySelector('#amass-field-correction')?.remove();
      target.insertAdjacentElement('afterend', message);
      if (key === 'photo') target.setAttribute('tabindex', '-1');
      const describedBy = target.getAttribute('aria-describedby');
      target.setAttribute('aria-invalid', 'true');
      target.setAttribute('aria-describedby', [describedBy, message.id].filter(Boolean).join(' '));
      const clear = () => {
        target.removeAttribute('aria-invalid');
        if (describedBy) target.setAttribute('aria-describedby', describedBy);
        else target.removeAttribute('aria-describedby');
        message.remove();
      };
      target.addEventListener(target.type === 'radio' ? 'change' : 'input', clear, { once: true });
      if (target === recordButton) target.addEventListener('click', clear, { once: true });
      requestAnimationFrame(() => {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'center', behavior: 'auto' });
      });
    }

    function submissionIssues() {
      const keys = [];
      if (!nameInput.value.trim()) keys.push('name');
      if (!selectedRole()) keys.push('role');
      if (!responseTitleInput.value.trim() || responseTitleInput.value.length > 30) keys.push('response_title');
      if (!hasResponse()) keys.push('why_detail');
      if (!websiteIsValid()) keys.push('website');
      if (!socialIsValid()) keys.push('social_handle');
      return keys;
    }

    function showSubmissionError(message, keys = []) {
      errorEl.replaceChildren();
      reviewEl.querySelectorAll('[data-submission-error]').forEach((item) => item.remove());
      reviewEl.querySelectorAll('.is-invalid').forEach((item) => item.classList.remove('is-invalid'));
      const heading = document.createElement('strong');
      heading.textContent = "Your entry wasn’t submitted.";
      const detail = document.createElement('p');
      detail.textContent = message;
      errorEl.append(heading, detail);
      keys.forEach((key) => {
        const field = submissionFields[key];
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'amass-flow__error-edit';
        button.textContent = `Edit ${field.label.toLowerCase()} →`;
        button.addEventListener('click', () => editSubmissionField(key));
        errorEl.append(button);
        let item = Array.from(reviewEl.children).find((row) => row.querySelector('strong')?.textContent === field.label);
        if (!item) {
          item = document.createElement('div');
          item.className = 'amass-flow__review-item';
          item.dataset.submissionError = '';
          const label = document.createElement('strong');
          label.textContent = field.label;
          item.append(label);
          reviewEl.append(item);
        }
        item.classList.add('is-invalid');
        const correction = document.createElement('div');
        correction.dataset.submissionError = '';
        const text = document.createElement('p');
        text.textContent = field.message;
        const edit = button.cloneNode(true);
        edit.addEventListener('click', () => editSubmissionField(key));
        correction.append(text, edit);
        item.append(correction);
      });
      if (!keys.length) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'amass-flow__error-edit';
        retry.textContent = 'Try Again';
        retry.addEventListener('click', () => form.requestSubmit(submitButton));
        errorEl.append(retry);
      }
      errorEl.hidden = false;
      requestAnimationFrame(() => {
        errorEl.focus({ preventScroll: true });
        errorEl.scrollIntoView({ block: 'start', behavior: 'auto' });
      });
    }

    function describeSubmissionFailure(error) {
      const message = String(error?.message || '');
      const field = Object.keys(submissionFields).find((key) => new RegExp(`\\b${key}\\b`, 'i').test(message));
      if (/response title/i.test(message)) return showSubmissionError('Please add a title, then submit again.', ['response_title']);
      if (field) return showSubmissionError('Please fix the highlighted item, then submit again.', [field]);
      if (/verification|turnstile/i.test(message)) return showSubmissionError('Complete the security verification near Submit, then try again. If it has expired, wait for it to refresh.');
      if (/rate|too many|429/i.test(message)) return showSubmissionError('There have been too many attempts. Wait a few minutes, then try again. Your answers are still saved here.');
      if (/photo.*(size|large|MB)|oversized/i.test(message)) return showSubmissionError('Check your photo and recording sizes, then submit again.', ['photo', 'why_detail']);
      if (/audio|recording/i.test(message)) return showSubmissionError('Try recording your response again, or write it instead.', ['why_detail']);
      showSubmissionError('Check your connection, then select Try Again. If it still fails, try again later. Your answers are still saved here.');
    }

    function buildReview() {
      const config = roleConfig[selectedRole()] || { verb: 'contribute', label: 'Not selected' };
      reviewEl.replaceChildren();
      reviewAudioEl = null;
      if (photoObjectUrl) addReviewPhoto();
      addReviewItem('Name', nameInput.value.trim());
      addReviewItem('Role', config?.label || 'Not selected');
      const otherValue = focusOtherInput.hidden ? '' : focusOtherInput.value.trim();
      const focusDisplay = selectedFocusButtons()
        .map((button) => button.dataset.value)
        .map((value) => (value === 'Other' && otherValue ? `Other (${otherValue})` : value))
        .join(', ');
      addReviewItem(`What you ${config.verb}`, focusDisplay);
      addReviewItem('Title', responseTitleInput.value.trim());
      if (audioBlob) {
        addReviewAudio(`Why you ${config.verb}`);
      } else {
        addReviewItem(`Why you ${config.verb}`, whyInput.value.trim());
      }
      if (websiteInput.value.trim()) {
        addReviewItem('Website', normalizedWebsite());
      }
      if (platformInput.value && handleInput.value.trim()) {
        const label = platformInput.options[platformInput.selectedIndex].textContent;
        addReviewItem('Find me', `${label} · ${handleInput.value.trim()}`);
      }
    }

    function titleForStep(step) {
      const config = roleConfig[selectedRole()];
      if (step === 4 && config) return config.whatTitle;
      if (step === 5 && config) return config.whyTitle;
      return titles[step] || '';
    }

    function showStep(step) {
      currentStep = step;
      steps.forEach((panel) => {
        const isCurrent = Number(panel.dataset.amassStep) === step;
        panel.hidden = !isCurrent;
        panel.classList.toggle('is-active', isCurrent);
      });
      form.hidden = step === 8;
      titleEl.textContent = titleForStep(step);
      modal.querySelector('.amass-flow__panel').dataset.amassScreen = String(step);
      // Steps 9 and 2-8 are the Voices Heard flow; steps 0-1 are the generic AMASS chooser.
      const campaign = step === 9 || (step >= 2 && step <= 8) ? 'voices-heard' : '';
      modal.querySelector('.amass-flow__panel').dataset.campaign = campaign;
      modal.querySelectorAll('[data-campaign-logo]').forEach((logo) => { logo.hidden = !campaign; });
      setBlackChrome(Boolean(campaign) && modal.classList.contains('is-open'));
      modal.querySelector('[data-campaign-back]').hidden = directCampaignEntry;
      const progress = modal.querySelector('#amass-step-progress');
      progress.hidden = step === 0 || step === 1 || step === 9;
      progress.textContent = step === 8 ? 'Complete' : `Step ${step - 1} of 6`;
      errorEl.hidden = true;
      socialError.hidden = true;
      websiteError.hidden = true;
      hideWarning();
      if (step !== 5) {
        recordAudio.pause();
        setPlayIcon(false);
      }
      if (step !== 7 && reviewAudioEl) reviewAudioEl.pause();
      if (step === 4) ensureFocusGrid();
      if (step === 5) {
        updateWhyPlaceholder();
        setOrbColor(recordButton);
      }
      if (step === 7) buildReview();
      setNextState();
      // Each step is a new page of the form. Move focus off the previous
      // field (and dismiss its keyboard) before resetting dialog scroll.
      if (modal.classList.contains('is-open')) {
        titleEl.setAttribute('tabindex', '-1');
        titleEl.focus({ preventScroll: true });
      }
      const dialogPanel = modal.querySelector('.amass-flow__panel');
      dialogPanel.scrollTop = 0;
      steps.forEach((panel) => { panel.scrollTop = 0; panel.querySelector('.amass-flow__content').scrollTop = 0; });
      requestAnimationFrame(() => {
        if (currentStep === step) dialogPanel.scrollTop = 0;
      });
    }

    let directCampaignEntry = false;

    function resetFlow() {
      form.reset();
      lastFocusRole = null;
      flowVersion += 1;
      submitButton.disabled = isSubmitting;
      errorEl.hidden = true;
      form.querySelectorAll('[aria-invalid="true"]').forEach((input) => {
        input.removeAttribute('aria-invalid');
        const ids = (input.getAttribute('aria-describedby') || '').split(' ').filter((id) => id && id !== 'amass-field-correction');
        if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
        else input.removeAttribute('aria-describedby');
      });
      form.querySelector('#amass-field-correction')?.remove();
      socialError.hidden = true;
      websiteError.hidden = true;
      modal.querySelectorAll('[data-counter-for]').forEach((counter) => {
        counter.textContent = '0';
      });
      clearPhoto();
      closeCropOverlay();
      resetRecording();
      disclosureToggles.forEach((toggle) => {
        document.getElementById(toggle.getAttribute('aria-controls')).hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
      });
      showStep(1);
    }

    modal.querySelectorAll('[data-amass-next]').forEach((button) => {
      button.addEventListener('click', () => {
        if (currentStep === 2 && !nameInput.value.trim()) {
          warnIncomplete(['Add your name or alias to continue.'], [nameInput], nameInput);
          return;
        }
        if (currentStep === 3 && !selectedRole()) {
          warnIncomplete(['Choose how you show up to continue.'], [modal.querySelector('.amass-role-grid')]);
          return;
        }
        if (currentStep === 5) {
          const missing = [];
          const targets = [];
          if (!hasResponse()) { missing.push('Record your voice or write a response.'); targets.push(recordWrap); }
          if (!responseTitleInput.value.trim()) { missing.push('Give your response a title.'); targets.push(responseTitleInput); }
          if (missing.length) {
            // Only jump into the title box when it is the one thing left to do.
            warnIncomplete(missing, targets, hasResponse() ? responseTitleInput : null);
            return;
          }
        }
        if (currentStep === 6 && !websiteIsValid()) {
          warnIncomplete(['Enter a valid website, such as yourwebsite.com, or leave it blank.'], [websiteInput], websiteInput);
          return;
        }
        if (currentStep === 6 && !socialIsValid()) {
          warnIncomplete(['Choose a platform and enter a handle, or leave both blank.'], [platformInput, handleInput].filter((el) => !el.value.trim() || el === platformInput));
          return;
        }
        if (currentStep === 6 && websiteInput.value.trim()) websiteInput.value = normalizedWebsite();
        showStep(currentStep === 1 ? 0 : currentStep === 9 ? 2 : currentStep + 1);
      });
    });

    modal.querySelectorAll('[data-amass-back]').forEach((button) => {
      button.addEventListener('click', () => {
        if (currentStep === 0) showStep(1);
        else if (currentStep === 9) showStep(0);
        else if (currentStep === 2) showStep(9);
        else if (currentStep > 2 && currentStep < 8) showStep(currentStep - 1);
      });
    });

    modal.querySelector('[data-amass-campaign="voices-heard"]').addEventListener('click', () => showStep(9));
    nameInput.addEventListener('input', setNextState);
    responseTitleInput.addEventListener('input', setNextState);
    roleInputs.forEach((input) => input.addEventListener('change', setNextState));
    [platformInput, handleInput].forEach((input) => {
      input.addEventListener('input', () => {
        socialError.hidden = true;
        setNextState();
      });
      input.addEventListener('change', () => {
        socialError.hidden = true;
        setNextState();
      });
    });

    [websiteInput].forEach((input) => {
      input.addEventListener('input', () => {
        websiteError.hidden = true;
        setNextState();
      });
    });

    [whyInput].forEach((input) => {
      const counter = modal.querySelector(`[data-counter-for="${input.id}"]`);
      input.addEventListener('input', () => {
        counter.textContent = String(input.value.length);
      });
    });

    photoRemoveBtn.addEventListener('click', clearPhoto);
    photoInput.addEventListener('change', () => {
      const file = photoInput.files && photoInput.files[0];
      if (file) openCropOverlay(file);
    });

    cropCancelBtn.addEventListener('click', () => {
      photoInput.value = '';
      closeCropOverlay();
    });

    cropConfirmBtn.addEventListener('click', () => {
      if (!cropper) return;
      cropper.getCroppedCanvas({ width: 600, height: 600 }).toBlob((blob) => {
        if (blob) setPhoto(blob);
        closeCropOverlay();
      }, 'image/jpeg', 0.9);
    });

    disclosureToggles.forEach((toggle) => {
      toggle.addEventListener('click', () => {
        const isExpanded = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', String(!isExpanded));
        document.getElementById(toggle.getAttribute('aria-controls')).hidden = isExpanded;
      });
    });

    writeToggle.addEventListener('click', () => {
      const isExpanded = writeToggle.getAttribute('aria-expanded') === 'true';
      writeToggle.setAttribute('aria-expanded', String(!isExpanded));
      writePanel.hidden = isExpanded;
    });

    recordButton.addEventListener('click', () => {
      if (recordButton.classList.contains('is-recording')) stopRecording();
      else startRecording();
    });

    recordPlayBtn.addEventListener('click', () => {
      if (recordAudio.paused) recordAudio.play();
      else recordAudio.pause();
    });
    recordAudio.addEventListener('play', () => setPlayIcon(true));
    recordAudio.addEventListener('pause', () => setPlayIcon(false));
    recordAudio.addEventListener('ended', () => {
      setPlayIcon(false);
      recordHint.textContent = formatClock(recordedSeconds);
    });
    // Counts up while playing (0:00 / 0:30, 0:01 / 0:30, ...) so it's
    // obvious something is actually playing -- freezes wherever it was
    // on pause (timeupdate just stops firing) and resets to the plain
    // total above on ended.
    recordAudio.addEventListener('timeupdate', () => {
      if (recordAudio.paused) return;
      recordHint.textContent = `${formatClock(recordAudio.currentTime)} / ${formatClock(recordedSeconds)}`;
    });

    recordDeleteBtn.addEventListener('click', resetRecording);
    recordRerecordBtn.addEventListener('click', () => {
      resetRecording();
      startRecording();
    });

    // Enforces "audio or written, not both" the other direction --
    // typing a written response discards any already-recorded audio.
    whyInput.addEventListener('input', () => {
      if (audioBlob) resetRecording();
      setNextState();
    });

    modal.addEventListener('modal:close', () => { directCampaignEntry = false; resetFlow(); });
    modal.addEventListener('modal:open', (event) => {
      directCampaignEntry = event.detail.campaign === 'voices-heard';
      showStep(directCampaignEntry ? 9 : 1);
    });

    // True when the current step has everything NEXT needs (the same rules the NEXT button checks).
    function currentStepIsComplete() {
      if (currentStep === 2) return Boolean(nameInput.value.trim());
      if (currentStep === 3) return Boolean(selectedRole());
      if (currentStep === 5) return hasResponse() && Boolean(responseTitleInput.value.trim());
      if (currentStep === 6) return websiteIsValid() && socialIsValid();
      return true;
    }

    // With the keyboard covering BACK / NEXT, Return on a one-line field moves on, but only when
    // the step is complete. On an incomplete step Return stays quiet (no warning); only tapping
    // NEXT explains what is missing.
    form.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      const field = event.target;
      if (!field.matches || !field.matches('input.amass-flow__field') || currentStep === 7) return;
      const next = field.closest('.amass-flow__step')?.querySelector('[data-amass-next]');
      if (!next) return;
      event.preventDefault();
      if (currentStepIsComplete()) next.click();
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (currentStep !== 7 || isSubmitting) return;
      const issues = submissionIssues();
      if (issues.length) {
        showSubmissionError('Please fix the highlighted items, then submit again.', issues);
        return;
      }

      const hasAudio = Boolean(audioBlob && audioBlob.size > 0 && recordedSeconds >= 1);
      const hasWritten = Boolean(whyInput.value.trim());

      const payload = {
        name: nameInput.value.trim(),
        role: selectedRole(),
        focus_areas: selectedFocusButtons().map((button) => button.dataset.value),
        focus_other: focusOtherInput.hidden ? null : focusOtherInput.value.trim() || null,
        response_type: hasAudio ? 'audio' : hasWritten ? 'written' : null,
        response_title: responseTitleInput.value.trim(),
        why_detail: hasAudio ? null : whyInput.value.trim() || null,
        audio_path: null,
        audio_duration: hasAudio ? recordedSeconds : null,
        photo_path: null,
        website_title: null,
        website: websiteIsValid() ? normalizedWebsite() : null,
        social_platform: platformInput.value || null,
        social_handle: handleInput.value.trim() || null,
      };

      if (!payload.name || !roleConfig[payload.role] || !socialIsValid() || !websiteIsValid()) return;

      errorEl.hidden = true;
      isSubmitting = true;
      submitButton.disabled = true;
      const submittedVersion = flowVersion;

      try {
        if (!window.tenGrandSupabase) throw new Error('Supabase client unavailable');

        if (window.tenGrandVoiceSecurity?.enabled) {
          if (!window.tenGrandSecureVoiceSubmit) throw new Error('Protected submission service unavailable.');
          await window.tenGrandSecureVoiceSubmit(payload, audioBlob, photoBlob);
          if (submittedVersion !== flowVersion) return;
          showStep(8);
          return;
        }

        if (hasAudio) {
          const extension = audioFileExtension(audioBlob.type);
          const fileName = `${crypto.randomUUID()}.${extension}`;
          const { data: uploadData, error: uploadError } = await window.tenGrandSupabase.storage
            .from('voices-heard-audio')
            .upload(fileName, audioBlob, { contentType: audioBlob.type || 'application/octet-stream' });
          if (uploadError) {
            console.error('Ten Grand voice audio upload failed', uploadError);
            throw uploadError;
          }
          payload.audio_path = uploadData.path;
          payload.audio_peaks = await extractAudioPeaks(audioBlob, WAVEFORM_PEAK_COUNT);
        }

        if (photoBlob) {
          const fileName = `${crypto.randomUUID()}.jpg`;
          const { data: photoUploadData, error: photoUploadError } = await window.tenGrandSupabase.storage
            .from('voices-heard-photos')
            .upload(fileName, photoBlob, { contentType: 'image/jpeg' });
          if (photoUploadError) {
            console.error('Ten Grand voice photo upload failed', photoUploadError);
            throw photoUploadError;
          }
          payload.photo_path = photoUploadData.path;
        }

        let { data, error, status, statusText } = await window.tenGrandSupabase
          .from('voices_heard')
          .insert(payload);

        // audio_peaks is a newer column added by a separate SQL
        // migration -- if it hasn't been run yet, retry once without
        // that field rather than losing the whole submission over a
        // waveform that can't be drawn yet anyway.
        if (error && 'audio_peaks' in payload && /audio_peaks/.test(error.message || '')) {
          const { audio_peaks, ...payloadWithoutPeaks } = payload;
          ({ data, error, status, statusText } = await window.tenGrandSupabase
            .from('voices_heard')
            .insert(payloadWithoutPeaks));
        }

        if (error) console.error('Ten Grand Supabase insert response', { data, error, status, statusText });

        if (error) throw error;

        if (submittedVersion !== flowVersion) return;
        showStep(8);
      } catch (error) {
        console.error('Ten Grand voice submission failed', error);
        if (submittedVersion === flowVersion) {
          describeSubmissionFailure(error);
        }
      } finally {
        isSubmitting = false;
        submitButton.disabled = false;
      }
    });

    resetFlow();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initAmassModalOpenClose();
    initAmassSubmission();
  });
})();
