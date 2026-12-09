using System.Data.Common;
using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using MS_EL_CAMINO.DTOs;
using MS_EL_CAMINO.Services;
using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.Controllers.Api;

/// <summary>
/// API del Gaming Hub: biblioteca, estados, sesiones de juego, ruleta y próximas aventuras.
/// </summary>
/// <remarks>
/// Todos los endpoints requieren una sesión iniciada y se limitan a los juegos del usuario autenticado.
/// Las operaciones de escritura requieren rol ADMIN y el encabezado X-CSRF-TOKEN,
/// que se obtiene en GET /api/gaming-hub/antiforgery.
/// </remarks>
[ApiController]
[Authorize]
[Route("api/gaming-hub")]
[Produces("application/json")]
public sealed class GamingHubApiController : ControllerBase
{
    private const string AdminRole = "ADMIN";

    private readonly IGamingHubService _gamingHub;
    private readonly IAntiforgery _antiforgery;
    private readonly ILogger<GamingHubApiController> _logger;

    public GamingHubApiController(
        IGamingHubService gamingHub,
        IAntiforgery antiforgery,
        ILogger<GamingHubApiController> logger)
    {
        _gamingHub = gamingHub;
        _antiforgery = antiforgery;
        _logger = logger;
    }

    // ------------------------------------------------------------------
    // Consultas
    // ------------------------------------------------------------------

    /// <summary>
    /// Obtiene el dashboard completo: resumen, biblioteca, actividad actual, completados, Hall of Fame,
    /// timeline, estadísticas y próximas aventuras.
    /// </summary>
    /// <response code="200">Dashboard calculado para el usuario autenticado.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    [HttpGet]
    [ProducesResponseType(typeof(GamingHubViewModel), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<GamingHubViewModel>> GetDashboard(CancellationToken cancellationToken)
    {
        if (!TryGetViewer(out var viewer))
        {
            return Unauthorized();
        }

        return Ok(await _gamingHub.GetDashboardAsync(viewer, cancellationToken));
    }

    /// <summary>
    /// Genera el token antifalsificación para las operaciones de escritura de esta sesión.
    /// </summary>
    /// <response code="200">Token listo para enviar en el encabezado X-CSRF-TOKEN.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    [HttpGet("antiforgery")]
    [ProducesResponseType(typeof(GamingHubAntiforgeryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public ActionResult<GamingHubAntiforgeryDto> GetAntiforgeryToken()
    {
        var tokens = _antiforgery.GetAndStoreTokens(HttpContext);
        return Ok(new GamingHubAntiforgeryDto
        {
            RequestToken = tokens.RequestToken ?? string.Empty,
            HeaderName = "X-CSRF-TOKEN"
        });
    }

    /// <summary>
    /// Lista las categorías disponibles para clasificar los juegos.
    /// </summary>
    /// <response code="200">Categorías ordenadas por nombre.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    [HttpGet("categorias")]
    [ProducesResponseType(typeof(IReadOnlyList<GamingHubCategoriaDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<IReadOnlyList<GamingHubCategoriaDto>>> GetCategorias(CancellationToken cancellationToken)
        => Ok(await _gamingHub.GetCategoriasAsync(cancellationToken));

    /// <summary>
    /// Lista los juegos del usuario, con filtros opcionales.
    /// </summary>
    /// <param name="estado">PENDIENTE, JUGANDO, COMPLETADO o ABANDONADO.</param>
    /// <param name="estadoColeccion">COLECCION (biblioteca) o DESEADO (próximas aventuras).</param>
    /// <param name="cancellationToken">Cancelación de la petición.</param>
    /// <response code="200">Juegos que cumplen los filtros.</response>
    /// <response code="400">Algún filtro no es válido.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    [HttpGet("juegos")]
    [ProducesResponseType(typeof(IReadOnlyList<GamingHubGameViewModel>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<IReadOnlyList<GamingHubGameViewModel>>> GetJuegos(
        [FromQuery] string? estado,
        [FromQuery] string? estadoColeccion,
        CancellationToken cancellationToken)
    {
        if (!TryGetViewer(out var viewer))
        {
            return Unauthorized();
        }

        var estadoFiltro = estado?.Trim().ToUpperInvariant();
        if (estadoFiltro is not null and not (GamingHubEstados.Pendiente or GamingHubEstados.Jugando
            or GamingHubEstados.Completado or GamingHubEstados.Abandonado))
        {
            return BadRequest(Error("estado debe ser PENDIENTE, JUGANDO, COMPLETADO o ABANDONADO."));
        }

        var coleccionFiltro = estadoColeccion?.Trim().ToUpperInvariant();
        if (coleccionFiltro is not null and not (GamingHubEstados.Coleccion or GamingHubEstados.Deseado))
        {
            return BadRequest(Error("estadoColeccion debe ser COLECCION o DESEADO."));
        }

        return Ok(await _gamingHub.GetJuegosAsync(viewer.UserId, estadoFiltro, coleccionFiltro, cancellationToken));
    }

    /// <summary>
    /// Obtiene la ficha de un juego propio.
    /// </summary>
    /// <param name="id">Identificador del juego.</param>
    /// <param name="cancellationToken">Cancelación de la petición.</param>
    /// <response code="200">Juego encontrado.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    /// <response code="404">El juego no existe o no pertenece al usuario.</response>
    [HttpGet("juegos/{id:int}")]
    [ProducesResponseType(typeof(GamingHubGameViewModel), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<GamingHubGameViewModel>> GetJuego(int id, CancellationToken cancellationToken)
    {
        if (!TryGetViewer(out var viewer))
        {
            return Unauthorized();
        }

        var juego = await _gamingHub.GetJuegoAsync(viewer.UserId, id, cancellationToken);
        return juego is null ? NotFound(Error("No se encontró el juego en tu Gaming Hub.")) : Ok(juego);
    }

    /// <summary>
    /// Ruleta Gamer: elige al azar un juego PENDIENTE de la biblioteca.
    /// </summary>
    /// <response code="200">Juego recomendado para hoy.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    /// <response code="404">No hay juegos pendientes en la biblioteca.</response>
    [HttpGet("ruleta")]
    [ProducesResponseType(typeof(GamingHubGameViewModel), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<GamingHubGameViewModel>> GetRuleta(CancellationToken cancellationToken)
    {
        if (!TryGetViewer(out var viewer))
        {
            return Unauthorized();
        }

        var elegido = await _gamingHub.GetJuegoAleatorioPendienteAsync(viewer.UserId, cancellationToken);
        return elegido is null ? NotFound(Error("No tienes juegos pendientes en tu biblioteca.")) : Ok(elegido);
    }

    // ------------------------------------------------------------------
    // Escritura (solo ADMIN + X-CSRF-TOKEN)
    // ------------------------------------------------------------------

    /// <summary>
    /// Registra un juego en la biblioteca (COLECCION) o en las próximas aventuras (DESEADO). Solo ADMIN.
    /// </summary>
    /// <param name="request">Datos del juego.</param>
    /// <param name="csrfToken">Token obtenido en GET /api/gaming-hub/antiforgery.</param>
    /// <param name="cancellationToken">Cancelación de la petición.</param>
    /// <response code="200">El juego ya estaba registrado en esa plataforma; no se creó un duplicado.</response>
    /// <response code="201">Juego registrado.</response>
    /// <response code="400">Datos inválidos, categoría inexistente o token antifalsificación ausente.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    /// <response code="403">El usuario no tiene rol ADMIN.</response>
    [HttpPost("juegos")]
    [Authorize(Roles = AdminRole)]
    [ValidateAntiForgeryToken]
    [Consumes("application/json")]
    [ProducesResponseType(typeof(GamingHubMutationResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(GamingHubMutationResponseDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public Task<ActionResult<GamingHubMutationResponseDto>> CrearJuego(
        [FromBody] GamingHubJuegoGuardarDto request,
        [FromHeader(Name = "X-CSRF-TOKEN")] string? csrfToken,
        CancellationToken cancellationToken)
        => RunMutationAsync(
            userId => _gamingHub.CrearAsync(userId, request, cancellationToken),
            "No se pudo registrar el juego",
            cancellationToken);

    /// <summary>
    /// Edita la ficha completa de un juego: datos, estado, avance, horas, calificación, fechas y portada. Solo ADMIN.
    /// </summary>
    /// <param name="id">Identificador del juego.</param>
    /// <param name="request">Ficha completa del juego.</param>
    /// <param name="csrfToken">Token obtenido en GET /api/gaming-hub/antiforgery.</param>
    /// <param name="cancellationToken">Cancelación de la petición.</param>
    /// <response code="200">Juego actualizado.</response>
    /// <response code="400">Datos inválidos, fechas incoherentes o título duplicado.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    /// <response code="403">El usuario no tiene rol ADMIN.</response>
    /// <response code="404">El juego no existe o no pertenece al usuario.</response>
    [HttpPut("juegos/{id:int}")]
    [Authorize(Roles = AdminRole)]
    [ValidateAntiForgeryToken]
    [Consumes("application/json")]
    [ProducesResponseType(typeof(GamingHubMutationResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status404NotFound)]
    public Task<ActionResult<GamingHubMutationResponseDto>> ActualizarJuego(
        int id,
        [FromBody] GamingHubJuegoGuardarDto request,
        [FromHeader(Name = "X-CSRF-TOKEN")] string? csrfToken,
        CancellationToken cancellationToken)
        => RunMutationAsync(
            userId => _gamingHub.ActualizarAsync(userId, id, request, cancellationToken),
            "No se pudo actualizar el juego",
            cancellationToken);

    /// <summary>
    /// Cambia el estado de un juego. COMPLETADO fija el progreso en 100 % y la fecha de fin; JUGANDO registra la fecha de inicio. Solo ADMIN.
    /// </summary>
    /// <param name="id">Identificador del juego.</param>
    /// <param name="request">Nuevo estado.</param>
    /// <param name="csrfToken">Token obtenido en GET /api/gaming-hub/antiforgery.</param>
    /// <param name="cancellationToken">Cancelación de la petición.</param>
    /// <response code="200">Estado actualizado.</response>
    /// <response code="400">Estado inválido o el juego está en próximas aventuras.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    /// <response code="403">El usuario no tiene rol ADMIN.</response>
    /// <response code="404">El juego no existe o no pertenece al usuario.</response>
    [HttpPatch("juegos/{id:int}/estado")]
    [Authorize(Roles = AdminRole)]
    [ValidateAntiForgeryToken]
    [Consumes("application/json")]
    [ProducesResponseType(typeof(GamingHubMutationResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status404NotFound)]
    public Task<ActionResult<GamingHubMutationResponseDto>> CambiarEstado(
        int id,
        [FromBody] GamingHubCambiarEstadoDto request,
        [FromHeader(Name = "X-CSRF-TOKEN")] string? csrfToken,
        CancellationToken cancellationToken)
        => RunMutationAsync(
            userId => _gamingHub.CambiarEstadoAsync(userId, id, request.Estado, cancellationToken),
            "No se pudo cambiar el estado",
            cancellationToken);

    /// <summary>
    /// Mueve un juego de las próximas aventuras (DESEADO) a la biblioteca como PENDIENTE y registra hoy como fecha de compra. Solo ADMIN.
    /// </summary>
    /// <param name="id">Identificador del juego.</param>
    /// <param name="csrfToken">Token obtenido en GET /api/gaming-hub/antiforgery.</param>
    /// <param name="cancellationToken">Cancelación de la petición.</param>
    /// <response code="200">Juego movido a la biblioteca.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    /// <response code="403">El usuario no tiene rol ADMIN.</response>
    /// <response code="404">El juego no existe o no pertenece al usuario.</response>
    [HttpPost("juegos/{id:int}/adquirido")]
    [Authorize(Roles = AdminRole)]
    [ValidateAntiForgeryToken]
    [ProducesResponseType(typeof(GamingHubMutationResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status404NotFound)]
    public Task<ActionResult<GamingHubMutationResponseDto>> MarcarAdquirido(
        int id,
        [FromHeader(Name = "X-CSRF-TOKEN")] string? csrfToken,
        CancellationToken cancellationToken)
        => RunMutationAsync(
            userId => _gamingHub.MarcarAdquiridoAsync(userId, id, cancellationToken),
            "No se pudo mover el juego a la biblioteca",
            cancellationToken);

    /// <summary>
    /// Guarda una sesión de juego en vivo: suma horas y avance. Un juego pendiente o abandonado pasa a JUGANDO; al 100 % queda COMPLETADO. Solo ADMIN.
    /// </summary>
    /// <param name="id">Identificador del juego.</param>
    /// <param name="request">Horas jugadas, avance y si se completó.</param>
    /// <param name="csrfToken">Token obtenido en GET /api/gaming-hub/antiforgery.</param>
    /// <param name="cancellationToken">Cancelación de la petición.</param>
    /// <response code="200">Sesión registrada.</response>
    /// <response code="400">Datos inválidos o el juego está en próximas aventuras.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    /// <response code="403">El usuario no tiene rol ADMIN.</response>
    /// <response code="404">El juego no existe o no pertenece al usuario.</response>
    [HttpPost("juegos/{id:int}/sesiones")]
    [Authorize(Roles = AdminRole)]
    [ValidateAntiForgeryToken]
    [Consumes("application/json")]
    [ProducesResponseType(typeof(GamingHubMutationResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status404NotFound)]
    public Task<ActionResult<GamingHubMutationResponseDto>> RegistrarSesion(
        int id,
        [FromBody] GamingHubSesionDto request,
        [FromHeader(Name = "X-CSRF-TOKEN")] string? csrfToken,
        CancellationToken cancellationToken)
        => RunMutationAsync(
            userId => _gamingHub.RegistrarSesionAsync(userId, id, request, cancellationToken),
            "No se pudo guardar la sesión",
            cancellationToken);

    /// <summary>
    /// Registro rápido: suma horas o porcentaje de avance a un juego de la biblioteca. Solo ADMIN.
    /// </summary>
    /// <param name="id">Identificador del juego.</param>
    /// <param name="request">Horas y avance a sumar.</param>
    /// <param name="csrfToken">Token obtenido en GET /api/gaming-hub/antiforgery.</param>
    /// <param name="cancellationToken">Cancelación de la petición.</param>
    /// <response code="200">Avance registrado.</response>
    /// <response code="400">No se indicó nada que sumar o el juego está en próximas aventuras.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    /// <response code="403">El usuario no tiene rol ADMIN.</response>
    /// <response code="404">El juego no existe o no pertenece al usuario.</response>
    [HttpPatch("juegos/{id:int}/quick-log")]
    [Authorize(Roles = AdminRole)]
    [ValidateAntiForgeryToken]
    [Consumes("application/json")]
    [ProducesResponseType(typeof(GamingHubMutationResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status404NotFound)]
    public Task<ActionResult<GamingHubMutationResponseDto>> QuickLog(
        int id,
        [FromBody] GamingHubQuickLogDto request,
        [FromHeader(Name = "X-CSRF-TOKEN")] string? csrfToken,
        CancellationToken cancellationToken)
        => RunMutationAsync(
            userId => _gamingHub.QuickLogAsync(userId, id, request, cancellationToken),
            "No se pudo registrar el avance",
            cancellationToken);

    /// <summary>
    /// Elimina definitivamente un juego del Gaming Hub. Solo ADMIN.
    /// </summary>
    /// <param name="id">Identificador del juego.</param>
    /// <param name="csrfToken">Token obtenido en GET /api/gaming-hub/antiforgery.</param>
    /// <param name="cancellationToken">Cancelación de la petición.</param>
    /// <response code="200">Juego eliminado.</response>
    /// <response code="401">No hay una sesión iniciada.</response>
    /// <response code="403">El usuario no tiene rol ADMIN.</response>
    /// <response code="404">El juego no existe o no pertenece al usuario.</response>
    [HttpDelete("juegos/{id:int}")]
    [Authorize(Roles = AdminRole)]
    [ValidateAntiForgeryToken]
    [ProducesResponseType(typeof(GamingHubMutationResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(GamingHubErrorDto), StatusCodes.Status404NotFound)]
    public Task<ActionResult<GamingHubMutationResponseDto>> EliminarJuego(
        int id,
        [FromHeader(Name = "X-CSRF-TOKEN")] string? csrfToken,
        CancellationToken cancellationToken)
        => RunMutationAsync(
            userId => _gamingHub.EliminarAsync(userId, id, cancellationToken),
            "No se pudo eliminar el juego",
            cancellationToken);

    // ------------------------------------------------------------------
    // Utilidades
    // ------------------------------------------------------------------

    private async Task<ActionResult<GamingHubMutationResponseDto>> RunMutationAsync(
        Func<int, Task<GamingHubOperacion>> operation,
        string errorTitle,
        CancellationToken cancellationToken)
    {
        if (!TryGetViewer(out var viewer))
        {
            return Unauthorized();
        }

        GamingHubOperacion resultado;
        try
        {
            resultado = await operation(viewer.UserId);
        }
        catch (Exception exception) when (exception is DbUpdateException or DbException or RetryLimitExceededException)
        {
            _logger.LogError(exception, "Gaming Hub: {Operacion} falló para el usuario {UserId}.", errorTitle, viewer.UserId);
            return Problem(
                statusCode: StatusCodes.Status500InternalServerError,
                title: errorTitle,
                detail: "La base de datos no pudo guardar los cambios. Inténtalo nuevamente.");
        }

        switch (resultado.Resultado)
        {
            case GamingHubResultado.NoEncontrado:
                return NotFound(Error(resultado.Mensaje));
            case GamingHubResultado.Invalido:
                return BadRequest(Error(resultado.Mensaje));
        }

        var dashboard = await _gamingHub.GetDashboardAsync(viewer, cancellationToken);
        var juego = resultado.IdJuego is int idJuego
            ? dashboard.Biblioteca.Concat(dashboard.ProximasAventuras).FirstOrDefault(g => g.IdJuego == idJuego)
            : null;

        var body = new GamingHubMutationResponseDto
        {
            Success = true,
            AlreadyRegistered = resultado.Resultado == GamingHubResultado.YaExiste,
            Message = resultado.Mensaje,
            Juego = juego,
            Dashboard = dashboard
        };

        return resultado.Resultado == GamingHubResultado.Creado
            ? CreatedAtAction(nameof(GetJuego), new { id = resultado.IdJuego }, body)
            : Ok(body);
    }

    private bool TryGetViewer(out GamingHubViewer viewer)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
        {
            viewer = null!;
            return false;
        }

        viewer = new GamingHubViewer(userId, User.Identity?.Name ?? string.Empty, User.IsInRole(AdminRole));
        return true;
    }

    private static GamingHubErrorDto Error(string message) => new() { Success = false, Message = message };
}
