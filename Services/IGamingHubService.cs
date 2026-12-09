using MS_EL_CAMINO.DTOs;
using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.Services;

/// <summary>
/// Usuario que consulta el Gaming Hub.
/// </summary>
public sealed record GamingHubViewer(int UserId, string Usuario, bool EsAdmin);

public enum GamingHubResultado
{
    Ok,
    Creado,
    YaExiste,
    NoEncontrado,
    Invalido
}

/// <summary>
/// Resultado de una operación de escritura del Gaming Hub.
/// </summary>
public sealed record GamingHubOperacion(GamingHubResultado Resultado, string Mensaje, int? IdJuego = null)
{
    public bool Exitosa => Resultado is GamingHubResultado.Ok or GamingHubResultado.Creado or GamingHubResultado.YaExiste;
}

/// <summary>
/// Reglas de negocio y consultas del Gaming Hub, compartidas por la vista MVC y la API.
/// </summary>
public interface IGamingHubService
{
    Task<GamingHubViewModel> GetDashboardAsync(GamingHubViewer viewer, CancellationToken cancellationToken);
    Task<IReadOnlyList<GamingHubGameViewModel>> GetJuegosAsync(int userId, string? estado, string? estadoColeccion, CancellationToken cancellationToken);
    Task<GamingHubGameViewModel?> GetJuegoAsync(int userId, int idJuego, CancellationToken cancellationToken);
    Task<GamingHubGameViewModel?> GetJuegoAleatorioPendienteAsync(int userId, CancellationToken cancellationToken);
    Task<IReadOnlyList<GamingHubCategoriaDto>> GetCategoriasAsync(CancellationToken cancellationToken);

    Task<GamingHubOperacion> CrearAsync(int userId, GamingHubJuegoGuardarDto request, CancellationToken cancellationToken);
    Task<GamingHubOperacion> ActualizarAsync(int userId, int idJuego, GamingHubJuegoGuardarDto request, CancellationToken cancellationToken);
    Task<GamingHubOperacion> CambiarEstadoAsync(int userId, int idJuego, string estado, CancellationToken cancellationToken);
    Task<GamingHubOperacion> MarcarAdquiridoAsync(int userId, int idJuego, CancellationToken cancellationToken);
    Task<GamingHubOperacion> RegistrarSesionAsync(int userId, int idJuego, GamingHubSesionDto request, CancellationToken cancellationToken);
    Task<GamingHubOperacion> QuickLogAsync(int userId, int idJuego, GamingHubQuickLogDto request, CancellationToken cancellationToken);
    Task<GamingHubOperacion> EliminarAsync(int userId, int idJuego, CancellationToken cancellationToken);
}
