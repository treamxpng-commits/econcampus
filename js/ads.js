(function (root) {
  'use strict';

  var AD_UNITS = {
    native: {
      id: 'native',
      label: 'Native Banner',
      key: '4b4887b62190ec8f9df2b2594970e875',
      src: 'https://bauval.org/21/4b4887b62190ec8f9df2b2594970e875',
      containerId: 'container-4b4887b62190ec8f9df2b2594970e875',
      format: 'native',
      width: null,
      height: null,
      minHeight: 140
    },
    banner300x250: {
      id: 'banner300x250',
      label: '300×250 Banner',
      key: '56981462fc5b1e5dfbb36b4ba2265e7d',
      src: 'https://bauval.org/22/56981462fc5b1e5dfbb36b4ba2265e7d',
      format: 'iframe',
      width: 300,
      height: 250,
      minHeight: 250
    },
    banner320x50: {
      id: 'banner320x50',
      label: '320×50 Banner',
      key: '0d00b1ece31211c526aefc498fa2b66c',
      src: 'https://bauval.org/22/0d00b1ece31211c526aefc498fa2b66c',
      format: 'iframe',
      width: 320,
      height: 50,
      minHeight: 50
    },
    banner728x90: {
      id: 'banner728x90',
      label: '728×90 Banner',
      key: '3f75dfa1044487a0d72edafc6538d82c',
      src: 'https://bauval.org/22/3f75dfa1044487a0d72edafc6538d82c',
      format: 'iframe',
      width: 728,
      height: 90,
      minHeight: 90
    }
  };

  var BLOCKED_SECTIONS = ['recording'];

  var ELIGIBLE_PAGES = [
    { id: 'home', label: 'Home' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'lessons', label: 'All Lessons' },
    { id: 'reading-books', label: 'Reading Books' },
    { id: 'lesson-papers', label: 'Lesson Papers' },
    { id: 'short-notes', label: 'Short Notes' },
    { id: 'mcq-answers', label: 'MCQ & Answers' },
    { id: 'memory-book', label: 'Memory Book' },
    { id: 'syllabus', label: 'Full Syllabus (PDF)' },
    { id: 'past-papers', label: 'Past Papers' },
    { id: 'marking-schemes', label: 'Marking Schemes' },
    { id: 'province-papers', label: 'Province Papers' },
    { id: 'gov-questions-answers', label: 'Gov Q & A' },
    { id: 'term-exam-questions-answers', label: 'Term Exam Q & A' }
  ];

  var PLACEMENT_META = [
    { id: 'homeTop', label: 'Home — Below Navigation', desc: '728×90 (desktop), Native (tablet), 320×50 (mobile)' },
    { id: 'homeNative', label: 'Home — Between Sections (Native)', desc: 'Native Banner between Study Library & Exam Marks' },
    { id: 'homeMid300', label: 'Home — Learning Section (300×250)', desc: '300×250 (desktop/tablet) or Native (mobile)' },
    { id: 'materialsIntro', label: 'Learning Materials — After Intro', desc: 'Native Banner after page introduction' },
    { id: 'materialsMid', label: 'Learning Materials — Bottom', desc: '300×250 away from download buttons' },
    { id: 'papersTop', label: 'PDF & Past Papers — Above Info', desc: 'Native Banner above PDF / paper details' },
    { id: 'papersBottom', label: 'PDF & Past Papers — After Details', desc: '300×250 after paper details' },
    { id: 'sidebar300', label: 'Desktop Sidebar (300×250)', desc: 'Shown only on wide desktop (≥1280px)' }
  ];

  function createDefaultSettings() {
    var pages = {};
    ELIGIBLE_PAGES.forEach(function (p) {
      pages[p.id] = true;
    });
    return {
      enabled: true,
      formats: {
        native: true,
        banner300x250: true,
        banner320x50: true,
        banner728x90: true
      },
      devices: {
        desktop: true,
        tablet: true,
        mobile: true
      },
      placements: {
        homeTop: true,
        homeNative: true,
        homeMid300: true,
        materialsIntro: true,
        materialsMid: true,
        papersTop: true,
        papersBottom: true,
        sidebar300: true
      },
      pages: pages
    };
  }

  var DEFAULT_AD_SETTINGS = createDefaultSettings();

  function sanitizeAdSettings(raw) {
    var base = createDefaultSettings();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return base;
    }

    if (typeof raw.enabled === 'boolean') {
      base.enabled = raw.enabled;
    }

    if (raw.formats && typeof raw.formats === 'object') {
      Object.keys(base.formats).forEach(function (k) {
        if (typeof raw.formats[k] === 'boolean') {
          base.formats[k] = raw.formats[k];
        }
      });
    }

    if (raw.devices && typeof raw.devices === 'object') {
      Object.keys(base.devices).forEach(function (k) {
        if (typeof raw.devices[k] === 'boolean') {
          base.devices[k] = raw.devices[k];
        }
      });
    }

    if (raw.placements && typeof raw.placements === 'object') {
      Object.keys(base.placements).forEach(function (k) {
        if (typeof raw.placements[k] === 'boolean') {
          base.placements[k] = raw.placements[k];
        }
      });
    }

    if (raw.pages && typeof raw.pages === 'object') {
      Object.keys(base.pages).forEach(function (k) {
        if (typeof raw.pages[k] === 'boolean') {
          base.pages[k] = raw.pages[k];
        }
      });
    }

    // Hard security/UX invariant: never allow ads on blocked sensitive pages
    BLOCKED_SECTIONS.forEach(function (blocked) {
      delete base.pages[blocked];
    });

    return base;
  }

  function escapeAttr(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getDeviceTier(viewportWidth) {
    var w = Number(viewportWidth) || 0;
    if (w < 768) return 'mobile';
    if (w < 1024) return 'tablet';
    return 'desktop';
  }

  function isSectionBlocked(pageSection) {
    return BLOCKED_SECTIONS.indexOf(String(pageSection || '')) !== -1;
  }

  function shouldShowPlacement(settings, placementId, pageSection, viewportWidth) {
    var cfg = sanitizeAdSettings(settings);
    if (!cfg.enabled) return false;
    if (!pageSection || isSectionBlocked(pageSection)) return false;
    if (!Object.prototype.hasOwnProperty.call(cfg.pages, pageSection) || !cfg.pages[pageSection]) {
      return false;
    }
    if (!Object.prototype.hasOwnProperty.call(cfg.placements, placementId) || !cfg.placements[placementId]) {
      return false;
    }
    var tier = getDeviceTier(viewportWidth);
    if (!cfg.devices[tier]) return false;
    if (placementId === 'sidebar300') {
      return pageSection !== 'home' && Number(viewportWidth) >= 1280;
    }
    return true;
  }

  function resolveResponsiveFormat(placementId, viewportWidth, settings) {
    var cfg = sanitizeAdSettings(settings);
    var tier = getDeviceTier(viewportWidth);
    var w = Number(viewportWidth) || 0;

    function pick(order) {
      for (var i = 0; i < order.length; i++) {
        var key = order[i];
        if (cfg.formats[key]) return key;
      }
      return null;
    }

    switch (placementId) {
      case 'homeTop':
        if (tier === 'desktop') return pick(['banner728x90']);
        if (tier === 'tablet') return pick(['native', 'banner300x250']);
        return pick(['banner320x50']);
      case 'homeNative':
      case 'materialsIntro':
      case 'papersTop':
        return pick(['native']);
      case 'homeMid300':
      case 'materialsMid':
      case 'papersBottom':
        if (tier === 'mobile') return pick(['native', 'banner320x50']);
        return pick(['banner300x250', 'native']);
      case 'sidebar300':
        if (w < 1280) return null;
        return pick(['banner300x250']);
      default:
        return null;
    }
  }

  function buildBannerSrcdoc(unitKey) {
    var unit = AD_UNITS[unitKey];
    if (!unit || unit.format !== 'iframe') return '';
    return (
      '<!DOCTYPE html>' +
      '<html lang="en">' +
      '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark">' +
      '<style>:root{color-scheme:dark;}html,body{margin:0;padding:0;overflow:hidden;background:transparent;display:flex;align-items:center;justify-content:center;width:100%;height:100%;}</style>' +
      '</head><body>' +
      '<script>' +
      'atOptions = {' +
        "'key' : '" + unit.key + "'," +
        "'format' : 'iframe'," +
        "'height' : " + unit.height + ',' +
        "'width' : " + unit.width + ',' +
        "'params' : {}" +
      '};' +
      '</script>' +
      '<script data-cfasync="false" src="' + unit.src + '"></script>' +
      '</body></html>'
    );
  }

  function buildNativeSrcdoc() {
    var unit = AD_UNITS.native;
    return (
      '<!DOCTYPE html>' +
      '<html lang="en">' +
      '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark">' +
      '<style>:root{color-scheme:dark;}html,body{margin:0;padding:0;background:transparent;color:#cbd5e1;font-family:system-ui,-apple-system,sans-serif;overflow-x:hidden;}#' + unit.containerId + '{width:100%;}</style>' +
      '</head><body>' +
      '<script async fetchpriority="high" data-cfasync="false" src="' + unit.src + '"></script>' +
      '<div id="' + unit.containerId + '"></div>' +
      '</body></html>'
    );
  }

  function renderSlotShell(unitKey, slotId, placementId, opts) {
    var unit = AD_UNITS[unitKey];
    if (!unit) return '';
    var options = opts || {};
    var extraClass = options.className ? ' ' + options.className : '';
    var lazyFlag = options.lazy ? '1' : '0';
    var dimAttrs = unit.width && unit.height
      ? ' data-ad-width="' + unit.width + '" data-ad-height="' + unit.height + '"'
      : ' data-ad-min-height="' + unit.minHeight + '"';
    var boxStyleClass = 'econ-ad-frame-wrap econ-ad-unit-' + unit.id;

    return (
      '<aside class="econ-ad-slot econ-ad-placement-' + escapeAttr(placementId || unit.id) + extraClass + '"' +
        ' data-econ-ad-slot="' + escapeAttr(slotId) + '"' +
        ' data-econ-ad-unit="' + escapeAttr(unit.id) + '"' +
        ' data-econ-ad-placement="' + escapeAttr(placementId || unit.id) + '"' +
        ' data-econ-ad-lazy="' + lazyFlag + '"' +
        dimAttrs +
        ' aria-label="Advertisement">' +
        '<div class="econ-ad-label" aria-hidden="true">Advertisement</div>' +
        '<div class="' + boxStyleClass + '" data-econ-ad-mount="1"></div>' +
      '</aside>'
    );
  }

  // Reusable ad components
  function NativeAd(slotId, opts) {
    return renderSlotShell('native', slotId || 'native-ad', (opts && opts.placementId) || 'native', opts);
  }

  function Banner300x250(slotId, opts) {
    return renderSlotShell('banner300x250', slotId || 'banner-300x250', (opts && opts.placementId) || 'banner300x250', opts);
  }

  function Banner320x50(slotId, opts) {
    return renderSlotShell('banner320x50', slotId || 'banner-320x50', (opts && opts.placementId) || 'banner320x50', opts);
  }

  function Banner728x90(slotId, opts) {
    return renderSlotShell('banner728x90', slotId || 'banner-728x90', (opts && opts.placementId) || 'banner728x90', opts);
  }

  function ResponsiveAd(placementId, pageSection, settings, viewportWidth, opts) {
    if (!shouldShowPlacement(settings, placementId, pageSection, viewportWidth)) {
      return '';
    }
    var unitKey = resolveResponsiveFormat(placementId, viewportWidth, settings);
    if (!unitKey) return '';
    var slotOpts = Object.assign({}, opts, { placementId: placementId });
    var slotId = placementId + '-' + pageSection + '-' + unitKey;
    switch (unitKey) {
      case 'native':
        return NativeAd(slotId, slotOpts);
      case 'banner300x250':
        return Banner300x250(slotId, slotOpts);
      case 'banner320x50':
        return Banner320x50(slotId, slotOpts);
      case 'banner728x90':
        return Banner728x90(slotId, slotOpts);
      default:
        return '';
    }
  }

  // Browser-only hydration state (safe when imported in Node tests)
  var nativeParentScriptInjected = false;
  var activeObserver = null;

  function mountSlotElement(slotEl) {
    if (!slotEl || slotEl.getAttribute('data-econ-ad-mounted') === '1') return;
    var mountTarget = slotEl.querySelector('[data-econ-ad-mount]');
    if (!mountTarget) return;

    var unitKey = slotEl.getAttribute('data-econ-ad-unit');
    var unit = AD_UNITS[unitKey];
    if (!unit) return;

    slotEl.setAttribute('data-econ-ad-mounted', '1');
    mountTarget.innerHTML = '';

    try {
      if (unit.format === 'iframe') {
        var iframe = document.createElement('iframe');
        iframe.className = 'econ-ad-iframe econ-ad-iframe-' + unit.id;
        iframe.title = 'Advertisement — ' + unit.label;
        iframe.width = String(unit.width);
        iframe.height = String(unit.height);
        iframe.setAttribute('scrolling', 'no');
        iframe.setAttribute('frameborder', '0');
        iframe.setAttribute('loading', slotEl.getAttribute('data-econ-ad-lazy') === '1' ? 'lazy' : 'eager');
        iframe.setAttribute(
          'sandbox',
          'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms'
        );
        iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
        iframe.srcdoc = buildBannerSrcdoc(unit.id);
        iframe.onerror = function () {
          slotEl.classList.add('is-ad-failed');
        };
        mountTarget.appendChild(iframe);
        return;
      }

      // Native Banner: inject exact unmodified script+container once on the main document,
      // and use an isolated iframe for additional or re-mounted SPA slots to prevent duplicate IDs.
      var existingParentContainer = document.getElementById(unit.containerId);
      if (!nativeParentScriptInjected && !existingParentContainer) {
        nativeParentScriptInjected = true;
        var container = document.createElement('div');
        container.id = unit.containerId;
        mountTarget.appendChild(container);

        var script = document.createElement('script');
        script.async = true;
        script.setAttribute('fetchpriority', 'high');
        script.setAttribute('data-cfasync', 'false');
        script.setAttribute('data-econ-ad-script', 'native');
        script.src = unit.src;
        script.onerror = function () {
          slotEl.classList.add('is-ad-failed');
        };
        mountTarget.appendChild(script);
        return;
      }

      var nativeIframe = document.createElement('iframe');
      nativeIframe.className = 'econ-ad-iframe econ-ad-iframe-native';
      nativeIframe.title = 'Advertisement — Native Banner';
      nativeIframe.setAttribute('scrolling', 'no');
      nativeIframe.setAttribute('frameborder', '0');
      nativeIframe.setAttribute('loading', slotEl.getAttribute('data-econ-ad-lazy') === '1' ? 'lazy' : 'eager');
      nativeIframe.setAttribute(
        'sandbox',
        'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms'
      );
      nativeIframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
      nativeIframe.srcdoc = buildNativeSrcdoc();
      nativeIframe.onerror = function () {
        slotEl.classList.add('is-ad-failed');
      };
      mountTarget.appendChild(nativeIframe);
    } catch (_err) {
      slotEl.classList.add('is-ad-failed');
    }
  }

  function hydrateAds(rootEl, activeSection) {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    if (activeObserver) {
      activeObserver.disconnect();
      activeObserver = null;
    }
    if (!activeSection || isSectionBlocked(activeSection)) return;

    var scope = rootEl || document;
    var slots = Array.prototype.slice.call(scope.querySelectorAll('.econ-ad-slot[data-econ-ad-unit]'));
    if (!slots.length) return;

    var lazySlots = [];
    slots.forEach(function (slotEl) {
      if (slotEl.getAttribute('data-econ-ad-mounted') === '1') return;
      if (slotEl.getAttribute('data-econ-ad-lazy') === '1' && typeof window.IntersectionObserver === 'function') {
        lazySlots.push(slotEl);
      } else {
        mountSlotElement(slotEl);
      }
    });

    if (lazySlots.length > 0) {
      activeObserver = new window.IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              mountSlotElement(entry.target);
              activeObserver.unobserve(entry.target);
            }
          });
        },
        { rootMargin: '250px 0px', threshold: 0.01 }
      );
      lazySlots.forEach(function (slotEl) {
        activeObserver.observe(slotEl);
      });
    }
  }

  var api = {
    AD_UNITS: AD_UNITS,
    BLOCKED_SECTIONS: BLOCKED_SECTIONS,
    ELIGIBLE_PAGES: ELIGIBLE_PAGES,
    PLACEMENT_META: PLACEMENT_META,
    DEFAULT_AD_SETTINGS: DEFAULT_AD_SETTINGS,
    createDefaultSettings: createDefaultSettings,
    sanitizeAdSettings: sanitizeAdSettings,
    getDeviceTier: getDeviceTier,
    isSectionBlocked: isSectionBlocked,
    shouldShowPlacement: shouldShowPlacement,
    resolveResponsiveFormat: resolveResponsiveFormat,
    buildBannerSrcdoc: buildBannerSrcdoc,
    buildNativeSrcdoc: buildNativeSrcdoc,
    NativeAd: NativeAd,
    Banner300x250: Banner300x250,
    Banner320x50: Banner320x50,
    Banner728x90: Banner728x90,
    ResponsiveAd: ResponsiveAd,
    hydrateAds: hydrateAds
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.ECON_ADS = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
