using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.Services;

/// <summary>
/// URLs de inserción de los reportes BI de cada apartado (sección "SetupBi" de appsettings).
/// Mientras estén vacías, la página muestra el espacio reservado.
/// </summary>
public class SetupBiOptions
{
    public const string Seccion = "SetupBi";

    public string? Torre { get; set; }
    public string? Perifericos { get; set; }
    public string? Cuarto { get; set; }
}

/// <summary>
/// Arma la página "Mi Setup PC" a partir de los componentes y dispositivos del usuario.
/// </summary>
public interface ISetupService
{
    Task<SetupPageViewModel> GetSetupAsync(int userId, CancellationToken cancellationToken);
}
