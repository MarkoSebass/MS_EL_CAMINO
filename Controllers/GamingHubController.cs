using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MS_EL_CAMINO.Data;
using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.Controllers;

[Authorize]
[ApiExplorerSettings(IgnoreApi = true)]
public class GamingHubController : Controller
{
    private static readonly HashSet<string> AdminUsernames = new(StringComparer.OrdinalIgnoreCase)
    {
        "MSORIHUELAC",
        "CJSANTILLAN"
    };

    private readonly ApplicationDbContext _context;

    public GamingHubController(ApplicationDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> Index()
    {
        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        var viewModel = await BuildDashboardAsync(userId, HttpContext.RequestAborted);
        return View(viewModel);
    }

    [HttpGet("GamingHub/Data")]
    public async Task<IActionResult> Data()
    {
        if (!TryGetUserId(out var userId))
        {
            return Forbid();
        }

        var viewModel = await BuildDashboardAsync(userId, HttpContext.RequestAborted);
        return Json(viewModel);
    }

    [HttpPost("GamingHub/Editar")]
    public async Task<IActionResult> Editar([FromBody] GamingHubUpdateGameRequest request)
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
            .FirstOrDefaultAsync(j => j.IdJuego == request.IdJuego && j.IdUsuario == userId, HttpContext.RequestAborted);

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

        await _context.SaveChangesAsync(HttpContext.RequestAborted);

        var updated = await BuildDashboardAsync(userId, HttpContext.RequestAborted);
        return Json(updated);
    }

    [HttpPost("GamingHub/Eliminar/{id:int}")]
    public async Task<IActionResult> Eliminar(int id)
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
            .FirstOrDefaultAsync(j => j.IdJuego == id && j.IdUsuario == userId, HttpContext.RequestAborted);

        if (juego is null)
        {
            return NotFound(new { message = "Juego no encontrado." });
        }

        _context.Juegos.Remove(juego);
        await _context.SaveChangesAsync(HttpContext.RequestAborted);

        var updated = await BuildDashboardAsync(userId, HttpContext.RequestAborted);
        return Json(updated);
    }

    private async Task<GamingHubViewModel> BuildDashboardAsync(int userId, CancellationToken cancellationToken)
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

        var biblioteca = rawGames
            .Where(g => g.EstadoColeccion == "COLECCION")
            .ToList();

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
                Medalla = index switch
                {
                    0 => "🥇",
                    1 => "🥈",
                    2 => "🥉",
                    _ => "🏅"
                },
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
                Juegos = group
                    .OrderByDescending(g => g.FechaFin ?? g.FechaInicio)
                    .ToList()
            })
            .ToList();

        var proximasAventuras = rawGames
            .Where(g => g.EstadoColeccion == "DESEADO")
            .OrderBy(g => g.Titulo)
            .ToList();

        var horasTotales = biblioteca.Sum(g => g.HorasJugadas);
        var juegoMasLargo = biblioteca
            .OrderByDescending(g => g.HorasJugadas)
            .FirstOrDefault();

        var generoFavorito = biblioteca
            .Where(g => !string.IsNullOrWhiteSpace(g.Genero))
            .GroupBy(g => g.Genero!.Trim())
            .OrderByDescending(group => group.Count())
            .ThenByDescending(group => group.Sum(x => x.HorasJugadas))
            .Select(group => group.Key)
            .FirstOrDefault() ?? "Sin datos";

        var plataformaFavorita = biblioteca
            .Where(g => !string.IsNullOrWhiteSpace(g.Plataforma))
            .GroupBy(g => g.Plataforma.Trim())
            .OrderByDescending(group => group.Count())
            .ThenByDescending(group => group.Sum(x => x.HorasJugadas))
            .Select(group => group.Key)
            .FirstOrDefault() ?? "Sin datos";

        var resumen = new GamingHubResumenViewModel
        {
            JuegosTotales = biblioteca.Count,
            Completados = completados.Count,
            ActualmenteJugando = actualmenteJugando.Count,
            Pendientes = biblioteca.Count(g => g.EstadoKey == "PENDIENTE")
        };

        var estadisticas = new GamingHubStatsViewModel
        {
            GeneroFavorito = generoFavorito,
            PlataformaFavorita = plataformaFavorita,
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
    {
        var normalized = (status ?? string.Empty).Trim().ToUpperInvariant();
        return normalized == "DESEADO" ? "DESEADO" : "COLECCION";
    }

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
            "PENDIENTE" or "POR JUGAR" or "EN ESPERA"
                => ("PENDIENTE", "Pendiente"),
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
