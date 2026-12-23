import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { QUICK_SEARCH_EVENT } from './navigation-events';
import { openSiteUrl } from '../site/context';
import { ICON_PATHS, type IconId } from '../site/icons';

export type SiteSection =
  | 'home'
  | 'timeline'
  | 'people'
  | 'collections'
  | 'events'
  | 'eras'
  | 'places'
  | 'concepts'
  | 'paths'
  | 'search'
  | 'year'
  | 'compare'
  | 'study'
  | 'other';

interface NavigationContext {
  section: SiteSection;
  query?: string;
}

export const NAV_ITEMS: Array<readonly [SiteSection, string, string, IconId]> = [
  ['home', '/', '首页', 'home'],
  ['timeline', '/timeline', '年表', 'timeline'],
  ['people', '/people', '列传', 'people'],
  ['collections', '/collections', '群像', 'collections'],
  ['events', '/events', '纪事', 'events'],
  ['eras', '/eras', '断代', 'eras'],
];

export interface ExploreNavItem {
  readonly id: SiteSection;
  readonly href: string;
  readonly label: string;
  readonly iconId: IconId;
  readonly description: string;
}

export const EXPLORE_ITEMS: readonly ExploreNavItem[] = [
  { id: 'year', href: '/year', label: '那一年', iconId: 'calendar', description: '公元年或年号共时切片' },
  {
    id: 'compare',
    href: '/compare',
    label: '自由对比台',
    iconId: 'collections',
    description: '多人物生命区间与关系对照',
  },
  { id: 'places', href: '/places', label: '一城千年', iconId: 'eras', description: '历代都城、重镇与古战场' },
  { id: 'concepts', href: '/concepts', label: '制度与概念', iconId: 'book', description: '官制、赋役、科举与学脉' },
  { id: 'paths', href: '/paths', label: '问题切片', iconId: 'timeline', description: '以历史问题串读人物与纪事' },
  { id: 'study', href: '/study', label: '我的书房', iconId: 'book', description: '本机收藏、对比组合与足迹' },
];

const EXPLORE_SECTIONS = new Set<SiteSection>(EXPLORE_ITEMS.map((item) => item.id));

type DialogId = 'help';

export function Icon({ id, className = '' }: { id: IconId; className?: string }) {
  return (
    <svg
      className={`lt-icon${className ? ` ${className}` : ''}`}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[id] }}
    />
  );
}

export function SiteHeader({ section, query = '' }: NavigationContext) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogId | null>(null);
  const menuRef = useRef<HTMLElement>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const exploreRef = useRef<HTMLDivElement>(null);
  const exploreToggleRef = useRef<HTMLButtonElement>(null);
  const exploreMenuRef = useRef<HTMLDivElement>(null);
  const helpDialogRef = useRef<HTMLDialogElement>(null);
  const dialogTriggerRef = useRef<HTMLElement | null>(null);
  const lastSectionRef = useRef<SiteSection>(section);
  const shortcut = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';
  const exploreActive = EXPLORE_SECTIONS.has(section);

  useEffect(() => {
    if (lastSectionRef.current === section) return;
    lastSectionRef.current = section;
    setMenuOpen(false);
    setExploreOpen(false);
  }, [section]);

  useEffect(() => {
    if (!menuOpen) return;
    const menu = menuRef.current;
    (menu?.querySelector<HTMLElement>('a[aria-current="page"]') ?? menu?.querySelector<HTMLElement>('a'))?.focus();
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen || dialog) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target) || menuToggleRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen, dialog]);

  useEffect(() => {
    if (!exploreOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!exploreRef.current?.contains(target)) setExploreOpen(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!exploreRef.current?.contains(target)) setExploreOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [exploreOpen]);

  useEffect(() => {
    const element = dialog === 'help' ? helpDialogRef.current : null;
    for (const candidate of [helpDialogRef.current]) {
      if (!candidate) continue;
      if (candidate === element && !candidate.open) candidate.showModal();
      if (candidate !== element && candidate.open) candidate.close();
    }
    if (element) element.querySelector<HTMLElement>('[data-dialog-close]')?.focus();
    else if (dialogTriggerRef.current) {
      dialogTriggerRef.current.focus();
      dialogTriggerRef.current = null;
    }
  }, [dialog]);

  const openDialog = (id: DialogId, trigger: HTMLElement) => {
    dialogTriggerRef.current = trigger;
    setExploreOpen(false);
    setDialog(id);
  };

  const closeMenu = (restoreFocus = false) => {
    setMenuOpen(false);
    if (restoreFocus) menuToggleRef.current?.focus();
  };

  const closeExplore = (restoreFocus = false) => {
    setExploreOpen(false);
    if (restoreFocus) exploreToggleRef.current?.focus();
  };

  const onExploreKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const links = [...(exploreMenuRef.current?.querySelectorAll<HTMLElement>('a[href]') ?? [])];
    if (event.key === 'Escape' && exploreOpen) {
      event.preventDefault();
      event.stopPropagation();
      closeExplore(true);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!exploreOpen) {
        setExploreOpen(true);
        requestAnimationFrame(() => {
          (
            exploreMenuRef.current?.querySelector<HTMLElement>('a[aria-current="page"]') ??
            exploreMenuRef.current?.querySelector<HTMLElement>('a[href]')
          )?.focus();
        });
        return;
      }
      const idx = links.indexOf(document.activeElement as HTMLElement);
      const next = links[(idx + 1) % links.length];
      next?.focus();
    } else if (event.key === 'ArrowUp' && exploreOpen && links.length > 0) {
      event.preventDefault();
      const idx = links.indexOf(document.activeElement as HTMLElement);
      const prev = links[(idx <= 0 ? links.length : idx) - 1];
      prev?.focus();
    }
  };

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (!menuOpen || dialog) return;
    const controls = [...(menuRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])];
    const first = menuToggleRef.current;
    const last = controls.at(-1);
    if (event.key === 'Tab' && first && last) {
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeMenu(true);
    }
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams({ q: String(data.get('q') ?? ''), type: 'all' });
    openSiteUrl(`/search?${params.toString()}`);
  };

  const linkProps = (id: SiteSection, href: string) => ({
    href,
    ...(id === 'timeline' ? { 'data-timeline-link': true } : { 'data-site-link': true }),
    ...(section === id ? { 'aria-current': 'page' as const } : {}),
  });

  return (
    <>
      <a
        className="lt-skip-link"
        href="#main-content"
        data-site-link={section !== 'timeline' || undefined}
        onClick={(event) => {
          // 旧年表用 hash 编码专题，跳到画布时保留该地址。
          if (section !== 'timeline') return;
          const main = document.getElementById('main-content');
          if (main) {
            event.preventDefault();
            main.focus({ preventScroll: true });
            main.scrollIntoView({ block: 'start' });
          }
        }}
      >
        跳到主内容
      </a>
      <header className="lt-site-header" onKeyDown={onMenuKeyDown}>
        <a className="lt-brand" href="/" data-site-link aria-label="兰台首页">
          <span className="lt-brand-seal" aria-hidden="true">
            蘭
          </span>
          <span>
            兰台 <small>Lantai</small>
          </span>
        </a>
        <span className="lt-brand-tagline">纵横千年，人物相望</span>
        <nav className="lt-main-nav" aria-label="主导航">
          {NAV_ITEMS.map(([id, href, label, iconId]) => (
            <a
              key={id}
              title={id === 'collections' ? '按主题策展的人物系列' : id === 'eras' ? '朝代与政权分期' : undefined}
              {...linkProps(id, href)}
            >
              <Icon id={iconId} />
              <span>{label}</span>
            </a>
          ))}
          <div ref={exploreRef} className="lt-nav-explore" onKeyDown={onExploreKeyDown}>
            <button
              ref={exploreToggleRef}
              type="button"
              className="lt-nav-explore-trigger"
              data-explore-toggle
              data-active={exploreActive ? 'true' : undefined}
              aria-expanded={exploreOpen}
              aria-controls="lt-explore-menu"
              onClick={() => setExploreOpen((open) => !open)}
            >
              <Icon id="calendar" />
              <span>探索</span>
              <svg
                className="lt-nav-caret"
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M3 4.5 6 7.5l3-3" />
              </svg>
            </button>
            <div
              ref={exploreMenuRef}
              id="lt-explore-menu"
              className="lt-explore-menu"
              role="region"
              aria-label="深度探索栏目"
              hidden={!exploreOpen}
            >
              {EXPLORE_ITEMS.map((item) => (
                <a
                  key={item.id}
                  className="lt-explore-menu-item"
                  {...linkProps(item.id, item.href)}
                  onClick={() => setExploreOpen(false)}
                >
                  <Icon id={item.iconId} />
                  <span className="lt-explore-menu-copy">
                    <strong>{item.label}</strong>
                    <small>{item.description}</small>
                  </span>
                </a>
              ))}
            </div>
          </div>
        </nav>
        <form
          className="lt-global-search"
          action="/search"
          method="get"
          role="search"
          aria-label="顶栏搜索"
          onSubmit={submitSearch}
        >
          <label htmlFor="lt-global-query">全站搜索</label>
          <div className="lt-global-search-box">
            <button className="lt-global-search-submit" type="submit" aria-label="搜索">
              <Icon id="search" />
            </button>
            <input
              key={`${section}:${query}`}
              id="lt-global-query"
              name="q"
              type="search"
              defaultValue={query}
              placeholder="搜人物、事件、年份、地名、制度"
              required
            />
            <button
              className="lt-global-search-kbd"
              type="button"
              aria-label="打开快速查找"
              aria-haspopup="dialog"
              onClick={() => window.dispatchEvent(new Event(QUICK_SEARCH_EVENT))}
            >
              <kbd>{shortcut}</kbd>
            </button>
            <input type="hidden" name="type" value="all" />
          </div>
        </form>
        <button
          ref={menuToggleRef}
          className="lt-menu-toggle"
          type="button"
          data-site-menu
          aria-expanded={menuOpen}
          aria-controls="lt-site-menu"
          onClick={() => (menuOpen ? closeMenu(true) : setMenuOpen(true))}
        >
          栏目
        </button>
        <div className="lt-header-tools">
          <a
            className="lt-icon-button"
            href="/study"
            data-site-link
            aria-label="我的书房"
            title="我的书房"
            {...(section === 'study' ? { 'aria-current': 'page' as const } : {})}
          >
            <Icon id="book" />
          </a>
          <button
            className="lt-icon-button"
            type="button"
            data-help-open
            aria-haspopup="dialog"
            aria-label="操作说明"
            onClick={(event) => openDialog('help', event.currentTarget)}
          >
            <Icon id="help" />
          </button>
          <a
            className="lt-icon-button"
            href="https://github.com/0xenzyme/lantai"
            target="_blank"
            rel="noreferrer noopener"
            aria-label="GitHub 仓库"
          >
            <Icon id="github" />
          </a>
        </div>
      </header>
      <nav
        ref={menuRef}
        className="lt-site-menu"
        id="lt-site-menu"
        aria-label="全部栏目"
        hidden={!menuOpen}
        onKeyDown={onMenuKeyDown}
      >
        <div className="lt-site-menu-group">
          {NAV_ITEMS.map(([id, href, label, iconId]) => (
            <a key={id} {...linkProps(id, href)} onClick={() => setMenuOpen(false)}>
              <Icon id={iconId} />
              <span>{label}</span>
            </a>
          ))}
        </div>
        <p className="lt-site-menu-group-label" id="lt-site-menu-explore-label">
          深度探索
        </p>
        <div className="lt-site-menu-group" role="group" aria-labelledby="lt-site-menu-explore-label">
          {EXPLORE_ITEMS.map((item) => (
            <a key={item.id} {...linkProps(item.id, item.href)} onClick={() => setMenuOpen(false)}>
              <Icon id={item.iconId} />
              <span>{item.label}</span>
            </a>
          ))}
        </div>
        <div className="lt-site-menu-actions">
          <button
            type="button"
            data-help-open
            aria-haspopup="dialog"
            onClick={(event) => openDialog('help', event.currentTarget)}
          >
            操作说明
          </button>
          <a href="https://github.com/0xenzyme/lantai" target="_blank" rel="noreferrer noopener">
            GitHub
          </a>
        </div>
      </nav>
      <dialog
        ref={helpDialogRef}
        className="lt-header-dialog"
        data-help-dialog
        aria-labelledby="lt-help-title"
        onCancel={(event) => {
          event.preventDefault();
          setDialog(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setDialog(null);
        }}
      >
        <div className="lt-header-dialog-head">
          <h2 id="lt-help-title">操作说明</h2>
          <button
            className="lt-icon-button"
            type="button"
            data-dialog-close
            aria-label="关闭操作说明"
            onClick={() => setDialog(null)}
          >
            ×
          </button>
        </div>
        <h3>年表</h3>
        <ul>
          <li>滚轮（触屏双指捏合）缩放时间窗，拖动平移；点击人物或事件查看预览。</li>
          <li>底部朝代带中，「打开专题」进入对应的人物专题；「定位年代」查看那段年份的资料，可包含并行政权。</li>
          <li>键盘：画布聚焦后，左右方向键平移，加减号缩放，数字 0 复位视窗，Esc 关闭详情卡。</li>
          <li>在图上方查找人物或事件；点当前章节名可切换章节。「筛选」可开关人物、战事和历史事件图层。</li>
          <li>选中人物后可点「+ 对比人物」，或在年表搜索框直接输入多位人名（如「汉献帝 诸葛亮」）同屏对比时间线。</li>
          <li>打开「分享与导出」，可复制当前视窗的链接，或保存为 PNG、SVG。</li>
        </ul>
        <h3>全站检索与分享</h3>
        <ul>
          <li>全站搜索支持人物、事件、群像与朝代，并可直接匹配公元年份、帝王年号、古今地名、制度与作品。</li>
          <li>快捷键 ⌘K / Ctrl+K 唤起快速查找，输入姓名、纪事或公元年份即可直达详情或「那一年」。</li>
          <li>
            人物与事件详情页的「在年表中查看」可回到对应时间窗；详情页与「自由对比台」支持生成并导出分享卡（SVG /
            PNG）。
          </li>
          <li>目录页筛选与排序写入地址栏，可直接分享链接。</li>
        </ul>
        <h3>深度探索与书房</h3>
        <ul>
          <li>「那一年」按公元年或帝王年号查看当年政权、大事与在世人物共时切片。</li>
          <li>「自由对比台」支持并排对照多位人物的生命跨度、同龄际遇、共同事件与显式关系路径。</li>
          <li>「一城千年」与「制度与概念」分别按历代都城重镇与官制、赋役、科举脉络纵览历史演进。</li>
          <li>
            「问题切片」沿专题问题串读正史；「我的书房」保存本机收藏、对比组合与探索足迹，并支持 JSON 备份导入与导出。
          </li>
        </ul>
      </dialog>
    </>
  );
}

export function SiteFooter({ section }: { section: SiteSection }) {
  const linkProps = (id: SiteSection, href: string) => ({
    href,
    ...(id === 'timeline' ? { 'data-timeline-link': true } : { 'data-site-link': true }),
    ...(section === id ? { 'aria-current': 'page' as const } : {}),
  });

  return (
    <footer className="lt-site-footer" aria-label="全站导航">
      <div className="lt-site-footer-inner">
        <div className="lt-site-footer-brand">
          <a className="lt-site-footer-title" href="/" data-site-link>
            <span className="lt-brand-seal" aria-hidden="true">
              蘭
            </span>
            <span>
              兰台 <small>Lantai</small>
            </span>
          </a>
          <p className="lt-site-footer-tagline">纵横千年，人物相望 · 以时间为经，以人物为纬。</p>
        </div>
        <nav className="lt-site-footer-nav" aria-label="页脚站点地图">
          <div className="lt-site-footer-col">
            <h2>基础目录</h2>
            <ul>
              {NAV_ITEMS.filter(([id]) => id !== 'home').map(([id, href, label]) => (
                <li key={id}>
                  <a {...linkProps(id, href)}>{label}</a>
                </li>
              ))}
              <li>
                <a {...linkProps('search', '/search')}>全站搜索</a>
              </li>
            </ul>
          </div>
          <div className="lt-site-footer-col">
            <h2>深度工具与切片</h2>
            <ul>
              {EXPLORE_ITEMS.map((item) => (
                <li key={item.id}>
                  <a {...linkProps(item.id, item.href)}>{item.label}</a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
    </footer>
  );
}
