using System.ComponentModel.DataAnnotations;
using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.DTOs;

/// <summary>
/// Datos de la partida de un juego: lo que solo gestiona el Gaming Hub.
/// La ficha del juego (título, plataforma, categoría, portada) se edita en el catálogo.
/// </summary>
public sealed class GamingHubPartidaDto
{
    /// <summary>PENDIENTE, JUGANDO, COMPLETADO o ABANDONADO.</summary>
    [Required(ErrorMessage = "El estado es obligatorio.")]
    [RegularExpression("^(PENDIENTE|JUGANDO|COMPLETADO|ABANDONADO)$", ErrorMessage = "El estado no es válido.")]
    public string Estado { get; set; } = GamingHubEstados.Pendiente;

    /// <summary>Porcentaje de avance (0 a 100). COMPLETADO lo fija en 100.</summary>
    [Range(0, 100, ErrorMessage = "El progreso debe estar entre 0 y 100.")]
    public int? Progreso { get; set; }

    /// <summary>Horas jugadas acumuladas.</summary>
    [Range(typeof(decimal), "0", "100000", ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true,
        ErrorMessage = "Las horas jugadas no pueden ser negativas.")]
    public decimal? HorasJugadas { get; set; }

    /// <summary>Calificación personal de 0 a 10.</summary>
    [Range(typeof(decimal), "0", "10", ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true,
        ErrorMessage = "La calificación debe estar entre 0 y 10.")]
    public decimal? CalificacionPersonal { get; set; }

    /// <summary>Fecha en que empezaste a jugarlo (yyyy-MM-dd).</summary>
    public DateOnly? FechaInicio { get; set; }

    /// <summary>Fecha en que lo terminaste (yyyy-MM-dd). No puede ser anterior a la fecha de inicio.</summary>
    public DateOnly? FechaFin { get; set; }
}

/// <summary>
/// Cambio rápido de estado de un juego.
/// </summary>
public sealed class GamingHubCambiarEstadoDto
{
    /// <summary>PENDIENTE, JUGANDO, COMPLETADO o ABANDONADO.</summary>
    [Required(ErrorMessage = "El estado es obligatorio.")]
    [RegularExpression("^(PENDIENTE|JUGANDO|COMPLETADO|ABANDONADO)$", ErrorMessage = "El estado no es válido.")]
    public string Estado { get; set; } = GamingHubEstados.Pendiente;
}

/// <summary>
/// Resumen de una sesión de juego en vivo.
/// </summary>
public sealed class GamingHubSesionDto
{
    /// <summary>Horas jugadas en la sesión (0.1 a 24).</summary>
    [Range(typeof(decimal), "0.1", "24", ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true,
        ErrorMessage = "La sesión debe durar entre 0.1 y 24 horas.")]
    public decimal HorasJugadas { get; set; }

    /// <summary>Porcentaje de avance a sumar (0 a 100).</summary>
    [Range(0, 100, ErrorMessage = "El avance debe estar entre 0 y 100.")]
    public int ProgresoSumar { get; set; }

    /// <summary>Marca el juego como COMPLETADO al guardar la sesión.</summary>
    public bool MarcarCompletado { get; set; }
}

/// <summary>
/// Registro rápido de horas o avance.
/// </summary>
public sealed class GamingHubQuickLogDto
{
    /// <summary>Horas a sumar (0 a 24).</summary>
    [Range(typeof(decimal), "0", "24", ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true,
        ErrorMessage = "Las horas a sumar deben estar entre 0 y 24.")]
    public decimal HorasSumar { get; set; }

    /// <summary>Porcentaje de avance a sumar (0 a 100).</summary>
    [Range(0, 100, ErrorMessage = "El avance a sumar debe estar entre 0 y 100.")]
    public int ProgresoSumar { get; set; }
}

/// <summary>
/// Respuesta de toda operación de escritura del Gaming Hub.
/// </summary>
public sealed class GamingHubMutationResponseDto
{
    public bool Success { get; init; } = true;

    public string Message { get; init; } = string.Empty;

    /// <summary>Juego afectado (null al eliminar).</summary>
    public GamingHubGameViewModel? Juego { get; init; }

    /// <summary>Dashboard recalculado tras la operación.</summary>
    public GamingHubViewModel? Dashboard { get; init; }
}

/// <summary>
/// Respuesta de error del Gaming Hub.
/// </summary>
public sealed class GamingHubErrorDto
{
    public bool Success { get; init; }
    public string Message { get; init; } = string.Empty;
}

/// <summary>
/// Token antifalsificación para las operaciones de escritura.
/// </summary>
public sealed class GamingHubAntiforgeryDto
{
    public string RequestToken { get; init; } = string.Empty;
    public string HeaderName { get; init; } = "X-CSRF-TOKEN";
}
