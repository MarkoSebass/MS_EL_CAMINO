using System.Globalization;
using System.Text;

namespace MS_EL_CAMINO.Services;

/// <summary>
/// Tipo de pieza del setup: cómo se muestra, a qué modelo 3D corresponde y cuánto consume.
/// </summary>
public sealed record SetupTipo(string Slot, string Icono, string? Part3d, int ConsumoW, int Orden, params string[] Claves);

/// <summary>
/// Reglas para clasificar lo que hay en la base de datos (tipo_componente, categoría, modelo)
/// en piezas de la torre o periféricos.
/// </summary>
public static class SetupCatalogo
{
    // El orden importa: "tarjeta grafica" debe evaluarse antes que "tarjeta madre".
    public static readonly IReadOnlyList<SetupTipo> TiposTorre =
    [
        new("Procesador", "bi-cpu", "cpu", 120, 1, "procesador", "cpu", "ryzen", "intel core"),
        new("Tarjeta gráfica", "bi-gpu-card", "gpu", 220, 2, "grafica", "gpu", "video", "rtx", "gtx", "radeon", "geforce"),
        new("Placa madre", "bi-motherboard", "mobo", 45, 3, "placa", "madre", "motherboard", "mainboard"),
        new("Memoria RAM", "bi-memory", "ram", 10, 4, "memoria", "ram", "ddr"),
        new("Almacenamiento", "bi-device-ssd", "ssd", 8, 5, "ssd", "nvme", "m.2", "disco", "hdd", "almacenamiento"),
        new("Refrigeración", "bi-fan", "cooler", 5, 6, "refrigeracion", "cooler", "disipador", "aio", "ventilador"),
        new("Fuente de poder", "bi-plug", "psu", 0, 7, "fuente", "psu"),
        new("Gabinete", "bi-pc", "case", 6, 8, "gabinete", "case", "chasis")
    ];

    public static readonly IReadOnlyList<SetupTipo> TiposPerifericos =
    [
        new("Monitor", "bi-display", "monitor-main", 0, 1, "monitor", "pantalla"),
        new("Teclado", "bi-keyboard", "keyboard", 0, 2, "teclado", "keyboard"),
        new("Mouse", "bi-mouse", "mouse", 0, 3, "mousepad", "mouse", "raton"),
        new("Audífonos", "bi-headphones", "headset", 0, 4, "audifono", "auricular", "headset", "cascos"),
        new("Micrófono", "bi-mic", "mic", 0, 5, "microfono", "mic"),
        new("Parlantes", "bi-speaker", "speakers", 0, 6, "parlante", "altavoz", "speaker"),
        new("Cámara", "bi-webcam", "webcam", 0, 7, "camara", "webcam")
    ];

    /// <summary>Devuelve el primer tipo cuyas palabras clave aparecen en el texto, o null si ninguno encaja.</summary>
    public static SetupTipo? Clasificar(string? texto, IReadOnlyList<SetupTipo> tipos)
    {
        var normalizado = Normalizar(texto);
        if (normalizado.Length == 0)
        {
            return null;
        }

        var tipo = tipos.FirstOrDefault(t => t.Claves.Any(clave => normalizado.Contains(clave, StringComparison.Ordinal)));

        // "Mousepad" contiene "mouse": se distingue para no confundirlo con el mouse.
        if (tipo?.Part3d == "mouse" && normalizado.Contains("mousepad", StringComparison.Ordinal))
        {
            return tipo with { Slot = "Mousepad", Icono = "bi-square", Part3d = "mousepad" };
        }

        return tipo;
    }

    /// <summary>Minúsculas y sin tildes, para comparar textos escritos de distintas formas.</summary>
    public static string Normalizar(string? texto)
    {
        if (string.IsNullOrWhiteSpace(texto))
        {
            return string.Empty;
        }

        var descompuesto = texto.Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(descompuesto.Length);
        foreach (var caracter in descompuesto)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(caracter) != UnicodeCategory.NonSpacingMark)
            {
                builder.Append(caracter);
            }
        }
        return builder.ToString().Normalize(NormalizationForm.FormC);
    }
}
