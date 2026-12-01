import React, { useState, useMemo, useEffect, useCallback } from "react";
import { 
  Lote, 
  AnalisisHumedo, 
  Presecado, 
  BatchVaporizado, 
  UserProfile,
  PriorizacionLote,
  PriorizacionMasterConfig,
  ParametrosTrabajo,
  HistorialParametro,
  ConfiguracionEvaluacionLotes
} from "../types";
import { 
  ProgramacionBatchOficial, 
  LoteProgramacionFila, 
  TipoServicioProgramacion,
  TIPOS_SERVICIO_PROGRAMACION,
  cargarProgramacionesOficiales, 
  guardarProgramacionesOficiales, 
  calcularPromediosPonderadosBatch, 
  recomendarParametrosOperativos, 
  extraerDatosCalidadLote, 
  extraerNumeroBatch,
  esCodigoVaporizado,
  generarSiguienteCorrelativoV,
  generarSiguienteNombreBatch,
  calcularSiguienteNumeroBatch,
  obtenerInfoLoteEnBatches,
  validarSacosYPesoLotesProgramacion,
  calcularSaldoDisponibleLoteParaBatch,
  ordenarProgramacionesDeArribaHaciaAbajo
} from "../utils/programacionBatchOficialService";
import {
  CriteriosUnionLotesConfig,
  CRITERIOS_UNION_DEFAULT,
  obtenerCriteriosUnionGuardados,
  guardarCriteriosUnion,
  evaluarCompatibilidadBatch,
  evaluarCandidatoParaBatch,
  buscarLotesSemejantesMismoCliente
} from "../utils/criteriosUnionLotes";
import { esLotePendiente } from "../utils/loteClassification";
import { 
  verificarAptitudProgramacionLote,
  cargarConfiguracionEvaluacion,
  guardarConfiguracionEvaluacion,
  obtenerPresetsEvaluacion,
  PRESETS_EVALUACION_LOTES
} from "../utils/evaluacionCalidad";
import { 
  calcularPrioridadesLotes, 
  cargarConfiguracionPriorizacion, 
  obtenerMetricasResistenciaLote 
} from "../utils/priorizacionService";
import { ConfigCriteriosUnionLotesModal } from "./ConfigCriteriosUnionLotesModal";
import { ConfigEvaluacionLotesModal } from "./ConfigEvaluacionLotesModal";
import { ParametrosTrabajoModal } from "./ParametrosTrabajoModal";
import { ResultadosDefectosCoccionView } from "./ResultadosDefectosCoccionView";
import { ExportarProgramacionModal } from "./ExportarProgramacionModal";
import { ModalSustentoExperimentalLote } from "./ModalSustentoExperimentalLote";
import { obtenerParametrosTrabajoGuardados, guardarParametrosTrabajoLocal } from "../utils/batchEngine";
import { localDB, addDeletedProgramacionTombstone, removeDeletedProgramacionTombstone, isProgramacionTombstoned, sameBatchKey, tieneInformacionEnHojaVaporizado } from "../utils/localDB";
import { cloudSyncService } from "../services/cloudSyncService";
import { compareLoteCodes, formatLoteCode } from "../utils/formatLoteCode";
import { 
  CalendarCheck, 
  Plus, 
  Trash2, 
  Download, 
  Share2, 
  Printer, 
  Sparkles, 
  Award,
  CheckCircle2, 
  AlertTriangle, 
  AlertOctagon, 
  Gauge, 
  Clock, 
  Flame, 
  Layers, 
  Edit3, 
  Save, 
  ArrowRight, 
  RefreshCw, 
  FileSpreadsheet, 
  ChevronRight,
  TrendingUp,
  ShieldCheck,
  ShieldAlert,
  Zap,
  Info,
  Sliders,
  Users,
  Lock,
  Search,
  Check,
  Play,
  ArrowUpRight,
  X,
  XCircle,
  Droplets,
  Scale,
  Warehouse,
  LayoutGrid,
  List,
  SlidersHorizontal,
  Tag,
  Filter,
  Settings,
  Package,
  Wind,
  Sun,
  Thermometer
} from "lucide-react";

interface ProgramacionBatchOficialViewProps {
  lotes: Lote[];
  analisisHumedos: AnalisisHumedo[];
  presecados?: Presecado[];
  batches?: BatchVaporizado[];
  batchLotes?: any[];
  priorizacionConfig?: PriorizacionMasterConfig;
  currentUser?: UserProfile | { nombre: string; rol: string };
  initialLoteIds?: string[];
  initialMode?: "resumen" | "armador" | "comparativa" | "resultados";
  onNavigateToVaporizado?: (batchId: string) => void;
  onSelectLoteForFicha?: (loteId: string) => void;
  onSaveBatch?: (batchData: Partial<BatchVaporizado>, assignedLotes: any[]) => Promise<void>;
  onDeleteBatch?: (batchId: string, force?: boolean) => Promise<boolean | void>;
  onRefreshData?: () => void;
  onClearInitialLotes?: () => void;
  onNavigate?: (tab: string, filterId?: string) => void;
  parametros?: ParametrosTrabajo;
  historialParametros?: HistorialParametro[];
  onSaveParametros?: (newParams: Partial<ParametrosTrabajo>, motivo?: string) => Promise<void>;
  evaluacionConfig?: ConfiguracionEvaluacionLotes;
  onUpdateEvaluacionConfig?: (newCfg: ConfiguracionEvaluacionLotes) => Promise<void> | void;
  onOpenConfigEvaluacion?: () => void;
}

export const ProgramacionBatchOficialView: React.FC<ProgramacionBatchOficialViewProps> = ({
  lotes = [],
  analisisHumedos = [],
  presecados = [],
  batches = [],
  batchLotes = [],
  priorizacionConfig,
  currentUser = { nombre: "Ing. Carlos Mendoza", rol: "JEFE_PLANTA" },
  initialLoteIds,
  initialMode,
  onNavigateToVaporizado,
  onSelectLoteForFicha,
  onSaveBatch,
  onDeleteBatch,
  onRefreshData,
  onClearInitialLotes,
  onNavigate,
  parametros,
  historialParametros,
  onSaveParametros,
  evaluacionConfig,
  onUpdateEvaluacionConfig,
  onOpenConfigEvaluacion
}) => {
  // Sincronización oficial con Criterio de Evaluación y Escala de Aprobación
  const [activeEvalConfig, setActiveEvalConfig] = useState<ConfiguracionEvaluacionLotes>(() => evaluacionConfig || cargarConfiguracionEvaluacion());
  const [isInternalConfigEvaluacionOpen, setIsInternalConfigEvaluacionOpen] = useState(false);
  const [modalVerDesaprobadosExcluidos, setModalVerDesaprobadosExcluidos] = useState(false);

  useEffect(() => {
    if (evaluacionConfig) {
      setActiveEvalConfig(evaluacionConfig);
    }
  }, [evaluacionConfig]);

  useEffect(() => {
    const handler = (e: CustomEvent<ConfiguracionEvaluacionLotes>) => {
      if (e.detail && e.detail.criterios) {
        setActiveEvalConfig(e.detail);
      }
    };
    window.addEventListener("evaluacion-config-updated" as any, handler);
    return () => window.removeEventListener("evaluacion-config-updated" as any, handler);
  }, []);

  // Lista de plantillas oficiales sincronizada en tiempo real con las personalizaciones guardadas
  const [presetsEvaluacionList, setPresetsEvaluacionList] = useState<ConfiguracionEvaluacionLotes[]>(() => obtenerPresetsEvaluacion());

  useEffect(() => {
    const handler = () => {
      setPresetsEvaluacionList(obtenerPresetsEvaluacion());
    };
    window.addEventListener("evaluacion-presets-updated" as any, handler);
    return () => window.removeEventListener("evaluacion-presets-updated" as any, handler);
  }, []);

  const handleCambiarCriterioRapido = (preset: ConfiguracionEvaluacionLotes) => {
    const latestList = obtenerPresetsEvaluacion();
    const freshPreset = latestList.find(p => p.id === preset.id || p.nombre === preset.nombre) || preset;
    setActiveEvalConfig(freshPreset);
    guardarConfiguracionEvaluacion(freshPreset);
    if (onUpdateEvaluacionConfig) onUpdateEvaluacionConfig(freshPreset);
    setNotifMensaje(`Escala de aprobación cambiada a "${freshPreset.nombre}".`);
    setTimeout(() => setNotifMensaje(null), 3500);
  };

  // Parámetros de Trabajo de Planta Dinámicos (Sincronización Total con Configuración)
  const [localParametros, setLocalParametros] = useState<ParametrosTrabajo>(() => parametros || obtenerParametrosTrabajoGuardados());
  const [isParametrosModalOpen, setIsParametrosModalOpen] = useState(false);

  useEffect(() => {
    if (parametros) {
      setLocalParametros(parametros);
    }
  }, [parametros]);

  useEffect(() => {
    const handleParamsUpdated = (e: CustomEvent<ParametrosTrabajo>) => {
      if (e.detail && e.detail.capacidadMaximaSecadoraKg) {
        setLocalParametros(e.detail);
      }
    };
    window.addEventListener("parametros-trabajo-updated" as any, handleParamsUpdated);
    return () => {
      window.removeEventListener("parametros-trabajo-updated" as any, handleParamsUpdated);
    };
  }, []);

  const capacidadMaximaKg = Number(localParametros.capacidadMaximaSecadoraKg) || 35000;
  const capacidadExcepcionalKg = Number(localParametros.capacidadExcepcionalMaximaKg) || 37000;
  const capacidadMinimaKg = Number(localParametros.capacidadMinimaProcesoKg) || 22000;
  const capacidadMaximaTn = Math.round((capacidadMaximaKg / 1000) * 10) / 10;

  // Mode: "resumen" (Sábana Excel Oficial) | "armador" (Nuevo/Editar Caso) | "comparativa" (IA vs Real) | "resultados" (Incrementos Defectos & Cocción)
  const [viewMode, setViewMode] = useState<"resumen" | "armador" | "comparativa" | "resultados">(initialMode || "resumen");

  useEffect(() => {
    if (initialMode) {
      setViewMode(initialMode);
    }
  }, [initialMode]);

  // Master schedule state
  const [programaciones, setProgramaciones] = useState<ProgramacionBatchOficial[]>(() => cargarProgramacionesOficiales());

  // Filter & search for master schedule
  const [filtroTurno, setFiltroTurno] = useState<"TODOS" | "DIA" | "NOCHE">("TODOS");
  const [filtroFecha, setFiltroFecha] = useState<string>("");
  const [busquedaLote, setBusquedaLote] = useState<string>("");

  // Modal Exportación PDF / Imagen / Impresión de Ficha
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [batchParaExportar, setBatchParaExportar] = useState<ProgramacionBatchOficial | null>(null);
  const [exportInitialModo, setExportInitialModo] = useState<"batch_individual" | "sabana_completa" | undefined>(undefined);

  const handleAbrirExportacion = (batch?: ProgramacionBatchOficial | null, modo?: "batch_individual" | "sabana_completa") => {
    setBatchParaExportar(batch || null);
    setExportInitialModo(modo || (batch ? "batch_individual" : "sabana_completa"));
    setIsExportModalOpen(true);
  };

  // Criterios de Tolerancia y Desviación para Unir Lotes
  const [criteriosUnion, setCriteriosUnion] = useState<CriteriosUnionLotesConfig>(() => obtenerCriteriosUnionGuardados());
  const [isModalCriteriosOpen, setIsModalCriteriosOpen] = useState(false);
  const [isModalSugerenciasOpen, setIsModalSugerenciasOpen] = useState(false);
  const [soloMismoClienteFiltro, setSoloMismoClienteFiltro] = useState(false);

  // Builder Form State
  const [editingProgId, setEditingProgId] = useState<string | null>(null);
  const [editingOriginalBatchCode, setEditingOriginalBatchCode] = useState<string | null>(null);
  const [casoNombre, setCasoNombre] = useState<string>(() => calcularSiguienteNumeroBatch(cargarProgramacionesOficiales(), batches));
  const [fechaProg, setFechaProg] = useState<string>(new Date().toISOString().split("T")[0]);
  const [turnoProg, setTurnoProg] = useState<"DIA" | "NOCHE">("DIA");
  const [batchCorrelativo, setBatchCorrelativo] = useState<string>("");
  const [tipoServicioProg, setTipoServicioProg] = useState<TipoServicioProgramacion>("VAPORIZADO Y SECADO EN APIT");
  const [filasLote, setFilasLote] = useState<LoteProgramacionFila[]>([]);
  const [observacionProg, setObservacionProg] = useState<string>("");

  const handleCambiarTipoServicio = (nuevoServicio: TipoServicioProgramacion) => {
    setTipoServicioProg(nuevoServicio);
    setFilasLote(prev => prev.map(f => ({
      ...f,
      tipoServicio: nuevoServicio
    })));
  };

  // === PARÁMETROS DETERMINADOS POR EL SUPERVISOR (3 ETAPAS INDUSTRIALES) ===
  // 1. ETAPA DE VAPORIZADO
  const [presionDet, setPresionDet] = useState<number>(0.3); // P: 0.3 bar
  const [velExclDet, setVelExclDet] = useState<number>(6); // Esc: 6 RPM
  const [tiempoReposoDet, setTiempoReposoDet] = useState<number>(60); // Reposo: 60 min
  const [modoVaporizadoDet, setModoVaporizadoDet] = useState<"automático" | "manual" | string>("automático"); // Modo: automático

  // 2. ETAPA DE ENFRIAMIENTO
  const [enfriamientoTipoAireDet, setEnfriamientoTipoAireDet] = useState<string>("Con aire caliente");
  const [enfriamientoTempAireDet, setEnfriamientoTempAireDet] = useState<number>(75); // 75°C
  const [enfriamientoTieneReposoDet, setEnfriamientoTieneReposoDet] = useState<boolean>(false); // SIN reposo
  const [enfriamientoTiempoReposoDet, setEnfriamientoTiempoReposoDet] = useState<number>(0);

  // 3. ETAPA DE SECADO
  const [secadoTempProgPerfil1Det, setSecadoTempProgPerfil1Det] = useState<number>(75); // T°PROG: 75°C (PERFIL 1)
  const [secadoConfigCirculacionDet, setSecadoConfigCirculacionDet] = useState<string>("1.1/12/0.9");
  const [secadoTempMaxDet, setSecadoTempMaxDet] = useState<number>(31); // T° máx de secado: 31°C
  const [secadoTiempoEnfriamientoDescargaDet, setSecadoTiempoEnfriamientoDescargaDet] = useState<number>(40); // 40 min
  const [secadoTipoAireDescargaDet, setSecadoTipoAireDescargaDet] = useState<string>("Con aire frío");
  const [secadoHumedadDescargaDet, setSecadoHumedadDescargaDet] = useState<number>(12.5); // 12.5%

  // Soporte Oficial para Modalidad 1 Pase / 2 Pases en la Programación
  const [tempSecadoDet, setTempSecadoDet] = useState<number>(75);
  const [modalidadPasesDet, setModalidadPasesDet] = useState<"1_PASE" | "2_PASES">("1_PASE");
  const [presionPase1Det, setPresionPase1Det] = useState<number>(0.3);
  const [presionPase2Det, setPresionPase2Det] = useState<number>(0.3);
  const [tiempoReposoPase1Det, setTiempoReposoPase1Det] = useState<number>(10);
  const [tiempoReposoPase2Det, setTiempoReposoPase2Det] = useState<number>(60);
  const [velExclPase1Det, setVelExclPase1Det] = useState<number>(6);
  const [velExclPase2Det, setVelExclPase2Det] = useState<number>(6);

  // Carga instantánea de la Receta Estándar del Supervisor (Ej: V-364)
  const aplicarRecetaSupervisorEjemplo = () => {
    setPresionDet(0.3);
    setVelExclDet(6);
    setTiempoReposoDet(60);
    setModoVaporizadoDet("automático");

    setEnfriamientoTipoAireDet("Con aire caliente");
    setEnfriamientoTempAireDet(75);
    setEnfriamientoTieneReposoDet(false);
    setEnfriamientoTiempoReposoDet(0);

    setSecadoTempProgPerfil1Det(75);
    setSecadoConfigCirculacionDet("1.1/12/0.9");
    setSecadoTempMaxDet(31);
    setSecadoTiempoEnfriamientoDescargaDet(40);
    setSecadoTipoAireDescargaDet("Con aire frío");
    setSecadoHumedadDescargaDet(12.5);

    setTempSecadoDet(75);
    setModalidadPasesDet("1_PASE");

    setNotifMensaje("📋 Receta oficial del supervisor (Ejemplo V-364) aplicada: Vaporizado (P:0.3 / Esc:6RPM / Rep:60m / Auto), Enfriamiento (Aire caliente 75°C / Sin reposo), Secado (75°C P1 / 1.1/12/0.9 / 31°C / 40m aire frío / 12.5%).");
    setTimeout(() => setNotifMensaje(null), 4500);
  };

  // Success alert & Workflow Prompt for Process transition
  const [notifMensaje, setNotifMensaje] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [filtroTipoLotes, setFiltroTipoLotes] = useState<"PENDIENTES" | "TODOS">("PENDIENTES");

  // Estados para el selector enriquecido de lotes en armador de batch (Matriz Completa de Priorización)
  const [busquedaSelectorLotes, setBusquedaSelectorLotes] = useState<string>("");
  const [filtroVariedadSelector, setFiltroVariedadSelector] = useState<string>("TODAS");
  const [filtroRiesgoSelector, setFiltroRiesgoSelector] = useState<string>("TODOS");
  const [filtroCalidadSelector, setFiltroCalidadSelector] = useState<string>("TODOS");
  const [vistaSelectorModo, setVistaSelectorModo] = useState<"TABLA" | "TARJETAS" | "COMPACTO">("TABLA");
  const [ordenSelectorLotes, setOrdenSelectorLotes] = useState<"PRIORIDAD" | "HUMEDAD_ASC" | "HUMEDAD_DESC" | "ENTERO_DESC" | "SACOS_DESC">("PRIORIDAD");
  const [selectedLoteIdsInArmador, setSelectedLoteIdsInArmador] = useState<string[]>([]);

  // Estados para la bandeja de lotes subidos disponibles en Programación
  const [busquedaBandejaLotes, setBusquedaBandejaLotes] = useState<string>("");
  const [filtroCalidadBandeja, setFiltroCalidadBandeja] = useState<string>("TODOS");
  const [selectedLoteIdsBandeja, setSelectedLoteIdsBandeja] = useState<string[]>([]);

  // Custom Interactive Dialog Modal (Replacing native alert/confirm to prevent UI blocking)
  const [dialogModal, setDialogModal] = useState<{
    isOpen: boolean;
    tipo: "info" | "warning" | "error" | "confirm-deviation" | "confirm-weight" | "confirm-variety" | "confirm-client";
    titulo: string;
    mensaje: string;
    detalles?: string[];
    textoBotonPrincipal: string;
    textoBotonSecundario?: string;
    onConfirmar?: () => void | Promise<void>;
    onSecundario?: () => void;
  } | null>(null);

  // Modal de control y validación de sustento técnico para lotes experimentales
  const [modalSustentoLote, setModalSustentoLote] = useState<{
    isOpen: boolean;
    lote: Lote | null;
    modo: "ver" | "aprobar" | "editar" | "rechazar";
  }>({
    isOpen: false,
    lote: null,
    modo: "aprobar"
  });

  const esLoteExperimental = useCallback((l: Lote, apt?: any) => {
    if (!l) return false;
    const estLote = (l.ESTADO_LOTE || l.ESTADO || "").trim().toUpperCase();
    return Boolean(
      l.ES_EXPERIMENTAL ||
      l.AUTORIZACION_EXPERIMENTAL ||
      l.SUSTENTO_EXPERIMENTAL ||
      estLote === "EXPERIMENTAL" ||
      estLote === "APTO EXPERIMENTAL" ||
      apt?.estadoMacro === "EXPERIMENTAL"
    );
  }, []);

  const estaSustentoAprobado = useCallback((l: Lote) => {
    if (!l) return false;
    const auth = l.AUTORIZACION_EXPERIMENTAL;
    if (auth?.sustentoAprobado === true || (l as any).SUSTENTO_APROBADO === true || (l as any).ESTADO_SUSTENTO === "APROBADO") {
      return true;
    }
    return false;
  }, []);

  const handleAbrirModalSustento = useCallback((l: Lote, modo: "ver" | "aprobar" | "editar" | "rechazar" = "aprobar") => {
    setModalSustentoLote({
      isOpen: true,
      lote: l,
      modo
    });
  }, []);

  const handleAprobarDirectoSustento = useCallback((l: Lote) => {
    const auth = l.AUTORIZACION_EXPERIMENTAL;
    const sust = auth?.sustento || l.SUSTENTO_EXPERIMENTAL || "";
    if (!sust.trim() || sust.trim().length < 10) {
      handleAbrirModalSustento(l, "aprobar");
      return;
    }

    try {
      const cond = auth?.condicionUso || "Mezcla Controlada (Máximo 15% en formulación de batch)";
      const usr = currentUser?.nombre || "Jefe de Planta / Programador";
      const rol = (currentUser as any)?.rol || "JEFE_PLANTA";
      const updated = localDB.aprobarSustentoExperimental(l.LOTE_ID, sust, cond, usr, rol);
      cloudSyncService.syncLote(updated).catch(() => {});
      setNotifMensaje(`✅ Sustento técnico aprobado para el lote ${l.LOTE_ID}. Lote habilitado para Programar.`);
      setTimeout(() => setNotifMensaje(null), 4000);
    } catch (err: any) {
      console.error("Error al aprobar sustento:", err);
      setNotifMensaje(`❌ Error al aprobar sustento: ${err.message}`);
      setTimeout(() => setNotifMensaje(null), 4000);
    }
  }, [currentUser, handleAbrirModalSustento]);

  const handleGuardarEdicionSustento = useCallback((l: Lote, sustentoTexto: string, condicionUso: string, aprobarDirecto: boolean = false) => {
    try {
      const usr = currentUser?.nombre || "Jefe de Planta / Programador";
      const rol = (currentUser as any)?.rol || "JEFE_PLANTA";
      const updated = localDB.editarSustentoExperimental(l.LOTE_ID, sustentoTexto, condicionUso, aprobarDirecto, usr, rol);
      cloudSyncService.syncLote(updated).catch(() => {});
      if (aprobarDirecto) {
        setNotifMensaje(`✅ Sustento editado y aprobado para el lote ${l.LOTE_ID}. Lote habilitado para Programar.`);
      } else {
        setNotifMensaje(`✏️ Sustento técnico actualizado para el lote ${l.LOTE_ID}.`);
      }
      setTimeout(() => setNotifMensaje(null), 4000);
    } catch (err: any) {
      console.error("Error al editar sustento:", err);
      setNotifMensaje(`❌ Error al guardar sustento: ${err.message}`);
      setTimeout(() => setNotifMensaje(null), 4000);
    }
  }, [currentUser]);

  const handleRechazarSustento = useCallback((l: Lote, motivoRechazo: string) => {
    try {
      const usr = currentUser?.nombre || "Jefe de Planta / Programador";
      const rol = (currentUser as any)?.rol || "JEFE_PLANTA";
      const updated = localDB.rechazarSustentoExperimental(l.LOTE_ID, motivoRechazo, usr, rol);
      cloudSyncService.syncLote(updated).catch(() => {});
      setNotifMensaje(`🚫 Sustento del lote ${l.LOTE_ID} rechazado. Clasificado como DESAPROBADO y excluido de programación.`);
      setTimeout(() => setNotifMensaje(null), 5000);
    } catch (err: any) {
      console.error("Error al rechazar sustento:", err);
      setNotifMensaje(`❌ Error al rechazar sustento: ${err.message}`);
      setTimeout(() => setNotifMensaje(null), 4000);
    }
  }, [currentUser]);

  const [batchCreadoPrompt, setBatchCreadoPrompt] = useState<{
    batch: string;
    caso: string;
    kg: number;
    sacos: number;
    lotesCount: number;
  } | null>(null);

  // Modal States for Delete and Quick Edit (Without blocking browser window.confirm)
  const [batchToDelete, setBatchToDelete] = useState<ProgramacionBatchOficial | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [batchToQuickEdit, setBatchToQuickEdit] = useState<ProgramacionBatchOficial | null>(null);
  const [quickEditData, setQuickEditData] = useState<{
    batch: string;
    caso: string;
    fecha: string;
    turno: "DIA" | "NOCHE";
    clientePrincipal: string;
    variedadPrincipal: string;
    filasLote: LoteProgramacionFila[];
    modalidadPases: "1_PASE" | "2_PASES";
    presionBar: number;
    velExclusa: number;
    tiempoReposoMin: number;
    modoVaporizado?: string;
    enfriamientoTipoAire?: string;
    enfriamientoTempAireC?: number;
    enfriamientoTieneReposo?: boolean;
    enfriamientoTiempoReposoMin?: number;
    secadoTempProgPerfil1C?: number;
    secadoConfigCirculacion?: string;
    secadoTempMaxC?: number;
    secadoTiempoEnfriamientoDescargaMin?: number;
    secadoTipoAireDescarga?: string;
    secadoHumedadDescargaPct?: number;
    tempSecadoC: number;
    presionPase1: number;
    presionPase2: number;
    tiempoReposoPase1: number;
    tiempoReposoPase2: number;
    velExclusaPase1: number;
    velExclusaPase2: number;
    observacion: string;
  }>({
    batch: "",
    caso: "",
    fecha: "",
    turno: "DIA",
    clientePrincipal: "",
    variedadPrincipal: "",
    filasLote: [],
    modalidadPases: "1_PASE",
    presionBar: 0.3,
    velExclusa: 6,
    tiempoReposoMin: 60,
    modoVaporizado: "automático",
    enfriamientoTipoAire: "Con aire caliente",
    enfriamientoTempAireC: 75,
    enfriamientoTieneReposo: false,
    enfriamientoTiempoReposoMin: 0,
    secadoTempProgPerfil1C: 75,
    secadoConfigCirculacion: "1.1/12/0.9",
    secadoTempMaxC: 31,
    secadoTiempoEnfriamientoDescargaMin: 40,
    secadoTipoAireDescarga: "Con aire frío",
    secadoHumedadDescargaPct: 12.5,
    tempSecadoC: 75,
    presionPase1: 0.3,
    presionPase2: 0.3,
    tiempoReposoPase1: 10,
    tiempoReposoPase2: 60,
    velExclusaPase1: 6,
    velExclusaPase2: 6,
    observacion: ""
  });

  // Sincronización garantizada en tiempo real con localDB para que todo lote subido aparezca de inmediato
  const [dbSyncTick, setDbSyncTick] = useState(0);
  useEffect(() => {
    let tickTimer: ReturnType<typeof setTimeout> | null = null;
    const onDbUpdate = () => {
      if (tickTimer) clearTimeout(tickTimer);
      tickTimer = setTimeout(() => {
        setDbSyncTick(t => t + 1);
      }, 100);
    };
    window.addEventListener("localdb_change", onDbUpdate);
    window.addEventListener("cloud_data_updated", onDbUpdate);
    return () => {
      if (tickTimer) clearTimeout(tickTimer);
      window.removeEventListener("localdb_change", onDbUpdate);
      window.removeEventListener("cloud_data_updated", onDbUpdate);
    };
  }, []);

  const lotesSincronizados = useMemo(() => {
    const dbLotes: Lote[] = localDB.getAll("lotes") || [];
    const map = new Map<string, Lote>();
    (lotes || []).forEach(l => {
      if (l?.LOTE_ID) {
        const k = formatLoteCode(l.LOTE_ID) || l.LOTE_ID.trim().toUpperCase();
        map.set(k, l);
      }
    });
    dbLotes.forEach(l => {
      if (l?.LOTE_ID) {
        const k = formatLoteCode(l.LOTE_ID) || l.LOTE_ID.trim().toUpperCase();
        if (!map.has(k)) {
          map.set(k, l);
        } else {
          const merged: any = { ...map.get(k)!, ...l };
          if (!(l as any).BATCH_ID) delete merged.BATCH_ID;
          if (!(l as any).batchId) delete merged.batchId;
          if (!(l as any).cerroCompletamente) delete merged.cerroCompletamente;
          if (!(l as any).cerroPorJefatura) delete merged.cerroPorJefatura;
          map.set(k, merged);
        }
      }
    });
    return Array.from(map.values());
  }, [lotes, dbSyncTick]);

  const analisisSincronizados = useMemo(() => {
    const dbAh: AnalisisHumedo[] = localDB.getAll("analisisHumedo") || [];
    const map = new Map<string, AnalisisHumedo>();
    (analisisHumedos || []).forEach(a => {
      if (a?.LOTE_ID) {
        const k = formatLoteCode(a.LOTE_ID) || a.LOTE_ID.trim().toUpperCase();
        map.set(k, a);
      }
    });
    dbAh.forEach(a => {
      if (a?.LOTE_ID) {
        const k = formatLoteCode(a.LOTE_ID) || a.LOTE_ID.trim().toUpperCase();
        if (!map.has(k)) {
          map.set(k, a);
        } else {
          map.set(k, { ...map.get(k)!, ...a });
        }
      }
    });
    return Array.from(map.values());
  }, [analisisHumedos, dbSyncTick]);

  // Fetch master schedule from local database (excluyendo lotes/batches LIQUIDADO, VAPORIZADO o CERRADOS y ordenando de arriba hacia abajo)
  const recargarProgramaciones = useCallback(async () => {
    try {
      const data = localDB.getProgramacionesOficiales();
      const list = Array.isArray(data) ? [...data] : [];

      const CLOSED_OR_LIQUIDATED_STATES = new Set([
        "VAPORIZADO",
        "LIQUIDADO",
        "ANALISIS_FINAL",
        "EVALUADO",
        "CERRADO",
        "COMPLETADO",
        "TERMINADO",
        "FINALIZADO"
      ]);

      const allBatches = localDB.getBatches() || batches || [];
      const allBatchLotes = localDB.getBatchLotes() || batchLotes || [];
      const allControles = localDB.getControlVaporizado() || [];

      const liquidatedOrClosedKeys = new Set<string>();
      const registerClosedKey = (code?: string) => {
        if (!code) return;
        const clean = code.toString().trim().toUpperCase();
        if (clean) liquidatedOrClosedKeys.add(clean);
      };

      allControles.forEach((c: any) => {
        if (!c || !tieneInformacionEnHojaVaporizado(c)) return;
        const cEst = (c.ESTADO_PROCESO || "").toString().trim().toUpperCase();
        if (Boolean(c.liquidado) || Boolean(c.cerroCompletamente) || CLOSED_OR_LIQUIDATED_STATES.has(cEst)) {
          registerClosedKey(c.BATCH_ID);
          registerClosedKey(c.CORRELATIVO);
          registerClosedKey(c.datosIngreso?.codigo);
        }
      });

      const isBatchClosedOrLiquidated = (b: any) => {
        if (!b) return false;
        const bEst = (b.ESTADO_BATCH || "").toString().trim().toUpperCase();
        if (Boolean(b.liquidado) || Boolean(b.cerroCompletamente) || CLOSED_OR_LIQUIDATED_STATES.has(bEst)) {
          return true;
        }
        for (const k of liquidatedOrClosedKeys) {
          if (sameBatchKey(b.BATCH_ID, k) || sameBatchKey(b.CORRELATIVO, k)) return true;
        }
        return false;
      };

      allBatches.forEach(b => {
        if (isBatchClosedOrLiquidated(b)) {
          registerClosedKey(b.BATCH_ID);
          registerClosedKey(b.CORRELATIVO);
        }
      });

      allBatches.forEach(b => {
        if (!b) return;
        const bCode = (b.BATCH_ID || b.CORRELATIVO || "").toString().trim();
        if (!bCode) return;
        const bEst = (b.ESTADO_BATCH || "").toString().trim().toUpperCase();
        if (isBatchClosedOrLiquidated(b)) return;

        const existsInList = list.some(p => sameBatchKey(p?.batch, bCode) || sameBatchKey(p?.id, bCode));
        if (!existsInList) {
          const bls = allBatchLotes.filter(bl => sameBatchKey(bl?.BATCH_ID, bCode));
          const totalSacos = b.TOTAL_SACOS || bls.reduce((acc, bl) => acc + (Number(bl.SACOS) || 0), 0) || 360;
          const totalKg = b.TOTAL_PESO_KG || b.PESO_TOTAL_KG || bls.reduce((acc, bl) => acc + (Number(bl.PESO_KG) || 0), 0) || (totalSacos * 50);

          list.push({
            id: `PROG-BATCH-${bCode.replace(/[\s\-_]/g, "")}`,
            batch: bCode,
            caso: b.CORRELATIVO || bCode,
            fecha: b.FECHA_PROGRAMADA || new Date().toISOString().split("T")[0],
            turno: (b.TURNO || "").toString().toUpperCase().includes("NOCHE") ? "NOCHE" : "DIA",
            clientePrincipal: b.CLIENTE || bls[0]?.CLIENTE || "MOLINO DON JULIO S.A.C.",
            variedadPrincipal: b.VARIEDAD || bls[0]?.VARIEDAD || "TINAJONES",
            tipoServicio: b.TIPO_SERVICIO || "VAPORIZADO Y SECADO EN APIT",
            totalSacosProg: totalSacos,
            pesoTotalKg: totalKg,
            filasLote: bls.length > 0 ? bls.map(bl => ({
              loteId: bl.LOTE_ID,
              cliente: bl.CLIENTE || b.CLIENTE || "Cliente",
              variedad: bl.VARIEDAD || b.VARIEDAD || "TINAJONES",
              sacos: Number(bl.SACOS || 0),
              peso: Number(bl.PESO_KG || 0),
              sacProg: Number(bl.SACOS || 0),
              pesoProg: Number(bl.PESO_KG || 0),
              ph: 14.0,
              desv: 1.2,
              blInt: 21.5,
              blBlanco: 39.0,
              qi: 7.5,
              qb: 15.5,
              tt: 1.5,
              tp: 2.5,
              tpun: 4.5,
              m: 0.8,
              triz: 1.8,
              condicion: "APTO" as const,
              tipoServicio: bl.TIPO_SERVICIO || b.TIPO_SERVICIO || "VAPORIZADO Y SECADO EN APIT"
            })) : [{
              loteId: bCode,
              cliente: b.CLIENTE || "MOLINO DON JULIO S.A.C.",
              variedad: b.VARIEDAD || "TINAJONES",
              sacos: totalSacos,
              peso: totalKg,
              sacProg: totalSacos,
              pesoProg: totalKg,
              ph: 14.0,
              desv: 1.2,
              blInt: 21.5,
              blBlanco: 39.0,
              qi: 7.5,
              qb: 15.5,
              tt: 1.5,
              tp: 2.5,
              tpun: 4.5,
              m: 0.8,
              triz: 1.8,
              condicion: "APTO" as const,
              tipoServicio: b.TIPO_SERVICIO || "VAPORIZADO Y SECADO EN APIT"
            }],
            promedios: b.promedios || {
              ph: 14.0, desv: 1.2, blInt: 21.5, blBlanco: 39.0, qi: 7.5, qb: 15.5, tt: 1.5, tp: 2.5, tpun: 4.5, m: 0.8, triz: 1.8, condicion: "APTO"
            },
            parametrosDeterminados: b.parametrosDeterminados || {
              presionBar: 0.35, velExclusa: 6, tiempoReposoMin: 40, tempSecadoC: 80
            },
            parametrosRecomendadosIA: b.parametrosRecomendadosIA || {
              presionBar: 0.35, velExclusa: 6, tiempoReposoMin: 40, tempSecadoC: 80
            },
            observacion: b.OBSERVACIONES || "",
            estado: bEst === "OBSERVADO" ? "OBSERVADO" : "PROGRAMADO",
            updatedAt: b.updatedAt || new Date().toISOString()
          });
        }
      });

      const sinMock = list.filter(p => {
        if (isProgramacionTombstoned(p)) return false;
        const id = (p?.id || "").trim();
        if (id === "PROG-BATCH-200" || id === "PROG-BATCH-201") return false;
        const est = (p?.estado || "").toString().trim().toUpperCase();
        if (Boolean((p as any)?.liquidado) || Boolean((p as any)?.cerroCompletamente) || CLOSED_OR_LIQUIDATED_STATES.has(est)) {
          return false;
        }
        for (const k of liquidatedOrClosedKeys) {
          if (sameBatchKey(p?.batch, k) || sameBatchKey(p?.id, k)) return false;
        }
        return true;
      });
      const ordenadas = ordenarProgramacionesDeArribaHaciaAbajo(sinMock);
      setProgramaciones(ordenadas);
    } catch (err) {
      console.warn("Error cargando programaciones oficiales:", err);
    }
  }, [batches, batchLotes]);

  useEffect(() => {
    recargarProgramaciones();
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const handleRemoteProgUpdate = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        recargarProgramaciones();
      }, 100);
    };
    window.addEventListener("programaciones-oficiales-updated", handleRemoteProgUpdate);
    window.addEventListener("cloud_data_updated", handleRemoteProgUpdate);
    window.addEventListener("localdb_change", handleRemoteProgUpdate);
    window.addEventListener("batch-vaporizado-updated", handleRemoteProgUpdate);
    window.addEventListener("control_vaporizado_updated", handleRemoteProgUpdate);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      window.removeEventListener("programaciones-oficiales-updated", handleRemoteProgUpdate);
      window.removeEventListener("cloud_data_updated", handleRemoteProgUpdate);
      window.removeEventListener("localdb_change", handleRemoteProgUpdate);
      window.removeEventListener("batch-vaporizado-updated", handleRemoteProgUpdate);
      window.removeEventListener("control_vaporizado_updated", handleRemoteProgUpdate);
    };
  }, [recargarProgramaciones]);

  // Asegurar que al entrar a modo armador el campo BATCH siga correlativamente del anterior y no registre como 1
  useEffect(() => {
    if (viewMode === "armador" && !editingProgId) {
      const nextCaso = calcularSiguienteNumeroBatch(programaciones, batches);
      const casoYaExiste = (programaciones || []).some(p => (p.caso || "").trim().toLowerCase() === (casoNombre || "").trim().toLowerCase());
      
      // Si está vacío, contiene un código de vaporizado, o si estamos armando un nuevo batch desde cero y tiene valor "1" cuando ya existen otros o coincide con uno existente
      if (!casoNombre || !casoNombre.trim() || esCodigoVaporizado(casoNombre) || (filasLote.length === 0 && ((casoNombre === "1" && nextCaso !== "1") || casoYaExiste))) {
        setCasoNombre(nextCaso);
      }
    }
  }, [viewMode, editingProgId, programaciones, batches, filasLote.length]);

  const activePrioConfig = useMemo(() => {
    return priorizacionConfig || cargarConfiguracionPriorizacion();
  }, [priorizacionConfig]);

  // 1. Matriz de Priorización calculada para todos los lotes pendientes
  // (Orden: 1. Emergencia, 2. Alto, 3. Medio, 4. Bajo -> Score descendente)
  // Filtrado exclusivo con soloAptosCalidad = true según el criterio de evaluación activo
  const lotesPriorizados = useMemo(() => {
    return calcularPrioridadesLotes(lotesSincronizados, analisisSincronizados, activePrioConfig, undefined, true, true, activeEvalConfig);
  }, [lotesSincronizados, analisisSincronizados, activePrioConfig, activeEvalConfig]);

  // Mapa rápido de metadatos de priorización por ID de lote
  const prioridadMap = useMemo(() => {
    const map = new Map<string, PriorizacionLote>();
    lotesPriorizados.forEach(p => {
      const rawKey = (p.loteId || "").trim().toLowerCase();
      const normKey = (formatLoteCode(p.loteId) || "").trim().toLowerCase();
      if (rawKey) map.set(rawKey, p);
      if (normKey) map.set(normKey, p);
    });
    return map;
  }, [lotesPriorizados]);

  // Available lots strictly pending and NOT already exhausted in other active batches
  // EXCLUSIÓN ESTRICTA DE DESAPROBADOS: Solo lotes APROBADOS, OBSERVADOS y EXPERIMENTAL según criterio activo
  const lotesDisponibles = useMemo(() => {
    const lotMap = new Map<string, Lote>();
    (lotesSincronizados || []).forEach(l => {
      const rawKey = (l.LOTE_ID || "").trim().toLowerCase();
      const normKey = (formatLoteCode(l.LOTE_ID) || "").trim().toLowerCase();
      if (rawKey) lotMap.set(rawKey, l);
      if (normKey) lotMap.set(normKey, l);
    });
    const result: (Lote & { prioridadInfo?: PriorizacionLote; aptitudInfo?: any })[] = [];
    const addedKeys = new Set<string>();

    // Helper: verifica si el lote está disponible para programar
    const esDisponibleParaProgramar = (loteObj: Lote) => {
      if (!loteObj || !loteObj.LOTE_ID) return false;

      // 0. REGLA ESTRICTA DE PLANTA: Verificar saldo disponible real de sacos y peso
      const saldoInfo = calcularSaldoDisponibleLoteParaBatch(
        loteObj.LOTE_ID,
        lotesSincronizados,
        programaciones,
        batches,
        batchLotes,
        editingProgId,
        batchCorrelativo
      );

      // Si consumió el 100% de sus sacos en otros batches, ya no está disponible
      if (saldoInfo.sacosUsadosEnOtros > 0 && saldoInfo.sacosDisponibles <= 0) {
        return false;
      }

      // 1. Si el lote ya culminó su ciclo operativo al 100% y NO tiene saldo disponible
      const estadoNorm = (loteObj.ESTADO_LOTE || loteObj.ESTADO || "").trim().toUpperCase();
      if (["PROCESADO", "EVALUADO", "CERRADO", "TERMINADO", "FINALIZADO", "ARCHIVADO"].includes(estadoNorm) && saldoInfo.sacosDisponibles <= 0) {
        return false;
      }

      // Si no es lote pendiente pero tampoco tiene saldo disponible:
      if (!esLotePendiente(loteObj) && saldoInfo.sacosDisponibles <= 0) {
        return false;
      }

      // 2. EXCLUSIÓN DE LOTES DESAPROBADOS EN FUNCIÓN DE LA ESCALA OFICIAL DEL CRITERIO ACTIVO:
      // Solo deben aparecer los aprobados, observados y experimental
      const rawKey = (loteObj.LOTE_ID || "").trim().toLowerCase();
      const normKey = (formatLoteCode(loteObj.LOTE_ID) || "").trim().toLowerCase();
      const ah = (analisisSincronizados || []).find(a => {
        const aRaw = (a.LOTE_ID || "").trim().toLowerCase();
        const aNorm = (formatLoteCode(a.LOTE_ID) || "").trim().toLowerCase();
        return aRaw === rawKey || aNorm === normKey || compareLoteCodes(a.LOTE_ID, loteObj.LOTE_ID);
      });
      const apt = verificarAptitudProgramacionLote(loteObj, ah, undefined, activeEvalConfig);

      const tieneSustentoRechazado = Boolean(
        loteObj.AUTORIZACION_EXPERIMENTAL?.sustentoAprobado === false ||
        (loteObj as any).ESTADO_SUSTENTO === "RECHAZADO" ||
        estadoNorm === "DESAPROBADO" ||
        estadoNorm === "RECHAZADO"
      );

      const tieneAutorizacionExp = !tieneSustentoRechazado && Boolean(
        loteObj.ES_EXPERIMENTAL ||
        loteObj.AUTORIZACION_EXPERIMENTAL ||
        estadoNorm === "APTO EXPERIMENTAL" ||
        estadoNorm === "EXPERIMENTAL"
      );

      // Si el lote no tiene autorización experimental y resulta DESAPROBADO en la escala activa:
      if (!tieneAutorizacionExp) {
        if (estadoNorm === "RECHAZADO" || estadoNorm === "DESAPROBADO" || tieneSustentoRechazado) {
          return false;
        }
        if (!apt.esProgramable || apt.estadoMacro === "NO_APTO" || apt.label === "DESAPROBADO") {
          return false;
        }
      }

      // 3. Verificar si ya está programado en otro batch activo (solo bloquear si no le queda saldo)
      const infoBatch = obtenerInfoLoteEnBatches(
        loteObj.LOTE_ID,
        programaciones,
        batches,
        editingProgId,
        batchCorrelativo,
        null,
        editingOriginalBatchCode,
        lotesSincronizados,
        batchLotes
      );
      if (infoBatch.estaProgramado && !infoBatch.esMismoBatch && saldoInfo.sacosDisponibles <= 0) {
        return false;
      }

      return true;
    };

    const enriquecerLote = (loteObj: Lote, pInfo?: PriorizacionLote) => {
      const rawKey = (loteObj.LOTE_ID || "").trim().toLowerCase();
      const normKey = (formatLoteCode(loteObj.LOTE_ID) || "").trim().toLowerCase();
      const ah = (analisisSincronizados || []).find(a => {
        const aRaw = (a.LOTE_ID || "").trim().toLowerCase();
        const aNorm = (formatLoteCode(a.LOTE_ID) || "").trim().toLowerCase();
        return aRaw === rawKey || aNorm === normKey || compareLoteCodes(a.LOTE_ID, loteObj.LOTE_ID);
      });
      const aptitud = verificarAptitudProgramacionLote(loteObj, ah, undefined, activeEvalConfig);
      return {
        ...loteObj,
        prioridadInfo: pInfo,
        aptitudInfo: aptitud
      };
    };

    // 1. Primero incorporar los lotes priorizados en su orden estricto de prelación
    for (const p of lotesPriorizados) {
      const cleanId = (p.loteId || "").trim().toLowerCase();
      const normId = (formatLoteCode(p.loteId) || "").trim().toLowerCase();
      const loteObj = lotMap.get(cleanId) || lotMap.get(normId);
      if (loteObj && esDisponibleParaProgramar(loteObj)) {
        const canonicalKey = (formatLoteCode(loteObj.LOTE_ID) || loteObj.LOTE_ID).trim().toLowerCase();
        if (!addedKeys.has(canonicalKey)) {
          addedKeys.add(canonicalKey);
          result.push(enriquecerLote(loteObj, p));
        }
      }
    }

    // 2. Por seguridad, anexar cualquier otro lote pendiente subido que califique según la escala activa
    for (const l of lotesSincronizados || []) {
      const canonicalKey = (formatLoteCode(l.LOTE_ID) || l.LOTE_ID || "").trim().toLowerCase();
      if (canonicalKey && !addedKeys.has(canonicalKey) && esDisponibleParaProgramar(l)) {
        addedKeys.add(canonicalKey);
        const pInfo = prioridadMap.get(canonicalKey) || prioridadMap.get((l.LOTE_ID || "").trim().toLowerCase());
        result.push(enriquecerLote(l, pInfo));
      }
    }

    return result;
  }, [lotesSincronizados, lotesPriorizados, prioridadMap, programaciones, batches, batchLotes, editingProgId, batchCorrelativo, analisisSincronizados, activeEvalConfig]);

  // Conteo de lotes pendientes que están DESAPROBADOS según el criterio activo y por ende excluidos de programación
  const lotesDesaprobadosExcluidos = useMemo(() => {
    return (lotesSincronizados || []).filter((loteObj) => {
      if (!loteObj || !loteObj.LOTE_ID || !esLotePendiente(loteObj)) return false;
      const estadoNorm = (loteObj.ESTADO_LOTE || loteObj.ESTADO || "").trim().toUpperCase();
      if (["PROCESADO", "EVALUADO", "CERRADO", "TERMINADO", "FINALIZADO", "ARCHIVADO"].includes(estadoNorm)) {
        return false;
      }
      const tieneSustentoRechazado = Boolean(
        loteObj.AUTORIZACION_EXPERIMENTAL?.sustentoAprobado === false ||
        (loteObj as any).ESTADO_SUSTENTO === "RECHAZADO" ||
        estadoNorm === "DESAPROBADO" ||
        estadoNorm === "RECHAZADO"
      );
      const tieneAutorizacionExp = !tieneSustentoRechazado && Boolean(
        loteObj.ES_EXPERIMENTAL ||
        loteObj.AUTORIZACION_EXPERIMENTAL ||
        estadoNorm === "APTO EXPERIMENTAL" ||
        estadoNorm === "EXPERIMENTAL"
      );
      if (tieneAutorizacionExp) return false;

      const rawKey = (loteObj.LOTE_ID || "").trim().toLowerCase();
      const normKey = (formatLoteCode(loteObj.LOTE_ID) || "").trim().toLowerCase();
      const ah = (analisisSincronizados || []).find((a) => {
        const aRaw = (a.LOTE_ID || "").trim().toLowerCase();
        const aNorm = (formatLoteCode(a.LOTE_ID) || "").trim().toLowerCase();
        return aRaw === rawKey || aNorm === normKey || compareLoteCodes(a.LOTE_ID, loteObj.LOTE_ID);
      });
      const apt = verificarAptitudProgramacionLote(loteObj, ah, undefined, activeEvalConfig);

      return (
        estadoNorm === "RECHAZADO" ||
        estadoNorm === "DESAPROBADO" ||
        tieneSustentoRechazado ||
        !apt.esProgramable ||
        apt.estadoMacro === "NO_APTO" ||
        apt.label === "DESAPROBADO"
      );
    });
  }, [lotesSincronizados, analisisSincronizados, activeEvalConfig]);

  // Bandeja filtrada por búsqueda y por estado de calidad
  const lotesBandejaFiltrados = useMemo(() => {
    return lotesDisponibles.filter((l) => {
      // 1. Filtro por Calidad / Aptitud
      if (filtroCalidadBandeja !== "TODOS") {
        const apt = (l as any).aptitudInfo;
        const esExp = esLoteExperimental(l, apt);
        if (filtroCalidadBandeja === "APROBADO" && apt?.estadoMacro !== "APROBADO") return false;
        if (filtroCalidadBandeja === "OBSERVADO" && apt?.estadoMacro !== "OBSERVADO") return false;
        if (filtroCalidadBandeja === "EXPERIMENTAL" && !esExp) return false;
      }
      // 2. Filtro por Búsqueda (código, cliente, variedad, ubicación, zona)
      if (busquedaBandejaLotes.trim()) {
        const q = busquedaBandejaLotes.trim().toLowerCase();
        const lid = (l.LOTE_ID || "").toLowerCase();
        const cli = (l.CLIENTE || "").toLowerCase();
        const v = (l.VARIEDAD || "").toLowerCase();
        const u = (l.UBICACION || "").toLowerCase();
        const z = (l.ZONA || "").toLowerCase();
        if (!lid.includes(q) && !cli.includes(q) && !v.includes(q) && !u.includes(q) && !z.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [lotesDisponibles, filtroCalidadBandeja, busquedaBandejaLotes, esLoteExperimental]);

  const conteoCalidadBandeja = useMemo(() => {
    let aptos = 0;
    let obs = 0;
    let exp = 0;
    let expAprobados = 0;
    let expPendientes = 0;
    lotesDisponibles.forEach(l => {
      const apt = (l as any).aptitudInfo;
      const esExp = esLoteExperimental(l, apt);
      if (apt?.estadoMacro === "APROBADO") aptos++;
      else if (apt?.estadoMacro === "OBSERVADO") obs++;
      else if (esExp) {
        exp++;
        if (estaSustentoAprobado(l)) expAprobados++;
        else expPendientes++;
      }
    });
    return { aptos, obs, exp, expAprobados, expPendientes };
  }, [lotesDisponibles, esLoteExperimental, estaSustentoAprobado]);

  // Auto-save master schedule to localStorage (sin disparar bucles ni escrituras masivas en nube)
  useEffect(() => {
    guardarProgramacionesOficiales(programaciones, { syncCloud: false, emitEvent: false });
  }, [programaciones]);

  // Handle incoming lots from Matriz Completa de Priorizacion or navigation actions
  useEffect(() => {
    if (initialLoteIds && initialLoteIds.length > 0) {
      const existentes = [
        ...(programaciones || []).map(p => p.batch),
        ...(batches || []).map(b => b.CORRELATIVO || b.BATCH_ID)
      ];
      const nextV = generarSiguienteCorrelativoV(existentes);
      const nextCasoProg = calcularSiguienteNumeroBatch(programaciones, batches);

      // Caso 1: Solicitud explícita de Auto-Llenado (botón especial capacidad máxima)
      if (initialLoteIds.includes("AUTO_LLENAR")) {
        const nuevasFilas: LoteProgramacionFila[] = [];
        let pesoAcumulado = 0;
        const targetLotsToProcess = (lotesDisponibles || []).map(l => l.LOTE_ID);

        for (const loteId of targetLotsToProcess) {
          if (pesoAcumulado >= capacidadMaximaKg) break;
          const cleanId = (loteId || "").trim().toLowerCase();
          const loteObj = (lotes || []).find(l => {
            const lid = (l.LOTE_ID || (l as any).loteId || (l as any).id || "").trim().toLowerCase();
            return lid === cleanId;
          });
          if (!loteObj) continue;

          const ah = (analisisHumedos || []).find(a => (a.LOTE_ID || "").toLowerCase() === cleanId);
          const ps = (presecados || []).find(p => (p.LOTE_ID || "").toLowerCase() === cleanId);
          const defaults = extraerDatosCalidadLote(loteObj, ah, ps);

          const aptitud = verificarAptitudProgramacionLote(loteObj, ah, undefined, activeEvalConfig);
          if (!aptitud.esProgramable) continue;

          // Como referencia inicial toma el saldo disponible real descontando otros batches
          const lid = defaults.loteId || loteObj.LOTE_ID || loteId;
          const saldoInfo = calcularSaldoDisponibleLoteParaBatch(
            lid,
            lotesSincronizados,
            programaciones,
            batches,
            batchLotes,
            editingProgId,
            batchCorrelativo,
            editingOriginalBatchCode
          );
          const sacosOriginal = saldoInfo.sacosDisponibles;
          const pesoOriginal = saldoInfo.pesoDisponibleKg;
          if (sacosOriginal <= 0) continue;

          const sacProg = sacosOriginal;
          const pesoProg = pesoOriginal;
          pesoAcumulado += pesoProg;

          nuevasFilas.push({
            loteId: defaults.loteId || loteObj.LOTE_ID || loteId,
            cliente: defaults.cliente || loteObj.CLIENTE || "Cliente",
            variedad: defaults.variedad || loteObj.VARIEDAD || "TINAJONES",
            sacos: sacosOriginal,
            peso: pesoOriginal,
            sacProg,
            pesoProg,
            ph: defaults.ph || 14.0,
            desv: defaults.desv || 1.2,
            blInt: defaults.blInt || 21.5,
            blBlanco: defaults.blBlanco || 39.0,
            qi: defaults.qi || 7.5,
            qb: defaults.qb || 15.5,
            tt: defaults.tt || 1.5,
            tp: defaults.tp || 2.5,
            tpun: defaults.tpun || 4.5,
            m: defaults.m || 0.8,
            triz: defaults.triz || 1.8,
            condicion: defaults.condicion || "APTO"
          });
        }

        setEditingProgId(null);
        setCasoNombre(nextCasoProg);
        setFechaProg(new Date().toISOString().split("T")[0]);
        setTurnoProg("DIA");
        setBatchCorrelativo(nextV);
        setFilasLote(nuevasFilas);
        setSelectedLoteIdsInArmador([]);
        setObservacionProg("");
        setPresionDet(0.40);
        setVelExclDet(6);
        setTiempoReposoDet(40);
        setTempSecadoDet(80);
        setModalidadPasesDet("1_PASE");
        setPresionPase1Det(0.35);
        setPresionPase2Det(0.40);
        setTiempoReposoPase1Det(10);
        setTiempoReposoPase2Det(40);
        setVelExclPase1Det(6);
        setVelExclPase2Det(6);
        setViewMode("armador");
        setNotifMensaje(`⚡ Batch ${nextCasoProg} auto-llenado con ${nuevasFilas.length} lote(s) (${(pesoAcumulado / 1000).toFixed(1)} TN).`);
        setTimeout(() => setNotifMensaje(null), 4000);
      } else if (initialLoteIds.includes("nuevo-batch") || initialLoteIds.includes("crear-batch") || initialLoteIds.includes("armador")) {
        // Creación de Nuevo Batch -> Espacios vacíos sin lotes predeterminados
        setEditingProgId(null);
        setCasoNombre(nextCasoProg);
        setFechaProg(new Date().toISOString().split("T")[0]);
        setTurnoProg("DIA");
        setBatchCorrelativo(nextV);
        setFilasLote([]); // Espacios vacíos
        setSelectedLoteIdsInArmador([]);
        setObservacionProg("");
        setPresionDet(0.35);
        setVelExclDet(4);
        setTiempoReposoDet(60);
        setTempSecadoDet(75);
        setModalidadPasesDet("1_PASE");
        setPresionPase1Det(0.35);
        setPresionPase2Det(0.40);
        setTiempoReposoPase1Det(10);
        setTiempoReposoPase2Det(60);
        setVelExclPase1Det(4);
        setVelExclPase2Det(4);
        setViewMode("armador");
        setNotifMensaje(`✨ Armador Oficial listo para nuevo Batch ${nextCasoProg} (Espacios vacíos).`);
        setTimeout(() => setNotifMensaje(null), 3500);
      } else {
        // Caso 3: Lotes específicos seleccionados por el usuario (ordenados de arriba hacia abajo según prioridad)
        const nuevasFilas: LoteProgramacionFila[] = [];
        let pesoAcumulado = 0;
        const orderedInitialIds = [...initialLoteIds].sort((a, b) => {
          const posA = prioridadMap.get((a || "").trim().toLowerCase())?.posicion ?? 999999;
          const posB = prioridadMap.get((b || "").trim().toLowerCase())?.posicion ?? 999999;
          return posA - posB;
        });

        for (const loteId of orderedInitialIds) {
          const cleanId = (loteId || "").trim().toLowerCase();
          const loteObj = (lotes || []).find(l => {
            const lid = (l.LOTE_ID || (l as any).loteId || (l as any).id || "").trim();
            return lid.toLowerCase() === cleanId || compareLoteCodes(lid, loteId);
          });
          if (!loteObj) continue;

          const ah = (analisisHumedos || []).find(a => (a.LOTE_ID || "").toLowerCase() === cleanId || compareLoteCodes(a.LOTE_ID, loteId));
          const ps = (presecados || []).find(p => (p.LOTE_ID || "").toLowerCase() === cleanId || compareLoteCodes(p.LOTE_ID, loteId));
          const defaults = extraerDatosCalidadLote(loteObj, ah, ps);

          // Como referencia inicial toma el saldo disponible real descontando otros batches
          const lid = defaults.loteId || loteObj.LOTE_ID || loteId;
          const saldoInfo = calcularSaldoDisponibleLoteParaBatch(
            lid,
            lotesSincronizados,
            programaciones,
            batches,
            batchLotes,
            editingProgId,
            batchCorrelativo,
            editingOriginalBatchCode
          );
          if (saldoInfo.sacosUsadosEnOtros > 0 && saldoInfo.sacosDisponibles <= 0) continue;
          const sacosOriginal = saldoInfo.sacosDisponibles > 0 ? saldoInfo.sacosDisponibles : (Number(loteObj.SACOS) || 0);
          const pesoOriginal = saldoInfo.pesoDisponibleKg > 0 ? saldoInfo.pesoDisponibleKg : (Number(loteObj.PESO_KG) || sacosOriginal * 50);

          const sacProg = sacosOriginal;
          const pesoProg = pesoOriginal;
          pesoAcumulado += pesoProg;

          nuevasFilas.push({
            loteId: defaults.loteId || loteObj.LOTE_ID || loteId,
            cliente: defaults.cliente || loteObj.CLIENTE || "Cliente",
            variedad: defaults.variedad || loteObj.VARIEDAD || "TINAJONES",
            sacos: sacosOriginal,
            peso: pesoOriginal,
            sacProg,
            pesoProg,
            ph: defaults.ph || 14.0,
            desv: defaults.desv || 1.2,
            blInt: defaults.blInt || 21.5,
            blBlanco: defaults.blBlanco || 39.0,
            qi: defaults.qi || 7.5,
            qb: defaults.qb || 15.5,
            tt: defaults.tt || 1.5,
            tp: defaults.tp || 2.5,
            tpun: defaults.tpun || 4.5,
            m: defaults.m || 0.8,
            triz: defaults.triz || 1.8,
            condicion: defaults.condicion || "APTO"
          });
        }

        setEditingProgId(null);
        setCasoNombre(nextCasoProg);
        setFechaProg(new Date().toISOString().split("T")[0]);
        setTurnoProg("DIA");
        setBatchCorrelativo(nextV);
        setFilasLote(nuevasFilas);
        setSelectedLoteIdsInArmador([]);
        setObservacionProg("");
        setPresionDet(0.35);
        setVelExclDet(4);
        setTiempoReposoDet(60);
        setTempSecadoDet(75);
        setModalidadPasesDet("1_PASE");
        setPresionPase1Det(0.35);
        setPresionPase2Det(0.40);
        setTiempoReposoPase1Det(10);
        setTiempoReposoPase2Det(60);
        setVelExclPase1Det(4);
        setVelExclPase2Det(4);
        setViewMode("armador");
        setNotifMensaje(`✨ ${nuevasFilas.length} lote(s) cargado(s) al Batch ${nextCasoProg}.`);
        setTimeout(() => setNotifMensaje(null), 3500);
      }

      if (onClearInitialLotes) {
        onClearInitialLotes();
      }
    }
  }, [initialLoteIds, lotes, analisisHumedos, presecados, lotesDisponibles, programaciones]);

  // Handler expreso para pasar un Batch a Proceso en Control de Vaporizado
  const handleProcesarBatch = async (prog: ProgramacionBatchOficial | { batch: string; id?: string }) => {
    const batchCode = prog.batch || (prog as any).id || "";
    try {
      localDB.iniciarProcesoBatch(batchCode, currentUser?.nombre || "Operador");
      if (onRefreshData) onRefreshData();
    } catch (e) {
      console.warn("Error iniciando proceso en localDB", e);
    }
    if (onNavigateToVaporizado) {
      onNavigateToVaporizado(batchCode);
    }
  };

  // Calculate live weighted averages for the current builder
  const liveCalculos = useMemo(() => {
    return calcularPromediosPonderadosBatch(filasLote);
  }, [filasLote]);

  // Primary variety of current batch
  const variedadPrincipal = useMemo(() => {
    if (filasLote.length === 0) return "TINAJONES";
    const map = new Map<string, number>();
    for (const f of filasLote) {
      map.set(f.variedad, (map.get(f.variedad) || 0) + f.pesoProg);
    }
    let topVar = "TINAJONES";
    let maxP = -1;
    map.forEach((p, v) => {
      if (p > maxP) {
        maxP = p;
        topVar = v;
      }
    });
    return topVar;
  }, [filasLote]);

  // Primary client of current batch
  const clientePrincipal = useMemo(() => {
    if (filasLote.length === 0) return "Sin Cliente";
    return filasLote[0].cliente || "Sin Cliente";
  }, [filasLote]);

  // Evaluacion en tiempo real de compatibilidad, homogeneidad y desviaciones del Batch
  const evaluacionMezcla = useMemo(() => {
    return evaluarCompatibilidadBatch(filasLote, criteriosUnion);
  }, [filasLote, criteriosUnion]);

  // Lotes sugeridos semejantes del mismo cliente
  const sugerenciasLotesSemejantes = useMemo(() => {
    if (filasLote.length === 0) return [];
    return buscarLotesSemejantesMismoCliente(
      filasLote[0],
      lotesDisponibles,
      analisisHumedos,
      presecados,
      filasLote.map(f => f.loteId),
      criteriosUnion
    );
  }, [filasLote, lotesDisponibles, analisisHumedos, presecados, criteriosUnion]);

  // Variedades disponibles para filtro en selector
  const variedadesDisponiblesSelector = useMemo(() => {
    const setVar = new Set<string>();
    (lotesDisponibles || []).forEach(l => {
      if (l.VARIEDAD && l.VARIEDAD.trim()) {
        setVar.add(l.VARIEDAD.trim().toUpperCase());
      }
    });
    return Array.from(setVar).sort();
  }, [lotesDisponibles]);

  // Promedio ponderado de humedad actual de los lotes en el batch para calcular delta de humedad
  const promedioHumedadBatchActual = useMemo(() => {
    if (filasLote.length === 0) return null;
    const pesoTot = filasLote.reduce((acc, f) => acc + (f.pesoProg || 0), 0);
    if (pesoTot <= 0) return null;
    const humPond = filasLote.reduce((acc, f) => acc + ((f.ph || 14) * (f.pesoProg || 0)), 0) / pesoTot;
    return humPond;
  }, [filasLote]);

  // Lotes filtrados y ordenados para el selector de armador (Matriz Completa de Priorización)
  const lotesSelectorFiltrados = useMemo(() => {
    let list = (lotesDisponibles || []).filter(l => {
      // 1. Filtro mismo cliente
      if (soloMismoClienteFiltro && filasLote.length > 0 && clientePrincipal !== "Sin Cliente") {
        const cli = (l.CLIENTE || "").trim().toLowerCase();
        if (cli !== clientePrincipal.trim().toLowerCase()) return false;
      }
      // 2. Filtro variedad
      if (filtroVariedadSelector !== "TODAS") {
        const varLote = (l.VARIEDAD || "").trim().toUpperCase();
        if (varLote !== filtroVariedadSelector.toUpperCase()) return false;
      }
      // 3. Filtro por Nivel de Riesgo
      if (filtroRiesgoSelector !== "TODOS") {
        const pInfo = (l as any).prioridadInfo || prioridadMap.get((l.LOTE_ID || "").trim().toLowerCase());
        const nivel = pInfo?.nivelRiesgo || "BAJO";
        if (filtroRiesgoSelector === "EMERGENCIA" && !pInfo?.esEmergencia && nivel !== "EMERGENCIA") return false;
        if (filtroRiesgoSelector !== "EMERGENCIA" && nivel !== filtroRiesgoSelector) return false;
      }
      // 4. Filtro por Calidad / Aptitud
      if (filtroCalidadSelector !== "TODOS") {
        const ah = (analisisSincronizados || []).find(a => compareLoteCodes(a.LOTE_ID, l.LOTE_ID));
        const aptitud = verificarAptitudProgramacionLote(l, ah, undefined, activeEvalConfig);
        const esExp = Boolean(l.ES_EXPERIMENTAL || l.AUTORIZACION_EXPERIMENTAL);
        if (filtroCalidadSelector === "APROBADO" && aptitud.estadoMacro !== "APROBADO") return false;
        if (filtroCalidadSelector === "OBSERVADO" && aptitud.estadoMacro !== "OBSERVADO") return false;
        if (filtroCalidadSelector === "EXPERIMENTAL" && aptitud.estadoMacro !== "EXPERIMENTAL" && !esExp) return false;
        if (filtroCalidadSelector === "REQUIERE_AUTORIZACION" && (aptitud.estadoMacro === "APROBADO" || aptitud.estadoMacro === "OBSERVADO" || aptitud.estadoMacro === "EXPERIMENTAL" || esExp)) return false;
      }
      // 5. Búsqueda por texto (Lote ID, Cliente, Variedad, Ubicación)
      if (busquedaSelectorLotes.trim()) {
        const q = busquedaSelectorLotes.trim().toLowerCase();
        const lid = (l.LOTE_ID || "").toLowerCase();
        const cli = (l.CLIENTE || "").toLowerCase();
        const varLote = (l.VARIEDAD || "").toLowerCase();
        const ubi = (l.UBICACION || "").toLowerCase();
        if (!lid.includes(q) && !cli.includes(q) && !varLote.includes(q) && !ubi.includes(q)) {
          return false;
        }
      }
      return true;
    });

    if (ordenSelectorLotes === "PRIORIDAD") {
      return list; // Preserva orden estricto de prelación oficial #1, #2...
    }

    return [...list].sort((a, b) => {
      const ahA = (analisisSincronizados || []).find(x => compareLoteCodes(x.LOTE_ID, a.LOTE_ID));
      const ahB = (analisisSincronizados || []).find(x => compareLoteCodes(x.LOTE_ID, b.LOTE_ID));
      const humA = ahA?.HUMEDADES ?? a.HUM ?? a.HUMEDAD ?? 14;
      const humB = ahB?.HUMEDADES ?? b.HUM ?? b.HUMEDAD ?? 14;
      const entA = ahA?.ENTERO ?? 50;
      const entB = ahB?.ENTERO ?? 50;
      const sacosA = a.SACOS ?? 0;
      const sacosB = b.SACOS ?? 0;

      if (ordenSelectorLotes === "HUMEDAD_ASC") return humA - humB;
      if (ordenSelectorLotes === "HUMEDAD_DESC") return humB - humA;
      if (ordenSelectorLotes === "ENTERO_DESC") return entB - entA;
      if (ordenSelectorLotes === "SACOS_DESC") return sacosB - sacosA;
      return 0;
    });
  }, [lotesDisponibles, soloMismoClienteFiltro, filasLote, clientePrincipal, filtroVariedadSelector, filtroRiesgoSelector, filtroCalidadSelector, busquedaSelectorLotes, ordenSelectorLotes, analisisSincronizados, prioridadMap]);

  // Estadísticas acumuladas de los lotes seleccionados con checkboxes en la Matriz
  const statsSeleccionArmador = useMemo(() => {
    if (selectedLoteIdsInArmador.length === 0) return null;
    const lots = (lotesSincronizados || []).filter(l => selectedLoteIdsInArmador.includes(l.LOTE_ID));
    const totalSacos = lots.reduce((acc, l) => acc + (l.SACOS || 0), 0);
    const totalKg = lots.reduce((acc, l) => acc + (l.PESO_KG || (l.SACOS || 0) * 50), 0);
    const totalTn = totalKg / 1000;
    let sumHumPond = 0;
    lots.forEach(l => {
      const ah = (analisisSincronizados || []).find(a => compareLoteCodes(a.LOTE_ID, l.LOTE_ID));
      const hum = ah?.HUMEDADES ?? l.HUM ?? l.HUMEDAD ?? 14.0;
      const kg = l.PESO_KG || (l.SACOS || 0) * 50;
      sumHumPond += hum * kg;
    });
    const humProm = totalKg > 0 ? (sumHumPond / totalKg).toFixed(1) : "14.0";
    const pctCarga = Math.min(100, (totalKg / capacidadMaximaKg) * 100);
    return {
      count: lots.length,
      totalSacos,
      totalKg,
      totalTn,
      humProm,
      pctCarga
    };
  }, [selectedLoteIdsInArmador, lotesSincronizados, analisisSincronizados, capacidadMaximaKg]);

  // Handlers para selección masiva en la Matriz del Armador
  const handleToggleSelectLoteArmador = (loteId: string) => {
    setSelectedLoteIdsInArmador(prev =>
      prev.includes(loteId) ? prev.filter(id => id !== loteId) : [...prev, loteId]
    );
  };

  const handleToggleSelectAllArmador = () => {
    const lotesSeleccionables = lotesSelectorFiltrados.filter(l => {
      const yaAgregadoEnEste = filasLote.some(f => compareLoteCodes(f.loteId, l.LOTE_ID));
      const infoBatch = obtenerInfoLoteEnBatches(l.LOTE_ID, programaciones, batches, editingProgId, batchCorrelativo, null, editingOriginalBatchCode);
      const yaEnOtroBatch = infoBatch.estaProgramado && !infoBatch.esMismoBatch;
      const ah = (analisisSincronizados || []).find(a => compareLoteCodes(a.LOTE_ID, l.LOTE_ID));
      const aptitud = verificarAptitudProgramacionLote(l, ah, undefined, activeEvalConfig);
      return !yaAgregadoEnEste && !yaEnOtroBatch && aptitud.esProgramable;
    });

    if (selectedLoteIdsInArmador.length === lotesSeleccionables.length && lotesSeleccionables.length > 0) {
      setSelectedLoteIdsInArmador([]);
    } else {
      setSelectedLoteIdsInArmador(lotesSeleccionables.map(l => l.LOTE_ID));
    }
  };

  const handleCargarSeleccionadosAlBatchArmador = () => {
    if (selectedLoteIdsInArmador.length === 0) return;
    let agregadosCount = 0;
    const orderedIds = [...selectedLoteIdsInArmador].sort((a, b) => {
      const posA = prioridadMap.get((a || "").trim().toLowerCase())?.posicion ?? 999999;
      const posB = prioridadMap.get((b || "").trim().toLowerCase())?.posicion ?? 999999;
      return posA - posB;
    });
    for (const lid of orderedIds) {
      if (!filasLote.some(f => f.loteId.trim().toLowerCase() === lid.trim().toLowerCase())) {
        handleAgregarLoteAlBatch(lid);
        agregadosCount++;
      }
    }
    setSelectedLoteIdsInArmador([]);
    setNotifMensaje(`✨ ${agregadosCount} lote(s) agregados a la formulación del Batch (de arriba hacia abajo por prioridad).`);
    setTimeout(() => setNotifMensaje(null), 3500);
  };

  // Recommended parameters from IA / Rules
  const parametrosRecomendados = useMemo(() => {
    return recomendarParametrosOperativos(liveCalculos.promedios, variedadPrincipal);
  }, [liveCalculos.promedios, variedadPrincipal]);

  // Update determined parameters when recommended changes (unless user explicitly edited)
  const aplicarRecomendacionIA = () => {
    setPresionDet(parametrosRecomendados.presionBar);
    setVelExclDet(parametrosRecomendados.velExclusa);
    setTiempoReposoDet(parametrosRecomendados.tiempoReposoMin);
    setModoVaporizadoDet(parametrosRecomendados.modoVaporizado || "automático");

    setEnfriamientoTipoAireDet(parametrosRecomendados.enfriamientoTipoAire || "Con aire caliente");
    setEnfriamientoTempAireDet(parametrosRecomendados.enfriamientoTempAireC ?? 75);
    setEnfriamientoTieneReposoDet(parametrosRecomendados.enfriamientoTieneReposo ?? false);
    setEnfriamientoTiempoReposoDet(parametrosRecomendados.enfriamientoTiempoReposoMin ?? 0);

    setSecadoTempProgPerfil1Det(parametrosRecomendados.secadoTempProgPerfil1C ?? parametrosRecomendados.tempSecadoC ?? 75);
    setSecadoConfigCirculacionDet(parametrosRecomendados.secadoConfigCirculacion || "1.1/12/0.9");
    setSecadoTempMaxDet(parametrosRecomendados.secadoTempMaxC ?? 31);
    setSecadoTiempoEnfriamientoDescargaDet(parametrosRecomendados.secadoTiempoEnfriamientoDescargaMin ?? 40);
    setSecadoTipoAireDescargaDet(parametrosRecomendados.secadoTipoAireDescarga || "Con aire frío");
    setSecadoHumedadDescargaDet(parametrosRecomendados.secadoHumedadDescargaPct ?? 12.5);

    setTempSecadoDet(parametrosRecomendados.tempSecadoC);

    if (parametrosRecomendados.modalidadPases) {
      setModalidadPasesDet(parametrosRecomendados.modalidadPases);
    }
    setPresionPase1Det(parametrosRecomendados.presionPase1 ?? (parametrosRecomendados.presionBar <= 0.35 ? parametrosRecomendados.presionBar : Number((parametrosRecomendados.presionBar - 0.05).toFixed(2))));
    setPresionPase2Det(parametrosRecomendados.presionPase2 ?? parametrosRecomendados.presionBar);
    setTiempoReposoPase1Det(parametrosRecomendados.tiempoReposoPase1 ?? 10);
    setTiempoReposoPase2Det(parametrosRecomendados.tiempoReposoPase2 ?? parametrosRecomendados.tiempoReposoMin);
    setVelExclPase1Det(parametrosRecomendados.velExclusaPase1 ?? parametrosRecomendados.velExclusa);
    setVelExclPase2Det(parametrosRecomendados.velExclusaPase2 ?? parametrosRecomendados.velExclusa);

    setNotifMensaje(`⚡ Parámetros sugeridos por la IA (${parametrosRecomendados.modalidadPases || "1_PASE"}) aplicados a la determinación de trabajo.`);
    setTimeout(() => setNotifMensaje(null), 3500);
  };

  // Open builder for a brand new batch - Espacios Vacíos
  const handleIniciarNuevoBatch = () => {
    const nextCaso = calcularSiguienteNumeroBatch(programaciones, batches);

    setEditingProgId(null);
    setEditingOriginalBatchCode(null);
    setCasoNombre(nextCaso);
    setFechaProg(new Date().toISOString().split("T")[0]);
    setTurnoProg("DIA");
    setBatchCorrelativo(""); // El código de vaporizado lo ingresa manualmente el usuario
    setTipoServicioProg("VAPORIZADO Y SECADO EN APIT");
    setFilasLote([]); // Espacios vacíos: no precargar con uno predeterminado
    setSelectedLoteIdsInArmador([]);
    setObservacionProg("");
    
    // Parámetros por defecto según estándar industrial del supervisor (V-364)
    setPresionDet(0.3);
    setVelExclDet(6);
    setTiempoReposoDet(60);
    setModoVaporizadoDet("automático");

    setEnfriamientoTipoAireDet("Con aire caliente");
    setEnfriamientoTempAireDet(75);
    setEnfriamientoTieneReposoDet(false);
    setEnfriamientoTiempoReposoDet(0);

    setSecadoTempProgPerfil1Det(75);
    setSecadoConfigCirculacionDet("1.1/12/0.9");
    setSecadoTempMaxDet(31);
    setSecadoTiempoEnfriamientoDescargaDet(40);
    setSecadoTipoAireDescargaDet("Con aire frío");
    setSecadoHumedadDescargaDet(12.5);

    setTempSecadoDet(75);
    setModalidadPasesDet("1_PASE");
    setPresionPase1Det(0.3);
    setPresionPase2Det(0.3);
    setTiempoReposoPase1Det(10);
    setTiempoReposoPase2Det(60);
    setVelExclPase1Det(6);
    setVelExclPase2Det(6);
    setViewMode("armador");

    setNotifMensaje(`✨ Armador Oficial listo para nuevo Batch ${nextCaso}. Ingrese el código de vaporizado y lotes.`);
    setTimeout(() => setNotifMensaje(null), 3500);
  };

  // Add lot to current builder with interactive validations (Single client + deviation tolerances + NO REPETICIÓN)
  const handleAgregarLoteAlBatch = (loteId: string) => {
    // Al programar el primer lote de un nuevo batch, asegurar correlativo progresivo del anterior
    if (filasLote.length === 0 && !editingProgId) {
      const nextProg = calcularSiguienteNumeroBatch(programaciones, batches);
      const casoYaExiste = (programaciones || []).some(p => (p.caso || "").trim().toLowerCase() === (casoNombre || "").trim().toLowerCase());
      if (!casoNombre || !casoNombre.trim() || esCodigoVaporizado(casoNombre) || casoYaExiste || (casoNombre === "1" && nextProg !== "1")) {
        setCasoNombre(nextProg);
      }
    }

    // 0.1 REGLA ESTRICTA: NO REPETIR DENTRO DEL MISMO BATCH
    if (filasLote.some(f => f.loteId.trim().toLowerCase() === (loteId || "").trim().toLowerCase())) {
      setDialogModal({
        isOpen: true,
        tipo: "info",
        titulo: "🚫 Lote Ya Incluido en este Batch",
        mensaje: `El lote ${loteId} ya se encuentra asignado a la mezcla de este Batch. Los lotes no se pueden repetir dentro de un mismo batch.`,
        textoBotonPrincipal: "Entendido",
        onConfirmar: () => setDialogModal(null)
      });
      return;
    }

    // 0.2 REGLA ESTRICTA: SALDO DE LOTE PROCESADO PUEDE UNIRSE COMO OTRO BATCH SI ES DEL MISMO CLIENTE
    const currentMacro = batchCorrelativo ? batchCorrelativo.split("-")[0] : null;
    const saldoLote = calcularSaldoDisponibleLoteParaBatch(
      loteId,
      lotesSincronizados,
      programaciones,
      batches,
      batchLotes,
      editingProgId,
      batchCorrelativo,
      editingOriginalBatchCode
    );
    const infoEnOtros = obtenerInfoLoteEnBatches(
      loteId,
      programaciones,
      batches,
      editingProgId,
      batchCorrelativo,
      currentMacro,
      editingOriginalBatchCode,
      lotesSincronizados,
      batchLotes
    );

    // Solo bloquear si el lote ya consumió el 100% de su saldo en otros batches
    if (infoEnOtros.estaProgramado && !infoEnOtros.esMismoBatch && saldoLote.sacosDisponibles <= 0) {
      setDialogModal({
        isOpen: true,
        tipo: "error",
        titulo: "🚫 Lote Ya Programado (Sin Saldo Disponible)",
        mensaje: `El lote ${loteId} ya se encuentra comprometido al 100% en el Batch ${infoEnOtros.batchCodigo} (${infoEnOtros.caso}) y no tiene saldo remanente.`,
        detalles: [
          `Por normativa estricta de planta, los lotes sin saldo disponible NO se pueden repetir en distintos batches ni programar por duplicado.`,
          `Fecha de programación original: ${infoEnOtros.fecha || "No especificada"}`
        ],
        textoBotonPrincipal: "Entendido",
        onConfirmar: () => setDialogModal(null)
      });
      return;
    }

    const cleanId = (loteId || "").trim().toLowerCase();
    const loteObj = lotesSincronizados.find(l => {
      const lid = (l.LOTE_ID || (l as any).loteId || (l as any).id || "").trim();
      return lid.toLowerCase() === cleanId || compareLoteCodes(lid, loteId);
    }) || {
      LOTE_ID: loteId,
      CLIENTE: "MOLINO DON JULIO S.A.C.",
      VARIEDAD: "TINAJONES",
      SACOS: 320,
      PESO_KG: 16000,
      HUM: 14.0
    } as any;

    const ah = analisisSincronizados.find(a => (a.LOTE_ID || "").toLowerCase() === cleanId || compareLoteCodes(a.LOTE_ID, loteId));
    const ps = presecados.find(p => (p.LOTE_ID || "").toLowerCase() === cleanId || compareLoteCodes(p.LOTE_ID, loteId));
    const defaults = extraerDatosCalidadLote(loteObj, ah, ps);
    const clienteLote = defaults.cliente || loteObj.CLIENTE || "Cliente";

    // 0. REGLA DE CALIDAD: Lotes aprobados, observados, experimentales o autorización guiada
    const aptitud = verificarAptitudProgramacionLote(loteObj, ah, undefined, activeEvalConfig);
    const esExpAutorizado = Boolean(
      loteObj.ES_EXPERIMENTAL ||
      loteObj.AUTORIZACION_EXPERIMENTAL ||
      (loteObj.ESTADO_LOTE || "").toUpperCase() === "EXPERIMENTAL" ||
      (loteObj.ESTADO_LOTE || "").toUpperCase() === "APTO EXPERIMENTAL"
    );

    // REGLA ESTRICTA DE SUSTENTO EN LOTES EXPERIMENTALES:
    // Antes de programar o agregar al batch, el sustento técnico debe estar verificado y aprobado
    if (esExpAutorizado && !estaSustentoAprobado(loteObj)) {
      handleAbrirModalSustento(loteObj, "aprobar");
      setNotifMensaje(`⚠️ El lote experimental ${loteId} requiere que su sustento sea revisado y aprobado antes de ser programado.`);
      setTimeout(() => setNotifMensaje(null), 4500);
      return;
    }

    if (!aptitud.esProgramable && !esExpAutorizado) {
      handleAbrirModalSustento(loteObj, "aprobar");
      return;
    }

    // 1. REGLA ESTRICTA DE UN SOLO CLIENTE
    if (filasLote.length > 0 && criteriosUnion.exigirMismoCliente) {
      const cliBatch = clientePrincipal.trim().toLowerCase();
      const cliNuevo = clienteLote.trim().toLowerCase();

      if (cliBatch !== "sin cliente" && cliNuevo !== cliBatch) {
        setDialogModal({
          isOpen: true,
          tipo: "error",
          titulo: "Incompatibilidad de Cliente",
          mensaje: `Todos los lotes de un Batch deben pertenecer a UN SOLO CLIENTE.`,
          detalles: [
            `Cliente asignado al Batch: "${clientePrincipal}"`,
            `Cliente del lote seleccionado (${loteId}): "${clienteLote}"`
          ],
          textoBotonPrincipal: "Entendido",
          onConfirmar: () => setDialogModal(null)
        });
        return;
      }
    }

    // 1.1 REGLA DE MISMA VARIEDAD (Salvo que esté catalogada como MEZCLA)
    if (filasLote.length > 0 && criteriosUnion.exigirMismaVariedad) {
      const varBatch = (variedadPrincipal || "").trim().toLowerCase();
      const varNuevo = (defaults.variedad || loteObj.VARIEDAD || "").trim().toLowerCase();
      const esMezclaBatch = varBatch.includes("mezcla") || varBatch.includes("mix");
      const esMezclaNuevo = varNuevo.includes("mezcla") || varNuevo.includes("mix");

      if (varBatch && varNuevo && varBatch !== varNuevo && !esMezclaBatch && !esMezclaNuevo) {
        setDialogModal({
          isOpen: true,
          tipo: "warning",
          titulo: "Incompatibilidad de Variedad",
          mensaje: `No se permite mezclar variedades distintas en un mismo Batch salvo que la variedad esté descrita como MEZCLA.`,
          detalles: [
            `Variedad predominante del Batch: "${variedadPrincipal}"`,
            `Variedad del lote seleccionado (${loteId}): "${defaults.variedad || loteObj.VARIEDAD}"`
          ],
          textoBotonPrincipal: "Marcar como MEZCLA y Agregar",
          textoBotonSecundario: "Cancelar",
          onConfirmar: () => {
            setDialogModal(null);
            insertarFilaLote(loteId, loteObj, ah, ps, defaults, clienteLote, "MEZCLA");
          },
          onSecundario: () => setDialogModal(null)
        });
        return;
      }
    }

    // 2. VALIDACIÓN DE DESVIACIONES CON RESPECTO AL PROMEDIO
    if (filasLote.length > 0) {
      const evalCandidato = evaluarCandidatoParaBatch(loteObj, ah, ps, filasLote, criteriosUnion);
      if (!evalCandidato.esApto && evalCandidato.parametrosCriticosExcedidos.length > 0) {
        setDialogModal({
          isOpen: true,
          tipo: "confirm-deviation",
          titulo: "⚠️ Alerta de Tolerancia de Mezcla",
          mensaje: `Al unir el lote ${loteId} (${clienteLote}), se superan los límites permitidos de desviación respecto al promedio del batch:`,
          detalles: evalCandidato.parametrosCriticosExcedidos,
          textoBotonPrincipal: "Agregar Bajo Aprobación Técnica",
          textoBotonSecundario: "Cancelar",
          onConfirmar: () => {
            setDialogModal(null);
            insertarFilaLote(loteId, loteObj, ah, ps, defaults, clienteLote);
          },
          onSecundario: () => setDialogModal(null)
        });
        return;
      }
    }

    insertarFilaLote(loteId, loteObj, ah, ps, defaults, clienteLote);
  };

  const insertarFilaLote = (
    loteId: string, 
    loteObj: Lote, 
    ah?: AnalisisHumedo, 
    ps?: Presecado, 
    defaults?: any, 
    clienteLote?: string,
    variedadOverride?: string
  ) => {
    // Como referencia inicial toma el saldo disponible real descontando otros batches
    const cleanLoteId = defaults?.loteId || loteId;
    const saldoInfo = calcularSaldoDisponibleLoteParaBatch(
      cleanLoteId,
      lotesSincronizados,
      programaciones,
      batches,
      batchLotes,
      editingProgId,
      batchCorrelativo,
      editingOriginalBatchCode
    );
    const sacosDisponibles = (saldoInfo.sacosUsadosEnOtros > 0 || saldoInfo.sacosDisponibles > 0)
      ? saldoInfo.sacosDisponibles
      : (Number(loteObj?.SACOS) || 0);
    const pesoDisponibleKg = (saldoInfo.pesoUsadoEnOtros > 0 || saldoInfo.pesoDisponibleKg > 0)
      ? saldoInfo.pesoDisponibleKg
      : (Number(loteObj?.PESO_KG) || sacosDisponibles * 50);

    const sacosOriginal = sacosDisponibles;
    const pesoOriginal = pesoDisponibleKg;

    const sacProg = defaults?.sacProg !== undefined && sacosDisponibles > 0
      ? Math.min(Number(defaults.sacProg), sacosDisponibles)
      : sacosDisponibles;
    const pesoProg = defaults?.pesoProg !== undefined && pesoDisponibleKg > 0
      ? Math.min(Number(defaults.pesoProg), pesoDisponibleKg)
      : pesoDisponibleKg;

    const nuevaFila: LoteProgramacionFila = {
      loteId: defaults?.loteId || loteId,
      cliente: clienteLote || defaults?.cliente || "Cliente",
      variedad: variedadOverride || defaults?.variedad || "TINAJONES",
      tipoServicio: tipoServicioProg,
      sacos: sacosOriginal,
      peso: pesoOriginal,
      sacProg,
      pesoProg,
      ph: defaults?.ph || 14.0,
      desv: defaults?.desv || 1.2,
      blInt: defaults?.blInt || 21.5,
      blBlanco: defaults?.blBlanco || 39.0,
      qi: defaults?.qi || 7.5,
      qb: defaults?.qb || 15.5,
      tt: defaults?.tt || 1.5,
      tp: defaults?.tp || 2.5,
      tpun: defaults?.tpun || 4.5,
      m: defaults?.m || 0.8,
      triz: defaults?.triz || 1.8,
      condicion: defaults?.condicion || "APTO"
    };

    setFilasLote(prev => [...prev, nuevaFila]);
  };

  // Remove lot from builder
  const handleQuitarFilaLote = (loteId: string) => {
    setFilasLote(prev => prev.filter(f => f.loteId !== loteId));
  };

  // Update lot row values in builder with strict validation: sacProg <= saldoDisponibleSacos, pesoProg <= saldoDisponibleKg
  const handleActualizarFilaLote = (loteId: string, updates: Partial<LoteProgramacionFila>) => {
    setFilasLote(prev => prev.map(f => {
      if (f.loteId === loteId || compareLoteCodes(f.loteId, loteId)) {
        const next = { ...f, ...updates };
        const saldoInfo = calcularSaldoDisponibleLoteParaBatch(
          f.loteId,
          lotesSincronizados,
          programaciones,
          batches,
          batchLotes,
          editingProgId,
          batchCorrelativo,
          editingOriginalBatchCode
        );

        const maxSacos = (saldoInfo.sacosUsadosEnOtros > 0 || saldoInfo.sacosDisponibles > 0)
          ? saldoInfo.sacosDisponibles
          : (saldoInfo.originalSacos || 99999);
        const maxPeso = (saldoInfo.pesoUsadoEnOtros > 0 || saldoInfo.pesoDisponibleKg > 0)
          ? saldoInfo.pesoDisponibleKg
          : (saldoInfo.originalPesoKg || (maxSacos * 50));
        const tieneLimiteSacos = maxSacos > 0 && (saldoInfo.originalSacos > 0 || saldoInfo.sacosUsadosEnOtros > 0);

        if (updates.sacProg !== undefined && updates.pesoProg === undefined) {
          let sVal = Math.max(0, updates.sacProg);
          if (tieneLimiteSacos && sVal > maxSacos) {
            sVal = maxSacos;
            const detalleStr = saldoInfo.detalleUso.length > 0
              ? ` (ya se registraron ${saldoInfo.detalleUso.map(u => `${u.sacos} en ${u.batch}`).join(", ")})`
              : "";
            setNotifMensaje(`⚠️ Solo quedan ${maxSacos} sacos disponibles para el lote ${f.loteId}${detalleStr}. No se puede colocar ${updates.sacProg} sacos.`);
            setTimeout(() => setNotifMensaje(null), 5000);
          }
          next.sacProg = sVal;
          const ratio = (f.peso > 0 && f.sacos > 0) ? (f.peso / f.sacos) : 50;
          next.pesoProg = Math.round(sVal * ratio);
        } else if (updates.pesoProg !== undefined && updates.sacProg === undefined) {
          let pVal = Math.max(0, updates.pesoProg);
          if (tieneLimiteSacos && maxPeso > 0 && pVal > (maxPeso + 1.0)) {
            pVal = maxPeso;
            const detalleStr = saldoInfo.detalleUso.length > 0
              ? ` (ya se registraron ${saldoInfo.detalleUso.map(u => `${u.sacos} en ${u.batch}`).join(", ")})`
              : "";
            setNotifMensaje(`⚠️ El peso programado (${updates.pesoProg.toLocaleString()} kg) excede el saldo disponible de ${maxPeso.toLocaleString()} kg para el lote ${f.loteId}${detalleStr}.`);
            setTimeout(() => setNotifMensaje(null), 5000);
          }
          next.pesoProg = pVal;
          const ratio = (f.peso > 0 && f.sacos > 0) ? (f.peso / f.sacos) : 50;
          next.sacProg = Math.round(pVal / ratio);
        }
        return next;
      }
      return f;
    }));
  };

  // Auto-fill batch to exactly 35,000 kg with matching lots in priority order without exceeding ingress limits
  const handleAutoLlenar35TN = () => {
    if (lotesDisponibles.length === 0) {
      setNotifMensaje("No hay lotes disponibles en el sistema.");
      setTimeout(() => setNotifMensaje(null), 3000);
      return;
    }

    let clienteObjetivo = filasLote.length > 0 && clientePrincipal !== "Sin Cliente" 
      ? clientePrincipal 
      : (lotesDisponibles[0].CLIENTE || "MOLINO DON JULIO S.A.C.");

    let lotesCandidatos = lotesDisponibles.filter(l => {
      const cli = (l.CLIENTE || "").trim().toLowerCase();
      const ah = analisisHumedos.find(a => compareLoteCodes(a.LOTE_ID, l.LOTE_ID));
      const aptitud = verificarAptitudProgramacionLote(l, ah, undefined, activeEvalConfig);
      const esExp = Boolean(l.ES_EXPERIMENTAL || l.AUTORIZACION_EXPERIMENTAL);
      const batchInfo = obtenerInfoLoteEnBatches(l.LOTE_ID, programaciones, batches, editingProgId, batchCorrelativo, null, editingOriginalBatchCode);

      return (
        (aptitud.esProgramable || esExp) &&
        cli === clienteObjetivo.trim().toLowerCase() &&
        !filasLote.some(f => compareLoteCodes(f.loteId, l.LOTE_ID)) &&
        (!batchInfo.estaProgramado || batchInfo.esMismoBatch)
      );
    });

    if (lotesCandidatos.length === 0 && filasLote.length === 0) {
      // Find first client with available lots in priority order
      const primerLote = lotesDisponibles.find(l => {
        const ah = analisisHumedos.find(a => compareLoteCodes(a.LOTE_ID, l.LOTE_ID));
        const aptitud = verificarAptitudProgramacionLote(l, ah, undefined, activeEvalConfig);
        const esExp = Boolean(l.ES_EXPERIMENTAL || l.AUTORIZACION_EXPERIMENTAL);
        const batchInfo = obtenerInfoLoteEnBatches(l.LOTE_ID, programaciones, batches, editingProgId, batchCorrelativo, null, editingOriginalBatchCode);
        return (
          (aptitud.esProgramable || esExp) &&
          !filasLote.some(f => compareLoteCodes(f.loteId, l.LOTE_ID)) &&
          (!batchInfo.estaProgramado || batchInfo.esMismoBatch)
        );
      });

      if (primerLote) {
        clienteObjetivo = primerLote.CLIENTE || "MOLINO DON JULIO S.A.C.";
        lotesCandidatos = lotesDisponibles.filter(l => {
          const cli = (l.CLIENTE || "").trim().toLowerCase();
          const ah = analisisHumedos.find(a => compareLoteCodes(a.LOTE_ID, l.LOTE_ID));
          const aptitud = verificarAptitudProgramacionLote(l, ah, undefined, activeEvalConfig);
          const esExp = Boolean(l.ES_EXPERIMENTAL || l.AUTORIZACION_EXPERIMENTAL);
          const batchInfo = obtenerInfoLoteEnBatches(l.LOTE_ID, programaciones, batches, editingProgId, batchCorrelativo, null, editingOriginalBatchCode);
          return (
            (aptitud.esProgramable || esExp) &&
            cli === clienteObjetivo.trim().toLowerCase() &&
            !filasLote.some(f => compareLoteCodes(f.loteId, l.LOTE_ID)) &&
            (!batchInfo.estaProgramado || batchInfo.esMismoBatch)
          );
        });
      }
    }

    if (lotesCandidatos.length === 0) {
      setNotifMensaje(`No se encontraron lotes adicionales disponibles para el cliente ${clienteObjetivo}.`);
      setTimeout(() => setNotifMensaje(null), 3000);
      return;
    }

    let pesoAcumulado = filasLote.reduce((s, f) => s + f.pesoProg, 0);
    const nuevasFilas: LoteProgramacionFila[] = [...filasLote];

    for (const loteObj of lotesCandidatos) {
      if (pesoAcumulado >= capacidadMaximaKg) break;
      const ah = analisisHumedos.find(a => a.LOTE_ID === loteObj.LOTE_ID);
      const ps = presecados.find(p => p.LOTE_ID === loteObj.LOTE_ID);
      const defaults = extraerDatosCalidadLote(loteObj, ah, ps);

      const saldoInfo = calcularSaldoDisponibleLoteParaBatch(
        loteObj.LOTE_ID,
        lotesSincronizados,
        programaciones,
        batches,
        batchLotes,
        editingProgId,
        batchCorrelativo,
        editingOriginalBatchCode
      );
      const sacosOriginal = (saldoInfo.sacosUsadosEnOtros > 0 || saldoInfo.sacosDisponibles > 0)
        ? saldoInfo.sacosDisponibles
        : (Number(loteObj.SACOS) || 0);
      const pesoOriginal = (saldoInfo.pesoUsadoEnOtros > 0 || saldoInfo.pesoDisponibleKg > 0)
        ? saldoInfo.pesoDisponibleKg
        : (Number(loteObj.PESO_KG) || sacosOriginal * 50);

      if (sacosOriginal <= 0 || pesoOriginal <= 0) continue;

      const espacioDisponible = Math.max(0, capacidadMaximaKg - pesoAcumulado);

      // Nunca exceder los sacos o peso de ingreso del lote
      const pesoProg = Math.min(pesoOriginal, espacioDisponible > 0 ? espacioDisponible : pesoOriginal);
      const sacProg = Math.min(Math.round(pesoProg / (pesoOriginal / sacosOriginal || 50)), sacosOriginal);
      pesoAcumulado += pesoProg;

      nuevasFilas.push({
        loteId: defaults.loteId || loteObj.LOTE_ID,
        cliente: defaults.cliente || loteObj.CLIENTE || clienteObjetivo,
        variedad: defaults.variedad || loteObj.VARIEDAD || "TINAJONES",
        sacos: sacosOriginal,
        peso: pesoOriginal,
        sacProg,
        pesoProg,
        ph: defaults.ph || 14.0,
        desv: defaults.desv || 1.2,
        blInt: defaults.blInt || 21.5,
        blBlanco: defaults.blBlanco || 39.0,
        qi: defaults.qi || 7.5,
        qb: defaults.qb || 15.5,
        tt: defaults.tt || 1.5,
        tp: defaults.tp || 2.5,
        tpun: defaults.tpun || 4.5,
        m: defaults.m || 0.8,
        triz: defaults.triz || 1.8,
        condicion: defaults.condicion || "APTO"
      });
    }

    // Adjust rows to hit capacidadMaximaKg if needed, without ever exceeding lot capacity
    if (nuevasFilas.length > 0) {
      let totalActual = nuevasFilas.reduce((s, f) => s + f.pesoProg, 0);
      for (const fila of nuevasFilas) {
        if (totalActual >= capacidadMaximaKg) break;
        const margenPeso = Math.max(0, fila.peso - fila.pesoProg);
        if (margenPeso > 0) {
          const incremento = Math.min(margenPeso, capacidadMaximaKg - totalActual);
          fila.pesoProg += incremento;
          const ratio = (fila.peso > 0 && fila.sacos > 0) ? (fila.peso / fila.sacos) : 50;
          fila.sacProg = Math.min(Math.round(fila.pesoProg / ratio), fila.sacos);
          totalActual += incremento;
        }
      }
    }

    setFilasLote(nuevasFilas);
    setNotifMensaje(`✅ Batch auto-completado con ${nuevasFilas.length} lote(s) para un total de ${nuevasFilas.reduce((s, f) => s + f.pesoProg, 0).toLocaleString()} kg.`);
    setTimeout(() => setNotifMensaje(null), 4000);
  };

  // Reset lots to ANALIZADO state for continuous testing
  const handleResetLotesPruebas = async () => {
    try {
      localDB.bulkUpdateLotesStatus(lotes.map(l => l.LOTE_ID), "ANALIZADO");
      setNotifMensaje("🔄 Todos los lotes han sido restablecidos a estado ANALIZADO (Disponibles).");
      if (onRefreshData) onRefreshData();
    } catch (e) {
      console.warn("Error restableciendo lotes:", e);
    }
  };

  // Save batch programming into master list and transition lots to EN PROCESO
  const handleGuardarProgramacion = async (
    permitirDesviacionForzadaArg?: boolean | any,
    filasOverride?: LoteProgramacionFila[]
  ) => {
    const forzar = typeof permitirDesviacionForzadaArg === "boolean" ? permitirDesviacionForzadaArg : false;
    const activeFilas = Array.isArray(filasOverride) ? filasOverride : filasLote;

    if (activeFilas.length === 0) {
      setDialogModal({
        isOpen: true,
        tipo: "warning",
        titulo: "Batch Vacío",
        mensaje: "Debe incluir al menos 1 lote en la mezcla para programar el Batch.",
        textoBotonPrincipal: "Entendido",
        onConfirmar: () => setDialogModal(null)
      });
      return;
    }

    if (!batchCorrelativo || !batchCorrelativo.trim()) {
      setDialogModal({
        isOpen: true,
        tipo: "warning",
        titulo: "Código de Vaporizado Requerido",
        mensaje: "Por favor ingrese el Código de Vaporizado para este Batch antes de guardar.",
        textoBotonPrincipal: "Entendido",
        onConfirmar: () => setDialogModal(null)
      });
      return;
    }

    // 0. REGLA ESTRICTA: LOS LOTES NO SE PUEDEN REPETIR
    // 0.1 Duplicados en este mismo batch
    const lotesEnBatch = activeFilas.map(f => (f.loteId || "").trim().toLowerCase());
    const duplicados = lotesEnBatch.filter((id, idx) => lotesEnBatch.indexOf(id) !== idx);
    if (duplicados.length > 0) {
      setDialogModal({
        isOpen: true,
        tipo: "error",
        titulo: "🚫 Lotes Repetidos en el Batch",
        mensaje: `No se permite repetir lotes dentro de la misma mezcla. Se detectaron registros duplicados para el lote: ${Array.from(new Set(duplicados)).join(", ")}.`,
        textoBotonPrincipal: "Entendido",
        onConfirmar: () => setDialogModal(null)
      });
      return;
    }

    // 0.2 Asignados previamente a otros batches
    const currentMacro = batchCorrelativo ? batchCorrelativo.split("-")[0] : null;
    const lotesEnOtrosBatches: string[] = [];
    for (const f of activeFilas) {
      const info = obtenerInfoLoteEnBatches(
        f.loteId,
        programaciones,
        batches,
        editingProgId,
        batchCorrelativo,
        currentMacro,
        editingOriginalBatchCode,
        lotesSincronizados,
        batchLotes
      );
      if (info.estaProgramado && !info.esMismoBatch) {
        lotesEnOtrosBatches.push(`• Lote ${f.loteId}: asignado a Batch ${info.batchCodigo} (${info.caso})`);
      }
    }
    if (lotesEnOtrosBatches.length > 0) {
      setDialogModal({
        isOpen: true,
        tipo: "error",
        titulo: "🚫 Lotes Ya Programados (No se pueden repetir)",
        mensaje: `Los siguientes lotes ya se encuentran asignados a otros batches activos y no se pueden repetir:`,
        detalles: lotesEnOtrosBatches,
        textoBotonPrincipal: "Entendido",
        onConfirmar: () => setDialogModal(null)
      });
      return;
    }

    // Evaluar mezcla sobre las filas activas (permite filasOverride sin cierres obsoletos)
    const activeEvaluacion = filasOverride
      ? evaluarCompatibilidadBatch(filasOverride, criteriosUnion)
      : evaluacionMezcla;

    // 1. Validar regla de Un Solo Cliente
    if (!activeEvaluacion.mismoCliente) {
      const clientesEncontrados = Array.from(new Set(activeFilas.map(f => f.cliente)));
      setDialogModal({
        isOpen: true,
        tipo: "error",
        titulo: "Incompatibilidad de Clientes",
        mensaje: `Todos los lotes del batch deben pertenecer al mismo cliente. Se detectaron ${clientesEncontrados.length} clientes distintos.`,
        detalles: clientesEncontrados.map(c => `• Cliente: ${c}`),
        textoBotonPrincipal: `Dejar Solo Lotes de ${clientePrincipal}`,
        textoBotonSecundario: "Cancelar",
        onConfirmar: () => {
          setFilasLote(prev => prev.filter(f => f.cliente.trim().toLowerCase() === clientePrincipal.trim().toLowerCase()));
          setDialogModal(null);
        },
        onSecundario: () => setDialogModal(null)
      });
      return;
    }

    // 2. Validar regla de Misma Variedad (Salvo que esté explícitamente catalogada como MEZCLA)
    if (!activeEvaluacion.variedadValida) {
      const variedades: string[] = Array.from(new Set(activeFilas.map(f => (f.variedad || "").trim())));
      setDialogModal({
        isOpen: true,
        tipo: "warning",
        titulo: "Incompatibilidad de Variedades",
        mensaje: `No se permite mezclar variedades distintas (${variedades.join(", ")}), a menos que la variedad esté explícitamente marcada como MEZCLA.`,
        detalles: [
          `Variedades detectadas: ${variedades.join(", ")}`,
          `Para permitir la unión, se puede catalogar la variedad de este batch como "MEZCLA".`
        ],
        textoBotonPrincipal: "Marcar como MEZCLA y Guardar",
        textoBotonSecundario: "Cancelar",
        onConfirmar: () => {
          const updatedMezclaFilas = activeFilas.map(f => ({ ...f, variedad: "MEZCLA" }));
          setFilasLote(updatedMezclaFilas);
          setDialogModal(null);
          handleGuardarProgramacion(forzar, updatedMezclaFilas);
        },
        onSecundario: () => setDialogModal(null)
      });
      return;
    }

    // 3. Validar Uniformidad de Parámetros según Desviaciones Permitidas
    if (!forzar && (activeEvaluacion.bloqueadoPorDesviaciones || activeEvaluacion.resumenParametros.some(r => !r.cumple))) {
      const paramsIncumplidos = activeEvaluacion.resumenParametros
        .filter(r => !r.cumple)
        .map(r => `${r.label}: Desv. = ${r.maxDesviacion}${r.unidad} (Tolerancia: ±${r.tolerancia}${r.unidad}) - Promedio: ${r.promedio}${r.unidad}`);

      setDialogModal({
        isOpen: true,
        tipo: "confirm-deviation",
        titulo: "⚠️ Aprobación de Desviaciones de Planta",
        mensaje: "Los siguientes parámetros superan las tolerancias estándar de homogeneidad con respecto al promedio del batch:",
        detalles: paramsIncumplidos,
        textoBotonPrincipal: "⚡ Guardar con Aprobación Técnica (Estado OBSERVADO)",
        textoBotonSecundario: "Cancelar y Ajustar",
        onConfirmar: () => {
          setDialogModal(null);
          handleGuardarProgramacion(true, filasOverride);
        },
        onSecundario: () => setDialogModal(null)
      });
      return;
    }

    // REGLA CRÍTICA DE PLANTA: Los sacos programados no pueden exceder los sacos disponibles (saldo restante)
    const validacionSacos = validarSacosYPesoLotesProgramacion(
      activeFilas,
      lotesSincronizados,
      programaciones,
      batches,
      batchLotes,
      editingProgId,
      batchCorrelativo,
      editingOriginalBatchCode
    );
    if (!validacionSacos.valido) {
      setNotifMensaje(`🚫 ${validacionSacos.errores[0].mensaje}`);
      setTimeout(() => setNotifMensaje(null), 6000);
      setDialogModal({
        isOpen: true,
        tipo: "error",
        titulo: "🚫 Exceso de Sacos o Peso Programado",
        mensaje: validacionSacos.errores[0].mensaje,
        detalles: validacionSacos.errores.map(e => `• ${e.mensaje}`),
        textoBotonPrincipal: "Entendido",
        onConfirmar: () => setDialogModal(null)
      });
      return;
    }

    const activeCalculos = filasOverride
      ? calcularPromediosPonderadosBatch(filasOverride)
      : liveCalculos;
    const { totalSacosProg, pesoTotalKg, promedios } = activeCalculos;
    const activeVariedadPrincipal = filasOverride
      ? "MEZCLA"
      : variedadPrincipal;

    if (!forzar && pesoTotalKg > capacidadExcepcionalKg) {
      setDialogModal({
        isOpen: true,
        tipo: "confirm-weight",
        titulo: "Carga Superior a Capacidad Máxima Excepcional",
        mensaje: `El peso total (${pesoTotalKg.toLocaleString()} kg) excede la capacidad máxima excepcional de la planta (${capacidadExcepcionalKg.toLocaleString()} kg). La capacidad nominal estándar es de ${capacidadMaximaKg.toLocaleString()} kg. ¿Desea forzar el guardado como carga fuera de rango operativo?`,
        textoBotonPrincipal: "Sí, Guardar como Excepcional",
        textoBotonSecundario: "Cancelar y Ajustar",
        onConfirmar: () => {
          setDialogModal(null);
          handleGuardarProgramacion(true, filasOverride);
        },
        onSecundario: () => setDialogModal(null)
      });
      return;
    }

    if (!forzar && pesoTotalKg < capacidadMinimaKg && pesoTotalKg > 0) {
      setDialogModal({
        isOpen: true,
        tipo: "confirm-weight",
        titulo: "Carga Inferior al Mínimo Operativo",
        mensaje: `El peso total (${pesoTotalKg.toLocaleString()} kg) es menor a la capacidad mínima operativa de secado (${capacidadMinimaKg.toLocaleString()} kg). ¿Desea guardar el batch con carga reducida?`,
        textoBotonPrincipal: "Sí, Guardar Carga Reducida",
        textoBotonSecundario: "Cancelar y Ajustar",
        onConfirmar: () => {
          setDialogModal(null);
          handleGuardarProgramacion(true, filasOverride);
        },
        onSecundario: () => setDialogModal(null)
      });
      return;
    }

    setIsSaving(true);
    const nowIso = new Date().toISOString();

    const progObj: ProgramacionBatchOficial = {
      id: editingProgId || `PROG-BATCH-${Date.now()}`,
      originalBatch: editingOriginalBatchCode || undefined,
      originalId: editingProgId || undefined,
      caso: (() => {
        const num = extraerNumeroBatch(casoNombre);
        if (num !== null) return String(num);
        if (casoNombre && !esCodigoVaporizado(casoNombre)) {
          const clean = casoNombre.replace(/\(?PARTE\s*\d+\)?/gi, "").trim();
          if (clean) return clean;
        }
        return calcularSiguienteNumeroBatch(programaciones, batches);
      })(),
      fecha: fechaProg,
      turno: turnoProg,
      batch: batchCorrelativo.trim().toUpperCase(),
      tipoServicio: tipoServicioProg,
      filasLote: activeFilas.map(f => ({ ...f, tipoServicio: f.tipoServicio || tipoServicioProg })),
      clientePrincipal,
      variedadPrincipal: activeVariedadPrincipal,
      totalSacosProg,
      pesoTotalKg,
      promedios,
      parametrosRecomendadosIA: { ...parametrosRecomendados },
      parametrosDeterminados: {
        // 1. ETAPA DE VAPORIZADO
        presionBar: modalidadPasesDet === "2_PASES" ? presionPase2Det : presionDet,
        velExclusa: modalidadPasesDet === "2_PASES" ? velExclPase2Det : velExclDet,
        tiempoReposoMin: modalidadPasesDet === "2_PASES" ? tiempoReposoPase2Det : tiempoReposoDet,
        modoVaporizado: modoVaporizadoDet,

        // 2. ETAPA DE ENFRIAMIENTO
        enfriamientoTipoAire: enfriamientoTipoAireDet,
        enfriamientoTempAireC: enfriamientoTempAireDet,
        enfriamientoTieneReposo: enfriamientoTieneReposoDet,
        enfriamientoTiempoReposoMin: enfriamientoTieneReposoDet ? enfriamientoTiempoReposoDet : 0,

        // 3. ETAPA DE SECADO
        secadoTempProgPerfil1C: secadoTempProgPerfil1Det,
        secadoConfigCirculacion: secadoConfigCirculacionDet,
        secadoTempMaxC: secadoTempMaxDet,
        secadoTiempoEnfriamientoDescargaMin: secadoTiempoEnfriamientoDescargaDet,
        secadoTipoAireDescarga: secadoTipoAireDescargaDet,
        secadoHumedadDescargaPct: secadoHumedadDescargaDet,

        // Compatibilidad hacia atrás y 2 pases
        tempSecadoC: secadoTempProgPerfil1Det || tempSecadoDet,
        modalidadPases: modalidadPasesDet,
        presionPase1: presionPase1Det,
        presionPase2: presionPase2Det,
        tiempoReposoPase1: tiempoReposoPase1Det,
        tiempoReposoPase2: tiempoReposoPase2Det,
        velExclusaPase1: velExclPase1Det,
        velExclusaPase2: velExclPase2Det
      },
      observacion: editingProgId ? observacionProg : (observacionProg || (promedios.ph < 14.5 ? "LOTE CN HUMEDAD BAJA" : "")),
      estado: forzar ? "OBSERVADO" : "PROGRAMADO",
      updatedAt: nowIso
    };

    const loteIdsProg = activeFilas.map(f => f.loteId);

    try {
      // Si se editó el código correlativo de un batch existente, limpiar el registro previo antes de guardar el nuevo
      if (editingOriginalBatchCode && editingOriginalBatchCode !== progObj.batch) {
        try {
          addDeletedProgramacionTombstone(editingOriginalBatchCode);
          localDB.deleteBatch(editingOriginalBatchCode, currentUser?.nombre || "Operador", true);
          cloudSyncService.deleteBatchFromCloud(editingOriginalBatchCode).catch(() => {});
          cloudSyncService.deleteProgramacionFromCloud(editingOriginalBatchCode).catch(() => {});
        } catch {
          // ignore
        }
      }

      // 1. Guardar en BD Local de Programaciones Oficiales
      localDB.saveProgramacionOficial(progObj, currentUser?.nombre || "Operador");

      // 2. Guardar o actualizar en el backend de Batches (pasando CASO y updatedAt para no sobrescribir)
      const equipoCalculado = tipoServicioProg.includes("GINSAC") ? "GINSAC" : "APIT";
      const esPampa = tipoServicioProg.includes("PAMPA");

      const batchSavePayload: any = {
        BATCH_ID: progObj.batch,
        CORRELATIVO: progObj.batch,
        CASO: progObj.caso,
        FECHA_PROGRAMADA: progObj.fecha,
        EQUIPO: equipoCalculado,
        EQUIPO_ASIGNADO: equipoCalculado,
        ES_EXCEPCIONAL_PAMPA: esPampa,
        TIPO_SERVICIO: tipoServicioProg,
        TURNO: progObj.turno === "DIA" ? "Turno Día" : "Turno Noche",
        CLIENTE: progObj.clientePrincipal,
        VARIEDAD: progObj.variedadPrincipal,
        TOTAL_SACOS: progObj.totalSacosProg,
        TOTAL_PESO_KG: progObj.pesoTotalKg,
        PESO_TOTAL_KG: progObj.pesoTotalKg,
        TON_PROGRAMADAS: Number((progObj.pesoTotalKg / 1000).toFixed(2)),
        HUMEDAD_PROMEDIO: promedios.ph,
        ESTADO_BATCH: progObj.estado,
        OPERADOR: currentUser?.nombre || "Pedro Huamán",
        OBSERVACIONES: progObj.observacion,
        promedios: progObj.promedios,
        filasLote: progObj.filasLote,
        parametrosDeterminados: progObj.parametrosDeterminados,
        parametrosRecomendadosIA: progObj.parametrosRecomendadosIA,
        permitirDesviacion: forzar || progObj.estado === "OBSERVADO",
        forzarGuardado: forzar,
        updatedAt: nowIso
      };

      const assignedLotesPayload = activeFilas.map(f => ({
        LOTE_ID: f.loteId,
        SACOS: f.sacProg,
        PESO_KG: f.pesoProg,
        CLIENTE: f.cliente || progObj.clientePrincipal,
        VARIEDAD: f.variedad || progObj.variedadPrincipal,
        ESTADO: "PROGRAMADO",
        TIPO_SERVICIO: f.tipoServicio || tipoServicioProg
      }));

      if (onSaveBatch) {
        await onSaveBatch(batchSavePayload, assignedLotesPayload);
      } else {
        localDB.saveBatch(batchSavePayload, assignedLotesPayload, forzar, currentUser?.nombre || "Operador");
      }

      // 3. Asegurar que todos los lotes asignados pasen a estado "PROGRAMADO"
      localDB.bulkUpdateLotesStatus(loteIdsProg, "PROGRAMADO");

      // 4. Sincronizar programación oficial consolidada en Firestore (sin duplicados)
      cloudSyncService.syncProgramacion(progObj, { cleanupDuplicates: true }).catch(err => {
        console.warn("Aviso sincronizando programación en Firestore:", err);
      });

      // Actualizar estado React fuera del updater sin side effects
      const currentProgs = [...programaciones];
      let idx = -1;
      if (editingProgId) idx = currentProgs.findIndex(p => p.id === editingProgId);
      if (idx < 0 && editingOriginalBatchCode) idx = currentProgs.findIndex(p => p.batch === editingOriginalBatchCode);
      if (idx < 0) idx = currentProgs.findIndex(p => p.id === progObj.id || sameBatchKey(p.batch, progObj.batch));
      const nextProgs = idx >= 0
        ? currentProgs.map((p, i) => (i === idx ? progObj : p))
        : [...currentProgs, progObj];
      setProgramaciones(ordenarProgramacionesDeArribaHaciaAbajo(nextProgs));
      guardarProgramacionesOficiales(nextProgs, { syncCloud: false, emitEvent: false });

      await recargarProgramaciones();

      if (onRefreshData) {
        onRefreshData();
      }

      setNotifMensaje(`✅ Batch ${batchCorrelativo} (${casoNombre}) guardado exitosamente. ${loteIdsProg.length} lote(s) programados.`);
      setTimeout(() => setNotifMensaje(null), 4500);

      // Activar prompt modal para pasar inmediatamente a procesar si el usuario lo desea
      setBatchCreadoPrompt({
        batch: progObj.batch,
        caso: progObj.caso,
        kg: progObj.pesoTotalKg,
        sacos: progObj.totalSacosProg,
        lotesCount: loteIdsProg.length
      });

      // Calcular inmediatamente el siguiente número correlativo de batch para que el próximo lote no empiece en 1
      const progActualizadas = [...programaciones.filter(p => p.id !== progObj.id && p.batch !== progObj.batch), progObj];
      const nextProgCaso = calcularSiguienteNumeroBatch(progActualizadas, batches);

      setEditingProgId(null);
      setEditingOriginalBatchCode(null);
      setCasoNombre(nextProgCaso);
      setFilasLote([]);
      setSelectedLoteIdsInArmador([]);
      setBatchCorrelativo("");
      setObservacionProg("");
      setViewMode("resumen");
    } catch (e: any) {
      console.error("Error al sincronizar batch con backend:", e);
      const errMsg = e?.message || String(e);
      setDialogModal({
        isOpen: true,
        tipo: "error",
        titulo: "Error al Guardar Batch",
        mensaje: `No se pudo registrar el batch en el servidor: ${errMsg}`,
        textoBotonPrincipal: errMsg.toLowerCase().includes("uniformidad") || errMsg.toLowerCase().includes("desviaci") 
          ? "Forzar Guardado con Aprobación Técnica" 
          : "Cerrar",
        textoBotonSecundario: errMsg.toLowerCase().includes("uniformidad") || errMsg.toLowerCase().includes("desviaci")
          ? "Cancelar"
          : undefined,
        onConfirmar: () => {
          setDialogModal(null);
          if (errMsg.toLowerCase().includes("uniformidad") || errMsg.toLowerCase().includes("desviaci")) {
            handleGuardarProgramacion(true);
          }
        },
        onSecundario: () => setDialogModal(null)
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportarDesdeArmador = () => {
    if (filasLote.length === 0) {
      setNotifMensaje("⚠️ Agregue al menos un lote al batch para exportar la ficha.");
      return;
    }

    const { totalSacosProg, pesoTotalKg, promedios } = calcularPromediosPonderadosBatch(filasLote);
    const clientePrincipal = filasLote[0]?.cliente || "CLIENTE";
    const variedadPrincipal = filasLote[0]?.variedad || "VARIEDAD";

    const batchArmado: ProgramacionBatchOficial = {
      id: editingProgId || `TEMP-${Date.now()}`,
      caso: (() => {
        const num = extraerNumeroBatch(casoNombre);
        if (num !== null) return String(num);
        if (casoNombre && !esCodigoVaporizado(casoNombre)) return casoNombre.trim();
        return calcularSiguienteNumeroBatch(programaciones, batches);
      })(),
      fecha: fechaProg,
      turno: turnoProg,
      batch: batchCorrelativo,
      filasLote: filasLote.map(f => ({ ...f })),
      clientePrincipal,
      variedadPrincipal,
      totalSacosProg,
      pesoTotalKg,
      promedios,
      parametrosRecomendadosIA: { ...parametrosRecomendados },
      parametrosDeterminados: {
        // 1. ETAPA DE VAPORIZADO
        presionBar: modalidadPasesDet === "2_PASES" ? presionPase2Det : presionDet,
        velExclusa: modalidadPasesDet === "2_PASES" ? velExclPase2Det : velExclDet,
        tiempoReposoMin: modalidadPasesDet === "2_PASES" ? tiempoReposoPase2Det : tiempoReposoDet,
        modoVaporizado: modoVaporizadoDet,

        // 2. ETAPA DE ENFRIAMIENTO
        enfriamientoTipoAire: enfriamientoTipoAireDet,
        enfriamientoTempAireC: enfriamientoTempAireDet,
        enfriamientoTieneReposo: enfriamientoTieneReposoDet,
        enfriamientoTiempoReposoMin: enfriamientoTieneReposoDet ? enfriamientoTiempoReposoDet : 0,

        // 3. ETAPA DE SECADO
        secadoTempProgPerfil1C: secadoTempProgPerfil1Det,
        secadoConfigCirculacion: secadoConfigCirculacionDet,
        secadoTempMaxC: secadoTempMaxDet,
        secadoTiempoEnfriamientoDescargaMin: secadoTiempoEnfriamientoDescargaDet,
        secadoTipoAireDescarga: secadoTipoAireDescargaDet,
        secadoHumedadDescargaPct: secadoHumedadDescargaDet,

        tempSecadoC: secadoTempProgPerfil1Det || tempSecadoDet,
        modalidadPases: modalidadPasesDet,
        presionPase1: presionPase1Det,
        presionPase2: presionPase2Det,
        tiempoReposoPase1: tiempoReposoPase1Det,
        tiempoReposoPase2: tiempoReposoPase2Det,
        velExclusaPase1: velExclPase1Det,
        velExclusaPase2: velExclPase2Det
      },
      observacion: observacionProg || (promedios.ph < 14.5 ? "LOTE CN HUMEDAD BAJA" : ""),
      estado: "PROGRAMADO"
    };

    handleAbrirExportacion(batchArmado, "batch_individual");
  };

  const handleImprimirFichaProgramacion = () => {
    if (viewMode === "armador" && filasLote.length > 0) {
      handleExportarDesdeArmador();
      return;
    }
    const listaActiva = programacionesFiltradas.length > 0 ? programacionesFiltradas : programaciones;
    const primerBatch = listaActiva[0] || null;
    handleAbrirExportacion(primerBatch, primerBatch ? "batch_individual" : "sabana_completa");
  };

  // Edit existing batch
  const handleEditarBatch = (prog: ProgramacionBatchOficial) => {
    const resolvedId = prog.id || (prog as any).PROGRAMACION_ID || prog.batch || `PROG-BATCH-${Date.now()}`;
    setEditingProgId(resolvedId);
    setEditingOriginalBatchCode(prog.batch);
    const numCaso = extraerNumeroBatch(prog.caso);
    const cleanCaso = numCaso !== null 
      ? String(numCaso) 
      : (() => {
          const idx = programaciones.findIndex(p => p.id === prog.id || p.batch === prog.batch);
          return idx >= 0 ? String(idx + 1) : "1";
        })();
    setCasoNombre(cleanCaso);
    setFechaProg(prog.fecha);
    setTurnoProg(prog.turno);
    setBatchCorrelativo(prog.batch);
    setTipoServicioProg(prog.tipoServicio || "VAPORIZADO Y SECADO EN APIT");
    setFilasLote(prog.filasLote ? prog.filasLote.map(f => ({
      ...f,
      tipoServicio: f.tipoServicio || prog.tipoServicio || "VAPORIZADO Y SECADO EN APIT"
    })) : []);
    setObservacionProg(prog.observacion || "");

    const pDet = prog.parametrosDeterminados;
    setPresionDet(pDet?.presionBar ?? 0.3);
    setVelExclDet(pDet?.velExclusa ?? 6);
    setTiempoReposoDet(pDet?.tiempoReposoMin ?? 60);
    setModoVaporizadoDet(pDet?.modoVaporizado || "automático");

    setEnfriamientoTipoAireDet(pDet?.enfriamientoTipoAire || "Con aire caliente");
    setEnfriamientoTempAireDet(pDet?.enfriamientoTempAireC ?? 75);
    setEnfriamientoTieneReposoDet(pDet?.enfriamientoTieneReposo ?? false);
    setEnfriamientoTiempoReposoDet(pDet?.enfriamientoTiempoReposoMin ?? 0);

    setSecadoTempProgPerfil1Det(pDet?.secadoTempProgPerfil1C ?? pDet?.tempSecadoC ?? 75);
    setSecadoConfigCirculacionDet(pDet?.secadoConfigCirculacion || "1.1/12/0.9");
    setSecadoTempMaxDet(pDet?.secadoTempMaxC ?? 31);
    setSecadoTiempoEnfriamientoDescargaDet(pDet?.secadoTiempoEnfriamientoDescargaMin ?? 40);
    setSecadoTipoAireDescargaDet(pDet?.secadoTipoAireDescarga || "Con aire frío");
    setSecadoHumedadDescargaDet(pDet?.secadoHumedadDescargaPct ?? 12.5);

    setTempSecadoDet(pDet?.tempSecadoC ?? 75);

    // Cargar parámetros de 1° y 2° Pase
    setModalidadPasesDet(pDet?.modalidadPases || "1_PASE");
    setPresionPase1Det(pDet?.presionPase1 ?? (pDet?.presionBar && pDet.presionBar <= 0.35 ? pDet.presionBar : Number(((pDet?.presionBar ?? 0.40) - 0.05).toFixed(2))));
    setPresionPase2Det(pDet?.presionPase2 ?? (pDet?.presionBar ?? 0.40));
    setTiempoReposoPase1Det(pDet?.tiempoReposoPase1 ?? 10);
    setTiempoReposoPase2Det(pDet?.tiempoReposoPase2 ?? (pDet?.tiempoReposoMin ?? 60));
    setVelExclPase1Det(pDet?.velExclusaPase1 ?? (pDet?.velExclusa ?? 6));
    setVelExclPase2Det(pDet?.velExclusaPase2 ?? (pDet?.velExclusa ?? 6));

    setViewMode("armador");
    setNotifMensaje(`✏️ Modo de Edición activado para Batch ${prog.batch} (${prog.caso}). Realice los ajustes necesarios y presione "Guardar en Resumen Maestro".`);
    setTimeout(() => setNotifMensaje(null), 5000);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Duplicate batch for next shift / next part (e.g. V202-1 -> V202-2)
  const handleDuplicarParaSiguienteTurno = (prog: ProgramacionBatchOficial) => {
    const nextTurno: "DIA" | "NOCHE" = prog.turno === "DIA" ? "NOCHE" : "DIA";
    let nextBatch = `${prog.batch}-2`;
    if (prog.batch.includes("-1")) {
      nextBatch = prog.batch.replace("-1", "-2");
    } else if (prog.batch.includes("-2")) {
      nextBatch = prog.batch.replace("-2", "-3");
    }

    const nextCaso = calcularSiguienteNumeroBatch(programaciones, batches);

    setEditingProgId(null);
    setEditingOriginalBatchCode(null);
    setCasoNombre(nextCaso);
    setFechaProg(prog.fecha);
    setTurnoProg(nextTurno);
    setBatchCorrelativo(nextBatch);
    const nextFilas = (prog.filasLote || []).map(f => {
      const saldoInfo = calcularSaldoDisponibleLoteParaBatch(
        f.loteId,
        lotesSincronizados,
        programaciones,
        batches,
        batchLotes,
        null,
        nextBatch,
        null
      );
      const sacosDisp = saldoInfo.sacosDisponibles;
      const pesoDisp = saldoInfo.pesoDisponibleKg;
      return {
        ...f,
        tipoServicio: f.tipoServicio || prog.tipoServicio || "VAPORIZADO Y SECADO EN APIT",
        sacos: sacosDisp > 0 ? sacosDisp : (Number(f.sacos) || 0),
        peso: pesoDisp > 0 ? pesoDisp : (Number(f.peso) || (sacosDisp * 50)),
        sacProg: sacosDisp > 0 ? sacosDisp : 0,
        pesoProg: pesoDisp > 0 ? pesoDisp : 0,
      };
    });
    setFilasLote(nextFilas);
    setObservacionProg(`Continuación Turno ${nextTurno}`);

    const pDet = prog.parametrosDeterminados;
    setPresionDet(pDet?.presionBar ?? 0.3);
    setVelExclDet(pDet?.velExclusa ?? 6);
    setTiempoReposoDet(pDet?.tiempoReposoMin ?? 60);
    setModoVaporizadoDet(pDet?.modoVaporizado || "automático");

    setEnfriamientoTipoAireDet(pDet?.enfriamientoTipoAire || "Con aire caliente");
    setEnfriamientoTempAireDet(pDet?.enfriamientoTempAireC ?? 75);
    setEnfriamientoTieneReposoDet(pDet?.enfriamientoTieneReposo ?? false);
    setEnfriamientoTiempoReposoDet(pDet?.enfriamientoTiempoReposoMin ?? 0);

    setSecadoTempProgPerfil1Det(pDet?.secadoTempProgPerfil1C ?? pDet?.tempSecadoC ?? 75);
    setSecadoConfigCirculacionDet(pDet?.secadoConfigCirculacion || "1.1/12/0.9");
    setSecadoTempMaxDet(pDet?.secadoTempMaxC ?? 31);
    setSecadoTiempoEnfriamientoDescargaDet(pDet?.secadoTiempoEnfriamientoDescargaMin ?? 40);
    setSecadoTipoAireDescargaDet(pDet?.secadoTipoAireDescarga || "Con aire frío");
    setSecadoHumedadDescargaDet(pDet?.secadoHumedadDescargaPct ?? 12.5);

    setTempSecadoDet(pDet?.tempSecadoC ?? 75);

    setModalidadPasesDet(pDet?.modalidadPases || "1_PASE");
    setPresionPase1Det(pDet?.presionPase1 ?? (pDet?.presionBar && pDet.presionBar <= 0.35 ? pDet.presionBar : Number(((pDet?.presionBar ?? 0.40) - 0.05).toFixed(2))));
    setPresionPase2Det(pDet?.presionPase2 ?? (pDet?.presionBar ?? 0.40));
    setTiempoReposoPase1Det(pDet?.tiempoReposoPase1 ?? 10);
    setTiempoReposoPase2Det(pDet?.tiempoReposoPase2 ?? (pDet?.tiempoReposoMin ?? 40));
    setVelExclPase1Det(pDet?.velExclusaPase1 ?? (pDet?.velExclusa ?? 6));
    setVelExclPase2Det(pDet?.velExclusaPase2 ?? (pDet?.velExclusa ?? 6));

    setViewMode("armador");
    setNotifMensaje(`📑 Batch ${nextBatch} (Batch ${nextCaso}) preparado para el turno ${nextTurno}.`);
    setTimeout(() => setNotifMensaje(null), 4000);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Quick edit modal handlers
  const handleAbrirEdicionRapida = (prog: ProgramacionBatchOficial) => {
    setBatchToQuickEdit(prog);
    const pDet = prog.parametrosDeterminados;
    setQuickEditData({
      batch: prog.batch || "",
      caso: prog.caso || "",
      fecha: prog.fecha || new Date().toISOString().split("T")[0],
      turno: prog.turno || "DIA",
      clientePrincipal: prog.clientePrincipal || "",
      variedadPrincipal: prog.variedadPrincipal || "",
      filasLote: Array.isArray(prog.filasLote) ? prog.filasLote.map(f => ({ ...f })) : [],
      modalidadPases: pDet?.modalidadPases || "1_PASE",
      presionBar: pDet?.presionBar ?? 0.3,
      velExclusa: pDet?.velExclusa ?? 6,
      tiempoReposoMin: pDet?.tiempoReposoMin ?? 60,
      modoVaporizado: pDet?.modoVaporizado || "automático",
      enfriamientoTipoAire: pDet?.enfriamientoTipoAire || "Con aire caliente",
      enfriamientoTempAireC: pDet?.enfriamientoTempAireC ?? 75,
      enfriamientoTieneReposo: pDet?.enfriamientoTieneReposo ?? false,
      enfriamientoTiempoReposoMin: pDet?.enfriamientoTiempoReposoMin ?? 0,
      secadoTempProgPerfil1C: pDet?.secadoTempProgPerfil1C ?? pDet?.tempSecadoC ?? 75,
      secadoConfigCirculacion: pDet?.secadoConfigCirculacion || "1.1/12/0.9",
      secadoTempMaxC: pDet?.secadoTempMaxC ?? 31,
      secadoTiempoEnfriamientoDescargaMin: pDet?.secadoTiempoEnfriamientoDescargaMin ?? 40,
      secadoTipoAireDescarga: pDet?.secadoTipoAireDescarga || "Con aire frío",
      secadoHumedadDescargaPct: pDet?.secadoHumedadDescargaPct ?? 12.5,
      tempSecadoC: pDet?.tempSecadoC ?? 75,
      presionPase1: pDet?.presionPase1 ?? (pDet?.presionBar && pDet.presionBar <= 0.35 ? pDet.presionBar : Number(((pDet?.presionBar ?? 0.35) - 0.05).toFixed(2))),
      presionPase2: pDet?.presionPase2 ?? (pDet?.presionBar ?? 0.40),
      tiempoReposoPase1: pDet?.tiempoReposoPase1 ?? 10,
      tiempoReposoPase2: pDet?.tiempoReposoPase2 ?? (pDet?.tiempoReposoMin ?? 60),
      velExclusaPase1: pDet?.velExclusaPase1 ?? (pDet?.velExclusa ?? 6),
      velExclusaPase2: pDet?.velExclusaPase2 ?? (pDet?.velExclusa ?? 6),
      observacion: prog.observacion || ""
    });
  };

  const handleGuardarEdicionRapida = async () => {
    if (!batchToQuickEdit) return;

    const originalBatch = batchToQuickEdit.batch;
    const newBatch = (quickEditData.batch || originalBatch).trim().toUpperCase();
    const nowIso = new Date().toISOString();

    const filasParaGuardar = quickEditData.filasLote && quickEditData.filasLote.length > 0
      ? quickEditData.filasLote
      : (batchToQuickEdit.filasLote || []);

    const { totalSacosProg, pesoTotalKg, promedios } = calcularPromediosPonderadosBatch(filasParaGuardar);
    const resolvedTempSecado = quickEditData.modalidadPases === "2_PASES"
      ? (quickEditData.tempSecadoC || quickEditData.secadoTempProgPerfil1C)
      : (quickEditData.secadoTempProgPerfil1C ?? quickEditData.tempSecadoC);

    const progActualizado: ProgramacionBatchOficial = {
      ...batchToQuickEdit,
      id: batchToQuickEdit.id || `PROG-BATCH-${newBatch.replace(/[\s\-_]/g, "")}`,
      batch: newBatch,
      originalBatch: originalBatch,
      originalId: batchToQuickEdit.id,
      caso: quickEditData.caso.trim() || batchToQuickEdit.caso,
      fecha: quickEditData.fecha || batchToQuickEdit.fecha,
      turno: quickEditData.turno,
      clientePrincipal: quickEditData.clientePrincipal || batchToQuickEdit.clientePrincipal,
      variedadPrincipal: quickEditData.variedadPrincipal || batchToQuickEdit.variedadPrincipal,
      filasLote: filasParaGuardar,
      totalSacosProg: totalSacosProg || batchToQuickEdit.totalSacosProg,
      pesoTotalKg: pesoTotalKg || batchToQuickEdit.pesoTotalKg,
      promedios: promedios || batchToQuickEdit.promedios,
      parametrosDeterminados: {
        // 1. ETAPA DE VAPORIZADO
        presionBar: quickEditData.modalidadPases === "2_PASES" ? quickEditData.presionPase2 : quickEditData.presionBar,
        velExclusa: quickEditData.modalidadPases === "2_PASES" ? quickEditData.velExclusaPase2 : quickEditData.velExclusa,
        tiempoReposoMin: quickEditData.modalidadPases === "2_PASES" ? quickEditData.tiempoReposoPase2 : quickEditData.tiempoReposoMin,
        modoVaporizado: quickEditData.modoVaporizado || "automático",

        // 2. ETAPA DE ENFRIAMIENTO
        enfriamientoTipoAire: quickEditData.enfriamientoTipoAire || "Con aire caliente",
        enfriamientoTempAireC: quickEditData.enfriamientoTempAireC ?? 75,
        enfriamientoTieneReposo: quickEditData.enfriamientoTieneReposo ?? false,
        enfriamientoTiempoReposoMin: quickEditData.enfriamientoTieneReposo ? (quickEditData.enfriamientoTiempoReposoMin ?? 0) : 0,

        // 3. ETAPA DE SECADO
        secadoTempProgPerfil1C: resolvedTempSecado,
        secadoConfigCirculacion: quickEditData.secadoConfigCirculacion || "1.1/12/0.9",
        secadoTempMaxC: quickEditData.secadoTempMaxC ?? 31,
        secadoTiempoEnfriamientoDescargaMin: quickEditData.secadoTiempoEnfriamientoDescargaMin ?? 40,
        secadoTipoAireDescarga: quickEditData.secadoTipoAireDescarga || "Con aire frío",
        secadoHumedadDescargaPct: quickEditData.secadoHumedadDescargaPct ?? 12.5,

        tempSecadoC: resolvedTempSecado,
        modalidadPases: quickEditData.modalidadPases,
        presionPase1: quickEditData.presionPase1,
        presionPase2: quickEditData.presionPase2,
        tiempoReposoPase1: quickEditData.tiempoReposoPase1,
        tiempoReposoPase2: quickEditData.tiempoReposoPase2,
        velExclusaPase1: quickEditData.velExclusaPase1,
        velExclusaPase2: quickEditData.velExclusaPase2
      },
      observacion: quickEditData.observacion,
      updatedAt: nowIso
    };

    try {
      if (originalBatch !== newBatch) {
        try {
          addDeletedProgramacionTombstone(originalBatch);
          localDB.deleteBatch(originalBatch, currentUser?.nombre || "Operador", true);
          cloudSyncService.deleteBatchFromCloud(originalBatch).catch(() => {});
          cloudSyncService.deleteProgramacionFromCloud(originalBatch).catch(() => {});
        } catch {
          // ignore
        }
      }

      localDB.saveProgramacionOficial(progActualizado, currentUser?.nombre || "Operador");

      localDB.updateBatch(progActualizado.batch, {
        CASO: progActualizado.caso,
        FECHA_PROGRAMADA: progActualizado.fecha,
        TURNO: progActualizado.turno === "DIA" ? "Turno Día" : "Turno Noche",
        OBSERVACIONES: progActualizado.observacion,
        CLIENTE: progActualizado.clientePrincipal,
        VARIEDAD: progActualizado.variedadPrincipal,
        TOTAL_SACOS: progActualizado.totalSacosProg,
        TOTAL_PESO_KG: progActualizado.pesoTotalKg,
        PESO_TOTAL_KG: progActualizado.pesoTotalKg,
        TON_PROGRAMADAS: Number(((progActualizado.pesoTotalKg || 0) / 1000).toFixed(2)),
        filasLote: progActualizado.filasLote,
        promedios: progActualizado.promedios,
        parametrosDeterminados: progActualizado.parametrosDeterminados,
        updatedAt: nowIso
      } as any, currentUser?.nombre);

      const quickBatchPayload: any = {
        BATCH_ID: progActualizado.batch,
        CORRELATIVO: progActualizado.batch,
        CASO: progActualizado.caso,
        FECHA_PROGRAMADA: progActualizado.fecha,
        TURNO: progActualizado.turno === "DIA" ? "Turno Día" : "Turno Noche",
        CLIENTE: progActualizado.clientePrincipal,
        VARIEDAD: progActualizado.variedadPrincipal,
        TIPO_SERVICIO: progActualizado.tipoServicio,
        TOTAL_SACOS: progActualizado.totalSacosProg,
        TOTAL_PESO_KG: progActualizado.pesoTotalKg,
        PESO_TOTAL_KG: progActualizado.pesoTotalKg,
        TON_PROGRAMADAS: Number(((progActualizado.pesoTotalKg || 0) / 1000).toFixed(2)),
        ESTADO_BATCH: progActualizado.estado,
        OBSERVACIONES: progActualizado.observacion,
        promedios: progActualizado.promedios,
        filasLote: progActualizado.filasLote,
        parametrosDeterminados: progActualizado.parametrosDeterminados,
        parametrosRecomendadosIA: progActualizado.parametrosRecomendadosIA,
        updatedAt: nowIso
      };

      const quickLotesPayload = filasParaGuardar.map(f => ({
        LOTE_ID: f.loteId,
        SACOS: f.sacProg,
        PESO_KG: f.pesoProg,
        CLIENTE: f.cliente || progActualizado.clientePrincipal,
        VARIEDAD: f.variedad || progActualizado.variedadPrincipal,
        ESTADO: "PROGRAMADO",
        TIPO_SERVICIO: f.tipoServicio || progActualizado.tipoServicio
      }));

      if (onSaveBatch) {
        await onSaveBatch(quickBatchPayload, quickLotesPayload);
      } else {
        localDB.saveBatch(quickBatchPayload, quickLotesPayload, progActualizado.estado === "OBSERVADO", currentUser?.nombre || "Operador");
      }

      cloudSyncService.syncProgramacion(progActualizado, { cleanupDuplicates: true }).catch(err => {
        console.warn("Aviso sincronizando programación rápida:", err);
      });

      const currentProgs = [...programaciones];
      const idx = currentProgs.findIndex(p => p.id === progActualizado.id || sameBatchKey(p.batch, originalBatch) || sameBatchKey(p.batch, newBatch));
      const nextProgs = idx >= 0
        ? currentProgs.map((p, i) => (i === idx ? progActualizado : p))
        : [...currentProgs, progActualizado];
      setProgramaciones(ordenarProgramacionesDeArribaHaciaAbajo(nextProgs));
      guardarProgramacionesOficiales(nextProgs, { syncCloud: false, emitEvent: false });

      await recargarProgramaciones();
      if (onRefreshData) {
        onRefreshData();
      }

      setBatchToQuickEdit(null);
      setNotifMensaje(`✅ Batch ${progActualizado.batch} (${progActualizado.caso}) actualizado y guardado correctamente.`);
      setTimeout(() => setNotifMensaje(null), 4000);
    } catch (e: any) {
      console.error("Error actualizando batch en edición rápida:", e);
      setDialogModal({
        isOpen: true,
        tipo: "error",
        titulo: "Error al Guardar Cambios",
        mensaje: `No se pudieron guardar los cambios del Batch ${newBatch}: ${e?.message || String(e)}`,
        textoBotonPrincipal: "Cerrar",
        onConfirmar: () => setDialogModal(null)
      });
    }
  };

  // Delete batch (Modal trigger)
  const handleSolicitarEliminarBatch = (prog: ProgramacionBatchOficial) => {
    setBatchToDelete(prog);
  };

  // Execute deletion from modal
  const handleConfirmarEliminarBatch = async () => {
    if (!batchToDelete) return;
    const id = batchToDelete.id;
    const batchCode = batchToDelete.batch;
    const casoName = batchToDelete.caso || "Registro";
    const progId = (batchToDelete as any)?.PROGRAMACION_ID;
    const lotesInBatch = (batchToDelete.filasLote || [])
      .map(f => f?.loteId)
      .filter((lid): lid is string =>
        Boolean(lid) &&
        !sameBatchKey(lid, batchCode) &&
        !/^V\s*\d+(?:-\d+)?$/i.test(String(lid).trim())
      );

    setIsDeleting(true);

    try {
      // 1. Solo incluir identificadores únicos del batch (nunca casoName numérico)
      const keysToPurge = [id, batchCode, progId].filter(Boolean) as string[];

      if (onDeleteBatch) {
        const deleted = await onDeleteBatch(batchCode);
        if (deleted === false) {
          // App abrió el diálogo de confirmación en cascada por controles asociados
          setBatchToDelete(null);
          return;
        }
        if (id && id !== batchCode && !sameBatchKey(id, batchCode)) {
          await onDeleteBatch(id, true);
        }
      } else {
        localDB.deleteBatch(batchCode, currentUser?.nombre || "Operador", true);
        if (id && id !== batchCode && !sameBatchKey(id, batchCode)) {
          localDB.deleteBatch(id, currentUser?.nombre || "Operador", true);
        }
      }

      addDeletedProgramacionTombstone(keysToPurge);

      // 2. Remove from local state & all localStorage copies
      const filteredProgs = programaciones.filter(
        p => !isProgramacionTombstoned(p) && p.id !== id && p.batch !== id && !sameBatchKey(p.batch, batchCode)
      );
      setProgramaciones(filteredProgs);
      guardarProgramacionesOficiales(filteredProgs, { syncCloud: false, emitEvent: false });

      // 3. Purge from cloud for unique identifiers
      keysToPurge.forEach(k => {
        cloudSyncService.deleteProgramacionFromCloud(k).catch(() => {});
        cloudSyncService.deleteBatchFromCloud(k).catch(() => {});
      });

      if (lotesInBatch.length > 0) {
        localDB.bulkUpdateLotesStatus(lotesInBatch, "ANALIZADO", currentUser?.nombre || "Operador");
      }

      await recargarProgramaciones();

      if (onRefreshData) {
        onRefreshData();
      }

      setNotifMensaje(`🗑️ Batch ${batchCode} (${casoName}) eliminado exitosamente. ${lotesInBatch.length} lote(s) liberado(s) y disponibles en pendientes.`);
      setTimeout(() => setNotifMensaje(null), 5000);
      setBatchToDelete(null);
    } catch (e: any) {
      console.error("Error eliminando batch:", e);
      setNotifMensaje(`⚠️ ${e?.message || e}`);
      setTimeout(() => setNotifMensaje(null), 6000);
      setBatchToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  // Export to CSV / Excel format
  const handleExportarExcelCSV = () => {
    const headers = [
      "FECHA", "TURNO", "BACHT", "LOTES", "CLIENTE", "VARIEDAD", 
      "SAC. PROG", "T.S. PROG", "PESO TOTAL", 
      "P(H)", "DESV. PROM", "BL.INT", "B. PULIDO", 
      "Q.I", "Q.B", "T.T", "T.P", "T.PUN", "M", "TRIZ", "CONDICION", 
      "DE.", "V. EXCL.", "T. REPOSO", "TEMP. SECADO", "OBSERVACION"
    ];

    const rows: string[][] = [];

    for (const prog of programaciones) {
      const lotesStr = prog.filasLote.map(f => f.loteId).join(" / ");
      const sacosStr = prog.filasLote.map(f => `${f.sacProg}`).join(" / ");

      rows.push([
        prog.fecha,
        prog.turno,
        prog.batch,
        `"${lotesStr}"`,
        `"${prog.clientePrincipal}"`,
        `"${prog.variedadPrincipal}"`,
        `"${sacosStr}"`,
        `${prog.totalSacosProg}`,
        `${prog.pesoTotalKg}`,
        `${prog.promedios?.ph ?? 13.8}`,
        `${prog.promedios?.desv ?? 1.2}`,
        `${prog.promedios?.blInt ?? 21.2}`,
        `${prog.promedios?.blBlanco ?? 39.2}`,
        `${prog.promedios?.qi ?? 7.3}`,
        `${prog.promedios?.qb ?? 15.2}`,
        `${prog.promedios?.tt ?? 1.4}`,
        `${prog.promedios?.tp ?? 2.3}`,
        `${prog.promedios?.tpun ?? 4.2}`,
        `${prog.promedios?.m ?? 0.8}`,
        `${prog.promedios?.triz ?? 1.6}`,
        prog.promedios?.condicion ?? "APTO",
        `${prog.parametrosDeterminados?.presionBar ?? 0.35}`,
        `${prog.parametrosDeterminados?.velExclusa ?? 6}`,
        `${prog.parametrosDeterminados?.tiempoReposoMin ?? 40} MIN`,
        `${prog.parametrosDeterminados?.tempSecadoC ?? 80}`,
        `"${prog.observacion || ""}"`
      ]);
    }

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" 
      + "RESUMEN DE PROGRAMACION DE BATCH - FORMATO OFICIAL DE PLANTA\n\n"
      + headers.join(",") + "\n"
      + rows.map(e => e.join(",")).join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Resumen_Programacion_Batches_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered & top-to-bottom ordered master schedule (excluyendo lotes y batches LIQUIDADOS, VAPORIZADOS o CERRADOS)
  const programacionesFiltradas = useMemo(() => {
    const NON_PROGRAMMED_STATES = new Set([
      "VAPORIZADO",
      "LIQUIDADO",
      "ANALISIS_FINAL",
      "EVALUADO",
      "CERRADO",
      "COMPLETADO",
      "TERMINADO",
      "FINALIZADO"
    ]);
    const closedOrLiquidatedKeys = new Set<string>();
    const addClosedKey = (code?: string) => {
      if (!code) return;
      const clean = code.toString().trim().toUpperCase();
      if (clean) closedOrLiquidatedKeys.add(clean);
    };

    const allBatchesList = [...(localDB.getBatches() || []), ...(batches || [])];
    allBatchesList.forEach(b => {
      if (!b) return;
      const st = (b.ESTADO_BATCH || "").toString().trim().toUpperCase();
      if (Boolean((b as any)?.liquidado) || Boolean((b as any)?.cerroCompletamente) || NON_PROGRAMMED_STATES.has(st)) {
        addClosedKey(b.BATCH_ID);
        addClosedKey(b.CORRELATIVO);
      }
    });

    (localDB.getControlVaporizado() || []).forEach((c: any) => {
      if (!c || !tieneInformacionEnHojaVaporizado(c)) return;
      const st = (c.ESTADO_PROCESO || "").toString().trim().toUpperCase();
      if (Boolean(c.liquidado) || Boolean(c.cerroCompletamente) || NON_PROGRAMMED_STATES.has(st)) {
        addClosedKey(c.BATCH_ID);
        addClosedKey(c.CORRELATIVO);
        addClosedKey(c.datosIngreso?.codigo);
      }
    });

    const activas = programaciones.filter(p => {
      if (!p) return false;
      const pEst = (p.estado || "").toString().trim().toUpperCase();
      if (Boolean((p as any)?.liquidado) || Boolean((p as any)?.cerroCompletamente) || NON_PROGRAMMED_STATES.has(pEst)) {
        return false;
      }
      for (const k of closedOrLiquidatedKeys) {
        if (sameBatchKey(p.batch, k) || sameBatchKey(p.id, k)) return false;
      }
      return true;
    });

    const filtradas = activas.filter(p => {
      if (filtroTurno !== "TODOS" && p.turno !== filtroTurno) return false;
      if (filtroFecha && p.fecha !== filtroFecha) return false;
      if (busquedaLote) {
        const q = busquedaLote.toUpperCase();
        const coincideBatch = p.batch.toUpperCase().includes(q);
        const coincideCliente = p.clientePrincipal.toUpperCase().includes(q);
        const coincideLotes = p.filasLote.some(f => f.loteId.toUpperCase().includes(q));
        if (!coincideBatch && !coincideCliente && !coincideLotes) return false;
      }
      return true;
    });

    return ordenarProgramacionesDeArribaHaciaAbajo(filtradas, prioridadMap);
  }, [programaciones, batches, lotes, dbSyncTick, filtroTurno, filtroFecha, busquedaLote, prioridadMap]);

  // Statistics for IA vs Real accuracy
  const metricasAcierto = useMemo(() => {
    let totalBatches = programaciones.length;
    let coincidenPresion = 0;
    let coincidenEsclusa = 0;
    let coincidenReposo = 0;
    let coincidenTemp = 0;

    for (const p of programaciones) {
      const ia = p.parametrosRecomendadosIA || p.parametrosDeterminados || { presionBar: 0.35, velExclusa: 6, tiempoReposoMin: 40, tempSecadoC: 80 };
      const det = p.parametrosDeterminados || p.parametrosRecomendadosIA || { presionBar: 0.35, velExclusa: 6, tiempoReposoMin: 40, tempSecadoC: 80 };
      if (Math.abs((ia.presionBar ?? 0.35) - (det.presionBar ?? 0.35)) < 0.05) coincidenPresion++;
      if ((ia.velExclusa ?? 6) === (det.velExclusa ?? 6)) coincidenEsclusa++;
      if (Math.abs((ia.tiempoReposoMin ?? 40) - (det.tiempoReposoMin ?? 40)) <= 5) coincidenReposo++;
      if (Math.abs((ia.tempSecadoC ?? 80) - (det.tempSecadoC ?? 80)) <= 2) coincidenTemp++;
    }

    const pctPresion = totalBatches > 0 ? Math.round((coincidenPresion / totalBatches) * 100) : 100;
    const pctEsclusa = totalBatches > 0 ? Math.round((coincidenEsclusa / totalBatches) * 100) : 100;
    const pctReposo = totalBatches > 0 ? Math.round((coincidenReposo / totalBatches) * 100) : 100;
    const pctTemp = totalBatches > 0 ? Math.round((coincidenTemp / totalBatches) * 100) : 100;
    const pctGlobal = Math.round((pctPresion + pctEsclusa + pctReposo + pctTemp) / 4);

    return {
      totalBatches,
      pctPresion,
      pctEsclusa,
      pctReposo,
      pctTemp,
      pctGlobal
    };
  }, [programaciones]);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notifMensaje && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-800 text-xs font-semibold flex items-center justify-between shadow-lg animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>{notifMensaje}</span>
          </div>
          <button onClick={() => setNotifMensaje(null)} className="text-emerald-700 hover:text-slate-900 text-sm">×</button>
        </div>
      )}

      {/* Mode Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 p-4 rounded-2xl">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewMode("resumen")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              viewMode === "resumen"
                ? "bg-amber-500 text-slate-950 shadow-md font-black"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200/70 hover:text-slate-900"
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Resumen Maestro de Programación (Sábana Oficial)</span>
          </button>

          <button
            id="btn-tab-armar-nuevo-batch"
            onClick={() => {
              if (editingProgId) {
                setViewMode("armador");
              } else {
                handleIniciarNuevoBatch();
              }
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              viewMode === "armador"
                ? "bg-amber-500 text-slate-950 shadow-md font-black ring-2 ring-amber-300"
                : "bg-slate-100 text-slate-800 hover:bg-slate-200/70 hover:text-slate-900"
            }`}
          >
            <Plus className="w-4 h-4 text-amber-700" />
            <span>{editingProgId ? "Editar Batch en Curso" : "➕ Armar Nuevo Batch"}</span>
          </button>

          <button
            onClick={() => setViewMode("comparativa")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              viewMode === "comparativa"
                ? "bg-amber-500 text-slate-950 shadow-md font-black"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200/70 hover:text-slate-900"
            }`}
          >
            <Sparkles className="w-4 h-4 text-purple-600" />
            <span>Calibración & Acierto IA vs Real ({metricasAcierto.pctGlobal}%)</span>
          </button>

          <button
            id="btn-tab-resultados-defectos-coccion"
            onClick={() => setViewMode("resultados")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              viewMode === "resultados"
                ? "bg-amber-500 text-slate-950 shadow-md font-black ring-2 ring-amber-300"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200/70 hover:text-slate-900"
            }`}
          >
            <Award className="w-4 h-4 text-emerald-700" />
            <span>Resultados: Incrementos de Defectos & Cocción</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsParametrosModalOpen(true)}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200/70 text-amber-700 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
            title={`Parámetros de Planta: Capacidad Máxima Nominal: ${(capacidadMaximaKg / 1000).toFixed(0)} TN. Haga clic para ajustar.`}
          >
            <Settings className="w-3.5 h-3.5 text-amber-700" />
            <span>Parámetros Planta ({(capacidadMaximaKg / 1000).toFixed(0)} TN)</span>
          </button>

          {viewMode === "resumen" && (
            <>
              <button
                type="button"
                onClick={handleExportarExcelCSV}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar Excel</span>
              </button>
              <button
                id="btn-imprimir-ficha-programacion"
                type="button"
                onClick={handleImprimirFichaProgramacion}
                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 shadow transition-transform active:scale-95 cursor-pointer"
                title="Abrir Ficha Oficial de Programación para Imprimir, Descargar PDF/Imagen o Compartir"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir Ficha</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* VISTA 1: RESUMEN MAESTRO CONSOLIDADO (SÁBANA OFICIAL - IMAGEN 2)         */}
      {/* ========================================================================= */}
      {viewMode === "resumen" && (
        <div className="space-y-4">
          {/* Header & Filter Controls */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Filtros:</span>
              <div className="flex rounded-lg overflow-hidden border border-slate-300">
                {(["TODOS", "DIA", "NOCHE"] as const).map(t => (
                  <button
                    key={t}
                    onClick={() => setFiltroTurno(t)}
                    className={`px-3 py-1 text-xs font-bold ${
                      filtroTurno === t ? "bg-amber-500 text-slate-950" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {t === "TODOS" ? "Todos los Turnos" : `Turno ${t}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="text"
                placeholder="Buscar por lote, batch o cliente..."
                value={busquedaLote}
                onChange={e => setBusquedaLote(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder-slate-400 w-64 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Master Table Container */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xl">
            {/* Sheet Title Bar matching User's Image 2 */}
            <div className="bg-yellow-400 text-slate-950 py-2 px-4 font-black text-sm uppercase tracking-widest text-center shadow-inner">
              RESUMEN DE PROGRAMACION DE BATCH - VAPORIZADO APIT
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse text-slate-800">
                <thead>
                  {/* Super Header for Quality Averages */}
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-600 font-bold">
                    <th colSpan={6} className="py-1 px-2 text-left border-r border-slate-300 uppercase tracking-wider text-[10px]">
                      Identificación & Programación de Carga
                    </th>
                    <th colSpan={3} className="py-1 px-2 text-center border-r border-slate-300 uppercase tracking-wider text-[10px] bg-slate-50">
                      Cubicaje (Cap. Máx {capacidadMaximaTn} TN)
                    </th>
                    <th colSpan={12} className="py-1 px-2 text-center border-r border-slate-300 uppercase tracking-wider text-[10px] bg-cyan-50 text-cyan-700">
                      PROMEDIO PONDERADO DE LOTES
                    </th>
                    <th colSpan={4} className="py-1 px-2 text-center border-r border-slate-300 uppercase tracking-wider text-[10px] bg-amber-50 text-amber-700">
                      PARÁMETROS OPERATIVOS DE PLANTA
                    </th>
                    <th colSpan={2} className="py-1 px-2 text-center uppercase tracking-wider text-[10px]">
                      Acciones
                    </th>
                  </tr>

                  {/* Individual Column Headers matching Image 2 */}
                  <tr className="bg-slate-50 border-b border-slate-300 text-slate-700 font-bold uppercase text-[10px]">
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 whitespace-nowrap">FECHA</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 whitespace-nowrap">TURNO</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 whitespace-nowrap bg-amber-50 text-amber-700">BATCH</th>
                    <th className="py-2.5 px-2 text-left border-r border-slate-200 whitespace-nowrap">LOTES</th>
                    <th className="py-2.5 px-2 text-left border-r border-slate-200 min-w-[130px]">CLIENTE</th>
                    <th className="py-2.5 px-2 text-left border-r border-slate-200 min-w-[100px]">VARIEDAD</th>
                    
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 whitespace-nowrap bg-slate-100">SAC. PROG</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 whitespace-nowrap bg-slate-100 font-black text-slate-900">T.S. PROG</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 whitespace-nowrap bg-slate-100 font-black text-amber-700">PESO TOTAL</th>

                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 font-black text-cyan-700 whitespace-nowrap">P(H)</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">DESV. PROM</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">BL. INT</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">BL. PULIDO</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">Q.I</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">Q.B</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">T.T</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">T.P</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">T.PUN</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">M</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">TRIZ</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 whitespace-nowrap">CONDICION</th>

                    <th className="py-2.5 px-2 text-center border-r border-slate-200 bg-amber-50 text-amber-700 font-black whitespace-nowrap">DE. (BAR)</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 bg-amber-50 text-amber-700 font-black whitespace-nowrap">V. EXCL.</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 bg-amber-50 text-amber-700 font-black whitespace-nowrap">T. REPOSO</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 bg-amber-50 text-amber-700 font-black whitespace-nowrap">TEMP. SEC</th>

                    <th className="py-2.5 px-2 text-left min-w-[120px] border-r border-slate-200">OBSERVACION</th>
                    <th className="py-2.5 px-2 text-center whitespace-nowrap">GESTIÓN</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200">
                  {programacionesFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={26} className="py-10 text-center text-slate-600">
                        <div className="flex flex-col items-center justify-center gap-3">
                          <span className="text-slate-700 font-semibold">
                            No hay batches programados registrados con los filtros seleccionados.
                          </span>
                          {lotesDisponibles.length > 0 && (
                            <button
                              type="button"
                              onClick={handleIniciarNuevoBatch}
                              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Armar Batch con los {lotesDisponibles.length} Lote(s) Subidos Disponibles</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    programacionesFiltradas.map((prog, idx) => {
                      const filas = Array.isArray(prog.filasLote) && prog.filasLote.length > 0
                        ? prog.filasLote
                        : [{
                            loteId: prog.batch || "S/C",
                            cliente: prog.clientePrincipal || "Cliente",
                            variedad: prog.variedadPrincipal || "TINAJONES",
                            sacos: prog.totalSacosProg || Math.round(capacidadMaximaKg / 50),
                            peso: prog.pesoTotalKg || capacidadMaximaKg,
                            sacProg: prog.totalSacosProg || Math.round(capacidadMaximaKg / 50),
                            pesoProg: prog.pesoTotalKg || capacidadMaximaKg,
                            ph: prog.promedios?.ph ?? 14.0,
                            desv: prog.promedios?.desv ?? 1.2,
                            blInt: prog.promedios?.blInt ?? 21.5,
                            blBlanco: prog.promedios?.blBlanco ?? 39.0,
                            qi: prog.promedios?.qi ?? 7.5,
                            qb: prog.promedios?.qb ?? 15.5,
                            tt: prog.promedios?.tt ?? 1.5,
                            tp: prog.promedios?.tp ?? 2.5,
                            tpun: prog.promedios?.tpun ?? 4.5,
                            m: prog.promedios?.m ?? 0.8,
                            triz: prog.promedios?.triz ?? 1.8,
                            condicion: "APTO" as const
                          }];

                      const numFilas = filas.length;
                      const promedios = prog.promedios || {
                        ph: 14.0, desv: 1.2, blInt: 21.5, blBlanco: 39.0, qi: 7.5, qb: 15.5, tt: 1.5, tp: 2.5, tpun: 4.5, m: 0.8, triz: 1.8, condicion: "APTO" as const
                      };
                      const paramsDet = prog.parametrosDeterminados || {
                        presionBar: 0.40, velExclusa: 6, tiempoReposoMin: 40, tempSecadoC: 80
                      };

                      return (
                        <React.Fragment key={prog.id || idx}>
                          {/* If single lot or first row of multi lot */}
                          {filas.map((fila, fIdx) => (
                            <tr 
                              key={`${prog.id}-${fila.loteId}-${fIdx}`}
                              className={`hover:bg-slate-100 transition-colors font-mono ${
                                fIdx === 0 ? "border-t-2 border-slate-300" : "bg-white"
                              }`}
                            >
                              {/* Common fields (only rendered on first sub-row with rowSpan) */}
                              {fIdx === 0 && (
                                <>
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center border-r border-slate-200 font-sans font-medium text-slate-700 align-middle">
                                    {prog.fecha}
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center border-r border-slate-200 font-sans font-bold align-middle">
                                    <span className={`px-2 py-0.5 rounded text-[10px] ${
                                      prog.turno === "DIA" ? "bg-amber-100 text-amber-700 border border-amber-300" : "bg-indigo-50 text-indigo-700 border border-indigo-300"
                                    }`}>
                                      {prog.turno}
                                    </span>
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center border-r border-slate-200 font-black text-amber-700 bg-amber-50 align-middle text-xs">
                                    <div className="flex flex-col items-center justify-center gap-0.5">
                                      <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-700 border border-amber-300 text-[9px] font-black tracking-tight">
                                        {idx + 1}° EN COLA
                                      </span>
                                      <span className="font-mono font-black text-amber-700 text-sm tracking-wide">
                                        {prog.batch}
                                      </span>
                                    </div>
                                  </td>
                                </>
                              )}

                              {/* Lote sub-row details */}
                              <td className="py-2 px-2 text-left border-r border-slate-200 font-black text-cyan-700">
                                <div className="flex items-center gap-1.5">
                                  {numFilas > 1 && (
                                    <span className="text-[9px] px-1 rounded bg-slate-100 text-slate-700 border border-slate-300 font-bold">
                                      {fIdx + 1}°
                                    </span>
                                  )}
                                  <span>{fila.loteId}</span>
                                </div>
                              </td>
                              <td className="py-2 px-2 text-left border-r border-slate-200 font-sans text-slate-700 truncate max-w-[140px]">
                                {fila.cliente || prog.clientePrincipal}
                              </td>
                              <td className="py-2 px-2 text-left border-r border-slate-200 font-sans text-slate-700">
                                {fila.variedad || prog.variedadPrincipal}
                              </td>
                              <td className="py-2 px-2 text-center border-r border-slate-200 text-slate-700 font-bold bg-slate-50">
                                {fila.sacProg}
                              </td>

                              {/* Common Cubicaje Sums (rendered on first sub-row with rowSpan) */}
                              {fIdx === 0 && (
                                <>
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center border-r border-slate-200 font-black text-slate-900 bg-slate-50 align-middle">
                                    {prog.totalSacosProg}
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center border-r border-slate-200 font-black text-amber-700 bg-slate-50 align-middle">
                                    {(prog.pesoTotalKg || 0).toLocaleString()}
                                  </td>

                                  {/* Weighted Averages */}
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 font-black text-cyan-700 bg-cyan-50 align-middle">
                                    {promedios.ph}%
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.desv}
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.blInt}
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.blBlanco > 0 ? promedios.blBlanco : "-"}
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.qi}%
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.qb}%
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.tt}%
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.tp}%
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.tpun}%
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.m}%
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 text-slate-700 align-middle">
                                    {promedios.triz}%
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-1.5 text-center border-r border-slate-200 font-bold align-middle">
                                    <span className={`px-1.5 py-0.5 rounded text-[9px] ${
                                      promedios.condicion === "APTO"
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-300"
                                        : "bg-rose-50 text-rose-700 border border-rose-300"
                                    }`}>
                                      {promedios.condicion}
                                    </span>
                                  </td>

                                  {/* Parámetros Operativos de Planta */}
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center border-r border-slate-200 font-black text-amber-700 bg-amber-50 align-middle">
                                    {paramsDet.presionBar}
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center border-r border-slate-200 font-black text-amber-700 bg-amber-50 align-middle">
                                    {paramsDet.velExclusa}
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center border-r border-slate-200 font-black text-amber-700 bg-amber-50 align-middle whitespace-nowrap">
                                    {paramsDet.tiempoReposoMin} MIN
                                  </td>
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center border-r border-slate-200 font-black text-amber-700 bg-amber-50 align-middle">
                                    {paramsDet.tempSecadoC}°
                                  </td>

                                  {/* Observaciones */}
                                  <td rowSpan={numFilas} className="py-2 px-2 text-left font-sans text-[10px] text-slate-700 border-r border-slate-200 align-middle">
                                    {prog.observacion || "-"}
                                  </td>

                                  {/* Acciones */}
                                  <td rowSpan={numFilas} className="py-2 px-2 text-center align-middle">
                                    <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => handleProcesarBatch(prog)}
                                        title="Procesar Batch (Ir a Control de Vaporizado en Planta)"
                                        className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] shadow flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                                      >
                                        <Play className="w-3 h-3 fill-current" />
                                        <span>Procesar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleEditarBatch(prog)}
                                        title="Editar Batch Completo (Cargar en Armador Oficial)"
                                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-amber-700 border border-amber-300 hover:border-amber-400 font-bold text-[10px] flex items-center gap-1 transition-all cursor-pointer"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span>Editar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleAbrirExportacion(prog)}
                                        title="Exportar Ficha Oficial del Batch (Imagen PNG o PDF para Compartir por WhatsApp)"
                                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-amber-500 hover:text-slate-950 text-amber-700 border border-amber-300 font-bold text-[10px] flex items-center gap-1 transition-all cursor-pointer shadow-sm"
                                      >
                                        <Share2 className="w-3.5 h-3.5" />
                                        <span>Exportar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleAbrirEdicionRapida(prog)}
                                        title="Editar Parámetros, Datos y Lotes del Batch"
                                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-cyan-100 text-cyan-700 hover:text-cyan-800 border border-cyan-300 font-bold text-[10px] flex items-center gap-1 transition-all cursor-pointer"
                                      >
                                        <Sliders className="w-3.5 h-3.5" />
                                        <span>Ajustar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDuplicarParaSiguienteTurno(prog)}
                                        title="Duplicar para Turno Siguiente (ej. V202-2)"
                                        className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-blue-600 border border-slate-300 transition-colors cursor-pointer"
                                      >
                                        <Layers className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSolicitarEliminarBatch(prog)}
                                        title="Eliminar Batch y liberar lotes"
                                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-rose-600 hover:text-rose-800 border border-rose-300 font-bold text-[10px] flex items-center gap-1 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>Eliminar</span>
                                      </button>
                                    </div>
                                  </td>
                                </>
                              )}
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* BANDEJA DIRECTA DE LOTES SUBIDOS DISPONIBLES PARA PROGRAMAR               */}
          {/* ========================================================================= */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xl">
            <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-700 border border-emerald-300 font-black text-xs">
                  {lotesDisponibles.length} DISPONIBLE(S)
                </span>
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <span>LOTES SUBIDOS PENDIENTES DE PROGRAMAR</span>
                    {conteoCalidadBandeja.obs > 0 && (
                      <span className="px-2 py-0.5 rounded text-[10px] bg-amber-100 text-amber-700 border border-amber-300 font-bold">
                        {conteoCalidadBandeja.obs} en Observación
                      </span>
                    )}
                    {lotesDesaprobadosExcluidos.length > 0 && (
                      <span className="px-2 py-0.5 rounded text-[10px] bg-rose-100 text-rose-700 border border-rose-300 font-bold">
                        {lotesDesaprobadosExcluidos.length} Desaprobados Excluidos
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Solo aparecen lotes Aprobados, Observados y Experimentales según la <strong>Escala Oficial de Aprobación</strong> activa.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleIniciarNuevoBatch}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow cursor-pointer transition-all active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>Abrir Armador de Batch</span>
                </button>
              </div>
            </div>

            {/* PANEL OFICIAL: CRITERIO DE EVALUACIÓN Y ESCALA OFICIAL DE APROBACIÓN ACTIVA */}
            <div className="bg-slate-925 px-4 py-2.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="flex items-start md:items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-700 shrink-0">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-600 text-[11px] font-semibold">Criterio Activo:</span>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-700 border border-amber-300 font-black text-xs">
                      {activeEvalConfig.nombre || "Estándar Oficial Molino / APIT"}
                    </span>
                    <span className="text-[11px] text-slate-600">
                      • Escala: Aprobado &gt;{activeEvalConfig.umbrales?.umbralAprobado ?? 96}% | Observado ≥{activeEvalConfig.umbrales?.umbralObservacion ?? 91}% | Experimental ≥{activeEvalConfig.umbrales?.umbralExperimental ?? activeEvalConfig.umbrales?.umbralRiesgo ?? 86}% | Desaprobado &lt;{activeEvalConfig.umbrales?.umbralExperimental ?? activeEvalConfig.umbrales?.umbralRiesgo ?? 86}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>
                      Vetos críticos: GV &gt;{activeEvalConfig.reglasVeto?.maxGranoVerde ?? 10}%, GI &gt;{activeEvalConfig.reglasVeto?.maxGranoInmaduro ?? 5}%, RI &lt;{activeEvalConfig.reglasVeto?.minRendimientoIntegral ?? 75}%
                    </span>
                    {lotesDesaprobadosExcluidos.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setModalVerDesaprobadosExcluidos(true)}
                        className="inline-flex items-center gap-1 font-bold text-rose-600 hover:text-rose-800 underline cursor-pointer"
                        title="Ver detalles de lotes desaprobados excluidos"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{lotesDesaprobadosExcluidos.length} lote(s) desaprobado(s) excluidos según este criterio (Ver detalles)</span>
                      </button>
                    ) : (
                      <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>0 lotes desaprobados</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Botones de Cambio Rápido entre los 3 Criterios Oficiales */}
              <div className="flex flex-wrap items-center gap-1.5 self-start md:self-auto shrink-0">
                <span className="text-[10px] text-slate-600 uppercase font-bold mr-1">Criterios:</span>
                {presetsEvaluacionList.map((preset) => {
                  const isCurrent = activeEvalConfig.id === preset.id || activeEvalConfig.nombre === preset.nombre;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleCambiarCriterioRapido(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                        isCurrent
                          ? "bg-amber-500 text-slate-950 font-black shadow-sm ring-1 ring-amber-400"
                          : "bg-slate-100 hover:bg-slate-200/70 text-slate-700 border border-slate-300"
                      }`}
                      title={preset.descripcion}
                    >
                      {isCurrent && <CheckCircle2 className="w-3 h-3 text-slate-950" />}
                      <span>{preset.id === "CONFIG-EVAL-DEFAULT" ? "Estándar Molino/APIT" : preset.id === "CONFIG-EVAL-EXPORTACION" ? "Exigente Exportación" : "Flexible Campaña Alta"}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenConfigEvaluacion) onOpenConfigEvaluacion();
                    else setIsInternalConfigEvaluacionOpen(true);
                  }}
                  title="Ajustar pesos de 24 parámetros y umbrales detallados en Ajustes"
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-slate-700 border border-slate-300 cursor-pointer transition-colors"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* BARRA DE FILTRO Y BÚSQUEDA RÁPIDA EN BANDEJA */}
            <div className="bg-slate-875 px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-600 font-semibold text-[11px] mr-1">Filtrar:</span>
                <button
                  type="button"
                  onClick={() => setFiltroCalidadBandeja("TODOS")}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
                    filtroCalidadBandeja === "TODOS"
                      ? "bg-amber-500 text-slate-950"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  Todos ({lotesDisponibles.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroCalidadBandeja("APROBADO")}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
                    filtroCalidadBandeja === "APROBADO"
                      ? "bg-emerald-500 text-slate-950"
                      : "bg-slate-100 text-emerald-700 hover:bg-slate-200/70"
                  }`}
                >
                  Aptos ({conteoCalidadBandeja.aptos})
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroCalidadBandeja("OBSERVADO")}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
                    filtroCalidadBandeja === "OBSERVADO"
                      ? "bg-amber-500 text-slate-950"
                      : "bg-slate-100 text-amber-700 hover:bg-slate-200/70"
                  }`}
                >
                  Observados ({conteoCalidadBandeja.obs})
                </button>
                {conteoCalidadBandeja.exp > 0 && (
                  <button
                    type="button"
                    onClick={() => setFiltroCalidadBandeja("EXPERIMENTAL")}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1.5 ${
                      filtroCalidadBandeja === "EXPERIMENTAL"
                        ? "bg-orange-500 text-slate-950 font-black"
                        : "bg-slate-100 text-orange-600 hover:bg-slate-200/70"
                    }`}
                  >
                    <span>Experimental ({conteoCalidadBandeja.exp})</span>
                    {conteoCalidadBandeja.expPendientes > 0 && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                        filtroCalidadBandeja === "EXPERIMENTAL"
                          ? "bg-slate-50 text-amber-700"
                          : "bg-amber-100 text-amber-700 border border-amber-300"
                      }`}>
                        {conteoCalidadBandeja.expPendientes} por aprobar
                      </span>
                    )}
                  </button>
                )}
                {lotesDesaprobadosExcluidos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setModalVerDesaprobadosExcluidos(true)}
                    className="px-2.5 py-1 rounded-lg font-bold text-[11px] bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 transition-colors cursor-pointer flex items-center gap-1"
                    title="Ver los lotes que resultan desaprobados bajo este criterio"
                  >
                    <ShieldAlert className="w-3 h-3 text-rose-600" />
                    <span>Desaprobados ({lotesDesaprobadosExcluidos.length})</span>
                  </button>
                )}
              </div>

              <div className="relative min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={busquedaBandejaLotes}
                  onChange={(e) => setBusquedaBandejaLotes(e.target.value)}
                  placeholder="Buscar lote, cliente, variedad..."
                  className="w-full pl-8 pr-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {lotesDisponibles.length === 0 ? (
              <div className="p-8 text-center text-slate-600 text-xs">
                No hay lotes pendientes por programar en este momento. Suba o registre lotes en la pestaña <strong>Recepción</strong>.
              </div>
            ) : lotesBandejaFiltrados.length === 0 ? (
              <div className="p-8 text-center text-slate-600 text-xs flex flex-col items-center justify-center gap-2">
                <span>No se encontraron lotes pendientes con los filtros aplicados.</span>
                <button
                  type="button"
                  onClick={() => {
                    setFiltroCalidadBandeja("TODOS");
                    setBusquedaBandejaLotes("");
                  }}
                  className="px-3 py-1 rounded bg-slate-100 text-amber-700 hover:bg-slate-200/70 font-bold text-[11px] cursor-pointer"
                >
                  Ver todos los {lotesDisponibles.length} lotes
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse text-slate-800">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-[10px] uppercase font-bold text-slate-700">
                      <th className="py-2.5 px-3 text-center"># PRIO</th>
                      <th className="py-2.5 px-3 text-left">CÓDIGO LOTE</th>
                      <th className="py-2.5 px-3 text-center">F. INGRESO</th>
                      <th className="py-2.5 px-3 text-center">DÍAS ESPERA</th>
                      <th className="py-2.5 px-3 text-center">DÍAS RESISTENCIA</th>
                      <th className="py-2.5 px-3 text-left">CLIENTE / AGRICULTOR</th>
                      <th className="py-2.5 px-3 text-left">VARIEDAD</th>
                      <th className="py-2.5 px-3 text-center">HUMEDAD</th>
                      <th className="py-2.5 px-3 text-center">SACOS DISP.</th>
                      <th className="py-2.5 px-3 text-center">PESO (KG)</th>
                      <th className="py-2.5 px-3 text-center">RIESGO</th>
                      <th className="py-2.5 px-3 text-center">CALIDAD / APTITUD</th>
                      <th className="py-2.5 px-3 text-center">ACCIÓN DIRECTA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {lotesBandejaFiltrados.map((l, idx) => {
                      const pInfo = (l as any).prioridadInfo || prioridadMap.get((l.LOTE_ID || "").trim().toLowerCase());
                      const apt = (l as any).aptitudInfo || verificarAptitudProgramacionLote(l, (analisisSincronizados || []).find(a => compareLoteCodes(a.LOTE_ID, l.LOTE_ID)), undefined, activeEvalConfig);
                      const ah = (analisisSincronizados || []).find(a => compareLoteCodes(a.LOTE_ID, l.LOTE_ID));
                      const humVal = ah?.HUMEDADES ?? l.HUM ?? l.HUMEDAD ?? 14.0;
                      const resMetrics = obtenerMetricasResistenciaLote(
                        Number(humVal),
                        l.FECHA_INGRESO,
                        activePrioConfig,
                        undefined,
                        l
                      );
                      const saldo = calcularSaldoDisponibleLoteParaBatch(
                        l.LOTE_ID,
                        lotesSincronizados,
                        programaciones,
                        batches,
                        batchLotes,
                        editingProgId,
                        batchCorrelativo
                      );
                      const sacosDisp = saldo.sacosDisponibles > 0 ? saldo.sacosDisponibles : (Number(l.SACOS) || 0);
                      const pesoDisp = saldo.pesoDisponibleKg > 0 ? saldo.pesoDisponibleKg : (Number(l.PESO_KG) || sacosDisp * 50);
                      const esApto = apt?.esProgramable && (apt?.estadoMacro === "APROBADO" || apt?.estadoMacro === "OBSERVADO" || apt?.estadoMacro === "EXPERIMENTAL");

                      return (
                        <tr key={l.LOTE_ID || idx} className="hover:bg-slate-100 transition-colors">
                          <td className="py-2.5 px-3 text-center font-mono font-black text-amber-700">
                            #{pInfo?.posicion ?? idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-black text-cyan-700">
                            {l.LOTE_ID}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-700">
                            {l.FECHA_INGRESO || "-"}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded font-mono font-bold text-[11px] ${
                              resMetrics.esCritico
                                ? "bg-rose-50 text-rose-700 border border-rose-300"
                                : resMetrics.esAlerta
                                ? "bg-amber-50 text-amber-700 border border-amber-300"
                                : "bg-slate-100 text-slate-800 border border-slate-300"
                            }`}>
                              {resMetrics.diasEnEspera}d
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="px-2 py-0.5 rounded bg-cyan-50 text-cyan-700 border border-cyan-300 font-mono font-bold text-[11px]">
                              {resMetrics.diasResistencia}d máx
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {l.CLIENTE || "SIN CLIENTE"}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {l.VARIEDAD || "-"}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-cyan-700">
                            {Number(humVal).toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-900">
                            {sacosDisp.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-amber-700 font-bold">
                            {pesoDisp.toLocaleString()} kg
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              pInfo?.nivelRiesgo === "EMERGENCIA"
                                ? "bg-rose-600 text-white"
                                : pInfo?.nivelRiesgo === "ALTO"
                                ? "bg-orange-100 text-orange-700 border border-orange-300"
                                : pInfo?.nivelRiesgo === "MEDIO"
                                ? "bg-amber-100 text-amber-700 border border-amber-300"
                                : "bg-emerald-100 text-emerald-700 border border-emerald-300"
                            }`}>
                              {pInfo?.nivelRiesgo || "BAJO"}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {(() => {
                              const esExp = esLoteExperimental(l, apt);
                              const sustentoOk = estaSustentoAprobado(l);
                              const sustentoTexto = l.AUTORIZACION_EXPERIMENTAL?.sustento || l.SUSTENTO_EXPERIMENTAL || "";

                              return (
                                <div className="flex flex-col items-center gap-1">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    apt?.estadoMacro === "APROBADO"
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-300"
                                      : apt?.estadoMacro === "OBSERVADO"
                                      ? "bg-amber-50 text-amber-700 border border-amber-300"
                                      : esExp
                                      ? "bg-orange-50 text-orange-700 border border-orange-300"
                                      : "bg-rose-50 text-rose-700 border border-rose-300"
                                  }`}>
                                    {apt?.estadoMacro === "APROBADO"
                                      ? `APROBADO (${apt?.porcentajeAprobacion ?? 100}%)`
                                      : apt?.estadoMacro === "OBSERVADO"
                                      ? `OBSERVADO (${apt?.porcentajeAprobacion ?? 90}%)`
                                      : esExp
                                      ? `EXPERIMENTAL (${apt?.porcentajeAprobacion ?? 86}%)`
                                      : `C/ OBSERVACIÓN (${apt?.porcentajeAprobacion ?? 0}%)`}
                                  </span>

                                  {/* Indicador de Estado del Sustento para Lotes Experimentales */}
                                  {esExp && (
                                    <div className="flex flex-col items-center">
                                      {sustentoOk ? (
                                        <button
                                          type="button"
                                          onClick={() => handleAbrirModalSustento(l, "ver")}
                                          title="Sustento técnico validado y aprobado. Clic para ver detalles."
                                          className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-300 hover:border-emerald-400 flex items-center gap-1 cursor-pointer transition-colors"
                                        >
                                          <CheckCircle2 className="w-3 h-3 text-emerald-700 shrink-0" />
                                          <span>Sustento Aprobado</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleAbrirModalSustento(l, "aprobar")}
                                          title="Sustento técnico pendiente de validación. Clic para revisar y aprobar."
                                          className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-300 hover:border-amber-400 flex items-center gap-1 cursor-pointer transition-colors animate-pulse"
                                        >
                                          <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                                          <span>Sustento Pendiente</span>
                                        </button>
                                      )}
                                      {sustentoTexto && (
                                        <span
                                          onClick={() => handleAbrirModalSustento(l, "ver")}
                                          title={`Sustento técnico: "${sustentoTexto}"`}
                                          className="text-[10px] text-slate-600 italic line-clamp-1 max-w-[150px] mt-0.5 cursor-pointer hover:text-slate-900"
                                        >
                                          "{sustentoTexto}"
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {(() => {
                              const esExp = esLoteExperimental(l, apt);
                              const sustentoOk = estaSustentoAprobado(l);

                              const ejecutarProgramacion = () => {
                                if (esExp && !sustentoOk) {
                                  handleAbrirModalSustento(l, "aprobar");
                                  setNotifMensaje(`⚠️ El lote experimental ${l.LOTE_ID} requiere que su sustento técnico sea aprobado antes de ser programado.`);
                                  setTimeout(() => setNotifMensaje(null), 4500);
                                  return;
                                }
                                const existentes = [
                                  ...(programaciones || []).map(p => p.batch),
                                  ...(batches || []).map(b => b.CORRELATIVO || b.BATCH_ID)
                                ];
                                const nextV = generarSiguienteCorrelativoV(existentes);
                                const nextCasoProg = calcularSiguienteNumeroBatch(programaciones, batches);
                                if (!batchCorrelativo) setBatchCorrelativo(nextV);
                                if (!casoNombre || esCodigoVaporizado(casoNombre) || (filasLote.length === 0 && (casoNombre === "1" && nextCasoProg !== "1"))) {
                                  setCasoNombre(nextCasoProg);
                                }
                                setViewMode("armador");
                                handleAgregarLoteAlBatch(l.LOTE_ID);
                              };

                              if (esExp) {
                                return (
                                  <div className="flex flex-col items-center gap-1.5 py-0.5 min-w-[200px]">
                                    {/* ACCIONES DE SUSTENTO OBLIGATORIAS: APROBAR, EDITAR O RECHAZAR */}
                                    <div className="flex items-center justify-center gap-1 bg-slate-50 p-1 rounded-lg border border-slate-200 shadow-inner w-full">
                                      {/* APROBAR SUSTENTO */}
                                      <button
                                        type="button"
                                        onClick={() => handleAprobarDirectoSustento(l)}
                                        title={sustentoOk ? "Sustento técnico validado y aprobado (clic para revalidar)" : "Aprobar sustento técnico para habilitar la programación del lote"}
                                        className={`px-2 py-1 rounded text-[10px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer ${
                                          sustentoOk
                                            ? "bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-400"
                                            : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 active:scale-95"
                                        }`}
                                      >
                                        <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                                        <span>{sustentoOk ? "Aprobado" : "Aprobar"}</span>
                                      </button>

                                      {/* EDITAR SUSTENTO */}
                                      <button
                                        type="button"
                                        onClick={() => handleAbrirModalSustento(l, "editar")}
                                        title="Editar el sustento técnico o condición de uso para corregir inconsistencias"
                                        className="px-2 py-1 rounded text-[10px] font-black bg-slate-100 hover:bg-amber-100 hover:text-amber-800 text-slate-700 border border-slate-300 flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
                                      >
                                        <Edit3 className="w-3 h-3 text-amber-700" />
                                        <span>Editar</span>
                                      </button>

                                      {/* RECHAZAR SUSTENTO */}
                                      <button
                                        type="button"
                                        onClick={() => handleAbrirModalSustento(l, "rechazar")}
                                        title="Rechazar sustento: revoca la condición experimental y desaprueba el lote para evitar programarlo con sustento erróneo"
                                        className="px-2 py-1 rounded text-[10px] font-black bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
                                      >
                                        <XCircle className="w-3 h-3 text-rose-600" />
                                        <span>Rechazar</span>
                                      </button>
                                    </div>

                                    {/* BOTÓN PROGRAMAR LOTE: HABILITADO SOLO SI EL SUSTENTO ESTÁ APROBADO */}
                                    {sustentoOk ? (
                                      <button
                                        type="button"
                                        onClick={ejecutarProgramacion}
                                        className="w-full px-3 py-1 rounded-lg font-black text-[11px] inline-flex items-center justify-center gap-1 shadow bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer transition-all active:scale-95"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>Programar Lote</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleAbrirModalSustento(l, "aprobar")}
                                        title="Debe aprobar o corregir el sustento técnico antes de programar este lote experimental para evitar errores en planta"
                                        className="w-full px-2.5 py-1 rounded-lg font-bold text-[10px] inline-flex items-center justify-center gap-1 shadow bg-slate-100 text-amber-700 border border-amber-300 hover:bg-amber-100 cursor-pointer transition-all"
                                      >
                                        <Lock className="w-3 h-3 text-amber-700" />
                                        <span>Aprobar Sustento 1°</span>
                                      </button>
                                    )}
                                  </div>
                                );
                              }

                              return (
                                <button
                                  type="button"
                                  onClick={ejecutarProgramacion}
                                  className={`px-3 py-1 rounded-lg font-black text-[11px] inline-flex items-center gap-1 shadow transition-all cursor-pointer ${
                                    esApto
                                      ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
                                      : "bg-amber-500 hover:bg-amber-400 text-slate-950 ring-1 ring-amber-300"
                                  }`}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{esApto ? "Programar Lote" : "Programar / Autorizar"}</span>
                                </button>
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VISTA 2: ARMADOR INTERACTIVO DE BATCH (FORMATO EXCEL OFICIAL - IMAGEN 1)  */}
      {/* ========================================================================= */}
      {viewMode === "armador" && (
        <div className="space-y-6">
          {/* Top Actions & Navigation Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-700 font-bold">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span>PROGRAMACIÓN Y FORMULACIÓN DE BATCH</span>
                  {editingProgId && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-700 border border-amber-300 text-xs font-bold font-mono">
                      Editando {batchCorrelativo} ({casoNombre})
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-600">
                  Seleccione primero los lotes pendientes en orden de prioridad y formule el balance de autoclave de {capacidadMaximaTn} TN.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsModalCriteriosOpen(true)}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow cursor-pointer"
                title="Configurar tolerancias máximas permitidas de desviación y reglas de unión"
              >
                <Sliders className="w-3.5 h-3.5 text-amber-700" />
                Criterios de Tolerancia
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingProgId(null);
                  setViewMode("resumen");
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                {editingProgId ? "Cancelar / Volver" : "Volver al Resumen"}
              </button>
              <button
                type="button"
                onClick={() => handleGuardarProgramacion(false)}
                className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 shadow active:scale-95 cursor-pointer transition-all"
              >
                <Save className="w-4 h-4" />
                {editingProgId ? "Actualizar Batch Maestro" : "Guardar Batch Oficial"}
              </button>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* SECCIÓN 1 (PRIMERA PARTE): MATRIZ COMPLETA DE PRIORIZACIÓN DE LOTES PENDIENTES */}
          {/* ========================================================================= */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4 shadow-xl">
            {/* Header & Description */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 font-black text-xs uppercase tracking-wider">
                    PARTE 1
                  </span>
                  <span className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Layers className="w-4 h-4 text-amber-700" />
                    MATRIZ COMPLETA DE PRIORIZACIÓN (LOTES PENDIENTES)
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Revise los lotes pendientes en orden estricto de prelación oficial (<strong>#1 a #{lotesDisponibles.length}</strong>). Seleccione con checkbox o agregue directamente para armar la mezcla de 35 TN.
                </p>
              </div>

              {/* View Switcher & Quick Suggestions */}
              <div className="flex flex-wrap items-center gap-2">
                {filasLote.length > 0 && clientePrincipal !== "Sin Cliente" && (
                  <label className="flex items-center gap-1.5 text-xs text-cyan-700 bg-cyan-50 px-2.5 py-1.5 rounded-lg border border-cyan-300 cursor-pointer shadow-sm hover:bg-cyan-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={soloMismoClienteFiltro}
                      onChange={e => setSoloMismoClienteFiltro(e.target.checked)}
                      className="rounded accent-cyan-500 cursor-pointer"
                    />
                    <span>Solo <strong>{clientePrincipal}</strong></span>
                  </label>
                )}

                {sugerenciasLotesSemejantes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsModalSugerenciasOpen(!isModalSugerenciasOpen)}
                    className="px-2.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                    {sugerenciasLotesSemejantes.length} Semejantes
                  </button>
                )}

                {/* View Switcher: Tabla vs Tarjetas vs Chips */}
                <div className="inline-flex bg-slate-50 p-0.5 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setVistaSelectorModo("TABLA")}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      vistaSelectorModo === "TABLA"
                        ? "bg-amber-500 text-slate-950 shadow-sm"
                        : "text-slate-600 hover:text-slate-800"
                    }`}
                    title="Vista de Tabla Analítica Completa (Recomendada)"
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>Tabla Completa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVistaSelectorModo("TARJETAS")}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      vistaSelectorModo === "TARJETAS"
                        ? "bg-amber-500 text-slate-950 shadow-sm"
                        : "text-slate-600 hover:text-slate-800"
                    }`}
                    title="Vista de Tarjetas con datos analíticos"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Tarjetas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVistaSelectorModo("COMPACTO")}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      vistaSelectorModo === "COMPACTO"
                        ? "bg-amber-500 text-slate-950 shadow-sm"
                        : "text-slate-600 hover:text-slate-800"
                    }`}
                    title="Vista de Chips Compactos"
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>Chips</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 text-xs">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={busquedaSelectorLotes}
                  onChange={e => setBusquedaSelectorLotes(e.target.value)}
                  placeholder="Buscar lote, cliente, silo..."
                  className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-7 py-1.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-amber-500 transition-colors"
                />
                {busquedaSelectorLotes && (
                  <button
                    type="button"
                    onClick={() => setBusquedaSelectorLotes("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Nivel de Riesgo Filter */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <span className="text-slate-600 text-[11px] font-bold shrink-0">Riesgo:</span>
                <select
                  value={filtroRiesgoSelector}
                  onChange={e => setFiltroRiesgoSelector(e.target.value)}
                  className="bg-transparent text-slate-800 text-xs focus:outline-none w-full cursor-pointer font-medium"
                >
                  <option value="TODOS" className="bg-white text-slate-900">Todos los Riesgos</option>
                  <option value="EMERGENCIA" className="bg-white text-rose-600 font-bold">🚨 Emergencia</option>
                  <option value="ALTO" className="bg-white text-red-600">🔴 Alto Riesgo</option>
                  <option value="MEDIO" className="bg-white text-amber-700">🟡 Medio Riesgo</option>
                  <option value="BAJO" className="bg-white text-emerald-700">🟢 Bajo Riesgo</option>
                </select>
              </div>

              {/* Calidad / Aptitud Filter */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <span className="text-slate-600 text-[11px] font-bold shrink-0">Aptitud:</span>
                <select
                  value={filtroCalidadSelector}
                  onChange={e => setFiltroCalidadSelector(e.target.value)}
                  className="bg-transparent text-slate-800 text-xs focus:outline-none w-full cursor-pointer font-medium"
                >
                  <option value="TODOS" className="bg-white text-slate-900">Todas las Aptitudes</option>
                  <option value="APROBADO" className="bg-white text-emerald-700">✓ Aprobados</option>
                  <option value="OBSERVADO" className="bg-white text-amber-700">⚠️ Observados</option>
                  <option value="EXPERIMENTAL" className="bg-white text-cyan-700">🧪 Experimentales</option>
                  <option value="REQUIERE_AUTORIZACION" className="bg-white text-rose-600">⚡ Con Observación / Autorización</option>
                </select>
              </div>

              {/* Variety Filter */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <span className="text-slate-600 text-[11px] font-bold shrink-0">Variedad:</span>
                <select
                  value={filtroVariedadSelector}
                  onChange={e => setFiltroVariedadSelector(e.target.value)}
                  className="bg-transparent text-slate-800 text-xs focus:outline-none w-full cursor-pointer font-medium"
                >
                  <option value="TODAS" className="bg-white text-slate-900">Todas las Variedades</option>
                  {variedadesDisponiblesSelector.map(v => (
                    <option key={v} value={v} className="bg-white text-slate-900">{v}</option>
                  ))}
                </select>
              </div>

              {/* Sort Filter */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <SlidersHorizontal className="w-3 h-3 text-slate-600 shrink-0" />
                <select
                  value={ordenSelectorLotes}
                  onChange={e => setOrdenSelectorLotes(e.target.value as any)}
                  className="bg-transparent text-slate-800 text-xs focus:outline-none w-full cursor-pointer font-medium"
                >
                  <option value="PRIORIDAD" className="bg-white text-slate-900">⚡ Orden: Prioridad Oficial</option>
                  <option value="HUMEDAD_ASC" className="bg-white text-slate-900">💧 Humedad: Menor a Mayor</option>
                  <option value="HUMEDAD_DESC" className="bg-white text-slate-900">💧 Humedad: Mayor a Menor</option>
                  <option value="ENTERO_DESC" className="bg-white text-slate-900">🌾 % Entero: Mayor a Menor</option>
                  <option value="SACOS_DESC" className="bg-white text-slate-900">📦 Mayor Volumen (Sacos)</option>
                </select>
              </div>
            </div>

            {/* Selection & Autoclave Load Summary Bar */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={handleToggleSelectAllArmador}
                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-800 rounded-lg border border-slate-300 font-bold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <input
                    type="checkbox"
                    readOnly
                    checked={selectedLoteIdsInArmador.length > 0 && selectedLoteIdsInArmador.length === lotesSelectorFiltrados.length}
                    className="accent-amber-500 rounded"
                  />
                  <span>
                    {selectedLoteIdsInArmador.length > 0 && selectedLoteIdsInArmador.length === lotesSelectorFiltrados.length
                      ? "Deseleccionar Todos"
                      : "Seleccionar Visibles"}
                  </span>
                </button>

                {statsSeleccionArmador ? (
                  <div className="flex items-center gap-2 font-mono text-[11px] bg-amber-50 text-amber-700 px-3 py-1 rounded-lg border border-amber-300">
                    <span className="font-black">{statsSeleccionArmador.count} lote(s) seleccionados:</span>
                    <span>{statsSeleccionArmador.totalSacos.toLocaleString()} sacos</span>
                    <span>•</span>
                    <span>{(Number(statsSeleccionArmador.totalTn) || 0).toFixed(2)} TN ({statsSeleccionArmador.totalKg.toLocaleString()} kg)</span>
                    <span>•</span>
                    <span>P(H) est: {statsSeleccionArmador.humProm}%</span>
                  </div>
                ) : (
                  <span className="text-slate-600 text-[11px]">
                    Mostrando <strong>{lotesSelectorFiltrados.length}</strong> de <strong>{lotesDisponibles.length}</strong> lotes pendientes. Marque los checkboxes para carga masiva.
                  </span>
                )}
              </div>

              {/* Action Buttons for Selection */}
              <div className="flex items-center gap-2 flex-wrap">
                {selectedLoteIdsInArmador.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedLoteIdsInArmador([])}
                      className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-800 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Limpiar Selección ({selectedLoteIdsInArmador.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleCargarSeleccionadosAlBatchArmador}
                      className="px-4 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-lg text-xs flex items-center gap-1.5 shadow-md active:scale-95 transition-all cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>⚡ Cargar {selectedLoteIdsInArmador.length} Seleccionados al Batch</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleAutoLlenar35TN}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                    title="Seleccionar y calcular automáticamente lotes en orden de prioridad hasta completar 35,000 kg"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                    <span>⚡ Auto-Llenar Batch (35 TN)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Matrix Data Views */}
            {lotesSelectorFiltrados.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-500 space-y-1">
                <p className="text-sm font-bold text-slate-600">No se encontraron lotes pendientes con los filtros aplicados.</p>
                <p className="text-xs">Pruebe cambiando la búsqueda o restableciendo los filtros de riesgo y variedad.</p>
              </div>
            ) : vistaSelectorModo === "TABLA" ? (
              /* ================= MODE 1: FULL ANALYTICAL TABLE VIEW ================= */
              <div className="overflow-x-auto max-h-[480px] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 text-slate-700 font-bold sticky top-0 z-10 border-b border-slate-200 text-[11px]">
                    <tr>
                      <th className="p-2 text-center w-8">
                        <input
                          type="checkbox"
                          checked={selectedLoteIdsInArmador.length > 0 && selectedLoteIdsInArmador.length === lotesSelectorFiltrados.length}
                          onChange={handleToggleSelectAllArmador}
                          className="accent-amber-500 rounded cursor-pointer"
                        />
                      </th>
                      <th className="p-2 text-center w-16">Prio</th>
                      <th className="p-2 text-center w-14">Score</th>
                      <th className="p-2">Lote ID</th>
                      <th className="p-2">Fecha Ingreso</th>
                      <th className="p-2 text-center bg-amber-50 text-amber-700 border-x border-slate-200" title="Días transcurridos en espera desde la fecha de ingreso">
                        Días en Espera
                      </th>
                      <th className="p-2 text-center bg-cyan-50 text-cyan-700 border-r border-slate-200" title="Días de resistencia máxima según humedad (Configuración Maestra)">
                        Días Resistencia
                      </th>
                      <th className="p-2">Cliente / Molino</th>
                      <th className="p-2">Variedad</th>
                      <th className="p-2">Ubicación</th>
                      <th className="p-2 text-right">Sacos</th>
                      <th className="p-2 text-right">Peso (TN)</th>
                      <th className="p-2 text-right">Humedad</th>
                      <th className="p-2 text-right">% Entero</th>
                      <th className="p-2 text-right">% Tiza (TT)</th>
                      <th className="p-2 text-right">% Mancha</th>
                      <th className="p-2 text-center">Aptitud</th>
                      <th className="p-2 text-center">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                    {lotesSelectorFiltrados.map((l, index) => {
                      const yaAgregadoEnEste = filasLote.some(f => f.loteId.trim().toLowerCase() === l.LOTE_ID.trim().toLowerCase());
                      const infoBatch = obtenerInfoLoteEnBatches(l.LOTE_ID, programaciones, batches, editingProgId, batchCorrelativo, null, editingOriginalBatchCode);
                      const yaEnOtroBatch = infoBatch.estaProgramado && !infoBatch.esMismoBatch;
                      const cli = l.CLIENTE || "Cliente";
                      const sacos = l.SACOS || 0;
                      const pesoTn = (Number(l.PESO_KG) || (sacos * 50)) / 1000;
                      
                      const ah = (analisisHumedos || []).find(a => (a.LOTE_ID || "").trim().toLowerCase() === l.LOTE_ID.trim().toLowerCase());
                      const humLote = Number(ah?.HUMEDADES ?? l.HUM ?? l.HUMEDAD ?? 14.0) || 14.0;
                      const pctEntero = typeof ah?.ENTERO === "number" ? ah.ENTERO : (ah?.ENTERO !== undefined && ah?.ENTERO !== null && !isNaN(Number(ah.ENTERO)) ? Number(ah.ENTERO) : null);
                      const pctTiza = typeof ah?.TT === "number" ? ah.TT : (ah?.TT !== undefined && ah?.TT !== null && !isNaN(Number(ah.TT)) ? Number(ah.TT) : null);
                      const pctMancha = typeof ah?.M === "number" 
                        ? ah.M 
                        : (ah?.M !== undefined && ah?.M !== null && !isNaN(Number(ah.M)) 
                          ? Number(ah.M) 
                          : ((ah as any)?.MANCHADO !== undefined && (ah as any)?.MANCHADO !== null && !isNaN(Number((ah as any).MANCHADO)) 
                            ? Number((ah as any).MANCHADO) 
                            : null));

                      const aptitud = verificarAptitudProgramacionLote(l, ah, undefined, activeEvalConfig);
                      const estaDeshabilitado = yaAgregadoEnEste || yaEnOtroBatch || !aptitud.esProgramable;

                      const pInfo = (l as any).prioridadInfo || prioridadMap.get((l.LOTE_ID || "").trim().toLowerCase());
                      const posPrio = pInfo?.posicion ?? (index + 1);
                      const esEmerg = pInfo?.esEmergencia || pInfo?.nivelRiesgo === "EMERGENCIA";
                      const scorePrio = Number(pInfo?.puntuacionFinal) || 0;
                      const resMetrics = obtenerMetricasResistenciaLote(humLote, l.FECHA_INGRESO, activePrioConfig, undefined, l);
                      const diasEspera = resMetrics.conteoDetenido ? resMetrics.diasEnEspera : (pInfo?.diasTranscurridos ?? resMetrics.diasEnEspera);
                      const diasResist = pInfo?.diasResistencia ?? resMetrics.diasResistencia;
                      const diasRest = pInfo?.diasRestantes ?? resMetrics.diasRestantes;
                      const isSelected = selectedLoteIdsInArmador.includes(l.LOTE_ID);

                      return (
                        <tr
                          key={l.LOTE_ID}
                          className={`hover:bg-slate-100 transition-colors ${
                            isSelected
                              ? "bg-amber-50 text-amber-900"
                              : yaAgregadoEnEste
                              ? "bg-cyan-50 text-cyan-800"
                              : yaEnOtroBatch
                              ? "opacity-50 line-through bg-slate-50"
                              : esEmerg
                              ? "bg-rose-50"
                              : ""
                          }`}
                        >
                          <td className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={estaDeshabilitado}
                              onChange={() => handleToggleSelectLoteArmador(l.LOTE_ID)}
                              className="accent-amber-500 rounded cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-black font-mono inline-block ${
                              esEmerg
                                ? "bg-rose-600 text-white animate-pulse"
                                : pInfo?.nivelRiesgo === "ALTO"
                                ? "bg-red-100 text-red-700 border border-red-300"
                                : pInfo?.nivelRiesgo === "MEDIO"
                                ? "bg-amber-100 text-amber-700 border border-amber-300"
                                : "bg-emerald-100 text-emerald-700 border border-emerald-300"
                            }`}>
                              #{posPrio}
                            </span>
                          </td>
                          <td className="p-2 text-center font-mono text-[11px] text-slate-600">
                            {typeof scorePrio === "number" && !isNaN(scorePrio) && scorePrio > 0 ? `${scorePrio.toFixed(0)}p` : "-"}
                          </td>
                          <td className="p-2 font-mono font-bold text-cyan-700">
                            <button
                              type="button"
                              onClick={() => onSelectLoteForFicha && onSelectLoteForFicha(l.LOTE_ID)}
                              className="hover:underline text-left cursor-pointer flex items-center gap-1"
                              title="Ver Ficha Técnica"
                            >
                              <span>{l.LOTE_ID}</span>
                              <FileSpreadsheet className="w-3 h-3 text-cyan-500 opacity-60 hover:opacity-100" />
                            </button>
                          </td>
                          <td className="p-2 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                            {l.FECHA_INGRESO || pInfo?.fechaIngreso || "-"}
                          </td>
                          <td className="p-2 text-center font-mono border-x border-slate-200 bg-white">
                            <span className={`px-1.5 py-0.5 rounded text-[11px] font-black border whitespace-nowrap ${
                              diasRest <= 0
                                ? "bg-rose-50 text-rose-700 border-rose-600 animate-pulse"
                                : diasRest <= 2
                                ? "bg-amber-50 text-amber-700 border-amber-600"
                                : "bg-white text-amber-700 border-amber-300"
                            }`}>
                              {diasEspera} {diasEspera === 1 ? "día" : "días"}
                            </span>
                          </td>
                          <td className="p-2 text-center font-mono border-r border-slate-200 bg-white">
                            <div className="inline-flex flex-col items-center">
                              <span className={`px-1.5 py-0.5 rounded text-[11px] font-black border whitespace-nowrap ${
                                diasRest <= 0
                                  ? "bg-rose-50 text-rose-700 border-rose-600"
                                  : diasRest <= 2
                                  ? "bg-amber-50 text-amber-700 border-amber-600"
                                  : "bg-cyan-50 text-cyan-700 border-cyan-300"
                              }`}>
                                {diasResist} {diasResist === 1 ? "día" : "días"}
                              </span>
                              <span className={`text-[9px] font-bold mt-0.5 leading-none whitespace-nowrap ${
                                diasRest <= 0 ? "text-rose-600" : diasRest <= 2 ? "text-amber-700" : "text-emerald-700"
                              }`}>
                                {diasRest > 0 ? `Quedan ${diasRest}d` : diasRest === 0 ? "🚨 Límite hoy" : `🚨 Vencido (${Math.abs(diasRest)}d)`}
                              </span>
                            </div>
                          </td>
                          <td className="p-2 max-w-[150px] truncate" title={cli}>
                            {cli}
                          </td>
                          <td className="p-2 text-amber-700 font-medium">
                            {l.VARIEDAD || "TINAJONES"}
                          </td>
                          <td className="p-2 font-mono text-slate-700">
                            {l.UBICACION || "PLANTA"}
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-amber-700">
                            {sacos.toLocaleString()}
                          </td>
                          <td className="p-2 text-right font-mono text-slate-700">
                            {(Number(pesoTn) || 0).toFixed(1)}
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-cyan-700">
                            {(Number(humLote) || 14.0).toFixed(1)}%
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-emerald-700">
                            {typeof pctEntero === "number" && !isNaN(pctEntero) ? `${pctEntero.toFixed(1)}%` : "-"}
                          </td>
                          <td className="p-2 text-right font-mono text-slate-700">
                            {typeof pctTiza === "number" && !isNaN(pctTiza) ? `${pctTiza.toFixed(1)}%` : "-"}
                          </td>
                          <td className="p-2 text-right font-mono text-slate-700">
                            {typeof pctMancha === "number" && !isNaN(pctMancha) ? `${pctMancha.toFixed(1)}%` : "-"}
                          </td>
                          <td className="p-2 text-center">
                            {aptitud.esProgramable ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-300">
                                {aptitud.label}
                              </span>
                            ) : (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-300">
                                No Apto
                              </span>
                            )}
                          </td>
                          <td className="p-2 text-center">
                            {yaAgregadoEnEste ? (
                              <span className="text-[11px] text-cyan-700 font-bold flex items-center justify-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" /> En Batch
                              </span>
                            ) : yaEnOtroBatch ? (
                              <span className="text-[10px] font-mono text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-300">
                                {infoBatch.batchCodigo}
                              </span>
                            ) : !aptitud.esProgramable ? (
                              <span className="text-[10px] text-rose-600 font-bold">Bloqueado</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAgregarLoteAlBatch(l.LOTE_ID)}
                                className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-xs font-bold flex items-center gap-1 shadow-sm mx-auto cursor-pointer transition-all active:scale-95"
                              >
                                <Plus className="w-3 h-3" /> Agregar
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : vistaSelectorModo === "TARJETAS" ? (
              /* ================= MODE 2: RICH CARDS VIEW ================= */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 max-h-[480px] overflow-y-auto p-1 pr-2">
                {lotesSelectorFiltrados.map((l, index) => {
                  const yaAgregadoEnEste = filasLote.some(f => f.loteId.trim().toLowerCase() === l.LOTE_ID.trim().toLowerCase());
                  const infoBatch = obtenerInfoLoteEnBatches(l.LOTE_ID, programaciones, batches, editingProgId, batchCorrelativo, null, editingOriginalBatchCode);
                  const yaEnOtroBatch = infoBatch.estaProgramado && !infoBatch.esMismoBatch;
                  const cli = l.CLIENTE || "Cliente";
                  const variedadLote = l.VARIEDAD || "TINAJONES";
                  const ubicacion = l.UBICACION || "PLANTA";
                  const sacos = l.SACOS || 0;
                  const pesoTn = (Number(l.PESO_KG) || (sacos * 50)) / 1000;
                  
                  const ah = (analisisHumedos || []).find(a => (a.LOTE_ID || "").trim().toLowerCase() === l.LOTE_ID.trim().toLowerCase());
                  const humLote = Number(ah?.HUMEDADES ?? l.HUM ?? l.HUMEDAD ?? 14.0) || 14.0;
                  const pctEntero = typeof ah?.ENTERO === "number" ? ah.ENTERO : (ah?.ENTERO !== undefined && ah?.ENTERO !== null && !isNaN(Number(ah.ENTERO)) ? Number(ah.ENTERO) : null);
                  const pctTiza = typeof ah?.TT === "number" ? ah.TT : (ah?.TT !== undefined && ah?.TT !== null && !isNaN(Number(ah.TT)) ? Number(ah.TT) : null);
                  const pctMancha = typeof ah?.M === "number" 
                    ? ah.M 
                    : (ah?.M !== undefined && ah?.M !== null && !isNaN(Number(ah.M)) 
                      ? Number(ah.M) 
                      : ((ah as any)?.MANCHADO !== undefined && (ah as any)?.MANCHADO !== null && !isNaN(Number((ah as any).MANCHADO)) 
                        ? Number((ah as any).MANCHADO) 
                        : null));
                  const pctImpurezas = typeof ah?.IMPUREZS === "number" 
                    ? ah.IMPUREZS 
                    : (ah?.IMPUREZS !== undefined && ah?.IMPUREZS !== null && !isNaN(Number(ah.IMPUREZS)) 
                      ? Number(ah.IMPUREZS) 
                      : ((ah as any)?.IMPUREZAS !== undefined && (ah as any)?.IMPUREZAS !== null && !isNaN(Number((ah as any).IMPUREZAS)) 
                        ? Number((ah as any).IMPUREZAS) 
                        : null));

                  const aptitud = verificarAptitudProgramacionLote(l, ah, undefined, activeEvalConfig);
                  const estaDeshabilitado = yaAgregadoEnEste || yaEnOtroBatch || !aptitud.esProgramable;

                  // Metadatos de priorización
                  const pInfo = (l as any).prioridadInfo || prioridadMap.get((l.LOTE_ID || "").trim().toLowerCase());
                  const posPrio = pInfo?.posicion ?? (index + 1);
                  const esEmerg = pInfo?.esEmergencia || pInfo?.nivelRiesgo === "EMERGENCIA";
                  const scorePrio = Number(pInfo?.puntuacionFinal) || 0;
                  const resMetrics = obtenerMetricasResistenciaLote(humLote, l.FECHA_INGRESO, activePrioConfig, undefined, l);
                  const diasEspera = resMetrics.conteoDetenido ? resMetrics.diasEnEspera : (pInfo?.diasTranscurridos ?? resMetrics.diasEnEspera);
                  const diasResist = pInfo?.diasResistencia ?? resMetrics.diasResistencia;
                  const diasRest = pInfo?.diasRestantes ?? resMetrics.diasRestantes;
                  const isSelected = selectedLoteIdsInArmador.includes(l.LOTE_ID);

                  // Diferencia de humedad con el batch actual
                  const diffHum = (promedioHumedadBatchActual !== null && promedioHumedadBatchActual !== undefined && !isNaN(promedioHumedadBatchActual)) 
                    ? (humLote - promedioHumedadBatchActual) 
                    : null;

                  return (
                    <div
                      key={l.LOTE_ID}
                      className={`p-3 rounded-xl border transition-all flex flex-col justify-between space-y-2.5 ${
                        isSelected
                          ? "bg-amber-50 border-amber-400 ring-1 ring-amber-400"
                          : yaAgregadoEnEste
                          ? "bg-white/95 border-cyan-300 shadow-lg shadow-cyan-500/20"
                          : yaEnOtroBatch
                          ? "bg-slate-50 border-slate-200 opacity-60"
                          : !aptitud.esProgramable
                          ? "bg-rose-50 border-rose-300 opacity-75"
                          : esEmerg
                          ? "bg-gradient-to-b from-rose-50 to-slate-50 border-rose-300 shadow-md ring-1 ring-rose-500/40"
                          : pInfo?.nivelRiesgo === "ALTO"
                          ? "bg-gradient-to-b from-red-50 to-slate-50 border-red-300"
                          : "bg-slate-50 hover:bg-slate-100 border-slate-200 hover:border-cyan-300 shadow-sm"
                      }`}
                    >
                      {/* Top Bar: Checkbox + Priority Badge + Score + Ubicación */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={estaDeshabilitado}
                            onChange={() => handleToggleSelectLoteArmador(l.LOTE_ID)}
                            className="accent-amber-500 rounded cursor-pointer disabled:opacity-40"
                          />
                          <span className={`px-2 py-0.5 rounded text-[11px] font-black font-mono tracking-tight flex items-center gap-1 ${
                            esEmerg
                              ? "bg-rose-600 text-white animate-pulse shadow-sm"
                              : pInfo?.nivelRiesgo === "ALTO"
                              ? "bg-red-100 text-red-700 border border-red-300"
                              : pInfo?.nivelRiesgo === "MEDIO"
                              ? "bg-amber-100 text-amber-700 border border-amber-300"
                              : "bg-emerald-100 text-emerald-700 border border-emerald-300"
                          }`}>
                            <span>#{posPrio}</span>
                            <span>{esEmerg ? "🚨 EMERG" : pInfo?.nivelRiesgo || "NORMAL"}</span>
                          </span>
                          {typeof scorePrio === "number" && !isNaN(scorePrio) && scorePrio > 0 && (
                            <span className="text-[10px] text-slate-600 font-mono" title="Puntuación de Priorización">
                              {scorePrio.toFixed(0)}p
                            </span>
                          )}
                        </div>

                        {/* Ubicación en Planta */}
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white text-slate-700 border border-slate-755 flex items-center gap-1 font-mono font-medium">
                          <Warehouse className="w-2.5 h-2.5 text-cyan-700" />
                          <span className="truncate max-w-[80px]">{ubicacion}</span>
                        </span>
                      </div>

                      {/* Header: Lote ID + Cliente + Variedad */}
                      <div>
                        <div className="flex items-baseline justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectLoteForFicha && onSelectLoteForFicha(l.LOTE_ID)}
                            className="font-mono font-black text-sm text-cyan-700 tracking-wide hover:underline cursor-pointer flex items-center gap-1"
                          >
                            <span>{l.LOTE_ID}</span>
                          </button>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-white text-amber-700 rounded border border-amber-300">
                            {variedadLote}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 font-medium truncate mt-0.5" title={cli}>
                          {cli}
                        </p>
                      </div>

                      {/* Technical Parameters Matrix Grid (Humedad, % Entero, % Tiza, % Mancha) */}
                      <div className="grid grid-cols-2 gap-1.5 bg-slate-50 p-2 rounded-lg border border-slate-200 text-[11px]">
                        {/* Humedad */}
                        <div className="flex flex-col">
                          <span className="text-[9px] font-bold text-slate-600 uppercase flex items-center gap-0.5">
                            <Droplets className="w-2.5 h-2.5 text-cyan-700" /> Humedad
                          </span>
                          <div className="flex items-baseline gap-1 font-mono font-bold text-slate-900">
                            <span className={humLote > 15 ? "text-amber-700" : "text-cyan-700"}>
                              {(Number(humLote) || 14.0).toFixed(1)}%
                            </span>
                            {typeof diffHum === "number" && !isNaN(diffHum) && (
                              <span className={`text-[9px] font-medium ${
                                Math.abs(diffHum) > 1.5 ? "text-amber-700 font-bold" : "text-slate-600"
                              }`} title="Diferencia con el promedio de humedad del batch actual">
                                ({diffHum >= 0 ? `+${diffHum.toFixed(1)}` : diffHum.toFixed(1)})
                              </span>
                            )}
                          </div>
                        </div>

                        {/* % Entero */}
                        <div className="flex flex-col">
                          <span className="text-[9px] font-bold text-slate-600 uppercase flex items-center gap-0.5">
                            🌾 % Entero
                          </span>
                          <span className={`font-mono font-bold ${
                            typeof pctEntero !== "number" || isNaN(pctEntero)
                              ? "text-slate-500"
                              : pctEntero >= 55
                              ? "text-emerald-700"
                              : "text-amber-700"
                          }`}>
                            {typeof pctEntero === "number" && !isNaN(pctEntero) ? `${pctEntero.toFixed(1)}%` : "N/D"}
                          </span>
                        </div>

                        {/* % Tiza */}
                        <div className="flex flex-col">
                          <span className="text-[9px] font-bold text-slate-600 uppercase">
                            ⚪ % Tiza (TT)
                          </span>
                          <span className={`font-mono font-bold ${
                            typeof pctTiza !== "number" || isNaN(pctTiza)
                              ? "text-slate-500"
                              : pctTiza > 4
                              ? "text-rose-600"
                              : "text-slate-800"
                          }`}>
                            {typeof pctTiza === "number" && !isNaN(pctTiza) ? `${pctTiza.toFixed(1)}%` : "N/D"}
                          </span>
                        </div>

                        {/* % Mancha / Impurezas */}
                        <div className="flex flex-col">
                          <span className="text-[9px] font-bold text-slate-600 uppercase">
                            🔴 % Mancha
                          </span>
                          <span className={`font-mono font-bold ${
                            typeof pctMancha !== "number" || isNaN(pctMancha)
                              ? "text-slate-500"
                              : pctMancha > 2
                              ? "text-rose-600"
                              : "text-slate-800"
                          }`}>
                            {typeof pctMancha === "number" && !isNaN(pctMancha) 
                              ? `${pctMancha.toFixed(1)}%` 
                              : (typeof pctImpurezas === "number" && !isNaN(pctImpurezas) ? `${pctImpurezas.toFixed(1)}% Imp` : "0.0%")}
                          </span>
                        </div>
                      </div>

                      {/* Footer: Volume (Sacos / TN) & Action Button */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                        <div className="text-[11px] font-mono font-bold text-slate-700 flex flex-wrap items-center gap-1">
                          <span className="text-amber-700">{sacos.toLocaleString()}s</span>
                          <span className="text-slate-500 text-[10px]">({(Number(pesoTn) || 0).toFixed(1)} TN)</span>
                          <span className="text-[10px] text-amber-700 bg-white px-1.5 py-0.5 rounded border border-slate-300">
                            ⏳ {diasEspera}d esp.
                          </span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                            diasRest <= 0 ? "bg-rose-50 text-rose-700 border-rose-600" : "bg-cyan-50 text-cyan-700 border-cyan-300"
                          }`}>
                            🛡️ {diasResist}d máx.
                          </span>
                        </div>

                        {/* Action Control */}
                        {yaAgregadoEnEste ? (
                          <span className="px-2.5 py-1 bg-cyan-50 text-cyan-700 border border-cyan-300 rounded-lg text-xs font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-cyan-700" />
                            En Batch
                          </span>
                        ) : yaEnOtroBatch ? (
                          <span className="px-2 py-1 bg-white text-amber-700 border border-amber-300 rounded-lg text-[11px] font-bold flex items-center gap-1 font-mono" title={`Asignado al Batch ${infoBatch.batchCodigo}`}>
                            <Lock className="w-3 h-3" />
                            {infoBatch.batchCodigo}
                          </span>
                        ) : !aptitud.esProgramable ? (
                          <span className="px-2 py-1 bg-rose-50 text-rose-600 border border-rose-300 rounded-lg text-[11px] font-bold flex items-center gap-1" title={aptitud.label}>
                            <AlertOctagon className="w-3 h-3" />
                            No Apto
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAgregarLoteAlBatch(l.LOTE_ID)}
                            className="px-3 py-1 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Agregar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ================= MODE 3: COMPACT CHIPS VIEW ================= */
              <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-1">
                {lotesSelectorFiltrados.map((l, index) => {
                  const yaAgregadoEnEste = filasLote.some(f => f.loteId.trim().toLowerCase() === l.LOTE_ID.trim().toLowerCase());
                  const infoBatch = obtenerInfoLoteEnBatches(l.LOTE_ID, programaciones, batches, editingProgId, batchCorrelativo, null, editingOriginalBatchCode);
                  const yaEnOtroBatch = infoBatch.estaProgramado && !infoBatch.esMismoBatch;
                  const cli = l.CLIENTE || "Cliente";
                  const ah = (analisisHumedos || []).find(a => a.LOTE_ID === l.LOTE_ID);
                  const humLote = ah?.HUMEDADES ?? l.HUM ?? l.HUMEDAD ?? 14.0;
                  const pctEntero = ah?.ENTERO;
                  const aptitud = verificarAptitudProgramacionLote(l, ah, undefined, activeEvalConfig);
                  const estaDeshabilitado = yaAgregadoEnEste || yaEnOtroBatch || !aptitud.esProgramable;

                  const pInfo = (l as any).prioridadInfo || prioridadMap.get((l.LOTE_ID || "").trim().toLowerCase());
                  const posPrio = pInfo?.posicion ?? (index + 1);
                  const esEmerg = pInfo?.esEmergencia || pInfo?.nivelRiesgo === "EMERGENCIA";

                  return (
                    <button
                      key={l.LOTE_ID}
                      onClick={() => handleAgregarLoteAlBatch(l.LOTE_ID)}
                      disabled={estaDeshabilitado}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 transition-all ${
                        yaAgregadoEnEste
                          ? "bg-slate-100 text-cyan-700 border border-cyan-300 cursor-not-allowed opacity-80"
                          : yaEnOtroBatch
                          ? "bg-white text-slate-500 border border-slate-200 cursor-not-allowed opacity-60 line-through"
                          : !aptitud.esProgramable
                          ? "bg-rose-50 text-rose-600 border border-rose-300 cursor-not-allowed opacity-70"
                          : esEmerg
                          ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 cursor-pointer shadow-md ring-1 ring-rose-500/50"
                          : "bg-slate-50 hover:bg-slate-200/70 text-cyan-700 border border-slate-300 hover:border-cyan-300 cursor-pointer shadow"
                      }`}
                      title={`Prioridad #${posPrio} | ${l.LOTE_ID} - ${cli} | Hum: ${humLote}% | % Entero: ${pctEntero ?? '-'}% | Sacos: ${l.SACOS || 0}s | Ubic: ${l.UBICACION || 'N/A'}`}
                    >
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-black leading-tight ${
                        esEmerg
                          ? "bg-rose-600 text-white animate-pulse"
                          : pInfo?.nivelRiesgo === "ALTO"
                          ? "bg-red-100 text-red-700 border border-red-300"
                          : pInfo?.nivelRiesgo === "MEDIO"
                          ? "bg-amber-100 text-amber-700 border border-amber-300"
                          : "bg-cyan-100 text-cyan-700 border border-cyan-300"
                      }`}>
                        #{posPrio}
                      </span>

                      <span className="flex items-center gap-1">
                        {yaEnOtroBatch ? (
                          <span className="text-[10px] text-amber-500 font-bold">🔒</span>
                        ) : !aptitud.esProgramable ? (
                          <span className="text-[10px] text-rose-600 font-bold">🚫</span>
                        ) : esEmerg ? (
                          <span className="text-[10px] text-rose-600 font-bold">🚨</span>
                        ) : (
                          <span className="text-[10px] text-emerald-700 font-bold">✓</span>
                        )}
                        <span>{l.LOTE_ID}</span>
                      </span>

                      {yaEnOtroBatch ? (
                        <span className="text-[9px] px-1 py-0.2 bg-amber-50 text-amber-700 rounded border border-amber-300">
                          {infoBatch.batchCodigo}
                        </span>
                      ) : (
                        <>
                          <span className="text-[10px] text-slate-600">({cli.length > 8 ? cli.substring(0, 8) + ".." : cli})</span>
                          <span className="text-[10px] text-cyan-700 font-sans">{(Number(humLote) || 14.0).toFixed(1)}%H</span>
                          <span className="text-[10px] text-amber-700 font-sans">{l.SACOS || 100}s</span>
                        </>
                      )}

                      {yaAgregadoEnEste ? (
                        <CheckCircle2 className="w-3 h-3 text-cyan-700" />
                      ) : yaEnOtroBatch ? (
                        <Lock className="w-3 h-3 text-slate-500" />
                      ) : (
                        <Plus className="w-3 h-3" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Panel Desplegable de Lotes Semejantes */}
            {isModalSugerenciasOpen && sugerenciasLotesSemejantes.length > 0 && (
              <div className="mt-3 p-3 bg-purple-50 rounded-xl border border-purple-300 space-y-2">
                <div className="flex items-center justify-between text-xs text-purple-700 font-bold">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    Lotes recomendados con menor desviación respecto a la mezcla ({clientePrincipal}):
                  </span>
                  <button
                    onClick={() => setIsModalSugerenciasOpen(false)}
                    className="text-[11px] text-purple-600 hover:text-purple-800"
                  >
                    Cerrar
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {sugerenciasLotesSemejantes.slice(0, 6).map((s, sIdx) => {
                    const sHum = Number(s.humedad ?? s.analisisH?.HUMEDADES ?? s.lote.HUM ?? 14.0) || 14.0;
                    const sDifHum = Number(s.diferenciaHumedad) || 0;
                    const sTT = Number(s.tt ?? s.analisisH?.TT ?? 1.5) || 1.5;
                    const sSim = s.porcentajeSimilitud ?? s.scoreSimilitud ?? 100;
                    return (
                      <div
                        key={`${s.lote.LOTE_ID}-${sIdx}`}
                        className="p-2 bg-white/95 rounded-lg border border-purple-300 text-xs flex items-center justify-between"
                      >
                        <div>
                          <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{s.lote.LOTE_ID}</span>
                            <span className="text-[10px] px-1.5 py-0.2 bg-emerald-50 text-emerald-700 rounded border border-emerald-300">
                              {sSim}% similar
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-600">
                            Hum: {sHum.toFixed(1)}% (Δ {sDifHum.toFixed(1)}%) | TT: {sTT.toFixed(1)}% | Ubic: {s.lote.UBICACION || "PLANTA"}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            handleAgregarLoteAlBatch(s.lote.LOTE_ID);
                          }}
                          className="px-2 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded text-[11px] font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Unir
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ========================================================================= */}
          {/* SECCIÓN 2: FORMULACIÓN & PROGRAMACIÓN DE BATCH OFICIAL (35 TN) */}
          {/* ========================================================================= */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 font-black text-xs uppercase tracking-wider">
                  PARTE 2
                </span>
                <span className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-amber-700" />
                  FORMULACIÓN & BALANCE PONDERADO DEL BATCH
                </span>
              </div>

              {/* Quick Actions & Model Cases Bar */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAutoLlenar35TN}
                  className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-300 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer active:scale-95"
                  title="Seleccionar y calcular automáticamente lotes del cliente hasta completar 35,000 kg"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                  <span>⚡ Auto-Llenar (35 TN)</span>
                </button>
                {filasLote.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilasLote([]);
                      if (!editingProgId) {
                        setCasoNombre(calcularSiguienteNumeroBatch(programaciones, batches));
                      }
                    }}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-800 border border-slate-300 hover:border-rose-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Vaciar Formulario
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetLotesPruebas}
                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-cyan-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                  title="Restablecer todos los lotes a estado ANALIZADO para continuar creando pruebas"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Habilitar Lotes</span>
                </button>
              </div>
            </div>

            {/* Client & Rules Info Banner */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-cyan-50 text-cyan-700 border border-cyan-300">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-600 block font-bold uppercase">Cliente Exclusivo del Batch</span>
                  <span className="font-mono font-black text-cyan-700 text-sm">
                    {clientePrincipal}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-300">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-600 block font-bold uppercase">Regla de Mezcla</span>
                  <span className="text-slate-800 font-semibold">
                    {criteriosUnion.exigirMismoCliente ? "Un solo cliente por Batch (Estricto)" : "Multicliente permitido"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border flex items-center gap-1.5 ${
                  evaluacionMezcla.esCompatible && evaluacionMezcla.mismoCliente
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                    : "bg-rose-50 text-rose-700 border-rose-300"
                }`}>
                  {evaluacionMezcla.esCompatible && evaluacionMezcla.mismoCliente ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      Homogeneidad Conforme (±{criteriosUnion.toleranciaHumedad}% Hum / ±{criteriosUnion.toleranciaTotalTrizado}% TT)
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      Desviaciones Excedidas en la Mezcla
                    </>
                  )}
                </span>
              </div>
            </div>

            {/* Header Inputs Form */}
            <div className="space-y-3">
              {/* Selector Visual de Tipo de Servicio de Programación (Exclusivo Armador de Batch) */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 shadow-inner space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-700 border border-amber-300 text-[10px] font-black uppercase tracking-wider">
                      DESTINO DE PROCESO
                    </span>
                    <span className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-700" />
                      ESPECIFICAR TIPO DE SERVICIO PARA LOS LOTES DEL BATCH:
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Servicio seleccionado: <strong className="text-amber-700 font-bold">{tipoServicioProg}</strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {TIPOS_SERVICIO_PROGRAMACION.map(serv => {
                    const isSelected = tipoServicioProg === serv.id;
                    return (
                      <button
                        key={serv.id}
                        type="button"
                        onClick={() => handleCambiarTipoServicio(serv.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                          isSelected
                            ? `${serv.badgeClass} ring-2 ring-amber-400 shadow-lg scale-[1.01]`
                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-800"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-black flex items-center gap-1.5">
                            <span>{serv.iconTag}</span>
                            <span className={isSelected ? "text-slate-900 font-black" : "font-bold"}>{serv.label}</span>
                          </span>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0" />
                          )}
                        </div>
                        <p className="text-[10px] leading-tight opacity-80 mt-1">
                          {serv.descripcion}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Grid de Campos del Formulario */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-12 gap-3 text-xs pt-1">
                <div className="col-span-2 sm:col-span-1 lg:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">BATCH</label>
                  <input
                    type="text"
                    value={casoNombre}
                    onChange={e => {
                      const val = e.target.value;
                      const digits = val.replace(/[^\d]/g, "");
                      setCasoNombre(digits || val.replace(/^(BATCH|BACTH|Batch|bacth|B)[\s\-_:]*/i, "").replace(/\(?PARTE\s*\d+\)?/gi, "").trim());
                    }}
                    placeholder="ej. 1"
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 font-bold text-amber-700 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>

                <div className="col-span-1 sm:col-span-1 lg:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">FECHA</label>
                  <input
                    type="date"
                    value={fechaProg}
                    onChange={e => setFechaProg(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-slate-800 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>

                <div className="col-span-1 sm:col-span-1 lg:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">TURNO</label>
                  <select
                    value={turnoProg}
                    onChange={e => setTurnoProg(e.target.value as "DIA" | "NOCHE")}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 font-bold text-slate-800 focus:outline-none focus:border-amber-500"
                  >
                    <option value="DIA">DÍA</option>
                    <option value="NOCHE">NOCHE</option>
                  </select>
                </div>

                <div className="col-span-1 sm:col-span-1 lg:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">CÓDIGO DE VAPORIZADO</label>
                  <input
                    type="text"
                    value={batchCorrelativo}
                    onChange={e => setBatchCorrelativo(e.target.value.toUpperCase())}
                    placeholder="Ingrese código de vaporizado"
                    className="w-full bg-amber-50 border border-amber-300 rounded-lg p-2 font-mono font-black text-amber-700 focus:outline-none focus:border-amber-500 text-sm"
                  />
                </div>

                <div className="col-span-1 sm:col-span-2 lg:col-span-3">
                  <label className="block text-[11px] font-black text-amber-700 mb-1 flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-amber-700" />
                    <span>TIPO DE SERVICIO</span>
                  </label>
                  <select
                    value={tipoServicioProg}
                    onChange={e => handleCambiarTipoServicio(e.target.value as TipoServicioProgramacion)}
                    className="w-full bg-white border-2 border-amber-300 rounded-lg p-2 font-black text-amber-700 focus:outline-none focus:border-amber-400 cursor-pointer text-xs"
                  >
                    {TIPOS_SERVICIO_PROGRAMACION.map(serv => (
                      <option key={serv.id} value={serv.id} className="bg-white text-slate-900 py-1">
                        {serv.iconTag} {serv.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-3 lg:col-span-12">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">OBSERVACIÓN DE PLANTA</label>
                  <input
                    type="text"
                    value={observacionProg}
                    onChange={e => setObservacionProg(e.target.value)}
                    placeholder="ej. LOTE CN HUMEDAD BAJA"
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-slate-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Batch Matrix Table (Exact Replica of User's Image 1) */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xl">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 bg-yellow-400 text-slate-950 font-black text-xs rounded">
                  {casoNombre}
                </span>
                <span className="text-xs font-bold text-slate-900">
                  Matriz Analítica & Balance Ponderado de Lotes
                </span>
              </div>
              <div className="text-xs font-mono font-bold">
                <span className="text-slate-600">Capacidad Autoclave: </span>
                <span className={`font-black ${(liveCalculos?.pesoTotalKg || 0) > capacidadMaximaKg ? "text-amber-700" : "text-emerald-700"}`}>
                  {(liveCalculos?.pesoTotalKg || 0).toLocaleString()} / {capacidadMaximaKg.toLocaleString()} kg ({((((liveCalculos?.pesoTotalKg || 0) / capacidadMaximaKg) * 100) || 0).toFixed(1)}%)
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold border-b border-slate-300 uppercase">
                    <th className="py-2.5 px-2 text-center border-r border-slate-200">LOTES</th>
                    <th className="py-2.5 px-2 text-left border-r border-slate-200 min-w-[130px]">CLIENTE</th>
                    <th className="py-2.5 px-2 text-left border-r border-slate-200 min-w-[100px]">VARIEDAD</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200">N° SACOS</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200">PESO (KG)</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 bg-amber-50 text-amber-700">SAC. PROG</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200 bg-amber-50 text-amber-700">PESO PROG</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200 text-cyan-700">P(H)</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">DESV. (HUM.)</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">BL. INT</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">B. PULIDO</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">Q.I</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">Q.B</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">T.T</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">T.P</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">T.PUN</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">M</th>
                    <th className="py-2.5 px-1.5 text-center border-r border-slate-200">TRIZ</th>
                    <th className="py-2.5 px-2 text-center border-r border-slate-200">CONDICION</th>
                    <th className="py-2.5 px-2 text-center">ACCIÓN</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                  {filasLote.length === 0 ? (
                    <tr>
                      <td colSpan={20} className="py-12 px-4 text-center text-slate-600 bg-white">
                        <div className="flex flex-col items-center justify-center gap-2.5 max-w-md mx-auto">
                          <div className="p-3 rounded-2xl bg-slate-100 border border-slate-300 text-amber-700 shadow-inner">
                            <Layers className="w-6 h-6" />
                          </div>
                          <div className="text-sm font-bold text-slate-900">
                            Espacios vacíos listos para nuevo Batch {batchCorrelativo ? `${batchCorrelativo} (${casoNombre})` : casoNombre}
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            No hay lotes precargados. Seleccione los lotes de la <strong className="text-amber-700 font-semibold">Matriz de Priorización de Lotes Pendientes</strong> arriba o use el botón <span className="text-cyan-700 font-semibold">"Unir"</span> para cargarlos a este Batch.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filasLote.map((fila, idx) => (
                      <tr key={`${fila.loteId}-${idx}`} className="hover:bg-slate-100 transition-colors">
                        <td className="py-2 px-2 text-center font-black text-cyan-700 border-r border-slate-200">
                          {fila.loteId}
                        </td>
                        <td className="py-2 px-2 text-left font-sans text-slate-700 border-r border-slate-200">
                          {fila.cliente}
                        </td>
                        <td className="py-2 px-2 text-left font-sans text-slate-700 border-r border-slate-200">
                          {fila.variedad}
                        </td>
                        {(() => {
                          const saldoInfo = calcularSaldoDisponibleLoteParaBatch(
                            fila.loteId,
                            lotesSincronizados,
                            programaciones,
                            batches,
                            batchLotes,
                            editingProgId,
                            batchCorrelativo,
                            editingOriginalBatchCode
                          );
                          const maxSacosDisp = (saldoInfo.sacosUsadosEnOtros > 0 || saldoInfo.sacosDisponibles > 0)
                            ? saldoInfo.sacosDisponibles
                            : (saldoInfo.originalSacos || fila.sacos || 0);
                          const maxPesoDisp = (saldoInfo.pesoUsadoEnOtros > 0 || saldoInfo.pesoDisponibleKg > 0)
                            ? saldoInfo.pesoDisponibleKg
                            : (saldoInfo.originalPesoKg || (maxSacosDisp * 50));
                          const tieneExceso = maxSacosDisp > 0 && fila.sacProg > maxSacosDisp;
                          const tieneExcesoPeso = maxPesoDisp > 0 && fila.pesoProg > (maxPesoDisp + 1.0);
                          const detalleStr = saldoInfo.detalleUso.length > 0
                            ? ` (ya asignados: ${saldoInfo.detalleUso.map(u => `${u.sacos} en ${u.batch}`).join(", ")})`
                            : "";

                          return (
                            <>
                              <td className="py-2 px-2 text-center text-slate-700 border-r border-slate-200" title={saldoInfo.sacosUsadosEnOtros > 0 ? `Total lote: ${saldoInfo.originalSacos} (${saldoInfo.sacosUsadosEnOtros} en otros batches)` : undefined}>
                                <span className="font-bold">{maxSacosDisp}</span>
                                {saldoInfo.sacosUsadosEnOtros > 0 && (
                                  <span className="block text-[9px] text-slate-500 font-mono">
                                    de {saldoInfo.originalSacos}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2 text-center text-slate-700 border-r border-slate-200" title={saldoInfo.pesoUsadoEnOtros > 0 ? `Total lote: ${saldoInfo.originalPesoKg.toLocaleString()} kg (${saldoInfo.pesoUsadoEnOtros.toLocaleString()} kg en otros batches)` : undefined}>
                                <span className="font-bold">{maxPesoDisp.toLocaleString()}</span>
                                {saldoInfo.pesoUsadoEnOtros > 0 && (
                                  <span className="block text-[9px] text-slate-500 font-mono">
                                    de {saldoInfo.originalPesoKg.toLocaleString()}
                                  </span>
                                )}
                              </td>

                              {/* Editable Sacos Programados */}
                              <td className="py-1.5 px-1 text-center border-r border-slate-200 bg-amber-50">
                                <div className="flex flex-col items-center">
                                  <input
                                    type="number"
                                    min={0}
                                    max={maxSacosDisp}
                                    value={fila.sacProg}
                                    onChange={e => handleActualizarFilaLote(fila.loteId, { sacProg: Number(e.target.value) || 0 })}
                                    className={`w-16 bg-white border ${tieneExceso ? "border-red-500 text-red-600 bg-red-50" : "border-slate-300 text-amber-700"} rounded text-center p-1 font-bold focus:outline-none focus:border-amber-500`}
                                    title={`Saldo disponible: ${maxSacosDisp} sacos${detalleStr}. Total lote: ${saldoInfo.originalSacos} sacos.`}
                                  />
                                  <span className={`text-[9px] mt-0.5 font-mono ${tieneExceso ? "text-red-600 font-bold" : "text-emerald-700 font-semibold"}`}>
                                    Máx: {maxSacosDisp}
                                  </span>
                                </div>
                              </td>

                              {/* Editable Peso Programado */}
                              <td className="py-1.5 px-1 text-center border-r border-slate-200 bg-amber-50">
                                <div className="flex flex-col items-center">
                                  <input
                                    type="number"
                                    min={0}
                                    max={maxPesoDisp}
                                    value={fila.pesoProg}
                                    onChange={e => handleActualizarFilaLote(fila.loteId, { pesoProg: Number(e.target.value) || 0 })}
                                    className={`w-20 bg-white border ${tieneExcesoPeso ? "border-red-500 text-red-600 bg-red-50" : "border-slate-300 text-amber-700"} rounded text-center p-1 font-bold focus:outline-none focus:border-amber-500`}
                                    title={`Peso disponible: ${maxPesoDisp.toLocaleString()} kg. Total lote: ${saldoInfo.originalPesoKg.toLocaleString()} kg.`}
                                  />
                                  <span className={`text-[9px] mt-0.5 font-mono ${tieneExcesoPeso ? "text-red-600 font-bold" : "text-emerald-700 font-semibold"}`}>
                                    Máx: {(maxPesoDisp / 1000).toFixed(1)} TN
                                  </span>
                                </div>
                              </td>
                            </>
                          );
                        })()}

                        {/* Quality Variables Inputs / Readouts */}
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.ph}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { ph: Number(e.target.value) || 0 })}
                            className="w-14 bg-white border border-slate-300 rounded text-center p-1 font-black text-cyan-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.desv}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { desv: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.blInt}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { blInt: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.blBlanco}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { blBlanco: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.qi}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { qi: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.qb}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { qb: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.tt}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { tt: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.tp}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { tp: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.tpun}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { tpun: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.m}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { m: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <input
                            type="number"
                            step="0.1"
                            value={fila.triz}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { triz: Number(e.target.value) || 0 })}
                            className="w-12 bg-white border border-slate-300 rounded text-center p-1 text-slate-700"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-center border-r border-slate-200">
                          <select
                            value={fila.condicion}
                            onChange={e => handleActualizarFilaLote(fila.loteId, { condicion: e.target.value as any })}
                            className="bg-white border border-slate-300 rounded text-[10px] p-1 font-bold text-slate-800"
                          >
                            <option value="APTO">APTO</option>
                            <option value="OBSERVADO">OBSERVADO</option>
                            <option value="NO APTO">NO APTO</option>
                          </select>
                        </td>

                        <td className="py-1.5 px-2 text-center">
                          <button
                            onClick={() => handleQuitarFilaLote(fila.loteId)}
                            className="p-1 rounded bg-slate-100 hover:bg-rose-100 text-rose-600 border border-slate-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}

                  {/* FILA DE SUMA EXACTA (Como en la Imagen 1) */}
                  {filasLote.length > 0 && (
                    <tr className="bg-slate-50 font-mono font-bold text-slate-900 border-t-2 border-slate-300">
                      <td colSpan={5} className="py-2.5 px-4 text-right uppercase tracking-wider text-slate-700">
                        SUMA:
                      </td>
                      <td className="py-2.5 px-2 text-center text-amber-700 font-black">
                        {liveCalculos.totalSacosProg}
                      </td>
                      <td className="py-2.5 px-2 text-center text-amber-700 font-black">
                        {liveCalculos.pesoTotalKg.toLocaleString()}
                      </td>
                      <td colSpan={13} className="py-2.5 px-2 text-slate-600 text-right text-[10px] font-sans">
                        Ponderación ponderada automática por peso programado
                      </td>
                    </tr>
                  )}

                  {/* FILA DE PROMEDIO EXACTA (Como en la Imagen 1 con fondo amarillo) */}
                  {filasLote.length > 0 && (
                    <tr className="bg-amber-50 border-t border-amber-300 font-mono font-black text-amber-700 text-xs">
                      <td colSpan={5} className="py-2.5 px-4 text-right uppercase tracking-widest">
                        <span className="bg-yellow-400 text-slate-950 px-2 py-0.5 rounded font-black">
                          PROMEDIO:
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-900 font-black">
                        {liveCalculos.totalSacosProg} sacos
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-900 font-black">
                        {liveCalculos.pesoTotalKg.toLocaleString()} kg
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-cyan-700 font-black text-sm bg-cyan-50">
                        {liveCalculos.promedios.ph}%
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.desv}
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.blInt}
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.blBlanco > 0 ? liveCalculos.promedios.blBlanco : "-"}
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.qi}%
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.qb}%
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.tt}%
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.tp}%
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.tpun}%
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.m}%
                      </td>
                      <td className="py-2.5 px-1.5 text-center text-slate-800">
                        {liveCalculos.promedios.triz}%
                      </td>
                      <td className="py-2.5 px-2 text-center font-black">
                        <span className={`px-2 py-0.5 rounded text-[10px] ${
                          liveCalculos.promedios.condicion === "APTO"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-300"
                            : "bg-rose-50 text-rose-700 border border-rose-300"
                        }`}>
                          {liveCalculos.promedios.condicion}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center"></td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* PANEL DE HOMOGENEIDAD & DESVIACIONES DEL BATCH (CONTROL DE TOLERANCIAS Y CALIDAD) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-50 border border-cyan-300 text-cyan-700 font-bold">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    Control de Homogeneidad & Desviaciones del Batch
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                      evaluacionMezcla.esCompatible && evaluacionMezcla.mismoCliente
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-300"
                        : "bg-rose-50 text-rose-700 border border-rose-300"
                    }`}>
                      {evaluacionMezcla.esCompatible && evaluacionMezcla.mismoCliente ? "Mezcla Homogénea Conforme" : "Desviaciones Críticas Detectadas"}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    Comprobación de desviación máxima de cada lote respecto al promedio ponderado del batch (Tolerancia Humedad: ±{criteriosUnion.toleranciaHumedad}%, T.T: ±{criteriosUnion.toleranciaTotalTrizado}%, Q.I: ±{criteriosUnion.toleranciaQuebradoInt}%, Q.B: ±{criteriosUnion.toleranciaQuebradoBlanco}%).
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsModalCriteriosOpen(true)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-amber-700 border border-slate-300 hover:border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Sliders className="w-3.5 h-3.5 text-amber-700" />
                Ajustar Tolerancias de Planta
              </button>
            </div>

            {/* Matrix of Tolerances & Max Deviations by Parameter */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {(evaluacionMezcla?.desviacionesPorParametro || []).map(p => {
                const desvMax = p.desviacionMaximaObservada ?? 0;
                const tol = p.toleranciaPermitida ?? 1.5;
                const isExceeded = desvMax > tol;
                return (
                  <div
                    key={p.parametro}
                    className={`p-3 rounded-xl border text-xs transition-all ${
                      isExceeded
                        ? "bg-rose-50 border-rose-300 text-rose-800"
                        : "bg-slate-100 border-slate-300 text-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-800">{p.nombre}</span>
                      <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold ${
                        isExceeded ? "bg-rose-100 text-rose-800" : "bg-emerald-50 text-emerald-700"
                      }`}>
                        Max: ±{tol}
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline justify-between font-mono">
                      <div>
                        <span className="text-[10px] text-slate-600 block">Promedio:</span>
                        <span className="font-bold text-slate-900 text-sm">{(Number(p.promedioBatch) || 0).toFixed(1)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-600 block">Desv. Máx:</span>
                        <span className={`font-black text-sm ${isExceeded ? "text-rose-600" : "text-emerald-700"}`}>
                          ±{(Number(desvMax) || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {isExceeded && (
                      <div className="mt-1.5 pt-1.5 border-t border-rose-850 text-[10px] text-rose-700 font-medium">
                        ⚠️ Excede por +{Math.max(0, (Number(desvMax) || 0) - (Number(tol) || 0)).toFixed(2)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Detailed Warnings Box if any */}
            {(evaluacionMezcla?.alertas || []).length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-amber-700 uppercase text-[11px]">
                  <AlertTriangle className="w-4 h-4" />
                  Alertas de Calidad & Homogeneidad en la Mezcla:
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-700">
                  {(evaluacionMezcla?.alertas || []).map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Technical Operating Parameters Determination Card (Matches Image 1 Text Rules) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left: System & AI Technical Recommendation based on Image 1 rules */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-purple-50 border border-purple-300 text-purple-600">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                        Recomendación Técnica del Sistema (IA & Matriz)
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                        parametrosRecomendados.modalidadPases === "2_PASES"
                          ? "bg-cyan-50 text-cyan-700 border-cyan-300"
                          : "bg-amber-50 text-amber-700 border-amber-300"
                      }`}>
                        {parametrosRecomendados.modalidadPases === "2_PASES" ? "2 PASES (ANTI-TRIZADO)" : "1 PASE (DIRECTO)"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Cálculo en base a los promedios de los lotes según reglas oficiales de planta
                    </p>
                  </div>
                </div>

                <button
                  onClick={aplicarRecomendacionIA}
                  className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-300 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer transition-colors active:scale-95"
                >
                  <Zap className="w-3.5 h-3.5 text-purple-600" />
                  Aplicar al Trabajo
                </button>
              </div>

              {/* Recommended KPI Values */}
              {parametrosRecomendados.modalidadPases === "2_PASES" ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Tarjeta 1° Pase IA */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-amber-300 relative">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-black text-amber-700 uppercase tracking-wider flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5" /> 1° Pase (Acondicionamiento)
                        </span>
                        <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">Pre-calentamiento</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <div className="text-[9px] text-slate-600 font-bold uppercase">Presión</div>
                          <div className="text-base font-black text-amber-700 font-mono mt-0.5">{parametrosRecomendados.presionPase1} <span className="text-[10px] font-normal">bar</span></div>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <div className="text-[9px] text-slate-600 font-bold uppercase">Reposo</div>
                          <div className="text-base font-black text-amber-700 font-mono mt-0.5">{parametrosRecomendados.tiempoReposoPase1} <span className="text-[10px] font-normal">min</span></div>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <div className="text-[9px] text-slate-600 font-bold uppercase">Esclusa</div>
                          <div className="text-base font-black text-amber-700 font-mono mt-0.5">V.{parametrosRecomendados.velExclusaPase1}</div>
                        </div>
                      </div>
                    </div>

                    {/* Tarjeta 2° Pase IA */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-cyan-300 relative">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-black text-cyan-700 uppercase tracking-wider flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5" /> 2° Pase (Gelatinización)
                        </span>
                        <span className="text-[9px] font-bold text-cyan-700 bg-cyan-50 px-1.5 py-0.5 rounded">Cocción Principal</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <div className="text-[9px] text-slate-600 font-bold uppercase">Presión</div>
                          <div className="text-base font-black text-cyan-700 font-mono mt-0.5">{parametrosRecomendados.presionPase2} <span className="text-[10px] font-normal">bar</span></div>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <div className="text-[9px] text-slate-600 font-bold uppercase">Reposo</div>
                          <div className="text-base font-black text-cyan-700 font-mono mt-0.5">{parametrosRecomendados.tiempoReposoPase2} <span className="text-[10px] font-normal">min</span></div>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <div className="text-[9px] text-slate-600 font-bold uppercase">Esclusa</div>
                          <div className="text-base font-black text-cyan-700 font-mono mt-0.5">V.{parametrosRecomendados.velExclusaPase2}</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Temp Secado IA */}
                  <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-300 flex items-center justify-between px-4">
                    <div className="text-xs text-slate-700 font-bold flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-amber-700" />
                      <span>Temperatura del Cilindro de Secado Recomendada:</span>
                    </div>
                    <div className="text-base font-black text-amber-700 font-mono">{parametrosRecomendados.tempSecadoC} °C</div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-slate-100 border border-slate-300">
                    <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Presión (DE.)</div>
                    <div className="text-xl font-black text-amber-700 mt-1 font-mono">{parametrosRecomendados.presionBar} bar</div>
                    <div className="text-[9px] text-slate-600 mt-0.5">Por Variedad y Humedad</div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-100 border border-slate-300">
                    <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Vel. Esclusa</div>
                    <div className="text-xl font-black text-amber-700 mt-1 font-mono">{parametrosRecomendados.velExclusa}</div>
                    <div className="text-[9px] text-slate-600 mt-0.5">A mayor presión, mayor vel.</div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-100 border border-slate-300">
                    <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">T. Reposo</div>
                    <div className="text-xl font-black text-amber-700 mt-1 font-mono">{parametrosRecomendados.tiempoReposoMin} MIN</div>
                    <div className="text-[9px] text-slate-600 mt-0.5">Por Blancura y Silos</div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-100 border border-slate-300">
                    <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Temp. Secado</div>
                    <div className="text-xl font-black text-amber-700 mt-1 font-mono">{parametrosRecomendados.tempSecadoC} °C</div>
                    <div className="text-[9px] text-slate-600 mt-0.5">Cilindro de Secado</div>
                  </div>
                </div>
              )}

              {/* Plant Technical Rules Text Box (Quoting Image 1) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2 text-slate-700">
                <div className="font-bold text-amber-700 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                  <Info className="w-3.5 h-3.5" />
                  Reglas Técnicas Oficiales de la Planta:
                </div>
                <ul className="space-y-1 text-[11px] text-slate-600 list-disc list-inside">
                  <li><strong>Presión:</strong> Se toma en cuenta la variedad y la humedad promedio P(H).</li>
                  <li><strong>Velocidad de Esclusa:</strong> Se toma en cuenta la presión (a mayor presión, mayor velocidad de esclusa).</li>
                  <li><strong>Tiempo en Reposo:</strong> Se toma en cuenta Blancura Integral, Blancura de Pulido, Humedad, Temp. inicial y Añejamiento de Silos.</li>
                  <li><strong>Modalidad 2 Pases:</strong> Recomendada automáticamente para lotes con humedad crítica (&lt;14.5%) o trizado elevado (&gt;1.5%) para salvaguardar el grano entero.</li>
                </ul>
                <div className="pt-2 border-t border-slate-200 text-[11px] text-purple-700 font-medium italic">
                  💡 {parametrosRecomendados.justificacion}
                </div>
              </div>
            </div>

            {/* Right: Supervisor Final Determination - 3 Industrial Stages */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-700">
                    <Gauge className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <span>PARÁMETROS DE OPERACIÓN - RECETA DEL SUPERVISOR</span>
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      Valores oficiales de planta para Vaporizado, Enfriamiento y Secado
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Preset V-364 Supervisor Button */}
                  <button
                    type="button"
                    onClick={aplicarRecetaSupervisorEjemplo}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-100 hover:bg-amber-100 text-amber-700 border border-amber-300 flex items-center gap-1 transition-all active:scale-95 cursor-pointer shadow-sm"
                    title="Cargar automáticamente los parámetros del ejemplo de supervisor (V-364)"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                    <span>Cargar Ejemplo Supervisor (V-364)</span>
                  </button>

                  {/* Selector de Modalidad: 1 Pase vs 2 Pases */}
                  <div className="flex items-center bg-slate-50 p-1 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setModalidadPasesDet("1_PASE")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        modalidadPasesDet === "1_PASE"
                          ? "bg-amber-500 text-slate-950 font-black shadow-md"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      1 Pase
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalidadPasesDet("2_PASES")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                        modalidadPasesDet === "2_PASES"
                          ? "bg-cyan-500 text-slate-950 font-black shadow-md"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <span>2 Pases</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* ======================================================== */}
              {/* ETAPA 1: ETAPA DE VAPORIZADO                            */}
              {/* ======================================================== */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-amber-300 space-y-3">
                <div className="flex items-center justify-between border-b border-amber-300 pb-1.5">
                  <span className="text-xs font-black text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-amber-700" />
                    ETAPA DE VAPORIZADO
                  </span>
                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-300">
                    {modalidadPasesDet === "2_PASES" ? "2 Pases de Inyección" : "Inyección Directa"}
                  </span>
                </div>

                {modalidadPasesDet === "2_PASES" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* 1° Pase */}
                    <div className="p-2.5 rounded-lg bg-white border border-amber-300 space-y-2">
                      <div className="text-[10px] font-black text-amber-700 uppercase tracking-wide">
                        1° Pase (Acondicionamiento)
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-600 font-bold mb-0.5">P (bar)</label>
                          <input
                            type="number"
                            step="0.05"
                            value={presionPase1Det}
                            onChange={e => setPresionPase1Det(Number(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-300 rounded-lg p-1.5 font-mono font-bold text-amber-700 text-xs focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-600 font-bold mb-0.5">Esc (RPM)</label>
                          <input
                            type="number"
                            step="1"
                            value={velExclPase1Det}
                            onChange={e => setVelExclPase1Det(Number(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-300 rounded-lg p-1.5 font-mono font-bold text-amber-700 text-xs focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-600 font-bold mb-0.5">Reposo (min)</label>
                          <input
                            type="number"
                            step="1"
                            value={tiempoReposoPase1Det}
                            onChange={e => setTiempoReposoPase1Det(Number(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-300 rounded-lg p-1.5 font-mono font-bold text-amber-700 text-xs focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 2° Pase */}
                    <div className="p-2.5 rounded-lg bg-white border border-cyan-300 space-y-2">
                      <div className="text-[10px] font-black text-cyan-700 uppercase tracking-wide">
                        2° Pase (Cocción Principal)
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-600 font-bold mb-0.5">P (bar)</label>
                          <input
                            type="number"
                            step="0.05"
                            value={presionPase2Det}
                            onChange={e => setPresionPase2Det(Number(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-300 rounded-lg p-1.5 font-mono font-bold text-cyan-700 text-xs focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-600 font-bold mb-0.5">Esc (RPM)</label>
                          <input
                            type="number"
                            step="1"
                            value={velExclPase2Det}
                            onChange={e => setVelExclPase2Det(Number(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-300 rounded-lg p-1.5 font-mono font-bold text-cyan-700 text-xs focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-600 font-bold mb-0.5">Reposo (min)</label>
                          <input
                            type="number"
                            step="1"
                            value={tiempoReposoPase2Det}
                            onChange={e => setTiempoReposoPase2Det(Number(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-300 rounded-lg p-1.5 font-mono font-bold text-cyan-700 text-xs focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        P: Presión (bar)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="0.05"
                          value={presionDet}
                          onChange={e => setPresionDet(Number(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-amber-700 text-sm focus:outline-none focus:border-amber-500"
                          placeholder="0.3"
                        />
                        <span className="absolute right-3 top-2 text-xs text-slate-500 font-bold">bar</span>
                      </div>
                      <div className="text-[10px] text-slate-600 mt-0.5">Ej: 0.3</div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Esc: Esclusa (RPM)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="1"
                          value={velExclDet}
                          onChange={e => setVelExclDet(Number(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-amber-700 text-sm focus:outline-none focus:border-amber-500"
                          placeholder="6"
                        />
                        <span className="absolute right-3 top-2 text-xs text-slate-500 font-bold">RPM</span>
                      </div>
                      <div className="text-[10px] text-slate-600 mt-0.5">Ej: 6RPM</div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Reposo: Silos (min)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="5"
                          value={tiempoReposoDet}
                          onChange={e => setTiempoReposoDet(Number(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-amber-700 text-sm focus:outline-none focus:border-amber-500"
                          placeholder="60"
                        />
                        <span className="absolute right-3 top-2 text-xs text-slate-500 font-bold">MIN</span>
                      </div>
                      <div className="text-[10px] text-slate-600 mt-0.5">Ej: 60 min</div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Modo de Operación
                      </label>
                      <select
                        value={modoVaporizadoDet}
                        onChange={e => setModoVaporizadoDet(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2 font-bold text-amber-700 text-xs focus:outline-none focus:border-amber-500 cursor-pointer"
                      >
                        <option value="automático">automático</option>
                        <option value="manual">manual</option>
                      </select>
                      <div className="text-[10px] text-slate-600 mt-0.5">Ej: automático</div>
                    </div>
                  </div>
                )}
              </div>

              {/* ======================================================== */}
              {/* ETAPA 2: ETAPA DE ENFRIAMIENTO                          */}
              {/* ======================================================== */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-cyan-300 space-y-3">
                <div className="flex items-center justify-between border-b border-cyan-300 pb-1.5">
                  <span className="text-xs font-black text-cyan-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Wind className="w-4 h-4 text-cyan-700" />
                    ETAPA DE ENFRIAMIENTO
                  </span>
                  <span className="text-[10px] font-bold text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-300">
                    {enfriamientoTieneReposoDet ? `${enfriamientoTiempoReposoDet} min reposo` : "SIN reposo"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Tipo de Aire de Enfriamiento
                    </label>
                    <select
                      value={enfriamientoTipoAireDet}
                      onChange={e => setEnfriamientoTipoAireDet(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2 font-bold text-cyan-700 text-xs focus:outline-none focus:border-cyan-500 cursor-pointer"
                    >
                      <option value="Con aire caliente">Con aire caliente</option>
                      <option value="Con aire frío">Con aire frío</option>
                      <option value="Ambiente">Aire Ambiente</option>
                    </select>
                    <div className="text-[10px] text-slate-600 mt-0.5">Ej: Con aire caliente</div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Temperatura de Aire (°C)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="1"
                        value={enfriamientoTempAireDet}
                        onChange={e => setEnfriamientoTempAireDet(Number(e.target.value) || 0)}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-cyan-700 text-sm focus:outline-none focus:border-cyan-500"
                        placeholder="75"
                      />
                      <span className="absolute right-3 top-2 text-xs text-slate-500 font-bold">°C</span>
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">Ej: 75°C</div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Condición de Reposo
                    </label>
                    <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-300">
                      <button
                        type="button"
                        onClick={() => {
                          setEnfriamientoTieneReposoDet(false);
                          setEnfriamientoTiempoReposoDet(0);
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                          !enfriamientoTieneReposoDet
                            ? "bg-cyan-500 text-slate-950 shadow-md"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        SIN reposo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEnfriamientoTieneReposoDet(true);
                          if (enfriamientoTiempoReposoDet === 0) setEnfriamientoTiempoReposoDet(15);
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                          enfriamientoTieneReposoDet
                            ? "bg-amber-500 text-slate-950 shadow-md"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        CON reposo
                      </button>
                    </div>
                    {enfriamientoTieneReposoDet && (
                      <div className="mt-1.5 relative">
                        <input
                          type="number"
                          step="1"
                          value={enfriamientoTiempoReposoDet}
                          onChange={e => setEnfriamientoTiempoReposoDet(Number(e.target.value) || 0)}
                          placeholder="Minutos de reposo"
                          className="w-full bg-white border border-amber-300 rounded-lg p-1 text-xs font-mono font-bold text-amber-700 text-center"
                        />
                        <span className="absolute right-2 top-1 text-[10px] text-slate-600">min</span>
                      </div>
                    )}
                    <div className="text-[10px] text-slate-600 mt-0.5">Ej: SIN reposo</div>
                  </div>
                </div>
              </div>

              {/* ======================================================== */}
              {/* ETAPA 3: ETAPA DE SECADO                                */}
              {/* ======================================================== */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-emerald-300 space-y-3">
                <div className="flex items-center justify-between border-b border-emerald-300 pb-1.5">
                  <span className="text-xs font-black text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Sun className="w-4 h-4 text-emerald-700" />
                    ETAPA DE SECADO
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-300">
                    T°PROG: {secadoTempProgPerfil1Det}°C (PERFIL 1)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      T°PROG: Perfil 1 (°C)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="1"
                        value={secadoTempProgPerfil1Det}
                        onChange={e => {
                          const v = Number(e.target.value) || 0;
                          setSecadoTempProgPerfil1Det(v);
                          setTempSecadoDet(v);
                        }}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-emerald-700 text-sm focus:outline-none focus:border-emerald-500"
                        placeholder="75"
                      />
                      <span className="absolute right-3 top-2 text-xs text-slate-500 font-bold">°C</span>
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">Ej: 75°C (PERFIL 1)</div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Configuración de Circulación
                    </label>
                    <input
                      type="text"
                      value={secadoConfigCirculacionDet}
                      onChange={e => setSecadoConfigCirculacionDet(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-emerald-700 text-sm focus:outline-none focus:border-emerald-500"
                      placeholder="1.1/12/0.9"
                    />
                    <div className="text-[10px] text-slate-600 mt-0.5">Ej: 1.1/12/0.9</div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      T° máx de Secado (°C)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="1"
                        value={secadoTempMaxDet}
                        onChange={e => setSecadoTempMaxDet(Number(e.target.value) || 0)}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-emerald-700 text-sm focus:outline-none focus:border-emerald-500"
                        placeholder="31"
                      />
                      <span className="absolute right-3 top-2 text-xs text-slate-500 font-bold">°C</span>
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">Ej: 31°C</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-200">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Enfriamiento para Descarga
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="relative">
                        <input
                          type="number"
                          step="5"
                          value={secadoTiempoEnfriamientoDescargaDet}
                          onChange={e => setSecadoTiempoEnfriamientoDescargaDet(Number(e.target.value) || 0)}
                          className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-cyan-700 text-sm focus:outline-none focus:border-cyan-500"
                          placeholder="40"
                        />
                        <span className="absolute right-2 top-2 text-[10px] text-slate-600 font-bold">min</span>
                      </div>
                      <select
                        value={secadoTipoAireDescargaDet}
                        onChange={e => setSecadoTipoAireDescargaDet(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2 font-bold text-cyan-700 text-xs focus:outline-none focus:border-cyan-500 cursor-pointer"
                      >
                        <option value="Con aire frío">Con aire frío</option>
                        <option value="Con aire caliente">Con aire caliente</option>
                        <option value="Ambiente">Ambiente</option>
                      </select>
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">Ej: 40 min con aire frío</div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Humedad de Descarga Objetivo (%)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        value={secadoHumedadDescargaDet}
                        onChange={e => setSecadoHumedadDescargaDet(Number(e.target.value) || 0)}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2 font-mono font-bold text-emerald-700 text-sm focus:outline-none focus:border-emerald-500"
                        placeholder="12.5"
                      />
                      <span className="absolute right-3 top-2 text-xs text-slate-500 font-bold">%</span>
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">Ej: 12.5%</div>
                  </div>
                </div>
              </div>

              {/* Ficha Resumen de Receta Oficial (Texto idéntico al solicitado por supervisor) */}
              <div className="p-3 rounded-xl bg-slate-50 border border-amber-300 text-[11px] space-y-1.5 font-mono">
                <div className="text-amber-700 font-black text-xs uppercase flex items-center justify-between">
                  <span>{batchCorrelativo ? batchCorrelativo : (casoNombre ? `BATCH ${casoNombre}` : "PARÁMETROS DE OPERACIÓN")} • PARÁMETROS DE OPERACIÓN</span>
                  <span className="text-[9px] text-slate-600 font-normal">Supervisión Oficial Planta</span>
                </div>
                <div className="text-slate-700">
                  <span className="text-amber-700 font-bold">ETAPA DE VAPORIZADO:</span> P: {modalidadPasesDet === "2_PASES" ? `${presionPase2Det} (Pase 2)` : presionDet} bar | Esc: {modalidadPasesDet === "2_PASES" ? `${velExclPase2Det}` : velExclDet}RPM | Reposo: {modalidadPasesDet === "2_PASES" ? `${tiempoReposoPase2Det}` : tiempoReposoDet} min | Modo: {modoVaporizadoDet}
                </div>
                <div className="text-slate-700">
                  <span className="text-cyan-700 font-bold">ETAPA DE ENFRIAMIENTO:</span> {enfriamientoTipoAireDet} de {enfriamientoTempAireDet}°C | {enfriamientoTieneReposoDet ? `CON reposo (${enfriamientoTiempoReposoDet} min)` : "SIN reposo"}
                </div>
                <div className="text-slate-700">
                  <span className="text-emerald-700 font-bold">ETAPA DE SECADO:</span> T°PROG: {secadoTempProgPerfil1Det}°C (PERFIL 1) | Circulación: {secadoConfigCirculacionDet} | T° máx secado: {secadoTempMaxDet}°C | Descarga: {secadoTiempoEnfriamientoDescargaDet} min {secadoTipoAireDescargaDet} | Humedad: {secadoHumedadDescargaDet}%
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  {!evaluacionMezcla.mismoCliente ? (
                    <span className="px-3 py-1 bg-rose-50 border border-rose-600 text-rose-700 font-bold rounded-lg flex items-center gap-1.5 shadow">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      Bloqueado: Clientes distintos en el batch
                    </span>
                  ) : !evaluacionMezcla.variedadValida ? (
                    <span className="px-3 py-1 bg-rose-50 border border-rose-600 text-rose-700 font-bold rounded-lg flex items-center gap-1.5 shadow">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      Bloqueado: Variedades distintas (requiere MEZCLA)
                    </span>
                  ) : evaluacionMezcla.bloqueadoPorDesviaciones || evaluacionMezcla.resumenParametros.some(r => !r.cumple) ? (
                    <span className="px-3 py-1 bg-amber-50 border border-amber-600 text-amber-700 font-bold rounded-lg flex items-center gap-1.5 shadow">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                      Bloqueado: Desviación de parámetros fuera de tolerancia
                    </span>
                  ) : filasLote.length > 0 ? (
                    <span className="px-3 py-1 bg-emerald-50 border border-emerald-600 text-emerald-700 font-bold rounded-lg flex items-center gap-1.5 shadow">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      Validación de Homogeneidad y Variedad Conforme
                    </span>
                  ) : (
                    <span className="text-slate-600">
                      Seleccione lotes para validar compatibilidad
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleExportarDesdeArmador}
                    disabled={filasLote.length === 0}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-amber-700 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                    title="Exportar como Imagen PNG o Documento PDF para compartir por WhatsApp"
                  >
                    <Share2 className="w-4 h-4 text-amber-700" />
                    <span>Exportar / Compartir Ficha</span>
                  </button>

                  <button
                    onClick={() => setViewMode("resumen")}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => handleGuardarProgramacion(false)}
                    className={`px-5 py-2 font-black rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all ${
                      filasLote.length === 0 || !evaluacionMezcla.esCompatible || !evaluacionMezcla.mismoCliente || !evaluacionMezcla.variedadValida
                        ? "bg-amber-500/60 hover:bg-amber-500 text-slate-950 cursor-pointer"
                        : "bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
                    }`}
                  >
                    <Save className="w-4 h-4" />
                    Guardar en Programación Oficial
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VISTA 3: AUDITORÍA Y COMPARATIVA IA vs REAL                              */}
      {/* ========================================================================= */}
      {viewMode === "comparativa" && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xl space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-purple-50 border border-purple-300 text-purple-600">
                <TrendingUp className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Comparativa de Acierto: Recomendaciones del Sistema vs Parámetros Determinados
                </h2>
                <p className="text-xs text-slate-600">
                  Evaluación estadística de concordancia para calibrar la precisión de las fórmulas de planta y la IA.
                </p>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-300 text-center">
                <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Acierto Global</div>
                <div className="text-3xl font-black text-amber-700 mt-1 font-mono">{metricasAcierto.pctGlobal}%</div>
                <div className="text-[10px] text-emerald-700 mt-1">Concordancia Alta</div>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-300 text-center">
                <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Presión (DE.)</div>
                <div className="text-2xl font-black text-cyan-700 mt-1 font-mono">{metricasAcierto.pctPresion}%</div>
                <div className="text-[10px] text-slate-600 mt-1">Margen $\pm$0.05 bar</div>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-300 text-center">
                <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Vel. Esclusa</div>
                <div className="text-2xl font-black text-cyan-700 mt-1 font-mono">{metricasAcierto.pctEsclusa}%</div>
                <div className="text-[10px] text-slate-600 mt-1">Concordancia Exacta</div>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-300 text-center">
                <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">T. Reposo</div>
                <div className="text-2xl font-black text-cyan-700 mt-1 font-mono">{metricasAcierto.pctReposo}%</div>
                <div className="text-[10px] text-slate-600 mt-1">Margen $\pm$5 min</div>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-300 text-center">
                <div className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Temp. Secado</div>
                <div className="text-2xl font-black text-cyan-700 mt-1 font-mono">{metricasAcierto.pctTemp}%</div>
                <div className="text-[10px] text-slate-600 mt-1">Margen $\pm$2 °C</div>
              </div>
            </div>

            {/* Detailed Batch Comparison List */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs text-left text-slate-800">
                <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                  <tr>
                    <th className="py-2.5 px-3">Batch</th>
                    <th className="py-2.5 px-3">Fecha & Turno</th>
                    <th className="py-2.5 px-3">Lotes</th>
                    <th className="py-2.5 px-3 text-center">Presión (IA vs Det)</th>
                    <th className="py-2.5 px-3 text-center">Esclusa (IA vs Det)</th>
                    <th className="py-2.5 px-3 text-center">Reposo (IA vs Det)</th>
                    <th className="py-2.5 px-3 text-center">Secado (IA vs Det)</th>
                    <th className="py-2.5 px-3 text-center">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono">
                  {(programaciones || []).map(prog => {
                    const ia = prog.parametrosRecomendadosIA || { presionBar: 0.40, velExclusa: 6, tiempoReposoMin: 40, tempSecadoC: 80 };
                    const det = prog.parametrosDeterminados || { presionBar: 0.40, velExclusa: 6, tiempoReposoMin: 40, tempSecadoC: 80 };
                    const pSame = Math.abs(ia.presionBar - det.presionBar) < 0.05;
                    const vSame = ia.velExclusa === det.velExclusa;
                    const rSame = Math.abs(ia.tiempoReposoMin - det.tiempoReposoMin) <= 5;
                    const tSame = Math.abs(ia.tempSecadoC - det.tempSecadoC) <= 2;
                    const filas = Array.isArray(prog.filasLote) ? prog.filasLote : [];
                    const lotesStr = filas.map(f => f.loteId).join(", ") || prog.batch || "";

                    return (
                      <tr key={prog.id} className="hover:bg-slate-100">
                        <td className="py-2.5 px-3 font-black text-amber-700">{prog.batch}</td>
                        <td className="py-2.5 px-3 font-sans text-slate-700">{prog.fecha} ({prog.turno})</td>
                        <td className="py-2.5 px-3 text-cyan-700">{lotesStr}</td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={pSame ? "text-emerald-700" : "text-amber-700 font-bold"}>
                            {ia.presionBar} / {det.presionBar} bar
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={vSame ? "text-emerald-700" : "text-amber-700 font-bold"}>
                            {ia.velExclusa} / {det.velExclusa}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={rSame ? "text-emerald-700" : "text-amber-700 font-bold"}>
                            {ia.tiempoReposoMin}m / {det.tiempoReposoMin}m
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={tSame ? "text-emerald-700" : "text-amber-700 font-bold"}>
                            {ia.tempSecadoC}° / {det.tempSecadoC}°
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans font-bold">
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-300">
                            CALIBRADO
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VISTA 4: RESULTADOS - INCREMENTOS DE DEFECTOS & COCCIÓN EN OLLA */}
      {viewMode === "resultados" && (
        <ResultadosDefectosCoccionView
          programaciones={programaciones}
          batches={batches}
          lotes={lotes}
          analisisHumList={analisisHumedos}
          presecados={presecados}
          currentUser={currentUser}
          onNavigateToVaporizado={onNavigateToVaporizado}
          onSelectLoteForFicha={onSelectLoteForFicha}
          onRefreshData={onRefreshData}
        />
      )}

      {/* MODAL DE CONFIGURACIÓN DE CRITERIOS Y TOLERANCIAS PARA UNIR LOTES */}
      <ConfigCriteriosUnionLotesModal
        isOpen={isModalCriteriosOpen}
        onClose={() => setIsModalCriteriosOpen(false)}
        configActual={criteriosUnion}
        onSaveConfig={(nuevos) => {
          setCriteriosUnion(nuevos);
          setNotifMensaje("Criterios de unión y tolerancias de planta actualizados correctamente.");
          setTimeout(() => setNotifMensaje(null), 3000);
        }}
      />

      {/* MODAL PROMPT POST-CREACIÓN: PROCESAR BATCH INMEDIATAMENTE */}
      {batchCreadoPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white border-2 border-emerald-300 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-5 text-center">
            <div className="w-14 h-14 bg-emerald-100 border border-emerald-300 rounded-full flex items-center justify-center mx-auto text-emerald-700">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-black text-slate-900">
                ¡Batch {batchCreadoPrompt.batch} Programado con Éxito!
              </h3>
              <p className="text-xs text-slate-700">
                Se programó {batchCreadoPrompt.caso} con {batchCreadoPrompt.kg.toLocaleString()} kg ({batchCreadoPrompt.sacos} sacos) distribuidos en {batchCreadoPrompt.lotesCount} lote(s).
              </p>
            </div>

            <div className="p-3.5 bg-slate-100 rounded-xl border border-slate-200 text-left space-y-1.5 text-xs">
              <div className="flex items-center gap-2 text-emerald-700 font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Salida Automática de Programación</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Los lotes asignados han pasado a estado <span className="font-bold text-amber-700">"EN PROCESO"</span> y han salido automáticamente de la lista de lotes pendientes por programar.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                id="btn-modal-iniciar-proceso"
                onClick={() => {
                  const b = batchCreadoPrompt;
                  setBatchCreadoPrompt(null);
                  handleProcesarBatch({ batch: b.batch, id: b.batch });
                }}
                className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>PROCESAR BATCH AHORA (Ir a Control de Vaporizado)</span>
              </button>

              <button
                id="btn-modal-crear-otro-batch"
                onClick={() => {
                  setBatchCreadoPrompt(null);
                  const nextCaso = calcularSiguienteNumeroBatch(programaciones, batches);

                  setEditingProgId(null);
                  setEditingOriginalBatchCode(null);
                  setCasoNombre(nextCaso);
                  setFechaProg(new Date().toISOString().split("T")[0]);
                  setTurnoProg("DIA");
                  setBatchCorrelativo(""); // El código de vaporizado lo ingresa manualmente el usuario
                  setTipoServicioProg("VAPORIZADO Y SECADO EN APIT");
                  setFilasLote([]);
                  setSelectedLoteIdsInArmador([]);
                  setObservacionProg("");
                  setViewMode("armador");
                  setNotifMensaje(`✨ Armador listo para programar el Batch ${nextCaso}. Ingrese el código de vaporizado.`);
                  setTimeout(() => setNotifMensaje(null), 3500);
                }}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 text-slate-950 stroke-[3]" />
                <span>➕ CREAR OTRO BATCH (Correlativo Siguiente)</span>
              </button>

              <button
                id="btn-modal-ver-resumen"
                onClick={() => setBatchCreadoPrompt(null)}
                className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 transition-colors cursor-pointer"
              >
                Ver Sábana de Programación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMACIÓN DE ELIMINACIÓN DE BATCH */}
      {batchToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border-2 border-rose-300 rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-3 text-rose-600">
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300">
                  <Trash2 className="w-6 h-6 text-rose-600" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">¿Confirmar Eliminación del Batch?</h3>
                  <p className="text-xs text-slate-600">Esta acción liberará los lotes asignados</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBatchToDelete(null)}
                className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between items-center font-mono">
                <span className="text-slate-600">Código de Vaporizado:</span>
                <span className="font-black text-amber-700 text-sm">{batchToDelete.batch} ({batchToDelete.caso})</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Fecha & Turno:</span>
                <span className="font-semibold text-slate-800">{batchToDelete.fecha} ({batchToDelete.turno})</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Cliente:</span>
                <span className="font-semibold text-cyan-700">{batchToDelete.clientePrincipal || "Cliente"}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Variedad:</span>
                <span className="font-semibold text-slate-800">{batchToDelete.variedadPrincipal || "Variedad"}</span>
              </div>
              <div className="flex justify-between items-center font-mono">
                <span className="text-slate-600">Carga Total:</span>
                <span className="font-bold text-emerald-700">{batchToDelete.pesoTotalKg?.toLocaleString()} kg ({batchToDelete.totalSacosProg} sacos)</span>
              </div>
              <div className="pt-2 border-t border-slate-200">
                <span className="text-slate-600 block mb-1.5 font-bold text-amber-700">
                  Lotes que volverán a estar Disponibles / Pendientes ({batchToDelete.filasLote?.length || 0}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {batchToDelete.filasLote?.map((f, i) => (
                    <span key={i} className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-300 text-[11px] font-mono font-bold flex items-center gap-1">
                      <span>{f.loteId}</span>
                      <span className="text-blue-600 font-normal">({f.pesoProg?.toLocaleString()} kg)</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-[11px] text-rose-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>Al confirmar, el registro saldrá de la Sábana Oficial y los lotes volverán inmediatamente al estado ANALIZADO para ser incluidos en una nueva programación.</span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setBatchToDelete(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmarEliminarBatch}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-black rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-rose-600/30 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isDeleting ? "Eliminando..." : "Sí, Eliminar Batch y Liberar Lotes"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE EDICIÓN DE BATCH PROGRAMADO (DATOS, PARÁMETROS Y OBSERVACIONES) */}
      {batchToQuickEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border-2 border-cyan-300 rounded-2xl p-6 max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-3 text-cyan-700">
                <div className="p-2.5 rounded-xl bg-cyan-50 border border-cyan-300">
                  <Sliders className="w-6 h-6 text-cyan-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Editar Batch Programado</h3>
                  <p className="text-xs text-slate-600">Modificar datos, parámetros y asignación del Batch {batchToQuickEdit.batch} ({batchToQuickEdit.caso})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBatchToQuickEdit(null)}
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Identificación del Batch */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
                <div className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">
                  Identificación & Programación de Turno
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-slate-600 block mb-1 font-semibold">Código Vaporizado (Batch)</label>
                    <input
                      type="text"
                      value={quickEditData.batch}
                      onChange={(e) => setQuickEditData(prev => ({ ...prev, batch: e.target.value.toUpperCase() }))}
                      placeholder="ej. V350"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-amber-700 font-mono font-black text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 block mb-1 font-semibold">Caso / Nombre Batch</label>
                    <input
                      type="text"
                      value={quickEditData.caso}
                      onChange={(e) => setQuickEditData(prev => ({ ...prev, caso: e.target.value }))}
                      placeholder="ej. 1 o BATCH 1"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 block mb-1 font-semibold">Fecha Programada</label>
                    <input
                      type="date"
                      value={quickEditData.fecha}
                      onChange={(e) => setQuickEditData(prev => ({ ...prev, fecha: e.target.value }))}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="text-slate-600 block mb-1 font-semibold">Turno</label>
                    <select
                      value={quickEditData.turno}
                      onChange={(e) => setQuickEditData(prev => ({ ...prev, turno: e.target.value as "DIA" | "NOCHE" }))}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold cursor-pointer"
                    >
                      <option value="DIA">Turno Día</option>
                      <option value="NOCHE">Turno Noche</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-600 block mb-1 font-semibold">Cliente Principal</label>
                    <input
                      type="text"
                      value={quickEditData.clientePrincipal}
                      onChange={(e) => setQuickEditData(prev => ({ ...prev, clientePrincipal: e.target.value }))}
                      placeholder="Cliente"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 block mb-1 font-semibold">Variedad Principal</label>
                    <input
                      type="text"
                      value={quickEditData.variedadPrincipal}
                      onChange={(e) => setQuickEditData(prev => ({ ...prev, variedadPrincipal: e.target.value }))}
                      placeholder="Variedad"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* Lotes Asignados al Batch (si existen) */}
              {quickEditData.filasLote && quickEditData.filasLote.length > 0 && (
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] font-bold text-cyan-700 uppercase tracking-wider">
                      Lotes Programados ({quickEditData.filasLote.length})
                    </div>
                    <div className="text-[11px] font-mono text-slate-700">
                      Total Sacos: <span className="font-bold text-amber-700">{quickEditData.filasLote.reduce((acc, f) => acc + (f.sacProg || 0), 0)}</span> | 
                      Total Peso: <span className="font-bold text-amber-700">{(quickEditData.filasLote.reduce((acc, f) => acc + (f.pesoProg || 0), 0) / 1000).toFixed(1)} TN</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-[11px] text-slate-800">
                      <thead className="bg-white text-slate-600 font-bold uppercase text-[9px]">
                        <tr>
                          <th className="py-1.5 px-2">Lote</th>
                          <th className="py-1.5 px-2">Cliente</th>
                          <th className="py-1.5 px-2">Variedad</th>
                          <th className="py-1.5 px-2 text-center">P(H)</th>
                          <th className="py-1.5 px-2 text-center">Sacos Prog.</th>
                          <th className="py-1.5 px-2 text-center">Peso Prog. (kg)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-mono">
                        {quickEditData.filasLote.map((f, fIdx) => (
                          <tr key={`${f.loteId || 'lote'}-${fIdx}`} className="hover:bg-slate-100">
                            <td className="py-1.5 px-2 font-bold text-cyan-700">{f.loteId}</td>
                            <td className="py-1.5 px-2 font-sans truncate max-w-[120px] text-slate-700">{f.cliente || quickEditData.clientePrincipal}</td>
                            <td className="py-1.5 px-2 font-sans text-slate-700">{f.variedad || quickEditData.variedadPrincipal}</td>
                            <td className="py-1 px-1.5 text-center">
                              <input
                                type="number"
                                step="0.1"
                                value={f.ph !== undefined && f.ph !== null ? f.ph : ""}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setQuickEditData(prev => {
                                    const nextFilas = [...prev.filasLote];
                                    nextFilas[fIdx] = { ...f, ph: val };
                                    return { ...prev, filasLote: nextFilas };
                                  });
                                }}
                                className="w-16 bg-white border border-slate-300 rounded px-1 py-1 text-center font-bold text-cyan-700 text-xs"
                                title="Editar % Humedad P(H) del lote"
                              />
                            </td>
                            <td className="py-1 px-2 text-center">
                              <input
                                type="number"
                                min={1}
                                value={f.sacProg}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10) || 0;
                                  setQuickEditData(prev => {
                                    const nextFilas = [...prev.filasLote];
                                    const pesoPorSaco = f.sacos > 0 && f.peso > 0 ? (f.peso / f.sacos) : 50;
                                    nextFilas[fIdx] = {
                                      ...f,
                                      sacProg: val,
                                      pesoProg: Math.round(val * pesoPorSaco)
                                    };
                                    return { ...prev, filasLote: nextFilas };
                                  });
                                }}
                                className="w-20 bg-white border border-slate-300 rounded px-2 py-1 text-center font-bold text-amber-700"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-700 font-bold">
                              {(f.pesoProg || 0).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Parámetros Operativos */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">
                    Parámetros Operativos de Planta
                  </div>
                  <div className="flex items-center bg-white p-0.5 rounded-lg border border-slate-300">
                    <button
                      type="button"
                      onClick={() => setQuickEditData(prev => ({ ...prev, modalidadPases: "1_PASE" }))}
                      className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                        quickEditData.modalidadPases === "1_PASE"
                          ? "bg-amber-500 text-slate-950 font-black"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      1 Pase
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickEditData(prev => ({ ...prev, modalidadPases: "2_PASES" }))}
                      className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                        quickEditData.modalidadPases === "2_PASES"
                          ? "bg-cyan-500 text-slate-950 font-black"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      2 Pases
                    </button>
                  </div>
                </div>

                {quickEditData.modalidadPases === "2_PASES" ? (
                  <div className="space-y-3">
                    {/* 1° Pase */}
                    <div className="p-2.5 rounded-lg bg-white/95 border border-amber-300">
                      <div className="text-[10px] font-black text-amber-700 uppercase tracking-wider mb-2 flex items-center gap-1">
                        <Flame className="w-3 h-3" /> 1° Pase (Acondicionamiento)
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5">Presión (bar)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={quickEditData.presionPase1}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, presionPase1: parseFloat(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-amber-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5">Reposo (min)</label>
                          <input
                            type="number"
                            step="1"
                            value={quickEditData.tiempoReposoPase1}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, tiempoReposoPase1: parseInt(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-amber-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5">Vel. Esclusa</label>
                          <input
                            type="number"
                            step="1"
                            value={quickEditData.velExclusaPase1}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, velExclusaPase1: parseInt(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-amber-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 2° Pase */}
                    <div className="p-2.5 rounded-lg bg-white/95 border border-cyan-300">
                      <div className="text-[10px] font-black text-cyan-700 uppercase tracking-wider mb-2 flex items-center gap-1">
                        <Flame className="w-3 h-3" /> 2° Pase (Cocción Principal)
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5">Presión (bar)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={quickEditData.presionPase2}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, presionPase2: parseFloat(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-cyan-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5">Reposo (min)</label>
                          <input
                            type="number"
                            step="1"
                            value={quickEditData.tiempoReposoPase2}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, tiempoReposoPase2: parseInt(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-cyan-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5">Vel. Esclusa</label>
                          <input
                            type="number"
                            step="1"
                            value={quickEditData.velExclusaPase2}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, velExclusaPase2: parseInt(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-cyan-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Temp Secado */}
                    <div>
                      <label className="text-[10px] text-slate-600 block mb-1">Temperatura de Secado (°C)</label>
                      <input
                        type="number"
                        step="1"
                        value={quickEditData.tempSecadoC}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10) || 0;
                          setQuickEditData(prev => ({ ...prev, tempSecadoC: val, secadoTempProgPerfil1C: val }));
                        }}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-amber-700 font-mono font-bold text-center"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* ETAPA DE VAPORIZADO */}
                    <div className="p-2.5 rounded-lg bg-white/95 border border-amber-300">
                      <div className="text-[10px] font-black text-amber-700 uppercase tracking-wider mb-2 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Flame className="w-3.5 h-3.5 text-amber-700" />
                          ETAPA DE VAPORIZADO
                        </span>
                        <span className="text-[9px] text-amber-500/80 font-mono">P: 0.3 | Esc: 6RPM | Reposo: 60m</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">P (Presión bar)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={quickEditData.presionBar}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, presionBar: parseFloat(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-amber-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">Esc (RPM)</label>
                          <input
                            type="number"
                            step="1"
                            value={quickEditData.velExclusa}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, velExclusa: parseInt(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-amber-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">Reposo (min)</label>
                          <input
                            type="number"
                            step="5"
                            value={quickEditData.tiempoReposoMin}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, tiempoReposoMin: parseInt(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-amber-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">Modo</label>
                          <select
                            value={quickEditData.modoVaporizado || "automático"}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, modoVaporizado: e.target.value }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-amber-700 font-bold text-xs"
                          >
                            <option value="automático">automático</option>
                            <option value="manual">manual</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* ETAPA DE ENFRIAMIENTO */}
                    <div className="p-2.5 rounded-lg bg-white/95 border border-cyan-300">
                      <div className="text-[10px] font-black text-cyan-700 uppercase tracking-wider mb-2 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Wind className="w-3.5 h-3.5 text-cyan-700" />
                          ETAPA DE ENFRIAMIENTO
                        </span>
                        <span className="text-[9px] text-cyan-500/80 font-mono">Aire caliente 75°C | SIN reposo</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">Tipo de Aire</label>
                          <input
                            type="text"
                            value={quickEditData.enfriamientoTipoAire || "Con aire caliente"}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, enfriamientoTipoAire: e.target.value }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-cyan-700 font-bold text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">T° Aire (°C)</label>
                          <input
                            type="number"
                            step="1"
                            value={quickEditData.enfriamientoTempAireC}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, enfriamientoTempAireC: parseFloat(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-cyan-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">Condición Reposo</label>
                          <select
                            value={quickEditData.enfriamientoTieneReposo ? "CON_REPOSO" : "SIN_REPOSO"}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, enfriamientoTieneReposo: e.target.value === "CON_REPOSO" }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-cyan-700 font-bold text-xs"
                          >
                            <option value="SIN_REPOSO">SIN reposo</option>
                            <option value="CON_REPOSO">CON reposo</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* ETAPA DE SECADO */}
                    <div className="p-2.5 rounded-lg bg-white/95 border border-orange-300">
                      <div className="text-[10px] font-black text-orange-600 uppercase tracking-wider mb-2 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Sun className="w-3.5 h-3.5 text-orange-600" />
                          ETAPA DE SECADO
                        </span>
                        <span className="text-[9px] text-orange-500/80 font-mono">T°: 75°C | Circ: 1.1/12/0.9 | Descarga: 12.5%</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">T°PROG Perfil 1 (°C)</label>
                          <input
                            type="number"
                            step="1"
                            value={quickEditData.secadoTempProgPerfil1C}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, secadoTempProgPerfil1C: parseFloat(e.target.value) || 0, tempSecadoC: parseFloat(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-orange-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">Config. Circulación</label>
                          <input
                            type="text"
                            value={quickEditData.secadoConfigCirculacion || "1.1/12/0.9"}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, secadoConfigCirculacion: e.target.value }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-orange-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">T° máx Secado (°C)</label>
                          <input
                            type="number"
                            step="1"
                            value={quickEditData.secadoTempMaxC}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, secadoTempMaxC: parseFloat(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-orange-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">Enfriamiento Descarga (min)</label>
                          <input
                            type="number"
                            step="5"
                            value={quickEditData.secadoTiempoEnfriamientoDescargaMin}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, secadoTiempoEnfriamientoDescargaMin: parseInt(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-orange-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">Tipo Aire Descarga</label>
                          <input
                            type="text"
                            value={quickEditData.secadoTipoAireDescarga || "con aire frío"}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, secadoTipoAireDescarga: e.target.value }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-orange-700 font-bold text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-600 block mb-0.5 font-medium">Humedad Descarga (%)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={quickEditData.secadoHumedadDescargaPct}
                            onChange={(e) => setQuickEditData(prev => ({ ...prev, secadoHumedadDescargaPct: parseFloat(e.target.value) || 0 }))}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-orange-700 font-mono font-bold text-center text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="text-slate-600 block mb-1 font-semibold">Observaciones / Notas de Turno</label>
                <textarea
                  rows={2}
                  value={quickEditData.observacion}
                  onChange={(e) => setQuickEditData(prev => ({ ...prev, observacion: e.target.value }))}
                  placeholder="Observaciones de calidad, acondicionamiento o contingencia..."
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-800 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  const p = batchToQuickEdit;
                  setBatchToQuickEdit(null);
                  handleEditarBatch(p);
                }}
                className="text-xs font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Ir al Armador Completo (Modificar Lotes)</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBatchToQuickEdit(null)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleGuardarEdicionRapida}
                  className="px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white font-black rounded-xl text-xs flex items-center gap-1.5 shadow-lg shadow-cyan-600/30 transition-all active:scale-95 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Guardar Cambios del Batch</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL INTERACTIVO DE VALIDACIÓN & APROBACIÓN TÉCNICA (Evita alert/confirm nativo) */}
      {dialogModal && dialogModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150">
          <div className={`bg-white border-2 rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4 ${
            dialogModal.tipo === "error" 
              ? "border-rose-300 shadow-rose-500/20" 
              : dialogModal.tipo === "confirm-deviation" || dialogModal.tipo === "confirm-weight" || dialogModal.tipo === "warning"
              ? "border-amber-300 shadow-amber-500/20"
              : "border-cyan-300 shadow-cyan-500/20"
          }`}>
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl border ${
                  dialogModal.tipo === "error"
                    ? "bg-rose-50 text-rose-600 border-rose-300"
                    : dialogModal.tipo === "confirm-deviation" || dialogModal.tipo === "confirm-weight" || dialogModal.tipo === "warning"
                    ? "bg-amber-50 text-amber-700 border-amber-300"
                    : "bg-cyan-50 text-cyan-700 border-cyan-300"
                }`}>
                  {dialogModal.tipo === "error" ? (
                    <AlertOctagon className="w-6 h-6" />
                  ) : dialogModal.tipo === "confirm-deviation" || dialogModal.tipo === "confirm-weight" || dialogModal.tipo === "warning" ? (
                    <AlertTriangle className="w-6 h-6" />
                  ) : (
                    <Info className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{dialogModal.titulo}</h3>
                  <p className="text-xs text-slate-600">Validación de Reglas de Programación y Calidad</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (dialogModal.onSecundario) dialogModal.onSecundario();
                  setDialogModal(null);
                }}
                className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-800 leading-relaxed font-medium">
                {dialogModal.mensaje}
              </p>

              {dialogModal.detalles && dialogModal.detalles.length > 0 && (
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5 font-mono text-[11px]">
                  {dialogModal.detalles.map((det, i) => (
                    <div key={i} className="text-amber-700 flex items-start gap-1.5">
                      <span className="text-amber-500">•</span>
                      <span>{det}</span>
                    </div>
                  ))}
                </div>
              )}

              {dialogModal.tipo === "confirm-deviation" && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Al confirmar la <strong>Aprobación Técnica</strong>, el Batch se guardará registrado en estado <strong>OBSERVADO</strong> permitiendo su avance sin bloquear la operación de planta.
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
              {dialogModal.textoBotonSecundario && (
                <button
                  type="button"
                  onClick={() => {
                    if (dialogModal.onSecundario) dialogModal.onSecundario();
                    setDialogModal(null);
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  {dialogModal.textoBotonSecundario}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (dialogModal.onConfirmar) {
                    dialogModal.onConfirmar();
                  } else {
                    setDialogModal(null);
                  }
                }}
                className={`px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer ${
                  dialogModal.tipo === "error"
                    ? "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30"
                    : dialogModal.tipo === "confirm-deviation"
                    ? "bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/30 font-black"
                    : "bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-600/30"
                }`}
              >
                {dialogModal.tipo === "confirm-deviation" && <Zap className="w-4 h-4 fill-current" />}
                <span>{dialogModal.textoBotonPrincipal}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Parámetros de Trabajo de Planta (35 TN, Tolerancias y Objetivos) */}
      <ParametrosTrabajoModal
        isOpen={isParametrosModalOpen}
        onClose={() => setIsParametrosModalOpen(false)}
        parametros={localParametros}
        historial={historialParametros || localDB.getState().historialParametros || []}
        currentUser={currentUser}
        onSaveParametros={async (newParams, motivo) => {
          const merged = { ...localParametros, ...newParams } as ParametrosTrabajo;
          setLocalParametros(merged);
          guardarParametrosTrabajoLocal(merged);
          if (onSaveParametros) {
            await onSaveParametros(newParams, motivo);
          } else {
            localDB.saveParametrosTrabajo(newParams, motivo, currentUser?.nombre);
          }
          setNotifMensaje(`⚙️ Parámetros de Planta actualizados (${((Number(merged.capacidadMaximaSecadoraKg) || 35000) / 1000).toFixed(0)} TN).`);
          setTimeout(() => setNotifMensaje(null), 4000);
        }}
      />

      {/* Modal de Exportación de Programación (Imagen PNG / PDF / Compartir WhatsApp) */}
      <ExportarProgramacionModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        programacionSeleccionada={batchParaExportar}
        todasLasProgramaciones={programaciones.length > 0 ? programaciones : programacionesFiltradas}
        capacidadMaximaKg={capacidadMaximaKg}
        filtroTurno={filtroTurno}
        filtroFecha={filtroFecha}
        initialModo={exportInitialModo}
      />

      {/* MODAL OFICIAL: LOTES DESAPROBADOS EXCLUIDOS SEGÚN LA ESCALA ACTIVA */}
      {modalVerDesaprobadosExcluidos && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150">
          <div className="bg-white border border-slate-300 rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            {/* Modal Header */}
            <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-100 border border-rose-300 flex items-center justify-center text-rose-600 shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <span>Lotes Desaprobados Excluidos de Programación</span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-300 text-xs font-bold">
                      {lotesDesaprobadosExcluidos.length} Lote(s)
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    Evaluados bajo la escala oficial de: <strong className="text-amber-700">{activeEvalConfig.nombre || "Estándar Oficial Molino / APIT"}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalVerDesaprobadosExcluidos(false)}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 space-y-1.5 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5 text-rose-700">
                  <Info className="w-4 h-4 text-rose-600" />
                  <span>Criterio de Exclusión Automático:</span>
                </div>
                <p className="text-[11px] text-slate-700">
                  Los lotes ingresados en Recepción que resultan <strong className="text-rose-600">DESAPROBADOS</strong> según la Escala Oficial activa (puntaje inferior al umbral o vetos críticos como Grano Verde, Grano Inmaduro o Rendimiento Integral) quedan automáticamente omitidos de la bandeja de programación regular.
                </p>
                <p className="text-[11px] text-amber-700">
                  💡 Si cambia el criterio de evaluación (por ejemplo, a <strong>Criterio Flexible / Campaña Alta</strong>), los lotes que cumplan la escala ampliada pasarán a estar disponibles de inmediato.
                </p>
              </div>

              {lotesDesaprobadosExcluidos.length === 0 ? (
                <div className="py-8 text-center text-slate-600">
                  No hay lotes desaprobados excluidos bajo el criterio actual.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 text-[10px] uppercase font-bold">
                      <tr>
                        <th className="py-2 px-3 text-center">#</th>
                        <th className="py-2 px-3">Código Lote</th>
                        <th className="py-2 px-3">Cliente</th>
                        <th className="py-2 px-3">Variedad</th>
                        <th className="py-2 px-3 text-center">Sacos / TN</th>
                        <th className="py-2 px-3 text-center">Score Calidad</th>
                        <th className="py-2 px-3">Motivo de Desaprobación / Veto</th>
                        <th className="py-2 px-3 text-center">Estado en Criterio Flexible</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {lotesDesaprobadosExcluidos.map((loteExcluido, idx) => {
                        const rawKey = (loteExcluido.LOTE_ID || "").trim().toLowerCase();
                        const normKey = (formatLoteCode(loteExcluido.LOTE_ID) || "").trim().toLowerCase();
                        const ah = (analisisSincronizados || []).find(a => {
                          const aRaw = (a.LOTE_ID || "").trim().toLowerCase();
                          const aNorm = (formatLoteCode(a.LOTE_ID) || "").trim().toLowerCase();
                          return aRaw === rawKey || aNorm === normKey || compareLoteCodes(a.LOTE_ID, loteExcluido.LOTE_ID);
                        });
                        const aptActual = verificarAptitudProgramacionLote(loteExcluido, ah, undefined, activeEvalConfig);

                        // Comparación con Criterio Flexible (utilizando los umbrales guardados)
                        const presetFlexible = presetsEvaluacionList.find(p => p.id === "CONFIG-EVAL-FLEXIBLE") || PRESETS_EVALUACION_LOTES.find(p => p.id === "CONFIG-EVAL-FLEXIBLE");
                        const aptFlexible = presetFlexible ? verificarAptitudProgramacionLote(loteExcluido, ah, undefined, presetFlexible) : null;
                        const pasaEnFlexible = aptFlexible?.esProgramable && aptFlexible?.estadoMacro !== "NO_APTO";

                        const sacos = Number(loteExcluido.SACOS) || 0;
                        const pesoTn = (Number(loteExcluido.PESO_KG) || sacos * 50) / 1000;

                        return (
                          <tr key={loteExcluido.LOTE_ID || idx} className="hover:bg-slate-100 transition-colors">
                            <td className="py-2.5 px-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{loteExcluido.LOTE_ID}</td>
                            <td className="py-2.5 px-3 text-slate-700">{loteExcluido.CLIENTE || "-"}</td>
                            <td className="py-2.5 px-3 text-slate-600">{loteExcluido.VARIEDAD || "-"}</td>
                            <td className="py-2.5 px-3 text-center text-slate-700">
                              {sacos.toLocaleString()} sacos ({pesoTn.toFixed(1)} TN)
                            </td>
                            <td className="py-2.5 px-3 text-center font-bold text-rose-600">
                              {aptActual.porcentajeAprobacion > 0 ? `${aptActual.porcentajeAprobacion}%` : "S/D"}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              <div className="space-y-0.5">
                                <span className="text-[11px] font-semibold text-rose-700">
                                  {aptActual.motivoBloqueo || "Puntaje inferior a la escala de aprobación"}
                                </span>
                                {aptActual.motivosVeto.length > 0 && (
                                  <div className="text-[10px] text-slate-600">
                                    Vetos: {aptActual.motivosVeto.join(", ")}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {pasaEnFlexible ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-300 text-[10px] font-bold">
                                  <Check className="w-3 h-3 text-emerald-700" />
                                  <span>{aptFlexible?.estadoMacro}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                                  Desaprobado
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600">Conmutar escala:</span>
                {presetsEvaluacionList.map((preset) => {
                  const isCurrent = activeEvalConfig.id === preset.id || activeEvalConfig.nombre === preset.nombre;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        handleCambiarCriterioRapido(preset);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        isCurrent
                          ? "bg-amber-500 text-slate-950 font-black shadow-sm"
                          : "bg-slate-100 hover:bg-slate-200/70 text-slate-700 border border-slate-300"
                      }`}
                    >
                      {preset.id === "CONFIG-EVAL-DEFAULT" ? "Estándar Molino/APIT" : preset.id === "CONFIG-EVAL-EXPORTACION" ? "Exigente Exportación" : "Flexible Campaña Alta"}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalVerDesaprobadosExcluidos(false);
                    if (onOpenConfigEvaluacion) onOpenConfigEvaluacion();
                    else setIsInternalConfigEvaluacionOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-800 border border-slate-200 text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5 text-amber-700" />
                  <span>Ajustes de Criterios (24 Parámetros)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalVerDesaprobadosExcluidos(false)}
                  className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer transition-colors shadow"
                >
                  Entendido / Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL INTERNO DE CONFIGURACIÓN DE CRITERIOS DE EVALUACIÓN (SI NO SE ABRE GLOBALMENTE) */}
      {isInternalConfigEvaluacionOpen && (
        <ConfigEvaluacionLotesModal
          isOpen={isInternalConfigEvaluacionOpen}
          onClose={() => setIsInternalConfigEvaluacionOpen(false)}
          config={activeEvalConfig}
          onSaveConfig={async (newCfg) => {
            handleCambiarCriterioRapido(newCfg);
            setIsInternalConfigEvaluacionOpen(false);
          }}
          currentUser={currentUser}
          lotes={lotesSincronizados}
          analisisHumedos={analisisSincronizados}
        />
      )}

      {/* MODAL DE CONTROL Y GESTIÓN DE SUSTENTO TÉCNICO EXPERIMENTAL (APROBAR, EDITAR O RECHAZAR) */}
      {modalSustentoLote.isOpen && modalSustentoLote.lote && (
        <ModalSustentoExperimentalLote
          isOpen={modalSustentoLote.isOpen}
          lote={modalSustentoLote.lote}
          analisisHumedo={(analisisSincronizados || []).find(a => compareLoteCodes(a.LOTE_ID, modalSustentoLote.lote?.LOTE_ID))}
          evalResult={modalSustentoLote.lote ? (modalSustentoLote.lote as any).aptitudInfo || verificarAptitudProgramacionLote(modalSustentoLote.lote, (analisisSincronizados || []).find(a => compareLoteCodes(a.LOTE_ID, modalSustentoLote.lote?.LOTE_ID)), undefined, activeEvalConfig) : null}
          currentUser={currentUser}
          initialModo={modalSustentoLote.modo}
          onClose={() => setModalSustentoLote({ isOpen: false, lote: null, modo: "aprobar" })}
          onAprobar={(lot, sust, cond) => {
            const usr = currentUser?.nombre || "Jefe de Planta / Programador";
            const rol = (currentUser as any)?.rol || "JEFE_PLANTA";
            const updated = localDB.aprobarSustentoExperimental(lot.LOTE_ID, sust, cond, usr, rol);
            cloudSyncService.syncLote(updated).catch(() => {});
            setNotifMensaje(`✅ Sustento técnico aprobado para el lote ${lot.LOTE_ID}. Lote habilitado para Programar.`);
            setTimeout(() => setNotifMensaje(null), 4000);
          }}
          onEditar={(lot, sust, cond, aprobarDirecto) => {
            handleGuardarEdicionSustento(lot, sust, cond, aprobarDirecto);
          }}
          onRechazar={(lot, motivo) => {
            handleRechazarSustento(lot, motivo);
          }}
        />
      )}
    </div>
  );
};
