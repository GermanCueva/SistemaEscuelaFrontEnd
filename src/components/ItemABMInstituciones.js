import React, { useState, useEffect, useCallback } from 'react';
import { Building2, Edit, Plus, Upload, Image as ImageIcon, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import Swal from 'sweetalert2';


const INITIAL_FORM_STATE = {
  entidadeducativa: '',
  cuit: '',
  cue: '',
  direccion: '',
  numero: '',
  cp: '',
  localidad: '',
  provincia: '',
  pais: '',
  correo: '',
  clave_aplicacion_email: '',
  telefono: '',
  apoderado: '',
  logo: null
};

export const ABMEntidadesEducativas = () => {
  const [instituciones, setInstituciones] = useState([]);
  const [localidades, setLocalidades] = useState([]);
  const [provincias, setProvincias] = useState([]);
  const [paises, setPaises] = useState([]);

  const [selectedInst, setSelectedInst] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');

  const token = localStorage.getItem('token');
  const baseUrl = process.env.REACT_APP_API_URL || '';



  const fetchInstituciones = useCallback(async () => {
    try {
      const res = await fetch(`${baseUrl}/api/escuela/todas`, {
        headers: { ...(token ? { 'Authorization': `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        setInstituciones(Array.isArray(data) ? data : (data?.data || []));
      }
    } catch (err) {
      console.error('Error cargando instituciones:', err);
    }
  }, [baseUrl, token]);

  const fetchCatalogos = useCallback(async () => {
    const headers = { ...(token ? { 'Authorization': `Bearer ${token}` } : {}) };

    // Cargar Localidades
    try {
      const resLoc = await fetch(`${baseUrl}/api/localidades`, { headers });
      if (resLoc.ok) {
        const data = await resLoc.json();
        setLocalidades(Array.isArray(data) ? data : (data?.data || []));
      }
    } catch (err) {
      console.error('Error localidades:', err);
    }

    // Cargar Provincias
    try {
      const resProv = await fetch(`${baseUrl}/api/provincias`, { headers });
      if (resProv.ok) {
        const data = await resProv.json();
        setProvincias(Array.isArray(data) ? data : (data?.data || []));
      }
    } catch (err) {
      console.error('Error provincias:', err);
    }

    try {
      const resPais = await fetch(`${baseUrl}/api/paises`, { headers });
      if (resPais.ok) {
        const data = await resPais.json();
        setPaises(Array.isArray(data) ? data : (data?.data || []));
      }
    } catch (err) {
      console.error('Error paises:', err);
    }
  }, [baseUrl, token]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setSelectedInst((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setLogoFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleNew = () => {
    setSelectedInst({ ...INITIAL_FORM_STATE });
    setLogoFile(null);
    setPreviewUrl('');
  };

const handleEdit = (inst) => {
  setSelectedInst({
    ...inst,
    direccion: inst.direccion || inst.domicilio || '',
    correo: inst.correo || inst.email || '',
    clave_aplicacion_email: '',
    cp: inst.cp || inst.codigo_postal || '',
    pais: inst.pais || inst.id_pais || ''
  });
  setLogoFile(null);
  setPreviewUrl('');
};

  const handleDelete = async (inst) => {
  const id = inst.identidadeducativa || inst.id_establecimiento;
  if (!id) return;

const result = await Swal.fire({
    title: '¿Eliminar institución?',
    html: `¿Estás seguro de que deseas eliminar la institución <strong>"${inst.entidadeducativa}"</strong>?<br><span style="font-size: 0.85rem; color: #64748b;">Esta acción no se puede deshacer.</span>`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc2626', // Rojo (red-600)
    cancelButtonColor: '#64748b',  // Gris (slate-500)
    confirmButtonText: 'Sí, eliminar',
    cancelButtonText: 'Cancelar',
    reverseButtons: true
  });

  if (!result.isConfirmed) return;

  try {
    const res = await fetch(`${baseUrl}/api/escuela/${id}`, {
      method: 'DELETE',
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    });

    if (res.ok) {
      toast.success('Institución eliminada correctamente');
      fetchInstituciones();

      // Si el usuario tenía abierto el formulario editando esta misma institución, lo cerramos
      const selectedId = selectedInst?.identidadeducativa || selectedInst?.id_establecimiento;
      if (String(selectedId) === String(id)) {
        setSelectedInst(null);
        setLogoFile(null);
        setPreviewUrl('');
      }
    } else {
      const errorData = await res.json().catch(() => ({}));
      toast.error(errorData.error || errorData.message || 'Error al eliminar la institución');
    }
  } catch (err) {
    console.error('Error al eliminar:', err);
    toast.error('No se pudo conectar con el servidor');
  }
};

const handleSubmit = async (e) => {
  e.preventDefault();
  if (!selectedInst) return;

  try {
    let logoFinal = selectedInst.logo || null;

    // 1. Si hay imagen nueva, la subimos primero (igual que en Usuarios)
  if (logoFile) {
  const formImg = new FormData();
  formImg.append('imagen', logoFile);

  const resImg = await fetch(`${baseUrl}/api/escuela/upload-logo`, {
    method: 'POST',
    headers: {
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    },
    body: formImg
  });

  if (!resImg.ok) {
    const errImg = await resImg.json().catch(() => ({}));
    toast.error(errImg.error || `Error al subir la imagen (${resImg.status})`);
    return; // Detiene el guardado para no mostrar el toast verde falso
  }

  const dataImg = await resImg.json();
  logoFinal = dataImg.url || dataImg.imagenUrl || dataImg.ruta || dataImg;
}

  const claveLimpia = (selectedInst.clave_aplicacion_email || '').replace(/\s+/g, '').trim();

    // 2. Enviamos los datos como JSON normal a POST / PUT
    const payload = {
      ...selectedInst,
      clave_aplicacion_email: claveLimpia || null,
      logo: logoFinal
    };

    const id = selectedInst.identidadeducativa || selectedInst.id_establecimiento;
    const url = id ? `${baseUrl}/api/escuela/${id}` : `${baseUrl}/api/escuela`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      toast.success(id ? 'Institución actualizada correctamente' : 'Institución creada correctamente');
      fetchInstituciones();
      setSelectedInst(null);
      setLogoFile(null);
      setPreviewUrl('');
    } else {
      const errorData = await res.json().catch(() => ({}));
      toast.error(errorData.error || errorData.message || 'Error al guardar la institución');
    }
  } catch (err) {
    console.error('Error al guardar:', err);
  }
};

  useEffect(() => {
    fetchInstituciones();
    fetchCatalogos();
  }, [fetchInstituciones, fetchCatalogos]);

  const esEdicion = Boolean(selectedInst?.identidadeducativa || selectedInst?.id_establecimiento);

const getLogoUrl = (logoPath) => {
  if (!logoPath) return null;
  if (logoPath.startsWith('http') || logoPath.startsWith('blob:')) return logoPath;
  const cleanPath = logoPath.replace(/^\/+/, '');
  return `${baseUrl}/${cleanPath}`;
};

  return (
    <div className="p-6 bg-slate-50 min-h-screen space-y-6">
      
      {/* 1. LISTA DE INSTITUCIONES */}
      <div className="bg-white rounded-xl shadow border overflow-hidden">
        <div className="p-4 bg-slate-100 border-b flex justify-between items-center">
          <h2 className="font-bold text-slate-800 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-indigo-600" /> Instituciones Educativas
          </h2>

          <button
            type="button"
            onClick={handleNew}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" /> Nueva Institución
          </button>
        </div>

        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-xs border-b">
            <tr>
              <th className="px-4 py-3">Logo</th>
              <th className="px-4 py-3">Entidad Educativa</th>
              <th className="px-4 py-3">CUIT / CUE</th>
              <th className="px-4 py-3">Localidad / Provincia</th>
              <th className="px-4 py-3">Teléfono</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {instituciones.map((inst) => {
              const id = inst.identidadeducativa || inst.id_establecimiento;
              const logoPath = inst.logo || inst.imagen_url || inst.url_logo;
              const fullLogoUrl = getLogoUrl(logoPath);

              const locObj = localidades.find(
                (l) => String(l.id_localidad) === String(inst.localidad || inst.id_localidad)
              );
              const provObj = provincias.find(
                (p) => String(p.id_provincia) === String(inst.provincia || inst.id_provincia)
              );

              const nombreLocalidad = locObj?.nombre || locObj?.localidad || inst.localidad || '-';
              const nombreProvincia =
                provObj?.nombre || provObj?.provincia || provObj?.descripcion || inst.provincia || '-';

              return (
                <tr key={id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    {fullLogoUrl ? (
                      <img
                        src={fullLogoUrl}
                        alt="Logo"
                        className="w-10 h-10 object-contain rounded border bg-white p-1"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded border bg-slate-100 flex items-center justify-center text-slate-400">
                        <ImageIcon className="w-5 h-5" />
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800">{inst.entidadeducativa}</td>
                  <td className="px-4 py-3 text-xs">
                    {inst.cuit || '-'} / {inst.cue || '-'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {nombreLocalidad}, {nombreProvincia}
                  </td>
                  <td className="px-4 py-3 text-xs">{inst.telefono || '-'}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEdit(inst)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg border border-blue-200 transition-colors"
                          title="Editar"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(inst)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg border border-red-200 transition-colors"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 2. FORMULARIO DE EDICIÓN / ALTA */}
      {selectedInst && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow border p-6 space-y-6">
          <div className="flex justify-between items-center border-b pb-2">
            <h3 className="text-lg font-bold text-slate-800">
              {esEdicion
                ? `Editar Institución: ${selectedInst.entidadeducativa}`
                : 'Nueva Institución Educativa'}
            </h3>
            <span
              className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                esEdicion ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {esEdicion ? 'Modo Edición' : 'Alta Nueva'}
            </span>
          </div>

          {/* DATOS PRINCIPALES + PREVISUALIZACIÓN DE LOGO */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold text-indigo-600 uppercase tracking-wider">Datos Principales</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre Entidad *</label>
                <input
                  type="text"
                  name="entidadeducativa"
                  value={selectedInst.entidadeducativa || ''}
                  onChange={handleInputChange}
                  className="w-full border rounded-lg p-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Logo Institucional</label>
                <div className="flex items-center gap-3 border p-2 rounded-lg bg-slate-50">
                  {previewUrl || selectedInst.logo ? (
                  <img
                    src={previewUrl || getLogoUrl(selectedInst.logo)}
                    alt="Preview Logo"
                    className="w-12 h-12 object-contain rounded border bg-white p-1"
                  />
                  ) : (
                    <div className="w-12 h-12 rounded border bg-slate-200 flex items-center justify-center text-slate-400">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}

                  <label className="cursor-pointer px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1 shadow-sm">
                    <Upload className="w-4 h-4 text-indigo-600" />
                    <span>{previewUrl ? 'Cambiar nueva' : 'Subir imagen'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">CUIT</label>
                <input
                  type="text"
                  name="cuit"
                  value={selectedInst.cuit || ''}
                  onChange={handleInputChange}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">CUE</label>
                <input
                  type="text"
                  name="cue"
                  value={selectedInst.cue || ''}
                  onChange={handleInputChange}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* DOMICILIO Y GEOGRAFÍA (SIN DEPARTAMENTO) */}
          <div className="space-y-4 pt-4 border-t">
            <h4 className="text-xs font-bold text-indigo-600 uppercase tracking-wider">Domicilio y Geografía</h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Dirección</label>
                <input
                  type="text"
                  name="direccion"
                  value={selectedInst.direccion || ''}
                  onChange={handleInputChange}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Número</label>
                <input
                  type="text"
                  name="numero"
                  value={selectedInst.numero || ''}
                  onChange={handleInputChange}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Código Postal</label>
                <input
                  type="text"
                  name="cp"
                  value={selectedInst.cp || ''}
                  onChange={handleInputChange}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>

              <div className="md:col-span-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Localidad</label>
                  <select
                    name="localidad"
                    value={selectedInst.localidad || selectedInst.id_localidad || ''}
                    onChange={handleInputChange}
                    className="w-full border rounded-lg p-2 text-sm bg-white"
                  >
                    <option value="">Seleccione localidad...</option>
                    {localidades.map((loc) => (
                      <option key={loc.id_localidad} value={loc.id_localidad}>
                        {loc.nombre || loc.localidad}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Provincia</label>
                  <select
                    name="provincia"
                    value={selectedInst.provincia || selectedInst.id_provincia || ''}
                    onChange={handleInputChange}
                    className="w-full border rounded-lg p-2 text-sm bg-white"
                  >
                    <option value="">Seleccione provincia...</option>
                    {provincias.map((prov) => (
                      <option key={prov.id_provincia} value={prov.id_provincia}>
                        {prov.nombre || prov.provincia || prov.descripcion}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">País</label>
                  <select
                    name="pais"
                    value={selectedInst.pais || selectedInst.id_pais || ''}
                    onChange={handleInputChange}
                    className="w-full border rounded-lg p-2 text-sm bg-white"
                  >
                    <option value="">Seleccione país...</option>
                    {paises.map((p) => {
                      const idPais = p.id_pais ?? p.id_nacionalidad ?? p.id;
                      const nombrePais =
                        p.nombre ||
                        p.pais ||
                        p.nacionalidad ||
                        p.descripcion ||
                        Object.values(p).find((val) => typeof val === 'string' && isNaN(val));

                      return (
                        <option key={idPais} value={idPais}>
                          {nombrePais}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* CONTACTO */}
          <div className="space-y-4 pt-4 border-t">
            <h4 className="text-xs font-bold text-indigo-600 uppercase tracking-wider">Contacto y Representante</h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Correo Electrónico</label>
                <input
                  type="email"
                  name="correo"
                  value={selectedInst.correo || ''}
                  onChange={handleInputChange}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Clave de Aplicación (Gmail)
                </label>
                <input
                  type="password"
                  name="clave_aplicacion_email"
                  value={selectedInst.clave_aplicacion_email || ''}
                  onChange={handleInputChange}
                  placeholder="16 caracteres"
                  autoComplete="new-password"
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Teléfono</label>
                <input
                  type="text"
                  name="telefono"
                  value={selectedInst.telefono || ''}
                  onChange={handleInputChange}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Apoderado</label>
                <input
                  type="text"
                  name="apoderado"
                  value={selectedInst.apoderado || ''}
                  onChange={handleInputChange}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* BOTONES DE ACCIÓN */}
          <div className="flex justify-end gap-2 pt-4 border-t">
            <button
              type="button"
              onClick={() => {
                setSelectedInst(null);
                setLogoFile(null);
                setPreviewUrl('');
              }}
              className="px-4 py-2 border rounded-lg text-sm text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 text-white font-semibold rounded-lg text-sm hover:bg-indigo-700 shadow"
            >
              {esEdicion ? 'Guardar Cambios' : 'Crear Institución'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};