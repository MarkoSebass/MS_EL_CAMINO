using MS_EL_CAMINO.DTOs;

namespace MS_EL_CAMINO.ViewModels;

/// <summary>
/// Valores válidos de estado y ubicación de un juego.
/// </summary>
public static class GamingHubEstados
{
    public const string Pendiente = "PENDIENTE";
    public const string Jugando = "JUGANDO";
    public const string Completado = "COMPLETADO";
    public const string Abandonado = "ABANDONADO";

    public const string Coleccion = "COLECCION";
    public const string Deseado = "DESEADO";
}

/// <summary>
/// Modelo de la página Razor del Gaming Hub.
/// </summary>
public class GamingHubPageViewModel
{
    public GamingHubViewModel Dashboard { get; init; } = new();
    public IReadOnlyList<GamingHubCategoriaDto> Categorias { get; init; } = [];
}

/// <summary>
/// Dashboard completo del Gaming Hub.
/// </summary>
public class GamingHubViewModel
{
    public bool EsAdmin { get; init; }
    public string UsuarioActual { get; init; } = string.Empty;
    public GamingHubResumenViewModel Resumen { get; init; } = new();
    public IReadOnlyList<GamingHubGameViewModel> Biblioteca { get; init; } = [];
    public IReadOnlyList<GamingHubGameViewModel> ActualmenteJugando { get; init; } = [];
    public IReadOnlyList<GamingHubGameViewModel> Completados { get; init; } = [];
    public IReadOnlyList<GamingHubHallOfFameItemViewModel> HallOfFame { get; init; } = [];
    public IReadOnlyList<GamingHubTimelineYearViewModel> Timeline { get; init; } = [];
    public GamingHubStatsViewModel Estadisticas { get; init; } = new();
    public IReadOnlyList<GamingHubGameViewModel> ProximasAventuras { get; init; } = [];
}

public class GamingHubResumenViewModel
{
    public int JuegosTotales { get; init; }
    public int Completados { get; init; }
    public int ActualmenteJugando { get; init; }
    public int Pendientes { get; init; }
    public int Abandonados { get; init; }
    public int Deseados { get; init; }
}

/// <summary>
/// Juego tal como lo muestra el Gaming Hub.
/// </summary>
public class GamingHubGameViewModel
{
    public int IdJuego { get; init; }
    public int IdCategoria { get; init; }
    public string Categoria { get; init; } = string.Empty;
    public string Titulo { get; init; } = string.Empty;
    public string Plataforma { get; init; } = string.Empty;
    public string? Genero { get; init; }

    /// <summary>Etiqueta legible del estado (Pendiente, Jugando...).</summary>
    public string Estado { get; init; } = "Pendiente";

    /// <summary>Clave del estado: PENDIENTE, JUGANDO, COMPLETADO o ABANDONADO.</summary>
    public string EstadoKey { get; init; } = GamingHubEstados.Pendiente;

    /// <summary>COLECCION o DESEADO.</summary>
    public string EstadoColeccion { get; init; } = GamingHubEstados.Coleccion;

    public string? ImagenUrl { get; init; }
    public int Progreso { get; init; }
    public decimal HorasJugadas { get; init; }
    public decimal? CalificacionPersonal { get; init; }
    public DateOnly? FechaCompra { get; init; }
    public DateOnly? FechaInicio { get; init; }
    public DateOnly? FechaFin { get; init; }
}

public class GamingHubHallOfFameItemViewModel
{
    public int Posicion { get; init; }
    public string Medalla { get; init; } = string.Empty;
    public GamingHubGameViewModel Juego { get; init; } = null!;
}

public class GamingHubTimelineYearViewModel
{
    public int? Anio { get; init; }
    public IReadOnlyList<GamingHubGameViewModel> Juegos { get; init; } = [];
}

public class GamingHubStatsViewModel
{
    public string GeneroFavorito { get; init; } = "Sin datos";
    public string PlataformaFavorita { get; init; } = "Sin datos";
    public string JuegoMasLargo { get; init; } = "Sin datos";
    public decimal JuegoMasLargoHoras { get; init; }
    public decimal HorasTotalesJugadas { get; init; }
    public decimal PromedioHorasPorJuego { get; init; }
    public int JuegosCompletados { get; init; }
    public int JuegosPendientes { get; init; }
    public string? PrimerCompletado { get; init; }
}
