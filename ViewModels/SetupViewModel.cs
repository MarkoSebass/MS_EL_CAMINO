using System.Globalization;
using System.Text.Json.Serialization;

namespace MS_EL_CAMINO.ViewModels;

/// <summary>
/// Formato compartido por la página del setup (moneda y fechas de Perú).
/// </summary>
public static class SetupFormato
{
    public static readonly CultureInfo Cultura = CultureInfo.GetCultureInfo("es-PE");

    public static string Moneda(decimal? valor) =>
        valor.HasValue ? valor.Value.ToString("C0", Cultura) : "Sin importe";

    public static string Fecha(DateOnly? fecha) =>
        fecha.HasValue ? fecha.Value.ToString("dd MMM yyyy", Cultura) : "Sin fecha";

    public static int Porcentaje(int parte, int total) =>
        total == 0 ? 0 : (int)Math.Round(parte * 100d / total);
}

public static class SetupAreas
{
    public const string Torre = "TORRE";
    public const string Perifericos = "PERIFERICOS";
}

public static class SetupEstados
{
    public const string Instalado = "INSTALADO";
    public const string Planeado = "PLANEADO";
}

/// <summary>
/// Modelo completo de la página "Mi Setup PC".
/// </summary>
public class SetupPageViewModel
{
    public SetupResumenViewModel Resumen { get; init; } = new();
    public IReadOnlyList<SetupPiezaViewModel> Torre { get; init; } = [];
    public IReadOnlyList<SetupPiezaViewModel> Perifericos { get; init; } = [];
    public IReadOnlyList<SetupZonaViewModel> Zonas { get; init; } = [];

    /// <summary>True cuando la torre se muestra con datos de ejemplo porque no hay componentes registrados.</summary>
    public bool TorreDeEjemplo { get; init; }

    /// <summary>True cuando los periféricos se muestran con datos de ejemplo porque no hay dispositivos que encajen.</summary>
    public bool PerifericosDeEjemplo { get; init; }

    /// <summary>Reportes BI en el orden en que se recorren. Agregar uno aquí le crea su propia página.</summary>
    public IReadOnlyList<SetupBiSlotViewModel> Reportes { get; init; } = [];

    public IReadOnlyList<SetupBiPaginaViewModel> PaginasBi =>
        Reportes.Select((_, indice) => new SetupBiPaginaViewModel(Reportes, indice)).ToList();

    public int CuartoListos => Zonas.Sum(zona => zona.Listos);
    public int CuartoTotal => Zonas.Sum(zona => zona.Items.Count);
    public int CuartoPorcentaje => SetupFormato.Porcentaje(CuartoListos, CuartoTotal);
}

public class SetupResumenViewModel
{
    public int Piezas { get; init; }
    public decimal Inversion { get; init; }
    public int ConsumoW { get; init; }

    public string InversionTexto => SetupFormato.Moneda(Inversion);
}

/// <summary>
/// Una pieza del setup: componente de la torre o periférico.
/// </summary>
public class SetupPiezaViewModel
{
    public string Id { get; init; } = string.Empty;
    public string Area { get; init; } = SetupAreas.Torre;
    public string Slot { get; init; } = string.Empty;
    public string Icono { get; init; } = "bi-box";
    public string Marca { get; init; } = string.Empty;
    public string Modelo { get; init; } = string.Empty;
    public string? LogoUrl { get; init; }

    /// <summary>Foto real del producto; si no hay, se muestra el logo de la marca.</summary>
    public string? ImagenUrl { get; init; }
    public string Estado { get; init; } = SetupEstados.Instalado;
    public decimal? Precio { get; init; }
    public int ConsumoW { get; init; }
    public DateOnly? FechaCompra { get; init; }

    /// <summary>Identificador del modelo en el visor 3D (cpu, gpu, monitor-main...).</summary>
    public string? Part3d { get; init; }

    public IReadOnlyList<SetupSpecViewModel> Specs { get; init; } = [];
    public string? Historia { get; init; }

    public bool EstaInstalada => Estado == SetupEstados.Instalado;
    public string PrecioTexto => SetupFormato.Moneda(Precio);
    public string FechaTexto => SetupFormato.Fecha(FechaCompra);
    public string EstadoClase => EstaInstalada ? "completado" : "deseado";
    public string Ubicacion => Area == SetupAreas.Torre ? "DENTRO DE MI PC" : "SOBRE EL ESCRITORIO";

    /// <summary>Dato que resume la pieza en su tarjeta: la primera especificación o, si no hay, el estado.</summary>
    public string DatoClave => Specs.Count > 0 ? Specs[0].Valor : Estado;

    /// <summary>Ficha completa: especificaciones más fecha de compra y consumo.</summary>
    public IReadOnlyList<SetupSpecViewModel> Ficha
    {
        get
        {
            var ficha = new List<SetupSpecViewModel>(Specs) { new("Fecha de compra", FechaTexto) };
            if (ConsumoW > 0)
            {
                ficha.Add(new SetupSpecViewModel("Consumo estimado", $"{ConsumoW} W"));
            }
            return ficha;
        }
    }
}

public sealed record SetupSpecViewModel(string Etiqueta, string Valor);

/// <summary>
/// Zona del cuarto (escritorio, silla, iluminación...).
/// </summary>
public class SetupZonaViewModel
{
    public string Id { get; init; } = string.Empty;
    public string Nombre { get; init; } = string.Empty;
    public string Icono { get; init; } = "bi-house-door";
    public string? Part3d { get; init; }
    public IReadOnlyList<SetupZonaItemViewModel> Items { get; init; } = [];

    public int Listos => Items.Count(item => item.Listo);
    public int Pendientes => Items.Count - Listos;
    public int Porcentaje => SetupFormato.Porcentaje(Listos, Items.Count);
    public bool Completa => Pendientes == 0;
    public string EstadoTexto => Completa ? "Completo" : Pendientes == 1 ? "Falta 1" : $"Faltan {Pendientes}";
}

public sealed record SetupZonaItemViewModel(string Nombre, string Detalle, bool Listo);

/// <summary>
/// Espacio reservado para el reporte BI de un apartado.
/// </summary>
public class SetupBiSlotViewModel
{
    public string Id { get; init; } = string.Empty;
    public string Titulo { get; init; } = string.Empty;
    public string Icono { get; init; } = "bi-bar-chart-line";
    public IReadOnlyList<string> Indicadores { get; init; } = [];
    public string? Url { get; init; }

    [JsonIgnore]
    public bool Conectado => !string.IsNullOrWhiteSpace(Url);
}

/// <summary>
/// Una página del paginador BI: muestra un reporte en grande y sabe cuál sigue y cuál va antes.
/// </summary>
public sealed class SetupBiPaginaViewModel(IReadOnlyList<SetupBiSlotViewModel> reportes, int indice)
{
    public IReadOnlyList<SetupBiSlotViewModel> Reportes { get; } = reportes;
    public int Indice { get; } = indice;

    public SetupBiSlotViewModel Reporte => Reportes[Indice];
    public int Numero => Indice + 1;
    public int Total => Reportes.Count;
    public bool EsPrimera => Indice == 0;

    // Al llegar al final se vuelve al primero, y al revés.
    public SetupBiSlotViewModel Siguiente => Reportes[(Indice + 1) % Total];
    public SetupBiSlotViewModel Anterior => Reportes[(Indice + Total - 1) % Total];

    /// <summary>Id del control que activa la página de un reporte.</summary>
    public static string ControlId(SetupBiSlotViewModel reporte) => $"bi-pagina-{reporte.Id}";
}
