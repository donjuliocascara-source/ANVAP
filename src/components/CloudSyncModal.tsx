import React, { useState, useEffect } from "react";
import { 
  Cloud, 
  CloudCheck, 
  CloudOff, 
  RefreshCw, 
  UploadCloud, 
  DownloadCloud, 
  CheckCircle2, 
  AlertCircle, 
  Database, 
  Server, 
  X,
  Laptop,
  Trash2
} from "lucide-react";
import { cloudSyncService, CloudSyncStatus } from "../services/cloudSyncService";
import { localDB } from "../utils/localDB";

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSyncComplete?: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  onClose,
  onSyncComplete
}) => {
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(cloudSyncService.status);
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [localLotesCount, setLocalLotesCount] = useState(0);
  const [localBatchesCount, setLocalBatchesCount] = useState(0);
  const [localControlesCount, setLocalControlesCount] = useState(0);
  const [localProgsCount, setLocalProgsCount] = useState(0);
  const [showConfirmPurge, setShowConfirmPurge] = useState(false);

  const refreshCounts = () => {
    const state = localDB.getState();
    setLocalLotesCount(state.lotes?.length || 0);
    setLocalBatchesCount(state.batchesVaporizado?.length || 0);
    setLocalControlesCount(state.controlVaporizado?.length || 0);
    setLocalProgsCount(state.programacionesOficiales?.length || state.programacionApit?.length || 0);
  };

  useEffect(() => {
    const unsub = cloudSyncService.subscribeStatus((newStatus) => {
      setSyncStatus(newStatus);
    });
    refreshCounts();

    return () => unsub();
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePull = async () => {
    setIsProcessing(true);
    setSuccessMessage(null);
    try {
      const ok = await cloudSyncService.pullAllFromCloud();
      if (ok) {
        setSuccessMessage("¡Datos descargados y actualizados con éxito desde la nube!");
        refreshCounts();
        if (onSyncComplete) onSyncComplete();
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePush = async () => {
    setIsProcessing(true);
    setSuccessMessage(null);
    try {
      const ok = await cloudSyncService.pushAllLocalToCloud();
      if (ok) {
        setSuccessMessage("¡Todos los datos locales han sido subidos a la nube! Ahora estarán disponibles en todas las demás computadoras.");
        refreshCounts();
        if (onSyncComplete) onSyncComplete();
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePurge = async () => {
    setIsProcessing(true);
    setSuccessMessage(null);
    try {
      await cloudSyncService.purgeAllOperationalData();
      setSuccessMessage("¡Información registrada eliminada exitosamente! El sistema está limpio y listo para iniciar las pruebas.");
      refreshCounts();
      setShowConfirmPurge(false);
      if (onSyncComplete) onSyncComplete();
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
      <div 
        id="cloud-sync-modal"
        className="relative w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-200 bg-gradient-to-r from-blue-50 via-slate-50 to-indigo-50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 border border-blue-300 text-blue-600 rounded-xl">
              <Cloud className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                Sincronización en la Nube
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-700">
                  Firebase Activo
                </span>
              </h2>
              <p className="text-xs text-slate-600">
                Base de datos centralizada multi-dispositivo en tiempo real
              </p>
            </div>
          </div>
          <button
            id="close-cloud-sync-modal-btn"
            onClick={onClose}
            className="p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 overflow-y-auto max-h-[75vh]">
          {/* Explanation Alert */}
          <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-slate-700 leading-relaxed space-y-2">
            <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Sincronización 100% Automática</span>
            </div>
            <p>
              <strong>NO necesitas presionar ningún botón.</strong> Todo lote, humedad, batch o análisis que registres o edites se envía a la nube en tiempo real de forma automática.
            </p>
            <p className="text-slate-600">
              Cualquier otra computadora con el sistema abierto recibe los cambios al instante sin necesidad de recargar la página. Los botones de abajo solo son útiles si deseas forzar una actualización manual.
            </p>
          </div>

          {/* Metric Status Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[11px] uppercase tracking-wider text-slate-600 block mb-1">
                Conexión
              </span>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-xs font-semibold text-emerald-700">
                  En Tiempo Real
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[11px] uppercase tracking-wider text-slate-600 block mb-1">
                Lotes
              </span>
              <div className="flex items-center gap-2">
                <Database className="w-3.5 h-3.5 text-blue-600" />
                <span className="text-xs font-semibold text-slate-900">
                  {localLotesCount} registrados
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[11px] uppercase tracking-wider text-slate-600 block mb-1">
                Batches APIT
              </span>
              <div className="flex items-center gap-2">
                <Server className="w-3.5 h-3.5 text-amber-700" />
                <span className="text-xs font-semibold text-slate-900">
                  {localBatchesCount} batches
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[11px] uppercase tracking-wider text-slate-600 block mb-1">
                Controles & Prog
              </span>
              <div className="flex items-center gap-2">
                <CloudCheck className="w-3.5 h-3.5 text-purple-600" />
                <span className="text-xs font-semibold text-slate-900">
                  {localControlesCount} ctrl / {localProgsCount} prog
                </span>
              </div>
            </div>
          </div>

          {/* Messages */}
          {successMessage && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center gap-3 text-emerald-700 text-xs animate-fade-in">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-700" />
              <span>{successMessage}</span>
            </div>
          )}

          {syncStatus.error && (
            <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl flex items-center gap-3 text-rose-700 text-xs">
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
              <span>{syncStatus.error}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3 pt-2">
            <button
              id="btn-pull-cloud-data"
              onClick={handlePull}
              disabled={isProcessing}
              className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl font-medium text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-blue-600/20 transition-all cursor-pointer"
            >
              <DownloadCloud className={`w-4 h-4 ${isProcessing ? 'animate-bounce' : ''}`} />
              {isProcessing ? "Procesando..." : "Descargar y Actualizar de la Nube"}
            </button>
            <p className="text-[11px] text-slate-600 text-center">
              Trae inmediatamente a esta máquina cualquier dato que hayas ingresado en otra computadora.
            </p>

            <div className="relative py-2 flex items-center justify-center">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200" /></div>
              <span className="relative px-3 bg-white text-slate-600 text-[11px] uppercase tracking-wider">O también</span>
            </div>

            <button
              id="btn-push-cloud-data"
              onClick={handlePush}
              disabled={isProcessing}
              className="w-full py-3 px-4 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 border border-slate-300 hover:border-slate-300 rounded-xl font-medium text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 text-emerald-700" />
              Subir Todos los Datos Locales a la Nube
            </button>
            <p className="text-[11px] text-slate-600 text-center">
              Sube todos los datos que tengas guardados en esta máquina para que queden centralizados en el servidor.
            </p>

            {/* Zona de Peligro: Reiniciar base de datos para pruebas */}
            <div className="pt-3 mt-2 border-t border-slate-200">
              {!showConfirmPurge ? (
                <button
                  id="btn-open-confirm-purge"
                  type="button"
                  onClick={() => setShowConfirmPurge(true)}
                  disabled={isProcessing}
                  className="w-full py-2.5 px-4 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 hover:border-rose-300 rounded-xl font-medium text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  Eliminar Información Registrada para Iniciar Pruebas
                </button>
              ) : (
                <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl space-y-2.5 animate-fade-in">
                  <div className="text-xs text-rose-800 font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    ¿Confirmas eliminar toda la información para pruebas?
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    Se eliminarán de forma definitiva todos los lotes, registros de humedad, análisis y batches registrados en la nube (Firestore) y en esta máquina local, dejándote el sistema totalmente limpio desde cero.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      id="btn-confirm-purge-execute"
                      type="button"
                      onClick={handlePurge}
                      disabled={isProcessing}
                      className="flex-1 py-2 px-3 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-rose-500/20"
                    >
                      {isProcessing ? "Eliminando..." : "Sí, Eliminar Toda la Información"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowConfirmPurge(false)}
                      disabled={isProcessing}
                      className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs rounded-lg transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            id="btn-close-cloud-sync"
            onClick={onClose}
            className="px-5 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
