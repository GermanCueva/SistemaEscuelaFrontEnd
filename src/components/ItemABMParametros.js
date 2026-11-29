import React, { useState, useEffect, useCallback } from 'react';
import { useInstitution } from '../context/InstitutionContext';
import { Settings, Building2, Edit, Plus, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import Swal from 'sweetalert2';

export const ABMParametros = () => {
  const { activeInstitutionId, setActiveInstitutionId, institutions = [] } = useInstitution();
  const [params, setParams] = useState([]);
  const [editingParam, setEditingParam] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [newParam, setNewParam] = useState({
    parametro: '',
    descripcion: '',
    desc_corta: '',
    valor: '',
    version_publicacion: ''
  });

  const safeInstitutions = Array.isArray(institutions) ? institutions : [];

  const fetchParams = useCallback(() => {
    if (!activeInstitutionId) return;

    setParams([]);
    const token = localStorage.getItem('token');
    const baseUrl = process.env.REACT_APP_API_URL || '';
    const url = `${baseUrl}/api/parametros?id_establecimiento=${activeInstitutionId}&identidadeducativa=${activeInstitutionId}`;

    fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
        return res.json();
      })
      .then(data => {
        const list = Array.isArray(data) ? data : (data?.data || []);
        setParams(list);
      })
      .catch(err => console.error('Error cargando parámetros:', err));
  }, [activeInstitutionId]);

  // Cargar parámetros en tiempo real cuando cambia la institución elegida
  useEffect(() => {
    fetchParams();
  }, [fetchParams]);

  // ALTA DE PARÁMETRO (POST)
  const handleCreate = async (e) => {
    e.preventDefault();
    if (!activeInstitutionId) {
      toast.warning('Por favor, selecciona una institución primero.');
      return;
    }

    const token = localStorage.getItem('token');
    const baseUrl = process.env.REACT_APP_API_URL || '';

    const payload = {
      ...newParam,
      id_establecimiento: activeInstitutionId,
      identidadeducativa: activeInstitutionId
    };

    try {
      const res = await fetch(`${baseUrl}/api/parametros`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || errData.error || `HTTP error! status: ${res.status}`);
      }

      toast.success('Parámetro creado correctamente.');
      fetchParams();
      setIsCreating(false);
      setNewParam({ parametro: '', descripcion: '', desc_corta: '', valor: '', version_publicacion: '' });
    } catch (err) {
      console.error('Error al crear parámetro:', err);
      toast.error(err.message || 'No se pudo crear el parámetro.');
    }
  };

  // EDICIÓN DE PARÁMETRO (PUT)
  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingParam) return;

    const nombreAnterior = String(editingParam.originalParametro ?? '').trim();
    const nombreNuevo = String(editingParam.parametro ?? '').trim();
    const valorAnterior = String(editingParam.originalValor ?? '').trim();
    const valorNuevo = String(editingParam.valor ?? '').trim();

    const cambioNombre = nombreAnterior !== nombreNuevo;
    const cambioValor = valorAnterior !== valorNuevo;

    // Advertencia preventiva si se modifica el nombre del parámetro y/o su valor
    if (cambioNombre || cambioValor) {
      const detalleCambios = [];
      if (cambioNombre) {
        detalleCambios.push(`<li><b>Nombre:</b> <code>${nombreAnterior}</code> &rarr; <code>${nombreNuevo}</code></li>`);
      }
      if (cambioValor) {
        detalleCambios.push(`<li><b>Valor:</b> <code>${valorAnterior}</code> &rarr; <code>${valorNuevo}</code></li>`);
      }

      const confirmacion = await Swal.fire({
        title: '¿Confirmar modificación crítica?',
        html: `
          <div style="text-align: left; font-size: 0.9rem;">
            <p style="margin-bottom: 8px;">Estás por modificar campos sensibles del parámetro:</p>
            <ul style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 10px 14px; margin-bottom: 12px; list-style: disc inside;">
              ${detalleCambios.join('')}
            </ul>
            <p style="color: #b45309; font-weight: 600;">
              ⚠️ Atención: Cambiar el nombre o el valor de un parámetro puede alterar el comportamiento y los cálculos del sistema.
            </p>
            <p style="margin-top: 8px;">¿Deseas continuar y guardar los cambios?</p>
          </div>
        `,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d97706',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'Sí, continuar',
        cancelButtonText: 'No, cancelar'
      });

      if (!confirmacion.isConfirmed) return;
    }

    const token = localStorage.getItem('token');
    const baseUrl = process.env.REACT_APP_API_URL || '';
    const paramId = editingParam.id_parametro || nombreAnterior || nombreNuevo;

    const { originalParametro, originalValor, ...cleanEditingParam } = editingParam;

    const payload = {
      ...cleanEditingParam,
      id_establecimiento: activeInstitutionId,
      identidadeducativa: activeInstitutionId
    };

    try {
      const res = await fetch(`${baseUrl}/api/parametros/${paramId}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || errData.error || `HTTP error! status: ${res.status}`);
      }

      toast.success('Parámetro actualizado correctamente.');
      setParams(params.map(p => 
        (p.id_parametro ? p.id_parametro === cleanEditingParam.id_parametro : p.parametro === nombreAnterior) 
          ? cleanEditingParam 
          : p
      ));
      setEditingParam(null);
    } catch (err) {
      console.error('Error al actualizar parámetro:', err);
      toast.error(err.message || 'No se pudo actualizar el parámetro.');
    }
  };

  // ELIMINACIÓN DE PARÁMETRO (DELETE)
  const handleDelete = async (param) => {
    const result = await Swal.fire({
      title: '¿Eliminar parámetro?',
      text: `Se eliminará "${param.parametro}" de esta institución.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    });

    if (!result.isConfirmed) return;

    const token = localStorage.getItem('token');
    const baseUrl = process.env.REACT_APP_API_URL || '';
    const paramId = param.id_parametro || param.parametro;

    try {
      const res = await fetch(`${baseUrl}/api/parametros/${paramId}?id_establecimiento=${activeInstitutionId}&identidadeducativa=${activeInstitutionId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });

      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

      toast.success('Parámetro eliminado.');
      setParams(params.filter(p => 
        (p.id_parametro ? p.id_parametro !== param.id_parametro : p.parametro !== param.parametro)
      ));
    } catch (err) {
      console.error('Error al eliminar parámetro:', err);
      toast.error('No se pudo eliminar el parámetro.');
    }
  };

  return (
    <div className="p-6 bg-slate-50 min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Settings className="w-6 h-6 text-indigo-600" /> Parámetros del Sistema
          </h1>
          <p className="text-sm text-slate-500">
            Ajuste de valores para la institución activa (ID: {activeInstitutionId || 'Ninguna'})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* SELECTOR DE INSTITUCIÓN */}
          <div className="flex items-center gap-2 bg-white border p-2 rounded-lg shadow-sm">
            <Building2 className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-semibold text-slate-600">Escuela:</span>
            <select
              value={activeInstitutionId || ''}
              onChange={(e) => setActiveInstitutionId(Number(e.target.value))}
              className="text-sm font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            >
              {safeInstitutions.length === 0 ? (
                <option value="">Cargando / Sin escuelas</option>
              ) : (
                safeInstitutions.map(inst => {
                  const id = inst.identidadeducativa || inst.id_establecimiento || inst.id;
                  const nombre = inst.entidadeducativa || inst.nombre || inst.escuela;
                  return (
                    <option key={id} value={id}>
                      {nombre}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {/* BOTÓN NUEVO PARÁMETRO */}
          <button
            onClick={() => setIsCreating(true)}
            disabled={!activeInstitutionId}
            className="flex items-center gap-1.5 bg-indigo-600 text-white text-sm font-semibold px-4 py-2 rounded-lg shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Plus className="w-4 h-4" /> Nuevo Parámetro
          </button>
        </div>
      </div>

      {/* TABLA DE PARÁMETROS */}
      <div className="bg-white rounded-xl shadow border overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-100 text-slate-700 uppercase font-semibold text-xs border-b">
            <tr>
              <th className="px-4 py-3">Parámetro</th>
              <th className="px-4 py-3">Desc. Corta</th>
              <th className="px-4 py-3">Descripción</th>
              <th className="px-4 py-3">Valor Actual</th>
              <th className="px-4 py-3">Versión</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {params.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">
                  No hay parámetros cargados para esta institución.
                </td>
              </tr>
            ) : (
              params.map((p) => {
                const key = p.id_parametro || p.parametro;
                return (
                  <tr key={key} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-800">{p.parametro}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600">{p.desc_corta || '-'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{p.descripcion}</td>
                    <td className="px-4 py-3 font-mono bg-slate-50 rounded text-slate-900">{p.valor}</td>
                    <td className="px-4 py-3 text-xs">{p.version_publicacion || '-'}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() =>
                            setEditingParam({
                              ...p,
                              originalParametro: p.parametro,
                              originalValor: p.valor
                            })
                          }
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title="Editar"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(p)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL DE ALTA */}
      {isCreating && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 max-w-md w-full shadow-xl">
            <h3 className="font-bold text-lg text-slate-800 mb-1">Nuevo Parámetro</h3>
            <p className="text-xs text-slate-500 mb-4">
              Se asociará a la institución activa (ID: {activeInstitutionId})
            </p>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre del Parámetro *</label>
                <input
                  type="text"
                  placeholder="Ej: MONTO_MATRICULA"
                  value={newParam.parametro}
                  onChange={(e) => setNewParam({ ...newParam, parametro: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm font-semibold"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Descripción Corta *</label>
                <input
                  type="text"
                  placeholder="Ej: Monto Matrícula"
                  value={newParam.desc_corta}
                  onChange={(e) => setNewParam({ ...newParam, desc_corta: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Descripción</label>
                <input
                  type="text"
                  placeholder="Breve detalle de uso"
                  value={newParam.descripcion}
                  onChange={(e) => setNewParam({ ...newParam, descripcion: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Valor *</label>
                <input
                  type="text"
                  placeholder="Valor inicial"
                  value={newParam.valor}
                  onChange={(e) => setNewParam({ ...newParam, valor: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Versión Publicación</label>
                <input
                  type="text"
                  placeholder="Ej: 1.0 (opcional)"
                  value={newParam.version_publicacion}
                  onChange={(e) => setNewParam({ ...newParam, version_publicacion: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setNewParam({ parametro: '', descripcion: '', desc_corta: '', valor: '', version_publicacion: '' });
                  }}
                  className="px-4 py-2 text-sm border rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  Crear Parámetro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE EDICIÓN */}
      {editingParam && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 max-w-md w-full shadow-xl">
            <h3 className="font-bold text-lg text-slate-800 mb-1">Editar Parámetro</h3>
            <p className="text-xs text-slate-500 mb-4">
              Institución activa (ID: {activeInstitutionId})
            </p>
            <form onSubmit={handleUpdate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre del Parámetro *</label>
                <input
                  type="text"
                  value={editingParam.parametro || ''}
                  onChange={(e) => setEditingParam({ ...editingParam, parametro: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm font-semibold"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Descripción Corta *</label>
                <input
                  type="text"
                  value={editingParam.desc_corta || ''}
                  onChange={(e) => setEditingParam({ ...editingParam, desc_corta: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Descripción</label>
                <input
                  type="text"
                  value={editingParam.descripcion || ''}
                  onChange={(e) => setEditingParam({ ...editingParam, descripcion: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Valor *</label>
                <input
                  type="text"
                  value={editingParam.valor || ''}
                  onChange={(e) => setEditingParam({ ...editingParam, valor: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Versión Publicación</label>
                <input
                  type="text"
                  value={editingParam.version_publicacion || ''}
                  onChange={(e) => setEditingParam({ ...editingParam, version_publicacion: e.target.value })}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingParam(null)}
                  className="px-4 py-2 text-sm border rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};