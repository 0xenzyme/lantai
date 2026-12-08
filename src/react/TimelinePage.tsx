import { useEffect, useRef } from 'react';
import { SiteHeader } from './SiteHeader';

export function TimelinePage() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const controller = new AbortController();
    void import('../app/app').then(({ boot }) => boot(root, controller.signal));
    return () => {
      controller.abort();
      document.body.classList.remove('timeline-app', 'timeline-legacy', 'strip-open');
    };
  }, []);

  return (
    <div id="timeline-root" ref={rootRef}>
      <div className="boot" id="boot">
        正在载入数据…
      </div>
      <div className="boot is-error" id="boot-error" hidden />
      <div id="site-header-mount" data-timeline-only>
        <SiteHeader section="timeline" />
      </div>
      <header className="lt-timeline-hero" data-timeline-only>
        <img
          className="lt-page-banner-art"
          src="/media/banners/banner-timeline-1440.webp"
          srcSet="/media/banners/banner-timeline-768.webp 768w, /media/banners/banner-timeline-1440.webp 1440w, /media/banners/banner-timeline-2000.webp 2000w"
          sizes="100vw"
          width="2400"
          height="800"
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          decoding="async"
        />
        <div className="lt-timeline-hero-inner">
          <div className="lt-timeline-hero-text">
            <h1>年表</h1>
            <p>中国历史年表 · 以人物、战事、事件贯通时代脉络</p>
          </div>
          <div className="lt-timeline-hero-actions">
            <button type="button" className="lt-hero-button lt-timeline-copy" data-timeline-copy disabled>
              复制链接
            </button>
            <button
              type="button"
              className="lt-hero-button lt-export-toggle"
              aria-controls="timeline-export-formats"
              aria-expanded="false"
            >
              导出
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="m4 6 4 4 4-4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <div className="lt-export-formats" id="timeline-export-formats" role="group" aria-label="导出年表">
              <button type="button" className="lt-hero-button" data-export="png">
                导出 PNG
              </button>
              <button type="button" className="lt-hero-button" data-export="svg">
                导出 SVG
              </button>
            </div>
          </div>
        </div>
      </header>
      <dialog className="lt-header-dialog lt-timeline-share-dialog" aria-labelledby="timeline-share-title">
        <div className="lt-header-dialog-head">
          <h2 id="timeline-share-title">复制年表链接</h2>
          <form method="dialog">
            <button className="lt-icon-button" aria-label="关闭复制年表链接">
              ×
            </button>
          </form>
        </div>
        <label htmlFor="timeline-share-url">请手动复制下方链接。</label>
        <input id="timeline-share-url" type="text" readOnly spellCheck={false} />
      </dialog>
      <a
        className="lt-skip-link"
        href="#timeline-tools"
        data-timeline-only
        onClick={(event) => {
          event.preventDefault();
          const toggle = document.getElementById('btn-filter-toggle');
          if (toggle?.getClientRects().length) toggle.focus();
          else document.getElementById('search')?.focus();
        }}
      >
        跳到年表工具
      </a>
      <div className="lt-workspace" data-timeline-only>
        <aside className="lt-timeline-filters" id="lane-panel" aria-label="年表分类与筛选">
          <div className="lt-filter-drawer-head">
            <strong>年表筛选</strong>
            <button type="button" id="btn-filter-close">
              完成
            </button>
          </div>
          <div id="timeline-tools">
            <div className="search lt-timeline-search" id="timeline-search-box">
              <label className="sr-only" htmlFor="search">
                搜索人物或事件
              </label>
              <input
                className="search-input"
                id="search"
                type="search"
                placeholder="查找人物或事件…"
                autoComplete="off"
                aria-controls="search-results"
              />
              <div className="search-results" id="search-results" role="group" aria-label="年表搜索结果" hidden />
            </div>
            <section className="lt-filter-group" aria-labelledby="filter-groups-title">
              <h2 id="filter-groups-title">分类</h2>
              <label className="lt-filter-check">
                <input type="checkbox" data-group="people" defaultChecked /> <span>人物</span>
                <span className="lt-filter-count" data-group-count="people" />
              </label>
              <label className="lt-filter-check">
                <input type="checkbox" data-group="war" defaultChecked /> <span>战事</span>
                <span className="lt-filter-count" data-group-count="war" />
              </label>
              <label className="lt-filter-check">
                <input type="checkbox" data-group="history" defaultChecked /> <span>历史事件</span>
                <span className="lt-filter-count" data-group-count="history" />
              </label>
            </section>
            <section className="lt-filter-group" aria-labelledby="filter-lanes-title">
              <h2 id="filter-lanes-title">显示分类</h2>
              <div className="lane-panel-head">
                <button type="button" id="lanes-all">
                  全选
                </button>
                <button type="button" id="lanes-none">
                  清空
                </button>
              </div>
              <div id="lane-list" />
            </section>
            <div className="chips lt-filter-group" id="chips" role="group" aria-labelledby="highlight-heading">
              <h2 id="highlight-heading">高亮显示</h2>
              <div className="lt-chip-row">
                <button type="button" className="chip on" data-filter="all" title="取消高亮">
                  全部
                </button>
                <button type="button" className="chip" data-filter="military" title="只高亮战事类事件">
                  战事
                </button>
                <button type="button" className="chip" data-filter="political" title="只高亮朝政类事件">
                  朝政
                </button>
                <button type="button" className="chip" data-filter="cultural" title="只高亮文化类事件">
                  文化
                </button>
                <button type="button" className="chip" data-filter="female" title="只高亮女性人物（仅人物线可用）">
                  女性
                </button>
              </div>
              <p id="highlight-result" role="status" hidden />
            </div>
            <div id="lane-chapters" />
            <button
              type="button"
              className="lt-filter-reset"
              id="btn-reset-filters"
              title="恢复当前年表的全部分类，保留时间窗"
            >
              重置筛选
            </button>
          </div>
        </aside>
        <main id="main-content" className="lt-timeline-center" tabIndex={-1}>
          <div className="lt-dynasty-head">
            <button
              type="button"
              className="lt-filter-toggle"
              id="btn-filter-toggle"
              aria-label="打开分类与筛选"
              aria-controls="lane-panel"
              aria-expanded="false"
            >
              筛选
            </button>
            <div className="lt-dynasty-head-text" id="topic-head" aria-live="polite" />
          </div>
          <div className="lt-timeline-load-notice" id="timeline-load-notice" hidden>
            <span role="status" />
            <button type="button">重试</button>
          </div>
          <div id="stage">
            <canvas
              id="chart"
              tabIndex={0}
              role="img"
              aria-label="历史时间轴。使用左右方向键平移，加减键缩放；也可打开当前时间窗内的人物与事件列表选择对象。"
              aria-describedby="timeline-description"
            />
            <div className="lt-focus-pill" id="focus-pill" hidden aria-live="polite">
              <span className="lt-focus-pill-icon" aria-hidden="true">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="8" />
                  <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
                </svg>
              </span>
              <span className="lt-focus-pill-text" id="focus-pill-text" />
              <button
                type="button"
                className="lt-focus-pill-btn lt-focus-pill-btn-sub"
                id="btn-toggle-relations"
                hidden
              >
                显示关联人物
              </button>
              <button type="button" className="lt-focus-pill-btn" id="btn-exit-focus">
                恢复全览
              </button>
            </div>
            <div className="lt-gesture-hint" id="gesture-hint" hidden aria-hidden="true">
              {typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
                ? '拖动平移 · 双指缩放 · 轻点查看详情'
                : '拖动平移 · 滚轮缩放 · 点击查看详情'}
            </div>
          </div>
          <div className="lt-timeline-statusbar">
            <div className="lt-legend" aria-label="图例">
              <span className="lt-legend-item">
                <i className="lt-legend-life" />
                人物生平
              </span>
              <span className="lt-legend-item">
                <i className="lt-legend-war" />
                战事
              </span>
              <span className="lt-legend-item">
                <i className="lt-legend-history" />
                历史事件
              </span>
            </div>
            <p className="hint" id="hint">
              {typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
                ? '双指捏合缩放 · 拖动平移 · 轻点选中，再点取消'
                : '滚轮缩放 · 拖动平移 · 点击选中，再点取消'}
            </p>
            <details
              className="timeline-accessible-entities"
              id="timeline-accessible-entities"
              aria-label="当前时间窗内的人物与事件"
            >
              <summary>人物与事件</summary>
              <ul id="timeline-entity-list" />
            </details>
            <div className="lt-zoom" role="group" aria-label="视图控制">
              <button
                type="button"
                className="tool lt-strip-toggle"
                id="btn-strip"
                aria-pressed="false"
                title="在画布底部展开或收起事件条"
              >
                事件条
              </button>
              <button type="button" className="tool" id="btn-reset" title="清除筛选并回到人物年表的全览位置">
                全部重置
              </button>
              <button type="button" className="tool" id="zoom-out" aria-label="缩小">
                −
              </button>
              <span className="lt-zoom-level" id="zoom-level" aria-live="off">
                视窗
              </span>
              <button type="button" className="tool" id="zoom-in" aria-label="放大">
                +
              </button>
            </div>
          </div>
        </main>
        <aside className="card lt-timeline-detail" id="card" aria-live="polite" aria-label="详情">
          <button type="button" className="card-close" id="card-close" aria-label="关闭详情">
            ×
          </button>
          <div id="card-body" />
          <div id="card-actions" />
        </aside>
      </div>
      <nav className="lt-dynasty-band" id="dynasty-band" data-timeline-only aria-label="朝代导航">
        <button type="button" className="lt-dynasty-arrow" id="dynasty-prev" aria-label="向左滚动朝代">
          ‹
        </button>
        <div className="lt-dynasty-track" id="dynasty-track" />
        <button type="button" className="lt-dynasty-arrow" id="dynasty-next" aria-label="向右滚动朝代">
          ›
        </button>
      </nav>
      <p className="sr-only" id="timeline-description" data-timeline-only>
        人物与事件共用时间坐标。当前时间窗内的人物与事件列表提供不依赖指针的选择入口。
      </p>
      <div className="lt-legacy-controls" data-timeline-only hidden aria-hidden="true">
        <header className="topbar" id="topbar">
          <nav className="line-tabs" aria-label="内容线">
            <button type="button" className="line-btn active" data-line="people">
              人物
            </button>
            <button type="button" className="line-btn" data-line="military">
              军事
            </button>
            <button type="button" className="line-btn" data-line="history">
              历史事件
            </button>
          </nav>
          <button type="button" className="tool" id="btn-lanes">
            分类
          </button>
          <button type="button" className="tool" id="btn-export">
            导出
          </button>
          <div className="export-menu" id="export-menu" hidden>
            <button type="button" data-export="png">
              导出 PNG
            </button>
            <button type="button" data-export="svg">
              导出 SVG
            </button>
          </div>
        </header>
        <div className="ribbon">
          <canvas id="ribbon-canvas" aria-hidden="true" />
        </div>
      </div>
      <div className="tooltip" id="tooltip" data-timeline-only role="status" hidden />
      <div className="sr-only" id="status" aria-live="polite" aria-atomic="true" />
    </div>
  );
}
