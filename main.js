/**
 * HydroclimateX Lab — Main JavaScript
 *
 * Features:
 * - Mobile menu toggle
 * - Google Scholar sync time and footer year
 * - Filterable publication list
 */

// ================================================================
// 1. Mobile menu
// ================================================================
(function () {
  const header = document.querySelector('.site-header');
  const btn = document.querySelector('.menu-button');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const open = header.classList.toggle('open');
    btn.setAttribute('aria-expanded', open);
  });
  header.querySelector('nav').addEventListener('click', event => {
    if (!event.target.closest('a')) return;
    header.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
  });
})();

// ================================================================
// 2. Footer year
// ================================================================
(function () {
  const el = document.getElementById('year');
  if (el) el.textContent = new Date().getFullYear();
})();

// ================================================================
// 3. Snapshot metadata
// ================================================================
async function loadSnapshot(file) {
  const signal = window.AbortSignal?.timeout?.(8000);
  const response = await fetch(`data/${file}.json`, { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

(async function () {
  const time = document.getElementById('scholar-updated');
  if (!time) return;
  try {
    const { syncedAt, updatedAt } = await loadSnapshot('scholar-stats');
    const stamp = syncedAt || updatedAt;
    if (typeof stamp !== 'string') return;
    // Historic snapshots are date-only. Never invent a time for them.
    const dayOnly = /^\d{4}-\d{2}-\d{2}$/.test(stamp);
    const date = new Date(stamp);
    if (!Number.isFinite(date.getTime())) return;
    const text = date.toLocaleString('en-GB', {
      timeZone: 'Asia/Shanghai', day: 'numeric', month: 'short', year: 'numeric',
      ...(dayOnly ? {} : { hour: '2-digit', minute: '2-digit' })
    });
    time.dateTime = stamp;
    time.textContent = dayOnly ? text : `${text} UTC+8`;
  } catch (_) { /* retain the unavailable label */ }
})();

// ================================================================
// 4. Publication data
// ================================================================
// Verified fallback subset, used if the publication JSON is unavailable.
const FALLBACK_PUBLICATIONS = [
  {
    "year": 2026,
    "title": "Systematic Evaluation and Correction of Extreme Water Level in Global Storm Surge Simulation",
    "authors": "Y Li, Z Jiang, S Wu, J Gao, A Sharma",
    "venue": "Geophysical Research Letters 53 (6), e2025GL119793",
    "type": "article",
    "doi": "10.1029/2025GL119793"
  },
  {
    "year": 2026,
    "title": "Season-Ahead Flood Quantile Forecasting with Climate-Informed Models for Indian Catchments",
    "authors": "A Ganapathy, Z Jiang, A Agarwal",
    "venue": "Journal of Hydrologic Engineering 31 (3), 04026009",
    "type": "article",
    "doi": "10.1061/JHYEFF.HEENG-6750"
  },
  {
    "year": 2026,
    "title": "A physics-informed data-driven framework for 30m soil moisture estimation from multi-source datasets",
    "authors": "Y Jiang, J Zhang, Z Cai, Y Chen, S Wei, M Liu, Z Jiang, YY Liu, W Ma",
    "venue": "Journal of Hydrology: Regional Studies 66, 103656",
    "type": "article",
    "doi": "10.1016/j.ejrh.2026.103656"
  },
  {
    "year": 2025,
    "title": "Spectrally transformed CMIP6 decadal projections improve interannual rainfall forecasts",
    "authors": "Z Jiang, D Choudhury, A Sharma",
    "venue": "Journal of Hydrology 655, 132870",
    "type": "article",
    "doi": "10.1016/j.jhydrol.2025.132870"
  },
  {
    "year": 2025,
    "title": "Spectrally Transformed Hydroclimatic Covariates Improve Seasonal Flood Forecasting",
    "authors": "Z Jiang, B Merz, A Sharma",
    "venue": "Geophysical Research Letters 52 (14), e2025GL115176",
    "type": "article",
    "doi": "10.1029/2025GL115176"
  },
  {
    "year": 2025,
    "title": "Decadal drought prediction via spectral transformation of projected Sea Surface Temperatures",
    "authors": "Z Jiang, A Sharma",
    "venue": "Journal of Hydrology X 27, 100203",
    "type": "article",
    "doi": "10.1016/j.hydroa.2025.100203"
  },
  {
    "year": 2023,
    "title": "Do Derived Drought Indices Better Characterize Future Drought Change?",
    "authors": "Z Jiang, F Johnson, A Sharma",
    "venue": "Earth's Future 11 (7)",
    "type": "article",
    "doi": "10.1029/2022EF003350"
  },
  {
    "year": 2023,
    "title": "A New Method for Postprocessing Numerical Weather Predictions Using Quantile Mapping in the Frequency Domain",
    "authors": "Z Jiang, F Johnson",
    "venue": "Monthly Weather Review 151 (8), 1909-1925",
    "type": "article",
    "doi": "10.1175/MWR-D-22-0217.1"
  }
].map(p => ({ ...p, tag: tagPublication(p) }));
let PUBLICATIONS = FALLBACK_PUBLICATIONS;
let publicationDataLoaded = false;

// Group papers into research directions using title/venue keywords.
function tagPublication(p) {
  const t = `${p.title} ${p.venue}`.toLowerCase();
  if (/\b(flood|flooding|rainstorm|storm surge|precipitation|extreme|compound)\b/.test(t)) return 'extreme';
  if (/\b(drought|aridity|arid)\b/.test(t)) return 'drought';
  if (/\b(bias|quantile mapping|post-process|downscal|cmip)\b/.test(t)) return 'bias';
  if (/\b(wavelet|spectral|wasp|predictor|ensemble|modell?ing|forecast|prediction)\b/.test(t)) return 'method';
  if (/\b(rice|crop|yield|agricultur|soybean|millet|wheat|farming)\b/.test(t)) return 'agri';
  return '';
}

// Escape text from the external data feed before injecting into innerHTML.
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function publicationLink({ doi, sourceUrl }) {
  let url, label;
  if (/^10\.\d{4,9}\/[\w.()/;:\-]+$/i.test(doi)) {
    url = `https://doi.org/${doi}`;
    label = 'DOI';
  } else if (/^https:\/\/www\.eria\.org\/uploads\/media\//.test(sourceUrl)) {
    url = sourceUrl;
    label = 'Publisher';
  } else {
    return '';
  }
  return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
}

// ================================================================
// 5. Render publication list
// ================================================================
(function () {
  const list = document.getElementById('publication-list');
  const updatedEl = document.getElementById('publication-updated');
  if (!list) return;

  function render(filter) {
    const pubs = filter === 'all' ? PUBLICATIONS : PUBLICATIONS.filter(p => p.tag === filter || p.type === filter);
    list.innerHTML = pubs.map(p => `
      <article class="publication" data-tag="${escapeHtml(p.tag)}">
        <div class="meta">
          <strong>${escapeHtml(p.year)}</strong><br>
          <span>${escapeHtml(p.type || '—')}</span>
        </div>
        <div>
          <h3>${escapeHtml(p.title)}</h3>
          ${publicationLink(p)}
          <p>${escapeHtml(p.authors)}${p.venue ? ` <span class="pub-venue">· ${escapeHtml(p.venue)}</span>` : ''}</p>
        </div>
      </article>
    `).join('');
    if (updatedEl) {
      updatedEl.textContent = `Showing ${pubs.length} of ${PUBLICATIONS.length} records${publicationDataLoaded ? '' : ' · verified fallback list'}`;
    }
  }

  render('all');

  // Filter buttons
  document.querySelectorAll('.filters button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filters button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      render(btn.dataset.filter);
    });
  });

  // Load the curated publication snapshot; otherwise keep the verified subset.
  (async () => {
    try {
      const data = await loadSnapshot('scholar-publications');
      if (!Array.isArray(data)) return;
      const records = data
        .filter(p => p && typeof p.title === 'string' && p.title.trim())
        .filter(p => Number.isInteger(p.year))
        .sort((a, b) => b.year - a.year)
        .map(p => ({ ...p, tag: tagPublication(p) }));
      if (!records.length) return;
      PUBLICATIONS = records;
      publicationDataLoaded = true;
      const active = document.querySelector('.filters button.active');
      render(active ? active.dataset.filter : 'all');
    } catch (_) { /* keep curated fallback list */ }
  })();
})();
