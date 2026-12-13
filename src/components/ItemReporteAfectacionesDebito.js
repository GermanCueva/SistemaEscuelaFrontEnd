import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileText, Filter, RefreshCw, Search, XCircle } from 'lucide-react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const CUOTAS = [
  { valor: 1, nombre: 'Enero' },
  { valor: 2, nombre: 'Febrero' },
  { valor: 3, nombre: 'Marzo' },
  { valor: 4, nombre: 'Abril' },
  { valor: 5, nombre: 'Mayo' },
  { valor: 6, nombre: 'Junio' },
  { valor: 7, nombre: 'Julio' },
  { valor: 8, nombre: 'Agosto' },
  { valor: 9, nombre: 'Septiembre' },
  { valor: 10, nombre: 'Octubre' },
  { valor: 11, nombre: 'Noviembre' },
  { valor: 12, nombre: 'Diciembre' }
];

const COLUMNAS = [
  { key: 'nombre_archivo', label: 'Nombre archivo' },
  { key: 'numero_tarjeta', label: 'Nro. tarjeta' },
  { key: 'numero_tarjeta_nueva', label: 'Nro. tarjeta nueva' },
  { key: 'alumno', label: 'Alumno' },
  { key: 'documento', label: 'Nro. documento' },
  { key: 'estado_alumno', label: 'Estado alumno' },
  { key: 'fecha_presentacion', label: 'Fecha presentación' },
  { key: 'importe', label: 'Importe' },
  { key: 'numero_autorizacion', label: 'Nro. autorización' },
  { key: 'fecha_respuesta', label: 'Fecha respuesta' },
  { key: 'rechazo1', label: 'Rechazo 1 - Nro.' },
  { key: 'motivo_rechazo1', label: 'Motivo rechazo 1' },
  { key: 'rechazo2', label: 'Rechazo 2 - Nro.' },
  { key: 'motivo_rechazo2', label: 'Motivo rechazo 2' },
  { key: 'codigo_error_debito', label: 'Nro. error débito' },
  { key: 'descripcion_error_debito', label: 'Descripción error' }
];

const formatearFecha = (valor) => {
  if (!valor) return '-';
  const soloFecha = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (soloFecha) return `${soloFecha[3]}/${soloFecha[2]}/${soloFecha[1]}`;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? String(valor) : fecha.toLocaleDateString('es-AR');
};

const formatearImporte = (valor) => {
  if (valor === null || valor === undefined || valor === '') return '-';
  const importe = Number(valor);
  return Number.isFinite(importe)
    ? new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(importe)
    : String(valor);
};

const obtenerValor = (fila, columna) => {
  const valor = fila[columna.key];
  if (columna.key === 'fecha_presentacion' || columna.key === 'fecha_respuesta') {
    return formatearFecha(valor);
  }
  if (columna.key === 'importe') return formatearImporte(valor);
  return valor === null || valor === undefined || valor === '' ? '-' : String(valor);
};

function TablaAfectaciones({ titulo, filas, exitosa }) {
  const Icono = exitosa ? CheckCircle2 : XCircle;
  const estilos = exitosa
    ? {
      encabezado: 'border-green-100 bg-green-50',
      titulo: 'text-green-800',
      contador: 'text-green-700 border-green-200'
    }
    : {
      encabezado: 'border-red-100 bg-red-50',
      titulo: 'text-red-800',
      contador: 'text-red-700 border-red-200'
    };

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className={`flex items-center justify-between gap-3 p-4 border-b ${estilos.encabezado}`}>
        <h2 className={`font-semibold flex items-center gap-2 ${estilos.titulo}`}>
          <Icono size={18} />
          {titulo}
        </h2>
        <span className={`text-xs font-semibold bg-white px-2.5 py-1 rounded-full border ${estilos.contador}`}>
          {filas.length} registros
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-[1800px] w-full text-left border-collapse text-xs">
          <thead className="bg-gray-50 text-gray-600 border-b border-gray-200">
            <tr>
              {COLUMNAS.map((columna) => (
                <th key={columna.key} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                  {columna.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filas.length > 0 ? filas.map((fila, index) => (
              <tr key={fila.id || `${fila.nombre_archivo}-${index}`} className="hover:bg-gray-50">
                {COLUMNAS.map((columna) => (
                  <td key={columna.key} className="py-2.5 px-3 text-gray-700 whitespace-nowrap">
                    {obtenerValor(fila, columna)}
                  </td>
                ))}
              </tr>
            )) : (
              <tr>
                <td colSpan={COLUMNAS.length} className="text-center py-8 text-gray-400">
                  No hay registros en esta sección para los filtros seleccionados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function ItemReporteAfectacionesDebito({ user }) {
  const anioActual = new Date().getFullYear();
  const [anio, setAnio] = useState(String(anioActual));
  const [cuota, setCuota] = useState('');
  const [registros, setRegistros] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [consultado, setConsultado] = useState(false);

  const aniosDisponibles = useMemo(
    () => Array.from({ length: 11 }, (_, index) => anioActual - index),
    [anioActual]
  );

  const registrosFiltrados = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase('es');
    if (!termino) return registros;
    return registros.filter((fila) => [
      fila.nombre_archivo,
      fila.numero_tarjeta,
      fila.numero_tarjeta_nueva,
      fila.alumno,
      fila.documento
    ].some((valor) => String(valor || '').toLocaleLowerCase('es').includes(termino)));
  }, [busqueda, registros]);

  const afectados = registrosFiltrados.filter((fila) => fila.afectado === true);
  const noAfectados = registrosFiltrados.filter((fila) => fila.afectado !== true);

  const consultar = async (event) => {
    event.preventDefault();
    setCargando(true);
    setError('');
    setConsultado(false);

    try {
      const token = localStorage.getItem('token');
      if (!token) throw new Error('No se encontró una sesión activa. Inicia sesión e intenta nuevamente.');

      const response = await fetch(`${process.env.REACT_APP_API_URL}/api/reportes/ejecutar`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          tipoReporte: 'AFECTACIONES_ARCHIVOS_DEBITO',
          parametros: {
            anio: Number(anio),
            cuota: Number(cuota),
            identidadeducativa: user?.identidadeducativa
          }
        })
      });

      const textoRespuesta = await response.text();
      let resultado;
      try {
        resultado = textoRespuesta ? JSON.parse(textoRespuesta) : [];
      } catch {
        throw new Error('El servidor devolvió una respuesta inválida al consultar las afectaciones.');
      }

      if (!response.ok) {
        throw new Error(resultado.error || resultado.mensaje || 'No se pudo consultar el reporte.');
      }
      if (!Array.isArray(resultado)) {
        throw new Error('El servidor devolvió un formato inesperado para el reporte.');
      }

      setRegistros(resultado);
      setBusqueda('');
      setConsultado(true);
    } catch (err) {
      console.error('Error al consultar afectaciones de débito:', err);
      setRegistros([]);
      setError(err.message || 'No se pudo obtener la información.');
    } finally {
      setCargando(false);
    }
  };

  const limpiar = () => {
    setAnio(String(anioActual));
    setCuota('');
    setRegistros([]);
    setBusqueda('');
    setError('');
    setConsultado(false);
  };

  const exportarExcel = async () => {
    if (registrosFiltrados.length === 0) return;
    try {
      const libro = new ExcelJS.Workbook();
      const agregarHoja = (nombre, filas) => {
        const hoja = libro.addWorksheet(nombre);
        hoja.columns = COLUMNAS.map((columna) => ({
          header: columna.label,
          key: columna.key,
          width: Math.max(16, columna.label.length + 2)
        }));
        hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
        filas.forEach((fila) => {
          hoja.addRow(Object.fromEntries(COLUMNAS.map((columna) => [
            columna.key,
            obtenerValor(fila, columna)
          ])));
        });
      };

      agregarHoja('Afectados', afectados);
      agregarHoja('No afectados', noAfectados);
      const buffer = await libro.xlsx.writeBuffer();
      saveAs(
        new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `Afectaciones_Debito_${anio}_${String(cuota).padStart(2, '0')}.xlsx`
      );
    } catch (err) {
      console.error('Error al exportar afectaciones a Excel:', err);
      setError('No se pudo generar el archivo Excel.');
    }
  };

  const exportarPDF = () => {
    if (registrosFiltrados.length === 0) return;
    try {
      const documento = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
      const encabezados = [COLUMNAS.map((columna) => columna.label)];
      const opcionesTabla = (filas, startY) => ({
        head: encabezados,
        body: filas.map((fila) => COLUMNAS.map((columna) => obtenerValor(fila, columna))),
        startY,
        styles: { fontSize: 6, cellPadding: 3, overflow: 'linebreak' },
        headStyles: { fillColor: [37, 99, 235] },
        margin: { left: 24, right: 24 }
      });

      documento.setFontSize(14);
      documento.text(`Afectaciones de débito automático - ${anio}, cuota ${cuota}`, 24, 28);
      documento.setFontSize(11);
      documento.text(`Afectados correctamente (${afectados.length})`, 24, 52);
      autoTable(documento, opcionesTabla(afectados, 62));
      documento.addPage('a3', 'landscape');
      documento.setFontSize(14);
      documento.text(`Afectaciones de débito automático - ${anio}, cuota ${cuota}`, 24, 28);
      documento.setFontSize(11);
      documento.text(`No afectados (${noAfectados.length})`, 24, 52);
      autoTable(documento, opcionesTabla(noAfectados, 62));
      documento.save(`Afectaciones_Debito_${anio}_${String(cuota).padStart(2, '0')}.pdf`);
    } catch (err) {
      console.error('Error al exportar afectaciones a PDF:', err);
      setError('No se pudo generar el archivo PDF.');
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={consultar} className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-gray-100 text-sm font-semibold text-gray-700">
          <Filter size={18} className="text-blue-600" />
          Filtrar archivos de débito por año y cuota
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
          <div>
            <label htmlFor="anio-afectaciones" className="block text-xs font-semibold text-gray-700 mb-1">Año:</label>
            <select
              id="anio-afectaciones"
              required
              value={anio}
              onChange={(event) => setAnio(event.target.value)}
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {aniosDisponibles.map((valor) => <option key={valor} value={valor}>{valor}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cuota-afectaciones" className="block text-xs font-semibold text-gray-700 mb-1">Cuota:</label>
            <select
              id="cuota-afectaciones"
              required
              value={cuota}
              onChange={(event) => setCuota(event.target.value)}
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="">-- Selecciona una cuota --</option>
              {CUOTAS.map((item) => (
                <option key={item.valor} value={item.valor}>
                  {String(item.valor).padStart(2, '0')} - {item.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={limpiar}
            className="border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-semibold px-5 py-2 rounded-lg text-sm"
          >
            Limpiar
          </button>
          <button
            type="submit"
            disabled={cargando || !cuota}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2 rounded-lg text-sm disabled:opacity-50"
          >
            <RefreshCw size={16} className={cargando ? 'animate-spin' : ''} />
            {cargando ? 'Consultando...' : 'Filtrar'}
          </button>
        </div>
      </form>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-2 text-sm">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {consultado && (
        <>
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
              <input
                type="search"
                placeholder="Buscar archivo, alumno, documento o tarjeta..."
                value={busqueda}
                onChange={(event) => setBusqueda(event.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportarExcel}
                disabled={registrosFiltrados.length === 0}
                className="flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
              >
                <Download size={15} />
                Exportar Excel
              </button>
              <button
                type="button"
                onClick={exportarPDF}
                disabled={registrosFiltrados.length === 0}
                className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
              >
                <FileText size={15} />
                PDF
              </button>
            </div>
          </div>

          {registrosFiltrados.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-500">
              No se encontraron afectaciones para el año y cuota seleccionados.
            </div>
          ) : (
            <>
              <TablaAfectaciones titulo="Afectados correctamente" filas={afectados} exitosa />
              <TablaAfectaciones titulo="No afectados" filas={noAfectados} exitosa={false} />
            </>
          )}
        </>
      )}
    </div>
  );
}
