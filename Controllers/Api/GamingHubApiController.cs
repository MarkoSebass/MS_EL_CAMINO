using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MS_EL_CAMINO.Data;
using MS_EL_CAMINO.Models;
using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.Controllers.Api;

[ApiController]
[Authorize]
[Tags("GAMING HUB")]
[Route("api/gaming-hub")]
[Produces("application/json")]
public class GamingHubApiController : ControllerBase
{
    private static readonly HashSet<string> AdminUsernames = new(StringComparer.OrdinalIgnoreCase)
    {
        "MSORIHUELAC",
        "CJSANTILLAN"
    };

    private readonly ApplicationDbContext _context;

    public GamingHubApiController(ApplicationDbContext context)
    {
        _context = context;
    }

    /// <summary>
    /// Obtiene el dashboard completo del Gaming Hub (resumen, biblioteca, jugando, completados, Hall of Fame, timeline, estadísticas y deseos).
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(GamingHubViewModel), StatusCodes.Status200OK)]
    public async Task<ActionResult<GamingHubViewModel>> GetDashboard(CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        var juegos = await LoadGamesAsync(userId, cancellationToken);
        return Ok(BuildViewModel(juegos));
    }

    /// <summary>
    /// Ruleta Gamer: selecciona aleatoriamente un juego pendiente de la colección para recomendar qué jugar hoy.
    /// </summary>
    [HttpGet("ruleta")]
    [ProducesResponseType(typeof(GamingHubGameViewModel), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<GamingHubGameViewModel>> RuletaPendiente(CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        var juegos = await LoadGamesAsync(userId, cancellationToken);
        var pendientes = juegos
            .Where(g => g.EstadoColeccion == "COLECCION" && g.EstadoKey == "PENDIENTE")
            .ToList();

        if (pendientes.Count == 0)
        {
            return NotFound(new { message = "No tienes juegos pendientes en tu colección." });
        }

        var elegido = pendientes[Random.Shared.Next(pendientes.Count)];
        return Ok(elegido);
    }

    /// <summary>
    /// Registra un nuevo videojuego en la historia gamer del usuario (solo Admin: MSORIHUELAC, CJSANTILLAN).
    /// </summary>
    [HttpPost("registrar")]
    [ProducesResponseType(typeof(GamingHubViewModel), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<GamingHubViewModel>> Registrar(
        [FromBody] GamingHubCreateGameRequest request,
        CancellationToken cancellationToken)
    {
        if (!IsAdmin())
        {
            return Forbid();
        }

        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        if (string.IsNullOrWhiteSpace(request.Titulo) || string.IsNullOrWhiteSpace(request.Plataforma))
        {
            return BadRequest(new { message = "El título y la plataforma son obligatorios." });
        }

        var (estadoKey, _) = NormalizeStatus(request.Estado);
        var nuevoJuego = new Juego
        {
            IdUsuario = userId,
            IdCategoria = request.IdCategoria > 0 ? request.IdCategoria : 1,
            Titulo = request.Titulo.Trim(),
            Plataforma = request.Plataforma.Trim(),
            Genero = string.IsNullOrWhiteSpace(request.Genero) ? null : request.Genero.Trim(),
            EstadoColeccion = NormalizeCollectionStatus(request.EstadoColeccion),
            Estado = estadoKey,
            Progreso = request.Progreso.HasValue ? Math.Clamp(request.Progreso.Value, 0, 100) : 0,
            HorasJugadas = request.HorasJugadas.HasValue ? Math.Max(0m, request.HorasJugadas.Value) : 0m,
            CalificacionPersonal = request.CalificacionPersonal.HasValue
                ? Math.Clamp(request.CalificacionPersonal.Value, 0m, 10m)
                : null,
            FechaInicio = request.FechaInicio,
            FechaFin = request.FechaFin,
            ImagenUrl = SafeImageUrl(request.ImagenUrl)
        };

        _context.Juegos.Add(nuevoJuego);
        await _context.SaveChangesAsync(cancellationToken);

        var juegos = await LoadGamesAsync(userId, cancellationToken);
        return CreatedAtAction(nameof(GetDashboard), BuildViewModel(juegos));
    }

    /// <summary>
    /// Edita los datos de progreso, estado, horas, calificación, fechas o portada de un juego (solo Admin).
    /// </summary>
    [HttpPut("editar/{id:int}")]
    [ProducesResponseType(typeof(GamingHubViewModel), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<GamingHubViewModel>> Editar(
        int id,
        [FromBody] GamingHubUpdateGameRequest request,
        CancellationToken cancellationToken)
    {
        if (!IsAdmin())
        {
            return Forbid();
        }

        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        var juego = await _context.Juegos
            .FirstOrDefaultAsync(j => j.IdJuego == id && j.IdUsuario == userId, cancellationToken);

        if (juego is null)
        {
            return NotFound(new { message = "Juego no encontrado." });
        }

        var (estadoKey, _) = NormalizeStatus(request.Estado);
        juego.Estado = estadoKey;
        juego.Progreso = request.Progreso.HasValue ? Math.Clamp(request.Progreso.Value, 0, 100) : null;
        juego.HorasJugadas = request.HorasJugadas.HasValue ? Math.Max(0m, request.HorasJugadas.Value) : null;
        juego.CalificacionPersonal = request.CalificacionPersonal.HasValue
            ? Math.Clamp(request.CalificacionPersonal.Value, 0m, 10m)
            : null;
        juego.FechaInicio = request.FechaInicio;
        juego.FechaFin = request.FechaFin;
        juego.ImagenUrl = SafeImageUrl(request.ImagenUrl);

        await _context.SaveChangesAsync(cancellationToken);

        var juegos = await LoadGamesAsync(userId, cancellationToken);
        return Ok(BuildViewModel(juegos));
    }

    /// <summary>
    /// Modo Sesión en Vivo: registra el tiempo y avance de una sesión de juego, activando el estado JUGANDO si estaba pendiente (solo Admin).
    /// </summary>
    [HttpPost("sesion/{id:int}")]
    [ProducesResponseType(typeof(GamingHubViewModel), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<GamingHubViewModel>> RegistrarSesion(
        int id,
        [FromBody] GamingHubSessionLogRequest request,
        CancellationToken cancellationToken)
    {
        if (!IsAdmin())
        {
            return Forbid();
        }

        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        if (request.HorasJugadas < 0m)
        {
            return BadRequest(new { message = "Las horas jugadas no pueden ser negativas." });
        }

        var juego = await _context.Juegos
            .FirstOrDefaultAsync(j => j.IdJuego == id && j.IdUsuario == userId, cancellationToken);

        if (juego is null)
        {
            return NotFound(new { message = "Juego no encontrado." });
        }

        if (string.Equals(juego.Estado, "PENDIENTE", StringComparison.OrdinalIgnoreCase))
        {
            juego.Estado = "JUGANDO";
            juego.FechaInicio ??= DateOnly.FromDateTime(DateTime.Today);
        }

        juego.HorasJugadas = Math.Max(0m, (juego.HorasJugadas ?? 0m) + request.HorasJugadas);
        juego.Progreso = Math.Clamp((juego.Progreso ?? 0) + request.ProgresoSumar, 0, 100);

        if (request.MarcarCompletado || juego.Progreso == 100)
        {
            juego.Estado = "COMPLETADO";
            juego.Progreso = 100;
            juego.FechaFin ??= DateOnly.FromDateTime(DateTime.Today);
        }

        await _context.SaveChangesAsync(cancellationToken);

        var juegos = await LoadGamesAsync(userId, cancellationToken);
        return Ok(BuildViewModel(juegos));
    }

    /// <summary>
    /// Quick-Log: suma rápidamente horas jugadas o porcentaje de progreso a un juego activo (solo Admin).
    /// </summary>
    [HttpPatch("quick-log/{id:int}")]
    [ProducesResponseType(typeof(GamingHubViewModel), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<GamingHubViewModel>> QuickLog(
        int id,
        [FromBody] GamingHubQuickLogRequest request,
        CancellationToken cancellationToken)
    {
        if (!IsAdmin())
        {
            return Forbid();
        }

        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        var juego = await _context.Juegos
            .FirstOrDefaultAsync(j => j.IdJuego == id && j.IdUsuario == userId, cancellationToken);

        if (juego is null)
        {
            return NotFound(new { message = "Juego no encontrado." });
        }

        juego.HorasJugadas = Math.Max(0m, (juego.HorasJugadas ?? 0m) + request.HorasSumar);
        juego.Progreso = Math.Clamp((juego.Progreso ?? 0) + request.ProgresoSumar, 0, 100);

        if (juego.Progreso == 100 && !string.Equals(juego.Estado, "COMPLETADO", StringComparison.OrdinalIgnoreCase))
        {
            juego.Estado = "COMPLETADO";
            juego.FechaFin ??= DateOnly.FromDateTime(DateTime.Today);
        }

        await _context.SaveChangesAsync(cancellationToken);

        var juegos = await LoadGamesAsync(userId, cancellationToken);
        return Ok(BuildViewModel(juegos));
    }

    /// <summary>
    /// Elimina un juego del Gaming Hub (solo Admin).
    /// </summary>
    [HttpDelete("eliminar/{id:int}")]
    [ProducesResponseType(typeof(GamingHubViewModel), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<GamingHubViewModel>> Eliminar(int id, CancellationToken cancellationToken)
    {
        if (!IsAdmin())
        {
            return Forbid();
        }

        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        var juego = await _context.Juegos
            .FirstOrDefaultAsync(j => j.IdJuego == id && j.IdUsuario == userId, cancellationToken);

        if (juego is null)
        {
            return NotFound(new { message = "Juego no encontrado." });
        }

        _context.Juegos.Remove(juego);
        await _context.SaveChangesAsync(cancellationToken);

        var juegos = await LoadGamesAsync(userId, cancellationToken);
        return Ok(BuildViewModel(juegos));
    }

    private async Task<List<GamingHubGameViewModel>> LoadGamesAsync(int userId, CancellationToken cancellationToken)
    {
        var rawGames = await _context.Juegos
            .AsNoTracking()
            .Where(j => j.IdUsuario == userId)
            .OrderByDescending(j => j.FechaInicio ?? j.FechaFin ?? j.FechaCompra)
            .ThenBy(j => j.Titulo)
            .Select(j => new GamingHubGameViewModel
            {
                IdJuego = j.IdJuego,
                Titulo = j.Titulo,
                Plataforma = j.Plataforma,
                Genero = j.Genero,
                Estado = j.Estado ?? "PENDIENTE",
                EstadoColeccion = NormalizeCollectionStatus(j.EstadoColeccion),
                ImagenUrl = j.ImagenUrl,
                Progreso = Math.Clamp(j.Progreso ?? 0, 0, 100),
                HorasJugadas = j.HorasJugadas ?? 0m,
                CalificacionPersonal = j.CalificacionPersonal,
                FechaInicio = j.FechaInicio,
                FechaFin = j.FechaFin
            })
            .ToListAsync(cancellationToken);

        foreach (var game in rawGames)
        {
            (game.EstadoKey, game.Estado) = NormalizeStatus(game.Estado);
            game.ImagenUrl = SafeImageUrl(game.ImagenUrl);
        }

        return rawGames;
    }

    private GamingHubViewModel BuildViewModel(List<GamingHubGameViewModel> rawGames)
    {
        var biblioteca = rawGames.Where(g => g.EstadoColeccion == "COLECCION").ToList();
        var actualmenteJugando = biblioteca
            .Where(g => g.EstadoKey == "JUGANDO")
            .OrderByDescending(g => g.FechaInicio)
            .ThenByDescending(g => g.Progreso)
            .ToList();
        var completados = biblioteca
            .Where(g => g.EstadoKey == "COMPLETADO")
            .OrderByDescending(g => g.FechaFin ?? g.FechaInicio)
            .ThenByDescending(g => g.CalificacionPersonal ?? 0m)
            .ToList();
        var hallOfFame = biblioteca
            .Where(g => g.CalificacionPersonal.HasValue)
            .OrderByDescending(g => g.CalificacionPersonal)
            .ThenByDescending(g => g.HorasJugadas)
            .Take(5)
            .Select((g, index) => new GamingHubHallOfFameItemViewModel
            {
                Posicion = index + 1,
                Medalla = index switch { 0 => "🥇", 1 => "🥈", 2 => "🥉", _ => "🏅" },
                Juego = g
            })
            .ToList();
        var timeline = biblioteca
            .Where(g => g.FechaInicio.HasValue || g.FechaFin.HasValue)
            .GroupBy(g => (g.FechaFin ?? g.FechaInicio)!.Value.Year)
            .OrderByDescending(group => group.Key)
            .Select(group => new GamingHubTimelineYearViewModel
            {
                Anio = group.Key,
                Juegos = group.OrderByDescending(g => g.FechaFin ?? g.FechaInicio).ToList()
            })
            .ToList();
        var proximasAventuras = rawGames
            .Where(g => g.EstadoColeccion == "DESEADO")
            .OrderBy(g => g.Titulo)
            .ToList();

        var horasTotales = biblioteca.Sum(g => g.HorasJugadas);
        var juegoMasLargo = biblioteca.OrderByDescending(g => g.HorasJugadas).FirstOrDefault();

        var resumen = new GamingHubResumenViewModel
        {
            JuegosTotales = biblioteca.Count,
            Completados = completados.Count,
            ActualmenteJugando = actualmenteJugando.Count,
            Pendientes = biblioteca.Count(g => g.EstadoKey == "PENDIENTE")
        };

        var estadisticas = new GamingHubStatsViewModel
        {
            GeneroFavorito = biblioteca
                .Where(g => !string.IsNullOrWhiteSpace(g.Genero))
                .GroupBy(g => g.Genero!.Trim())
                .OrderByDescending(group => group.Count())
                .ThenByDescending(group => group.Sum(x => x.HorasJugadas))
                .Select(group => group.Key)
                .FirstOrDefault() ?? "Sin datos",
            PlataformaFavorita = biblioteca
                .Where(g => !string.IsNullOrWhiteSpace(g.Plataforma))
                .GroupBy(g => g.Plataforma.Trim())
                .OrderByDescending(group => group.Count())
                .ThenByDescending(group => group.Sum(x => x.HorasJugadas))
                .Select(group => group.Key)
                .FirstOrDefault() ?? "Sin datos",
            JuegoMasLargo = juegoMasLargo?.Titulo ?? "Sin datos",
            JuegoMasLargoHoras = juegoMasLargo?.HorasJugadas ?? 0m,
            HorasTotalesJugadas = horasTotales,
            PromedioHorasPorJuego = biblioteca.Count > 0 ? Math.Round(horasTotales / biblioteca.Count, 1) : 0m,
            JuegosCompletados = completados.Count,
            JuegosPendientes = resumen.Pendientes
        };

        return new GamingHubViewModel
        {
            EsAdmin = IsAdmin(),
            UsuarioActual = GetCurrentUsername(),
            Resumen = resumen,
            Biblioteca = biblioteca,
            ActualmenteJugando = actualmenteJugando,
            Completados = completados,
            HallOfFame = hallOfFame,
            Timeline = timeline,
            Estadisticas = estadisticas,
            ProximasAventuras = proximasAventuras
        };
    }

    private bool TryGetUserId(out int userId)
        => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out userId);

    private string GetCurrentUsername()
        => User.Identity?.Name ?? User.FindFirstValue(ClaimTypes.Name) ?? string.Empty;

    private bool IsAdmin()
        => AdminUsernames.Contains(GetCurrentUsername());

    private static string NormalizeCollectionStatus(string? status)
        => string.Equals(status?.Trim(), "DESEADO", StringComparison.OrdinalIgnoreCase) ? "DESEADO" : "COLECCION";

    private static (string Key, string Label) NormalizeStatus(string? status)
    {
        var normalized = (status ?? string.Empty).Trim().ToUpperInvariant();
        return normalized switch
        {
            "JUGANDO" or "EN CURSO" or "ACTUALMENTE JUGANDO" => ("JUGANDO", "Jugando"),
            "COMPLETADO" or "COMPLETADA" or "TERMINADO" or "TERMINADA" or "FINALIZADO" or "FINALIZADA"
                => ("COMPLETADO", "Completado"),
            "ABANDONADO" or "ABANDONADA" or "PAUSADO" or "PAUSADA"
                => ("ABANDONADO", "Abandonado"),
            _ => ("PENDIENTE", "Pendiente")
        };
    }

    private static string? SafeImageUrl(string? imageUrl)
    {
        if (!Uri.TryCreate(imageUrl, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
        {
            return null;
        }

        return uri.ToString();
    }
}
