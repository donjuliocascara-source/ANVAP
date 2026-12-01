import React from "react";
import { BatchPayloadSummary } from "../utils/batchCalculator";
import { 
  Scale, 
  Package, 
  Layers, 
  AlertTriangle, 
  CheckCircle2, 
  Droplet, 
  Gauge, 
  Users, 
  Wheat, 
  TrendingUp,
  ShieldCheck,
  AlertOctagon,
  Sparkles
} from "lucide-react";

interface BatchPayloadSummaryCardProps {
  summary: BatchPayloadSummary;
  title?: string;
  subtitle?: string;
  showBreakdown?: boolean;
  compact?: boolean;
  onAutoFillWeight?: () => void;
}

export const BatchPayloadSummaryCard: React.FC<BatchPayloadSummaryCardProps> = ({
  summary,
  title = "Resumen Dinámico de Carga Útil del Batch",
  subtitle = "Cálculo automático de masa total, ocupación de autoclave y balance de humedad",
  showBreakdown = true,
  compact = false,
  onAutoFillWeight
}) => {
  const {
    totalSacos,
    totalPesoKg,
    totalPesoTn,
    capacidadAutoclaveTn,
    porcentajeCarga,
    capacidadRemanenteTn,
    capacidadRemanenteKg,
    estadoCarga,
    humedadPromedioPonderada,
    variedades,
    clientes,
    lotesCount,
    esSobrecarga,
    recomendacionOperativa
  } = summary;

  // Percentage for progress bar (capped visually at 100% for the primary bar width)
  const barWidth = Math.min(porcentajeCarga, 100);

  // Status Styling
  const getStatusBadge = () => {
    switch (estadoCarga) {
      case "SOBRECARGA":
        return {
          bg: "bg-rose-50 text-rose-700 border-rose-300 shadow-rose-500/20",
          icon: <AlertOctagon className="w-3.5 h-3.5 text-rose-600 animate-pulse" />,
          label: "SOBRECARGA CRÍTICA (>100%)",
          color: "text-rose-600"
        };
      case "OPTIMO":
        return {
          bg: "bg-emerald-50 text-emerald-700 border-emerald-300 shadow-emerald-500/20",
          icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />,
          label: "CARGA ÓPTIMA (85% - 100%)",
          color: "text-emerald-700"
        };
      case "SUBUTILIZADO":
        return {
          bg: "bg-amber-50 text-amber-700 border-amber-300 shadow-amber-500/20",
          icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />,
          label: "SUBUTILIZADO / CON HOLGURA (<85%)",
          color: "text-amber-700"
        };
      default:
        return {
          bg: "bg-slate-100 text-slate-600 border-slate-300",
          icon: <Scale className="w-3.5 h-3.5 text-slate-500" />,
          label: "SIN CARGA ASIGNADA",
          color: "text-slate-600"
        };
    }
  };

  const status = getStatusBadge();

  return (
    <div 
      id="batch-dynamic-payload-card"
      className={`rounded-xl border transition-all duration-300 ${
        esSobrecarga
          ? "bg-gradient-to-b from-white via-rose-50 to-slate-50 border-rose-300 shadow-lg shadow-rose-500/20"
          : estadoCarga === "OPTIMO"
          ? "bg-gradient-to-b from-white via-emerald-50 to-slate-50 border-emerald-300 shadow-md"
          : "bg-white/95 border-slate-200 shadow-md"
      } ${compact ? "p-3.5 space-y-3" : "p-5 space-y-4"}`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2.5">
          <div className={`p-2 rounded-lg ${
            esSobrecarga ? "bg-rose-100 text-rose-600" : "bg-amber-100 text-amber-700"
          }`}>
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2 font-sans">
              {title}
              <span className="text-[11px] font-normal text-slate-600 font-mono">
                ({lotesCount} {lotesCount === 1 ? "lote asignado" : "lotes asignados"})
              </span>
            </h4>
            <p className="text-[11px] text-slate-600">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold border flex items-center gap-1.5 shadow-sm ${status.bg}`}>
            {status.icon}
            <span>{status.label}</span>
          </span>

          {onAutoFillWeight && (
            <button
              type="button"
              onClick={onAutoFillWeight}
              className="px-2.5 py-1 rounded-md bg-amber-100 hover:bg-amber-100 text-amber-700 border border-amber-300 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              title="Sincronizar campo Toneladas con el cálculo automático"
            >
              <Sparkles className="w-3 h-3 text-amber-700" />
              Sincronizar TN
            </button>
          )}
        </div>
      </div>

      {/* Main KPI Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Total Weight TN */}
        <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 relative overflow-hidden">
          <div className="text-[10px] uppercase font-bold text-slate-600 tracking-wider flex items-center gap-1">
            <Scale className="w-3 h-3 text-cyan-700" />
            Peso Total (TN)
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-cyan-700 font-mono tracking-tight">
              {totalPesoTn.toFixed(2)}
            </span>
            <span className="text-xs text-slate-600 font-bold">TN</span>
          </div>
          <div className="text-[11px] text-slate-600 font-mono mt-0.5">
            {totalPesoKg.toLocaleString()} kg netos
          </div>
          <div className="absolute right-0 bottom-0 translate-x-2 translate-y-2 opacity-5 pointer-events-none">
            <Scale className="w-16 h-16 text-cyan-700" />
          </div>
        </div>

        {/* Total Sacos */}
        <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
          <div className="text-[10px] uppercase font-bold text-slate-600 tracking-wider flex items-center gap-1">
            <Package className="w-3 h-3 text-amber-700" />
            Total Sacos
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-900 font-mono tracking-tight">
              {totalSacos.toLocaleString()}
            </span>
            <span className="text-xs text-slate-600 font-bold">sacos</span>
          </div>
          <div className="text-[11px] text-amber-700 font-sans mt-0.5">
            {lotesCount > 0 ? `~${(totalPesoKg / (totalSacos || 1)).toFixed(1)} kg / saco` : "0 sacos"}
          </div>
        </div>

        {/* Capacidad & Utilización */}
        <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
          <div className="text-[10px] uppercase font-bold text-slate-600 tracking-wider flex items-center gap-1">
            <Gauge className="w-3 h-3 text-emerald-700" />
            Ocupación Autoclave
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className={`text-2xl font-black font-mono tracking-tight ${
              esSobrecarga ? "text-rose-600" : estadoCarga === "OPTIMO" ? "text-emerald-700" : "text-amber-700"
            }`}>
              {porcentajeCarga}%
            </span>
            <span className="text-xs text-slate-600 font-bold font-mono">/ {capacidadAutoclaveTn} TN</span>
          </div>
          <div className="text-[11px] font-mono mt-0.5 font-semibold">
            {esSobrecarga ? (
              <span className="text-rose-600">⚠️ +{Math.abs(capacidadRemanenteTn)} TN exceso</span>
            ) : (
              <span className="text-slate-600">{capacidadRemanenteTn} TN disponibles</span>
            )}
          </div>
        </div>

        {/* Humedad Ponderada */}
        <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
          <div className="text-[10px] uppercase font-bold text-slate-600 tracking-wider flex items-center gap-1">
            <Droplet className="w-3 h-3 text-blue-600" />
            Humedad Ponderada
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-blue-700 font-mono tracking-tight">
              {humedadPromedioPonderada > 0 ? `${humedadPromedioPonderada}%` : "—"}
            </span>
          </div>
          <div className="text-[11px] text-slate-600 font-sans mt-0.5 truncate">
            {humedadPromedioPonderada >= 20 ? "🚨 Humedad Crítica" : humedadPromedioPonderada >= 16 ? "⚠️ Humedad Alta" : "✓ Homogénea"}
          </div>
        </div>
      </div>

      {/* Dynamic Progress Bar: Payload vs Autoclave Capacity */}
      <div className="space-y-1.5 bg-slate-50 p-3 rounded-lg border border-slate-200">
        <div className="flex justify-between text-xs font-mono font-semibold">
          <span className="text-slate-700 flex items-center gap-1.5 font-sans">
            <TrendingUp className="w-3.5 h-3.5 text-amber-700" />
            Nivel de Llenado de Carga Útil:
          </span>
          <span className={esSobrecarga ? "text-rose-600 font-bold" : "text-cyan-700 font-bold"}>
            {totalPesoTn.toFixed(2)} TN de {capacidadAutoclaveTn.toFixed(1)} TN ({porcentajeCarga}%)
          </span>
        </div>

        {/* Bar Container with 100% capacity reference marker */}
        <div className="relative w-full h-4 bg-white rounded-full overflow-hidden border border-slate-300 p-0.5">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              esSobrecarga
                ? "bg-gradient-to-r from-amber-500 via-rose-500 to-rose-600 animate-pulse"
                : estadoCarga === "OPTIMO"
                ? "bg-gradient-to-r from-cyan-500 via-emerald-400 to-emerald-500"
                : "bg-gradient-to-r from-blue-500 to-amber-500"
            }`}
            style={{ width: `${Math.min(porcentajeCarga, 100)}%` }}
          />
        </div>

        {/* Helper Markers & Explanations */}
        <div className="flex justify-between text-[10px] text-slate-600 font-mono px-0.5">
          <span>0 TN (0%)</span>
          <span className="text-amber-700 font-sans">Mínimo sugerido: 85% ({ (capacidadAutoclaveTn * 0.85).toFixed(1) } TN)</span>
          <span className="text-slate-800 font-bold">Nominal: 100% ({ capacidadAutoclaveTn } TN)</span>
        </div>
      </div>

      {/* Operational Recommendation Box */}
      <div className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
        esSobrecarga
          ? "bg-rose-50 border-rose-300 text-rose-800"
          : estadoCarga === "OPTIMO"
          ? "bg-emerald-50 border-emerald-300 text-emerald-800"
          : "bg-slate-50 border-slate-200 text-slate-700"
      }`}>
        {esSobrecarga ? (
          <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
        ) : estadoCarga === "OPTIMO" ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        )}
        <div className="leading-relaxed">
          <strong className="font-semibold mr-1">Criterio Técnico:</strong>
          {recomendacionOperativa}
        </div>
      </div>

      {/* Variedades and Clientes Breakdown (If requested and present) */}
      {showBreakdown && (variedades.length > 0 || clientes.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 border-t border-slate-200 text-xs">
          {/* Variedades Breakdown */}
          {variedades.length > 0 && (
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200 space-y-2">
              <div className="text-[10px] uppercase font-bold text-slate-600 tracking-wider flex items-center gap-1.5">
                <Wheat className="w-3 h-3 text-amber-700" />
                Composición por Variedad
              </div>
              <div className="space-y-1.5">
                {variedades.map((v, i) => (
                  <div key={i} className="flex items-center justify-between text-slate-800 text-[11px]">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                      <span className="truncate">{v.variedad}</span>
                    </div>
                    <div className="font-mono text-slate-600 shrink-0 flex items-center gap-1.5">
                      <strong className="text-slate-900 font-bold">{v.pesoTn} TN</strong>
                      <span className="text-[10px] text-amber-700">({v.porcentaje}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Clientes Breakdown */}
          {clientes.length > 0 && (
            <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200 space-y-2">
              <div className="text-[10px] uppercase font-bold text-slate-600 tracking-wider flex items-center gap-1.5">
                <Users className="w-3 h-3 text-cyan-700" />
                Distribución por Cliente
              </div>
              <div className="space-y-1.5">
                {clientes.map((c, i) => (
                  <div key={i} className="flex items-center justify-between text-slate-800 text-[11px]">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                      <span className="truncate">{c.cliente}</span>
                    </div>
                    <div className="font-mono text-slate-600 shrink-0 flex items-center gap-1.5">
                      <strong className="text-slate-900 font-bold">{c.pesoTn} TN</strong>
                      <span className="text-[10px] text-cyan-700">({c.porcentaje}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
