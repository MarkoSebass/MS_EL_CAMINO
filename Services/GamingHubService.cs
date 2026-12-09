using Microsoft.EntityFrameworkCore;
using MS_EL_CAMINO.Data;
using MS_EL_CAMINO.DTOs;
using MS_EL_CAMINO.Models;
using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.Services;

/// <summary>
/// Implementación única de las reglas del Gaming Hub (estados, sesiones, ruleta y estadísticas).
/// </summary>
public sealed class GamingHubService : IGamingHubService
{
    private static readonly TimeZoneInfo LimaTimeZone = ResolveLimaTimeZone();

    private readonly ApplicationDbContext _context;

    public GamingHubService(ApplicationDbContext context)
    {
        _context = context;
    }

    // ------------------------------------------------------------------
    // Consultas
    // ------------------------------------------------------------------

    public async Task<GamingHubViewModel> GetDashboardAsync(GamingHubViewer viewer, CancellationToken cancellationToken)
    {
        var juegos = await LoadGamesAsync(viewer.UserId, cancellationToken);
        return BuildDashboard(juegos, viewer);
    }

    public async Task<IReadOnlyList<GamingHubGameViewModel>> GetJuegosAsync(
        int userId,
        string? estado,
        string? estadoColeccion,
        CancellationToken cancellationToken)
    {
        var juegos = await LoadGamesAsync(userId, cancellationToken);
        return juegos
            .Where(g => estado is null || g.EstadoKey == estado)
            .Where(g => estadoColeccion is null || g.EstadoColeccion == estadoColeccion)
            .ToList();
    }

    public async Task<GamingHubGameViewModel?> GetJuegoAsync(int userId, int idJuego, CancellationToken cancellationToken)
    {
        var row = await ProjectRows(_context.Juegos.Where(j => j.IdUsuario == userId && j.IdJuego == idJuego))
            .FirstOrDefaultAsync(cancellationToken);
        return row is null ? null : ToViewModel(row);
    }

    public async Task<GamingHubGameViewModel?> GetJuegoAleatorioPendienteAsync(int userId, CancellationToken cancellationToken)
    {
        var pendientes = (await LoadGamesAsync(userId, cancellationToken))
            .Where(g => g.EstadoColeccion == GamingHubEstados.Coleccion && g.EstadoKey == GamingHubEstados.Pendiente)
            .ToList();

        return pendientes.Count == 0 ? null : pendientes[Random.Shared.Next(pendientes.Count)];
    }

    public async Task<IReadOnlyList<GamingHubCategoriaDto>> GetCategoriasAsync(CancellationToken cancellationToken)
        => await _context.Categorias
            .AsNoTracking()
            .OrderBy(c => c.Nombre)
            .Select(c => new GamingHubCategoriaDto { IdCategoria = c.IdCategoria, Nombre = c.Nombre })
            .ToListAsync(cancellationToken);

    // ------------------------------------------------------------------
    // Escritura
    // ------------------------------------------------------------------

    public async Task<GamingHubOperacion> CrearAsync(int userId, GamingHubJuegoGuardarDto request, CancellationToken cancellationToken)
    {
        if (!await CategoryExistsAsync(request.IdCategoria, cancellationToken))
        {
            return Invalido("La categoría seleccionada no existe.");
        }

        var titulo = request.Titulo.Trim();
        var plataforma = request.Plataforma.Trim();
        var existente = await FindDuplicateAsync(userId, titulo, plataforma, excludeId: null, cancellationToken);
        if (existente is not null)
        {
            return new GamingHubOperacion(
                GamingHubResultado.YaExiste,
                $"«{existente.Titulo}» ya está registrado en {existente.Plataforma}; no se creó un duplicado.",
                existente.IdJuego);
        }

        var juego = new Juego { IdUsuario = userId };
        var error = ApplyEditableFields(juego, request, Today());
        if (error is not null)
        {
            return Invalido(error);
        }

        _context.Juegos.Add(juego);
        await _context.SaveChangesAsync(cancellationToken);

        var destino = juego.EstadoColeccion == GamingHubEstados.Deseado ? "tus próximas aventuras" : "tu biblioteca";
        return new GamingHubOperacion(GamingHubResultado.Creado, $"«{juego.Titulo}» se agregó a {destino}.", juego.IdJuego);
    }

    public async Task<GamingHubOperacion> ActualizarAsync(
        int userId,
        int idJuego,
        GamingHubJuegoGuardarDto request,
        CancellationToken cancellationToken)
    {
        var juego = await FindOwnedAsync(userId, idJuego, cancellationToken);
        if (juego is null)
        {
            return NoEncontrado();
        }

        if (juego.IdCategoria != request.IdCategoria && !await CategoryExistsAsync(request.IdCategoria, cancellationToken))
        {
            return Invalido("La categoría seleccionada no existe.");
        }

        var duplicado = await FindDuplicateAsync(userId, request.Titulo.Trim(), request.Plataforma.Trim(), idJuego, cancellationToken);
        if (duplicado is not null)
        {
            return Invalido($"Ya tienes «{duplicado.Titulo}» registrado en {duplicado.Plataforma}.");
        }

        var error = ApplyEditableFields(juego, request, Today());
        if (error is not null)
        {
            return Invalido(error);
        }

        await _context.SaveChangesAsync(cancellationToken);
        return new GamingHubOperacion(GamingHubResultado.Ok, $"«{juego.Titulo}» se actualizó correctamente.", juego.IdJuego);
    }

    public async Task<GamingHubOperacion> CambiarEstadoAsync(int userId, int idJuego, string estado, CancellationToken cancellationToken)
    {
        var juego = await FindOwnedAsync(userId, idJuego, cancellationToken);
        if (juego is null)
        {
            return NoEncontrado();
        }

        if (IsDesired(juego))
        {
            return Invalido("Este juego está en tus próximas aventuras. Márcalo como adquirido antes de cambiar su estado.");
        }

        var (key, label) = NormalizeStatus(estado);
        if (NormalizeStatus(juego.Estado).Key == key)
        {
            return new GamingHubOperacion(GamingHubResultado.Ok, $"«{juego.Titulo}» ya estaba como {label}.", juego.IdJuego);
        }

        juego.Estado = key;
        ApplyStatusRules(juego, key, Today());
        await _context.SaveChangesAsync(cancellationToken);

        return new GamingHubOperacion(GamingHubResultado.Ok, $"«{juego.Titulo}» ahora está como {label}.", juego.IdJuego);
    }

    public async Task<GamingHubOperacion> MarcarAdquiridoAsync(int userId, int idJuego, CancellationToken cancellationToken)
    {
        var juego = await FindOwnedAsync(userId, idJuego, cancellationToken);
        if (juego is null)
        {
            return NoEncontrado();
        }

        if (!IsDesired(juego))
        {
            return new GamingHubOperacion(GamingHubResultado.Ok, $"«{juego.Titulo}» ya estaba en tu biblioteca.", juego.IdJuego);
        }

        juego.EstadoColeccion = GamingHubEstados.Coleccion;
        juego.Estado = GamingHubEstados.Pendiente;
        juego.FechaCompra ??= Today();
        await _context.SaveChangesAsync(cancellationToken);

        return new GamingHubOperacion(GamingHubResultado.Ok, $"«{juego.Titulo}» pasó a tu biblioteca como pendiente.", juego.IdJuego);
    }

    public async Task<GamingHubOperacion> RegistrarSesionAsync(
        int userId,
        int idJuego,
        GamingHubSesionDto request,
        CancellationToken cancellationToken)
    {
        var juego = await FindOwnedAsync(userId, idJuego, cancellationToken);
        if (juego is null)
        {
            return NoEncontrado();
        }

        if (IsDesired(juego))
        {
            return Invalido("No puedes registrar sesiones de un juego que aún está en tus próximas aventuras.");
        }

        ApplyPlaytime(juego, request.HorasJugadas, request.ProgresoSumar, request.MarcarCompletado, Today());
        await _context.SaveChangesAsync(cancellationToken);

        var mensaje = NormalizeStatus(juego.Estado).Key == GamingHubEstados.Completado
            ? $"Sesión guardada. ¡«{juego.Titulo}» quedó completado!"
            : $"Sesión guardada en «{juego.Titulo}».";
        return new GamingHubOperacion(GamingHubResultado.Ok, mensaje, juego.IdJuego);
    }

    public async Task<GamingHubOperacion> QuickLogAsync(
        int userId,
        int idJuego,
        GamingHubQuickLogDto request,
        CancellationToken cancellationToken)
    {
        if (request.HorasSumar <= 0m && request.ProgresoSumar <= 0)
        {
            return Invalido("Indica horas o avance a sumar.");
        }

        var juego = await FindOwnedAsync(userId, idJuego, cancellationToken);
        if (juego is null)
        {
            return NoEncontrado();
        }

        if (IsDesired(juego))
        {
            return Invalido("No puedes registrar avance de un juego que aún está en tus próximas aventuras.");
        }

        ApplyPlaytime(juego, request.HorasSumar, request.ProgresoSumar, marcarCompletado: false, Today());
        await _context.SaveChangesAsync(cancellationToken);

        return new GamingHubOperacion(GamingHubResultado.Ok, $"Avance registrado en «{juego.Titulo}».", juego.IdJuego);
    }

    public async Task<GamingHubOperacion> EliminarAsync(int userId, int idJuego, CancellationToken cancellationToken)
    {
        var query = _context.Juegos.Where(j => j.IdJuego == idJuego && j.IdUsuario == userId);
        var titulo = await query.Select(j => j.Titulo).FirstOrDefaultAsync(cancellationToken);
        if (titulo is null)
        {
            return NoEncontrado();
        }

        await query.ExecuteDeleteAsync(cancellationToken);
        return new GamingHubOperacion(GamingHubResultado.Ok, $"«{titulo}» se eliminó de tu Gaming Hub.", idJuego);
    }

    // ------------------------------------------------------------------
    // Reglas de negocio
    // ------------------------------------------------------------------

    private static string? ApplyEditableFields(Juego juego, GamingHubJuegoGuardarDto request, DateOnly today)
    {
        var imagenUrl = NormalizeOptional(request.ImagenUrl);
        if (imagenUrl is not null && SafeImageUrl(imagenUrl) is null)
        {
            return "La portada debe ser una URL http(s) o una ruta que empiece con \"/\".";
        }

        var esDeseado = NormalizeCollectionStatus(request.EstadoColeccion) == GamingHubEstados.Deseado;
        if (!esDeseado)
        {
            if (request.FechaInicio > today || request.FechaFin > today)
            {
                return "Las fechas de inicio y fin no pueden estar en el futuro.";
            }

            if (request.FechaInicio.HasValue && request.FechaFin.HasValue && request.FechaFin < request.FechaInicio)
            {
                return "La fecha de fin no puede ser anterior a la fecha de inicio.";
            }
        }

        juego.IdCategoria = request.IdCategoria;
        juego.Titulo = request.Titulo.Trim();
        juego.Plataforma = request.Plataforma.Trim();
        juego.Genero = NormalizeOptional(request.Genero);
        juego.ImagenUrl = imagenUrl;

        if (esDeseado)
        {
            // Un juego deseado todavía no forma parte del recorrido: sin avance ni fechas de juego.
            juego.EstadoColeccion = GamingHubEstados.Deseado;
            juego.Estado = GamingHubEstados.Pendiente;
            juego.Progreso = 0;
            juego.HorasJugadas = 0m;
            juego.CalificacionPersonal = null;
            juego.FechaInicio = null;
            juego.FechaFin = null;
            return null;
        }

        var estado = NormalizeStatus(request.Estado).Key;
        juego.EstadoColeccion = GamingHubEstados.Coleccion;
        juego.Estado = estado;
        juego.Progreso = Math.Clamp(request.Progreso ?? 0, 0, 100);
        juego.HorasJugadas = Math.Round(Math.Max(0m, request.HorasJugadas ?? 0m), 2);
        juego.CalificacionPersonal = request.CalificacionPersonal.HasValue
            ? Math.Round(Math.Clamp(request.CalificacionPersonal.Value, 0m, 10m), 1)
            : null;
        juego.FechaInicio = request.FechaInicio;
        juego.FechaFin = request.FechaFin;
        ApplyStatusRules(juego, estado, today);
        return null;
    }

    /// <summary>
    /// COMPLETADO deja el progreso al 100 % y registra la fecha de fin; JUGANDO registra la fecha de inicio.
    /// </summary>
    private static void ApplyStatusRules(Juego juego, string estadoKey, DateOnly today)
    {
        switch (estadoKey)
        {
            case GamingHubEstados.Completado:
                juego.Progreso = 100;
                juego.FechaFin ??= today;
                if (juego.FechaInicio > juego.FechaFin)
                {
                    juego.FechaInicio = juego.FechaFin;
                }
                break;
            case GamingHubEstados.Jugando:
                juego.FechaInicio ??= today;
                break;
        }
    }

    /// <summary>
    /// Suma tiempo y avance. Un juego pendiente o abandonado pasa a JUGANDO; al llegar al 100 % queda COMPLETADO.
    /// </summary>
    private static void ApplyPlaytime(Juego juego, decimal horas, int progreso, bool marcarCompletado, DateOnly today)
    {
        var estado = NormalizeStatus(juego.Estado).Key;
        if (estado is GamingHubEstados.Pendiente or GamingHubEstados.Abandonado)
        {
            estado = GamingHubEstados.Jugando;
        }

        juego.Estado = estado;
        ApplyStatusRules(juego, estado, today);
        juego.HorasJugadas = Math.Round(Math.Max(0m, (juego.HorasJugadas ?? 0m) + horas), 2);
        juego.Progreso = Math.Clamp((juego.Progreso ?? 0) + progreso, 0, 100);

        if (marcarCompletado || juego.Progreso >= 100)
        {
            juego.Estado = GamingHubEstados.Completado;
            ApplyStatusRules(juego, GamingHubEstados.Completado, today);
        }
    }

    // ------------------------------------------------------------------
    // Dashboard
    // ------------------------------------------------------------------

    private static GamingHubViewModel BuildDashboard(List<GamingHubGameViewModel> juegos, GamingHubViewer viewer)
    {
        var biblioteca = juegos
            .Where(g => g.EstadoColeccion == GamingHubEstados.Coleccion)
            .OrderByDescending(g => g.FechaFin ?? g.FechaInicio ?? g.FechaCompra)
            .ThenBy(g => g.Titulo, StringComparer.CurrentCultureIgnoreCase)
            .ToList();

        var actualmenteJugando = biblioteca
            .Where(g => g.EstadoKey == GamingHubEstados.Jugando)
            .OrderByDescending(g => g.FechaInicio)
            .ThenByDescending(g => g.Progreso)
            .ToList();

        var completados = biblioteca
            .Where(g => g.EstadoKey == GamingHubEstados.Completado)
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

        var proximasAventuras = juegos
            .Where(g => g.EstadoColeccion == GamingHubEstados.Deseado)
            .OrderBy(g => g.Titulo, StringComparer.CurrentCultureIgnoreCase)
            .ToList();

        var horasTotales = biblioteca.Sum(g => g.HorasJugadas);
        var juegoMasLargo = biblioteca
            .Where(g => g.HorasJugadas > 0m)
            .OrderByDescending(g => g.HorasJugadas)
            .FirstOrDefault();

        var resumen = new GamingHubResumenViewModel
        {
            JuegosTotales = biblioteca.Count,
            Completados = completados.Count,
            ActualmenteJugando = actualmenteJugando.Count,
            Pendientes = biblioteca.Count(g => g.EstadoKey == GamingHubEstados.Pendiente),
            Abandonados = biblioteca.Count(g => g.EstadoKey == GamingHubEstados.Abandonado),
            Deseados = proximasAventuras.Count
        };

        var estadisticas = new GamingHubStatsViewModel
        {
            GeneroFavorito = MostFrequent(biblioteca, g => g.Genero),
            PlataformaFavorita = MostFrequent(biblioteca, g => g.Plataforma),
            JuegoMasLargo = juegoMasLargo?.Titulo ?? "Sin datos",
            JuegoMasLargoHoras = juegoMasLargo?.HorasJugadas ?? 0m,
            HorasTotalesJugadas = horasTotales,
            PromedioHorasPorJuego = biblioteca.Count > 0 ? Math.Round(horasTotales / biblioteca.Count, 1) : 0m,
            JuegosCompletados = completados.Count,
            JuegosPendientes = resumen.Pendientes,
            PrimerCompletado = completados
                .Where(g => g.FechaFin.HasValue)
                .OrderBy(g => g.FechaFin)
                .Select(g => g.Titulo)
                .FirstOrDefault() ?? completados.LastOrDefault()?.Titulo
        };

        return new GamingHubViewModel
        {
            EsAdmin = viewer.EsAdmin,
            UsuarioActual = viewer.Usuario,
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

    private static string MostFrequent(IEnumerable<GamingHubGameViewModel> games, Func<GamingHubGameViewModel, string?> selector)
        => games
            .Select(g => new { Game = g, Key = selector(g)?.Trim() })
            .Where(x => !string.IsNullOrWhiteSpace(x.Key))
            .GroupBy(x => x.Key!, StringComparer.CurrentCultureIgnoreCase)
            .OrderByDescending(group => group.Count())
            .ThenByDescending(group => group.Sum(x => x.Game.HorasJugadas))
            .Select(group => group.Key)
            .FirstOrDefault() ?? "Sin datos";

    // ------------------------------------------------------------------
    // Acceso a datos y utilidades
    // ------------------------------------------------------------------

    private async Task<List<GamingHubGameViewModel>> LoadGamesAsync(int userId, CancellationToken cancellationToken)
    {
        var rows = await ProjectRows(_context.Juegos.Where(j => j.IdUsuario == userId))
            .ToListAsync(cancellationToken);
        return rows.Select(ToViewModel).ToList();
    }

    private static IQueryable<JuegoRow> ProjectRows(IQueryable<Juego> query)
        => query
            .AsNoTracking()
            .Select(j => new JuegoRow
            {
                IdJuego = j.IdJuego,
                IdCategoria = j.IdCategoria,
                Categoria = j.Categoria.Nombre,
                Titulo = j.Titulo,
                Plataforma = j.Plataforma,
                Genero = j.Genero,
                Estado = j.Estado,
                EstadoColeccion = j.EstadoColeccion,
                ImagenUrl = j.ImagenUrl,
                Progreso = j.Progreso,
                HorasJugadas = j.HorasJugadas,
                CalificacionPersonal = j.CalificacionPersonal,
                FechaCompra = j.FechaCompra,
                FechaInicio = j.FechaInicio,
                FechaFin = j.FechaFin
            });

    private static GamingHubGameViewModel ToViewModel(JuegoRow row)
    {
        var (estadoKey, estadoLabel) = NormalizeStatus(row.Estado);
        return new GamingHubGameViewModel
        {
            IdJuego = row.IdJuego,
            IdCategoria = row.IdCategoria,
            Categoria = row.Categoria,
            Titulo = row.Titulo,
            Plataforma = row.Plataforma,
            Genero = row.Genero,
            Estado = estadoLabel,
            EstadoKey = estadoKey,
            EstadoColeccion = NormalizeCollectionStatus(row.EstadoColeccion),
            ImagenUrl = SafeImageUrl(row.ImagenUrl),
            Progreso = Math.Clamp(row.Progreso ?? 0, 0, 100),
            HorasJugadas = row.HorasJugadas ?? 0m,
            CalificacionPersonal = row.CalificacionPersonal,
            FechaCompra = row.FechaCompra,
            FechaInicio = row.FechaInicio,
            FechaFin = row.FechaFin
        };
    }

    private Task<Juego?> FindOwnedAsync(int userId, int idJuego, CancellationToken cancellationToken)
        => _context.Juegos.FirstOrDefaultAsync(j => j.IdJuego == idJuego && j.IdUsuario == userId, cancellationToken);

    private Task<bool> CategoryExistsAsync(int idCategoria, CancellationToken cancellationToken)
        => _context.Categorias.AsNoTracking().AnyAsync(c => c.IdCategoria == idCategoria, cancellationToken);

    private Task<Juego?> FindDuplicateAsync(
        int userId,
        string titulo,
        string plataforma,
        int? excludeId,
        CancellationToken cancellationToken)
    {
        var tituloNormalizado = titulo.ToLower();
        var plataformaNormalizada = plataforma.ToLower();
        return _context.Juegos
            .AsNoTracking()
            .Where(j => j.IdUsuario == userId
                && (excludeId == null || j.IdJuego != excludeId)
                && j.Titulo.Trim().ToLower() == tituloNormalizado
                && j.Plataforma.Trim().ToLower() == plataformaNormalizada)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private static bool IsDesired(Juego juego) => NormalizeCollectionStatus(juego.EstadoColeccion) == GamingHubEstados.Deseado;

    private static GamingHubOperacion Invalido(string mensaje) => new(GamingHubResultado.Invalido, mensaje);

    private static GamingHubOperacion NoEncontrado() => new(GamingHubResultado.NoEncontrado, "No se encontró el juego en tu Gaming Hub.");

    public static string NormalizeCollectionStatus(string? status)
        => string.Equals(status?.Trim(), GamingHubEstados.Deseado, StringComparison.OrdinalIgnoreCase)
            ? GamingHubEstados.Deseado
            : GamingHubEstados.Coleccion;

    /// <summary>
    /// Traduce valores históricos guardados en la base (TERMINADO, EN CURSO, PAUSADO...) a los cuatro estados oficiales.
    /// </summary>
    public static (string Key, string Label) NormalizeStatus(string? status)
    {
        var normalized = (status ?? string.Empty).Trim().ToUpperInvariant();
        return normalized switch
        {
            "JUGANDO" or "EN CURSO" or "ACTUALMENTE JUGANDO" => (GamingHubEstados.Jugando, "Jugando"),
            "COMPLETADO" or "COMPLETADA" or "TERMINADO" or "TERMINADA" or "FINALIZADO" or "FINALIZADA"
                => (GamingHubEstados.Completado, "Completado"),
            "ABANDONADO" or "ABANDONADA" or "PAUSADO" or "PAUSADA"
                => (GamingHubEstados.Abandonado, "Abandonado"),
            _ => (GamingHubEstados.Pendiente, "Pendiente")
        };
    }

    private static string? NormalizeOptional(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    /// <summary>
    /// Acepta URLs http(s) absolutas o rutas internas ("/uploads/..."); descarta cualquier otro esquema.
    /// </summary>
    private static string? SafeImageUrl(string? imageUrl)
    {
        if (string.IsNullOrWhiteSpace(imageUrl))
        {
            return null;
        }

        var value = imageUrl.Trim();
        if (value.StartsWith('/') && !value.StartsWith("//", StringComparison.Ordinal))
        {
            return value;
        }

        return Uri.TryCreate(value, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)
            ? uri.ToString()
            : null;
    }

    private static DateOnly Today() => DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, LimaTimeZone));

    private static TimeZoneInfo ResolveLimaTimeZone()
    {
        foreach (var id in new[] { "America/Lima", "SA Pacific Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException)
            {
                // Se intenta el siguiente identificador.
            }
        }

        return TimeZoneInfo.Utc;
    }

    private sealed class JuegoRow
    {
        public int IdJuego { get; init; }
        public int IdCategoria { get; init; }
        public string Categoria { get; init; } = string.Empty;
        public string Titulo { get; init; } = string.Empty;
        public string Plataforma { get; init; } = string.Empty;
        public string? Genero { get; init; }
        public string? Estado { get; init; }
        public string? EstadoColeccion { get; init; }
        public string? ImagenUrl { get; init; }
        public int? Progreso { get; init; }
        public decimal? HorasJugadas { get; init; }
        public decimal? CalificacionPersonal { get; init; }
        public DateOnly? FechaCompra { get; init; }
        public DateOnly? FechaInicio { get; init; }
        public DateOnly? FechaFin { get; init; }
    }
}
