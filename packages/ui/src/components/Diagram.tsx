import { useLayoutEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { arrange, header, row } from '../lib/diagram';
import { plural } from '../lib/format';
import { buildHash, tableRoute } from '../lib/route';
import { useAsync } from '../lib/useAsync';
import { Icon } from './Icon';
import { ErrorNotice, Notice } from './Notice';
import { useCanvasZoom } from '../lib/useCanvasZoom';
import './diagram.css';

type Layout = Awaited<ReturnType<typeof arrange>>;

export function Diagram({ database, onRefresh }: { database: string; onRefresh: () => void }) {
  const [focus, setFocus] = useState('');
  const state = useAsync(async (signal) => {
    const graph = await api.diagram(signal);
    if (signal.aborted || !graph.nodes.length) return null;
    const names = graph.nodes.map((node) => node.name);
    const current = names.includes(focus) ? focus : '';
    const links = current ? graph.links.filter((link) => link.from === current || link.to === current) : graph.links;
    const connected = new Set([current, ...links.flatMap((link) => [link.from, link.to])]);
    const nodes = current ? graph.nodes.filter((node) => connected.has(node.name)) : graph.nodes;
    return { ...(await arrange({ nodes, links }, signal)), names, current };
  }, focus);
  const data = state.data;
  const views = data?.boxes.filter((box) => box.table.type === 'view').length ?? 0;
  const count = new Set(data?.lines.map((link) => JSON.stringify([link.from, link.constraint]))).size;
  const [scale, setScale] = useState<number | null>(null);
  const [fit, setFit] = useState(1);
  const zoom = scale ?? fit;
  return (
    <div className="page">
      <header className="page-header diagram-heading">
        <div>
          <h1 className="page-title">Schema diagram</h1>
          <p className="page-subtitle">
            {database}
            {data && (
              <>
                {' '}
                · {plural(data.boxes.length - views, 'table')}
                {views > 0 && ' · ' + plural(views, 'view')} · {plural(count, 'foreign key')}
              </>
            )}
          </p>
        </div>
        <div className="diagram-tools">
          {data && (
            <select
              aria-label="Focus on a table and its relationships"
              title="Show a table and its immediate relationships"
              value={focus}
              onChange={(e) => {
                setFocus(e.target.value);
                setScale(null);
              }}
            >
              <option value="">All tables and views</option>
              {data.names.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <button
            className="icon-button"
            aria-label="Zoom out"
            disabled={zoom <= 0.1}
            onClick={() => setScale(Math.max(0.1, zoom / 1.25))}
          >
            −
          </button>
          <button className="button" title="Actual size" onClick={() => setScale(1)}>
            {Math.round(zoom * 100)}%
          </button>
          <button
            className="icon-button"
            aria-label="Zoom in"
            disabled={zoom >= 2}
            onClick={() => setScale(Math.max(0.1, Math.min(2, zoom * 1.25)))}
          >
            +
          </button>
          <button className="button" onClick={() => setScale(null)}>
            Fit
          </button>
          <button
            className="icon-button"
            aria-label="Reload schema"
            title="Reload schema"
            disabled={state.loading}
            onClick={() => {
              onRefresh();
              state.reload();
              setScale(null);
            }}
          >
            <Icon name="refresh" />
          </button>
        </div>
      </header>
      {state.error ? (
        <ErrorNotice error={state.error} onRetry={state.reload} />
      ) : data === null ? (
        <Notice title="No visible tables or views" />
      ) : !data ? (
        <Notice title="Drawing schema…" />
      ) : (
        <Canvas key={data.current} data={data} zoom={zoom} setFit={setFit} setScale={setScale} />
      )}
      {data && (
        <footer className="diagram-footer">
          <b>PK</b> Primary key <b>FK</b> Foreign key
          <span>
            {count ? 'Arrows point to referenced columns.' : 'No declared foreign keys between visible tables.'}
          </span>
        </footer>
      )}
    </div>
  );
}

function Canvas({
  data,
  zoom,
  setFit,
  setScale,
}: {
  data: Layout;
  setScale: (scale: number) => void;
  zoom: number;
  setFit: (fit: number) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { boxes, lines, width, height } = data;
  useLayoutEffect(() => {
    const el = viewport.current!;
    const resize = new ResizeObserver(() => setFit(Math.min(1, el.clientWidth / width, el.clientHeight / height)));
    resize.observe(el);
    return () => resize.disconnect();
  }, [width, height, setFit]);
  useCanvasZoom(viewport, zoom, setScale, width, height);
  return (
    <div className="diagram-viewport" ref={viewport} tabIndex={0} aria-label="Schema diagram">
      <div style={{ width: width * zoom, height: height * zoom, margin: 'auto', flex: 'none', overflow: 'hidden' }}>
        <div
          style={{ width, height, position: 'relative', transformOrigin: 'top left', transform: 'scale(' + zoom + ')' }}
        >
          <svg width={width} height={height} className="diagram-lines" aria-hidden="true">
            <defs>
              <marker
                id="fk-arrow"
                viewBox="0 0 10 10"
                refX="10"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M0 0L10 5L0 10Z" fill="var(--accent)" />
              </marker>
            </defs>
            {lines.map((line, i) => {
              const lit = hover !== null ? hover === i : active === null || line.from === active || line.to === active;
              return (
                <polyline key={i} points={line.points} opacity={lit ? 1 : 0.15} markerEnd="url(#fk-arrow)">
                  <title>
                    {line.from}.{line.column} → {line.to}.{line.target}
                  </title>
                </polyline>
              );
            })}
          </svg>
          {boxes.map(({ table, x, y, width }) => (
            <section
              key={table.name}
              className="diagram-card"
              style={{ left: x, top: y, width }}
              onMouseEnter={() => setActive(table.name)}
              onMouseLeave={() => setActive(null)}
            >
              <a
                style={{ height: header }}
                href={buildHash(tableRoute(table.name, { tab: 'schema' }))}
                title={'Open schema for ' + table.name}
              >
                <Icon name="table" />
                <strong>{table.name}</strong>
                {table.type !== 'table' && <span className="badge">{table.type}</span>}
                <Icon name="chevronRight" />
              </a>
              {table.columns.map((column) => {
                const index = lines.findIndex((l) => l.from === table.name && l.column === column.name);
                const fk = lines[index];
                const selected = hover === null ? undefined : lines[hover];
                const lit =
                  selected && ((selected.to === table.name && selected.target === column.name) || index === hover);
                const label = column.name + ' ' + column.type + (fk ? ' → ' + fk.to + '.' + fk.target : '');
                const content = (
                  <>
                    <b>{[column.pk ? 'PK' : '', fk ? 'FK' : ''].filter(Boolean).join(' ')}</b>
                    <span>{column.name}</span>
                    <small>{column.type || '–'}</small>
                  </>
                );
                return fk ? (
                  <a
                    key={column.name}
                    className={'diagram-field' + (lit ? ' lit' : '')}
                    title={label}
                    style={{ height: row }}
                    href={buildHash(tableRoute(fk.to, { tab: 'schema' }))}
                    onMouseEnter={() => setHover(index)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(index)}
                    onBlur={() => setHover(null)}
                  >
                    {content}
                  </a>
                ) : (
                  <div
                    key={column.name}
                    className={'diagram-field' + (lit ? ' lit' : '')}
                    style={{ height: row }}
                    title={label}
                  >
                    {content}
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
