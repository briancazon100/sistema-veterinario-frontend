import { apiRequest, escaparHTML } from "../api.js";

let usuarioActual = null;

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

// ==========================================
// HELPER REUTILIZABLE: OJITO FIJO / PERSISTENTE
// ==========================================

export function configurarToggleContrasena(inputId, botonId) {
    const input = document.getElementById(inputId);
    const boton = document.getElementById(botonId);
    if (!input || !boton) return;

    const icono = boton.querySelector("i");
    let visible = false;

    const aplicarEstado = () => {
        input.type = visible ? "text" : "password";
        if (icono) {
            icono.className = visible ? "bi bi-eye-slash" : "bi bi-eye";
        }
        const etiqueta = visible ? "Ocultar contraseña" : "Mostrar contraseña";
        boton.setAttribute("aria-pressed", String(visible));
        boton.setAttribute("title", etiqueta);
        boton.setAttribute("aria-label", etiqueta);
    };

    boton.addEventListener("click", evento => {
        evento.preventDefault();
        evento.stopPropagation();
        visible = !visible;
        aplicarEstado();
    });

    // Si el formulario o modal se resetea, volvemos a ocultar la contraseña
    input.form?.addEventListener("reset", () => {
        visible = false;
        aplicarEstado();
    });

    aplicarEstado();
}

// ==========================================
// VISTA PRINCIPAL
// ==========================================

export function mostrarUsuario() {
    return `
        <style>
            #modalCambiarContrasena input[type="password"]::-ms-reveal,
            #modalCambiarContrasena input[type="password"]::-ms-clear,
            #modalCambiarContrasena input[type="password"]::-webkit-credentials-auto-fill-button,
            #modalCambiarContrasena input[type="password"]::-webkit-textfield-decoration-container {
                display: none !important;
            }

            #modalCambiarContrasena .btn-toggle-pass {
                background-color: #ffffff;
                color: #495057;
                border-color: #ced4da;
                transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
            }

            #modalCambiarContrasena .btn-toggle-pass:hover,
            #modalCambiarContrasena .btn-toggle-pass:focus-visible {
                background-color: #e9ecef;
                color: #212529;
                border-color: #adb5bd;
                box-shadow: none;
            }
        </style>

        <div class="page-heading">
            <div>
                <h1>Mi cuenta</h1>
                <p class="page-subtitle">
                    Consultá tu información personal y administrá tu contraseña.
                </p>
            </div>

            <button
                type="button"
                class="btn btn-outline-secondary"
                id="btnVolverUsuario">
                <i class="bi bi-arrow-left me-1"></i>
                Volver
            </button>
        </div>

        <!-- INFORMACIÓN PERSONAL -->
        <div class="content-card mb-4">
            <div class="content-card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                <h2 class="h5 mb-0">
                    <i class="bi bi-person-circle me-2"></i>
                    Información personal
                </h2>

                <button
                    type="button"
                    class="btn btn-outline-primary btn-sm"
                    id="btnAbrirCambiarContrasena"
                    disabled>
                    <i class="bi bi-key me-1"></i>
                    Cambiar contraseña
                </button>
            </div>

            <div class="content-card-body">
                <div id="datosPerfilUsuario">
                    <div class="text-center py-3 text-secondary">
                        <span class="spinner-border spinner-border-sm me-2"></span>
                        Cargando información...
                    </div>
                </div>
            </div>
        </div>

        <!-- USUARIOS ACTIVOS (SOLO ROLE_ADMIN) -->
        <section id="panelUsuariosAdmin" hidden>
            <div class="content-card">
                <div class="content-card-header d-flex justify-content-between align-items-center">
                    <h2 class="h5 mb-0">
                        Usuarios activos
                    </h2>

                    <button
                        type="button"
                        class="btn btn-outline-secondary btn-sm"
                        id="btnActualizarUsuarios">
                        <i class="bi bi-arrow-clockwise me-1"></i>
                        Actualizar
                    </button>
                </div>

                <div class="content-card-body">
                    <div class="table-responsive">
                        <table class="table table-hover align-middle mb-0">
                            <thead class="table-light">
                                <tr>
                                    <th>Usuario</th>
                                    <th>Rol</th>
                                    <th>Estado</th>
                                </tr>
                            </thead>

                            <tbody id="tablaUsuarios">
                                <tr>
                                    <td colspan="3" class="text-center text-secondary py-4">
                                        <span class="spinner-border spinner-border-sm me-2"></span>
                                        Cargando usuarios...
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </section>

        <!-- MODAL CAMBIAR CONTRASEÑA -->
        <div class="modal fade"
             id="modalCambiarContrasena"
             tabindex="-1"
             aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Cambiar contraseña</h5>
                        <button type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Cerrar"></button>
                    </div>

                    <form id="formCambiarContrasena">
                        <div class="modal-body">
                            <div class="mb-3">
                                <label for="contraseñaActualInput" class="form-label">
                                    Contraseña actual *
                                </label>
                                <div class="input-group">
                                    <input type="password"
                                           class="form-control"
                                           id="contraseñaActualInput"
                                           autocomplete="current-password"
                                           required>
                                    <button type="button"
                                            class="btn btn-outline-secondary btn-toggle-pass"
                                            id="btnToggleContraActual"
                                            aria-label="Mostrar contraseña"
                                            title="Mostrar contraseña">
                                        <i class="bi bi-eye"></i>
                                    </button>
                                </div>
                            </div>

                            <div class="mb-3">
                                <label for="contraseñaNuevaInput" class="form-label">
                                    Nueva contraseña *
                                </label>
                                <div class="input-group">
                                    <input type="password"
                                           class="form-control"
                                           id="contraseñaNuevaInput"
                                           autocomplete="new-password"
                                           required>
                                    <button type="button"
                                            class="btn btn-outline-secondary btn-toggle-pass"
                                            id="btnToggleContraNueva"
                                            aria-label="Mostrar contraseña"
                                            title="Mostrar contraseña">
                                        <i class="bi bi-eye"></i>
                                    </button>
                                </div>
                            </div>

                            <div class="mb-1">
                                <label for="confirmarContraseñaInput" class="form-label">
                                    Confirmar nueva contraseña *
                                </label>
                                <div class="input-group">
                                    <input type="password"
                                           class="form-control"
                                           id="confirmarContraseñaInput"
                                           autocomplete="new-password"
                                           required>
                                    <button type="button"
                                            class="btn btn-outline-secondary btn-toggle-pass"
                                            id="btnToggleContraConfirmar"
                                            aria-label="Mostrar contraseña"
                                            title="Mostrar contraseña">
                                        <i class="bi bi-eye"></i>
                                    </button>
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
                                    class="btn btn-primary"
                                    id="btnGuardarContraseña">
                                Guardar contraseña
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;
}


// ==========================================
// INICIALIZACIÓN
// ==========================================

export async function inicializarUsuario(volver) {
    document.getElementById("btnVolverUsuario")
        ?.addEventListener("click", volver);

    document.getElementById("btnActualizarUsuarios")
        ?.addEventListener("click", cargarUsuariosActivos);

    document.getElementById("btnAbrirCambiarContrasena")
        ?.addEventListener("click", () => {
            document.getElementById("formCambiarContrasena")?.reset();
            bootstrap.Modal
                .getOrCreateInstance(document.getElementById("modalCambiarContrasena"))
                .show();
        });

    configurarToggleContrasena("contraseñaActualInput", "btnToggleContraActual");
    configurarToggleContrasena("contraseñaNuevaInput", "btnToggleContraNueva");
    configurarToggleContrasena("confirmarContraseñaInput", "btnToggleContraConfirmar");

    document.getElementById("formCambiarContrasena")
        ?.addEventListener("submit", cambiarContraseña);

    await cargarPerfil();
}


// ==========================================
// HELPERS DE ROL Y MENSAJES
// ==========================================

function obtenerNombreRol(rol) {
    const nombre = typeof rol === "string"
        ? rol
        : rol?.nombre ?? rol?.rol;

    return nombre || "Sin rol";
}

function formatearRol(rol) {
    return obtenerNombreRol(rol).replace(/^ROLE_/, "");
}

function esAdministrador(rol) {
    return obtenerNombreRol(rol).toUpperCase() === "ROLE_ADMIN";
}

function mostrarMensajePerfil(mensaje, tipo = "success", duracionMs = 3500) {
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


// ==========================================
// CARGAR INFORMACIÓN DEL PERFIL
// ==========================================

async function cargarPerfil() {
    const contenedor = document.getElementById("datosPerfilUsuario");
    const panelAdmin = document.getElementById("panelUsuariosAdmin");
    const btnCambiar = document.getElementById("btnAbrirCambiarContrasena");

    usuarioActual = null;
    if (panelAdmin) panelAdmin.hidden = true;
    if (btnCambiar) btnCambiar.disabled = true;

    contenedor.innerHTML = `
        <div class="text-center py-3 text-secondary">
            <span class="spinner-border spinner-border-sm me-2"></span>
            Cargando información...
        </div>
    `;

    try {
        const usuario = await apiRequest("/auth/me");
        usuarioActual = usuario;

        contenedor.innerHTML = `
            <div class="d-flex flex-wrap align-items-center gap-3">
                <div class="user-avatar"
                     style="width:60px;height:60px;font-size:28px;">
                    <i class="bi bi-person-fill"></i>
                </div>

                <div>
                    <h3 class="h5 mb-1">
                        ${escaparHTML(usuario.username)}
                    </h3>

                    <span class="badge ${
                        esAdministrador(usuario.rol)
                            ? "text-bg-primary"
                            : "text-bg-secondary"
                    }">
                        ${escaparHTML(formatearRol(usuario.rol))}
                    </span>
                </div>
            </div>
        `;

        if (btnCambiar && usuario?.id != null) {
            btnCambiar.disabled = false;
        }

        const usernameTopbar = document.getElementById("usuarioUsername");
        const rolTopbar = document.getElementById("usuarioRol");

        if (usernameTopbar) {
            usernameTopbar.textContent = usuario.username;
        }

        if (rolTopbar) {
            rolTopbar.textContent = formatearRol(usuario.rol);
        }

        const esAdmin = esAdministrador(usuario.rol);
        if (panelAdmin) {
            panelAdmin.hidden = !esAdmin;
        }

        if (esAdmin) {
            await cargarUsuariosActivos();
        }
    } catch (error) {
        console.error("Error al cargar el perfil:", error);

        contenedor.innerHTML = `
            <div class="alert alert-danger mb-0">
                ${escaparHTML(error.message || "No se pudo cargar tu perfil.")}
            </div>
        `;
    }
}


// ==========================================
// LISTAR USUARIOS ACTIVOS (SOLO ADMIN)
// ==========================================

async function cargarUsuariosActivos() {
    const tabla = document.getElementById("tablaUsuarios");

    if (!tabla || !usuarioActual || !esAdministrador(usuarioActual.rol)) {
        return;
    }

    tabla.innerHTML = `
        <tr>
            <td colspan="3" class="text-center py-4 text-secondary">
                <span class="spinner-border spinner-border-sm me-2"></span>
                Cargando usuarios...
            </td>
        </tr>
    `;

    try {
        const respuesta = await apiRequest("/auth/listarActivos");

        if (!Array.isArray(respuesta)) {
            throw new Error("La API no devolvió una lista válida de usuarios.");
        }

        const usuarios = respuesta.filter(u => u?.estado !== false);

        if (usuarios.length === 0) {
            tabla.innerHTML = `
                <tr>
                    <td colspan="3" class="text-center text-secondary py-4">
                        No hay usuarios activos.
                    </td>
                </tr>
            `;
            return;
        }

        tabla.innerHTML = usuarios.map(usuario => {
            const esCuentaActual =
                usuarioActual?.id != null &&
                Number(usuario.id) === Number(usuarioActual.id);

            return `
                <tr>
                    <td>
                        <strong>${escaparHTML(usuario.username)}</strong>
                        ${
                            esCuentaActual
                                ? `<span class="badge text-bg-info ms-1">Tu cuenta</span>`
                                : ""
                        }
                    </td>

                    <td>
                        ${escaparHTML(formatearRol(usuario.rol))}
                    </td>

                    <td>
                        <span class="badge text-bg-success">
                            Activo
                        </span>
                    </td>
                </tr>
            `;
        }).join("");
    } catch (error) {
        console.error("Error al listar usuarios:", error);

        tabla.innerHTML = `
            <tr>
                <td colspan="3" class="text-center text-danger py-4">
                    ${escaparHTML(error.message || "No se pudieron cargar los usuarios.")}
                </td>
            </tr>
        `;
    }
}


// ==========================================
// CAMBIAR CONTRASEÑA
// ==========================================

async function cambiarContraseña(evento) {
    evento.preventDefault();

    if (usuarioActual?.id == null) {
        mostrarMensajePerfil(
            "No se pudo identificar tu usuario para cambiar la contraseña.",
            "warning"
        );
        return;
    }

    const contraseñaActual = document.getElementById("contraseñaActualInput").value;
    const contraseñaNueva = document.getElementById("contraseñaNuevaInput").value;
    const confirmarContraseña = document.getElementById("confirmarContraseñaInput").value;

    if (!contraseñaActual.trim() || !contraseñaNueva.trim()) {
        mostrarMensajePerfil(
            "Completá la contraseña actual y la nueva contraseña.",
            "warning"
        );
        return;
    }

    if (contraseñaNueva !== confirmarContraseña) {
        mostrarMensajePerfil(
            "La nueva contraseña y su confirmación no coinciden.",
            "warning"
        );
        return;
    }

    if (contraseñaActual === contraseñaNueva) {
        mostrarMensajePerfil(
            "La nueva contraseña debe ser distinta a la contraseña actual.",
            "warning"
        );
        return;
    }

    const boton = document.getElementById("btnGuardarContraseña");
    boton.disabled = true;

    try {
        await apiRequest(
            `/auth/${encodeURIComponent(usuarioActual.id)}/cambiar-contra`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    contraseñaActual,
                    contraseñaNueva
                })
            }
        );

        bootstrap.Modal
            .getOrCreateInstance(document.getElementById("modalCambiarContrasena"))
            .hide();

        document.getElementById("formCambiarContrasena").reset();
        mostrarMensajePerfil("Contraseña actualizada correctamente.", "success");
    } catch (error) {
        console.error("Error al cambiar contraseña:", error);
        mostrarMensajePerfil(
            error.message || "No se pudo actualizar la contraseña.",
            "danger"
        );
    } finally {
        boton.disabled = false;
    }
}
