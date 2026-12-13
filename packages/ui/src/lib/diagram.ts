import ELK, { type ElkNode } from 'elkjs/lib/elk-api.js';
import workerUrl from 'elkjs/lib/elk-worker.min.js?url';
import type { SchemaGraph } from './api';

export const header = 38;
export const row = 26;
const port = (table: string, column: string, side: string) => JSON.stringify([table, column, side]);

export async function arrange(graph: SchemaGraph, signal: AbortSignal) {
  const edges = graph.links.map((link, i) => ({
    id: String(i),
    sources: [port(link.from, link.column, 'EAST')],
    targets: [port(link.to, link.target, 'WEST')],
  }));
  const used = new Set(edges.flatMap((edge) => [...edge.sources, ...edge.targets]));
  const children = graph.nodes.map((table, i) => {
    const longest = table.columns.reduce((n, c) => Math.max(n, c.name.length + c.type.length), table.name.length);
    const width = Math.max(262, Math.min(420, 100 + longest * 8));
    const ports = table.columns.flatMap((column, j) =>
      ['WEST', 'EAST']
        .map((side) => ({
          id: port(table.name, column.name, side),
          x: side === 'WEST' ? 0 : width,
          y: header + row * (j + 0.5),
          width: 0,
          height: 0,
          layoutOptions: { 'elk.port.side': side },
        }))
        .filter((p) => used.has(p.id)),
    );
    return {
      id: 'table' + i,
      width,
      height: header + row * table.columns.length,
      ports,
      layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
    };
  });
  const engine = new ELK({ workerUrl });
  const stop = () => engine.terminateWorker();
  signal.addEventListener('abort', stop);
  try {
    const result: ElkNode = await engine.layout({
      id: 'root',
      children,
      edges,
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'RIGHT',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.layered.spacing.nodeNodeBetweenLayers': '104',
        'elk.spacing.nodeNode': '40',
        'elk.spacing.componentComponent': '40',
        'elk.padding': '[top=30,left=30,bottom=30,right=30]',
      },
    });
    return {
      width: result.width!,
      height: result.height!,
      boxes: result.children!.map((box) => ({ ...box, table: graph.nodes[Number(box.id.slice(5))]! })),
      lines: (result.edges ?? []).map((edge) => {
        const section = edge.sections![0]!;
        const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
        return { ...graph.links[Number(edge.id)]!, points: points.map((p) => p.x + ',' + p.y).join(' ') };
      }),
    };
  } finally {
    signal.removeEventListener('abort', stop);
    if (!signal.aborted) stop();
  }
}
