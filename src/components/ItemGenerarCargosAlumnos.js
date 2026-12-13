import React, { useState, useEffect, useMemo } from 'react';
import { avisar } from '../utils/notificaciones';
import { showConfirm } from '../utils/alerts';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import { ReporteTabs } from './ReporteTabs';
import { useAuth } from '../context/AuthContext';

const MySwal = withReactContent(Swal);

// Helper flexible para detectar valores afirmativos ('SI', 'S', etc.)
const esSi = (val) => {
  const v = String(val || '').trim().toUpperCase();
  return v === 'SI' || v === 'S' || v === 'TRUE' || v === '1';
};

// Clasifica un nombre de nivel sin depender de id_nivel fijos por establecimiento
const clasificarNivelPorNombre = (nombreNivel = '') => {
  const texto = String(nombreNivel).toLowerCase().trim();
  if (texto.includes('primar')) return 'primario';
  if (texto.includes('secundar')) return 'secundario';
  if (texto.includes('inicial') || texto.includes('jard')) return 'inicial';
  return 'otro';
};

const formatFecha = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const mi = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
};

// Helper flexible para calcular la fecha de vencimiento según la cuota (0 = actual, 1 = +1 mes, 2 = +2 meses)
const calcularFechaCuota = (fechaBase, mesesASumar = 0) => {
  const d = new Date(fechaBase);
  d.setMonth(d.getMonth() + mesesASumar);

  if (d.getDay() === 6) {
    d.setDate(d.getDate() + 2);
  } else if (d.getDay() === 0) {
    d.setDate(d.getDate() + 1);
  }
  return formatFecha(d);
};

// Extrae o formatea la etiqueta de cuota (ej: "Cuota 1/3" o "Cuota 2") desde un objeto detalle o payload
const obtenerEtiquetaCuotaDetalle = (detalle = {}, payloadReferencia = []) => {
  const nroCuota =
    detalle?.numero_cuota ??
    detalle?.cuota_numero ??
    detalle?.nro_cuota ??
    detalle?.cuota;

  if (nroCuota !== undefined && nroCuota !== null && String(nroCuota).trim() !== '') {
    const texto = String(nroCuota).trim();
    const coincideEnPayload = payloadReferencia.find((item) => {
      const mismoAlumno =
        detalle?.id_alumno && item?.id_alumno && Number(detalle.id_alumno) === Number(item.id_alumno);
      const mismoNumero = String(item?.numero_cuota) === texto;
      return mismoAlumno && mismoNumero;
    });

    if (coincideEnPayload?.descripcion) {
      const matchDesc = coincideEnPayload.descripcion.match(/cuota\s+\d+(?:\/\d+)?/i);
      if (matchDesc) return matchDesc[0];
    }

    return /cuota/i.test(texto) ? texto : `Cuota ${texto}`;
  }

  const descFuente = detalle?.descripcion || detalle?.concepto || detalle?.detalle || '';
  const matchEnTexto = String(descFuente).match(/cuota\s+\d+(?:\/\d+)?/i);
  if (matchEnTexto) return matchEnTexto[0];

  return null;
};

// Enriquece cada registro del detalle (string u objeto) con el número de cuota correspondiente
const enriquecerDetallesConCuota = (detalles = [], payloadReferencia = []) => {
  if (!Array.isArray(detalles)) return [];

  return detalles.map((item, idx) => {
    if (typeof item === 'string') {
      const etiqueta =
        obtenerEtiquetaCuotaDetalle({ descripcion: item }, payloadReferencia) ||
        (payloadReferencia[idx]?.descripcion?.match(/cuota\s+\d+(?:\/\d+)?/i)?.[0] ?? null);

      return etiqueta && !item.toLowerCase().includes(etiqueta.toLowerCase())
        ? `${item} [${etiqueta}]`
        : item;
    }

    if (item && typeof item === 'object') {
      const etiqueta =
        obtenerEtiquetaCuotaDetalle(item, payloadReferencia) ||
        (payloadReferencia[idx]?.descripcion?.match(/cuota\s+\d+(?:\/\d+)?/i)?.[0] ?? null);

      const numeroExtraido =
        item?.numero_cuota ??
        item?.nro_cuota ??
        item?.cuota ??
        etiqueta?.match(/\d+/)?.[0] ??
        null;

      const textoBase =
        item?.motivo ||
        item?.mensaje ||
        item?.descripcion ||
        item?.detalle ||
        item?.observacion ||
        '';

      const textoConCuota =
        etiqueta && textoBase && !String(textoBase).toLowerCase().includes(etiqueta.toLowerCase())
          ? `${textoBase} (${etiqueta})`
          : textoBase || (etiqueta ? `Detalle - ${etiqueta}` : undefined);

      return {
        ...item,
        ...(numeroExtraido !== null && item?.numero_cuota === undefined
          ? { numero_cuota: numeroExtraido }
          : {}),
        ...(etiqueta && !item?.etiqueta_cuota ? { etiqueta_cuota: etiqueta } : {}),
        ...(item?.motivo !== undefined
          ? { motivo: textoConCuota }
          : item?.mensaje !== undefined
          ? { mensaje: textoConCuota }
          : item?.descripcion !== undefined
          ? { descripcion: textoConCuota }
          : { detalle: textoConCuota }),
      };
    }

    return item;
  });
};

const initialFormData = {
  forma: '',
  id_alumno: '',
  id_cargo_cuenta_corriente: '',
  id_anio: '',
  mes: '',
  numero_cuota: '',
  id_grado: '',
  importe: '',
};

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const MAPA_MESES = {
  Enero: '01', Febrero: '02', Marzo: '03', Abril: '04',
  Mayo: '05', Junio: '06', Julio: '07', Agosto: '08',
  Septiembre: '09', Octubre: '10', Noviembre: '11', Diciembre: '12',
};

const GenerarCargosAlumnos = () => {
  const { user } = useAuth();
  const [formData, setFormData] = useState(initialFormData);

  const [alumnos, setAlumnos] = useState([]);
  const [cargos, setCargos] = useState([]);
  const [anios, setAnios] = useState([]);
  const [listaGrados, setListaGrados] = useState([]);
  const [loading, setLoading] = useState(true);

  const idEstablecimientoActual = Number(user?.identidadeducativa || user?.id_establecimiento || 1);

  const [CantidadCuotasMateriales, setValorCantidadCuotasMateriales] = useState(null);
  const [cant_cuotas_cobro_inscripcion, setValor_cant_cuotas_cobro_inscripcion] = useState(null);
  const [importe_inscripcion_inicial, setValor_importe_inscripcion_inicial] = useState(null);
  const [importe_inscripcion_primario, setValor_importe_inscripcion_primario] = useState(null);
  const [importe_mensual_cuota, setValor_importe_mensual_cuota] = useState(null);
  const [importe_materiales, setValor_importe_materiales] = useState(null);

  // Parámetros de cuotas Nivel Inicial
  const [importe_cuota_uno_nivel_inicial, setValor_importe_cuota_uno_nivel_inicial] = useState(null);
  const [importe_cuota_dos_nivel_inicial, setValor_importe_cuota_dos_nivel_inicial] = useState(null);
  const [importe_cuota_tres_nivel_inicial, setValor_importe_cuota_tres_nivel_inicial] = useState(null);

  // Parámetros de cuotas Nivel Primario
  const [importe_cuota_uno_nivel_primario, setValor_importe_cuota_uno_nivel_primario] = useState(null);
  const [importe_cuota_dos_nivel_primario, setValor_importe_cuota_dos_nivel_primario] = useState(null);
  const [importe_cuota_tres_nivel_primario, setValor_importe_cuota_tres_nivel_primario] = useState(null);

  const [cobra_inscripcion_en_cuotas_inicial, setValor_cobra_inscripcion_en_cuotas_inicial] = useState(null);
  const [cobra_inscripcion_en_cuotas_primario, setValor_cobra_inscripcion_en_cuotas_primario] = useState(null);
  const [ingresa_importe_en_generacion_cargos, setValor_ingresa_importe_en_generacion_cargos] = useState(null);
  const [importe_mensual_cuota_x_grado, setValor_importe_mensual_cuota_x_grado] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      const token = localStorage.getItem('token');
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      try {
        setLoading(true);
        const [resAlumnos, resCargos, resAnios, resGrados] = await Promise.all([
          fetch(`${process.env.REACT_APP_API_URL}/api/alumnos`, { headers }),
          fetch(`${process.env.REACT_APP_API_URL}/api/pagos/cargos`, { headers }),
          fetch(`${process.env.REACT_APP_API_URL}/api/academica/aniocursado`, { headers }),
          fetch(`${process.env.REACT_APP_API_URL}/api/academica/grado`, { headers }).catch(() => null),
        ]);

        if (resAlumnos && resAlumnos.ok) {
          const dataAlumnos = await resAlumnos.json();
          setAlumnos(Array.isArray(dataAlumnos) ? dataAlumnos : dataAlumnos.data || []);
        }

        if (resCargos && resCargos.ok) {
          const dataCargos = await resCargos.json();
          setCargos(Array.isArray(dataCargos) ? dataCargos : dataCargos.data || []);
        }

        if (resAnios && resAnios.ok) {
          const dataAnios = await resAnios.json();
          setAnios(Array.isArray(dataAnios) ? dataAnios : dataAnios.data || []);
        }

        if (resGrados && resGrados.ok) {
          const dataGrados = await resGrados.json();
          setListaGrados(Array.isArray(dataGrados) ? dataGrados : dataGrados.data || []);
        }
      } catch (error) {
        console.error('Error al obtener los datos:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user?.identidadeducativa, user?.id_establecimiento]);

  useEffect(() => {
    const obtenerParametros = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${process.env.REACT_APP_API_URL}/api/parametros`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

        const data = await response.json();
        const listaParametros = Array.isArray(data) ? data : data.data || [];

        const getParam = (nombre) => {
          const paramSede = listaParametros.find(
            (item) => item?.parametro === nombre && Number(item?.id_establecimiento) === idEstablecimientoActual
          );
          if (paramSede && paramSede.valor !== undefined && paramSede.valor !== null) {
            return String(paramSede.valor).trim();
          }

          const paramGeneral = listaParametros.find(
            (item) => item?.parametro === nombre && (!item?.id_establecimiento || Number(item?.id_establecimiento) === 0)
          );
          if (paramGeneral && paramGeneral.valor !== undefined && paramGeneral.valor !== null) {
            return String(paramGeneral.valor).trim();
          }

          const paramCualquiera = listaParametros.find((item) => item?.parametro === nombre);
          return paramCualquiera && paramCualquiera.valor !== undefined ? String(paramCualquiera.valor).trim() : null;
        };

        setValorCantidadCuotasMateriales(getParam('cantidad_cuotas_materiales'));
        setValor_cant_cuotas_cobro_inscripcion(getParam('cant_cuotas_cobro_inscripcion'));
        setValor_importe_inscripcion_inicial(getParam('importe_inscripcion_inicial'));
        setValor_importe_inscripcion_primario(getParam('importe_inscripcion_primario'));
        setValor_importe_mensual_cuota(getParam('importe_mensual_cuota'));
        setValor_importe_materiales(getParam('importe_materiales'));

        setValor_importe_cuota_uno_nivel_inicial(getParam('importe_cuota_uno_nivel_inicial'));
        setValor_importe_cuota_dos_nivel_inicial(getParam('importe_cuota_dos_nivel_inicial'));
        setValor_importe_cuota_tres_nivel_inicial(getParam('importe_cuota_tres_nivel_inicial'));

        setValor_importe_cuota_uno_nivel_primario(getParam('importe_cuota_uno_nivel_primario'));
        setValor_importe_cuota_dos_nivel_primario(getParam('importe_cuota_dos_nivel_primario'));
        setValor_importe_cuota_tres_nivel_primario(getParam('importe_cuota_tres_nivel_primario'));

        setValor_cobra_inscripcion_en_cuotas_inicial(getParam('cobra_inscripcion_en_cuotas_inicial'));
        setValor_cobra_inscripcion_en_cuotas_primario(getParam('cobra_inscripcion_en_cuotas_primario'));
        setValor_ingresa_importe_en_generacion_cargos(getParam('ingresa_importe_en_generacion_cargos'));
        setValor_importe_mensual_cuota_x_grado(getParam('importe_mensual_cuota_x_grado'));
      } catch (error) {
        console.error('Error al obtener parametros:', error);
      }
    };

    obtenerParametros();
  }, [user?.identidadeducativa, user?.id_establecimiento, idEstablecimientoActual]);

  const alumnosFiltrados = useMemo(() => {
    if (!Array.isArray(alumnos)) return [];
    return alumnos.filter((alumno) =>
      alumno &&
      alumno.es_alumno === 'S' &&
      alumno.regular === 'S' &&
      alumno.activo !== 'B'
    );
  }, [alumnos]);

  const gradosDisponibles = useMemo(() => {
    const mapa = new Map();
    const listado = Array.isArray(alumnos) ? alumnos : [];
    listado.forEach((a) => {
      if (a && a.id_grado && a.grado && !mapa.has(a.id_grado)) {
        mapa.set(a.id_grado, { id_grado: a.id_grado, grado: a.grado });
      }
    });
    return Array.from(mapa.values()).sort((a, b) => Number(a.id_grado) - Number(b.id_grado));
  }, [alumnos]);

  const resolverInfoGrado = (idGrado, nombreNivelFallback = null, idNivelFallback = null, nombreGradoFallback = null) => {
    if (idGrado && Array.isArray(listaGrados) && listaGrados.length > 0) {
      const gradoEncontrado = listaGrados.find((g) => Number(g.id_grado) === Number(idGrado));
      if (gradoEncontrado) {
        return {
          id_grado: Number(gradoEncontrado.id_grado),
          grado: gradoEncontrado.grado || gradoEncontrado.nombre || nombreGradoFallback || null,
          id_nivel: gradoEncontrado.id_nivel ? Number(gradoEncontrado.id_nivel) : idNivelFallback,
          nivel_nombre: gradoEncontrado.nivel || gradoEncontrado.nombre_nivel || nombreNivelFallback || null,
        };
      }
    }

    return {
      id_grado: idGrado ? Number(idGrado) : null,
      grado: nombreGradoFallback || null,
      id_nivel: idNivelFallback ? Number(idNivelFallback) : null,
      nivel_nombre: nombreNivelFallback || null,
    };
  };

  // Obtiene registros de cursada si vienen incluidos dentro del objeto alumno
  const obtenerRegistrosCursadaAlumno = (alumno) => {
    if (!alumno) return [];
    const arraysInternos = [
      alumno.cursadas,
      alumno.datos_cursada,
      alumno.alumnos_dato_cursada,
    ].filter(Array.isArray);
    return arraysInternos.flat();
  };

  const coincideConAnioObjetivo = (registro, idAnioObjetivo, anioValorObjetivo) => {
    const mismoAnioId = idAnioObjetivo && registro?.id_anio && String(registro.id_anio) === String(idAnioObjetivo);
    const mismoAnioVal = anioValorObjetivo && registro?.anio && String(registro.anio) === String(anioValorObjetivo);
    return Boolean(mismoAnioId || mismoAnioVal);
  };

  const obtenerProyeccionAlumno = (alumno, idAnioObjetivo = formData.id_anio, anioValorObjetivo = '') => {
    if (!alumno) {
      return {
        id_grado_proximo: null,
        grado_proximo_nombre: null,
        id_nivel_proximo: null,
        nivel_proximo_nombre: null,
        egresa: false,
        tieneCursadaAnioObjetivo: false,
      };
    }

    const registrosCursada = obtenerRegistrosCursadaAlumno(alumno);
    const cursadaObjetivo = registrosCursada.find((c) =>
      coincideConAnioObjetivo(c, idAnioObjetivo, anioValorObjetivo)
    );

    if (cursadaObjetivo && (cursadaObjetivo.id_grado || cursadaObjetivo.id_nivel || cursadaObjetivo.nivel)) {
      const infoCursada = resolverInfoGrado(
        cursadaObjetivo.id_grado || alumno.id_grado,
        cursadaObjetivo.nivel || cursadaObjetivo.nombre_nivel || alumno.nivel,
        cursadaObjetivo.id_nivel || alumno.id_nivel,
        cursadaObjetivo.grado || alumno.grado
      );
      return {
        id_grado_proximo: infoCursada.id_grado,
        grado_proximo_nombre: infoCursada.grado,
        id_nivel_proximo: infoCursada.id_nivel,
        nivel_proximo_nombre: infoCursada.nivel_nombre,
        egresa: false,
        tieneCursadaAnioObjetivo: true,
      };
    }

    const idGradoActual = Number(alumno.id_grado);

    if (Array.isArray(listaGrados) && listaGrados.length > 0) {
      const infoGradoActual = listaGrados.find((g) => Number(g.id_grado) === idGradoActual);

      if (infoGradoActual) {
        if (!infoGradoActual.id_grado_siguiente || Number(infoGradoActual.id_grado_siguiente) === 0) {
          return {
            id_grado_proximo: null,
            grado_proximo_nombre: null,
            id_nivel_proximo: null,
            nivel_proximo_nombre: null,
            egresa: true,
            tieneCursadaAnioObjetivo: false,
          };
        }

        const infoGradoSiguiente = listaGrados.find(
          (g) => Number(g.id_grado) === Number(infoGradoActual.id_grado_siguiente)
        );

        if (infoGradoSiguiente) {
          return {
            id_grado_proximo: Number(infoGradoSiguiente.id_grado),
            grado_proximo_nombre: infoGradoSiguiente.grado || infoGradoSiguiente.nombre || null,
            id_nivel_proximo: infoGradoSiguiente.id_nivel ? Number(infoGradoSiguiente.id_nivel) : null,
            nivel_proximo_nombre: infoGradoSiguiente.nivel || infoGradoSiguiente.nombre_nivel || null,
            egresa: false,
            tieneCursadaAnioObjetivo: false,
          };
        }
      }
    }

    return {
      id_grado_proximo: alumno.id_grado ? Number(alumno.id_grado) : null,
      grado_proximo_nombre: alumno.grado || null,
      id_nivel_proximo: alumno.id_nivel ? Number(alumno.id_nivel) : null,
      nivel_proximo_nombre: alumno.nivel || null,
      egresa: false,
      tieneCursadaAnioObjetivo: false,
    };
  };

  // Resuelve si el nivel correspondiente al año de inscripción es 'primario', 'inicial', 'secundario' u 'otro'
  const obtenerTipoNivelProximo = (alumno, idAnioObjetivo = formData.id_anio, anioValorObjetivo = '') => {
    const proyeccion = obtenerProyeccionAlumno(alumno, idAnioObjetivo, anioValorObjetivo);

    if (proyeccion.nivel_proximo_nombre) {
      return clasificarNivelPorNombre(proyeccion.nivel_proximo_nombre);
    }

    if (proyeccion.id_nivel_proximo && Array.isArray(listaGrados)) {
      const gradoConNivel = listaGrados.find(
        (g) => Number(g.id_nivel) === Number(proyeccion.id_nivel_proximo) && (g.nivel || g.nombre_nivel)
      );
      if (gradoConNivel) {
        return clasificarNivelPorNombre(gradoConNivel.nivel || gradoConNivel.nombre_nivel);
      }
    }

    if (alumno?.nivel) {
      return clasificarNivelPorNombre(alumno.nivel);
    }

    return 'inicial';
  };

  const requiereGrado = esSi(importe_mensual_cuota_x_grado) && formData.forma === 'Grupal';
  const debeIngresarImporte = esSi(ingresa_importe_en_generacion_cargos) || requiereGrado;

  const listadoCargos = Array.isArray(cargos) ? cargos : [];
  const cargoSeleccionado = listadoCargos.find(
    (c) => String(c.id_cargo_cuenta_corriente) === String(formData.id_cargo_cuenta_corriente)
  );

  const esInscripcion = Boolean(cargoSeleccionado && /inscripci/i.test(cargoSeleccionado.nombre));
  const esCuota = Boolean(cargoSeleccionado && /cuota/i.test(cargoSeleccionado.nombre));
  const esMateriales = Boolean(cargoSeleccionado && /materiales/i.test(cargoSeleccionado.nombre));

  const handleChange = async (e) => {
    const { name, value } = e.target;

    if (name === 'forma' && value === 'Grupal') {
      const confirmado = await showConfirm(
        '⚠️ ¡Atención! Va a seleccionar la modalidad Grupal. Esto generará cargos a todos los alumnos. ¿Desea continuar?'
      );
      if (!confirmado) return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
      ...(name === 'id_cargo_cuenta_corriente' && { mes: '', numero_cuota: '' }),
      ...(name === 'forma' && value !== 'Grupal' && { id_grado: '' }),
    }));
  };

  const handleCancel = () => {
    setFormData(initialFormData);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const result = await MySwal.fire({
      title: '¿Desea procesar los cargos?',
      text: 'Se generarán las cuotas para el período seleccionado.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, procesar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#2563eb',
      cancelButtonColor: '#dc2626',
    });

    if (!result.isConfirmed) return;

    MySwal.fire({
      title: 'Procesando cargos...',
      text: 'Por favor espera un momento...',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        MySwal.showLoading();
      },
    });

    const alumnosValidos = alumnosFiltrados;

    let alumnosAProcesar = [];
    if (formData.forma === 'Grupal') {
      alumnosAProcesar = alumnosValidos;

      if (String(formData.id_cargo_cuenta_corriente) === '3') {
        alumnosAProcesar = alumnosAProcesar.filter((a) => String(a.id_grado) === '1');
      } else if (requiereGrado && formData.id_grado) {
        alumnosAProcesar = alumnosAProcesar.filter(
          (a) => String(a.id_grado) === String(formData.id_grado)
        );
      }
    } else {
      alumnosAProcesar = alumnosValidos.filter(
        (a) => String(a.id_alumno) === String(formData.id_alumno)
      );
    }

    if (alumnosAProcesar.length === 0) {
      MySwal.close();
      avisar.error('No hay alumnos que coincidan con los criterios seleccionados.');
      return;
    }

    const listadoAnios = Array.isArray(anios) ? anios : [];
    const mesFormateado = MAPA_MESES[formData.mes] || '';
    const anioSeleccionado = listadoAnios.find((a) => String(a.id_anio) === String(formData.id_anio));
    const anioValor = anioSeleccionado ? String(anioSeleccionado.anio) : '';
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    const ahora = new Date();
    const fechaActualStr = formatFecha(ahora);

    try {
      const payload = [];

      for (const alumno of alumnosAProcesar) {
        const proyeccion = obtenerProyeccionAlumno(alumno, formData.id_anio, anioValor);

        const datosAcademicos = {
          id_grado: proyeccion.tieneCursadaAnioObjetivo && proyeccion.id_grado_proximo
            ? proyeccion.id_grado_proximo
            : alumno.id_grado,
          grado: proyeccion.tieneCursadaAnioObjetivo && proyeccion.grado_proximo_nombre
            ? proyeccion.grado_proximo_nombre
            : alumno.grado,
          id_nivel: proyeccion.tieneCursadaAnioObjetivo && proyeccion.id_nivel_proximo
            ? proyeccion.id_nivel_proximo
            : alumno.id_nivel,
          nivel: proyeccion.tieneCursadaAnioObjetivo && proyeccion.nivel_proximo_nombre
            ? proyeccion.nivel_proximo_nombre
            : alumno.nivel,
        };

        const obtenerImporteFinal = (importeCalculado) => {
          if (debeIngresarImporte && formData.importe !== '') {
            return Number(formData.importe);
          }
          return Number(importeCalculado || 0);
        };

        // CASO 1: CUOTAS MENSUALES
        if (esCuota) {
          payload.push({
            id_alumno: alumno.id_alumno,
            id_establecimiento: idEstablecimientoActual,
            ...datosAcademicos,
            id_cargo_cuenta_corriente: formData.id_cargo_cuenta_corriente,
            id_anio: formData.id_anio,
            anio: anioValor,
            forma: formData.forma,
            mes: mesFormateado,
            cuota: `${mesFormateado}${anioValor}`,
            descripcion: `Cuota mensual ${parseInt(mesFormateado, 10)} del Año ${anioValor}`,
            importe: obtenerImporteFinal(importe_mensual_cuota),
            fecha: fechaActualStr,
          });
        }
        // CASO 2: MATERIALES
        else if (esMateriales) {
          payload.push({
            id_alumno: alumno.id_alumno,
            id_establecimiento: idEstablecimientoActual,
            ...datosAcademicos,
            id_cargo_cuenta_corriente: formData.id_cargo_cuenta_corriente,
            id_anio: formData.id_anio,
            anio: anioValor,
            forma: formData.forma,
            numero_cuota: formData.numero_cuota,
            cuota: '',
            descripcion: `Materiales del Año ${anioValor} Cuota ${formData.numero_cuota}/${CantidadCuotasMateriales}`,
            importe: obtenerImporteFinal(importe_materiales),
            fecha: fechaActualStr,
          });
        }
        // CASO 3: INSCRIPCIÓN ANUAL (DESGLOSE HASTA EN 3 CUOTAS)
        else if (esInscripcion) {
          const tipoNivel = obtenerTipoNivelProximo(alumno, formData.id_anio, anioValor);
          const esPrimario = tipoNivel === 'primario';
          const numCuotasInscripcion = Number(cant_cuotas_cobro_inscripcion || 1);

          const habilitaCuotas = esPrimario
            ? esSi(cobra_inscripcion_en_cuotas_primario)
            : esSi(cobra_inscripcion_en_cuotas_inicial);

          const permiteEnCuotas = numCuotasInscripcion > 1 && habilitaCuotas;

          if (permiteEnCuotas) {
            const importesCuotas = esPrimario
              ? [
                  importe_cuota_uno_nivel_primario,
                  importe_cuota_dos_nivel_primario,
                  importe_cuota_tres_nivel_primario,
                ]
              : [
                  importe_cuota_uno_nivel_inicial,
                  importe_cuota_dos_nivel_inicial,
                  importe_cuota_tres_nivel_inicial,
                ];

            const totalCuotasGenerar = Math.min(numCuotasInscripcion, 3);

            for (let i = 1; i <= totalCuotasGenerar; i++) {
              payload.push({
                id_alumno: alumno.id_alumno,
                id_establecimiento: idEstablecimientoActual,
                ...datosAcademicos,
                id_cargo_cuenta_corriente: formData.id_cargo_cuenta_corriente,
                id_anio: formData.id_anio,
                anio: anioValor,
                forma: formData.forma,
                numero_cuota: i,
                cuota: `${anioValor}`,
                descripcion: `Inscripción anual del Año ${anioValor} Cuota ${i}/${totalCuotasGenerar}`,
                importe: obtenerImporteFinal(importesCuotas[i - 1]),
                fecha: calcularFechaCuota(ahora, i - 1),
              });
            }
          } else {
            const montoInscripcion = esPrimario
              ? importe_inscripcion_primario
              : importe_inscripcion_inicial;

            payload.push({
              id_alumno: alumno.id_alumno,
              id_establecimiento: idEstablecimientoActual,
              ...datosAcademicos,
              id_cargo_cuenta_corriente: formData.id_cargo_cuenta_corriente,
              id_anio: formData.id_anio,
              anio: anioValor,
              forma: formData.forma,
              numero_cuota: 1,
              cuota: anioValor,
              descripcion: `Inscripción anual del Año ${anioValor} Cuota 1/1`,
              importe: obtenerImporteFinal(montoInscripcion),
              fecha: fechaActualStr,
            });
          }
        }
      }

      if (payload.length === 0) {
        MySwal.close();
        avisar.error('No se generó ningún cargo válido para procesar.');
        return;
      }

      const response = await fetch(`${process.env.REACT_APP_API_URL}/api/pagos/generar-cargos`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      const jsonRaw = await response.json().catch(() => ({}));

      if (!response.ok || !jsonRaw || jsonRaw.exito === false) {
        throw new Error(
          jsonRaw?.message || jsonRaw?.error || `Error ${response.status}: No se pudo procesar la solicitud`
        );
      }

      const data = jsonRaw.data || jsonRaw.resultado || jsonRaw;
      const generados = data?.resumen?.generados ?? data?.generados ?? 0;
      const noGenerados = data?.resumen?.noGenerados ?? data?.noGenerados ?? 0;
      const detallesGenerados = enriquecerDetallesConCuota(
        data?.detallesGenerados || [],
        payload
      );
      const detallesNoGenerados = enriquecerDetallesConCuota(
        data?.detallesNoGenerados || [],
        payload
      );

      const mensaje = `Proceso completado. Generados: ${generados} | No generados: ${noGenerados}`;

      if (generados > 0) {
        avisar.exito(mensaje);
      }

      const descLimpia = (payload[0]?.descripcion || '')
        .replace(/\s+cuota\s+\d+\/\d+/i, '')
        .replace(/\s+cuota\s+\d+/i, '')
        .trim();

      const tituloAlert = `RESUMEN DE GENERACIÓN DE:<br><strong style="font-size: 1.1rem;">${descLimpia.toUpperCase()}</strong>`;

      await MySwal.fire({
        title: <span dangerouslySetInnerHTML={{ __html: tituloAlert }} />,
        html: (
          <ReporteTabs
            generados={generados}
            noGenerados={noGenerados}
            detallesGenerados={detallesGenerados}
            detallesNoGenerados={detallesNoGenerados}
          />
        ),
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#2563eb',
        width: '700px',
      });

      handleCancel();
    } catch (error) {
      console.error('Error al enviar los cargos:', error);
      MySwal.close();
      avisar.error(error.message);
    }
  };

  if (loading) return <div className="p-4">Cargando formulario...</div>;

  return (
    <div className="max-w-4xl mx-auto my-6 bg-white border border-gray-200 rounded-lg overflow-hidden shadow-sm">
      <div className="bg-emerald-700 text-white px-5 py-3 font-bold text-base">
        Generar cargos a alumnos
      </div>

      <form onSubmit={handleSubmit} className="p-4 space-y-3">
        {/* Forma */}
        <div className="grid grid-cols-12 items-center text-sm">
          <label className="col-span-2 font-semibold text-gray-700">Forma:</label>
          <select
            name="forma"
            value={formData.forma}
            onChange={handleChange}
            required
            className="col-span-4 p-1 border border-gray-400 rounded bg-white text-sm"
          >
            <option value="">-- SELECCIONE --</option>
            <option value="Individual">Individual</option>
            <option value="Grupal">Grupal</option>
          </select>
        </div>

        {/* Combo Grado */}
        {requiereGrado && (
          <div className="grid grid-cols-12 items-center text-sm">
            <label className="col-span-2 font-semibold text-gray-700">Grado:</label>
            <select
              name="id_grado"
              value={formData.id_grado}
              onChange={handleChange}
              required
              className="col-span-4 p-1 border border-gray-400 rounded bg-white text-sm"
            >
              <option value="">-- SELECCIONE GRADO --</option>
              {gradosDisponibles.map((g) => (
                <option key={g.id_grado} value={g.id_grado}>
                  {g.grado}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Alumno (Solo Individual) */}
        {formData.forma === 'Individual' && (
          <div className="grid grid-cols-12 items-center text-sm">
            <label className="col-span-2 font-semibold text-gray-700">Alumno:</label>
            <select
              name="id_alumno"
              value={formData.id_alumno}
              onChange={handleChange}
              required
              className="col-span-6 p-1 border border-gray-400 rounded bg-white text-sm"
            >
              <option value="">-- SELECCIONE ({alumnosFiltrados.length}) --</option>
              {alumnosFiltrados.map((alumno) => (
                <option key={alumno.id_alumno} value={alumno.id_alumno}>
                  {alumno.apellidos}, {alumno.nombres} ({alumno.grado} {alumno.nivel})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Cargo */}
        <div className="grid grid-cols-12 items-center text-sm">
          <label className="col-span-2 font-semibold text-gray-700">Cargo:</label>
          <select
            name="id_cargo_cuenta_corriente"
            value={formData.id_cargo_cuenta_corriente}
            onChange={handleChange}
            required
            className="col-span-4 p-1 border border-gray-400 rounded bg-white text-sm"
          >
            <option value="">-- SELECCIONE --</option>
            {listadoCargos.map((cargo) => (
              <option key={cargo.id_cargo_cuenta_corriente} value={cargo.id_cargo_cuenta_corriente}>
                {cargo.nombre}
              </option>
            ))}
          </select>
        </div>

        {/* Campo de Importe Manual */}
        {debeIngresarImporte && (
          <div className="grid grid-cols-12 items-center text-sm">
            <label className="col-span-2 font-semibold text-gray-700">Importe ($):</label>
            <input
              type="number"
              step="0.01"
              name="importe"
              value={formData.importe}
              onChange={handleChange}
              placeholder="0.00"
              required
              className="col-span-4 p-1 border border-gray-400 rounded bg-white text-sm"
            />
          </div>
        )}

        {/* Mes */}
        {esCuota && (
          <div className="grid grid-cols-12 items-center text-sm">
            <label className="col-span-2 font-semibold text-gray-700">Mes:</label>
            <select
              name="mes"
              value={formData.mes}
              onChange={handleChange}
              required
              className="col-span-4 p-1 border border-gray-400 rounded bg-white text-sm"
            >
              <option value="">-- SELECCIONE --</option>
              {MESES.map((mes) => (
                <option key={mes} value={mes}>
                  {mes}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Número de Cuota */}
        {esMateriales && (
          <div className="grid grid-cols-12 items-center text-sm">
            <label className="col-span-2 font-semibold text-gray-700">Número de Cuota:</label>
            <select
              name="numero_cuota"
              value={formData.numero_cuota}
              onChange={handleChange}
              required
              className="col-span-4 p-1 border border-gray-400 rounded bg-white text-sm"
            >
              <option value="">-- SELECCIONE --</option>
              {Array.from({ length: CantidadCuotasMateriales || 0 }, (_, i) => i + 1).map((num) => (
                <option key={num} value={num}>
                  {num}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Año */}
        <div className="grid grid-cols-12 items-center text-sm">
          <label className="col-span-2 font-semibold text-gray-700">Año:</label>
          <select
            name="id_anio"
            value={formData.id_anio}
            onChange={handleChange}
            required
            className="col-span-4 p-1 border border-gray-400 rounded bg-white text-sm"
          >
            <option value="">-- SELECCIONE --</option>
            {(Array.isArray(anios) ? anios : []).map((a) => (
              <option key={a.id_anio} value={a.id_anio}>
                {a.anio}
              </option>
            ))}
          </select>
        </div>

        {/* Botones */}
        <div className="pt-3 flex items-center gap-2 border-t border-gray-200">
          <button
            type="submit"
            className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded"
          >
            Generar cargos
          </button>
          <button
            type="button"
            onClick={handleCancel}
            className="px-4 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-800 text-sm font-medium rounded"
          >
            Limpiar
          </button>
        </div>
      </form>
    </div>
  );
};

export default GenerarCargosAlumnos;