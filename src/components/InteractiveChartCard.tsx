import React, { useState, useMemo } from 'react';
import { ChartAssetSpec } from '../types';

interface InteractiveChartCardProps {
  spec: ChartAssetSpec;
  createdBy: string;
}

function formatMetric(value: number, unit?: string): string {
  const formatted = Number.isInteger(value)
    ? value.toLocaleString()
    : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (!unit) return formatted;
  const trimmedUnit = unit.trim();
  if (['$', '€', '£', '¥'].some((sym) => trimmedUnit.startsWith(sym))) {
    const symbol = trimmedUnit[0];
    const suffix = trimmedUnit.slice(1);
    return `${symbol}${formatted}${suffix}`;
  }
  return `${formatted}${trimmedUnit.startsWith('%') ? '%' : ` ${trimmedUnit}`}`;
}

export const InteractiveChartCard: React.FC<InteractiveChartCardProps> = ({
  spec,
  createdBy,
}) => {
  const hasSecondary = useMemo(
    () =>
      spec.dataPoints.some(
        (d) => typeof d.secondaryValue === 'number' && !Number.isNaN(d.secondaryValue)
      ),
    [spec.dataPoints]
  );

  const [viewMode, setViewMode] = useState<'bar' | 'comparison' | 'line'>(() => {
    if (spec.chartType === 'comparison' && hasSecondary) return 'comparison';
    if (spec.chartType === 'line') return 'line';
    return hasSecondary ? 'comparison' : 'bar';
  });

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safePoints = useMemo(
    () => (Array.isArray(spec.dataPoints) ? spec.dataPoints.slice(0, 8) : []),
    [spec.dataPoints]
  );

  const maxVal = useMemo(() => {
    let m = 1;
    for (const p of safePoints) {
      if (typeof p.value === 'number' && p.value > m) m = p.value;
      if (
        viewMode === 'comparison' &&
        typeof p.secondaryValue === 'number' &&
        p.secondaryValue > m
      ) {
        m = p.secondaryValue;
      }
    }
    return m * 1.12;
  }, [safePoints, viewMode]);

  const svgWidth = 760;
  const svgHeight = 290;
  const padLeft = 64;
  const padRight = 28;
  const padTop = 24;
  const padBottom = 46;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="space-y-6">
      {/* Header & Interactive Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="space-y-1 min-w-0">
          <h3 className="text-base sm:text-lg font-semibold text-[#F1F3F4] font-display tracking-tight">
            {spec.title}
          </h3>
          {spec.subtitle && (
            <p className="text-xs text-[#9AA0A6] leading-relaxed">{spec.subtitle}</p>
          )}
          <div className="flex items-center gap-2 text-xs text-[#9AA0A6] pt-0.5 flex-wrap">
            <span>Created by {createdBy}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#8AB4F8]">{spec.seriesLabel}</span>
            {hasSecondary && spec.secondarySeriesLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#81C995]">{spec.secondarySeriesLabel}</span>
              </>
            )}
          </div>
        </div>

        {/* Interactive Chart Type Segmented Control */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#1E1F20] border border-white/[0.08] self-start shrink-0">
          <button
            type="button"
            onClick={() => setViewMode(hasSecondary ? 'comparison' : 'bar')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'bar' || viewMode === 'comparison'
                ? 'bg-[#282A2C] text-[#F1F3F4]'
                : 'text-[#9AA0A6] hover:text-[#E8EAED]'
            }`}
          >
            {hasSecondary ? 'Comparison' : 'Columns'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('line')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'line'
                ? 'bg-[#282A2C] text-[#F1F3F4]'
                : 'text-[#9AA0A6] hover:text-[#E8EAED]'
            }`}
          >
            Trend
          </button>
        </div>
      </div>

      {/* Responsive Interactive SVG Chart */}
      {safePoints.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#9AA0A6] border border-white/[0.08] rounded-xl">
          No quantitative series points available for this chart.
        </div>
      ) : (
        <div className="relative rounded-xl bg-[#1E1F20] border border-white/[0.08] p-4 sm:p-5">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto overflow-visible select-none"
            role="img"
            aria-label={spec.title}
          >
            {/* Horizontal Y-Axis Gridlines */}
            {yTicks.map((t) => {
              const y = padTop + plotH - t * plotH;
              const val = maxVal * t;
              return (
                <g key={t}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke="rgba(255,255,255,0.07)"
                    strokeDasharray={t === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#9AA0A6] text-[11px] font-mono tabular-nums"
                  >
                    {formatMetric(Number(val.toFixed(val >= 10 ? 0 : 1)), spec.unit)}
                  </text>
                </g>
              );
            })}

            {viewMode === 'line' ? (
              <>
                {/* Primary Trend Polyline & Area */}
                {(() => {
                  const coords = safePoints.map((pt, idx) => {
                    const x =
                      safePoints.length === 1
                        ? padLeft + plotW / 2
                        : padLeft + (idx / (safePoints.length - 1)) * plotW;
                    const y = padTop + plotH - Math.max(0, pt.value / maxVal) * plotH;
                    return { x, y, pt, idx };
                  });

                  const linePath = coords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
                    .join(' ');
                  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
                    padTop + plotH
                  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

                  return (
                    <g>
                      <path d={areaPath} fill="rgba(138, 180, 248, 0.12)" />
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#8AB4F8"
                        strokeWidth={2.75}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {hasSecondary && (
                        <path
                          d={safePoints
                            .map((pt, idx) => {
                              const x =
                                safePoints.length === 1
                                  ? padLeft + plotW / 2
                                  : padLeft + (idx / (safePoints.length - 1)) * plotW;
                              const sec = pt.secondaryValue ?? 0;
                              const y = padTop + plotH - Math.max(0, sec / maxVal) * plotH;
                              return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                            })
                            .join(' ')}
                          fill="none"
                          stroke="#81C995"
                          strokeWidth={2.25}
                          strokeDasharray="5 4"
                          strokeLinecap="round"
                        />
                      )}
                      {coords.map(({ x, y, pt, idx }) => (
                        <g
                          key={pt.label + idx}
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onMouseLeave={() => setHoveredIdx(null)}
                          className="cursor-pointer"
                        >
                          <circle
                            cx={x}
                            cy={y}
                            r={hoveredIdx === idx ? 6.5 : 4.5}
                            fill="#131314"
                            stroke="#8AB4F8"
                            strokeWidth={2.5}
                          />
                          <text
                            x={x}
                            y={y - 11}
                            textAnchor="middle"
                            className="fill-[#E8EAED] text-[11px] font-mono tabular-nums font-medium"
                          >
                            {formatMetric(pt.value, spec.unit)}
                          </text>
                          <text
                            x={x}
                            y={padTop + plotH + 22}
                            textAnchor="middle"
                            className="fill-[#9AA0A6] text-[11px]"
                          >
                            {pt.label.length > 16 ? `${pt.label.slice(0, 15)}…` : pt.label}
                          </text>
                        </g>
                      ))}
                    </g>
                  );
                })()}
              </>
            ) : (
              /* Bar / Side-by-Side Comparison View */
              safePoints.map((pt, idx) => {
                const slotW = plotW / safePoints.length;
                const centerX = padLeft + slotW * idx + slotW / 2;
                const showDual =
                  viewMode === 'comparison' &&
                  hasSecondary &&
                  typeof pt.secondaryValue === 'number';
                const barW = showDual
                  ? Math.min(34, Math.max(16, slotW * 0.3))
                  : Math.min(54, Math.max(22, slotW * 0.48));
                const h1 = Math.max(4, (Math.max(0, pt.value) / maxVal) * plotH);
                const y1 = padTop + plotH - h1;

                const h2 = showDual
                  ? Math.max(4, (Math.max(0, pt.secondaryValue || 0) / maxVal) * plotH)
                  : 0;
                const y2 = padTop + plotH - h2;

                const isHovered = hoveredIdx === idx;

                return (
                  <g
                    key={pt.label + idx}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={showDual ? centerX - barW - 3 : centerX - barW / 2}
                      y={y1}
                      width={barW}
                      height={h1}
                      rx={5}
                      fill={isHovered ? '#AECBFA' : '#8AB4F8'}
                    />
                    <text
                      x={showDual ? centerX - barW / 2 - 3 : centerX}
                      y={y1 - 8}
                      textAnchor="middle"
                      className="fill-[#E8EAED] text-[11px] font-mono tabular-nums font-medium"
                    >
                      {formatMetric(pt.value, spec.unit)}
                    </text>

                    {showDual && (
                      <>
                        <rect
                          x={centerX + 3}
                          y={y2}
                          width={barW}
                          height={h2}
                          rx={5}
                          fill={isHovered ? '#A8DAB5' : '#81C995'}
                        />
                        <text
                          x={centerX + barW / 2 + 3}
                          y={y2 - 8}
                          textAnchor="middle"
                          className="fill-[#81C995] text-[11px] font-mono tabular-nums font-medium"
                        >
                          {formatMetric(pt.secondaryValue || 0)}
                        </text>
                      </>
                    )}

                    <text
                      x={centerX}
                      y={padTop + plotH + 22}
                      textAnchor="middle"
                      className="fill-[#9AA0A6] text-[11px]"
                    >
                      {pt.label.length > 16 ? `${pt.label.slice(0, 15)}…` : pt.label}
                    </text>
                  </g>
                );
              })
            )}
          </svg>

          {hoveredIdx !== null && safePoints[hoveredIdx] && (
            <div className="mt-2 pt-2.5 border-t border-white/[0.07] flex items-center justify-between gap-4 text-xs">
              <div className="text-[#F1F3F4] font-medium">
                {safePoints[hoveredIdx].label}
                {safePoints[hoveredIdx].note ? (
                  <span className="text-[#9AA0A6] font-normal">
                    {' '}
                    · {safePoints[hoveredIdx].note}
                  </span>
                ) : null}
              </div>
              <div className="font-mono tabular-nums text-[#8AB4F8] shrink-0">
                {spec.seriesLabel}: {formatMetric(safePoints[hoveredIdx].value, spec.unit)}
                {typeof safePoints[hoveredIdx].secondaryValue === 'number' &&
                spec.secondarySeriesLabel
                  ? ` · ${spec.secondarySeriesLabel}: ${formatMetric(
                      safePoints[hoveredIdx].secondaryValue!
                    )}`
                  : ''}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Executive Takeaway */}
      {spec.takeaway && (
        <div className="p-4 rounded-xl bg-[#1E1F20] border border-white/[0.08] text-xs sm:text-sm text-[#E8EAED] leading-relaxed">
          <span className="font-semibold text-[#F1F3F4]">Key Takeaway: </span>
          {spec.takeaway}
        </div>
      )}

      {/* Compact High-Density Tabular Data Grid */}
      {safePoints.length > 0 && (
        <div className="overflow-x-auto border border-white/[0.08] rounded-xl">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#1E1F20] border-b border-white/[0.08] text-[#9AA0A6]">
                <th className="py-2.5 px-3.5 text-left font-medium">Category / Scenario</th>
                <th className="py-2.5 px-3.5 text-right font-medium">{spec.seriesLabel}</th>
                {hasSecondary && (
                  <th className="py-2.5 px-3.5 text-right font-medium">
                    {spec.secondarySeriesLabel || 'Secondary'}
                  </th>
                )}
                <th className="py-2.5 px-3.5 text-left font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {safePoints.map((pt, idx) => (
                <tr key={pt.label + idx} className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-2.5 px-3.5 text-[#F1F3F4] font-medium">{pt.label}</td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#8AB4F8]">
                    {formatMetric(pt.value, spec.unit)}
                  </td>
                  {hasSecondary && (
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#81C995]">
                      {typeof pt.secondaryValue === 'number'
                        ? formatMetric(pt.secondaryValue)
                        : '—'}
                    </td>
                  )}
                  <td className="py-2.5 px-3.5 text-[#9AA0A6]">{pt.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
