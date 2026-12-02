import React, { useRef, useState } from 'react';
import { NEWS_ARTICLES } from '../data/constants';
import type { AppSettings, NewsArticle, NewsNavTab } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface NewsPortalScreenProps {
  settings: AppSettings;
  userPin: string;
  totalUnread: number;
  hasDisguisedCall: boolean;
  bookmarkedIds: string[];
  activeArticle: NewsArticle | null;
  onSelectArticle: (article: NewsArticle | null) => void;
  onToggleBookmark: (articleId: string) => void;
  onToggleColorMode: () => void;
  onTriggerPushSim: () => void;
  onOpenPinOverlay: () => void;
  onUnlockVaultDirect: (asDecoy: boolean) => void;
  onReturnToActiveCall: () => void;
  onCopyLink: () => void;
}

export const NewsPortalScreen: React.FC<NewsPortalScreenProps> = ({
  settings,
  userPin,
  totalUnread,
  hasDisguisedCall,
  bookmarkedIds,
  activeArticle,
  onSelectArticle,
  onToggleBookmark,
  onToggleColorMode,
  onTriggerPushSim,
  onOpenPinOverlay,
  onUnlockVaultDirect,
  onReturnToActiveCall,
  onCopyLink,
}) => {
  const [newsNav, setNewsNav] = useState<NewsNavTab>('home');
  const [newsFilter, setNewsFilter] = useState<string>('Semua');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [hintDismissed, setHintDismissed] = useState(false);
  const [longPressActive, setLongPressActive] = useState(false);

  const logoTapCountRef = useRef(0);
  const logoTapTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const portal = settings.portalName || 'MetroBerita';
  const letter = portal[0].toUpperCase();
  const isDark = settings.colorMode === 'dark';

  const dateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  // SECRET GESTURE 1: Triple-Tap Logo
  const handleLogoSecretTap = () => {
    if (!settings.gestures.tripleTap) return;
    logoTapCountRef.current += 1;
    if (logoTapTimerRef.current) window.clearTimeout(logoTapTimerRef.current);
    if (logoTapCountRef.current >= 3) {
      logoTapCountRef.current = 0;
      onOpenPinOverlay();
    } else {
      logoTapTimerRef.current = window.setTimeout(() => {
        logoTapCountRef.current = 0;
      }, 650);
    }
  };

  // SECRET GESTURE 2: Long-Press Breaking Ticker (1.2s)
  const startBreakingLongPress = () => {
    if (!settings.gestures.longPress) return;
    setLongPressActive(true);
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      setLongPressActive(false);
      onOpenPinOverlay();
    }, 1200);
  };

  const cancelBreakingLongPress = () => {
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    setLongPressActive(false);
  };

  // SECRET GESTURE 3: Search PIN / #vault / #chat
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = searchQuery.trim();
    const decoyPin = settings.decoyPin || '0000';

    if (settings.gestures.searchPin) {
      if (val === userPin) {
        setSearchQuery('');
        setAppliedSearch('');
        setSearchOpen(false);
        onUnlockVaultDirect(false);
        return;
      }
      if (settings.decoyEnabled && val === decoyPin) {
        setSearchQuery('');
        setAppliedSearch('');
        setSearchOpen(false);
        onUnlockVaultDirect(true);
        return;
      }
      if (val.toLowerCase() === '#chat' || val.toLowerCase() === '#vault') {
        setSearchQuery('');
        setAppliedSearch('');
        setSearchOpen(false);
        onOpenPinOverlay();
        return;
      }
    }
    setAppliedSearch(val);
  };

  // SECRET GESTURE 4: Double-Tap Date
  const handleDateDoubleTap = () => {
    if (!settings.gestures.doubleDate) return;
    onOpenPinOverlay();
  };

  const categories = ['Semua', ...(settings.activeCategories || [])];

  const filteredArticles = (() => {
    if (appliedSearch) {
      const q = appliedSearch.toLowerCase();
      return NEWS_ARTICLES.filter(
        (a) => a.title.toLowerCase().includes(q) || a.category.toLowerCase().includes(q)
      );
    }
    const allowed = settings.activeCategories || [];
    return NEWS_ARTICLES.filter((a) => {
      const inAllowed = allowed.length === 0 || allowed.includes(a.category);
      const matchFilter = newsFilter === 'Semua' || a.category === newsFilter;
      return inAllowed && matchFilter;
    });
  })();

  const savedArticles = NEWS_ARTICLES.filter((a) => bookmarkedIds.includes(a.id));
  const heroArticle = filteredArticles[0];
  const restArticles = filteredArticles.slice(1);

  const switchNav = (tab: NewsNavTab) => {
    setNewsNav(tab);
    setAppliedSearch('');
    if (tab === 'trending') {
      setNewsFilter(settings.activeCategories.includes('Teknologi') ? 'Teknologi' : 'Semua');
    } else if (tab === 'home') {
      setNewsFilter('Semua');
    }
  };

  const showMicrodot = settings.showMicrodot && totalUnread > 0;

  return (
    <section
      id="screen-news"
      className="flex-1 flex flex-col h-full news-bg overflow-hidden relative transition-colors duration-200"
    >
      {/* News Header */}
      <header className="news-surface border-b px-4 pt-3 pb-2.5 shrink-0 z-20 transition-colors duration-200">
        <div className="flex items-center justify-between">
          {/* SECRET GESTURE 1: Triple Tap Logo */}
          <div className="flex items-center gap-2 select-none">
            <button
              type="button"
              onClick={handleLogoSecretTap}
              className="w-8 h-8 rounded-lg news-bg-primary text-white flex items-center justify-center font-serif-news font-black text-lg shadow-sm relative cursor-pointer active:opacity-75"
              aria-label="Logo Portal Berita"
            >
              <span>{letter}</span>
              {showMicrodot && (
                <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-amber-300 opacity-90" />
              )}
            </button>
            <div>
              <div
                onClick={handleLogoSecretTap}
                className="font-serif-news font-black text-base news-text leading-none tracking-tight cursor-pointer"
              >
                {portal}
              </div>
              {/* SECRET GESTURE 4: Double Tap Date */}
              <div
                onDoubleClick={handleDateDoubleTap}
                className="text-[10px] news-muted font-medium mt-0.5 cursor-pointer"
              >
                {dateStr}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <PWAInstallButton compact />
            {/* Active Background Call Disguise Pill */}
            {hasDisguisedCall && (
              <button
                type="button"
                onClick={onReturnToActiveCall}
                className="px-2 py-1 rounded-full news-bg-soft news-text-primary text-[10px] font-bold flex items-center gap-1 animate-pulse"
              >
                <span className="w-1.5 h-1.5 rounded-full news-bg-primary" /> LIVE
              </button>
            )}
            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={onToggleColorMode}
              className="w-8 h-8 rounded-full news-surface-2 hover:opacity-80 flex items-center justify-center news-muted transition text-sm"
              title="Mode Gelap / Terang"
            >
              {isDark ? '☀️' : '🌙'}
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              className="w-8 h-8 rounded-full news-surface-2 hover:opacity-80 flex items-center justify-center news-muted transition"
              title="Cari berita"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </button>
            <button
              type="button"
              onClick={onTriggerPushSim}
              className="w-8 h-8 rounded-full news-surface-2 hover:opacity-80 flex items-center justify-center news-muted transition relative"
              title="Simulasi Notifikasi Kamuflase"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
            </button>
          </div>
        </div>

        {/* Expandable News Search (SECRET GESTURE 3) */}
        {searchOpen && (
          <div className="mt-2.5">
            <form onSubmit={handleSearchSubmit} className="relative">
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari berita, topik, atau kode..."
                className="w-full pl-9 pr-16 py-2 news-surface-2 rounded-xl text-xs news-text focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <svg
                className="w-4 h-4 news-muted absolute left-3 top-2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <button
                type="submit"
                className="absolute right-1.5 top-1 px-2.5 py-1 news-bg-primary text-white text-[11px] font-semibold rounded-lg"
              >
                Cari
              </button>
            </form>
          </div>
        )}

        {/* Category Pills */}
        {newsNav !== 'saved' && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar mt-2.5 pb-0.5">
            {categories.map((cat) => {
              const label = cat === 'Semua' ? 'Utama' : cat;
              const active = newsFilter === cat && !appliedSearch;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setAppliedSearch('');
                    setNewsFilter(cat);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 transition ${
                    active ? 'news-bg-primary text-white' : 'news-surface-2 news-muted'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Content Area: Feed vs Saved */}
      {newsNav !== 'saved' ? (
        <main className="flex-1 overflow-y-auto no-scrollbar pb-20">
          {/* Dismissible Onboarding Tip */}
          {!hintDismissed && (
            <div className="mx-4 mt-3 bg-slate-900 text-white p-3 rounded-xl flex items-start gap-2.5 shadow-md border border-slate-700">
              <span className="text-base leading-none mt-0.5">🕵️</span>
              <div className="flex-1 text-[11px] leading-relaxed text-slate-200">
                <strong className="text-emerald-400">Mode Kamuflase Aktif!</strong> Ketuk{' '}
                <strong>3x cepat logo berita</strong> (atau tahan <em>BREAKING</em> 1.2 dtk) untuk
                masuk Chat Rahasia &amp; Menu Akun. PIN Utama: <strong>{userPin}</strong>
                {settings.decoyEnabled ? (
                  <>
                    {' '}
                    • Decoy: <strong>{settings.decoyPin}</strong>
                  </>
                ) : null}
                .
              </div>
              <button
                type="button"
                onClick={() => setHintDismissed(true)}
                className="text-slate-400 hover:text-white text-sm font-bold px-1"
              >
                &times;
              </button>
            </div>
          )}

          {/* Breaking News Ticker (SECRET GESTURE 2: Long Press 1.2s) */}
          <div
            onMouseDown={startBreakingLongPress}
            onMouseUp={cancelBreakingLongPress}
            onMouseLeave={cancelBreakingLongPress}
            onTouchStart={startBreakingLongPress}
            onTouchEnd={cancelBreakingLongPress}
            onTouchCancel={cancelBreakingLongPress}
            className="mx-4 mt-3 news-bg-soft border news-border-soft rounded-xl p-2.5 flex items-center gap-2.5 relative overflow-hidden cursor-pointer select-none"
          >
            <span className="px-2 py-0.5 news-bg-primary text-white text-[10px] font-extrabold rounded uppercase tracking-wider shrink-0">
              Breaking
            </span>
            <p className="text-xs font-medium news-text-soft truncate">
              BI Pertahankan Suku Bunga Acuan, Rupiah Menguat di Pembukaan Pasar Pagi
            </p>
            <div
              className="absolute bottom-0 left-0 h-0.5 news-bg-primary"
              style={{
                width: longPressActive ? '100%' : '0%',
                transition: longPressActive ? 'width 1.2s linear' : 'none',
              }}
            />
          </div>

          {filteredArticles.length === 0 ? (
            <div className="text-center py-12 px-4 text-xs news-muted">
              Tidak ada berita untuk kategori atau pencarian ini.
            </div>
          ) : (
            <>
              {/* Hero News Card */}
              {heroArticle && (
                <div className="px-4 mt-3">
                  <article
                    onClick={() => onSelectArticle(heroArticle)}
                    className={`rounded-2xl overflow-hidden bg-gradient-to-br ${heroArticle.gradient} text-white p-4 shadow-md cursor-pointer active:scale-[0.99] transition relative`}
                  >
                    <div className="flex items-center justify-between mb-8">
                      <span className="px-2 py-0.5 news-bg-primary text-[10px] font-bold rounded uppercase tracking-wider">
                        {heroArticle.category}
                      </span>
                      <span className="text-3xl opacity-90">{heroArticle.emoji}</span>
                    </div>
                    <h2 className="font-serif-news font-bold text-base leading-snug mb-2">
                      {heroArticle.title}
                    </h2>
                    <p className="text-[11px] text-slate-200/90 line-clamp-2 mb-3">
                      {heroArticle.summary}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-slate-300">
                      <span>{heroArticle.author}</span>
                      <span>{heroArticle.time}</span>
                    </div>
                  </article>
                </div>
              )}

              {/* News List */}
              <div className="px-4 mt-4">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="font-bold text-sm news-text">Berita Terbaru</h3>
                  <span className="text-[11px] news-text-primary font-semibold">
                    Diperbarui baru saja
                  </span>
                </div>
                <div className="space-y-3">
                  {restArticles.map((article) => (
                    <article
                      key={article.id}
                      onClick={() => onSelectArticle(article)}
                      className="news-surface rounded-2xl p-3 border shadow-sm flex gap-3 cursor-pointer active:opacity-85 transition"
                    >
                      <div
                        className={`w-20 h-20 rounded-xl bg-gradient-to-br ${article.gradient} flex items-center justify-center text-2xl shrink-0`}
                      >
                        {article.emoji}
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-bold news-text-primary uppercase">
                            {article.category}
                          </span>
                          <h4 className="font-bold text-xs news-text leading-snug line-clamp-2 mt-0.5">
                            {article.title}
                          </h4>
                        </div>
                        <div className="text-[10px] news-muted flex items-center justify-between mt-1">
                          <span>{article.author}</span>
                          <span>{article.time}</span>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </>
          )}
        </main>
      ) : (
        /* Saved / Bookmarks View */
        <main className="flex-1 overflow-y-auto no-scrollbar pb-24 px-4 pt-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-bold text-sm news-text">Artikel Tersimpan</h3>
              <p className="text-[11px] news-muted">
                Daftar berita yang Anda tandai untuk dibaca nanti
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full news-surface-2 text-[11px] font-bold news-muted tabular-nums">
              {savedArticles.length}
            </span>
          </div>
          {savedArticles.length === 0 ? (
            <div className="text-center py-12 text-xs news-muted">
              Belum ada artikel tersimpan.
              <br />
              Buka berita lalu ketuk ikon 🔖 untuk menyimpan.
            </div>
          ) : (
            <div className="space-y-3">
              {savedArticles.map((article) => (
                <article
                  key={article.id}
                  onClick={() => onSelectArticle(article)}
                  className="news-surface rounded-2xl p-3 border shadow-sm flex gap-3 cursor-pointer active:opacity-85 transition"
                >
                  <div
                    className={`w-16 h-16 rounded-xl bg-gradient-to-br ${article.gradient} flex items-center justify-center text-2xl shrink-0`}
                  >
                    {article.emoji}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-bold news-text-primary uppercase">
                      {article.category}
                    </span>
                    <h4 className="font-bold text-xs news-text leading-snug line-clamp-2 mt-0.5">
                      {article.title}
                    </h4>
                    <div className="text-[10px] news-muted mt-1">
                      {article.author} • {article.time}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </main>
      )}

      {/* Article Reader Modal */}
      {activeArticle && (
        <div className="absolute inset-0 z-30 news-surface flex flex-col">
          <div className="px-4 py-3 border-b news-border flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => onSelectArticle(null)}
              className="flex items-center gap-1.5 news-text font-semibold text-xs"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                <path d="m15 18-6-6 6-6" />
              </svg>
              Kembali
            </button>
            <span className="text-[11px] font-bold news-text-primary uppercase tracking-wider">
              {activeArticle.category}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleBookmark(activeArticle.id)}
                className="news-muted hover:text-amber-500 p-1 text-base leading-none transition"
                style={{ opacity: bookmarkedIds.includes(activeArticle.id) ? 1 : 0.4 }}
                title="Simpan Artikel"
              >
                🔖
              </button>
              <button
                type="button"
                onClick={onCopyLink}
                className="news-muted p-1 hover:opacity-80"
                title="Salin Tautan"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98" />
                </svg>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar p-5">
            <h1 className="font-serif-news font-black text-xl news-text leading-snug mb-3">
              {activeArticle.title}
            </h1>
            <div className="flex items-center gap-2 text-[11px] news-muted mb-4 pb-3 border-b news-border">
              <span className="font-semibold news-text">{activeArticle.author}</span> •{' '}
              <span>{activeArticle.time}</span>
            </div>
            <div
              className={`w-full h-40 rounded-2xl bg-gradient-to-br ${activeArticle.gradient} flex items-center justify-center text-5xl mb-5 shadow-inner`}
            >
              {activeArticle.emoji}
            </div>
            <div className="space-y-4 text-sm news-text opacity-90 leading-relaxed">
              {activeArticle.body.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* News Bottom Navigation (Pure News Camouflage - No Account Menu) */}
      <nav className="absolute bottom-0 left-0 right-0 news-surface backdrop-blur border-t px-2 py-2 flex justify-around items-center z-20">
        <button
          type="button"
          onClick={() => switchNav('home')}
          className={`flex flex-col items-center gap-0.5 px-4 py-0.5 ${
            newsNav === 'home' ? 'news-text-primary' : 'news-muted'
          }`}
        >
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
          </svg>
          <span className="text-[10px] font-bold">Beranda</span>
        </button>

        <button
          type="button"
          onClick={() => switchNav('trending')}
          className={`flex flex-col items-center gap-0.5 px-4 py-0.5 ${
            newsNav === 'trending' ? 'news-text-primary' : 'news-muted'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path d="m22 7-8.5 8.5-5-5L2 17" />
            <path d="M16 7h6v6" />
          </svg>
          <span className="text-[10px] font-semibold">Populer</span>
        </button>

        <button
          type="button"
          onClick={() => switchNav('saved')}
          className={`flex flex-col items-center gap-0.5 px-4 py-0.5 ${
            newsNav === 'saved' ? 'news-text-primary' : 'news-muted'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
          </svg>
          <span className="text-[10px] font-semibold">Tersimpan</span>
        </button>
      </nav>
    </section>
  );
};
