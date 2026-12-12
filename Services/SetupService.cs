using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using MS_EL_CAMINO.Data;
using MS_EL_CAMINO.Models;
using MS_EL_CAMINO.ViewModels;

namespace MS_EL_CAMINO.Services;

/// <summary>
/// Reglas de la página "Mi Setup PC":
/// la torre sale de la tabla componente, los periféricos de los dispositivos de la colección
/// cuya categoría o modelo corresponde a un periférico, y las zonas del cuarto de su configuración.
/// Si un apartado no tiene registros, se muestran datos de ejemplo.
/// </summary>
public sealed class SetupService : ISetupService
{
    private readonly ApplicationDbContext _context;
    private readonly IWebHostEnvironment _environment;
    private readonly SetupBiOptions _bi;

    public SetupService(ApplicationDbContext context, IWebHostEnvironment environment, IOptions<SetupBiOptions> bi)
    {
        _context = context;
        _environment = environment;
        _bi = bi.Value;
    }

    public async Task<SetupPageViewModel> GetSetupAsync(int userId, CancellationToken cancellationToken)
    {
        var torre = await LoadTorreAsync(userId, cancellationToken);
        var perifericos = await LoadPerifericosAsync(userId, cancellationToken);
        var zonas = SetupDatosEjemplo.Zonas;

        var torreDeEjemplo = torre.Count == 0;
        var perifericosDeEjemplo = perifericos.Count == 0;
        if (torreDeEjemplo) torre = SetupDatosEjemplo.Torre(Recursos);
        if (perifericosDeEjemplo) perifericos = SetupDatosEjemplo.Perifericos(Recursos);

        return new SetupPageViewModel
        {
            Torre = torre,
            Perifericos = perifericos,
            Zonas = zonas,
            TorreDeEjemplo = torreDeEjemplo,
            PerifericosDeEjemplo = perifericosDeEjemplo,
            Resumen = CalcularResumen(torre, perifericos, zonas),
            Reportes =
            [
                new()
                {
                    Id = "torre",
                    Titulo = "Rendimiento de mi PC",
                    Icono = "bi-speedometer2",
                    Indicadores = ["FPS por juego", "Temperaturas CPU / GPU", "Uso de CPU / GPU", "Costo por rendimiento"],
                    Url = _bi.Torre
                },
                new()
                {
                    Id = "perifericos",
                    Titulo = "Uso de periféricos",
                    Icono = "bi-keyboard",
                    Indicadores = ["Horas de uso", "Vida útil restante", "Inversión por tipo", "Depreciación"],
                    Url = _bi.Perifericos
                },
                new()
                {
                    Id = "cuarto",
                    Titulo = "Energía y ambiente",
                    Icono = "bi-lightning-charge",
                    Indicadores = ["Consumo kWh / mes", "Costo eléctrico", "Horas de uso por día", "Estabilidad de la red"],
                    Url = _bi.Cuarto
                }
            ]
        };
    }

    // ------------------------------------------------------------------
    // Consultas
    // ------------------------------------------------------------------

    private async Task<IReadOnlyList<SetupPiezaViewModel>> LoadTorreAsync(int userId, CancellationToken cancellationToken)
    {
        var componentes = await _context.Componentes
            .AsNoTracking()
            .Where(componente => componente.IdUsuario == userId)
            .ToListAsync(cancellationToken);

        return componentes
            .Select(componente => (componente, tipo: SetupCatalogo.Clasificar($"{componente.TipoComponente} {componente.Modelo}", SetupCatalogo.TiposTorre)))
            .OrderBy(item => item.tipo?.Orden ?? int.MaxValue)
            .ThenBy(item => item.componente.FechaCompra)
            .Select(item => MapComponente(item.componente, item.tipo))
            .ToList();
    }

    private async Task<IReadOnlyList<SetupPiezaViewModel>> LoadPerifericosAsync(int userId, CancellationToken cancellationToken)
    {
        var dispositivos = await _context.Dispositivos
            .AsNoTracking()
            .Include(dispositivo => dispositivo.Categoria)
            .Where(dispositivo => dispositivo.IdUsuario == userId && dispositivo.EstadoColeccion == GamingHubEstados.Coleccion)
            .ToListAsync(cancellationToken);

        // Solo entran los dispositivos que son periféricos (monitor, teclado, mouse...);
        // laptops, celulares o consolas siguen viviendo en el catálogo.
        return dispositivos
            .Select(dispositivo => (dispositivo, tipo: SetupCatalogo.Clasificar($"{dispositivo.Categoria.Nombre} {dispositivo.Modelo}", SetupCatalogo.TiposPerifericos)))
            .Where(item => item.tipo is not null)
            .OrderBy(item => item.tipo!.Orden)
            .ThenBy(item => item.dispositivo.IdDispositivo)
            .GroupBy(item => item.tipo!.Part3d)
            .SelectMany(grupo => grupo.Select((item, indice) => MapDispositivo(item.dispositivo, TipoEnEscena(item.tipo!, indice))))
            .ToList();
    }

    /// <summary>La escena 3D tiene dos monitores: el primero registrado es el principal y los demás, el secundario.</summary>
    private static SetupTipo TipoEnEscena(SetupTipo tipo, int indice) =>
        tipo.Part3d == "monitor-main" && indice > 0
            ? tipo with { Slot = "Monitor secundario", Part3d = "monitor-side" }
            : tipo;

    // ------------------------------------------------------------------
    // Mapeo
    // ------------------------------------------------------------------

    private SetupPiezaViewModel MapComponente(Componente componente, SetupTipo? tipo) => new()
    {
        Id = $"componente-{componente.IdComponente}",
        Area = SetupAreas.Torre,
        Slot = tipo?.Slot ?? Titular(componente.TipoComponente),
        Icono = tipo?.Icono ?? "bi-box",
        Marca = componente.Marca ?? string.Empty,
        Modelo = Titular(componente.Modelo) is { Length: > 0 } modelo ? modelo : Titular(componente.TipoComponente),
        LogoUrl = ResolverLogo(componente.Marca),
        ImagenUrl = componente.ImagenUrl,
        Estado = EstadoSetup(componente.Estado),
        Precio = componente.Precio,
        ConsumoW = tipo?.ConsumoW ?? 0,
        FechaCompra = componente.FechaCompra,
        Part3d = tipo?.Part3d,
        Specs = SpecsBasicas(componente.Marca, componente.TipoComponente, componente.Estado)
    };

    private SetupPiezaViewModel MapDispositivo(Dispositivo dispositivo, SetupTipo tipo) => new()
    {
        Id = $"dispositivo-{dispositivo.IdDispositivo}",
        Area = SetupAreas.Perifericos,
        Slot = tipo.Slot,
        Icono = tipo.Icono,
        Marca = dispositivo.Marca ?? string.Empty,
        Modelo = Titular(dispositivo.Modelo) is { Length: > 0 } modelo ? modelo : tipo.Slot,
        LogoUrl = ResolverLogo(dispositivo.Marca),
        ImagenUrl = dispositivo.ImagenUrl,
        Estado = EstadoSetup(dispositivo.Estado),
        Precio = dispositivo.Precio,
        FechaCompra = dispositivo.FechaCompra,
        Part3d = tipo.Part3d,
        Specs = SpecsBasicas(dispositivo.Marca, dispositivo.Categoria.Nombre, dispositivo.Estado)
    };

    private static SetupSpecViewModel[] SpecsBasicas(string? marca, string? tipo, string? estado) =>
        new (string Etiqueta, string? Valor)[] { ("Tipo", Titular(tipo)), ("Marca", marca), ("Condición", Titular(estado)) }
            .Where(spec => !string.IsNullOrWhiteSpace(spec.Valor))
            .Select(spec => new SetupSpecViewModel(spec.Etiqueta, spec.Valor!.Trim()))
            .ToArray();

    /// <summary>Los estados de la colección que indican que aún no se compró se muestran como planeados.</summary>
    private static string EstadoSetup(string? estado)
    {
        var normalizado = SetupCatalogo.Normalizar(estado);
        return normalizado.Contains("planead") || normalizado.Contains("deseado") || normalizado.Contains("pendiente")
            ? SetupEstados.Planeado
            : SetupEstados.Instalado;
    }

    private static string Titular(string? texto) =>
        string.IsNullOrWhiteSpace(texto) ? string.Empty : SetupFormato.Cultura.TextInfo.ToTitleCase(texto.Trim().ToLower(SetupFormato.Cultura));

    private SetupRecursos Recursos => new(ResolverLogo, ResolverImagenEjemplo);

    private static readonly string[] ExtensionesImagen = ["webp", "png", "jpg", "jpeg"];

    /// <summary>Busca la foto de una pieza de ejemplo en wwwroot/images/setup (por ejemplo gpu.webp o monitor-main.jpg).</summary>
    private string? ResolverImagenEjemplo(string id)
    {
        foreach (var extension in ExtensionesImagen)
        {
            var ruta = $"images/setup/{id}.{extension}";
            if (_environment.WebRootFileProvider.GetFileInfo(ruta).Exists)
            {
                return $"/{ruta}";
            }
        }

        return null;
    }

    /// <summary>Busca el logo de la marca en wwwroot/images/logos (por ejemplo "Cooler Master" → coolermaster.svg).</summary>
    private string? ResolverLogo(string? marca)
    {
        var normalizada = SetupCatalogo.Normalizar(marca);
        var candidatos = new[]
        {
            new string(normalizada.Where(char.IsLetterOrDigit).ToArray()),
            new string(normalizada.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault()?.Where(char.IsLetterOrDigit).ToArray() ?? [])
        };

        foreach (var slug in candidatos.Where(slug => slug.Length > 0).Distinct())
        {
            var ruta = $"images/logos/{slug}.svg";
            if (_environment.WebRootFileProvider.GetFileInfo(ruta).Exists)
            {
                return $"/{ruta}";
            }
        }

        return null;
    }

    // ------------------------------------------------------------------
    // Resumen
    // ------------------------------------------------------------------

    private static SetupResumenViewModel CalcularResumen(
        IReadOnlyList<SetupPiezaViewModel> torre,
        IReadOnlyList<SetupPiezaViewModel> perifericos,
        IReadOnlyList<SetupZonaViewModel> zonas)
    {
        var instaladas = torre.Concat(perifericos).Where(pieza => pieza.EstaInstalada).ToList();

        return new SetupResumenViewModel
        {
            Piezas = instaladas.Count + zonas.Sum(zona => zona.Listos),
            Inversion = instaladas.Sum(pieza => pieza.Precio ?? 0),
            ConsumoW = torre.Where(pieza => pieza.EstaInstalada).Sum(pieza => pieza.ConsumoW)
        };
    }
}
