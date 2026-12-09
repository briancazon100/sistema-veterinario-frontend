import { apiRequest, escaparHTML } from "../api.js";

const TAMANO_PAGINA_ATENCIONES = 10;

const TIPOS_EVOLUTIVOS = ["CIRUGIA", "INTERNACION", "TRATAMIENTO_DIARIO"];

let mascotasDisponibles = [];
let veterinariosDisponibles = [];
let atencionesActuales = [];
let mascotaSeleccionadaId = "";
let paginaActualAtenciones = 0;
let totalPaginasAtenciones = 0;
let totalElementosAtenciones = 0;
let atencionEnCursoIgnorada = false;
let ultimaMascotaFallecidaId = "";

// Estado del modal de cambio de tipo de atención
let atencionEditandoTipo = null;

// Estado de la pantalla dedicada de evoluciones
let atencionActivaEvoluciones = null;
let evolucionesActivas = [];
let evolucionEditando = null;
let confirmacionFallecidoPendiente = false;

// Estado del modal de estudios por atención
let atencionActivaEstudios = null;
let estudiosAtencionActuales = [];

const TOAST_CONTAINER_ID = "toastContainerFlotante";

function obtenerContenedorToast() {
    let contenedor = document.getElementById(TOAST_CONTAINER_ID);
    if (!contenedor) {
        contenedor = document.createElement("div");
        contenedor.id = TOAST_CONTAINER_ID;
        contenedor.setAttribute("aria-live", "polite");
        contenedor.setAttribute("aria-atomic", "true");
        contenedor.style.cssText = [
            "position: fixed",
            "top: 1.25rem",
            "right: 1.25rem",
            "z-index: 1095",
            "display: flex",
            "flex-direction: column",
            "gap: 0.6rem",
            "max-width: min(380px, calc(100vw - 2.5rem))",
            "pointer-events: none"
        ].join(";");
        document.body.appendChild(contenedor);
    }
    return contenedor;
}

function obtenerEstiloToast(tipo) {
    switch (tipo) {
        case "danger":
        case "error":
            return {
                borde: "#dc3545",
                icono: "bi-exclamation-octagon-fill text-danger",
                titulo: "Error"
            };
        case "warning":
            return {
                borde: "#ffc107",
                icono: "bi-exclamation-triangle-fill text-warning",
                titulo: "Atención"
            };
        case "info":
            return {
                borde: "#0dcaf0",
                icono: "bi-info-circle-fill text-info",
                titulo: "Información"
            };
        case "success":
        default:
            return {
                borde: "#198754",
                icono: "bi-check-circle-fill text-success",
                titulo: "Listo"
            };
    }
}

function mostrarMensaje(mensaje, tipo = "success", duracionMs = 3500) {
    const contenedor = obtenerContenedorToast();
    const estilo = obtenerEstiloToast(tipo);

    const toast = document.createElement("div");
    toast.setAttribute("role", "status");
    toast.style.cssText = [
        "pointer-events: auto",
        "background: #ffffff",
        "color: #212529",
        `border-left: 4px solid ${estilo.borde}`,
        "border-radius: 10px",
        "box-shadow: 0 10px 25px rgba(0, 0, 0, 0.14)",
        "padding: 0.75rem 0.9rem",
        "display: flex",
        "align-items: flex-start",
        "gap: 0.65rem",
        "opacity: 0",
        "transform: translateY(-8px)",
        "transition: opacity 0.22s ease, transform 0.22s ease"
    ].join(";");

    toast.innerHTML = `
        <i class="bi ${estilo.icono} fs-5 lh-1 mt-1"></i>
        <div class="flex-grow-1 small">
            <div class="fw-semibold">${escaparHTML(estilo.titulo)}</div>
            <div>${escaparHTML(mensaje)}</div>
        </div>
        <button type="button"
                class="btn-close btn-sm ms-1"
                aria-label="Cerrar"></button>
    `;

    let temporizador = null;
    let eliminado = false;

    const cerrar = () => {
        if (eliminado) return;
        eliminado = true;
        if (temporizador) clearTimeout(temporizador);
        toast.style.opacity = "0";
        toast.style.transform = "translateY(-8px)";
        setTimeout(() => toast.remove(), 220);
    };

    toast.querySelector(".btn-close")?.addEventListener("click", cerrar);
    contenedor.appendChild(toast);

    requestAnimationFrame(() => {
        toast.style.opacity = "1";
        toast.style.transform = "translateY(0)";
    });

    if (duracionMs > 0) {
        temporizador = setTimeout(cerrar, duracionMs);
    }
}

function formatearFecha(fecha) {
    if (!fecha) return "—";
    const partes = String(fecha).split("-");
    if (partes.length !== 3) return escaparHTML(String(fecha));
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function formatearFechaHora(fechaHora) {
    if (!fechaHora) return "—";
    const fecha = new Date(fechaHora);
    if (Number.isNaN(fecha.getTime())) {
        return escaparHTML(String(fechaHora));
    }
    return fecha.toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatearFechaRelativaCorta(fechaStr) {
    if (!fechaStr) return "recientemente";

    const partes = String(fechaStr).split("-");
    if (partes.length === 3) {
        const fechaObj = new Date(
            Number(partes[0]),
            Number(partes[1]) - 1,
            Number(partes[2])
        );
        const hoy = new Date();
        const hoySinHora = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
        const diffDias = Math.round((hoySinHora - fechaObj) / (1000 * 60 * 60 * 24));

        if (diffDias === 0) return "hoy";
        if (diffDias === 1) return "ayer";
        if (diffDias > 1) return `hace ${diffDias} días`;
        return `${partes[2]}/${partes[1]}/${partes[0]}`;
    }

    return formatearFechaHora(fechaStr);
}

function articuloTipoAtencion(tipo) {
    if (tipo === "TRATAMIENTO_DIARIO") return "un";
    return "una";
}

function obtenerFechaHoraLocalInput(valorFechaHora = null) {
    const base = valorFechaHora ? new Date(valorFechaHora) : new Date();
    if (Number.isNaN(base.getTime())) {
        const ahora = new Date();
        ahora.setMinutes(ahora.getMinutes() - ahora.getTimezoneOffset());
        return ahora.toISOString().slice(0, 16);
    }
    const local = new Date(base);
    local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
    return local.toISOString().slice(0, 16);
}

function normalizarLocalDateTime(valorInput) {
    if (!valorInput) return null;
    return valorInput.length === 16 ? `${valorInput}:00` : valorInput;
}

function fechaActualLocal() {
    const ahora = new Date();
    ahora.setMinutes(ahora.getMinutes() - ahora.getTimezoneOffset());
    return ahora.toISOString().slice(0, 10);
}

function formatearSexo(sexo) {
    if (!sexo) return "No informado";
    const normalizado = String(sexo).toUpperCase();
    if (normalizado === "MACHO") return "Macho";
    if (normalizado === "HEMBRA") return "Hembra";
    return sexo;
}

function formatearTipoAtencion(tipo) {
    const mapa = {
        CONSULTA: "Consulta",
        CIRUGIA: "Cirugía",
        INTERNACION: "Internación",
        TRATAMIENTO_DIARIO: "Tratamiento diario"
    };
    return mapa[tipo] || tipo || "—";
}

function formatearEstadoAtencion(estado) {
    const normalizado = String(estado || "").toUpperCase();
    if (normalizado === "FINALIZADA") return "Finalizada (Alta)";
    if (normalizado === "FALLECIDO") return "Fallecido";
    return "En curso";
}

function esAtencionCerrada(atencion) {
    const estado = String(atencion?.estado || "").toUpperCase();
    return estado === "FINALIZADA" || estado === "FALLECIDO";
}

function puedeCambiarTipoAtencion(atencion) {
    if (!atencion) return false;
    const estado = String(atencion.estado || "").toUpperCase();
    const tipo = String(atencion.tipoAtencion || "").toUpperCase();
    return estado === "EN_CURSO" && tipo !== "CONSULTA";
}

function obtenerMascotaIdDeAtencion(atencion) {
    return atencion?.mascotaId ?? atencion?.mascota?.id ?? mascotaSeleccionadaId;
}

function badgeTipoAtencion(tipo) {
    const estilos = {
        CONSULTA: "bg-primary-subtle text-primary-emphasis border-primary-subtle",
        CIRUGIA: "bg-danger-subtle text-danger-emphasis border-danger-subtle",
        INTERNACION: "bg-warning-subtle text-warning-emphasis border-warning-subtle",
        TRATAMIENTO_DIARIO: "bg-info-subtle text-info-emphasis border-info-subtle"
    };
    const clase = estilos[tipo] || "bg-secondary-subtle text-secondary-emphasis border-secondary-subtle";
    return `<span class="badge border ${clase}">${escaparHTML(formatearTipoAtencion(tipo))}</span>`;
}

function badgeEstadoAtencion(estado) {
    const normalizado = String(estado || "").toUpperCase();
    if (normalizado === "FINALIZADA") {
        return `<span class="badge text-bg-success"><i class="bi bi-check-circle me-1"></i>Finalizada</span>`;
    }
    if (normalizado === "FALLECIDO") {
        return `<span class="badge text-bg-dark"><i class="bi bi-x-octagon me-1"></i>Fallecido</span>`;
    }
    return `<span class="badge text-bg-warning text-dark"><i class="bi bi-hourglass-split me-1"></i>En curso</span>`;
}

function badgeEstadoEstudio(estado) {
    const valor = String(estado || "").toUpperCase();
    if (valor === "REALIZADO" || valor === "COMPLETADO") {
        return `<span class="badge text-bg-success">Realizado</span>`;
    }
    if (valor === "CANCELADO") {
        return `<span class="badge text-bg-secondary">Cancelado</span>`;
    }
    return `<span class="badge text-bg-warning text-dark">Pendiente</span>`;
}

function construirUrlValida(url) {
    if (typeof url !== "string" || !url.trim()) return null;
    const limpia = url.trim();
    if (/^https?:\/\//i.test(limpia) || limpia.startsWith("/")) {
        return limpia;
    }
    return null;
}

function puedeVerEvoluciones(atencion, cantidadEvolucionesConocidas = 0) {
    if (!atencion) return false;
    return atencion.tipoAtencion !== "CONSULTA" || cantidadEvolucionesConocidas > 0;
}

function formatearConstantesVitales(registro) {
    const partes = [];
    if (registro.peso != null && registro.peso !== "") {
        partes.push(`Peso: ${registro.peso} kg`);
    }
    if (registro.temperatura != null && registro.temperatura !== "") {
        partes.push(`Temp: ${registro.temperatura} °C`);
    }
    if (registro.frecuenciaCardiaca != null && registro.frecuenciaCardiaca !== "") {
        partes.push(`FC: ${registro.frecuenciaCardiaca} lpm`);
    }
    return partes.length > 0 ? partes.join(" · ") : "—";
}

function formatearNombreCompletoVeterinario(vet) {
    if (!vet) return "";
    return `${vet.nombre || ""} ${vet.apellido || ""}`.trim();
}

function obtenerNombreVeterinario(registro) {
    const vetId = registro?.veterinarioId ?? registro?.veterinario?.id;
    const vetPorId = vetId != null
        ? veterinariosDisponibles.find(item => String(item.id) === String(vetId))
        : null;

    if (vetPorId) {
        const completo = formatearNombreCompletoVeterinario(vetPorId);
        if (completo) return completo;
    }

    if (registro?.veterinario && typeof registro.veterinario === "object") {
        const completoObj = formatearNombreCompletoVeterinario(registro.veterinario);
        if (completoObj) return completoObj;
    }

    if (registro?.nombreVeterinario) {
        const nombreDto = String(registro.nombreVeterinario).trim();
        const apellidoDto = String(registro?.apellidoVeterinario || "").trim();
        if (apellidoDto && !nombreDto.toLowerCase().endsWith(apellidoDto.toLowerCase())) {
            return `${nombreDto} ${apellidoDto}`.trim();
        }
        const vetPorNombre = veterinariosDisponibles.find(
            item => String(item.nombre || "").trim().toLowerCase() === nombreDto.toLowerCase()
        );
        if (vetPorNombre) {
            const completoMatch = formatearNombreCompletoVeterinario(vetPorNombre);
            if (completoMatch) return completoMatch;
        }
        return nombreDto;
    }

    return vetId != null ? `Veterinario #${vetId}` : "—";
}

function obtenerNombreMascota(registro) {
    if (registro?.nombreMascota) return registro.nombreMascota;

    const mascotaId = registro?.mascotaId ?? registro?.mascota?.id;
    const mascota = mascotasDisponibles.find(
        item => String(item.id) === String(mascotaId)
    );

    if (mascota) return mascota.nombre;
    return mascotaId != null ? `Mascota #${mascotaId}` : "—";
}

function debeLimpiarPorFallecimiento() {
    return Boolean(ultimaMascotaFallecidaId);
}

function limpiarSeleccionPorFallecimiento() {
    mascotaSeleccionadaId = "";
    paginaActualAtenciones = 0;
    totalPaginasAtenciones = 0;
    totalElementosAtenciones = 0;
    atencionesActuales = [];
    atencionEnCursoIgnorada = false;
    atencionEditandoTipo = null;
    atencionActivaEvoluciones = null;
    evolucionesActivas = [];
    evolucionEditando = null;
    confirmacionFallecidoPendiente = false;
    atencionActivaEstudios = null;
    estudiosAtencionActuales = [];
    ultimaMascotaFallecidaId = "";

    const inputBuscar = document.getElementById("buscarMascotaAtencion");
    const selectFiltro = document.getElementById("filtroMascotaAtencion");

    if (inputBuscar) inputBuscar.value = "";
    if (selectFiltro) selectFiltro.value = "";

    renderizarOpcionesFiltroMascotaAtencion(mascotasDisponibles, "");
    cargarAtencionesPorMascota("", { page: 0 });
}

// ============================================================================
// MODAL: ESTUDIOS COMPLEMENTARIOS DE UNA ATENCIÓN (SOLO VER Y CREAR ORDEN)
// ============================================================================

function renderizarModalEstudiosAtencion() {
    return `
        <div class="modal fade"
             id="modalEstudiosAtencion"
             tabindex="-1"
             aria-hidden="true">
            <div class="modal-dialog modal-lg modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <div>
                            <h5 class="modal-title mb-0">Estudios complementarios</h5>
                            <small class="text-secondary" id="subtituloModalEstudios"></small>
                        </div>
                        <button type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Cerrar"></button>
                    </div>

                    <div class="modal-body">
                        <div id="mensajeModalEstudios"></div>

                        <form id="formNuevaOrdenEstudioAtencion" class="p-3 rounded-3 bg-body-tertiary border mb-4">
                            <div class="fw-semibold small mb-2">
                                <i class="bi bi-file-earmark-plus me-1 text-primary"></i>
                                Solicitar nueva orden de estudio
                            </div>
                            <div class="row g-2 align-items-end">
                                <div class="col-12 col-md-4">
                                    <label for="nuevoEstudioTipo" class="form-label small mb-1">
                                        Tipo de estudio *
                                    </label>
                                    <input type="text"
                                           id="nuevoEstudioTipo"
                                           class="form-control form-control-sm"
                                           placeholder="Ej. Hemograma, Ecografía..."
                                           required>
                                </div>
                                <div class="col-12 col-md-5">
                                    <label for="nuevoEstudioDescripcion" class="form-label small mb-1">
                                        Indicaciones / Descripción
                                    </label>
                                    <input type="text"
                                           id="nuevoEstudioDescripcion"
                                           class="form-control form-control-sm"
                                           placeholder="Detalle opcional...">
                                </div>
                                <div class="col-12 col-md-3 d-grid">
                                    <button type="submit"
                                            id="btnCrearOrdenEstudioAtencion"
                                            class="btn btn-sm btn-primary">
                                        <i class="bi bi-plus-lg me-1"></i>
                                        Pedir estudio
                                    </button>
                                </div>
                            </div>
                        </form>

                        <div class="table-responsive">
                            <table class="table table-hover align-middle mb-0">
                                <thead class="table-light">
                                    <tr>
                                        <th>Solicitud</th>
                                        <th>Estudio</th>
                                        <th>Estado</th>
                                        <th>Resultado / Archivo</th>
                                    </tr>
                                </thead>
                                <tbody id="tablaEstudiosAtencion">
                                    <tr>
                                        <td colspan="4" class="text-center text-secondary py-3">
                                            Cargando estudios...
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="modal-footer">
                        <button type="button"
                                class="btn btn-light"
                                data-bs-dismiss="modal">
                            Cerrar
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function renderizarTablaEstudiosModal() {
    const tbody = document.getElementById("tablaEstudiosAtencion");
    if (!tbody) return;

    if (estudiosAtencionActuales.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4" class="text-center text-secondary py-4">
                    Esta atención todavía no tiene estudios complementarios solicitados.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = estudiosAtencionActuales.map(est => {
        const urlArchivo = construirUrlValida(est.urlArchivo);
        const informe = est.resultadoInforme?.trim();

        return `
            <tr>
                <td class="text-nowrap small">
                    <div>${formatearFecha(est.fechaSolicitud)}</div>
                    ${
                        est.fechaRealizacion
                            ? `<small class="text-secondary">Realiz.: ${formatearFecha(est.fechaRealizacion)}</small>`
                            : ""
                    }
                </td>
                <td>
                    <div class="fw-medium">${escaparHTML(est.tipoEstudio || "—")}</div>
                    ${
                        est.descripcion
                            ? `<small class="text-secondary d-block">${escaparHTML(est.descripcion)}</small>`
                            : ""
                    }
                </td>
                <td>${badgeEstadoEstudio(est.estadoEstudio)}</td>
                <td class="small">
                    ${
                        informe
                            ? `<div class="text-break mb-1">${escaparHTML(informe)}</div>`
                            : `<span class="text-secondary">Sin informe cargado</span>`
                    }
                    ${
                        urlArchivo
                            ? `<a href="${escaparHTML(urlArchivo)}"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  class="btn btn-sm btn-outline-primary py-0 px-2 mt-1">
                                   <i class="bi bi-file-earmark-arrow-down me-1"></i>
                                   Ver archivo
                               </a>`
                            : ""
                    }
                </td>
            </tr>
        `;
    }).join("");
}

async function abrirModalEstudiosDeAtencion(atencion) {
    if (!atencion) return;
    atencionActivaEstudios = atencion;
    estudiosAtencionActuales = [];

    const subtitulo = document.getElementById("subtituloModalEstudios");
    if (subtitulo) {
        subtitulo.textContent = `${obtenerNombreMascota(atencion)} · ${formatearTipoAtencion(atencion.tipoAtencion)} (${formatearFecha(atencion.fecha)})`;
    }

    const msgBox = document.getElementById("mensajeModalEstudios");
    const formOrden = document.getElementById("formNuevaOrdenEstudioAtencion");
    const estaCerrada = esAtencionCerrada(atencion);

    if (formOrden) {
        formOrden.classList.toggle("d-none", estaCerrada);
        formOrden.reset();
    }

    if (msgBox) {
        msgBox.innerHTML = estaCerrada
            ? `
                <div class="alert alert-secondary py-2 small mb-3" role="alert">
                    <i class="bi bi-info-circle me-1"></i>
                    Atención <strong>${escaparHTML(formatearEstadoAtencion(atencion.estado))}</strong>: podés consultar los estudios asociados, pero no solicitar nuevas órdenes.
                </div>
            `
            : "";
    }

    const tbody = document.getElementById("tablaEstudiosAtencion");
    if (tbody) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4" class="text-center text-secondary py-3">
                    <span class="spinner-border spinner-border-sm me-2"></span>
                    Cargando estudios...
                </td>
            </tr>
        `;
    }

    bootstrap.Modal
        .getOrCreateInstance(document.getElementById("modalEstudiosAtencion"))
        .show();

    try {
        const datos = await apiRequest(
            `/estudios/${encodeURIComponent(atencion.id)}/consultaMedica`
        );
        estudiosAtencionActuales = Array.isArray(datos) ? datos : [];
        renderizarTablaEstudiosModal();
    } catch (error) {
        console.error("Error al cargar estudios de la atención:", error);
        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" class="text-center text-danger py-3">
                        ${escaparHTML(error.message)}
                    </td>
                </tr>
            `;
        }
    }
}

function conectarEventosModalEstudios() {
    document.getElementById("formNuevaOrdenEstudioAtencion")
        ?.addEventListener("submit", async evento => {
            evento.preventDefault();

            if (!atencionActivaEstudios || esAtencionCerrada(atencionActivaEstudios)) {
                mostrarMensaje("No se pueden crear nuevas órdenes de estudio en una atención cerrada.", "warning");
                return;
            }

            const tipoEstudio = document.getElementById("nuevoEstudioTipo").value.trim();
            const descripcion = document.getElementById("nuevoEstudioDescripcion").value.trim();

            if (!tipoEstudio) return;

            const btn = document.getElementById("btnCrearOrdenEstudioAtencion");
            btn.disabled = true;

            try {
                await apiRequest("/estudios", {
                    method: "POST",
                    body: JSON.stringify({
                        tipoEstudio,
                        descripcion: descripcion || null,
                        consultaId: Number(atencionActivaEstudios.id)
                    })
                });

                document.getElementById("formNuevaOrdenEstudioAtencion").reset();
                mostrarMensaje("Orden de estudio solicitada correctamente.", "success");

                const datos = await apiRequest(
                    `/estudios/${encodeURIComponent(atencionActivaEstudios.id)}/consultaMedica`
                );
                estudiosAtencionActuales = Array.isArray(datos) ? datos : [];
                renderizarTablaEstudiosModal();
            } catch (error) {
                console.error("Error al crear orden de estudio:", error);
                mostrarMensaje(error.message || "No se pudo solicitar el estudio.", "danger");
            } finally {
                btn.disabled = false;
            }
        });
}

// ============================================================================
// MODAL: CAMBIAR TIPO DE ATENCIÓN (EPISODIO EN CURSO NO CONSULTA)
// ============================================================================

function renderizarModalEditarTipoAtencion() {
    return `
        <div class="modal fade"
             id="modalEditarTipoAtencion"
             tabindex="-1"
             aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <div>
                            <h5 class="modal-title mb-0">Cambiar tipo de atención</h5>
                            <small class="text-secondary" id="subtituloModalEditarTipo"></small>
                        </div>
                        <button type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Cerrar"></button>
                    </div>

                    <form id="formEditarTipoAtencion">
                        <div class="modal-body">
                            <div class="alert alert-light border small text-secondary mb-3" id="resumenCasoEditarTipo"></div>

                            <div class="mb-3">
                                <label for="nuevoTipoAtencionSelect" class="form-label fw-semibold">
                                    Nuevo tipo de atención *
                                </label>
                                <select id="nuevoTipoAtencionSelect" class="form-select" required>
                                    <option value="">Seleccioná el nuevo tipo</option>
                                </select>
                                <div class="form-text">
                                    Se conserva el mismo episodio clínico y su historial de evoluciones. Las consultas simples no cambian de tipo.
                                </div>
                            </div>
                        </div>

                        <div class="modal-footer">
                            <button type="button"
                                    class="btn btn-light"
                                    data-bs-dismiss="modal">
                                Cancelar
                            </button>
                            <button type="submit"
                                    id="btnGuardarTipoAtencion"
                                    class="btn btn-primary">
                                <i class="bi bi-check2 me-1"></i>
                                Guardar cambio
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;
}

function abrirModalEditarTipoAtencion(atencionId) {
    const atencion = atencionesActuales.find(item => String(item.id) === String(atencionId));
    if (!atencion) return;

    if (!puedeCambiarTipoAtencion(atencion)) {
        mostrarMensaje(
            esAtencionCerrada(atencion)
                ? "No se puede modificar el tipo de una atención ya cerrada."
                : "Una atención de tipo Consulta no puede cambiar su tipo de atención.",
            "warning"
        );
        return;
    }

    atencionEditandoTipo = { ...atencion };

    const subtitulo = document.getElementById("subtituloModalEditarTipo");
    if (subtitulo) {
        subtitulo.textContent = `${obtenerNombreMascota(atencion)} · Inicio: ${formatearFecha(atencion.fecha)}`;
    }

    const resumen = document.getElementById("resumenCasoEditarTipo");
    if (resumen) {
        resumen.innerHTML = `
            <div><strong>Motivo:</strong> ${escaparHTML(atencion.motivo || "—")}</div>
            <div><strong>Tipo actual:</strong> ${escaparHTML(formatearTipoAtencion(atencion.tipoAtencion))}</div>
            <div><strong>Estado:</strong> ${escaparHTML(formatearEstadoAtencion(atencion.estado))}</div>
        `;
    }

    const selectTipo = document.getElementById("nuevoTipoAtencionSelect");
    if (selectTipo) {
        const opcionesDisponibles = TIPOS_EVOLUTIVOS.filter(
            tipo => tipo !== String(atencion.tipoAtencion || "").toUpperCase()
        );

        selectTipo.innerHTML = `
            <option value="">Seleccioná el nuevo tipo</option>
            ${opcionesDisponibles.map(tipo => `
                <option value="${escaparHTML(tipo)}">${escaparHTML(formatearTipoAtencion(tipo))}</option>
            `).join("")}
        `;
        selectTipo.value = "";
    }

    bootstrap.Modal
        .getOrCreateInstance(document.getElementById("modalEditarTipoAtencion"))
        .show();
}

function conectarEventosModalEditarTipo() {
    document.getElementById("formEditarTipoAtencion")
        ?.addEventListener("submit", async evento => {
            evento.preventDefault();

            if (!atencionEditandoTipo || !puedeCambiarTipoAtencion(atencionEditandoTipo)) {
                mostrarMensaje("Esta atención no permite cambiar su tipo.", "warning");
                return;
            }

            const nuevoTipo = document.getElementById("nuevoTipoAtencionSelect")?.value;
            if (!nuevoTipo || nuevoTipo === atencionEditandoTipo.tipoAtencion) {
                mostrarMensaje("Seleccioná un tipo de atención distinto al actual.", "warning");
                return;
            }

            const btn = document.getElementById("btnGuardarTipoAtencion");
            btn.disabled = true;

            try {
                const actualizada = await apiRequest(
                    `/consultas-medicas/${encodeURIComponent(atencionEditandoTipo.id)}/editarTipoAtencion`,
                    {
                        method: "PATCH",
                        body: JSON.stringify({
                            tipoAtencion: nuevoTipo,
                            estadoAtencionClinica: atencionEditandoTipo.estado || "EN_CURSO"
                        })
                    }
                );

                bootstrap.Modal
                    .getOrCreateInstance(document.getElementById("modalEditarTipoAtencion"))
                    .hide();

                const tipoActualizado = actualizada?.tipoAtencion || nuevoTipo;
                const estadoActualizado = actualizada?.estado || atencionEditandoTipo.estado || "EN_CURSO";

                atencionesActuales = atencionesActuales.map(item =>
                    String(item.id) === String(atencionEditandoTipo.id)
                        ? {
                            ...item,
                            ...(actualizada || {}),
                            tipoAtencion: tipoActualizado,
                            estado: estadoActualizado
                        }
                        : item
                );

                if (
                    atencionActivaEvoluciones &&
                    String(atencionActivaEvoluciones.id) === String(atencionEditandoTipo.id)
                ) {
                    atencionActivaEvoluciones = {
                        ...atencionActivaEvoluciones,
                        ...(actualizada || {}),
                        tipoAtencion: tipoActualizado,
                        estado: estadoActualizado
                    };
                }

                renderizarAtenciones();
                atencionEditandoTipo = null;

                mostrarMensaje(
                    `Tipo de atención actualizado a ${formatearTipoAtencion(tipoActualizado)}.`,
                    "success"
                );
            } catch (error) {
                console.error("Error al editar tipo de atención:", error);
                mostrarMensaje(error.message || "No se pudo actualizar el tipo de atención.", "danger");
            } finally {
                btn.disabled = false;
            }
        });
}

// ============================================================================
// PANTALLA PRINCIPAL: ATENCIONES CLÍNICAS
// ============================================================================

function renderizarVistaPrincipalAtenciones() {
    return `
        <div class="page-heading">
            <div>
                <h1>Atenciones clínicas</h1>
                <p class="page-subtitle">
                    Seleccioná una mascota para consultar su historial y registrar nuevas atenciones.
                </p>
            </div>

            <div class="text-md-end">
                <button type="button"
                        class="btn btn-success"
                        id="btnNuevaAtencion"
                        disabled>
                    <i class="bi bi-plus-lg me-2"></i>
                    Nueva atención
                </button>
                <div class="form-text" id="hintSeleccionarMascotaBtn">
                    Seleccioná una mascota primero para registrar una atención.
                </div>
            </div>
        </div>

        <div class="content-card mb-4">
            <div class="content-card-body">
                <div class="row g-3 align-items-end">
                    <div class="col-12 col-md-5">
                        <label for="buscarMascotaAtencion" class="form-label fw-semibold">
                            Buscar mascota rápido
                        </label>
                        <div class="input-group">
                            <span class="input-group-text bg-white">
                                <i class="bi bi-search"></i>
                            </span>
                            <input type="search"
                                   id="buscarMascotaAtencion"
                                   class="form-control"
                                   placeholder="Escribí nombre, especie o dueño..."
                                   autocomplete="off">
                            <button type="button"
                                    class="btn btn-outline-secondary"
                                    id="btnLimpiarBusquedaMascotaAtencion"
                                    title="Limpiar búsqueda de mascota"
                                    aria-label="Limpiar búsqueda de mascota">
                                <i class="bi bi-x-lg"></i>
                            </button>
                        </div>
                    </div>

                    <div class="col-12 col-md-5">
                        <label for="filtroMascotaAtencion" class="form-label fw-semibold">
                            Mascota
                        </label>
                        <select id="filtroMascotaAtencion" class="form-select">
                            <option value="">Seleccioná una mascota</option>
                        </select>
                    </div>

                    <div class="col-12 col-md-2 d-grid">
                        <button type="button"
                                class="btn btn-outline-secondary"
                                id="btnLimpiarMascotaAtencion">
                            <i class="bi bi-x-circle me-1"></i>
                            Limpiar
                        </button>
                    </div>
                </div>

                <div class="form-text mt-2" id="ayudaFiltroMascotaAtencion">
                    Escribí para filtrar la lista o seleccioná una mascota directamente.
                </div>

                <div id="alertasClinicasMascota"></div>
            </div>
        </div>

        <div class="content-card">
            <div class="content-card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                <h2 class="h6 mb-0" id="tituloListadoAtenciones">Historial de atenciones</h2>
                <small class="text-secondary" id="subtituloListadoAtenciones">
                    Seleccioná una mascota para cargar sus atenciones.
                </small>
            </div>

            <div class="table-responsive">
                <table class="table table-hover align-middle mb-0">
                    <thead class="table-light">
                        <tr>
                            <th>Fecha / Fin</th>
                            <th>Tipo</th>
                            <th>Motivo</th>
                            <th>Constantes vitales</th>
                            <th>Diagnóstico</th>
                            <th>Procedimiento</th>
                            <th>Observaciones</th>
                            <th>Veterinario</th>
                            <th>Estado</th>
                            <th class="text-end">Acciones</th>
                        </tr>
                    </thead>

                    <tbody id="tablaAtenciones">
                        <tr>
                            <td colspan="10" class="text-center text-secondary py-4">
                                Seleccioná una mascota para ver sus atenciones clínicas.
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div class="content-card-footer d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 border-top d-none"
                 id="paginacionAtenciones">
                <small class="text-secondary" id="infoPaginacionAtenciones"></small>
                <div class="d-flex align-items-center gap-2">
                    <button type="button"
                            class="btn btn-sm btn-outline-secondary"
                            id="btnPaginaAnteriorAtencion"
                            disabled>
                        <i class="bi bi-chevron-left me-1"></i>
                        Anterior
                    </button>
                    <button type="button"
                            class="btn btn-sm btn-outline-secondary"
                            id="btnPaginaSiguienteAtencion"
                            disabled>
                        Siguiente
                        <i class="bi bi-chevron-right ms-1"></i>
                    </button>
                </div>
            </div>
        </div>

        <!-- MODAL: NUEVA ATENCIÓN CLÍNICA -->
        <div class="modal fade"
             id="modalNuevaAtencion"
             tabindex="-1"
             aria-hidden="true">
            <div class="modal-dialog modal-lg modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Registrar atención clínica</h5>
                        <button type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Cerrar"></button>
                    </div>

                    <form id="formAtencion">
                        <div class="modal-body">
                            <div class="row g-3">
                                <div class="col-md-6">
                                    <label for="atencionMascota" class="form-label">
                                        Mascota *
                                    </label>
                                    <select id="atencionMascota" class="form-select" disabled required>
                                        <option value="">Seleccioná una mascota</option>
                                    </select>
                                </div>

                                <div class="col-md-6">
                                    <label for="atencionVeterinario" class="form-label">
                                        Veterinario *
                                    </label>
                                    <select id="atencionVeterinario" class="form-select" required>
                                        <option value="">Seleccioná un veterinario</option>
                                    </select>
                                </div>
                            </div>

                            <div class="row g-3 mt-1">
                                <div class="col-md-6">
                                    <label for="atencionTipo" class="form-label">
                                        Tipo de atención *
                                    </label>
                                    <select id="atencionTipo" class="form-select" required>
                                        <option value="CONSULTA">Consulta</option>
                                        <option value="CIRUGIA">Cirugía</option>
                                        <option value="INTERNACION">Internación</option>
                                        <option value="TRATAMIENTO_DIARIO">Tratamiento diario</option>
                                    </select>
                                </div>

                                <div class="col-md-6">
                                    <label for="atencionEstado" class="form-label">
                                        Estado inicial *
                                    </label>
                                    <select id="atencionEstado" class="form-select" required>
                                        <option value="EN_CURSO">En curso</option>
                                        <option value="FINALIZADA">Finalizada</option>
                                    </select>
                                    <div class="form-text d-none" id="ayudaConsultaFinalizada">
                                        Una consulta simple se registra como Finalizada con fecha de fin.
                                    </div>
                                </div>
                            </div>

                            <div class="mt-3">
                                <label for="atencionMotivo" class="form-label">
                                    Motivo *
                                </label>
                                <input type="text"
                                       id="atencionMotivo"
                                       class="form-control"
                                       required>
                            </div>

                            <div class="row g-3 mt-1">
                                <div class="col-md-4">
                                    <label for="atencionPeso" class="form-label">
                                        Peso (kg)
                                    </label>
                                    <input type="number"
                                           step="0.01"
                                           min="0"
                                           id="atencionPeso"
                                           class="form-control"
                                           placeholder="Ej. 12.5">
                                </div>

                                <div class="col-md-4">
                                    <label for="atencionTemperatura" class="form-label">
                                        Temperatura (°C)
                                    </label>
                                    <input type="number"
                                           step="0.1"
                                           min="30"
                                           max="45"
                                           id="atencionTemperatura"
                                           class="form-control"
                                           placeholder="Ej. 38.5">
                                </div>

                                <div class="col-md-4">
                                    <label for="atencionFC" class="form-label">
                                        Frec. cardíaca (lpm)
                                    </label>
                                    <input type="number"
                                           step="1"
                                           min="0"
                                           id="atencionFC"
                                           class="form-control"
                                           placeholder="Ej. 90">
                                </div>
                            </div>

                            <div class="mt-3">
                                <label for="atencionDiagnostico" class="form-label">
                                    Diagnóstico
                                </label>
                                <textarea id="atencionDiagnostico"
                                          class="form-control"
                                          rows="2"></textarea>
                            </div>

                            <div class="mt-3">
                                <label for="atencionDetalleProcedimiento" class="form-label">
                                    Detalle del procedimiento
                                </label>
                                <textarea id="atencionDetalleProcedimiento"
                                          class="form-control"
                                          rows="2"
                                          placeholder="Describa el procedimiento realizado (cirugía, sutura, curación, extracción, etc.)"></textarea>
                            </div>

                            <div class="row g-3 mt-1">
                                <div class="col-md-8">
                                    <label for="atencionObservaciones" class="form-label">
                                        Observaciones
                                    </label>
                                    <textarea id="atencionObservaciones"
                                              class="form-control"
                                              rows="2"
                                              placeholder="Indique medicación, cuidados, restricciones o recomendaciones para la recuperación y seguimiento del paciente."></textarea>
                                </div>

                                <div class="col-md-4">
                                    <label for="atencionFechaFin" class="form-label" id="labelAtencionFechaFin">
                                        Fecha de fin
                                    </label>
                                    <input type="date"
                                           id="atencionFechaFin"
                                           class="form-control">
                                </div>
                            </div>

                            <div class="mt-4 pt-3 border-top">
                                <div class="d-flex align-items-center justify-content-between mb-2">
                                    <span class="fw-semibold small">
                                        <i class="bi bi-file-earmark-medical me-1 text-primary"></i>
                                        Órdenes de estudios complementarios (opcional)
                                    </span>
                                    <button type="button"
                                            class="btn btn-sm btn-outline-primary"
                                            id="btnAgregarFilaOrdenEstudio">
                                        <i class="bi bi-plus-lg me-1"></i>
                                        Agregar estudio
                                    </button>
                                </div>
                                <div id="listaOrdenesEstudiosIniciales" class="d-flex flex-column gap-2"></div>
                            </div>
                        </div>

                        <div class="modal-footer">
                            <button type="button"
                                    class="btn btn-light"
                                    data-bs-dismiss="modal">
                                Cancelar
                            </button>
                            <button type="submit"
                                    id="btnGuardarAtencion"
                                    class="btn btn-success">
                                Guardar atención
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>

        <!-- MODAL BLOQUEANTE: ATENCIÓN EN CURSO DETECTADA -->
        <div class="modal fade"
             id="modalAvisoAtencionEnCurso"
             data-bs-backdrop="static"
             data-bs-keyboard="false"
             tabindex="-1"
             aria-hidden="true"
             style="z-index: 1080;">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content border-warning shadow-lg">
                    <div class="modal-header bg-warning-subtle border-warning">
                        <h5 class="modal-title text-warning-emphasis d-flex align-items-center gap-2 mb-0">
                            <i class="bi bi-exclamation-triangle-fill"></i>
                            Atención en curso detectada
                        </h5>
                    </div>

                    <div class="modal-body">
                        <p class="mb-3" id="textoModalAtencionEnCurso"></p>
                        <div class="alert alert-light border small text-secondary mb-0">
                            Elegí cómo querés continuar antes de cargar los datos.
                        </div>
                    </div>

                    <div class="modal-footer flex-column align-items-stretch gap-2">
                        <button type="button"
                                class="btn btn-primary"
                                id="btnModalCargarEvolucionExistente">
                            <i class="bi bi-journal-plus me-1"></i>
                            Cargar evolución de hoy sobre este caso
                        </button>

                        <button type="button"
                                class="btn btn-outline-dark"
                                id="btnModalAbrirNuevaAtencionIgual">
                            <i class="bi bi-plus-circle me-1"></i>
                            Abrir atención nueva por otro motivo
                        </button>

                        <button type="button"
                                class="btn btn-link btn-sm text-secondary text-decoration-none mt-1"
                                id="btnModalCancelarNuevaAtencion">
                            Cancelar y volver al historial
                        </button>
                    </div>
                </div>
            </div>
        </div>

        ${renderizarModalEditarTipoAtencion()}
        ${renderizarModalEstudiosAtencion()}
    `;
}

// ============================================================================
// PANTALLA DEDICADA: EVOLUCIONES DE UNA ATENCIÓN
// ============================================================================

function abrirModalEditarEvolucion(evolucionId) {
    const ev = evolucionesActivas.find(item => String(item.id) === String(evolucionId));
    if (!ev) return;

    evolucionEditando = { ...ev };

    const fechaInput = document.getElementById("editarEvolucionFechaHora");
    const pesoInput = document.getElementById("editarEvolucionPeso");
    const tempInput = document.getElementById("editarEvolucionTemperatura");
    const fcInput = document.getElementById("editarEvolucionFC");
    const notasInput = document.getElementById("editarEvolucionNotas");

    if (fechaInput) fechaInput.value = obtenerFechaHoraLocalInput(ev.fechaHora);
    if (pesoInput) pesoInput.value = ev.peso != null ? ev.peso : "";
    if (tempInput) tempInput.value = ev.temperatura != null ? ev.temperatura : "";
    if (fcInput) fcInput.value = ev.frecuenciaCardiaca != null ? ev.frecuenciaCardiaca : "";
    if (notasInput) notasInput.value = ev.notasEvolucion || "";

    bootstrap.Modal
        .getOrCreateInstance(document.getElementById("modalEditarEvolucion"))
        .show();
}

function renderizarPantallaEvoluciones(atencion, evoluciones = []) {
    const estaCerrada = esAtencionCerrada(atencion);

    const filasEvoluciones = evoluciones.length === 0
        ? `
            <tr>
                <td colspan="5" class="text-center text-secondary py-4">
                    Todavía no hay evoluciones registradas para esta atención.
                </td>
            </tr>
        `
        : evoluciones.map(ev => {
            const signos = formatearConstantesVitales(ev);
            return `
                <tr>
                    <td class="text-nowrap fw-medium">${formatearFechaHora(ev.fechaHora)}</td>
                    <td class="text-break" style="min-width: 340px;">${escaparHTML(ev.notasEvolucion || "—")}</td>
                    <td class="small text-secondary text-nowrap">${escaparHTML(signos)}</td>
                    <td class="text-nowrap">${escaparHTML(obtenerNombreVeterinario(ev))}</td>
                    <td class="text-end text-nowrap">
                        <button type="button"
                                class="btn btn-sm btn-outline-secondary"
                                data-accion="editar-evolucion"
                                data-id="${escaparHTML(ev.id)}"
                                title="Editar evolución">
                            <i class="bi bi-pencil me-1"></i>
                            Editar
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

    return `
        <div class="page-heading">
            <div>
                <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <h1 class="mb-0">Evoluciones clínicas</h1>
                    ${badgeTipoAtencion(atencion.tipoAtencion)}
                    ${badgeEstadoAtencion(atencion.estado)}
                </div>
                <p class="page-subtitle">
                    Seguimiento de <strong>${escaparHTML(obtenerNombreMascota(atencion))}</strong> · Motivo: ${escaparHTML(atencion.motivo || "—")}
                </p>
            </div>

            <div class="d-flex flex-wrap gap-2">
                <button type="button"
                        class="btn btn-outline-secondary"
                        id="btnVolverAAtenciones">
                    <i class="bi bi-arrow-left me-1"></i>
                    Volver a atenciones
                </button>
                <button type="button"
                        class="btn btn-outline-primary"
                        id="btnVerEstudiosDesdeEvolucion">
                    <i class="bi bi-file-earmark-medical me-1"></i>
                    Estudios
                </button>
                ${
                    !estaCerrada
                        ? `
                            <button type="button"
                                    class="btn btn-primary"
                                    id="btnAbrirNuevaEvolucionPantalla">
                                <i class="bi bi-plus-circle me-1"></i>
                                Nueva evolución
                            </button>
                            <button type="button"
                                    class="btn btn-dark"
                                    id="btnFinalizarAtencionPantalla">
                                <i class="bi bi-check2-circle me-1"></i>
                                Cerrar caso
                            </button>
                        `
                        : ""
                }
            </div>
        </div>

        <div class="content-card mb-4">
            <div class="content-card-header">
                <h2 class="h6 mb-0">Datos de la atención clínica</h2>
            </div>
            <div class="content-card-body">
                <div class="row g-3 small">
                    <div class="col-12 col-sm-6 col-md-3">
                        <div class="text-secondary">Fecha inicio</div>
                        <div class="fw-medium">${formatearFecha(atencion.fecha)}</div>
                    </div>
                    <div class="col-12 col-sm-6 col-md-3">
                        <div class="text-secondary">Fecha fin</div>
                        <div class="fw-medium">${formatearFecha(atencion.fechaFin)}</div>
                    </div>
                    <div class="col-12 col-sm-6 col-md-3">
                        <div class="text-secondary">Veterinario</div>
                        <div class="fw-medium">${escaparHTML(obtenerNombreVeterinario(atencion))}</div>
                    </div>
                    <div class="col-12 col-sm-6 col-md-3">
                        <div class="text-secondary">Constantes iniciales</div>
                        <div class="fw-medium">${escaparHTML(formatearConstantesVitales(atencion))}</div>
                    </div>

                    <div class="col-12 col-md-4">
                        <div class="text-secondary">Diagnóstico</div>
                        <div class="text-break">${escaparHTML(atencion.diagnostico || "—")}</div>
                    </div>
                    <div class="col-12 col-md-4">
                        <div class="text-secondary">Detalle del procedimiento</div>
                        <div class="text-break">${escaparHTML(atencion.detalleProcedimiento || "—")}</div>
                    </div>
                    <div class="col-12 col-md-4">
                        <div class="text-secondary">Observaciones</div>
                        <div class="text-break">${escaparHTML(atencion.observaciones || "—")}</div>
                    </div>
                </div>
            </div>
        </div>

        <div class="content-card">
            <div class="content-card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                <h2 class="h6 mb-0">Registro de evoluciones (${evoluciones.length})</h2>
                ${
                    estaCerrada
                        ? `<span class="small text-secondary fw-medium"><i class="bi bi-lock-fill me-1"></i>Atención ${escaparHTML(formatearEstadoAtencion(atencion.estado))} — registro cerrado</span>`
                        : `<span class="small text-secondary">Cargá cada control o evolución hasta cerrar el caso</span>`
                }
            </div>

            <div class="table-responsive" style="-webkit-overflow-scrolling: touch;">
                <table class="table table-hover align-middle mb-0" style="min-width: 860px;">
                    <thead class="table-light">
                        <tr>
                            <th class="text-nowrap">Fecha y hora</th>
                            <th style="min-width: 340px;">Notas de evolución</th>
                            <th class="text-nowrap">Constantes vitales</th>
                            <th class="text-nowrap">Veterinario</th>
                            <th class="text-end text-nowrap">Acciones</th>
                        </tr>
                    </thead>
                    <tbody id="tbodyEvolucionesPantalla">
                        ${filasEvoluciones}
                    </tbody>
                </table>
            </div>
        </div>

        <!-- MODAL: EDITAR EVOLUCIÓN CLÍNICA -->
        <div class="modal fade"
             id="modalEditarEvolucion"
             tabindex="-1"
             aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Editar evolución clínica</h5>
                        <button type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Cerrar"></button>
                    </div>

                    <form id="formEditarEvolucion">
                        <div class="modal-body">
                            <div class="mb-3">
                                <label for="editarEvolucionFechaHora" class="form-label">
                                    Fecha y hora *
                                </label>
                                <input type="datetime-local"
                                       id="editarEvolucionFechaHora"
                                       class="form-control"
                                       required>
                            </div>

                            <div class="row g-3">
                                <div class="col-4">
                                    <label for="editarEvolucionPeso" class="form-label">
                                        Peso (kg)
                                    </label>
                                    <input type="number"
                                           step="0.01"
                                           min="0"
                                           id="editarEvolucionPeso"
                                           class="form-control">
                                </div>

                                <div class="col-4">
                                    <label for="editarEvolucionTemperatura" class="form-label">
                                        Temp. (°C)
                                    </label>
                                    <input type="number"
                                           step="0.1"
                                           min="30"
                                           max="45"
                                           id="editarEvolucionTemperatura"
                                           class="form-control">
                                </div>

                                <div class="col-4">
                                    <label for="editarEvolucionFC" class="form-label">
                                        FC (lpm)
                                    </label>
                                    <input type="number"
                                           step="1"
                                           min="0"
                                           id="editarEvolucionFC"
                                           class="form-control">
                                </div>
                            </div>

                            <div class="mt-3">
                                <label for="editarEvolucionNotas" class="form-label">
                                    Notas de evolución *
                                </label>
                                <textarea id="editarEvolucionNotas"
                                          class="form-control"
                                          rows="4"
                                          required></textarea>
                            </div>
                        </div>

                        <div class="modal-footer">
                            <button type="button"
                                    class="btn btn-light"
                                    data-bs-dismiss="modal">
                                Cancelar
                            </button>
                            <button type="submit"
                                    id="btnGuardarEdicionEvolucion"
                                    class="btn btn-primary">
                                Guardar cambios
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>

        ${
            !estaCerrada
                ? `
                    <div class="modal fade"
                         id="modalNuevaEvolucion"
                         tabindex="-1"
                         aria-hidden="true">
                        <div class="modal-dialog modal-dialog-centered">
                            <div class="modal-content">
                                <div class="modal-header">
                                    <h5 class="modal-title">Nueva evolución clínica</h5>
                                    <button type="button"
                                            class="btn-close"
                                            data-bs-dismiss="modal"
                                            aria-label="Cerrar"></button>
                                </div>

                                <form id="formEvolucion">
                                    <div class="modal-body">
                                        <div class="mb-3">
                                            <label for="evolucionFechaHora" class="form-label">
                                                Fecha y hora *
                                            </label>
                                            <input type="datetime-local"
                                                   id="evolucionFechaHora"
                                                   class="form-control"
                                                   required>
                                        </div>

                                        <div class="mb-3">
                                            <label for="evolucionVeterinario" class="form-label">
                                                Veterinario *
                                            </label>
                                            <select id="evolucionVeterinario" class="form-select" required>
                                                <option value="">Seleccioná un veterinario</option>
                                                ${veterinariosDisponibles.map(v => `
                                                    <option value="${escaparHTML(v.id)}" ${String(v.id) === String(atencion.veterinarioId) ? "selected" : ""}>
                                                        ${escaparHTML(v.nombre)} ${escaparHTML(v.apellido)}
                                                    </option>
                                                `).join("")}
                                            </select>
                                        </div>

                                        <div class="row g-3">
                                            <div class="col-4">
                                                <label for="evolucionPeso" class="form-label">
                                                    Peso (kg)
                                                </label>
                                                <input type="number"
                                                       step="0.01"
                                                       min="0"
                                                       id="evolucionPeso"
                                                       class="form-control">
                                            </div>

                                            <div class="col-4">
                                                <label for="evolucionTemperatura" class="form-label">
                                                    Temp. (°C)
                                                </label>
                                                <input type="number"
                                                       step="0.1"
                                                       min="30"
                                                       max="45"
                                                       id="evolucionTemperatura"
                                                       class="form-control">
                                            </div>

                                            <div class="col-4">
                                                <label for="evolucionFC" class="form-label">
                                                    FC (lpm)
                                                </label>
                                                <input type="number"
                                                       step="1"
                                                       min="0"
                                                       id="evolucionFC"
                                                       class="form-control">
                                            </div>
                                        </div>

                                        <div class="mt-3">
                                            <label for="evolucionNotas" class="form-label">
                                                Notas de evolución *
                                            </label>
                                            <textarea id="evolucionNotas"
                                                      class="form-control"
                                                      rows="4"
                                                      required></textarea>
                                        </div>
                                    </div>

                                    <div class="modal-footer">
                                        <button type="button"
                                                class="btn btn-light"
                                                data-bs-dismiss="modal">
                                            Cancelar
                                        </button>
                                        <button type="submit"
                                                id="btnGuardarEvolucion"
                                                class="btn btn-primary">
                                            Guardar evolución
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    </div>

                    <div class="modal fade"
                         id="modalFinalizarAtencion"
                         tabindex="-1"
                         aria-hidden="true">
                        <div class="modal-dialog modal-dialog-centered">
                            <div class="modal-content">
                                <div class="modal-header">
                                    <h5 class="modal-title">Cerrar caso clínico</h5>
                                    <button type="button"
                                            class="btn-close"
                                            data-bs-dismiss="modal"
                                            aria-label="Cerrar"></button>
                                </div>

                                <form id="formFinalizarAtencion">
                                    <div class="modal-body">
                                        <p class="small text-secondary mb-3">
                                            Elegí el resultado de cierre para <strong>${escaparHTML(obtenerNombreMascota(atencion))}</strong> y registrá la fecha de fin.
                                        </p>

                                        <div class="mb-3">
                                            <label for="estadoCierreAtencionSelect" class="form-label fw-semibold">
                                                Resolución del caso *
                                            </label>
                                            <select id="estadoCierreAtencionSelect"
                                                    class="form-select"
                                                    required>
                                                <option value="FINALIZADA">Finalizada (Alta)</option>
                                                <option value="FALLECIDO">Fallecido</option>
                                            </select>
                                        </div>

                                        <div class="mb-3">
                                            <label for="fechaFinFinalizarInput" class="form-label">
                                                Fecha de fin *
                                            </label>
                                            <input type="date"
                                                   id="fechaFinFinalizarInput"
                                                   class="form-control"
                                                   value="${fechaActualLocal()}"
                                                   required>
                                        </div>

                                        <div id="avisoConfirmacionFallecido"
                                             class="alert alert-danger border-danger d-none mb-0"
                                             role="alert">
                                            <div class="fw-bold small mb-1">
                                                <i class="bi bi-exclamation-triangle-fill me-1"></i>
                                                Confirmación requerida para marcar como Fallecido
                                            </div>
                                            <p class="small mb-2">
                                                Vas a registrar el cierre de <strong>${escaparHTML(obtenerNombreMascota(atencion))}</strong> como <strong>FALLECIDO</strong>. Esta acción cerrará el caso y no podrá modificarse luego.
                                            </p>
                                            <div class="form-check">
                                                <input class="form-check-input"
                                                       type="checkbox"
                                                       id="checkConfirmarFallecido">
                                                <label class="form-check-label small fw-medium"
                                                       for="checkConfirmarFallecido">
                                                    Sí, estoy seguro de marcar este caso como Fallecido
                                                </label>
                                            </div>
                                        </div>
                                    </div>

                                    <div class="modal-footer">
                                        <button type="button"
                                                class="btn btn-light"
                                                data-bs-dismiss="modal">
                                            Cancelar
                                        </button>
                                        <button type="submit"
                                                id="btnConfirmarFinalizarAtencion"
                                                class="btn btn-success">
                                            Cerrar caso
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    </div>
                `
                : ""
        }

        ${renderizarModalEstudiosAtencion()}
    `;
}

function sincronizarEstadoCierreModal() {
    const selectEstado = document.getElementById("estadoCierreAtencionSelect");
    const avisoFallecido = document.getElementById("avisoConfirmacionFallecido");
    const checkFallecido = document.getElementById("checkConfirmarFallecido");
    const btnConfirmar = document.getElementById("btnConfirmarFinalizarAtencion");

    if (!selectEstado || !avisoFallecido || !btnConfirmar) return;

    const esFallecido = selectEstado.value === "FALLECIDO";
    confirmacionFallecidoPendiente = false;

    if (checkFallecido) {
        checkFallecido.checked = false;
    }

    avisoFallecido.classList.toggle("d-none", !esFallecido);

    if (esFallecido) {
        btnConfirmar.className = "btn btn-danger";
        btnConfirmar.innerHTML = `<i class="bi bi-x-octagon me-1"></i>Confirmar fallecimiento`;
    } else {
        btnConfirmar.className = "btn btn-success";
        btnConfirmar.innerHTML = `<i class="bi bi-check2-circle me-1"></i>Marcar como finalizada`;
    }
}

async function abrirPantallaEvoluciones(atencionId) {
    const atencion = atencionesActuales.find(item => String(item.id) === String(atencionId));
    if (!atencion) return;

    atencionActivaEvoluciones = { ...atencion };
    evolucionesActivas = [];
    evolucionEditando = null;
    confirmacionFallecidoPendiente = false;

    const appContent = document.getElementById("app-content");
    if (!appContent) return;

    appContent.innerHTML = renderizarPantallaEvoluciones(atencionActivaEvoluciones, []);
    conectarEventosPantallaEvoluciones();

    const tbody = document.getElementById("tbodyEvolucionesPantalla");
    if (tbody) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="text-center text-secondary py-4">
                    <span class="spinner-border spinner-border-sm me-2"></span>
                    Cargando evoluciones...
                </td>
            </tr>
        `;
    }

    try {
        const datos = await apiRequest(
            `/evolucion/${encodeURIComponent(atencion.id)}/evoluciones`
        );
        evolucionesActivas = Array.isArray(datos) ? datos : [];
        appContent.innerHTML = renderizarPantallaEvoluciones(atencionActivaEvoluciones, evolucionesActivas);
        conectarEventosPantallaEvoluciones();
    } catch (error) {
        console.error("Error al cargar evoluciones:", error);
        evolucionesActivas = [];
        appContent.innerHTML = renderizarPantallaEvoluciones(atencionActivaEvoluciones, []);
        conectarEventosPantallaEvoluciones();
        mostrarMensaje(
            `No se pudieron cargar las evoluciones: ${error.message}`,
            "warning"
        );
    }
}

function conectarEventosPantallaEvoluciones() {
    conectarEventosModalEstudios();

    document.getElementById("tbodyEvolucionesPantalla")
        ?.addEventListener("click", evento => {
            const boton = evento.target.closest("button[data-accion='editar-evolucion']");
            if (!boton) return;
            abrirModalEditarEvolucion(boton.dataset.id);
        });

    document.getElementById("formEditarEvolucion")
        ?.addEventListener("submit", async evento => {
            evento.preventDefault();
            if (!evolucionEditando || !atencionActivaEvoluciones) return;

            const fechaHoraRaw = document.getElementById("editarEvolucionFechaHora").value;
            const notasEvolucion = document.getElementById("editarEvolucionNotas").value.trim();

            if (!fechaHoraRaw || !notasEvolucion) return;

            const pesoRaw = document.getElementById("editarEvolucionPeso").value;
            const tempRaw = document.getElementById("editarEvolucionTemperatura").value;
            const fcRaw = document.getElementById("editarEvolucionFC").value;

            const btn = document.getElementById("btnGuardarEdicionEvolucion");
            btn.disabled = true;

            try {
                await apiRequest(
                    `/evolucion/${encodeURIComponent(evolucionEditando.id)}/editar`,
                    {
                        method: "PATCH",
                        body: JSON.stringify({
                            fechaHora: normalizarLocalDateTime(fechaHoraRaw),
                            peso: pesoRaw !== "" ? Number(pesoRaw) : null,
                            temperatura: tempRaw !== "" ? Number(tempRaw) : null,
                            frecuenciaCardiaca: fcRaw !== "" ? Number(fcRaw) : null,
                            notasEvolucion
                        })
                    }
                );

                bootstrap.Modal
                    .getOrCreateInstance(document.getElementById("modalEditarEvolucion"))
                    .hide();

                evolucionEditando = null;
                mostrarMensaje("Evolución actualizada correctamente.", "success");
                await abrirPantallaEvoluciones(atencionActivaEvoluciones.id);
            } catch (error) {
                console.error("Error al editar evolución:", error);
                mostrarMensaje(error.message || "No se pudo actualizar la evolución.", "danger");
            } finally {
                btn.disabled = false;
            }
        });

    document.getElementById("btnVolverAAtenciones")
        ?.addEventListener("click", async () => {
            const limpiarPorFallecido = debeLimpiarPorFallecimiento();

            atencionActivaEvoluciones = null;
            evolucionesActivas = [];
            evolucionEditando = null;
            confirmacionFallecidoPendiente = false;

            const appContent = document.getElementById("app-content");
            if (!appContent) return;
            appContent.innerHTML = renderizarVistaPrincipalAtenciones();
            conectarEventosVistaPrincipal();
            await cargarMascotasYVeterinarios();

            if (limpiarPorFallecido) {
                limpiarSeleccionPorFallecimiento();
                return;
            }

            if (mascotaSeleccionadaId) {
                const filtro = document.getElementById("filtroMascotaAtencion");
                if (filtro) filtro.value = String(mascotaSeleccionadaId);
                await cargarAtencionesPorMascota(mascotaSeleccionadaId, {
                    page: paginaActualAtenciones
                });
            }
        });

    document.getElementById("btnVerEstudiosDesdeEvolucion")
        ?.addEventListener("click", () => {
            if (atencionActivaEvoluciones) {
                abrirModalEstudiosDeAtencion(atencionActivaEvoluciones);
            }
        });

    document.getElementById("btnAbrirNuevaEvolucionPantalla")
        ?.addEventListener("click", () => {
            if (esAtencionCerrada(atencionActivaEvoluciones)) {
                mostrarMensaje("No se pueden cargar evoluciones en una atención cerrada.", "warning");
                return;
            }
            document.getElementById("formEvolucion")?.reset();
            const fechaInput = document.getElementById("evolucionFechaHora");
            if (fechaInput) fechaInput.value = obtenerFechaHoraLocalInput();
            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalNuevaEvolucion"))
                .show();
        });

    document.getElementById("btnFinalizarAtencionPantalla")
        ?.addEventListener("click", () => {
            if (esAtencionCerrada(atencionActivaEvoluciones)) {
                mostrarMensaje("Esta atención ya se encuentra cerrada.", "warning");
                return;
            }

            const fechaFinInput = document.getElementById("fechaFinFinalizarInput");
            const selectEstadoCierre = document.getElementById("estadoCierreAtencionSelect");

            if (fechaFinInput) {
                fechaFinInput.value = atencionActivaEvoluciones?.fechaFin || fechaActualLocal();
            }
            if (selectEstadoCierre) {
                selectEstadoCierre.value = "FINALIZADA";
            }

            sincronizarEstadoCierreModal();

            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalFinalizarAtencion"))
                .show();
        });

    document.getElementById("estadoCierreAtencionSelect")
        ?.addEventListener("change", () => {
            sincronizarEstadoCierreModal();
        });

    document.getElementById("checkConfirmarFallecido")
        ?.addEventListener("change", evento => {
            confirmacionFallecidoPendiente = Boolean(evento.target.checked);
        });

    document.getElementById("formEvolucion")
        ?.addEventListener("submit", async evento => {
            evento.preventDefault();
            if (!atencionActivaEvoluciones || esAtencionCerrada(atencionActivaEvoluciones)) return;

            const fechaHoraRaw = document.getElementById("evolucionFechaHora").value;
            const veterinarioId = document.getElementById("evolucionVeterinario").value;
            const notasEvolucion = document.getElementById("evolucionNotas").value.trim();

            if (!fechaHoraRaw || !veterinarioId || !notasEvolucion) return;

            const pesoRaw = document.getElementById("evolucionPeso").value;
            const tempRaw = document.getElementById("evolucionTemperatura").value;
            const fcRaw = document.getElementById("evolucionFC").value;

            const btn = document.getElementById("btnGuardarEvolucion");
            btn.disabled = true;

            try {
                await apiRequest("/evolucion", {
                    method: "POST",
                    body: JSON.stringify({
                        fechaHora: normalizarLocalDateTime(fechaHoraRaw),
                        peso: pesoRaw !== "" ? Number(pesoRaw) : null,
                        temperatura: tempRaw !== "" ? Number(tempRaw) : null,
                        frecuenciaCardiaca: fcRaw !== "" ? Number(fcRaw) : null,
                        notasEvolucion,
                        atencionId: Number(atencionActivaEvoluciones.id),
                        veterinarioId: Number(veterinarioId)
                    })
                });

                bootstrap.Modal
                    .getOrCreateInstance(document.getElementById("modalNuevaEvolucion"))
                    .hide();

                mostrarMensaje("Evolución registrada correctamente.", "success");
                await abrirPantallaEvoluciones(atencionActivaEvoluciones.id);
            } catch (error) {
                console.error("Error al guardar evolución:", error);
                mostrarMensaje(error.message || "No se pudo guardar la evolución.", "danger");
            } finally {
                btn.disabled = false;
            }
        });

    document.getElementById("formFinalizarAtencion")
        ?.addEventListener("submit", async evento => {
            evento.preventDefault();
            if (!atencionActivaEvoluciones) return;

            if (esAtencionCerrada(atencionActivaEvoluciones)) {
                mostrarMensaje("Esta atención ya está cerrada y no puede editarse.", "warning");
                return;
            }

            const fechaFin = document.getElementById("fechaFinFinalizarInput")?.value;
            const estadoCierre = document.getElementById("estadoCierreAtencionSelect")?.value || "FINALIZADA";
            const mascotaIdRaw = obtenerMascotaIdDeAtencion(atencionActivaEvoluciones);

            if (!fechaFin || !estadoCierre || !mascotaIdRaw) {
                mostrarMensaje("Completá la fecha de fin y verificá los datos del caso.", "warning");
                return;
            }

            if (estadoCierre === "FALLECIDO") {
                const checkFallecido = document.getElementById("checkConfirmarFallecido");
                const avisoFallecido = document.getElementById("avisoConfirmacionFallecido");

                avisoFallecido?.classList.remove("d-none");

                if (!checkFallecido?.checked) {
                    confirmacionFallecidoPendiente = true;
                    mostrarMensaje(
                        "Marcá la casilla de confirmación para registrar el caso como Fallecido.",
                        "warning"
                    );
                    checkFallecido?.focus();
                    return;
                }

                const seguro = window.confirm(
                    `¿Estás seguro de que querés marcar la atención de ${obtenerNombreMascota(atencionActivaEvoluciones)} como FALLECIDO con fecha ${formatearFecha(fechaFin)}?`
                );
                if (!seguro) {
                    return;
                }
            }

            const btn = document.getElementById("btnConfirmarFinalizarAtencion");
            btn.disabled = true;

            try {
                const actualizada = await apiRequest(
                    `/consultas-medicas/${encodeURIComponent(atencionActivaEvoluciones.id)}/editar`,
                    {
                        method: "PATCH",
                        body: JSON.stringify({
                            fechaFin,
                            estadoAtencionClinica: estadoCierre,
                            mascotaId: Number(mascotaIdRaw)
                        })
                    }
                );

                bootstrap.Modal
                    .getOrCreateInstance(document.getElementById("modalFinalizarAtencion"))
                    .hide();

                const estadoResultante = actualizada?.estado || estadoCierre;

                atencionActivaEvoluciones = {
                    ...atencionActivaEvoluciones,
                    ...(actualizada || {}),
                    fechaFin: actualizada?.fechaFin || fechaFin,
                    estado: estadoResultante
                };

                if (estadoResultante === "FALLECIDO") {
                    ultimaMascotaFallecidaId = String(mascotaIdRaw);
                    mascotaSeleccionadaId = "";
                    atencionesActuales = [];
                    paginaActualAtenciones = 0;
                    totalPaginasAtenciones = 0;
                    totalElementosAtenciones = 0;
                } else {
                    atencionesActuales = atencionesActuales.map(item =>
                        String(item.id) === String(atencionActivaEvoluciones.id)
                            ? {
                                ...item,
                                fechaFin: atencionActivaEvoluciones.fechaFin,
                                estado: estadoResultante
                            }
                            : item
                    );
                }

                confirmacionFallecidoPendiente = false;

                mostrarMensaje(
                    estadoResultante === "FALLECIDO"
                        ? "El caso se cerró con estado Fallecido."
                        : "Atención clínica finalizada correctamente.",
                    estadoResultante === "FALLECIDO" ? "info" : "success"
                );

                const appContent = document.getElementById("app-content");
                if (appContent) {
                    appContent.innerHTML = renderizarPantallaEvoluciones(
                        atencionActivaEvoluciones,
                        evolucionesActivas
                    );
                    conectarEventosPantallaEvoluciones();
                }
            } catch (error) {
                console.error("Error al cerrar atención:", error);
                mostrarMensaje(error.message || "No se pudo cerrar la atención.", "danger");
            } finally {
                btn.disabled = false;
            }
        });
}

// ============================================================================
// LÓGICA DE ATENCIONES CLÍNICAS
// ============================================================================

export function mostrarConsultasMedicas() {
    return renderizarVistaPrincipalAtenciones();
}

export const mostrarAtencionesClinicas = mostrarConsultasMedicas;

function actualizarEstadoBotonNuevaAtencion() {
    const btnNueva = document.getElementById("btnNuevaAtencion");
    const hint = document.getElementById("hintSeleccionarMascotaBtn");
    const hayMascota = Boolean(mascotaSeleccionadaId);

    if (btnNueva) {
        btnNueva.disabled = !hayMascota;
    }
    if (hint) {
        hint.classList.toggle("d-none", hayMascota);
    }
}

function sincronizarReglasTipoAtencion() {
    const selectTipo = document.getElementById("atencionTipo");
    const selectEstado = document.getElementById("atencionEstado");
    const inputFechaFin = document.getElementById("atencionFechaFin");
    const labelFechaFin = document.getElementById("labelAtencionFechaFin");
    const ayudaConsulta = document.getElementById("ayudaConsultaFinalizada");

    if (!selectTipo || !selectEstado || !inputFechaFin) return;

    const esConsultaSimple = selectTipo.value === "CONSULTA";

    if (esConsultaSimple) {
        selectEstado.value = "FINALIZADA";
        selectEstado.disabled = true;

        inputFechaFin.value = fechaActualLocal();
        inputFechaFin.disabled = true;
        inputFechaFin.required = true;

        if (labelFechaFin) labelFechaFin.textContent = "Fecha de fin (hoy)";
        ayudaConsulta?.classList.remove("d-none");
    } else {
        selectEstado.value = "EN_CURSO";
        selectEstado.disabled = true;

        inputFechaFin.value = "";
        inputFechaFin.disabled = true;
        inputFechaFin.required = false;

        if (labelFechaFin) labelFechaFin.textContent = "Fecha de fin (al cerrar el caso)";
        ayudaConsulta?.classList.add("d-none");
    }
}

function agregarFilaOrdenEstudioInicial() {
    const lista = document.getElementById("listaOrdenesEstudiosIniciales");
    if (!lista) return;

    const fila = document.createElement("div");
    fila.className = "row g-2 align-items-center fila-orden-estudio-inicial";
    fila.innerHTML = `
        <div class="col-12 col-md-5">
            <input type="text"
                   class="form-control form-control-sm input-orden-tipo"
                   placeholder="Tipo de estudio (ej. Radiografía, Hemograma) *"
                   required>
        </div>
        <div class="col-10 col-md-6">
            <input type="text"
                   class="form-control form-control-sm input-orden-descripcion"
                   placeholder="Descripción o indicaciones (opcional)">
        </div>
        <div class="col-2 col-md-1 d-grid">
            <button type="button"
                    class="btn btn-sm btn-outline-danger btn-quitar-orden-estudio"
                    title="Quitar estudio">
                <i class="bi bi-trash"></i>
            </button>
        </div>
    `;

    fila.querySelector(".btn-quitar-orden-estudio")
        ?.addEventListener("click", () => fila.remove());

    lista.appendChild(fila);
}

function obtenerOrdenesEstudiosIniciales() {
    const filas = document.querySelectorAll(".fila-orden-estudio-inicial");
    const ordenes = [];

    filas.forEach(fila => {
        const tipoEstudio = fila.querySelector(".input-orden-tipo")?.value.trim();
        const descripcion = fila.querySelector(".input-orden-descripcion")?.value.trim();
        if (tipoEstudio) {
            ordenes.push({
                tipoEstudio,
                descripcion: descripcion || null
            });
        }
    });

    return ordenes;
}

function renderizarAlertasClinicasMascota(mascota) {
    const contenedor = document.getElementById("alertasClinicasMascota");
    if (!contenedor) return;

    if (!mascota) {
        contenedor.innerHTML = "";
        return;
    }

    const tieneAlergias = Boolean(mascota.alergiasConocidas?.trim());
    const tieneCondiciones = Boolean(mascota.condicionesCronicas?.trim());

    const alergiasTexto = mascota.alergiasConocidas?.trim() || "Sin alergias registradas";
    const condicionesTexto = mascota.condicionesCronicas?.trim() || "Sin condiciones crónicas registradas";

    contenedor.innerHTML = `
        <div class="mt-3 pt-3 border-top">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                <span class="small fw-semibold text-secondary">
                    Datos clínicos de <strong class="text-dark">${escaparHTML(mascota.nombre)}</strong>
                    ${
                        mascota.nombreClienteCompleto
                            ? `· Dueño: <strong class="text-dark">${escaparHTML(mascota.nombreClienteCompleto)}</strong>`
                            : ""
                    }
                </span>
                <div class="d-flex flex-wrap gap-1">
                    <span class="badge bg-light text-dark border">
                        ${escaparHTML(formatearSexo(mascota.sexo))}
                    </span>
                    <span class="badge bg-light text-dark border">
                        ${mascota.esterilizado ? "Esterilizado" : "No esterilizado"}
                    </span>
                </div>
            </div>

            <div class="row g-3">
                <div class="col-12 col-md-6">
                    <div class="p-3 rounded-3 border-2 border ${
                        tieneAlergias
                            ? "border-danger bg-danger-subtle text-danger-emphasis"
                            : "bg-body-tertiary text-secondary"
                    }">
                        <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                            <span class="fw-bold small">
                                <i class="bi bi-exclamation-octagon-fill me-1"></i>
                                ALERGIAS CONOCIDAS
                            </span>
                            ${
                                tieneAlergias
                                    ? `<span class="badge text-bg-danger">Alerta</span>`
                                    : `<span class="badge bg-secondary-subtle text-secondary-emphasis">OK</span>`
                            }
                        </div>
                        <div class="small text-break ${tieneAlergias ? "fw-medium" : ""}">
                            ${escaparHTML(alergiasTexto)}
                        </div>
                    </div>
                </div>

                <div class="col-12 col-md-6">
                    <div class="p-3 rounded-3 border-2 border ${
                        tieneCondiciones
                            ? "border-warning bg-warning-subtle text-warning-emphasis"
                            : "bg-body-tertiary text-secondary"
                    }">
                        <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                            <span class="fw-bold small">
                                <i class="bi bi-heart-pulse-fill me-1"></i>
                                CONDICIONES CRÓNICAS
                            </span>
                            ${
                                tieneCondiciones
                                    ? `<span class="badge text-bg-warning text-dark">Atención</span>`
                                    : `<span class="badge bg-secondary-subtle text-secondary-emphasis">OK</span>`
                            }
                        </div>
                        <div class="small text-break ${tieneCondiciones ? "fw-medium" : ""}">
                            ${escaparHTML(condicionesTexto)}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

async function verificarAtencionesEnCursoMascota(mascotaId) {
    atencionEnCursoIgnorada = false;
    if (!mascotaId) return;

    try {
        const respuesta = await apiRequest(
            `/consultas-medicas/${encodeURIComponent(mascotaId)}/buscar?page=0&size=20`
        );

        const lista = Array.isArray(respuesta)
            ? respuesta
            : Array.isArray(respuesta?.content)
                ? respuesta.content
                : [];
        const enCurso = lista.find(item => item.estado === "EN_CURSO");

        if (!enCurso) return;

        const nombreMascota = obtenerNombreMascota(enCurso) ||
            mascotasDisponibles.find(m => String(m.id) === String(mascotaId))?.nombre ||
            "Esta mascota";

        const articulo = articuloTipoAtencion(enCurso.tipoAtencion);
        const tipoTexto = formatearTipoAtencion(enCurso.tipoAtencion).toLowerCase();
        const cuandoTexto = formatearFechaRelativaCorta(enCurso.fecha);
        const motivoTexto = enCurso.motivo || "sin motivo especificado";

        const textoModal = document.getElementById("textoModalAtencionEnCurso");
        const modalAvisoEl = document.getElementById("modalAvisoAtencionEnCurso");
        const btnEvolucion = document.getElementById("btnModalCargarEvolucionExistente");
        const btnNuevaIgual = document.getElementById("btnModalAbrirNuevaAtencionIgual");
        const btnCancelar = document.getElementById("btnModalCancelarNuevaAtencion");

        if (!textoModal || !modalAvisoEl) return;

        textoModal.innerHTML = `
            <strong>${escaparHTML(nombreMascota)}</strong> tiene ${articulo} ${escaparHTML(tipoTexto)} en curso desde ${escaparHTML(cuandoTexto)} (<strong>${escaparHTML(motivoTexto)}</strong>). ¿Querés cargar la evolución de hoy sobre este mismo caso o abrir una atención nueva por otro motivo?
        `;

        const modalAviso = bootstrap.Modal.getOrCreateInstance(modalAvisoEl, {
            backdrop: "static",
            keyboard: false
        });

        btnEvolucion.onclick = async () => {
            modalAviso.hide();

            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalNuevaAtencion"))
                .hide();

            const filtroSelect = document.getElementById("filtroMascotaAtencion");
            if (filtroSelect) filtroSelect.value = String(mascotaId);

            await cargarAtencionesPorMascota(mascotaId, {
                page: 0
            });
            await abrirPantallaEvoluciones(enCurso.id);
        };

        btnNuevaIgual.onclick = () => {
            atencionEnCursoIgnorada = true;
            modalAviso.hide();
        };

        btnCancelar.onclick = () => {
            modalAviso.hide();
            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalNuevaAtencion"))
                .hide();
        };

        modalAviso.show();

        requestAnimationFrame(() => {
            const backdrops = document.querySelectorAll(".modal-backdrop");
            if (backdrops.length > 1) {
                backdrops[backdrops.length - 1].style.zIndex = "1075";
            }
        });
    } catch (error) {
        console.error("No se pudo verificar atenciones en curso:", error);
    }
}

function formatearOpcionMascotaAtencion(mascota) {
    return `${mascota.nombre} (${mascota.especie || "—"})${
        mascota.nombreClienteCompleto ? ` — ${mascota.nombreClienteCompleto}` : ""
    }`;
}

function renderizarOpcionesFiltroMascotaAtencion(listaMascotas, valorActual = "") {
    const selectFiltro = document.getElementById("filtroMascotaAtencion");
    const ayuda = document.getElementById("ayudaFiltroMascotaAtencion");
    if (!selectFiltro) return;

    const consulta = (document.getElementById("buscarMascotaAtencion")?.value || "")
        .trim()
        .toLowerCase();

    if (mascotasDisponibles.length === 0) {
        selectFiltro.innerHTML = `<option value="">No hay mascotas disponibles</option>`;
        if (ayuda) ayuda.textContent = "No hay mascotas registradas.";
        return;
    }

    if (listaMascotas.length === 0) {
        selectFiltro.innerHTML = `<option value="">Sin coincidencias para "${escaparHTML(consulta)}"</option>`;
        if (ayuda) ayuda.textContent = "Probá con otro nombre, especie o dueño, o limpiá el filtro.";
        return;
    }

    selectFiltro.innerHTML = `
        <option value="">Seleccioná una mascota</option>
        ${listaMascotas.map(m => `
            <option value="${escaparHTML(m.id)}" ${String(m.id) === String(valorActual) ? "selected" : ""}>
                ${escaparHTML(formatearOpcionMascotaAtencion(m))}
            </option>
        `).join("")}
    `;

    if (ayuda) {
        ayuda.textContent = consulta
            ? `${listaMascotas.length} coincidencia(s) de ${mascotasDisponibles.length} mascota(s).`
            : `${mascotasDisponibles.length} mascota(s) disponible(s). Escribí para filtrar rápido.`;
    }
}

function filtrarFiltroMascotaAtencion() {
    const selectFiltro = document.getElementById("filtroMascotaAtencion");
    const valorActual = selectFiltro?.value || String(mascotaSeleccionadaId || "");
    const consulta = (document.getElementById("buscarMascotaAtencion")?.value || "")
        .trim()
        .toLowerCase();

    if (!consulta) {
        renderizarOpcionesFiltroMascotaAtencion(mascotasDisponibles, valorActual);
        return;
    }

    const coincidencias = mascotasDisponibles.filter(m => {
        const texto = [
            m.nombre,
            m.especie,
            m.raza,
            m.nombreClienteCompleto
        ]
            .join(" ")
            .toLowerCase();

        return texto.includes(consulta);
    });

    const mascotaActual = valorActual
        ? mascotasDisponibles.find(m => String(m.id) === String(valorActual))
        : null;

    const listaFinal = mascotaActual &&
        !coincidencias.some(m => String(m.id) === String(mascotaActual.id))
        ? [mascotaActual, ...coincidencias]
        : coincidencias;

    renderizarOpcionesFiltroMascotaAtencion(listaFinal, valorActual);
}

async function cargarMascotasYVeterinarios() {
    const selectFiltro = document.getElementById("filtroMascotaAtencion");
    const selectModalMascota = document.getElementById("atencionMascota");
    const selectModalVet = document.getElementById("atencionVeterinario");

    try {
        const [paginaMascotas, vets] = await Promise.all([
            apiRequest("/mascotas/buscar?page=0&size=200"),
            apiRequest("/veterinarios")
        ]);

        mascotasDisponibles = Array.isArray(paginaMascotas?.content)
            ? paginaMascotas.content
            : [];

        veterinariosDisponibles = Array.isArray(vets)
            ? vets.filter(v => v.estado !== false)
            : [];

        const opcionesMascotas = mascotasDisponibles.map(m => `
            <option value="${escaparHTML(m.id)}">
                ${escaparHTML(formatearOpcionMascotaAtencion(m))}
            </option>
        `).join("");

        if (debeLimpiarPorFallecimiento()) {
            limpiarSeleccionPorFallecimiento();
        } else if (selectFiltro) {
            filtrarFiltroMascotaAtencion();
        }

        if (selectModalMascota) {
            selectModalMascota.innerHTML = `<option value="">Seleccioná una mascota</option>${opcionesMascotas}`;
        }

        if (selectModalVet) {
            selectModalVet.innerHTML = `
                <option value="">Seleccioná un veterinario</option>
                ${veterinariosDisponibles.map(v => `
                    <option value="${escaparHTML(v.id)}">
                        ${escaparHTML(formatearNombreCompletoVeterinario(v))}
                    </option>
                `).join("")}
            `;
        }

        if (mascotaSeleccionadaId) {
            const sigueDisponible = mascotasDisponibles.some(
                m => String(m.id) === String(mascotaSeleccionadaId)
            );
            if (!sigueDisponible) {
                limpiarSeleccionPorFallecimiento();
                return;
            }

            if (selectFiltro) {
                selectFiltro.value = String(mascotaSeleccionadaId);
            }
            await cargarAtencionesPorMascota(mascotaSeleccionadaId, {
                page: paginaActualAtenciones
            });
        }
    } catch (error) {
        console.error("Error al cargar mascotas/veterinarios:", error);
        mostrarMensaje(`Error al cargar datos iniciales: ${error.message}`, "danger");
    }
}

function renderizarAtenciones() {
    const tabla = document.getElementById("tablaAtenciones");
    if (!tabla) return;

    if (!mascotaSeleccionadaId) {
        tabla.innerHTML = `
            <tr>
                <td colspan="10" class="text-center text-secondary py-4">
                    Seleccioná una mascota para ver sus atenciones clínicas.
                </td>
            </tr>
        `;
        return;
    }

    if (atencionesActuales.length === 0) {
        tabla.innerHTML = `
            <tr>
                <td colspan="10" class="text-center text-secondary py-4">
                    Esta mascota todavía no tiene atenciones registradas.
                </td>
            </tr>
        `;
        return;
    }

    tabla.innerHTML = atencionesActuales.map(a => {
        const mostrarBotonEvo = puedeVerEvoluciones(a);
        const mostrarBotonTipo = puedeCambiarTipoAtencion(a);

        return `
            <tr>
                <td class="text-nowrap">
                    <div class="fw-medium">${formatearFecha(a.fecha)}</div>
                    ${
                        a.fechaFin
                            ? `<small class="text-secondary">Fin: ${formatearFecha(a.fechaFin)}</small>`
                            : ""
                    }
                </td>
                <td>${badgeTipoAtencion(a.tipoAtencion)}</td>
                <td class="fw-medium">${escaparHTML(a.motivo || "—")}</td>
                <td class="small text-secondary">${escaparHTML(formatearConstantesVitales(a))}</td>
                <td class="small">${escaparHTML(a.diagnostico || "—")}</td>
                <td class="small">${escaparHTML(a.detalleProcedimiento || "—")}</td>
                <td class="small">${escaparHTML(a.observaciones || "—")}</td>
                <td>${escaparHTML(obtenerNombreVeterinario(a))}</td>
                <td>${badgeEstadoAtencion(a.estado)}</td>
                <td class="text-end text-nowrap">
                    <div class="d-inline-flex gap-1">
                        ${
                            mostrarBotonTipo
                                ? `
                                    <button type="button"
                                            class="btn btn-sm btn-outline-warning text-dark"
                                            data-accion="editar-tipo"
                                            data-id="${escaparHTML(a.id)}"
                                            title="Cambiar tipo de atención">
                                        <i class="bi bi-arrow-repeat me-1"></i>
                                        Tipo
                                    </button>
                                `
                                : ""
                        }
                        <button type="button"
                                class="btn btn-sm btn-outline-secondary"
                                data-accion="ver-estudios"
                                data-id="${escaparHTML(a.id)}"
                                title="Estudios complementarios">
                            <i class="bi bi-file-earmark-medical me-1"></i>
                            Estudios
                        </button>
                        ${
                            mostrarBotonEvo
                                ? `
                                    <button type="button"
                                            class="btn btn-sm btn-outline-primary"
                                            data-accion="ver-evoluciones"
                                            data-id="${escaparHTML(a.id)}">
                                        <i class="bi bi-journal-medical me-1"></i>
                                        Ver evoluciones
                                    </button>
                                `
                                : ""
                        }
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

function actualizarControlesPaginacion() {
    const barra = document.getElementById("paginacionAtenciones");
    const info = document.getElementById("infoPaginacionAtenciones");
    const btnAnt = document.getElementById("btnPaginaAnteriorAtencion");
    const btnSig = document.getElementById("btnPaginaSiguienteAtencion");

    if (!barra || !info || !btnAnt || !btnSig) return;

    if (!mascotaSeleccionadaId || totalElementosAtenciones === 0) {
        barra.classList.add("d-none");
        btnAnt.disabled = true;
        btnSig.disabled = true;
        return;
    }

    barra.classList.remove("d-none");
    const paginaVisible = totalPaginasAtenciones > 0 ? paginaActualAtenciones + 1 : 1;
    const totalPagVisible = Math.max(totalPaginasAtenciones, 1);

    info.textContent = `Página ${paginaVisible} de ${totalPagVisible} · ${totalElementosAtenciones} registro(s)`;
    btnAnt.disabled = paginaActualAtenciones <= 0;
    btnSig.disabled = paginaActualAtenciones + 1 >= totalPaginasAtenciones;
}

async function cargarAtencionesPorMascota(
    mascotaId,
    { page = 0 } = {}
) {
    mascotaSeleccionadaId = mascotaId || "";
    paginaActualAtenciones = Math.max(0, Number(page) || 0);

    actualizarEstadoBotonNuevaAtencion();

    const mascota = mascotasDisponibles.find(
        item => String(item.id) === String(mascotaSeleccionadaId)
    );
    renderizarAlertasClinicasMascota(mascota);

    const titulo = document.getElementById("tituloListadoAtenciones");
    const subtitulo = document.getElementById("subtituloListadoAtenciones");
    const tabla = document.getElementById("tablaAtenciones");
    const filtro = document.getElementById("filtroMascotaAtencion");

    if (!mascotaSeleccionadaId) {
        if (filtro) filtro.value = "";
        if (titulo) titulo.textContent = "Historial de atenciones";
        if (subtitulo) subtitulo.textContent = "Seleccioná una mascota para cargar sus atenciones.";
        atencionesActuales = [];
        totalPaginasAtenciones = 0;
        totalElementosAtenciones = 0;
        renderizarAtenciones();
        actualizarControlesPaginacion();
        return;
    }

    if (titulo) titulo.textContent = `Atenciones de ${mascota?.nombre || "la mascota"}`;
    if (subtitulo) {
        subtitulo.textContent = "Historial clínico completo";
    }

    tabla.innerHTML = `
        <tr>
            <td colspan="10" class="text-center text-secondary py-4">
                <span class="spinner-border spinner-border-sm me-2"></span>
                Cargando atenciones...
            </td>
        </tr>
    `;

    try {
        const params = new URLSearchParams({
            page: String(paginaActualAtenciones),
            size: String(TAMANO_PAGINA_ATENCIONES)
        });

        const respuesta = await apiRequest(
            `/consultas-medicas/${encodeURIComponent(mascotaSeleccionadaId)}/buscar?${params.toString()}`
        );

        if (Array.isArray(respuesta)) {
            atencionesActuales = respuesta;
            totalElementosAtenciones = respuesta.length;
            totalPaginasAtenciones = respuesta.length > 0 ? 1 : 0;
        } else {
            atencionesActuales = Array.isArray(respuesta?.content) ? respuesta.content : [];
            totalElementosAtenciones = Number(respuesta?.totalElements ?? atencionesActuales.length);
            totalPaginasAtenciones = Number(respuesta?.totalPages ?? (atencionesActuales.length > 0 ? 1 : 0));
            if (typeof respuesta?.number === "number") {
                paginaActualAtenciones = respuesta.number;
            }
        }

        renderizarAtenciones();
        actualizarControlesPaginacion();
    } catch (error) {
        console.error("Error al cargar atenciones:", error);
        atencionesActuales = [];
        totalPaginasAtenciones = 0;
        totalElementosAtenciones = 0;
        renderizarAtenciones();
        actualizarControlesPaginacion();
        tabla.innerHTML = `
            <tr>
                <td colspan="10" class="text-center text-danger py-4">
                    ${escaparHTML(error.message)}
                </td>
            </tr>
        `;
    }
}

async function guardarAtencion(evento) {
    evento.preventDefault();

    if (!mascotaSeleccionadaId) {
        mostrarMensaje("Seleccioná una mascota antes de registrar una atención.", "warning");
        return;
    }

    const mascotaId = mascotaSeleccionadaId;
    const veterinarioId = document.getElementById("atencionVeterinario").value;
    const tipoAtencion = document.getElementById("atencionTipo").value;
    const esConsultaSimple = tipoAtencion === "CONSULTA";
    const estado = esConsultaSimple ? "FINALIZADA" : "EN_CURSO";
    const motivo = document.getElementById("atencionMotivo").value.trim();
    const fechaFin = esConsultaSimple ? fechaActualLocal() : null;

    if (!veterinarioId || !tipoAtencion || !estado || !motivo) {
        mostrarMensaje("Completá los campos obligatorios de la atención.", "warning");
        return;
    }

    const pesoRaw = document.getElementById("atencionPeso").value;
    const tempRaw = document.getElementById("atencionTemperatura").value;
    const fcRaw = document.getElementById("atencionFC").value;
    const diagnostico = document.getElementById("atencionDiagnostico").value.trim();
    const detalleProcedimiento = document.getElementById("atencionDetalleProcedimiento").value.trim();
    const observaciones = document.getElementById("atencionObservaciones").value.trim();
    const ordenesEstudios = obtenerOrdenesEstudiosIniciales();

    const payload = {
        motivo,
        peso: pesoRaw !== "" ? Number(pesoRaw) : null,
        temperatura: tempRaw !== "" ? Number(tempRaw) : null,
        frecuenciaCardiaca: fcRaw !== "" ? Number(fcRaw) : null,
        diagnostico: diagnostico || null,
        observaciones: observaciones || null,
        mascotaId: Number(mascotaId),
        veterinarioId: Number(veterinarioId),
        fechaFin,
        detalleProcedimiento: detalleProcedimiento || null,
        tipoAtencion,
        estado
    };

    const boton = document.getElementById("btnGuardarAtencion");
    boton.disabled = true;

    try {
        const creada = await apiRequest("/consultas-medicas", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        if (creada?.id && ordenesEstudios.length > 0) {
            await Promise.all(
                ordenesEstudios.map(orden =>
                    apiRequest("/estudios", {
                        method: "POST",
                        body: JSON.stringify({
                            tipoEstudio: orden.tipoEstudio,
                            descripcion: orden.descripcion,
                            consultaId: Number(creada.id)
                        })
                    })
                )
            );
        }

        bootstrap.Modal
            .getOrCreateInstance(document.getElementById("modalNuevaAtencion"))
            .hide();

        document.getElementById("formAtencion").reset();
        document.getElementById("listaOrdenesEstudiosIniciales").innerHTML = "";
        atencionEnCursoIgnorada = false;

        mostrarMensaje(
            ordenesEstudios.length > 0
                ? `Atención clínica y ${ordenesEstudios.length} orden(es) de estudio registradas correctamente.`
                : "Atención clínica registrada correctamente."
        );

        await cargarAtencionesPorMascota(mascotaId, {
            page: 0
        });
    } catch (error) {
        console.error("Error al guardar atención:", error);
        mostrarMensaje(error.message, "danger");
    } finally {
        boton.disabled = false;
    }
}

function conectarEventosVistaPrincipal() {
    conectarEventosModalEstudios();
    conectarEventosModalEditarTipo();

    const inputBuscarMascota = document.getElementById("buscarMascotaAtencion");
    const selectFiltro = document.getElementById("filtroMascotaAtencion");
    const selectModalMascota = document.getElementById("atencionMascota");
    const selectTipo = document.getElementById("atencionTipo");

    const limpiarMascotaYContenido = ({ enfocarBuscador = false } = {}) => {
        if (inputBuscarMascota) {
            inputBuscarMascota.value = "";
            if (enfocarBuscador) {
                inputBuscarMascota.focus();
            }
        }
        if (selectFiltro) {
            selectFiltro.value = "";
        }
        renderizarOpcionesFiltroMascotaAtencion(mascotasDisponibles, "");
        cargarAtencionesPorMascota("", { page: 0 });
    };

    inputBuscarMascota?.addEventListener("input", () => {
        filtrarFiltroMascotaAtencion();
    });

    document.getElementById("btnLimpiarBusquedaMascotaAtencion")
        ?.addEventListener("click", () => {
            limpiarMascotaYContenido({ enfocarBuscador: true });
        });

    selectFiltro?.addEventListener("change", () => {
        cargarAtencionesPorMascota(selectFiltro.value, {
            page: 0
        });
    });

    document.getElementById("btnPaginaAnteriorAtencion")
        ?.addEventListener("click", () => {
            if (paginaActualAtenciones > 0 && mascotaSeleccionadaId) {
                cargarAtencionesPorMascota(mascotaSeleccionadaId, {
                    page: paginaActualAtenciones - 1
                });
            }
        });

    document.getElementById("btnPaginaSiguienteAtencion")
        ?.addEventListener("click", () => {
            if (paginaActualAtenciones + 1 < totalPaginasAtenciones && mascotaSeleccionadaId) {
                cargarAtencionesPorMascota(mascotaSeleccionadaId, {
                    page: paginaActualAtenciones + 1
                });
            }
        });

    document.getElementById("btnLimpiarMascotaAtencion")
        ?.addEventListener("click", () => {
            limpiarMascotaYContenido({ enfocarBuscador: false });
        });

    selectTipo?.addEventListener("change", () => {
        sincronizarReglasTipoAtencion();
    });

    document.getElementById("btnAgregarFilaOrdenEstudio")
        ?.addEventListener("click", () => {
            agregarFilaOrdenEstudioInicial();
        });

    document.getElementById("btnNuevaAtencion")
        ?.addEventListener("click", () => {
            if (!mascotaSeleccionadaId) {
                mostrarMensaje("Seleccioná una mascota primero para registrar una atención.", "warning");
                return;
            }

            document.getElementById("formAtencion").reset();
            document.getElementById("atencionTipo").value = "CONSULTA";
            document.getElementById("atencionFechaFin").value = fechaActualLocal();
            sincronizarReglasTipoAtencion();

            document.getElementById("listaOrdenesEstudiosIniciales").innerHTML = "";
            atencionEnCursoIgnorada = false;

            if (selectModalMascota) {
                selectModalMascota.value = String(mascotaSeleccionadaId);
                selectModalMascota.disabled = true;
            }

            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalNuevaAtencion"))
                .show();

            verificarAtencionesEnCursoMascota(mascotaSeleccionadaId);
        });

    document.getElementById("tablaAtenciones")
        ?.addEventListener("click", evento => {
            const boton = evento.target.closest("button[data-accion]");
            if (!boton) return;

            const accion = boton.dataset.accion;
            const id = boton.dataset.id;

            if (accion === "editar-tipo") {
                abrirModalEditarTipoAtencion(id);
            } else if (accion === "ver-evoluciones") {
                abrirPantallaEvoluciones(id);
            } else if (accion === "ver-estudios") {
                const atencion = atencionesActuales.find(item => String(item.id) === String(id));
                if (atencion) abrirModalEstudiosDeAtencion(atencion);
            }
        });

    document.getElementById("formAtencion")
        ?.addEventListener("submit", guardarAtencion);

    actualizarEstadoBotonNuevaAtencion();
}

export function inicializarConsultasMedicas() {
    atencionActivaEvoluciones = null;
    evolucionesActivas = [];
    evolucionEditando = null;
    confirmacionFallecidoPendiente = false;
    atencionEditandoTipo = null;
    atencionActivaEstudios = null;
    estudiosAtencionActuales = [];

    conectarEventosVistaPrincipal();
    cargarMascotasYVeterinarios();
}

export const inicializarAtencionesClinicas = inicializarConsultasMedicas;