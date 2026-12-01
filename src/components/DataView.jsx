import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Grid,
  Calendar as CalendarIcon,
  BarChart3,
  Plus,
  Search,
  Sparkles,
  RotateCcw,
  MapPin,
  User,
  Users,
  Edit3,
  Trash2,
  Film,
  Ticket,
  Award,
  History,
  Clock,
  Clapperboard,
  Bookmark,
  BookmarkCheck,
  Target,
  Check,
  Loader2,
  X,
  Layers,
  Trophy,
  CheckCircle2,
  CreditCard,
} from 'lucide-react';
import { StarDisplay } from './StarRating';
import {
  parseCompanions,
  saveMovieMetaToCache,
  normalizeTitle,
} from '../services/storage';
import {
  fetchMovieRichDetails,
  fetchBrazilCinemaReleases,
  searchMovies,
} from '../services/tmdb';
import { OSCAR_EDITIONS, matchOscarNominee } from '../data/oscar';

// Controle de visibilidade da aba do Oscar (alterne para true quando for reativar)
const SHOW_OSCAR_TAB = false;

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const MONTH_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const WEEKDAY_NAMES = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function formatDateBR(dateStr) {
  if (!dateStr) return '—';
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatCurrencyBRL(value) {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatMinutesToHours(totalMinutes) {
  const mins = Math.round(Number(totalMinutes || 0));
  if (mins <= 0) return '0h 00m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export default function DataView({
  mode = 'data',
  visits,
  onBackHome,
  onAddClick,
  onLogFromWatchlist,
  onEditVisit,
  onDeleteVisit,
  annualGoal = 24,
  onUpdateAnnualGoal,
  subscriptionConfig = {
    spentInYear: 0,
    billingDay: 10,
    monthlyPrice: 0,
    referenceYear: new Date().getFullYear(),
  },
  onUpdateSubscriptionConfig,
  watchlist = [],
  onToggleWatchlistItem,
  oscarChecklist = {},
  oscarCustomNominees = {},
  onToggleOscarChecklistItem,
  onAddOscarCustomNominee,
  onRemoveOscarCustomNominee,
  onRefreshVisits,
  isReadOnlyVisitor = false,
}) {
  const [activeTab, setActiveTab] = useState(
    mode === 'upcoming' ? 'upcoming' : 'grid'
  ); // 'grid' | 'diary' | 'tierlist' | 'oscar' | 'stats' | 'upcoming'

  useEffect(() => {
    setActiveTab(mode === 'upcoming' ? 'upcoming' : 'grid');
  }, [mode]);
  const [yearFilter, setYearFilter] = useState('ALL');
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [formatFilter, setFormatFilter] = useState('ALL');
  const [originFilter, setOriginFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVisitDetail, setSelectedVisitDetail] = useState(null);
  const [categoryInputText, setCategoryInputText] = useState({});

  // Edição inline da Meta Anual
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState(String(annualGoal || 24));

  // Edição inline do Controle de Assinatura de Cinema
  const [editingSubscription, setEditingSubscription] = useState(false);
  const [subSpentInput, setSubSpentInput] = useState(
    String(subscriptionConfig?.spentInYear ?? 0)
  );
  const [subDayInput, setSubDayInput] = useState(
    String(subscriptionConfig?.billingDay ?? 10)
  );
  const [subPriceInput, setSubPriceInput] = useState(
    String(subscriptionConfig?.monthlyPrice ?? 0)
  );

  // Aba "Em Breve / Quero Ver no Cinema"
  const [upcomingSubTab, setUpcomingSubTab] = useState('watchlist'); // 'watchlist' | 'upcoming' | 'now_playing'
  const [upcomingSortMode, setUpcomingSortMode] = useState('date'); // 'date' (Mais Próximos) | 'popularity' (Mais Aguardados)
  const [tmdbReleases, setTmdbReleases] = useState([]);
  const [releasesPage, setReleasesPage] = useState(1);
  const [hasMoreReleases, setHasMoreReleases] = useState(false);
  const [loadingReleases, setLoadingReleases] = useState(false);
  const [loadingMoreReleases, setLoadingMoreReleases] = useState(false);
  const [watchlistSearch, setWatchlistSearch] = useState('');
  const [watchlistSearchResults, setWatchlistSearchResults] = useState([]);
  const [isSearchingWatchlist, setIsSearchingWatchlist] = useState(false);

  // Modal de detalhes de filme nas 3 abas de "Em Breve"
  const [selectedUpcomingMovie, setSelectedUpcomingMovie] = useState(null);
  const [loadingUpcomingDetail, setLoadingUpcomingDetail] = useState(false);

  // Ano selecionado no Checklist do Oscar (2027)
  const [selectedOscarYear, setSelectedOscarYear] = useState(2027);
  const [selectedOscarCategoryFilter, setSelectedOscarCategoryFilter] = useState('ALL');

  useEffect(() => {
    setGoalInput(String(annualGoal || 24));
  }, [annualGoal]);

  useEffect(() => {
    setSubSpentInput(String(subscriptionConfig?.spentInYear ?? 0));
    setSubDayInput(String(subscriptionConfig?.billingDay ?? 10));
    setSubPriceInput(String(subscriptionConfig?.monthlyPrice ?? 0));
  }, [subscriptionConfig]);

  // Enriquecimento automático completo dos filmes antigos (busca todos de uma só vez em paralelo, sem fatiar de 10 em 10)
  useEffect(() => {
    let cancelled = false;
    const missingMetaVisits = visits.filter(
      (v) => !v.isDemo && (!v.runtime || (!v.metaChecked && !v.cast?.length))
    );
    if (missingMetaVisits.length === 0) return;

    // Deduplica por filme (movieKey) para buscar cada filme único apenas 1 vez
    const uniqueByMovieKey = new Map();
    for (const v of missingMetaVisits) {
      const mKey =
        v.movieKey ||
        (v.tmdb_id ? `tmdb:${v.tmdb_id}` : `title:${normalizeTitle(v.title)}`);
      if (!uniqueByMovieKey.has(mKey)) {
        uniqueByMovieKey.set(mKey, { mKey, tmdbId: v.tmdb_id, title: v.title });
      }
    }

    const targets = [...uniqueByMovieKey.values()];

    (async () => {
      let updatedAny = false;
      const BATCH_SIZE = 6;
      for (let i = 0; i < targets.length; i += BATCH_SIZE) {
        if (cancelled) break;
        const batch = targets.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (item) => {
            const rich = await fetchMovieRichDetails({
              tmdbId: item.tmdbId,
              title: item.title,
            });
            saveMovieMetaToCache(item.mKey, rich);
            updatedAny = true;
          })
        );
      }
      if (!cancelled && updatedAny && onRefreshVisits) {
        onRefreshVisits();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visits.length]);

  // Carrega estreias do Brasil (página 1) quando abre a aba "Em Breve / Quero Ver" ou troca ordenação
  useEffect(() => {
    if (activeTab !== 'upcoming') return;
    if (upcomingSubTab === 'watchlist') return;

    let cancelled = false;
    setLoadingReleases(true);
    setReleasesPage(1);
    fetchBrazilCinemaReleases(upcomingSubTab, 1, upcomingSortMode)
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : data?.results || [];
        setTmdbReleases(list);
        setHasMoreReleases(Boolean(data?.hasMore));
      })
      .finally(() => {
        if (!cancelled) setLoadingReleases(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, upcomingSubTab, upcomingSortMode]);

  const handleLoadMoreReleases = async () => {
    if (loadingMoreReleases || !hasMoreReleases) return;
    const nextPage = releasesPage + 1;
    setLoadingMoreReleases(true);
    try {
      const data = await fetchBrazilCinemaReleases(
        upcomingSubTab,
        nextPage,
        upcomingSortMode
      );
      const moreList = Array.isArray(data) ? data : data?.results || [];
      setTmdbReleases((prev) => {
        const seen = new Set(prev.map((m) => m.tmdbId || m.title));
        const merged = [...prev];
        for (const item of moreList) {
          const key = item.tmdbId || item.title;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(item);
          }
        }
        return merged;
      });
      setReleasesPage(nextPage);
      setHasMoreReleases(Boolean(data?.hasMore));
    } finally {
      setLoadingMoreReleases(false);
    }
  };

  const handleOpenUpcomingMovieDetail = async (movie) => {
    setSelectedUpcomingMovie(movie);
    setLoadingUpcomingDetail(true);
    try {
      const rich = await fetchMovieRichDetails({
        tmdbId: movie.tmdbId,
        title: movie.title,
      });
      setSelectedUpcomingMovie((prev) => {
        if (!prev || (prev.tmdbId !== movie.tmdbId && prev.title !== movie.title)) {
          return prev;
        }
        return {
          ...prev,
          runtime: rich.runtime || prev.runtime || 0,
          genres: rich.genres?.length ? rich.genres : prev.genres || [],
          director: rich.director || prev.director || '',
          cast: rich.cast?.length ? rich.cast : prev.cast || [],
          studio: rich.studio || prev.studio || '',
          overview: rich.overview || prev.overview || '',
          releaseDate: rich.releaseDate || prev.releaseDate || '',
          originalTitle: rich.originalTitle || prev.originalTitle || prev.title,
          tmdbRating: rich.tmdbRating || prev.tmdbRating || 0,
        };
      });
    } finally {
      setLoadingUpcomingDetail(false);
    }
  };

  // Busca rápida para adicionar qualquer filme na lista "Quero Ver" (com feedback imediato)
  useEffect(() => {
    if (activeTab !== 'upcoming') return;
    const q = watchlistSearch.trim();
    if (q.length < 2) {
      setWatchlistSearchResults([]);
      setIsSearchingWatchlist(false);
      return;
    }
    setIsSearchingWatchlist(true);
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await searchMovies(q);
        if (!cancelled) setWatchlistSearchResults(res);
      } finally {
        if (!cancelled) setIsSearchingWatchlist(false);
      }
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [watchlistSearch, activeTab]);

  // Ordena "Quero Ver no Cinema" por data de lançamento (Em Cartaz na frente, depois os mais próximos)
  const sortedWatchlist = useMemo(() => {
    return [...watchlist].sort((a, b) => {
      const da = a.releaseDate || '9999-12-31';
      const db = b.releaseDate || '9999-12-31';
      return da.localeCompare(db);
    });
  }, [watchlist]);

  // Ordena "Próximas Estreias" por Mais Próximos (data crescente) ou Mais Aguardados (popularidade)
  const displayedTmdbReleases = useMemo(() => {
    const list = [...tmdbReleases];
    if (upcomingSubTab !== 'upcoming') return list;

    if (upcomingSortMode === 'date') {
      return list.sort((a, b) => {
        const da = a.releaseDate || '9999-12-31';
        const db = b.releaseDate || '9999-12-31';
        return da.localeCompare(db);
      });
    }

    return list.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  }, [tmdbReleases, upcomingSubTab, upcomingSortMode]);

  const availableYears = useMemo(() => {
    const years = new Set();
    visits.forEach((v) => {
      if (v.visit_date) years.add(v.visit_date.slice(0, 4));
    });
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [visits]);

  const filteredVisits = useMemo(() => {
    return visits.filter((v) => {
      const vYear = v.visit_date ? v.visit_date.slice(0, 4) : '';
      const vMonth = v.visit_date ? String(Number(v.visit_date.slice(5, 7))) : '';

      if (yearFilter !== 'ALL' && vYear !== yearFilter) return false;
      if (monthFilter !== 'ALL' && vMonth !== monthFilter) return false;
      if (formatFilter !== 'ALL' && v.session_format !== formatFilter) return false;
      if (originFilter !== 'ALL' && v.ticket_origin !== originFilter) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchTitle = String(v.title || '').toLowerCase().includes(q);
        const matchCinema = String(v.cinema_location || '').toLowerCase().includes(q);
        const matchComp = String(v.company || '').toLowerCase().includes(q);
        const matchDir = String(v.director || '').toLowerCase().includes(q);
        if (
          !matchTitle &&
          !matchCinema &&
          !matchComp &&
          !matchDir
        ) {
          return false;
        }
      }
      return true;
    });
  }, [visits, yearFilter, monthFilter, formatFilter, originFilter, searchTerm]);

  const diaryGroups = useMemo(() => {
    const groups = new Map();
    for (const v of filteredVisits) {
      const ym = v.visit_date ? v.visit_date.slice(0, 7) : 'Sem Data';
      if (!groups.has(ym)) groups.set(ym, []);
      groups.get(ym).push(v);
    }
    return [...groups.entries()].map(([ym, items]) => {
      let monthSpent = 0;
      let monthMinutes = 0;
      let sozCount = 0;
      let acoCount = 0;
      let ratedSum = 0;
      let ratedCount = 0;

      for (const item of items) {
        monthSpent += Number(item.price_paid || 0);
        monthMinutes += Number(item.runtime || 0);
        if (item.isAlone) {
          sozCount++;
        } else {
          acoCount++;
        }
        const r = Number(item.rating || 0);
        if (r > 0) {
          ratedSum += r;
          ratedCount++;
        }
      }

      const avgRating = ratedCount > 0 ? ratedSum / ratedCount : 0;

      if (ym === 'Sem Data') {
        return {
          key: ym,
          label: 'Sem Data',
          items,
          monthSpent,
          monthMinutes,
          sozCount,
          acoCount,
          avgRating,
        };
      }
      const [y, m] = ym.split('-');
      const monthLabel = MONTH_NAMES[Number(m) - 1] || m;
      return {
        key: ym,
        label: `${monthLabel} ${y}`,
        items,
        monthSpent,
        monthMinutes,
        sozCount,
        acoCount,
        avgRating,
      };
    });
  }, [filteredVisits]);

  // Cálculo completo das Estatísticas (Médias, Horas de Tela, Gêneros, Diretores, Dia da Semana, Gráfico Mensal)
  const stats = useMemo(() => {
    const total = filteredVisits.length;
    let totalSpent = 0;
    let totalMinutes = 0;
    let preReleaseCount = 0;
    let reexibicaoCount = 0;
    let rewatchCount = 0;
    let ratedCount = 0;
    let ratingSum = 0;

    const distinctMonths = new Set();
    const byOrigin = { Voucher: 0, Club: 0, Comprado: 0 };
    const spentByOrigin = { Voucher: 0, Club: 0, Comprado: 0 };
    const byFormat = { IMAX: 0, XD: 0, '3D': 0, '2D': 0 };
    const byAudio = { Legendado: 0, Dublado: 0, Original: 0 };
    const byCinema = new Map();
    const byCompany = new Map();
    const byGenre = new Map();
    const byDirector = new Map();
    const byActor = new Map();
    const byStudio = new Map();

    // Dia da Semana (0 = Dom ... 6 = Sáb)
    const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];

    // Gráfico Mensal (Jan = 0 ... Dez = 11)
    const monthlyCounts = new Array(12).fill(0);
    const monthlySpent = new Array(12).fill(0);

    for (const v of filteredVisits) {
      const price = Number(v.price_paid || 0);
      totalSpent += price;
      totalMinutes += Number(v.runtime || 0);

      if (v.visit_date) {
        distinctMonths.add(v.visit_date.slice(0, 7));
        const dObj = new Date(`${v.visit_date.slice(0, 10)}T12:00:00`);
        if (!Number.isNaN(dObj.getTime())) {
          weekdayCounts[dObj.getDay()]++;
          const mIdx = dObj.getMonth();
          monthlyCounts[mIdx]++;
          monthlySpent[mIdx] += price;
        }
      }

      if (v.isPreRelease) preReleaseCount++;
      if (v.isReexibicao) reexibicaoCount++;
      if (v.isRewatch) rewatchCount++;

      if (Number(v.rating) > 0) {
        ratedCount++;
        ratingSum += Number(v.rating);
      }

      const orig = v.ticket_origin || 'Club';
      byOrigin[orig] = (byOrigin[orig] || 0) + 1;
      spentByOrigin[orig] = (spentByOrigin[orig] || 0) + price;

      const fmt = v.session_format || '2D';
      byFormat[fmt] = (byFormat[fmt] || 0) + 1;

      const aud = v.audio_type || 'Legendado';
      byAudio[aud] = (byAudio[aud] || 0) + 1;

      const loc = String(v.cinema_location || '').trim();
      if (loc) byCinema.set(loc, (byCinema.get(loc) || 0) + 1);

      const people = parseCompanions(v.companionsList || v.company);
      if (people.length === 0) {
        byCompany.set('Sozinho', (byCompany.get('Sozinho') || 0) + 1);
      } else {
        for (const person of people) {
          byCompany.set(person, (byCompany.get(person) || 0) + 1);
        }
      }

      if (Array.isArray(v.genres)) {
        for (const g of v.genres) {
          if (g) byGenre.set(g, (byGenre.get(g) || 0) + 1);
        }
      }

      if (v.director) {
        v.director
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean)
          .forEach((dir) => {
            byDirector.set(dir, (byDirector.get(dir) || 0) + 1);
          });
      }

      if (Array.isArray(v.cast)) {
        for (const actor of v.cast) {
          const cleanActor = String(actor || '').trim();
          if (cleanActor) {
            byActor.set(cleanActor, (byActor.get(cleanActor) || 0) + 1);
          }
        }
      }

      if (v.studio) {
        const cleanStudio = String(v.studio).trim();
        if (cleanStudio) {
          byStudio.set(cleanStudio, (byStudio.get(cleanStudio) || 0) + 1);
        }
      }
    }

    const now = new Date();
    const currentYearStr = String(now.getFullYear());
    let monthsDenominator = Math.max(1, distinctMonths.size);
    if (monthFilter === 'ALL' && yearFilter === currentYearStr) {
      monthsDenominator = now.getMonth() + 1;
    } else if (monthFilter !== 'ALL') {
      monthsDenominator = 1;
    }

    // Integra os gastos com Assinatura de Cinema na soma total (quando aplicável ao filtro selecionado)
    const rawSubSpentInYear = Math.max(0, Number(subscriptionConfig?.spentInYear || 0));
    const subMonthlyPrice = Math.max(0, Number(subscriptionConfig?.monthlyPrice || 0));
    const subRefYearStr = String(subscriptionConfig?.referenceYear || now.getFullYear());

    let subscriptionSpentForPeriod = 0;
    const isSubFilterExcluded =
      (originFilter !== 'ALL' && originFilter !== 'Club') || Boolean(searchTerm.trim());

    if (!isSubFilterExcluded) {
      if (yearFilter === 'ALL' || yearFilter === subRefYearStr) {
        if (monthFilter === 'ALL') {
          subscriptionSpentForPeriod = rawSubSpentInYear;
        } else {
          // Se filtrou um mês específico, usa o valor mensal da assinatura caso já haja gasto no ano ou preço mensal definido
          subscriptionSpentForPeriod =
            subMonthlyPrice > 0
              ? subMonthlyPrice
              : rawSubSpentInYear > 0
              ? rawSubSpentInYear / 12
              : 0;
        }
      }
    }

    const visitsOnlySpent = totalSpent;
    const grandTotalSpent = visitsOnlySpent + subscriptionSpentForPeriod;

    const avgSpentPerVisit = total > 0 ? grandTotalSpent / total : 0;
    const avgSpentPerMonth =
      total > 0 || grandTotalSpent > 0 ? grandTotalSpent / monthsDenominator : 0;
    const avgVisitsPerMonth = total > 0 ? total / monthsDenominator : 0;
    const avgRating = ratedCount > 0 ? ratingSum / ratedCount : 0;

    // Dia da Semana Favorito
    let favWeekdayIdx = 0;
    let maxWeekdayCount = 0;
    weekdayCounts.forEach((cnt, idx) => {
      if (cnt > maxWeekdayCount) {
        maxWeekdayCount = cnt;
        favWeekdayIdx = idx;
      }
    });
    const favWeekdayName = maxWeekdayCount > 0 ? WEEKDAY_NAMES[favWeekdayIdx] : '—';
    const favWeekdayPct =
      total > 0 ? Math.round((maxWeekdayCount / total) * 100) : 0;

    const maxMonthCount = Math.max(1, ...monthlyCounts);

    const topCinemas = [...byCinema.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const topCompanies = [...byCompany.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const topGenres = [...byGenre.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const topDirectors = [...byDirector.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const topActors = [...byActor.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const topStudios = [...byStudio.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    // Progresso da Meta Anual (no ano atual)
    const currentYearVisitsCount = visits.filter((v) =>
      String(v.visit_date || '').startsWith(currentYearStr)
    ).length;
    const goalTarget = Math.max(1, Number(annualGoal || 24));
    const goalPct = Math.min(
      100,
      Math.round((currentYearVisitsCount / goalTarget) * 100)
    );

    return {
      total,
      totalSpent: grandTotalSpent,
      visitsOnlySpent,
      subscriptionSpentForPeriod,
      totalMinutes,
      avgSpentPerVisit,
      avgSpentPerMonth,
      avgVisitsPerMonth,
      monthsDenominator,
      avgRating,
      preReleaseCount,
      reexibicaoCount,
      rewatchCount,
      byOrigin,
      spentByOrigin,
      byFormat,
      byAudio,
      weekdayCounts,
      maxWeekdayCount: Math.max(1, maxWeekdayCount),
      favWeekdayName,
      favWeekdayPct,
      monthlyCounts,
      monthlySpent,
      maxMonthCount,
      topCinemas,
      topCompanies,
      topGenres,
      topDirectors,
      topActors,
      topStudios,
      currentYearVisitsCount,
      goalTarget,
      goalPct,
    };
  }, [
    filteredVisits,
    visits,
    yearFilter,
    monthFilter,
    originFilter,
    searchTerm,
    annualGoal,
    subscriptionConfig,
  ]);

  const handleSaveGoal = (e) => {
    e.preventDefault();
    const num = Math.max(1, parseInt(goalInput, 10) || 24);
    if (onUpdateAnnualGoal) onUpdateAnnualGoal(num);
    setEditingGoal(false);
  };

  const handleSaveSubscription = (e) => {
    e.preventDefault();
    const spentVal = Math.max(
      0,
      parseFloat(String(subSpentInput).replace(',', '.')) || 0
    );
    const dayVal = Math.min(
      31,
      Math.max(1, parseInt(subDayInput, 10) || 10)
    );
    const priceVal = Math.max(
      0,
      parseFloat(String(subPriceInput).replace(',', '.')) || 0
    );
    if (onUpdateSubscriptionConfig) {
      onUpdateSubscriptionConfig({
        spentInYear: spentVal,
        billingDay: dayVal,
        monthlyPrice: priceVal,
        referenceYear: new Date().getFullYear(),
      });
    }
    setEditingSubscription(false);
  };

  // Cálculo informativo da próxima data de cobrança da assinatura
  const nextBillingInfo = useMemo(() => {
    const bDay = Math.min(
      31,
      Math.max(1, Number(subscriptionConfig?.billingDay || 10))
    );
    const now = new Date();
    const todayMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    let targetYear = now.getFullYear();
    let targetMonth = now.getMonth();

    // Descobre quantos dias tem o mês atual para não estourar (ex: dia 31 em Fev -> dia 28/29)
    const maxDayCurrentMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const effectiveCurrentDay = Math.min(bDay, maxDayCurrentMonth);
    let nextDate = new Date(targetYear, targetMonth, effectiveCurrentDay);

    if (nextDate < todayMidnight) {
      targetMonth += 1;
      if (targetMonth > 11) {
        targetMonth = 0;
        targetYear += 1;
      }
      const maxDayNextMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const effectiveNextDay = Math.min(bDay, maxDayNextMonth);
      nextDate = new Date(targetYear, targetMonth, effectiveNextDay);
    }

    const diffDays = Math.round(
      (nextDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
    );
    const dd = String(nextDate.getDate()).padStart(2, '0');
    const mm = String(nextDate.getMonth() + 1).padStart(2, '0');

    let statusLabel = '';
    if (diffDays === 0) {
      statusLabel = 'Bate hoje!';
    } else if (diffDays === 1) {
      statusLabel = 'Bate amanhã';
    } else {
      statusLabel = `Faltam ${diffDays} dias (${dd}/${mm})`;
    }

    return {
      billingDay: bDay,
      diffDays,
      nextDateFormatted: `${dd}/${mm}`,
      statusLabel,
      isTodayOrSoon: diffDays <= 3,
    };
  }, [subscriptionConfig?.billingDay]);

  // Tier List Automática baseada nas notas das idas filtradas
  const tierListGroups = useMemo(() => {
    const tiers = {
      S: { label: 'S', color: 'tier-s', desc: '5 Estrelas (Obra-prima)', items: [] },
      A: { label: 'A', color: 'tier-a', desc: '4 a 4.5 Estrelas (Excelente)', items: [] },
      B: { label: 'B', color: 'tier-b', desc: '3 a 3.5 Estrelas (Bom / Valeu o ingresso)', items: [] },
      C: { label: 'C', color: 'tier-c', desc: '2 a 2.5 Estrelas (Regular / Esquecível)', items: [] },
      D: { label: 'D', color: 'tier-d', desc: '0.5 a 1.5 Estrela (Decepção / Péssimo)', items: [] },
      UNRATED: { label: '?', color: 'tier-unrated', desc: 'Sem avaliação de nota', items: [] },
    };

    // Para evitar poluir a tier list com sessões repetidas do mesmo filme,
    // agrupamos por título/filme mantendo a melhor nota
    const uniqueMovies = new Map();
    for (const v of filteredVisits) {
      const key = v.tmdb_id ? `tmdb:${v.tmdb_id}` : `title:${normalizeTitle(v.title)}`;
      if (!uniqueMovies.has(key)) {
        uniqueMovies.set(key, v);
      } else {
        const existing = uniqueMovies.get(key);
        if (Number(v.rating || 0) > Number(existing.rating || 0)) {
          uniqueMovies.set(key, v);
        }
      }
    }

    for (const visit of uniqueMovies.values()) {
      const r = Number(visit.rating || 0);
      if (r >= 5) {
        tiers.S.items.push(visit);
      } else if (r >= 4) {
        tiers.A.items.push(visit);
      } else if (r >= 3) {
        tiers.B.items.push(visit);
      } else if (r >= 2) {
        tiers.C.items.push(visit);
      } else if (r > 0) {
        tiers.D.items.push(visit);
      } else {
        tiers.UNRATED.items.push(visit);
      }
    }

    // Ordena os filmes dentro de cada tier pela nota decrescente
    for (const tier of Object.values(tiers)) {
      tier.items.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
    }

    return tiers;
  }, [filteredVisits]);

  // Temporada de Premiações — Oscar 2027 (Todas as 24 Categorias Oficiais)
  const oscarAnalysis = useMemo(() => {
    const currentEdition =
      OSCAR_EDITIONS.find((ed) => ed.year === selectedOscarYear) || OSCAR_EDITIONS[0];

    const allCategories = currentEdition?.categories || [];
    const filteredCategories =
      selectedOscarCategoryFilter === 'ALL'
        ? allCategories
        : allCategories.filter((cat) => cat.group === selectedOscarCategoryFilter);

    // Mapeamento das categorias e seus indicados (oficiais + customizados)
    const categoryMatches = filteredCategories.map((category) => {
      const officialNominees = category.nominees || [];
      const customNominees = (oscarCustomNominees && oscarCustomNominees[category.id]) || [];
      const combinedNominees = [...officialNominees, ...customNominees];

      const nomineesWithStatus = combinedNominees.map((nominee, idx) => {
        const nomineeKey = `${category.id}:${nominee.id || nominee.title || idx}`;
        // 1. Checa se tem registro nos cinemas no histórico do app
        const matchedVisit = visits.find((v) => matchOscarNominee(nominee, v));
        // 2. Checa se o usuário marcou manualmente no checklist do Oscar (fora do cinema / streaming)
        const isManuallyChecked = Boolean(oscarChecklist && oscarChecklist[nomineeKey]);
        const isWatched = Boolean(matchedVisit) || isManuallyChecked;

        // 3. Checa se está na lista Quero Ver
        const isInWatchlist = watchlist.some((w) => matchOscarNominee(nominee, w));

        return {
          ...nominee,
          nomineeKey,
          watched: isWatched,
          watchedAtCinema: Boolean(matchedVisit),
          visit: matchedVisit || null,
          inWatchlist: isInWatchlist,
        };
      });

      const watchedCount = nomineesWithStatus.filter((n) => n.watched).length;
      const cinemaCount = nomineesWithStatus.filter((n) => n.watchedAtCinema).length;
      const homeCount = watchedCount - cinemaCount;

      return {
        ...category,
        nomineesWithStatus,
        watchedCount,
        cinemaCount,
        homeCount,
      };
    });

    // Totais gerais do Checklist (baseado em todas as 24 categorias)
    let totalNomineesCount = 0;
    let totalWatchedCount = 0;
    let totalCinemaCount = 0;

    for (const cat of allCategories) {
      const official = cat.nominees || [];
      const custom = (oscarCustomNominees && oscarCustomNominees[cat.id]) || [];
      const combined = [...official, ...custom];
      for (let idx = 0; idx < combined.length; idx++) {
        const nom = combined[idx];
        const nomKey = `${cat.id}:${nom.id || nom.title || idx}`;
        const matched = visits.find((v) => matchOscarNominee(nom, v));
        const manual = Boolean(oscarChecklist && oscarChecklist[nomKey]);
        totalNomineesCount += 1;
        if (matched || manual) {
          totalWatchedCount += 1;
        }
        if (matched) {
          totalCinemaCount += 1;
        }
      }
    }

    const totalHomeCount = Math.max(0, totalWatchedCount - totalCinemaCount);
    const progressPct =
      totalNomineesCount > 0
        ? Math.round((totalWatchedCount / totalNomineesCount) * 100)
        : 0;

    return {
      currentEdition,
      categoryMatches,
      allCategories,
      totalCategories: allCategories.length,
      totalNomineesCount,
      totalWatchedCount,
      totalCinemaCount,
      totalHomeCount,
      progressPct,
    };
  }, [
    visits,
    watchlist,
    oscarChecklist,
    oscarCustomNominees,
    selectedOscarYear,
    selectedOscarCategoryFilter,
  ]);

  const getCountdownLabel = (releaseDateStr) => {
    if (!releaseDateStr) return 'Sem data';
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    if (releaseDateStr <= todayStr) {
      return `Em Cartaz (${formatDateBR(releaseDateStr)})`;
    }
    const diffDays = Math.ceil(
      (new Date(`${releaseDateStr}T12:00:00`).getTime() - now.getTime()) /
        (1000 * 60 * 60 * 24)
    );
    return `Estreia em ${diffDays} ${diffDays === 1 ? 'dia' : 'dias'} (${formatDateBR(
      releaseDateStr
    )})`;
  };

  return (
    <div className="lb-dataview-container">
      {/* Topo da página Visualizar Dados ou Em Breve */}
      <div className="lb-dataview-topbar">
        <button type="button" className="lb-back-btn" onClick={onBackHome}>
          <ArrowLeft size={18} /> Voltar ao Início
        </button>

        {mode === 'upcoming' ? (
          <div className="lb-upcoming-page-title">
            <Bookmark size={16} />
            <span>Em Breve & Quero Ver no Cinema</span>
          </div>
        ) : (
          <div className="lb-view-tabs">
            <button
              type="button"
              className={`lb-tab-btn ${activeTab === 'grid' ? 'active' : ''}`}
              onClick={() => setActiveTab('grid')}
            >
              <Grid size={15} /> Galeria
            </button>
            <button
              type="button"
              className={`lb-tab-btn ${activeTab === 'diary' ? 'active' : ''}`}
              onClick={() => setActiveTab('diary')}
            >
              <CalendarIcon size={15} /> Diário
            </button>
            <button
              type="button"
              className={`lb-tab-btn ${activeTab === 'tierlist' ? 'active' : ''}`}
              onClick={() => setActiveTab('tierlist')}
              title="Tier List Automática baseada nas suas notas"
            >
              <Layers size={15} /> Tier List
            </button>
            {SHOW_OSCAR_TAB && (
              <button
                type="button"
                className={`lb-tab-btn ${activeTab === 'oscar' ? 'active' : ''}`}
                onClick={() => setActiveTab('oscar')}
                title="Checklist Oficial do Oscar 2027 (Todas as 24 categorias)"
              >
                <Trophy size={15} /> Oscar 2027
              </button>
            )}
            <button
              type="button"
              className={`lb-tab-btn ${activeTab === 'stats' ? 'active' : ''}`}
              onClick={() => setActiveTab('stats')}
            >
              <BarChart3 size={15} /> Estatísticas
            </button>
          </div>
        )}

        {!isReadOnlyVisitor && (
          <button
            type="button"
            className="lb-btn-primary lb-btn-sm"
            onClick={onAddClick}
          >
            <Plus size={16} /> Adicionar Ida
          </button>
        )}
      </div>

      {/* Barra de Filtros (oculta apenas na tela Em Breve) */}
      {activeTab !== 'upcoming' && (
        <>
          <div className="lb-filters-bar">
            <div className="lb-filter-search">
              <Search size={15} />
              <input
                type="text"
                placeholder="Buscar filme, diretor, cinema ou companhia..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="lb-filter-selects">
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="lb-select"
              >
                <option value="ALL">Todos os Anos</option>
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    Ano {y}
                  </option>
                ))}
              </select>

              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="lb-select"
              >
                <option value="ALL">Todos os Meses</option>
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={String(idx + 1)}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={formatFilter}
                onChange={(e) => setFormatFilter(e.target.value)}
                className="lb-select"
              >
                <option value="ALL">Formato: Todos</option>
                <option value="IMAX">IMAX</option>
                <option value="XD">XD</option>
                <option value="3D">3D</option>
                <option value="2D">2D</option>
              </select>

              <select
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value)}
                className="lb-select"
              >
                <option value="ALL">Ingresso: Todos</option>
                <option value="Voucher">Voucher</option>
                <option value="Club">Club</option>
                <option value="Comprado">Comprado</option>
              </select>
            </div>
          </div>

          <div className="lb-filter-summary-strip">
            <span>
              Exibindo <strong>{filteredVisits.length}</strong>{' '}
              {filteredVisits.length === 1 ? 'ida ao cinema' : 'idas ao cinema'}
            </span>
            <span className="lb-strip-divider">•</span>
            <span>
              Tempo de tela:{' '}
              <strong>{formatMinutesToHours(stats.totalMinutes)}</strong>
            </span>
            <span className="lb-strip-divider">•</span>
            <span>
              Média por ida:{' '}
              <strong>{formatCurrencyBRL(stats.avgSpentPerVisit)}</strong>
            </span>
            <span className="lb-strip-divider">•</span>
            <span>
              Total: <strong>{formatCurrencyBRL(stats.totalSpent)}</strong>
            </span>
          </div>
        </>
      )}

      {/* ABA 1: DIÁRIO (TIMELINE ESTILO LETTERBOXD) */}
      {activeTab === 'diary' && (
        <div className="lb-diary-wrapper">
          {diaryGroups.length === 0 ? (
            <div className="lb-empty-state">
              <Film size={40} />
              <h3>Nenhuma ida encontrada</h3>
              <p>Registre sua primeira ida ao cinema ou ajuste os filtros acima.</p>
            </div>
          ) : (
            diaryGroups.map((group) => (
              <div key={group.key} className="lb-diary-month-block">
                <div className="lb-diary-month-header">
                  <span>{group.label.toUpperCase()}</span>
                  <div className="lb-diary-month-meta-inline">
                    <span>
                      {group.items.length} {group.items.length === 1 ? 'filme' : 'filmes'}
                    </span>
                    <span className="lb-month-meta-dot">•</span>
                    <span>{formatCurrencyBRL(group.monthSpent)}</span>
                    <span className="lb-month-meta-dot">•</span>
                    <span>{formatMinutesToHours(group.monthMinutes)}</span>
                    <span className="lb-month-meta-dot">•</span>
                    <span>
                      {group.acoCount} ACO / {group.sozCount} SOZ
                    </span>
                    <span className="lb-month-meta-dot">•</span>
                    <span>
                      ★ {group.avgRating > 0 ? group.avgRating.toFixed(1) : '—'}
                    </span>
                  </div>
                </div>

                <div className="lb-diary-rows">
                  {group.items.map((visit) => {
                    const dayNum = visit.visit_date
                      ? visit.visit_date.slice(8, 10)
                      : '--';
                    const people = parseCompanions(
                      visit.companionsList || visit.company
                    );
                    const fmtKey = String(visit.session_format || '2D').toLowerCase();

                    return (
                      <div
                        key={visit.id}
                        className="lb-diary-row"
                        onClick={() => setSelectedVisitDetail(visit)}
                      >
                        <div className="lb-diary-day-col">
                          <span className="lb-diary-day-number">{dayNum}</span>
                        </div>

                        <div className="lb-diary-poster-col">
                          {visit.poster_url ? (
                            <img
                              src={visit.poster_url}
                              alt={visit.title}
                              className="lb-diary-thumb"
                              loading="lazy"
                            />
                          ) : (
                            <div className="lb-diary-thumb-placeholder">
                              <Film size={18} />
                            </div>
                          )}
                        </div>

                        <div className="lb-diary-main-col">
                          <div className="lb-diary-title-line">
                            <h4 className="lb-diary-movie-title">{visit.title}</h4>
                            {visit.release_date && (
                              <span className="lb-diary-release-year">
                                ({visit.release_date.slice(0, 4)})
                              </span>
                            )}
                            {visit.runtime > 0 && (
                              <span className="lb-diary-runtime-pill">
                                <Clock size={11} /> {visit.runtime}m
                              </span>
                            )}
                          </div>

                          <div className="lb-diary-badges-line">
                            {visit.isPreRelease && (
                              <span
                                className="lb-tag lb-tag-prerelease"
                                title="Pré-estreia (assistido antes do lançamento oficial)"
                              >
                                <Sparkles size={11} /> PRÉ
                              </span>
                            )}
                            {visit.isReexibicao && (
                              <span
                                className="lb-tag lb-tag-reexibicao"
                                title="Reexibição (assistido mais de 1 ano após o lançamento oficial)"
                              >
                                <History size={11} /> RE
                              </span>
                            )}
                            {visit.isRewatch && (
                              <span
                                className="lb-tag lb-tag-rewatch"
                                title="Reassistido (Rewatch)"
                              >
                                <RotateCcw size={11} /> REWATCH
                              </span>
                            )}
                            <span className={`lb-tag lb-tag-format brand-${fmtKey}`}>
                              {visit.session_format}
                            </span>
                            <span
                              className={`lb-tag lb-tag-origin orig-${String(
                                visit.ticket_origin
                              ).toLowerCase()}`}
                            >
                              {visit.ticket_origin}
                            </span>
                            <span className="lb-tag lb-tag-audio">
                              {visit.audio_type}
                            </span>
                            {visit.isAlone ? (
                              <span className="lb-tag lb-tag-soz" title="Sozinho">
                                <User size={11} /> SOZ
                              </span>
                            ) : (
                              <span className="lb-tag lb-tag-aco" title="Acompanhado">
                                <Users size={11} /> ACO
                              </span>
                            )}
                          </div>

                          <div className="lb-diary-submeta">
                            {visit.cinema_location && (
                              <span>
                                <MapPin size={12} /> {visit.cinema_location}
                              </span>
                            )}
                            <span className="lb-diary-companions-inline">
                              <Users size={12} />
                              {people.length === 0 ? (
                                <span>Sozinho</span>
                              ) : (
                                people.map((p) => (
                                  <span key={p} className="lb-mini-person-pill">
                                    {p}
                                  </span>
                                ))
                              )}
                            </span>
                            {visit.director && (
                              <span>
                                <Clapperboard size={12} /> {visit.director}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="lb-diary-rating-col">
                          <StarDisplay rating={visit.rating} size="md" />
                          <span className="lb-diary-price">
                            {formatCurrencyBRL(visit.price_paid)}
                          </span>
                        </div>

                        {!isReadOnlyVisitor && (
                          <div
                            className="lb-diary-actions-col"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="lb-row-action-btn"
                              onClick={() => onEditVisit(visit)}
                              title="Editar ida"
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              type="button"
                              className="lb-row-action-btn danger"
                              onClick={() => onDeleteVisit(visit)}
                              title="Excluir ida"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ABA 2: GALERIA DE PÔSTERES */}
      {activeTab === 'grid' && (
        <div className="lb-poster-gallery-grid">
          {filteredVisits.length === 0 ? (
            <div className="lb-empty-state">
              <Film size={40} />
              <h3>Nenhum pôster para exibir</h3>
            </div>
          ) : (
            filteredVisits.map((visit) => {
              const fmtKey = String(visit.session_format || '2D').toLowerCase();
              return (
                <div
                  key={visit.id}
                  className="lb-poster-card"
                  onClick={() => setSelectedVisitDetail(visit)}
                >
                  <div className="lb-poster-frame">
                    {visit.poster_url ? (
                      <img
                        src={visit.poster_url}
                        alt={visit.title}
                        className="lb-poster-img"
                        loading="lazy"
                      />
                    ) : (
                      <div className="lb-poster-fallback">
                        <Film size={28} />
                        <span>{visit.title}</span>
                      </div>
                    )}

                    <div className="lb-poster-top-badges">
                      {visit.isPreRelease && (
                        <span className="lb-mini-badge prerelease" title="Pré-estreia">
                          PRÉ
                        </span>
                      )}
                      {visit.isReexibicao && (
                        <span
                          className="lb-mini-badge reexibicao"
                          title="Reexibição (>1 ano após lançamento)"
                        >
                          RE
                        </span>
                      )}
                      {visit.isRewatch && (
                        <span className="lb-mini-badge rewatch" title="Rewatch">
                          <RotateCcw size={10} />
                        </span>
                      )}
                      <span className={`lb-mini-badge format brand-${fmtKey}`}>
                        {visit.session_format}
                      </span>
                    </div>

                    <div className="lb-poster-bottom-badges">
                      {visit.isAlone ? (
                        <span className="lb-mini-badge company-soz">
                          <User size={10} strokeWidth={2.5} /> SOZ
                        </span>
                      ) : (
                        <span className="lb-mini-badge company-aco">
                          <Users size={10} strokeWidth={2.5} /> ACO
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="lb-poster-caption">
                    <h4 className="lb-poster-title" title={visit.title}>
                      {visit.title}
                    </h4>
                    <div className="lb-poster-meta-row">
                      <StarDisplay rating={visit.rating} size="sm" />
                      <span className="lb-poster-date-small">
                        {formatDateBR(visit.visit_date).slice(0, 5)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ABA: TIER LIST AUTOMÁTICA */}
      {activeTab === 'tierlist' && (
        <div className="lb-tierlist-container">
          <div className="lb-tierlist-header-card">
            <div className="lb-tierlist-header-info">
              <span className="lb-eyebrow">
                <Layers size={13} style={{ verticalAlign: 'middle' }} /> RANKING AUTOMÁTICO DE NOTAS
              </span>
              <h3>Tier List dos Filmes no Cinema</h3>
              <p>
                Os filmes filtrados são distribuídos automaticamente em tiers (S, A, B, C, D)
                baseados nas notas em estrelas que você deu.
              </p>
            </div>
            <div className="lb-tierlist-legend">
              <span className="lb-tier-chip tier-s">S = 5.0★</span>
              <span className="lb-tier-chip tier-a">A = 4.0 – 4.5★</span>
              <span className="lb-tier-chip tier-b">B = 3.0 – 3.5★</span>
              <span className="lb-tier-chip tier-c">C = 2.0 – 2.5★</span>
              <span className="lb-tier-chip tier-d">D = 0.5 – 1.5★</span>
            </div>
          </div>

          <div className="lb-tier-rows">
            {Object.entries(tierListGroups)
              .filter(([key, group]) => key !== 'UNRATED' || group.items.length > 0)
              .map(([key, group]) => (
                <div key={key} className={`lb-tier-row ${group.color}`}>
                  <div className="lb-tier-badge">
                    <span className="lb-tier-letter">{group.label}</span>
                    <span className="lb-tier-count">{group.items.length}</span>
                  </div>

                  <div className="lb-tier-items-track">
                    {group.items.length === 0 ? (
                      <div className="lb-tier-empty">Nenhum filme neste tier</div>
                    ) : (
                      group.items.map((visit) => (
                        <div
                          key={visit.id}
                          className="lb-tier-poster-card"
                          onClick={() => setSelectedVisitDetail(visit)}
                          title={`${visit.title} • Nota: ${visit.rating}★`}
                        >
                          {visit.poster_url ? (
                            <img
                              src={visit.poster_url}
                              alt={visit.title}
                              className="lb-tier-poster-img"
                              loading="lazy"
                            />
                          ) : (
                            <div className="lb-tier-poster-fallback">
                              <Film size={18} />
                              <span>{visit.title}</span>
                            </div>
                          )}
                          <div className="lb-tier-poster-hover-pill">
                            <StarDisplay rating={visit.rating} size="sm" />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ABA: CHECKLIST E TEMPORADA DO OSCAR 2027 (invisível até reativação) */}
      {SHOW_OSCAR_TAB && activeTab === 'oscar' && (
        <div className="lb-oscar-container">
          <div className="lb-oscar-hero-card">
            <div className="lb-oscar-hero-top">
              <div>
                <span className="lb-eyebrow">
                  <Trophy size={13} style={{ verticalAlign: 'middle' }} /> TEMPORADA DE PREMIAÇÕES • 99ª EDIÇÃO
                </span>
                <h2>Oscar 2027 — Checklist de Todas as 24 Categorias</h2>
                <p>
                  Acompanhe e marque os indicados ao Oscar 2027. Filmes vistos no cinema ganham
                  a tag automática <strong>🍿 No Cinema</strong> com sua nota e cinema.
                  Curtas documentais, animações e filmes vistos em streaming podem ser marcados diretamente no checklist!
                </p>
              </div>

              <div className="lb-oscar-edition-selector">
                <span className="lb-oscar-year-pill active">
                  <Trophy size={14} /> Oscar 2027
                </span>
                <span className="lb-oscar-badge-soon">
                  <Clock size={12} /> Em Breve
                </span>
              </div>
            </div>

            {/* Painel de Estatísticas e Progresso do Checklist */}
            <div className="lb-oscar-summary-strip">
              <div className="lb-oscar-stat-box">
                <span className="lb-stat-label">Progresso do Checklist</span>
                <strong className="lb-stat-value">{oscarAnalysis.progressPct}%</strong>
                <span className="lb-stat-sub">
                  {oscarAnalysis.totalWatchedCount} de {oscarAnalysis.totalNomineesCount} assistidos
                </span>
              </div>
              <div className="lb-oscar-stat-box highlight-cinema">
                <span className="lb-stat-label">🍿 No Cinema</span>
                <strong className="lb-stat-value">{oscarAnalysis.totalCinemaCount}</strong>
                <span className="lb-stat-sub">Sincronizados das suas idas</span>
              </div>
              <div className="lb-oscar-stat-box highlight-home">
                <span className="lb-stat-label">🏠 Fora do Cinema</span>
                <strong className="lb-stat-value">{oscarAnalysis.totalHomeCount}</strong>
                <span className="lb-stat-sub">Marcados no checklist</span>
              </div>
              <div className="lb-oscar-stat-box">
                <span className="lb-stat-label">Categorias</span>
                <strong className="lb-stat-value">24</strong>
                <span className="lb-stat-sub">Oficiais da Academia</span>
              </div>
            </div>

            {/* Barra de Progresso Visual */}
            <div className="lb-oscar-progress-bar-wrap">
              <div
                className="lb-oscar-progress-bar-fill"
                style={{ width: `${Math.min(100, oscarAnalysis.progressPct)}%` }}
              />
            </div>

            {/* Banner de Explicação da Funcionalidade */}
            <div className="lb-oscar-soon-banner">
              <Sparkles size={18} className="lb-oscar-sparkle-icon" />
              <div>
                <strong>Checklist Híbrido Cinema + Streaming / Curtas:</strong>
                <span>
                  Nem tudo passa nas salas de cinema comerciais (como curtas documentais e de animação). Marque
                  o que assistiu em casa clicando na caixinha. Se você registrou a ida no CineLog,
                  o app reconhece o filme e destaca a tag <strong>🍿 No Cinema</strong> com os dados da sua sessão!
                </span>
              </div>
            </div>

            {/* Filtro por Grupos de Categorias */}
            <div className="lb-oscar-group-filters">
              <span className="lb-oscar-group-label">Filtrar Categorias:</span>
              <div className="lb-oscar-filter-pills">
                {[
                  { id: 'ALL', label: 'Todas (24)' },
                  { id: 'Principais', label: 'Principais' },
                  { id: 'Atuação', label: 'Atuação' },
                  { id: 'Roteiro', label: 'Roteiro' },
                  { id: 'Longas Especializados', label: 'Animação / Doc / Inter' },
                  { id: 'Técnicas & Arte', label: 'Técnicas & Arte' },
                  { id: 'Música & Som', label: 'Música & Som' },
                  { id: 'Curtas', label: 'Curtas' },
                ].map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`lb-sort-pill-btn ${
                      selectedOscarCategoryFilter === g.id ? 'active' : ''
                    }`}
                    onClick={() => setSelectedOscarCategoryFilter(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Datalist global para sugestões de filmes assistidos no cinema */}
          <datalist id="oscar-cinema-visits-datalist">
            {visits.map((v, i) => (
              <option key={`${v.id || i}-${v.title}`} value={v.title}>
                {v.title} ({v.cinema_name || 'Cinema'})
              </option>
            ))}
          </datalist>

          {/* Grid com todas as 24 categorias oficiais do Oscar 2027 */}
          <div className="lb-oscar-categories-grid">
            {oscarAnalysis.categoryMatches.map((category) => (
              <div key={category.id} className="lb-oscar-category-card">
                <div className="lb-oscar-category-header">
                  <div>
                    <span className="lb-oscar-cat-group">{category.group}</span>
                    <h4>{category.name}</h4>
                    <span className="lb-oscar-cat-en">{category.nameEn}</span>
                  </div>
                  <div className="lb-oscar-header-pills">
                    {category.nomineesWithStatus.length > 0 && (
                      <span className="lb-oscar-cat-progress-pill">
                        {category.watchedCount}/{category.nomineesWithStatus.length}
                      </span>
                    )}
                    <span className="lb-oscar-slots-pill">
                      {category.slots} {category.slots === 1 ? 'vaga' : 'vagas'}
                    </span>
                  </div>
                </div>

                <div className="lb-oscar-category-body">
                  {category.nomineesWithStatus.length === 0 ? (
                    <div className="lb-oscar-nominees-soon">
                      <Clock size={14} />
                      <span>Lista oficial em breve. Adicione títulos ou curtas para acompanhar abaixo:</span>
                    </div>
                  ) : (
                    <div className="lb-oscar-checklist-list">
                      {category.nomineesWithStatus.map((nominee) => (
                        <div
                          key={nominee.nomineeKey}
                          className={`lb-oscar-checklist-item ${
                            nominee.watched ? 'watched' : 'unwatched'
                          } ${nominee.watchedAtCinema ? 'at-cinema' : ''}`}
                        >
                          {/* Checkbox interativo */}
                          <button
                            type="button"
                            className={`lb-oscar-item-checkbox ${
                              nominee.watched ? 'checked' : ''
                            } ${nominee.watchedAtCinema ? 'cinema' : ''}`}
                            onClick={() => {
                              if (nominee.watchedAtCinema && nominee.visit) {
                                setSelectedVisitDetail(nominee.visit);
                              } else if (onToggleOscarChecklistItem) {
                                onToggleOscarChecklistItem(nominee.nomineeKey);
                              }
                            }}
                            title={
                              nominee.watchedAtCinema
                                ? 'Assistido no Cinema! Clique para ver a sessão'
                                : nominee.watched
                                ? 'Assistido fora do cinema (clique para desmarcar)'
                                : 'Clique para marcar como visto'
                            }
                          >
                            {nominee.watched && <Check size={13} strokeWidth={3} />}
                          </button>

                          {/* Informações do Filme / Indicado */}
                          <div className="lb-oscar-item-content">
                            <span className="lb-oscar-item-title">{nominee.title}</span>
                            {nominee.nomineePerson && (
                              <span className="lb-oscar-item-sub">{nominee.nomineePerson}</span>
                            )}
                          </div>

                          {/* Tags de Status */}
                          <div className="lb-oscar-item-tags">
                            {nominee.watchedAtCinema ? (
                              <button
                                type="button"
                                className="lb-oscar-tag cinema"
                                onClick={() => {
                                  if (nominee.visit) setSelectedVisitDetail(nominee.visit);
                                }}
                                title="Ver detalhes da sessão no cinema"
                              >
                                🍿 No Cinema • {nominee.visit?.cinema_name || 'Cinema'}
                                {nominee.visit?.rating ? ` • ${nominee.visit.rating}★` : ''}
                              </button>
                            ) : nominee.watched ? (
                              <button
                                type="button"
                                className="lb-oscar-tag home"
                                onClick={() =>
                                  onToggleOscarChecklistItem &&
                                  onToggleOscarChecklistItem(nominee.nomineeKey)
                                }
                                title="Clique para desmarcar"
                              >
                                ✓ Visto (Fora do Cinema)
                              </button>
                            ) : nominee.inWatchlist ? (
                              <span className="lb-oscar-tag watchlist">★ Quero Ver</span>
                            ) : (
                              <button
                                type="button"
                                className="lb-oscar-tag pending"
                                onClick={() =>
                                  onToggleOscarChecklistItem &&
                                  onToggleOscarChecklistItem(nominee.nomineeKey)
                                }
                                title="Clique para marcar como visto"
                              >
                                Marcar Visto
                              </button>
                            )}

                            {/* Botão de remoção se for item adicionado pelo usuário */}
                            {nominee.isCustom && (
                              <button
                                type="button"
                                className="lb-oscar-item-remove-btn"
                                onClick={() =>
                                  onRemoveOscarCustomNominee &&
                                  onRemoveOscarCustomNominee(category.id, nominee.id)
                                }
                                title="Remover da categoria"
                              >
                                <X size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Form para adicionar filme, curta ou indicado à categoria */}
                  {!isReadOnlyVisitor && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const text = categoryInputText[category.id];
                        if (text && text.trim() && onAddOscarCustomNominee) {
                          onAddOscarCustomNominee(category.id, text.trim());
                          setCategoryInputText((prev) => ({ ...prev, [category.id]: '' }));
                        }
                      }}
                      className="lb-oscar-add-nominee-form"
                    >
                      <input
                        type="text"
                        list="oscar-cinema-visits-datalist"
                        placeholder={`+ Adicionar filme ou curta em ${category.name.replace('Melhor ', '')}...`}
                        value={categoryInputText[category.id] || ''}
                        onChange={(e) =>
                          setCategoryInputText((prev) => ({
                            ...prev,
                            [category.id]: e.target.value,
                          }))
                        }
                        className="lb-oscar-add-input"
                      />
                      <button
                        type="submit"
                        disabled={!categoryInputText[category.id]?.trim()}
                        className="lb-oscar-add-submit-btn"
                      >
                        <Plus size={13} /> Adicionar
                      </button>
                    </form>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ABA 3: ESTATÍSTICAS COMPLETAS */}
      {activeTab === 'stats' && (
        <div className="lb-stats-dashboard">
          {/* Meta do Ano (Item 8) */}
          <div className="lb-goal-banner-card">
            <div className="lb-goal-top">
              <div>
                <span className="lb-eyebrow">
                  <Target size={12} style={{ verticalAlign: 'middle' }} /> META ANUAL DE
                  CINEMA ({new Date().getFullYear()})
                </span>
                <h3>
                  {stats.currentYearVisitsCount} de {stats.goalTarget} idas ao cinema (
                  {stats.goalPct}%)
                </h3>
              </div>

              {!isReadOnlyVisitor && (
                <div>
                  {editingGoal ? (
                    <form onSubmit={handleSaveGoal} className="lb-goal-edit-form">
                      <input
                        type="number"
                        min="1"
                        max="365"
                        className="lb-input lb-input-sm"
                        style={{ width: '75px' }}
                        value={goalInput}
                        onChange={(e) => setGoalInput(e.target.value)}
                      />
                      <button type="submit" className="lb-btn-primary lb-btn-sm">
                        <Check size={14} /> Salvar
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="lb-btn-small-outline"
                      onClick={() => setEditingGoal(true)}
                    >
                      Alterar Meta ({stats.goalTarget})
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="lb-comparison-track">
              <div
                className="lb-comparison-fill-free"
                style={{ width: `${stats.goalPct}%` }}
              />
            </div>
          </div>

          {/* Card Controle de Gastos com Assinaturas de Cinema */}
          <div className="lb-subscription-card">
            <div className="lb-subscription-header">
              <div>
                <span className="lb-eyebrow lb-eyebrow-red">
                  <CreditCard size={12} style={{ verticalAlign: 'middle' }} /> CONTROLE DE ASSINATURAS DE CINEMA ({new Date().getFullYear()})
                </span>
                <h3>Assinatura &amp; Mensalidades</h3>
              </div>

              {!isReadOnlyVisitor && !editingSubscription && (
                <button
                  type="button"
                  className="lb-btn-small-outline"
                  onClick={() => setEditingSubscription(true)}
                >
                  <Edit3 size={13} /> Editar Assinatura
                </button>
              )}
            </div>

            {editingSubscription && !isReadOnlyVisitor ? (
              <form onSubmit={handleSaveSubscription} className="lb-subscription-edit-form">
                <div className="lb-subscription-inputs-grid">
                  <div className="lb-field-group">
                    <label className="lb-label">Quanto já gastou no ano (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="lb-input"
                      placeholder="Ex: 382.80"
                      value={subSpentInput}
                      onChange={(e) => setSubSpentInput(e.target.value)}
                    />
                  </div>

                  <div className="lb-field-group">
                    <label className="lb-label">Dia que bate a assinatura (1 a 31)</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      className="lb-input"
                      placeholder="Ex: 15"
                      value={subDayInput}
                      onChange={(e) => setSubDayInput(e.target.value)}
                    />
                  </div>

                  <div className="lb-field-group">
                    <label className="lb-label">Valor mensal da assinatura (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="lb-input"
                      placeholder="Ex: 38.90"
                      value={subPriceInput}
                      onChange={(e) => setSubPriceInput(e.target.value)}
                    />
                  </div>
                </div>

                <div className="lb-subscription-form-actions">
                  <button
                    type="button"
                    className="lb-btn-secondary lb-btn-sm"
                    onClick={() => {
                      setSubSpentInput(String(subscriptionConfig?.spentInYear ?? 0));
                      setSubDayInput(String(subscriptionConfig?.billingDay ?? 10));
                      setSubPriceInput(String(subscriptionConfig?.monthlyPrice ?? 0));
                      setEditingSubscription(false);
                    }}
                  >
                    Cancelar
                  </button>
                  <button type="submit" className="lb-btn-primary lb-btn-sm">
                    <Check size={14} /> Salvar Valores
                  </button>
                </div>
              </form>
            ) : (
              <div className="lb-subscription-metrics-grid">
                <div className="lb-sub-metric-item">
                  <span className="lb-sub-metric-label">Gasto com Assinatura no Ano</span>
                  <strong className="lb-sub-metric-val highlight">
                    {formatCurrencyBRL(subscriptionConfig?.spentInYear || 0)}
                  </strong>
                  <span className="lb-sub-metric-sub">
                    Integrado ao Gasto Total Acumulado
                  </span>
                </div>

                <div className="lb-sub-metric-item">
                  <span className="lb-sub-metric-label">Dia da Cobrança</span>
                  <strong className="lb-sub-metric-val">
                    Todo dia {String(nextBillingInfo.billingDay).padStart(2, '0')}
                  </strong>
                  <span
                    className={`lb-sub-billing-pill ${
                      nextBillingInfo.isTodayOrSoon ? 'soon' : ''
                    }`}
                  >
                    {nextBillingInfo.statusLabel}
                  </span>
                </div>

                <div className="lb-sub-metric-item">
                  <span className="lb-sub-metric-label">Valor da Mensalidade</span>
                  <strong className="lb-sub-metric-val">
                    {Number(subscriptionConfig?.monthlyPrice || 0) > 0
                      ? `${formatCurrencyBRL(subscriptionConfig.monthlyPrice)} / mês`
                      : 'Não definido'}
                  </strong>
                  <span className="lb-sub-metric-sub">
                    Lembrete informativo de renovação
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Card Principal: Médias de Gastos, Tempo de Tela Grande e Frequência */}
          <div className="lb-stats-hero-card">
            <div className="lb-stats-hero-header">
              <div>
                <span className="lb-eyebrow">
                  MÉDIAS FINANCEIRAS & TEMPO TOTAL DE TELA GRANDE
                </span>
                <h3>Resumo de Custos, Frequência e Horas de Sala</h3>
              </div>
              <div className="lb-stats-free-pill">
                Média de {stats.avgVisitsPerMonth.toFixed(1).replace('.0', '')} idas / mês
              </div>
            </div>

            <div className="lb-stats-kpi-grid lb-stats-kpi-4">
              <div className="lb-kpi-box green">
                <span className="lb-kpi-label">Gasto Médio por Ida</span>
                <strong className="lb-kpi-value">
                  {formatCurrencyBRL(stats.avgSpentPerVisit)}
                </strong>
                <span className="lb-kpi-sub">
                  Custo médio por sessão ({stats.total} idas)
                </span>
              </div>

              <div className="lb-kpi-box blue">
                <span className="lb-kpi-label">Média de Gasto Mensal</span>
                <strong className="lb-kpi-value">
                  {formatCurrencyBRL(stats.avgSpentPerMonth)}
                </strong>
                <span className="lb-kpi-sub">
                  Sobre {stats.monthsDenominator}{' '}
                  {stats.monthsDenominator === 1 ? 'mês' : 'meses'} no período
                </span>
              </div>

              <div className="lb-kpi-box orange">
                <span className="lb-kpi-label">Gasto Total Acumulado</span>
                <strong className="lb-kpi-value">
                  {formatCurrencyBRL(stats.totalSpent)}
                </strong>
                <span className="lb-kpi-sub">
                  {stats.subscriptionSpentForPeriod > 0
                    ? `Idas: ${formatCurrencyBRL(stats.visitsOnlySpent)} + Assinatura: ${formatCurrencyBRL(stats.subscriptionSpentForPeriod)}`
                    : 'Soma de todos os custos'}
                </span>
              </div>

              <div className="lb-kpi-box purple">
                <span className="lb-kpi-label">Tempo na Sala de Cinema</span>
                <strong className="lb-kpi-value">
                  {formatMinutesToHours(stats.totalMinutes)}
                </strong>
                <span className="lb-kpi-sub">
                  {stats.totalMinutes} minutos de tela grande
                </span>
              </div>
            </div>
          </div>

          {/* Gráfico Mensal de Idas e Gastos (Jan a Dez) - Item 3 */}
          <div className="lb-stat-panel">
            <div className="lb-panel-header-split">
              <h4>
                <CalendarIcon size={16} /> Evolução Mensal de Idas e Gastos (Jan – Dez)
              </h4>
              <span className="lb-label-subtle">
                Passe o mouse ou toque na barra para ver o gasto do mês
              </span>
            </div>

            <div className="lb-monthly-chart-grid">
              {MONTH_SHORT.map((mName, idx) => {
                const count = stats.monthlyCounts[idx];
                const spent = stats.monthlySpent[idx];
                const heightPct = Math.round(
                  (count / stats.maxMonthCount) * 100
                );
                return (
                  <div
                    key={mName}
                    className="lb-month-bar-col"
                    title={`${MONTH_NAMES[idx]}: ${count} ida(s) • Gasto: ${formatCurrencyBRL(
                      spent
                    )}`}
                  >
                    <span className="lb-month-bar-val">
                      {count > 0 ? count : ''}
                    </span>
                    <div className="lb-month-bar-track">
                      <div
                        className={`lb-month-bar-fill ${count > 0 ? 'has-val' : ''}`}
                        style={{ height: `${Math.max(count > 0 ? 12 : 3, heightPct)}%` }}
                      />
                    </div>
                    <span className="lb-month-bar-label">{mName}</span>
                    <span className="lb-month-bar-spent">
                      {spent > 0 ? `R$${Math.round(spent)}` : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lb-stats-cards-grid">
            {/* Dia da Semana Favorito (Item 1) */}
            <div className="lb-stat-panel">
              <div className="lb-panel-header-split">
                <h4>
                  <CalendarIcon size={16} /> Dia da Semana Favorito
                </h4>
                {stats.total > 0 && (
                  <span className="lb-fav-day-badge">
                    Dia oficial: <strong>{stats.favWeekdayName}</strong> (
                    {stats.favWeekdayPct}%)
                  </span>
                )}
              </div>

              <div className="lb-weekday-chart">
                {WEEKDAY_SHORT.map((wLabel, idx) => {
                  const cnt = stats.weekdayCounts[idx];
                  const pct = Math.round((cnt / stats.maxWeekdayCount) * 100);
                  const isTop =
                    cnt > 0 && cnt === stats.maxWeekdayCount;
                  return (
                    <div key={wLabel} className="lb-weekday-col">
                      <span className="lb-weekday-count">{cnt}</span>
                      <div className="lb-weekday-track">
                        <div
                          className={`lb-weekday-fill ${isTop ? 'top' : ''}`}
                          style={{ height: `${Math.max(cnt > 0 ? 14 : 4, pct)}%` }}
                        />
                      </div>
                      <span className={`lb-weekday-name ${isTop ? 'top' : ''}`}>
                        {wLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Gêneros, Atores & Estúdios no Cinema */}
            <div className="lb-stat-panel">
              <h4>
                <Clapperboard size={16} /> Top Gêneros, Atores & Estúdios (TMDB)
              </h4>
              <div className="lb-ranking-triple">
                <div>
                  <span className="lb-ranking-subtitle">Gêneros mais vistos</span>
                  {stats.topGenres.length === 0 ? (
                    <p className="lb-muted-small">Calculando via TMDB...</p>
                  ) : (
                    <ul className="lb-ranking-list">
                      {stats.topGenres.map(([name, count]) => (
                        <li key={name}>
                          <span>{name}</span>
                          <strong>{count}x</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <span className="lb-ranking-subtitle">Atores mais vistos</span>
                  {stats.topActors.length === 0 ? (
                    <p className="lb-muted-small">Calculando via TMDB...</p>
                  ) : (
                    <ul className="lb-ranking-list">
                      {stats.topActors.map(([name, count]) => (
                        <li key={name}>
                          <span>{name}</span>
                          <strong>{count}x</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <span className="lb-ranking-subtitle">Estúdios / Produtoras</span>
                  {stats.topStudios.length === 0 ? (
                    <p className="lb-muted-small">Calculando via TMDB...</p>
                  ) : (
                    <ul className="lb-ranking-list">
                      {stats.topStudios.map(([name, count]) => (
                        <li key={name}>
                          <span>{name}</span>
                          <strong>{count}x</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            {/* Origem do Ingresso + Custo Médio por Modalidade */}
            <div className="lb-stat-panel">
              <h4>
                <Ticket size={16} /> Por Origem & Gasto Médio por Modalidade
              </h4>
              <div className="lb-bar-list">
                {['Club', 'Voucher', 'Comprado'].map((orig) => {
                  const count = stats.byOrigin[orig] || 0;
                  const totalOrigSpent = stats.spentByOrigin[orig] || 0;
                  const avgOrig = count > 0 ? totalOrigSpent / count : 0;
                  const pct =
                    stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                  return (
                    <div key={orig} className="lb-bar-item">
                      <div className="lb-bar-item-top">
                        <span>
                          <strong>{orig}</strong> — {count}x ({pct}%)
                        </span>
                        <span className="lb-bar-avg-tag">
                          Média: {formatCurrencyBRL(avgOrig)}/ida
                        </span>
                      </div>
                      <div className="lb-bar-bg">
                        <div
                          className={`lb-bar-fg orig-${orig.toLowerCase()}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Formato da Sala */}
            <div className="lb-stat-panel">
              <h4>
                <Film size={16} /> Por Formato de Sala
              </h4>
              <div className="lb-bar-list">
                {['IMAX', 'XD', '3D', '2D'].map((fmt) => {
                  const count = stats.byFormat[fmt] || 0;
                  const pct =
                    stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                  return (
                    <div key={fmt} className="lb-bar-item">
                      <div className="lb-bar-item-top">
                        <span
                          className={`lb-stat-fmt-label brand-text-${fmt.toLowerCase()}`}
                        >
                          {fmt}
                        </span>
                        <strong>
                          {count} ({pct}%)
                        </strong>
                      </div>
                      <div className="lb-bar-bg">
                        <div
                          className={`lb-bar-fg fmt-${fmt.toLowerCase()}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Áudio & Destaques */}
            <div className="lb-stat-panel">
              <h4>
                <Award size={16} /> Áudio & Destaques do Diário
              </h4>
              <div className="lb-bar-list">
                {['Legendado', 'Dublado', 'Original'].map((aud) => {
                  const count = stats.byAudio[aud] || 0;
                  const pct =
                    stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                  return (
                    <div key={aud} className="lb-bar-item">
                      <div className="lb-bar-item-top">
                        <span>{aud}</span>
                        <strong>
                          {count} ({pct}%)
                        </strong>
                      </div>
                      <div className="lb-bar-bg">
                        <div className="lb-bar-fg" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="lb-mini-highlights-row lb-mini-highlights-4">
                <div className="lb-mini-highlight">
                  <Sparkles size={14} />
                  <div>
                    <strong>{stats.preReleaseCount}</strong>
                    <span>Pré (PRÉ)</span>
                  </div>
                </div>
                <div className="lb-mini-highlight">
                  <History size={14} />
                  <div>
                    <strong>{stats.reexibicaoCount}</strong>
                    <span>Reexib. (RE)</span>
                  </div>
                </div>
                <div className="lb-mini-highlight">
                  <RotateCcw size={14} />
                  <div>
                    <strong>{stats.rewatchCount}</strong>
                    <span>Rewatches</span>
                  </div>
                </div>
                <div className="lb-mini-highlight">
                  <span className="lb-green-star">★</span>
                  <div>
                    <strong>{stats.avgRating.toFixed(1)}</strong>
                    <span>Nota Média</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Top Cinemas e Companhias */}
            <div className="lb-stat-panel">
              <h4>
                <MapPin size={16} /> Top Cinemas & Companhias
              </h4>
              <div className="lb-ranking-split">
                <div>
                  <span className="lb-ranking-subtitle">Cinemas mais visitados</span>
                  {stats.topCinemas.length === 0 ? (
                    <p className="lb-muted-small">Nenhum local informado</p>
                  ) : (
                    <ul className="lb-ranking-list">
                      {stats.topCinemas.map(([name, count]) => (
                        <li key={name}>
                          <span>{name}</span>
                          <strong>{count}x</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <span className="lb-ranking-subtitle">Companhias (por pessoa)</span>
                  {stats.topCompanies.length === 0 ? (
                    <p className="lb-muted-small">Sem registros</p>
                  ) : (
                    <ul className="lb-ranking-list">
                      {stats.topCompanies.map(([name, count]) => (
                        <li key={name}>
                          <span>{name}</span>
                          <strong>{count}x</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 4: EM BREVE / QUERO VER NO CINEMA (Item 6) */}
      {activeTab === 'upcoming' && (
        <div className="lb-upcoming-container">
          <div className="lb-upcoming-header-card">
            <div className="lb-upcoming-subtabs">
              <button
                type="button"
                className={`lb-seg-btn ${
                  upcomingSubTab === 'watchlist' ? 'active' : ''
                }`}
                onClick={() => setUpcomingSubTab('watchlist')}
              >
                <BookmarkCheck size={14} /> Quero Ver no Cinema ({watchlist.length})
              </button>
              <button
                type="button"
                className={`lb-seg-btn ${
                  upcomingSubTab === 'upcoming' ? 'active' : ''
                }`}
                onClick={() => setUpcomingSubTab('upcoming')}
              >
                <Sparkles size={14} /> Próximas Estreias (Brasil)
              </button>
              <button
                type="button"
                className={`lb-seg-btn ${
                  upcomingSubTab === 'now_playing' ? 'active' : ''
                }`}
                onClick={() => setUpcomingSubTab('now_playing')}
              >
                <Film size={14} /> Em Cartaz Agora
              </button>
            </div>

            {!isReadOnlyVisitor && (
              <div className="lb-upcoming-search-wrap">
                <div className="lb-filter-search">
                  <Search size={15} />
                  <input
                    type="text"
                    placeholder="Buscar qualquer filme para adicionar à sua lista Quero Ver..."
                    value={watchlistSearch}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWatchlistSearch(val);
                      if (val.trim().length >= 2) {
                        setIsSearchingWatchlist(true);
                      } else {
                        setIsSearchingWatchlist(false);
                        setWatchlistSearchResults([]);
                      }
                    }}
                  />
                  {isSearchingWatchlist && (
                    <Loader2 size={16} className="lb-spin-icon" />
                  )}
                </div>

                {(isSearchingWatchlist ||
                  watchlistSearchResults.length > 0 ||
                  watchlistSearch.trim().length >= 2) && (
                  <div className="lb-search-dropdown">
                    {isSearchingWatchlist && (
                      <div className="lb-search-loading-row">
                        <Loader2 size={15} className="lb-spin-icon" />
                        <span>
                          Pesquisando filmes no TMDB para "{watchlistSearch.trim()}"...
                        </span>
                      </div>
                    )}
                    {!isSearchingWatchlist &&
                      watchlistSearchResults.length === 0 &&
                      watchlistSearch.trim().length >= 2 && (
                        <div className="lb-search-loading-row muted">
                          <span>
                            Nenhum filme encontrado para "{watchlistSearch.trim()}".
                          </span>
                        </div>
                      )}
                    {watchlistSearchResults.map((item, idx) => (
                      <button
                        key={`${item.tmdbId || idx}-${item.title}`}
                        type="button"
                        className="lb-search-option"
                        onClick={() => {
                          if (onToggleWatchlistItem) onToggleWatchlistItem(item);
                          setWatchlistSearch('');
                          setWatchlistSearchResults([]);
                          setIsSearchingWatchlist(false);
                        }}
                      >
                        {item.posterUrl ? (
                          <img
                            src={item.posterUrl}
                            alt={item.title}
                            className="lb-search-thumb"
                          />
                        ) : (
                          <div className="lb-search-thumb-empty">
                            <Film size={16} />
                          </div>
                        )}
                        <div className="lb-search-meta">
                          <strong>{item.title}</strong>
                          <span>
                            Estreia: {formatDateBR(item.releaseDate)}
                          </span>
                        </div>
                        <span className="lb-search-source-tag">+ Quero Ver</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {upcomingSubTab === 'watchlist' ? (
            sortedWatchlist.length === 0 ? (
              <div className="lb-empty-state">
                <Bookmark size={40} />
                <h3>Sua lista "Quero Ver no Cinema" está vazia</h3>
                <p>
                  Use a busca acima ou explore as abas <strong>Próximas Estreias</strong> e{' '}
                  <strong>Em Cartaz Agora</strong> para salvar os filmes que você planeja
                  ver na telona!
                </p>
              </div>
            ) : (
              <div className="lb-poster-gallery-grid">
                {sortedWatchlist.map((movie) => (
                  <div
                    key={movie.tmdbId || movie.title}
                    className="lb-poster-card"
                    onClick={() => handleOpenUpcomingMovieDetail(movie)}
                    title="Clique para ver estreia, diretor, atores, duração e sinopse"
                  >
                    <div className="lb-poster-frame">
                      {movie.posterUrl ? (
                        <img
                          src={movie.posterUrl}
                          alt={movie.title}
                          className="lb-poster-img"
                        />
                      ) : (
                        <div className="lb-poster-fallback">
                          <Film size={28} />
                          <span>{movie.title}</span>
                        </div>
                      )}
                      <div className="lb-poster-top-badges">
                        <span className="lb-mini-badge prerelease">
                          {getCountdownLabel(movie.releaseDate)}
                        </span>
                      </div>
                    </div>

                    <div className="lb-poster-caption">
                      <h4 className="lb-poster-title" title={movie.title}>
                        {movie.title}
                      </h4>
                      {!isReadOnlyVisitor && (
                        <div
                          className="lb-watchlist-card-actions"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="lb-btn-primary lb-btn-xs"
                            onClick={() =>
                              onLogFromWatchlist && onLogFromWatchlist(movie)
                            }
                          >
                            <Plus size={12} /> Já Fui!
                          </button>
                          <button
                            type="button"
                            className="lb-poster-delete-btn"
                            onClick={() =>
                              onToggleWatchlistItem && onToggleWatchlistItem(movie)
                            }
                            title="Remover da lista Quero Ver"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : loadingReleases ? (
            <div className="lb-empty-state">
              <Loader2 size={32} className="lb-spin-icon" />
              <p>Buscando calendário de filmes do Brasil no TMDB...</p>
            </div>
          ) : (
            <>
              {upcomingSubTab === 'upcoming' && (
                <div className="lb-upcoming-sort-bar">
                  <span className="lb-upcoming-sort-label">Ordenar estreias por:</span>
                  <div className="lb-upcoming-sort-buttons">
                    <button
                      type="button"
                      className={`lb-sort-pill-btn ${
                        upcomingSortMode === 'date' ? 'active' : ''
                      }`}
                      onClick={() => setUpcomingSortMode('date')}
                    >
                      <CalendarIcon size={13} /> Mais Próximos
                    </button>
                    <button
                      type="button"
                      className={`lb-sort-pill-btn ${
                        upcomingSortMode === 'popularity' ? 'active' : ''
                      }`}
                      onClick={() => setUpcomingSortMode('popularity')}
                    >
                      <Sparkles size={13} /> Mais Aguardados
                    </button>
                  </div>
                </div>
              )}

              <div className="lb-poster-gallery-grid">
                {displayedTmdbReleases.map((movie) => {
                  const isSaved = watchlist.some(
                    (w) =>
                      (w.tmdbId && w.tmdbId === movie.tmdbId) ||
                      w.title === movie.title
                  );
                  return (
                    <div
                      key={movie.tmdbId || movie.title}
                      className="lb-poster-card"
                      onClick={() => handleOpenUpcomingMovieDetail(movie)}
                      title="Clique para ver estreia, diretor, atores, duração e sinopse"
                    >
                      <div className="lb-poster-frame">
                        <img
                          src={movie.posterUrl}
                          alt={movie.title}
                          className="lb-poster-img"
                          loading="lazy"
                        />
                        <div className="lb-poster-top-badges">
                          <span className="lb-mini-badge format">
                            {getCountdownLabel(movie.releaseDate)}
                          </span>
                        </div>
                      </div>

                      <div className="lb-poster-caption">
                        <h4 className="lb-poster-title" title={movie.title}>
                          {movie.title}
                        </h4>
                        {!isReadOnlyVisitor && (
                          <div
                            className="lb-watchlist-card-actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className={`lb-btn-xs ${
                                isSaved ? 'lb-btn-secondary' : 'lb-btn-outline-green'
                              }`}
                              onClick={() =>
                                onToggleWatchlistItem && onToggleWatchlistItem(movie)
                              }
                            >
                              {isSaved ? '✓ Salvo' : '+ Quero Ver'}
                            </button>
                            <button
                              type="button"
                              className="lb-btn-primary lb-btn-xs"
                              onClick={() =>
                                onLogFromWatchlist && onLogFromWatchlist(movie)
                              }
                            >
                              Registrar Ida
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {upcomingSubTab === 'upcoming' && hasMoreReleases && (
                <div className="lb-load-more-wrap">
                  <button
                    type="button"
                    className="lb-btn-secondary"
                    onClick={handleLoadMoreReleases}
                    disabled={loadingMoreReleases}
                  >
                    {loadingMoreReleases ? (
                      <>
                        <Loader2 size={16} className="lb-spin-icon" /> Carregando mais 20
                        filmes...
                      </>
                    ) : (
                      <>
                        <Plus size={16} /> Carregar Mais Filmes (+20)
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Modal de Detalhes Básicos e Ficha Técnica do Filme (Abas de Em Breve) */}
      {selectedUpcomingMovie && (
        <div
          className="lb-modal-backdrop"
          onClick={() => setSelectedUpcomingMovie(null)}
        >
          <div
            className="lb-modal-card lb-detail-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="lb-modal-top-close"
              onClick={() => setSelectedUpcomingMovie(null)}
              aria-label="Fechar detalhes do filme"
              title="Fechar"
            >
              <X size={20} />
            </button>
            <div className="lb-detail-layout">
              {selectedUpcomingMovie.posterUrl ? (
                <img
                  src={selectedUpcomingMovie.posterUrl}
                  alt={selectedUpcomingMovie.title}
                  className="lb-detail-poster"
                />
              ) : (
                <div className="lb-detail-poster-empty">
                  <Film size={36} />
                </div>
              )}

              <div className="lb-detail-info">
                <div className="lb-diary-badges-line">
                  <span className="lb-tag lb-tag-prerelease">
                    <CalendarIcon size={11} />{' '}
                    {getCountdownLabel(selectedUpcomingMovie.releaseDate)}
                  </span>
                  {selectedUpcomingMovie.studio && (
                    <span className="lb-tag lb-tag-origin">
                      🏛️ {selectedUpcomingMovie.studio}
                    </span>
                  )}
                  {selectedUpcomingMovie.runtime > 0 && (
                    <span className="lb-tag lb-tag-audio">
                      <Clock size={11} /> {selectedUpcomingMovie.runtime} min
                    </span>
                  )}
                  {selectedUpcomingMovie.tmdbRating > 0 && (
                    <span className="lb-tag lb-tag-rewatch">
                      ★ TMDB {selectedUpcomingMovie.tmdbRating}
                    </span>
                  )}
                </div>

                <h2>{selectedUpcomingMovie.title}</h2>
                {selectedUpcomingMovie.originalTitle &&
                  selectedUpcomingMovie.originalTitle !==
                    selectedUpcomingMovie.title && (
                    <p
                      className="lb-muted-small"
                      style={{ marginTop: '-6px', marginBottom: '10px' }}
                    >
                      Título original: <em>{selectedUpcomingMovie.originalTitle}</em>
                    </p>
                  )}

                {loadingUpcomingDetail && (
                  <div
                    className="lb-search-loading-row"
                    style={{ marginBottom: '12px', borderRadius: '8px' }}
                  >
                    <Loader2 size={15} className="lb-spin-icon" />
                    <span>
                      Buscando diretor, elenco, duração e produtora no TMDB...
                    </span>
                  </div>
                )}

                <div className="lb-detail-grid">
                  <div>
                    <span>Dia de Estreia</span>
                    <strong>
                      {formatDateBR(selectedUpcomingMovie.releaseDate)}
                    </strong>
                  </div>
                  <div>
                    <span>Duração</span>
                    <strong>
                      {selectedUpcomingMovie.runtime > 0
                        ? `${selectedUpcomingMovie.runtime} minutos`
                        : loadingUpcomingDetail
                        ? 'Carregando...'
                        : 'Não informada'}
                    </strong>
                  </div>
                  <div>
                    <span>Direção</span>
                    <strong>
                      {selectedUpcomingMovie.director ||
                        (loadingUpcomingDetail ? 'Carregando...' : 'Não informado')}
                    </strong>
                  </div>
                  <div>
                    <span>Estúdio / Distribuidora</span>
                    <strong>
                      {selectedUpcomingMovie.studio ||
                        (loadingUpcomingDetail ? 'Carregando...' : 'Não informado')}
                    </strong>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span>Atores Principais (Top 3)</span>
                    <strong>
                      {selectedUpcomingMovie.cast?.length > 0
                        ? selectedUpcomingMovie.cast.slice(0, 3).join(', ')
                        : loadingUpcomingDetail
                        ? 'Carregando elenco...'
                        : 'Elenco ainda não divulgado'}
                    </strong>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span>Gêneros</span>
                    <strong>
                      {selectedUpcomingMovie.genres?.length > 0
                        ? selectedUpcomingMovie.genres.join(', ')
                        : loadingUpcomingDetail
                        ? 'Carregando...'
                        : 'Não informados'}
                    </strong>
                  </div>
                  {selectedUpcomingMovie.overview && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <span>Sinopse</span>
                      <p className="lb-detail-comment-box" style={{ fontStyle: 'normal' }}>
                        {selectedUpcomingMovie.overview}
                      </p>
                    </div>
                  )}
                </div>

                <div className="lb-detail-actions">
                  <button
                    type="button"
                    className="lb-btn-secondary"
                    onClick={() => setSelectedUpcomingMovie(null)}
                  >
                    Fechar
                  </button>
                  {!isReadOnlyVisitor && (
                    <>
                      <button
                        type="button"
                        className="lb-btn-outline-green"
                        onClick={() => {
                          if (onToggleWatchlistItem) {
                            onToggleWatchlistItem(selectedUpcomingMovie);
                          }
                        }}
                      >
                        {watchlist.some(
                          (w) =>
                            (w.tmdbId &&
                              w.tmdbId === selectedUpcomingMovie.tmdbId) ||
                            w.title === selectedUpcomingMovie.title
                        )
                          ? '✓ Na Lista Quero Ver (Remover)'
                          : '+ Adicionar ao Quero Ver'}
                      </button>
                      <button
                        type="button"
                        className="lb-btn-primary"
                        onClick={() => {
                          const target = selectedUpcomingMovie;
                          setSelectedUpcomingMovie(null);
                          if (onLogFromWatchlist) onLogFromWatchlist(target);
                        }}
                      >
                        <Plus size={15} /> Já Fui! Registrar Ida
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Detalhes Rápidos da Ida */}
      {selectedVisitDetail && (
        <div
          className="lb-modal-backdrop"
          onClick={() => setSelectedVisitDetail(null)}
        >
          <div
            className="lb-modal-card lb-detail-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="lb-modal-top-close"
              onClick={() => setSelectedVisitDetail(null)}
              aria-label="Fechar detalhes da ida"
              title="Fechar"
            >
              <X size={20} />
            </button>
            <div className="lb-detail-layout">
              {selectedVisitDetail.poster_url ? (
                <img
                  src={selectedVisitDetail.poster_url}
                  alt={selectedVisitDetail.title}
                  className="lb-detail-poster"
                />
              ) : (
                <div className="lb-detail-poster-empty">
                  <Film size={36} />
                </div>
              )}

              <div className="lb-detail-info">
                <div className="lb-diary-badges-line">
                  {selectedVisitDetail.isPreRelease && (
                    <span className="lb-tag lb-tag-prerelease">
                      <Sparkles size={11} /> PRÉ-ESTREIA
                    </span>
                  )}
                  {selectedVisitDetail.isReexibicao && (
                    <span className="lb-tag lb-tag-reexibicao">
                      <History size={11} /> RE (REEXIBIÇÃO)
                    </span>
                  )}
                  {selectedVisitDetail.isRewatch && (
                    <span className="lb-tag lb-tag-rewatch">
                      <RotateCcw size={11} /> REASSISTIDO
                    </span>
                  )}
                  <span
                    className={`lb-tag lb-tag-format brand-${String(
                      selectedVisitDetail.session_format || '2D'
                    ).toLowerCase()}`}
                  >
                    {selectedVisitDetail.session_format}
                  </span>
                  <span className="lb-tag lb-tag-origin">
                    {selectedVisitDetail.ticket_origin}
                  </span>
                  <span className="lb-tag lb-tag-audio">
                    {selectedVisitDetail.audio_type}
                  </span>
                  {selectedVisitDetail.isAlone ? (
                    <span className="lb-tag lb-tag-soz">
                      <User size={11} /> SOZ
                    </span>
                  ) : (
                    <span className="lb-tag lb-tag-aco">
                      <Users size={11} /> ACO
                    </span>
                  )}
                </div>

                <h2>{selectedVisitDetail.title}</h2>

                {(selectedVisitDetail.runtime > 0 ||
                  selectedVisitDetail.director ||
                  selectedVisitDetail.studio ||
                  selectedVisitDetail.cast?.length > 0 ||
                  selectedVisitDetail.genres?.length > 0) && (
                  <div className="lb-tmdb-auto-meta-strip">
                    {selectedVisitDetail.runtime > 0 && (
                      <span>
                        <Clock size={12} /> {selectedVisitDetail.runtime} min
                      </span>
                    )}
                    {selectedVisitDetail.studio && (
                      <span>🏛️ {selectedVisitDetail.studio}</span>
                    )}
                    {selectedVisitDetail.director && (
                      <span>
                        <Clapperboard size={12} /> {selectedVisitDetail.director}
                      </span>
                    )}
                    {selectedVisitDetail.cast?.length > 0 && (
                      <span>⭐ {selectedVisitDetail.cast.slice(0, 3).join(', ')}</span>
                    )}
                    {selectedVisitDetail.genres?.length > 0 && (
                      <span>🎭 {selectedVisitDetail.genres.join(', ')}</span>
                    )}
                  </div>
                )}

                <div className="lb-detail-rating-row">
                  <StarDisplay
                    rating={selectedVisitDetail.rating}
                    size="lg"
                    showNumeric
                  />
                </div>

                <div className="lb-detail-grid">
                  <div>
                    <span>Dia da Ida</span>
                    <strong>{formatDateBR(selectedVisitDetail.visit_date)}</strong>
                  </div>
                  <div>
                    <span>Dia de Estreia</span>
                    <strong>{formatDateBR(selectedVisitDetail.release_date)}</strong>
                  </div>
                  <div>
                    <span>Custo / Valor Gasto</span>
                    <strong>{formatCurrencyBRL(selectedVisitDetail.price_paid)}</strong>
                  </div>
                  <div>
                    <span>Cinema / Local</span>
                    <strong>{selectedVisitDetail.cinema_location || '—'}</strong>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span>Companhia(s)</span>
                    <div className="lb-detail-companions-list">
                      {parseCompanions(
                        selectedVisitDetail.companionsList || selectedVisitDetail.company
                      ).length === 0 ? (
                        <strong>Sozinho (SOZ)</strong>
                      ) : (
                        parseCompanions(
                          selectedVisitDetail.companionsList || selectedVisitDetail.company
                        ).map((person) => (
                          <span key={person} className="lb-mini-person-pill">
                            {person}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <div className="lb-detail-actions">
                  <button
                    type="button"
                    className="lb-btn-secondary"
                    onClick={() => setSelectedVisitDetail(null)}
                  >
                    Fechar
                  </button>
                  {!isReadOnlyVisitor && (
                    <>
                      <button
                        type="button"
                        className="lb-btn-primary"
                        onClick={() => {
                          const target = selectedVisitDetail;
                          setSelectedVisitDetail(null);
                          onEditVisit(target);
                        }}
                      >
                        <Edit3 size={15} /> Editar
                      </button>
                      <button
                        type="button"
                        className="lb-btn-danger"
                        onClick={() => {
                          const target = selectedVisitDetail;
                          setSelectedVisitDetail(null);
                          onDeleteVisit(target);
                        }}
                      >
                        <Trash2 size={15} /> Excluir
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
