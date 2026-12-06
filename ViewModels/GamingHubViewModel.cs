namespace MS_EL_CAMINO.ViewModels;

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

    // Compatibilidad con la vista Razor existente
    public IReadOnlyList<GamingHubGameViewModel> Juegos => Biblioteca;
    public int TotalJuegos => Resumen.JuegosTotales;
    public int TotalCompletados => Resumen.Completados;
    public int TotalJugando => Resumen.ActualmenteJugando;
    public int TotalPendientes => Resumen.Pendientes;
    public GamingHubGameViewModel? JuegoActual => ActualmenteJugando.FirstOrDefault();
}

public class GamingHubResumenViewModel
{
    public int JuegosTotales { get; init; }
    public int Completados { get; init; }
    public int ActualmenteJugando { get; init; }
    public int Pendientes { get; init; }
}

public class GamingHubGameViewModel
{
    public int IdJuego { get; init; }
    public string Titulo { get; init; } = string.Empty;
    public string Plataforma { get; init; } = string.Empty;
    public string? Genero { get; init; }
    public string Estado { get; set; } = "Pendiente";
    public string EstadoKey { get; set; } = "PENDIENTE";
    public string EstadoColeccion { get; set; } = "COLECCION";
    public string? ImagenUrl { get; set; }
    public int Progreso { get; init; }
    public decimal HorasJugadas { get; init; }
    public decimal? CalificacionPersonal { get; init; }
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
}

public class GamingHubUpdateGameRequest
{
    public int IdJuego { get; set; }
    public string Estado { get; set; } = "PENDIENTE";
    public int? Progreso { get; set; }
    public decimal? HorasJugadas { get; set; }
    public decimal? CalificacionPersonal { get; set; }
    public DateOnly? FechaInicio { get; set; }
    public DateOnly? FechaFin { get; set; }
    public string? ImagenUrl { get; set; }
}

public class GamingHubCreateGameRequest
{
    public int IdCategoria { get; set; } = 1;
    public string Titulo { get; set; } = string.Empty;
    public string Plataforma { get; set; } = string.Empty;
    public string? Genero { get; set; }
    public string EstadoColeccion { get; set; } = "COLECCION";
    public string Estado { get; set; } = "PENDIENTE";
    public int? Progreso { get; set; }
    public decimal? HorasJugadas { get; set; }
    public decimal? CalificacionPersonal { get; set; }
    public DateOnly? FechaInicio { get; set; }
    public DateOnly? FechaFin { get; set; }
    public string? ImagenUrl { get; set; }
}

public class GamingHubQuickLogRequest
{
    public decimal HorasSumar { get; set; }
    public int ProgresoSumar { get; set; }
}

public class GamingHubSessionLogRequest
{
    public decimal HorasJugadas { get; set; }
    public int ProgresoSumar { get; set; }
    public bool MarcarCompletado { get; set; }
}
