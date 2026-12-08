import { brandNames, laptops, specLabels } from './catalog.js';
import { isValidLaptopRecord, sanitizeOutboundUrl } from './security.js';

const releaseYearGroups = document.querySelector('#release-year-groups');
const searchInput = document.querySelector('#laptop-search');
const sortSelect = document.querySelector('#sort-laptops');
const resultsCount = document.querySelector('#results-count');
const emptyState = document.querySelector('#empty-state');
const emptyTitle = document.querySelector('#empty-title');
const emptyDescription = document.querySelector('#empty-description');
const compareTray = document.querySelector('#compare-tray');
const trayProducts = document.querySelector('#tray-products');
const compareDialog = document.querySelector('#compare-dialog');
const catalogSection = document.querySelector('#catalog');
const brandFinder = document.querySelector('#brand-finder');
const brandFinderBar = brandFinder.querySelector('.brand-finder-bar');
const brandFinderPanel = document.querySelector('#brand-finder-panel');
const brandPickerToggle = document.querySelector('#brand-picker-toggle');
const brandPickerChevron = brandPickerToggle.querySelector('span');
const floatingBrandAccess = document.querySelector('#floating-brand-access');
const brandSeries = document.querySelector('#brand-series');
const brandSeriesGrid = document.querySelector('#brand-series-grid');
const brandSeriesTitle = document.querySelector('#brand-series-title');
const modelSpecPage = document.querySelector('#model-specs');
const trackedBrandNames = new Set(brandNames);

if (!laptops.every(isValidLaptopRecord)) {
  throw new Error('The laptop catalog contains an invalid record.');
}

const catalogLaptops = laptops.filter((laptop) => laptop.releaseYear === 2026);

const state = {
  query: new URLSearchParams(window.location.search).get('q')?.slice(0, 80) ?? '',
  brand: 'All',
  lineup: 'All',
  sort: 'year-desc',
  compareIds: new Set()
};

function setBrandPickerExpanded(expanded) {
  brandFinderPanel.hidden = !expanded;
  brandPickerToggle.setAttribute('aria-expanded', String(expanded));
  floatingBrandAccess.setAttribute('aria-expanded', String(expanded));
  brandPickerChevron.textContent = expanded ? '⌃' : '⌄';
}

searchInput.value = state.query;
sortSelect.value = state.sort;

function makeElement(tag, { className = '', text, attributes = {} } = {}) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);

  for (const [name, value] of Object.entries(attributes)) {
    if (name.toLowerCase().startsWith('on')) {
      throw new Error(`Blocked unsafe inline event attribute: ${name}`);
    }
    if (value !== undefined && value !== null) element.setAttribute(name, String(value));
  }
  return element;
}

function getVisibleLaptops() {
  const query = state.query.trim().toLowerCase();
  const filtered = catalogLaptops.filter((laptop) => {
    const searchableValues = [
      laptop.brand, laptop.model, laptop.category, laptop.cpu, laptop.gpu,
      laptop.ram, laptop.storage, laptop.display, laptop.resolution, laptop.os,
      String(laptop.releaseYear)
    ];
    for (const group of laptop.detailedSpecs ?? []) {
      searchableValues.push(group.category, ...group.rows.flat());
    }
    const matchesQuery = !query || searchableValues.some((value) => value.toLowerCase().includes(query));
    return trackedBrandNames.has(laptop.brand) &&
      matchesQuery &&
      (state.brand === 'All' || laptop.brand === state.brand) &&
      (state.lineup === 'All' || getProductLineup(laptop) === state.lineup);
  });

  const sorters = {
    'year-desc': (a, b) => b.releaseYear - a.releaseYear || a.model.localeCompare(b.model),
    'year-asc': (a, b) => a.releaseYear - b.releaseYear || a.model.localeCompare(b.model),
    model: (a, b) => a.model.localeCompare(b.model),
    brand: (a, b) => brandNames.indexOf(a.brand) - brandNames.indexOf(b.brand) || a.model.localeCompare(b.model)
  };
  return filtered.sort(sorters[state.sort]);
}

function createProductCard(laptop) {
  const card = makeElement('article', { className: 'product-card' });
  const compareLabel = makeElement('label', {
    className: 'compare-checkbox',
    attributes: { title: 'Add this laptop to comparison' }
  });
  const checkbox = makeElement('input', {
    attributes: { type: 'checkbox', value: laptop.id, 'aria-label': `Add ${laptop.brand} ${laptop.model} to comparison` }
  });
  checkbox.checked = state.compareIds.has(laptop.id);
  checkbox.disabled = state.compareIds.size >= 3 && !checkbox.checked;
  checkbox.addEventListener('change', () => toggleCompare(laptop.id, checkbox.checked));
  compareLabel.append(checkbox, makeElement('span', { text: 'Compare' }));

  const body = makeElement('div', { className: 'product-card-body' });
  const cardMeta = makeElement('div', { className: 'product-card-meta' });
  const brand = makeElement('p', { className: 'product-brand', text: `${laptop.brand} · ${laptop.releaseYear}` });
  cardMeta.append(brand, compareLabel);
  const title = makeElement('h3', { className: 'product-title' });
  const detailsButton = makeElement('button', {
    className: 'product-title-button',
    text: laptop.model,
    attributes: { type: 'button', 'aria-label': `View specs for ${laptop.brand} ${laptop.model}` }
  });
  detailsButton.addEventListener('click', () => openDetails(laptop));
  title.append(detailsButton);
  const specDisclosure = makeElement('details', { className: 'product-spec-disclosure' });
  specDisclosure.append(makeElement('summary', { text: 'Quick specs' }));
  const specs = makeElement('dl', { className: 'product-specs' });
  for (const [label, value] of [
    ['Processor', laptop.cpu],
    ['Graphics', laptop.gpu],
    ['Display', laptop.display],
    ['Memory', laptop.ram],
    ['Storage', laptop.storage]
  ]) {
    const row = makeElement('div', { className: 'product-spec-row' });
    row.append(
      makeElement('dt', { className: 'product-spec-label', text: label }),
      makeElement('dd', { className: 'product-spec-value', text: value })
    );
    specs.append(row);
  }
  specDisclosure.append(specs);
  body.append(cardMeta, title, specDisclosure);
  card.append(body);
  return card;
}

const brandLineupGroups = Object.freeze({
  Apple: [
    { group: 'MacBook Neo', series: [{ name: 'MacBook Neo 13-inch', label: '13-inch', prefixes: ['MacBook Neo'] }] },
    {
      group: 'MacBook Air',
      series: [
        { name: 'MacBook Air 13-inch', label: '13-inch', prefixes: ['MacBook Air 13-inch'] },
        { name: 'MacBook Air 15-inch', label: '15-inch', prefixes: ['MacBook Air 15-inch'] }
      ]
    },
    {
      group: 'MacBook Pro',
      series: [
        { name: 'MacBook Pro 14-inch', label: '14-inch', prefixes: ['MacBook Pro 14-inch'] },
        { name: 'MacBook Pro 16-inch', label: '16-inch', prefixes: ['MacBook Pro 16-inch'] }
      ]
    }
  ],
  Lenovo: [
    {
      group: 'Business and Professional Laptops',
      series: [
        { name: 'ThinkPad', prefixes: ['ThinkPad'] },
        { name: 'ThinkBook', prefixes: ['ThinkBook'] }
      ]
    },
    {
      group: 'Consumer and Creative Laptops',
      series: [
        { name: 'Yoga', prefixes: ['Yoga'] },
        { name: 'IdeaPad', prefixes: ['IdeaPad'] }
      ]
    },
    {
      group: 'Gaming Laptops',
      series: [
        { name: 'Legion', prefixes: ['Legion'] },
        { name: 'LOQ', prefixes: ['LOQ'] }
      ]
    }
  ],
  ASUS: [
    {
      group: 'Gaming and Creator Series',
      series: [
        { name: 'ROG', prefixes: ['ROG'] },
        { name: 'ProArt', prefixes: ['ProArt'] }
      ]
    },
    {
      group: 'Productivity and Consumer Laptops',
      series: [
        { name: 'Zenbook', prefixes: ['Zenbook'] },
        { name: 'Vivobook', prefixes: ['Vivobook'] },
        { name: 'V16', prefixes: ['V16'] }
      ]
    },
    {
      group: 'Business and Niche Segments',
      series: [
        { name: 'ExpertBook', prefixes: ['ExpertBook'] },
        { name: 'Chromebooks', prefixes: ['Chromebook'] }
      ]
    }
  ],
  Microsoft: [
    {
      group: 'Surface Laptop',
      series: [
        { name: 'Surface Laptop 13-inch', prefixes: ['Surface Laptop 13-inch'] },
        { name: 'Surface Laptop 13.8-inch', prefixes: ['Surface Laptop 13.8-inch'] },
        { name: 'Surface Laptop 15-inch', prefixes: ['Surface Laptop 15-inch'] }
      ]
    },
    {
      group: 'Surface Pro',
      series: [
        { name: 'Surface Pro 12-inch', prefixes: ['Surface Pro 12-inch'] },
        { name: 'Surface Pro 13-inch', prefixes: ['Surface Pro 13-inch'] }
      ]
    },
    {
      group: 'Performance',
      series: [
        { name: 'Surface Laptop Ultra', prefixes: ['Surface Laptop Ultra'] }
      ]
    }
  ],
  Samsung: [
    {
      group: 'Galaxy Book6 Series',
      series: [
        { name: 'Galaxy Book6 Ultra', prefixes: ['Galaxy Book6 Ultra'] },
        { name: 'Galaxy Book6 Pro', prefixes: ['Galaxy Book6 Pro'] },
        { name: 'Galaxy Book6 Edge', prefixes: ['Galaxy Book6 Edge'] },
        { name: 'Galaxy Book6 (Intel Core)', prefixes: ['Galaxy Book6 (Intel Core)'] },
        { name: 'Galaxy Book6', prefixes: ['Galaxy Book6 14-inch', 'Galaxy Book6 16-inch'] },
        { name: 'Galaxy Book6 Touch', prefixes: ['Galaxy Book6 Touch'] }
      ]
    }
  ],
  Dell: [
    {
      group: 'Personal and Consumer Laptops',
      series: [
        { name: 'Dell 14S', prefixes: ['Dell 14S'] },
        { name: 'Dell 15', prefixes: ['Dell 15'] },
        { name: 'Dell 16S', prefixes: ['Dell 16S'] },
        { name: 'XPS 13 Googlebook', prefixes: ['XPS 13 Googlebook'] },
        { name: 'XPS 13', prefixes: ['XPS 13'] },
        { name: 'XPS 14', prefixes: ['XPS 14'] },
        { name: 'XPS 16 Creator Edition', prefixes: ['XPS 16 Creator Edition'] },
        { name: 'XPS 16', prefixes: ['XPS 16'] }
      ]
    },
    {
      group: 'Business and Professional Laptops',
      series: [
        { name: 'Dell Pro Premium', prefixes: ['Dell Pro 14 Premium'] },
        { name: 'Dell Pro 3', prefixes: ['Dell Pro 3'] },
        { name: 'Dell Pro 5', prefixes: ['Dell Pro 5'] },
        { name: 'Dell Pro 7', prefixes: ['Dell Pro 7'] }
      ]
    },
    {
      group: 'Mobile Workstations',
      series: [
        { name: 'Dell Pro Precision 5 Series 14S', prefixes: ['Dell Pro Precision 5 Series 14S'] },
        { name: 'Dell Pro Precision 7 Series 14', prefixes: ['Dell Pro Precision 7 Series 14'] },
        { name: 'Dell Pro Precision 5 Series 16', prefixes: ['Dell Pro Precision 5 Series 16'] },
        { name: 'Dell Pro Precision 7 Series 16', prefixes: ['Dell Pro Precision 7 Series 16'] }
      ]
    },
    {
      group: 'Gaming Laptops',
      series: [
        { name: 'Alienware 16X Aurora', prefixes: ['Alienware 16X Aurora'] },
        { name: 'Alienware 16 Area-51', prefixes: ['Alienware 16 Area-51'] },
        { name: 'Alienware 18 Area-51', prefixes: ['Alienware 18 Area-51'] }
      ]
    }
  ]
});

function getBrandLineups(brandName) {
  return brandLineupGroups[brandName]?.flatMap(({ series }) => series) ?? [];
}

function matchesLineup(laptop, lineup) {
  return lineup.prefixes.some((prefix) => laptop.model.startsWith(prefix));
}

function getProductLineup(laptop) {
  return getBrandLineups(laptop.brand).find((lineup) => matchesLineup(laptop, lineup))?.name ?? 'Other models';
}

function renderCatalog() {
  const visible = getVisibleLaptops();
  const brandSections = brandNames.flatMap((brandName) => {
    const brandLaptops = visible.filter((laptop) => laptop.brand === brandName);
    if (!brandLaptops.length) return [];

    const section = makeElement('section', { className: 'brand-catalog-section' });
    const heading = makeElement('div', { className: 'brand-catalog-heading' });
    heading.append(
      makeElement('h3', { text: brandName }),
      makeElement('p', {
        className: 'brand-catalog-count',
        text: `${brandLaptops.length} ${brandLaptops.length === 1 ? 'laptop' : 'laptops'}`
      })
    );

    const lineupGroups = makeElement('div', { className: 'brand-lineup-groups' });
    for (const lineupGroup of brandLineupGroups[brandName] ?? []) {
      const availableLineups = lineupGroup.series.filter((lineup) =>
        brandLaptops.some((laptop) => matchesLineup(laptop, lineup))
      );
      if (!availableLineups.length) continue;

      const groupSection = makeElement('section', { className: 'brand-lineup-group' });
      groupSection.append(makeElement('h4', {
        className: 'brand-lineup-group-heading',
        text: lineupGroup.group
      }));
      const groupItems = makeElement('div', { className: 'brand-lineup-items' });

      for (const lineup of availableLineups) {
        const lineupLaptops = brandLaptops.filter((laptop) => matchesLineup(laptop, lineup));
        const lineupSection = makeElement('section', { className: 'brand-lineup-section' });
        const lineupLabel = lineup.label ?? lineup.name;
        lineupSection.append(makeElement('h5', {
          className: 'brand-lineup-heading',
          text: `${lineupLabel} · ${lineupLaptops.length} ${lineupLaptops.length === 1 ? 'model' : 'models'}`
        }));

        const yearGroups = makeElement('div', { className: 'release-year-groups' });
        const years = [...new Set(lineupLaptops.map((laptop) => laptop.releaseYear))];
        if (state.sort === 'year-asc') years.sort((a, b) => a - b);
        else years.sort((a, b) => b - a);

        for (const year of years) {
          const models = lineupLaptops.filter((laptop) => laptop.releaseYear === year);
          const group = makeElement('section', { className: 'release-year-group' });
          const yearHeading = makeElement('h6', {
            className: 'release-year-heading',
            text: `${year} · ${models.length} ${models.length === 1 ? 'laptop' : 'laptops'}`
          });
          const grid = makeElement('div', { className: 'product-grid' });
          grid.append(...models.map(createProductCard));
          group.append(yearHeading, grid);
          yearGroups.append(group);
        }

        lineupSection.append(yearGroups);
        groupItems.append(lineupSection);
      }

      groupSection.append(groupItems);
      lineupGroups.append(groupSection);
    }

    const otherModels = brandLaptops.filter((laptop) => getProductLineup(laptop) === 'Other models');
    if (otherModels.length) {
      const groupSection = makeElement('section', { className: 'brand-lineup-group' });
      groupSection.append(makeElement('h4', {
        className: 'brand-lineup-group-heading',
        text: 'Other models'
      }));
      const lineupSection = makeElement('section', { className: 'brand-lineup-section' });
      lineupSection.append(makeElement('h5', {
        className: 'brand-lineup-heading',
        text: `${otherModels.length} ${otherModels.length === 1 ? 'model' : 'models'}`
      }));
      const grid = makeElement('div', { className: 'product-grid' });
      grid.append(...otherModels.map(createProductCard));
      lineupSection.append(grid);
      groupSection.append(lineupSection);
      lineupGroups.append(groupSection);
    }

    section.append(heading, lineupGroups);
    return [section];
  });
  releaseYearGroups.replaceChildren(...brandSections);
  resultsCount.textContent = `${visible.length} ${visible.length === 1 ? 'laptop' : 'laptops'}`;
  emptyState.hidden = visible.length > 0;
  releaseYearGroups.hidden = visible.length === 0;
  const brandHasNoListings = state.brand !== 'All' && !catalogLaptops.some((laptop) => laptop.brand === state.brand);
  const hasAdditionalFilters = Boolean(state.query.trim());
  const showUnlistedBrandMessage = brandHasNoListings && !hasAdditionalFilters;
  emptyTitle.textContent = showUnlistedBrandMessage ? `No verified ${state.brand} models listed yet` : 'No laptops found';
  emptyDescription.textContent = showUnlistedBrandMessage
    ? 'Model listings are added only when their specifications can be checked against a manufacturer source.'
    : 'Try a different search or clear your filters.';
  document.querySelector('#catalog-title').textContent = state.brand !== 'All'
    ? `${state.brand}${state.lineup === 'All' ? '' : ` ${state.lineup}`} laptops`
    : 'All laptops';
}

function renderBrandFinder() {
  const container = document.querySelector('#brand-finder-grid');
  const brandLogos = {
    Apple: './assets/brand-apple.svg',
    ASUS: './assets/brand-asus.svg',
    Lenovo: './assets/brand-lenovo.svg',
    Microsoft: './assets/brand-microsoft.svg',
    Samsung: './assets/brand-samsung.svg',
    Dell: './assets/brand-dell.svg'
  };
  for (const name of brandNames) {
    const button = makeElement('button', {
      className: 'brand-finder-button',
      attributes: { type: 'button', 'data-brand': name, 'aria-label': name, 'aria-pressed': 'false' }
    });
    button.append(
      makeElement('img', {
        className: `brand-logo brand-logo-${name.toLowerCase()}`,
        attributes: { src: brandLogos[name], alt: '' }
      })
    );
    button.addEventListener('click', () => {
      setBrandFilter(name);
      brandFinder.scrollIntoView({ behavior: 'auto' });
    });
    container.append(button);
  }
}

function renderBrandSeries(name) {
  const isBrandSelected = name !== 'All';
  brandSeries.hidden = !isBrandSelected;
  if (!isBrandSelected) {
    brandSeriesGrid.replaceChildren();
    return;
  }

  brandSeriesTitle.textContent = `${name} series`;
  const brandLaptops = catalogLaptops.filter((laptop) => laptop.brand === name);
  const allModelsButton = makeElement('button', {
    className: 'brand-series-button brand-series-all',
    text: `All ${name} models`,
    attributes: {
      type: 'button',
      'aria-pressed': String(state.lineup === 'All')
    }
  });
  allModelsButton.classList.toggle('selected', state.lineup === 'All');
  allModelsButton.addEventListener('click', () => {
    state.lineup = 'All';
    updateBrandPicker(name);
    renderCatalog();
    catalogSection.scrollIntoView({ behavior: 'auto' });
  });

  const groups = brandLineupGroups[name].map(({ group, series }) => {
    const groupSection = makeElement('section', { className: 'brand-series-group' });
    const options = makeElement('div', { className: 'brand-series-options' });
    groupSection.append(makeElement('h4', {
      className: 'brand-series-group-title',
      text: group
    }));

    for (const lineup of series) {
      const count = brandLaptops.filter((laptop) => matchesLineup(laptop, lineup)).length;
      const label = lineup.label ?? lineup.name;
      const countLabel = count
        ? `${count} ${count === 1 ? 'model' : 'models'}`
        : 'No verified models yet';
      const button = makeElement('button', {
        className: 'brand-series-button',
        text: `${label} · ${countLabel}`,
        attributes: {
          type: 'button',
          'aria-label': `${lineup.name}, ${countLabel}`,
          'aria-pressed': String(state.lineup === lineup.name)
        }
      });
      button.disabled = count === 0;
      button.classList.toggle('selected', state.lineup === lineup.name);
      if (count > 0) {
        button.addEventListener('click', () => {
          state.lineup = lineup.name;
          updateBrandPicker(name);
          renderCatalog();
          catalogSection.scrollIntoView({ behavior: 'auto' });
        });
      }
      options.append(button);
    }

    groupSection.append(options);
    return groupSection;
  });
  brandSeriesGrid.replaceChildren(allModelsButton, ...groups);
}

function updateBrandPicker(name) {
  document.querySelector('#brand-picker-summary').textContent = name === 'All'
    ? 'Choose a brand to browse models by release year.'
    : `Choose a series or browse all ${name} models.`;
  brandPickerToggle.firstChild.textContent = name === 'All' ? 'All brands ' : `${name} `;
  document.querySelectorAll('.brand-finder-button').forEach((button) => {
    const selected = button.dataset.brand === name;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  renderBrandSeries(name);
}

function setBrandFilter(name) {
  state.brand = name;
  state.lineup = 'All';
  state.query = '';
  searchInput.value = '';
  updateQueryInAddressBar();
  setBrandPickerExpanded(true);
  updateBrandPicker(name);
  renderCatalog();
  if (window.location.hash.startsWith('#specs/')) window.location.hash = '#catalog';
}

function renderCompareTray() {
  const selected = catalogLaptops.filter((laptop) => state.compareIds.has(laptop.id));
  compareTray.hidden = selected.length === 0;
  document.querySelector('#header-compare-count').textContent = String(selected.length);
  document.querySelector('#tray-count').textContent = `${selected.length} selected`;
  document.querySelector('#compare-button').disabled = selected.length < 2;
  trayProducts.replaceChildren(...selected.map((laptop) => {
    const chip = makeElement('span', { className: 'tray-product' });
    chip.append(makeElement('span', { text: laptop.model }), makeElement('button', {
      className: 'tray-remove',
      text: '×',
      attributes: { type: 'button', 'aria-label': `Remove ${laptop.model} from comparison` }
    }));
    chip.querySelector('button').addEventListener('click', () => toggleCompare(laptop.id, false));
    return chip;
  }));
}

function toggleCompare(id, shouldAdd) {
  if (shouldAdd && state.compareIds.size >= 3) {
    document.querySelectorAll('.compare-checkbox input').forEach((input) => {
      input.checked = state.compareIds.has(input.value);
    });
    resultsCount.textContent = 'Choose up to 3 laptops to compare';
    return;
  }
  if (shouldAdd) state.compareIds.add(id);
  else state.compareIds.delete(id);
  renderCatalog();
  renderCompareTray();
}

const modelSpecGroups = Object.freeze([
  ['Launch', [['releaseYear', 'Release year'], ['category', 'Category']]],
  ['Body', [['weight', 'Weight']]],
  ['Display', [['display', 'Type'], ['resolution', 'Resolution']]],
  ['Platform', [['os', 'Operating system'], ['cpu', 'Processor'], ['gpu', 'Graphics']]],
  ['Memory', [['ram', 'Installed memory'], ['storage', 'Storage']]],
  ['Battery', [['battery', 'Capacity / runtime']]]
]);

function openDetails(laptop) {
  const nextHash = `#specs/${laptop.id}`;
  if (window.location.hash === nextHash) renderRoute();
  else window.location.hash = nextHash;
}

function renderModelSpecs(laptop) {
  const brand = document.querySelector('#model-brand');
  const title = document.querySelector('#model-title');
  const breadcrumb = document.querySelector('#model-breadcrumb-name');
  const note = document.querySelector('#model-spec-note');
  const groupContainer = document.querySelector('#model-spec-groups');
  const sourceLink = document.querySelector('#model-source-link');

  if (!laptop) {
    note.hidden = true;
    brand.textContent = 'Model not in catalog';
    title.textContent = 'Specifications unavailable';
    breadcrumb.textContent = 'Not found';
    groupContainer.replaceChildren(makeElement('p', {
      className: 'empty-model-message',
      text: 'No verified specifications are available for this model.'
    }));
    sourceLink.hidden = true;
    document.title = 'Lapzent — Specifications unavailable';
    return;
  }

  brand.textContent = `${laptop.brand} · ${laptop.category}`;
  title.textContent = laptop.model;
  breadcrumb.textContent = laptop.model;
  note.hidden = false;
  note.textContent = laptop.sourceName === 'Apple technical specifications'
    ? 'A concise summary of Apple specifications; options vary by configuration and region.'
    : laptop.sourceName === 'Lenovo PSREF'
      ? 'Cards show a representative configuration; available upgrades vary by configuration and region. See the options below.'
      : laptop.sourceName === 'ASUS technical specifications'
        ? 'Cards show a representative configuration; available ASUS model options are listed below.'
        : laptop.brand === 'ASUS'
          ? 'Cards show the reviewed configuration; variations are included only when confirmed by the linked review.'
        : laptop.sourceName === 'Microsoft Surface technical specifications'
          ? 'Model options vary by configuration and market. Battery-life figures are Microsoft estimates under specified test conditions.'
          : laptop.brand === 'Samsung'
            ? 'Specs summarize Samsung’s official US Galaxy Book6 listings; configurations and availability vary by model and region.'
          : 'Configurations vary by region and SKU. Test measurements are shown only when the linked source reports them.';
  sourceLink.hidden = false;
  sourceLink.href = sanitizeOutboundUrl(laptop.sourceUrl, '#');
  sourceLink.textContent = `${laptop.sourceName} ↗`;
  document.title = `Lapzent — ${laptop.model} specifications`;

  const specificationGroups = laptop.detailedSpecs ?? modelSpecGroups.map(([category, fields]) => ({
    category,
    rows: fields
      .filter(([key]) => laptop[key] !== undefined && laptop[key] !== null && laptop[key] !== '')
      .map(([key, label]) => [label, String(laptop[key])])
  }));
  const table = makeElement('table', { className: 'model-spec-table' });
  const body = makeElement('tbody');
  for (const { category, rows } of specificationGroups) {
    rows.forEach(([label, value], index) => {
      const row = makeElement('tr', { className: index === 0 ? 'model-spec-section-start' : '' });
      if (index === 0) {
        row.append(makeElement('th', {
          className: 'model-spec-category',
          text: category,
          attributes: { scope: 'rowgroup', rowspan: rows.length }
        }));
      }
      row.append(
        makeElement('th', { className: 'model-spec-label', text: label, attributes: { scope: 'row' } }),
        makeElement('td', { text: value })
      );
      body.append(row);
    });
  }
  table.append(body);
  groupContainer.replaceChildren(table);
}

function renderRoute() {
  const match = window.location.hash.match(/^#specs\/([a-z0-9-]+)$/);
  if (match) {
    const laptop = catalogLaptops.find((item) => item.id === match[1]);
    brandFinder.hidden = true;
    setBrandPickerExpanded(false);
    catalogSection.hidden = true;
    modelSpecPage.hidden = false;
    renderModelSpecs(laptop);
    return;
  }

  brandFinder.hidden = false;
  setBrandPickerExpanded(true);
  catalogSection.hidden = false;
  modelSpecPage.hidden = true;
  document.title = 'Lapzent — Find your next laptop';
  const anchorTarget = window.location.hash === '#catalog'
    ? catalogSection
    : window.location.hash === '#brand-finder'
      ? brandFinder
      : null;
  if (anchorTarget) window.requestAnimationFrame(() => anchorTarget.scrollIntoView({ behavior: 'auto' }));
}

function renderComparison() {
  const selected = catalogLaptops.filter((laptop) => state.compareIds.has(laptop.id));
  const wrap = document.querySelector('#compare-table-wrap');
  wrap.replaceChildren();
  const table = makeElement('table', { className: 'compare-table' });
  const head = makeElement('thead');
  const headerRow = makeElement('tr');
  headerRow.append(makeElement('th', { text: 'Specifications', attributes: { scope: 'col' } }));
  for (const laptop of selected) {
    const th = makeElement('th', { attributes: { scope: 'col' } });
    th.append(makeElement('span', { className: 'compare-brand', text: laptop.brand }), makeElement('strong', { text: laptop.model }));
    headerRow.append(th);
  }
  head.append(headerRow);
  const body = makeElement('tbody');
  for (const [key, label] of specLabels) {
    const row = makeElement('tr');
    row.append(makeElement('th', { text: label, attributes: { scope: 'row' } }));
    for (const laptop of selected) row.append(makeElement('td', { text: laptop[key] }));
    body.append(row);
  }
  table.append(head, body);
  wrap.append(table);
}

function updateQueryInAddressBar() {
  const url = new URL(window.location.href);
  if (state.query.trim()) url.searchParams.set('q', state.query.trim());
  else url.searchParams.delete('q');
  window.history.replaceState(null, '', url);
}

searchInput.addEventListener('input', () => {
  state.query = searchInput.value.slice(0, 80);
  updateQueryInAddressBar();
  renderCatalog();
});

sortSelect.addEventListener('change', () => {
  state.sort = sortSelect.value;
  renderCatalog();
});

function resetFilters() {
  state.query = '';
  state.brand = 'All';
  state.lineup = 'All';
  searchInput.value = '';
  updateQueryInAddressBar();
  setBrandPickerExpanded(true);
  updateBrandPicker('All');
  renderCatalog();
}

document.querySelector('#clear-filters').addEventListener('click', (event) => {
  event.preventDefault();
  resetFilters();
});
document.querySelector('#empty-reset').addEventListener('click', resetFilters);
document.querySelector('#all-brands').addEventListener('click', () => setBrandFilter('All'));
brandPickerToggle.addEventListener('click', () => {
  const expanded = brandPickerToggle.getAttribute('aria-expanded') === 'true';
  setBrandPickerExpanded(!expanded);
});
floatingBrandAccess.addEventListener('click', () => {
  setBrandPickerExpanded(true);
  brandFinder.scrollIntoView({ behavior: 'auto', block: 'start' });
  brandPickerToggle.focus({ preventScroll: true });
});
const brandPickerObserver = new IntersectionObserver(([entry]) => {
  const isVisible = !entry.isIntersecting && !brandFinder.hidden;
  floatingBrandAccess.classList.toggle('is-visible', isVisible);
  floatingBrandAccess.inert = !isVisible;
  floatingBrandAccess.setAttribute('aria-hidden', String(!isVisible));
}, { threshold: 0 });
brandPickerObserver.observe(brandFinderBar);
document.querySelector('#compare-button').addEventListener('click', () => {
  renderComparison();
  compareDialog.showModal();
});
document.querySelector('#clear-compare').addEventListener('click', () => {
  state.compareIds.clear();
  renderCatalog();
  renderCompareTray();
});
document.querySelectorAll('[data-close-dialog]').forEach((button) => {
  button.addEventListener('click', () => button.closest('dialog').close());
});

document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

renderBrandFinder();
renderCatalog();
renderCompareTray();
window.addEventListener('hashchange', renderRoute);
renderRoute();
