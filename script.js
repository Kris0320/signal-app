/* ============================================================
   Signal — prototype interactions
   Scope: Feed, Search, Saved, Detail. 2 bottom tabs.
   ============================================================ */

(() => {
  // ----------------------------------------------------------
  // Data: sources, events, tag taxonomy
  // ----------------------------------------------------------
  const SOURCES = {
    IC:  { name: "Imperial",               cls: "src-IC",  url: "https://www.imperial.ac.uk/events/" },
    EB:  { name: "Eventbrite",             cls: "src-EB",  url: "https://www.eventbrite.co.uk/d/united-kingdom--london/events/" },
    MU:  { name: "Meetup",                 cls: "src-MU",  url: "https://www.meetup.com/find/?location=gb--london" },
    UCL: { name: "UCL",                    cls: "src-UCL", url: "https://www.ucl.ac.uk/events/" },
    LSE: { name: "LSE",                    cls: "src-LSE", url: "https://www.lse.ac.uk/events/search-events" },
    RCA: { name: "RCA",                    cls: "src-RCA", url: "https://www.rca.ac.uk/news-and-events/events/" },
    KCL: { name: "King's College",         cls: "src-KCL", url: "https://www.kcl.ac.uk/events/events-calendar" },
    ATI: { name: "Alan Turing Institute",  cls: "src-ATI", url: "https://www.turing.ac.uk/events" },
    WC:  { name: "Wellcome Collection",    cls: "src-WC",  url: "https://wellcomecollection.org/events" },
    RS:  { name: "Royal Society",          cls: "src-RS",  url: "https://royalsociety.org/science-events-and-lectures/" },
    BB:  { name: "Barbican",               cls: "src-BB",  url: "https://www.barbican.org.uk/whats-on" },
    RSA: { name: "RSA House",              cls: "src-RSA", url: "https://www.thersa.org/events" },
    WH:  { name: "Wired Health",           cls: "src-WH",  url: "https://wiredhealth.com/" },
    LH:  { name: "Lutyens Hall",           cls: "src-LH",  url: "https://www.google.com/search?q=Lutyens+Hall+London+events" },
    // Hand-curated events for other cities (data/events.curated.json)
    HDX:  { name: "活动行", short: "活动行", cls: "src-HDX",  url: "https://www.huodongxing.com/" },
    LUMA: { name: "Luma",   short: "Luma",   cls: "src-LUMA", url: "https://luma.com/" },
  };

  // ISO date strings so "today / this week" can be computed against a fixed
  // anchor — keeps the prototype deterministic regardless of the real date.
  // "Today" is the real day (the prototype once pinned it to 2026-05-12, which broke 今天 / 本周 and kept past events).
  const TODAY = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; })();
  const RECENT_SEARCHES_KEY = "signal.recentSearches";

  // Event data is loaded from data/events.json at init() time.
  let EVENTS = [];
  let eventsSignature = "";
  const EVENTS_REFRESH_MS = 5 * 60 * 1000;

  // ----------------------------------------------------------
  // State
  // ----------------------------------------------------------
  const state = {
    screen: "articles",
    feedFilters: new Set(),           // quick filters: today, week, free, inperson
    searchTagFilters: new Set(),      // tag/source filters from search chips
    searchSources: new Set(),         // source filter keys
    searchQuery: "",
    saved: new Set((window.SignalStore?.list("events") || []).map(x => x.id)),  // kept on this device (saved-store.js)
    savedView: "date",                // date | match | source
    recentSearches: loadRecentSearches(),
    currentEventId: null,
    // The switch picks a country; each event shows its city as a tag (owner's call, 2026-12-02: few events per city).
    region: (() => { try { const c = localStorage.getItem("signal.region"); return ["China", "UK", "US"].includes(c) ? c : "China";  /* REGIONS is declared below */ } catch { return "China"; } })(),
    city: (() => { try { return localStorage.getItem("signal.city") || ""; } catch { return ""; } })(),  // "" = the whole country
  };

  function loadRecentSearches() {
    try {
      const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(Boolean).slice(0, 5) : [];
    } catch {
      return [];
    }
  }

  function saveRecentSearches() {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(state.recentSearches.slice(0, 5)));
  }

  // Only cities whose AI events someone actually collects are listed (PRD v1.1). London comes from the automatic
  // fetch; the others from data/events.curated.json, gathered by hand from public listings.
  const CITY_ZH = { Beijing: "北京", Shanghai: "上海", Shenzhen: "深圳", Hangzhou: "杭州", London: "伦敦", NewYork: "纽约", SiliconValley: "硅谷" };
  const REGIONS = ["China", "UK", "US"];
  const REGION_ZH = { China: "中国", UK: "英国", US: "美国" };
  const REGION_OF = { Beijing: "China", Shanghai: "China", Shenzhen: "China", Hangzhou: "China", London: "UK", NewYork: "US", SiliconValley: "US" };
  const REGION_KEY = "signal.region";
  // Third step of the events image ladder: a photo of the city (Wikimedia Commons, free licences; linked).
  const CITY_IMG = {
    Beijing: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Skyline_of_Beijing_CBD_with_B-5906_approaching_%2820211016171955%29_%281%29.jpg/330px-Skyline_of_Beijing_CBD_with_B-5906_approaching_%2820211016171955%29_%281%29.jpg",
    Shanghai: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/Huangpu_Park_20124-Shanghai_%2832208802494%29.jpg/330px-Huangpu_Park_20124-Shanghai_%2832208802494%29.jpg",
    Shenzhen: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e3/Commercial_area_of_futian_to_east2020.jpg/330px-Commercial_area_of_futian_to_east2020.jpg",
    Hangzhou: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/%E6%9D%AD%E5%B7%9E%E9%92%B1%E6%B1%9F%E6%96%B0%E5%9F%8E_4_%28cropped%29.jpg/330px-%E6%9D%AD%E5%B7%9E%E9%92%B1%E6%B1%9F%E6%96%B0%E5%9F%8E_4_%28cropped%29.jpg",
    London: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/67/London_Skyline_%28125508655%29.jpeg/330px-London_Skyline_%28125508655%29.jpeg",
    NewYork: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/View_of_Empire_State_Building_from_Rockefeller_Center_New_York_City_dllu_%28cropped%29.jpg/330px-View_of_Empire_State_Building_from_Rockefeller_Center_New_York_City_dllu_%28cropped%29.jpg",
    SiliconValley: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Silicon_Valley%2C_facing_southward_towards_Downtown_San_Jose%2C_2014_%28cropped%29.jpg/330px-Silicon_Valley%2C_facing_southward_towards_Downtown_San_Jose%2C_2014_%28cropped%29.jpg",
  };
  // Events image ladder (owner's call, 2026-12-02): the event's own poster, then the organiser's image, then a photo
  // of the city, and only then the date-and-city tile. Each step falls through when an image fails to load.
  const eventImages = ev => [ev.image, ev.orgImage, CITY_IMG[cityOf(ev)]].filter(Boolean);
  const cityOf = ev => ev.city || "London";  // the automatic fetch only covers London
  const regionOf = ev => REGION_OF[cityOf(ev)] || "UK";
  const regionCities = r => Object.keys(REGION_OF).filter(c => REGION_OF[c] === r).map(c => CITY_ZH[c]).join("、");
  const cityLabel = r => `${REGION_ZH[r] || r} · AI 活动`;
  // The place shown: a city when one is chosen, else the whole country (two-level picker, 2026-12-03).
  const placeLabel = () => (state.city ? `${CITY_ZH[state.city] || state.city} · AI 活动` : cityLabel(state.region));
  const cityTag = ev => `<span class="event-city">${escapeHTML(CITY_ZH[cityOf(ev)] || cityOf(ev))}</span>`;

  const FEED_QUICK_FILTERS = [
    { id: "today",    label: "今天" },
    { id: "week",     label: "本周" },
    { id: "free",     label: "免费" },
    { id: "inperson", label: "线下" },
    { id: "online",   label: "线上" },
  ];

  const SEARCH_CATEGORY_CHIPS = [
    { id: "thisweek", label: "本周" },
    { id: "format",   label: "形式" },
    { id: "price",    label: "价格" },
    { id: "free",     label: "免费" },
  ];

  const SAVED_VIEWS = [
    { id: "date",   label: "按日期" },
    { id: "match",  label: "按匹配度" },
    { id: "source", label: "按来源" },
  ];

  // ----------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function fmtTime(d) {
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  }
  const WEEKDAY = "日一二三四五六";
  function fmtShortDay(d) {  // 12月1日 周二
    return `${d.getMonth() + 1}月${d.getDate()}日 周${WEEKDAY[d.getDay()]}`;
  }
  function isSameDay(a, b) {
    return a.getFullYear() === b.getFullYear()
      && a.getMonth() === b.getMonth()
      && a.getDate() === b.getDate();
  }
  function isThisWeek(d) {
    const diff = Math.floor((d - TODAY) / 86400000);
    return diff >= 0 && diff < 7;
  }
  function priceLabel(p) { return p === 0 ? "免费" : `£${p}`; }
  function durationLabel(m) {
    if (m < 60) return `${m} 分钟`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem ? `${h} 小时 ${rem} 分钟` : `${h} 小时`;
  }
  function sourceMeta(key) { return SOURCES[key] || { name: key, cls: "" }; }

  function badgeHTML(srcKey, size) {
    const s = sourceMeta(srcKey);
    const cls = size === "lg" ? " source-badge--lg" : (size === "xs" ? " source-badge--xs" : "");
    return `<span class="source-badge${cls} ${s.cls}">${s.short || srcKey}</span>`;
  }

  function escapeAttr(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  }

  function escapeHTML(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function imageFocus(ev) {
    const image = ev.image || "";
    if (
      image.includes("cara-event-web-banner")
      || image.includes("imperialinaugural-eventbritebanner")
      || image.includes("ide-seminars-dr-hiral-shah-tv")
      // Imperial seminar banner template: title block on the left, speaker
      // portrait on the right — prefer the portrait in the square thumbnail.
      || image.includes("seminar-banner-imperial-events-page")
    ) {
      return "right center";
    }
    if (
      image.includes("staffround25-26event")
      || image.includes("events-placeholder")
      || image.includes("the-role-of-algorithms")
    ) {
      return "left center";
    }
    return "center";
  }

  function imageScale(ev) {
    const image = ev.image || "";
    if (image.includes("stag-beetle-loggery")) return "1.18";
    if (
      image.includes("cara-event-web-banner")
      || image.includes("ide-seminars-dr-hiral-shah-tv")
    ) {
      return "1.1";
    }
    return "1";
  }

  function detailImageScale(ev) {
    const image = ev.image || "";
    if (image.includes("stag-beetle-loggery")) return "1.06";
    return "1";
  }

  function imageStyle(ev) {
    return ` style="--image-focus: ${escapeAttr(imageFocus(ev))}; --image-scale: ${escapeAttr(imageScale(ev))}; --detail-image-scale: ${escapeAttr(detailImageScale(ev))}"`;
  }

  function detailTagItems(tags) {
    const seen = new Set();
    return (tags || [])
      .flatMap(tag => String(tag).split(","))
      .map(tag => tag.trim())
      .filter(tag => {
        const key = tag.toLowerCase();
        if (!tag || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  // Thumbnail: the event's own poster; without one, the date and city, so tiles still tell events apart
  // (a row of identical source names did not, owner's note 2026-12-02).
  function dateTileInner(ev) {
    const d = eventDate(ev);
    return `<b class="date-tile__day">${d.getDate()}</b><small class="date-tile__sub">${d.getMonth() + 1}月 · ${escapeHTML(CITY_ZH[cityOf(ev)] || "")}</small>`;
  }
  // <img> that walks the ladder: on error it tries the next address in data-next, then shows the date tile.
  function ladderImg(ev, styleAttr) {
    const [first, ...rest] = eventImages(ev);
    const tile = escapeAttr(dateTileInner(ev)).replace(/'/g, "&#39;");
    return `<img src="${escapeAttr(first)}" alt="" loading="lazy" referrerpolicy="no-referrer"${styleAttr} onload="SignalFrame(this)" data-next="${escapeAttr(rest.join(" "))}" onerror="const n=this.dataset.next.split(' ').filter(Boolean);if(n.length){this.dataset.next=n.slice(1).join(' ');this.removeAttribute('style');this.src=n[0];}else{const t=this.parentElement;t.classList.remove('event-card__thumb--img','detail-media--has-image');t.classList.add('date-tile');t.innerHTML='${tile}';}">`;
  }
  function thumbHTML(ev) {
    if (eventImages(ev).length) {
      return `<span class="event-card__thumb event-card__thumb--img">${ladderImg(ev, ev.image ? imageStyle(ev) : "")}</span>`;
    }
    return `<span class="event-card__thumb date-tile">${dateTileInner(ev)}</span>`;
  }

  function eventDate(ev) { return new Date(ev.date); }

  // The events tab shows AI-related events only (PRD v1.1, 2026-12-01). The data pipeline is unchanged; this
  // filter decides. An event counts if its title names AI, or one of its tags is exactly AI / Artificial
  // intelligence, or its description names AI at least twice. One passing mention, a programme name such as
  // "MSc ... & AI", or "data science" / "algorithms" alone do not count.
  const AI_TERMS = /\b(AI|A\.I\.|artificial intelligence|machine learning|deep learning|LLMs?|large language models?|generative|GenAI|ChatGPT|neural networks?|chatbots?|AI agents?)\b/gi;
  function isAIEvent(ev) {
    if (ev.curated) return true;  // collected by hand from AI listings
    if ((ev.title || "").match(AI_TERMS)) return true;
    if ((ev.tags || []).some(t => /^(AI|artificial intelligence)$/i.test(String(t).trim()))) return true;
    return ((ev.desc || "").match(AI_TERMS) || []).length >= 2;
  }

  // ----------------------------------------------------------
  // Ranking
  // ----------------------------------------------------------
  function isRealEvent(ev) {
    return /^[a-z]+:/i.test(ev.id || "");
  }
  // Past events leave the lists by themselves; saved ones stay on the Saved page and its calendar.
  function isUpcoming(ev) {
    const d = new Date(ev.date);
    d.setHours(0, 0, 0, 0);
    return !(d < TODAY);
  }

  function compareEvents(a, b) {  // soonest first
    return new Date(a.date) - new Date(b.date);
  }

  function activeSourceKeys() {
    return Object.keys(SOURCES).filter(key => EVENTS.some(ev => ev.source === key));
  }

  // ----------------------------------------------------------
  // Filtering
  // ----------------------------------------------------------
  // A listing that gave only a date: say so instead of showing midnight.
  const timeText = ev => (ev.timeKnown === false ? "时间见活动页" : fmtTime(eventDate(ev)));
  const priceText = ev => (ev.price == null ? "价格见活动页" : priceLabel(ev.price));

  const isHiddenEvent = ev => !!window.SignalStore?.has("hidden", "event:" + ev.id);  // 不感兴趣 (left swipe)
  function matchesFeedFilters(ev) {
    if (!isUpcoming(ev)) return false;
    if (regionOf(ev) !== state.region) return false;
    if (state.city && cityOf(ev) !== state.city) return false;
    if (isHiddenEvent(ev)) return false;
    const d = eventDate(ev);
    if (state.feedFilters.has("today") && !isSameDay(d, TODAY)) return false;
    if (state.feedFilters.has("week") && !isThisWeek(d)) return false;
    if (state.feedFilters.has("free") && ev.price !== 0) return false;
    if (state.feedFilters.has("inperson") && ev.format !== "In person") return false;
    if (state.feedFilters.has("online") && ev.format !== "Online") return false;
    return true;
  }

  function matchesSearch(ev) {
    if (state.searchQuery) {
      const q = state.searchQuery.trim().toLowerCase();
      const hay = [
        ev.title, ev.desc, ev.venue, ev.area,
        sourceMeta(ev.source).name,
        ...ev.tags,
      ].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (state.searchSources.size > 0 && !state.searchSources.has(ev.source)) return false;

    const tagFilters = state.searchTagFilters;
    if (tagFilters.has("thisweek") && !isThisWeek(eventDate(ev))) return false;
    if (tagFilters.has("free") && ev.price !== 0) return false;
    return true;
  }

  // ----------------------------------------------------------
  // Renderers
  // ----------------------------------------------------------
  function renderChip(c, selected, count) {
    const sel = selected ? " is-selected" : "";
    const countTxt = count !== undefined ? ` · ${count}` : "";
    return `
      <button class="chip${sel}" data-chip="${c.id}" role="tab" aria-selected="${selected}">
        <span class="chip__check" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>
        </span>
        <span class="chip__label">${c.label}${countTxt}</span>
      </button>
    `;
  }

  function renderFeedChips() {
    const host = $("#feed-chips");
    host.innerHTML = FEED_QUICK_FILTERS
      .map(c => renderChip(c, state.feedFilters.has(c.id)))
      .join("");
  }

  function renderSearchChips() {
    const host = $("#search-chips");
    const selectedCount = state.searchTagFilters.size + state.searchSources.size;
    const filtersChip = {
      id: "__filtersbadge",
      label: selectedCount > 0 ? `筛选 · ${selectedCount}` : "筛选",
    };
    const chips = [filtersChip, ...SEARCH_CATEGORY_CHIPS];
    host.innerHTML = chips.map(c => {
      const isSel = c.id === "__filtersbadge"
        ? selectedCount > 0
        : state.searchTagFilters.has(c.id);
      return renderChip(c, isSel);
    }).join("");
  }

  function renderSourceChips() {
    const host = $("#source-chips");
    const keys = activeSourceKeys();
    for (const key of [...state.searchSources]) {
      if (!keys.includes(key)) state.searchSources.delete(key);
    }
    host.innerHTML = keys.map(key => {
      const s = sourceMeta(key);
      const sel = state.searchSources.has(key) ? " is-selected" : "";
      return `
        <button class="chip${sel}" data-source="${key}" aria-pressed="${state.searchSources.has(key)}">
          <span class="chip__check"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg></span>
          ${badgeHTML(key)}
          <span>${s.name}</span>
        </button>
      `;
    }).join("");
  }

  function renderSegmented() {
    const host = $("#saved-segmented");
    host.innerHTML = SAVED_VIEWS
      .map(v => renderChip(v, state.savedView === v.id))
      .join("");
  }

  // A small bookmark at the end of the meta row: filled when saved, outline when not. Information only;
  // saving is the left swipe (swipe.js) or the detail page. Unknown details are simply left out of the row.
  // Saved status as part of the meta text (a small icon + 已收藏), not a separate button-like icon (owner, 2026-12-02).
  const savedMark = saved => (saved ? `<span class="dot"></span><span class="saved-tag"><svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M6 3h12v18l-6-3-6 3V3z"/></svg>已收藏</span>` : "");

  function renderEventCard(ev) {
    const d = eventDate(ev);
    const saved = state.saved.has(ev.id);
    const priceClass = ev.price === 0 ? " is-free" : "";
    return `
      <article class="event-card event-card--swipe" data-event="${ev.id}">
        ${thumbHTML(ev)}
        <div class="event-card__body">
          <h3 class="event-card__title">${escapeHTML(ev.title)}</h3>
          <div class="event-card__meta">
            ${cityTag(ev)}
            ${badgeHTML(ev.source, "xs")}
            <span class="dot"></span>
            <span>${fmtShortDay(d)}</span>
            ${ev.timeKnown === false ? "" : `<span class="dot"></span><span>${fmtTime(d)}</span>`}
            ${ev.price == null ? "" : `<span class="dot"></span><span class="event-card__price${priceClass}">${priceLabel(ev.price)}</span>`}
            ${savedMark(saved)}
          </div>
        </div>
      </article>
    `;
  }

  function renderFeed() {
    const list = EVENTS
      .filter(matchesFeedFilters)
      .sort(compareEvents);
    const host = $("#feed-list");
    const hiddenHere = EVENTS.filter(ev => regionOf(ev) === state.region && isHiddenEvent(ev)).length;
    host.innerHTML = list.map(renderEventCard).join("")
      + (hiddenHere ? `<button class="list-hidden" data-unhide-events>已隐藏 ${hiddenHere} 个不感兴趣的活动 · 恢复</button>` : "");
    $("#feed-empty").classList.toggle("hidden", list.length > 0);
  }

  function renderSearchResults() {
    const host = $("#search-results");
    const label = $("#search-results-label");
    const showResults =
      state.searchQuery.length > 0
      || state.searchSources.size > 0
      || state.searchTagFilters.size > 0;

    if (!showResults) {
      host.innerHTML = "";
      label.hidden = true;
      return;
    }
    const list = EVENTS.filter(matchesSearch).sort(compareEvents);
    label.hidden = false;
    if (list.length === 0) {
      host.innerHTML = `<div class="empty"><p>没有符合这次搜索的 AI 活动。</p></div>`;
      return;
    }
    host.innerHTML = list.map(renderEventCard).join("");
  }

  function renderRecent() {
    const host = $("#recent-list");
    if (state.recentSearches.length === 0) {
      host.innerHTML = "";
      return;
    }
    host.innerHTML = state.recentSearches.map(q => `
      <li class="recent-item" data-recent="${escapeAttr(q)}">
        <span class="recent-item__icon">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 12a9 9 0 1 0 3-6.7"/>
            <path d="M3 3v5h5"/>
            <path d="M12 7v5l3 2"/>
          </svg>
        </span>
        <span class="recent-item__text">${escapeHTML(q)}</span>
        <span class="recent-item__arrow">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17l10-10"/><path d="M9 7h8v8"/></svg>
        </span>
      </li>
    `).join("");
  }

  function renderSaved() {
    const items = EVENTS.filter(ev => state.saved.has(ev.id));
    const host = $("#saved-list");
    const empty = $("#saved-empty");

    if (items.length === 0) {
      host.innerHTML = "";
      empty.classList.remove("hidden");
      updateClashCard(0);
      return;
    }
    empty.classList.add("hidden");
    updateClashCard(items.length);

    // Group based on savedView
    let groups;
    if (state.savedView === "date") {
      groups = groupSavedByDate(items);
    } else if (state.savedView === "source") {
      groups = groupSavedBySource(items);
    } else {
      groups = groupSavedByMatch(items);
    }

    host.innerHTML = groups.map(g => `
      <div class="saved-group">
        <div class="saved-group-label">${g.label}</div>
        ${g.items.map(renderSavedItem).join("")}
      </div>
    `).join("");
  }

  function renderSavedItem(ev) {
    const d = eventDate(ev);
    const priceClass = ev.price === 0 ? " is-free" : "";
    return `
      <div class="saved-item" data-event="${ev.id}">
        <div class="saved-item__date">
          <div class="saved-item__date-m">${d.getMonth() + 1}月</div>
          <div class="saved-item__date-d">${d.getDate()}</div>
          <div class="saved-item__date-w">周${WEEKDAY[d.getDay()]}</div>
        </div>
        <div class="saved-item__body">
          <div class="saved-item__title">${ev.title}</div>
          <div class="saved-item__meta">
            ${badgeHTML(ev.source)}
            <span class="dot"></span>
            ${ev.timeKnown === false ? "" : `<span>${fmtTime(d)}</span>`}
            <span class="dot"></span>
            <span>${ev.area}</span>
            <span class="dot"></span>
            ${ev.price == null ? "" : `<span class="event-card__price${priceClass}">${priceLabel(ev.price)}</span>`}
          </div>
        </div>
        <button class="saved-item__save" data-action="toggle-save" data-event="${ev.id}" aria-label="取消收藏">
          <svg viewBox="0 0 24 24" width="22" height="22"
               fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 3h12v18l-6-3-6 3V3z"/>
          </svg>
        </button>
      </div>
    `;
  }

  function groupSavedByDate(items) {
    const sorted = items.slice().sort((a, b) => eventDate(a) - eventDate(b));
    const buckets = new Map();
    for (const ev of sorted) {
      const d = eventDate(ev);
      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      const key = `${weekStart.toISOString().slice(0,10)}`;
      const label = `${weekStart.getMonth() + 1}月${weekStart.getDate()}日–${weekEnd.getMonth() + 1}月${weekEnd.getDate()}日`;
      if (!buckets.has(key)) buckets.set(key, { label, items: [] });
      buckets.get(key).items.push(ev);
    }
    return Array.from(buckets.values());
  }

  function groupSavedBySource(items) {
    const buckets = new Map();
    for (const ev of items) {
      const label = sourceMeta(ev.source).name;
      if (!buckets.has(label)) buckets.set(label, { label, items: [] });
      buckets.get(label).items.push(ev);
    }
    return Array.from(buckets.values())
      .map(g => ({ ...g, items: g.items.sort((a, b) => eventDate(a) - eventDate(b)) }));
  }

  function groupSavedByMatch(items) {
    const high = []; const mid = []; const low = [];
    for (const ev of items) {
      if (ev.match >= 85) high.push(ev);
      else if (ev.match >= 75) mid.push(ev);
      else low.push(ev);
    }
    const groups = [];
    if (high.length) groups.push({ label: "很匹配", items: high });
    if (mid.length)  groups.push({ label: "比较匹配", items: mid });
    if (low.length)  groups.push({ label: "一般",     items: low });
    return groups;
  }

  function updateClashCard(count) {
    const title = $("#clash-title");
    const sub = $("#clash-sub");
    if (count === 0) {
      title.textContent = "还没有收藏活动";
      sub.textContent = "点活动右边的书签就能收藏。";
      return;
    }
    const items = EVENTS.filter(ev => state.saved.has(ev.id));
    const clash = detectClash(items);
    if (clash) {
      title.textContent = `${clash} 有时间冲突`;
      sub.textContent = "有两个收藏的活动时间重叠。";
    } else {
      title.textContent = `收藏的 ${count} 个活动没有时间冲突`;
      sub.textContent = "这段时间都安排得开。";
    }
  }

  function detectClash(items) {
    const sorted = items.slice().sort((a, b) => eventDate(a) - eventDate(b));
    for (let i = 0; i < sorted.length - 1; i++) {
      const aStart = eventDate(sorted[i]);
      const aEnd = new Date(aStart.getTime() + sorted[i].durationMin * 60000);
      const bStart = eventDate(sorted[i + 1]);
      if (bStart < aEnd) {
        return fmtShortDay(aStart);
      }
    }
    return null;
  }

  // ----------------------------------------------------------
  // Detail screen
  // ----------------------------------------------------------
  function openDetail(eventId) {
    const ev = EVENTS.find(e => e.id === eventId);
    if (!ev) return;
    closeCalendarDrawer();
    closeSavedCalendar();
    state.currentEventId = eventId;
    const d = eventDate(ev);
    const s = sourceMeta(ev.source);

    const media = $("#detail-media");
    if (eventImages(ev).length) {
      media.innerHTML = ladderImg(ev, ev.image ? imageStyle(ev) : "");
      media.classList.add("detail-media--has-image");
      media.classList.remove("detail-media--source");
    } else {
      media.classList.remove("detail-media--has-image");
      media.classList.add("detail-media--source", s.cls);
      media.textContent = s.short || ev.source;
    }

    $("#detail-title").textContent = ev.title;
    $("#detail-desc").textContent = ev.desc;
    const sourceTag = `<span class="tag tag--source src-${ev.source}">${s.name}</span>`;
    const tagHTML = detailTagItems(ev.tags).map(t => `<span class="tag" title="${escapeAttr(t)}">${escapeHTML(t)}</span>`).join("");
    $("#detail-tags").innerHTML = `<span class="tag">${escapeHTML(CITY_ZH[cityOf(ev)] || cityOf(ev))}</span>${sourceTag}${tagHTML}`;
    $("#detail-date").textContent = fmtShortDay(d);
    $("#detail-duration").textContent = ev.timeKnown === false ? "具体时间以活动页为准" : `${fmtTime(d)} · ${durationLabel(ev.durationMin)}`;
    $("#detail-venue").textContent = ev.venue;
    $("#detail-price").textContent = priceText(ev);
    $("#detail-open-label").textContent = `去 ${s.name} 报名`;

    const openBtn = $("#detail-open-btn");
    const openUrl = ev.url || s.url || null;
    if (openUrl) {
      openBtn.removeAttribute("disabled");
      openBtn.setAttribute("aria-disabled", "false");
    } else {
      openBtn.setAttribute("disabled", "");
      openBtn.setAttribute("aria-disabled", "true");
    }

    updateDetailSaveState();
    showScreen("detail");
  }

  // For the 我的 overview (saved.js): saved events, soonest first, and opening one (back returns to 我的).
  window.SignalEvents = {
    saved: () => EVENTS.filter(ev => state.saved.has(ev.id)).sort((a, b) => eventDate(a) - eventDate(b)),
    open: id => { state.fromSaved = true; openDetail(id); },
    toggle: id => { toggleSave(id); return state.saved.has(id); },
  };

  function openCurrentEventSource() {
    if (!state.currentEventId) return;
    const ev = EVENTS.find(e => e.id === state.currentEventId);
    if (!ev) return;
    const url = ev.url || sourceMeta(ev.source).url || null;
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function updateDetailSaveState() {
    if (!state.currentEventId) return;
    const saved = state.saved.has(state.currentEventId);
    $$("[data-action='toggle-save-detail']").forEach(btn => {
      const path = btn.querySelector("path");
      if (path) path.setAttribute("fill", saved ? "currentColor" : "none");
      btn.classList.toggle("is-active", saved);
      btn.setAttribute("aria-pressed", String(saved));
    });
  }

  // ----------------------------------------------------------
  // Calendar drawer (opened from Saved date block)
  // ----------------------------------------------------------
  function openCalendarDrawer(eventId) {
    const ev = EVENTS.find(e => e.id === eventId);
    if (!ev) return;
    const d = eventDate(ev);

    $("#drawer-title").textContent = `${d.getMonth() + 1}月${d.getDate()}日 星期${WEEKDAY[d.getDay()]}`;
    $("#cal-month").textContent = `${d.getFullYear()}年${d.getMonth() + 1}月`;
    $("#cal-grid").innerHTML = renderMonthGrid(d);

    $("#drawer-backdrop").classList.remove("hidden");
    $("#calendar-drawer").classList.remove("hidden");
    $("#calendar-drawer").setAttribute("aria-hidden", "false");
  }

  function closeCalendarDrawer() {
    $("#drawer-backdrop").classList.add("hidden");
    $("#calendar-drawer").classList.add("hidden");
    $("#calendar-drawer").setAttribute("aria-hidden", "true");
  }

  function renderMonthGrid(target, opts = {}) {
    const { markedDays = null, selectedDay = null, interactive = false } = opts;
    const year = target.getFullYear();
    const month = target.getMonth();
    const eventDay = opts.eventDay !== undefined ? opts.eventDay : (markedDays ? null : target.getDate());
    const first = new Date(year, month, 1);
    const lead = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevDays = new Date(year, month, 0).getDate();

    const today = new Date();
    const isToday = (y, m, d) =>
      today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;

    const cells = [];
    for (let i = lead - 1; i >= 0; i--) {
      cells.push(`<span class="cal__cell cal__cell--muted"><span class="cal__pip">${prevDays - i}</span></span>`);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const cls = ["cal__cell"];
      const marked = markedDays && markedDays.has(d);
      if (marked) cls.push("cal__cell--has-events");
      if (selectedDay === d) cls.push("cal__cell--selected");
      else if (eventDay === d) cls.push("cal__cell--event");
      else if (isToday(year, month, d)) cls.push("cal__cell--today");
      const attr = interactive ? ` data-day="${d}"` : "";
      cells.push(`<span class="${cls.join(" ")}"${attr}><span class="cal__pip">${d}</span></span>`);
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= trailing; d++) {
      cells.push(`<span class="cal__cell cal__cell--muted"><span class="cal__pip">${d}</span></span>`);
    }
    return cells.join("");
  }

  // ----------------------------------------------------------
  // City picker drawer
  // ----------------------------------------------------------
  // Two levels: country tabs, then 全部 or one city of that country, each with its upcoming event count.
  let pickerRegion = null;
  function renderCityList() {
    const region = pickerRegion || state.region;
    const countIn = c => EVENTS.filter(ev => isUpcoming(ev) && !isHiddenEvent(ev) && regionOf(ev) === region && (!c || cityOf(ev) === c)).length;
    const cities = Object.keys(REGION_OF).filter(c => REGION_OF[c] === region);
    const check = `<span class="city-row__check" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg></span>`;
    const row = (c, label) => {
      const sel = region === state.region && c === (state.city || "") ? " is-current" : "";
      const n = countIn(c);
      return `<li><button class="city-row${sel}" data-region="${region}" data-city="${c}">
        <span class="city-row__label">${label}<small class="city-row__sub">${n ? `${n} 场即将举行` : "暂无即将举行的活动"}</small></span>${check}</button></li>`;
    };
    $("#city-tabs").innerHTML = REGIONS.map(r => `<button class="region-tab${r === region ? " is-on" : ""}" data-region-tab="${r}" role="tab" aria-selected="${r === region}">${REGION_ZH[r] || r}</button>`).join("");
    $("#city-list").innerHTML = row("", `全部${REGION_ZH[region] || region}`) + cities.map(c => row(c, CITY_ZH[c] || c)).join("");
  }

  function openCityDrawer() {
    pickerRegion = state.region;
    renderCityList();
    $("#city-backdrop").classList.remove("hidden");
    $("#city-drawer").classList.remove("hidden");
    $("#city-drawer").setAttribute("aria-hidden", "false");
  }

  function closeCityDrawer() {
    $("#city-backdrop").classList.add("hidden");
    $("#city-drawer").classList.add("hidden");
    $("#city-drawer").setAttribute("aria-hidden", "true");
  }

  function setPlace(region, city) {  // a country, and optionally one of its cities ("" = all of it)
    state.region = region;
    state.city = city || "";
    try { localStorage.setItem(REGION_KEY, region); localStorage.setItem("signal.city", state.city); } catch { /* private mode */ }
    $("#location-label").textContent = placeLabel();
    renderFeed();
    closeCityDrawer();
  }

  // ----------------------------------------------------------
  // Saved calendar drawer
  // ----------------------------------------------------------
  const savedCal = {
    year: TODAY.getFullYear(),
    month: TODAY.getMonth(),
    selectedDay: null,
  };

  function savedItemsForMonth(year, month) {
    return EVENTS.filter(ev => state.saved.has(ev.id))
      .filter(ev => {
        const d = eventDate(ev);
        return d.getFullYear() === year && d.getMonth() === month;
      });
  }

  function savedItemsForDay(year, month, day) {
    return EVENTS.filter(ev => state.saved.has(ev.id))
      .filter(ev => {
        const d = eventDate(ev);
        return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day;
      })
      .sort((a, b) => eventDate(a) - eventDate(b));
  }

  function openSavedCalendar() {
    // Initial month + day: prefer the next upcoming saved event, else today.
    const saved = EVENTS.filter(ev => state.saved.has(ev.id))
      .sort((a, b) => eventDate(a) - eventDate(b));
    const next = saved.find(ev => eventDate(ev) >= TODAY) || saved[0];
    const anchor = next ? eventDate(next) : TODAY;
    savedCal.year = anchor.getFullYear();
    savedCal.month = anchor.getMonth();
    savedCal.selectedDay = anchor.getDate();

    renderSavedCalendar();
    $("#saved-cal-backdrop").classList.remove("hidden");
    $("#saved-calendar-drawer").classList.remove("hidden");
    $("#saved-calendar-drawer").setAttribute("aria-hidden", "false");
  }

  function closeSavedCalendar() {
    $("#saved-cal-backdrop").classList.add("hidden");
    $("#saved-calendar-drawer").classList.add("hidden");
    $("#saved-calendar-drawer").setAttribute("aria-hidden", "true");
  }

  function renderSavedCalendar() {
    const { year, month, selectedDay } = savedCal;
    const monthAnchor = new Date(year, month, 1);
    $("#saved-cal-month").textContent =
      monthAnchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

    const markedDays = new Set(
      savedItemsForMonth(year, month).map(ev => eventDate(ev).getDate())
    );
    $("#saved-cal-grid").innerHTML = renderMonthGrid(monthAnchor, {
      markedDays,
      selectedDay,
      interactive: true,
    });

    renderSavedCalendarDayList();
  }

  function renderSavedCalendarDayList() {
    const { year, month, selectedDay } = savedCal;
    const label = $("#saved-cal-day-label");
    const host = $("#saved-cal-day-list");
    if (!selectedDay) {
      label.textContent = "选一天看看";
      host.innerHTML = "";
      return;
    }
    const d = new Date(year, month, selectedDay);
    label.textContent = `${d.getMonth() + 1}月${d.getDate()}日 周${WEEKDAY[d.getDay()]}的活动`;
    const items = savedItemsForDay(year, month, selectedDay);
    if (items.length === 0) {
      host.innerHTML = `<div class="saved-cal-day__empty">这一天没有收藏的活动。</div>`;
      return;
    }
    host.innerHTML = items.map(renderSavedItem).join("");
  }

  // ----------------------------------------------------------
  // Navigation between screens
  // ----------------------------------------------------------
  function showScreen(name) {
    state.screen = name;
    $$(".screen").forEach(el => {
      el.classList.toggle("is-active", el.dataset.screen === name);
    });

    // Bottom nav reflects only Feed / Saved. When on Search or Detail, leave
    // the most recent of those highlighted so the nav doesn't go blank.
    const navHighlight =
      (name === "feed" || name === "search") ? "feed"
      : (name === "saved") ? "saved"
      : (name === "articles" || name === "article") ? "articles"
      : null;
    $$(".nav-btn").forEach(b => {
      b.classList.toggle("is-active", b.dataset.nav === navHighlight);
    });

    // Hide bottom nav on detail
    $("#bottom-nav").style.display = (name === "detail" || name === "article") ? "none" : "";

    // Refresh dynamic content on enter
    if (name === "feed") renderFeed();
    if (name === "saved") renderSaved();
    if (name === "search") {
      renderRecent();
      renderSearchChips();
      renderSourceChips();
      renderSearchResults();
      setTimeout(() => $("#search-input")?.focus(), 50);
    }
  }

  // ----------------------------------------------------------
  // Save toggle
  // ----------------------------------------------------------
  function toggleSave(eventId) {
    if (state.saved.has(eventId)) state.saved.delete(eventId);
    else state.saved.add(eventId);
    window.SignalStore?.toggle("events", eventId);  // persist, so saves survive a reload

    // Re-render any list visible
    renderFeed();
    renderSearchResults();
    renderSaved();
    if (state.currentEventId === eventId) updateDetailSaveState();
    if (!$("#saved-calendar-drawer").classList.contains("hidden")) {
      renderSavedCalendar();
    }
  }

  // ----------------------------------------------------------
  // Event wiring (delegated)
  // ----------------------------------------------------------
  function wireEvents() {
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-action]");
      if (t) {
        const action = t.dataset.action;
        if (action === "open-search") { showScreen("search"); return; }
        if (action === "close-search") { showScreen("feed"); return; }
        if (action === "close-detail") {
          const back = state.fromSaved || (state.saved.has(state.currentEventId) && state.screen === "saved");
          state.fromSaved = false;
          showScreen(back ? "saved" : "feed");
          return;
        }
        if (action === "toggle-save") {
          e.stopPropagation();
          toggleSave(t.dataset.event);
          return;
        }
        if (action === "toggle-save-detail") {
          if (state.currentEventId) toggleSave(state.currentEventId);
          return;
        }
        if (action === "share-detail") {
          shareCurrentEvent();
          return;
        }
        if (action === "open-source") {
          openCurrentEventSource();
          return;
        }
        if (action === "reset-feed-filters") {
          state.feedFilters.clear();
          renderFeedChips();
          renderFeed();
          return;
        }
        if (action === "go-feed") { showScreen("feed"); return; }
        if (action === "open-city") { openCityDrawer(); return; }
        if (action === "close-city") { closeCityDrawer(); return; }
        if (action === "close-drawer") { closeCalendarDrawer(); return; }
        if (action === "open-saved-calendar") { openSavedCalendar(); return; }
        if (action === "close-saved-calendar") { closeSavedCalendar(); return; }
        if (action === "saved-cal-prev") {
          savedCal.month -= 1;
          if (savedCal.month < 0) { savedCal.month = 11; savedCal.year -= 1; }
          savedCal.selectedDay = null;
          renderSavedCalendar();
          return;
        }
        if (action === "saved-cal-next") {
          savedCal.month += 1;
          if (savedCal.month > 11) { savedCal.month = 0; savedCal.year += 1; }
          savedCal.selectedDay = null;
          renderSavedCalendar();
          return;
        }
      }

      // City picker row → set location and close
      const tab = e.target.closest("[data-region-tab]");
      if (tab) { pickerRegion = tab.dataset.regionTab; renderCityList(); return; }
      const cityRow = e.target.closest(".city-row[data-city]");
      if (cityRow) {
        setPlace(cityRow.dataset.region, cityRow.dataset.city);
        return;
      }

      // Saved-calendar day cell selection
      const dayCell = e.target.closest("#saved-cal-grid .cal__cell[data-day]");
      if (dayCell) {
        savedCal.selectedDay = parseInt(dayCell.dataset.day, 10);
        renderSavedCalendar();
        return;
      }

      // Date block in Saved → per-event calendar drawer
      // (skip when the date block lives inside the Saved-calendar sheet,
      // since stacking another drawer on top would be confusing)
      const dateBlock = e.target.closest(".saved-item__date");
      if (dateBlock && !dateBlock.closest("#saved-calendar-drawer")) {
        e.stopPropagation();
        const row = dateBlock.closest(".saved-item");
        if (row) openCalendarDrawer(row.dataset.event);
        return;
      }

      // Card click → detail
      const card = e.target.closest(".event-card, .saved-item");
      if (card && !e.target.closest("[data-action='toggle-save']")) {
        openDetail(card.dataset.event);
        return;
      }

      // Feed chips
      const feedChip = e.target.closest("#feed-chips .chip");
      if (feedChip) {
        const id = feedChip.dataset.chip;
        if (state.feedFilters.has(id)) state.feedFilters.delete(id);
        else state.feedFilters.add(id);
        renderFeedChips();
        renderFeed();
        return;
      }

      // Search category chips
      const searchChip = e.target.closest("#search-chips .chip");
      if (searchChip) {
        const id = searchChip.dataset.chip;
        if (id === "__filtersbadge") {
          // Tapping the filters badge clears all search filters as a quick reset
          if (state.searchTagFilters.size + state.searchSources.size > 0) {
            state.searchTagFilters.clear();
            state.searchSources.clear();
            renderSearchChips();
            renderSourceChips();
            renderSearchResults();
          }
          return;
        }
        if (state.searchTagFilters.has(id)) state.searchTagFilters.delete(id);
        else state.searchTagFilters.add(id);
        renderSearchChips();
        renderSearchResults();
        return;
      }

      // Source chips
      const sourceChip = e.target.closest("#source-chips .chip");
      if (sourceChip) {
        const key = sourceChip.dataset.source;
        if (state.searchSources.has(key)) state.searchSources.delete(key);
        else state.searchSources.add(key);
        renderSearchChips();
        renderSourceChips();
        renderSearchResults();
        return;
      }

      // Saved segmented
      const seg = e.target.closest("#saved-segmented .chip");
      if (seg) {
        state.savedView = seg.dataset.chip;
        renderSegmented();
        renderSaved();
        return;
      }

      // Recent search → fill input
      const recent = e.target.closest("[data-recent]");
      if (recent) {
        const q = recent.dataset.recent;
        $("#search-input").value = q;
        state.searchQuery = q;
        renderSearchResults();
        return;
      }

      // Bottom nav
      const navBtn = e.target.closest(".nav-btn");
      if (navBtn) {
        showScreen(navBtn.dataset.nav);
        return;
      }
    });

    // Keyboard: enter on search trigger
    $(".search-trigger")?.addEventListener("keydown", (e) => {   // the old search field (gone since the header redesign)
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        showScreen("search");
      }
    });

    // Search input
    $("#search-input").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderSearchResults();
    });
    $("#search-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const q = state.searchQuery.trim();
        if (q && !state.recentSearches.includes(q)) {
          state.recentSearches.unshift(q);
          state.recentSearches = state.recentSearches.slice(0, 5);
          saveRecentSearches();
          renderRecent();
        }
      }
    });
  }

  // ----------------------------------------------------------
  // Share (navigator.share with copy-link fallback)
  // ----------------------------------------------------------
  async function shareCurrentEvent() {
    if (!state.currentEventId) return;
    const ev = EVENTS.find(e => e.id === state.currentEventId);
    if (!ev) return;

    const url = window.location.href;
    const shareData = {
      title: ev.title,
      text: `${ev.title} — ${fmtShortDay(eventDate(ev))} · ${ev.area}`,
      url,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        // user cancelled — exit silently
        if (err && err.name === "AbortError") return;
        // otherwise fall through to copy fallback
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      showToast("链接已复制");
    } catch (_) {
      showToast("分享失败");
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const t = $("#toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.remove("hidden");
    // next frame so the transition runs
    requestAnimationFrame(() => t.classList.add("is-visible"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.remove("is-visible");
      setTimeout(() => t.classList.add("hidden"), 220);
    }, 1800);
  }

  // ----------------------------------------------------------
  // Init
  // ----------------------------------------------------------
  async function loadEvents() {
    const res = await fetch("data/events.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`Failed to load events.json: ${res.status}`);
    const text = await res.text();
    let curated = [], curatedText = "";
    try {  // other cities; optional, so a missing file never blocks London
      const c = await fetch("data/events.curated.json", { cache: "no-cache" });
      if (c.ok) { curatedText = await c.text(); curated = (JSON.parse(curatedText).events || []).map(e => ({ ...e, curated: true, match: e.match || "high" })); }
    } catch { /* keep London only */ }
    return {
      events: [...JSON.parse(text), ...curated],
      signature: text + curatedText,
    };
  }

  function renderAfterEventsChange() {
    $("#location-label").textContent = placeLabel();
    renderFeedChips();
    renderFeed();
    renderSegmented();
    renderSearchChips();
    renderSourceChips();
    renderRecent();
    renderSaved();

    if (state.currentEventId && EVENTS.some(ev => ev.id === state.currentEventId)) {
      openDetail(state.currentEventId);
    } else if (state.screen === "detail") {
      showScreen("feed");
    }
  }

  async function refreshEvents() {
    try {
      const next = await loadEvents();
      if (next.signature === eventsSignature) return;
      EVENTS = next.events.filter(isRealEvent).filter(isAIEvent);
      eventsSignature = next.signature;
      renderAfterEventsChange();
      showToast("活动已更新");
    } catch (err) {
      console.warn("Event refresh failed:", err);
    }
  }

  // Long press on an event card: 收藏 / 不感兴趣 (press-menu.js). The card itself only shows whether it is saved.
  function wireSwipe() {
    const host = $("#feed-list");
    window.SignalPress?.attach(host, {
      selector: ".event-card--swipe",
      actions: c => [{ id: "save", label: state.saved.has(c.dataset.event) ? "取消收藏" : "收藏", icon: state.saved.has(c.dataset.event) ? "saved" : "save" }, { id: "hide", label: "不感兴趣", icon: "hide" }],
      onAction: (c, act) => {
        const id = c.dataset.event;
        if (act === "save") { toggleSave(id); showToast(state.saved.has(id) ? "已收藏" : "已取消收藏"); }
        if (act === "hide") { window.SignalStore?.toggle("hidden", "event:" + id); renderFeed(); showToast("已隐藏，可在列表底部恢复"); }
      },
    });
    host.addEventListener("click", e => {
      if (!e.target.closest("[data-unhide-events]")) return;
      e.stopPropagation();
      EVENTS.filter(ev => regionOf(ev) === state.region && isHiddenEvent(ev)).forEach(ev => window.SignalStore.toggle("hidden", "event:" + ev.id));
      renderFeed();
    }, true);
  }

  async function init() {
    wireSwipe();
    $("#location-label").textContent = placeLabel();  // the saved or default country, before events arrive
    try {
      const initial = await loadEvents();
      EVENTS = initial.events.filter(isRealEvent).filter(isAIEvent);
      eventsSignature = initial.signature;
    } catch (err) {
      console.error(err);
      const host = $("#feed-list");
      if (host) {
        host.innerHTML = `<div class="empty"><p>活动加载失败，请刷新再试。</p></div>`;
      }
      return;
    }
    renderFeedChips();
    renderFeed();
    renderSegmented();
    renderSearchChips();
    renderSourceChips();
    renderRecent();
    renderSaved();
    wireEvents();
    // Event detail: system back and, in a home-screen app, a left-edge swipe return like its back button (edge-back.js).
    window.SignalEdgeBack?.attach(document.querySelector('[data-screen="detail"]'), {
      name: "event",
      button: () => document.querySelector('[data-screen="detail"] [data-action="close-detail"]'),
    });
    showScreen(state.screen);  // articles first (PRD v1.1); the events tab is third
    setInterval(refreshEvents, EVENTS_REFRESH_MS);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
