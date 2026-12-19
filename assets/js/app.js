/* ==========================================================================
   DevShehan Portfolio — JSON-Driven Rendering Engine
   Pure vanilla JS (zero build step) • Loads everything from data/portfolio.json
   ========================================================================== */

(() => {
  'use strict';

  const DATA_URL = './data/portfolio.json';
  const PLACEHOLDER_IMG = 'images/placeholder.png';

  const state = {
    data: null,
    activeCategory: 'all',
    searchQuery: '',
    typingTimer: null,
    activeGallery: null,
    slideIndex: 0,
    particlesRaf: null
  };

  /* ---------------- Utilities ---------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function safeUrl(url) {
    if (!url) return '#';
    const trimmed = String(url).trim();
    if (/^(https?:\/\/|mailto:|tel:|#|\.?\/|images\/|files\/|data\/)/i.test(trimmed)) {
      return trimmed;
    }
    return '#';
  }

  function icon(name) {
    return `<i data-lucide="${esc(name)}" aria-hidden="true"></i>`;
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  function toneClass(tone) {
    const allowed = new Set(['cyan', 'blue', 'violet', 'emerald', 'amber', 'pink', 'danger', 'slate', 'success', 'info', 'pending']);
    return `tone-${allowed.has(tone) ? tone : 'cyan'}`;
  }

  /* ---------------- Light-dismiss fallback for <dialog closedby="any"> ---------------- */
  function setupDialogFallbacks() {
    const dialogs = $$('dialog');
    for (const dialog of dialogs) {
      dialog.addEventListener('close', () => {
        dialog.returnValue = '';
      });
    }

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dialog of $$('dialog[closedby="any"]')) {
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => {
          pressedOutside = outside(e, dialog);
        });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e, dialog)) dialog.close();
        });
      }
    }

    document.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-close-dialog]');
      if (closeBtn) {
        const target = document.getElementById(closeBtn.dataset.closeDialog);
        if (target && target.open) target.close();
      }
    });
  }

  function openDialog(id) {
    const dlg = document.getElementById(id);
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
      dlg.showModal();
    }
  }

  /* ---------------- Theme & Meta Sync ---------------- */
  function applyMetaAndTheme(data) {
    const { meta = {}, theme = {}, brand = {} } = data;
    if (meta.language) document.documentElement.lang = meta.language;
    if (meta.title) document.title = meta.title;

    const setMeta = (selector, content) => {
      const el = $(selector);
      if (el && content) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', meta.description);
    setMeta('meta[name="keywords"]', meta.keywords);
    setMeta('meta[name="author"]', meta.author);
    setMeta('meta[property="og:title"]', meta.title);
    setMeta('meta[property="og:description"]', meta.description);
    setMeta('meta[property="og:url"]', meta.siteUrl);
    setMeta('meta[property="og:image"]', meta.ogImage || PLACEHOLDER_IMG);

    if (meta.favicon) {
      const fav = $('#site-favicon');
      if (fav) fav.setAttribute('href', safeUrl(meta.favicon));
    }

    const rootStyle = document.documentElement.style;
    if (theme.bg) rootStyle.setProperty('--bg', theme.bg);
    if (theme.surface) rootStyle.setProperty('--surface-solid', theme.surface);
    if (theme.accentCyan) rootStyle.setProperty('--accent-cyan', theme.accentCyan);
    if (theme.accentBlue) rootStyle.setProperty('--accent-blue', theme.accentBlue);
    if (theme.accentViolet) rootStyle.setProperty('--accent-violet', theme.accentViolet);
    if (theme.accentEmerald) rootStyle.setProperty('--accent-emerald', theme.accentEmerald);

    const logo = $('#brand-logo');
    if (logo) {
      logo.src = safeUrl(brand.logo || PLACEHOLDER_IMG);
      logo.alt = brand.logoAlt || brand.name || 'Profile avatar';
      logo.onerror = () => {
        logo.onerror = null;
        logo.src = PLACEHOLDER_IMG;
      };
    }
    const nameEl = $('#brand-name');
    if (nameEl) nameEl.textContent = brand.name || 'Portfolio';
    const subEl = $('#brand-sub');
    if (subEl) subEl.textContent = brand.subtitle || 'PORTFOLIO';
    const drawerName = $('#drawer-brand-name');
    if (drawerName) drawerName.textContent = brand.name || 'Portfolio';
  }

  /* ---------------- Navigation ---------------- */
  function isSectionEnabled(data, key) {
    if (!key || key === 'home') return true;
    const section = data[key];
    return Boolean(section && section.enabled !== false);
  }

  function renderNavigation(data) {
    const navItems = (data.navigation || []).filter((item) => isSectionEnabled(data, item.sectionKey));
    const desktopNav = $('#desktop-nav');
    const mobileNav = $('#mobile-nav');

    if (desktopNav) {
      desktopNav.innerHTML = navItems
        .map((item) => `<a href="${esc(safeUrl(item.href))}" class="nav-link">${esc(item.label)}</a>`)
        .join('');
    }
    if (mobileNav) {
      mobileNav.innerHTML = navItems
        .map((item) => `<a href="${esc(safeUrl(item.href))}" class="mobile-nav-link">${esc(item.label)}</a>`)
        .join('');
    }

    const cvBtn = $('#header-cv-btn');
    const drawerCvBtn = $('#drawer-cv-btn');
    const hasCv = Array.isArray(data.cvVersions) && data.cvVersions.length > 0;
    if (cvBtn) cvBtn.hidden = !hasCv;
    if (drawerCvBtn) drawerCvBtn.hidden = !hasCv;
  }

  /* ---------------- Section Builders ---------------- */
  function buildHero(hero) {
    if (!hero) return '';
    const rolesHtml = (hero.roles || [])
      .map((r, i) => `${i > 0 ? '<span class="role-sep" aria-hidden="true">•</span>' : ''}<span>${esc(r)}</span>`)
      .join('');

    const socialsHtml = (hero.socials || [])
      .map((s) => {
        const attrs = s.external ? 'target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${esc(safeUrl(s.url))}" ${attrs} class="social-btn" aria-label="${esc(s.label)}" title="${esc(s.label)}">${icon(s.icon)}</a>`;
      })
      .join('');

    const term = hero.terminal || {};
    const fieldsHtml = (term.fields || [])
      .map((f, idx, arr) => {
        const comma = idx < arr.length - 1 ? ',' : '';
        if (f.type === 'array' && Array.isArray(f.value)) {
          const cls = `term-arr-${esc(f.tone || 'cyan')}`;
          const items = f.value.map((v) => `<span class="${cls}">'${esc(v)}'</span>`).join(', ');
          return `<div>${esc(f.key)}: [${items}]${comma}</div>`;
        }
        return `<div>${esc(f.key)}: <span class="term-str">'${esc(f.value)}'</span>${comma}</div>`;
      })
      .join('');

    const tagsHtml = (term.tags || []).map((t) => `<span class="term-tag">${esc(t)}</span>`).join('');

    return `
      <section id="home" class="hero-section">
        <div class="container hero-grid">
          <div class="hero-copy">
            ${hero.badge ? `
              <div class="availability-pill">
                ${hero.badgeActive !== false ? '<span class="pulse-dot" aria-hidden="true"></span>' : ''}
                <span>${esc(hero.badge)}</span>
              </div>` : ''}

            <h1 class="hero-title">
              ${esc(hero.greeting)}<br />
              <span class="gradient-text">${esc(hero.name)}</span>
            </h1>

            <div class="hero-roles">${rolesHtml}</div>
            <p class="hero-summary">${esc(hero.summary)}</p>

            <div class="hero-cta-row">
              ${hero.primaryCta ? `
                <a href="${esc(safeUrl(hero.primaryCta.href))}" class="btn btn-primary">
                  <span>${esc(hero.primaryCta.label)}</span>
                  ${hero.primaryCta.icon ? icon(hero.primaryCta.icon) : ''}
                </a>` : ''}
              ${hero.secondaryCta ? `
                <a href="${esc(safeUrl(hero.secondaryCta.href))}" class="btn btn-outline">
                  ${hero.secondaryCta.icon ? icon(hero.secondaryCta.icon) : ''}
                  <span>${esc(hero.secondaryCta.label)}</span>
                </a>` : ''}
              ${hero.showCvButton && state.data.cvVersions?.length ? `
                <button type="button" class="btn btn-ghost" data-open-cv>
                  ${icon('file-text')}
                  <span>${esc(hero.cvButtonLabel || 'Download CV')}</span>
                </button>` : ''}
            </div>

            ${socialsHtml ? `
              <div class="hero-socials">
                <span class="socials-label">Connect</span>
                ${socialsHtml}
              </div>` : ''}
          </div>

          <div class="surface-card terminal-card card-interactive">
            <div class="terminal-bar">
              <div class="term-dots" aria-hidden="true">
                <span class="term-dot red"></span>
                <span class="term-dot yellow"></span>
                <span class="term-dot green"></span>
              </div>
              <span class="term-host">${esc(term.host || 'dev@workstation:~')}</span>
              ${icon('terminal')}
            </div>
            <div class="terminal-body">
              <p class="term-comment">${esc(term.comment || '// Ready')}</p>
              <div><span class="term-kw">const</span> <span class="term-var">${esc(term.objectName || 'developer')}</span> = {</div>
              <div class="term-fields">${fieldsHtml}</div>
              <div>};</div>
              <div>
                <span class="term-prompt">${esc(term.prompt || '$')}</span>
                <span id="term-typing"></span><span class="term-cursor" aria-hidden="true"></span>
              </div>
              ${tagsHtml ? `<div class="term-tags">${tagsHtml}</div>` : ''}
            </div>
          </div>
        </div>
      </section>`;
  }

  function buildAbout(about) {
    if (!about || about.enabled === false) return '';
    const paragraphs = (about.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join('');
    const specs = (about.specializations || [])
      .map((s) => `<span class="spec-chip ${toneClass(s.tone)}">${icon(s.icon)}<span>${esc(s.label)}</span></span>`)
      .join('');
    const stats = (about.highlights || [])
      .map((h) => `
        <div class="surface-card stat-card card-interactive ${toneClass(h.tone)}">
          <div class="stat-metric">${esc(h.metric)}</div>
          <div>
            <div class="stat-title">${esc(h.title)}</div>
            <div class="stat-sub">${esc(h.subtitle)}</div>
          </div>
        </div>`)
      .join('');

    return `
      <section id="about" class="section reveal">
        <div class="container">
          <div class="section-header align-left">
            <span class="eyebrow">${esc(about.eyebrow)}</span>
            <h2 class="section-title">${esc(about.title)}</h2>
          </div>
          <div class="about-grid">
            <div class="surface-card about-main">
              <h3>${esc(about.headline)}</h3>
              ${paragraphs}
              ${specs ? `
                <div>
                  <div class="tool-subhead" style="margin:0 0 0.65rem">${esc(about.specializationsLabel || 'Specializations')}</div>
                  <div class="chip-group">${specs}</div>
                </div>` : ''}
            </div>
            <div class="highlights-grid">${stats}</div>
          </div>
        </div>
      </section>`;
  }

  function buildProjectsSection(sec) {
    if (!sec || sec.enabled === false) return '';
    const categories = sec.categories || [{ id: 'all', label: 'All' }];
    const pills = categories
      .map((c) => `
        <button type="button" class="filter-btn ${c.id === state.activeCategory ? 'active' : ''}" data-filter="${esc(c.id)}">
          ${esc(c.label)}
        </button>`)
      .join('');

    return `
      <section id="projects" class="section reveal">
        <div class="container">
          <div class="section-header">
            <span class="eyebrow">${esc(sec.eyebrow)}</span>
            <h2 class="section-title">${esc(sec.title)}</h2>
            ${sec.subtitle ? `<p class="section-subtitle">${esc(sec.subtitle)}</p>` : ''}
          </div>

          <div class="project-toolbar">
            <div class="filter-pills" role="group" aria-label="Filter projects by category">
              ${pills}
            </div>
            ${sec.enableSearch !== false ? `
              <div class="search-box">
                ${icon('search')}
                <input type="search" id="project-search" placeholder="Search projects or tech..." aria-label="Search projects" value="${esc(state.searchQuery)}" />
              </div>` : ''}
          </div>

          <div class="projects-grid" id="projects-grid"></div>
        </div>
      </section>`;
  }

  function renderProjectCards() {
    const grid = $('#projects-grid');
    const sec = state.data?.projectsSection;
    if (!grid || !sec) return;

    const query = state.searchQuery.trim().toLowerCase();
    const filtered = (sec.items || []).filter((p) => {
      const catMatch = state.activeCategory === 'all' || p.category === state.activeCategory;
      if (!catMatch) return false;
      if (!query) return true;
      const haystack = [p.title, p.subtitle, p.summary, p.year, ...(p.tech || [])].join(' ').toLowerCase();
      return haystack.includes(query);
    });

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="surface-card empty-state">
          <p>No projects match your filter. Try clearing the search or choosing "All Projects".</p>
        </div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((p) => {
        const visibleTech = (p.tech || []).slice(0, 4);
        const extraCount = (p.tech || []).length - visibleTech.length;
        const primaryLink = (p.links || [])[0];
        return `
          <article class="surface-card project-card card-interactive">
            <div class="project-media">
              <img
                src="${esc(safeUrl(p.image || PLACEHOLDER_IMG))}"
                alt="${esc(p.imageAlt || p.title)}"
                loading="lazy"
                onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'"
              />
              <div class="project-media-badges">
                ${p.status ? `<span class="badge ${toneClass(p.statusTone)}">${esc(p.status)}</span>` : '<span></span>'}
                ${p.year ? `<span class="project-year">${esc(p.year)}</span>` : ''}
              </div>
            </div>
            <div class="project-body">
              <div>
                <h3 class="project-title">${esc(p.title)}</h3>
                ${p.subtitle ? `<div class="project-sub">${esc(p.subtitle)}</div>` : ''}
              </div>
              <p class="project-summary">${esc(p.summary)}</p>
              <div class="tag-row">
                ${visibleTech.map((t) => `<span class="tag-pill">${esc(t)}</span>`).join('')}
                ${extraCount > 0 ? `<span class="tag-pill">+${extraCount}</span>` : ''}
              </div>
              <div class="project-actions">
                <button type="button" class="btn btn-outline btn-sm" data-open-project="${esc(p.id)}">
                  ${icon('layers')}
                  <span>Details</span>
                </button>
                ${primaryLink ? `
                  <a href="${esc(safeUrl(primaryLink.url))}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">
                    ${icon(primaryLink.icon || 'external-link')}
                    <span>${esc(primaryLink.label)}</span>
                  </a>` : ''}
              </div>
            </div>
          </article>`;
      })
      .join('');

    refreshIcons();
  }

  function buildSkills(sec) {
    if (!sec || sec.enabled === false) return '';
    const groups = (sec.groups || [])
      .map((g) => `
        <div class="surface-card skill-card ${g.wide ? 'is-wide' : ''} ${toneClass(g.tone)}">
          <div class="skill-head">
            <div class="skill-icon">${icon(g.icon)}</div>
            <h3>${esc(g.title)}</h3>
          </div>
          <div class="chip-group">
            ${(g.skills || []).map((s) => `<span class="skill-chip">${esc(s)}</span>`).join('')}
          </div>
        </div>`)
      .join('');

    const eco = (sec.ecosystem || [])
      .map((e) => `
        <div class="eco-item ${toneClass(e.tone)}">
          <div class="eco-label">${esc(e.label)}</div>
          <div class="eco-flow">${esc(e.flow)}</div>
        </div>`)
      .join('');

    return `
      <section id="skills" class="section reveal">
        <div class="container">
          <div class="section-header">
            <span class="eyebrow">${esc(sec.eyebrow)}</span>
            <h2 class="section-title">${esc(sec.title)}</h2>
            ${sec.subtitle ? `<p class="section-subtitle">${esc(sec.subtitle)}</p>` : ''}
          </div>
          <div class="skills-grid">${groups}</div>
          ${eco ? `
            <div class="surface-card ecosystem-panel">
              <h3 class="ecosystem-title">${esc(sec.ecosystemTitle || 'Technology Ecosystem')}</h3>
              <div class="ecosystem-grid">${eco}</div>
            </div>` : ''}
        </div>
      </section>`;
  }

  function buildExperience(sec) {
    if (!sec || sec.enabled === false) return '';
    const items = (sec.items || [])
      .map((item) => `
        <div class="timeline-item ${toneClass(item.tone)}">
          <span class="timeline-dot" aria-hidden="true"></span>
          <div class="surface-card timeline-card card-interactive">
            <span class="badge ${toneClass(item.tone)}">${esc(item.period)}</span>
            <h3 class="timeline-role">${esc(item.role)}</h3>
            <div class="timeline-company">${esc(item.company)}</div>
            <div class="timeline-location">${icon('map-pin')}<span>${esc(item.location)}</span></div>
            <p class="timeline-summary">${esc(item.summary)}</p>
          </div>
        </div>`)
      .join('');

    return `
      <section id="experience" class="section reveal">
        <div class="container">
          <div class="section-header">
            <span class="eyebrow">${esc(sec.eyebrow)}</span>
            <h2 class="section-title">${esc(sec.title)}</h2>
            ${sec.subtitle ? `<p class="section-subtitle">${esc(sec.subtitle)}</p>` : ''}
          </div>
          <div class="timeline">${items}</div>
        </div>
      </section>`;
  }

  function buildEducation(sec) {
    if (!sec || sec.enabled === false) return '';
    const cards = (sec.items || [])
      .map((item) => `
        <button type="button" class="surface-card edu-card card-interactive" data-open-edu="${esc(item.id)}">
          <div class="edu-card-top">
            <span class="badge ${toneClass(item.badgeTone)}">${esc(item.badge)}</span>
            ${icon('arrow-up-right')}
          </div>
          <h3>${esc(item.title)}</h3>
          <p class="edu-institution">${esc(item.institution)}</p>
          <p class="edu-summary">${esc(item.summary)}</p>
        </button>`)
      .join('');

    return `
      <section id="education" class="section reveal">
        <div class="container">
          <div class="section-header">
            <span class="eyebrow">${esc(sec.eyebrow)}</span>
            <h2 class="section-title">${esc(sec.title)}</h2>
            ${sec.subtitle ? `<p class="section-subtitle">${esc(sec.subtitle)}</p>` : ''}
          </div>
          <div class="grid-3">${cards}</div>
        </div>
      </section>`;
  }

  function buildCertifications(sec) {
    if (!sec || sec.enabled === false) return '';
    const cards = (sec.items || [])
      .map((c) => `
        <div class="surface-card cert-card card-interactive">
          <span class="badge ${toneClass(c.statusTone)}">${esc(c.status)}</span>
          <h3>${esc(c.title)}</h3>
          <p>${esc(c.issuer)}</p>
        </div>`)
      .join('');

    return `
      <section id="certifications" class="section reveal">
        <div class="container">
          <div class="section-header">
            <span class="eyebrow">${esc(sec.eyebrow)}</span>
            <h2 class="section-title">${esc(sec.title)}</h2>
          </div>
          <div class="grid-4">${cards}</div>
        </div>
      </section>`;
  }

  function buildHardware(sec) {
    if (!sec || sec.enabled === false) return '';
    const hw = (sec.hardwareTools || [])
      .map((t) => `
        <div class="tool-mini-card ${toneClass(t.tone)}">
          <span class="tool-mini-name">${esc(t.name)}</span>
          <span class="tool-mini-role">${esc(t.role)}</span>
        </div>`)
      .join('');

    const cr = (sec.creativeTools || [])
      .map((t) => `
        <div class="tool-mini-card ${toneClass(t.tone)}">
          <span class="tool-mini-name">${esc(t.name)}</span>
          <span class="tool-mini-role">${esc(t.role)}</span>
        </div>`)
      .join('');

    return `
      <section id="hardware" class="section reveal">
        <div class="container">
          <div class="surface-card hardware-hero">
            <div class="hardware-glow" aria-hidden="true"></div>
            <div class="hardware-content">
              <span class="eyebrow eyebrow-violet">${esc(sec.eyebrow)}</span>
              <h2>${esc(sec.title)}</h2>
              <p class="hardware-lead">${esc(sec.subtitle)}</p>
              <p class="hardware-desc">${esc(sec.description)}</p>
              ${hw ? `<div class="grid-4">${hw}</div>` : ''}
              ${cr ? `
                <div class="tool-subhead">${esc(sec.creativeToolsTitle || 'Creative & Production Tools')}</div>
                <div class="grid-4">${cr}</div>` : ''}
            </div>
          </div>
        </div>
      </section>`;
  }

  function buildCreative(sec) {
    if (!sec || sec.enabled === false) return '';
    const cards = (sec.categories || [])
      .map((cat) => `
        <button type="button" class="surface-card edu-card card-interactive ${toneClass(cat.tone)}" data-open-creative="${esc(cat.id)}">
          <div class="edu-card-top">
            <div class="skill-icon">${icon(cat.icon)}</div>
            ${icon('arrow-up-right')}
          </div>
          <h3>${esc(cat.title)}</h3>
          <p class="edu-summary" style="border-top:none;padding-top:0">${esc(cat.summary)}</p>
        </button>`)
      .join('');

    return `
      <section id="creative" class="section reveal">
        <div class="container">
          <div class="section-header">
            <span class="eyebrow eyebrow-pink">${esc(sec.eyebrow)}</span>
            <h2 class="section-title">${esc(sec.title)}</h2>
            ${sec.subtitle ? `<p class="section-subtitle">${esc(sec.subtitle)}</p>` : ''}
          </div>
          <div class="grid-4">${cards}</div>
        </div>
      </section>`;
  }

  function buildGithub(sec) {
    if (!sec || sec.enabled === false) return '';
    const stats = (sec.stats || [])
      .map((s) => `
        <div class="github-stat-box">
          <div class="github-stat-val">${esc(s.value)}</div>
          <div class="github-stat-lbl">${esc(s.label)}</div>
        </div>`)
      .join('');

    return `
      <section id="github" class="section reveal">
        <div class="container">
          <div class="surface-card github-card">
            <div class="github-head">
              <div>
                <span class="eyebrow">${esc(sec.eyebrow)}</span>
                <h2 class="section-title" style="font-size:1.55rem;margin-top:0.2rem">${esc(sec.title)}</h2>
              </div>
              <a href="${esc(safeUrl(sec.profileUrl))}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                ${icon('github')}
                <span>@${esc(sec.username)}</span>
              </a>
            </div>
            ${stats ? `<div class="github-stats">${stats}</div>` : ''}
            ${sec.activityGraphUrl ? `
              <div class="github-graph-wrap" id="github-graph-wrap">
                <img
                  src="${esc(safeUrl(sec.activityGraphUrl))}"
                  alt="${esc(sec.username)} GitHub contribution graph"
                  loading="lazy"
                  referrerpolicy="no-referrer-when-downgrade"
                  onerror="this.parentElement.innerHTML='<div class=&quot;github-graph-fallback&quot;>Live GitHub graph is currently unavailable offline. View activity directly on GitHub.</div>'"
                />
              </div>` : ''}
          </div>
        </div>
      </section>`;
  }

  function buildSoftSkills(sec) {
    if (!sec || sec.enabled === false) return '';
    const items = (sec.items || [])
      .map((t) => `
        <div class="surface-card trait-card card-interactive ${toneClass(t.tone)}">
          ${icon(t.icon)}
          <span>${esc(t.label)}</span>
        </div>`)
      .join('');

    return `
      <section class="section reveal">
        <div class="container">
          <div class="section-header">
            <span class="eyebrow">${esc(sec.eyebrow)}</span>
            <h2 class="section-title" style="font-size:1.75rem">${esc(sec.title)}</h2>
          </div>
          <div class="traits-grid">${items}</div>
        </div>
      </section>`;
  }

  function buildContact(sec) {
    if (!sec || sec.enabled === false) return '';
    const phones = (sec.phones || []).join('  /  ');

    return `
      <section id="contact" class="section reveal">
        <div class="container contact-grid">
          <div class="contact-info">
            <div class="section-header align-left" style="margin-bottom:0.5rem">
              <span class="eyebrow">${esc(sec.eyebrow)}</span>
              <h2 class="section-title">${esc(sec.title)}</h2>
              <p class="section-subtitle">${esc(sec.subtitle)}</p>
            </div>

            <div class="surface-card contact-item">
              <div class="skill-icon tone-cyan">${icon('mail')}</div>
              <div class="contact-item-body">
                <span class="contact-label">Email Address</span>
                <a href="mailto:${esc(sec.email)}" class="contact-value">${esc(sec.email)}</a>
              </div>
              <button type="button" class="icon-btn" id="copy-email-btn" aria-label="Copy email address" title="Copy email">
                ${icon('copy')}
              </button>
            </div>

            ${phones ? `
              <div class="surface-card contact-item">
                <div class="skill-icon tone-blue">${icon('phone')}</div>
                <div class="contact-item-body">
                  <span class="contact-label">Phone Numbers</span>
                  <span class="contact-value">${esc(phones)}</span>
                </div>
              </div>` : ''}

            ${sec.location ? `
              <div class="surface-card contact-item">
                <div class="skill-icon tone-emerald">${icon('map-pin')}</div>
                <div class="contact-item-body">
                  <span class="contact-label">Location</span>
                  <span class="contact-value">${esc(sec.location)}</span>
                </div>
              </div>` : ''}

            ${sec.referencesNote ? `
              <div class="ref-note">
                <strong>${icon('shield-check')}<span>${esc(sec.referencesTitle || 'References')}</span></strong>
                <div>${esc(sec.referencesNote)}</div>
              </div>` : ''}
          </div>

          <div class="surface-card contact-form-card">
            <form id="contact-form" class="form-stack">
              <div class="field-group">
                <label for="contact-name">Your Name</label>
                <input id="contact-name" name="name" type="text" required autocomplete="name" placeholder="Your full name" />
              </div>
              <div class="field-group">
                <label for="contact-email">Your Email</label>
                <input id="contact-email" name="email" type="email" required autocomplete="email" placeholder="you@example.com" />
              </div>
              <div class="field-group">
                <label for="contact-msg">Message</label>
                <textarea id="contact-msg" name="message" required placeholder="Tell me about your project or opportunity..."></textarea>
              </div>
              <button type="submit" class="btn btn-primary w-full" id="contact-submit-btn">
                <span>Send Message</span>
                ${icon('send')}
              </button>
              ${sec.formNote ? `<p class="form-note">${esc(sec.formNote)}</p>` : ''}
            </form>
          </div>
        </div>
      </section>`;
  }

  function renderFooter(footer) {
    const el = $('#site-footer');
    if (!el || !footer) return;
    const links = (footer.links || [])
      .map((l) => `<a href="${esc(safeUrl(l.url))}" ${l.external ? 'target="_blank" rel="noopener noreferrer"' : ''}>${esc(l.label)}</a>`)
      .join('');

    el.innerHTML = `
      <div class="container footer-inner">
        <div>
          <div class="brand-name">${esc(footer.name)}</div>
          <div style="font-size:0.8rem;color:var(--text-muted)">${esc(footer.tagline)}</div>
        </div>
        <div class="footer-links">
          ${links}
          <button type="button" class="footer-db-btn" id="open-db-btn">
            ${icon('database')}
            <span>${esc(footer.dataHint || 'portfolio.json')}</span>
          </button>
        </div>
        <div class="footer-copy">${esc(footer.copyright)}</div>
      </div>`;
    el.hidden = false;
  }

  /* ---------------- Modals Content ---------------- */
  function openProjectModal(id) {
    const project = (state.data?.projectsSection?.items || []).find((p) => p.id === id);
    if (!project) return;
    const body = $('#project-modal-body');
    const metricsHtml = (project.metrics || [])
      .map((m) => `
        <div class="pm-metric">
          <span class="pm-metric-label">${esc(m.label)}</span>
          <span class="pm-metric-value">${esc(m.value)}</span>
        </div>`)
      .join('');

    const highlightsHtml = (project.highlights || []).map((h) => `<li>${esc(h)}</li>`).join('');
    const techHtml = (project.tech || []).map((t) => `<span class="tag-pill">${esc(t)}</span>`).join('');
    const linksHtml = (project.links || [])
      .map((l) => `
        <a href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer" class="btn ${l.variant === 'primary' ? 'btn-primary' : 'btn-outline'} btn-sm">
          ${icon(l.icon || 'external-link')}
          <span>${esc(l.label)}</span>
        </a>`)
      .join('');

    body.innerHTML = `
      <div class="modal-header">
        <div style="display:flex;flex-wrap:wrap;gap:0.45rem;align-items:center">
          ${project.status ? `<span class="badge ${toneClass(project.statusTone)}">${esc(project.status)}</span>` : ''}
          ${project.year ? `<span class="badge tone-slate">${esc(project.year)}</span>` : ''}
        </div>
        <h1 id="project-modal-title" class="modal-title">${esc(project.title)}</h1>
        ${project.subtitle ? `<p class="modal-subtitle">${esc(project.subtitle)}</p>` : ''}
      </div>
      <img
        src="${esc(safeUrl(project.image || PLACEHOLDER_IMG))}"
        alt="${esc(project.imageAlt || project.title)}"
        class="pm-hero-img"
        onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'"
      />
      <p style="margin:0;color:var(--text-secondary);font-size:0.95rem">${esc(project.description || project.summary)}</p>
      ${metricsHtml ? `<div class="pm-metrics">${metricsHtml}</div>` : ''}
      ${highlightsHtml ? `
        <h2 style="font-family:var(--font-heading);font-size:1rem;margin:1.1rem 0 0.3rem">Key Highlights</h2>
        <ul class="pm-list">${highlightsHtml}</ul>` : ''}
      <div class="tag-row">${techHtml}</div>
      ${linksHtml ? `<div class="pm-actions">${linksHtml}</div>` : ''}
    `;

    refreshIcons();
    openDialog('project-modal');
  }

  function openCvModal() {
    const list = $('#cv-modal-list');
    const versions = state.data?.cvVersions || [];
    list.innerHTML = versions
      .map((cv) => `
        <a href="${esc(safeUrl(cv.file))}" target="_blank" rel="noopener noreferrer" class="cv-row ${cv.recommended ? 'recommended' : ''}">
          <div>
            <div class="cv-row-title">${esc(cv.title)}</div>
            <div class="cv-row-meta">Updated: ${esc(cv.date)}${cv.sizeLabel ? ` · ${esc(cv.sizeLabel)}` : ''}</div>
            ${cv.note ? `<div class="cv-row-meta" style="color:var(--text-dim)">${esc(cv.note)}</div>` : ''}
          </div>
          ${icon('download')}
        </a>`)
      .join('');
    refreshIcons();
    openDialog('cv-modal');
  }

  function openEduModal(id) {
    const edu = (state.data?.educationSection?.items || []).find((e) => e.id === id);
    if (!edu) return;
    $('#edu-modal-meta').textContent = edu.meta || edu.badge || '';
    $('#edu-modal-title').textContent = edu.title;
    $('#edu-modal-institution').textContent = edu.institution;
    $('#edu-modal-results').innerHTML = (edu.results || [])
      .map((r) => `
        <div class="result-row">
          <span>${esc(r.subject)}</span>
          <span class="badge ${toneClass(r.tone)}">${esc(r.grade)}</span>
        </div>`)
      .join('');
    openDialog('edu-modal');
  }

  function openCreativeModal(catId) {
    const cat = (state.data?.creativeSection?.categories || []).find((c) => c.id === catId);
    if (!cat || !cat.items?.length) return;
    state.activeGallery = cat;
    state.slideIndex = 0;
    $('#creative-modal-eyebrow').textContent = cat.title;
    $('#creative-modal-title').textContent = cat.summary || cat.title;
    renderCreativeSlide();
    openDialog('creative-modal');
  }

  function renderCreativeSlide() {
    const cat = state.activeGallery;
    if (!cat) return;
    const item = cat.items[state.slideIndex];
    const stage = $('#carousel-content');
    if (item.type === 'video' && item.url && /\.(mp4|webm|ogg)$/i.test(item.url)) {
      stage.innerHTML = `<video src="${esc(safeUrl(item.url))}" controls playsinline></video><div class="carousel-caption">${esc(item.caption)}</div>`;
    } else {
      stage.innerHTML = `<img src="${esc(safeUrl(item.url || PLACEHOLDER_IMG))}" alt="${esc(item.caption || cat.title)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" /><div class="carousel-caption">${esc(item.caption)}</div>`;
    }
    const dots = $('#carousel-dots');
    dots.innerHTML = cat.items
      .map((_, i) => `<button type="button" class="carousel-dot ${i === state.slideIndex ? 'active' : ''}" data-slide="${i}" aria-label="Slide ${i + 1}"></button>`)
      .join('');
  }

  function openDbModal() {
    if (!state.data) return;
    $('#db-modal-meta').textContent = `Schema v${state.data.schemaVersion || '1.0'} · Last updated: ${state.data.lastUpdated || 'N/A'}`;
    $('#db-json-preview').textContent = JSON.stringify(state.data, null, 2);
    openDialog('db-modal');
  }

  /* ---------------- Effects ---------------- */
  function startTerminalTyping(phrases) {
    clearTimeout(state.typingTimer);
    const el = $('#term-typing');
    if (!el || !Array.isArray(phrases) || !phrases.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.textContent = phrases[0];
      return;
    }

    let pIdx = 0;
    let cIdx = 0;
    let deleting = false;

    const tick = () => {
      const current = phrases[pIdx];
      el.textContent = deleting ? current.slice(0, cIdx - 1) : current.slice(0, cIdx + 1);
      cIdx += deleting ? -1 : 1;
      let delay = deleting ? 32 : 68;
      if (!deleting && cIdx >= current.length) {
        delay = 1900;
        deleting = true;
      } else if (deleting && cIdx <= 0) {
        deleting = false;
        pIdx = (pIdx + 1) % phrases.length;
        delay = 420;
      }
      state.typingTimer = setTimeout(tick, delay);
    };
    tick();
  }

  function initScrollRevealAndNavSpy() {
    const sections = $$('.reveal');
    if ('IntersectionObserver' in window) {
      const revObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              revObs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
      );
      sections.forEach((s) => revObs.observe(s));

      const navLinks = $$('.nav-link, .mobile-nav-link');
      const spyObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && entry.target.id) {
              const targetHref = `#${entry.target.id}`;
              navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === targetHref));
            }
          });
        },
        { rootMargin: '-35% 0px -55% 0px' }
      );
      $$('main section[id]').forEach((s) => spyObs.observe(s));
    } else {
      sections.forEach((s) => s.classList.add('is-visible'));
    }

    const header = $('#site-header');
    window.addEventListener('scroll', () => {
      header?.classList.toggle('scrolled', window.scrollY > 12);
    }, { passive: true });
  }

  function initCursor(enabled) {
    if (!enabled || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    document.body.classList.add('has-custom-cursor');
    const dot = $('#cursor-dot');
    const ring = $('#cursor-ring');
    if (!dot || !ring) return;

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      dot.style.opacity = '1';
      ring.style.opacity = '1';
      dot.style.left = `${e.clientX}px`;
      dot.style.top = `${e.clientY}px`;
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
    }, { passive: true });

    document.addEventListener('pointerover', (e) => {
      const interactive = e.target.closest('a, button, input, textarea');
      ring.classList.toggle('is-hovering', Boolean(interactive));
    });
  }

  function initParticles(enabled) {
    const canvas = $('#bg-canvas');
    if (!canvas || !enabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (canvas) canvas.style.display = 'none';
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const count = Math.min(Math.floor(window.innerWidth / 34), 38);
    const pts = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: Math.random() * 1.6 + 0.8
    }));

    const draw = () => {
      if (!document.hidden) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
          if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
          ctx.fillStyle = '#06b6d4';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();

          for (let j = i + 1; j < pts.length; j++) {
            const q = pts[j];
            const dist = Math.hypot(p.x - q.x, p.y - q.y);
            if (dist < 120) {
              ctx.strokeStyle = `rgba(6, 182, 212, ${0.14 * (1 - dist / 120)})`;
              ctx.lineWidth = 0.7;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(q.x, q.y);
              ctx.stroke();
            }
          }
        }
      }
      state.particlesRaf = requestAnimationFrame(draw);
    };
    draw();
  }

  /* ---------------- Event Wiring ---------------- */
  function bindEvents() {
    $('#menu-toggle')?.addEventListener('click', () => {
      openDialog('mobile-drawer');
      $('#menu-toggle').setAttribute('aria-expanded', 'true');
    });

    const drawer = $('#mobile-drawer');
    drawer?.addEventListener('close', () => {
      $('#menu-toggle')?.setAttribute('aria-expanded', 'false');
    });
    $('#drawer-close-btn')?.addEventListener('click', () => drawer?.close());

    $('#header-cv-btn')?.addEventListener('click', openCvModal);
    $('#drawer-cv-btn')?.addEventListener('click', () => {
      drawer?.close();
      openCvModal();
    });

    document.addEventListener('click', (e) => {
      const mobileLink = e.target.closest('.mobile-nav-link');
      if (mobileLink) drawer?.close();

      const cvTrigger = e.target.closest('[data-open-cv]');
      if (cvTrigger) openCvModal();

      const projectTrigger = e.target.closest('[data-open-project]');
      if (projectTrigger) openProjectModal(projectTrigger.dataset.openProject);

      const eduTrigger = e.target.closest('[data-open-edu]');
      if (eduTrigger) openEduModal(eduTrigger.dataset.openEdu);

      const creativeTrigger = e.target.closest('[data-open-creative]');
      if (creativeTrigger) openCreativeModal(creativeTrigger.dataset.openCreative);

      const filterBtn = e.target.closest('[data-filter]');
      if (filterBtn) {
        state.activeCategory = filterBtn.dataset.filter;
        $$('[data-filter]').forEach((b) => b.classList.toggle('active', b === filterBtn));
        renderProjectCards();
      }

      const slideDot = e.target.closest('[data-slide]');
      if (slideDot && state.activeGallery) {
        state.slideIndex = Number(slideDot.dataset.slide) || 0;
        renderCreativeSlide();
      }

      if (e.target.closest('#open-db-btn')) openDbModal();

      if (e.target.closest('#copy-email-btn')) {
        const email = state.data?.contactSection?.email || '';
        if (navigator.clipboard && email) {
          navigator.clipboard.writeText(email).then(
            () => showToast('Email copied to clipboard!'),
            () => showToast(email)
          );
        }
      }
    });

    document.addEventListener('input', (e) => {
      if (e.target.id === 'project-search') {
        state.searchQuery = e.target.value;
        renderProjectCards();
      }
    });

    $('#carousel-prev')?.addEventListener('click', () => {
      if (!state.activeGallery) return;
      const len = state.activeGallery.items.length;
      state.slideIndex = (state.slideIndex - 1 + len) % len;
      renderCreativeSlide();
    });

    $('#carousel-next')?.addEventListener('click', () => {
      if (!state.activeGallery) return;
      const len = state.activeGallery.items.length;
      state.slideIndex = (state.slideIndex + 1) % len;
      renderCreativeSlide();
    });

    $('#db-download-btn')?.addEventListener('click', () => {
      if (!state.data) return;
      const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'portfolio.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Downloaded portfolio.json');
    });

    $('#db-copy-btn')?.addEventListener('click', () => {
      if (!state.data || !navigator.clipboard) return;
      navigator.clipboard.writeText(JSON.stringify(state.data, null, 2)).then(
        () => showToast('JSON copied to clipboard!'),
        () => showToast('Copy failed — use Download JSON instead.')
      );
    });

    document.addEventListener('submit', async (e) => {
      if (e.target.id !== 'contact-form') return;
      e.preventDefault();
      const contact = state.data?.contactSection || {};
      const name = $('#contact-name')?.value.trim() || '';
      const email = $('#contact-email')?.value.trim() || '';
      const message = $('#contact-msg')?.value.trim() || '';

      if (contact.formEndpoint) {
        const btn = $('#contact-submit-btn');
        btn.disabled = true;
        try {
          const res = await fetch(contact.formEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ name, email, message })
          });
          if (!res.ok) throw new Error('Network error');
          e.target.reset();
          showToast('Message sent successfully!');
        } catch {
          showToast('Could not send directly. Opening your email app...');
          const subject = encodeURIComponent(`Portfolio Inquiry from ${name}`);
          const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\n\n${message}`);
          window.location.href = `mailto:${contact.email}?subject=${subject}&body=${body}`;
        } finally {
          btn.disabled = false;
        }
      } else {
        const subject = encodeURIComponent(`Portfolio Inquiry from ${name}`);
        const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\n\n${message}`);
        window.location.href = `mailto:${contact.email}?subject=${subject}&body=${body}`;
        showToast('Opening your email app...');
      }
    });

    $('#retry-fetch-btn')?.addEventListener('click', loadPortfolio);
    $('#manual-json-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          renderApp(parsed);
          showToast(`Loaded ${file.name}`);
        } catch {
          showToast('Invalid JSON file. Please check syntax.');
        }
      };
      reader.readAsText(file);
    });
  }

  /* ---------------- Main Render ---------------- */
  function renderApp(data) {
    state.data = data;
    applyMetaAndTheme(data);
    renderNavigation(data);

    const root = $('#portfolio-root');
    root.innerHTML = [
      buildHero(data.hero),
      buildAbout(data.about),
      buildProjectsSection(data.projectsSection),
      buildSkills(data.skillsSection),
      buildExperience(data.experienceSection),
      buildEducation(data.educationSection),
      buildCertifications(data.certificationsSection),
      buildHardware(data.beyondSoftwareSection),
      buildCreative(data.creativeSection),
      buildGithub(data.githubSection),
      buildSoftSkills(data.softSkillsSection),
      buildContact(data.contactSection)
    ].join('');

    renderProjectCards();
    renderFooter(data.footer);

    $('#app-loading').hidden = true;
    $('#app-error').hidden = true;
    root.hidden = false;

    refreshIcons();
    startTerminalTyping(data.hero?.terminal?.typingPhrases || []);
    initScrollRevealAndNavSpy();
    initCursor(data.theme?.enableCustomCursor !== false);
    if (!state.particlesRaf) initParticles(data.theme?.enableParticles !== false);
  }

  async function loadPortfolio() {
    $('#app-loading').hidden = false;
    $('#app-error').hidden = true;
    try {
      const res = await fetch(`${DATA_URL}?v=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      renderApp(json);
    } catch (err) {
      $('#app-loading').hidden = true;
      $('#app-error').hidden = false;
      const msgEl = $('#error-message');
      if (msgEl) {
        msgEl.textContent = `Could not fetch ${DATA_URL} (${err.message}). If opening index.html directly via file://, start a local HTTP server or host on GitHub Pages.`;
      }
      refreshIcons();
    }
  }

  /* ---------------- Boot ---------------- */
  document.addEventListener('DOMContentLoaded', () => {
    setupDialogFallbacks();
    bindEvents();
    loadPortfolio();
  });
})();
