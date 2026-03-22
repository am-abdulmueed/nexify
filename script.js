// API Configuration
const API_BASE_URL = 'https://nexi.k.vu/Nexify-watch/v/api.php';
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/';
const CACHE_DURATION = 1000 * 60 * 60 * 24; // 24 hours

// Cache Management
function cleanupCache() {
  try {
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('nexify_cache_')) {
        const cached = localStorage.getItem(key);
        if (cached) {
          const { timestamp } = JSON.parse(cached);
          if (Date.now() - timestamp > CACHE_DURATION) {
            localStorage.removeItem(key);
          }
        }
      }
    });
  } catch (e) {
    console.warn('Cache cleanup error:', e);
  }
}

// Initialize cache cleanup
cleanupCache();
try {
  Object.keys(localStorage).forEach(key => {
    if (key.startsWith('nexify_cache_')) {
      localStorage.removeItem(key);
    }
  });
} catch (e) {}

// State Management
const state = {
  currentPage: 'home',
  currentCategory: 'all',
  searchQuery: '',
  searchTimeout: null,
  data: {
    trending: [],
    trendingPage: 1,
    homeTrending: [],
    homeTrendingPage: 1,
    homePopular: [],
    homePopularPage: 1,
    homeNowPlaying: [],
    homeNowPlayingPage: 1,
    homeTopRated: [],
    homeTopRatedPage: 1,
    homeUpcoming: [],
    homeUpcomingPage: 1,
    homeOnTheAir: [],
    homeOnTheAirPage: 1,
    popular: [],
    popularPage: 1,
    movies: [],
    moviesPage: 1,
    tv: [],
    tvPage: 1,
    people: []
  },
  favorites: JSON.parse(localStorage.getItem('nexify_favorites') || '[]'),
  previousPage: 'home',
  detailsData: null,
  heroInterval: null,
  heroIndex: 0
};

// API Functions
async function fetchAPI(action, params = {}) {
  const cacheKey = `nexify_cache_${action}_${JSON.stringify(params)}`;

  // Try to get from cache first
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const { timestamp, data } = JSON.parse(cached);
      if (Date.now() - timestamp < CACHE_DURATION) {
        return data;
      } else {
        localStorage.removeItem(cacheKey);
      }
    }
  } catch (e) {
    console.warn('Cache read error:', e);
  }

  try {
    const queryParams = new URLSearchParams({
      action,
      ...params
    });
    
    const response = await fetch(`${API_BASE_URL}?${queryParams}`);
    const data = await response.json();
    
    if (data.error) {
      console.error('API Error:', data.error);
      return null;
    }
    
    // Save to cache
    try {
      localStorage.setItem(cacheKey, JSON.stringify({
        timestamp: Date.now(),
        data
      }));
    } catch (e) {
      if (e.name === 'QuotaExceededError') {
        console.warn('Cache full, clearing old items');
        localStorage.clear(); // Drastic but effective for user experience
        try {
          localStorage.setItem(cacheKey, JSON.stringify({
            timestamp: Date.now(),
            data
          }));
        } catch (retryError) {}
      }
    }
    
    return data;
  } catch (error) {
    console.error('Fetch Error:', error);
    return null;
  }
}

function getImageUrl(path, size = 'w500') {
  if (!path) return 'https://via.placeholder.com/500x750/000000/666666?text=No+Image';
  return `${IMAGE_BASE_URL}${size}${path}`;
}

// Navigation
function navigate(page, category = 'all') {
  state.currentPage = page;
  state.currentCategory = category;
  
  // Update active nav link
  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.remove('active');
    if (link.dataset.page === page) {
      link.classList.add('active');
    }
  });
  
  render();
}

// Render Functions
async function render() {
  const content = document.getElementById('content');
  content.innerHTML = '<div class="loading"><i class="ri-loader-4-line"></i></div>';
  
  switch (state.currentPage) {
    case 'home':
      await renderHomePage();
      break;
    case 'trending':
      await renderTrendingPage();
      break;
    case 'popular':
      await renderPopularPage();
      break;
    case 'movies':
      await renderMoviesPage();
      break;
    case 'tv':
      await renderTVPage();
      break;
    case 'people':
      await renderPeoplePage();
      break;
    case 'favorites':
      renderFavoritesPage();
      break;
    case 'details':
      await renderDetailsPage();
      break;
  }
}

async function renderHomePage() {
  await fetchHomeTrending(state.currentCategory, state.data.homeTrendingPage);

  // Fetch additional sections
  const [popularData, nowPlayingData, topRatedData, upcomingData, onTheAirData] = await Promise.all([
    fetchAPI('popular', { type: 'movie', page: 1 }),
    fetchAPI('now_playing', { type: 'movie', page: 1 }),
    fetchAPI('top_rated', { type: 'movie', page: 1 }),
    fetchAPI('upcoming', { type: 'movie', page: 1 }),
    fetchAPI('on_the_air', { type: 'tv', page: 1 })
  ]);

  const popular = (popularData?.results || []).map(i => ({ ...i, media_type: 'movie' }));
  const nowPlaying = (nowPlayingData?.results || []).map(i => ({ ...i, media_type: 'movie' }));
  const topRated = (topRatedData?.results || []).map(i => ({ ...i, media_type: 'movie' }));
  const upcoming = (upcomingData?.results || []).map(i => ({ ...i, media_type: 'movie' }));
  const onTheAir = (onTheAirData?.results || []).map(i => ({ ...i, media_type: 'tv' }));
  state.data.homePopular = popular;
  state.data.homePopularPage = 1;
  state.data.homeNowPlaying = nowPlaying;
  state.data.homeNowPlayingPage = 1;
  state.data.homeTopRated = topRated;
  state.data.homeTopRatedPage = 1;
  state.data.homeUpcoming = upcoming;
  state.data.homeUpcomingPage = 1;
  state.data.homeOnTheAir = onTheAir;
  state.data.homeOnTheAirPage = 1;

  const content = document.getElementById('content');
  
  if (state.data.homeTrending.length === 0) {
     content.innerHTML = '<div class="section"><p>No trending content available.</p></div>';
     return;
  }

  const randomItem = state.data.homeTrending[Math.floor(Math.random() * state.data.homeTrending.length)];
  const mediaType = randomItem.media_type || 'movie';
  
  const createSection = (title, items, id) => {
    if (!items || items.length === 0) return '';
    return `
      <div class="section">
        <div class="section-header">
          <h2 class="section-title">${title}</h2>
        </div>
        <div class="horizontal-scroll" id="${id}">
          ${items.map(item => createHorizontalCard(item)).join('')}
        </div>
      </div>
    `;
  };

  content.innerHTML = `
    <div class="hero-section">
      <div class="hero-background" style="background-image: url('${getImageUrl(randomItem.backdrop_path, 'original')}')"></div>
      <div class="hero-content">
        <img src="${getImageUrl(randomItem.poster_path)}" alt="${randomItem.title || randomItem.name}" class="hero-poster" />
        <div class="hero-info">
          <h1 class="hero-title">${randomItem.title || randomItem.name}</h1>
          <div class="hero-meta">
            <span class="hero-score">${Math.round(randomItem.vote_average * 10)}%</span>
            <span>${randomItem.release_date || randomItem.first_air_date || 'N/A'}</span>
            <span>${mediaType === 'movie' ? 'Movie' : 'TV Show'}</span>
          </div>
          ${randomItem.tagline ? `<p class="hero-tagline">"${randomItem.tagline}"</p>` : ''}
          <p class="hero-overview">${randomItem.overview || 'No overview available.'}</p>
          <div class="hero-buttons">
            <button class="btn btn-primary" data-action="openDetails" data-type="${mediaType}" data-id="${randomItem.id}">
              <i class="ri-information-line"></i> More Info
            </button>
            <button class="btn btn-secondary" data-action="openTrailer" data-type="${mediaType}" data-id="${randomItem.id}">
              <i class="ri-play-line"></i> Play Trailer
            </button>
          </div>
        </div>
      </div>
    </div>
    
    <div class="section">
      <div class="section-header">
        <h2 class="section-title">Trending Now</h2>
        <div class="section-filter">
          <button class="filter-btn ${state.currentCategory === 'all' ? 'active' : ''}" data-action="filterHomeTrending" data-category="all">All</button>
          <button class="filter-btn ${state.currentCategory === 'movie' ? 'active' : ''}" data-action="filterHomeTrending" data-category="movie">Movies</button>
          <button class="filter-btn ${state.currentCategory === 'tv' ? 'active' : ''}" data-action="filterHomeTrending" data-category="tv">TV Shows</button>
        </div>
      </div>
      <div class="horizontal-scroll" id="home-trending-scroll">
        ${state.data.homeTrending.map(item => createHorizontalCard(item)).join('')}
      </div>
    </div>

    ${createSection('Popular Movies', popular, 'home-popular-scroll')}
    ${createSection('Now Playing Movies', nowPlaying, 'home-nowplaying-scroll')}
    ${createSection('Top Rated Movies', topRated, 'home-toprated-scroll')}
    ${createSection('Upcoming Movies', upcoming, 'home-upcoming-scroll')}
    ${createSection('On The Air TV', onTheAir, 'home-ontheair-scroll')}
  `;

  const homeTrendingScroll = document.getElementById('home-trending-scroll');
  let loadingMoreHomeTrending = false;

  homeTrendingScroll.addEventListener('scroll', async () => {
    const { scrollLeft, scrollWidth, clientWidth } = homeTrendingScroll;

    if (scrollLeft + clientWidth >= scrollWidth - 100 && !loadingMoreHomeTrending) {
      loadingMoreHomeTrending = true;

      const loadingIndicator = document.createElement('div');
      loadingIndicator.className = 'loading-more-horizontal';
      loadingIndicator.innerHTML = '<i class="ri-loader-4-line"></i>';
      homeTrendingScroll.appendChild(loadingIndicator);

      try {
        state.data.homeTrendingPage++;
        await fetchHomeTrending(state.currentCategory, state.data.homeTrendingPage);
        // Use insertAdjacentHTML properly
        const newCards = state.data.homeTrending.slice((state.data.homeTrendingPage - 1) * 20).map(item => createHorizontalCard(item)).join('');
        // Remove loading indicator before adding new content to avoid structure issues
        loadingIndicator.remove();
        homeTrendingScroll.insertAdjacentHTML('beforeend', newCards);
      } catch (error) {
        console.error('Error loading more home trending content:', error);
        loadingIndicator.remove();
      } finally {
        loadingMoreHomeTrending = false;
      }
    }
  });
  const attachInfinite = (id, endpoint, type, arrayKey, pageKey) => {
    const el = document.getElementById(id);
    let loading = false;
    el.addEventListener('scroll', async () => {
      const { scrollLeft, scrollWidth, clientWidth } = el;
      if (scrollLeft + clientWidth >= scrollWidth - 100 && !loading) {
        loading = true;
        const loadingIndicator = document.createElement('div');
        loadingIndicator.className = 'loading-more-horizontal';
        loadingIndicator.innerHTML = '<i class="ri-loader-4-line"></i>';
        el.appendChild(loadingIndicator);
        try {
          state.data[pageKey]++;
          const data = await fetchAPI(endpoint, { type, page: state.data[pageKey] });
          const items = (data?.results || []).map(i => ({ ...i, media_type: type }));
          state.data[arrayKey] = [...state.data[arrayKey], ...items];
          const newCards = items.map(item => createHorizontalCard(item)).join('');
          loadingIndicator.remove();
          el.insertAdjacentHTML('beforeend', newCards);
        } catch (err) {
          loadingIndicator.remove();
        } finally {
          loading = false;
        }
      }
    });
  };
  attachInfinite('home-popular-scroll', 'popular', 'movie', 'homePopular', 'homePopularPage');
  attachInfinite('home-nowplaying-scroll', 'now_playing', 'movie', 'homeNowPlaying', 'homeNowPlayingPage');
  attachInfinite('home-toprated-scroll', 'top_rated', 'movie', 'homeTopRated', 'homeTopRatedPage');
  attachInfinite('home-upcoming-scroll', 'upcoming', 'movie', 'homeUpcoming', 'homeUpcomingPage');
  attachInfinite('home-ontheair-scroll', 'on_the_air', 'tv', 'homeOnTheAir', 'homeOnTheAirPage');
  if (state.heroInterval) {
    clearInterval(state.heroInterval);
    state.heroInterval = null;
  }
  state.heroIndex = 0;
  state.heroItems = (state.data.homeTrending || []).slice(0, 7);
  state.updateHero = (item) => {
    const media = item.media_type || 'movie';
    const hero = document.querySelector('.hero-section');
    if (!hero) return;
    const dots = (state.heroItems || []).map((_, idx) => `
      <button 
        class="hero-dot ${idx === state.heroIndex ? 'active' : ''}" 
        data-action="heroDot" 
        data-index="${idx}"
        style="width:8px;height:8px;border-radius:50%;margin:0 4px;border:none;background:${idx===state.heroIndex?'#fff':'#666'};opacity:${idx===state.heroIndex?'1':'0.7'}"
      ></button>
    `).join('');
    hero.innerHTML = `
      <div class="hero-background" style="background-image: url('${getImageUrl(item.backdrop_path, 'original')}');"></div>
      <div class="hero-content">
        <div class="hero-poster-container" style="display:flex; align-items:center; justify-content:center; gap:20px; margin-bottom:16px;">
          <button class="hero-arrow left" data-action="heroPrev" aria-label="Previous" style="background:rgba(255,255,255,0.1); border:none; border-radius:50%; width:40px; height:40px; color:#fff; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:background 0.3s;">
            <i class="ri-arrow-left-s-line" style="font-size:24px;"></i>
          </button>
          
          <img src="${getImageUrl(item.poster_path)}" alt="${item.title || item.name}" class="hero-poster" style="margin:0; box-shadow:0 4px 15px rgba(0,0,0,0.5);" />
          
          <button class="hero-arrow right" data-action="heroNext" aria-label="Next" style="background:rgba(255,255,255,0.1); border:none; border-radius:50%; width:40px; height:40px; color:#fff; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:background 0.3s;">
            <i class="ri-arrow-right-s-line" style="font-size:24px;"></i>
          </button>
        </div>

        <div class="hero-info">
          <h1 class="hero-title">${item.title || item.name}</h1>
          <div class="hero-meta">
            <span class="hero-score">${Math.round((item.vote_average || 0) * 10)}%</span>
            <span>${item.release_date || item.first_air_date || 'N/A'}</span>
            <span>${media === 'movie' ? 'Movie' : 'TV Show'}</span>
          </div>
          ${item.tagline ? `<p class="hero-tagline">"${item.tagline}"</p>` : ''}
          <p class="hero-overview">${item.overview || 'No overview available.'}</p>
          <div class="hero-buttons">
            <button class="btn btn-primary" data-action="openDetails" data-type="${media}" data-id="${item.id}">
              <i class="ri-information-line"></i> More Info
            </button>
            <button class="btn btn-secondary" data-action="openTrailer" data-type="${media}" data-id="${item.id}">
              <i class="ri-play-line"></i> Play Trailer
            </button>
          </div>
          <div class="hero-controls" style="margin-top:16px; display:flex; justify-content:flex-end; align-items:center;">
            <div class="hero-dots" style="display:flex; align-items:center;">${dots}</div>
          </div>
        </div>
      </div>
    `;
  };
  state.updateHero(state.heroItems[state.heroIndex]);
  state.heroInterval = setInterval(() => {
    if (!state.heroItems || state.heroItems.length === 0) return;
    state.heroIndex = (state.heroIndex + 1) % state.heroItems.length;
    state.updateHero(state.heroItems[state.heroIndex]);
  }, 3000);
}

function filterHomeTrending(category) {
  state.data.homeTrendingPage = 1;
  state.currentCategory = category;
  if (category === 'movie') {
    navigate('movies', 'popular');
  } else if (category === 'tv') {
    navigate('tv', 'popular');
  } else {
    renderHomePage();
  }
}

async function renderTrendingPage() {
  await fetchTrending(state.currentCategory, state.data.trendingPage);
  const content = document.getElementById('content');

  if (state.data.trendingPage === 1) {
    content.innerHTML = `
      <div class="section">
        <div class="section-header">
          <h2 class="section-title">Trending</h2>
          <div class="section-filter">
            <button class="filter-btn ${state.currentCategory === 'all' ? 'active' : ''}" data-action="filterTrending" data-category="all">All</button>
            <button class="filter-btn ${state.currentCategory === 'movie' ? 'active' : ''}" data-action="filterTrending" data-category="movie">Movies</button>
            <button class="filter-btn ${state.currentCategory === 'tv' ? 'active' : ''}" data-action="filterTrending" data-category="tv">TV Shows</button>
          </div>
        </div>
        <div class="cards-grid">
          ${state.data.trending.map(item => createCard(item)).join('')}
        </div>
      </div>
    `;
  } else {
    const cardsGrid = content.querySelector('.cards-grid');
    if (cardsGrid) {
      cardsGrid.insertAdjacentHTML('beforeend', state.data.trending.slice((state.data.trendingPage - 1) * 20).map(item => createCard(item)).join(''));
    }
  }
}

async function renderPopularPage() {
  await fetchPopular(state.currentCategory, state.data.popularPage);
  const content = document.getElementById('content');

  if (state.data.popularPage === 1) {
    content.innerHTML = `
      <div class="section">
        <div class="section-header">
          <h2 class="section-title">Popular</h2>
          <div class="section-filter">
            <button class="filter-btn ${state.currentCategory === 'movie' ? 'active' : ''}" data-action="filterPopular" data-category="movie">Movies</button>
            <button class="filter-btn ${state.currentCategory === 'tv' ? 'active' : ''}" data-action="filterPopular" data-category="tv">TV Shows</button>
          </div>
        </div>
        <div class="cards-grid">
          ${state.data.popular.map(item => createCard(item)).join('')}
        </div>
      </div>
    `;
  } else {
    const cardsGrid = content.querySelector('.cards-grid');
    if (cardsGrid) {
      cardsGrid.insertAdjacentHTML('beforeend', state.data.popular.slice((state.data.popularPage - 1) * 20).map(item => createCard(item)).join(''));
    }
  }
}

async function renderMoviesPage() {
  await fetchMovies(state.currentCategory, state.data.moviesPage);
  const content = document.getElementById('content');

  if (state.data.moviesPage === 1) {
    content.innerHTML = `
      <div class="section">
        <div class="section-header">
          <h2 class="section-title">Movies</h2>
          <div class="section-filter">
            <button class="filter-btn ${state.currentCategory === 'now_playing' ? 'active' : ''}" data-action="filterMovies" data-category="now_playing">Now Playing</button>
            <button class="filter-btn ${state.currentCategory === 'popular' ? 'active' : ''}" data-action="filterMovies" data-category="popular">Popular</button>
            <button class="filter-btn ${state.currentCategory === 'top_rated' ? 'active' : ''}" data-action="filterMovies" data-category="top_rated">Top Rated</button>
            <button class="filter-btn ${state.currentCategory === 'upcoming' ? 'active' : ''}" data-action="filterMovies" data-category="upcoming">Upcoming</button>
          </div>
        </div>
        <div class="cards-grid">
          ${state.data.movies.map(item => createCard(item, 'movie')).join('')}
        </div>
      </div>
    `;
  } else {
    const cardsGrid = content.querySelector('.cards-grid');
    if (cardsGrid) {
      cardsGrid.insertAdjacentHTML('beforeend', state.data.movies.slice((state.data.moviesPage - 1) * 20).map(item => createCard(item, 'movie')).join(''));
    }
  }
}

async function renderTVPage() {
  await fetchTV(state.currentCategory, state.data.tvPage);
  const content = document.getElementById('content');

  if (state.data.tvPage === 1) {
    content.innerHTML = `
      <div class="section">
        <div class="section-header">
          <h2 class="section-title">TV Shows</h2>
          <div class="section-filter">
            <button class="filter-btn ${state.currentCategory === 'airing_today' ? 'active' : ''}" data-action="filterTV" data-category="airing_today">Airing Today</button>
            <button class="filter-btn ${state.currentCategory === 'on_the_air' ? 'active' : ''}" data-action="filterTV" data-category="on_the_air">On The Air</button>
            <button class="filter-btn ${state.currentCategory === 'popular' ? 'active' : ''}" data-action="filterTV" data-category="popular">Popular</button>
            <button class="filter-btn ${state.currentCategory === 'top_rated' ? 'active' : ''}" data-action="filterTV" data-category="top_rated">Top Rated</button>
          </div>
        </div>
        <div class="cards-grid">
          ${state.data.tv.map(item => createCard(item, 'tv')).join('')}
        </div>
      </div>
    `;
  } else {
    const cardsGrid = content.querySelector('.cards-grid');
    if (cardsGrid) {
      cardsGrid.insertAdjacentHTML('beforeend', state.data.tv.slice((state.data.tvPage - 1) * 20).map(item => createCard(item, 'tv')).join(''));
    }
  }
}

async function renderPeoplePage() {
  await fetchPeople();
  const content = document.getElementById('content');
  
  content.innerHTML = `
    <div class="section">
      <div class="section-header">
        <h2 class="section-title">Popular People</h2>
      </div>
      <div class="cards-grid">
        ${state.data.people.map(person => createPersonCard(person)).join('')}
      </div>
    </div>
  `;
}

async function renderDetailsPage() {
  const content = document.getElementById('content');
  const { mediaType, id } = state.detailsData;
  
  const data = await fetchAPI('details', { id, type: mediaType });
  if (!data) return;
  
  const title = data.title || data.name;
  const posterUrl = getImageUrl(data.poster_path);
  const backdropUrl = getImageUrl(data.backdrop_path, 'original');
  const rating = Math.round(data.vote_average * 10);
  const releaseDate = data.release_date || data.first_air_date || 'N/A';
  const runtime = data.runtime || data.episode_run_time?.[0] || 'N/A';
  const genres = data.genres?.map(g => g.name).join(', ') || 'N/A';
  const overview = data.overview || 'No overview available.';
  
  const favorite = isFavorite(data.id);
  const safeTitle = encodeURIComponent(title);
  const safePoster = data.poster_path || 'null';
  const safeBackdrop = data.backdrop_path || 'null';
  const safeDate = data.release_date || data.first_air_date || 'null';
  
  content.innerHTML = `
    <div class="details-page">
      <div class="details-background" style="background-image: url('${backdropUrl}')"></div>
      <div class="details-container">
        <a href="#" class="back-button" data-action="navigate" data-page="${state.previousPage || 'home'}">
          <i class="ri-arrow-left-line"></i>
          Back
        </a>
        <div class="details-hero">
          <img src="${posterUrl}" alt="${title}" class="details-poster" />
          <div class="details-info">
            <h1 class="details-title">${title}</h1>
            <div class="details-meta">
              <span><i class="ri-star-fill"></i> ${rating}%</span>
              <span><i class="ri-calendar-line"></i> ${releaseDate}</span>
              <span><i class="ri-time-line"></i> ${runtime} min</span>
            </div>
            <div class="details-meta">
              <span><i class="ri-movie-line"></i> ${genres}</span>
            </div>
            <p class="details-overview">${overview}</p>
            <div class="details-buttons">
              <button class="btn btn-secondary ${favorite ? 'active' : ''}" 
                data-action="toggleFavorite"
                data-id="${data.id}"
                data-type="${mediaType}"
                data-title="${safeTitle}"
                data-poster="${safePoster}"
                data-backdrop="${safeBackdrop}"
                data-vote-average="${data.vote_average}"
                data-release-date="${safeDate}">
                <i class="${favorite ? 'ri-heart-fill' : 'ri-heart-line'}" style="${favorite ? 'color: #ff4757;' : ''}"></i> ${favorite ? 'Remove from Favorites' : 'Add to Favorites'}
              </button>
              <button class="btn btn-primary" data-action="openTrailer" data-type="${mediaType}" data-id="${data.id}">
                <i class="ri-play-fill"></i> Play Trailer
              </button>
              <button class="btn btn-primary" data-action="openPlayer" data-type="${mediaType}" data-id="${data.id}" data-link="1">
                <i class="ri-play-circle-fill"></i> Play
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// Favorites Functions
function isFavorite(id) {
  return state.favorites.some(f => f.id == id);
}

function toggleFavorite(btn, dataset) {
  const id = dataset.id;
  const type = dataset.type;
  const title = dataset.title;
  const posterPath = dataset.poster;
  const backdropPath = dataset.backdrop;
  const voteAverage = dataset.voteAverage;
  const releaseDate = dataset.releaseDate;

  const index = state.favorites.findIndex(f => f.id == id);
  const icon = btn.querySelector('i');
  
  if (index === -1) {
    state.favorites.push({
      id,
      media_type: type,
      title: decodeURIComponent(title),
      poster_path: posterPath === 'null' ? null : posterPath,
      backdrop_path: backdropPath === 'null' ? null : backdropPath,
      vote_average: parseFloat(voteAverage),
      release_date: releaseDate === 'null' ? null : releaseDate
    });
    btn.classList.add('active');
    if (icon) {
      icon.classList.remove('ri-heart-line');
      icon.classList.add('ri-heart-fill');
      icon.style.color = '#ff4757';
    }
    // Update text if it's the large button
    if (btn.classList.contains('btn-secondary')) {
       const textNode = Array.from(btn.childNodes).find(node => node.nodeType === 3);
       if (textNode) textNode.textContent = ' Remove from Favorites';
    }
  } else {
    state.favorites.splice(index, 1);
    btn.classList.remove('active');
    if (icon) {
      icon.classList.remove('ri-heart-fill');
      icon.classList.add('ri-heart-line');
      icon.style.color = '';
    }
    // Update text if it's the large button
    if (btn.classList.contains('btn-secondary')) {
       const textNode = Array.from(btn.childNodes).find(node => node.nodeType === 3);
       if (textNode) textNode.textContent = ' Add to Favorites';
    }
  }
  
  localStorage.setItem('nexify_favorites', JSON.stringify(state.favorites));
  
  if (state.currentPage === 'favorites') {
    renderFavoritesPage();
  }
}

function clearAllFavorites() {
  if (confirm('Are you sure you want to clear all favorites? This action cannot be undone.')) {
    state.favorites = [];
    localStorage.removeItem('nexify_favorites');
    renderFavoritesPage();
  }
}

function renderFavoritesPage() {
  const content = document.getElementById('content');
  
  if (state.favorites.length === 0) {
    content.innerHTML = `
      <div class="section">
        <div class="section-header">
          <h2 class="section-title">Favorites</h2>
        </div>
        <div style="text-align: center; padding: 40px; color: var(--text-secondary);">
          <i class="ri-heart-line" style="font-size: 48px; margin-bottom: 16px; display: block;"></i>
          <p>No favorites yet. Start adding some movies and TV shows!</p>
        </div>
      </div>
    `;
    return;
  }
  
  content.innerHTML = `
    <div class="section">
      <div class="section-header">
        <h2 class="section-title">Favorites</h2>
        <button class="btn btn-danger" data-action="clearAllFavorites" style="padding: 10px 20px; font-size: 14px;">
          <i class="ri-delete-bin-line"></i> Clear All
        </button>
      </div>
      <div class="cards-grid">
        ${state.favorites.map(item => createCard(item)).join('')}
      </div>
    </div>
  `;
}

// Card Creation Functions
function createCard(item, mediaType = null) {
  const type = mediaType || item.media_type || 'movie';
  const title = item.title || item.name;
  const posterUrl = getImageUrl(item.poster_path);
  const rating = Math.round(item.vote_average * 10);
  const year = (item.release_date || item.first_air_date || '').split('-')[0];
  const favorite = isFavorite(item.id);
  
  const safeTitle = encodeURIComponent(title);
  const safePoster = item.poster_path || 'null';
  const safeBackdrop = item.backdrop_path || 'null';
  const safeDate = item.release_date || item.first_air_date || 'null';
  
  return `
    <div class="card" data-action="openDetails" data-type="${type}" data-id="${item.id}">
      <button class="card-favorite-btn ${favorite ? 'active' : ''}" 
        data-action="toggleFavorite"
        data-id="${item.id}"
        data-type="${type}"
        data-title="${safeTitle}"
        data-poster="${safePoster}"
        data-backdrop="${safeBackdrop}"
        data-vote-average="${item.vote_average}"
        data-release-date="${safeDate}">
        <i class="${favorite ? 'ri-heart-fill' : 'ri-heart-line'}"></i>
      </button>
      <img src="${posterUrl}" alt="${title}" class="card-poster" loading="lazy" />
      <div class="card-info">
        <h3 class="card-title">${title}</h3>
        <div class="card-meta">
          <span class="card-rating">
            <i class="ri-star-fill"></i> ${rating}%
          </span>
          <span>${year || 'N/A'}</span>
        </div>
      </div>
    </div>
  `;
}

function createHorizontalCard(item) {
  const type = item.media_type || 'movie';
  const title = item.title || item.name;
  const backdropUrl = getImageUrl(item.backdrop_path, 'w780');
  const rating = Math.round(item.vote_average * 10);
  const year = (item.release_date || item.first_air_date || '').split('-')[0];
  const favorite = isFavorite(item.id);
  
  const safeTitle = encodeURIComponent(title);
  const safePoster = item.poster_path || 'null';
  const safeBackdrop = item.backdrop_path || 'null';
  const safeDate = item.release_date || item.first_air_date || 'null';
  
  return `
    <div class="horizontal-card" data-action="openDetails" data-type="${type}" data-id="${item.id}">
      <button class="horizontal-card-favorite-btn ${favorite ? 'active' : ''}" 
        data-action="toggleFavorite"
        data-id="${item.id}"
        data-type="${type}"
        data-title="${safeTitle}"
        data-poster="${safePoster}"
        data-backdrop="${safeBackdrop}"
        data-vote-average="${item.vote_average}"
        data-release-date="${safeDate}">
        <i class="${favorite ? 'ri-heart-fill' : 'ri-heart-line'}"></i>
      </button>
      <img src="${backdropUrl}" alt="${title}" class="horizontal-card-poster" loading="lazy" />
      <div class="horizontal-card-info">
        <h3 class="horizontal-card-title">${title}</h3>
        <div class="horizontal-card-meta">
          <span><i class="ri-star-fill"></i> ${rating}%</span>
          <span>${year || 'N/A'}</span>
          <span>${type === 'movie' ? 'Movie' : 'TV'}</span>
        </div>
      </div>
    </div>
  `;
}

function createPersonCard(person) {
  const profileUrl = getImageUrl(person.profile_path);
  
  return `
    <div class="card">
      <img src="${profileUrl}" alt="${person.name}" class="card-poster" loading="lazy" />
      <div class="card-info">
        <h3 class="card-title">${person.name}</h3>
        <div class="card-meta">
          <span>${person.known_for_department || 'Actor'}</span>
        </div>
      </div>
    </div>
  `;
}

// Fetch Functions (Unchanged mostly, just ensure no onclicks in usage if any)
async function fetchTrending(category = 'all', page = 1) {
  const type = category === 'all' ? 'movie' : category;
  const data = await fetchAPI('trending', { type, page });
  if (page === 1) {
    state.data.trending = data?.results || [];
  } else {
    state.data.trending = [...state.data.trending, ...(data?.results || [])];
  }
  state.data.trendingPage = page;
}

async function fetchHomeTrending(category = 'all', page = 1) {
  const type = category === 'all' ? 'movie' : category;
  const data = await fetchAPI('trending', { type, page });
  if (page === 1) {
    state.data.homeTrending = data?.results || [];
  } else {
    state.data.homeTrending = [...state.data.homeTrending, ...(data?.results || [])];
  }
  state.data.homeTrendingPage = page;
}

async function fetchPopular(category = 'movie', page = 1) {
  const data = await fetchAPI('popular', { type: category, page });
  if (page === 1) {
    state.data.popular = data?.results || [];
  } else {
    state.data.popular = [...state.data.popular, ...(data?.results || [])];
  }
  state.data.popularPage = page;
}

async function fetchMovies(category = 'now_playing', page = 1) {
  const data = await fetchAPI(category, { type: 'movie', page });
  if (page === 1) {
    state.data.movies = data?.results || [];
  } else {
    state.data.movies = [...state.data.movies, ...(data?.results || [])];
  }
  state.data.moviesPage = page;
}

async function fetchTV(category = 'airing_today', page = 1) {
  const data = await fetchAPI(category, { type: 'tv', page });
  if (page === 1) {
    state.data.tv = data?.results || [];
  } else {
    state.data.tv = [...state.data.tv, ...(data?.results || [])];
  }
  state.data.tvPage = page;
}

async function fetchPeople() {
  const data = await fetchAPI('popular', { type: 'movie' });
  state.data.people = data?.results || [];
}

// Filter Functions
function filterTrending(category) {
  state.data.trendingPage = 1;
  navigate('trending', category);
}

function filterPopular(category) {
  state.data.popularPage = 1;
  navigate('popular', category);
}

function filterMovies(category) {
  state.data.moviesPage = 1;
  navigate('movies', category);
}

function filterTV(category) {
  state.data.tvPage = 1;
  navigate('tv', category);
}

// Details Function
function openDetails(mediaType, id) {
  state.previousPage = state.currentPage;
  state.currentPage = 'details';
  state.detailsData = { mediaType, id };
  render();
}

// Search Functions
async function handleSearch(query) {
  if (query.length < 2) {
    document.getElementById('searchResults').classList.remove('active');
    return;
  }
  
  const data = await fetchAPI('search', { query, type: 'movie' });
  const results = data?.results?.slice(0, 10) || [];
  
  const searchResults = document.getElementById('searchResults');
  
  if (results.length === 0) {
    searchResults.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--text-secondary);">No results found</div>';
  } else {
    searchResults.innerHTML = results.map(item => {
      const title = item.title || item.name;
      const posterUrl = getImageUrl(item.poster_path || item.profile_path, 'w200');
      const type = item.media_type;
      const year = (item.release_date || item.first_air_date || '').split('-')[0];
      
      return `
        <div class="search-result-item" data-action="openDetailsFromSearch" data-type="${type}" data-id="${item.id}">
          <img src="${posterUrl}" alt="${title}" class="search-result-img" />
          <div class="search-result-info">
            <h4>${title}</h4>
            <p>${type === 'movie' ? 'Movie' : type === 'tv' ? 'TV Show' : 'Person'} ${year ? `• ${year}` : ''}</p>
          </div>
        </div>
      `;
    }).join('');
  }
  
  searchResults.classList.add('active');
}

// Trailer Functions
async function openTrailer(type, id) {
  const data = await fetchAPI('videos', { id, type });
  const videos = data?.results || [];
  const trailer = videos.find(v => v.type === 'Trailer' && v.site === 'YouTube') || videos[0];
  
  if (trailer) {
    const modal = document.getElementById('trailerModal');
    const container = document.getElementById('trailerContainer');
    
    container.innerHTML = `
      <div class="video-player">
        <iframe 
          src="https://www.youtube.com/embed/${trailer.key}?autoplay=1" 
          allowfullscreen
          allow="autoplay; fullscreen"
        ></iframe>
      </div>
    `;
    
    modal.classList.add('active');
  } else {
    alert('No trailer available');
  }
}

function closeTrailer() {
  const modal = document.getElementById('trailerModal');
  const container = document.getElementById('trailerContainer');
  modal.classList.remove('active');
  container.innerHTML = '';
}

// Player Functions
function openPlayer(type, id, linkNumber) {
  const modal = document.getElementById('playerModal');
  const container = document.getElementById('playerContainer');
  
  let playerUrl = '';
  
  // Cast linkNumber to int as dataset values are strings
  const linkNum = parseInt(linkNumber);

  if (linkNum === 1) {
    if (type === 'tv') {
      playerUrl = `https://vidsrc.cc/v2/embed/tv/${id}`;
    } else {
      playerUrl = `https://vidsrc.cc/v2/embed/movie/${id}`;
    }
  } else if (linkNum === 2) {
    playerUrl = `https://embed.smashystream.com/playere.php?tmdb=${id}`;
  }
  
  container.innerHTML = `
    <div class="video-player">
      <iframe 
        src="${playerUrl}" 
        allowfullscreen
        allow="autoplay; fullscreen"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"
      ></iframe>
    </div>
  `;
  
  modal.classList.add('active');
}

function closePlayer() {
  const modal = document.getElementById('playerModal');
  const container = document.getElementById('playerContainer');
  modal.classList.remove('active');
  container.innerHTML = '';
}

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  
  // GLOBAL EVENT DELEGATION
  document.body.addEventListener('click', (e) => {
    // Find the closest element with a data-action attribute
    const target = e.target.closest('[data-action]');
    if (!target) return;
    
    // Stop propagation if it's a favorite button to prevent opening the card details
    if (target.dataset.action === 'toggleFavorite') {
      e.stopPropagation();
    }

    const action = target.dataset.action;
    const data = target.dataset;

    switch (action) {
      case 'openDetails':
        openDetails(data.type, data.id);
        break;
      case 'openDetailsFromSearch':
        openDetails(data.type, data.id);
        document.getElementById('searchResults').classList.remove('active');
        document.getElementById('searchInput').value = '';
        break;
      case 'toggleFavorite':
        toggleFavorite(target, data);
        break;
      case 'openTrailer':
        openTrailer(data.type, data.id);
        break;
      case 'openPlayer':
        openPlayer(data.type, data.id, data.link);
        break;
      case 'navigate':
        navigate(data.page);
        break;
      case 'heroPrev':
        if (state.heroItems && state.heroItems.length) {
          state.heroIndex = (state.heroIndex - 1 + state.heroItems.length) % state.heroItems.length;
          state.updateHero(state.heroItems[state.heroIndex]);
        }
        break;
      case 'heroNext':
        if (state.heroItems && state.heroItems.length) {
          state.heroIndex = (state.heroIndex + 1) % state.heroItems.length;
          state.updateHero(state.heroItems[state.heroIndex]);
        }
        break;
      case 'heroDot':
        if (state.heroItems && state.heroItems.length) {
          const idx = parseInt(data.index);
          if (!Number.isNaN(idx) && idx >= 0 && idx < state.heroItems.length) {
            state.heroIndex = idx;
            state.updateHero(state.heroItems[state.heroIndex]);
          }
        }
        break;
      case 'filterHomeTrending':
        filterHomeTrending(data.category);
        break;
      case 'filterTrending':
        filterTrending(data.category);
        break;
      case 'filterPopular':
        filterPopular(data.category);
        break;
      case 'filterMovies':
        filterMovies(data.category);
        break;
      case 'filterTV':
        filterTV(data.category);
        break;
      case 'clearAllFavorites':
        clearAllFavorites();
        break;
    }
  });

  // Modal Close Buttons (Attached directly)
  const closeTrailerBtn = document.getElementById('closeTrailerBtn');
  if (closeTrailerBtn) {
    closeTrailerBtn.addEventListener('click', closeTrailer);
  }

  const closePlayerBtn = document.getElementById('closePlayerBtn');
  if (closePlayerBtn) {
    closePlayerBtn.addEventListener('click', closePlayer);
  }

  // Navigation Links
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const page = link.dataset.page;
      
      // Close sidebar on mobile when link is clicked
      if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.remove('active');
      }
      
      // Set default category based on page
      let category = 'all';
      if (page === 'popular') category = 'movie';
      if (page === 'movies') category = 'now_playing';
      if (page === 'tv') category = 'airing_today';
      
      navigate(page, category);
    });
  });
  
  // Mobile Menu
  document.getElementById('mobileMenuToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('active');
  });

  // Close sidebar when clicking outside on mobile
  document.addEventListener('click', (e) => {
    const sidebar = document.getElementById('sidebar');
    const toggle = document.getElementById('mobileMenuToggle');
    
    if (window.innerWidth <= 768 && 
        sidebar.classList.contains('active') && 
        !sidebar.contains(e.target) && 
        !toggle.contains(e.target)) {
      sidebar.classList.remove('active');
    }
  });
  
  // Search
  const searchInput = document.getElementById('searchInput');
  searchInput.addEventListener('input', (e) => {
    clearTimeout(state.searchTimeout);
    state.searchTimeout = setTimeout(() => {
      handleSearch(e.target.value);
    }, 300);
  });
  
  // Close search results when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-container')) {
      document.getElementById('searchResults').classList.remove('active');
    }
  });
  
  // Initial render
  navigate('home');

  // Set current year in footer
  const currentYearSpan = document.getElementById('currentYear');
  if (currentYearSpan) {
    currentYearSpan.textContent = new Date().getFullYear();
  }

  // Infinite scroll
  let loadingMoreContent = false;
  window.addEventListener('scroll', async () => {
    const { scrollTop, scrollHeight, clientHeight } = document.documentElement;

    if (scrollTop + clientHeight >= scrollHeight - 100 && !loadingMoreContent) {
      loadingMoreContent = true;

      const content = document.getElementById('content');
      // Check if we are on a page that supports infinite scroll
      if (!['trending', 'popular', 'movies', 'tv'].includes(state.currentPage)) {
         loadingMoreContent = false;
         return;
      }

      const loadingIndicator = document.createElement('div');
      loadingIndicator.className = 'loading-more';
      loadingIndicator.innerHTML = '<i class="ri-loader-4-line"></i> Loading more...';
      content.appendChild(loadingIndicator);

      try {
        switch (state.currentPage) {
          case 'trending':
            state.data.trendingPage++;
            await renderTrendingPage();
            break;
          case 'popular':
            state.data.popularPage++;
            await renderPopularPage();
            break;
          case 'movies':
            state.data.moviesPage++;
            await renderMoviesPage();
            break;
          case 'tv':
            state.data.tvPage++;
            await renderTVPage();
            break;
        }
      } catch (error) {
        console.error('Error loading more content:', error);
      } finally {
        if(loadingIndicator && loadingIndicator.parentNode) {
            loadingIndicator.remove();
        }
        loadingMoreContent = false;
      }
    }
  });
});
