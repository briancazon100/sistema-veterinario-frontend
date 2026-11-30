import { apiRequest, escaparHTML } from "../api.js";

let mascotasDisponibles = [];
let veterinariosDisponibles = [];
let atencionesActuales = [];
let evolucionesActuales = [];
let mascotaSeleccionadaId = "";
let atencionSeleccionadaId = null;
let atencionEnCursoIgnorada = false;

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

function obtenerFechaHoraLocalInput() {
    const ahora = new Date();
    ahora.setMinutes(ahora.getMinutes() - ahora.getTimezoneOffset());
    return ahora.toISOString().slice(0, 16);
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
    if (estado === "FINALIZADA") {
        return `<span class="badge text-bg-success"><i class="bi bi-check-circle me-1"></i>Finalizada</span>`;
    }
    return `<span class="badge text-bg-warning text-dark"><i class="bi bi-hourglass-split me-1"></i>En curso</span>`;
}

function esAtencionSeguimiento(tipo) {
    return tipo === "CIRUGIA" || tipo === "INTERNACION" || tipo === "TRATAMIENTO_DIARIO";
}

export function mostrarConsultasMedicas() {
    return `
        <div class="page-heading">
            <div>
                <h1>Atenciones clínicas</h1>
                <p class="page-subtitle">
                    Registrá consultas, cirugías, internaciones y tratamientos diarios, y seguí su evolución clínica.
                </p>
            </div>

            <div class="d-flex flex-wrap gap-2">
                <button type="button"
                        class="btn btn-outline-primary"
                        id="btnVerMesActual">
                    <i class="bi bi-calendar3 me-1"></i>
                    Atenciones del mes
                </button>
                <button type="button"
                        class="btn btn-success"
                        id="btnNuevaAtencion">
                    <i class="bi bi-plus-lg me-2"></i>
                    Nueva atención
                </button>
            </div>
        </div>

        <div id="mensajeAtenciones"></div>

        <!-- SELECTOR DE MASCOTA + ALERTAS CLÍNICAS SEPARADAS -->
        <div class="content-card mb-4">
            <div class="content-card-body">
                <div class="row g-3 align-items-end">
                    <div class="col-12 col-md-8">
                        <label for="filtroMascotaAtencion" class="form-label fw-semibold">
                            Mascota
                        </label>
                        <select id="filtroMascotaAtencion" class="form-select">
                            <option value="">Seleccioná una mascota</option>
                        </select>
                    </div>

                    <div class="col-12 col-md-4 d-grid">
                        <button type="button"
                                class="btn btn-outline-secondary"
                                id="btnLimpiarMascotaAtencion">
                            <i class="bi bi-x-circle me-1"></i>
                            Limpiar selección
                        </button>
                    </div>
                </div>

                <div id="alertasClinicasMascota"></div>
            </div>
        </div>

        <!-- LISTADO DE ATENCIONES CLÍNICAS -->
        <div class="content-card mb-4">
            <div class="content-card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                <h2 class="h6 mb-0" id="tituloListadoAtenciones">Historial de atenciones</h2>
                <small class="text-secondary" id="subtituloListadoAtenciones">
                    Seleccioná una mascota o consultá las atenciones del mes.
                </small>
            </div>

            <div class="table-responsive">
                <table class="table table-hover align-middle mb-0">
                    <thead class="table-light">
                        <tr>
                            <th>Fecha</th>
                            <th>Mascota</th>
                            <th>Tipo</th>
                            <th>Motivo / Diagnóstico</th>
                            <th>Veterinario</th>
                            <th>Estado</th>
                            <th class="text-end">Seguimiento</th>
                        </tr>
                    </thead>

                    <tbody id="tablaAtenciones">
                        <tr>
                            <td colspan="7" class="text-center text-secondary py-4">
                                Seleccioná una mascota para ver su historial clínico.
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <!-- PANEL DE EVOLUCIONES Y CIERRE DE LA ATENCIÓN SELECCIONADA -->
        <div id="panelEvolucionesAtencion"></div>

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
                                    <select id="atencionMascota" class="form-select" required>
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

                                <div class="col-12" id="avisoAtencionEnCurso"></div>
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
                                          placeholder="Cirugía realizada, protocolo de internación o plan diario..."></textarea>
                            </div>

                            <div class="row g-3 mt-1">
                                <div class="col-md-8">
                                    <label for="atencionObservaciones" class="form-label">
                                        Observaciones
                                    </label>
                                    <textarea id="atencionObservaciones"
                                              class="form-control"
                                              rows="2"></textarea>
                                </div>

                                <div class="col-md-4">
                                    <label for="atencionFechaFin" class="form-label">
                                        Fecha de fin
                                    </label>
                                    <input type="date"
                                           id="atencionFechaFin"
                                           class="form-control">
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
                                    id="btnGuardarAtencion"
                                    class="btn btn-success">
                                Guardar atención
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>

        <!-- MODAL: NUEVA EVOLUCIÓN CLÍNICA -->
        <div class="modal fade"
             id="modalNuevaEvolucion"
             tabindex="-1"
             aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Registrar evolución clínica</h5>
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
                                          placeholder="Describí cómo evolucionó el paciente, medicación aplicada, respuesta al tratamiento..."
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

        <!-- MODAL: CERRAR / EDITAR ESTADO Y FECHA FIN DE ATENCIÓN -->
        <div class="modal fade"
             id="modalEstadoAtencion"
             tabindex="-1"
             aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Actualizar estado de atención</h5>
                        <button type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Cerrar"></button>
                    </div>

                    <form id="formEstadoAtencion">
                        <div class="modal-body">
                            <div class="mb-3">
                                <label for="estadoAtencionSelect" class="form-label">
                                    Estado *
                                </label>
                                <select id="estadoAtencionSelect" class="form-select" required>
                                    <option value="EN_CURSO">En curso</option>
                                    <option value="FINALIZADA">Finalizada (alta clínica)</option>
                                </select>
                            </div>

                            <div class="mb-3">
                                <label for="fechaFinAtencionInput" class="form-label">
                                    Fecha de fin *
                                </label>
                                <input type="date"
                                       id="fechaFinAtencionInput"
                                       class="form-control"
                                       required>
                            </div>
                        </div>

                        <div class="modal-footer">
                            <button type="button"
                                    class="btn btn-light"
                                    data-bs-dismiss="modal">
                                Cancelar
                            </button>
                            <button type="submit"
                                    id="btnGuardarEstadoAtencion"
                                    class="btn btn-success">
                                Guardar cambios
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;
}

export const mostrarAtencionesClinicas = mostrarConsultasMedicas;

function mostrarMensaje(mensaje, tipo = "success") {
    const contenedor = document.getElementById("mensajeAtenciones");
    if (!contenedor) return;

    contenedor.innerHTML = `
        <div class="alert alert-${tipo} alert-dismissible fade show" role="alert">
            ${escaparHTML(mensaje)}
            <button type="button"
                    class="btn-close"
                    data-bs-dismiss="alert"
                    aria-label="Cerrar"></button>
        </div>
    `;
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
    const contenedor = document.getElementById("avisoAtencionEnCurso");
    atencionEnCursoIgnorada = false;

    if (!contenedor) return;

    if (!mascotaId) {
        contenedor.innerHTML = "";
        return;
    }

    try {
        const atencionesMascota = await apiRequest(
            `/consultas-medicas/mascotas/${encodeURIComponent(mascotaId)}`
        );

        const lista = Array.isArray(atencionesMascota) ? atencionesMascota : [];
        const enCurso = lista.find(item => item.estado === "EN_CURSO");

        if (!enCurso) {
            contenedor.innerHTML = "";
            return;
        }

        const nombreMascota = obtenerNombreMascota(enCurso) ||
            mascotasDisponibles.find(m => String(m.id) === String(mascotaId))?.nombre ||
            "Esta mascota";

        const tipoTexto = formatearTipoAtencion(enCurso.tipoAtencion).toLowerCase();
        const cuandoTexto = formatearFechaRelativaCorta(enCurso.fecha);
        const motivoTexto = enCurso.motivo || "sin motivo especificado";

        contenedor.innerHTML = `
            <div class="alert alert-warning border-warning mb-0" role="alert">
                <div class="fw-semibold mb-1">
                    <i class="bi bi-exclamation-triangle-fill me-1"></i>
                    Atención en curso detectada
                </div>
                <p class="small mb-3">
                    <strong>${escaparHTML(nombreMascota)}</strong> tiene un ${escaparHTML(tipoTexto)} en curso desde ${escaparHTML(cuandoTexto)} (<strong>${escaparHTML(motivoTexto)}</strong>). ¿Querés cargar la evolución de hoy sobre este mismo caso o abrir una atención nueva por otro motivo?
                </p>
                <div class="d-flex flex-wrap gap-2">
                    <button type="button"
                            class="btn btn-sm btn-primary"
                            id="btnCargarEvolucionCasoExistente"
                            data-atencion-id="${escaparHTML(enCurso.id)}"
                            data-mascota-id="${escaparHTML(mascotaId)}">
                        <i class="bi bi-journal-plus me-1"></i>
                        Cargar evolución de hoy
                    </button>
                    <button type="button"
                            class="btn btn-sm btn-outline-dark"
                            id="btnAbrirAtencionNuevaDeTodasFormas">
                        Abrir atención nueva por otro motivo
                    </button>
                </div>
            </div>
        `;

        document.getElementById("btnCargarEvolucionCasoExistente")
            ?.addEventListener("click", async evento => {
                const btn = evento.currentTarget;
                const atencionId = btn.dataset.atencionId;
                const idMasc = btn.dataset.mascotaId;

                bootstrap.Modal
                    .getOrCreateInstance(document.getElementById("modalNuevaAtencion"))
                    .hide();

                const filtroSelect = document.getElementById("filtroMascotaAtencion");
                if (filtroSelect) filtroSelect.value = String(idMasc);

                await cargarAtencionesPorMascota(idMasc);
                await seleccionarAtencion(atencionId);

                document.getElementById("btnAbrirNuevaEvolucion")?.click();
            });

        document.getElementById("btnAbrirAtencionNuevaDeTodasFormas")
            ?.addEventListener("click", () => {
                atencionEnCursoIgnorada = true;
                contenedor.innerHTML = "";
            });
    } catch (error) {
        console.error("No se pudo verificar atenciones en curso:", error);
    }
}

async function cargarMascotasYVeterinarios() {
    const selectFiltro = document.getElementById("filtroMascotaAtencion");
    const selectModalMascota = document.getElementById("atencionMascota");
    const selectModalVet = document.getElementById("atencionVeterinario");
    const selectEvoVet = document.getElementById("evolucionVeterinario");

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
                ${escaparHTML(m.nombre)} (${escaparHTML(m.especie || "—")})${
                    m.nombreClienteCompleto ? ` — ${escaparHTML(m.nombreClienteCompleto)}` : ""
                }
            </option>
        `).join("");

        if (selectFiltro) {
            selectFiltro.innerHTML = `<option value="">Seleccioná una mascota</option>${opcionesMascotas}`;
        }

        if (selectModalMascota) {
            selectModalMascota.innerHTML = `<option value="">Seleccioná una mascota</option>${opcionesMascotas}`;
        }

        const opcionesVets = veterinariosDisponibles.map(v => `
            <option value="${escaparHTML(v.id)}">
                ${escaparHTML(v.nombre)} ${escaparHTML(v.apellido)}
            </option>
        `).join("");

        if (selectModalVet) {
            selectModalVet.innerHTML = `<option value="">Seleccioná un veterinario</option>${opcionesVets}`;
        }

        if (selectEvoVet) {
            selectEvoVet.innerHTML = `<option value="">Seleccioná un veterinario</option>${opcionesVets}`;
        }
    } catch (error) {
        console.error("Error al cargar mascotas/veterinarios:", error);
        mostrarMensaje(`Error al cargar datos iniciales: ${error.message}`, "danger");
    }
}

function obtenerNombreVeterinario(registro) {
    if (registro.nombreVeterinario) return registro.nombreVeterinario;

    const vetId = registro.veterinarioId ?? registro.veterinario?.id;
    const vet = veterinariosDisponibles.find(
        item => String(item.id) === String(vetId)
    );

    if (vet) return `${vet.nombre} ${vet.apellido}`;
    return vetId != null ? `Veterinario #${vetId}` : "—";
}

function obtenerNombreMascota(registro) {
    if (registro.nombreMascota) return registro.nombreMascota;

    const mascotaId = registro.mascotaId ?? registro.mascota?.id;
    const mascota = mascotasDisponibles.find(
        item => String(item.id) === String(mascotaId)
    );

    if (mascota) return mascota.nombre;
    return mascotaId != null ? `Mascota #${mascotaId}` : "—";
}

function renderizarAtenciones() {
    const tabla = document.getElementById("tablaAtenciones");
    if (!tabla) return;

    if (atencionesActuales.length === 0) {
        tabla.innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-secondary py-4">
                    ${
                        mascotaSeleccionadaId
                            ? "Esta mascota todavía no tiene atenciones registradas."
                            : "Seleccioná una mascota o tocá \"Atenciones del mes\"."
                    }
                </td>
            </tr>
        `;
        return;
    }

    tabla.innerHTML = atencionesActuales.map(a => {
        const seleccionada = String(a.id) === String(atencionSeleccionadaId);
        const requiereSeguimiento = esAtencionSeguimiento(a.tipoAtencion);

        return `
            <tr class="${seleccionada ? "table-active" : ""}">
                <td class="text-nowrap">
                    <div class="fw-medium">${formatearFecha(a.fecha)}</div>
                    ${
                        a.fechaFin
                            ? `<small class="text-secondary">Fin: ${formatearFecha(a.fechaFin)}</small>`
                            : ""
                    }
                </td>
                <td class="fw-medium">${escaparHTML(obtenerNombreMascota(a))}</td>
                <td>${badgeTipoAtencion(a.tipoAtencion)}</td>
                <td>
                    <div class="fw-medium">${escaparHTML(a.motivo || "—")}</div>
                    ${
                        a.diagnostico
                            ? `<small class="text-secondary d-block">Dx: ${escaparHTML(a.diagnostico)}</small>`
                            : ""
                    }
                </td>
                <td>${escaparHTML(obtenerNombreVeterinario(a))}</td>
                <td>${badgeEstadoAtencion(a.estado)}</td>
                <td class="text-end text-nowrap">
                    <button type="button"
                            class="btn btn-sm ${requiereSeguimiento ? "btn-primary" : "btn-outline-primary"}"
                            data-accion="ver-evoluciones"
                            data-id="${escaparHTML(a.id)}">
                        <i class="bi bi-journal-medical me-1"></i>
                        ${requiereSeguimiento ? "Evoluciones" : "Detalle / Evol."}
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

function renderizarPanelEvoluciones() {
    const panel = document.getElementById("panelEvolucionesAtencion");
    if (!panel) return;

    const atencion = atencionesActuales.find(
        item => String(item.id) === String(atencionSeleccionadaId)
    );

    if (!atencion) {
        panel.innerHTML = "";
        return;
    }

    const esSeguimiento = esAtencionSeguimiento(atencion.tipoAtencion);
    const estaFinalizada = atencion.estado === "FINALIZADA";

    const constantesHtml = [
        atencion.peso != null ? `<span class="badge bg-light text-dark border">Peso: ${escaparHTML(atencion.peso)} kg</span>` : "",
        atencion.temperatura != null ? `<span class="badge bg-light text-dark border">Temp: ${escaparHTML(atencion.temperatura)} °C</span>` : "",
        atencion.frecuenciaCardiaca != null ? `<span class="badge bg-light text-dark border">FC: ${escaparHTML(atencion.frecuenciaCardiaca)} lpm</span>` : ""
    ].filter(Boolean).join("");

    const filasEvoluciones = evolucionesActuales.length === 0
        ? `
            <tr>
                <td colspan="3" class="text-center text-secondary py-4">
                    ${
                        esSeguimiento
                            ? "Todavía no se registraron evoluciones para este proceso."
                            : "No hay evoluciones cargadas para esta atención."
                    }
                </td>
            </tr>
        `
        : evolucionesActuales.map(ev => {
            const signos = [
                ev.peso != null ? `${ev.peso} kg` : null,
                ev.temperatura != null ? `${ev.temperatura} °C` : null,
                ev.frecuenciaCardiaca != null ? `${ev.frecuenciaCardiaca} lpm` : null
            ].filter(Boolean).join(" · ");

            return `
                <tr>
                    <td class="text-nowrap">${formatearFechaHora(ev.fechaHora)}</td>
                    <td>
                        <div class="fw-medium">${escaparHTML(ev.notasEvolucion || "—")}</div>
                        ${
                            signos
                                ? `<small class="text-secondary">${escaparHTML(signos)}</small>`
                                : ""
                        }
                    </td>
                    <td>${escaparHTML(obtenerNombreVeterinario(ev))}</td>
                </tr>
            `;
        }).join("");

    panel.innerHTML = `
        <div class="content-card">
            <div class="content-card-header d-flex flex-column flex-md-row align-items-start align-items-md-center justify-content-between gap-3">
                <div>
                    <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                        <h2 class="h6 mb-0">
                            ${escaparHTML(formatearTipoAtencion(atencion.tipoAtencion))} — ${escaparHTML(obtenerNombreMascota(atencion))}
                        </h2>
                        ${badgeEstadoAtencion(atencion.estado)}
                    </div>
                    <div class="small text-secondary">
                        Motivo: <strong class="text-dark">${escaparHTML(atencion.motivo || "—")}</strong>
                        ${
                            atencion.detalleProcedimiento
                                ? ` · Procedimiento: <strong class="text-dark">${escaparHTML(atencion.detalleProcedimiento)}</strong>`
                                : ""
                        }
                    </div>
                    ${
                        constantesHtml || atencion.observaciones
                            ? `
                                <div class="d-flex flex-wrap align-items-center gap-2 mt-2">
                                    ${constantesHtml}
                                    ${
                                        atencion.observaciones
                                            ? `<span class="small text-secondary">Obs: ${escaparHTML(atencion.observaciones)}</span>`
                                            : ""
                                    }
                                </div>
                            `
                            : ""
                    }
                </div>

                <div class="d-flex flex-wrap gap-2">
                    ${
                        !estaFinalizada
                            ? `
                                <button type="button"
                                        class="btn btn-sm btn-primary"
                                        id="btnAbrirNuevaEvolucion">
                                    <i class="bi bi-plus-circle me-1"></i>
                                    Nueva evolución
                                </button>
                                <button type="button"
                                        class="btn btn-sm btn-success"
                                        id="btnFinalizarAtencion">
                                    <i class="bi bi-check2-circle me-1"></i>
                                    Dar de alta / Finalizar
                                </button>
                            `
                            : `
                                <button type="button"
                                        class="btn btn-sm btn-outline-secondary"
                                        id="btnReabrirAtencion">
                                    <i class="bi bi-arrow-counterclockwise me-1"></i>
                                    Reabrir / Editar fecha fin
                                </button>
                            `
                    }
                </div>
            </div>

            ${
                esSeguimiento && !estaFinalizada
                    ? `
                        <div class="px-4 py-2 bg-info-subtle text-info-emphasis small border-bottom">
                            <i class="bi bi-info-circle me-1"></i>
                            Este registro es de tipo <strong>${escaparHTML(formatearTipoAtencion(atencion.tipoAtencion))}</strong>: cargá las evoluciones periódicas aquí y, cuando el veterinario dé el alta, marcalo como <strong>Finalizada</strong>.
                        </div>
                    `
                    : ""
            }

            <div class="table-responsive">
                <table class="table table-hover align-middle mb-0">
                    <thead class="table-light">
                        <tr>
                            <th>Fecha y hora</th>
                            <th>Notas de evolución y controles</th>
                            <th>Veterinario</th>
                        </tr>
                    </thead>
                    <tbody id="tablaEvoluciones">
                        ${filasEvoluciones}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    document.getElementById("btnAbrirNuevaEvolucion")
        ?.addEventListener("click", () => {
            document.getElementById("formEvolucion").reset();
            document.getElementById("evolucionFechaHora").value =
                obtenerFechaHoraLocalInput();
            if (atencion.veterinarioId) {
                document.getElementById("evolucionVeterinario").value =
                    String(atencion.veterinarioId);
            }
            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalNuevaEvolucion"))
                .show();
        });

    document.getElementById("btnFinalizarAtencion")
        ?.addEventListener("click", () => {
            document.getElementById("estadoAtencionSelect").value = "FINALIZADA";
            document.getElementById("fechaFinAtencionInput").value =
                atencion.fechaFin || fechaActualLocal();
            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalEstadoAtencion"))
                .show();
        });

    document.getElementById("btnReabrirAtencion")
        ?.addEventListener("click", () => {
            document.getElementById("estadoAtencionSelect").value = "EN_CURSO";
            document.getElementById("fechaFinAtencionInput").value =
                atencion.fechaFin || fechaActualLocal();
            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalEstadoAtencion"))
                .show();
        });
}

async function seleccionarAtencion(atencionId) {
    atencionSeleccionadaId = atencionId;
    evolucionesActuales = [];
    renderizarAtenciones();
    renderizarPanelEvoluciones();

    if (!atencionId) return;

    const tbodyEvo = document.getElementById("tablaEvoluciones");
    if (tbodyEvo) {
        tbodyEvo.innerHTML = `
            <tr>
                <td colspan="3" class="text-center text-secondary py-3">
                    <span class="spinner-border spinner-border-sm me-2"></span>
                    Cargando evoluciones...
                </td>
            </tr>
        `;
    }

    try {
        const datos = await apiRequest(
            `/evolucion/${encodeURIComponent(atencionId)}/evoluciones`
        );
        evolucionesActuales = Array.isArray(datos) ? datos : [];
        renderizarPanelEvoluciones();
    } catch (error) {
        console.error("Error al cargar evoluciones:", error);
        evolucionesActuales = [];
        renderizarPanelEvoluciones();
        mostrarMensaje(`No se pudieron cargar las evoluciones: ${error.message}`, "warning");
    }
}

async function cargarAtencionesPorMascota(mascotaId) {
    mascotaSeleccionadaId = mascotaId || "";
    atencionSeleccionadaId = null;
    evolucionesActuales = [];

    const mascota = mascotasDisponibles.find(
        item => String(item.id) === String(mascotaSeleccionadaId)
    );
    renderizarAlertasClinicasMascota(mascota);
    renderizarPanelEvoluciones();

    const titulo = document.getElementById("tituloListadoAtenciones");
    const subtitulo = document.getElementById("subtituloListadoAtenciones");
    const tabla = document.getElementById("tablaAtenciones");

    if (!mascotaSeleccionadaId) {
        if (titulo) titulo.textContent = "Historial de atenciones";
        if (subtitulo) subtitulo.textContent = "Seleccioná una mascota o consultá las atenciones del mes.";
        atencionesActuales = [];
        renderizarAtenciones();
        return;
    }

    if (titulo) titulo.textContent = `Atenciones de ${mascota?.nombre || "la mascota"}`;
    if (subtitulo) subtitulo.textContent = "Historial clínico completo";

    tabla.innerHTML = `
        <tr>
            <td colspan="7" class="text-center text-secondary py-4">
                <span class="spinner-border spinner-border-sm me-2"></span>
                Cargando atenciones...
            </td>
        </tr>
    `;

    try {
        const datos = await apiRequest(
            `/consultas-medicas/mascotas/${encodeURIComponent(mascotaSeleccionadaId)}`
        );
        atencionesActuales = Array.isArray(datos) ? datos : [];
        renderizarAtenciones();
    } catch (error) {
        console.error("Error al cargar atenciones:", error);
        atencionesActuales = [];
        tabla.innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-danger py-4">
                    ${escaparHTML(error.message)}
                </td>
            </tr>
        `;
    }
}

async function cargarAtencionesMesActual() {
    mascotaSeleccionadaId = "";
    atencionSeleccionadaId = null;
    evolucionesActuales = [];

    const filtroSelect = document.getElementById("filtroMascotaAtencion");
    if (filtroSelect) filtroSelect.value = "";

    renderizarAlertasClinicasMascota(null);
    renderizarPanelEvoluciones();

    const titulo = document.getElementById("tituloListadoAtenciones");
    const subtitulo = document.getElementById("subtituloListadoAtenciones");
    const tabla = document.getElementById("tablaAtenciones");

    if (titulo) titulo.textContent = "Atenciones del mes actual";
    if (subtitulo) subtitulo.textContent = "Listado general del mes en curso";

    tabla.innerHTML = `
        <tr>
            <td colspan="7" class="text-center text-secondary py-4">
                <span class="spinner-border spinner-border-sm me-2"></span>
                Cargando atenciones del mes...
            </td>
        </tr>
    `;

    try {
        const datos = await apiRequest("/consultas-medicas/mesActual");
        atencionesActuales = Array.isArray(datos) ? datos : [];
        renderizarAtenciones();
    } catch (error) {
        console.error("Error al cargar atenciones del mes:", error);
        atencionesActuales = [];
        tabla.innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-danger py-4">
                    ${escaparHTML(error.message)}
                </td>
            </tr>
        `;
    }
}

async function guardarAtencion(evento) {
    evento.preventDefault();

    const hayAvisoActivo = Boolean(
        document.getElementById("btnCargarEvolucionCasoExistente")
    );
    if (hayAvisoActivo && !atencionEnCursoIgnorada) {
        mostrarMensaje(
            "Esta mascota tiene una atención en curso: elegí si vas a cargar una evolución o abrir una atención nueva por otro motivo.",
            "warning"
        );
        return;
    }

    const mascotaId = document.getElementById("atencionMascota").value;
    const veterinarioId = document.getElementById("atencionVeterinario").value;
    const tipoAtencion = document.getElementById("atencionTipo").value;
    const estado = document.getElementById("atencionEstado").value;
    const motivo = document.getElementById("atencionMotivo").value.trim();

    if (!mascotaId || !veterinarioId || !tipoAtencion || !estado || !motivo) {
        mostrarMensaje("Completá los campos obligatorios de la atención.", "warning");
        return;
    }

    const pesoRaw = document.getElementById("atencionPeso").value;
    const tempRaw = document.getElementById("atencionTemperatura").value;
    const fcRaw = document.getElementById("atencionFC").value;
    const diagnostico = document.getElementById("atencionDiagnostico").value.trim();
    const detalleProcedimiento = document.getElementById("atencionDetalleProcedimiento").value.trim();
    const observaciones = document.getElementById("atencionObservaciones").value.trim();
    const fechaFin = document.getElementById("atencionFechaFin").value;

    const payload = {
        motivo,
        peso: pesoRaw !== "" ? Number(pesoRaw) : null,
        temperatura: tempRaw !== "" ? Number(tempRaw) : null,
        frecuenciaCardiaca: fcRaw !== "" ? Number(fcRaw) : null,
        diagnostico: diagnostico || null,
        observaciones: observaciones || null,
        mascotaId: Number(mascotaId),
        veterinarioId: Number(veterinarioId),
        fechaFin: fechaFin || null,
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

        bootstrap.Modal
            .getOrCreateInstance(document.getElementById("modalNuevaAtencion"))
            .hide();

        document.getElementById("formAtencion").reset();
        document.getElementById("avisoAtencionEnCurso").innerHTML = "";
        atencionEnCursoIgnorada = false;
        mostrarMensaje("Atención clínica registrada correctamente.");

        const filtroSelect = document.getElementById("filtroMascotaAtencion");
        if (filtroSelect) filtroSelect.value = String(mascotaId);
        await cargarAtencionesPorMascota(mascotaId);

        if (creada?.id && esAtencionSeguimiento(creada.tipoAtencion)) {
            await seleccionarAtencion(creada.id);
        }
    } catch (error) {
        console.error("Error al guardar atención:", error);
        mostrarMensaje(error.message, "danger");
    } finally {
        boton.disabled = false;
    }
}

async function guardarEvolucion(evento) {
    evento.preventDefault();

    if (!atencionSeleccionadaId) {
        mostrarMensaje("Seleccioná primero una atención clínica.", "warning");
        return;
    }

    const fechaHoraRaw = document.getElementById("evolucionFechaHora").value;
    const veterinarioId = document.getElementById("evolucionVeterinario").value;
    const notasEvolucion = document.getElementById("evolucionNotas").value.trim();

    if (!fechaHoraRaw || !veterinarioId || !notasEvolucion) {
        mostrarMensaje("Completá fecha y hora, veterinario y notas de evolución.", "warning");
        return;
    }

    const pesoRaw = document.getElementById("evolucionPeso").value;
    const tempRaw = document.getElementById("evolucionTemperatura").value;
    const fcRaw = document.getElementById("evolucionFC").value;

    const payload = {
        fechaHora: normalizarLocalDateTime(fechaHoraRaw),
        peso: pesoRaw !== "" ? Number(pesoRaw) : null,
        temperatura: tempRaw !== "" ? Number(tempRaw) : null,
        frecuenciaCardiaca: fcRaw !== "" ? Number(fcRaw) : null,
        notasEvolucion,
        atencionId: Number(atencionSeleccionadaId),
        veterinarioId: Number(veterinarioId)
    };

    const boton = document.getElementById("btnGuardarEvolucion");
    boton.disabled = true;

    try {
        await apiRequest("/evolucion", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        bootstrap.Modal
            .getOrCreateInstance(document.getElementById("modalNuevaEvolucion"))
            .hide();

        document.getElementById("formEvolucion").reset();
        mostrarMensaje("Evolución clínica registrada correctamente.");
        await seleccionarAtencion(atencionSeleccionadaId);
    } catch (error) {
        console.error("Error al guardar evolución:", error);
        mostrarMensaje(error.message, "danger");
    } finally {
        boton.disabled = false;
    }
}

async function guardarEstadoAtencion(evento) {
    evento.preventDefault();

    if (!atencionSeleccionadaId) return;

    const estadoAtencionClinica = document.getElementById("estadoAtencionSelect").value;
    const fechaFin = document.getElementById("fechaFinAtencionInput").value;

    if (!estadoAtencionClinica || !fechaFin) {
        mostrarMensaje("Completá el estado y la fecha de fin.", "warning");
        return;
    }

    const boton = document.getElementById("btnGuardarEstadoAtencion");
    boton.disabled = true;

    try {
        await apiRequest(
            `/consultas-medicas/${encodeURIComponent(atencionSeleccionadaId)}/editar`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    fechaFin,
                    estadoAtencionClinica
                })
            }
        );

        bootstrap.Modal
            .getOrCreateInstance(document.getElementById("modalEstadoAtencion"))
            .hide();

        mostrarMensaje(
            estadoAtencionClinica === "FINALIZADA"
                ? "Atención finalizada y dada de alta correctamente."
                : "Atención actualizada correctamente."
        );

        const idActual = atencionSeleccionadaId;
        if (mascotaSeleccionadaId) {
            await cargarAtencionesPorMascota(mascotaSeleccionadaId);
        } else {
            await cargarAtencionesMesActual();
        }
        await seleccionarAtencion(idActual);
    } catch (error) {
        console.error("Error al actualizar estado de atención:", error);
        mostrarMensaje(error.message, "danger");
    } finally {
        boton.disabled = false;
    }
}

export function inicializarConsultasMedicas() {
    const selectFiltro = document.getElementById("filtroMascotaAtencion");
    const selectModalMascota = document.getElementById("atencionMascota");

    selectFiltro?.addEventListener("change", () => {
        cargarAtencionesPorMascota(selectFiltro.value);
    });

    document.getElementById("btnLimpiarMascotaAtencion")
        ?.addEventListener("click", () => {
            if (selectFiltro) selectFiltro.value = "";
            cargarAtencionesPorMascota("");
        });

    document.getElementById("btnVerMesActual")
        ?.addEventListener("click", () => {
            cargarAtencionesMesActual();
        });

    selectModalMascota?.addEventListener("change", () => {
        verificarAtencionesEnCursoMascota(selectModalMascota.value);
    });

    document.getElementById("btnNuevaAtencion")
        ?.addEventListener("click", () => {
            document.getElementById("formAtencion").reset();
            document.getElementById("atencionEstado").value = "EN_CURSO";
            document.getElementById("avisoAtencionEnCurso").innerHTML = "";
            atencionEnCursoIgnorada = false;

            if (mascotaSeleccionadaId && selectModalMascota) {
                selectModalMascota.value = mascotaSeleccionadaId;
                verificarAtencionesEnCursoMascota(mascotaSeleccionadaId);
            }

            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalNuevaAtencion"))
                .show();
        });

    document.getElementById("tablaAtenciones")
        ?.addEventListener("click", evento => {
            const boton = evento.target.closest('button[data-accion="ver-evoluciones"]');
            if (!boton) return;
            seleccionarAtencion(boton.dataset.id);
        });

    document.getElementById("formAtencion")
        ?.addEventListener("submit", guardarAtencion);

    document.getElementById("formEvolucion")
        ?.addEventListener("submit", guardarEvolucion);

    document.getElementById("formEstadoAtencion")
        ?.addEventListener("submit", guardarEstadoAtencion);

    cargarMascotasYVeterinarios();
}

export const inicializarAtencionesClinicas = inicializarConsultasMedicas;